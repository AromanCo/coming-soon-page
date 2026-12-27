/** What a visitor makes: three notes, how much of each, and a name. */
export const PLACES = ["top", "heart", "base"] as const;
export type Place = (typeof PLACES)[number];

export const AMOUNTS = ["low", "mid", "high"] as const;
export type Amount = (typeof AMOUNTS)[number];

export type Mix = Record<Place, string> & { amounts: Record<Place, Amount> };
export type Perfume = Mix & { name: string };

export const NAME_MAX = 14;
export const PERFUME_CODE = /^ARM-[2-9A-HJKMNP-TV-Z]{5}$/u;
export const EDIT_TOKEN = /^[A-Za-z0-9_-]{43}$/u;

/** Letters as a person sees them, so an emoji or a mark is not cut in half. */
export const nameLength = (name: string) => [...name].length;

/**
 * One line of ordinary text. Direction overrides and control characters could
 * make a shared card show something other than what was typed.
 */
export function cleanName(value: string) {
  return value
    .normalize("NFC")
    .replace(/[\p{Cc}\u200B\u200E\u200F\u202A-\u202E\u2060-\u206F\uFEFF]/gu, " ")
    .replace(/\s+/gu, " ")
    .trim();
}

type KnownNote = { id: string; place: string };

/** Accepts only notes AROMAN has, each in its own place. Null when anything is off. */
export function parsePerfume(value: unknown, notes: readonly KnownNote[]): Perfume | null {
  if (typeof value !== "object" || value === null) return null;
  const input = value as Record<string, unknown>;
  const mix = parseMix(input, notes);
  if (!mix || typeof input.name !== "string") return null;

  const name = cleanName(input.name);
  return name && nameLength(name) <= NAME_MAX ? { ...mix, name } : null;
}

export function parseMix(input: Record<string, unknown>, notes: readonly KnownNote[]): Mix | null {
  if (typeof input.amounts !== "object" || input.amounts === null) return null;
  const amounts = input.amounts as Record<string, unknown>;

  for (const place of PLACES) {
    if (!notes.some((note) => note.id === input[place] && note.place === place)) return null;
    if (!AMOUNTS.some((amount) => amount === amounts[place])) return null;
  }

  return {
    top: input.top as string,
    heart: input.heart as string,
    base: input.base as string,
    amounts: {
      top: amounts.top as Amount,
      heart: amounts.heart as Amount,
      base: amounts.base as Amount,
    },
  };
}
