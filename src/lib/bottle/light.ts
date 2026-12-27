import { isStill } from "../motion";
import { EMPTY, type Liquid } from "./colour";
import { bottle } from "./renderer";

type Change = { duration?: number; swell?: number };

/** Moves the light in one bottle from the liquid it shows to the next one. */
export class BottleLight {
  /** Once true, the colours have risen and later screens only change them. */
  shown = false;
  private liquid: Liquid = EMPTY;
  private glow = 1;
  private rest = 1;
  private frame = 0;
  private canvas: HTMLCanvasElement | null = null;
  private upcoming: Change = {};

  attach(canvas: HTMLCanvasElement | null) {
    cancelAnimationFrame(this.frame);
    this.canvas = canvas;
  }

  /** Start from this liquid without showing the way there. */
  start(liquid: Liquid) {
    this.liquid = liquid;
  }

  /** How the next change should feel; used once. */
  prepare(change: Change) {
    this.upcoming = change;
  }

  redraw() {
    if (this.canvas) void bottle.draw(this.canvas, this.liquid, { glow: this.glow });
  }

  /** Follows a finger, with no easing in between. */
  follow(liquid: Liquid) {
    cancelAnimationFrame(this.frame);
    this.liquid = liquid;
    if (this.canvas && bottle.live) void bottle.draw(this.canvas, liquid, { glow: this.glow });
  }

  /** `swell` lets more light through for a moment, then it settles. */
  change(target: Liquid, dimmed = false) {
    const { duration = 800, swell = 0 } = this.upcoming;
    this.upcoming = {};
    this.rest = dimmed ? 0.42 : 1;
    cancelAnimationFrame(this.frame);

    const canvas = this.canvas;
    if (bottle.ready) this.shown = true;
    if (!canvas || !bottle.ready || !bottle.fast || isStill()) {
      this.liquid = target;
      this.glow = this.rest;
      if (canvas) void bottle.draw(canvas, target, { glow: this.glow });
      return;
    }

    const from = this.liquid;
    const glowFrom = this.glow;
    const begun = performance.now();

    const step = (time: number) => {
      const progress = Math.min(1, Math.max(0, (time - begun) / duration));
      let settled = progress === 1;

      this.liquid = from.map((value, index) => {
        // The borders between layers slosh once and rest.
        if (index > 8) {
          return target[index] +
            (value - target[index]) * Math.exp(-4.5 * progress) * Math.cos(8 * progress) * (1 - progress);
        }
        // Colour rises from the base to the heart to the top.
        const wait = (2 - Math.floor(index / 3)) * duration * 0.22;
        const own = Math.min(1, Math.max(0, (time - begun - wait) / duration));
        if (own < 1) settled = false;
        return value + (target[index] - value) * (1 - (1 - own) ** 3);
      });
      this.glow =
        glowFrom +
        (this.rest - glowFrom) * (1 - (1 - progress) ** 3) +
        swell * Math.sin(Math.PI * progress) * (1 - progress * 0.4);

      void bottle.draw(canvas, this.liquid, { glow: this.glow });
      if (!settled) this.frame = requestAnimationFrame(step);
    };
    step(begun);
  }
}
