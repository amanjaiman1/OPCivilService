import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { MemoryStorage } from "./memory-storage";
import { setActiveAccount, setStorageBackend } from "@/lib/account/scope";
import { blankChronicleState, useChronicle } from "@/lib/store";
import { computeGoalProgress, revisionPassesIn, type GoalData } from "@/lib/goals";
import { completedTopicsOf, customTopicId } from "@/lib/topics";
import { EchoOrchestrator } from "@/lib/echo/orchestrator";
import type { SyntheticTarget } from "@/lib/echo/agents/distribution-agent";
import type { ClarificationChoice, EchoResult } from "@/lib/echo/types";
import type { ChronicleData, Goal } from "@/lib/types";
import { accountId, ALL_PERMISSIONS, request, snapshotOf, TODAY, YESTERDAY } from "./echo/fixtures";
import { data } from "./echo/harness";

/* ════════════════════════════════════════════════════════════════
   PROJECT NEXUS — acceptance: the learning lifecycle through Echo
   Completing an existing topic and a new one, duplicates, backdated
   days, ambiguous names, revising early (an extra revision, or the
   revision itself done early), a failed recall, and a revision off the
   queue joining it. Every write goes through the journal save the
   form uses (saveJournalEntry), on a synthetic account.
   ════════════════════════════════════════════════════════════════ */

const ID = accountId("nexus-learn");
const AT = "2026-11-25T18:31:00+05:30";
const state = () => useChronicle.getState();
const snapshot = () => snapshotOf(state() as unknown as ChronicleData, ID);
const target = (): SyntheticTarget => ({ kind: "synthetic", accountId: ID, store: useChronicle, generation: () => 1 });
const goalData = (): GoalData => {
  const s = state();
  return { journal: s.journal, subjects: s.subjects, mocks: s.mocks, revisions: s.revisions, books: s.books, currentAffairs: s.currentAffairs, reflections: s.reflections, mistakes: s.mistakes, lifeLog: s.lifeLog, plans: s.plans };
};

async function say(echo: EchoOrchestrator, text: string, requestId: string, clarifications?: { changeKey: string; choice: ClarificationChoice }[]): Promise<EchoResult> {
  return echo.propose(request(text, { account: ID, permissions: ALL_PERMISSIONS, requestId, ...(clarifications ? { clarifications } : {}) }), snapshot());
}
async function confirm(echo: EchoOrchestrator, r: EchoResult) {
  const ids = r.proposals.filter((p) => p.state === "valid").map((p) => p.proposalId);
  assert.ok(ids.length, `nothing to confirm: ${r.proposals.map((p) => `${p.fieldId}:${p.state}:${p.reasons}`).join(", ")}`);
  const a = echo.approve(r, ids, AT);
  if ("refused" in a) throw new Error(a.refused);
  const report = await echo.execute(r, a, target(), { now: AT });
  assert.equal(report.status, "applied", JSON.stringify(report.actions.map((x) => [x.action, x.state, x.reasons])));
  return report;
}
const choose = (r: EchoResult, test: (label: string) => boolean) => {
  const p = r.proposals[0];
  const o = p.options.find((x) => test(x.label));
  assert.ok(o, `options: ${p.options.map((x) => x.label).join(" | ")}`);
  return [{ changeKey: p.changeKey, choice: o!.choice }];
};
const topicOf = (subjectId: string, name: string) => state().subjects.find((s) => s.id === subjectId)?.topics.filter((t) => t.name.toLowerCase() === name.toLowerCase()) ?? [];
const completionsOn = (date: string) => completedTopicsOf(state().journal.find((j) => j.date === date) ?? { completedTopics: [] } as never);

const WEEK_TOPICS: Goal = { id: "g-topics", title: "Finish 10 topics this week", horizon: "Weekly", metric: "topicsCompleted", target: 10, status: "Active", createdOn: "2026-11-23" };
const HISTORY_TOPICS: Goal = { id: "g-mh", title: "Finish 5 Modern History topics", horizon: "Weekly", metric: "subjectTopicsCompleted", linkedSubjectId: "modern-history", target: 5, status: "Active", createdOn: "2026-11-23" };

beforeEach(() => {
  setStorageBackend(new MemoryStorage() as unknown as Storage);
  setActiveAccount(null);
  const d = structuredClone(data());
  useChronicle.setState({ ...blankChronicleState(), ...d, goals: [...d.goals, structuredClone(WEEK_TOPICS), structuredClone(HISTORY_TOPICS)] });
});

test("an existing topic: completed through the journal save, credited, queued for revision, counted once", async () => {
  const echo = new EchoOrchestrator();
  const before = computeGoalProgress(state().goals.find((g) => g.id === WEEK_TOPICS.id)!, goalData(), TODAY).current ?? 0;
  const r = await say(echo, "I completed Parliament in Polity today", "t-1");
  assert.deepEqual([r.proposals[0].state, r.proposals[0].params?.action], ["valid", "journal.day.apply"]);
  await confirm(echo, r);
  assert.ok(completionsOn(TODAY).some((c) => c.topicId === "polity-t3"));
  assert.equal(state().subjects.find((s) => s.id === "polity")!.topics.find((t) => t.id === "polity-t3")!.status, "learning");
  const queued = state().revisions.find((x) => x.id === "rev_topic_polity-t3");
  assert.ok(queued, "first revision scheduled");
  assert.ok(queued!.nextDue > TODAY, "due after the day it was finished");
  assert.equal(computeGoalProgress(state().goals.find((g) => g.id === WEEK_TOPICS.id)!, goalData(), TODAY).current, before + 1);
  // Said again: already recorded, nothing added twice.
  const again = await say(echo, "I completed Parliament in Polity today", "t-2");
  assert.deepEqual([again.proposals[0].state, again.proposals[0].reasons], ["noop", ["already_recorded"]]);
  assert.equal(state().revisions.filter((x) => x.topicId === "polity-t3").length, 1);
});

test("a new topic under an existing subject: offered, then added and completed in the one save", async () => {
  const echo = new EchoOrchestrator();
  const text = "I completed the Montagu-Chelmsford Reforms under Modern History";
  const ask = await say(echo, text, "n-1");
  const p = ask.proposals[0];
  assert.notEqual(p.state, "valid", "a new topic is never added without a yes");
  const offer = choose(ask, (l) => /Add “Montagu-Chelmsford Reforms” to Modern History and mark it completed/.test(l));
  const r = await say(echo, text, "n-1", offer);
  const q = r.proposals[0];
  assert.deepEqual([q.state, q.operation], ["valid", "create"]);
  assert.ok(q.downstream.some((d) => d.effect === "topic_added"));
  assert.ok(q.downstream.some((d) => d.effect === "revision_scheduled"));
  await confirm(echo, r);

  const id = customTopicId("modern-history", "Montagu-Chelmsford Reforms");
  const added = topicOf("modern-history", "Montagu-Chelmsford Reforms");
  assert.equal(added.length, 1, "exactly one topic, under its subject");
  assert.deepEqual([added[0].id, added[0].status], [id, "learning"]);
  assert.ok(completionsOn(TODAY).some((c) => c.topicId === id && c.subjectId === "modern-history"));
  assert.ok(state().revisions.some((x) => x.id === `rev_topic_${id}`));
  assert.equal(computeGoalProgress(state().goals.find((g) => g.id === HISTORY_TOPICS.id)!, goalData(), TODAY).current, 1);

  // Said again: it's the topic now, and it's already recorded today. No second topic.
  const again = await say(echo, text, "n-2");
  assert.equal(again.proposals[0].state, "noop");
  assert.equal(topicOf("modern-history", "Montagu-Chelmsford Reforms").length, 1);
});

test("a new topic on a past day goes on that day; its first revision isn't due before then", async () => {
  const echo = new EchoOrchestrator();
  const text = "Yesterday I completed Simon Commission under Modern History";
  const ask = await say(echo, text, "b-1");
  const r = await say(echo, text, "b-1", choose(ask, (l) => /Add “Simon Commission”/.test(l)));
  assert.equal(r.proposals[0].state, "valid");
  await confirm(echo, r);
  const id = customTopicId("modern-history", "Simon Commission");
  assert.ok(completionsOn(YESTERDAY).some((c) => c.topicId === id));
  assert.ok(!completionsOn(TODAY).some((c) => c.topicId === id));
  assert.ok(state().revisions.find((x) => x.id === `rev_topic_${id}`)!.nextDue >= TODAY);
});

test("two topics close to what was said: Echo asks which, and offers a new one too", async () => {
  const s = state();
  useChronicle.setState({
    subjects: s.subjects.map((x) =>
      x.id === "modern-history"
        ? { ...x, topics: [...x.topics, { id: "mh-sw-a", name: "Swadeshi Movement in Bengal", status: "untouched", confidence: 0, revisionCount: 0 }, { id: "mh-sw-b", name: "Swadeshi Movement in Punjab", status: "untouched", confidence: 0, revisionCount: 0 }] }
        : x,
    ),
  });
  const echo = new EchoOrchestrator();
  const r = await say(echo, "I completed Swadeshi Movement under Modern History", "a-1");
  const p = r.proposals[0];
  assert.notEqual(p.state, "valid");
  const labels = p.options.map((o) => o.label);
  assert.ok(labels.some((l) => /Bengal/.test(l)) && labels.some((l) => /Punjab/.test(l)), labels.join(" | "));
  assert.ok(labels.some((l) => /^Add “Swadeshi Movement”/.test(l)), labels.join(" | "));
  assert.equal(completionsOn(TODAY).filter((c) => /Swadeshi/.test(c.name)).length, 0, "nothing saved while it's unclear");
});

test("revised before its day: an extra revision keeps the schedule; the revision done early moves it", async () => {
  const echo = new EchoOrchestrator();
  const ask = await say(echo, "Revised DPSP", "e-1");
  assert.deepEqual([ask.proposals[0].state, ask.proposals[0].reasons], ["needs_info", ["revision_not_due"]]);
  assert.equal(ask.proposals[0].options.length, 2);

  const extra = await say(echo, "Revised DPSP", "e-1", choose(ask, (l) => /^An extra revision/.test(l)));
  await confirm(echo, extra);
  const kept = state().revisions.find((x) => x.id === "rev-dpsp")!;
  assert.deepEqual([kept.nextDue, kept.repetitions], ["2026-12-05", 3], "an extra revision leaves the schedule alone");

  // A fresh account state: the revision itself, early.
  useChronicle.setState({ ...blankChronicleState(), ...structuredClone(data()) });
  const echo2 = new EchoOrchestrator();
  const ask2 = await say(echo2, "Revised DPSP", "e-2");
  const early = await say(echo2, "Revised DPSP", "e-2", choose(ask2, (l) => /^Its revision, done early/.test(l)));
  assert.equal(early.proposals[0].params?.action === "journal.day.apply" && early.proposals[0].params.revision?.revisionItemId, "rev-dpsp");
  await confirm(echo2, early);
  const moved = state().revisions.find((x) => x.id === "rev-dpsp")!;
  assert.equal(moved.lastRevised, TODAY);
  assert.ok(moved.nextDue > "2026-12-05", `the schedule moves on from today (${moved.nextDue})`);
  assert.equal(moved.repetitions, 4);
});

test("a revision that didn't come back puts the topic back on the first rung", async () => {
  const echo = new EchoOrchestrator();
  const r = await say(echo, "I revised Fundamental Rights but couldn't recall it properly", "f-1");
  assert.equal(r.proposals[0].params?.action === "journal.day.apply" && r.proposals[0].params.revision?.recalled, false);
  await confirm(echo, r);
  const item = state().revisions.find((x) => x.id === "rev-fr")!;
  assert.deepEqual([item.repetitions, item.intervalDays, item.lastRevised, item.nextDue], [0, 1, TODAY, "2026-11-26"]);
});

test("a topic revised off the queue can join it, starting from that revision: one pass, not two", async () => {
  const echo = new EchoOrchestrator();
  const first = await say(echo, "I revised Parliament today", "q-1");
  assert.ok(first.proposals[0].warnings.includes("not_on_revision_queue"));
  await confirm(echo, first);
  const add = await say(echo, "Add Parliament to my revision queue", "q-2");
  const p = add.proposals[0];
  assert.equal(p.state, "valid");
  assert.ok(p.proposed?.kind === "record" && p.proposed.fields.some((f) => f.label === "Revised" && f.value === TODAY));
  await confirm(echo, add);
  const item = state().revisions.find((x) => x.topicId === "polity-t3")!;
  assert.deepEqual([item.passes, item.lastRevised, item.nextDue], [[TODAY], TODAY, "2026-11-28"]);
  const passes = revisionPassesIn(goalData(), { start: TODAY, end: TODAY }, TODAY).filter((x) => x.topic === `item:${item.id}` || x.topic.includes("parliament"));
  assert.equal(passes.length, 1, "the journal session and the new item are one pass");
});
