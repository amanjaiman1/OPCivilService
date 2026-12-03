import { test } from "node:test";
import assert from "node:assert/strict";
import { readTense } from "@/lib/echo/language/tense";
import { tokenize } from "@/lib/echo/language/tokens";
import { phoneticKey, transliterate } from "@/lib/echo/language/transliterate";
import type { ActionProposal, EchoResult } from "@/lib/echo/types";
import { TODAY, YESTERDAY } from "./echo/fixtures";
import { amount, data, entity, only, propose } from "./echo/harness";

/* ════════════════════════════════════════════════════════════════
   PROJECT ECHO — the three Phase 01 held-out failures, fixed by rules
   that generalise, with variations of each so the fix isn't the
   sentence: (A) incidental short words naming a record, (B) Hindi tense
   from grammar, (C) one verb completing records of different kinds.
   ════════════════════════════════════════════════════════════════ */

const study = (p: ActionProposal) => (p.params?.action === "journal.day.apply" ? p.params.studyMinutes : undefined);
const fields = (r: EchoResult) => r.proposals.map((p) => [p.fieldId, p.state]);

/* ── A: incidental words ───────────────────────────────────── */

test("A: 'up' in 'bump … up by' is not the habit 'Wake up early', and 'up by' adds", async () => {
  const p = only(await propose("Bump my Modern History up by 30 minutes."));
  assert.deepEqual([p.fieldId, p.state, p.operation, amount(p, "existing"), amount(p)], ["journal.study.minutes", "valid", "increment", 90, 120]);
  assert.equal(study(p)?.subjectId, "modern-history");
});

test("A: change verbs with 'by' add and with 'to' set, whatever the subject", async () => {
  assert.deepEqual([amount(only(await propose("Push my Geography up by an hour"))), only(await propose("Push my Geography up by an hour")).operation], [60, "create"]);
  const raise = only(await propose("Increase my Polity by half an hour yesterday"));
  assert.deepEqual([raise.operation, amount(raise, "existing"), amount(raise)], ["increment", 180, 210]);
  const set = only(await propose("Increase my Polity to 4 hours yesterday"));
  assert.deepEqual([set.operation, amount(set)], ["replace", 240]);
});

test("A: particles inside names don't match records; full names still do", async () => {
  // "early" and "up" are in "Wake up early"; the study is still study.
  const r = await propose("I woke up early and studied polity for 2 hours");
  assert.ok(r.proposals.some((p) => p.fieldId === "journal.study.minutes" && p.state === "valid"));
  // The habit by its own full name: automatic, so a notice.
  const habit = await propose("completed my wake up early habit");
  assert.deepEqual([habit.proposals.length, habit.notices[0]?.code, habit.notices[0]?.ref?.id], [0, "habit_updates_automatically", "wake"]);
  // Multi-word manual habits by name, and by a distinctive word.
  assert.equal(entity(await propose("Read the newspaper today")).selected?.id, "news");
  assert.equal(entity(await propose("no social media today")).selected?.id, "nosocial");
  // A two-letter word never names a record by itself.
  const gs = await propose("studied up for 2 hours");
  assert.ok(gs.proposals.every((p) => p.state !== "valid"));
});

/* ── B: Hindi tense ────────────────────────────────────────── */

test("B: 'maine kal … daud lagayi' is past, so kal is yesterday", async () => {
  const p = only(await propose("Maine kal 4 km daud lagayi."));
  assert.deepEqual([p.fieldId, p.effectiveDate], ["life.runKm", YESTERDAY]);
  // Yesterday already holds 3 km: add or set is asked, the date isn't.
  assert.deepEqual([p.state, p.reasons], ["ambiguous", ["ambiguous_add_or_set"]]);
});

test("B: tense comes from grammar in either script, and stays unknown without it", () => {
  const tense = (t: string) => readTense(tokenize(t)).tense;
  assert.equal(tense("maine kal 4 km daud lagayi"), "past");
  assert.equal(tense("मैंने कल चार किलोमीटर दौड़ लगाई"), "past");
  assert.equal(tense("kal economy revise ki"), "past");
  assert.equal(tense("kal polity ki book padhunga"), "future");
  assert.equal(tense("kal polity padhna hai"), "future");
  assert.equal(tense("kal maine paani piya tha"), "past");
  assert.equal(tense("hum kal library gaye"), "past");
  assert.equal(tense("kal polity"), "unknown");
  // "ki" in the middle of a clause is "of", not a verb.
  assert.equal(tense("kal polity ki book"), "unknown");
  // English articles and nouns aren't Hindi verbs.
  assert.equal(tense("the mile"), "unknown");
});

test("B: kal is resolved only when the tense is known", async () => {
  const yesterday = await propose("Kal dedh ghanta Economy revise ki aur chaar kilometre running ki.");
  assert.deepEqual(yesterday.proposals.map((p) => p.effectiveDate), [YESTERDAY, YESTERDAY]);
  const studyTime = yesterday.proposals[0];
  assert.deepEqual([studyTime.fieldId, amount(studyTime), studyTime.warnings.includes("revision_recorded_as_study_time")], ["journal.study.minutes", 90, true]);
  const future = only(await propose("kal polity padhunga 2 ghante"));
  assert.deepEqual([future.effectiveDate, future.reasons.includes("date_in_future")], ["2026-11-26", true]);
  const unknown = only(await propose("kal 2 ghante polity"));
  assert.deepEqual([unknown.state, unknown.reasons], ["ambiguous", ["ambiguous_date"]]);
  const subjectOnly = only(await propose("Kal maine Economy revise ki"));
  assert.deepEqual([subjectOnly.effectiveDate, subjectOnly.state, subjectOnly.reasons], [YESTERDAY, "needs_info", ["missing_target"]]);
});

test("B: Devanagari words the lexicon doesn't list are transliterated for matching", () => {
  // ई is the independent vowel "ee"; the tense reader's sound key folds both spellings together.
  assert.equal(transliterate("लगाई"), "lagaaee");
  assert.equal(readTense(tokenize("lagaaee")).tense, "past");
  assert.equal(transliterate("कमल"), "kamal");
  assert.equal(phoneticKey(transliterate("पॉलिटी")), phoneticKey("polity"));
  assert.equal(tokenize("लगाई")[0].norm, "lagayi");
  assert.equal(tokenize("नमस्ते")[0].raw, "नमस्ते", "the transcript keeps its script");
});

/* ── C: coordinated objects ────────────────────────────────── */

test("C: 'Completed Federalism and my weekly Polity objective' is a topic and an objective", async () => {
  const r = await propose("Completed Federalism and my weekly Polity objective.");
  assert.deepEqual(fields(r), [["journal.completedTopics", "valid"], ["roadmap.item.status", "valid"]]);
  const [topic, item] = r.proposals;
  assert.equal(topic.params?.action === "journal.day.apply" && topic.params.topic?.topicId, "polity-t5");
  assert.equal(item.params?.action === "roadmap.target.complete" && item.params.intent.itemId, "item-federalism");
  // Each points at its own words.
  assert.deepEqual([topic.source.text, item.source.text], ["Completed Federalism", "my weekly Polity objective"]);
});

test("C: other mixes of records split; one kind, or one name, doesn't", async () => {
  assert.deepEqual(fields(await propose("Completed Fundamental Rights and my weekly Polity objective.")), [["journal.completedTopics", "valid"], ["roadmap.item.status", "valid"]]);
  assert.deepEqual(fields(await propose("Completed DPSP and the first 25 answers milestone")), [["journal.completedTopics", "valid"], ["goals.milestone.done", "valid"]]);
  const twoTopics = await propose("Completed Fundamental Rights and DPSP");
  assert.deepEqual([twoTopics.clauses.length, twoTopics.proposals.length], [1, 2]);
  // "Polity and Governance" is one name; no part of it is completed by itself.
  const name = await propose("Completed Polity and Governance");
  assert.equal(name.clauses.length, 1);
  assert.ok(name.proposals.every((p) => p.state !== "valid"));
  // A list over a comma keeps its verb.
  assert.deepEqual(fields(await propose("Completed Fundamental Rights, DPSP and Parliament")).map((f) => f[1]), ["valid", "valid", "valid"]);
  // Two subjects' objectives: one item each.
  const objectives = await propose("completed my weekly polity and history objectives");
  assert.deepEqual(objectives.proposals.map((p) => p.params?.action === "roadmap.target.complete" && p.params.intent.itemId), ["item-federalism", "item-gandhi"]);
  // Something after a comma that names no record isn't given the verb.
  const chatter = await propose("Completed Federalism, great day");
  assert.equal(chatter.proposals.length, 1);
});

test("C: Hindi word order: object, then 'complete kiya'", async () => {
  const r = await propose("Aaj maine Polity teen ghante padhi aur Fundamental Rights complete kiya.");
  assert.deepEqual(fields(r), [["journal.study.minutes", "valid"], ["journal.completedTopics", "valid"]]);
  assert.equal(amount(r.proposals[0]), 180);
  assert.deepEqual(r.proposals.map((p) => p.effectiveDate), [TODAY, TODAY]);
});

/* ── related amounts ───────────────────────────────────────── */

test("spoken decimals and 'aur' after an amount", async () => {
  const d = structuredClone(data());
  d.lifeLog = d.lifeLog.map((l) => (l.date === TODAY ? { ...l, waterLiters: 1.5 } : l));
  const more = only(await propose("Maine ek litre aur paani piya", { data: d }));
  assert.deepEqual([more.operation, amount(more, "existing"), amount(more)], ["increment", 1.5, 2.5]);
  const decimal = only(await propose("Ek point paanch litre paani piya kul milakar", { data: d }));
  assert.deepEqual([decimal.state, amount(decimal)], ["noop", 1.5]);
  assert.equal(amount(only(await propose("drank one point two five litres in total", { data: d }))), 1.25);
  const conj = await propose("maine 3 ghante polity aur 2 ghante geography padhi");
  assert.deepEqual(conj.proposals.map((p) => amount(p)), [180, 120]);
});
