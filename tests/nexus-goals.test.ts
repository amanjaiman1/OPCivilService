import { test } from "node:test";
import assert from "node:assert/strict";
import {
  GOAL_METRICS,
  atTarget,
  categoryForGoal,
  computeGoalProgress,
  goalCategory,
  groupGoalProgress,
  metricDef,
  revisionPassesIn,
  suggestedCategory,
  suggestedRecategorisation,
  type GoalData,
} from "@/lib/goals";
import { GOAL_CAPABILITIES, HABIT_CAPABILITIES } from "@/lib/intent/capabilities";
import { HABIT_METRICS } from "@/lib/habit-engine";
import { recognizeIntent } from "@/lib/intent/recognize";
import { planFromIntent, blankPlan } from "@/lib/intent/goal-adapter";
import { categoryCounts, DEFAULT_FILTER, remainingText, targetReached } from "@/lib/ascend";
import { connectionOffer, unitFits } from "@/lib/nexus/goal-connection";
import { ACTIVITY_REGISTRY, activityForGoalMetric } from "@/lib/nexus/activity-registry";
import { lifeReading } from "@/lib/nexus/readings";
import type { Goal, JournalEntry, LifeEntry, RevisionItem, RoadmapPlan } from "@/lib/types";

/* PROJECT NEXUS — the Goals Engine's new measures, and the one category rule. */

const TODAY = "2026-11-25"; // a Wednesday; the week runs 23–29 Nov
const empty: GoalData = { journal: [], subjects: [], mocks: [], revisions: [], books: [], currentAffairs: [], reflections: [], mistakes: [], lifeLog: [], plans: [] };
const goal = (over: Partial<Goal>): Goal => ({ id: "g", title: "A goal", horizon: "Weekly", target: 10, status: "Active", createdOn: "2026-11-01", ...over });
const life = (date: string, over: Partial<LifeEntry>): LifeEntry => ({ id: `life-${date}`, date, ...over });
const day = (date: string, over: Partial<JournalEntry> = {}): JournalEntry => ({ id: `j-${date}`, date, blocks: [], totalHours: 0, mood: 3, energy: 3, motivation: 3, focus: 3, ...over });
const item = (over: Partial<RevisionItem>): RevisionItem => ({ id: "r1", subjectId: "polity", topic: "Parliament", addedOn: "2026-11-01", nextDue: "2026-12-01", intervalDays: 3, repetitions: 1, confidence: 3, ...over });

/* ── the registry and the engines agree ─────────────────────── */

test("every measured goal capability files under the category its metric belongs to", () => {
  for (const c of GOAL_CAPABILITIES) {
    if (c.tracking !== "auto") continue;
    assert.equal(c.category, suggestedCategory(c.metric), c.id);
  }
});

test("every My Health measurement a habit reads, a goal can read too (except a time of day)", () => {
  const lifeHabits = HABIT_METRICS.filter((m) => m.source === "life" && m.id !== "bedtimeBy" && m.id !== "wakeBy");
  for (const h of lifeHabits) {
    const activity = ACTIVITY_REGISTRY.find((a) => a.habitMetrics.includes(h.id));
    assert.ok(activity, `${h.id} is in the activity registry`);
    assert.ok(activity!.goalMetrics.length > 0, `${h.id} has a goal metric too (${activity!.id})`);
  }
});

test("the activity registry names only metrics the engines measure, and covers every measured goal", () => {
  const goalIds = new Set(GOAL_METRICS.map((m) => m.id));
  const habitIds = new Set(HABIT_METRICS.map((m) => m.id));
  const ids = new Set<string>();
  for (const a of ACTIVITY_REGISTRY) {
    assert.ok(!ids.has(a.id), `unique id ${a.id}`);
    ids.add(a.id);
    for (const m of a.goalMetrics) assert.ok(goalIds.has(m), `${a.id}: goal metric ${m}`);
    for (const m of a.habitMetrics) assert.ok(habitIds.has(m), `${a.id}: habit metric ${m}`);
    // Health permission exactly where the record is My Health.
    assert.equal(a.permission === "health", a.source.module === "My Health", `${a.id} permission`);
  }
  for (const m of GOAL_METRICS) {
    if (["manual", "milestones", "subjectMastery"].includes(m.id)) continue;
    assert.ok(activityForGoalMetric(m.id), `${m.id} is described`);
    assert.equal(m.privacy === "health", activityForGoalMetric(m.id)!.permission === "health", `${m.id} privacy`);
  }
  // Every habit capability still has an engine metric (the Project Intent test does the reverse).
  for (const c of HABIT_CAPABILITIES) assert.ok(habitIds.has(c.metric), c.metric);
});

test("the shared reading rule: a real reading, never a blank, zero distance or NaN; zero screen time is a reading", () => {
  assert.equal(lifeReading(life(TODAY, { runKm: 4 }), "run"), 4);
  assert.equal(lifeReading(life(TODAY, { runKm: 0 }), "run"), null);
  assert.equal(lifeReading(life(TODAY, { runKm: Number.NaN }), "run"), null);
  assert.equal(lifeReading(life(TODAY, { screenTimeMin: 0 }), "screen"), 0);
  assert.equal(lifeReading(life(TODAY, { sleepHours: 30 }), "sleep"), null, "more than a day isn't a night");
});

/* ── health ─────────────────────────────────────────────────── */

test("distance, exercise and meditation add up over the window; days outside it and the future never count", () => {
  const data = { ...empty, lifeLog: [life("2026-11-20", { runKm: 9 }), life("2026-11-23", { runKm: 5, exerciseMinutes: 40, meditationMin: 10 }), life(TODAY, { runKm: 4, exerciseMinutes: 30 }), life("2026-11-27", { runKm: 7 })] };
  assert.equal(computeGoalProgress(goal({ metric: "runKm", target: 30 }), data, TODAY).current, 9);
  assert.equal(computeGoalProgress(goal({ metric: "exerciseMinutes", target: 150 }), data, TODAY).current, 70);
  assert.equal(computeGoalProgress(goal({ metric: "meditationMinutes", target: 60 }), data, TODAY).current, 10);
  const p = computeGoalProgress(goal({ metric: "runKm", target: 30 }), data, TODAY);
  assert.equal(p.metric.kind, "sum");
  assert.ok(p.requiredPerDay != null && p.requiredPerDay > 0, "a cumulative distance has a pace");
});

test("sleep and water are averages of the days recorded; a day with nothing is unknown, not zero", () => {
  const data = { ...empty, lifeLog: [life("2026-11-23", { sleepHours: 6, waterLiters: 2 }), life("2026-11-24", { sleepHours: 8 }), life(TODAY, {})] };
  const sleep = computeGoalProgress(goal({ metric: "sleepHours", target: 7 }), data, TODAY);
  assert.deepEqual([sleep.current, sleep.pct, sleep.requiredPerDay], [7, 100, null]);
  assert.equal(computeGoalProgress(goal({ metric: "waterLiters", target: 3 }), data, TODAY).current, 2);
  const none = computeGoalProgress(goal({ metric: "waterLiters", target: 3 }), empty, TODAY);
  assert.deepEqual([none.current, none.health], [null, "unmeasurable"]);
  assert.match(remainingText(sleep) ?? "", /Target reached/);
  assert.match(remainingText(computeGoalProgress(goal({ metric: "sleepHours", target: 8 }), data, TODAY)) ?? "", /Aiming for 8 hours a night/);
});

test("screen time is a limit kept, not an amount reached: met only when the period ends within it", () => {
  const within = { ...empty, lifeLog: [life("2026-11-23", { screenTimeMin: 60 }), life(TODAY, { screenTimeMin: 120 })] };
  const g = goal({ metric: "screenTimeHours", target: 2 });
  const mid = computeGoalProgress(g, within, TODAY);
  assert.deepEqual([mid.current, mid.health, mid.readyToComplete, atTarget(mid), targetReached(mid)], [1.5, "onTrack", false, false, false]);
  assert.match(remainingText(mid) ?? "", /Within your 2 hours limit/);
  const over = computeGoalProgress(g, { ...empty, lifeLog: [life(TODAY, { screenTimeMin: 300 })] }, TODAY);
  assert.deepEqual([over.current, over.health, targetReached(over)], [5, "behind", false]);
  assert.match(remainingText(over) ?? "", /over your limit/);
  // After the week: kept, so it is achieved; or missed.
  const after = "2026-11-30";
  const ended = computeGoalProgress({ ...g, deadline: "2026-11-29" }, within, after);
  assert.deepEqual([ended.health, ended.readyToComplete, targetReached(ended)], ["achieved", true, true]);
  const missed = computeGoalProgress({ ...g, deadline: "2026-11-29" }, { ...empty, lifeLog: [life("2026-11-24", { screenTimeMin: 300 })] }, after);
  assert.equal(missed.health, "missed");
  assert.equal(metricDef("screenTimeHours").direction, "atMost");
});

/* ── revision: the pass history, not the last pass ─────────── */

test("topics revised read every day each topic was revised, so last week keeps its count", () => {
  const data = {
    ...empty,
    revisions: [
      item({ id: "r1", passes: ["2026-11-17", "2026-11-24"], lastRevised: "2026-11-24" }),
      item({ id: "r2", topic: "DPSP", passes: ["2026-11-18"], lastRevised: "2026-11-18" }),
      item({ id: "r3", topic: "Old one", lastRevised: "2026-11-24" }), // revised before history was kept
    ],
  };
  const lastWeek = goal({ metric: "revisionPasses", horizon: "Weekly", deadline: "2026-11-22", createdOn: "2026-11-16" });
  assert.equal(computeGoalProgress(lastWeek, data, TODAY).current, 2, "r1 and r2 were revised in the week of 16 Nov");
  assert.equal(computeGoalProgress(goal({ metric: "revisionPasses" }), data, TODAY).current, 2, "this week: r1 again, and r3");
});

test("one revision marked in the tracker and in the journal is one pass; another day is another pass", () => {
  const data = {
    ...empty,
    revisions: [item({ id: "r1", passes: ["2026-11-23", TODAY], journalPasses: { "2026-11-23": "journal" } })],
    journal: [
      day("2026-11-23", { revisionSessions: [{ topic: "Parliament", subjectId: "polity", revisionItemId: "r1" }] }),
      day("2026-11-24", { revisionSessions: [{ topic: "parliament", subjectId: "polity" }, { topic: "Federalism", subjectId: "polity", recalled: false }] }),
    ],
  };
  const passes = revisionPassesIn(data, { start: "2026-11-23", end: "2026-11-29" }, TODAY);
  assert.equal(passes.length, 4, "r1 on 23, 24 and 25, and Federalism on 24");
  assert.equal(computeGoalProgress(goal({ metric: "revisionPassesTotal" }), data, TODAY).current, 4);
  assert.equal(computeGoalProgress(goal({ metric: "revisionPasses" }), data, TODAY).current, 2, "two different topics");
  assert.equal(computeGoalProgress(goal({ metric: "subjectRevisions", linkedSubjectId: "polity" }), data, TODAY).current, 2);
  assert.equal(computeGoalProgress(goal({ metric: "subjectRevisions", linkedSubjectId: "history" }), data, TODAY).current, 0);
});

test("topics finished in one subject count each topic once", () => {
  const data = {
    ...empty,
    journal: [
      day("2026-11-23", { completedTopics: [{ id: "c1", name: "Parliament", subjectId: "polity", topicId: "t1" }, { id: "c2", name: "Mughals", subjectId: "history", topicId: "t9" }] }),
      day(TODAY, { completedTopics: [{ id: "c3", name: "Parliament", subjectId: "polity", topicId: "t1" }, { id: "c4", name: "DPSP", subjectId: "polity", topicId: "t2" }] }),
    ],
  };
  assert.equal(computeGoalProgress(goal({ metric: "subjectTopicsCompleted", linkedSubjectId: "polity" }), data, TODAY).current, 2);
  assert.equal(computeGoalProgress(goal({ metric: "subjectTopicsCompleted" }), data, TODAY).problem, "Choose the subject this goal is for.");
});

test("planned activities count on the day they were completed, exactly as the habit counts them", () => {
  const plan = (items: RoadmapPlan["items"]): RoadmapPlan => ({ id: "p", level: "week", start: "2026-11-23", end: "2026-11-29", items, createdAt: "x", updatedAt: "x" });
  const done = (id: string, completedOn: string) => ({ id, kind: "activity" as const, title: id, status: "completed" as const, completedAt: `${completedOn}T10:00:00Z`, completedOn, createdAt: "x" });
  const data = { ...empty, plans: [plan([done("a", "2026-11-23"), done("b", TODAY), done("c", "2026-11-20"), { id: "d", kind: "activity", title: "d", status: "inProgress", createdAt: "x" }, { ...done("e", TODAY), kind: "milestone" }])] };
  assert.equal(computeGoalProgress(goal({ metric: "roadmapActivities" }), data, TODAY).current, 2);
  const noPlans = { ...empty, plans: undefined };
  assert.equal(computeGoalProgress(goal({ metric: "roadmapActivities" }), noPlans, TODAY).problem, "Nothing recorded yet.");
});

/* ── one category rule ─────────────────────────────────────── */

test("a health goal is Health however it is tracked; Study only for study", () => {
  assert.equal(categoryForGoal("manual", "Run 50 km this month"), "Health");
  assert.equal(categoryForGoal("manual", "Drink more water"), "Health");
  assert.equal(categoryForGoal("runKm", "Anything"), "Health");
  assert.equal(categoryForGoal("manual", "Finish 130 lectures"), "Personal");
  assert.equal(categoryForGoal("manual", "Study for the essay paper"), "Study");
  assert.equal(categoryForGoal("milestones", "Complete Modern History"), "Syllabus");
  // A goal saved before categories existed reads by the same rule.
  assert.equal(goalCategory(goal({ metric: "manual", title: "Morning jog 5 km" })), "Health");
  // A category chosen is kept.
  assert.equal(goalCategory(goal({ metric: "manual", title: "Run 5 km", category: "Personal" })), "Personal");
});

test("a mis-filed goal is only suggested a better category, never moved", () => {
  const misfiled = goal({ metric: "manual", title: "Run 50 km this month", category: "Study" });
  assert.equal(suggestedRecategorisation(misfiled), "Health");
  assert.equal(goalCategory(misfiled), "Study", "the stored category stands until the student moves it");
  assert.equal(suggestedRecategorisation(goal({ metric: "runKm", title: "Run", category: "Study" })), "Health");
  assert.equal(suggestedRecategorisation(goal({ metric: "studyHours", title: "Study 40 hours", category: "Study" })), null);
  assert.equal(suggestedRecategorisation(goal({ metric: "manual", title: "Finish 130 lectures", category: "Study" })), null);
});

/* ── Project Intent reads the routines as goals ────────────── */

const ctx = { entity: "goal" as const, today: TODAY, subjects: [{ id: "polity", name: "Polity" }] };

test("'Run 30 km this week' is a running goal from My Health, in Health, for the Goal Studio", () => {
  const r = recognizeIntent("Run 30 km this week", ctx);
  assert.deepEqual([r.state, r.goal?.metric, r.goal?.tracking, r.quantity?.value, r.period, r.category], ["recognized", "runKm", "auto", 30, "thisWeek", "Health"]);
  const plan = planFromIntent(r, blankPlan(), new Set(), TODAY);
  assert.deepEqual([plan.type, plan.category, plan.target, plan.period], ["runKm", "Health", "30", "thisWeek"]);
});

test("each routine becomes its own measured goal over a period", () => {
  const read = (t: string) => {
    const r = recognizeIntent(t, ctx);
    return [r.goal?.metric, r.quantity?.value, r.category];
  };
  assert.deepEqual(read("Walk 40 km this month"), ["walkKm", 40, "Health"]);
  assert.deepEqual(read("Exercise 150 minutes this week"), ["exerciseMinutes", 150, "Health"]);
  assert.deepEqual(read("Meditate 100 minutes this month"), ["meditationMinutes", 100, "Health"]);
  assert.deepEqual(read("Average 7 hours of sleep this month"), ["sleepHours", 7, "Health"]);
  assert.deepEqual(read("Drink 3 litres of water a day this week"), ["waterLiters", 3, "Health"]);
  assert.deepEqual(read("Cut down screen time to 2 hours a day this week"), ["screenTimeHours", 2, "Health"]);
  assert.deepEqual(read("Finish 8 planned activities this week"), ["roadmapActivities", 8, "Study"]);
  // Running by the clock is exercise time, as My Health keeps it.
  assert.deepEqual(read("Run for 3 hours this week"), ["exerciseMinutes", 180, "Health"]);
});

test("a routine with no period, or every day, still asks whether it is a habit", () => {
  const r = recognizeIntent("Sleep at least 7 hours", ctx);
  assert.equal(r.clarify?.id, "habit-or-goal");
  assert.ok(r.clarify!.options.some((o) => o.id === "measured"), "a measured goal is one of the choices");
  const kept = recognizeIntent("Sleep at least 7 hours", { ...ctx, answer: { keep: true } });
  assert.deepEqual([kept.goal?.metric, kept.goal?.tracking], ["sleepHours", "auto"]);
  assert.equal(recognizeIntent("Run 4 km every day", ctx).clarify?.id, "habit-or-goal");
  // A bedtime is a time of day: only a habit keeps it.
  const bed = recognizeIntent("Go to bed by 11 pm this week", ctx);
  assert.equal(bed.clarify?.id, "habit-or-goal");
  assert.ok(!bed.clarify!.options.some((o) => o.id === "measured"));
});

/* ── connecting a goal kept by hand, with both figures shown ─── */


test("a hand-kept running goal is offered My Health, with today's typed figure and the measured one", () => {
  const typed = goal({ id: "run", title: "Run 50 km this month", horizon: "Monthly", metric: "manual", target: 50, current: 12, unit: "km", progressLog: [{ id: "p1", date: "2026-11-10", value: 12 }] });
  const data = { ...empty, lifeLog: [life("2026-11-03", { runKm: 5 }), life(TODAY, { runKm: 4 })] };
  const offer = connectionOffer(typed, data, TODAY, [])!;
  assert.ok(offer, "offered");
  assert.deepEqual([offer.metric, offer.source, offer.before.current, offer.after.current], ["runKm", "My Health", 12, 9]);
  // Nothing typed is lost: the figure and its history ride along on the record.
  assert.deepEqual([offer.goal.current, offer.goal.progressLog?.length, offer.goal.id, offer.goal.title], [12, 1, "run", "Run 50 km this month"]);
  // No offer for a goal in another unit, a measured goal, one with no target, or one whose words name nothing measurable.
  assert.equal(connectionOffer({ ...typed, unit: "lectures" }, data, TODAY, []), null);
  assert.equal(connectionOffer({ ...typed, metric: "runKm" }, data, TODAY, []), null);
  assert.equal(connectionOffer({ ...typed, target: undefined }, data, TODAY, []), null);
  assert.equal(connectionOffer({ ...typed, title: "Finish 130 lectures" }, data, TODAY, []), null);
  assert.equal(unitFits("kms", "runKm"), true);
  assert.equal(unitFits("hours", "studyHours"), true);
  assert.equal(unitFits("topic", "topicsCompleted"), true);
});

test("goals are grouped by category in the product's order, empty ones hidden, each keeping its order", () => {
  const list = [goal({ id: "a", title: "Run 20 km", metric: "runKm" }), goal({ id: "b", title: "Study 30 hours", metric: "studyHours" }), goal({ id: "c", title: "Finish 10 topics", metric: "topicsCompleted" }), goal({ id: "d", title: "Walk 10 km", metric: "walkKm" })].map((g) => computeGoalProgress(g, empty, TODAY));
  const groups = groupGoalProgress(list);
  assert.deepEqual(groups.map((g) => [g.category, g.records.map((r) => r.goal.id)]), [["Study", ["b"]], ["Syllabus", ["c"]], ["Health", ["a", "d"]]]);
  const counts = categoryCounts(list, { ...DEFAULT_FILTER, category: "Health" }, TODAY);
  assert.deepEqual(counts, { Health: 2, Study: 1, Syllabus: 1 }, "counts ignore the category chosen, so another can be picked");
});
