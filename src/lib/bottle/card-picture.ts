import type { Perfume } from "../perfume/model";
import type { QrPicture } from "../qr";
import { PAGE, liquidOf } from "./colour";
import { LABEL, NAME_FONT, nameSize } from "./label";
import { BOTTLE_RATIO, bottle } from "./renderer";

export type CardFormat = "story" | "post";

const INK = "#24161C";
const LAYOUT = {
  story: { height: 1920, bottle: 1900, x: -660, y: 70, slogan: 104, sloganUp: 236, brand: 38, brandUp: 150, qr: 190, qrUp: 144 },
  post: { height: 1080, bottle: 1240, x: -250, y: -20, slogan: 76, sloganUp: 150, brand: 32, brandUp: 84, qr: 150, qrUp: 78 },
};
const WIDTH = 1080;
const MARGIN = 72;

/** The picture people share: the bottle, its name and a QR. Never the phone number. */
export function drawCard(perfume: Perfume, qr: QrPicture, format: CardFormat) {
  const layout = LAYOUT[format];
  const canvas = document.createElement("canvas");
  canvas.width = WIDTH;
  canvas.height = layout.height;
  const context = canvas.getContext("2d");
  if (!context) return null;

  const picture = document.createElement("canvas");
  picture.width = 1750;
  picture.height = Math.round(1750 * BOTTLE_RATIO);
  bottle.draw(picture, liquidOf(perfume));

  context.fillStyle = PAGE;
  context.fillRect(0, 0, WIDTH, layout.height);
  context.drawImage(picture, layout.x, layout.y, layout.bottle, layout.bottle * BOTTLE_RATIO);
  context.fillStyle = INK;
  context.direction = "rtl";

  const unit = layout.bottle / 7;
  const size = nameSize(perfume.name);
  context.save();
  context.transform(1, 0, 0, LABEL.tilt, layout.x + LABEL.left * unit, layout.y + LABEL.top * unit);
  context.textAlign = "center";
  context.font = `400 ${size * unit}px ${NAME_FONT}, Vazirmatn Variable`;
  context.fillText(perfume.name, (LABEL.width / 2) * unit, (LABEL.height / 2 + size * 0.42) * unit);
  context.restore();

  context.textAlign = "right";
  context.font = `250 ${layout.slogan}px Vazirmatn Variable`;
  context.fillText("خودم ساختمش.", WIDTH - MARGIN, layout.height - layout.sloganUp);
  context.font = `400 ${layout.brand}px Vazirmatn Variable`;
  context.fillText("آرومان", WIDTH - MARGIN - 4, layout.height - layout.brandUp);

  context.save();
  context.translate(MARGIN, layout.height - layout.qrUp - layout.qr);
  context.scale(layout.qr / qr.size, layout.qr / qr.size);
  context.fill(new Path2D(qr.path));
  context.restore();

  return canvas;
}
