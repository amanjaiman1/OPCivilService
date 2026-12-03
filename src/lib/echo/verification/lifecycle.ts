import type { ReasonCode } from "../types";

/* ════════════════════════════════════════════════════════════════
   PROJECT ECHO — the life of one approved action

     proposed → validated → approved → applying → applied_locally
              → pending_sync → cloud_synchronized → content_verified

   with the ways out at each step. "validated": the proposal passed the
   app's rules and may be approved. "applied_locally": the store holds
   the change and it was read back. "pending_sync": waiting for the
   cloud; it stays here when the push isn't confirmed, and the sync
   engine sends it later. "cloud_synchronized": the cloud confirmed the
   push. "content_verified": the cloud's copy was read back and holds
   the same record. "conflicted": the cloud's copy differs from the
   device's after the push, so another change reached the record at the
   same time and the person should look at it. Nothing is called
   verified before it was read back.

   For a signed-in account (an account target) "applied_locally" is the
   working copy the save is built from, never the account itself; then
   "pending_sync" while the server decides, "cloud_synchronized" once it
   saved, "already_applied" when it says an earlier try already did, and
   "failed" when nothing was saved.
   ════════════════════════════════════════════════════════════════ */

export type LifecycleState =
  | "proposed"
  | "validated"
  | "approved"
  | "applying"
  | "applied_locally"
  | "pending_sync"
  | "cloud_synchronized"
  | "content_verified"
  | "conflicted"
  | "verification_failed"
  | "already_applied"
  | "refused"
  | "failed"
  | "cancelled";

export const TRANSITIONS: Readonly<Record<LifecycleState, readonly LifecycleState[]>> = {
  proposed: ["validated", "refused"],
  validated: ["approved", "refused"],
  approved: ["applying", "already_applied", "refused", "failed", "cancelled"],
  applying: ["applied_locally", "failed", "cancelled"],
  // A signed-in account's save runs on a working copy first (account targets): from there it is
  // saved, found saved already (an earlier try went through), or not saved at all.
  applied_locally: ["pending_sync", "verification_failed", "already_applied", "failed"],
  pending_sync: ["cloud_synchronized", "already_applied", "failed"],
  cloud_synchronized: ["content_verified", "conflicted"],
  content_verified: [],
  conflicted: [],
  verification_failed: [],
  already_applied: [],
  refused: [],
  failed: [],
  cancelled: [],
};

export const TERMINAL: ReadonlySet<LifecycleState> = new Set(["content_verified", "conflicted", "verification_failed", "already_applied", "refused", "failed", "cancelled"]);

/** States in which the change is in the account (on this device at least). */
export const APPLIED: ReadonlySet<LifecycleState> = new Set(["applied_locally", "pending_sync", "cloud_synchronized", "content_verified", "conflicted", "already_applied"]);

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

  /** Adds a reason without changing the state ("the cloud hasn't confirmed it yet"). */
  note(reason: ReasonCode): this {
    if (!this.reasons.includes(reason)) this.reasons.push(reason);
    return this;
  }

  /**
   * Ends the action wherever it is: cancelled when asked to stop, failed
   * while its write was running, refused before it started.
   */
  stop(reason: ReasonCode): this {
    if (TERMINAL.has(this.state)) return this;
    if (reason === "cancelled" && this.state !== "proposed" && this.state !== "validated") return this.to("cancelled", reason);
    return this.to(this.state === "applying" ? "failed" : "refused", reason);
  }

  /** Approved, but something it builds on failed while this run was writing. */
  fail(reason: ReasonCode): this {
    if (TERMINAL.has(this.state)) return this;
    return this.to("failed", reason);
  }
}
