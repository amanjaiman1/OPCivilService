import type { SupabaseClient } from "@supabase/supabase-js";

/* ════════════════════════════════════════════════════════════════
   CHOSEN RECORDS FROM THE CLOUD
   A read-back after a save needs a few records, not the account:
   chronicle_records (supabase/migrations/20261227120000_…) returns the
   caller's own records by key (journal:<date>, habit:<id>, …), at most
   64 per call, and nothing else. Echo reads back what it wrote; Focus
   reads back the journal days a credit touched.

   "missing" means the function isn't on this project yet (its
   migration hasn't been run): the caller may then read the whole copy,
   as before the release. Every other failure is just that.
   ════════════════════════════════════════════════════════════════ */

export type RecordsAnswer =
  | { ok: true; version: number | null; records: Record<string, unknown> }
  | { ok: false; reason: "network" | "missing" | "refused" | "signed_out" };

export const RECORDS_PER_CALL = 64;

export async function chronicleRecords(client: SupabaseClient, accountId: string, keys: readonly string[]): Promise<RecordsAnswer> {
  const unique = [...new Set(keys)];
  if (!unique.length) return { ok: true, version: null, records: {} };
  try {
    const { data } = await client.auth.getSession();
    if (data.session?.user.id !== accountId) return { ok: false, reason: "signed_out" };
  } catch {
    return { ok: false, reason: "signed_out" };
  }
  const records: Record<string, unknown> = {};
  let version: number | null = null;
  for (let i = 0; i < unique.length; i += RECORDS_PER_CALL) {
    let answer: { data: unknown; error: { message?: string; code?: string } | null; status: number };
    try {
      answer = await client.rpc("chronicle_records", { p_keys: unique.slice(i, i + RECORDS_PER_CALL) });
    } catch {
      return { ok: false, reason: "network" };
    }
    const { data, error, status } = answer;
    if (error) {
      if (["42883", "PGRST202"].includes(error.code ?? "")) return { ok: false, reason: "missing" };
      if (status === 0 || status === 429 || status >= 500 || /fetch|network|load failed/i.test(error.message ?? "")) return { ok: false, reason: "network" };
      return { ok: false, reason: "refused" };
    }
    const body = data as { version?: unknown; records?: unknown } | null;
    if (!body || !body.records || typeof body.records !== "object" || Array.isArray(body.records)) return { ok: false, reason: "refused" };
    Object.assign(records, body.records);
    const v = Number(body.version);
    if (Number.isSafeInteger(v)) version = v;
  }
  return { ok: true, version, records };
}
