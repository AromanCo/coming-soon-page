import {
  databaseErrorCode,
  invalidRequest,
  jsonResponse,
  rateLimited,
  readJsonObject,
} from "@/lib/api-request";
import { getClientNetworkIdentity } from "@/lib/client-ip";
import { NOTES } from "@/lib/perfume/catalog";
import { EDIT_TOKEN, PERFUME_CODE, parsePerfume } from "@/lib/perfume/model";
import { updatePerfume, withinLimit } from "@/lib/perfume/repository";
import { hashNetworkIdentifier, isWaitlistConfigured } from "@/lib/waitlist";

export const runtime = "nodejs";

const UPDATES_PER_TEN_MINUTES = 60;

export async function PUT(request: Request, { params }: { params: Promise<{ code: string }> }) {
  if (!isWaitlistConfigured()) return unavailable();

  const { code } = await params;
  const body = await readJsonObject(request);
  if ("refusal" in body) return body.refusal;

  const { token } = body.payload;
  const perfume = parsePerfume(body.payload.perfume, NOTES);
  const clientIdentity = getClientNetworkIdentity(request);
  if (!PERFUME_CODE.test(code) || typeof token !== "string" || !EDIT_TOKEN.test(token)) {
    return notYours();
  }
  if (!perfume || !clientIdentity) return invalidRequest();

  try {
    if (!(await withinLimit(hashNetworkIdentifier(`edit:${clientIdentity}`), UPDATES_PER_TEN_MINUTES))) {
      return rateLimited();
    }
    return (await updatePerfume(code, token, perfume))
      ? jsonResponse({ code }, 200)
      : notYours();
  } catch (error) {
    console.error("Perfume update failed", { code: databaseErrorCode(error) });
    return unavailable();
  }
}

/** Says the same thing for a wrong token and an unknown code. */
function notYours() {
  return jsonResponse(
    { code: "PERFUME_NOT_FOUND", message: "این عطر رو پیدا نکردیم. یه بار دیگه با شماره‌ت نگهش دار." },
    404,
  );
}

function unavailable() {
  return jsonResponse(
    { code: "PERFUME_UNAVAILABLE", message: "الان نشد نگهش داریم. یه کم دیگه دوباره امتحان کن." },
    503,
  );
}
