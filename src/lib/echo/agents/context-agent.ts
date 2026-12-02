import { buildContext, type ContextRefusal, type EchoContext, type EchoSnapshot } from "../context";
import type { PersonalAlias } from "../personalization";
import type { AnchorKind, EchoRequest, NormalizedInput } from "../types";

/* ════════════════════════════════════════════════════════════════
   THE CONTEXT AGENT
   Builds the account context for one request from the snapshot the
   host passes in, and refuses a snapshot from any account but the
   request's own. It runs twice at most: first without health readings,
   to give the Language Agent the account's names; then, only if the
   request may read health data and a clause needs it (a reading or a
   night), with the Life Dashboard loaded. The diary is never loaded.
   ════════════════════════════════════════════════════════════════ */

const HEALTH_ANCHORS: AnchorKind[] = ["run", "walk", "water", "exercise", "meditation", "screen", "weight", "deepWork", "sleep", "wake"];

/** Whether any clause is about a Life Dashboard reading or a night. */
export function needsHealth(input: NormalizedInput | null): boolean {
  return Boolean(input?.clauses.some((c) => c.anchors.some((a) => HEALTH_ANCHORS.includes(a.kind))));
}

export function contextFor(request: EchoRequest, snapshot: EchoSnapshot, personal: PersonalAlias[], input: NormalizedInput | null): EchoContext | ContextRefusal {
  return buildContext(request, snapshot, { needsHealth: needsHealth(input), personal });
}
