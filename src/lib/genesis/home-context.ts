/* ════════════════════════════════════════════════════════════════
   PROJECT GENESIS — what Home reads
   Home owns nothing (docs/connected-ecosystem.md). These are small, pure
   readers over the records other modules keep, each built on that
   module's own engine: the journal's selectors, the Roadmap's counts, the
   Goal Engine's progress, the Habit Engine's day, the sleep helpers and
   the Performance Review's periods. Each one is computed from the slices
   it needs only, so a habit check-in never recounts a year of journal
   days. Nothing here writes, and nothing reads the Personal Diary's text.
   ════════════════════════════════════════════════════════════════ */

import type { Goal, Habit, ISODate, JournalEntry, LifeEntry, MockTest, PlanItem, Profile, Review, RevisionItem, RoadmapPlan } from "../types";
import { currentStreak, lastNDaysHours } from "../selectors";
import { daysBetween, fromISODate, round, toISODate } from "../utils";
import { activePlans, activitiesOf, currentPlans, milestonesOf, normalizeWeekStart, ownCounts, planName, weekStartOf, type ExecutionCounts } from "../roadmap";
import { byUrgency, computeGoalProgress, type GoalData, type GoalProgress } from "../goals";
import { countedSleepHours } from "../sleep";
import { findReviewFor, reviewPeriods } from "../review-builder";
import { isAutomatic, summarizeToday, type HabitToday } from "../habit-engine";

/* ── study ───────────────────────────────────────────────────── */

export interface StudyDay {
  date: ISODate;
  hours: number;
}

export interface StudyModel {
  today: ISODate;
  /** Hours recorded for today: what was written down, not proof of what was done. */
  todayHours: number;
  /** Today's entry by subject, most hours first. */
  todayBlocks: { subjectId: string; hours: number }[];
  /** The daily target from Settings; 0 when none is set. */
  target: number;
  /** The last fourteen days, oldest first, ending today. */
  last14: StudyDay[];
  /** The last seven days, oldest first: whether each has recorded study. */
  week: boolean[];
  /** Days with recorded study, ever. */
  daysStudied: number;
  /** Any study on record: hours, a mock or a revision pass (the first-entry notice's own test). */
  hasStudyEvidence: boolean;
  firstStudyDate: ISODate | null;
  /** The current run of consecutive days with recorded study (today counts once it has hours). */
  streak: number;
  /** Whether the streak's last day is today (otherwise yesterday). */
  streakIncludesToday: boolean;
  total14: number;
  studied14: number;
}

const r1 = (n: number) => round(n, 1);

export function studyModel(journal: JournalEntry[], mocks: MockTest[], revisions: RevisionItem[], today: ISODate, target: number): StudyModel {
  const end = fromISODate(today);
  const last14 = lastNDaysHours(journal, 14, end).map((d) => ({ date: d.date, hours: r1(d.hours || 0) }));
  const todayHours = last14[last14.length - 1]?.hours ?? 0;
  let first: ISODate | null = null;
  let days = 0;
  for (const e of journal) {
    if (!(e.totalHours > 0)) continue;
    days++;
    if (!first || e.date < first) first = e.date;
  }
  const hasStudyEvidence = days > 0 || mocks.length > 0 || revisions.some((r) => Boolean(r.passes?.length));
  const byId = new Map<string, number>();
  for (const e of journal) {
    if (e.date !== today) continue;
    for (const b of e.blocks ?? []) if (b?.subjectId && b.hours > 0) byId.set(b.subjectId, (byId.get(b.subjectId) ?? 0) + b.hours);
  }
  return {
    today,
    todayHours,
    todayBlocks: [...byId].map(([subjectId, hours]) => ({ subjectId, hours: r1(hours) })).sort((a, b) => b.hours - a.hours),
    target: target > 0 ? target : 0,
    last14,
    week: last14.slice(-7).map((d) => d.hours > 0),
    daysStudied: days,
    hasStudyEvidence,
    firstStudyDate: first,
    streak: currentStreak(journal, end),
    streakIncludesToday: todayHours > 0,
    total14: r1(last14.reduce((a, d) => a + d.hours, 0)),
    studied14: last14.filter((d) => d.hours > 0).length,
  };
}

/* ── revision ────────────────────────────────────────────────── */

export interface RevisionModel {
  total: number;
  /** Due today or earlier, as the revision queue counts them. */
  due: number;
  overdue: number;
  /** The soonest day something comes back, when nothing is due. */
  nextDue: ISODate | null;
  /** Every recorded pass, oldest first (an item revised before history was kept counts its last day). */
  passDates: ISODate[];
}

export function revisionModel(revisions: RevisionItem[], today: ISODate): RevisionModel {
  let due = 0;
  let overdue = 0;
  let nextDue: ISODate | null = null;
  const passDates: ISODate[] = [];
  for (const r of revisions) {
    if (r.nextDue <= today) due++;
    if (r.nextDue < today) overdue++;
    if (r.nextDue > today && (!nextDue || r.nextDue < nextDue)) nextDue = r.nextDue;
    const passes = r.passes?.length ? r.passes : r.lastRevised ? [r.lastRevised] : [];
    for (const p of passes) if (p <= today) passDates.push(p);
  }
  passDates.sort();
  return { total: revisions.length, due, overdue, nextDue, passDates };
}

/* ── the Roadmap ─────────────────────────────────────────────── */

export interface PlannedToday {
  planId: string;
  planName: string;
  item: PlanItem;
}

export interface PlanModel {
  /** The account uses the Roadmap: some plan isn't archived. */
  usesRoadmap: boolean;
  /** The week plan covering today, with its own activity counts. */
  week: { id: string; name: string; counts: ExecutionCounts; open: number } | null;
  /** Open activities planned for today in any active plan, high priority first. */
  dueToday: PlannedToday[];
  /** Where a new plan for this week would start. */
  weekStartDate: ISODate;
  /** Milestones marked reached, with the day they were. */
  milestonesReached: { planId: string; planName: string; item: PlanItem; on: ISODate }[];
}

const PRIORITY: Record<string, number> = { High: 0, Medium: 1, Low: 2 };
const isOpen = (i: PlanItem) => i.status === "notStarted" || i.status === "inProgress";

export function planModel(plans: RoadmapPlan[], today: ISODate, weekStart: number | undefined): PlanModel {
  const live = activePlans(plans);
  const { week } = currentPlans(plans, today);
  const counts = week ? ownCounts(plans, week, today) : null;
  const dueToday: PlannedToday[] = [];
  const milestonesReached: PlanModel["milestonesReached"] = [];
  for (const p of live) {
    for (const item of activitiesOf(p)) if (isOpen(item) && item.targetDate === today) dueToday.push({ planId: p.id, planName: planName(p), item });
    for (const item of milestonesOf(p)) {
      const on = item.status === "completed" ? item.completedOn ?? item.completedAt?.slice(0, 10) : undefined;
      if (on && on <= today) milestonesReached.push({ planId: p.id, planName: planName(p), item, on });
    }
  }
  dueToday.sort((a, b) => (PRIORITY[a.item.priority ?? "Medium"] ?? 1) - (PRIORITY[b.item.priority ?? "Medium"] ?? 1) || a.item.title.localeCompare(b.item.title));
  milestonesReached.sort((a, b) => b.on.localeCompare(a.on));
  return {
    usesRoadmap: live.length > 0,
    week: week && counts ? { id: week.id, name: planName(week), counts, open: activitiesOf(week).filter(isOpen).length } : null,
    dueToday,
    weekStartDate: weekStartOf(today, normalizeWeekStart(weekStart)),
    milestonesReached,
  };
}

/* ── Short Term Goals ────────────────────────────────────────── */

export interface GoalsModel {
  /** Every goal of any status. */
  count: number;
  /** Active goals with a target, measured by the Goal Engine, most urgent first. */
  active: GoalProgress[];
  /** Active, measured from records, and at or past the target: waiting to be marked complete. */
  ready: GoalProgress[];
  /** Goals marked complete, with the day they were, newest first. */
  completed: { goal: Goal; on: ISODate }[];
}

export function goalsModel(goals: Goal[], data: GoalData, today: ISODate): GoalsModel {
  const active = goals
    .filter((g) => g.status === "Active")
    .map((g) => computeGoalProgress(g, data, today))
    .filter((p) => p.target != null)
    .sort(byUrgency);
  return {
    count: goals.length,
    active,
    ready: active.filter((p) => p.readyToComplete),
    completed: goals
      .filter((g): g is Goal & { completedOn: ISODate } => g.status === "Completed" && Boolean(g.completedOn) && g.completedOn! <= today)
      .map((goal) => ({ goal, on: goal.completedOn }))
      .sort((a, b) => b.on.localeCompare(a.on)),
  };
}

/* ── My Habits ───────────────────────────────────────────────── */

export interface HabitsModel {
  /** Some habit isn't archived. */
  hasHabits: boolean;
  due: number;
  done: number;
  /** Habits you tick yourself (no record behind them) still open today. */
  openManual: { id: string; name: string }[];
}

export function habitsModel(habits: Habit[], list: HabitToday[]): HabitsModel {
  const s = summarizeToday(list);
  return {
    hasHabits: habits.some((h) => !h.archived),
    due: s.due,
    done: s.done,
    openManual: list.filter((t) => !t.done && !isAutomatic(t.habit)).map((t) => ({ id: t.habit.id, name: t.habit.name })),
  };
}

/* ── My Health ───────────────────────────────────────────────── */

export interface LifeModel {
  /** The person keeps sleep in My Health (every field is kept when none were chosen). */
  tracksSleep: boolean;
  /** Last night is written down: a bedtime and wake-up, or hours slept, for today. */
  sleepRecorded: boolean;
}

/**
 * A night belongs to the morning it ended (life-dashboard.md), so last
 * night is today's entry. The morning check-in's own test (sleep-gate) and
 * the coach briefing's (counted hours) are both accepted. No reading is
 * passed on: Home says only whether it's recorded.
 */
export function lifeModel(lifeLog: LifeEntry[], journal: JournalEntry[], today: ISODate, profile: Pick<Profile, "lifeFields">): LifeModel {
  const life = lifeLog.find((e) => e.date === today);
  const day = journal.find((e) => e.date === today);
  const recorded = Boolean(life && ((life.bedtime && life.wakeTime) || countedSleepHours(life) !== undefined)) || Boolean(day?.sleepTime && day?.wakeTime);
  return { tracksSleep: !profile.lifeFields || profile.lifeFields.includes("sleep"), sleepRecorded: recorded };
}

/* ── Performance Review ──────────────────────────────────────── */

export interface ReviewModel {
  /** The last week that has closed (Monday to Sunday, as Performance Review counts it). */
  lastWeek: { key: string; label: string } | null;
  /** Something was recorded in it, so there is something to review. */
  lived: boolean;
  /** A finished review already covers it. */
  written: boolean;
}

export function reviewModel(reviews: Review[], journal: JournalEntry[], today: ISODate): ReviewModel {
  const last = reviewPeriods("Weekly", today, 2)[1];
  if (!last) return { lastWeek: null, lived: false, written: false };
  const found = findReviewFor(reviews, last);
  return {
    lastWeek: { key: last.key, label: last.periodLabel },
    lived: journal.some((e) => e.date >= last.startDate && e.date <= last.endDate && e.totalHours > 0),
    written: Boolean(found && found.status !== "draft"),
  };
}

/* ── the stage of the journey ────────────────────────────────── */

/**
 * - `beginning`: nothing studied on record (no hours, mocks or revision
 *   passes), and no plan or goal yet. Home starts with one step.
 * - `direction`: some study recorded, under seven days of it, and the rest
 *   of the system not yet in use (fewer than two of: a plan, a goal, a habit
 *   kept by hand, a revision queue). Home suggests one next part of it.
 * - `motion`: seven days of recorded study, or two parts of the system in
 *   use. Everything Home has, and the Study Coach's suggestions.
 *
 * It depends on the records, never on the account's age, and it locks
 * nothing: every page stays one press away at every stage.
 */
export type HomeStage = "beginning" | "direction" | "motion";

export function homeStage(i: {
  study: Pick<StudyModel, "hasStudyEvidence" | "daysStudied">;
  plan: Pick<PlanModel, "usesRoadmap">;
  goals: Pick<GoalsModel, "count">;
  habits: Habit[];
  revisions: number;
}): HomeStage {
  if (!i.study.hasStudyEvidence && !i.plan.usesRoadmap && i.goals.count === 0) return "beginning";
  const keptByHand = i.habits.some((h) => !h.archived && Object.values(h.log ?? {}).some(Boolean));
  const parts = Number(i.plan.usesRoadmap) + Number(i.goals.count > 0) + Number(keptByHand) + Number(i.revisions > 0);
  if (i.study.daysStudied >= 7 || parts >= 2) return "motion";
  return "direction";
}

/* ── the exam ────────────────────────────────────────────────── */

export type ExamState = { kind: "none" } | { kind: "ahead"; days: number } | { kind: "today" } | { kind: "passed"; days: number };

const ISO = /^\d{4}-\d{2}-\d{2}$/;

/** Days to the exam from the settings, or why there's no countdown. */
export function examState(examDate: string | undefined, today: ISODate): ExamState {
  // A real calendar day only: "2027-13-45" would roll over into another date.
  if (!examDate || !ISO.test(examDate) || toISODate(fromISODate(examDate)) !== examDate) return { kind: "none" };
  const days = daysBetween(today, examDate);
  if (!Number.isFinite(days)) return { kind: "none" };
  if (days > 0) return { kind: "ahead", days };
  if (days === 0) return { kind: "today" };
  return { kind: "passed", days: -days };
}

/**
 * The day of the preparation, counted the way the rest of the app counts it
 * (the day view and the "Day accomplished" card): days since the start, and
 * never below 1. Null without a valid start, or a start still to come.
 */
export function journeyDay(startDate: string | undefined, today: ISODate): number | null {
  if (!startDate || !ISO.test(startDate)) return null;
  const d = daysBetween(startDate, today);
  return Number.isFinite(d) && d >= 0 ? Math.max(1, d) : null;
}
