import "server-only";

import { createHash, timingSafeEqual } from "node:crypto";
import { jsonResponse, readJsonObject } from "@/lib/api-request";
import { readSecret } from "@/lib/server-secret";

const KEY_MIN_LENGTH = 32;

const digest = (text: string) => createHash("sha256").update(text).digest();

/**
 * What the bot sent, or the answer that refuses it. The bot runs on another
 * server, so it proves itself with a shared key. Without a key on this side
 * there is no bot, and these addresses do not exist.
 */
export async function readBotRequest(request: Request) {
  const key = readSecret("BOT_API_KEY");
  if (!key || key.length < KEY_MIN_LENGTH) return { refusal: jsonResponse({ code: "NOT_FOUND" }, 404) };

  const given = request.headers.get("authorization") ?? "";
  if (!timingSafeEqual(digest(given), digest(`Bearer ${key}`))) {
    return { refusal: jsonResponse({ code: "UNAUTHORIZED" }, 401) };
  }
  return readJsonObject(request);
}

export const isAccount = (value: unknown): value is number => Number.isSafeInteger(value) && Number(value) > 0;
