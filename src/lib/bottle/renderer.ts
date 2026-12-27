import type { Liquid } from "./colour";
import { openPainter, type Painter, type Shot, type Surface } from "./painter";
import type { Order, Reply } from "./painter.worker";

export const BOTTLE_RATIO = 8.5 / 7;
/** The full maps are this wide. */
export const MAX_WIDTH = 1750;
/** Without a graphics card every pixel is paid for by the processor. */
const MODEST_WIDTH = 583;

type Skill = { fast: boolean; live: boolean };
type Workshop = {
  open(folder: string): Promise<Skill>;
  paint(shot: Shot): Surface | Promise<ImageBitmap>;
  close(): void;
};

/** `changed` is called when the bottles must be painted again. */
function workerWorkshop(changed: () => void): Workshop {
  const worker = new Worker(new URL("./painter.worker.ts", import.meta.url), { type: "module" });
  const calls = new Map<number, { resolve(reply: never): void; reject(reason: Error): void }>();
  let last = 0;

  const ask = <Answer>(order: { folder: string } | { shot: Shot }) =>
    new Promise<Answer>((resolve, reject) => {
      calls.set(++last, { resolve, reject });
      worker.postMessage({ ...order, id: last } satisfies Order);
    });

  worker.onmessage = ({ data }: MessageEvent<Reply>) => {
    if (data.id === undefined) return changed();
    const call = calls.get(data.id);
    calls.delete(data.id);
    if ("failed" in data) call?.reject(new Error("The worker could not paint"));
    else call?.resolve(("picture" in data ? data.picture : data) as never);
  };
  worker.onerror = () => {
    calls.forEach(({ reject }) => reject(new Error("The worker stopped")));
    calls.clear();
  };

  return {
    open: (folder) => ask<Skill>({ folder }),
    paint: (shot) => ask<ImageBitmap>({ shot }),
    close: () => worker.terminate(),
  };
}

function pageWorkshop(changed: () => void): Workshop {
  let painter: Painter | null = null;
  const open = async (folder: string): Promise<Skill> => {
    let mine: Painter | null = null;
    mine = await openPainter(folder, () => {
      if (painter === mine) void open(folder).then(changed, () => {});
    });
    painter = mine;
    return mine;
  };
  return {
    open,
    paint(shot) {
      if (!painter) throw new Error("No maps yet");
      return painter.paint(shot);
    },
    close() {
      painter = null;
    },
  };
}

const idle = () =>
  new Promise<void>((resolve) => {
    if ("requestIdleCallback" in window) requestIdleCallback(() => resolve(), { timeout: 4000 });
    else setTimeout(resolve, 1500);
  });

type Listener = () => void;
type Look = {
  /** Above 1 lets more light through the liquid for a moment. */
  glow?: number;
  /** For a canvas that is not on the page. */
  width?: number;
};

class BottleRenderer {
  /** False means every frame is costly, so nothing should move by itself. */
  fast = true;
  /** True when a bottle can still keep up with a finger. */
  live = true;
  ready = false;
  private workshop: Workshop | null = null;
  private listeners = new Set<Listener>();
  private started: Promise<void> | null = null;
  private sharpened: Promise<void> | null = null;
  private next = new Map<HTMLCanvasElement, Shot>();
  private busy = new Set<HTMLCanvasElement>();

  /** Calls back whenever the bottles on screen should be drawn again. */
  subscribe(listener: Listener) {
    this.listeners.add(listener);
    void this.start();
    if (this.ready) listener();
    return () => void this.listeners.delete(listener);
  }

  /** A light set of maps first, so a slow connection still gets a bottle early. */
  start() {
    this.started ??= (async () => {
      this.learn(await this.hire("/bottle/small"));
      const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
      if (this.fast && !connection?.saveData) void idle().then(() => this.sharpen());
    })().catch(() => {
      this.started = null; // The page works without the picture; the next screen tries again.
    });
    return this.started;
  }

  /** The full maps. A picture to keep needs them, whatever the device. */
  sharpen() {
    this.sharpened ??= this.start()
      .then(async () => {
        if (!this.workshop) throw new Error("Nobody to paint");
        this.learn(await this.workshop.open("/bottle"));
      })
      .catch(() => {
        this.sharpened = null;
      });
    return this.sharpened;
  }

  /** Resolves once this canvas shows its newest shot. */
  async draw(target: HTMLCanvasElement, liquid: Liquid, { glow = 1, width = this.widthOf(target) }: Look = {}) {
    if (!width) return;
    this.next.set(target, { width, height: Math.round(width * BOTTLE_RATIO), liquid, glow });
    if (!this.workshop || this.busy.has(target)) return;

    this.busy.add(target);
    try {
      for (let shot = this.next.get(target); shot; shot = this.next.get(target)) {
        this.next.delete(target);
        const picture = await this.workshop.paint(shot);
        // Sized and filled in one go, so the canvas is never seen empty.
        if (target.width !== shot.width || target.height !== shot.height) {
          target.width = shot.width;
          target.height = shot.height;
        }
        const context = target.getContext("2d");
        context?.clearRect(0, 0, shot.width, shot.height);
        context?.drawImage(picture, 0, 0, shot.width, shot.height);
        if ("close" in picture) picture.close();
      }
    } catch {
      this.next.delete(target); // The last picture stays; a new one follows when the card is back.
    } finally {
      this.busy.delete(target);
    }
  }

  /** Sharp enough for the screen, never larger than the maps. */
  private widthOf(canvas: HTMLCanvasElement) {
    return Math.min(
      this.fast ? MAX_WIDTH : MODEST_WIDTH,
      Math.round(canvas.clientWidth * Math.min(window.devicePixelRatio || 1, 2.5)),
    );
  }

  /** A worker if it can use the graphics card, otherwise the page if it can. */
  private async hire(folder: string) {
    const changed = () => this.listeners.forEach((listener) => listener());
    if (typeof Worker !== "undefined" && typeof OffscreenCanvas !== "undefined") {
      const away = workerWorkshop(changed);
      try {
        const skill = await away.open(folder);
        if (skill.live || !document.createElement("canvas").getContext("webgl")) {
          this.workshop = away;
          return skill;
        }
      } catch {
        // The page itself paints instead.
      }
      away.close();
    }
    const workshop = pageWorkshop(changed);
    const skill = await workshop.open(folder);
    this.workshop = workshop;
    return skill;
  }

  private learn({ fast, live }: Skill) {
    this.fast = fast;
    this.live = live;
    this.ready = true;
    this.listeners.forEach((listener) => listener());
  }
}

export const bottle = new BottleRenderer();
