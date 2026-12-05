import type { ChronicleData, Goal, Habit, ISODate, TimeFormat } from "../types";
import { computeGoalProgress, type GoalData, type GoalProgress } from "../goals";
import {
  evaluateDay,
  evaluateWeek,
  formatAmount,
  habitContext,
  habitMetric,
  habitSchedule,
  isActiveHabit,
  isAutomatic,
  type ActivityData,
  type HabitDay,
  type HabitWeek,
} from "../habit-engine";
import { round } from "../utils";
import { goalCapability, goalTypeOf, goalUnitWord } from "./capabilities";

/* ════════════════════════════════════════════════════════════════
   PROJECT INTENT — one activity, every target it moves
   After a save, what genuinely changed: each goal and habit is measured
   by its own engine on the records as they were and as they are now,
   and only a real difference is reported. Nothing is stored or added
   up here, so a record can't count twice: six hours in the journal is
   still one journal day, read by the weekly goal and the daily habit
   alike. Saving the same thing again changes nothing, and so says
   nothing; a correction downwards is reported plainly, without blame.
   ════════════════════════════════════════════════════════════════ */

export type ProgressState = Pick<ChronicleData, "goals" | "habits" | "journal" | "subjects" | "mocks" | "revisions" | "books" | "currentAffairs" | "reflections" | "mistakes" | "lifeLog" | "plans"> & {
  profile?: Pick<ChronicleData["profile"], "weekStart">;
};

export function goalDataOf(s: ProgressState): GoalData {
  return {
    journal: s.journal,
    subjects: s.subjects,
    mocks: s.mocks,
    revisions: s.revisions,
    books: s.books,
    currentAffairs: s.currentAffairs,
    reflections: s.reflections,
    mistakes: s.mistakes,
    lifeLog: s.lifeLog,
    plans: s.plans,
  };
}

export interface GoalImpact {
  goal: Goal;
  before: GoalProgress;
  after: GoalProgress;
  /** Crossed its target with this change. */
  reached: boolean;
  /** Went down, as after a correction. */
  decreased: boolean;
}

/** Active goals that measure themselves and whose number this change moved. */
export function goalImpacts(goals: Goal[], before: GoalData, after: GoalData, today: ISODate): GoalImpact[] {
  const out: GoalImpact[] = [];
  for (const goal of goals) {
    if (goal.status !== "Active" || goalCapability(goalTypeOf(goal)).tracking !== "auto") continue;
    const b = computeGoalProgress(goal, before, today);
    const a = computeGoalProgress(goal, after, today);
    if (b.current === a.current) continue;
    out.push({
      goal,
      before: b,
      after: a,
      reached: (b.pct ?? 0) < 100 && (a.pct ?? 0) >= 100,
      decreased: (a.current ?? 0) < (b.current ?? 0),
    });
  }
  return out;
}

export interface HabitImpact {
  habit: Habit;
  before: HabitDay;
  after: HabitDay;
  /** For habits kept over a week: the week, before and after. */
  week?: { before: HabitWeek; after: HabitWeek };
  /** Became done with this change. */
  completed: boolean;
  decreased: boolean;
}

/** Habits that fill in from records, whose day (or week) this change moved. */
export function habitImpacts(
  habits: Habit[],
  before: ActivityData & { profile?: ProgressState["profile"] },
  after: ActivityData & { profile?: ProgressState["profile"] },
  date: ISODate,
  today: ISODate,
): HabitImpact[] {
  const cb = habitContext(before, today);
  const ca = habitContext(after, today);
  const out: HabitImpact[] = [];
  for (const habit of habits) {
    if (!isActiveHabit(habit) || !isAutomatic(habit)) continue;
    const b = evaluateDay(habit, cb, date);
    const a = evaluateDay(habit, ca, date);
    const kind = habitSchedule(habit).kind;
    if (kind === "weekly" || kind === "weeklyTotal") {
      const wb = evaluateWeek(habit, cb, date);
      const wa = evaluateWeek(habit, ca, date);
      if (wb.achieved === wa.achieved && wb.done === wa.done && b.value === a.value) continue;
      out.push({ habit, before: b, after: a, week: { before: wb, after: wa }, completed: !wb.done && wa.done, decreased: wa.achieved < wb.achieved });
      continue;
    }
    if (b.value === a.value && b.done === a.done) continue;
    // Kept before and kept after: a different amount over the target changes nothing worth saying.
    if (b.done && a.done) continue;
    if (a.status === "before" || a.status === "paused") continue;
    out.push({ habit, before: b, after: a, completed: !b.done && a.done, decreased: (a.value ?? 0) < (b.value ?? 0) });
  }
  return out;
}

const fmt = (n: number | null) => (n == null ? "nothing" : String(round(n, 1)));

/** "Weekly study goal: 24 → 30 of 40 hours", or a neutral line for a correction. */
export function goalImpactLine(i: GoalImpact): string {
  const cap = goalCapability(goalTypeOf(i.goal));
  const target = i.after.target;
  const unit = goalUnitWord(cap, target, i.goal.unit);
  const pct = cap.percent;
  const value = (n: number | null) => (pct ? `${fmt(n)}%` : fmt(n));
  const of = target != null ? (pct ? ` (target ${target}%)` : ` of ${round(target, 1)}${unit ? ` ${unit}` : ""}`) : unit ? ` ${unit}` : "";
  if (i.decreased) return `${i.goal.title}: now ${value(i.after.current)}${of} after the correction`;
  return `${i.goal.title}: ${value(i.before.current)} → ${value(i.after.current)}${of}${i.reached ? " · target reached" : ""}`;
}

/** "Daily study: 6 of 6 h · completed", "Exercise: 2 of 3 days this week". */
export function habitImpactLine(i: HabitImpact, timeFormat: TimeFormat = "24h"): string {
  const m = habitMetric(i.habit);
  const kind = habitSchedule(i.habit).kind;
  if (i.week && kind === "weekly") {
    return `${i.habit.name}: ${i.week.after.achieved} of ${i.week.after.required} days this week${i.completed ? " · completed" : ""}`;
  }
  if (i.week && kind === "weeklyTotal") {
    const line = `${formatAmount(m, i.week.after.achieved)} of ${formatAmount(m, i.week.after.required)} this week`;
    return `${i.habit.name}: ${i.decreased ? `now ${line} after the correction` : line}${i.completed ? " · completed" : ""}`;
  }
  const a = i.after;
  if (a.value == null) return `${i.habit.name}: nothing recorded now`;
  const amount =
    m.compare === "atLeast" ? `${formatAmount(m, a.value)} of ${formatAmount(m, a.target)}` : formatAmount(m, a.value, timeFormat);
  if (i.decreased && !a.done) return `${i.habit.name}: now ${amount} after the correction`;
  return `${i.habit.name}: ${amount}${i.completed ? " · completed" : a.done ? " · done" : ""}`;
}

export interface ProgressFeedback {
  /** The most relevant lines, newly reached targets first. */
  lines: string[];
  /** How many more changed than the lines show. */
  more: number;
  goals: GoalImpact[];
  habits: HabitImpact[];
}

/**
 * What a save did to the student's goals and habits, from the store as it
 * was before the save and as it is after. Empty when nothing moved.
 */
export function progressFeedback(
  before: ProgressState,
  after: ProgressState,
  date: ISODate,
  today: ISODate,
  opts: { max?: number; timeFormat?: TimeFormat } = {},
): ProgressFeedback {
  const goals = goalImpacts(after.goals, goalDataOf(before), goalDataOf(after), today);
  const habits = habitImpacts(after.habits, before, after, date, today);
  const ranked = [
    ...goals.map((g) => ({ rank: g.reached ? 0 : g.decreased ? 2 : 1, line: goalImpactLine(g) })),
    ...habits.map((h) => ({ rank: h.completed ? 0 : h.decreased ? 2 : 1, line: habitImpactLine(h, opts.timeFormat) })),
  ].sort((a, b) => a.rank - b.rank);
  const max = opts.max ?? 3;
  return { lines: ranked.slice(0, max).map((r) => r.line), more: Math.max(0, ranked.length - max), goals, habits };
}
