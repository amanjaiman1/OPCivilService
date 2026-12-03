import type { EchoAccountData, EchoReceipt } from "./types";

/* ════════════════════════════════════════════════════════════════
   PROJECT ECHO'S ACCOUNT DATA — the rules, shared
   What the account keeps for Echo in `profile.echo`: the words the
   person confirmed mean their records, and receipts of the changes
   Echo applied. The store writes them; Echo reads the same limits, so
   both agree on what is kept. See docs/echo/DURABLE_IDEMPOTENCY.md.
   ════════════════════════════════════════════════════════════════ */

/** The most aliases an account keeps, and the most receipts and for how long. */
export const ECHO_ALIAS_LIMIT = 200;
export const ECHO_RECEIPT_LIMIT = 200;
export const ECHO_RECEIPT_DAYS = 7;

/** Echo's data with receipts added and the old ones let go, newest last. Pure; the store and the tests share it. */
export function withEchoReceipts(data: EchoAccountData | undefined, receipts: EchoReceipt[], now: string): EchoAccountData {
  const cutoff = Date.parse(now) - ECHO_RECEIPT_DAYS * 86_400_000;
  const byId = new Map<string, EchoReceipt>();
  for (const r of [...(data?.receipts ?? []), ...receipts]) if (!byId.has(r.id)) byId.set(r.id, r);
  const kept = [...byId.values()]
    .filter((r) => !Number.isFinite(cutoff) || !Number.isFinite(Date.parse(r.at)) || Date.parse(r.at) >= cutoff)
    .sort((a, b) => a.at.localeCompare(b.at) || a.id.localeCompare(b.id))
    .slice(-ECHO_RECEIPT_LIMIT);
  return { ...(data ?? { v: 1 }), v: 1, receipts: kept };
}

/** The receipt for one idempotency key, if the account holds it. */
export function receiptFor(data: EchoAccountData | undefined, key: string): EchoReceipt | undefined {
  return data?.receipts?.find((r) => r.id === key);
}
