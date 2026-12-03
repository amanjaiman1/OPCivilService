import type { Habit, ISODate } from "./types";
import type { HabitInput } from "./store";
import {
  evaluateDay,
  evaluateWeek,
  habitConsistency,
  habitSchedule,
  habitStart,
  habitStreaks,
  isActiveHabit,
  isAutomatic,
  isPaused,
  isScheduledOn,
  summarizeToday,
  todayHabits,
  type Consistency,
  type DayStatus,
  type HabitContext,
  type HabitDay,
  type HabitStreaks,
  type HabitToday,
  type HabitWeek,
  type TodaySummary,
} from "./habit-engine";
import { addDays, weekStartOf } from "./roadmap";

/* ════════════════════════════════════════════════════════════════
   PROJECT RHYTHM — what My Habits decides
   Begin. Repeat. Recover. Continue.

   Every figure here is the Habit Engine's (lib/habit-engine.ts): a day
   is evaluateDay, a week evaluateWeek, a streak habitStreaks, a rate
   habitConsistency. This file only decides what the page shows and in
   what order, and it never stores anything: progress is read from the
   records each time, as the engine intends.

   It also keeps the page cheap on a long history. A habit's figures
   are worked out once per habit and per set of records (`statsOf`):
   ticking one habit replaces only that habit, so only its figures are
   worked out again, and a change elsewhere in the account (a goal, a
   diary entry) works out none of them.
   ════════════════════════════════════════════════════════════════ */

/* ── a habit's figures, worked out once ───────────────────────── */

/** Five calendar weeks, this one last: the compact Rhythm Calendar. */
export interface RhythmWeek {
  start: ISODate;
  days: HabitDay[];
  /** For a habit kept so many days a week, or a weekly total: how the week stands, by the engine's own rule. */
  week: HabitWeek | null;
}

export interface HabitStats {
  /** Today's entry, when the habit is in today's list (todayHabits). */
  today: HabitToday | null;
  /** Today, as a day. */
  day: HabitDay;
  streaks: HabitStreaks;
  /** This week so far. */
  week: Consistency;
  last30: Consistency;
  weeks: RhythmWeek[];
}

export const isWeeklySchedule = (h: Habit) => {
  const k = habitSchedule(h).kind;
  return k === "weekly" || k === "weeklyTotal";
};

export function rhythmWeeks(h: Habit, ctx: HabitContext, count = 5): RhythmWeek[] {
  const first = weekStartOf(addDays(ctx.today, -7 * (count - 1)), ctx.weekStart);
  const weekly = isWeeklySchedule(h);
  return Array.from({ length: count }, (_, i) => {
    const start = addDays(first, 7 * i);
    return {
      start,
      days: Array.from({ length: 7 }, (_, d) => evaluateDay(h, ctx, addDays(start, d))),
      week: weekly && addDays(start, 6) >= habitStart(h) ? evaluateWeek(h, ctx, start) : null,
    };
  });
}

let computations = 0;
/** How many times a habit's figures have been worked out: for tests and the performance notes. */
export function statsComputations(): number {
  return computations;
}

const CACHE = new WeakMap<Habit, { ctx: HabitContext; stats: HabitStats }>();

export function statsOf(h: Habit, ctx: HabitContext): HabitStats {
  const hit = CACHE.get(h);
  if (hit && hit.ctx === ctx) return hit.stats;
  computations++;
  const weekFrom = weekStartOf(ctx.today, ctx.weekStart);
  const stats: HabitStats = {
    today: todayHabits([h], ctx)[0] ?? null,
    day: evaluateDay(h, ctx, ctx.today),
    streaks: habitStreaks(h, ctx),
    week: habitConsistency(h, ctx, weekFrom, ctx.today),
    last30: habitConsistency(h, ctx, addDays(ctx.today, -29), ctx.today),
    weeks: rhythmWeeks(h, ctx),
  };
  CACHE.set(h, { ctx, stats });
  return stats;
}

/* ── today's rhythm ───────────────────────────────────────────── */

/** An active habit that isn't asked of today, and why. */
export interface Resting {
  habit: Habit;
  reason: "rest" | "paused" | "starts";
  /** The next day it's due (a rest day), or the day it starts. */
  next: ISODate | null;
}

export interface TodayRhythm {
  /** Today's list, in the engine's order: due today, or a weekly habit still open this week. */
  due: HabitToday[];
  pending: HabitToday[];
  done: HabitToday[];
  resting: Resting[];
  summary: TodaySummary;
}

/** The next day a habit on chosen days is due, within a week. */
export function nextDueDay(h: Habit, today: ISODate): ISODate | null {
  const s = habitSchedule(h);
  for (let d = 1; d <= 7; d++) {
    const date = addDays(today, d);
    if (isScheduledOn(s, date)) return date;
  }
  return null;
}

export function todayRhythm(habits: Habit[], ctx: HabitContext, stats: (h: Habit) => HabitStats = (h) => statsOf(h, ctx)): TodayRhythm {
  const due: HabitToday[] = [];
  const resting: Resting[] = [];
  for (const h of habits) {
    if (!isActiveHabit(h)) continue;
    const t = stats(h).today;
    if (t) due.push(t);
    else if (isPaused(h, ctx.today)) resting.push({ habit: h, reason: "paused", next: null });
    else if (habitStart(h) > ctx.today) resting.push({ habit: h, reason: "starts", next: habitStart(h) });
    else resting.push({ habit: h, reason: "rest", next: nextDueDay(h, ctx.today) });
  }
  return {
    due,
    pending: due.filter((t) => !t.done),
    done: due.filter((t) => t.done),
    resting,
    summary: summarizeToday(due),
  };
}

/** What can be pressed for today: the same rule as the dashboard's row (habit-ui.tsx TodayRow). */
export function checkInOf(t: HabitToday): { can: boolean; checked: boolean; settled: boolean } {
  const h = t.habit;
  const auto = isAutomatic(h);
  const can = (!auto || Boolean(h.allowManual)) && habitSchedule(h).kind !== "weeklyTotal";
  return { can, checked: h.log?.[t.day.date] === true, settled: t.day.via === "override" };
}

export type RowState = "checkIn" | "notRecorded" | "partial" | "weekly" | "doneAuto" | "doneChecked" | "doneMarked" | "doneWeek";

/**
 * Where one of today's habits stands, in the words the row says:
 * ready for a check-in, not recorded yet, partly done, this week so
 * far, or done (automatically, checked off, or marked done in a
 * correction).
 */
export function rowState(t: HabitToday): RowState {
  if (t.done) {
    if (t.week) return "doneWeek";
    if (t.day.via === "override") return "doneMarked";
    if (t.day.via === "manual") return "doneChecked";
    return "doneAuto";
  }
  if (t.week) return "weekly";
  if (!isAutomatic(t.habit)) return "checkIn";
  if (t.day.value === null || t.day.progress <= 0) return "notRecorded";
  return "partial";
}

export const ROW_LABEL: Record<RowState, string> = {
  checkIn: "Ready for your check-in",
  notRecorded: "Not recorded yet",
  partial: "Partly done",
  weekly: "This week so far",
  doneAuto: "Done automatically",
  doneChecked: "Checked off",
  doneMarked: "Marked done",
  doneWeek: "Done for this week",
};

/**
 * A missed day yesterday, for a habit still open today: the page says, once
 * and quietly, that a new day is another chance. It never changes a figure,
 * resets a streak or invents a grace day.
 */
export function freshStart(habits: Habit[], ctx: HabitContext, stats: (h: Habit) => HabitStats = (h) => statsOf(h, ctx)): boolean {
  const yesterday = addDays(ctx.today, -1);
  return habits.some((h) => {
    if (!isActiveHabit(h) || isWeeklySchedule(h)) return false;
    const t = stats(h).today;
    return Boolean(t && !t.done && evaluateDay(h, ctx, yesterday).status === "missed");
  });
}

/** The whole account over the last 30 days, from each habit's own figures. */
export function overview(habits: Habit[], ctx: HabitContext, stats: (h: Habit) => HabitStats = (h) => statsOf(h, ctx)): { due: number; kept: number; best: { habit: Habit; streak: number; unit: "day" | "week" } | null } {
  let due = 0;
  let kept = 0;
  let best: { habit: Habit; streak: number; unit: "day" | "week" } | null = null;
  for (const h of habits) {
    if (!isActiveHabit(h) || habitStart(h) > ctx.today) continue;
    const s = stats(h);
    due += s.last30.due;
    kept += s.last30.kept;
    if (s.streaks.current > 0 && (!best || s.streaks.current > best.streak)) best = { habit: h, streak: s.streaks.current, unit: s.streaks.unit };
  }
  return { due, kept, best };
}

/* ── the Rhythm Calendar's marks ─────────────────────────────── */

/**
 * What each day is called, for screen readers and the key: the engine's
 * states in words. Rest and paused days are said as what they are, never
 * as a failure; a missed day is said plainly.
 */
export const DAY_WORDS: Record<DayStatus, string> = {
  done: "Kept",
  partial: "Partly",
  missed: "Not kept",
  open: "Today, still open",
  rest: "Rest day",
  paused: "Paused",
  before: "Before it started",
  future: "Still to come",
};

/** A weekly habit's days: a day without activity in a week is a free day, not a rest day. */
export function dayWords(h: Habit, d: HabitDay): string {
  if (d.status === "rest" && isWeeklySchedule(h)) return "Any day this week";
  return DAY_WORDS[d.status];
}

/** The compact calendar in one sentence, for screen readers and the walkthrough. */
export function calendarSummary(h: Habit, weeks: RhythmWeek[]): string {
  if (isWeeklySchedule(h)) {
    const counted = weeks.map((w) => w.week).filter((w): w is HabitWeek => Boolean(w) && w!.status !== "before");
    const kept = counted.filter((w) => w.status === "done").length;
    const missed = counted.filter((w) => w.status === "missed").length;
    const open = counted.some((w) => w.status === "open");
    return `The last five weeks: ${kept} ${kept === 1 ? "week" : "weeks"} kept, ${missed} not kept${open ? ", this week still open" : ""}.`;
  }
  const count = (s: DayStatus) => weeks.reduce((n, w) => n + w.days.filter((d) => d.status === s).length, 0);
  const rest = count("rest");
  const parts: [number, string][] = [
    [count("done"), "kept"],
    [count("partial"), "partly"],
    [count("missed"), "not kept"],
    [rest, rest === 1 ? "rest day" : "rest days"],
    [count("paused"), "paused"],
  ];
  const said = parts.filter(([n]) => n > 0);
  return said.length ? `The last five weeks: ${said.map(([n, w]) => `${n} ${w}`).join(", ")}.` : "Nothing to show for the last five weeks yet.";
}

export function weekWords(h: Habit, w: HabitWeek): string {
  const total = habitSchedule(h).kind === "weeklyTotal";
  if (w.status === "before") return "Before it started";
  if (w.status === "paused") return "Paused";
  const figure = total ? "" : ` · ${w.achieved} of ${w.required} days`;
  return `${w.status === "done" ? "Week kept" : w.status === "open" ? "This week, still open" : "Week not kept"}${figure}`;
}

/* ── Finish: what a save writes ──────────────────────────────── */

const blank = (v: unknown) => v === undefined || v === null || v === "";
const norm = (v: unknown) => (blank(v) ? undefined : typeof v === "string" ? v.trim() : v);
const same = (a: unknown, b: unknown) => JSON.stringify(norm(a)) === JSON.stringify(norm(b));

/**
 * An edit writes only what it changed: the fields that differ between the
 * habit as the Studio opened it and as it stands now. A change made
 * elsewhere meanwhile (another tab, a check-in, a correction) is kept, and
 * a setting the student didn't touch is never written again in a new form
 * (a habit saved before schedules existed keeps its older settings).
 */
export function habitPatch(before: HabitInput, after: HabitInput): Partial<HabitInput> {
  const patch: Partial<HabitInput> = {};
  const keys = new Set([...Object.keys(before), ...Object.keys(after)] as (keyof HabitInput)[]);
  for (const k of keys) if (!same(before[k], after[k])) (patch as Record<string, unknown>)[k] = after[k];
  return patch;
}

/** The habit read back after a save holds what was written (as the store keeps it: trimmed, empty means none). */
export function savedAsIntended(back: Habit | undefined, written: Partial<HabitInput>): boolean {
  if (!back) return false;
  for (const [k, v] of Object.entries(written)) {
    if (k === "name") {
      if (typeof v === "string" && v.trim() && back.name !== v.trim()) return false;
      continue;
    }
    if (!same((back as unknown as Record<string, unknown>)[k], v)) return false;
  }
  return true;
}

export type HabitSaveDecision = "invalid" | "account-changed" | "deleted-elsewhere" | "nothing-new" | "write";

export function decideHabitSave(o: { isNew: boolean; valid: boolean; sameAccount: boolean; existsInStore: boolean; changed: boolean }): HabitSaveDecision {
  if (!o.valid) return "invalid";
  if (!o.sameAccount) return "account-changed";
  if (o.isNew) return "write";
  if (!o.existsInStore) return "deleted-elsewhere";
  return o.changed ? "write" : "nothing-new";
}

/* ── the first habit ─────────────────────────────────────────── */

/**
 * Sentences to begin from, each one the INTENT Engine reads completely
 * (a supported habit, a target where there is one, and how often), drawn
 * from the existing templates. Choosing one fills the Studio in; nothing
 * is saved until Finish.
 */
export const EXAMPLE_HABITS: { template: string; text: string; icon: string }[] = [
  { template: "study", text: "Study for 6 hours every day", icon: "book" },
  { template: "revise", text: "Revise one topic every day", icon: "repeat" },
  { template: "wake", text: "Wake up by 6:30 AM every day", icon: "sunrise" },
  { template: "water", text: "Drink 2.5 litres of water every day", icon: "droplets" },
  { template: "news", text: "Read the newspaper every morning", icon: "newspaper" },
];
