import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { MemoryStorage } from "./memory-storage";
import { setActiveAccount, setStorageBackend } from "@/lib/account/scope";
import { blankChronicleState, useChronicle } from "@/lib/store";
import { createAccountTemplate } from "@/lib/seed";
import { EchoOrchestrator } from "@/lib/echo/orchestrator";
import type { SyntheticTarget } from "@/lib/echo/agents/distribution-agent";
import { answerQuestion, contextFor, goalChoiceAnswer, goalScenarioAnswer, goalStatusAnswer, isAccountQuestion, noGoalAnswer, type Answer, type AwarenessData } from "@/lib/nexus/awareness";
import { discoverCatalogue, exampleNames, SHORTCUTS, type DiscoverExample } from "@/lib/nexus/suggestions";
import { readConversation, resolveGoal, targetIn, type ConversationRead } from "@/lib/continuity/conversation";
import { readPlanningWords, type PlanningRead } from "@/lib/continuity/plan-words";
import { correctStudy, echoSaves, undoPlan } from "@/lib/continuity/saves";
import { plannedOperations, plannedWords } from "@/components/echo/plan-bridge";
import type { ChronicleData } from "@/lib/types";
import { accountId, ALL_PERMISSIONS, request, snapshotOf, TODAY } from "./echo/fixtures";
import { data } from "./echo/harness";

/* ════════════════════════════════════════════════════════════════
   PROJECT NEXUS — every example Discover Echo shows, run for real
   On a brand-new account (the template every sign-up gets) each example
   is sent in order the way the composer sends it, and whatever it asks
   to save is proposed, confirmed and saved through Echo's pipeline and
   the real store; on a lived-in account each one is sent against its
   records. Questions are answered from the records. An example that
   doesn't work here fails the build before it can be shown.

   ECHO CONTINUITY · ONE ECHO and LUCID: Discover is by intention (eight,
   in everyday words) and an example can be a plan to look at, a goal's
   target to change or a save to correct, so each is routed as
   EchoController.interpret routes words: the conversation first, then
   planning words, then a question, then the record pipeline. Both
   are isolated fixture accounts; nothing here is a real student's.
   ════════════════════════════════════════════════════════════════ */

const ID = accountId("nexus-discover");
const AT = "2026-11-25T18:31:00+05:30";
const PLANNING = { availability: {}, estimates: {} };
const state = () => useChronicle.getState();
const records = () => state() as unknown as AwarenessData;
const snapshot = () => snapshotOf(state() as unknown as ChronicleData, ID);
const target = (): SyntheticTarget => ({ kind: "synthetic", accountId: ID, store: useChronicle, generation: () => 1 });
const subjectsOf = (d: AwarenessData) => (d.subjects ?? []).map((s) => ({ id: s.id, name: s.name }));

function freshAccount(): ChronicleData {
  return createAccountTemplate({ name: "New student", targetExam: "UPSC CSE 2027", examDate: "2027-05-30", attemptNumber: 1, optionalSubject: "", dailyHourTarget: 8, habits: [] } as never, new Date("2026-11-20T09:00:00+05:30"));
}

beforeEach(() => {
  setStorageBackend(new MemoryStorage() as unknown as Storage);
  setActiveAccount(null);
});

type Route = { to: "conversation"; read: ConversationRead } | { to: "planning"; read: PlanningRead } | { to: "question"; answer: Answer } | { to: "pipeline" };

/** Where the composer sends words, in EchoController.interpret's order (no conversation on screen: a Discover example starts one). */
function route(text: string, d: AwarenessData): Route {
  const conversation = readConversation(text, TODAY, subjectsOf(d), null);
  if (conversation) return { to: "conversation", read: conversation };
  const planning = readPlanningWords(text, TODAY, subjectsOf(d));
  if (planning && planning.kind !== "foresight") return { to: "planning", read: planning };
  if (planning || isAccountQuestion(text)) {
    const answer = answerQuestion(text, d, TODAY, { health: true }, { planning: PLANNING });
    if (answer) return { to: "question", answer };
  }
  return { to: "pipeline" };
}

/** A goal read from the words, answered as the controller answers it: the goal's state or its what-if, which goal, or that there's none. */
function goalAnswer(read: Extract<ConversationRead, { kind: "goalStatus" | "goalWhatIf" }>, d: AwarenessData): Answer {
  const ctx = contextFor(d, TODAY, { health: true });
  const goals = resolveGoal(ctx, read.goal);
  if (goals.length !== 1) return goals.length ? goalChoiceAnswer(read, goals) : noGoalAnswer(read);
  if (read.kind === "goalStatus") return goalStatusAnswer(ctx, goals[0], PLANNING);
  const t = targetIn(goals[0], read.value, read.unit);
  return (t === null ? null : goalScenarioAnswer(ctx, goals[0].goal.id, { target: t }, PLANNING, read.understood)) ?? noGoalAnswer(read);
}

/** What the example is said to do matches where its words go. */
function expectRoute(ex: DiscoverExample, r: Route) {
  const where = `${ex.text}: ${r.to}${"read" in r ? ` ${r.read.kind}` : ""}`;
  if (ex.kind === "ask") assert.ok(r.to === "question" || (r.to === "conversation" && (r.read.kind === "goalStatus" || r.read.kind === "goalWhatIf")), where);
  else if (ex.kind === "plan") assert.ok(r.to === "planning", where);
  else if (ex.kind === "change") assert.ok(r.to === "conversation" && r.read.kind === "goalChange", where);
  else if (ex.kind === "correct") assert.ok(r.to === "conversation" && (r.read.kind === "correct" || r.read.kind === "undo"), where);
  else assert.equal(r.to, "pipeline", where);
}

test("Discover is by intention, eight in everyday words, each with a way in without words; the home's four starting actions each open their own flow", () => {
  const fresh = freshAccount() as unknown as AwarenessData;
  const cats = discoverCatalogue(exampleNames(fresh, TODAY));
  assert.deepEqual(cats.map((c) => c.id), ["record", "plan", "revise", "progress", "goal", "recover", "correct", "more"]);
  assert.deepEqual(cats.map((c) => c.title), ["Record something", "Plan my preparation", "Know what to revise", "Understand my progress", "Reach a goal", "Get back on track", "Correct something", "Explore other things"]);
  assert.ok(cats.every((c) => c.examples.length >= 4 && c.examples.length <= 7), "a short list each");
  assert.equal(new Set(cats.flatMap((c) => c.examples.map((e) => e.text))).size, cats.flatMap((c) => c.examples).length, "no example twice");
  // LUCID: every intention can be started without typing: a guided panel, a plan, a question, a view.
  for (const c of cats) {
    assert.ok(c.guided.length >= 1, `${c.id}: a way in without words`);
    for (const a of c.guided) {
      const ok =
        (a.kind === "panel" && Boolean(a.panel)) ||
        (a.kind === "plan" && Boolean(a.plan)) ||
        (a.kind === "ask" && Boolean(a.text) && route(a.text!, fresh).to === "question") ||
        (a.kind === "compose" && a.text !== undefined) ||
        (a.kind === "foresight" && Boolean(a.scenario)) ||
        a.kind === "map" ||
        a.kind === "comeback" ||
        a.kind === "history";
      assert.ok(ok, `${c.id}: ${a.id} (${a.kind}) is an action Echo carries out`);
    }
  }
  assert.deepEqual(SHORTCUTS.map((s) => s.label), ["Record my day", "Plan my study", "What should I revise?", "See my progress"]);
  // Recording without a command, what to plan first, one question answered from the records, a summary of progress.
  const [record, plan, revise, progress] = SHORTCUTS.map((s) => s.action);
  assert.deepEqual([record.kind, record.panel], ["panel", { kind: "record" }]);
  assert.deepEqual([plan.kind, plan.plan, plan.choose], ["plan", { purpose: "today" }, true]);
  assert.equal(revise.kind, "ask");
  const r = route(revise.text!, fresh);
  assert.ok(r.to === "question" && r.answer.kind === "revisionDue", `${revise.text}: ${r.to}`);
  assert.deepEqual([progress.kind, progress.panel], ["panel", { kind: "progress" }]);
  // A goal begun from "Reach a goal", finished the way its words invite, is a record Echo understands.
  const newGoal = cats.find((c) => c.id === "goal")!.guided.find((a) => a.kind === "compose")!;
  assert.equal(route(`${newGoal.text}study 30 hours this week`, fresh).to, "pipeline");
});

test("on a brand-new account, every example goes where it says, and what it saves is proposed, confirmed and saved, in order", async () => {
  useChronicle.setState({ ...blankChronicleState(), ...freshAccount() });
  const names = exampleNames(records(), TODAY);
  const echo = new EchoOrchestrator();
  let n = 0;
  let saved = 0;
  for (const cat of discoverCatalogue(names)) {
    for (const ex of cat.examples) {
      const r = route(ex.text, records());
      expectRoute(ex, r);
      if (r.to === "question") {
        assert.notEqual(r.answer.kind, "unsupported", `${ex.text}: answered`);
        continue;
      }
      if (r.to === "planning") continue;
      if (r.to === "conversation") {
        const read = r.read;
        if (read.kind === "goalStatus" || read.kind === "goalWhatIf") {
          assert.notEqual(goalAnswer(read, records()).kind, "unsupported", `${ex.text}: answered`);
          continue;
        }
        if (read.kind === "goalChange") {
          // The weekly study goal the plan examples just created: one goal, its target changed through Echo's review.
          const goals = resolveGoal(contextFor(records(), TODAY, { health: true }), read.goal);
          assert.equal(goals.length, 1, `${ex.text}: one goal`);
          const p = goals[0];
          const to = targetIn(p, read.value, read.unit);
          assert.equal(to, 40);
          const changes = [{ kind: "changeGoal" as const, goalId: p.goal.id, title: p.goal.title, field: "target" as const, from: p.goal.target ?? null, to: to!, label: `Change “${p.goal.title}” to ${to}` }];
          const proposed = await echo.propose({ ...request(plannedWords(changes), { account: ID, permissions: ALL_PERMISSIONS, requestId: `ex-${n++}` }), planned: plannedOperations(changes) }, snapshot());
          assert.ok(proposed.proposals.length === 1 && proposed.proposals[0].state === "valid", `${ex.text}: ${proposed.proposals.map((x) => [x.state, x.reasons])}`);
          const approval = echo.approve(proposed, [proposed.proposals[0].proposalId], AT);
          if ("refused" in approval) throw new Error(`${ex.text}: ${approval.refused}`);
          assert.equal((await echo.execute(proposed, approval, target(), { now: AT })).status, "applied");
          assert.equal(state().goals.find((g) => g.id === p.goal.id)?.target, 40, "the target, and nothing else");
          saved++;
          continue;
        }
        // A correction or an undo of the last save: a review, or the reason it can't be, never a guess.
        const save = echoSaves(state().profile.echo?.receipts, contextFor(records(), TODAY, { health: true }).records).find((s) => !s.undoOf && !s.undoneBy);
        assert.ok(save, `${ex.text}: there is a last save`);
        const ctxRecords = contextFor(records(), TODAY, { health: true }).records;
        if (read.kind === "undo") {
          const plan = undoPlan(save, ctxRecords);
          assert.ok(plan.changes.length > 0 || plan.refused, `${ex.text}: an undo or its reason`);
        } else if (read.kind === "correct" && !(read.correction.kind === "date" && read.correction.to === null)) {
          const fix = correctStudy(save, read.correction as Parameters<typeof correctStudy>[1], ctxRecords, TODAY, read.subjectId);
          assert.ok(fix.ok ? fix.changes.length > 0 : fix.explain.length > 0, `${ex.text}: a correction or its reason`);
        }
        continue;
      }
      const proposed = await echo.propose(request(ex.text, { account: ID, permissions: ALL_PERMISSIONS, requestId: `ex-${n++}` }), snapshot());
      assert.ok(proposed.proposals.length > 0, `${ex.text}: ${proposed.status} ${proposed.reasons}`);
      // Valid, or already recorded by an earlier example (the duplicate check doing its job).
      for (const p of proposed.proposals) assert.ok(p.state === "valid" || (p.state === "noop" && p.reasons.includes("already_recorded")), `${ex.text}: ${p.fieldId} ${p.state} ${p.reasons}`);
      const valid = proposed.proposals.filter((p) => p.state === "valid");
      if (!valid.length) continue;
      const approval = echo.approve(proposed, valid.map((p) => p.proposalId), AT);
      if ("refused" in approval) throw new Error(`${ex.text}: ${approval.refused}`);
      const report = await echo.execute(proposed, approval, target(), { now: AT });
      assert.equal(report.status, "applied", `${ex.text}: ${JSON.stringify(report.actions.map((a) => [a.action, a.state, a.reasons]))}`);
      saved++;
    }
  }
  assert.ok(saved >= 11, `saved ${saved} examples`);
});

test("on a lived-in account, every example is understood: saved as it is, one clear question, or an honest answer", async () => {
  const d = data();
  useChronicle.setState({ ...blankChronicleState(), ...structuredClone(d) });
  const names = exampleNames(d, TODAY);
  const echo = new EchoOrchestrator();
  for (const cat of discoverCatalogue(names)) {
    for (const ex of cat.examples) {
      const r = route(ex.text, d as unknown as AwarenessData);
      expectRoute(ex, r);
      if (r.to === "question") {
        assert.notEqual(r.answer.kind, "unsupported", ex.text);
        continue;
      }
      if (r.to === "conversation") {
        if (r.read.kind === "goalStatus" || r.read.kind === "goalWhatIf") assert.notEqual(goalAnswer(r.read, d as unknown as AwarenessData).kind, "unsupported", ex.text);
        continue;
      }
      if (r.to === "planning") continue;
      const proposed = await echo.propose(request(ex.text, { account: ID, permissions: ALL_PERMISSIONS }), snapshot());
      assert.notEqual(proposed.status, "refused", ex.text);
      for (const p of proposed.proposals) {
        const ok = p.state === "valid" || p.state === "noop" || ((p.state === "ambiguous" || p.state === "needs_info") && p.options.length > 0);
        assert.ok(ok, `${ex.text}: ${p.fieldId} ${p.state} ${p.reasons}`);
      }
    }
  }
});
