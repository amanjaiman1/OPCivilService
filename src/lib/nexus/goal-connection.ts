import type { Goal, GoalMetric, ISODate } from "../types";
import { computeGoalProgress, metricDef, type GoalData, type GoalProgress } from "../goals";
import { recognizeIntent } from "../intent/recognize";

/* ════════════════════════════════════════════════════════════════
   PROJECT NEXUS — connecting a goal you keep by hand
   A goal saved before DoOrDie could measure it ("Run 50 km this month",
   updated by hand) can be connected to the record that now measures it.
   This only works out the offer: what would measure it and both
   figures, before and after, from the engines. Nothing changes until
   the student says yes, and a yes keeps every number they typed in
   the goal's history (current and progressLog stay on the record), so
   switching back to tracking by hand restores them.
   ════════════════════════════════════════════════════════════════ */

export interface ConnectionOffer {
  metric: GoalMetric;
  /** "My Health". */
  source: string;
  /** The goal as it stands, tracked by hand. */
  before: GoalProgress;
  /** The goal as the records would measure it. */
  after: GoalProgress;
  /** The goal as it would be saved: the same goal, measured. */
  goal: Goal;
}

const UNIT_WORDS: Record<string, RegExp> = {
  km: /^(?:km|kms|kilomet(?:er|re)s?)$/,
  hrs: /^(?:h|hr|hrs|hours?)$/,
  min: /^(?:m|min|mins|minutes?)$/,
  L: /^(?:l|ltrs?|litres?|liters?)$/,
};

/** Whether a goal's own unit says the same as the metric's (a goal in "lectures" can't become kilometres). */
export function unitFits(unit: string | undefined, metric: GoalMetric): boolean {
  const own = (unit ?? "").trim().toLowerCase();
  if (!own) return true;
  const want = metricDef(metric).unit;
  const words = UNIT_WORDS[want];
  if (words) return words.test(own);
  // A count ("topics", "mocks"): the same noun, singular or plural.
  return own.replace(/s$/, "") === want.replace(/s$/, "");
}

/**
 * The connection a hand-kept goal could make, or null: it isn't hand-kept,
 * has no target, isn't active, its words name nothing the records measure,
 * its unit says something else, or the measure needs a subject it doesn't name.
 */
export function connectionOffer(goal: Goal, data: GoalData, today: ISODate, subjects: { id: string; name: string }[]): ConnectionOffer | null {
  if ((goal.metric ?? "manual") !== "manual" || !(typeof goal.target === "number" && goal.target > 0) || goal.status !== "Active") return null;
  const r = recognizeIntent(goal.title, { entity: "goal", today, subjects, answer: { keep: true } });
  if (!r.goal || r.goal.tracking !== "auto" || (r.clarify && r.clarify.id !== "range")) return null;
  const metric = r.goal.metric;
  const def = metricDef(metric);
  const subjectId = r.subjectId ?? goal.linkedSubjectId;
  if (def.needsSubject && !subjectId) return null;
  if (!unitFits(goal.unit, metric)) return null;
  // Everything else stays as saved, the typed figure and its history included, so switching back restores them.
  const connected: Goal = { ...goal, metric, ...(def.needsSubject && subjectId ? { linkedSubjectId: subjectId } : {}) };
  return { metric, source: def.source, before: computeGoalProgress(goal, data, today), after: computeGoalProgress(connected, data, today), goal: connected };
}
