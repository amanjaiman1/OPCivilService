import { test } from "node:test";
import assert from "node:assert/strict";
import { computeGoalProgress, type GoalData } from "@/lib/goals";
import { availabilityWords, cleanAvailability, dayMinutes, withAvailability } from "@/lib/continuity/availability";
import { dayCovering, planDays, workload } from "@/lib/continuity/capacity";
import { formatAmount, formatMinutes, formatPace, quantityOf, type QuantitySpec } from "@/lib/continuity/quantity";
import { runScenario, scenarioBase, compareScenarios } from "@/lib/continuity/foresight";
import { shortfallWords } from "@/lib/continuity/planner";
import type { Goal, JournalEntry } from "@/lib/types";
import { ctxOf, goal, source, study } from "./continuity/helpers";

/* ════════════════════════════════════════════════════════════════
   PROJECT HORIZON — the capacity and workload engine (H01–H04, H06,
   H09, H10, H19), on explicit fixtures. The brief's worked reference:
   a 40-hour weekly study goal, 18 hours recorded, three eligible days
   left, six hours a day.
   ════════════════════════════════════════════════════════════════ */

// Friday 27 November 2026: Friday, Saturday and Sunday are left of the week of Monday 23 November.
const FRIDAY = "2026-11-27";
const HOURS: QuantitySpec = { kind: "time", unit: "hrs", factor: 60, whole: false, source: "Daily Journal" };
const WEEK = { start: "2026-11-23", end: "2026-11-29" };

/** 18 hours, Monday to Thursday, through the journal. */
const eighteen = (): JournalEntry[] => [study("2026-11-23", [["polity", 4.5]]), study("2026-11-24", [["history", 4.5]]), study("2026-11-25", [["polity", 4.5]]), study("2026-11-26", [["geography", 4.5]])];
const FORTY: Goal = { id: "g-40", title: "Study 40 hours this week", horizon: "Weekly", metric: "studyHours", target: 40, status: "Active", createdOn: "2026-11-23" };
const data = (journal: JournalEntry[]): GoalData => ({ journal, subjects: [], mocks: [], revisions: [], books: [], currentAffairs: [], reflections: [], mistakes: [], lifeLog: [], plans: [] });

test("H01 the 40-hour reference: 22 h remain, 18 h of time, 36 h at most, 4 h short, 7 h 20 min a day needed", () => {
  // The Goals Engine's own figures: the verified progress and the window come from it, not from Echo.
  const p = computeGoalProgress(FORTY, data(eighteen()), FRIDAY);
  assert.deepEqual([p.current, p.target, p.window.start, p.window.end], [18, 40, WEEK.start, WEEK.end]);
  const spec = quantityOf(FORTY);
  assert.deepEqual(spec, HOURS);
  const w = workload({ spec: HOURS, target: p.target!, verified: p.current, window: p.window, today: FRIDAY, availability: { perDay: 360 } });
  assert.equal(w.remaining, 22, "remaining workload: 22 hours");
  assert.equal(w.eligibleDays, 3, "Friday, Saturday, Sunday");
  assert.equal(w.capacity.minutes, 1080, "18 hours of available time");
  assert.equal(w.capacity.units, 18);
  assert.equal(w.projected, 36, "maximum projected total: 36 hours");
  assert.equal(w.shortfall, 4, "shortfall: 4 hours");
  assert.equal(w.paceMinutes, 440, "22 h ÷ 3 days = 440 minutes a day");
  assert.equal(formatPace(w.pace!, HOURS), "7 h 20 min a day");
  assert.equal(w.status, "shortfall", "never presented as achievable");
  assert.equal(formatMinutes(w.extraMinutesPerDay!), "1 h 20 min", "the additional capacity per day that would close it");
  assert.equal(formatAmount(w.shortfall!, HOURS, "up"), "4 h");
});

test("H01 the same reference through Foresight: 6 h a day reaches 36 h; 7 h 20 min a day, labelled hypothetical, reaches 40 h", () => {
  const src = source({ journal: eighteen(), goals: [FORTY] });
  const ctx = ctxOf(src, { today: FRIDAY });
  const base = scenarioBase(ctx, { goalId: FORTY.id }, {})!;
  assert.deepEqual([base.target, base.verified, base.window.end], [40, 18, WEEK.end]);
  const actual = runScenario(base, { perDay: 360 }, {}, false);
  const what = runScenario(base, { perDay: 360 }, { perDayMinutes: 440, uniform: true }, true);
  assert.deepEqual([actual.hypothetical, actual.workload.projected, actual.workload.shortfall], [false, 36, 4]);
  assert.deepEqual([what.hypothetical, what.label, what.workload.projected, what.workload.shortfall, what.workload.status], [true, "What if", 40, 0, "fits"]);
  assert.ok(what.assumptions.some((a) => a.provenance === "assumption" && /7 h 20 min on each day/.test(a.text)));
  assert.match(compareScenarios(actual, what).words, /fits: 40 h of 40 h/);
});

test("H02 a completed or exceeded goal has nothing remaining, and nothing to plan", () => {
  const met = workload({ spec: HOURS, target: 40, verified: 40, window: WEEK, today: FRIDAY, availability: { perDay: 360 } });
  assert.deepEqual([met.status, met.remaining, met.exceededBy, met.shortfall, met.pace], ["achieved", 0, 0, 0, 0]);
  const over = workload({ spec: HOURS, target: 40, verified: 43.5, window: WEEK, today: FRIDAY, availability: {} });
  assert.deepEqual([over.status, over.remaining, over.exceededBy], ["achieved", 0, 3.5]);
  // Topics: twelve of ten.
  const topics = quantityOf({ metric: "topicsCompleted" }) as QuantitySpec;
  const t = workload({ spec: topics, target: 10, verified: 12, window: WEEK, today: FRIDAY, availability: {} });
  assert.deepEqual([t.status, t.remaining, t.exceededBy], ["achieved", 0, 2]);
});

test("H03 no eligible day left: no division, the whole remainder short; a closed window says so", () => {
  // Sunday, and Sunday is marked unavailable.
  const none = workload({ spec: HOURS, target: 40, verified: 30, window: WEEK, today: "2026-11-29", availability: { off: ["2026-11-29"] } });
  assert.deepEqual([none.status, none.eligibleDays, none.pace, none.paceMinutes, none.shortfall, none.projected], ["noDaysLeft", 0, null, null, 10, 30]);
  assert.ok(Number.isFinite(none.shortfall!));
  const closed = workload({ spec: HOURS, target: 40, verified: 30, window: WEEK, today: "2026-11-30", availability: { perDay: 300 } });
  assert.deepEqual([closed.status, closed.eligibleDays, closed.pace], ["closed", 0, null]);
  // The window's last day is still a day: on Sunday with time, one day remains.
  const lastDay = workload({ spec: HOURS, target: 40, verified: 36, window: WEEK, today: "2026-11-29", availability: { today: 300 } });
  assert.deepEqual([lastDay.eligibleDays, lastDay.status, lastDay.projected], [1, "fits", 41]);
  // One day left and short of it: said for that day, not "each of the 1 day".
  const short = workload({ spec: HOURS, target: 40, verified: 36, window: WEEK, today: "2026-11-29", availability: { today: 60 } });
  assert.equal(shortfallWords(short, FORTY), "3 h short of 40 h for “Study 40 hours this week”: 36 h recorded and 1 h of time to come. 3 h more on that day would close it.");
});

test("H04 days marked unavailable, rest days and days given no time are not eligible", () => {
  const a = { perDay: 360, off: ["2026-11-28"], rest: [0] };
  const { days, excluded } = planDays(WEEK, FRIDAY, a);
  assert.deepEqual(days.map((d) => d.date), [FRIDAY], "Saturday off, Sunday a rest day");
  assert.deepEqual(excluded.map((e) => [e.date, e.why]), [["2026-11-28", "off"], ["2026-11-29", "rest"]]);
  const w = workload({ spec: HOURS, target: 40, verified: 18, window: WEEK, today: FRIDAY, availability: a });
  assert.deepEqual([w.eligibleDays, w.capacity.units, w.projected, w.shortfall, w.paceMinutes], [1, 6, 24, 16, 1320]);
  // "Today I have no time": today isn't a day either.
  assert.equal(planDays(WEEK, FRIDAY, { today: 0, perDay: 360 }).days.length, 2);
  // A day with its own figure keeps it; an explicit day off wins over everything.
  assert.deepEqual(dayMinutes({ perDay: 360, days: { "2026-11-28": 60 } }, "2026-11-28", FRIDAY), { minutes: 60, source: "day" });
  assert.deepEqual(dayMinutes({ today: 120, off: [FRIDAY] }, FRIDAY, FRIDAY), { minutes: 0, source: "off" });
});

test("H06 time already planned is part of a day's time: taken out once for other work, never from study time", () => {
  const fixed = [{ date: "2026-11-28", minutes: 120, id: "item:w:mock" }];
  const { days } = planDays(WEEK, FRIDAY, { perDay: 360 }, fixed);
  const sat = days.find((d) => d.date === "2026-11-28")!;
  assert.deepEqual([sat.minutes, sat.committed, sat.free, sat.over], [360, 120, 240, 0], "6 h, 2 h already planned, 4 h left: not 2 h");
  // A study-time goal counts the planned work as study: 18 h of time, not 16 h.
  const time = workload({ spec: HOURS, target: 40, verified: 18, window: WEEK, today: FRIDAY, availability: { perDay: 360 }, commitments: fixed });
  assert.equal(time.capacity.units, 18);
  // A topics goal only gets the time around it, taken out once: (6 + 4 + 6) h ÷ 2 h a topic = 8.
  const topics = quantityOf({ metric: "topicsCompleted" }) as QuantitySpec;
  const t = workload({ spec: topics, target: 20, verified: 4, window: WEEK, today: FRIDAY, availability: { perDay: 360 }, commitments: fixed, perUnit: { minutes: 120, provenance: "estimate", basis: "you said" } });
  assert.deepEqual([t.capacity.minutes, t.capacity.units, t.projected, t.shortfall], [960, 8, 12, 8]);
  // More planned than the day holds: said, and nothing negative.
  const over = planDays(WEEK, FRIDAY, { perDay: 60 }, [{ date: FRIDAY, minutes: 90, id: "x" }]).days[0];
  assert.deepEqual([over.free, over.over], [0, 30]);
});

test("H09 a target that isn't time needs a minutes-per-unit, said by the student; incompatible goals are refused", () => {
  const topics = quantityOf({ metric: "topicsCompleted" }) as QuantitySpec;
  const w = workload({ spec: topics, target: 10, verified: 0, window: WEEK, today: FRIDAY, availability: { perDay: 300 } });
  assert.deepEqual([w.status, w.capacity.units, w.projected, w.shortfall], ["needsEstimate", null, null, null]);
  assert.ok(w.pace! > 3.33 && w.pace! < 3.34, "the pace in topics is still known: 10 over 3 days");
  assert.equal(formatPace(w.pace!, topics), "3.4 topics a day", "rounded up, never understated");
  // A manual goal counted in pages is pages; in an unknown unit it is its own unit; an average can't be planned.
  assert.deepEqual(quantityOf({ metric: "manual", unit: "pages" }), { kind: "pages", unit: "pages", factor: 1, whole: true, source: "your own readings" });
  assert.equal((quantityOf({ metric: "manual", unit: "answers" }) as QuantitySpec).kind, "count");
  assert.ok("incompatible" in quantityOf({ metric: "mockAverage" }));
  assert.ok("incompatible" in quantityOf({ metric: "screenTimeHours" }));
  assert.ok("incompatible" in quantityOf({ metric: "manual", unit: "" }));
  // With the student's own estimate: 15 h ÷ 2 h a topic = 7 whole topics (never 7.5).
  const est = workload({ spec: topics, target: 10, verified: 0, window: WEEK, today: FRIDAY, availability: { perDay: 300 }, perUnit: { minutes: 120, provenance: "estimate", basis: "you said" } });
  assert.deepEqual([est.capacity.units, est.projected, est.shortfall, est.status], [7, 7, 3, "shortfall"]);
});

test("H10 an infeasible workload shows its exact shortfall; partly unknown time is a question, not a shortfall", () => {
  const w = workload({ spec: HOURS, target: 30, verified: 10, window: WEEK, today: FRIDAY, availability: { days: { [FRIDAY]: 120, "2026-11-28": 90 } } });
  // Friday 2 h, Saturday 1.5 h, Sunday unknown.
  assert.deepEqual([w.capacity.knownDays, w.capacity.unknownDays, w.capacity.minutes], [2, 1, 210]);
  assert.equal(w.status, "needsAvailability", "Sunday might hold the rest: Echo asks");
  const known = workload({ spec: HOURS, target: 30, verified: 10, window: WEEK, today: FRIDAY, availability: { days: { [FRIDAY]: 120, "2026-11-28": 90, "2026-11-29": 45 } } });
  assert.deepEqual([known.status, known.projected, known.shortfall], ["shortfall", 14.25, 15.75]);
  assert.equal(formatAmount(known.shortfall!, HOURS, "up"), "15 h 45 min");
  // Fractions of an hour are exact; only the words round, and against the student.
  const frac = workload({ spec: HOURS, target: 10, verified: 0, window: { start: FRIDAY, end: "2026-11-29" }, today: FRIDAY, availability: { perDay: 200 } });
  assert.equal(frac.paceMinutes, 200);
  assert.equal(frac.status, "fits");
  const odd = workload({ spec: HOURS, target: 10, verified: 0, window: { start: FRIDAY, end: "2026-11-29" }, today: FRIDAY, availability: { perDay: 199 } });
  assert.equal(odd.status, "shortfall", "597 minutes is short of 600, however it is rounded for display");
  assert.equal(formatAmount(odd.shortfall!, HOURS, "up"), "3 min");
});

test("H19 missing tomorrow takes exactly tomorrow's time out of a hypothetical, and changes nothing real", () => {
  const src = source({ journal: eighteen(), goals: [FORTY] });
  const ctx = ctxOf(src, { today: FRIDAY });
  const before = JSON.stringify(src);
  const base = scenarioBase(ctx, { goalId: FORTY.id }, {})!;
  const actual = runScenario(base, { perDay: 360 }, {}, false);
  const missed = runScenario(base, { perDay: 360 }, { missed: ["2026-11-28"] }, true);
  assert.deepEqual([actual.workload.eligibleDays, actual.workload.capacity.units, actual.workload.projected], [3, 18, 36]);
  assert.deepEqual([missed.workload.eligibleDays, missed.workload.capacity.units, missed.workload.projected, missed.workload.shortfall], [2, 12, 30, 10]);
  assert.equal(missed.workload.paceMinutes, 660, "22 h over 2 days: 11 h a day");
  assert.ok(missed.assumptions.some((a) => /Sat 28 Nov missed/.test(a.text)));
  assert.equal(JSON.stringify(src), before, "the records are untouched");
  // The actual scenario keeps the student's own time: tomorrow is still in it.
  assert.equal(actual.availability.off, undefined);
});

test("availability is the student's statement: cleaned, never invented, never beyond 16 hours", () => {
  const { availability, problems } = cleanAvailability({ today: 1200, perDay: 300, days: { "2026-11-20": 60, "2026-11-28": 90 }, off: ["2026-11-01", "2026-11-29"], rest: [0, 9] }, FRIDAY);
  assert.deepEqual(availability, { perDay: 300, days: { "2026-11-28": 90 }, off: ["2026-11-29"], rest: [0] });
  assert.deepEqual(problems.map((p) => p.field), ["today", "rest"]);
  assert.deepEqual(dayMinutes({}, FRIDAY, FRIDAY), { minutes: null, source: "unknown" }, "nothing said: unknown, not free");
  assert.deepEqual(withAvailability({ perDay: 300 }, { off: { date: "2026-11-28", on: true } }), { perDay: 300, off: ["2026-11-28"] });
  // The latest thing said about a day wins: a day given time is no longer a day off (today's, when today is named).
  assert.deepEqual(withAvailability({ off: ["2026-11-28", "2026-11-29"] }, { day: { date: "2026-11-28", minutes: 90 } }), { off: ["2026-11-29"], days: { "2026-11-28": 90 } });
  assert.deepEqual(withAvailability({ off: [FRIDAY] }, { today: 120 }, FRIDAY), { today: 120 });
  assert.deepEqual(dayMinutes(withAvailability({ off: [FRIDAY] }, { today: 120 }, FRIDAY), FRIDAY, FRIDAY), { minutes: 120, source: "today" });
  // Said back in the student's own terms.
  assert.equal(availabilityWords({ today: 360, perDay: 240, off: ["2026-11-29"] }, FRIDAY), "6 h today and 4 h on each other day; Sun 29 Nov unavailable");
  assert.equal(availabilityWords({ perDay: 90, rest: [0] }, FRIDAY), "1 h 30 min on each day; rest on Sundays");
  assert.equal(availabilityWords({}, FRIDAY), "no time given yet");
  // The day a shortfall would be covered, going on at the every-day figure: 4 h at 2 h a day after Sunday is Tuesday.
  assert.equal(dayCovering(240, "2026-11-29", FRIDAY, { perDay: 120 }), "2026-12-01");
  assert.equal(dayCovering(240, "2026-11-29", FRIDAY, {}), null, "no every-day figure: no date is offered");
  void goal;
});
