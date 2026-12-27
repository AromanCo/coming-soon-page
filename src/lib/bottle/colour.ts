import { noteOf } from "../perfume/catalog";
import type { Amount, Mix, Place } from "../perfume/model";

/** Colours belong to the scent, never to the interface. */
const HUES: Record<string, string> = {
  citrus: "#FFE14A",
  green: "#B4D977",
  aqua: "#9ADDE8",
  fruity: "#FF9C86",
  floral: "#FF9DBE",
  white: "#EFE3F4",
  woody: "#D0A277",
  amber: "#F2B653",
  spicy: "#EB8B4E",
  gourmand: "#E3B9A0",
  smoky: "#ADA3B4",
  clean: "#C9DDF6",
};

export const PAGE = "#F0EEEF";
const CHANNELS = [0, 1, 2];

/** sRGB hex to linear light. */
export const toLinear = (colour: string) =>
  [1, 3, 5].map((index) => {
    const value = parseInt(colour.slice(index, index + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });

const toHex = (light: number[]) =>
  `#${light
    .map((value) => {
      const encoded = value <= 0.0031308 ? 12.92 * value : 1.055 * value ** (1 / 2.4) - 0.055;
      return Math.round(255 * encoded).toString(16).padStart(2, "0");
    })
    .join("")}`;

/** A note takes its colour from the moods it belongs to, in proportion. */
function noteLight(id: string) {
  const entries = Object.entries(noteOf(id).scores);
  const total = entries.reduce((sum, [, weight]) => sum + weight, 0);
  const hues = entries.map(([mood, weight]) => ({ light: toLinear(HUES[mood]), weight }));
  return CHANNELS.map((channel) =>
    hues.reduce((sum, { light, weight }) => sum + (light[channel] * weight) / total, 0),
  );
}

export const noteColour = (id: string) => toHex(noteLight(id));

export const AMOUNT_LEVEL: Record<Amount, number> = { low: 0, mid: 1, high: 2 };
/** How tall and how deep a layer is at low, mid and high. */
const HEIGHT = [0.5, 1, 1.85];
const DEPTH = [0.82, 1, 1.2];

function between(stops: number[], level: number) {
  const inside = Math.min(2, Math.max(0, level));
  const index = Math.min(1, Math.floor(inside));
  return stops[index] + (stops[index + 1] - stops[index]) * (inside - index);
}

/**
 * What the light passes through: how much of each colour every layer absorbs
 * (nine numbers, top then heart then base), then where the heart and the top begin.
 */
export type Liquid = readonly number[];

export const EMPTY: Liquid = [0, 0, 0, 0, 0, 0, 0, 0, 0, 1 / 3, 2 / 3];

type LiquidOptions = {
  /** Below 1 while the quiz is still filling the bottle. */
  strength?: number;
  /** The amount under a finger, before it settles on one of the three. */
  live?: { place: Place; level: number };
};

export function liquidOf(mix: Mix, { strength = 1, live }: LiquidOptions = {}): Liquid {
  const level = (place: Place) =>
    live?.place === place ? live.level : AMOUNT_LEVEL[mix.amounts[place]];
  const [base, heart, top] = (["base", "heart", "top"] as const).map((place) => between(HEIGHT, level(place)));
  const height = base + heart + top;

  return [
    ...(["top", "heart", "base"] as const).flatMap((place) =>
      noteLight(mix[place]).map(
        (light) =>
          (-Math.log(Math.max(light ** 1.55, 0.012)) / 1.05) * between(DEPTH, level(place)) * strength,
      ),
    ),
    base / height,
    (base + heart) / height,
  ];
}
