/* ════════════════════════════════════════════════════════════════
   PROJECT RHYTHM — what My Habits works out, before and after
   A large synthetic account (20 habits kept for two years, a journal,
   My Health, Revision and a Roadmap's worth of records), run through
   the Habit Engine exactly as each version of the page asks it to:

     before   the page as on main: today's list, the 30-day summary and
              the best streak over every habit, every card's figures
              (memoised per habit), and the consistency table, which
              worked out every habit again whenever any habit changed
     after    Project RHYTHM: each habit's figures once per habit and
              set of records (lib/rhythm.ts statsOf), today's rhythm
              from them, and the comparison table only when it's open

   Three moments: the first render, a check-in (one habit replaced, as
   the store does), and the next day's page. Times are the median of 15
   runs on this machine, in milliseconds. Nothing here touches a real
   account.

     node --import tsx scripts/rhythm/perf.ts            # prints, and writes docs/rhythm/evidence/perf.json
   ════════════════════════════════════════════════════════════════ */

import { writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Habit, JournalEntry, LifeEntry, RevisionItem, RoadmapPlan } from "../../src/lib/types";
import {
  evaluateDay,
  habitConsistency,
  habitContext,
  habitStreaks,
  habitsOverPeriod,
  summarizeToday,
  todayHabits,
  type HabitContext,
} from "../../src/lib/habit-engine";
import { addDays, weekStartOf } from "../../src/lib/roadmap";
import { freshStart, statsComputations, statsOf, todayRhythm } from "../../src/lib/rhythm";

const TODAY = "2026-12-03";
const DAYS = 730;
const day = (n: number) => addDays(TODAY, -n);
let seed = 7;
const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

function account() {
  const journal: JournalEntry[] = [];
  const lifeLog: LifeEntry[] = [];
  for (let i = 0; i < DAYS; i++) {
    const date = day(i);
    const hours = Math.round(rand() * 9 * 10) / 10;
    journal.push({ id: `j-${date}`, date, totalHours: hours, blocks: [{ id: `b-${date}`, subjectId: rand() < 0.5 ? "polity" : "history", hours }] } as unknown as JournalEntry);
    lifeLog.push({ id: `life-${date}`, date, sleepHours: 6 + rand() * 2.5, walkKm: rand() * 5, exerciseMinutes: Math.round(rand() * 60), waterLiters: 1.5 + rand() * 2, meditationMin: rand() < 0.5 ? 10 : 0, screenTimeMin: 60 + Math.round(rand() * 150) } as unknown as LifeEntry);
  }
  const revisions: RevisionItem[] = Array.from({ length: 300 }, (_, i) => ({
    id: `r-${i}`,
    topic: `Topic ${i}`,
    subjectId: i % 2 ? "polity" : "history",
    passes: Array.from({ length: 6 }, () => day(Math.floor(rand() * DAYS))),
  })) as unknown as RevisionItem[];
  const plans: RoadmapPlan[] = [];
  const subjects = [{ id: "polity", name: "Polity" }, { id: "history", name: "History" }] as never[];
  const base = { createdOn: day(DAYS - 1), cadence: "daily" as const, log: {} as Record<string, boolean> };
  const habits: Habit[] = [];
  const kinds: Partial<Habit>[] = [
    { source: "journal", metric: "studyHours", target: 6 },
    { source: "journal", metric: "studyHours", target: 4, schedule: { kind: "weekdays", days: [1, 2, 3, 4, 5] } },
    { source: "journal", metric: "studyHours", target: 40, schedule: { kind: "weeklyTotal" } },
    { source: "life", metric: "sleepHours", target: 7 },
    { source: "life", metric: "walkKm", target: 3 },
    { source: "life", metric: "exerciseMinutes", target: 30, schedule: { kind: "weekly", timesPerWeek: 4 } },
    { source: "life", metric: "waterLiters", target: 2.5 },
    { source: "revision", metric: "revisionPasses", target: 1 },
    { source: "revision", metric: "revisionPasses", target: 2 },
    {},
  ];
  for (let i = 0; i < 20; i++) {
    const k = kinds[i % kinds.length];
    const log: Record<string, boolean> = {};
    if (!k.source) for (let d = 1; d < DAYS; d++) if (rand() < 0.7) log[day(d)] = true;
    habits.push({ id: `h-${i}`, name: `Habit ${i}`, ...base, log, schedule: { kind: "daily" }, countFrom: base.createdOn, ...k } as Habit);
  }
  return { journal, lifeLog, revisions, plans, subjects, habits };
}

/* The page as on main (app/(product)/(app)/habits/page.tsx before RHYTHM). */
type Card = { ctx: HabitContext; value: unknown };
function before(habits: Habit[], ctx: HabitContext, cards: WeakMap<Habit, Card>) {
  const active = habits.filter((h) => !h.archived);
  const list = todayHabits(habits, ctx);
  summarizeToday(list);
  habitsOverPeriod(active, ctx, addDays(ctx.today, -29), ctx.today);
  for (const h of active) habitStreaks(h, ctx); // the best streak now
  for (const h of active) {
    const hit = cards.get(h);
    if (hit && hit.ctx === ctx) continue; // each card memoised on [h, ctx]
    const first = weekStartOf(addDays(ctx.today, -28), ctx.weekStart);
    const value = {
      streaks: habitStreaks(h, ctx),
      week7: habitConsistency(h, ctx, addDays(ctx.today, -6), ctx.today),
      days30: habitConsistency(h, ctx, addDays(ctx.today, -29), ctx.today),
      cells: Array.from({ length: 35 }, (_, i) => evaluateDay(h, ctx, addDays(first, i))),
      todayDay: evaluateDay(h, ctx, ctx.today),
    };
    cards.set(h, { ctx, value });
  }
  // The consistency table: memoised on [habits, ctx], so every habit again whenever any habit changes.
  const weekFrom = weekStartOf(ctx.today, ctx.weekStart);
  const monthFrom = `${ctx.today.slice(0, 7)}-01`;
  for (const h of active) {
    habitConsistency(h, ctx, weekFrom, ctx.today);
    habitConsistency(h, ctx, monthFrom, ctx.today);
    habitConsistency(h, ctx, addDays(ctx.today, -89), ctx.today);
    habitStreaks(h, ctx);
  }
}

/* Project RHYTHM (components/habits/rhythm-app.tsx and rhythm-collection.tsx). */
function after(habits: Habit[], ctx: HabitContext) {
  todayRhythm(habits, ctx);
  freshStart(habits, ctx);
  for (const h of habits) if (!h.archived) statsOf(h, ctx); // the cards
}

const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];
function time(fn: () => void, runs = 15): number {
  const out: number[] = [];
  for (let i = 0; i < runs; i++) {
    const t0 = performance.now();
    fn();
    out.push(performance.now() - t0);
  }
  return Math.round(median(out) * 10) / 10;
}

const data = account();
const ctxOf = (today: string) => habitContext({ ...data, profile: { weekStart: 1 } }, today);
const ctx = ctxOf(TODAY);
const tick = (habits: Habit[], i: number) => habits.map((h, j) => (j === i ? { ...h, log: { ...h.log, [TODAY]: !h.log[TODAY] } } : h));

// The first render: nothing worked out yet (fresh caches, fresh habit objects each run).
const firstBefore = time(() => before(data.habits.map((h) => ({ ...h })), ctx, new WeakMap()));
const firstAfter = time(() => after(data.habits.map((h) => ({ ...h })), ctx));

// A check-in: one habit replaced, everything else as it was.
let habitsB = data.habits.map((h) => ({ ...h }));
const cardsB = new WeakMap<Habit, Card>();
before(habitsB, ctx, cardsB);
const checkBefore = time(() => {
  habitsB = tick(habitsB, 19);
  before(habitsB, ctx, cardsB);
});
let habitsA = data.habits.map((h) => ({ ...h }));
after(habitsA, ctx);
const c0 = statsComputations();
const checkAfter = time(() => {
  habitsA = tick(habitsA, 19);
  after(habitsA, ctx);
});
const recomputedPerCheckIn = (statsComputations() - c0) / 15;

// The next day: new records context, so every habit is worked out again by both.
const tomorrow = ctxOf(addDays(TODAY, 1));
const nextBefore = time(() => before(habitsB, tomorrow, new WeakMap()), 5);
const nextAfter = time(() => after(habitsA.map((h) => ({ ...h })), tomorrow), 5);

const result = {
  account: { habits: data.habits.length, days: DAYS, journal: data.journal.length, lifeLog: data.lifeLog.length, revisions: data.revisions.length },
  medianMs: {
    firstRender: { before: firstBefore, after: firstAfter },
    checkIn: { before: checkBefore, after: checkAfter },
    nextDay: { before: nextBefore, after: nextAfter },
  },
  habitsWorkedOutPerCheckIn: { before: "every habit, three to four times (today's list, the summary, the best streak and the table)", after: recomputedPerCheckIn },
  node: process.version,
  generated: new Date().toISOString(),
};
console.log(JSON.stringify(result, null, 2));
writeFileSync(join(process.cwd(), "docs/rhythm/evidence/perf.json"), JSON.stringify(result, null, 2));
