import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { MemoryStorage } from "./memory-storage";
import { batchAccountWrites, setActiveAccount, setStorageBackend } from "@/lib/account/scope";
import { blankChronicleState, useChronicle } from "@/lib/store";
import type { ChronicleData } from "@/lib/types";
import { buildSampleChronicle } from "@/lib/demo/sample-chronicle";
import { EchoAccountRuntime, type EchoHost } from "@/lib/echo/runtime";
import { buildConfirmation, type ConfirmationContract, type ConfirmationItem } from "@/lib/echo/confirmation";
import { snapshotFromStore } from "@/lib/echo/context";
import type { EchoResult } from "@/lib/echo/types";
import type { ActionReport, ExecutionReport } from "@/lib/echo/orchestrator";
import { saveAnnouncement, type EchoViewState, type EngineState, type SaveState } from "@/components/echo/controller";
import { REASON_TEXT } from "@/lib/echo/confirmation";
import { echoExamples } from "@/components/echo/examples";
import { SPEECH_TEXT } from "@/components/echo/labels";
import {
  changeCard,
  choicesKey,
  echoStage,
  engineTrouble,
  orbStateOf,
  outcomeView,
  permissionAsks,
  questionsOf,
  repairRanges,
  reviewStep,
  speechTrouble,
  tellStep,
  type TellStep,
} from "@/components/echo/presentation";
import type { VoicePlan } from "@/components/echo/voice-engine";


/* ════════════════════════════════════════════════════════════════
   PROJECT FLOW — Echo's presentation, checked against its engine
   The stage, step, orb, question, card and outcome the workspace shows
   are pure functions of the controller's state. These tests walk every
   voice state, engine phase and save phase through them, and run real
   requests through the engine on the demo's sample records, so what
   the screen asks is what the engine offered and nothing more.
   ════════════════════════════════════════════════════════════════ */

beforeEach(() => {
  setStorageBackend(new MemoryStorage() as unknown as Storage);
  setActiveAccount(null);
});

const ID = "echo-synthetic:flow";

function demoRuntime(): EchoAccountRuntime {
  useChronicle.setState(blankChronicleState());
  useChronicle.getState().applyCloudSnapshot(buildSampleChronicle(new Date()));
  const host: EchoHost = {
    session: { accountId: () => ID, generation: () => 1 },
    store: useChronicle,
    snapshot: () => snapshotFromStore(useChronicle.getState() as unknown as ChronicleData, ID),
    batchWrites: batchAccountWrites,
    clock: { now: () => new Date().toISOString(), deviceDay: () => new Date().toISOString().slice(0, 10) },
    preferences: () => ({ timeZone: "UTC", weekStart: 1 }),
    switches: { enabled: () => true, killed: () => false },
  };
  return new EchoAccountRuntime(host);
}

async function contractFor(text: string, permissions = { health: false, diary: false }): Promise<{ result: EchoResult; contract: ConfirmationContract }> {
  const result = (await demoRuntime().propose({ requestId: `flow-${text}`, text, permissions })) as EchoResult;
  assert.ok(result && "proposals" in result, `the engine refused "${text}"`);
  return { result, contract: buildConfirmation(result) };
}

type VoiceState = EchoViewState["voice"]["state"];
const plan = { blockers: [], model: null } as unknown as VoicePlan;
const utterance = (over: Partial<NonNullable<EchoViewState["voice"]["utterance"]>> = {}) =>
  ({ id: "u1", requestId: "r1", revision: 0, transcript: "Revised Parliament", heard: "", typed: true, repairs: [], question: null, edited: false, applied: false, repeatOf: null, repeatConfirmed: false, clarifications: [], ...over }) as NonNullable<EchoViewState["voice"]["utterance"]>;

function view(over: { state?: VoiceState; mode?: EchoViewState["mode"]; engine?: EngineState; utterance?: EchoViewState["voice"]["utterance"]; requesting?: boolean; contract?: ConfirmationContract | null; save?: SaveState | null }): EchoViewState {
  return {
    voice: { state: over.state ?? "idle", error: null, notice: null, partial: "", level: { rmsDb: -120, peakDb: -120, clipped: false, speaking: false }, requestingMicrophone: over.requesting ?? false, recordedMs: 0, speechMs: 0, utterance: over.utterance ?? null, holdingAudio: false, microphoneOn: false, following: null },
    mode: over.mode === undefined ? null : over.mode,
    introSeen: true,
    engine: over.engine ?? { phase: "idle" },
    permissions: { health: false, diary: false },
    result: null,
    contract: over.contract ?? null,
    selected: [],
    save: over.save ?? null,
    alias: null,
    interruption: null,
    notice: null,
    announcement: { id: 0, text: "" },
    answer: null,
    followUp: null,
    launch: null,
    panel: null,
    planning: { availability: {}, estimates: {} },
    planReview: null,
  };
}

const someContract = { items: [], approvable: [], groups: [], unresolved: [], notices: [], refused: null, counts: {}, expiresAt: null } as unknown as ConfirmationContract;
const saving: SaveState = { phase: "saving", report: null, refusal: null, saved: [] };
const savedReport = (actions: Partial<ActionReport>[], status: ExecutionReport["status"] = "applied"): SaveState => ({
  phase: "done",
  refusal: null,
  saved: [],
  report: { protocol: "echo.execution/1", batchId: "b", scope: { accountId: ID, generation: 1 }, status, atomic: false, diagnostics: [], actions: actions.map((a, i) => ({ proposalId: `p${i}`, action: null, state: "applied_locally", reasons: [], history: ["applied_locally"], ...a })) as ActionReport[] },
});

/* ── the stage ────────────────────────────────────────────────── */

test("the stage follows the engine: Done only after a save ended, never while it runs", () => {
  assert.equal(echoStage(view({ state: "idle" })), "tell");
  for (const s of ["recording", "paused", "transcribing", "review", "error"] as VoiceState[]) assert.equal(echoStage(view({ state: s })), "tell", s);
  assert.equal(echoStage(view({ state: "proposed", contract: someContract })), "review");
  assert.equal(echoStage(view({ state: "proposed" })), "tell", "no contract, no review");
  assert.equal(echoStage(view({ state: "executing", contract: someContract, save: saving })), "review", "a save in progress is still the review");
  assert.equal(echoStage(view({ state: "done", contract: someContract, save: saving })), "review", "never Done while saving");
  assert.equal(echoStage(view({ state: "done", contract: someContract, save: savedReport([{}]) })), "done");
  assert.equal(echoStage(view({ state: "done", contract: someContract, save: { phase: "failed", report: null, refusal: ["not_approved"], saved: [] } })), "done");
});

test("a review being worked out again stays a review; a first reading is still Tell", () => {
  const proposing = view({ state: "proposing" });
  assert.equal(echoStage(proposing, null), "tell");
  assert.equal(echoStage(proposing, "tell"), "tell");
  assert.equal(echoStage(proposing, "review"), "review");
  assert.equal(echoStage(proposing, "done"), "review", "retrying the rest after a partial save");
});

test("going back to edit the words leaves the review standing, but never mid-save", () => {
  assert.equal(echoStage(view({ state: "proposed", contract: someContract }), "review", true), "tell");
  assert.equal(echoStage(view({ state: "executing", contract: someContract, save: saving }), "review", true), "review");
});

test("the screen's own choices belong to one revision of the words", () => {
  assert.equal(choicesKey(view({})), "");
  assert.equal(choicesKey(view({ utterance: utterance({ requestId: "r9", revision: 2 }) })), "r9:2");
});

/* ── Tell ─────────────────────────────────────────────────────── */

test("Tell's step for every engine phase, with voice offered and chosen", () => {
  const phases: [EngineState, TellStep][] = [
    [{ phase: "idle" }, "voice-check"],
    [{ phase: "probing" }, "voice-check"],
    [{ phase: "unavailable", plan }, "voice-unavailable"],
    [{ phase: "not_installed", plan, status: { id: "m", installed: false, files: [], bytesStored: 0, bytesTotal: 1 } }, "voice-setup"],
    [{ phase: "install_failed", plan, status: null, code: "network_error", message: "" }, "voice-setup"],
    [{ phase: "installing", plan, progress: null }, "voice-download"],
    [{ phase: "loading", plan }, "voice-preparing"],
    [{ phase: "load_failed", plan, code: "model_load_failed", message: "" }, "voice-failed"],
    [{ phase: "ready", plan, device: "wasm", fellBack: false, loadMs: 1 }, "voice-ready"],
  ];
  for (const [engine, step] of phases) assert.equal(tellStep(view({ mode: "voice", engine }), true), step, engine.phase);
});

test("typing is the way in when voice isn't offered; the welcome only when there's a choice to make", () => {
  assert.equal(tellStep(view({ mode: null }), true), "welcome");
  assert.equal(tellStep(view({ mode: null }), false), "compose");
  assert.equal(tellStep(view({ mode: "typed" }), true), "compose");
  // A build without voice never shows a voice step, whatever the mode says.
  assert.equal(tellStep(view({ mode: "voice", engine: { phase: "ready", plan, device: "wasm", fellBack: false, loadMs: 1 } }), false), "compose");
});

test("the microphone's steps appear only while it is really recording, paused or asked for", () => {
  const ready: EngineState = { phase: "ready", plan, device: "wasm", fellBack: false, loadMs: 1 };
  assert.equal(tellStep(view({ mode: "voice", engine: ready, state: "recording", requesting: true }), true), "requesting");
  assert.equal(tellStep(view({ mode: "voice", engine: ready, state: "recording" }), true), "listening");
  assert.equal(tellStep(view({ mode: "voice", engine: ready, state: "paused" }), true), "paused");
  assert.equal(tellStep(view({ mode: "voice", engine: ready, state: "transcribing" }), true), "transcribing");
  for (const s of ["idle", "review", "proposing", "proposed", "executing", "done", "error"] as VoiceState[]) {
    const step = tellStep(view({ mode: "voice", engine: ready, state: s, utterance: utterance({ typed: false, heard: "x" }) }), true);
    assert.notEqual(step, "listening", s);
    assert.notEqual(orbStateOf(step, "voice"), "listening", s);
  }
});

test("words waiting to be checked: the transcript with voice, the composer typed; an error with nothing to check", () => {
  const ready: EngineState = { phase: "ready", plan, device: "wasm", fellBack: false, loadMs: 1 };
  assert.equal(tellStep(view({ mode: "voice", engine: ready, state: "review", utterance: utterance({ typed: false, heard: "Revised Parliament" }) }), true), "transcript");
  assert.equal(tellStep(view({ mode: "typed", state: "review", utterance: utterance() }), true), "compose");
  assert.equal(tellStep(view({ mode: "voice", engine: ready, state: "error" }), true), "mic-error");
  assert.equal(tellStep(view({ mode: "voice", engine: ready, state: "proposing", utterance: utterance() }), true), "interpreting");
});

test("the orb never shows a live microphone where there isn't one, and isn't drawn where it would mislead", () => {
  assert.equal(orbStateOf("welcome", null), "dormant");
  assert.equal(orbStateOf("voice-ready", "voice"), "ready");
  assert.equal(orbStateOf("requesting", "voice"), "requesting");
  assert.equal(orbStateOf("paused", "voice"), "paused");
  for (const s of ["voice-check", "voice-preparing", "transcribing"] as TellStep[]) assert.equal(orbStateOf(s, "voice"), "working", s);
  for (const s of ["voice-setup", "voice-download", "voice-unavailable", "voice-failed", "compose"] as TellStep[]) assert.equal(orbStateOf(s, "voice"), "none", s);
  assert.equal(orbStateOf("interpreting", "typed"), "none");
});

test("spoken corrections are lit where they landed, and only those", () => {
  const text = "Studied three hours of Polity yesterday";
  const ranges = repairRanges(text, [
    { kind: "replace_amount", from: "two hours", to: "three hours" },
    { kind: "add_date", to: "yesterday" },
    { kind: "drop_negated_amount", text: "not two" },
  ] as never);
  assert.deepEqual(ranges.map(([a, b]) => text.slice(a, b)), ["three hours", "yesterday"]);
  assert.deepEqual(repairRanges(text, []), []);
});

/* ── Review, against the engine ──────────────────────────────── */

const MANDATORY =
  "Today I studied two more hours of Polity, completed Fundamental Rights, revised Parliament, drank another litre of water, read thirty more pages of Spectrum and completed my weekly History objective.";

test("a change that needs health readings asks for them first, quoting what was said", async () => {
  const { contract } = await contractFor(MANDATORY);
  const asks = permissionAsks(contract, { health: false, diary: false });
  assert.equal(asks.length, 1);
  assert.equal(asks[0].kind, "health");
  assert.match(asks[0].said ?? "", /water/);
  const state = { ...view({ state: "proposed", contract }), permissions: { health: false, diary: false } };
  const step = reviewStep(state, { skipped: [], declined: [] });
  assert.equal(step.kind, "permission");
  // Declined: the rest is reviewed without it; the change stays out (it isn't approvable).
  const after = reviewStep(state, { skipped: [], declined: ["health"] });
  assert.equal(after.kind, "changes");
  const water = contract.items.find((i) => i.module === "life")!;
  assert.equal(water.approvable, false);
  assert.equal(changeCard(water, "2026-12-03").kind, "permission");
});

test("the diary asks for its own permission, and its words are never quoted before it's given", async () => {
  const { contract } = await contractFor("Write in my diary: Today felt calm and focused.");
  const asks = permissionAsks(contract, { health: false, diary: false });
  assert.equal(asks.length, 1);
  assert.equal(asks[0].kind, "diary");
  assert.equal(asks[0].said, null);
});

test("a name that could be more than one record becomes one question, with only the engine's own choices", async () => {
  const { contract } = await contractFor("Revised Fedralism");
  const qs = questionsOf(contract);
  assert.equal(qs.length, 1);
  const q = qs[0];
  // One near match is a yes-or-no question about it; several are "which one?".
  if (q.options.length === 1) assert.equal(q.heading, `Did you mean ${q.options[0].label}?`);
  else assert.match(q.heading, /^Which topic did you mean\?$/);
  assert.deepEqual(q.options, q.item.options, "the choices are the contract's, unchanged");
  assert.ok(q.options.some((o) => o.label === "Federalism"));
  assert.match(q.why ?? "", /Fedralism/);
  const state = view({ state: "proposed", contract });
  const step = reviewStep(state, { skipped: [], declined: [] });
  assert.equal(step.kind, "question");
  // Left out: the review goes on without it, and Back can return to it.
  assert.equal(reviewStep(state, { skipped: [q.item.changeKey], declined: [] }).kind, "changes");
});

test("an answer is worked out by the engine again, and the question goes once it's settled", async () => {
  const rt = demoRuntime();
  const first = (await rt.propose({ requestId: "flow-q", text: "Revised Fedralism", permissions: { health: false, diary: false } })) as EchoResult;
  const item = buildConfirmation(first).items[0];
  const answered = (await rt.propose({ requestId: "flow-q", text: "Revised Fedralism", permissions: { health: false, diary: false }, clarifications: [{ changeKey: item.changeKey, choice: item.options.find((o) => o.label === "Federalism")!.choice }] })) as EchoResult;
  const contract = buildConfirmation(answered);
  assert.equal(questionsOf(contract).length, 0);
  assert.equal(reviewStep(view({ state: "proposed", contract }), { skipped: [], declined: [] }).kind, "changes");
});

test("while the review is worked out again, it says so rather than showing stale changes", async () => {
  const { contract } = await contractFor("Revised Parliament");
  assert.equal(reviewStep(view({ state: "proposing", contract }), { skipped: [], declined: [] }).kind, "refreshing");
  assert.equal(reviewStep(view({ state: "proposed", contract: null }), { skipped: [], declined: [] }).kind, "refreshing");
});

/* ── the cards ────────────────────────────────────────────────── */

const card = (over: Partial<ConfirmationItem>): ConfirmationItem =>
  ({ proposalId: "p", changeKey: "k", module: "journal", moduleLabel: "Daily Journal", field: { id: "f", label: "Study time" }, action: "journal.day.apply", state: "valid", said: "", date: "2026-12-03", before: "1 h", after: "3 h", fields: [], reasons: [], warnings: [], options: [], dependsOn: [], approvable: true, sensitive: false, operation: "increment", operationText: "Add", delta: "2 h", records: [{ role: "subject", id: "polity", label: "Polity" }], downstream: [], ...over }) as ConfirmationItem;

test("adding to a value says so, with before, after and what's added", () => {
  const c = changeCard(card({}), "2026-12-03");
  assert.equal(c.kind, "increase");
  assert.equal(c.title, "Study time");
  assert.equal(c.record, "Polity");
  assert.equal(c.when, "Today");
  assert.deepEqual(c.values.map((v) => [v.label, v.value]), [["Before", "1 h"], ["After", "3 h"], ["Adding", "+2 h"]]);
});

test("replacing a value is never described as adding to it", () => {
  const c = changeCard(card({ operation: "replace", operationText: "Replace", delta: "2 h" }), "2026-12-03");
  assert.equal(c.kind, "replace");
  assert.equal(c.badge, "Replaces what's there");
  assert.ok(!c.values.some((v) => v.label === "Adding"), JSON.stringify(c.values));
  assert.ok(c.values.some((v) => v.label === "Difference" && v.value === "+2 h"));
  assert.equal(changeCard(card({ operation: "replace", delta: "-30 min" }), "2026-12-03").values.find((v) => v.label === "Difference")?.value, "-30 min");
});

test("new records, completions, things already recorded and unresolved changes each look like what they are", () => {
  assert.equal(changeCard(card({ operation: "create", before: null, after: "Spectrum" }), "x").kind, "new");
  assert.equal(changeCard(card({ operation: "complete", before: null, after: "done" }), "x").kind, "complete");
  assert.equal(changeCard(card({ operation: "append", before: null, after: "Fundamental Rights" }), "x").values[0].label, "Adding");
  assert.equal(changeCard(card({ approvable: false, state: "noop" }), "x").kind, "already");
  assert.equal(changeCard(card({ approvable: false, state: "ambiguous", options: [{ id: "o", label: "A", choice: { kind: "mode", mode: "add" } }] }), "x").kind, "unresolved");
  assert.equal(changeCard(card({ approvable: false, state: "invalid", reasons: [{ code: "date_in_future", text: "" }] }), "x").kind, "blocked");
});

/* ── Done ─────────────────────────────────────────────────────── */

test("the outcome is said only as far as it was verified", () => {
  const demo = outcomeView(savedReport([{ local: "verified" }, { local: "verified" }]), null, true);
  assert.equal(demo.step, "success");
  assert.equal(demo.title, "Your progress is recorded.");
  assert.equal(demo.summary, "2 changes recorded in the demo");
  // A real account whose cloud hasn't confirmed it: saved on this device, never "recorded" as done.
  const pending = outcomeView(savedReport([{ state: "applied_locally", remote: "not_confirmed" }]), null, false);
  assert.equal(pending.step, "pending");
  assert.equal(pending.title, "Saved on this device");
  const verified = outcomeView(savedReport([{ state: "content_verified", history: ["applied_locally", "pending_sync", "cloud_synchronized", "content_verified"] }]), null, false);
  assert.equal(verified.step, "success");
  assert.match(verified.summary, /verified in your account/);
});

test("a partial save lists what's in and what isn't, apart; a failure celebrates nothing", () => {
  const partial = outcomeView(savedReport([{ local: "verified" }, { state: "failed", reasons: ["writer_error"], history: ["failed"] }], "partially_applied"), null, true);
  assert.equal(partial.step, "partial");
  assert.equal(partial.title, "Some changes were saved. Let's review what remains.");
  assert.equal(partial.completed.length, 1);
  assert.equal(partial.remaining.length, 1);
  const failed = outcomeView(savedReport([{ state: "refused", reasons: ["approval_expired"], history: ["refused"] }], "refused"), null, true);
  assert.equal(failed.step, "failed");
  assert.equal(failed.title, "Nothing was saved");
  const refusedBefore = outcomeView({ phase: "failed", report: null, refusal: ["approval_expired"], saved: [] }, null, true);
  assert.equal(refusedBefore.step, "failed");
  assert.ok(refusedBefore.reasons[0].length > 0);
  const nothing = outcomeView(savedReport([{ state: "already_applied", history: ["already_applied"] }], "nothing_to_do"), null, true);
  assert.equal(nothing.step, "nothing");
});

/* ── Done, for a signed-in account ───────────────────────────── */

// A signed-in account's save (report.atomic): what the server did with it, all or nothing.
const accountSave = (actions: Partial<ActionReport>[], status: ExecutionReport["status"] = "applied"): SaveState => {
  const s = savedReport(actions, status);
  return { ...s, report: { ...s.report!, atomic: true } };
};
const SAVED = ["applied_locally", "pending_sync", "cloud_synchronized"] as ActionReport["history"];
const notSaved = (reason: string): Partial<ActionReport> => ({ state: "failed", reasons: [reason as never], history: ["applied_locally", "pending_sync", "failed"] });
const labels = (v: ReturnType<typeof outcomeView>) => [...v.completed, ...v.remaining].map((r) => r.outcome.label);

test("a signed-in account: verified, saved but not read back, and saved with a change elsewhere, each said as far as it went", () => {
  const verified = outcomeView(accountSave([{ state: "content_verified", history: [...SAVED, "content_verified"] }, { state: "content_verified", history: [...SAVED, "content_verified"] }]), null, false);
  assert.equal(verified.step, "success");
  assert.equal(verified.title, "Your progress is recorded.");
  assert.equal(verified.summary, "2 changes verified in your account");
  assert.deepEqual(labels(verified), ["Verified in your account", "Verified in your account"]);

  // The server saved it; the read-back didn't come. In the account, never "on this device".
  const unread = outcomeView(accountSave([{ state: "cloud_synchronized", remote: "not_confirmed", reasons: ["cloud_not_confirmed"], history: SAVED }]), null, false);
  assert.equal(unread.step, "pending");
  assert.equal(unread.title, "Saved to your account");
  assert.match(unread.summary, /saved to your account, not read back yet/);
  assert.deepEqual(labels(unread), ["Saved to your account"]);

  // Saved, and the read-back found the record changed elsewhere at the same time: in, with a look asked for.
  const met = outcomeView(accountSave([{ state: "content_verified", history: [...SAVED, "content_verified"] }, { state: "conflicted", reasons: ["concurrent_change"], history: [...SAVED, "conflicted"] }], "conflicted"), null, false);
  assert.equal(met.step, "attention");
  assert.equal(met.title, "Saved, but a record changed at the same time");
  assert.equal(met.remaining.length, 0, "a conflicted change was saved: it isn't 'not saved yet'");
  assert.equal(met.completed.length, 2);
  assert.equal(met.completed[1].outcome.label, "Saved · needs a look");
  assert.equal(met.completed[1].outcome.tone, "attention");
  assert.match(met.summary, /2 changes saved to your account\. One record changed elsewhere at the same time/);
  assert.notEqual(met.title, "Nothing was saved");
});

test("a signed-in account: a replayed save is already recorded; an unanswered one is unknown, never 'nothing was saved'", () => {
  const replayed = outcomeView(accountSave([{ state: "already_applied", reasons: ["already_applied"], history: ["applied_locally", "pending_sync", "already_applied"] }]), null, false);
  assert.equal(replayed.step, "nothing");
  assert.equal(replayed.title, "Already recorded");
  assert.equal(replayed.summary, "Already in your account: nothing was saved twice");
  assert.deepEqual(labels(replayed), ["Already recorded"]);
  assert.equal(replayed.places.length, 0, "nothing changed this time, so nothing to go and look at");

  const unknown = outcomeView(accountSave([notSaved("commit_unconfirmed")], "failed"), null, false);
  assert.equal(unknown.step, "unconfirmed");
  assert.equal(unknown.title, "Not confirmed yet");
  assert.equal(unknown.summary, "Your account didn't answer, so it isn't known yet whether this saved");
  assert.deepEqual(labels(unknown), ["Not confirmed"]);
  assert.deepEqual(unknown.reasons, [REASON_TEXT.commit_unconfirmed]);
  assert.equal(saveAnnouncement(accountSave([notSaved("commit_unconfirmed")], "failed").report!), "It isn't known yet whether this saved: your account didn't answer. Check again before saving anything else.");
});

test("a signed-in account: every way the server turns a save away is 'Nothing was saved', with why", () => {
  const cases: [string, string][] = [
    ["commit_refused", "Refused"],
    ["commit_out_of_scope", "Refused"],
    ["commit_expired", "Expired"],
    ["account_recovered", "Restored meanwhile"],
    ["commit_conflict", "Changed elsewhere"],
    ["echo_paused", "Paused"],
    ["typed_paused", "Paused"],
    ["voice_paused", "Paused"],
    ["commit_limited", "Paused for now"],
    ["commit_outdated", "Update needed"],
    ["not_saved", "Not saved"],
    ["server_authority_missing", "Not saved"],
  ];
  for (const [reason, label] of cases) {
    const save = accountSave([notSaved(reason), notSaved(reason)], "failed");
    const v = outcomeView(save, null, false);
    assert.equal(v.step, "failed", reason);
    assert.equal(v.title, "Nothing was saved", reason);
    assert.equal(v.summary, "No record changed: none of the 2 changes went in.", reason);
    assert.equal(outcomeView(accountSave([notSaved(reason)], "failed"), null, false).summary, "No record changed.", reason);
    assert.deepEqual(labels(v), [label, label], reason);
    assert.deepEqual(v.reasons, [REASON_TEXT[reason as keyof typeof REASON_TEXT]], reason);
    assert.equal(v.completed.length, 0, reason);
    assert.equal(saveAnnouncement(save.report!), "Nothing was saved.", reason);
  }
  assert.match(REASON_TEXT.commit_expired, /date and time/);
  // Refused before anything was sent (the controls, a restore seen first): the same words.
  const before = outcomeView({ phase: "failed", report: null, refusal: ["echo_paused"], saved: [] }, null, false);
  assert.equal(before.step, "failed");
  assert.equal(before.title, "Nothing was saved");
  assert.deepEqual(before.reasons, [REASON_TEXT.echo_paused]);
});

test("a signed-in account: part in, part left out before the server, and what the screen reader hears", () => {
  const partial = accountSave([{ state: "content_verified", history: [...SAVED, "content_verified"] }, { state: "refused", reasons: ["stale_precondition"], history: ["refused"] }], "partially_applied");
  const v = outcomeView(partial, null, false);
  assert.equal(v.step, "partial");
  assert.equal(v.completed.length, 1);
  assert.equal(v.remaining.length, 1);
  assert.equal(v.summary, "Partly saved: 1 of 2 changes in your account");
  assert.equal(saveAnnouncement(partial.report!), "1 of 2 changes are in your account; the rest weren't saved.");
  const one = accountSave([{ state: "content_verified", history: [...SAVED, "content_verified"] }]);
  assert.equal(saveAnnouncement(one.report!), "1 change recorded in your account.");
  const unread = accountSave([{ state: "cloud_synchronized", remote: "not_confirmed", history: SAVED }]);
  assert.equal(saveAnnouncement(unread.report!), "1 change saved to your account. It hasn't been read back yet.");
  const met = accountSave([{ state: "conflicted", reasons: ["concurrent_change"], history: [...SAVED, "conflicted"] }], "conflicted");
  assert.equal(saveAnnouncement(met.report!), "1 change saved to your account, but a record changed elsewhere at the same time. Have a look at it.");
  assert.equal(saveAnnouncement(accountSave([{ state: "already_applied", history: ["already_applied"] }]).report!), "It was already saved: nothing more to do.");
  // The demo's words are untouched by any of this.
  assert.equal(outcomeView(savedReport([{ local: "verified" }]), null, true).summary, "1 change recorded in the demo");
});

/* ── when voice can't go on ──────────────────────────────────── */

test("troubles are named plainly, and keep the engine's own meaning", () => {
  assert.equal(engineTrouble({ phase: "install_failed", plan, status: null, code: "insufficient_storage", message: "Needs 1 byte" })?.title, "Not enough storage");
  assert.equal(engineTrouble({ phase: "install_failed", plan, status: null, code: "integrity_mismatch", message: "x" })?.title, "A downloaded file didn't check out");
  assert.equal(engineTrouble({ phase: "load_failed", plan, code: "model_load_failed", message: "x" })?.title, "The voice model could not be prepared");
  assert.equal(engineTrouble({ phase: "unavailable", plan: { ...plan, blockers: ["no_wasm_simd"] } as VoicePlan })?.title, "This browser can't run local voice recognition");
  assert.equal(engineTrouble({ phase: "ready", plan, device: "wasm", fellBack: false, loadMs: 1 }), null);
  const denied = speechTrouble("permission_denied");
  assert.equal(denied.title, "Microphone access was denied");
  assert.equal(denied.body, SPEECH_TEXT.permission_denied);
});

/* ── suggestions ──────────────────────────────────────────────── */

test("suggestions name only this account's own records, and each one is a sentence the engine reads", async () => {
  const data = buildSampleChronicle(new Date());
  const examples = echoExamples({ subjects: data.subjects, books: data.books });
  assert.ok(examples.length >= 3, examples.join(" | "));
  const names = new Set([...data.subjects.map((s) => s.name), ...data.subjects.flatMap((s) => s.topics.map((t) => t.name)), ...data.books.map((b) => b.title)]);
  for (const x of examples) {
    assert.ok([...names].some((n) => x.includes(n)), `"${x}" names nothing in the account`);
    const { result, contract } = await contractFor(x, { health: true, diary: false });
    assert.notEqual(result.status, "refused", x);
    assert.notEqual(result.status, "nothing_to_record", x);
    assert.ok(contract.approvable.length > 0 || questionsOf(contract).length > 0, `"${x}" gives nothing to review or answer`);
  }
  assert.deepEqual(echoExamples({ subjects: [], books: [] }), []);
});
