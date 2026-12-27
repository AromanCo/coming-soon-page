import { readFile } from "node:fs/promises";
import { join } from "node:path";

export const size = { width: 1200, height: 630 };
export const contentType = "image/jpeg";
export const alt = "یک شیشهٔ عطر شش‌ضلعی و نوشتهٔ «خودم ساختمش.»";

/** The image library cannot join Persian letters, so every result shares the site's own cover. */
export default async function SharedResultImage() {
  const cover = await readFile(join(process.cwd(), "public/og.jpg"));
  return new Response(new Uint8Array(cover), { headers: { "Content-Type": contentType } });
}
