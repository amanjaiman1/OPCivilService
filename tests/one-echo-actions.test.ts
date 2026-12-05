import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { MemoryStorage } from "./memory-storage";
import { setActiveAccount, setStorageBackend } from "@/lib/account/scope";
import { blankChronicleState, useChronicle } from "@/lib/store";
import { buildContext } from "@/lib/continuity/context";
import { correctStudy, echoSaves, rowsOf, undoPlan, type SaveRecords } from "@/lib/continuity/saves";
import { readConversation } from "@/lib/continuity/conversation";
import type { PlanChange } from "@/lib/continuity/planner";
import { EchoOrchestrator } from "@/lib/echo/orchestrator";
import type { SyntheticTarget } from "@/lib/echo/agents/distribution-agent";
import type { EchoResult } from "@/lib/echo/types";
import { changeHolds, plannedOperations, plannedWords } from "@/components/echo/plan-bridge";
import type { ChronicleData, JournalEntry } from "@/lib/types";
import { accountId, ALL_PERMISSIONS, phase03Data, request, snapshotOf, TODAY, YESTERDAY } from "./echo/fixtures";

/* ════════════════════════════════════════════════════════════════
   PROJECT ONE ECHO — Safe Undo and corrections of saved records
   (O12–O19). A save's receipts keep its batch and what it changed,
   as values; undo and corrections are planned changes through Echo's
   own review, execution and read-back, guarded by the record as Echo
   left it. Fixture: Wednesday 25 November 2026.
   ════════════════════════════════════════════════════════════════ */

const ID = accountId("one-echo");
const AT = "2026-11-25T18:31:00+05:30";
const state = () => useChronicle.getState();
const snapshot = () => snapshotOf(state() as unknown as ChronicleData, ID);
const target = (): SyntheticTarget => ({ kind: "synthetic", accountId: ID, store: useChronicle, generation: () => 1 });
const ctx = () => buildContext({ accountId: ID, mode: "cloud", hydrated: true, today: TODAY, permissions: { health: false }, source: state() });
const records = (): SaveRecords => ctx().records;
const saves = () => echoSaves(state().profile.echo?.receipts, records());
const dayOf = (date: string) => state().journal.find((e) => e.date === date) as JournalEntry | undefined;

beforeEach(() => {
  setStorageBackend(new MemoryStorage() as unknown as Storage);
  setActiveAccount(null);
  useChronicle.setState({ ...blankChronicleState(), ...structuredClone(phase03Data()) });
});

let n = 0;
async function say(echo: EchoOrchestrator, text: string) {
  const r = await echo.propose(request(text, { account: ID, permissions: ALL_PERMISSIONS, requestId: `w-${++n}` }), snapshot());
  return confirm(echo, r);
}
async function propose(echo: EchoOrchestrator, changes: PlanChange[], undoOf?: string): Promise<EchoResult> {
  return echo.propose({ ...request(plannedWords(changes), { account: ID, permissions: ALL_PERMISSIONS, requestId: `p-${++n}` }), planned: plannedOperations(changes), ...(undoOf ? { undoOf } : {}) }, snapshot());
}
async function confirm(echo: EchoOrchestrator, r: EchoResult) {
  const ids = r.proposals.filter((p) => p.state === "valid").map((p) => p.proposalId);
  const a = echo.approve(r, ids, AT);
  if ("refused" in a) throw new Error(a.refused);
  return echo.execute(r, a, target(), { now: AT });
}

test("O12 a save's receipts keep its batch and what it changed, as values, and never the words", async () => {
  const echo = new EchoOrchestrator();
  const before = rowsOf(dayOf(TODAY), "polity");
  const report = await say(echo, "Today I studied Polity for 2 hours and completed Judicial Review");
  assert.equal(report.status, "applied");
  const receipts = state().profile.echo?.receipts ?? [];
  const mine = receipts.filter((r) => r.b === report.batchId);
  assert.equal(mine.length, 2);
  const study = mine.flatMap((r) => r.c ?? []).find((c) => c.k === "study");
  assert.ok(study && study.k === "study");
  assert.deepEqual([study.date, study.subjectId, study.before, study.after], [TODAY, "polity", before, [...before, { hours: 2 }]]);
  assert.ok(mine.some((r) => r.c?.some((c) => c.k === "other")), "the topic completion is named, not copied");
  assert.ok(!JSON.stringify(receipts).includes("studied Polity"), "no words are kept");
  // Echo's history: one save, newest first, its parts in words.
  const [save] = saves();
  assert.equal(save.batch, report.batchId);
  assert.deepEqual(save.parts.map((p) => [p.change?.k, p.state, p.reversible]).sort(), [["other", "kept", false], ["study", "asLeft", true]]);
});

test("O13 Safe Undo sets back exactly what the save changed, through Echo's review, and records it as an undo", async () => {
  const echo = new EchoOrchestrator();
  const before = structuredClone(dayOf(TODAY));
  const saved = await say(echo, "Today I studied Polity for 2 hours");
  const plan = undoPlan(saves()[0], records());
  assert.deepEqual([plan.refused, plan.changes.map((c) => c.kind), plan.stays.length], [undefined, ["studyRows"], 0]);
  assert.match(plan.changes[0].label, /^Undo: Polity .* on Wed 25 Nov, from .* to /);
  // Proposing writes nothing.
  const r = await propose(echo, plan.changes, saved.batchId);
  assert.deepEqual(r.proposals.map((p) => [p.action, p.state]), [["journal.day.apply", "valid"]]);
  assert.equal(rowsOf(dayOf(TODAY), "polity").length, rowsOf(before, "polity").length + 1);
  const undone = await confirm(echo, r);
  assert.equal(undone.status, "applied");
  assert.deepEqual(rowsOf(dayOf(TODAY), "polity"), rowsOf(before, "polity"), "the day's Polity is as it was");
  assert.deepEqual(dayOf(TODAY)!.blocks.filter((b) => b.subjectId !== "polity"), before!.blocks.filter((b) => b.subjectId !== "polity"), "nothing else on the day moved");
  assert.ok(plan.changes.every((c) => changeHolds(c, { ...state(), journal: state().journal })), "read back from the records");
  const list = saves();
  assert.equal(list[0].undoOf, saved.batchId, "the undo is a save of its own, said to be one");
  assert.equal(list.find((s) => s.batch === saved.batchId)!.undoneBy, list[0].batch);
  assert.equal(undoPlan(list.find((s) => s.batch === saved.batchId)!, records()).refused, "undone", "and isn't offered twice");
  assert.equal(undoPlan(list[0], records()).refused, "isUndo");
});

test("O14 Undo never overwrites a later change: a day changed since is left alone, and a review that goes stale is refused", async () => {
  const echo = new EchoOrchestrator();
  await say(echo, "Today I studied Polity for 2 hours");
  const first = saves()[0];
  // A later entry on the same subject and day (here, or from another device).
  await say(echo, "Today I studied Polity for another 30 minutes");
  const later = saves().find((s) => s.batch === first.batch)!;
  assert.deepEqual([later.parts[0].state, later.parts[0].reversible], ["changedSince", false]);
  assert.equal(undoPlan(later, records()).refused, "nothingReversible");
  // An undo reviewed, then the record changes before Confirm: Echo's precondition refuses it.
  useChronicle.setState({ ...blankChronicleState(), ...structuredClone(phase03Data()) });
  const saved = await say(echo, "Today I studied Polity for 2 hours");
  const undo = undoPlan(saves()[0], records()).changes;
  const r = await propose(echo, undo, saved.batchId);
  await say(echo, "Today I studied Polity for another 20 minutes");
  const report = await confirm(echo, r);
  assert.ok(report.actions.every((a) => a.state === "refused" && a.reasons.includes("stale_precondition")), JSON.stringify(report.actions.map((a) => [a.state, a.reasons])));
  // The same undo proposed again on the newer records is left out as changed since it was made.
  const again = await propose(echo, undo, saved.batchId);
  assert.ok(again.proposals.every((p) => p.state === "invalid" && p.reasons.includes("changed_since_plan")));
  assert.equal(undoPlan(saves().find((s) => s.batch === saved.batchId)!, records()).refused, "nothingReversible");
});

test("O15 a saved entry's subject, corrected: only Echo's own time moves, the rest of the day stays", async () => {
  const echo = new EchoOrchestrator();
  const before = structuredClone(dayOf(TODAY));
  await say(echo, "Today I studied Polity for 2 hours");
  const fix = correctStudy(saves()[0], { kind: "subject", toSubjectId: "modern-history" }, records(), TODAY);
  assert.ok(fix.ok, JSON.stringify(fix));
  assert.match(fix.understood, /^The 2 h Echo saved on Wed 25 Nov was Modern History, not Polity/);
  assert.deepEqual(fix.changes.map((c) => c.kind === "studyRows" && [c.subjectId, c.rows.reduce((m, r) => m + r.hours, 0)]), [["polity", rowsOf(before, "polity").reduce((m, r) => m + r.hours, 0)], ["modern-history", rowsOf(before, "modern-history").reduce((m, r) => m + r.hours, 0) + 2]]);
  const r = await propose(echo, fix.changes);
  assert.ok(r.proposals.every((p) => p.state === "valid"));
  // The review names each change's subject (the plan's own ids, resolved): never two unnamed "Study time" cards.
  assert.deepEqual(r.proposals.map((p) => p.evidence.entities.map((e) => [e.role, e.id])), [[["subject", "polity"]], [["subject", "modern-history"]]]);
  assert.deepEqual(r.clauses.map((c) => c.entities.map((e) => e.selected?.label)), [["Polity & Governance"], ["Modern History"]]);
  assert.equal((await confirm(echo, r)).status, "applied");
  assert.deepEqual(rowsOf(dayOf(TODAY), "polity"), rowsOf(before, "polity"), "Polity's own earlier time is untouched");
  assert.equal(rowsOf(dayOf(TODAY), "modern-history").reduce((m, r) => m + r.hours, 0), rowsOf(before, "modern-history").reduce((m, r) => m + r.hours, 0) + 2);
  assert.equal(dayOf(TODAY)!.blocks.length, before!.blocks.length + 1, "one entry, never an extra one to compensate");
});

test("O16 a saved entry's duration and its date, corrected; a Focus repeat removed; what can't be corrected is said", async () => {
  const echo = new EchoOrchestrator();
  await say(echo, "Today I studied Polity for 2 hours");
  const minutes = correctStudy(saves()[0], { kind: "minutes", minutes: 40 }, records(), TODAY);
  assert.ok(minutes.ok);
  assert.equal(minutes.understood, "The entry was 40 min, not 2 h.");
  assert.equal((await confirm(echo, await propose(echo, minutes.changes))).status, "applied");
  assert.ok(rowsOf(dayOf(TODAY), "polity").some((r) => Math.abs(r.hours - 40 / 60) < 1e-6));
  // The date: moved from today to yesterday, onto yesterday's own Polity.
  useChronicle.setState({ ...blankChronicleState(), ...structuredClone(phase03Data()) });
  const yBefore = rowsOf(dayOf(YESTERDAY), "polity");
  const tBefore = rowsOf(dayOf(TODAY), "polity");
  await say(echo, "Today I studied Polity for 2 hours");
  const future = correctStudy(saves()[0], { kind: "date", to: "2026-11-30" }, records(), TODAY);
  assert.deepEqual(future.ok ? null : future.reason, "futureDate");
  const date = correctStudy(saves()[0], { kind: "date", to: YESTERDAY }, records(), TODAY);
  assert.ok(date.ok);
  assert.equal((await confirm(echo, await propose(echo, date.changes))).status, "applied");
  assert.deepEqual(rowsOf(dayOf(TODAY), "polity"), tBefore);
  assert.deepEqual(rowsOf(dayOf(YESTERDAY), "polity"), [...yBefore, { hours: 2 }]);
  assert.equal(saves()[0].parts.length, 2, "the correction is a save of its own, of both days");
  // Focus: nothing credited, nothing counted twice.
  useChronicle.setState({ ...blankChronicleState(), ...structuredClone(phase03Data()) });
  await say(echo, "Today I studied Polity for 45 minutes");
  const none = correctStudy(saves()[0], { kind: "focusDuplicate" }, records(), TODAY);
  assert.deepEqual(none.ok ? null : [none.reason, none.href], ["noFocus", "/journal"], "said, with the day's study in the Journal (Focus Mode has no page)");
  // With the same 45 minutes credited by a Focus session: Echo's repeat is taken out, the Focus credit stays.
  useChronicle.setState({ journal: state().journal.map((e) => (e.date === TODAY ? { ...e, focusCredits: [{ id: "fs1@" + TODAY, sessionId: "fs1", subjectId: "polity", minutes: 45, at: AT }] } : e)) });
  const dup = correctStudy(saves()[0], { kind: "focusDuplicate" }, records(), TODAY);
  assert.ok(dup.ok);
  assert.match(dup.understood, /^Focus already credited 45 min of Polity/);
  const polityBefore = rowsOf(dayOf(TODAY), "polity").reduce((m, r) => m + r.hours * 60, 0);
  assert.equal((await confirm(echo, await propose(echo, dup.changes))).status, "applied");
  assert.equal(rowsOf(dayOf(TODAY), "polity").reduce((m, r) => m + r.hours * 60, 0), polityBefore - 45);
  assert.equal(dayOf(TODAY)!.focusCredits?.length, 1);
});

test("O18 a diary entry or a health reading saved through Echo is kept in its history by kind alone, and every link there is a real page", async () => {
  const echo = new EchoOrchestrator();
  const report = await say(echo, "Studied Polity for 2 hours today. I ran 4 km today. Dear diary, I felt anxious about the mains.");
  assert.equal(report.status, "applied", JSON.stringify(report.actions.map((a) => [a.action, a.state, a.reasons])));
  const receipts = state().profile.echo?.receipts ?? [];
  const kept = JSON.stringify(receipts);
  for (const secret of ["anxious", "mains", "4 km", "runKm"]) assert.ok(!kept.includes(secret), `“${secret}” isn't kept`);
  const [save] = saves();
  const words = save.parts.map((p) => p.words);
  assert.ok(words.includes("Added a diary entry") && words.includes("A change to My Health"), words.join(" | "));
  const diary = save.parts.find((p) => p.words === "Added a diary entry")!;
  const health = save.parts.find((p) => p.words === "A change to My Health")!;
  assert.deepEqual([diary.reversible, diary.href, health.reversible, health.href], [false, "/diary", false, "/wellbeing"]);
  // Every page History can send the student to exists in the app.
  const { readdirSync } = await import("node:fs");
  const routes = new Set(readdirSync("src/app/(product)/(app)", { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => `/${d.name}`));
  for (const p of save.parts) if (p.href) assert.ok(routes.has(p.href.split("?")[0]), `${p.words}: ${p.href}`);
});

test("O17 a correction of a save that set a total, or that has moved on, is explained with where to edit it", async () => {
  const echo = new EchoOrchestrator();
  await say(echo, "Today I studied Polity for 2 hours");
  await say(echo, "Today I studied Polity for another 30 minutes");
  const first = saves().find((s) => s.parts.some((p) => p.state === "changedSince"))!;
  const moved = correctStudy(first, { kind: "subject", toSubjectId: "modern-history" }, records(), TODAY);
  assert.deepEqual(moved.ok ? null : [moved.reason, moved.href], ["changedSince", "/journal"]);
  assert.deepEqual(correctStudy(saves()[0], { kind: "subject", toSubjectId: "polity" }, records(), TODAY).ok, false);
  // A save of two subjects: Echo asks which was wrong, and the words it suggests are read as that correction.
  useChronicle.setState({ ...blankChronicleState(), ...structuredClone(phase03Data()) });
  await say(echo, "Today I studied Polity for 2 hours and Economy for 1 hour");
  const two = correctStudy(saves()[0], { kind: "subject", toSubjectId: "modern-history" }, records(), TODAY);
  assert.ok(!two.ok && two.reason === "severalStudy", JSON.stringify(two));
  const suggested = /for example “(.+)”/.exec(two.explain)?.[1] ?? "";
  const subjects = state().subjects.map((s) => ({ id: s.id, name: s.name }));
  const read = readConversation(suggested, TODAY, subjects, { accountId: ID, generation: 1, day: TODAY, at: 0, health: false, about: { kind: "saved", batch: saves()[0].batch } });
  assert.ok(read && read.kind === "correct" && read.correction.kind === "subject" && read.subjectId, `${suggested}: ${JSON.stringify(read)}`);
  const fixed = correctStudy(saves()[0], read.correction as { kind: "subject"; toSubjectId: string }, records(), TODAY, read.subjectId);
  assert.ok(fixed.ok, JSON.stringify(fixed));
});
