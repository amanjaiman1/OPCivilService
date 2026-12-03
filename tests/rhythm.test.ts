import { test } from "node:test";
import assert from "node:assert/strict";
import type { Habit, JournalEntry } from "../src/lib/types";
import { habitContext, habitStreaks, todayHabits } from "../src/lib/habit-engine";
import { blankHabitPlan, habitPlanFromIntent, planFromHabit, planToInput } from "../src/lib/intent/habit-adapter";
import { resolveIntent } from "../src/lib/intent/recognize";
import {
  EXAMPLE_HABITS,
  calendarSummary,
  checkInOf,
  dayWords,
  decideHabitSave,
  freshStart,
  habitPatch,
  nextDueDay,
  rhythmWeeks,
  rowState,
  savedAsIntended,
  statsComputations,
  statsOf,
  todayRhythm,
} from "../src/lib/rhythm";
import { addDays } from "../src/lib/roadmap";

/* Project RHYTHM: what My Habits decides, over the Habit Engine's own figures. */

const TODAY = "2026-12-03"; // a Thursday
const day = (n: number) => addDays(TODAY, n);
const journalDay = (date: string, hours: number) => ({ id: `j-${date}`, date, totalHours: hours, blocks: [] }) as unknown as JournalEntry;
const ctxOf = (journal: JournalEntry[] = [], weekStart = 1) => habitContext({ journal, lifeLog: [], revisions: [], plans: [], subjects: [], profile: { weekStart } }, TODAY);
const habit = (h: Partial<Habit> & { id: string }): Habit => ({ name: h.id, createdOn: day(-30), log: {}, cadence: "daily", schedule: { kind: "daily" }, ...h });

const manual = habit({ id: "news", name: "Read the newspaper" });
const study = habit({ id: "study", name: "Daily study", source: "journal", metric: "studyHours", target: 6, countFrom: day(-30) });

test("a habit's figures are worked out once per habit and set of records, and again only for what changed", () => {
  const ctx = ctxOf([journalDay(TODAY, 3)]);
  const a = statsOf(manual, ctx);
  const before = statsComputations();
  assert.equal(statsOf(manual, ctx), a, "the same habit and records gave new figures");
  statsOf(study, ctx);
  const afterStudy = statsComputations();
  assert.equal(afterStudy, before + 1);
  // A check-in replaces only that habit: only it is worked out again.
  const ticked = { ...manual, log: { [TODAY]: true } };
  todayRhythm([ticked, study], ctx);
  assert.equal(statsComputations(), afterStudy + 1, "ticking one habit recomputed another");
  // New records: the figures follow them.
  const more = ctxOf([journalDay(TODAY, 6)]);
  assert.equal(statsOf(study, more).today?.done, true);
});

test("today's rhythm: due habits in order, what's done, and why the others aren't asked of today", () => {
  const ctx = ctxOf([journalDay(TODAY, 3)]);
  const weekdays = habit({ id: "answer", name: "Answer writing", schedule: { kind: "weekdays", days: [1, 3, 5] } }); // Mon, Wed, Fri
  const paused = habit({ id: "run", name: "Run", pauses: [{ from: day(-2) }] });
  const later = habit({ id: "later", name: "Later", source: "journal", metric: "studyHours", target: 2, createdOn: TODAY, countFrom: day(5) });
  const archived = habit({ id: "old", name: "Old", archived: true });
  const ticked = { ...manual, log: { [TODAY]: true } };
  const r = todayRhythm([ticked, study, weekdays, paused, later, archived], ctx);
  assert.deepEqual(r.due.map((t) => t.habit.id), ["news", "study"]);
  assert.deepEqual(r.done.map((t) => t.habit.id), ["news"]);
  assert.deepEqual(r.pending.map((t) => t.habit.id), ["study"]);
  assert.deepEqual(r.summary, { due: 2, done: 1, pending: 1, percent: 50 });
  const why = Object.fromEntries(r.resting.map((x) => [x.habit.id, [x.reason, x.next]]));
  assert.deepEqual(why.answer, ["rest", day(1)], "a rest day says when it's next due (Friday)");
  assert.deepEqual(why.run, ["paused", null]);
  assert.equal(why.later?.[0], "starts");
  assert.equal(why.old, undefined, "an archived habit is not part of today");
  assert.equal(todayRhythm([], ctx).summary.percent, null, "nothing due is not 0% or 100%");
});

test("each row says where the habit stands, and only a habit you check off gets a check", () => {
  const ctx = ctxOf([journalDay(TODAY, 3)]);
  const t = (h: Habit) => statsOf(h, ctx).today!;
  assert.equal(rowState(t(manual)), "checkIn");
  assert.equal(rowState(t({ ...manual, log: { [TODAY]: true } })), "doneChecked");
  assert.equal(rowState(t(study)), "partial");
  assert.equal(rowState(t({ ...study, target: 6, countFrom: TODAY, id: "s2", createdOn: TODAY })), "partial");
  assert.equal(rowState(statsOf({ ...study, id: "s3" }, ctxOf()).today!), "notRecorded");
  assert.equal(rowState(t({ ...study, id: "s4", overrides: { [TODAY]: { kind: "done", at: `${TODAY}T08:00:00Z` } } })), "doneMarked");
  assert.equal(rowState(statsOf({ ...study, id: "s5" }, ctxOf([journalDay(TODAY, 7)])).today!), "doneAuto");
  const weekly = habit({ id: "w", schedule: { kind: "weekly", timesPerWeek: 3 } });
  assert.equal(rowState(t(weekly)), "weekly");

  assert.equal(checkInOf(t(manual)).can, true);
  assert.equal(checkInOf(t(study)).can, false, "an automatic-only habit has no check");
  assert.equal(checkInOf(t({ ...study, id: "h", allowManual: true })).can, true, "a hybrid one can be marked done yourself");
  const total = habit({ id: "t", source: "journal", metric: "studyHours", target: 30, schedule: { kind: "weeklyTotal" }, countFrom: day(-30) });
  assert.equal(checkInOf(t(total)).can, false, "a weekly total adds up records: nothing to tick");
  assert.equal(checkInOf(t({ ...study, id: "o", overrides: { [TODAY]: { kind: "missed", at: `${TODAY}T08:00:00Z` } } })).settled, true);
});

test("a missed day yesterday brings a quiet fresh start, and changes no figure", () => {
  const ctx = ctxOf();
  const missedYesterday = habit({ id: "m", log: { [day(-2)]: true } });
  const before = habitStreaks(missedYesterday, ctx);
  assert.equal(freshStart([missedYesterday], ctx), true);
  assert.deepEqual(habitStreaks(missedYesterday, ctx), before);
  const keptYesterday = habit({ id: "k", log: { [day(-1)]: true } });
  assert.equal(freshStart([keptYesterday], ctx), false);
  const restYesterday = habit({ id: "r", schedule: { kind: "weekdays", days: [4] }, log: {} }); // Thursdays only
  assert.equal(freshStart([restYesterday], ctx), false, "a rest day isn't a miss");
  const weekly = habit({ id: "wk", schedule: { kind: "weekly", timesPerWeek: 2 } });
  assert.equal(freshStart([weekly], ctx), false, "a weekly habit has no missed days, only weeks");
});

test("an edit writes only what it changed; an older habit's settings are never rewritten unasked", () => {
  const legacy: Habit = { id: "legacy", name: "Gym", createdOn: day(-60), log: {}, cadence: "weekly", targetPerWeek: 3 };
  const plan = planFromHabit(legacy, TODAY, 6);
  assert.deepEqual(habitPatch(planToInput(plan), planToInput(plan)), {}, "opening and finishing changed something");
  const renamed = habitPatch(planToInput(plan), planToInput({ ...plan, name: "Gym sessions" }));
  assert.deepEqual(Object.keys(renamed), ["name"]);
  assert.equal("schedule" in renamed, false, "the legacy weekly count would have been rewritten");
  const days = habitPatch(planToInput(plan), planToInput({ ...plan, timesPerWeek: 4 }));
  assert.deepEqual(days.schedule, { kind: "weekly", timesPerWeek: 4 });
  // Clearing a description is a change, written as cleared.
  const described = planFromHabit({ ...legacy, description: "Mornings" }, TODAY, 6);
  const cleared = habitPatch(planToInput(described), planToInput({ ...described, description: "" }));
  assert.ok("description" in cleared && cleared.description === undefined);
});

test("a save is confirmed by reading the habit back as the store keeps it", () => {
  const back: Habit = { ...study, name: "Daily study", description: "Mornings" };
  assert.equal(savedAsIntended(back, { name: " Daily study ", description: "Mornings ", target: 6 }), true);
  assert.equal(savedAsIntended(back, { target: 5 }), false);
  assert.equal(savedAsIntended(back, { remindAt: undefined }), true, "a cleared field reads back as absent");
  assert.equal(savedAsIntended(undefined, { name: "x" }), false);
});

test("what Finish does: invalid, another account, deleted elsewhere, nothing new, or write", () => {
  const base = { isNew: false, valid: true, sameAccount: true, existsInStore: true, changed: true };
  assert.equal(decideHabitSave({ ...base, valid: false }), "invalid");
  assert.equal(decideHabitSave({ ...base, sameAccount: false }), "account-changed");
  assert.equal(decideHabitSave({ ...base, existsInStore: false }), "deleted-elsewhere");
  assert.equal(decideHabitSave({ ...base, changed: false }), "nothing-new");
  assert.equal(decideHabitSave(base), "write");
  assert.equal(decideHabitSave({ ...base, isNew: true, existsInStore: false, changed: false }), "write");
});

test("the Rhythm Calendar: five weeks from the week start, weeks counted by the engine for weekly habits", () => {
  const ctx = ctxOf([], 1);
  const weeks = rhythmWeeks(manual, ctx);
  assert.equal(weeks.length, 5);
  assert.equal(weeks[4].days.some((d) => d.date === TODAY), true, "this week is last");
  assert.equal(new Date(`${weeks[0].start}T12:00:00`).getDay(), 1, "weeks start on Monday");
  assert.equal(weeks.every((w) => w.week === null), true, "a daily habit has no week results");
  const weekly = habit({ id: "wk2", schedule: { kind: "weekly", timesPerWeek: 2 }, log: { [day(-7)]: true, [day(-8)]: true } });
  const w = rhythmWeeks(weekly, ctx);
  assert.equal(w[3].week?.status, "done");
  assert.equal(w[4].week?.status, "open");
  assert.match(calendarSummary(weekly, w), /weeks? kept/);
  assert.equal(dayWords(weekly, w[4].days[0]), "Any day this week", "a free day in a weekly habit isn't a rest day");
  // Sunday as the week start moves every row.
  const sunday = rhythmWeeks(manual, ctxOf([], 0));
  assert.equal(new Date(`${sunday[0].start}T12:00:00`).getDay(), 0);
});

test("the calendar's sentence counts what the engine says, rest days apart from misses", () => {
  const ctx = ctxOf();
  const h = habit({ id: "c", schedule: { kind: "weekdays", days: [1, 2, 3, 4, 5] }, log: { [day(-1)]: true, [TODAY]: true } });
  const text = calendarSummary(h, rhythmWeeks(h, ctx));
  assert.match(text, /^The last five weeks: \d+ kept/);
  assert.match(text, /rest days/);
  assert.match(text, /not kept/);
  assert.doesNotMatch(text, /missed|failed/i);
});

test("next due day for a habit on chosen days", () => {
  assert.equal(nextDueDay(habit({ id: "n", schedule: { kind: "weekdays", days: [1] } }), TODAY), "2026-12-07");
  assert.equal(nextDueDay(habit({ id: "n2" }), TODAY), day(1));
});

test("every example sentence on the empty page is read completely by the INTENT Engine", () => {
  const ctx = { entity: "habit" as const, today: TODAY, subjects: [], dailyHourTarget: 6, timeFormat: "12h" as const };
  for (const e of EXAMPLE_HABITS) {
    const r = resolveIntent(e.text, {}, ctx);
    assert.ok(r.habit, `${e.text}: no habit`);
    assert.ok(r.schedule, `${e.text}: no schedule`);
    assert.equal(r.clarify, undefined, `${e.text}: asks a question`);
  }
});

test("a sentence becomes the settings the INTENT Engine always gave, and the row's figures are the engine's own", () => {
  const r = resolveIntent("Study for 6 hours every day", {}, { entity: "habit", today: TODAY, subjects: [], dailyHourTarget: 6, timeFormat: "12h" });
  const input = planToInput(habitPlanFromIntent(r, blankHabitPlan(TODAY, 6), new Set()));
  assert.equal(input.source, "journal");
  assert.equal(input.metric, "studyHours");
  assert.equal(input.target, 6);
  assert.deepEqual(input.schedule, { kind: "daily" });
  const ctx = ctxOf([journalDay(TODAY, 3)]);
  assert.equal(statsOf(study, ctx).today?.progress, todayHabits([study], ctx)[0].progress);
});
