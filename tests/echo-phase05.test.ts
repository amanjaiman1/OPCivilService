import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { MemoryStorage } from "./memory-storage";
import { batchAccountWrites, setActiveAccount, setStorageBackend } from "@/lib/account/scope";
import { blankChronicleState, useChronicle } from "@/lib/store";
import type { ChronicleData, JournalEntry } from "@/lib/types";
import { buildSampleChronicle } from "@/lib/demo/sample-chronicle";
import { markDemoMounted } from "@/lib/demo/mode";
import { EchoAccountRuntime, type EchoHost } from "@/lib/echo/runtime";
import { buildConfirmation, type ConfirmationContract } from "@/lib/echo/confirmation";
import { snapshotFromStore } from "@/lib/echo/context";
import { isSyntheticAccount } from "@/lib/echo/config";
import { FIELD_REGISTRY } from "@/lib/echo/registry";
import { productApproved, productModels, MODEL_CATALOGUE } from "@/lib/echo/models/manifest";
import { INSTALL_PROTOCOL, isToInstaller, runInstallWorker, type FromInstaller } from "@/lib/echo/browser/install-worker";
import { WORKLET_SOURCE } from "@/lib/echo/browser/capture-worklet";
import type { ActionProposal, EchoResult } from "@/lib/echo/types";
import type { ActionReport, ExecutionReport } from "@/lib/echo/orchestrator";
import { echoAvailable, echoRollout, echoRuntimeBase } from "@/components/echo/availability";
import { createDemoHost, DEMO_ECHO_ACCOUNT, isolationBreach } from "@/components/echo/demo-host";
import { dayLabel, outcomeOf, refusalText, saveHeadline, SPEECH_TEXT, storageSize } from "@/components/echo/labels";
import { draftOf, focusOverlap, withPrerequisites, withoutDependents } from "@/components/echo/controller";
import { planVoice } from "@/components/echo/voice-engine";
import { resolveEchoMode } from "../scripts/echo-runtime.mjs";

/* ════════════════════════════════════════════════════════════════
   PROJECT ECHO — Phase 05: the workspace in the app, demo only
   Where Echo is offered (and that anything unexpected means nowhere),
   the demo host's isolation, the words outcomes are given (the demo
   never claims a cloud), what selecting does to dependencies, the
   voice plan and the download worker's refusal of unapproved models,
   the engine fixes found by the browser tests, and Focus's records
   staying out of Echo's reach.
   ════════════════════════════════════════════════════════════════ */

const root = resolve(__dirname, "..");
const ENV = process.env.NEXT_PUBLIC_ECHO_MODE;

beforeEach(() => {
  setStorageBackend(new MemoryStorage() as unknown as Storage);
  setActiveAccount(null);
  markDemoMounted(false);
  if (ENV === undefined) delete process.env.NEXT_PUBLIC_ECHO_MODE;
  else process.env.NEXT_PUBLIC_ECHO_MODE = ENV;
});

/* ── where Echo is offered ───────────────────────────────────── */

test("the rollout is on, demo or off, and anything else, a typo included, is off", () => {
  assert.equal(echoRollout("demo"), "demo");
  assert.equal(echoRollout("on"), "on");
  for (const v of ["off", "On", "ON", "Demo", "demo ", "on ", "true", "all", "", undefined]) assert.equal(echoRollout(v), "off", String(v));
  // The demo rollout: only the demo, never a real account.
  assert.equal(echoAvailable("demo", "demo"), true);
  assert.equal(echoAvailable("cloud", "demo"), false);
  assert.equal(echoAvailable("local", "demo"), false);
  assert.equal(echoAvailable("demo", "off"), false);
  assert.equal(echoAvailable("cloud", "off"), false);
  // On: the demo and signed-in accounts (their runtime controls decide the rest); never a local-only account,
  // which has no server to authorise a save or keep its receipts.
  assert.equal(echoAvailable("demo", "on"), true);
  assert.equal(echoAvailable("cloud", "on"), true);
  assert.equal(echoAvailable("local", "on"), false);
});

test("a build resolves its mode from the owner's setting, else the deployment: off in production", () => {
  assert.deepEqual(resolveEchoMode(undefined, "production"), { mode: "off", warning: null });
  assert.deepEqual(resolveEchoMode(undefined, "preview"), { mode: "demo", warning: null });
  assert.deepEqual(resolveEchoMode(undefined, "local"), { mode: "demo", warning: null });
  assert.deepEqual(resolveEchoMode("demo", "production"), { mode: "demo", warning: null });
  assert.deepEqual(resolveEchoMode("off", "preview"), { mode: "off", warning: null });
  // "on" only when the owner sets it: never a default, in any deployment.
  assert.deepEqual(resolveEchoMode("on", "production"), { mode: "on", warning: null });
  for (const d of ["production", "preview", "local"] as const) assert.notEqual(resolveEchoMode(undefined, d).mode, "on", d);
  for (const typo of ["dmeo", "ON", "true", "everyone"]) {
    const r = resolveEchoMode(typo, "preview");
    assert.equal(r.mode, "off", typo);
    assert.match(r.warning ?? "", /isn't "on", "demo" or "off"/);
  }
});

test("the speech runtime's path is taken only in its exact shape, else voice is unavailable", () => {
  assert.equal(echoRuntimeBase("/echo-runtime/4330d397379b"), "/echo-runtime/4330d397379b");
  for (const bad of ["", "/echo-runtime/../x", "https://cdn.example/echo-runtime/4330d397379b", "/echo-runtime/4330d397379", undefined]) assert.equal(echoRuntimeBase(bad), "", String(bad));
});

/* ── the demo host ───────────────────────────────────────────── */

test("the demo host is isolated or refuses: every breach is named, and each turns Echo off", () => {
  delete process.env.NEXT_PUBLIC_ECHO_MODE;
  assert.equal(isolationBreach("demo"), "echo_off_in_this_build");
  process.env.NEXT_PUBLIC_ECHO_MODE = "demo";
  assert.equal(isolationBreach("cloud"), "not_the_demo");
  assert.equal(isolationBreach("demo"), "demo_flag_gone");
  markDemoMounted(true);
  assert.equal(isolationBreach("demo"), null);
  setActiveAccount("a-real-account");
  assert.equal(isolationBreach("demo"), "an_account_is_active");
  setActiveAccount(null);
  const host = createDemoHost({ mode: () => "demo", permissions: () => ({ health: false, diary: false }), generation: () => 1 });
  assert.equal(host.session.accountId(), DEMO_ECHO_ACCOUNT);
  assert.ok(isSyntheticAccount(DEMO_ECHO_ACCOUNT));
  assert.deepEqual([host.switches!.enabled(), host.switches!.killed()], [true, false]);
  // The demo has no cloud: nothing to flush, nothing to read back from one.
  assert.equal(host.flush, undefined);
  assert.equal(host.readRemote, undefined);
  setActiveAccount("a-real-account");
  assert.equal(host.session.accountId(), null);
  assert.deepEqual([host.switches!.enabled(), host.switches!.killed()], [false, true]);
});

test("without health permission the demo host gives Echo no health readings at all", () => {
  process.env.NEXT_PUBLIC_ECHO_MODE = "demo";
  markDemoMounted(true);
  useChronicle.setState(blankChronicleState());
  useChronicle.getState().applyCloudSnapshot(buildSampleChronicle(new Date()));
  let health = false;
  const host = createDemoHost({ mode: () => "demo", permissions: () => ({ health, diary: false }), generation: () => 1 });
  assert.equal(host.snapshot().lifeLog?.length ?? 0, 0);
  health = true;
  assert.ok((host.snapshot().lifeLog?.length ?? 0) > 0);
});

test("the mandatory sentence, saved through the demo host, is applied and read back on the device, never in a cloud", async () => {
  process.env.NEXT_PUBLIC_ECHO_MODE = "demo";
  markDemoMounted(true);
  useChronicle.setState(blankChronicleState());
  useChronicle.getState().applyCloudSnapshot(buildSampleChronicle(new Date()));
  const host = createDemoHost({ mode: () => "demo", permissions: () => ({ health: true, diary: false }), generation: () => 1 });
  const rt = new EchoAccountRuntime(host);
  const r = (await rt.propose({
    requestId: "p5-mandatory",
    text: "Today I studied two more hours of Polity, completed Fundamental Rights, revised Parliament, drank another litre of water, read thirty more pages of Spectrum and completed my weekly History objective.",
    permissions: { health: true, diary: false },
  })) as EchoResult;
  const contract = buildConfirmation(r);
  assert.equal(contract.approvable.length, 6, JSON.stringify(contract.items.map((i) => [i.field.label, i.state, i.reasons.map((x) => x.code)])));
  const approval = rt.approve(r, contract.approvable);
  const report = (await rt.execute(r, approval as never)) as ExecutionReport;
  assert.equal(report.status, "applied");
  for (const a of report.actions) {
    assert.ok(a.history.includes("applied_locally"), a.proposalId);
    assert.equal(a.local, "verified");
    assert.equal(a.remote, "not_available");
    assert.equal(outcomeOf(a, true).label, "Recorded in demo");
  }
  assert.equal(saveHeadline(report, true).title, "6 changes recorded in the demo");
  const s = useChronicle.getState() as unknown as ChronicleData;
  assert.equal(s.books.find((b) => b.id === "book-spectrum")?.currentPage, 242);
});

/* ── the words for outcomes ──────────────────────────────────── */

const action = (over: Partial<ActionReport>): ActionReport => ({ proposalId: "p", action: null, state: "applied_locally", reasons: [], history: ["applied_locally"], ...over });

test("outcomes say only as much as was verified: the demo never claims a cloud, a device never claims a sync", () => {
  assert.equal(outcomeOf(action({ local: "verified", remote: "not_available" }), true).label, "Recorded in demo");
  assert.equal(outcomeOf(action({ local: "verified", remote: "not_available" }), false).label, "Saved on this device");
  assert.equal(outcomeOf(action({ remote: "not_confirmed" }), false).label, "Waiting to sync");
  assert.equal(outcomeOf(action({ state: "pending_sync" }), false).label, "Waiting to sync");
  assert.equal(outcomeOf(action({ state: "content_verified" }), false).label, "Verified in your account");
  assert.equal(outcomeOf(action({ state: "conflicted", reasons: ["concurrent_change"] }), false).tone, "problem");
  assert.equal(outcomeOf(action({ state: "verification_failed", reasons: ["content_mismatch"] }), true).label, "Didn't read back as approved");
  const partial = { status: "partially_applied", actions: [action({}), action({ state: "failed", reasons: ["writer_error"] })] } as unknown as ExecutionReport;
  assert.equal(saveHeadline(partial, true).title, "Partly saved: 1 of 2 changes");
  for (const code of Object.keys(SPEECH_TEXT)) assert.ok(SPEECH_TEXT[code as keyof typeof SPEECH_TEXT].length > 10, code);
  assert.match(refusalText("approval_expired"), /expired/);
  assert.match(refusalText("stale_proposals"), /Read it again/);
  assert.equal(refusalText("nonsense"), "It wasn't saved.");
  assert.equal(dayLabel("2026-12-01", "2026-12-01"), "Today");
  assert.equal(dayLabel("2026-11-30", "2026-12-01"), "Yesterday");
  assert.equal(storageSize(10_737_418_240), "10.7 GB");
  assert.equal(storageSize(79_381_170), "79.4 MB");
});

/* ── selecting ───────────────────────────────────────────────── */

test("ticking a change ticks what it builds on; unticking takes what builds on it", () => {
  const item = (id: string, dependsOn: string[] = []) => ({ proposalId: id, dependsOn, approvable: true });
  const c = { items: [item("topic"), item("complete", ["topic"]), item("water")], approvable: ["topic", "complete", "water"] } as unknown as ConfirmationContract;
  assert.deepEqual(withPrerequisites(["complete"], c), ["topic", "complete"]);
  assert.deepEqual(withoutDependents(["topic", "complete", "water"], "topic", c), ["water"]);
  assert.deepEqual(withoutDependents(["topic", "complete", "water"], "complete", c), ["topic", "water"]);
});

test("Focus's minutes for the same day and subject are found, from the journal Echo already reads", () => {
  const journal = [{ date: "2026-12-01", blocks: [], totalHours: 0, focusCredits: [{ sessionId: "s1", subjectId: "polity", minutes: 45 }, { sessionId: "s2", subjectId: "economy", minutes: 20 }] }] as unknown as JournalEntry[];
  const p = (subjectId: string, date = "2026-12-01") => ({ params: { action: "journal.day.apply", date, studyMinutes: { subjectId, minutes: 30, mode: "append-row" } } }) as unknown as ActionProposal;
  assert.equal(focusOverlap(p("polity"), journal), 45);
  assert.equal(focusOverlap(p("polity", "2026-11-30"), journal), 0);
  assert.equal(focusOverlap(p("ethics"), journal), 0);
});

test("Echo never writes Focus's records: no registered field or writer names them", () => {
  for (const f of FIELD_REGISTRY) {
    const path = f.storage?.path ?? "";
    assert.ok(!/focusCredits|profile\.focus|^focus\./.test(path) && !/^focus\./.test(f.id), `${f.id} → ${path}`);
  }
  const adapters = readFileSync(resolve(root, "src/lib/echo/actions/adapters.ts"), "utf8");
  assert.doesNotMatch(adapters, /focusCredits|profile\.focus/);
});

/* ── voice ───────────────────────────────────────────────────── */

test("only the product-approved model is planned, and a build without the runtime offers typing only", () => {
  assert.deepEqual(productModels().map((m) => m.id), ["whisper-base-int8"]);
  assert.ok(MODEL_CATALOGUE.filter((m) => !productApproved(m)).every((m) => m.product.approved === false && m.product.reason.length > 0));
  const report = { storage: { quotaBytes: 1e10, usageBytes: 1e6 }, webgpu: { api: false } } as never;
  const plan = planVoice(report, "", true);
  assert.equal(plan.available, false);
  assert.deepEqual(plan.blockers, ["no_runtime_in_build"]);
  assert.equal(plan.model?.id, "whisper-base-int8");
});

test("the download worker refuses any model the app doesn't offer, before touching the network", async () => {
  const sent: FromInstaller[] = [];
  let listener: ((e: { data: unknown }) => void) | null = null;
  let fetched = 0;
  runInstallWorker(
    { postMessage: (m) => sent.push(m), addEventListener: (_t, l) => (listener = l) },
    { store: {} as never, hasher: {} as never, fetcher: { get: async () => { fetched++; throw new Error("no network here"); } } },
  );
  const msg = { protocol: INSTALL_PROTOCOL, type: "install", requestId: "r1", modelId: "whisper-small-int8" };
  assert.ok(isToInstaller(msg));
  assert.ok(!isToInstaller({ ...msg, protocol: "echo.install/0" }));
  listener!({ data: msg });
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(sent[0]?.type, "error");
  assert.equal((sent[0] as { code: string }).code, "not_approved");
  assert.equal(fetched, 0);
});

test("the microphone's worklet is one self-contained script, served from the app's own origin", () => {
  assert.match(WORKLET_SOURCE, /registerProcessor\("echo-capture"/);
  assert.doesNotMatch(WORKLET_SOURCE, /\bimport\b|fetch\(|postMessage\([^)]*location/);
  const engine = readFileSync(resolve(root, "src/components/echo/voice-engine.ts"), "utf8");
  assert.match(engine, /capture-worklet\.js/);
});

test("the screen's draft is the session's utterance, except when idle (a saved entry set aside)", () => {
  const u = { id: "u1" } as never;
  assert.equal(draftOf({ voice: { state: "idle", utterance: u } } as never), null);
  assert.equal(draftOf({ voice: { state: "review", utterance: u } } as never), u);
});

/* ── engine fixes found in the browser ───────────────────────── */

function demoRuntime(): EchoAccountRuntime {
  useChronicle.setState(blankChronicleState());
  useChronicle.getState().applyCloudSnapshot(buildSampleChronicle(new Date()));
  const ID = "echo-synthetic:p5";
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

test("answering which topic a near spelling meant gives a change that can be saved (it used to throw)", async () => {
  const rt = demoRuntime();
  for (const text of ["Revised Fedralism", "Completed Fundamentl Rights"]) {
    const first = (await rt.propose({ requestId: `q-${text}`, text, permissions: { health: false, diary: false } })) as EchoResult;
    const asked = first.proposals[0];
    assert.equal(asked.state, "ambiguous", text);
    const again = (await rt.propose({ requestId: `q-${text}`, text, permissions: { health: false, diary: false }, clarifications: [{ changeKey: asked.changeKey, choice: asked.options[0].choice }] })) as EchoResult;
    const answered = again.proposals[0];
    assert.equal(answered.state, "valid", text);
    assert.ok(answered.params, text);
  }
});

test("a day written before ids and sleep sources were settled still reads back as approved", async () => {
  const rt = demoRuntime();
  const today = new Date().toISOString().slice(0, 10);
  // As an older record would be: another id, hours without a source.
  useChronicle.setState((s) => ({ lifeLog: s.lifeLog.map((l) => (l.date === today ? { ...l, id: `l-${today}`, sleepHoursSource: undefined } : l)) }) as never);
  const r = (await rt.propose({ requestId: "legacy-water", text: "Today I drank another litre of water", permissions: { health: true, diary: false } })) as EchoResult;
  const ids = r.proposals.filter((p) => p.state === "valid").map((p) => p.proposalId);
  assert.equal(ids.length, 1);
  const report = (await rt.execute(r, rt.approve(r, ids) as never)) as ExecutionReport;
  assert.equal(report.actions[0].local, "verified", JSON.stringify(report.actions[0]));
});
