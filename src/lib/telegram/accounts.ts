import "server-only";

import { readSecret } from "@/lib/server-secret";
import { getPool } from "@/lib/waitlist";
import { accountIn, contactIn, isWebAppKey, readSignedData } from "./signed-data";

/** Somebody may leave the Mini App open for hours before keeping a perfume. */
const LAUNCH_MAX_AGE_SECONDS = 24 * 60 * 60;
const CONTACT_MAX_AGE_SECONDS = 15 * 60;

function read(raw: unknown, maxAgeSeconds: number) {
  const key = readSecret("TELEGRAM_WEB_APP_KEY");
  return isWebAppKey(key) && typeof raw === "string" && raw ? readSignedData(raw, key, maxAgeSeconds) : null;
}

export function readAccount(raw: unknown) {
  const launch = read(raw, LAUNCH_MAX_AGE_SECONDS);
  return launch && accountIn(launch);
}

export function readContact(raw: unknown) {
  const signed = read(raw, CONTACT_MAX_AGE_SECONDS);
  return signed && contactIn(signed);
}

export async function linkPerfume(account: number, code: string, phoneConfirmed: boolean) {
  await getPool().query("SELECT public.aroman_link_telegram($1, $2, $3)", [account, code, phoneConfirmed]);
}

export async function readPerfumesOf(accounts: number[]) {
  const result = await getPool().query<Record<string, string>>(
    "SELECT * FROM public.aroman_telegram_perfumes($1::bigint[])",
    [accounts],
  );
  return result.rows;
}

export async function forgetAccount(account: number) {
  await getPool().query("SELECT public.aroman_forget_telegram($1)", [account]);
}
