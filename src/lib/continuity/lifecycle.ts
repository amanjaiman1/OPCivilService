import type { CoachDecision, CoachLog } from "../types";
import { latestDecisions } from "../coach";
import type { Recommendation } from "./types";

/* ════════════════════════════════════════════════════════════════
   ECHO CONTINUITY — what the student decided about a recommendation
   Decisions are the Study Coach's own records (CoachDecision, in the
   account's coach log, synced with everything else), read with the
   Coach's rule: the latest decision per recommendation id, and it holds
   only while the recommendation's evidence key is unchanged.

     no decision                → suggested
     accepted, same evidence    → shown, marked accepted (it isn't done)
     dismissed, same evidence   → hidden ("Not now")
     done or applied, same      → hidden
     any decision, new evidence → suggested again

   There is no snooze: the Coach's log has no such state, so none is
   offered. Echo-only recommendations have ids beginning "echo:" or
   "begin-"; those that stand on a Study Coach recommendation keep the
   Coach's own id and key, so one decision holds on both.
   ════════════════════════════════════════════════════════════════ */

export type DecisionStatus = CoachDecision["status"];

export function withDecisions(recs: Recommendation[], log: CoachLog | undefined): { shown: Recommendation[]; hidden: Recommendation[] } {
  const latest = latestDecisions(log);
  const shown: Recommendation[] = [];
  const hidden: Recommendation[] = [];
  for (const rec of recs) {
    const d = latest.get(rec.id);
    if (!d || d.fingerprint !== rec.fingerprint) {
      shown.push(rec);
      continue;
    }
    const marked = { ...rec, decision: { status: d.status, at: d.at } };
    if (d.status === "accepted") shown.push(marked);
    else hidden.push(marked);
  }
  return { shown, hidden };
}

/** The decision to record, through the store's own recordCoachDecision. */
export function decisionFor(rec: Pick<Recommendation, "id" | "title" | "fingerprint">, status: DecisionStatus): Omit<CoachDecision, "id" | "at"> {
  return { recId: rec.id, status, title: rec.title, fingerprint: rec.fingerprint };
}

/**
 * The same recommendation in a fresh list, if its evidence is unchanged;
 * null when it has gone or changed, so an action on a stale one isn't taken.
 */
export function stillCurrent(rec: Pick<Recommendation, "id" | "fingerprint">, fresh: Recommendation[]): Recommendation | null {
  const now = fresh.find((r) => r.id === rec.id);
  return now && now.fingerprint === rec.fingerprint ? now : null;
}
