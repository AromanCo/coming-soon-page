import { databaseErrorCode, invalidRequest, jsonResponse } from "@/lib/api-request";
import { forgetAccount } from "@/lib/telegram/accounts";
import { isAccount, readBotRequest } from "@/lib/telegram/bot-request";

export const runtime = "nodejs";

/** Unties a Telegram account from its perfume. */
export async function POST(request: Request) {
  const body = await readBotRequest(request);
  if ("refusal" in body) return body.refusal;
  const { account } = body.payload;
  if (!isAccount(account)) return invalidRequest();

  try {
    await forgetAccount(account);
    return jsonResponse({ forgotten: true }, 200);
  } catch (error) {
    console.error("Forgetting a Telegram account failed", { code: databaseErrorCode(error) });
    return jsonResponse({ code: "PERFUME_UNAVAILABLE" }, 503);
  }
}
