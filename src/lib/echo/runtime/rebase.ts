import { hashValue } from "../hash";
import type { ActionProposal, EchoResult, RecordOperation } from "../types";

/* ════════════════════════════════════════════════════════════════
   PROJECT ECHO — carrying a yes over to records that moved
   A signed-in account's save can find the records changed since the
   review was shown: another device saved first (the server's version
   check), or a record no longer looks as it did (a precondition). The
   same words are then worked out again on the records as they are now,
   with the same request id, so every unchanged change keeps its
   idempotency key and still can't apply twice.

   The person's earlier yes carries over to that new result only when it
   can't mean anything different: every change they approved is there
   again with the same key, the same record, the same action and the
   same amount, and each is an addition (study time added, text
   appended, a record created that still doesn't exist), so applying it
   on top of what the other device did is exactly what they asked for:
   180 minutes, plus 30 from one device, plus 45 from this one, is 255.
   Nothing new may need their attention, the account mustn't have been
   restored since, and nothing else they hadn't approved comes with it.
   Otherwise the new result is shown and they confirm again.
   ════════════════════════════════════════════════════════════════ */

/** Changes whose meaning doesn't depend on what the record held: they add to it. */
const ADDITIVE: ReadonlySet<RecordOperation> = new Set(["increment", "append", "create"]);

export type CarryOver =
  /** Approve these in the new result: the same changes on the records as they are now. */
  | { kind: "carry"; ids: string[] }
  /** Everything approved is already in the account: nothing to save. */
  | { kind: "done" }
  /** Show the new result; the person confirms again. */
  | { kind: "confirm"; why: "changed" | "not_additive" | "attention" | "recovered" };

const sameDelta = (a: ActionProposal, b: ActionProposal) => hashValue(a.delta) === hashValue(b.delta) && hashValue(a.unit) === hashValue(b.unit);

/**
 * Whether the person's approval of `approvedIds` in `previous` carries over
 * to `next`, the same request worked out again. `recovered`: the account was
 * restored from a backup between the two (its recovery count rose).
 */
export function carryOver(previous: EchoResult, approvedIds: readonly string[], next: EchoResult, recovered: boolean): CarryOver {
  if (recovered) return { kind: "confirm", why: "recovered" };
  if (next.status === "refused" || next.status === "cancelled" || next.status === "stale_account") return { kind: "confirm", why: "changed" };
  if (next.requestId !== previous.requestId || next.scope.accountId !== previous.scope.accountId) return { kind: "confirm", why: "changed" };
  const byKey = new Map(next.proposals.map((p) => [p.idempotencyKey, p] as const));
  const before = new Map(previous.proposals.map((p) => [p.proposalId, p] as const));
  const ids: string[] = [];
  for (const id of approvedIds) {
    const p = before.get(id);
    if (!p) return { kind: "confirm", why: "changed" };
    const n = byKey.get(p.idempotencyKey);
    if (!n) return { kind: "confirm", why: "changed" };
    // Saved meanwhile (by an earlier try of this same request): nothing more to do for it.
    if (n.state === "noop" && n.reasons.includes("already_applied")) continue;
    if (n.state !== "valid" || !n.params) return { kind: "confirm", why: "attention" };
    if (!ADDITIVE.has(p.operation) || n.operation !== p.operation) return { kind: "confirm", why: "not_additive" };
    if (n.action !== p.action || n.recordKey !== p.recordKey || n.fieldId !== p.fieldId || n.sensitive !== p.sensitive || !sameDelta(p, n)) return { kind: "confirm", why: "changed" };
    if (n.warnings.some((w) => !p.warnings.includes(w))) return { kind: "confirm", why: "attention" };
    ids.push(n.proposalId);
  }
  if (!ids.length) return { kind: "done" };
  // Only what was approved, and everything it builds on was approved too.
  const chosen = new Set(ids);
  const nextById = new Map(next.proposals.map((p) => [p.proposalId, p] as const));
  for (const id of ids) {
    for (const d of nextById.get(id)!.dependsOn) {
      const dep = nextById.get(d);
      if (!dep) return { kind: "confirm", why: "changed" };
      if (!chosen.has(d) && !(dep.state === "noop" && dep.reasons.includes("already_applied"))) return { kind: "confirm", why: "changed" };
    }
  }
  return { kind: "carry", ids };
}
