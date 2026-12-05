import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { MemoryStorage } from "./memory-storage";
import { setActiveAccount, setStorageBackend } from "@/lib/account/scope";
import { blankChronicleState, useChronicle } from "@/lib/store";
import { computeGoalProgress, goalCategory, type GoalData } from "@/lib/goals";
import { evaluateDay, habitContext } from "@/lib/habit-engine";
import { progressFeedback } from "@/lib/intent/impact";
import { EchoOrchestrator } from "@/lib/echo/orchestrator";
import type { SyntheticTarget } from "@/lib/echo/agents/distribution-agent";
import type { EchoResult } from "@/lib/echo/types";
import type { ChronicleData, Goal, Habit } from "@/lib/types";
import { accountId, ALL_PERMISSIONS, request, snapshotOf, TODAY } from "./echo/fixtures";

/* ════════════════════════════════════════════════════════════════
   PROJECT NEXUS — acceptance: a running goal kept by My Health
   The journey from the brief, through Echo's real pipeline and the
   real store on a synthetic account: set "run 30 km this week", say
   "I ran 4 km today", "another 2 km", "actually only 3 km", delete
   the day; then the same through the My Health form's own store
   action. One record (the My Health day) moves the goal and the habit
   alike, and nothing keeps a second counter.
   ════════════════════════════════════════════════════════════════ */

const ID = accountId("nexus-run");
const AT = "2026-11-25T18:31:00+05:30";
const state = () => useChronicle.getState();
const snapshot = () => snapshotOf(state() as unknown as ChronicleData, ID);
const target = (): SyntheticTarget => ({ kind: "synthetic", accountId: ID, store: useChronicle, generation: () => 1 });
const goalData = (): GoalData => {
  const s = state();
  return { journal: s.journal, subjects: s.subjects, mocks: s.mocks, revisions: s.revisions, books: s.books, currentAffairs: s.currentAffairs, reflections: s.reflections, mistakes: s.mistakes, lifeLog: s.lifeLog, plans: s.plans };
};

const RUN_HABIT: Habit = {
  id: "habit-run",
  name: "Run 3 km",
  cadence: "daily",
  createdOn: "2026-11-01",
  countFrom: "2026-11-01",
  log: {},
  source: "life",
  metric: "runKm",
  target: 3,
  schedule: { kind: "daily" },
};
// A goal that has nothing to do with running: it must not move.
const STUDY_GOAL: Goal = { id: "goal-study", title: "Study 30 hours this week", horizon: "Weekly", metric: "studyHours", target: 30, status: "Active", createdOn: "2026-11-23", category: "Study" };

async function say(echo: EchoOrchestrator, text: string, requestId: string): Promise<EchoResult> {
  return echo.propose(request(text, { account: ID, permissions: ALL_PERMISSIONS, requestId }), snapshot());
}

async function confirm(echo: EchoOrchestrator, r: EchoResult) {
  const ids = r.proposals.filter((p) => p.state === "valid").map((p) => p.proposalId);
  assert.ok(ids.length, `nothing to confirm: ${r.proposals.map((p) => `${p.fieldId}:${p.state}:${p.reasons}`).join(", ")} ${r.reasons}`);
  const a = echo.approve(r, ids, AT);
  if ("refused" in a) throw new Error(a.refused);
  const report = await echo.execute(r, a, target(), { now: AT });
  assert.equal(report.status, "applied", JSON.stringify(report.actions.map((x) => [x.action, x.state, x.reasons])));
  return report;
}

const runningGoal = () => state().goals.find((g) => g.metric === "runKm")!;
const progress = () => computeGoalProgress(runningGoal(), goalData(), TODAY);
const habitToday = () => evaluateDay(state().habits.find((h) => h.id === RUN_HABIT.id)!, habitContext(state(), TODAY), TODAY);

beforeEach(() => {
  setStorageBackend(new MemoryStorage() as unknown as Storage);
  setActiveAccount(null);
  useChronicle.setState({ ...blankChronicleState(), habits: [structuredClone(RUN_HABIT)], goals: [structuredClone(STUDY_GOAL)] });
});

test("Echo: 'I want to run 30 km this week' proposes a Health goal that My Health keeps, never a run", async () => {
  const echo = new EchoOrchestrator();
  const r = await say(echo, "I want to run 30 km this week", "goal-1");
  assert.equal(r.proposals.length, 1);
  const p = r.proposals[0];
  assert.deepEqual([p.action, p.state], ["goal.create", "valid"]);
  assert.ok(!r.proposals.some((x) => x.action === "life.day.apply"), "an aim is never recorded as a run");
  const goal = (p.params as { goal: Goal }).goal;
  assert.deepEqual(
    [goal.metric, goal.category, goal.target, goal.horizon, goal.deadline],
    ["runKm", "Health", 30, "Weekly", "2026-11-29"],
  );
  // The review says where its progress will come from.
  assert.ok(p.proposed?.kind === "record" && p.proposed.fields.some((f) => f.label === "Updates from" && /My Health/.test(f.value)));
  await confirm(echo, r);
  assert.equal(goalCategory(runningGoal()), "Health");
  assert.deepEqual([progress().current, progress().target, progress().tracked], [0, 30, true]);
});

test("Echo: 4 km, another 2 km, 'actually only 3 km', then the day deleted: the goal reads the one record each time", async () => {
  const echo = new EchoOrchestrator();
  await confirm(echo, await say(echo, "I want to run 30 km this week", "goal-1"));
  const s0 = state();
  const before = { goals: s0.goals, habits: s0.habits, journal: s0.journal, subjects: s0.subjects, mocks: s0.mocks, revisions: s0.revisions, books: s0.books, currentAffairs: s0.currentAffairs, reflections: s0.reflections, mistakes: s0.mistakes, lifeLog: s0.lifeLog, plans: s0.plans, profile: s0.profile };

  // 4 km: one My Health day, the goal at 4 of 30, the 3 km habit done.
  const first = await say(echo, "I ran 4 km today", "run-1");
  assert.deepEqual([first.proposals[0].fieldId, first.proposals[0].operation], ["life.runKm", "create"]);
  await confirm(echo, first);
  assert.equal(state().lifeLog.filter((e) => e.date === TODAY).length, 1);
  assert.equal(state().lifeLog.find((e) => e.date === TODAY)?.runKm, 4);
  assert.deepEqual([progress().current, progress().target, progress().pct], [4, 30, 13]);
  assert.equal(habitToday().done, true);
  // The connected impact the save reports, worked out by the engines on the records before and after.
  const feedback = progressFeedback(before as never, state() as never, TODAY, TODAY);
  assert.ok(feedback.goals.some((g) => g.goal.metric === "runKm" && g.before.current === 0 && g.after.current === 4));
  assert.ok(feedback.habits.some((h) => h.habit.id === RUN_HABIT.id && h.completed));
  assert.ok(!feedback.goals.some((g) => g.goal.id === STUDY_GOAL.id), "an unrelated goal doesn't move");

  // Another 2 km: added to the same day, 6 of 30.
  const more = await say(echo, "I ran another 2 km", "run-2");
  assert.deepEqual([more.proposals[0].operation, more.proposals[0].proposed], ["increment", { kind: "number", value: 6, unit: "km" }]);
  await confirm(echo, more);
  assert.equal(progress().current, 6);
  assert.equal(state().lifeLog.filter((e) => e.date === TODAY).length, 1, "still one day, never a second counter");

  // A correction: 3 km in total, not 3 more.
  const fix = await say(echo, "Actually, I ran only 3 km today", "run-3");
  const p = fix.proposals[0];
  assert.deepEqual([p.operation, p.proposed], ["replace", { kind: "number", value: 3, unit: "km" }]);
  assert.ok(p.warnings.includes("reduces_existing_value"));
  await confirm(echo, fix);
  assert.equal(progress().current, 3);

  // A bare "2 km" when 3 is there is asked about, never guessed.
  const unclear = await say(echo, "I ran 2 km today", "run-4");
  assert.equal(unclear.proposals[0].state, "ambiguous");
  assert.ok(unclear.proposals[0].reasons.includes("ambiguous_add_or_set"));

  // The source deleted: its contribution goes with it, everywhere.
  state().deleteLifeEntry(TODAY);
  assert.equal(progress().current, 0);
  assert.equal(habitToday().done, false);
  assert.equal(computeGoalProgress(state().goals.find((g) => g.id === STUDY_GOAL.id)!, goalData(), TODAY).current, 0);
});

test("the My Health form's own save moves the same goal, and a correction replaces the day", async () => {
  const echo = new EchoOrchestrator();
  await confirm(echo, await say(echo, "I want to run 30 km this week", "goal-1"));
  state().upsertLifeEntry({ id: `life-${TODAY}`, date: TODAY, runKm: 4 });
  state().upsertLifeEntry({ id: "life-2026-11-23", date: "2026-11-23", runKm: 5 });
  assert.equal(progress().current, 9);
  state().upsertLifeEntry({ id: `life-${TODAY}`, date: TODAY, runKm: 3 });
  assert.equal(progress().current, 8);
  // A run from last week, before the window, never counts.
  state().upsertLifeEntry({ id: "life-2026-11-20", date: "2026-11-20", runKm: 10 });
  assert.equal(progress().current, 8);
  state().deleteLifeEntry("2026-11-23");
  assert.equal(progress().current, 3);
});

test("health goals are read only from real readings: blanks, zero and bad numbers add nothing", () => {
  const goal: Goal = { id: "g", title: "Run", horizon: "Weekly", metric: "runKm", target: 30, status: "Active", createdOn: "2026-11-23" };
  const data = { ...goalData(), lifeLog: [{ id: "a", date: "2026-11-23", runKm: 0 }, { id: "b", date: "2026-11-24", runKm: Number.NaN }, { id: "c", date: TODAY, runKm: -2 }] };
  assert.equal(computeGoalProgress(goal, data as GoalData, TODAY).current, 0);
});
