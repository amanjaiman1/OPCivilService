import { prioritize } from "./priority";
import { goalProgress, lastRecorded, revisionPlannedAs, revisionWorkload, roadmapCommitments, type DayRecord } from "./selectors";
import type { ContextSnapshot, Recommendation } from "./types";

/* ════════════════════════════════════════════════════════════════
   ECHO CONTINUITY — the daily briefing
   Four questions, answered from the records and nothing else:

     What did I last record?    the last day before today with something
                                recorded (yesterday only when it was
                                yesterday), and today's so far
     What remains important?    revision due, today's planned work,
                                goals behind: each only when there is some
     What should I do next?     the priority engine's first recommendation
     Why?                       its reason, and the records behind it

   While the account's records are still loading the briefing says so
   and nothing else: a blank store is never read as an empty account.
   ════════════════════════════════════════════════════════════════ */

export interface Briefing {
  phase: "loading" | "ready";
  sync: ContextSnapshot["sync"];
  /** The last day before today with something recorded. */
  last: DayRecord | null;
  /** Today's record so far. */
  today: DayRecord | null;
  /** What remains, as counts the student can check; a count of zero is left out rather than shown. */
  important: { revisionDue: number; revisionOverdue: number; plannedToday: number; plannedOverdue: number; goalsBehind: number };
  /** The one to do next. */
  primary: Recommendation | null;
  /** At most two more. */
  others: Recommendation[];
  /** Put away by the student ("Not now") while their evidence is unchanged. */
  hidden: number;
  /** Nothing is recorded yet: the briefing offers a first step and claims no history. */
  isNew: boolean;
  /** Goals read from My Health, left out without the health permission. */
  withheldHealthGoals: number;
}

export function dailyBriefing(ctx: ContextSnapshot): Briefing {
  if (ctx.phase === "loading") {
    return { phase: "loading", sync: ctx.sync, last: null, today: null, important: { revisionDue: 0, revisionOverdue: 0, plannedToday: 0, plannedOverdue: 0, goalsBehind: 0 }, primary: null, others: [], hidden: 0, isNew: false, withheldHealthGoals: 0 };
  }
  const { today, last } = lastRecorded(ctx);
  const work = revisionWorkload(ctx);
  // Planned work that is one of the due revisions is counted once, as the revision.
  const planned = roadmapCommitments(ctx).dated.filter((c) => !revisionPlannedAs(c.item, work.due));
  const p = prioritize(ctx);
  const list = p.ranked.length ? p.ranked : p.firstSteps;
  const r = ctx.records;
  return {
    phase: "ready",
    sync: ctx.sync,
    last,
    today,
    important: {
      revisionDue: work.due.length,
      revisionOverdue: work.overdue,
      plannedToday: planned.filter((c) => c.due === "today").length,
      plannedOverdue: planned.filter((c) => c.due === "overdue").length,
      goalsBehind: goalProgress(ctx).filter((g) => g.health === "behind" || g.health === "atRisk").length,
    },
    primary: list[0] ?? null,
    others: list.slice(1, 3),
    hidden: p.hidden.length,
    isNew: r.journal.length + r.revisions.length + r.goals.length + r.plans.length === 0,
    withheldHealthGoals: ctx.withheld.healthGoals,
  };
}
