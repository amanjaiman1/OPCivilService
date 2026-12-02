import { test } from "node:test";
import assert from "node:assert/strict";
import type { Goal, Habit, JournalEntry, LifeEntry, MockTest } from "@/lib/types";
import { GOAL_METRICS, computeGoalProgress, emptyGoal, goalWindow, type GoalData } from "@/lib/goals";
import { HABIT_METRICS, evaluateDay, evaluateWeek, habitContext, habitTarget, suggestConnection } from "@/lib/habit-engine";
import { recognizeIntent } from "@/lib/intent/recognize";
import { GOAL_CAPABILITIES, HABIT_CAPABILITIES, goalTypeOf } from "@/lib/intent/capabilities";
import { addMonthsISO, normalizeIntent, readClock, readDeadline, readQuantities, readSchedule } from "@/lib/intent/text";
import { matchSubject } from "@/lib/intent/subjects";
import { connectionFor } from "@/lib/intent/activities";
import {
  blankPlan,
  changesMeasurement,
  goalFromPlan,
  periodFields,
  periodOf,
  planFromGoal,
  planFromIntent,
  validatePlan,
  withPeriod,
  type PlanField,
} from "@/lib/intent/goal-adapter";
import { applyInput, habitPlanFromIntent, habitTemplates, blankHabitPlan, planFromHabit, planToInput, validateHabitPlan } from "@/lib/intent/habit-adapter";
import { goalTemplates, planFromTemplate } from "@/lib/intent/templates";
import { progressFeedback, type ProgressState } from "@/lib/intent/impact";
import { relatedGoalFor } from "@/lib/intent/related";
import type { IntentAnswer, IntentContext } from "@/lib/intent/types";

/* Wednesday 2 December 2026. The Goals Engine's week is Monday 30 Nov to Sunday 6 Dec. */
const TODAY = "2026-12-02";
const SUBJECTS = [
  { id: "polity", name: "Polity & Governance" },
  { id: "modern", name: "Modern History" },
  { id: "ancient", name: "Ancient History" },
  { id: "geo", name: "Geography" },
  { id: "economy", name: "Economy" },
  { id: "socio", name: "Sociology" },
  { id: "csat", name: "CSAT" },
];
const ctx = (entity: "goal" | "habit", answer?: IntentAnswer): IntentContext & { timeFormat: "12h" } => ({
  entity,
  today: TODAY,
  subjects: SUBJECTS,
  dailyHourTarget: 6,
  timeFormat: "12h",
  answer,
});
const goalIntent = (t: string, answer?: IntentAnswer) => recognizeIntent(t, ctx("goal", answer));
const habitIntent = (t: string, answer?: IntentAnswer) => recognizeIntent(t, ctx("habit", answer));

/* ── recognition: the acceptance table ───────────────────────── */

test("Study 6 hours today: a study-hours goal for today", () => {
  const r = goalIntent("Study 6 hours today");
  assert.equal(r.state, "recognized");
  assert.equal(r.goal?.metric, "studyHours");
  assert.equal(r.quantity?.value, 6);
  assert.equal(r.period, "today");
  assert.deepEqual(r.missing, []);
});

test("Study 40 hours this week: a weekly total, one time, read from the journal", () => {
  const r = goalIntent("Study 40 hours this week");
  assert.equal(r.state, "recognized");
  assert.equal(r.goal?.metric, "studyHours");
  assert.equal(r.goal?.tracking, "auto");
  assert.equal(r.quantity?.value, 40);
  assert.equal(r.period, "thisWeek");
  assert.deepEqual(r.understood.map((u) => u.label), ["Study hours", "40 hours", "This week"]);
});

test("Study 15 hours of Polity: the subject by id, and the period asked for", () => {
  const r = goalIntent("Study 15 hours of Polity");
  assert.equal(r.goal?.metric, "subjectHours");
  assert.equal(r.subjectId, "polity");
  assert.equal(r.quantity?.value, 15);
  assert.deepEqual(r.missing, ["period"]);
});

test("Complete 10 topics this week; Attempt 5 mocks this month; Finish 2 books this month", () => {
  const topics = goalIntent("Complete 10 topics this week");
  assert.equal(topics.goal?.metric, "topicsCompleted");
  assert.equal(topics.quantity?.value, 10);
  assert.equal(topics.period, "thisWeek");
  const mocks = goalIntent("Attempt 5 mocks this month");
  assert.equal(mocks.goal?.metric, "mocksTaken");
  assert.equal(mocks.quantity?.value, 5);
  assert.equal(mocks.period, "thisMonth");
  const books = goalIntent("Finish 2 books this month");
  assert.equal(books.goal?.metric, "booksCompleted");
  assert.equal(books.quantity?.value, 2);
});

test("Average 65% in mocks: an average-percentage goal that asks for its period", () => {
  const r = goalIntent("Average 65% in mocks");
  assert.equal(r.goal?.metric, "mockAverage");
  assert.equal(r.quantity?.value, 65);
  assert.equal(r.quantity?.kind, "percent");
  assert.deepEqual(r.missing, ["period"]);
});

test("Finish 130 lectures in 40 days: a personal count with a deadline 40 days long, today included", () => {
  const r = goalIntent("Finish 130 lectures in 40 days");
  assert.equal(r.goal?.metric, "manual");
  assert.equal(r.goal?.tracking, "self");
  assert.equal(r.goal?.unit, "lectures");
  assert.equal(r.quantity?.value, 130);
  assert.equal(r.period, "byDate");
  assert.equal(r.deadline, "2027-01-10");
  const g = goalFromPlan(planFromIntent(r, blankPlan(), new Set(), TODAY), { ...emptyGoal({ createdOn: TODAY }) }, TODAY);
  assert.equal(goalWindow(g, TODAY).totalDays, 40);
});

test("Read 100 pages: personal progress, honestly not automatic", () => {
  const r = goalIntent("Read 100 pages of a book");
  assert.equal(r.state, "unsupported");
  assert.equal(r.goal?.metric, "manual");
  assert.equal(r.goal?.unit, "pages");
  assert.equal(r.quantity?.value, 100);
  assert.match(r.note ?? "", /doesn't record pages/);
});

test("Improve my mock performance: one question with the two real readings", () => {
  const r = goalIntent("Improve my mock performance");
  assert.equal(r.state, "clarify");
  assert.equal(r.clarify?.id, "mock-aim");
  assert.deepEqual(r.clarify?.options.map((o) => o.label), ["Attempt more mock tests", "Improve my average mock score", "Something else"]);
  const score = goalIntent("Improve my mock performance", r.clarify!.options[1].answer);
  assert.equal(score.goal?.metric, "mockAverage");
  const more = goalIntent("Improve my mock performance", r.clarify!.options[0].answer);
  assert.equal(more.goal?.metric, "mocksTaken");
});

test("Register for a test series: no number, no checklist, just mark it complete", () => {
  const r = goalIntent("Register for a test series");
  assert.equal(r.goal?.tracking, "done");
  assert.equal(r.quantity, undefined);
  assert.equal(r.activity, "oneOff");
});

test("Complete Modern History: something to complete, with steps offered, never subject confidence", () => {
  const r = goalIntent("Complete Modern History");
  assert.deepEqual([r.goal?.metric, r.goal?.tracking, r.offerSteps], ["manual", "done", true]);
  assert.equal(r.subjectId, "modern");
  const pct = goalIntent("Complete 100% of Polity");
  assert.notEqual(pct.goal?.metric, "subjectMastery", "100% of a subject is not 100% confidence");
  assert.equal(pct.offerSteps, true);
  assert.match(pct.note ?? "", /not as a confidence/);
});

test("habits: the acceptance table", () => {
  const study = habitIntent("Study for 6 hours every day");
  assert.deepEqual([study.habit?.metric, study.quantity?.value, study.schedule?.kind], ["studyHours", 6, "daily"]);
  const revise = habitIntent("Revise every day");
  assert.deepEqual([revise.habit?.metric, revise.schedule?.kind], ["revisionPasses", "daily"]);
  const sleep = habitIntent("Sleep at least 7 hours");
  assert.deepEqual([sleep.habit?.metric, sleep.quantity?.value], ["sleepHours", 7]);
  const wake = habitIntent("Wake up before 6 AM");
  assert.deepEqual([wake.habit?.metric, wake.time], ["wakeBy", "06:00"]);
  const bed = habitIntent("Go to bed by 11 PM");
  assert.deepEqual([bed.habit?.metric, bed.time], ["bedtimeBy", "23:00"]);
  const run = habitIntent("Run 4 km every day");
  assert.deepEqual([run.habit?.metric, run.quantity?.value, run.schedule?.kind], ["runKm", 4, "daily"]);
  const water = habitIntent("Drink 2 litres of water daily");
  assert.deepEqual([water.habit?.metric, water.quantity?.value], ["waterLiters", 2]);
  const news = habitIntent("Read the newspaper daily");
  assert.deepEqual([news.habit?.source, news.habit?.metric, news.state], ["manual", "check", "unsupported"]);
});

test("Exercise for 30 minutes: the frequency is asked, not assumed", () => {
  const r = habitIntent("Exercise for 30 minutes");
  assert.equal(r.habit?.metric, "exerciseMinutes");
  assert.equal(r.quantity?.value, 30);
  assert.deepEqual(r.missing, ["schedule"]);
  assert.equal(r.schedule, undefined);
});

test("Exercise 3 times a week means three days a week, not three minutes", () => {
  const r = habitIntent("Exercise 3 times a week");
  assert.deepEqual(r.schedule, { kind: "weekly", timesPerWeek: 3 });
  assert.equal(r.quantity?.value, 30, "the minutes are the default, shown as a suggestion");
  assert.ok(r.defaults.includes("target"));
});

test("a weekly total is not a weekly frequency", () => {
  const total = habitIntent("Study for a total of 40 hours each week");
  assert.deepEqual(total.schedule, { kind: "weeklyTotal" });
  assert.equal(total.quantity?.value, 40);
  const twice = habitIntent("Study 3 hours twice a week");
  assert.deepEqual(twice.schedule, { kind: "weekly", timesPerWeek: 2 });
  assert.equal(twice.quantity?.value, 3);
});

/* ── variations ──────────────────────────────────────────────── */

test("units in their common spellings", () => {
  for (const t of ["Study 6 hours today", "Study 6 hrs today", "Study 6 hr today", "Study 6h today", "study 6HRS today", "Studying 6 hours today"]) {
    assert.equal(goalIntent(t).quantity?.value, 6, t);
  }
  assert.equal(goalIntent("Study 6.5 hours today").quantity?.value, 6.5);
  assert.equal(goalIntent("Study 90 mins today").quantity?.value, 1.5, "minutes become hours for a study goal");
  assert.equal(goalIntent("Study 6 hours and 30 minutes today").quantity?.value, 6.5);
  assert.equal(habitIntent("Run 5 kilometres every day").quantity?.value, 5);
  assert.equal(habitIntent("Run 5 kilometers every day").quantity?.value, 5);
  assert.equal(habitIntent("Drink 2 liters of water every day").quantity?.value, 2);
  assert.equal(habitIntent("Drink 2 L of water every day").quantity?.value, 2);
  assert.equal(habitIntent("Drink 2000 ml of water every day").quantity?.value, 2);
  assert.equal(habitIntent("Meditate 15 min every day").quantity?.value, 15);
  assert.equal(goalIntent("Attempt 5 mock tests this month").goal?.metric, "mocksTaken");
  assert.equal(habitIntent("Revising daily").habit?.metric, "revisionPasses");
  assert.equal(habitIntent("Do revision every day").habit?.metric, "revisionPasses");
});

test("schedules: weekdays, named days, weekends, three times a week", () => {
  assert.deepEqual(habitIntent("Study 4 hours every weekday").schedule, { kind: "weekdays", days: [1, 2, 3, 4, 5] });
  assert.deepEqual(habitIntent("Run 5 km on Mondays and Thursdays").schedule, { kind: "weekdays", days: [1, 4] });
  assert.deepEqual(habitIntent("Exercise 45 minutes on weekends").schedule, { kind: "weekdays", days: [0, 6] });
  assert.deepEqual(habitIntent("Exercise three times a week").schedule, { kind: "weekly", timesPerWeek: 3 });
  assert.deepEqual(habitIntent("Meditate every morning").schedule, { kind: "daily" });
  assert.deepEqual(habitIntent("Walk 3 km 7 days a week").schedule, { kind: "daily" });
});

test("clock times in 12- and 24-hour forms; a bare hour is read as the activity's natural time", () => {
  assert.equal(readClock("wake up at 6:30 am").clock?.hhmm, "06:30");
  assert.equal(readClock("in bed by 11 pm").clock?.hhmm, "23:00");
  assert.equal(readClock("in bed by 23:15").clock?.hhmm, "23:15");
  assert.equal(readClock("up by 12 pm").clock?.hhmm, "12:00");
  assert.equal(readClock("up by 12 am").clock?.hhmm, "00:00");
  assert.equal(readClock("by midnight").clock?.hhmm, "00:00");
  const wake = habitIntent("Wake up at 6");
  assert.equal(wake.time, "06:00");
  assert.ok(wake.defaults.includes("time"), "an assumed AM is shown as a suggestion");
  assert.equal(habitIntent("Go to bed by 11").time, "23:00");
  assert.equal(habitIntent("Sleep by 1").time, "01:00", "1 at night is after midnight");
  assert.equal(habitIntent("Wake up by 6:30 AM").time, "06:30");
});

test("screen time is a limit, kept in minutes", () => {
  const r = habitIntent("Keep screen time below 2 hours");
  assert.equal(r.habit?.metric, "screenTimeUnder");
  assert.equal(r.quantity?.value, 120);
  const plan = habitPlanFromIntent(r, blankHabitPlan(TODAY, 6), new Set());
  assert.equal(plan.amount, "2", "shown in hours");
  assert.equal(planToInput(plan).target, 120, "saved in minutes, as the engine reads it");
});

test("number parsing stays narrow: no stray targets from unrelated words", () => {
  assert.deepEqual(readQuantities(normalizeIntent("Attempt 5 mocks")).quantities.map((q) => [q.value, q.noun]), [[5, "mocks"]]);
  assert.deepEqual(readQuantities(normalizeIntent("Read a book")).quantities, [], "'a book' is not a target of one");
  assert.deepEqual(readQuantities(normalizeIntent("Revise 1,000 questions")).quantities.map((q) => q.value), [1000]);
  assert.equal(goalIntent("Study for an hour today").quantity?.value, 1);
  assert.equal(goalIntent("Study half an hour today").quantity?.value, 0.5);
});

/* ── ambiguity ───────────────────────────────────────────────── */

test("two activities in one sentence are split, never saved as two records", () => {
  for (const entity of ["goal", "habit"] as const) {
    const r = recognizeIntent("Study 6 hours and exercise for 30 minutes", ctx(entity));
    assert.equal(r.state, "clarify");
    assert.equal(r.clarify?.id, "compound");
    assert.deepEqual(r.clarify?.options.map((o) => o.answer.text), ["Study 6 hours", "Exercise for 30 minutes"]);
    assert.equal(r.goal ?? r.habit, undefined, "nothing to save until it is split");
  }
  assert.equal(habitIntent("Wake up at 6 and go to bed by 11").clarify?.id, "compound");
  assert.notEqual(goalIntent("Study Art and Culture 5 hours this week").clarify?.id, "compound", "'and' inside a subject name isn't two things");
});

test("a subject shared by several of yours is asked about", () => {
  const r = goalIntent("Study history 10 hours this month");
  assert.equal(r.clarify?.id, "subject");
  assert.deepEqual(r.clarify?.options.map((o) => o.label), ["Modern History", "Ancient History", "All my study hours"]);
  assert.equal(r.subjectId, undefined, "never linked to a guess");
  const picked = goalIntent("Study history 10 hours this month", { subjectId: "modern" });
  assert.deepEqual([picked.goal?.metric, picked.subjectId, picked.state], ["subjectHours", "modern", "recognized"]);
  const all = goalIntent("Study history 10 hours this month", { subjectId: null });
  assert.equal(all.goal?.metric, "studyHours");
});

test("a subject the student doesn't have is never created, nor linked to all hours silently", () => {
  const r = recognizeIntent("Study 10 hours of Anthropology this week", { ...ctx("goal"), subjects: SUBJECTS });
  assert.equal(r.clarify?.id, "subject");
  assert.match(r.clarify!.question, /isn't one of your subjects/);
  assert.equal(r.subjectId, undefined);
});

test("subject-matching keeps to the student's own subjects and their aliases", () => {
  assert.deepEqual(matchSubject("study polity", SUBJECTS), { kind: "one", subject: SUBJECTS[0], text: "polity" });
  assert.equal(matchSubject("revise modern history", SUBJECTS)?.kind, "one");
  assert.equal(matchSubject("study geo for 2 hours", SUBJECTS)?.kind, "one");
  assert.equal(matchSubject("socio optional", SUBJECTS)?.kind, "one");
  assert.equal(matchSubject("study csat", SUBJECTS)?.kind, "one");
  assert.equal(matchSubject("study history", SUBJECTS)?.kind, "many");
  assert.equal(matchSubject("go for a walk", SUBJECTS), null);
});

test("a counted metric with a subject named asks whether to count every subject", () => {
  const r = goalIntent("Revise 15 Polity topics this week");
  assert.equal(r.clarify?.id, "subject-scope");
  const all = goalIntent("Revise 15 Polity topics this week", r.clarify!.options[0].answer);
  assert.deepEqual([all.goal?.metric, all.state], ["revisionPasses", "recognized"]);
  const mine = goalIntent("Revise 15 Polity topics this week", r.clarify!.options[1].answer);
  assert.equal(mine.goal?.metric, "manual");
});

test("a range of targets, a past date, a missing unit and a negation are all asked or kept personal", () => {
  const range = goalIntent("Study 6 to 8 hours today");
  assert.equal(range.clarify?.id, "range");
  assert.equal(goalIntent("Study 6 to 8 hours today", { target: 6 }).quantity?.value, 6);
  const past = goalIntent("Finish Polity by 2026-11-01");
  assert.match(past.note ?? "", /already passed/);
  const unit = goalIntent("Finish 130 in 40 days");
  assert.deepEqual(unit.missing, ["unit"]);
  const negated = habitIntent("Don't study after midnight");
  assert.deepEqual([negated.habit?.metric, negated.state], ["check", "custom"]);
  assert.equal(connectionFor("Stop sleeping late"), null, "a habit about avoiding something is never connected");
});

test("walking or running by time asks, since My Health records distance", () => {
  const r = habitIntent("Walk 30 minutes daily");
  assert.equal(r.clarify?.id, "distance");
  assert.equal(habitIntent("Walk 30 minutes daily", { personal: true }).habit?.metric, "check");
});

test("a one-time target typed into the habit form asks whether to repeat it or make it a goal", () => {
  const r = habitIntent("Study 40 hours this week");
  assert.equal(r.clarify?.id, "habit-or-goal");
  assert.match(r.clarify!.options[1].answer.href ?? "", /^\/goals\?new=1&intent=/);
  const weekly = habitIntent("Study 40 hours this week", { repeat: true });
  assert.deepEqual(weekly.schedule, { kind: "weeklyTotal" });
  assert.equal(weekly.quantity?.value, 40);
});

test("a routine typed into the goal form is pointed to habits, or kept as personal progress", () => {
  const r = goalIntent("Sleep at least 7 hours");
  assert.equal(r.clarify?.id, "habit-or-goal");
  const kept = goalIntent("Sleep at least 7 hours", { personal: true });
  assert.deepEqual([kept.goal?.metric, kept.goal?.tracking, kept.quantity?.value], ["manual", "self", 7]);
  const daily = goalIntent("Revise every day");
  assert.equal(daily.clarify?.id, "habit-or-goal");
  assert.equal(goalIntent("Revise every day", { keep: true }).clarify, undefined);
});

test("nothing recognised: a custom goal or habit, tracked personally", () => {
  const g = goalIntent("Learn to touch-type");
  assert.deepEqual([g.state, g.goal?.tracking], ["custom", "done"]);
  const h = habitIntent("Call home on Sundays");
  assert.deepEqual([h.state, h.habit?.metric, h.schedule], ["custom", "check", { kind: "weekdays", days: [0] }]);
});

/* ── dates ───────────────────────────────────────────────────── */

test("deadlines: relative, named days, month names, ISO, month and year ends", () => {
  const at = (t: string, today = TODAY) => readDeadline(normalizeIntent(t), today).deadline?.date;
  assert.equal(at("in 40 days"), "2027-01-10");
  assert.equal(at("within 2 weeks"), "2026-12-15");
  assert.equal(at("in 1 month"), "2027-01-01");
  assert.equal(at("by friday"), "2026-12-04");
  assert.equal(at("by wednesday"), TODAY, "today counts as the day itself");
  assert.equal(at("before friday"), "2026-12-03");
  assert.equal(at("by 15 dec"), "2026-12-15");
  assert.equal(at("by december 15th"), "2026-12-15");
  assert.equal(at("by 1 jan"), "2027-01-01", "a date already gone this year is next year's");
  assert.equal(at("by 2027-03-31"), "2027-03-31");
  assert.equal(at("by the end of the year"), "2026-12-31");
  assert.equal(at("by march"), "2027-03-31");
  assert.equal(at("tomorrow"), "2026-12-03");
  assert.equal(at("6 hours in a day"), undefined, "'in a day' is a rate, not a deadline");
});

test("leap years and month ends", () => {
  assert.equal(addMonthsISO("2028-01-31", 1), "2028-02-29");
  assert.equal(addMonthsISO("2027-01-31", 1), "2027-02-28");
  assert.equal(readDeadline("by 29 feb", "2027-03-01").deadline?.date, "2028-02-29", "the next 29 February that exists");
  assert.equal(readDeadline("in 1 month", "2028-01-31").deadline?.date, "2028-02-28");
});

test("periods save as the engine measures them: one-time ends on the period's last day", () => {
  assert.deepEqual(periodFields("thisWeek", TODAY), { horizon: "Weekly", deadline: "2026-12-06" });
  assert.deepEqual(periodFields("thisMonth", TODAY), { horizon: "Monthly", deadline: "2026-12-31" });
  assert.deepEqual(periodFields("thisQuarter", TODAY), { horizon: "Quarterly", deadline: "2026-12-31" });
  assert.deepEqual(periodFields("thisQuarter", "2027-02-28"), { horizon: "Quarterly", deadline: "2027-03-31" });
  assert.deepEqual(periodFields("today", TODAY), { horizon: "Daily", deadline: TODAY });
  assert.deepEqual(periodFields("everyWeek", TODAY), { horizon: "Weekly" });
  assert.deepEqual(periodFields("byDate", TODAY, "2027-01-10"), { horizon: "Long-term", deadline: "2027-01-10" });
  assert.deepEqual(periodFields("none", TODAY), { horizon: "Long-term" });
  // The week is Monday-first in the Goals Engine whatever the day: Sunday belongs to the week before.
  assert.deepEqual(periodFields("thisWeek", "2026-12-06"), { horizon: "Weekly", deadline: "2026-12-06" });
  assert.deepEqual(periodFields("thisWeek", "2026-12-07"), { horizon: "Weekly", deadline: "2026-12-13" });
});

test("a one-time weekly goal is judged over its own week after the week ends", () => {
  const journal = [
    { date: "2026-11-30", totalHours: 20 },
    { date: "2026-12-05", totalHours: 20 },
    { date: "2026-12-08", totalHours: 3 },
  ] as JournalEntry[];
  const data: GoalData = { journal, subjects: [], mocks: [], revisions: [], books: [], currentAffairs: [], reflections: [], mistakes: [], lifeLog: [] };
  const g: Goal = { id: "g", title: "Study 40 hours this week", horizon: "Weekly", metric: "studyHours", target: 40, status: "Active", createdOn: TODAY, deadline: "2026-12-06" };
  const during = computeGoalProgress(g, data, "2026-12-05");
  assert.equal(during.current, 40);
  const after = computeGoalProgress(g, data, "2026-12-09");
  assert.equal(after.window.start, "2026-11-30", "still that week, not the new one");
  assert.equal(after.current, 40);
  assert.equal(after.health, "achieved");
  assert.equal(after.readyToComplete, true);
  // A repeating weekly goal (no deadline) still moves on to the new week, as before.
  const repeating = computeGoalProgress({ ...g, deadline: undefined }, data, "2026-12-09");
  assert.equal(repeating.window.start, "2026-12-07");
  assert.equal(repeating.current, 3);
});

/* ── goals: the plan, editing and explicit choices ───────────── */

test("explicit choices win over the suggestion as the sentence changes", () => {
  const explicit = new Set<PlanField>(["target"]);
  let plan = planFromIntent(goalIntent("Study 40 hours this week"), blankPlan(), new Set(), TODAY);
  plan = { ...plan, target: "45" };
  plan = planFromIntent(goalIntent("Study 40 hours this month"), plan, explicit, TODAY);
  assert.equal(plan.target, "45", "the hand-typed target stays");
  assert.equal(plan.period, "thisMonth", "the period follows the new words");
  assert.equal(plan.deadline, "2026-12-31");
});

test("changing the period moves the deadline with it, unless the deadline was chosen by hand", () => {
  const plan = planFromIntent(goalIntent("Study 40 hours this week"), blankPlan(), new Set(), TODAY);
  assert.equal(withPeriod(plan, "thisMonth", TODAY, false).deadline, "2026-12-31");
  assert.equal(withPeriod(plan, "everyWeek", TODAY, false).deadline, "");
  assert.equal(withPeriod({ ...plan, deadline: "2026-12-04" }, "thisMonth", TODAY, true).deadline, "2026-12-04");
});

test("templates fill in an editable, named plan", () => {
  const [study] = goalTemplates({ dailyHourTarget: 6 });
  const plan = planFromTemplate(study, blankPlan(), TODAY);
  assert.deepEqual([plan.type, plan.target, plan.period, plan.deadline], ["studyHours", "36", "thisWeek", "2026-12-06"]);
  assert.equal(plan.title, "Study 36 hours this week");
  for (const t of goalTemplates()) assert.ok(planFromTemplate(t, blankPlan(), TODAY).type === t.type);
});

test("a completion-only goal saves without a number, and shows no percentage", () => {
  const plan = planFromIntent(goalIntent("Register for a test series"), blankPlan(), new Set(), TODAY);
  const goal = goalFromPlan(plan, emptyGoal({ id: "g1", createdOn: TODAY }), TODAY);
  assert.equal(goal.metric, "manual");
  assert.equal(goal.target, undefined);
  assert.equal(goal.horizon, "Long-term");
  assert.equal(goalTypeOf(goal), "done");
  assert.deepEqual(validatePlan(plan, emptyGoal({ createdOn: TODAY }), TODAY, true), {});
  const p = computeGoalProgress(goal, { journal: [], subjects: [], mocks: [], revisions: [], books: [], currentAffairs: [], reflections: [], mistakes: [], lifeLog: [] }, TODAY);
  assert.equal(p.pct, null);
});

test("a checklist goal needs a step; a measured goal needs its period and target", () => {
  const offered = planFromIntent(goalIntent("Complete Modern History"), blankPlan(), new Set(), TODAY);
  assert.deepEqual(validatePlan(offered, emptyGoal({ createdOn: TODAY }), TODAY, true), {}, "it can be saved as it is");
  const steps = { ...offered, type: "milestones" as const, steps: [{ id: "s0", title: "" }] };
  assert.ok(validatePlan(steps, emptyGoal({ createdOn: TODAY }), TODAY, true).steps);
  const filled = { ...steps, steps: [{ id: "s1", title: "Revolt of 1857" }, { id: "s2", title: "" }] };
  const goal = goalFromPlan(filled, emptyGoal({ createdOn: TODAY }), TODAY);
  assert.deepEqual([goal.metric, goal.target, goal.milestones?.length, goal.linkedSubjectId], ["milestones", 1, 1, "modern"]);
  const noPeriod = planFromIntent(goalIntent("Study 15 hours of Polity"), blankPlan(), new Set(), TODAY);
  assert.equal(validatePlan(noPeriod, emptyGoal({ createdOn: TODAY }), TODAY, true).period, "Choose a time period.");
  const mock = planFromIntent(goalIntent("Average 165% in mocks this month"), blankPlan(), new Set(), TODAY);
  assert.ok(validatePlan(mock, emptyGoal({ createdOn: TODAY }), TODAY, true).target, "a percentage over 100 is refused");
});

test("editing keeps every saved field, and an old goal's window exactly as it was", () => {
  const old: Goal = {
    id: "g-old",
    title: "45 hours this week",
    horizon: "Weekly",
    metric: "manual",
    target: 45,
    current: 12,
    unit: "hrs",
    deadline: "2027-03-01",
    status: "Active",
    createdOn: "2026-10-01",
    category: "Study",
    priority: "High",
    linkedSubjectId: "polity",
    milestones: [{ id: "m1", title: "Plan", doneOn: "2026-10-02" }],
    progressLog: [{ id: "p1", date: "2026-10-03", value: 12 }],
    notes: [{ id: "n1", date: "2026-10-04", text: "Keep going" }],
    journalDates: ["2026-10-03"],
    fileIds: ["f1"],
    completedOn: undefined,
  };
  const plan = planFromGoal(old, TODAY);
  assert.equal(plan.period, "keep", "a weekly goal with a March deadline isn't squeezed into a new choice");
  assert.deepEqual(goalFromPlan(plan, old, TODAY), { ...old, completedOn: undefined });
  assert.equal(changesMeasurement(old, plan), false);
  assert.equal(changesMeasurement(old, { ...plan, type: "studyHours" }), true);
  const switched = goalFromPlan({ ...plan, type: "studyHours" }, old, TODAY);
  assert.deepEqual(switched.progressLog, old.progressLog, "readings typed by hand are kept when tracking changes");
  assert.deepEqual(switched.milestones, old.milestones);
  assert.equal(switched.id, old.id);
});

test("periodOf reads saved goals back without changing them", () => {
  const g = (over: Partial<Goal>): Goal => ({ id: "g", title: "x", horizon: "Weekly", status: "Active", createdOn: TODAY, ...over });
  assert.equal(periodOf(g({}), TODAY), "everyWeek");
  assert.equal(periodOf(g({ deadline: "2026-12-06" }), TODAY), "thisWeek");
  assert.equal(periodOf(g({ deadline: "2026-12-06" }), "2026-12-08"), "keep", "last week's one-time goal isn't relabelled 'this week'");
  assert.equal(periodOf(g({ horizon: "Long-term" }), TODAY), "none");
  assert.equal(periodOf(g({ horizon: "Long-term", deadline: "2027-01-01" }), TODAY), "byDate");
});

/* ── habits: plans, migration safety and evidence ────────────── */

test("an existing habit round-trips through the form unchanged", () => {
  const habits: Habit[] = [
    { id: "h1", name: "Daily study", createdOn: "2026-10-01", cadence: "daily", log: { "2026-10-02": true }, source: "journal", metric: "studyHours", target: 6, schedule: { kind: "daily" }, allowManual: true, countFrom: "2026-10-01", remindAt: "20:00", category: "Study", icon: "book" },
    { id: "h2", name: "Read the newspaper", createdOn: "2026-10-01", cadence: "daily", log: {}, source: "manual", metric: "check", schedule: { kind: "weekdays", days: [1, 3, 5] }, description: "Editorials" },
    { id: "h3", name: "In bed by eleven", createdOn: "2026-10-01", cadence: "daily", log: {}, source: "life", metric: "bedtimeBy", target: 660, schedule: { kind: "weekly", timesPerWeek: 5 }, countFrom: "2026-09-01" },
    { id: "h4", name: "Screen time", createdOn: "2026-10-01", cadence: "daily", log: {}, source: "life", metric: "screenTimeUnder", target: 90, schedule: { kind: "daily" }, countFrom: "2026-10-01" },
    { id: "h5", name: "Polity hours", createdOn: "2026-10-01", cadence: "daily", log: {}, source: "journal", metric: "subjectHours", target: 1.5, subjectId: "polity", schedule: { kind: "weeklyTotal" }, countFrom: "2026-10-01" },
  ];
  for (const h of habits) {
    const saved = applyInput(h, planToInput(planFromHabit(h, TODAY, 6)));
    for (const key of ["source", "metric", "target", "schedule", "allowManual", "countFrom", "subjectId", "remindAt", "log", "id", "createdOn"] as const) {
      assert.deepEqual(saved[key], h[key], `${h.id}.${key}`);
    }
  }
});

test("'Let me also mark it done myself' is allowManual, and never on a weekly total", () => {
  const plan = { ...habitPlanFromIntent(habitIntent("Study for 6 hours every day"), blankHabitPlan(TODAY, 6), new Set()), alsoManual: true };
  assert.equal(planToInput(plan).allowManual, true);
  assert.equal(planToInput({ ...plan, scheduleKind: "weeklyTotal" }).allowManual, undefined);
  assert.equal(planToInput({ ...plan, mode: "self" }).allowManual, undefined);
});

test("a check-off never becomes study hours: evidence stays separate", () => {
  const h: Habit = { id: "h", name: "Study 6 hours", createdOn: "2026-11-01", cadence: "daily", log: { [TODAY]: true }, source: "journal", metric: "studyHours", target: 6, allowManual: true, countFrom: "2026-11-01" };
  const data = { journal: [] as JournalEntry[], lifeLog: [], revisions: [], plans: [], subjects: [] };
  const day = evaluateDay(h, habitContext(data, TODAY), TODAY);
  assert.equal(day.done, true);
  assert.equal(day.via, "manual");
  assert.equal(day.value, null, "no hours were invented");
  assert.equal(data.journal.length, 0);
});

test("a weekly total can be a week's worth: 40 hours is kept, not reset to the default", () => {
  const h: Habit = { id: "h", name: "40 a week", createdOn: "2026-11-01", cadence: "daily", log: {}, source: "journal", metric: "studyHours", target: 40, schedule: { kind: "weeklyTotal" }, countFrom: "2026-11-01" };
  assert.equal(habitTarget(h), 40);
  assert.equal(habitTarget({ ...h, schedule: { kind: "daily" } }), 6, "a day is still held to one day's maximum");
  const plan = habitPlanFromIntent(habitIntent("Study for a total of 40 hours each week"), blankHabitPlan(TODAY, 6), new Set());
  assert.deepEqual(validateHabitPlan(plan, [], TODAY), {});
  assert.equal(validateHabitPlan({ ...plan, scheduleKind: "daily" }, [], TODAY).amount, "Enter a number from 0.5 to 16.");
});

test("the habit form asks how often when the sentence doesn't say", () => {
  const plan = habitPlanFromIntent(habitIntent("Exercise for 30 minutes"), blankHabitPlan(TODAY, 6), new Set());
  assert.equal(plan.scheduleKind, null);
  assert.equal(validateHabitPlan(plan, [], TODAY).schedule, "Choose how often.");
});

test("habit templates reuse the engine's presets", () => {
  const list = habitTemplates({ dailyHourTarget: 5 });
  const byId = new Map(list.map((t) => [t.id, t.preset]));
  assert.deepEqual([byId.get("study")?.metric, byId.get("study")?.target], ["studyHours", 5]);
  assert.equal(byId.get("news")?.source, "manual");
  assert.equal(byId.get("plan")?.schedule.kind, "weeklyTotal");
  assert.ok(list.length >= 11);
});

test("one set of rules: suggestConnection agrees with the INTENT Engine", () => {
  const manual = (name: string): Habit => ({ id: "m", name, createdOn: TODAY, cadence: "daily", log: {} });
  assert.equal(suggestConnection(manual("Study six hours"))?.metric, "studyHours");
  assert.equal(suggestConnection(manual("Morning revision"))?.metric, "revisionPasses");
  assert.equal(suggestConnection(manual("Sleep early"))?.metric, "bedtimeBy");
  assert.equal(suggestConnection(manual("Sleep 7 hours"))?.metric, "sleepHours");
  assert.equal(suggestConnection(manual("Up early"))?.metric, "wakeBy");
  assert.equal(suggestConnection(manual("Gym"))?.metric, "exerciseMinutes");
  assert.equal(suggestConnection(manual("Read the newspaper")), null, "the newspaper is never connected to current affairs");
  assert.equal(suggestConnection(manual("Answer writing")), null);
  assert.match(suggestConnection(manual("Study six hours"))!.reason, /study hours you already record in Daily Journal/);
});

/* ── the registry agrees with the engines ────────────────────── */

test("every capability names a metric the engines really measure, and every metric has one", () => {
  const goalIds = new Set(GOAL_METRICS.map((m) => m.id));
  for (const c of GOAL_CAPABILITIES) assert.ok(goalIds.has(c.metric), c.id);
  for (const m of GOAL_METRICS) assert.ok(GOAL_CAPABILITIES.some((c) => c.id === m.id), m.id);
  for (const m of HABIT_METRICS) {
    const cap = HABIT_CAPABILITIES.find((c) => c.metric === m.id);
    assert.ok(cap, m.id);
    assert.equal(cap!.source, m.source, `${m.id} source`);
    assert.equal(cap!.weeklyTotal, m.compare === "atLeast", `${m.id} weekly total only for amounts that add up`);
  }
  const revision = GOAL_CAPABILITIES.find((c) => c.id === "revisionPasses")!;
  assert.match(revision.limitation ?? "", /not revision sessions/, "the revision count is described as it really counts");
  const mastery = GOAL_CAPABILITIES.find((c) => c.id === "subjectMastery")!;
  assert.match(mastery.limitation ?? "", /confidence, not how much of the syllabus/);
});

/* ── connected progress ──────────────────────────────────────── */

function state(over: Partial<ProgressState> = {}): ProgressState {
  return {
    goals: [],
    habits: [],
    journal: [],
    subjects: [],
    mocks: [],
    revisions: [],
    books: [],
    currentAffairs: [],
    reflections: [],
    mistakes: [],
    lifeLog: [],
    plans: [],
    profile: { weekStart: 1 },
    ...over,
  };
}

const weeklyGoal: Goal = { id: "wg", title: "Weekly study goal", horizon: "Weekly", metric: "studyHours", target: 40, status: "Active", createdOn: "2026-11-30", deadline: "2026-12-06" };
const dailyHabit: Habit = { id: "dh", name: "Daily study", createdOn: "2026-11-30", cadence: "daily", log: {}, source: "journal", metric: "studyHours", target: 6, countFrom: "2026-11-30" };
const day = (date: string, hours: number): JournalEntry => ({ date, totalHours: hours, blocks: [{ subjectId: "", hours }] }) as unknown as JournalEntry;

test("one study record moves the weekly goal and the daily habit, and is still one record", () => {
  const before = state({ goals: [weeklyGoal], habits: [dailyHabit], journal: [day("2026-11-30", 24)] });
  const after = state({ goals: [weeklyGoal], habits: [dailyHabit], journal: [day("2026-11-30", 24), day(TODAY, 6)] });
  const fb = progressFeedback(before, after, TODAY, TODAY);
  assert.deepEqual(fb.lines, ["Daily study: 6 h of 6 h · completed", "Weekly study goal: 24 → 30 of 40 hours"]);
  assert.equal(after.journal.filter((j) => j.date === TODAY).length, 1);
});

test("saving the same thing again says nothing; a correction down is said neutrally", () => {
  const s = state({ goals: [weeklyGoal], habits: [dailyHabit], journal: [day("2026-11-30", 24), day(TODAY, 6)] });
  assert.deepEqual(progressFeedback(s, { ...s, journal: [...s.journal] }, TODAY, TODAY).lines, [], "a retry is not new progress");
  const corrected = { ...s, journal: [day("2026-11-30", 22), day(TODAY, 6)] };
  assert.deepEqual(progressFeedback(s, corrected, "2026-11-30", TODAY).lines, ["Weekly study goal: now 28 of 40 hours after the correction"]);
});

test("a record that moves nothing reports nothing, and paused or manual goals are left out", () => {
  const manual: Goal = { ...weeklyGoal, id: "m", metric: "manual", current: 3 };
  const paused: Goal = { ...weeklyGoal, id: "p", status: "Paused" };
  const before = state({ goals: [manual, paused] });
  const after = state({ goals: [manual, paused], journal: [day(TODAY, 5)] });
  assert.deepEqual(progressFeedback(before, after, TODAY, TODAY).lines, []);
  const life = state({ lifeLog: [{ id: "l", date: TODAY, waterLiters: 2 } as LifeEntry] });
  assert.deepEqual(progressFeedback(state(), life, TODAY, TODAY).lines, []);
});

test("a mock score moves the average goal by percentage, not raw marks", () => {
  const goal: Goal = { id: "mg", title: "Average 65% in mocks", horizon: "Monthly", metric: "mockAverage", target: 65, status: "Active", createdOn: "2026-12-01" };
  const mock = (id: string, score: number, max: number): MockTest => ({ id, date: TODAY, score, max }) as unknown as MockTest;
  const before = state({ goals: [goal], mocks: [mock("a", 100, 200)] });
  const after = state({ goals: [goal], mocks: [mock("a", 100, 200), mock("b", 80, 100)] });
  assert.deepEqual(progressFeedback(before, after, TODAY, TODAY).lines, ["Average 65% in mocks: 50% → 65% (target 65%) · target reached"]);
});

test("weekly-frequency habits report days, weekly totals report the week's amount", () => {
  const thrice: Habit = { ...dailyHabit, id: "t", name: "Study three days", target: 2, schedule: { kind: "weekly", timesPerWeek: 3 } };
  const total: Habit = { ...dailyHabit, id: "w", name: "Forty a week", target: 40, schedule: { kind: "weeklyTotal" } };
  const before = state({ habits: [thrice, total], journal: [day("2026-11-30", 3)] });
  const after = state({ habits: [thrice, total], journal: [day("2026-11-30", 3), day(TODAY, 4)] });
  const ctxAfter = habitContext(after, TODAY);
  assert.equal(evaluateWeek(total, ctxAfter, TODAY).achieved, 7);
  assert.deepEqual(progressFeedback(before, after, TODAY, TODAY).lines.sort(), ["Forty a week: 7 h of 40 h this week", "Study three days: 2 of 3 days this week"]);
});

/* ── Roadmap: related goals need real evidence ───────────────── */

test("a Roadmap objective is matched to a goal only on real evidence", () => {
  const goals: Goal[] = [
    { id: "mh", title: "Complete Modern History", horizon: "Long-term", metric: "milestones", status: "Active", createdOn: TODAY, linkedSubjectId: "modern", milestones: [] },
    { id: "pol", title: "Study 15 hours of Polity this week", horizon: "Weekly", metric: "subjectHours", target: 15, status: "Active", createdOn: TODAY, linkedSubjectId: "polity" },
    { id: "done", title: "Modern History notes", horizon: "Long-term", metric: "manual", status: "Completed", createdOn: TODAY },
  ];
  assert.equal(relatedGoalFor({ title: "Complete Modern History Chapter 3" }, goals, SUBJECTS)?.goal.id, "mh");
  assert.equal(relatedGoalFor({ title: "Read Laxmikanth chapters", subjectId: "polity" }, goals, SUBJECTS)?.goal.id, "pol");
  assert.equal(relatedGoalFor({ title: "Complete chapter 3" }, goals, SUBJECTS), null, "shared filler words are not evidence");
  assert.equal(relatedGoalFor({ title: "Complete Modern History Chapter 3", goalId: "pol" }, goals, SUBJECTS), null, "already linked");
  const tie: Goal[] = [goals[0], { ...goals[0], id: "mh2" }];
  assert.equal(relatedGoalFor({ title: "Complete Modern History Chapter 3" }, tie, SUBJECTS), null, "a tie is never guessed");
});

/* ── privacy and bounds ──────────────────────────────────────── */

test("recognition is bounded and offline: long text is cut, nothing is fetched", () => {
  const long = `Study 6 hours today ${"and more ".repeat(200)}`;
  const started = performance.now();
  const r = goalIntent(long);
  assert.ok(performance.now() - started < 50);
  assert.ok(r.text.length > 200 && normalizeIntent(long).length <= 200);
  assert.equal(readSchedule("").read, null);
});
