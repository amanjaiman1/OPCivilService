import { test } from "node:test";
import assert from "node:assert/strict";
import { segment } from "@/lib/echo/language/segment";
import { findCaptures } from "@/lib/echo/language/capture";
import { tokenize } from "@/lib/echo/language/tokens";
import { matchWords } from "@/lib/echo/language/patterns";
import { sameStem } from "@/lib/echo/entities/resolve";
import { EchoOrchestrator } from "@/lib/echo/orchestrator";
import { snapshotFromStore } from "@/lib/echo/context";
import type { ChronicleData } from "@/lib/types";
import type { EchoResult } from "@/lib/echo/types";
import { accountId, ALL_PERMISSIONS, phase03Data, request, ZONE } from "./echo/fixtures";

/* ════════════════════════════════════════════════════════════════
   PROJECT ECHO — Phase 03 interpretation
   What a command or a dictation is read as: captures keep words as
   said, commands name records in their own parts, near names are never
   taken for each other, form defaults are offered and never applied
   unasked, and dates in commands mean what they say about the future.
   ════════════════════════════════════════════════════════════════ */

const ID = accountId("phase03-interp");
const DATA = phase03Data();
const echo = new EchoOrchestrator();
const propose = (text: string, opts: Parameters<typeof request>[1] = {}, data: ChronicleData = DATA): Promise<EchoResult> =>
  echo.propose(request(text, { account: ID, permissions: ALL_PERMISSIONS, ...opts }), snapshotFromStore(data as never, ID));
const REF = { now: "2026-11-25T18:30:00+05:30", timeZone: ZONE };
const one = (r: EchoResult) => {
  assert.equal(r.proposals.length, 1, r.proposals.map((p) => `${p.changeKey}:${p.fieldId}:${p.state}`).join(" "));
  return r.proposals[0];
};

test("a capture keeps the person's words as said, and nothing inside it is read as a record", () => {
  const text = "Record my biggest achievement as completing Modern History";
  const [cap] = findCaptures(tokenize(text), text);
  assert.deepEqual([cap.kind, cap.text], ["journal.wins", "completing Modern History"]);
  const input = segment("I learned that I need to revise concepts immediately after completing them", { reference: REF, protectedNames: [], maxClauses: 12 });
  assert.equal(input.clauses.length, 1);
  assert.deepEqual([input.clauses[0].capture?.kind, input.clauses[0].quantities.length, input.clauses[0].anchors.map((a) => a.kind)], ["journal.lessons", 0, ["capture"]]);
});

test("a capture's body stops where a new record plainly starts", () => {
  const input = segment("My biggest win was finishing Polity revision, and I drank two litres of water", { reference: REF, protectedNames: [], maxClauses: 12 });
  assert.deepEqual(input.clauses.map((c) => c.capture?.text ?? c.text), ["finishing Polity revision", "I drank two litres of water"]);
});

test("a recogniser's trailing comma or a hanging 'and' after dictated words is not part of them, and doesn't refuse the request", async () => {
  // Found by the lab's browser run: Whisper ended the spoken demo with a comma, and the whole request was refused (interpretation_invalid).
  for (const text of ["I also read 30 more pages of Spectrum, record my biggest achievement as completing modern history,", "Record my biggest achievement as completing modern history and"]) {
    const r = await propose(text);
    assert.notEqual(r.status, "refused", `${text}: ${r.reasons.join(",")}`);
    const wins = r.proposals.find((p) => p.fieldId === "journal.wins");
    assert.equal(wins?.state, "valid", text);
    assert.deepEqual(wins?.proposed, { kind: "list", items: ["completing modern history"] }, text);
    const clause = segment(text, { reference: REF, protectedNames: [], maxClauses: 12 }).clauses.at(-1)!;
    assert.ok(clause.capture && clause.capture.span[1] <= clause.span[1] && text.slice(...clause.capture.span) === "completing modern history", JSON.stringify(clause.capture));
  }
  // Diary writing keeps its own punctuation to the end.
  const diary = segment("Dear diary, today was long,", { reference: REF, protectedNames: [], maxClauses: 12 }).clauses[0];
  assert.equal(diary.text, "Dear diary, today was long,");
});

test("cues that describe a record made earlier are read only after the command that made it", () => {
  const text = "I thought that Polity was easy";
  assert.deepEqual(findCaptures(tokenize(text), text).map((c) => c.kind), [], "no mistake was made earlier, so this isn't its answer");
});

test("command patterns return their parts as token ranges of the clause", () => {
  const m = matchWords(tokenize("set my confidence in judicial review to 80 percent"), /^set (?:my )?confidence in (?<x>.+?) to (?<value>.+)$/);
  assert.ok(m);
  assert.deepEqual(m!.words, { x: "judicial review", value: "80 percent" });
  assert.deepEqual(m!.groups.x, [4, 6]);
});

test("two commands joined by 'and' are two clauses; names joined by 'and' are not", async () => {
  const two = await propose("Mark Federalism as learning and add Inflation to my revision queue");
  assert.deepEqual(two.proposals.map((p) => p.action), ["topic.progress.set", "revision.item.add"]);
  const link = await propose("Create a prerequisite relationship between Fundamental Rights and Judicial Review");
  assert.deepEqual(link.proposals.map((p) => [p.action, p.state]), [["graph.link.create", "valid"]]);
});

test("a near name is never taken for another: Judicial Review is not Judiciary", async () => {
  const r = await propose("Mark Judicial Review as revised");
  const p = one(r);
  assert.equal(p.evidence.entities[0].id, "polity-judicial-review");
  // A topic the account doesn't have comes back unknown, never matched to the nearest.
  const unknown = await propose("Mark Judicial Activism as revised");
  assert.notEqual(unknown.proposals[0]?.state, "valid");
  assert.ok(!unknown.proposals.some((x) => x.evidence.entities.some((e) => e.id === "polity-t4")));
});

test("word forms name habits and goals, but only true forms", () => {
  assert.equal(sameStem("meditation", "meditate"), true);
  assert.equal(sameStem("walking", "walk"), true);
  assert.equal(sameStem("media", "meditation"), false);
  assert.equal(sameStem("governance", "government"), false);
  // "judicial" and "judiciary" are forms of one root; that's why topics are never matched by word forms.
  assert.equal(sameStem("judicial", "judiciary"), true);
});

test("the second milestone of a goal is that goal's second milestone", async () => {
  const p = one(await propose("Completed the second milestone of my answer writing goal"));
  assert.deepEqual([p.action, p.params && "milestoneId" in p.params ? p.params.milestoneId : null], ["goal.milestone.complete", "ms-50"]);
  const none = await propose("Completed the fifth milestone of my answer writing goal");
  assert.notEqual(none.proposals[0]?.state, "valid");
});

test("form defaults are offered as choices, never applied unasked", async () => {
  const book = one(await propose("Add a book titled Indian Art and Culture by Nitin Singhania"));
  assert.deepEqual([book.state, book.reasons], ["needs_info", ["missing_pages"]]);
  assert.match(book.options[0].label, /300 pages \(the Library form's default\)/);
  const ca = one(await propose("Add a current affairs note titled Monsoon Session Bills"));
  assert.deepEqual([ca.state, ca.reasons, ca.options.length], ["needs_info", ["missing_category"], 10]);
  const mistake = one(await propose("Record a mistake in Economy about repo rate"));
  assert.deepEqual([mistake.state, mistake.reasons], ["needs_info", ["missing_category"]]);
  const subject = one(await propose("Add a new subject called Public Administration"));
  assert.deepEqual([subject.state, subject.reasons], ["needs_info", ["missing_paper"]]);
  const goal = one(await propose("Create a goal to finish NCERT Geography"));
  assert.equal(goal.state, "needs_info");
  assert.ok(goal.reasons.includes("missing_metric"));
  const mock = one(await propose("I scored 120 in my Prelims GS mock called Forum Test 4"));
  assert.deepEqual([mock.state, mock.reasons], ["needs_info", ["missing_max_marks"]]);
  assert.match(mock.options[0].label, /200 \(the mock form's default\)/);
});

test("a mock's paper is never guessed: Prelims alone is GS or CSAT", async () => {
  const p = one(await propose("I scored 110 out of 200 in my prelims mock called Vision Test 14"));
  assert.deepEqual([p.state, p.reasons], ["ambiguous", ["ambiguous_mock_type"]]);
  assert.deepEqual(p.options.map((o) => o.label), ["Prelims GS", "Prelims CSAT"]);
});

test("mock figures are checked under the paper's marking", async () => {
  // 65 right and 30 wrong is 110 with the exact third (2/3 a wrong answer): consistent.
  const fine = await propose("I scored 110 out of 200 in my Prelims GS mock called Test A. My mock had sixty-five correct answers and thirty incorrect answers.");
  assert.equal(fine.proposals[0].state, "valid");
  assert.deepEqual(fine.unresolved.map((u) => u.reason), ["mock_counts_need_section"], "the counts were said, and couldn't be kept: listed");
  // 50 right and 30 wrong can't be 110.
  const off = await propose("I scored 110 out of 200 in my Prelims GS mock called Test B. My mock had fifty correct answers and thirty incorrect answers.");
  assert.deepEqual([off.proposals[0].state, off.proposals[0].reasons.includes("score_contradicts_marking")], ["conflicting", true]);
});

test("a word about a record made earlier goes into it; with no such record it is left unrecorded with the reason", async () => {
  const r = await propose("Add a current affairs note titled Quad Summit 2026. Put it under international relations and tag it Indo-Pacific.");
  const p = one(r);
  assert.equal(r.clauses[1].changes[0], p.changeKey, "the second sentence points at the note");
  // "Put it under …" and "tag it …" are two commands, each folded into the note.
  assert.deepEqual(r.notices.map((n) => n.code), ["folded_into_earlier_record", "folded_into_earlier_record"]);
  const note = p.params?.action === "currentAffair.create" ? p.params.item : null;
  assert.deepEqual([note?.category, note?.tags], ["International", ["Indo-Pacific"]]);
  const alone = await propose("Put it under international relations.");
  assert.deepEqual([alone.proposals.length, alone.unresolved.map((u) => u.reason)], [0, ["no_record_to_attach_to"]]);
});

test("a record that already exists is not made twice; one that sounds like it is asked about", async () => {
  const same = one(await propose("Add a book titled India's Struggle for Independence with 600 pages"));
  assert.deepEqual([same.state, same.reasons], ["noop", ["already_exists"]]);
  const close = one(await propose("Add a book titled Struggle for Independence with 600 pages"));
  assert.deepEqual([close.state, close.reasons], ["ambiguous", ["close_match_exists"]]);
  assert.match(close.options[0].label, /as a new book/);
  const topic = one(await propose("Add a topic called Federalism under Polity"));
  assert.deepEqual([topic.state, topic.reasons], ["noop", ["already_exists"]]);
});

test("dates in commands are planned dates: 'by Sunday' is the coming Sunday, never a day gone", async () => {
  const item = one(await propose("Create an objective to complete Environment by Sunday"));
  assert.equal(item.params?.action === "roadmap.item.create" ? item.params.item.targetDate : null, "2026-11-29");
  const goal = one(await propose("Create a goal to read NCERT Geography by 15 December", { clarifications: [] }));
  assert.equal(goal.proposed?.kind === "record" ? goal.proposed.fields.find((f) => f.label === "Deadline")?.value : null, "2026-12-15");
  // A command's own date doesn't make the change a dated one: no "date carried" warning, measured against today.
  const r = await propose("Yesterday I studied Polity for two hours. Add Inflation to my revision queue.");
  assert.ok(!r.proposals[1].warnings.includes("date_carried_from_earlier_clause"));
  // A day and month alone is the next one ("1 November" is 2027's); a past one said in full is refused.
  const next = one(await propose("Move the deadline of my Spectrum pages goal to 1 November"));
  assert.equal(next.params?.action === "goal.update" ? next.params.deadline : null, "2027-11-01");
  const past = one(await propose("Move the deadline of my Spectrum pages goal to 1 November 2026"));
  assert.deepEqual([past.state, past.reasons], ["invalid", ["deadline_in_past"]]);
});

test("time zones and calendar edges: next week's plan across the new year, last month's review on the 1st", async () => {
  const newYear = one(await propose("Create a weekly plan for next week", { now: "2026-12-30T21:00:00+05:30" }));
  assert.equal(newYear.params?.action === "roadmap.plan.create" ? newYear.params.plan.start : null, "2027-01-04");
  const review = one(await propose("For last month's review, what went well was clearing the revision backlog", { now: "2027-01-01T09:00:00+05:30" }));
  assert.equal(review.params?.action === "review.answer.record" ? review.params.review.startDate : null, "2026-12-01");
  // 20:00 UTC is already the next day in Kolkata: "today" is the person's day.
  const utc = await propose("Add a health note: slept badly", { now: "2026-11-25T20:00:00Z" });
  assert.equal(utc.proposals[0].effectiveDate, "2026-11-26");
  // A leap day: "yesterday" on 1 March 2028.
  const leap = await propose("Yesterday I learned that short notes work", { now: "2028-03-01T10:00:00+05:30" });
  assert.equal(leap.proposals[0].effectiveDate, "2028-02-29");
  // Hindi: "kal" with a past verb is yesterday.
  const kal = await propose("kal maine 2 ghante polity padhi", { now: "2026-11-25T10:00:00+05:30" });
  assert.equal(kal.proposals[0].effectiveDate, "2026-11-24");
});
