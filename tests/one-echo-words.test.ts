import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { MemoryStorage } from "./memory-storage";
import { setActiveAccount, setStorageBackend } from "@/lib/account/scope";
import { blankChronicleState, useChronicle } from "@/lib/store";
import { CONTEXT_TTL_MS, contextIsLive, readConversation, resolveGoal, targetIn, type ConversationAbout, type ConversationContext } from "@/lib/continuity/conversation";
import { readPlanningWords } from "@/lib/continuity/plan-words";
import { correctStudy, echoSaves } from "@/lib/continuity/saves";
import type { PlanChange } from "@/lib/continuity/planner";
import { resolveFollowUp, type ConversationTurn } from "@/lib/echo/conversation/followup";
import { matchSubject } from "@/lib/intent/subjects";
import { EchoOrchestrator } from "@/lib/echo/orchestrator";
import type { SyntheticTarget } from "@/lib/echo/agents/distribution-agent";
import type { EchoResult } from "@/lib/echo/types";
import { answerQuestion, contextFor, goalChoiceAnswer, goalScenarioAnswer, goalStatusAnswer, noGoalAnswer, type AwarenessData } from "@/lib/nexus/awareness";
import { plannedOperations, plannedWords } from "@/components/echo/plan-bridge";
import type { ChronicleData, Goal } from "@/lib/types";
import { accountId, ALL_PERMISSIONS, phase03Data, request, snapshotOf, TODAY, YESTERDAY } from "./echo/fixtures";

/* ════════════════════════════════════════════════════════════════
   PROJECT ONE ECHO — one conversation (O01–O11)
   What the conversation remembers (ids and the inputs of a what-if,
   for one account, session, day and permission, ten minutes), how a
   request is read against it, and the answers that explain: a goal's
   state, which goal was meant, a what-if that stays one, why a figure
   went down, why a habit isn't done. A read-only question stays
   read-only, a hypothetical stays hypothetical, a change is a review.
   Fixture: Wednesday 25 November 2026 (week from Monday 23).
   ════════════════════════════════════════════════════════════════ */

const ID = accountId("one-echo-words");
const AT = "2026-11-25T18:31:00+05:30";
const NOW = Date.parse(AT);
const PLANNING = { availability: {}, estimates: {} };
const state = () => useChronicle.getState();
const records = () => state() as unknown as AwarenessData;
const snapshot = () => snapshotOf(state() as unknown as ChronicleData, ID);
const target = (): SyntheticTarget => ({ kind: "synthetic", accountId: ID, store: useChronicle, generation: () => 1 });
const subjects = () => state().subjects.map((s) => ({ id: s.id, name: s.name }));
const ctxOf = (today = TODAY, health = false) => contextFor(records(), today, { health });
const about = (a: ConversationAbout, over: Partial<ConversationContext> = {}): ConversationContext => ({ accountId: ID, generation: 1, day: TODAY, at: NOW, health: false, about: a, ...over });
const SAVED = about({ kind: "saved", batch: "eb_0123456789abcdef012345" });
/** A second goal measured in hours, so "my goal" alone can mean two. */
const POLITY_MONTHLY: Goal = { id: "g-polity-month", title: "Monthly Polity target", horizon: "Monthly", metric: "studyHours", target: 60, linkedSubjectId: "polity", status: "Active", createdOn: "2026-11-01" } as Goal;

beforeEach(() => {
  setStorageBackend(new MemoryStorage() as unknown as Storage);
  setActiveAccount(null);
  useChronicle.setState({ ...blankChronicleState(), ...structuredClone(phase03Data()) });
});

let n = 0;
async function confirm(echo: EchoOrchestrator, r: EchoResult) {
  const ids = r.proposals.filter((p) => p.state === "valid").map((p) => p.proposalId);
  const a = echo.approve(r, ids, AT);
  if ("refused" in a) throw new Error(a.refused);
  return echo.execute(r, a, target(), { now: AT });
}
const say = async (echo: EchoOrchestrator, text: string) => confirm(echo, await echo.propose(request(text, { account: ID, permissions: ALL_PERMISSIONS, requestId: `w-${++n}` }), snapshot()));
const propose = (echo: EchoOrchestrator, changes: PlanChange[]) => echo.propose({ ...request(plannedWords(changes), { account: ID, permissions: ALL_PERMISSIONS, requestId: `p-${++n}` }), planned: plannedOperations(changes) }, snapshot());

test("O01 a question stays a question, a what-if stays a what-if, and a change is a review", () => {
  // Read-only: not the conversation's, answered from the records.
  assert.equal(readConversation("How much Polity have I completed?", TODAY, subjects(), null), null);
  const answer = answerQuestion("How much Polity have I completed?", records(), TODAY, { health: false });
  assert.ok(answer && answer.kind !== "unsupported", answer?.kind);
  // Hypothetical: a what-if of the goal's target, never the goal.
  const whatIf = readConversation("What if I increase my target to 40 hours?", TODAY, subjects(), null);
  assert.deepEqual(whatIf && whatIf.kind === "goalWhatIf" && [whatIf.value, whatIf.unit, "kind" in whatIf.goal && whatIf.goal.kind], [40, "hours", "time"]);
  // A modification: the goal is found by its period and what it counts, and the target is a review (never study logged).
  const change = readConversation("Change my weekly goal to 40 hours", TODAY, subjects(), null);
  assert.ok(change && change.kind === "goalChange" && "horizon" in change.goal);
  assert.deepEqual([change.value, change.unit, change.goal.horizon, change.goal.kind], [40, "hours", "Weekly", "time"]);
  assert.deepEqual(resolveGoal(ctxOf(), change.goal).map((p) => p.goal.id), ["g-hours"]);
  // "Use that plan" is about what's on screen: nothing on screen, nothing to use.
  assert.equal(readConversation("Use that plan", TODAY, subjects(), null), null);
  assert.equal(readConversation("Use that plan", TODAY, subjects(), about({ kind: "plan", ask: { purpose: "today" } }))?.kind, "useProposal");
  assert.equal(readConversation("Use that", TODAY, subjects(), SAVED), null, "a save isn't a proposal to use");
});

test("O02 the goal, its target changed, a what-if, and “Actually, use five” changes the what-if, not the goal", () => {
  const before = structuredClone(state().goals);
  const status = readConversation("How is my weekly study goal going?", TODAY, subjects(), null);
  assert.ok(status && status.kind === "goalStatus");
  const [goal] = resolveGoal(ctxOf(), status.goal);
  assert.equal(goal.goal.id, "g-hours");
  // "Make it 40 hours", about the goal on screen.
  const make = readConversation("Make it 45 hours.", TODAY, subjects(), about({ kind: "goal", goalId: "g-hours" }));
  assert.deepEqual(make && make.kind === "goalChange" && [make.goal, make.value, make.unit], [{ id: "g-hours" }, 45, "hours"]);
  assert.equal(targetIn(goal, 45, "hours"), 45);
  assert.equal(targetIn(goal, 90, "minutes"), 1.5);
  // "What if I only study four hours daily?": a what-if (Foresight's), read only.
  assert.equal(readConversation("What if I only study four hours daily?", TODAY, subjects(), about({ kind: "goal", goalId: "g-hours" })), null);
  const plan = readPlanningWords("What if I only study four hours daily?", TODAY, subjects());
  assert.deepEqual(plan && plan.kind === "foresight" && [plan.question, plan.params], ["whatIf", { perDayMinutes: 240, uniform: true }]);
  // "Actually, use five": the what-if again, with five hours a day.
  const five = readConversation("Actually, use five.", TODAY, subjects(), about({ kind: "scenario", ask: { goalId: "g-hours" }, params: { perDayMinutes: 240, uniform: true }, last: "perDay" }));
  assert.ok(five && five.kind === "scenario");
  assert.deepEqual([five.ask, five.params, five.last], [{ goalId: "g-hours" }, { perDayMinutes: 300, uniform: true }, "perDay"]);
  const answer = goalScenarioAnswer(ctxOf(), "g-hours", five.params, PLANNING, five.understood);
  assert.ok(answer && answer.kind === "scenario");
  assert.match(answer.headline, /^If you study 5 h on each day/);
  assert.match(answer.note ?? "", /A what-if: worked out from your records and the inputs said, not saved and not a plan\./);
  // A target what-if, followed up: "try 45" is the target again.
  const t = readConversation("Try 45", TODAY, subjects(), about({ kind: "scenario", ask: { goalId: "g-hours" }, params: { target: 50 }, last: "target" }));
  assert.deepEqual(t && t.kind === "scenario" && t.params, { target: 45 });
  assert.deepEqual(state().goals, before, "no goal changed by any of it");
});

test("O03 the conversation ends with another account, another session, a new day, a permission changed, or ten minutes", () => {
  const c = about({ kind: "goal", goalId: "g-hours" });
  const scope = { accountId: ID, generation: 1, day: TODAY, health: false };
  assert.equal(contextIsLive(c, scope, NOW + 60_000), true);
  assert.equal(contextIsLive(c, { ...scope, accountId: accountId("someone-else") }, NOW), false, "account switched");
  assert.equal(contextIsLive(c, { ...scope, accountId: null }, NOW), false, "signed out");
  assert.equal(contextIsLive(c, { ...scope, generation: 2 }, NOW), false, "a new session or source of records");
  assert.equal(contextIsLive(c, { ...scope, day: "2026-11-26" }, NOW), false, "the date rolled over");
  assert.equal(contextIsLive(c, { ...scope, health: true }, NOW), false, "a permission changed");
  assert.equal(contextIsLive(c, scope, NOW + CONTEXT_TTL_MS + 1), false, "ten minutes passed");
  assert.equal(contextIsLive(c, scope, NOW - 1), false, "a clock that went back");
  assert.equal(contextIsLive(null, scope, NOW), false);
  // With nothing to refer to, a short follow-up isn't the conversation's: Echo asks rather than guess.
  for (const words of ["Make it 40 hours", "Actually, use five", "Undo that", "That was History, not Polity", "Use that plan"]) assert.equal(readConversation(words, TODAY, subjects(), null), null, words);
});

test("O04 “Which goal did you mean?”: two goals fit, the choice carries the request on; one named fits; none is said", () => {
  useChronicle.setState({ goals: [...state().goals, POLITY_MONTHLY] });
  const read = readConversation("Change my goal to 50 hours", TODAY, subjects(), null);
  assert.ok(read && read.kind === "goalChange");
  const goals = resolveGoal(ctxOf(), read.goal);
  assert.deepEqual(goals.map((p) => p.goal.id).sort(), ["g-hours", "g-polity-month"], "the hours goals, not pages or answers");
  const choice = goalChoiceAnswer(read, goals);
  assert.equal(choice.headline, "Which goal did you mean?");
  assert.deepEqual(choice.actions.map((a) => a.label).sort(), ["Monthly Polity target · monthly", "Prelims study hours · weekly"]);
  const picked = choice.actions.find((a) => a.label.startsWith("Monthly"))!;
  assert.ok(picked.kind === "resolve" && picked.resolve?.kind === "goalChange");
  assert.deepEqual(resolveGoal(ctxOf(), (picked.resolve as typeof read).goal).map((p) => p.goal.id), ["g-polity-month"], "the choice carries the goal's id");
  // Named by period, or by subject: one.
  const weekly = readConversation("How is my weekly study goal going?", TODAY, subjects(), null);
  assert.ok(weekly && weekly.kind === "goalStatus");
  assert.deepEqual(resolveGoal(ctxOf(), weekly.goal).map((p) => p.goal.id), ["g-hours"]);
  const polity = readConversation("How is my monthly Polity goal going?", TODAY, subjects(), null);
  assert.ok(polity && polity.kind === "goalStatus");
  assert.deepEqual(resolveGoal(ctxOf(), polity.goal).map((p) => p.goal.id), ["g-polity-month"]);
  // None fits: said, and nothing guessed.
  const quarterly = readConversation("How is my quarterly goal going?", TODAY, subjects(), null);
  assert.ok(quarterly && quarterly.kind === "goalStatus");
  assert.equal(resolveGoal(ctxOf(), quarterly.goal).length, 0);
  assert.deepEqual([noGoalAnswer(quarterly).kind, noGoalAnswer(quarterly).headline], ["clarify", "No active goal with a target fits that."]);
});

test("O05 before Confirm, a correction changes the words under review (pending: Path A), never a record", () => {
  const turn: ConversationTurn = { accountId: ID, generation: 1, at: NOW, text: "Today I studied Polity for 90 minutes", saved: false, focus: { study: { subjectName: "Polity & Governance", subjectId: "polity", date: TODAY, mention: "Polity" } } };
  const list = subjects().map((x) => ({ ...x, match: (w: string) => matchSubject(w, [x])?.kind === "one" }));
  assert.deepEqual(resolveFollowUp("Actually, it was History", turn, TODAY, list), { kind: "rewrite", text: "Today I studied Modern History for 90 minutes", explain: "The same entry, for Modern History instead of Polity & Governance. Nothing was saved yet." });
  assert.deepEqual(resolveFollowUp("I meant 40 minutes", turn, TODAY, list), { kind: "rewrite", text: "Today I studied Polity for 40 minutes", explain: "The same as before, with 40 minutes. Nothing was saved yet." });
  // Once saved, the subject swap isn't the follow-up's: it's a correction of the save (Path B, O06).
  assert.equal(resolveFollowUp("Actually, it was History", { ...turn, saved: true }, TODAY, list).kind, "none");
});

test("O06 after a save, a correction names it: the subject, the time, the day, a Focus repeat, or undo; a new record stays a record", () => {
  const read = (words: string, c: ConversationContext | null = SAVED) => readConversation(words, TODAY, subjects(), c);
  assert.deepEqual(read("That was History, not Polity."), { kind: "correct", which: "context", correction: { kind: "subject", toSubjectId: "modern-history" }, subjectId: "polity", understood: "That was Modern History, not Polity & Governance" });
  assert.deepEqual(read("I meant 40 minutes."), { kind: "correct", which: "context", correction: { kind: "minutes", minutes: 40 }, understood: "It was 40 minutes" });
  assert.deepEqual(read("It was yesterday."), { kind: "correct", which: "context", correction: { kind: "date", to: YESTERDAY }, understood: "It was yesterday" });
  assert.deepEqual(read("It was on Monday"), { kind: "correct", which: "context", correction: { kind: "date", to: "2026-11-23" }, understood: "It was on Mon 23 Nov" });
  assert.deepEqual(read("I recorded the wrong date."), { kind: "correct", which: "context", correction: { kind: "date", to: null }, understood: "The date of what you just saved was wrong" });
  assert.deepEqual(read("I already logged this session in Focus."), { kind: "correct", which: "context", correction: { kind: "focusDuplicate" }, understood: "The study you just saved was already credited by Focus" });
  assert.deepEqual(read("Undo that"), { kind: "undo", which: "context", understood: "Undo what you just saved" });
  assert.equal(read("Actually I studied History for an hour too"), null, "more study is a record of its own");
  // Without a save on screen, only words that name the last save are a correction.
  assert.equal(read("Undo that", null), null);
  assert.deepEqual(read("Undo my last save", null), { kind: "undo", which: "last", understood: "Undo your last save" });
  assert.equal(read("My last entry should have been 40 minutes", null)?.kind, "correct");
});

test("O07 a goal's state, and a what-if target that differs from it or is it, all from the Goals Engine", () => {
  const ctx = ctxOf();
  const [p] = resolveGoal(ctx, { id: "g-hours" });
  const status = goalStatusAnswer(ctx, p, PLANNING);
  assert.equal(status.kind, "goal");
  assert.deepEqual(status.items.map((i) => i.label).slice(0, 2), ["Recorded", "Target"]);
  assert.equal(status.items.find((i) => i.label === "Target")?.detail, "40 h");
  assert.deepEqual(status.sources, [{ label: "Short Term Goals", href: "/goals?goal=g-hours" }]);
  assert.deepEqual(status.actions.map((a) => a.kind), ["foresight", "plan"]);
  const higher = goalScenarioAnswer(ctx, "g-hours", { target: 50 }, PLANNING, "What a target of 50 hours would mean");
  assert.ok(higher && higher.kind === "scenario");
  assert.match(higher.headline, /^If the target were 50 h: /);
  const same = goalScenarioAnswer(ctx, "g-hours", { target: 40 }, PLANNING, "What a target of 40 hours would mean");
  assert.ok(same && same.headline.startsWith("40 h is already the target of “Prelims study hours”."), same?.headline);
  assert.equal(state().goals.find((g) => g.id === "g-hours")?.target, 40, "a what-if never changes the goal");
});

test("O08 why a goal's figure went down: a new period, a change made through Echo, or said not to be known", async () => {
  const ask = (today = TODAY) => answerQuestion("Why did my goal progress decrease?", records(), today, { health: false });
  const unknown = ask();
  assert.equal(unknown?.kind, "explain");
  assert.equal(unknown?.headline, "Echo can't tell from your records why it went down.");
  assert.match(unknown?.note ?? "", /Echo keeps no earlier figures/);
  // On the first day of the week, the weekly goal counts afresh.
  const monday = ask("2026-11-23");
  assert.match(monday?.headline ?? "", /^“Prelims study hours” counts from 23 Nov 2026: a new week started/);
  // A correction through Echo that took time out: named, with its values.
  const echo = new EchoOrchestrator();
  await say(echo, "Today I studied Polity for 2 hours");
  const save = echoSaves(state().profile.echo?.receipts, ctxOf().records)[0];
  const fix = correctStudy(save, { kind: "minutes", minutes: 40 }, ctxOf().records, TODAY);
  assert.ok(fix.ok);
  assert.equal((await confirm(echo, await propose(echo, fix.changes))).status, "applied");
  const after = ask();
  assert.match(after?.headline ?? "", /went from .* to .*, through Echo\.$/, after?.headline);
  assert.deepEqual(after?.actions.map((a) => a.kind), ["history"]);
});

test("O09 why a habit isn't done: what it counts today; ticked by hand; a health habit only with the permission", () => {
  const ask = (words: string, health: boolean) => answerQuestion(words, records(), TODAY, { health });
  const any = ask("Why hasn't my habit completed?", false);
  assert.equal(any?.kind, "explain");
  assert.match(any?.headline ?? "", /^“Daily study” \(8 h of study\): [\d.]+ of 8 recorded today\.$/);
  assert.ok(any?.items.some((i) => /is ticked off by you, and isn't ticked today\./.test(i.detail ?? "")), "a manual habit is said to be ticked by hand");
  assert.ok(!JSON.stringify(any).includes("Meditate"), "a health habit isn't read without the permission");
  const withheld = ask("Why hasn't my meditate habit completed?", false);
  assert.equal(withheld?.headline, "“Meditate 10 min” counts a reading from My Health, which Echo reads only with your permission to read health readings.");
  const allowed = ask("Why hasn't my meditate habit completed?", true);
  assert.match(allowed?.headline ?? "", /^“Meditate 10 min” \(10 min of meditation\)/);
});

test("O10 “Change my weekly goal to 40 hours” is a review of the target alone, refused if the goal changed after it", async () => {
  const echo = new EchoOrchestrator();
  const read = readConversation("Change my weekly goal to 45 hours", TODAY, subjects(), null);
  assert.ok(read && read.kind === "goalChange");
  const [p] = resolveGoal(ctxOf(), read.goal);
  const change: PlanChange = { kind: "changeGoal", goalId: p.goal.id, title: p.goal.title, field: "target", from: p.goal.target ?? null, to: targetIn(p, read.value, read.unit)!, label: `Change “${p.goal.title}” from 40 to 45 hours` };
  const r = await propose(echo, [change]);
  assert.deepEqual(r.proposals.map((x) => [x.action, x.state]), [["goal.update", "valid"]]);
  assert.equal(state().goals.find((g) => g.id === "g-hours")?.target, 40, "nothing changes before Confirm");
  // The goal changes elsewhere before Confirm: the review is stale, and Confirm refuses it.
  useChronicle.setState({ goals: state().goals.map((g) => (g.id === "g-hours" ? { ...g, target: 42 } : g)) });
  const stale = await confirm(echo, r);
  assert.ok(stale.actions.every((a) => a.state === "refused" && a.reasons.includes("stale_precondition")), JSON.stringify(stale.actions.map((a) => [a.state, a.reasons])));
  assert.equal(state().goals.find((g) => g.id === "g-hours")?.target, 42);
  // Proposed again on the newer goal, the old change is out of date.
  const again = await propose(echo, [change]);
  assert.ok(again.proposals.every((x) => x.state === "invalid" && x.reasons.includes("changed_since_plan")));
  // Made from the goal as it is now: saved, the target and nothing else.
  const fresh = await propose(echo, [{ ...change, from: 42 }]);
  assert.equal((await confirm(echo, fresh)).status, "applied");
  const g = state().goals.find((x) => x.id === "g-hours")!;
  assert.deepEqual([g.target, g.horizon, g.metric, g.title], [45, "Weekly", "studyHours", "Prelims study hours"]);
});

test("O11 the conversation keeps ids and a what-if's inputs, never words or records", () => {
  const reads = [
    readConversation("Make it 40 hours", TODAY, subjects(), about({ kind: "goal", goalId: "g-hours" })),
    readConversation("Actually, use five", TODAY, subjects(), about({ kind: "scenario", ask: { goalId: "g-hours" }, params: { perDayMinutes: 240 }, last: "perDay" })),
    readConversation("That was History, not Polity", TODAY, subjects(), SAVED),
  ];
  for (const r of reads) {
    assert.ok(r);
    const kept = JSON.stringify(r);
    assert.ok(!/studied|Polity for|History, not/i.test(kept.replace(/"understood":"[^"]*"/, "")), `${kept}: no words kept but the sentence Echo shows`);
  }
  const context = about({ kind: "scenario", ask: { goalId: "g-hours" }, params: { perDayMinutes: 300, uniform: true }, last: "perDay" });
  assert.deepEqual(Object.keys(context).sort(), ["about", "accountId", "at", "day", "generation", "health"]);
});
