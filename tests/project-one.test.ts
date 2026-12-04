import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { MemoryStorage } from "./memory-storage";
import { enableWrites, setActiveAccount, setStorageBackend } from "@/lib/account/scope";
import { EchoAccountRuntime } from "@/lib/echo/runtime";
import { buildConfirmation, type ConfirmationContract } from "@/lib/echo/confirmation";
import type { ActionParams, EchoResult } from "@/lib/echo/types";
import type { ActionReport, ExecutionReport } from "@/lib/echo/orchestrator";
import { applyLifeParams } from "@/lib/echo/actions/apply";
import { createSampleHost, createSampleRecords } from "@/components/echo/sample-host";
import { emptyEntry, toDraft } from "@/lib/journal-draft";
import { draftFromEntry, type LifeDraft } from "@/lib/life-entry";
import type { Goal, Habit, ISODate, JournalEntry, StudyBlock } from "@/lib/types";
import {
  goalQuestions,
  habitQuestions,
  landedChanges,
  mergeLinks,
  mergeQuestions,
  rebaseJournal,
  rebaseLife,
  saidAsAddition,
  weeklyQuestions,
  withSubjectRows,
  type LandedChange,
  type ReconcileQuestion,
} from "@/lib/project-one/reconcile";
import { CATEGORY_COPY, goalsSummary, habitsSummary, journalSummary, lifeSummary } from "@/lib/project-one/summary";
import { MAX_OFFERS, addStudyMinutes, addWater, preferredSubject, quickLogOffers, sleepChoices, subjectHours } from "@/lib/project-one/quick-log";
import { goalLines, habitLines, journalLines, lifeLines } from "@/lib/project-one/review";
import { dateGate, dayPhrase, gateKey, startsWithDay, withDay } from "@/lib/project-one/echo-gate";

/* ════════════════════════════════════════════════════════════════
   PROJECT ONE — Your day, the pure parts
   The four categories' summaries, Quick Log, the Review & finish
   lines, the day check before Echo saves from inside Your day, and the
   reconciliation of Echo's saves with the day's open draft. The
   reconciliation runs the real Echo engine on the demo's sample
   (components/echo/sample-host.ts): what it reconciles is exactly what
   Echo wrote. The screens are tests/e2e/project-one.e2e.mjs.
   ════════════════════════════════════════════════════════════════ */

const quiet = { dirty: false, failed: false, questions: 0 };

/* ── the four categories ─────────────────────────────────────── */

test("the four categories are named as a student says them, with what each holds", () => {
  assert.deepEqual(
    Object.values(CATEGORY_COPY).map((c) => c.name),
    ["Daily Journal", "Life", "Goals", "Habits"],
  );
  for (const c of Object.values(CATEGORY_COPY)) assert.ok(c.tagline.length > 0 && c.tagline.length <= 40, c.tagline);
});

test("each category's line says where it stands from the records and the draft, and never asks for everything", () => {
  // Daily Journal: hours first, then what else the day holds.
  const empty = journalSummary({ ...quiet, hours: 0, topics: 0, revisions: 0, saved: false, reflection: false });
  assert.deepEqual([empty.status, empty.detail, empty.tone], ["Nothing recorded yet", null, "empty"]);
  const saved = journalSummary({ ...quiet, hours: 4.5, topics: 2, revisions: 1, saved: true, reflection: true });
  assert.deepEqual([saved.status, saved.detail, saved.tone], ["4h 30m recorded", "2 topics · 1 revision · a reflection", "saved"]);
  // Unsaved edits, a failed save and a question are each said first, plainly.
  assert.equal(journalSummary({ ...quiet, dirty: true, hours: 2, topics: 0, revisions: 0, saved: false, reflection: false }).status, "Not saved yet · 2h recorded");
  assert.equal(journalSummary({ ...quiet, failed: true, dirty: true, hours: 2, topics: 0, revisions: 0, saved: false, reflection: false }).status, "Not saved · 2h recorded");
  const asked = journalSummary({ ...quiet, questions: 1, dirty: true, hours: 2, topics: 0, revisions: 0, saved: true, reflection: false });
  assert.deepEqual([asked.status, asked.tone], ["1 choice to make · 2h recorded", "attention"]);
  // A day saved with no study time says so, rather than "nothing recorded".
  assert.equal(journalSummary({ ...quiet, hours: 0, topics: 1, revisions: 0, saved: true, reflection: false }).status, "No study time yet");

  // Life: readings recorded, and how many it tracks.
  assert.deepEqual(
    [lifeSummary({ ...quiet, recorded: 3, tracked: 5, saved: true }).status, lifeSummary({ ...quiet, recorded: 3, tracked: 5, saved: true }).detail],
    ["3 readings recorded", "5 you track"],
  );
  assert.equal(lifeSummary({ ...quiet, recorded: 1, tracked: 0, saved: true }).status, "1 reading recorded");
  assert.equal(lifeSummary({ ...quiet, recorded: 0, tracked: 0, saved: false }).detail, "Choose what you track");

  // Goals: nothing to do is said as such, not as an empty category to fill.
  const none = goalsSummary({ ...quiet, active: 0, updated: 0, pending: 0 });
  assert.deepEqual([none.status, none.tone], ["No active goals", "quiet"]);
  assert.equal(goalsSummary({ ...quiet, dirty: true, active: 3, updated: 1, pending: 1 }).status, "Not saved yet · 2 updates");
  assert.equal(goalsSummary({ ...quiet, active: 3, updated: 0, pending: 0 }).status, "No updates yet");

  // Habits: checked in of due, or nothing due.
  assert.equal(habitsSummary({ ...quiet, due: 5, done: 3, hasHabits: true }).status, "3 of 5 checked in");
  assert.equal(habitsSummary({ ...quiet, due: 5, done: 3, hasHabits: true }).detail, "2 still open");
  assert.equal(habitsSummary({ ...quiet, due: 2, done: 2, hasHabits: true }).detail, "Everything due is done");
  assert.deepEqual([habitsSummary({ ...quiet, due: 0, done: 0, hasHabits: true }).status, habitsSummary({ ...quiet, due: 0, done: 0, hasHabits: true }).tone], ["Nothing due on this day", "quiet"]);
  assert.equal(habitsSummary({ ...quiet, due: 0, done: 0, hasHabits: false }).status, "No habits yet");
  // No line claims more than it is.
  for (const v of [saved, asked, none]) assert.doesNotMatch(`${v.status} ${v.detail}`, /complete|perfect|great|all done/i);
});

/* ── Quick Log ───────────────────────────────────────────────── */

test("Quick Log offers only what the account uses and the records can hold, a few at a time", () => {
  const all = quickLogOffers({ journal: true, subjects: 4, life: true, tracked: ["water", "sleep"], manualHabitsOpen: 2 });
  assert.deepEqual(all.map((o) => o.id), ["study", "water", "sleep", "mood", "habit"]);
  assert.deepEqual(all.map((o) => o.label), ["+30 min study", "+250 ml water", "Sleep", "Mood", "Check in a habit"]);
  assert.ok(all.length <= MAX_OFFERS);
  // No subjects: no study button. A reading not tracked, or no Life: no button for it.
  assert.deepEqual(quickLogOffers({ journal: true, subjects: 0, life: true, tracked: [], manualHabitsOpen: 0 }).map((o) => o.id), ["mood"]);
  assert.deepEqual(quickLogOffers({ journal: true, subjects: 2, life: false, tracked: ["water", "sleep"], manualHabitsOpen: 0 }).map((o) => o.id), ["study", "mood"]);
  // No journal at all: neither study nor mood.
  assert.deepEqual(quickLogOffers({ journal: false, subjects: 2, life: true, tracked: ["water"], manualHabitsOpen: 1 }).map((o) => o.id), ["water", "habit"]);
  // Sleep's choices are ones the form stores.
  for (const h of sleepChoices()) assert.equal((h * 4) % 1, 0, `${h} is a quarter hour`);
});

test("a study press goes to the subject chosen last, else the day's last, else the last studied, else the first", () => {
  const subjects = [{ id: "polity" }, { id: "economy" }, { id: "history" }];
  const journal = [
    { date: "2026-12-01", blocks: [{ subjectId: "history", hours: 1 }] },
    { date: "2026-12-03", blocks: [{ subjectId: "economy", hours: 2 }, { subjectId: "gone", hours: 1 }] },
  ];
  assert.equal(preferredSubject({ draft: null, journal, subjects, lastSelected: "history" }), "history");
  assert.equal(preferredSubject({ draft: { blocks: [{ subjectId: "polity", hours: 1 }, { subjectId: "", hours: 2 }] }, journal, subjects }), "polity");
  // The latest day studied, skipping a subject that no longer exists.
  assert.equal(preferredSubject({ draft: { blocks: [{ subjectId: "", hours: 2 }] }, journal, subjects }), "economy");
  assert.equal(preferredSubject({ draft: null, journal: [], subjects }), "polity");
  assert.equal(preferredSubject({ draft: null, journal: [], subjects: [] }), null);
});

test("Quick Log adds to the open draft: to the subject's row, into the empty starter row, or as a new row", () => {
  const rows: StudyBlock[] = [{ subjectId: "polity", hours: 1.5 }];
  assert.deepEqual(addStudyMinutes(rows, "polity", 30), [{ subjectId: "polity", hours: 2 }]);
  assert.deepEqual(rows, [{ subjectId: "polity", hours: 1.5 }], "the draft it was given is untouched");
  // The editor's starter row suggests two hours; it isn't a reading, so the press fills it with its own amount.
  assert.deepEqual(addStudyMinutes([{ subjectId: "", hours: 2 }], "economy", 30), [{ subjectId: "economy", hours: 0.5 }]);
  assert.deepEqual(addStudyMinutes([{ subjectId: "polity", hours: 1 }], "economy", 30), [{ subjectId: "polity", hours: 1 }, { subjectId: "economy", hours: 0.5 }]);
  // Never more than a day holds.
  assert.deepEqual(addStudyMinutes([{ subjectId: "polity", hours: 23.9 }], "polity", 30), [{ subjectId: "polity", hours: 24 }]);
  assert.equal(subjectHours([{ subjectId: "polity", hours: 1 }, { subjectId: "polity", hours: 0.5 }, { subjectId: "economy", hours: 2 }], "polity"), 1.5);
});

test("water adds a glass to what's there, an empty box being nothing so far, and stops at the form's limit", () => {
  assert.equal(addWater("", 0.25), "0.25");
  assert.equal(addWater("2.7", 0.25), "2.95");
  assert.equal(addWater(" 1 ", 0.25), "1.25");
  assert.equal(addWater("abc", 0.25), null);
  assert.equal(addWater("14.75", 0.25), "15");
  assert.equal(addWater("14.9", 0.25), null, "past the form's maximum (15 L): nothing is changed");
});

/* ── Review & finish ─────────────────────────────────────────── */

const subjectName = (id: string) => ({ polity: "Polity & Governance", economy: "Economy" })[id] ?? id;

test("the review says exactly what saving the journal does, measured against what is saved", () => {
  const base: JournalEntry = { ...emptyEntry("2026-12-07"), blocks: [{ subjectId: "polity", hours: 1 }, { subjectId: "economy", hours: 2 }], mood: 3 };
  const draft: JournalEntry = {
    ...toDraft(base),
    blocks: [{ subjectId: "polity", hours: 2 }, { subjectId: "history", hours: 1 }],
    mood: 4,
    reflection: "Finished the DPSP chapter and two answers.",
    completedTopics: [{ id: "t1", subjectId: "polity", name: "DPSP" }],
    wins: ["Two answers written"],
  };
  const lines = journalLines({ base, draft, subjectName });
  const text = lines.map((l) => [l.kind, l.text, l.was ?? ""].join("|"));
  assert.ok(text.includes("change|Polity & Governance: 2h|1h"), text.join("\n"));
  assert.ok(text.includes("add|history: 1h|"), text.join("\n"));
  assert.ok(text.includes("remove|Economy removed|2h"), text.join("\n"));
  assert.ok(text.includes("change|Mood: Good|Steady"), text.join("\n"));
  assert.ok(text.includes("add|Reflection: 7 words|"), text.join("\n"));
  assert.ok(text.includes("add|Topics completed: DPSP|"), text.join("\n"));
  assert.ok(text.includes("add|1 new win: Two answers written|"), text.join("\n"));
  // Nothing changed: nothing to say.
  assert.deepEqual(journalLines({ base, draft: toDraft(base), subjectName }), []);
});

test("the review never turns a blank Life box into zero, and lists check-ins and goal totals as they'll be saved", () => {
  const base = draftFromEntry("2026-12-07", { id: "l1", date: "2026-12-07", waterLiters: 2 } as never);
  const draft: LifeDraft = { ...base, numbers: { ...base.numbers, waterLiters: "2.5", walkKm: "", runKm: "3" } };
  const lines = lifeLines(base, draft).map((l) => `${l.kind}|${l.text}|${l.was ?? ""}`);
  assert.ok(lines.includes("change|Water: 2.5 L|2 L"), lines.join("\n"));
  assert.ok(lines.includes("add|Ran: 3 km|"), lines.join("\n"));
  assert.ok(!lines.some((l) => /Walk/.test(l)), "a box left blank is not a reading of zero");
  const cleared = lifeLines(base, { ...base, numbers: { ...base.numbers, waterLiters: "" } });
  assert.deepEqual(cleared.map((l) => [l.kind, l.text]), [["remove", "Water: not recorded"]]);

  const habits = [
    { id: "h1", name: "Read the newspaper", log: {} },
    { id: "h2", name: "Answer writing", log: { "2026-12-07": true } },
  ] as unknown as Habit[];
  assert.deepEqual(habitLines(habits, { h1: true, h2: true }, "2026-12-07").map((l) => l.text), ["Checked in: Read the newspaper"]);
  assert.deepEqual(habitLines(habits, { h2: false }, "2026-12-07").map((l) => l.text), ["Check-in removed: Answer writing"]);

  const goals = [{ id: "g1", title: "Read Laxmikanth", metric: "manual", current: 120, unit: "pages", status: "Active", progressLog: [], milestones: [] }] as unknown as Goal[];
  const g = goalLines(goals, { g1: { value: "150" } }, "2026-12-07");
  assert.deepEqual(g.map((l) => [l.text, l.was]), [["Read Laxmikanth: total 150 pages", "120"]]);
  assert.deepEqual(goalLines(goals, { g1: { value: "-3" } }, "2026-12-07").map((l) => l.text), ["Read Laxmikanth: the total needs a number of zero or more"]);
});

/* ── which day Echo writes to ────────────────────────────────── */

test("Echo's changes for another day wait until the student names the day or keeps the days Echo found", () => {
  const contract = {
    batchId: "b1",
    items: [
      { proposalId: "p1", approvable: true, date: "2026-12-07" },
      { proposalId: "p2", approvable: true, date: "2026-12-06" },
      { proposalId: "p3", approvable: false, date: "2026-12-01" },
    ],
  } as unknown as ConfirmationContract;
  // All selected changes on the open day: nothing to check.
  assert.equal(dateGate(contract, ["p1"], "2026-12-07"), null);
  assert.equal(dateGate(contract, [], "2026-12-06"), null);
  assert.equal(dateGate(null, ["p1"], "2026-12-06"), null);
  // One for yesterday while today is open; a change that can't be approved doesn't count.
  assert.deepEqual(dateGate(contract, ["p1", "p2", "p3"], "2026-12-07"), { day: "2026-12-07", others: ["2026-12-06"], named: false });
  assert.deepEqual(dateGate(contract, ["p1", "p2"], "2026-12-06", "On 6 December 2026, I studied"), { day: "2026-12-06", others: ["2026-12-07"], named: true });
  // "Use this day" puts the day first, once, in words Echo's date reader understands, keeping the student's own.
  assert.equal(dayPhrase("2026-12-02"), "On 2 December 2026, ");
  assert.equal(withDay("I studied Polity for two hours", "2026-12-02"), "On 2 December 2026, I studied Polity for two hours");
  assert.equal(withDay(withDay("  I revised", "2026-12-02"), "2026-12-02"), "On 2 December 2026, I revised");
  assert.ok(startsWithDay("on 2 december 2026 I revised", "2026-12-02"));
  assert.ok(!startsWithDay("On 3 December 2026, I revised", "2026-12-02"));
  // "Keep" holds for this review on this open day only.
  assert.notEqual(gateKey(contract, "2026-12-07"), gateKey(contract, "2026-12-06"));
  assert.notEqual(gateKey(contract, "2026-12-07"), gateKey({ batchId: "b2" }, "2026-12-07"));
});

/* ── Echo's saves and the open draft, with the real engine ───── */

const NOW = new Date("2026-12-07T09:30:00+05:30");
const TODAY: ISODate = "2026-12-07";
const YESTERDAY: ISODate = "2026-12-06";
const previousMode = process.env.NEXT_PUBLIC_ECHO_MODE;
const realFetch = globalThis.fetch;

before(() => {
  process.env.NEXT_PUBLIC_ECHO_MODE = "demo";
  setStorageBackend(new MemoryStorage() as unknown as Storage);
  setActiveAccount(null);
  enableWrites();
  globalThis.fetch = (async () => {
    throw new Error("Echo's sample makes no request");
  }) as typeof fetch;
});

after(() => {
  globalThis.fetch = realFetch;
  setStorageBackend(null);
  if (previousMode === undefined) delete process.env.NEXT_PUBLIC_ECHO_MODE;
  else process.env.NEXT_PUBLIC_ECHO_MODE = previousMode;
});

/** The demo's sample, and Echo saving words to it as the student would: read, confirmed, applied. */
function sample() {
  const records = createSampleRecords(NOW);
  const runtime = new EchoAccountRuntime(createSampleHost({ records, permissions: () => ({ health: true, diary: false }), generation: () => 1, alive: () => true, clock: { now: () => NOW } }));
  let n = 0;
  return {
    records,
    journal: (d: ISODate) => records.getState().journal.find((e) => e.date === d) ?? null,
    life: (d: ISODate) => records.getState().lifeLog.find((e) => e.date === d) ?? null,
    async say(text: string): Promise<{ result: EchoResult; report: ExecutionReport; contract: ConfirmationContract; changes: LandedChange[] }> {
      const result = (await runtime.propose({ requestId: `one-${(n += 1)}`, text, permissions: { health: true, diary: false } })) as EchoResult;
      assert.ok(result && "proposals" in result, `Echo refused "${text}"`);
      const valid = result.proposals.filter((p) => p.state === "valid");
      assert.ok(valid.length, `Echo found nothing to save in "${text}": ${result.proposals.map((p) => `${p.action}:${p.state}`).join(", ")}`);
      const report = (await runtime.execute(result, runtime.approve(result, valid.map((p) => p.proposalId)) as never)) as ExecutionReport;
      assert.equal(report.status, "applied", JSON.stringify(report));
      const contract = buildConfirmation(result);
      return { result, report, contract, changes: landedChanges(result, report, { account: false, contract }) };
    },
  };
}

const polity = (e: Pick<JournalEntry, "blocks">) => subjectHours(e.blocks, "polity");

test("two hours typed in, then Echo told 'another hour': the day keeps both, three hours, with no question", async () => {
  const s = sample();
  const base = s.journal(YESTERDAY);
  assert.ok(base && polity(base) === 0, "the sample's yesterday has no Polity");
  // The student types two hours of Polity into yesterday's journal, unsaved.
  const mine: JournalEntry = { ...toDraft(base), blocks: [...toDraft(base).blocks, { subjectId: "polity", hours: 2 }] };
  const { changes } = await s.say("Yesterday I studied Polity for another hour.");
  assert.equal(changes.length, 1);
  assert.equal(changes[0].additive, true, "said as more");
  assert.equal(changes[0].date, YESTERDAY);
  const theirs = s.journal(YESTERDAY)!;
  assert.equal(polity(theirs), 1, "Echo saved its hour");

  const r = rebaseJournal({ date: YESTERDAY, base, theirs, mine, changes, subjectName });
  assert.equal(r.kind, "rebased");
  if (r.kind !== "rebased") return;
  assert.equal(polity(r.draft), 3, "2h typed + 1h from Echo");
  assert.deepEqual(r.questions, []);
  assert.deepEqual(r.combined, ["Polity & Governance: 2h you entered + 1h from Echo = 3h"]);
  // The rest of the day is the record's, untouched.
  for (const id of ["sociology", "economy", "ethics"]) assert.equal(subjectHours(r.draft.blocks, id), subjectHours(theirs.blocks, id), id);
  // The same change reconciled again (a retry) is recognised by its key.
  assert.equal(new Set(changes.map((c) => c.key)).size, 1);
});

test("two hours typed in, then Echo saved three without saying more: a question, holding the student's own two", async () => {
  const s = sample();
  const base = s.journal(YESTERDAY)!;
  const mine: JournalEntry = { ...toDraft(base), blocks: [...toDraft(base).blocks, { subjectId: "polity", hours: 2 }] };
  const { changes } = await s.say("Yesterday I studied Polity for three hours.");
  assert.equal(changes[0].additive, false);
  const theirs = s.journal(YESTERDAY)!;
  assert.equal(polity(theirs), 3);

  const r = rebaseJournal({ date: YESTERDAY, base, theirs, mine, changes, subjectName });
  assert.equal(r.kind, "rebased");
  if (r.kind !== "rebased") return;
  // Until answered, the draft says what the student typed.
  assert.equal(polity(r.draft), 2);
  assert.equal(r.questions.length, 1);
  const q = r.questions[0];
  assert.equal(q.id, `day:${YESTERDAY}:study:polity`);
  assert.equal(q.holding, "mine");
  assert.equal(q.detail, "You entered 2h here, and Echo saved 3h. Which is right?");
  assert.deepEqual(q.options.map((o) => o.label), ["Both: 5h in total", "Echo's: 3h", "Mine: 2h"]);
  const hoursIn = (id: string) => {
    const o = q.options.find((x) => x.id === id)!;
    assert.equal(o.resolution.kind, "study");
    return o.resolution.kind === "study" ? subjectHours(o.resolution.rows, "polity") : NaN;
  };
  assert.deepEqual([hoursIn("both"), hoursIn("echo"), hoursIn("mine")], [5, 3, 2]);
});

test("fields the student didn't touch follow what Echo saved, and what they did touch stays theirs", async () => {
  const s = sample();
  const base = s.journal(TODAY)!;
  assert.equal(polity(base), 2);
  // Only the reflection was written here.
  const mine: JournalEntry = { ...toDraft(base), reflection: "A slow start, then DPSP went well." };
  const { changes } = await s.say("Today I studied Polity for another hour.");
  const theirs = s.journal(TODAY)!;
  const r = rebaseJournal({ date: TODAY, base, theirs, mine, changes, subjectName });
  assert.equal(r.kind, "rebased");
  if (r.kind !== "rebased") return;
  assert.equal(polity(r.draft), 3, "the record's rows, with Echo's hour");
  assert.equal(r.draft.reflection, "A slow start, then DPSP went well.");
  assert.deepEqual([r.questions, r.combined], [[], []]);
});

test("a record changed by something other than Echo is left alone: saving the draft still asks before replacing", async () => {
  const s = sample();
  const base = s.journal(TODAY)!;
  const mine: JournalEntry = { ...toDraft(base), reflection: "Mine." };
  const { changes } = await s.say("Today I studied Polity for another hour.");
  // Another device added an hour of Economy at the same time.
  const theirs: JournalEntry = { ...s.journal(TODAY)!, blocks: [...s.journal(TODAY)!.blocks, { subjectId: "economy", hours: 1 }] };
  assert.deepEqual(rebaseJournal({ date: TODAY, base, theirs, mine, changes, subjectName }), { kind: "diverged" });
  // And a record that vanished.
  assert.deepEqual(rebaseJournal({ date: TODAY, base, theirs: null, mine, changes, subjectName }), { kind: "diverged" });
});

test("water typed in, then Echo told 'another litre': both add up on the day's Life draft", async () => {
  const s = sample();
  const baseEntry = s.life(TODAY)!;
  assert.equal(baseEntry.waterLiters, 2.7);
  const base = draftFromEntry(TODAY, baseEntry);
  // Two glasses from Quick Log.
  const mine: LifeDraft = { ...base, numbers: { ...base.numbers, waterLiters: addWater(addWater(base.numbers.waterLiters, 0.25)!, 0.25)! } };
  assert.equal(mine.numbers.waterLiters, "3.2");
  const { changes } = await s.say("I drank another litre of water today.");
  assert.equal(changes[0].additive, true);
  const theirs = draftFromEntry(TODAY, s.life(TODAY)!);
  assert.equal(theirs.numbers.waterLiters, "3.7");

  const r = rebaseLife({ date: TODAY, base, theirs, mine, changes });
  assert.equal(r.kind, "rebased");
  if (r.kind !== "rebased") return;
  assert.equal(r.draft.numbers.waterLiters, "4.2");
  assert.deepEqual(r.questions, []);
  assert.deepEqual(r.combined, ["Water: 3.2 L you entered + 1 L from Echo = 4.2 L"]);
  // Readings the student didn't touch are the record's.
  assert.equal(r.draft.numbers.walkKm, theirs.numbers.walkKm);
  // Something else changed the day too: left alone.
  assert.deepEqual(rebaseLife({ date: TODAY, base, theirs: { ...theirs, numbers: { ...theirs.numbers, walkKm: "9" } }, mine, changes }), { kind: "diverged" });
});

test("what the demo applied, and what an account's server saved, are reconciled; what was already there or failed isn't", async () => {
  const s = sample();
  const said = await s.say("Today I studied Polity for another hour.");
  assert.equal(said.changes.length, 1);
  assert.equal(said.changes[0].label, "Study time · Polity & Governance");
  assert.equal(said.changes[0].after, "3 h");
  assert.deepEqual([said.changes[0].existing, said.changes[0].proposed], [120, 180]);
  // The same report as an account's: a change is fresh once the server saved it, read back or not.
  const as = (state: ActionReport["state"], history: ActionReport["history"] = []) => ({
    ...said.report,
    actions: said.report.actions.map((a) => ({ ...a, state, history })),
  });
  for (const state of ["cloud_synchronized", "content_verified", "conflicted"] as const) assert.equal(landedChanges(said.result, as(state), { account: true }).length, 1, state);
  for (const state of ["already_applied", "failed", "cancelled", "refused"] as const) assert.equal(landedChanges(said.result, as(state), { account: true }).length, 0, state);
  // In the demo, only what was applied to the sample.
  assert.equal(landedChanges(said.result, as("already_applied", ["applied_locally"]), { account: false }).length, 0);
  assert.equal(landedChanges(said.result, as("verified" as ActionReport["state"], ["applied_locally"]), { account: false }).length, 1);
  assert.deepEqual(landedChanges(null, said.report, { account: false }), []);
});

/* ── Echo's saves and the open draft, rule by rule ────────────── */

function change(params: ActionParams, over: Partial<LandedChange> = {}): LandedChange {
  return { proposalId: "p", key: `k-${JSON.stringify(params)}`, module: "x", operation: "create", date: "date" in params ? (params.date as ISODate) : null, params, additive: false, existing: null, proposed: null, label: "", after: null, ...over };
}

test("a Life reading said without 'more' is asked about; one the student set to Echo's own value isn't", () => {
  const base = draftFromEntry(YESTERDAY, { id: "l", date: YESTERDAY, waterLiters: 1 } as never);
  const params = { action: "life.day.apply", date: YESTERDAY, key: "waterLiters", value: 2 } as const;
  const theirs = applyLifeParams(base, params);
  const c = change(params, { existing: 1, proposed: 2 });
  const r = rebaseLife({ date: YESTERDAY, base, theirs, mine: { ...base, numbers: { ...base.numbers, waterLiters: "1.5" } }, changes: [c] });
  assert.equal(r.kind, "rebased");
  if (r.kind !== "rebased") return;
  assert.equal(r.draft.numbers.waterLiters, "1.5", "the student's value until they answer");
  assert.equal(r.questions.length, 1);
  assert.deepEqual(r.questions[0].options.map((o) => o.label), ["Both: 2.5 L", "Echo's: 2 L", "Mine: 1.5 L"]);
  // The student had typed what Echo then saved: no question, the record's value.
  const same = rebaseLife({ date: YESTERDAY, base, theirs, mine: { ...base, numbers: { ...base.numbers, waterLiters: "2" } }, changes: [c] });
  assert.ok(same.kind === "rebased" && same.questions.length === 0 && same.draft.numbers.waterLiters === "2");
  // Words Echo added to the day's note go after the student's own.
  const noteParams = { action: "life.day.apply", date: YESTERDAY, note: "Felt calm." } as const;
  const withNote = applyLifeParams(base, noteParams);
  const n = rebaseLife({ date: YESTERDAY, base, theirs: withNote, mine: { ...base, note: "Long walk." }, changes: [change(noteParams)] });
  assert.ok(n.kind === "rebased");
  if (n.kind === "rebased") assert.equal(n.draft.note, "Long walk. Felt calm.");
});

test("goals and habits are drafts of wanted states: only a draft that now contradicts Echo is asked about", () => {
  const reading = change({ action: "goal.reading.log", goalId: "g1", date: TODAY, value: 40 }, { existing: 30 });
  // The draft says 35 pages in total, Echo saved 40: both, Echo's or mine.
  const q = goalQuestions({ date: TODAY, drafts: { g1: { value: "35" } }, changes: [reading], goalTitle: () => "Read Laxmikanth" });
  assert.equal(q.length, 1);
  assert.deepEqual(q[0].options.map((o) => o.label), ["Both: 45", "Echo's: 40", "Mine: 35"]);
  assert.equal(q[0].holding, "mine");
  // The same total, no draft, or another day: nothing to ask.
  assert.deepEqual(goalQuestions({ date: TODAY, drafts: { g1: { value: "40" } }, changes: [reading] }), []);
  assert.deepEqual(goalQuestions({ date: TODAY, drafts: {}, changes: [reading] }), []);
  assert.deepEqual(goalQuestions({ date: YESTERDAY, drafts: { g1: { value: "35" } }, changes: [reading] }), []);
  // A step Echo marked done that the draft unticked.
  const step = change({ action: "goal.milestone.complete", goalId: "g1", milestoneId: "m1", date: TODAY });
  assert.deepEqual(goalQuestions({ date: TODAY, drafts: { g1: { milestones: { m1: false } } }, changes: [step] }).map((x) => x.options.map((o) => o.id)), [["echo", "mine"]]);
  assert.deepEqual(goalQuestions({ date: TODAY, drafts: { g1: { milestones: { m1: true } } }, changes: [step] }), [], "ticked in both: ticked once");

  const checkin = change({ action: "habit.checkin.set", habitId: "h1", date: TODAY });
  assert.equal(habitQuestions({ date: TODAY, drafts: { h1: false }, changes: [checkin] }).length, 1);
  assert.deepEqual(habitQuestions({ date: TODAY, drafts: { h1: true }, changes: [checkin] }), []);
  assert.deepEqual(habitQuestions({ date: TODAY, drafts: {}, changes: [checkin] }), []);

  const target = change({ action: "roadmap.target.complete", date: TODAY, intent: { planId: "p1", itemId: "i1", expectedStatus: "inProgress", complete: true } as never });
  const w = weeklyQuestions({ date: TODAY, intents: [{ planId: "p1", itemId: "i1", expectedStatus: "inProgress", complete: false } as never], changes: [target] });
  assert.equal(w.length, 1);
  const reopen = w[0].options.find((o) => o.id === "mine")!.resolution;
  assert.ok(reopen.kind === "weekly" && reopen.intent?.expectedStatus === "completed", "marking it not done expects it complete, as Echo left it");
});

test("the day's goal links keep the student's additions and removals, and take every other change in the records", () => {
  // Echo linked g3; the student had added g2 and removed g1 here.
  assert.deepEqual(mergeLinks(["g1"], ["g2"], ["g1", "g3"]).sort(), ["g2", "g3"]);
  // Untouched draft: the records' links.
  assert.deepEqual(mergeLinks(["g1"], ["g1"], ["g1", "g3"]).sort(), ["g1", "g3"]);
  assert.deepEqual(mergeLinks([], [], []), []);
});

test("one question per place: a second save there replaces the first, and study rows keep their place in the day", () => {
  const q = (id: string, title: string) => ({ id, title }) as ReconcileQuestion;
  assert.deepEqual(mergeQuestions([q("a", "1"), q("b", "1")], [q("a", "2")]).map((x) => `${x.id}${x.title}`), ["b1", "a2"]);
  const rows: StudyBlock[] = [{ subjectId: "economy", hours: 1 }, { subjectId: "polity", hours: 1 }, { subjectId: "history", hours: 1 }, { subjectId: "polity", hours: 0.5 }];
  assert.deepEqual(withSubjectRows(rows, "polity", [{ subjectId: "polity", hours: 3 }]).map((b) => `${b.subjectId}:${b.hours}`), ["economy:1", "polity:3", "history:1"]);
  assert.deepEqual(withSubjectRows(rows, "ethics", [{ subjectId: "ethics", hours: 2 }]).at(-1), { subjectId: "ethics", hours: 2 });
});

test("an increment is always more; a creation is more only when its own quantity was said as more", () => {
  const result = {
    clauses: [
      { index: 0, mode: "add", quantities: [{ kind: "duration", value: 120, incremental: false }, { kind: "duration", value: 60, incremental: true }] },
    ],
  } as unknown as EchoResult;
  const p = (value: number, operation: "create" | "increment" | "update" = "create") =>
    ({ operation, source: { clauseIndex: 0 }, delta: { kind: "number", value, unit: "minute" }, proposed: null }) as never;
  assert.equal(saidAsAddition(result, p(60, "increment")), true);
  // "Polity for two hours and History for another hour": each change by its own quantity.
  assert.equal(saidAsAddition(result, p(60)), true);
  assert.equal(saidAsAddition(result, p(120)), false);
  assert.equal(saidAsAddition(result, p(60, "update")), false);
});
