import {
  createSubscription,
  hashNetworkIdentifier,
  isWaitlistConfigured,
  registerRateLimitAttempt,
} from "@/lib/waitlist";
import {
  databaseErrorCode,
  invalidRequest,
  jsonResponse,
  rateLimited,
  readJsonObject,
} from "@/lib/api-request";
import { normalizeIranianMobile } from "@/lib/iranian-mobile";
import { getClientNetworkIdentity } from "@/lib/client-ip";

export const runtime = "nodejs";

export async function POST(request: Request) {
  if (!isWaitlistConfigured()) {
    return jsonResponse(
      {
        code: "WAITLIST_UNAVAILABLE",
        message: "سامانه ثبت شماره موبایل فعلاً در دسترس نیست. لطفاً کمی بعد دوباره تلاش کنید.",
      },
      503,
    );
  }

  const body = await readJsonObject(request);
  if ("refusal" in body) return body.refusal;
  const { payload } = body;

  if (typeof payload.website === "string" && payload.website.length > 0) {
    return invalidRequest();
  }

  if (typeof payload.phone !== "string") {
    return jsonResponse(
      { code: "INVALID_PHONE", message: "لطفاً یک شماره موبایل معتبر وارد کنید." },
      400,
    );
  }

  const phoneE164 = normalizeIranianMobile(payload.phone);

  if (!phoneE164) {
    return jsonResponse(
      { code: "INVALID_PHONE", message: "لطفاً یک شماره موبایل معتبر وارد کنید." },
      400,
    );
  }

  if (payload.consent !== true) {
    return jsonResponse(
      {
        code: "CONSENT_REQUIRED",
        message:
          "برای عضویت، موافقت با دریافت دعوت‌نامه و خبرهای شروع آرومان از طریق پیامک لازم است.",
      },
      400,
    );
  }

  const clientIdentity = getClientNetworkIdentity(request);

  if (!clientIdentity) {
    return invalidRequest();
  }

  try {
    const ipHash = hashNetworkIdentifier(clientIdentity);
    const allowed = await registerRateLimitAttempt(ipHash);

    if (!allowed) return rateLimited();

    const userAgent = request.headers.get("user-agent")?.slice(0, 500) ?? null;
    await createSubscription({ phoneE164, ipHash, userAgent });

    return jsonResponse(
      {
        code: "REQUEST_ACCEPTED",
        message: "ممنون! شماره‌ات برای لیست دعوت آرومان دریافت شد.",
      },
      202,
    );
  } catch (error) {
    console.error("Waitlist subscription failed", { code: databaseErrorCode(error) });
    return jsonResponse(
      {
        code: "WAITLIST_UNAVAILABLE",
        message: "ثبت شماره موبایل انجام نشد. لطفاً کمی بعد دوباره تلاش کنید.",
      },
      503,
    );
  }
}
