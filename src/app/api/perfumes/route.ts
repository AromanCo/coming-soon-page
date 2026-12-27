import {
  databaseErrorCode,
  invalidRequest,
  jsonResponse,
  rateLimited,
  readJsonObject,
} from "@/lib/api-request";
import { getClientNetworkIdentity } from "@/lib/client-ip";
import { normalizeIranianMobile } from "@/lib/iranian-mobile";
import { NOTES } from "@/lib/perfume/catalog";
import { parsePerfume } from "@/lib/perfume/model";
import { countEvent, savePerfume, withinLimit } from "@/lib/perfume/repository";
import { hashNetworkIdentifier, isWaitlistConfigured } from "@/lib/waitlist";

export const runtime = "nodejs";

/** Many people on one mobile operator share an address, so this is not tight. */
const SAVES_PER_TEN_MINUTES = 20;

export async function POST(request: Request) {
  if (!isWaitlistConfigured()) return unavailable();

  const body = await readJsonObject(request);
  if ("refusal" in body) return body.refusal;
  const { payload } = body;

  if (typeof payload.website === "string" && payload.website.length > 0) return invalidRequest();

  const phoneE164 = typeof payload.phone === "string" ? normalizeIranianMobile(payload.phone) : null;
  if (!phoneE164) {
    return jsonResponse(
      { code: "INVALID_PHONE", message: "این شماره درست نیست. یه نگاه دیگه بهش بنداز." },
      400,
    );
  }

  if (payload.consent !== true) {
    return jsonResponse(
      { code: "CONSENT_REQUIRED", message: "برای نگه‌داشتن عطرت باید با دریافت پیامک موافق باشی." },
      400,
    );
  }

  const perfume = parsePerfume(payload.perfume, NOTES);
  const clientIdentity = getClientNetworkIdentity(request);
  if (!perfume || !clientIdentity) return invalidRequest();

  try {
    if (!(await withinLimit(hashNetworkIdentifier(`save:${clientIdentity}`), SAVES_PER_TEN_MINUTES))) {
      return rateLimited();
    }

    // The answer is the same whether or not the number was already known.
    const saved = await savePerfume({
      phoneE164,
      ipHash: hashNetworkIdentifier(clientIdentity),
      userAgent: request.headers.get("user-agent")?.slice(0, 500) ?? null,
      perfume,
    });
    await countEvent("perfume_save").catch(() => undefined);

    return jsonResponse(saved, 201);
  } catch (error) {
    console.error("Perfume save failed", { code: databaseErrorCode(error) });
    return unavailable();
  }
}

function unavailable() {
  return jsonResponse(
    { code: "PERFUME_UNAVAILABLE", message: "الان نشد نگهش داریم. یه کم دیگه دوباره امتحان کن." },
    503,
  );
}
