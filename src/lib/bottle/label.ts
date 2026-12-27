/** Where the hexagonal label sits on the bottle, in sevenths of the picture's width. */
export const LABEL = { left: 3.87, top: 2.338, width: 1.46, height: 0.86, tilt: 0.9397 };
export const NAME_FONT = '"Noto Nastaliq Urdu"';
/** What an empty label says. */
export const NAME_HINT = "اسمش";

const LARGEST = 0.35;
const WIDEST = 1.2;
let ruler: CanvasRenderingContext2D | null = null;

/** A long name gets smaller letters, so it always stays inside the label. */
export function nameSize(name: string) {
  ruler ??= document.createElement("canvas").getContext("2d");
  if (!ruler) return LARGEST;
  ruler.font = `400 100px ${NAME_FONT}`;
  return Math.min(LARGEST, WIDEST / Math.max(0.1, ruler.measureText(name || NAME_HINT).width / 100));
}
