import { openPainter, type Painter, type Shot } from "./painter";

/** Paints bottles away from the page, so the page never waits for the picture. */
export type Order = { id: number } & ({ folder: string } | { shot: Shot });
export type Reply =
  | { id: number; failed: true }
  | { id: number; picture: ImageBitmap }
  /** Without an id, the card was away and the maps are back in it. */
  | { id?: number; fast: boolean; live: boolean };

const page = self as unknown as {
  onmessage: (event: MessageEvent<Order>) => void;
  postMessage(reply: Reply, transfer?: Transferable[]): void;
};

let painter: Painter | null = null;

async function open(folder: string, id?: number) {
  let mine: Painter | null = null;
  mine = await openPainter(folder, () => {
    if (painter === mine) void open(folder).catch(() => {});
  });
  painter = mine;
  page.postMessage({ id, fast: mine.fast, live: mine.live });
}

page.onmessage = async ({ data }) => {
  try {
    if ("folder" in data) return await open(data.folder, data.id);
    if (!painter) throw new Error("No maps yet");
    const picture = (painter.paint(data.shot) as OffscreenCanvas).transferToImageBitmap();
    page.postMessage({ id: data.id, picture }, [picture]);
  } catch {
    page.postMessage({ id: data.id, failed: true });
  }
};
