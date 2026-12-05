import type { PlannedOperation } from "@/lib/echo/types";
import type { PlanChange } from "@/lib/continuity/planner";
import type { Goal, JournalEntry, RevisionItem, RoadmapPlan } from "@/lib/types";
import { rowsOf } from "@/lib/continuity/saves";

/* ECHO CONTINUITY · HORIZON — a plan's changes as Echo's planned operations (lib/echo/types.ts).
   The planner (lib/continuity) can't import Echo's engine, so the one translation lives here, in
   Echo's own components. Each operation keeps the record as the plan saw it, so Echo leaves out any
   change whose record has moved on since (`changed_since_plan`), and its words are the review's. */

export function plannedOperations(changes: readonly PlanChange[]): PlannedOperation[] {
  return changes.map((c): PlannedOperation => {
    switch (c.kind) {
      case "createWeekPlan":
        return { kind: "roadmap.plan.create", level: "week", at: c.at, words: c.label };
      case "addActivity":
        return { kind: "roadmap.item.create", planId: c.planId, title: c.title, ...(c.subjectId ? { subjectId: c.subjectId } : {}), targetDate: c.date, words: c.label };
      case "dateActivity":
        return { kind: "roadmap.item.update", planId: c.planId, itemId: c.itemId, targetDate: c.date, expected: { title: c.title, status: c.status, ...(c.from ? { targetDate: c.from } : {}) }, words: c.label };
      case "moveRevision":
        return { kind: "revision.item.reschedule", itemId: c.itemId, nextDue: c.date, expectedNextDue: c.from, words: c.label };
      case "changeGoal":
        return c.field === "target"
          ? { kind: "goal.update", goalId: c.goalId, target: c.to as number, expected: { target: (c.from as number | null) ?? null, deadline: null }, words: c.label }
          : { kind: "goal.update", goalId: c.goalId, deadline: c.to as string, expected: { target: null, deadline: (c.from as string | null) ?? null }, words: c.label };
      case "studyRows":
        return { kind: "journal.study.rows", date: c.date, subjectId: c.subjectId, rows: c.rows.map((r) => ({ ...r })), expected: c.expected.map((r) => ({ ...r })), words: c.label };
    }
  });
}

/** The review's words for a plan: one line per change, as Echo reads them back. */
export function plannedWords(changes: readonly PlanChange[]): string {
  return changes.map((c) => c.label).join("\n");
}

/** The records a saved plan is read back from. */
export interface RecordsLike {
  plans: RoadmapPlan[];
  revisions: RevisionItem[];
  goals: Goal[];
  /** For corrections and undo of study. */
  journal?: JournalEntry[];
}

/** Whether the records hold a change. */
export function changeHolds(c: PlanChange, r: RecordsLike): boolean {
  switch (c.kind) {
    case "createWeekPlan":
      return r.plans.some((p) => p.level === "week" && p.start <= c.at && c.at <= p.end && !p.archivedAt);
    case "addActivity":
      return r.plans.some((p) => p.start <= c.date && c.date <= p.end && (p.items ?? []).some((i) => i.title === c.title && i.targetDate === c.date));
    case "dateActivity":
      return r.plans.some((p) => p.id === c.planId && (p.items ?? []).some((i) => i.id === c.itemId && i.targetDate === c.date));
    case "moveRevision":
      return r.revisions.some((x) => x.id === c.itemId && x.nextDue === c.date);
    case "changeGoal":
      return r.goals.some((g) => g.id === c.goalId && (c.field === "target" ? g.target === c.to : g.deadline === c.to));
    case "studyRows": {
      const now = rowsOf(r.journal?.find((e) => e.date === c.date), c.subjectId);
      return now.length === c.rows.length && now.every((x, i) => Math.abs(x.hours - c.rows[i].hours) < 1e-6 && (x.topics ?? []).join("\u0000") === (c.rows[i].topics ?? []).join("\u0000"));
    }
  }
}

