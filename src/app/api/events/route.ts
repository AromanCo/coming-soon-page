import { databaseErrorCode, invalidRequest, readJsonObject } from "@/lib/api-request";
import { getClientNetworkIdentity } from "@/lib/client-ip";
import { VISIT_EVENTS } from "@/lib/perfume/events";
import { countEvent, withinLimit } from "@/lib/perfume/repository";
import { hashNetworkIdentifier, isWaitlistConfigured } from "@/lib/waitlist";

export const runtime = "nodejs";

const EVENTS_PER_TEN_MINUTES = 300;

/** Counts a step and stores nothing about who took it. Never worth an error on screen. */
export async function POST(request: Request) {
  const body = await readJsonObject(request);
  if ("refusal" in body) return body.refusal;

  const event = VISIT_EVENTS.find((known) => known === body.payload.event);
  const clientIdentity = getClientNetworkIdentity(request);
  if (!event || !clientIdentity) return invalidRequest();

  if (isWaitlistConfigured()) {
    try {
      const key = hashNetworkIdentifier(`event:${clientIdentity}`);
      if (await withinLimit(key, EVENTS_PER_TEN_MINUTES)) await countEvent(event);
    } catch (error) {
      console.error("Visit count failed", { code: databaseErrorCode(error) });
    }
  }

  return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
}
