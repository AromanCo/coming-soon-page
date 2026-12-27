import { createHash, randomBytes, randomInt } from "node:crypto";

/** No 0/O, 1/I/L or U: the code is read aloud and typed by hand. */
const ALPHABET = "23456789ABCDEFGHJKMNPQRSTVWXYZ";

/** Random, so neither a phone number nor the order of saving can be read from it. */
export function newPerfumeCode() {
  const letters = Array.from({ length: 5 }, () => ALPHABET[randomInt(ALPHABET.length)]);
  return `ARM-${letters.join("")}`;
}

/** Stays in the browser that saved the perfume and lets only that browser change it. */
export const newEditToken = () => randomBytes(32).toString("base64url");

export const hashEditToken = (token: string) =>
  createHash("sha256").update(token).digest("hex");
