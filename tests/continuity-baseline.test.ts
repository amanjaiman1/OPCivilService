import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { MemoryStorage } from "./memory-storage";
import { enableWrites, setActiveAccount, setStorageBackend } from "@/lib/account/scope";
import { blankChronicleState, useChronicle } from "@/lib/store";
import { buildContext } from "@/lib/continuity/context";
import { dailyBriefing } from "@/lib/continuity/briefing";
import { learningSummary } from "@/lib/continuity/learning";
import { stillCurrent } from "@/lib/continuity/lifecycle";
import { prioritize } from "@/lib/continuity/priority";
import { goalProgress, revisionWorkload } from "@/lib/continuity/selectors";
import { computeGoalProgress, type GoalData } from "@/lib/goals";
import { evaluateDay, habitContext } from "@/lib/habit-engine";
import { creditFocusSession, saveFocusRecord } from "@/lib/focus/actions";
import { planCredit, subjectMinutes } from "@/lib/focus/credit";
import { finish, startSession } from "@/lib/focus/engine";
import { readFocusData, recordOf } from "@/lib/focus/records";
import { EchoOrchestrator } from "@/lib/echo/orchestrator";
import type { SyntheticTarget } from "@/lib/echo/agents/distribution-agent";
import type { EchoResult } from "@/lib/echo/types";
import type { ChronicleData, Goal, JournalEntry } from "@/lib/types";
import { accountId, ALL_PERMISSIONS, request, snapshotOf, TODAY, YESTERDAY } from "./echo/fixtures";
import { data } from "./echo/harness";

/* ════════════════════════════════════════════════════════════════
   ECHO CONTINUITY — the NEXUS gates, proved on main before Continuity
   is built on them (docs/continuity/00-baseline.md):

     G1 manual Journal and Echo actions give identical derived outcomes
     G2 creating, correcting and deleting an activity moves connected
        progress exactly
     G3 a newly completed topic enters the revision lifecycle once
     G4 a Focus session is credited once, without a duplicate activity
     G5 goals and habits read their progress from canonical records
     G6 permission and stale-action protections still hold

   Each is checked on the real store, through Echo's orchestrator and
   the journal's own save, and then as Continuity reads the result.
   ════════════════════════════════════════════════════════════════ */

const ID = accountId("continuity-gates");
const AT = "2026-11-25T18:31:00+05:30";
const state = () => useChronicle.getState();
const snapshot = () => snapshotOf(state() as unknown as ChronicleData, ID);
const target = (): SyntheticTarget => ({ kind: "synthetic", accountId: ID, store: useChronicle, generation: () => 1 });
const ctxNow = (today = TODAY, health = false) => buildContext({ accountId: ID, mode: "cloud", hydrated: true, sync: { status: "idle", pending: false }, today, permissions: { health }, source: state() });
const goalData = (): GoalData => {
  const s = state();
  return { journal: s.journal, subjects: s.subjects, mocks: s.mocks, revisions: s.revisions, books: s.books, currentAffairs: s.currentAffairs, reflections: s.reflections, mistakes: s.mistakes, lifeLog: s.lifeLog, plans: s.plans };
};

async function say(echo: EchoOrchestrator, text: string, requestId: string, permissions = ALL_PERMISSIONS): Promise<EchoResult> {
  return echo.propose(request(text, { account: ID, permissions, requestId }), snapshot());
}
async function confirm(echo: EchoOrchestrator, r: EchoResult) {
  const ids = r.proposals.filter((p) => p.state === "valid").map((p) => p.proposalId);
  assert.ok(ids.length, `nothing to confirm: ${r.proposals.map((p) => `${p.fieldId}:${p.state}:${p.reasons}`).join(", ")}`);
  const a = echo.approve(r, ids, AT);
  if ("refused" in a) throw new Error(a.refused);
  return echo.execute(r, a, target(), { now: AT });
}

const WEEK_HOURS: Goal = { id: "g-week-hours", title: "Study 40 hours this week", horizon: "Weekly", metric: "studyHours", target: 40, status: "Active", createdOn: "2026-11-23" };

function reset() {
  setStorageBackend(new MemoryStorage() as unknown as Storage);
  setActiveAccount(null);
  const d = structuredClone(data());
  useChronicle.setState({ ...blankChronicleState(), ...d, goals: [...d.goals, structuredClone(WEEK_HOURS)] });
}
beforeEach(reset);

/** Everything Continuity derives from the records, as plain values. */
function derived() {
  const ctx = ctxNow();
  const l = learningSummary(ctx);
  const b = dailyBriefing(ctx);
  return {
    topics: l.subjects.flatMap((s) => s.topics.map((t) => [t.topicId, t.state, t.status, t.confidence.value, t.completion?.date ?? null, t.passes.days.join(","), t.passes.undated, t.recall.recorded, t.recall.notRecalled, t.revision?.nextDue ?? null])),
    totals: [l.totals.completed, l.totals.eligible, l.totals.due, l.totals.overdue, l.totals.revisionCoverage.status === "available" ? l.totals.revisionCoverage.numerator : null],
    queue: state()
      .revisions.map((r) => [r.id, r.topicId ?? "", r.nextDue, r.repetitions, r.intervalDays, (r.passes ?? []).join(",")].join("|"))
      .sort(),
    important: b.important,
    recommendations: prioritize(ctx).ranked.map((r) => [r.id, r.fingerprint]),
    today: b.today && { hours: b.today.hours, completed: b.today.completed.map((c) => c.topicId), revised: b.today.revised.map((x) => [x.topic, x.recalled]) },
    goals: goalProgress(ctx).map((p) => [p.goal.id, p.current]),
  };
}

test("G1 the journal's form and Echo give identical derived outcomes: a completed topic and a revision", async () => {
  // The form: today's entry saved with Parliament completed and Fundamental Rights revised (and recalled), as the journal page saves it.
  const today = state().journal.find((e) => e.date === TODAY)!;
  state().saveJournalEntry({
    entry: {
      ...today,
      completedTopics: [...(today.completedTopics ?? []), { id: "tc_polity-t3", name: "Parliament", subjectId: "polity", topicId: "polity-t3" }],
      revisionSessions: [...(today.revisionSessions ?? []), { revisionItemId: "rev-fr", topic: "Fundamental Rights", subjectId: "polity", recalled: true }],
    },
    scheduleRevision: true,
  });
  const manual = derived();

  reset();
  const echo = new EchoOrchestrator();
  assert.equal((await confirm(echo, await say(echo, "I completed Parliament in Polity today", "g1-a"))).status, "applied");
  assert.equal((await confirm(echo, await say(echo, "I revised Fundamental Rights today", "g1-b"))).status, "applied");
  const spoken = derived();

  assert.deepEqual(spoken, manual);
  // And it is the outcome expected: Parliament completed and queued after today, Fundamental Rights revised today.
  const parl = manual.topics.find((t) => t[0] === "polity-t3")!;
  assert.deepEqual([parl[1], parl[4]], ["completed", TODAY]);
  assert.ok(String(parl[9]) > TODAY, `its first revision comes after the day it was finished (${parl[9]})`);
  assert.ok(String(manual.topics.find((t) => t[0] === "polity-t1")![5]).endsWith(TODAY), "Fundamental Rights revised today");
});

test("G2 an activity created, corrected and deleted moves connected progress by exactly that much", async () => {
  const goalNow = () => goalProgress(ctxNow()).find((p) => p.goal.id === WEEK_HOURS.id)!.current ?? 0;
  const engine = () => computeGoalProgress(state().goals.find((g) => g.id === WEEK_HOURS.id)!, goalData(), TODAY).current ?? 0;
  const before = goalNow();
  const todayBefore = state().journal.find((e) => e.date === TODAY)!.totalHours;
  assert.equal(before, engine());

  // Created through Echo.
  const echo = new EchoOrchestrator();
  await confirm(echo, await say(echo, "Today I studied Economy for 2 hours", "g2-a"));
  assert.equal(goalNow(), before + 2);
  assert.equal(goalNow(), engine());
  const economy = () => dailyBriefing(ctxNow()).today?.subjects.find((s) => s.id === "economy")?.hours ?? 0;
  assert.equal(economy(), 2);

  // Corrected in the journal's form: 3 hours, not 2 more.
  const entry = state().journal.find((e) => e.date === TODAY)!;
  state().saveJournalEntry({ entry: { ...entry, blocks: entry.blocks.map((b) => (b.subjectId === "economy" ? { ...b, hours: 3 } : b)), totalHours: entry.totalHours + 1 } });
  assert.equal(goalNow(), before + 3);
  assert.equal(economy(), 3);
  assert.equal(goalNow(), engine());

  // The day deleted: the goal loses the whole day, and the briefing no longer has today.
  state().deleteJournal(TODAY);
  assert.equal(goalNow(), before - todayBefore);
  assert.equal(goalNow(), engine());
  assert.equal(dailyBriefing(ctxNow()).today, null);
});

test("G3 a newly completed topic enters the revision lifecycle exactly once", async () => {
  const echo = new EchoOrchestrator();
  await confirm(echo, await say(echo, "I completed Parliament in Polity today", "g3-a"));
  const queued = () => state().revisions.filter((r) => r.topicId === "polity-t3");
  assert.equal(queued().length, 1);
  // First due after the day it was finished (the day after, or the real today when that has passed).
  const firstDue = queued()[0].nextDue;
  assert.ok(firstDue > TODAY, firstDue);
  // Said again, and saved again in the form: still one.
  const again = await say(echo, "I completed Parliament in Polity today", "g3-b");
  assert.deepEqual([again.proposals[0].state, again.proposals[0].reasons], ["noop", ["already_recorded"]]);
  state().saveJournalEntry({ entry: state().journal.find((e) => e.date === TODAY)!, scheduleRevision: true });
  // Completed on another day too: the queue keeps its one item.
  const y = state().journal.find((e) => e.date === YESTERDAY)!;
  state().saveJournalEntry({ entry: { ...y, completedTopics: [...(y.completedTopics ?? []), { id: "tc_y", name: "Parliament", subjectId: "polity", topicId: "polity-t3" }] }, scheduleRevision: true });
  assert.equal(queued().length, 1);
  // When it falls due, Continuity shows it once.
  const tomorrow = ctxNow(firstDue);
  const due = revisionWorkload(tomorrow).due.filter((d) => d.topicId === "polity-t3");
  assert.equal(due.length, 1);
  const rec = prioritize(tomorrow).ranked.find((r) => r.id === "echo:revision:due")!;
  assert.equal(rec.topicIds!.filter((t) => t === "polity-t3").length, 1);
});

test("G4 a Focus session is credited once, as time on its day, and nothing else is invented", () => {
  const ACCOUNT = "acct-continuity-focus";
  setStorageBackend(new MemoryStorage() as unknown as Storage);
  setActiveAccount(ACCOUNT);
  enableWrites();
  useChronicle.setState({ ...blankChronicleState(), subjects: structuredClone(data().subjects) });
  const T = Date.UTC(2026, 10, 25, 4, 30);
  let s = startSession({ id: "fs_g4", accountId: ACCOUNT, mode: "countdown", plan: { focusMin: 45, shortBreakMin: 5, longBreakMin: 15, longEvery: 4, cycles: null, autoBreak: false }, subjectId: "polity", topicId: "polity-t3", roadmap: null, objective: "Parliament", zone: "Asia/Kolkata" }, T);
  s = finish(s, T + 45 * 60_000);
  saveFocusRecord(recordOf(s));
  const sessions = () => readFocusData(state().profile.focus).sessions;
  const plan = () => planCredit(sessions().find((r) => r.id === "fs_g4")!, { journal: state().journal, lifeLog: state().lifeLog, subjects: state().subjects, sessions: sessions(), today: TODAY }, undefined);
  const first = plan();
  assert.ok(!("refused" in first), JSON.stringify(first));
  const expected = first.days.map((d) => ({ date: d.date, before: d.before }));
  assert.ok(creditFocusSession({ id: "fs_g4", expected, today: TODAY, at: "2026-11-25T05:20:00.000Z" }).ok);
  // Pressed again, or planned again: refused, nothing added.
  assert.deepEqual(plan(), { refused: "already_credited" });
  creditFocusSession({ id: "fs_g4", expected, today: TODAY, at: "2026-11-25T05:21:00.000Z" });
  const entry = state().journal.find((e) => e.date === TODAY) as JournalEntry;
  assert.equal(subjectMinutes(entry, "polity"), 45, "credited once");
  assert.equal(entry.focusCredits?.length, 1);
  const ctx = buildContext({ accountId: ACCOUNT, mode: "cloud", hydrated: true, today: TODAY, permissions: { health: false }, source: state() });
  const b = dailyBriefing(ctx);
  assert.deepEqual(b.today?.subjects.map((x) => [x.id, x.hours]), [["polity", 0.75]], "the day's time, once");
  assert.equal(ctx.records.focus.length, 1);
  // Time on Parliament isn't Parliament completed or revised.
  const parl = learningSummary(ctx).subjects.find((x) => x.subjectId === "polity")!.topics.find((t) => t.topicId === "polity-t3")!;
  assert.deepEqual([parl.completion, parl.passes.days.length, parl.state], [null, 0, "notStarted"]);
});

test("G5 goals and habits read their progress from the canonical records, and Continuity reads the same figures", () => {
  const ctx = ctxNow();
  const before = state().habits.map((h) => JSON.stringify(evaluateDay(h, habitContext(state(), TODAY), TODAY)));
  for (const p of goalProgress(ctx)) {
    const engine = computeGoalProgress(p.goal, goalData(), TODAY);
    assert.deepEqual([p.current, p.health, p.target], [engine.current, engine.health, engine.target], p.goal.title);
  }
  for (const r of prioritize(ctx).ranked.filter((x) => x.kind === "goal")) {
    const p = goalProgress(ctx).find((x) => `goal:${x.goal.id}` === r.id)!;
    const m = r.evidence[0].measure;
    if (p.current != null) assert.equal(m?.value, Math.round(p.current * 10) / 10, r.title);
  }
  // Reading never touches a habit; the context holds the store's own habits, not a copy.
  dailyBriefing(ctx);
  learningSummary(ctx);
  assert.equal(ctx.records.habits, state().habits);
  assert.deepEqual(state().habits.map((h) => JSON.stringify(evaluateDay(h, habitContext(state(), TODAY), TODAY))), before);
});

test("G6 permission and stale-action protections still hold, in Echo and in Continuity", async () => {
  const echo = new EchoOrchestrator();
  // A health reading without the health permission: nothing Echo could save.
  const denied = await say(echo, "I ran 4 km today", "g6-a", { ...ALL_PERMISSIONS, health: false });
  assert.ok(denied.proposals.length > 0 && denied.proposals.every((p) => p.state !== "valid"), denied.proposals.map((p) => `${p.state}:${p.reasons}`).join(", "));

  // A proposal whose record changed in another tab is refused, not written over.
  const r = await say(echo, "Today I studied Economy for 2 hours", "g6-b");
  const day = state().journal.find((j) => j.date === TODAY)!;
  const ctxBefore = ctxNow();
  const shown = prioritize(ctxBefore).ranked;
  state().saveJournalEntry({ entry: { ...day, blocks: [...day.blocks, { subjectId: "economy", hours: 1 }], totalHours: day.totalHours + 1 } });
  const approval = echo.approve(r, r.proposals.filter((p) => p.state === "valid").map((p) => p.proposalId), AT);
  if ("refused" in approval) throw new Error(approval.refused);
  const report = await echo.execute(r, approval, target(), { now: AT });
  assert.deepEqual(report.actions.map((a) => [a.state, a.reasons[0]]), [["refused", "stale_precondition"]]);
  assert.equal(dailyBriefing(ctxNow()).today?.subjects.find((s) => s.id === "economy")?.hours, 1, "only the other tab's hour");

  // A recommendation shown before a change isn't acted on after it.
  const fresh = prioritize(ctxNow()).ranked;
  const changed = shown.filter((x) => stillCurrent(x, fresh) === null);
  for (const x of changed) assert.ok(!fresh.some((y) => y.id === x.id && y.fingerprint === x.fingerprint));
  // Health goals stay out of Continuity without the permission.
  useChronicle.setState({ goals: [...state().goals, { id: "g-run", title: "Run 20 km", horizon: "Weekly", metric: "runKm", target: 20, status: "Active", createdOn: "2026-11-23" }] });
  assert.ok(!ctxNow().records.goals.some((g) => g.id === "g-run"));
  assert.ok(ctxNow(TODAY, true).records.goals.some((g) => g.id === "g-run"));
});
