import { test } from "node:test";
import assert from "node:assert/strict";
import { readQuantities } from "@/lib/echo/language/quantities";
import { readDates } from "@/lib/echo/language/dates";
import { tokenize } from "@/lib/echo/language/tokens";
import { segment } from "@/lib/echo/language/segment";
import { deterministicInterpreter, validateInterpretation } from "@/lib/echo/language/interpreter";
import type { EchoReference, Quantity, Tense } from "@/lib/echo/types";

/* PROJECT ECHO — the language layer: numbers, units, dates, clauses. */

const REF: EchoReference = { now: "2026-11-25T18:30:00+05:30", timeZone: "Asia/Kolkata" };

function amounts(text: string): Quantity[] {
  return readQuantities(tokenize(text));
}
function one(text: string): Quantity {
  const q = amounts(text);
  assert.equal(q.length, 1, `${text} → ${JSON.stringify(q.map((x) => x.text))}`);
  return q[0];
}
function dateOf(text: string, reference: EchoReference = REF, tense: Tense = "past") {
  const t = tokenize(text);
  const hits = readDates(t, 0, t.length, reference, tense);
  assert.equal(hits.length, 1, text);
  return hits[0].resolution;
}
const day = (text: string, reference?: EchoReference, tense?: Tense) => {
  const r = dateOf(text, reference, tense);
  assert.equal(r.kind, "date", `${text} → ${r.kind}`);
  return r.kind === "date" ? r.date : "";
};

test("durations in English, as words, digits and fractions", () => {
  const cases: [string, number][] = [
    ["three and a half hours", 210],
    ["3½ hours", 210],
    ["3½h", 210],
    ["1h45m", 105],
    ["1 hour 45 minutes", 105],
    ["one hour and forty-five minutes", 105],
    ["1 hour, 30 minutes", 90],
    ["an hour and a half", 90],
    ["half an hour", 30],
    ["2.5 hrs", 150],
    ["90 mins", 90],
    ["one hundred and twenty minutes", 120],
  ];
  for (const [text, minutes] of cases) {
    const q = one(text);
    assert.equal(q.kind, "duration", text);
    assert.equal(q.unit, "minute", text);
    assert.equal(q.value, minutes, text);
  }
});

test("durations in Hindi and Hinglish, Latin and Devanagari", () => {
  const cases: [string, number][] = [
    ["dedh ghanta", 90],
    ["dhaai ghante", 150],
    ["teen ghante", 180],
    ["teen ghante bees minute", 200],
    ["sawa do ghante", 135],
    ["paune do ghante", 105],
    ["saade teen ghante", 210],
    ["do ghante", 120],
    ["दो घंटे", 120],
    ["डेढ़ घंटा", 90],
    ["२ घंटे", 120],
  ];
  for (const [text, minutes] of cases) assert.equal(one(text).value, minutes, text);
});

test("a Hindi number word with no unit after it is not read: 'do' is also English", () => {
  assert.deepEqual(amounts("do the reading"), []);
  assert.deepEqual(amounts("I will do it"), []);
});

test("distances, volumes and weights in canonical units", () => {
  assert.deepEqual([one("4 kilometres").kind, one("4 kilometres").value, one("4 kilometres").unit], ["distance", 4, "km"]);
  assert.equal(one("800 metres").value, 0.8);
  assert.deepEqual([one("half litre").kind, one("half litre").value, one("half litre").unit], ["volume", 0.5, "liter"]);
  assert.equal(one("half a litre").value, 0.5);
  assert.equal(one("500 ml").value, 0.5);
  assert.equal(one("3/4 litre").value, 0.75);
  assert.deepEqual([one("72 kg").kind, one("72 kg").value], ["weight", 72]);
});

test("'another', 'more', 'additional' and 'aur' mark an amount on top", () => {
  const extra = one("two additional km");
  assert.deepEqual([extra.kind, extra.value, extra.incremental], ["distance", 2, true]);
  assert.equal(one("another litre").incremental, true);
  assert.equal(one("another litre").value, 1);
  assert.equal(one("two more hours").incremental, true);
  assert.equal(one("one more hour").value, 60);
  assert.equal(one("do aur ghante").incremental, true);
  assert.equal(one("two hours").incremental, false);
});

test("units the app doesn't store are kept as counts with their unit, for validation to refuse", () => {
  for (const [text, unit] of [["2 miles", "miles"], ["3 glasses", "glasses"], ["150 pounds", "pounds"]]) {
    const q = one(text);
    assert.equal(q.kind, "count", text);
    assert.equal(q.sourceUnit, unit, text);
  }
});

test("clock times, overnight and midnight", () => {
  const bed = one("at 11:30 pm");
  assert.deepEqual([bed.kind, bed.value], ["clock", 23 * 60 + 30]);
  assert.equal(one("6 am").value, 6 * 60);
  assert.equal(one("6:45am").value, 6 * 60 + 45);
  assert.equal(one("midnight").value, 0);
  assert.equal(one("noon").value, 12 * 60);
  assert.equal(one("saade gyarah baje").value, 11 * 60 + 30);
  // "at 7" is a time only when nothing says otherwise; "at 3 hours" is a duration.
  assert.equal(one("at 7").kind, "clock");
  assert.equal(one("at 3 hours").kind, "duration");
});

test("relative dates count from today in the person's zone", () => {
  assert.equal(day("yesterday"), "2026-11-24");
  assert.equal(day("tomorrow"), "2026-11-26");
  assert.equal(day("today"), "2026-11-25");
  assert.equal(day("day before yesterday"), "2026-11-23");
  assert.equal(day("3 days ago"), "2026-11-22");
  assert.equal(day("teen din pehle"), "2026-11-22");
  assert.equal(day("last Monday"), "2026-11-23");
  assert.equal(day("next Monday"), "2026-11-30");
  assert.equal(day("2026-11-20"), "2026-11-20");
  assert.equal(day("25 Nov"), "2026-11-25");
  // A day-month without a year, in a log, is the last one: 30 November 2025.
  assert.equal(day("30 November"), "2025-11-30");
});

test("the same instant is a different day in different zones", () => {
  const late = "2026-11-25T20:00:00Z"; // 01:30 on the 26th in Kolkata
  assert.equal(day("yesterday", { now: late, timeZone: "Asia/Kolkata" }), "2026-11-25");
  assert.equal(day("yesterday", { now: late, timeZone: "UTC" }), "2026-11-24");
  assert.equal(day("tomorrow", { now: late, timeZone: "Asia/Kolkata" }), "2026-11-27");
  assert.equal(day("tomorrow", { now: late, timeZone: "America/Los_Angeles" }), "2026-11-26");
});

test("'kal' and 'parso' follow the tense, and stay ambiguous without one", () => {
  assert.equal(day("kal", REF, "past"), "2026-11-24");
  assert.equal(day("kal", REF, "future"), "2026-11-26");
  assert.equal(day("parso", REF, "past"), "2026-11-23");
  const unsure = dateOf("kal", REF, "unknown");
  assert.equal(unsure.kind, "ambiguous");
  assert.deepEqual(unsure.kind === "ambiguous" ? unsure.candidates : [], ["2026-11-24", "2026-11-26"]);
});

test("dates that can't be read one way are never guessed", () => {
  const numeric = dateOf("1/12/2026");
  assert.equal(numeric.kind, "ambiguous");
  assert.equal(numeric.kind === "ambiguous" && numeric.reason, "numeric_date_format");
  // Today is a Wednesday: "Wednesday" is today or a week ago.
  const weekday = dateOf("Wednesday");
  assert.equal(weekday.kind === "ambiguous" && weekday.reason, "weekday_is_today");
  assert.equal(dateOf("last week").kind, "unresolved");
});

test("the demo sentence is four clauses, each with its own record word, sharing yesterday", () => {
  const input = segment("Yesterday I studied Polity for three hours, revised Fundamental Rights, drank another litre of water and completed my weekly History objective.", {
    reference: REF,
    protectedNames: [["fundamental", "rights"]],
    maxClauses: 12,
  });
  assert.deepEqual(input.clauses.map((c) => c.anchor?.kind), ["study", "revision", "water", "complete"]);
  assert.deepEqual(input.clauses.map((c) => (c.effectiveDate?.kind === "date" ? c.effectiveDate.date : null)), ["2026-11-24", "2026-11-24", "2026-11-24", "2026-11-24"]);
  assert.deepEqual(input.clauses.map((c) => c.dateInherited), [false, true, true, true]);
  assert.equal(input.clauses[0].quantities[0].value, 180);
  assert.equal(input.clauses[2].quantities[0].incremental, true);
});

test("'and' splits only where a new record starts", () => {
  const opts = { reference: REF, protectedNames: [["bhakti", "and", "sufi"], ["polity", "and", "governance"]], maxClauses: 12 };
  assert.equal(segment("Studied Polity and Economy for two hours each", opts).clauses.length, 1);
  assert.equal(segment("Revised Bhakti and Sufi", opts).clauses.length, 1);
  assert.equal(segment("Studied Polity & Governance for 2 hours", opts).clauses.length, 1);
  assert.equal(segment("Studied polity for 2 hours and drank 2 litres of water", opts).clauses.length, 2);
  // "change … study time" and "completed my … habit" are one record each.
  assert.equal(segment("Change my Polity study time to two hours", opts).clauses.length, 1);
  assert.equal(segment("completed my meditation habit", opts).clauses.length, 1);
  assert.equal(segment("Completed Fundamental Rights and revised DPSP", opts).clauses.length, 2);
});

test("diary writing is the person's words to the end, never split into records", () => {
  const input = segment("Studied polity for 2 hours. Dear diary, I studied all day and felt tired, then I ran 5 km.", { reference: REF, protectedNames: [], maxClauses: 12 });
  assert.equal(input.clauses.length, 2);
  assert.equal(input.clauses[1].anchor?.kind, "diary");
  // Its own punctuation stays: the entry is the person's words, as said.
  assert.match(input.clauses[1].text, /ran 5 km\.$/);
});

test("questions, denials and a failed recall are told apart", () => {
  const opts = { reference: REF, protectedNames: [], maxClauses: 12 };
  assert.equal(segment("What did I study yesterday?", opts).clauses[0].question, true);
  assert.equal(segment("I didn't study polity today", opts).clauses[0].negated, true);
  const forgot = segment("Revised DPSP but couldn't recall it", opts).clauses[0];
  assert.equal(forgot.negated, false);
  assert.ok(forgot.markers.includes("forgot"));
});

test("interpreter output is checked against the text before anyone reads it", async () => {
  const text = "studied polity for 2 hours";
  const good = await deterministicInterpreter.interpret({ text, reference: REF, protectedNames: [], maxClauses: 12 });
  assert.deepEqual(validateInterpretation(good, text), []);
  const moved = structuredClone(good);
  moved.clauses[0].span = [0, 500];
  assert.ok(validateInterpretation(moved, text).some((p) => p.includes("span")));
  const inflated = structuredClone(good);
  inflated.clauses[0].quantities[0].value = Number.POSITIVE_INFINITY;
  assert.ok(validateInterpretation(inflated, text).some((p) => p.includes("quantity_value")));
  const other = structuredClone(good);
  other.original = "something else";
  assert.ok(validateInterpretation(other, text).includes("original_differs"));
  assert.deepEqual(validateInterpretation(null, text), ["not_an_object"]);
});

test("tokens keep their offsets into the original text", () => {
  const text = "Kal  दो घंटे Polity!";
  for (const t of tokenize(text)) assert.equal(text.slice(t.start, t.end), t.raw);
});
