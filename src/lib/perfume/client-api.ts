import { telegramApp } from "@/lib/mini-app/telegram";
import type { VisitEvent } from "./events";
import type { Perfume } from "./model";
import type { Draft } from "./store";

export type SaveOutcome =
  | { kind: "saved"; code: string; token: string }
  /** The request never got an answer. */
  | { kind: "offline" }
  /** The browser's ticket no longer fits; a number is needed again. */
  | { kind: "unknown" }
  | { kind: "bad-phone" }
  /** Telegram's word for the number could not be checked. */
  | { kind: "unconfirmed" }
  | { kind: "too-many" }
  | { kind: "failed" };

const TIMEOUT_MS = 15_000;

const payloadOf = ({ name, top, heart, base, amounts }: Perfume) => ({ name, top, heart, base, amounts });

async function send(url: string, method: "POST" | "PUT", body: object): Promise<SaveOutcome> {
  let response: Response;
  try {
    response = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    return { kind: "offline" };
  }

  const answer = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  if (response.ok && typeof answer.code === "string") {
    return { kind: "saved", code: answer.code, token: typeof answer.token === "string" ? answer.token : "" };
  }
  if (response.status === 429) return { kind: "too-many" };
  if (response.status === 404) return { kind: "unknown" };
  if (answer.code === "INVALID_PHONE") return { kind: "bad-phone" };
  return { kind: answer.code === "CONTACT_NOT_CONFIRMED" ? "unconfirmed" : "failed" };
}

/** A number typed here, or the contact that Telegram signed. */
type Owner = { phone: string } | { contact: string };

/** The server reads small requests only; a perfume matters more than who opened Telegram. */
const LAUNCH_DATA_MAX = 2_000;

export function savePerfume(perfume: Perfume, owner: Owner, website: string) {
  const telegram = telegramApp.get()?.launchData;
  return send("/api/perfumes", "POST", {
    ...owner,
    ...(telegram && telegram.length <= LAUNCH_DATA_MAX && { telegram }),
    consent: true,
    website,
    perfume: payloadOf(perfume),
  });
}

/** A kept perfume already has its number, so nothing can be wrong with that. */
type ChangeOutcome = Exclude<SaveOutcome, { kind: "bad-phone" | "unconfirmed" }>;

export async function updatePerfume(draft: Draft): Promise<ChangeOutcome> {
  if (!draft.ticket) return { kind: "unknown" };
  const { code, token } = draft.ticket;
  const outcome = await send(`/api/perfumes/${code}`, "PUT", { token, perfume: payloadOf(draft) });
  if (outcome.kind === "bad-phone" || outcome.kind === "unconfirmed") return { kind: "failed" };
  return outcome.kind === "saved" ? { ...outcome, token } : outcome;
}

/** Adds one to today's total. Nothing about the visitor is sent or kept. */
export function report(event: VisitEvent, once = true) {
  try {
    const key = `aroman.seen.${event}`;
    if (once && sessionStorage.getItem(key)) return;
    if (once) sessionStorage.setItem(key, "1");
    const body = new Blob([JSON.stringify({ event })], { type: "application/json" });
    navigator.sendBeacon("/api/events", body);
  } catch {
    // Counting is never worth an error.
  }
}
