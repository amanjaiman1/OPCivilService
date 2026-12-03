import { test } from "node:test";
import assert from "node:assert/strict";
import { EchoOrchestrator } from "@/lib/echo/orchestrator";
import { PersonalAliasStore } from "@/lib/echo/personalization";
import { boundedDistance, ComparisonBudget } from "@/lib/echo/entities/match";
import { accountId } from "./echo/fixtures";
import { data, entity, only, propose } from "./echo/harness";

/* PROJECT ECHO — finding the records a clause names, in this account only. */

test("exact names and the words of a name", async () => {
  const full = entity(await propose("studied Polity & Governance for 2 hours"));
  assert.deepEqual([full.status, full.selected?.id, full.selected?.tier], ["resolved", "polity", "exact"]);
  const word = entity(await propose("studied geography for 2 hours"));
  assert.deepEqual([word.selected?.id, word.selected?.tier], ["geography", "exact"]);
  const part = entity(await propose("revised Gandhian Era"));
  assert.deepEqual([part.selected?.id, part.selected?.tier], ["modern-history-t4", "exact"]);
});

test("abbreviations and common short names", async () => {
  const cases: [string, string, string][] = [
    ["eco for 90 minutes", "subject", "economy"],
    ["geo for an hour", "subject", "geography"],
    ["studied env for 2 hours", "subject", "environment"],
    ["studied ethics for 2 hours", "subject", "ethics"],
    ["revised FR", "topic", "polity-t1"],
    ["completed DPSP", "topic", "polity-t2"],
    ["revised 1857", "topic", "modern-history-t1"],
  ];
  for (const [text, kind, id] of cases) {
    const e = entity(await propose(text));
    assert.equal(e.status, "resolved", text);
    assert.equal(e.selected?.kind, kind, text);
    assert.equal(e.selected?.id, id, text);
  }
});

test("Hindi and Hinglish names", async () => {
  for (const [text, id] of [
    ["rajvyavastha 2 ghante padhi", "polity"],
    ["itihas dedh ghanta padha", "modern-history"],
    ["bhugol teen ghante", "geography"],
    ["राजव्यवस्था दो घंटे पढ़ी", "polity"],
  ]) {
    const e = entity(await propose(text));
    assert.equal(e.selected?.id, id, text);
  }
  const fr = entity(await propose("maulik adhikar revise kiya"));
  assert.equal(fr.selected?.id, "polity-t1");
});

test("similar topics are ambiguous, never picked", async () => {
  // "Governance" is a topic of Polity and of Environment.
  const r = await propose("revised governance");
  const e = entity(r);
  assert.equal(e.status, "ambiguous");
  assert.deepEqual(e.candidates.map((c) => c.parentId).sort(), ["environment", "polity"]);
  const p = only(r);
  assert.equal(p.state, "ambiguous");
  assert.ok(p.reasons.includes("ambiguous_entity"));
  assert.equal(p.options.length, 2);
  // Naming the subject settles it.
  const narrowed = entity(await propose("revised governance in polity"));
  assert.deepEqual([narrowed.status, narrowed.selected?.id], ["resolved", "polity-t8"]);
});

test("similar goals are ambiguous", async () => {
  const d = structuredClone(data());
  d.goals.push({ id: "g-answers-review", title: "Answer writing review", horizon: "Weekly", metric: "manual", target: 10, unit: "answers", status: "Active", createdOn: "2026-11-01" });
  const r = await propose("logged 5 more answers for my answer writing goal", { data: d });
  const e = entity(r);
  assert.equal(e.status, "ambiguous");
  assert.deepEqual(e.candidates.map((c) => c.id).sort(), ["g-answers", "g-answers-review"]);
  assert.equal(only(r).state, "ambiguous");
});

test("unknown names are reported, not matched to something close", async () => {
  const r = await propose("studied quantum physics for 2 hours");
  const p = only(r);
  assert.equal(p.state, "needs_info");
  assert.ok(p.reasons.includes("unknown_entity"));
  assert.equal(entity(r).selected, null);
  const book = only(await propose("I'm on page 300 of Laxmi"));
  assert.ok(book.reasons.includes("unknown_entity"));
});

test("a near spelling is offered for confirmation, never applied by itself", async () => {
  const r = await propose("studied polty for 2 hours");
  const e = entity(r);
  assert.equal(e.status, "needs_confirmation");
  assert.equal(e.candidates[0].id, "polity");
  assert.equal(e.candidates[0].tier, "fuzzy");
  const p = only(r);
  assert.equal(p.state, "ambiguous");
  assert.ok(p.reasons.includes("fuzzy_match_needs_confirmation"));
  assert.equal(p.params, null);
  // Confirming it is a clarification on the same request.
  const yes = await propose("studied polty for 2 hours", { requestId: r.requestId, clarifications: [{ changeKey: p.changeKey, choice: { kind: "entity", role: "subject", id: "polity" } }] });
  assert.equal(only(yes).state, "valid");
});

test("references that depend on context: an earlier clause, the day's only subject, 'it'", async () => {
  // "another hour" names no subject: the earlier clause's.
  const chain = await propose("Studied Economy for 2 hours, then another hour");
  assert.equal(chain.proposals.length, 2);
  assert.equal(entity(chain, 1).selected?.id, "economy");
  assert.equal(entity(chain, 1).selected?.tier, "context");
  // Today holds only Modern History.
  const onDay = entity(await propose("I studied another two hours."));
  assert.deepEqual([onDay.selected?.id, onDay.selected?.evidence[0]], ["modern-history", "context:only_subject_on_day"]);
  // Two days ago holds Economy twice: still one subject.
  const twoRows = entity(await propose("day before yesterday I studied another hour"));
  assert.equal(twoRows.selected?.id, "economy");
  // "revised it" after naming a topic.
  const it = await propose("Studied Fundamental Rights for 2 hours and revised it");
  assert.equal(entity(it, 1).selected?.id, "polity-t1");
  // Nothing to go on: ask.
  const none = only(await propose("I studied for two hours on 2026-11-10"));
  assert.ok(none.reasons.includes("missing_subject"));
});

test("a topic implies its subject, with a warning", async () => {
  const p = only(await propose("Two hours of Fundamental Rights"));
  assert.equal(p.state, "valid");
  assert.equal(p.params?.action === "journal.day.apply" && p.params.studyMinutes?.subjectId, "polity");
  assert.ok(p.warnings.includes("subject_from_topic"));
});

test("personal aliases belong to one account and need confirming", async () => {
  const aliases = new PersonalAliasStore();
  const echo = new EchoOrchestrator({ personal: aliases });
  const a = accountId("medium-a");
  const b = accountId("medium-b");
  const suggestion = aliases.suggest(a, "Laxmi", "book", "book-0");
  assert.ok(typeof suggestion === "object");
  // Suggested but not confirmed: not used.
  const before = only(await propose("read 20 pages of Laxmi", { echo, account: a }));
  assert.ok(before.reasons.includes("unknown_entity"));
  aliases.confirm(a, suggestion.suggestionId, "2026-11-25T10:00:00Z");
  const mine = only(await propose("read 20 pages of Laxmi", { echo, account: a }));
  assert.equal(mine.state, "valid");
  assert.equal(mine.evidence.entities[0].tier, "personal_alias");
  // Another account saying the same word gets nothing from it.
  const theirs = only(await propose("read 20 pages of Laxmi", { echo, account: b }));
  assert.ok(theirs.reasons.includes("unknown_entity"));
  assert.equal(aliases.list(b).length, 0);
  // Exported and deleted on request.
  assert.deepEqual(aliases.export(a).aliases.map((x) => x.phrase), ["laxmi"]);
  assert.equal(aliases.confirm(b, suggestion.suggestionId, "x"), "unknown_suggestion");
  assert.equal(aliases.deleteAll(a), 1);
  assert.ok(only(await propose("read 20 pages of Laxmi", { echo, account: a })).reasons.includes("unknown_entity"));
});

test("the same request, the same matches: ranking is deterministic", async () => {
  const one = await propose("revised governance", { requestId: "same" });
  const two = await propose("revised governance", { requestId: "same" });
  assert.deepEqual(one, two);
});

test("bounded edit distance stops early and the comparison budget is enforced", () => {
  assert.equal(boundedDistance("polity", "polty", 1), 1);
  assert.equal(boundedDistance("polity", "pltoiy", 1), 2);
  assert.equal(boundedDistance("abcd", "abdc", 1), 1);
  const budget = new ComparisonBudget(2);
  assert.equal(budget.take(), true);
  assert.equal(budget.take(), true);
  assert.equal(budget.take(), false);
  assert.equal(budget.exhausted, true);
});
