import type { ReasonCode } from "../types";

/* ════════════════════════════════════════════════════════════════
   PROJECT ECHO — the life of one approved action
   proposed → approved → applying → applied_locally → content_verified
   with the ways out at each step. "applied_locally" means the store
   holds the change and it was read back; "content_verified" means the
   cloud copy was read back too and holds the same record. Nothing is
   called verified before it was read back.
   ════════════════════════════════════════════════════════════════ */

export type LifecycleState =
  | "proposed"
  | "approved"
  | "applying"
  | "applied_locally"
  | "content_verified"
  | "verification_failed"
  | "already_applied"
  | "refused"
  | "failed"
  | "cancelled";

export const TRANSITIONS: Readonly<Record<LifecycleState, readonly LifecycleState[]>> = {
  proposed: ["approved", "refused"],
  approved: ["applying", "already_applied", "refused", "failed", "cancelled"],
  applying: ["applied_locally", "failed", "cancelled"],
  applied_locally: ["content_verified", "verification_failed"],
  content_verified: [],
  verification_failed: [],
  already_applied: [],
  refused: [],
  failed: [],
  cancelled: [],
};

export const TERMINAL: ReadonlySet<LifecycleState> = new Set(["content_verified", "verification_failed", "already_applied", "refused", "failed", "cancelled"]);

export class Lifecycle {
  state: LifecycleState = "proposed";
  readonly history: LifecycleState[] = ["proposed"];
  readonly reasons: ReasonCode[] = [];

  to(next: LifecycleState, reason?: ReasonCode): this {
    if (!TRANSITIONS[this.state].includes(next)) throw new Error(`Echo lifecycle: ${this.state} cannot become ${next}.`);
    this.state = next;
    this.history.push(next);
    if (reason && !this.reasons.includes(reason)) this.reasons.push(reason);
    return this;
  }

  /**
   * Ends the action wherever it is: cancelled when asked to stop, failed
   * while its write was running, refused before it started.
   */
  stop(reason: ReasonCode): this {
    if (TERMINAL.has(this.state)) return this;
    if (reason === "cancelled" && this.state !== "proposed") return this.to("cancelled", reason);
    return this.to(this.state === "applying" ? "failed" : "refused", reason);
  }

  /** Approved, but something it builds on failed while this run was writing. */
  fail(reason: ReasonCode): this {
    if (TERMINAL.has(this.state)) return this;
    return this.to("failed", reason);
  }
}
