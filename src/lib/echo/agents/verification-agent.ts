import { recordFor } from "../context";
import { hashValue } from "../hash";
import type { ActionProposal, DiagnosticEvent, EchoResult, ReasonCode } from "../types";
import type { DistributionResult, Outcome, SyntheticTarget } from "./distribution-agent";
import { byChangeKey } from "./distribution-agent";
import { holds, scopeOf, writeIsClean, type ReadState } from "./readback";

/* ════════════════════════════════════════════════════════════════
   THE VERIFICATION AGENT
   Reads every written record back and compares it, field by field,
   with what was approved: the value is the proposed one (study time to
   a hundredth of a minute), and nothing else in the record, or in the
   records beside it, changed except what the app derives from it (the
   day's total, the night's hours, a book's status). Then, when the
   target can, it pushes to the cloud (pending_sync → cloud_synchronized)
   and reads the cloud's copy back: only a record the cloud holds as the
   device does is `content_verified`. A cloud copy that differs after the
   push means another change reached the same record at the same time:
   `conflicted`, for the person to look at, never silently "verified".
   ════════════════════════════════════════════════════════════════ */

export type LocalCheck = "verified" | "mismatch" | "superseded";
export type RemoteCheck = "verified" | "mismatch" | "not_confirmed" | "not_available";

export interface VerifiedOutcome extends Outcome {
  local?: LocalCheck;
  remote?: RemoteCheck;
}

export interface VerifyInput {
  result: EchoResult;
  target: SyntheticTarget;
  distribution: DistributionResult;
}

export interface VerificationResult {
  outcomes: VerifiedOutcome[];
  diagnostics: DiagnosticEvent[];
}

export async function verify({ target, distribution }: VerifyInput): Promise<VerificationResult> {
  const diagnostics: DiagnosticEvent[] = [];
  const outcomes = distribution.outcomes.map((o) => ({ ...o }) as VerifiedOutcome);
  const byId = new Map(outcomes.map((o) => [o.proposalId, o] as const));
  const writtenOf = new Map<string, string>();
  for (const w of distribution.writes) for (const [id, key] of w.written) writtenOf.set(id, key);
  const fail = (o: VerifiedOutcome, reason: ReasonCode) => {
    o.local = "mismatch";
    if (o.lifecycle.state === "applied_locally") o.lifecycle.to("verification_failed", reason);
  };

  // ── read back from the store ────────────────────────────────
  const state = target.store.getState() as unknown as ReadState;
  for (const write of distribution.writes) {
    const clean = writeIsClean(write, state);
    // The last proposal on each value is the one the record should hold.
    const last = new Map<string, ActionProposal>();
    for (const p of [...write.proposals].sort(byChangeKey)) last.set(`${p.recordKey}|${scopeOf(p)}`, p);
    for (const p of write.proposals) {
      const o = byId.get(p.proposalId)!;
      const final = last.get(`${p.recordKey}|${scopeOf(p)}`)!;
      if (!clean) fail(o, "content_mismatch");
      else if (final.proposalId !== p.proposalId) o.local = holds(final, state, writtenOf.get(final.proposalId)) ? "superseded" : (fail(o, "content_mismatch"), "mismatch");
      else if (holds(p, state, writtenOf.get(p.proposalId))) o.local = "verified";
      else fail(o, "content_mismatch");
    }
  }

  // ── then the cloud ──────────────────────────────────────────
  const written = outcomes.filter((o) => o.lifecycle.state === "applied_locally");
  if (written.length) {
    if (!target.flush || !target.readRemote) {
      for (const o of written) o.remote = "not_available";
    } else {
      for (const o of written) o.lifecycle.to("pending_sync");
      let confirmed = false;
      try {
        confirmed = await target.flush();
      } catch {
        confirmed = false;
      }
      if (!confirmed) {
        // Still on the device, waiting for the cloud: the sync engine sends it later.
        for (const o of written) {
          o.remote = "not_confirmed";
          o.lifecycle.note("cloud_not_confirmed");
        }
      } else {
        for (const o of written) o.lifecycle.to("cloud_synchronized");
        const remote = (await target.readRemote().catch(() => null)) as ReadState | null;
        const now = target.store.getState() as unknown as ReadState;
        for (const o of written) {
          const p = o.proposal!;
          if (!remote) {
            o.remote = "not_confirmed";
            o.lifecycle.note("cloud_not_confirmed");
            continue;
          }
          const key = writtenOf.get(p.proposalId) || p.recordKey!;
          let same: boolean;
          if (key.startsWith("diary:")) same = holds(p, remote);
          else {
            // The cloud holds the very record the device does, and with it the approved value.
            const recordSame = hashValue(recordFor(remote, key) ?? null) === hashValue(recordFor(now, key) ?? null);
            same = recordSame && (o.local === "superseded" || holds(p, remote, writtenOf.get(p.proposalId)));
          }
          if (same) {
            o.remote = "verified";
            o.lifecycle.to("content_verified");
          } else {
            o.remote = "mismatch";
            o.lifecycle.to("conflicted", "concurrent_change");
          }
        }
      }
    }
  }
  for (const s of ["content_verified", "cloud_synchronized", "pending_sync", "applied_locally", "conflicted", "verification_failed"] as const) {
    const n = outcomes.filter((o) => o.lifecycle.state === s).length;
    if (n) diagnostics.push({ stage: "verification", code: s, count: n });
  }
  return { outcomes, diagnostics };
}
