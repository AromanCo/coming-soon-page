import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Telegram signs what it tells a Mini App with a key made from the bot's token:
 * HMAC-SHA256("WebAppData", token). The site holds only that key. It can check a
 * signature, but unlike the token it cannot read or send the bot's messages.
 * https://core.telegram.org/bots/webapps#validating-data-received-via-the-mini-app
 */
const KEY = /^[0-9a-f]{64}$/iu;
const HASH = /^[0-9a-f]{64}$/u;

/** A clock that runs a little ahead is not a forgery. */
const CLOCK_DIFFERENCE_SECONDS = 60;

export const isWebAppKey = (key: string | undefined): key is string => key !== undefined && KEY.test(key);

/** The fields of a signed text, or null when it is forged, broken or too old. */
export function readSignedData(raw: string, key: string, maxAgeSeconds: number, now = Date.now()) {
  const fields = new URLSearchParams(raw);
  const hash = fields.get("hash") ?? "";
  fields.delete("hash");
  if (!HASH.test(hash)) return null;

  const names = [...fields.keys()];
  if (new Set(names).size !== names.length) return null;
  const text = names.sort().map((name) => `${name}=${fields.get(name)}`).join("\n");
  const expected = createHmac("sha256", Buffer.from(key, "hex")).update(text).digest();
  if (!timingSafeEqual(expected, Buffer.from(hash, "hex"))) return null;

  const age = now / 1000 - Number(fields.get("auth_date") ?? Number.NaN);
  return age <= maxAgeSeconds && age >= -CLOCK_DIFFERENCE_SECONDS ? fields : null;
}

function readObject(text: string | null): Record<string, unknown> {
  try {
    const value: unknown = JSON.parse(text ?? "");
    return typeof value === "object" && value !== null ? (value as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

const userId = (value: unknown) => (Number.isSafeInteger(value) && Number(value) > 0 ? Number(value) : null);

/** The Telegram account that opened the Mini App. */
export const accountIn = (launch: URLSearchParams) => userId(readObject(launch.get("user")).id);

/** The number and the account it belongs to. */
export function contactIn(signed: URLSearchParams) {
  const contact = readObject(signed.get("contact"));
  const account = userId(contact.user_id);
  // Some versions of Telegram leave the plus out.
  const phone = String(contact.phone_number ?? "").replace(/^\+?/u, "+");
  return account && phone !== "+" ? { account, phone } : null;
}
