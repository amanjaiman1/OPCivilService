import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { MemoryStorage } from "./memory-storage";
import { setActiveAccount, setStorageBackend } from "@/lib/account/scope";
import { blankChronicleState, useChronicle } from "@/lib/store";
import { buildContext } from "@/lib/continuity/context";
import { learningSummary } from "@/lib/continuity/learning";
import { buildPlan, type PlanChange } from "@/lib/continuity/planner";
import { comebackDecision, comebackOf, GAP_DAYS, missingDayWords } from "@/lib/continuity/comeback";
import { runScenario, scenarioBase } from "@/lib/continuity/foresight";
import { prepareFocusPreset, takeFocusPreset } from "@/lib/focus/preset";
import { EchoOrchestrator } from "@/lib/echo/orchestrator";
import type { SyntheticTarget } from "@/lib/echo/agents/distribution-agent";
import type { EchoResult } from "@/lib/echo/types";
import { plannedOperations, plannedWords } from "@/components/echo/plan-bridge";
import { changeHolds } from "@/components/echo/plan-bridge";
import { withAvailability } from "@/lib/continuity/availability";
import type { ChronicleData, RoadmapPlan } from "@/lib/types";
import { EchoAccountRuntime } from "@/lib/echo/runtime";
import { snapshotFromStore } from "@/lib/echo/context";
import { batchAccountWrites } from "@/lib/account/scope";
import { VoiceSession } from "@/lib/echo/session/voice-session";
import { runtimeProposer } from "@/components/echo/controller";
import { accountId, ALL_PERMISSIONS, NOW, request, snapshotOf, TODAY, YESTERDAY, ZONE } from "./echo/fixtures";
import { phase03Data } from "./echo/fixtures";
import { ctxOf, day, goal, item, rev, source, study, weekPlan } from "./continuity/helpers";

/* ════════════════════════════════════════════════════════════════
   PROJECT HORIZON — the planner, the comeback and their trusted
   writes (H05, H07, H08, H11–H18, H20–H22). Plans are made from the
   records, saved only through Echo's own review, approval, execution
   and read-back, and protected against records that moved on.
   ════════════════════════════════════════════════════════════════ */

const ID = accountId("horizon");
const AT = "2026-11-25T18:31:00+05:30";
const state = () => useChronicle.getState();
const snapshot = () => snapshotOf(state() as unknown as ChronicleData, ID);
const target = (): SyntheticTarget => ({ kind: "synthetic", accountId: ID, store: useChronicle, generation: () => 1 });
const live = (today = TODAY) => buildContext({ accountId: ID, mode: "cloud", hydrated: true, sync: { status: "idle", pending: false }, today, permissions: { health: false }, source: state() });

beforeEach(() => {
  setStorageBackend(new MemoryStorage() as unknown as Storage);
  setActiveAccount(null);
  useChronicle.setState({ ...blankChronicleState(), ...structuredClone(phase03Data()) });
});

let n = 0;
async function proposePlan(echo: EchoOrchestrator, changes: PlanChange[]): Promise<EchoResult> {
  return echo.propose({ ...request(plannedWords(changes), { account: ID, permissions: ALL_PERMISSIONS, requestId: `plan-${++n}` }), planned: plannedOperations(changes) }, snapshot());
}
async function confirm(echo: EchoOrchestrator, r: EchoResult) {
  const ids = r.proposals.filter((p) => p.state === "valid").map((p) => p.proposalId);
  const a = echo.approve(r, ids, AT);
  if ("refused" in a) throw new Error(a.refused);
  return echo.execute(r, a, target(), { now: AT });
}

/* ── the plan ─────────────────────────────────────────────── */

test("H05 work the student dated stays on its day: it is never moved, and no change is made to it", () => {
  // Thursday's planned mock, two hours; Wednesday has only an hour.
  const s = source({ plans: [weekPlan([item("i-mock", "Mock answer writing", { targetDate: "2026-11-26" })])], revisions: [rev("r1", "polity", "p1", "Fundamental Rights", "2026-11-25")] });
  const plan = buildPlan(ctxOf(s), { purpose: "week" }, { availability: { perDay: 60 }, estimates: { revision: 30, items: { "i-mock": 120 } } });
  const thu = plan.allocation.days.find((d) => d.day.date === "2026-11-26")!;
  assert.deepEqual(thu.slots.map((x) => [x.task.title, x.fixed]), [["Mock answer writing", true]], "kept on Thursday, though it is longer than the day");
  assert.ok(!plan.changes.some((c) => c.kind === "dateActivity" && c.itemId === "i-mock"), "no change touches it");
  assert.ok(plan.notes.some((x) => /more than the 1 h you have that day/.test(x)), "the overcommitment is said, not solved by moving it");
  // An overdue commitment is moved only as a change the student approves, and it says from where.
  const late = buildPlan(ctxOf(source({ plans: [weekPlan([item("i-late", "Read the Economic Survey", { targetDate: "2026-11-23" })])] })), { purpose: "today" }, { availability: { today: 120 }, estimates: { items: { "i-late": 60 } } });
  assert.deepEqual(late.changes.map((c) => c.label), ["Move “Read the Economic Survey” from Mon 23 Nov to Wed 25 Nov"]);
});

test("H07 a revision the Roadmap names is one task with both records, timed and counted once", () => {
  const plan = buildPlan(live(), { purpose: "today" }, { availability: { today: 180 }, estimates: { revision: 30 } });
  const fr = plan.tasks.filter((t) => t.title === "Revise Fundamental Rights");
  assert.equal(fr.length, 1);
  assert.deepEqual([fr[0].id, fr[0].plan?.itemId, fr[0].evidence.map((e) => e.source.collection)], ["rev:rev-fr", "item-fr", ["revisions", "plans"]]);
  assert.equal(plan.summary.needed, 30 + 30, "two revisions, not three tasks: Monsoon System and Fundamental Rights");
  assert.equal(plan.allocation.days[0].slots.filter((x) => x.task.title === "Revise Fundamental Rights").length, 1);
});

test("H08 with no duration from the student, nothing is timed: the work is counted and an estimate asked for", () => {
  const plan = buildPlan(live(), { purpose: "today" }, { availability: { today: 180 }, estimates: {} });
  assert.equal(plan.phase, "needsEstimates");
  assert.deepEqual(plan.changes, []);
  assert.ok(plan.allocation.unplaced.every((u) => u.reason === "noEstimate"));
  assert.ok(plan.allocation.days.every((d) => d.slots.length === 0), "no schedule invented");
  assert.deepEqual(plan.needs.filter((x) => x.kind === "estimate").map((x) => x.kind === "estimate" && [x.for, x.count]), [["revision", 2], ["topic", 1]]);
  // Durations the journal recorded are the student's own: the middle of them is used, and said to be.
  useChronicle.setState({ journal: state().journal.map((e, i) => (i < 3 ? { ...e, revisionSessions: [...(e.revisionSessions ?? []), { topic: "Federalism", subjectId: "polity", minutes: [20, 40, 30][i] }] } : e)) });
  const recorded = buildPlan(live(), { purpose: "today" }, { availability: { today: 180 }, estimates: {} });
  assert.deepEqual([recorded.tasks[0].estimate?.minutes, recorded.tasks[0].estimate?.provenance], [30, "recorded"]);
  // No time given: asked for first, and still nothing timed.
  const noTime = buildPlan(live(), { purpose: "today" }, { availability: {}, estimates: { revision: 30 } });
  assert.deepEqual([noTime.phase, noTime.changes.length], ["needsAvailability", 0]);
});

test("H11 the alternatives keep the goal unless one, approved on its own, changes it", () => {
  const plan = buildPlan(live(), { purpose: "goal", goalId: "g-hours" }, { availability: { perDay: 240 }, estimates: { revision: 30 } });
  assert.equal(plan.goal?.workload.status, "shortfall");
  const ids = plan.alternatives.map((a) => a.id);
  assert.deepEqual(ids, ["keep", "target", "none"], "no near-duplicates: B appears only when it is a different plan");
  const keep = plan.alternatives.find((a) => a.id === "keep")!;
  assert.ok(!keep.changes.some((c) => c.kind === "changeGoal"));
  assert.match(keep.detail.join(" "), /12 h 30 min short of 40 h/);
  const lower = plan.alternatives.find((a) => a.id === "target")!;
  assert.deepEqual([lower.separate, lower.changes.length, lower.changes[0].kind], [true, 1, "changeGoal"]);
  assert.deepEqual(lower.changes[0].kind === "changeGoal" && [lower.changes[0].from, lower.changes[0].to], [40, 27.5]);
  assert.match(lower.detail.join(" "), /for every week/);
  assert.deepEqual(plan.alternatives.find((a) => a.id === "none")!.changes, []);
  // A long-term goal gets a later deadline as its own alternative, from the every-day time.
  const lt = goal({ id: "g-lt", title: "Finish 20 topics", horizon: "Long-term", metric: "topicsCompleted", target: 20, deadline: "2026-11-29", createdOn: "2026-11-01" });
  const ltPlan = buildPlan(ctxOf(source({ goals: [lt] })), { purpose: "goal", goalId: "g-lt" }, { availability: { perDay: 120 }, estimates: { topic: 60 } });
  const later = ltPlan.alternatives.find((a) => a.id === "deadline")!;
  assert.ok(later.separate && later.changes[0].kind === "changeGoal" && later.changes[0].field === "deadline");
  assert.equal(later.changes[0].kind === "changeGoal" && later.changes[0].to, "2026-12-04", "10 topics of 1 h over 2 h a day: five more days");
});

test("H04 a plan whose only day is marked unavailable asks for time; giving that day time plans it", () => {
  const s = source({ revisions: [rev("r1", "polity", "p1", "Fundamental Rights", TODAY)] });
  const off = buildPlan(ctxOf(s), { purpose: "revisionDay", date: "2026-11-26" }, { availability: { perDay: 120, off: ["2026-11-26"] }, estimates: { revision: 30 } });
  assert.deepEqual([off.phase, off.days.length, off.changes.length], ["needsAvailability", 0, 0]);
  assert.ok(off.allocation.unplaced.every((u) => u.reason === "noTime"), "no time at all is no time, not work too long for a day");
  const given = buildPlan(ctxOf(s), { purpose: "revisionDay", date: "2026-11-26" }, { availability: withAvailability({ perDay: 120, off: ["2026-11-26"] }, { day: { date: "2026-11-26", minutes: 60 } }), estimates: { revision: 30 } });
  assert.equal(given.phase, "ready");
  assert.deepEqual(given.changes.map((c) => c.label), ["Move the revision of Fundamental Rights from Wed 25 Nov to Thu 26 Nov"]);
});

test("H08 dated work with no time given is asked about: until then, that day's free time is said to be uncertain", () => {
  const s = source({ plans: [weekPlan([item("i-ca", "Current affairs", { targetDate: TODAY })])], revisions: [rev("r1", "polity", "p1", "Fundamental Rights", TODAY)] });
  const plan = buildPlan(ctxOf(s), { purpose: "today" }, { availability: { today: 120 }, estimates: { revision: 30 } });
  assert.deepEqual(
    plan.needs.filter((x) => x.kind === "estimate").map((x) => x.kind === "estimate" && [x.for, x.count, x.itemIds]),
    [["item", 1, ["i-ca"]]],
  );
  assert.ok(plan.notes.includes("“Current affairs” has no time given, so today's free time may be less than shown."), plan.notes.join(" | "));
  const timed = buildPlan(ctxOf(s), { purpose: "today" }, { availability: { today: 120 }, estimates: { revision: 30, items: { "i-ca": 45 } } });
  assert.ok(!timed.needs.some((x) => x.kind === "estimate"));
  assert.equal(timed.allocation.days[0].left, 120 - 45 - 30);
  // Without a goal there's no target to keep: the first choice keeps the student's commitments.
  const tight = buildPlan(ctxOf(s), { purpose: "today" }, { availability: { today: 30 }, estimates: { revision: 30, items: { "i-ca": 45 } } });
  assert.equal(tight.alternatives[0]?.label, "Keep what I've planned");
});

test("H07 a Roadmap activity that studies the topic being learnt is that topic's task, timed as a topic", () => {
  const subjects = source().subjects.map((x) => (x.id === "polity" ? { ...x, topics: x.topics.map((t) => (t.id === "p0" || t.id === "p1" ? { ...t, status: "mastered" as const } : t.id === "p2" ? { ...t, status: "learning" as const } : t)) } : x));
  const s = source({ subjects, journal: [study(YESTERDAY, [["polity", 2]])], plans: [weekPlan([item("i-parl", "Study Parliament", { targetDate: TODAY, subjectId: "polity" })])] });
  const plan = buildPlan(ctxOf(s), { purpose: "today" }, { availability: { today: 120 }, estimates: { topic: 60 } });
  const parl = plan.tasks.filter((t) => /Parliament/.test(t.title));
  assert.deepEqual(parl.map((t) => [t.id, t.topicId, t.estimate?.minutes]), [[`item:${s.plans[0].id}:i-parl`, "p2", 60]]);
  assert.ok(!plan.needs.some((x) => x.kind === "estimate"));
});

/* ── saving through Echo ──────────────────────────────────── */

test("H22 a plan's changes go through Echo's review, approval, execution and read-back, and land exactly", async () => {
  const plan = buildPlan(live(), { purpose: "today" }, { availability: { today: 180 }, estimates: { revision: 30, topic: 60 } });
  assert.deepEqual(plan.changes.map((c) => c.kind), ["dateActivity", "addActivity"]);
  const echo = new EchoOrchestrator();
  const r = await proposePlan(echo, plan.changes);
  assert.deepEqual(r.proposals.map((p) => [p.action, p.state]), [["roadmap.item.update", "valid"], ["roadmap.item.create", "valid"]]);
  assert.deepEqual(r.clauses.map((c) => c.text), plan.changes.map((c) => c.label), "the review shows the plan's own words");
  assert.ok(plan.changes.every((c) => !changeHolds(c, state())), "nothing is written by proposing");
  const report = await confirm(echo, r);
  assert.equal(report.status, "applied");
  assert.ok(plan.changes.every((c) => changeHolds(c, state())), "read back from the records");
  const week = state().plans.find((p) => p.id === "plan-week-48")!;
  assert.equal(week.items!.find((i) => i.id === "item-fr")!.targetDate, TODAY);
  assert.ok(week.items!.some((i) => i.title === "Study Advent of Europeans" && i.targetDate === TODAY && i.subjectId === "modern-history"));
  // Planning isn't studying: nothing is recorded as done.
  assert.equal(learningSummary(live()).totals.completed, learningSummary(buildContext({ accountId: ID, mode: "cloud", hydrated: true, today: TODAY, permissions: { health: false }, source: { ...phase03Data() } })).totals.completed);
  // The same plan made again: it is already saved, nothing is added twice.
  const again = buildPlan(live(), { purpose: "today" }, { availability: { today: 180 }, estimates: { revision: 30, topic: 60 } });
  assert.deepEqual(again.changes, []);
  // A revision moved to a later day lands on that day, through the revision schedule's own action.
  // Fundamental Rights is now planned for today, by the plan just saved: tomorrow's plan leaves it there and says so.
  const tomorrow = buildPlan(live(), { purpose: "revisionDay", date: "2026-11-26" }, { availability: { perDay: 120 }, estimates: { revision: 30 } });
  assert.deepEqual(tomorrow.changes.map((c) => c.label), ["Move the revision of Monsoon System from Fri 20 Nov to Thu 26 Nov"]);
  assert.ok(!tomorrow.tasks.some((t) => t.title === "Revise Fundamental Rights" || t.title === "Study Advent of Europeans"), "today's work isn't tomorrow's");
  assert.ok(tomorrow.allocation.unplaced.every((u) => u.reason !== "dayUnavailable"));
  assert.ok(tomorrow.notes.includes("You planned “Revise Fundamental Rights” for today, so it stays there."), tomorrow.notes.join(" | "));
  const r2 = await proposePlan(echo, tomorrow.changes);
  assert.deepEqual(r2.proposals.map((p) => [p.action, p.state]), [["revision.item.reschedule", "valid"]]);
  assert.equal((await confirm(echo, r2)).status, "applied");
  assert.deepEqual(state().revisions.filter((x) => ["rev-fr", "rev-monsoon"].includes(x.id)).map((x) => [x.id, x.nextDue]), [["rev-fr", "2026-11-24"], ["rev-monsoon", "2026-11-26"]]);
  // A goal's target, approved on its own.
  const goalPlan = buildPlan(live(), { purpose: "goal", goalId: "g-hours" }, { availability: { perDay: 240 }, estimates: {} });
  const lower = goalPlan.alternatives.find((a) => a.id === "target")!.changes;
  const r3 = await proposePlan(echo, lower);
  assert.deepEqual(r3.proposals.map((p) => [p.action, p.state]), [["goal.update", "valid"]]);
  assert.equal((await confirm(echo, r3)).status, "applied");
  assert.equal(state().goals.find((g) => g.id === "g-hours")!.target, 27.5);
});

test("H22 in the app's own path, session to runtime, a plan's changes arrive as data and are never re-read as a record of study", async () => {
  // The browser's chain: the session's planned() and propose(), the controller's proposer, the account runtime, the orchestrator.
  const runtime = new EchoAccountRuntime({
    session: { accountId: () => ID, generation: () => 1 },
    store: useChronicle,
    snapshot: () => snapshotFromStore(state() as unknown as ChronicleData, ID),
    batchWrites: batchAccountWrites,
    clock: { now: () => NOW, deviceDay: () => TODAY },
    preferences: () => ({ timeZone: ZONE, weekStart: 1 }),
    switches: { enabled: () => true, killed: () => false },
  });
  const session = new VoiceSession({
    capture: { start: async () => {}, stop: () => {} } as never,
    recognizer: { transcribe: async () => Promise.reject(new Error("no speech here")), cancelRecording: () => {}, setGeneration: () => {} } as never,
    echo: runtimeProposer(runtime),
    scope: () => ({ accountId: ID, generation: 1 }),
    snapshot: () => snapshot(),
    reference: () => ({ now: NOW, timeZone: ZONE, weekStart: 1 }),
    permissions: () => ALL_PERMISSIONS,
    clock: { now: () => Date.parse(NOW) },
  });
  const plan = buildPlan(live(), { purpose: "today" }, { availability: { today: 180 }, estimates: { revision: 30, topic: 60 } });
  session.planned(plannedWords(plan.changes), plannedOperations(plan.changes));
  const r = await session.propose();
  assert.ok(r);
  assert.deepEqual(r.proposals.map((p) => [p.action, p.state]), [["roadmap.item.update", "valid"], ["roadmap.item.create", "valid"]], "the plan's own actions, not a journal entry read from its words");
  assert.ok(!r.proposals.some((p) => p.action?.startsWith("journal.")));
  // Edited words are words again: the plan's data goes with the edit.
  session.edit("Today I studied Polity for 2 hours");
  const words = await session.propose();
  assert.ok(words && words.proposals.every((p) => !p.action?.startsWith("roadmap.")));
});

test("H12 a review cancelled, or never confirmed, leaves every record as it was", async () => {
  const before = JSON.stringify({ plans: state().plans, revisions: state().revisions, goals: state().goals, journal: state().journal });
  const echo = new EchoOrchestrator();
  const plan = buildPlan(live(), { purpose: "today" }, { availability: { today: 180 }, estimates: { revision: 30, topic: 60 } });
  const r = await proposePlan(echo, plan.changes);
  assert.ok(r.proposals.length === 2 && r.proposals.every((p) => p.state === "valid"));
  // The student goes back, or closes Echo: no approval, no execution.
  assert.equal(JSON.stringify({ plans: state().plans, revisions: state().revisions, goals: state().goals, journal: state().journal }), before);
  // "No change" makes nothing to save at all.
  const goalPlan = buildPlan(live(), { purpose: "goal", goalId: "g-hours" }, { availability: { perDay: 240 }, estimates: {} });
  assert.deepEqual(goalPlan.alternatives.find((a) => a.id === "none")!.changes, []);
});

test("H20 another device's edit makes a stale plan: a new plan is made, and the old change is refused, not applied over it", async () => {
  const echo = new EchoOrchestrator();
  const plan = buildPlan(live(), { purpose: "today" }, { availability: { today: 180 }, estimates: { revision: 30, topic: 60 } });
  // Another device moves "Revise Fundamental Rights" to Friday.
  const moved = (plans: RoadmapPlan[]) => plans.map((p) => (p.id === "plan-week-48" ? { ...p, items: p.items!.map((i) => (i.id === "item-fr" ? { ...i, targetDate: "2026-11-27" } : i)) } : p));
  useChronicle.getState().applyCloudSnapshot({ plans: moved(state().plans) });
  const fresh = buildPlan(live(), { purpose: "today" }, { availability: { today: 180 }, estimates: { revision: 30, topic: 60 } });
  assert.notEqual(fresh.versions, plan.versions, "the plan on screen is made again");
  assert.ok(!fresh.changes.some((c) => c.kind === "dateActivity" && c.itemId === "item-fr"), "Friday is the student's own date now: it isn't moved");
  // The old plan's change, if it were sent anyway, is left out by Echo.
  const r = await proposePlan(echo, plan.changes);
  const stale = r.proposals.find((p) => p.action === "roadmap.item.update" || p.fieldId === "roadmap.item.targetDate")!;
  assert.deepEqual([stale.state, stale.reasons], ["invalid", ["changed_since_plan"]]);
  // And a review made before the change refuses at execution, through Echo's own precondition.
  useChronicle.setState({ ...blankChronicleState(), ...structuredClone(phase03Data()) });
  const plan2 = buildPlan(live(), { purpose: "today" }, { availability: { today: 180 }, estimates: { revision: 30, topic: 60 } });
  const r2 = await proposePlan(echo, plan2.changes);
  useChronicle.getState().applyCloudSnapshot({ plans: moved(state().plans) });
  const report = await confirm(echo, r2);
  assert.ok(report.actions.every((a) => a.state === "refused" && a.reasons.includes("stale_precondition")), JSON.stringify(report.actions.map((a) => [a.state, a.reasons])));
  assert.equal(state().plans.find((p) => p.id === "plan-week-48")!.items!.find((i) => i.id === "item-fr")!.targetDate, "2026-11-27", "the other device's change stands");
  // The day changing, the time changing or the account changing each makes a new plan too.
  assert.notEqual(buildPlan(live("2026-11-26"), { purpose: "today" }, { availability: { today: 180 }, estimates: { revision: 30 } }).versions, plan2.versions);
  assert.notEqual(buildPlan(live(), { purpose: "today" }, { availability: { today: 120 }, estimates: { revision: 30, topic: 60 } }).versions, plan2.versions);
  assert.notEqual(buildPlan(buildContext({ accountId: "someone-else", mode: "cloud", hydrated: true, today: TODAY, permissions: { health: false }, source: state() }), { purpose: "today" }, { availability: { today: 180 }, estimates: { revision: 30, topic: 60 } }).versions, plan2.versions);
});

test("H21 preparing Focus for the plan's first activity completes nothing", () => {
  const plan = buildPlan(live(), { purpose: "today" }, { availability: { today: 180 }, estimates: { revision: 30, topic: 60 } });
  assert.equal(plan.next?.kind, "focus");
  const before = learningSummary(live());
  prepareFocusPreset(plan.next!.focus!);
  assert.deepEqual(takeFocusPreset(), { subjectId: "geography", topicId: "geography-t4", minutes: 30, objective: "Revise Monsoon System" });
  const after = learningSummary(live());
  assert.deepEqual([after.totals.completed, after.totals.due], [before.totals.completed, before.totals.due]);
  assert.equal(state().journal.length, phase03Data().journal.length, "no journal day is made");
});

/* ── the comeback ─────────────────────────────────────────── */

test(`H13 a gap is ${GAP_DAYS} complete local days with nothing recorded; today never counts`, () => {
  const at = (last: string, today = TODAY) => comebackOf(ctxOf(source({ journal: [study(last, [["polity", 2]])] }), { today }));
  assert.deepEqual([at("2026-11-21").state, at("2026-11-21").gapDays], ["gap", 3], "the 22nd, 23rd and 24th");
  assert.deepEqual([at("2026-11-22").state, at("2026-11-22").gapDays], ["continuing", 2]);
  assert.equal(at(YESTERDAY).state, "continuing");
  // Something recorded today: back already.
  assert.equal(comebackOf(ctxOf(source({ journal: [study("2026-11-10", [["polity", 2]]), study(TODAY, [["history", 1]])] }))).state, "continuing");
  // A brand-new account has no gap, only a first step; records still loading have no state at all.
  assert.equal(comebackOf(ctxOf(source({ subjects: [] }))).state, "new");
  assert.equal(comebackOf(ctxOf(source({ journal: [study("2026-11-01", [["polity", 2]])] }), { hydrated: false })).state, "loading");
  // What it says: the last day, what it was, at most three counts.
  const c = comebackOf(ctxOf(source({ journal: [study("2026-11-18", [["history", 3]])], revisions: [rev("r1", "polity", "p1", "Fundamental Rights", "2026-11-20")], plans: [weekPlan([item("i1", "Mock answer writing", { targetDate: "2026-11-23" })])] })));
  assert.deepEqual([c.state, c.subject?.name, c.counts.map((k) => k.key)], ["gap", "Modern History", ["overdue", "commitments"]]);
  assert.ok(c.counts.length <= 3);
  // The topic to pick up says what it is: the next one in the list isn't one the student "was on".
  assert.deepEqual(c.topic, { id: "h0", name: "Introduction", inProgress: false });
});

test("H14 signing in, the sleep prompt, health readings or habit ticks don't close a gap: only recorded preparation does", () => {
  const s = {
    ...source({ journal: [study("2026-11-19", [["polity", 2]]), day(TODAY, { mood: 4 })], habits: [{ id: "h1", name: "Wake early", cadence: "daily", createdOn: "2026-11-01", log: { [TODAY]: true }, schedule: { kind: "daily" } }] as never }),
    lifeLog: [{ id: "l1", date: TODAY, sleep: { hours: 7 } }],
  } as never;
  const ctx = buildContext({ accountId: ID, mode: "cloud", hydrated: true, today: TODAY, permissions: { health: true }, source: { ...(s as object), lastSleepPrompt: TODAY, accomplished: [TODAY] } as never });
  const c = comebackOf(ctx);
  assert.deepEqual([c.state, c.gapDays, c.last?.date], ["gap", 5, "2026-11-19"]);
});

test("H15 study recorded afterwards, through Echo's ordinary review, is read at once: the gap closes", async () => {
  // Only one record of study, on the 18th: no queue passes or Roadmap completions after it.
  useChronicle.setState({ ...blankChronicleState(), ...structuredClone(phase03Data()), journal: [study("2026-11-18", [["polity", 3]])], revisions: [], plans: [] });
  assert.equal(comebackOf(live()).state, "gap");
  const echo = new EchoOrchestrator();
  const r = await echo.propose(request("Yesterday I studied Modern History for two hours", { account: ID, permissions: ALL_PERMISSIONS, requestId: "missing-1" }), snapshot());
  assert.equal(r.proposals[0].state, "valid");
  assert.equal(comebackOf(live()).state, "gap", "nothing changes until it's confirmed");
  assert.equal((await confirm(echo, r)).status, "applied");
  const c = comebackOf(live());
  assert.deepEqual([c.state, c.last?.date, c.subject?.name], ["continuing", YESTERDAY, "Modern History"]);
});

test("H15 study that wasn't recorded: Echo starts the sentence on the right day and fills in nothing else", () => {
  const last = (date: string) => comebackOf(ctxOf(source({ journal: [study(date, [["history", 2]])] })));
  // The day the student named wins; else the day after the last record; never later than yesterday unless they said today.
  assert.equal(missingDayWords(last("2026-11-18"), TODAY, YESTERDAY), "Yesterday I studied ");
  assert.equal(missingDayWords(last("2026-11-18"), TODAY, TODAY), "Today I studied ");
  assert.equal(missingDayWords(last("2026-11-18"), TODAY), "On 19 Nov 2026 I studied ");
  assert.equal(missingDayWords(last(YESTERDAY), TODAY), "Yesterday I studied ", "the day after yesterday is today, which is still going on");
  assert.equal(missingDayWords({ last: null }, TODAY), "Yesterday I studied ");
});

test("H16 Skip holds while the last record is the same, and only then", () => {
  const s = source({ journal: [study("2026-11-18", [["polity", 3]])] });
  const c = comebackOf(ctxOf(s));
  assert.equal(c.state, "gap");
  const dismissed = { ...s, coach: { decisions: [{ ...comebackDecision(c, "dismissed"), id: "d1", at: "2026-11-25T09:00:00Z" }], briefings: [] } };
  assert.equal(comebackOf(ctxOf(dismissed)).state, "dismissed");
  assert.equal(comebackOf(ctxOf(dismissed, { today: "2026-11-27" })).state, "dismissed", "two more days, the same last record: still away");
  // A recovery plan saved for the gap settles it the same way.
  const saved = { ...s, coach: { decisions: [{ ...comebackDecision(c, "applied"), id: "d2", at: "2026-11-25T09:00:00Z" }], briefings: [] } };
  assert.equal(comebackOf(ctxOf(saved)).state, "planned");
  // A new record, then a new gap: a new welcome back.
  const later = { ...dismissed, journal: [...dismissed.journal, study("2026-11-26", [["history", 1]])] };
  assert.equal(comebackOf(ctxOf(later, { today: "2026-12-01" })).state, "gap");
});

test("H17 recovery never brings back finished, deferred, carried or past work", () => {
  const lastWeek = weekPlan([item("old-open", "Last week's essay"), item("old-done", "Done long ago", { status: "completed", completedOn: "2026-11-17" })], { id: "w-47", start: "2026-11-16", end: "2026-11-22" });
  const thisWeek = weekPlan([
    item("done", "Finished already", { status: "completed", completedOn: "2026-11-23", targetDate: "2026-11-23" }),
    item("deferred", "Put off", { status: "deferred" }),
    item("carried", "Moved on", { carriedTo: { planId: "w-49", itemId: "x" } }),
    item("open", "Read the Economic Survey", { targetDate: "2026-11-24" }),
  ]);
  const next = weekPlan([item("x", "Moved on")], { id: "w-49", start: "2026-11-30", end: "2026-12-06" });
  const archived = weekPlan([item("arch", "Archived plan's item", { targetDate: "2026-11-24" })], { id: "w-arch", archivedAt: "2026-11-24T00:00:00Z" });
  const s = source({ journal: [study("2026-11-18", [["polity", 3]])], plans: [lastWeek, thisWeek, next, archived], revisions: [rev("gone", "polity", "deleted-topic", "A deleted topic", "2026-11-20")] });
  const plan = buildPlan(ctxOf(s), { purpose: "recovery" }, { availability: { today: 120 }, estimates: { revision: 30, items: { open: 30 } } });
  assert.deepEqual(plan.tasks.map((t) => t.title).sort(), ["Read the Economic Survey", "Study Constitutional Framework"].sort().filter((x) => plan.tasks.some((t) => t.title === x)));
  for (const t of ["Last week's essay", "Done long ago", "Finished already", "Put off", "Moved on", "Archived plan's item", "Revise A deleted topic"]) assert.ok(!plan.tasks.some((x) => x.title === t), t);
});

test("H18 a what-if never writes: any input, the records stay byte for byte", () => {
  const before = JSON.stringify(state());
  const ctx = live();
  const base = scenarioBase(ctx, { goalId: "g-hours" }, {})!;
  for (const params of [{ perDayMinutes: 600, uniform: true }, { missed: ["2026-11-26", "2026-11-27"] }, { deadline: "2026-12-31" }, { perUnitMinutes: 45 }, {}]) runScenario(base, { perDay: 240 }, params, true);
  scenarioBase(ctx, { custom: { kind: "topics", amount: 120, days: 60 } }, { topic: 90 });
  scenarioBase(ctx, { revisions: true }, { revision: 30 });
  assert.equal(JSON.stringify(state()), before);
});
