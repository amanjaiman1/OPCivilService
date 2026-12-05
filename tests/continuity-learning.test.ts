import { test } from "node:test";
import assert from "node:assert/strict";
import { MemoryStorage } from "./memory-storage";
import { setActiveAccount, setStorageBackend } from "@/lib/account/scope";
import { blankChronicleState, useChronicle } from "@/lib/store";
import { buildContext, type ContinuitySource } from "@/lib/continuity/context";
import { dailyBriefing } from "@/lib/continuity/briefing";
import { learningSummary, subjectLearning } from "@/lib/continuity/learning";
import { prioritize } from "@/lib/continuity/priority";
import { revisionWorkload } from "@/lib/continuity/selectors";
import { bucketRevisions } from "@/lib/revision";
import { answerQuestion, type AwarenessData } from "@/lib/nexus/awareness";
import { EchoOrchestrator } from "@/lib/echo/orchestrator";
import type { SyntheticTarget } from "@/lib/echo/agents/distribution-agent";
import type { ChronicleData } from "@/lib/types";
import { accountId, ALL_PERMISSIONS, request, snapshotOf, TODAY as ECHO_TODAY } from "./echo/fixtures";
import { data } from "./echo/harness";
import { ctxOf, day, rev, source, study, subjects, TODAY, topic, YESTERDAY } from "./continuity/helpers";

/* ════════════════════════════════════════════════════════════════
   ECHO CONTINUITY — learning intelligence (F11–F16, F21)
   Learning states and measurements from canonical records only, by id;
   renames and deletions leaving nothing behind; recall as recorded;
   and the revision questions answered from the one shared context.
   ════════════════════════════════════════════════════════════════ */

const done = (date: string, topicId: string, subjectId: string, name: string) => day(date, { completedTopics: [{ id: `c-${topicId}-${date}`, name, subjectId, topicId }] });

function syllabus(): ContinuitySource {
  const s = subjects();
  const set = (subjectId: string, id: string, patch: object) => {
    const sub = s.find((x) => x.id === subjectId)!;
    sub.topics = sub.topics.map((t) => (t.id === id ? { ...t, ...patch } : t));
  };
  set("polity", "p2", { status: "learning", lastTouched: YESTERDAY });
  set("polity", "p3", { status: "revised" });
  set("history", "h1", { status: "mastered", revisionCount: 2 });
  set("geography", "g1", { status: "learning" });
  return source({
    subjects: s,
    journal: [done("2026-11-18", "p1", "polity", "Fundamental Rights"), done("2026-11-20", "p1", "polity", "Fundamental Rights"), done("2026-11-21", "g1", "geography", "Monsoon")],
    revisions: [rev("r-fr", "polity", "p1", "Fundamental Rights", "2026-11-28", { passes: ["2026-11-21"] }), rev("r-1857", "history", "h1", "Revolt of 1857", TODAY)],
  });
}

const topicOf = (src: ContinuitySource, subjectId: string, id: string) => learningSummary(ctxOf(src)).subjects.find((s) => s.subjectId === subjectId)!.topics.find((t) => t.topicId === id)!;

test("F11 learning states come from the records: Learning is in progress, a journal completion or Revised/Mastered is completed, a due revision is due", () => {
  const s = syllabus();
  const state = (subjectId: string, id: string) => topicOf(s, subjectId, id).state;
  assert.equal(state("polity", "p1"), "completed", "completed in the journal, its next revision not due yet");
  assert.equal(state("polity", "p2"), "inProgress", "Learning in Subject Progress is in progress");
  assert.equal(state("polity", "p3"), "completed", "marked Revised");
  assert.equal(state("history", "h1"), "revisionDue", "Mastered, and its revision is due today");
  assert.equal(state("history", "h2"), "notStarted");
  // Subject Progress says Learning (as the journal's save leaves it); the journal says completed. Both are shown, neither overrides the other.
  const g1 = topicOf(s, "geography", "g1");
  assert.deepEqual([g1.state, g1.status, g1.completion?.date, g1.marked], ["completed", "learning", "2026-11-21", false]);
  const p3 = topicOf(s, "polity", "p3");
  assert.deepEqual([p3.marked, p3.completion], [true, null]);
  // Each topic offers its next step from its state, and a completed one not yet due offers none.
  assert.deepEqual([topicOf(s, "history", "h1").action?.label, topicOf(s, "polity", "p2").action?.label, topicOf(s, "history", "h2").action?.label, topicOf(s, "polity", "p1").action], ["Prepare Focus: revise Revolt of 1857", "Prepare Focus: continue Parliament", "Prepare Focus: start Gandhian Era", null]);
});

test("F12 topics are matched by id; a name two topics share is never guessed", () => {
  const s = syllabus();
  // A completion naming "Introduction" with no subject: two topics have that name, so neither is credited.
  const ambiguous = { ...s, journal: [...s.journal, day(YESTERDAY, { topicsCompleted: ["Introduction"] })] };
  assert.deepEqual([topicOf(ambiguous, "polity", "p0").state, topicOf(ambiguous, "history", "h0").state], ["notStarted", "notStarted"]);
  // With its subject: that subject's topic only.
  const scoped = { ...s, journal: [...s.journal, day(YESTERDAY, { completedTopics: [{ id: "c-x", name: "Introduction", subjectId: "history" }] })] };
  assert.deepEqual([topicOf(scoped, "polity", "p0").state, topicOf(scoped, "history", "h0").state], ["notStarted", "completed"]);
  // An older entry's name that only one topic has: linked, as the journal's own upgrade links it.
  const unique = { ...s, journal: [...s.journal, day(YESTERDAY, { topicsCompleted: ["Gandhian Era"] })] };
  assert.equal(topicOf(unique, "history", "h2").state, "completed");
  // An id that no longer exists in the syllabus credits nothing.
  const gone = { ...s, journal: [...s.journal, day(YESTERDAY, { completedTopics: [{ id: "c-y", name: "Parliament", subjectId: "polity", topicId: "p-deleted" }] })] };
  assert.equal(learningSummary(ctxOf(gone)).totals.completed, learningSummary(ctxOf(s)).totals.completed);
});

test("F13 a rename shows everywhere at once; a deleted topic leaves no orphan behind", () => {
  const s = syllabus();
  const renamed = { ...s, subjects: s.subjects.map((x) => (x.id === "history" ? { ...x, topics: x.topics.map((t) => (t.id === "h1" ? { ...t, name: "The Revolt of 1857" } : t)) } : x)) };
  const rec = prioritize(ctxOf(renamed)).ranked.find((r) => r.id === "echo:revision:due")!;
  assert.equal(rec.title, "Revise The Revolt of 1857", "the queue item's old name isn't shown");
  assert.equal(topicOf(renamed, "history", "h1").name, "The Revolt of 1857");

  // Deleted from Subject Progress (the queue keeps its item, as deleteTopic does): no recommendation, not counted, said.
  const deleted = { ...s, subjects: s.subjects.map((x) => (x.id === "history" ? { ...x, topics: x.topics.filter((t) => t.id !== "h1") } : x)) };
  const ctx = ctxOf(deleted);
  assert.ok(!prioritize(ctx).ranked.some((r) => r.id === "echo:revision:due"));
  assert.deepEqual(revisionWorkload(ctx).unlinked.map((r) => r.id), ["r-1857"]);
  const l = learningSummary(ctx);
  assert.deepEqual([l.unlinkedRevisions, l.totals.due, l.totals.eligible], [1, 0, 7]);
  assert.ok(!JSON.stringify(dailyBriefing(ctx)).includes("1857"));
  // A deleted subject: the same.
  const noHistory = ctxOf({ ...s, subjects: s.subjects.filter((x) => x.id !== "history") });
  assert.equal(learningSummary(noHistory).unlinkedRevisions, 1);
  assert.ok(!learningSummary(noHistory).subjects.some((x) => x.subjectId === "history"));
});

test("F14 syllabus coverage: unique completed topics over every topic, and unavailable when there's nothing to measure against", () => {
  const l = learningSummary(ctxOf(syllabus()));
  const polity = l.subjects.find((s) => s.subjectId === "polity")!;
  assert.deepEqual([polity.completed, polity.eligible, polity.inProgress, polity.notStarted], [2, 4, 1, 1], "Fundamental Rights completed twice counts once");
  assert.deepEqual(polity.coverage, { status: "available", numerator: 2, denominator: 4, ratio: 0.5, scope: "lifetime", basis: polity.coverage.status === "available" ? polity.coverage.basis : "" });
  assert.deepEqual([l.totals.completed, l.totals.eligible], [4, 8]);
  // A subject with no topics, and a syllabus with no subjects: no percentage at all.
  const empty = ctxOf(source({ subjects: [{ id: "csat", name: "CSAT", paper: "CSAT", topics: [] }] }));
  const e = learningSummary(empty);
  assert.equal(e.status, "noTopics");
  assert.deepEqual(e.subjects[0].coverage, { status: "unavailable", reason: "There are no topics in this syllabus yet, so there is nothing to measure against." });
  const none = learningSummary(ctxOf(source({ subjects: [] })));
  assert.deepEqual([none.status, none.totals.coverage.status], ["noSubjects", "unavailable"]);
});

test("F15 revision coverage is over all time and says so; due and overdue are the schedule's own", () => {
  const s = syllabus();
  const ctx = ctxOf(s);
  const l = learningSummary(ctx);
  assert.equal(l.totals.revisionCoverage.status, "available");
  if (l.totals.revisionCoverage.status === "available") {
    assert.deepEqual([l.totals.revisionCoverage.numerator, l.totals.revisionCoverage.scope], [2, "lifetime"], "a dated pass (Fundamental Rights) and revisions counted without days (Revolt of 1857)");
    assert.match(l.totals.revisionCoverage.basis, /since you started/);
  }
  const h1 = topicOf(s, "history", "h1");
  assert.deepEqual(h1.passes, { days: [], undated: 2 });
  const b = bucketRevisions(s.revisions, TODAY);
  assert.deepEqual([l.totals.due, l.totals.overdue], [b.overdue.length + b.dueToday.length, b.overdue.length]);
  // The queue's size, for topics still in the syllabus: what "nothing in your revision queue" is said from.
  assert.deepEqual([l.revisionItems, learningSummary(ctxOf({ ...s, revisions: [] })).revisionItems], [2, 0]);
});

test("F16 recall is only what the journal recorded; confidence is shown for what it is, never as mastery", () => {
  const s = syllabus();
  const recall = {
    ...s,
    journal: [
      ...s.journal,
      day("2026-11-22", { revisionSessions: [{ revisionItemId: "r-fr", topic: "Fundamental Rights", subjectId: "polity", recalled: false }] }),
      day("2026-11-23", { revisionSessions: [{ topic: "Fundamental Rights", subjectId: "polity" }] }),
      study(YESTERDAY, [["history", 3]]),
    ],
  };
  const fr = topicOf(recall, "polity", "p1");
  assert.deepEqual(fr.recall, { last: { date: "2026-11-23", recalled: true }, recorded: 2, notRecalled: 1 }, "a session not marked as forgotten reads as recalled, as the schedule reads it");
  // Hours studied are never read as recall.
  assert.deepEqual(topicOf(recall, "history", "h2").recall, { last: null, recorded: 0, notRecalled: 0 });
  assert.match(fr.confidence.basis, /isn't a measure of mastery/);
  // Nothing in the learning record is a readiness, mastery or prediction figure.
  const keys = new Set<string>();
  const walk = (v: unknown) => {
    if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) (keys.add(k), walk(x));
  };
  walk(learningSummary(ctxOf(recall)));
  for (const k of keys) assert.ok(!/mastery|readiness|predict|score/i.test(k), k);
});

/* ── the questions, from the one context ───────────────────── */

const ask = (q: string, src: ContinuitySource) => answerQuestion(q, src as unknown as AwarenessData, TODAY, { health: false })!;

test("F21 the revision questions are answered from the context the briefing and the Learning Map read", () => {
  const s = { ...syllabus(), journal: [...syllabus().journal, study(YESTERDAY, [["polity", 2]])] };
  const ctx = ctxOf(s);
  const l = learningSummary(ctx);
  const b = dailyBriefing(ctx);

  const revise = ask("What should I revise today?", s);
  assert.deepEqual([revise.kind, Number(revise.figure?.value)], ["revisionDue", b.important.revisionDue]);
  assert.equal(Number(revise.figure?.value), l.totals.due);
  assert.deepEqual(revise.items.map((i) => i.label), ["Revolt of 1857"]);

  const overdue = ask("Which topics are overdue?", s);
  assert.deepEqual([overdue.kind, overdue.figure?.value, overdue.headline], ["revisionDue", "0", "Nothing is overdue. 1 topic is due today."]);

  const left = ask("Where did I leave Polity?", s);
  assert.equal(left.kind, "leftOff");
  assert.equal(left.headline, "You last recorded Polity yesterday.");
  assert.ok(left.items.some((i) => i.label === "Parliament" && /in progress/.test(i.detail ?? "")));
  assert.ok(left.actions.some((a) => a.kind === "map" && a.subjectId === "polity"));

  const history = ask("How much Modern History have I completed?", s);
  assert.deepEqual([history.kind, history.figure], ["subject", { value: String(subjectLearning(ctx, "history")!.completed), unit: "of 3 topics" }]);

  const geo = ask("Show my Geography preparation.", s);
  assert.deepEqual([geo.kind, geo.headline], ["subject", "You've completed 1 of the 1 Geography topics."]);

  const all = ask("What have I actually completed?", s);
  assert.deepEqual([all.kind, Number(all.figure?.value)], ["completed", l.totals.completed]);
  assert.match(all.note ?? "", /Focus session on it, is in progress, not completed/);

  const pending = ask("What is pending?", s);
  assert.equal(pending.kind, "pending");
  assert.equal(pending.items[0]?.label, b.primary?.title);

  const why = ask("Why is this relevant?", s);
  assert.deepEqual([why.kind, why.recommendation?.id, why.headline], ["why", b.primary?.id, b.primary?.reason]);
  // Asked about a recommendation that has since changed: said so, with the current one.
  const stale = answerQuestion("Why is this relevant?", s as unknown as AwarenessData, TODAY, { health: false }, { recommendationId: "echo:continue:geography" })!;
  assert.match(stale.note ?? "", /no longer applies/);
});

test("F21 'I revised Parliament but forgot the important articles' is a record, through Echo's review and the journal save, and the map shows it", async () => {
  setStorageBackend(new MemoryStorage() as unknown as Storage);
  setActiveAccount(null);
  const ID = accountId("continuity-recall");
  useChronicle.setState({ ...blankChronicleState(), ...structuredClone(data()) });
  const words = "I revised Parliament but forgot the important articles";
  assert.equal(answerQuestion(words, useChronicle.getState() as unknown as AwarenessData, ECHO_TODAY, { health: false }), null, "not a question");
  const echo = new EchoOrchestrator();
  const r = await echo.propose(request(words, { account: ID, permissions: ALL_PERMISSIONS, requestId: "recall-1" }), snapshotOf(useChronicle.getState() as unknown as ChronicleData, ID));
  const p = r.proposals[0];
  assert.deepEqual([p.state, p.params?.action, p.params?.action === "journal.day.apply" ? p.params.revision?.recalled : null], ["valid", "journal.day.apply", false]);
  // Nothing is saved until it's confirmed.
  assert.ok(!useChronicle.getState().journal.some((e) => (e.revisionSessions ?? []).some((x) => x.topic === "Parliament")));
  const approval = echo.approve(r, [p.proposalId], "2026-11-25T18:31:00+05:30");
  if ("refused" in approval) throw new Error(approval.refused);
  const target: SyntheticTarget = { kind: "synthetic", accountId: ID, store: useChronicle, generation: () => 1 };
  const report = await echo.execute(r, approval, target, { now: "2026-11-25T18:31:00+05:30" });
  assert.equal(report.status, "applied");
  const ctx = buildContext({ accountId: ID, mode: "cloud", hydrated: true, today: ECHO_TODAY, permissions: { health: false }, source: useChronicle.getState() });
  const parl = learningSummary(ctx).subjects.find((s) => s.subjectId === "polity")!.topics.find((t) => t.topicId === "polity-t3")!;
  assert.deepEqual(parl.recall, { last: { date: ECHO_TODAY, recalled: false }, recorded: 1, notRecalled: 1 });
  assert.equal(parl.passes.days.at(-1), ECHO_TODAY, "one revision pass, today");
  void topic;
});
