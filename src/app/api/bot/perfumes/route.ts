import { databaseErrorCode, invalidRequest, jsonResponse } from "@/lib/api-request";
import { noteNames } from "@/lib/perfume/words";
import { readPerfumesOf } from "@/lib/telegram/accounts";
import { isAccount, readBotRequest } from "@/lib/telegram/bot-request";

export const runtime = "nodejs";

const ACCOUNTS_AT_ONCE = 100;

/** The perfumes that these Telegram accounts kept. Accounts without one are left out. */
export async function POST(request: Request) {
  const body = await readBotRequest(request);
  if ("refusal" in body) return body.refusal;

  const { accounts } = body.payload;
  if (!Array.isArray(accounts) || accounts.length > ACCOUNTS_AT_ONCE || !accounts.every(isAccount)) {
    return invalidRequest();
  }

  try {
    const rows = await readPerfumesOf(accounts);
    const perfumes = rows.map((row) => ({
      account: Number(row.telegram_user_id),
      code: row.code,
      name: row.name,
      notes: noteNames({ top: row.top_note, heart: row.heart_note, base: row.base_note }),
    }));
    return jsonResponse({ perfumes }, 200);
  } catch (error) {
    console.error("Bot perfume lookup failed", { code: databaseErrorCode(error) });
    return jsonResponse({ code: "PERFUME_UNAVAILABLE" }, 503);
  }
}
