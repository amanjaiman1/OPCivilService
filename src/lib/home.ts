/* ════════════════════════════════════════════════════════════════
   HOME'S FIGURES
   Every number and status line on Home, worked out from the account's
   records. The web dashboard (components/dashboard/widgets.tsx and the
   panels beside it) and the native Home both read them from here, so the
   two can never show different numbers for the same day.

   Each function takes the clock it needs: `now` where Home reads the
   time, `today` where it reads the shared calendar day. Nothing here
   reads the clock itself.
   ════════════════════════════════════════════════════════════════ */

import { buildRecommendations, visibleRecommendations, type CoachInput, type ShownRecommendation } from "./coach";
import { byUrgency, computeGoalProgress, type GoalData, type GoalProgress } from "./goals";
import { summarizeToday, todayHabits, type HabitContext, type HabitToday, type TodaySummary } from "./habit-engine";
import { activePlans, activitiesOf, currentPlans, ownCounts, type ExecutionCounts } from "./roadmap";
import {
  avgMood,
  buildHeatmap,
  currentStreak,
  hoursBySubject,
  isAccomplished,
  lastNDaysHours,
  longestStreak,
  mockSeries,
  studyDays,
  todayEntry,
  totalHours,
  type HeatCell,
} from "./selectors";
import type { CoachLog, Goal, Habit, ISODate, JournalEntry, MockTest, PlanItem, Profile, RevisionItem, RoadmapPlan, Subject } from "./types";
import { daysBetween, formatDate, formatHours, toISODate, weekday } from "./utils";

export const MOOD_LABELS = ["", "Drained", "Low", "Steady", "Good", "In flow"] as const;

export const HOME_QUOTES = [
  "Discipline is choosing between what you want now and what you want most.",
  "The scoreboard is quiet on the days that matter most.",
  "Slow is smooth, smooth is fast.",
  "You are not behind. You are exactly one focused day ahead of yesterday.",
  "Revision is where the exam is actually won.",
  "Show up. The mood will follow the motion.",
] as const;

/** The greeting for an hour of the day, 0 to 23. */
export function greetingFor(hour: number): string {
  if (hour < 5) return "Burning the midnight oil";
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  if (hour < 21) return "Good evening";
  return "Good night";
}

const round1 = (n: number) => Math.round(n * 10) / 10;

/* ── Welcome ──────────────────────────────────────────────────────── */

export interface WelcomeFigures {
  daysLeft: number;
  /** Day N of the preparation, from 1. */
  journeyDay: number;
  firstName: string;
  quote: string;
  /** Share of the preparation time already behind you, 0–100. */
  elapsed: number;
}

export function welcomeFigures(profile: Pick<Profile, "name" | "examDate" | "startDate">, now: Date): WelcomeFigures {
  const today = toISODate(now);
  const daysLeft = daysBetween(today, profile.examDate);
  const journeyDay = Math.max(1, daysBetween(profile.startDate, today));
  const elapsed =
    journeyDay + daysLeft > 0 ? Math.max(0, Math.min(100, (journeyDay / (journeyDay + Math.max(0, daysLeft))) * 100)) : 0;
  return {
    daysLeft,
    journeyDay,
    firstName: profile.name.split(" ")[0] || "there",
    quote: HOME_QUOTES[journeyDay % HOME_QUOTES.length],
    elapsed,
  };
}

/* ── Headline numbers ─────────────────────────────────────────────── */

export interface MetricFigures {
  days14: { date: string; hours: number }[];
  last7: number;
  /** Percentage change against the 7 days before, when they had hours. */
  change: number | null;
  active30: number;
  moods: number[];
  streak: number;
  longest: number;
  total: number;
  days: number;
  mood: number;
}

export function metricFigures(journal: JournalEntry[], now: Date): MetricFigures {
  const days14 = lastNDaysHours(journal, 14, now);
  const last7 = round1(days14.slice(7).reduce((a, d) => a + d.hours, 0));
  const prev7 = round1(days14.slice(0, 7).reduce((a, d) => a + d.hours, 0));
  const active30 = lastNDaysHours(journal, 30, now).filter((d) => d.hours > 0).length;
  const since = days14[0]?.date ?? "";
  const moods = journal
    .filter((e) => e.date >= since && e.totalHours > 0 && e.mood > 0)
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((e) => e.mood);
  const change = prev7 > 0 ? Math.round(((last7 - prev7) / prev7) * 100) : null;
  return {
    days14,
    last7,
    change,
    active30,
    moods,
    streak: currentStreak(journal, now),
    longest: longestStreak(journal),
    total: totalHours(journal),
    days: studyDays(journal),
    mood: avgMood(journal, 14, now),
  };
}

/** "Good, last 14 days", or what to say when nothing was logged. */
export function moodHint(mood: number): string {
  return mood ? `${MOOD_LABELS[Math.round(mood)]}, last 14 days` : "Nothing logged in 14 days";
}

/* ── Study activity ───────────────────────────────────────────────── */

export interface ActivityFigures {
  cells: HeatCell[];
  yearHours: number;
  activeDays: number;
  longest: number;
  perActive: number;
}

export function activityFigures(journal: JournalEntry[], now: Date): ActivityFigures {
  const cells = buildHeatmap(journal, 364, now);
  const yearHours = Math.round(cells.reduce((a, c) => a + c.hours, 0));
  const activeDays = cells.filter((c) => c.hours > 0).length;
  return {
    cells,
    yearHours,
    activeDays,
    longest: longestStreak(journal),
    perActive: activeDays ? round1(yearHours / activeDays) : 0,
  };
}

/** The four figures under the heatmap, in order. */
export function activityStats(f: ActivityFigures): { k: string; v: string | number }[] {
  return [
    { k: "Hours this year", v: `${f.yearHours}h` },
    { k: "Active days", v: f.activeDays },
    { k: "Per active day", v: f.perActive ? formatHours(f.perActive) : "—" },
    { k: "Longest streak", v: `${f.longest} ${f.longest === 1 ? "day" : "days"}` },
  ];
}

/* ── Today ────────────────────────────────────────────────────────── */

export interface TodayFigures {
  entry: JournalEntry | undefined;
  /** The day is marked accomplished. */
  done: boolean;
  hours: number;
  /** Hours against the daily target, 0–100. */
  pct: number;
  /** Activities planned for today in the Roadmap and still open, at most three. */
  planned: { plan: RoadmapPlan; item: PlanItem }[];
}

export function todayFigures(
  input: { journal: JournalEntry[]; accomplished: string[] | undefined; target: number; plans: RoadmapPlan[] },
  today: ISODate,
): TodayFigures {
  const entry = todayEntry(input.journal, today);
  const hours = entry?.totalHours ?? 0;
  return {
    entry,
    done: isAccomplished(input.accomplished, today),
    hours,
    pct: input.target > 0 ? Math.min(100, (hours / input.target) * 100) : 0,
    planned: activePlans(input.plans)
      .flatMap((p) =>
        (p.items ?? [])
          .filter((i) => i.kind === "activity" && i.targetDate === today && (i.status === "notStarted" || i.status === "inProgress"))
          .map((i) => ({ plan: p, item: i })),
      )
      .slice(0, 3),
  };
}

/* ── Study performance ────────────────────────────────────────────── */

export interface TrendFigures {
  total: number;
  /** Hours a day on average over the 14 days. */
  average: number;
  data: { label: string; value: number; sublabel: string }[];
}

export function trendFigures(journal: JournalEntry[], now: Date): TrendFigures {
  const days = lastNDaysHours(journal, 14, now);
  const total = round1(days.reduce((a, d) => a + d.hours, 0));
  return {
    total,
    average: round1(total / 14),
    data: days.map((d) => ({ label: weekday(d.date).slice(0, 1), value: round1(d.hours), sublabel: formatDate(d.date) })),
  };
}

export interface FocusFigures {
  data: { label: string; value: number }[];
  total: number;
}

export function focusFigures(journal: JournalEntry[], subjects: Subject[], now: Date): FocusFigures {
  const data = hoursBySubject(journal, subjects, 30, now)
    .filter((s) => s.hours > 0)
    .slice(0, 6)
    .map((s) => ({ label: s.name, value: s.hours }));
  return { data, total: Math.round(data.reduce((a, s) => a + s.value, 0)) };
}

/* ── Revision ─────────────────────────────────────────────────────── */

export interface RevisionFigures {
  dueCount: number;
  overdue: number;
  /** The four due longest, oldest first. */
  due: RevisionItem[];
  title: string;
  description: string;
}

export function revisionFigures(revisions: RevisionItem[], today: ISODate): RevisionFigures {
  const dueAll = revisions.filter((r) => r.nextDue <= today);
  const overdue = dueAll.filter((r) => r.nextDue < today).length;
  return {
    dueCount: dueAll.length,
    overdue,
    due: [...dueAll].sort((a, b) => a.nextDue.localeCompare(b.nextDue)).slice(0, 4),
    title: dueAll.length ? `${dueAll.length} due` : "All caught up",
    description: overdue ? `${overdue} overdue` : dueAll.length ? "Due today" : "Nothing due today",
  };
}

/* ── Mock performance ─────────────────────────────────────────────── */

export interface MockFigures {
  series: ReturnType<typeof mockSeries>;
  type: "Prelims GS" | null;
  latest: ReturnType<typeof mockSeries>[number] | undefined;
  prev: ReturnType<typeof mockSeries>[number] | undefined;
  best: number;
  avg: number;
  /** The weakest section of the latest mock, by share of marks. */
  weakest: { name: string; pct: number } | undefined;
  areas: string[];
  /** Points against the mock before, when there is one. */
  delta: number | null;
  title: string;
}

export function mockFigures(mocks: MockTest[]): MockFigures {
  const prelims = mockSeries(mocks, "Prelims GS");
  const series = prelims.length ? prelims : mockSeries(mocks);
  const type = prelims.length ? "Prelims GS" : null;
  const latest = series[series.length - 1];
  const prev = series[series.length - 2];
  const best = series.reduce((b, s) => Math.max(b, s.pct), 0);
  const avg = series.length ? Math.round(series.reduce((a, s) => a + s.pct, 0) / series.length) : 0;
  // The weakest section of the latest mock, by share of marks: a real
  // improvement area, from what was recorded.
  const latestMock = latest
    ? [...mocks]
        .sort((a, b) => a.date.localeCompare(b.date))
        .filter((m) => (type ? m.type === type : true))
        .at(-1)
    : undefined;
  const weakest = latestMock?.sections
    ?.filter((s) => s.max > 0)
    .map((s) => ({ name: s.name, pct: Math.round((s.score / s.max) * 100) }))
    .sort((a, b) => a.pct - b.pct)[0];
  return {
    series,
    type,
    latest,
    prev,
    best,
    avg,
    weakest,
    areas: latestMock?.weakAreas ?? [],
    delta: latest && prev ? latest.pct - prev.pct : null,
    title: type ? "Prelims GS" : series.length ? "All mocks" : "No mocks yet",
  };
}

/* ── Goals ────────────────────────────────────────────────────────── */

export type GoalTone = "positive" | "warning" | "danger" | "accent";

export const GOAL_HEALTH: Record<string, { label: string; tone: "positive" | "warning" | "danger" | "default" }> = {
  achieved: { label: "Achieved", tone: "positive" },
  onTrack: { label: "On track", tone: "positive" },
  atRisk: { label: "At risk", tone: "warning" },
  behind: { label: "Behind", tone: "danger" },
  missed: { label: "Missed", tone: "danger" },
};

/** The colour of a goal's bar. */
export function goalTone(health: GoalProgress["health"]): GoalTone {
  return health === "achieved" || health === "onTrack"
    ? "positive"
    : health === "behind" || health === "missed"
      ? "danger"
      : health === "atRisk"
        ? "warning"
        : "accent";
}

export interface GoalsFigures {
  /** Active goals with a target, whatever is slipping first, at most four. */
  active: GoalProgress[];
  activeCount: number;
  title: string;
}

/** Progress is the Goals page's own (lib/goals.ts), so the two never disagree. */
export function goalsFigures(goals: Goal[], data: GoalData, today: ISODate): GoalsFigures {
  const activeGoals = goals.filter((g) => g.status === "Active");
  return {
    active: activeGoals
      .map((g) => computeGoalProgress(g, data, today))
      .filter((p) => p.target != null)
      .sort(byUrgency)
      .slice(0, 4),
    activeCount: activeGoals.length,
    title: activeGoals.length ? `${activeGoals.length} in motion` : "No active goals",
  };
}

/** "10 of 50 h · 20%" */
export function goalProgressLine(p: GoalProgress): string {
  return `${p.current ?? 0} of ${p.target} ${p.goal.unit || p.metric.unit}${p.pct != null ? ` · ${Math.round(p.pct)}%` : ""}`;
}

/* ── This week's plan ─────────────────────────────────────────────── */

export interface RoadmapWeekFigures {
  week: RoadmapPlan | null;
  counts: ExecutionCounts | null;
  /** The week's open activities, at most three. */
  open: PlanItem[];
}

/** Null when there are no active plans: the card isn't shown then. */
export function roadmapWeekFigures(plans: RoadmapPlan[], today: ISODate): RoadmapWeekFigures | null {
  if (activePlans(plans).length === 0) return null;
  const { week } = currentPlans(plans, today);
  return {
    week: week ?? null,
    counts: week ? ownCounts(plans, week, today) : null,
    open: week
      ? activitiesOf(week)
          .filter((i) => i.status === "notStarted" || i.status === "inProgress")
          .slice(0, 3)
      : [],
  };
}

/* ── Habits ───────────────────────────────────────────────────────── */

export interface HabitsFigures {
  /** Today's due habits, open ones first, then by how far along. */
  list: HabitToday[];
  summary: TodaySummary;
  hasHabits: boolean;
  title: string;
  description: string | undefined;
}

export const HABITS_SHOWN = 5;

export function habitsFigures(habits: Habit[], ctx: HabitContext): HabitsFigures {
  const list = [...todayHabits(habits, ctx)].sort((a, b) => Number(a.done) - Number(b.done) || b.progress - a.progress);
  const summary = summarizeToday(list);
  const hasHabits = habits.some((h) => !h.archived);
  return {
    list,
    summary,
    hasHabits,
    title: summary.due ? `${summary.done} of ${summary.due} done today` : hasHabits ? "Nothing due today" : "No habits yet",
    description: summary.due
      ? summary.pending
        ? `${summary.pending} pending · ${summary.percent}% done`
        : "Everything due today is done"
      : hasHabits
        ? "Rest days never break a streak"
        : undefined,
  };
}

/* ── Coach ────────────────────────────────────────────────────────── */

/**
 * The coach's first suggestion: the Study Coach's own engine, so one you
 * dismissed there stays away here too. It never reads the Personal Diary.
 */
export function coachTop(input: CoachInput, log: CoachLog | undefined, today: ISODate): ShownRecommendation | null {
  return visibleRecommendations(buildRecommendations(input, today), log).shown[0] ?? null;
}

/** What the coach says when it has nothing to suggest. */
export function coachIdleLine(hasJournal: boolean): string {
  return hasJournal
    ? "Nothing pressing in your records today. The plan, the revision queue and your habits are in hand."
    : "Log a few days and the coach starts suggesting what to do next, with the records behind each suggestion.";
}
