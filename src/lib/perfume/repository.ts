import "server-only";

import { getPool } from "@/lib/waitlist";
import { NOTES } from "./catalog";
import type { VisitEvent } from "./events";
import { parsePerfume, type Perfume } from "./model";
import { hashEditToken, newEditToken, newPerfumeCode } from "./secrets";

const CODE_ATTEMPTS = 5;

const columns = (perfume: Perfume) => [
  perfume.name,
  perfume.top,
  perfume.heart,
  perfume.base,
  perfume.amounts.top,
  perfume.amounts.heart,
  perfume.amounts.base,
];

/** False once this visitor has done the same thing `limit` times in ten minutes. */
export async function withinLimit(key: string, limit: number) {
  const result = await getPool().query<{ attempts: number }>(
    "SELECT public.aroman_count_attempt($1) AS attempts",
    [key],
  );
  return result.rows[0].attempts <= limit;
}

export async function countEvent(event: VisitEvent | "perfume_save") {
  await getPool().query("SELECT public.aroman_count_event($1)", [event]);
}

type SaveInput = {
  phoneE164: string;
  ipHash: string;
  userAgent: string | null;
  perfume: Perfume;
};

export async function savePerfume({ phoneE164, ipHash, userAgent, perfume }: SaveInput) {
  const token = newEditToken();

  for (let attempt = 0; attempt < CODE_ATTEMPTS; attempt++) {
    const code = newPerfumeCode();
    const result = await getPool().query<{ saved: boolean }>(
      "SELECT public.aroman_save_perfume($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12) AS saved",
      [phoneE164, ipHash, userAgent, code, hashEditToken(token), ...columns(perfume)],
    );
    if (result.rows[0].saved) return { code, token };
  }

  throw new Error("No free perfume code was found");
}

/** False when the code and the token do not belong together. */
export async function updatePerfume(code: string, token: string, perfume: Perfume) {
  const result = await getPool().query<{ updated: boolean }>(
    "SELECT public.aroman_update_perfume($1, $2, $3, $4, $5, $6, $7, $8, $9) AS updated",
    [code, hashEditToken(token), ...columns(perfume)],
  );
  return result.rows[0].updated;
}

export async function readPerfume(code: string): Promise<Perfume | null> {
  const result = await getPool().query<Record<string, string>>(
    "SELECT * FROM public.aroman_read_perfume($1)",
    [code],
  );
  const row = result.rows[0];
  if (!row) return null;

  return parsePerfume(
    {
      name: row.name,
      top: row.top_note,
      heart: row.heart_note,
      base: row.base_note,
      amounts: { top: row.top_amount, heart: row.heart_amount, base: row.base_amount },
    },
    NOTES,
  );
}
