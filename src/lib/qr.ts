import qrcode from "qrcode-generator";

export type QrPicture = { size: number; path: string };

const MARKER = 7;

const roundedSquare = (x: number, y: number, side: number, radius: number, clockwise = true) => {
  const edge = side - 2 * radius;
  const arc = (dx: number, dy: number) => `a${radius} ${radius} 0 0 ${clockwise ? 1 : 0} ${dx} ${dy}`;
  return clockwise
    ? `M${x + radius} ${y}h${edge}${arc(radius, radius)}v${edge}${arc(-radius, radius)}h${-edge}${arc(-radius, -radius)}v${-edge}${arc(radius, -radius)}z`
    : `M${x + radius} ${y}${arc(-radius, radius)}v${edge}${arc(radius, radius)}h${edge}${arc(radius, -radius)}v${-edge}${arc(-radius, -radius)}z`;
};

/** One SVG path for the page and the picture: joined modules, soft outer corners. */
export function qrPicture(text: string): QrPicture {
  const code = qrcode(0, "M");
  code.addData(text);
  code.make();
  const size = code.getModuleCount();

  const inMarker = (x: number, y: number) =>
    (x < MARKER && y < MARKER) || (x >= size - MARKER && y < MARKER) || (x < MARKER && y >= size - MARKER);
  const dark = (x: number, y: number) =>
    x >= 0 && y >= 0 && x < size && y < size && !inMarker(x, y) && code.isDark(y, x);

  let path = "";
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (!dark(x, y)) continue;
      const up = dark(x, y - 1);
      const down = dark(x, y + 1);
      const before = dark(x - 1, y);
      const after = dark(x + 1, y);
      const corner = (joined: boolean, dx: number, dy: number, square: string) =>
        joined ? square : `a.5 .5 0 0 1 ${dx} ${dy}`;
      path +=
        `M${x + 0.5} ${y}` +
        corner(up || after, 0.5, 0.5, "h.5v.5") +
        corner(down || after, -0.5, 0.5, "v.5h-.5") +
        corner(down || before, -0.5, -0.5, "h-.5v-.5") +
        corner(up || before, 0.5, -0.5, "v-.5h.5") +
        "z";
    }
  }

  for (const [x, y] of [[0, 0], [size - MARKER, 0], [0, size - MARKER]]) {
    path += roundedSquare(x, y, 7, 2.3) + roundedSquare(x + 1, y + 1, 5, 1.5, false) + roundedSquare(x + 2, y + 2, 3, 1.15);
  }
  return { size, path };
}
