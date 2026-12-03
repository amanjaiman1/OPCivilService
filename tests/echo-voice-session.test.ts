import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { MemoryStorage } from "./memory-storage";
import { setActiveAccount, setStorageBackend } from "@/lib/account/scope";
import { blankChronicleState, useChronicle } from "@/lib/store";
import type { ChronicleData } from "@/lib/types";
import { EchoOrchestrator } from "@/lib/echo/orchestrator";
import type { SyntheticTarget } from "@/lib/echo/agents/distribution-agent";
import type { EchoApproval } from "@/lib/echo/actions/protocol";
import type { AccountScope, EchoRequest, EchoResult } from "@/lib/echo/types";
import { SpeechError, type SpeechErrorCode, type TranscriptSegment } from "@/lib/echo/speech/contracts";
import type { JobResult, TranscribeJob } from "@/lib/echo/speech/client";
import { VoiceSession, type AudioCapturePort, type RecognizerPort, type VoiceSettings } from "@/lib/echo/session/voice-session";
import { applyCorrections } from "@/lib/echo/session/corrections";
import { accountId, NOW, snapshotOf, syntheticData, TODAY, YESTERDAY, ZONE } from "./echo/fixtures";

/* ════════════════════════════════════════════════════════════════
   PROJECT ECHO — the voice session
   From the microphone button to a change in the records, with a fake
   microphone and a fake recogniser (the real ones are exercised by the
   lab's browser test and the audio benchmarks) and the real agents,
   store and trusted actions on a synthetic account. Covers when the
   microphone is on, what audio is kept, spoken repairs, edits,
   request ids, locking after apply, repeats, account switches,
   limits, failures, and the four mandatory reconciliation demos.
   ════════════════════════════════════════════════════════════════ */

const A = accountId("voice-a");
const B = accountId("voice-b");
const ref = { now: NOW, timeZone: ZONE, weekStart: 1 as const };

class FakeCapture implements AudioCapturePort {
  starts = 0;
  stops = 0;
  live = false;
  fail: SpeechErrorCode | null = null;
  private handlers: Parameters<AudioCapturePort["start"]>[0] | null = null;
  async start(h: Parameters<AudioCapturePort["start"]>[0]) {
    this.starts++;
    if (this.fail) throw new SpeechError(this.fail);
    this.handlers = h;
    this.live = true;
  }
  stop() {
    if (this.live) this.stops++;
    this.live = false;
    this.handlers = null;
  }
  /** Delivers audio as a microphone would: 48 kHz blocks. */
  feed(kind: "speech" | "silence", seconds: number, rate = 48000) {
    const n = Math.round(seconds * rate);
    for (let at = 0; at < n && this.handlers; at += 4096) {
      const block = Float32Array.from({ length: Math.min(4096, n - at) }, (_, i) => (kind === "speech" ? 0.3 * Math.sin((2 * Math.PI * 220 * (at + i)) / rate) * (1 + 0.5 * Math.sin((2 * Math.PI * 3 * (at + i)) / rate)) : 0));
      this.handlers.onAudio(block, rate);
    }
  }
  disconnect() {
    const h = this.handlers;
    this.live = false;
    this.handlers = null;
    h?.onEnded("device_disconnected");
  }
}

class FakeRecognizer implements RecognizerPort {
  jobs: TranscribeJob[] = [];
  cancelled: string[] = [];
  generation = 0;
  /** What the next final windows "say", in order. */
  texts: string[] = [];
  failNext: SpeechErrorCode | null = null;
  async transcribe(job: TranscribeJob): Promise<JobResult> {
    this.jobs.push({ ...job, audio: job.audio.slice() });
    if (this.failNext) {
      const code = this.failNext;
      this.failNext = null;
      throw new SpeechError(code);
    }
    const text = job.final ? (this.texts.shift() ?? "") : "(partial)";
    job.onPartial?.(text);
    const segment: TranscriptSegment = { windowIndex: job.windowIndex, text, startMs: job.startMs, endMs: job.endMs, final: job.final, language: "en", languageProbability: 0.98, noSpeechProbability: 0.01, score: 0.9, repetition: false };
    return { segment, timings: { featuresMs: 1, encoderMs: 2, decoderMs: 3, steps: 4, totalMs: 6, audioMs: (job.audio.length / 16000) * 1000 } };
  }
  cancelRecording(id: string, code: "cancelled" | "account_changed" = "cancelled") {
    this.cancelled.push(`${id}:${code}`);
  }
  setGeneration(g: number) {
    this.generation = g;
  }
}

/** The orchestrator, with every request it is given kept for inspection. */
class SpyEcho {
  readonly echo = new EchoOrchestrator();
  requests: EchoRequest[] = [];
  propose(request: EchoRequest, snapshot: Parameters<EchoOrchestrator["propose"]>[1], options?: Parameters<EchoOrchestrator["propose"]>[2]) {
    this.requests.push(request);
    return this.echo.propose(request, snapshot, options);
  }
  approve(result: EchoResult, ids: string[], at: string) {
    return this.echo.approve(result, ids, at);
  }
}

const state = () => useChronicle.getState() as unknown as ChronicleData;
const polity = (date: string) => (state().journal.find((j) => j.date === date)?.blocks ?? []).filter((b) => b.subjectId === "polity").reduce((a, b) => a + b.hours * 60, 0);

beforeEach(() => {
  setStorageBackend(new MemoryStorage() as unknown as Storage);
  setActiveAccount(null);
  useChronicle.setState({ ...blankChronicleState(), ...structuredClone(syntheticData("medium")) });
});

function harness(settings: Partial<VoiceSettings> = {}) {
  const capture = new FakeCapture();
  const recognizer = new FakeRecognizer();
  const spy = new SpyEcho();
  let scope: AccountScope | null = { accountId: A, generation: 1 };
  let now = 1_000_000;
  const clock = { now: () => now };
  const session = new VoiceSession({
    capture,
    recognizer,
    echo: spy,
    scope: () => scope,
    snapshot: () => snapshotOf(state(), scope?.accountId ?? A),
    reference: () => ref,
    permissions: () => ({ health: true, diary: false }),
    settings: { partialEveryMs: 1e9, ...settings },
    clock,
  });
  const executor = {
    calls: 0,
    async execute(result: EchoResult, approval: EchoApproval) {
      this.calls++;
      const target: SyntheticTarget = { kind: "synthetic", accountId: scope!.accountId, store: useChronicle, generation: () => scope?.generation ?? -1 };
      const report = await spy.echo.execute(result, approval, target);
      return { applied: report.actions.some((a) => a.history.includes("applied_locally")), report };
    },
  };
  /** Records `text` as if spoken: a second of speech between silences. */
  const say = async (text: string) => {
    recognizer.texts.push(text);
    await session.start();
    capture.feed("silence", 0.5);
    capture.feed("speech", 1.2);
    capture.feed("silence", 0.5);
    await session.stop();
    return session.view();
  };
  const proposeAndApply = async () => {
    const result = await session.propose();
    assert.ok(result, `nothing proposed (${session.state})`);
    const valid = result.proposals.filter((p) => p.state === "valid").map((p) => p.proposalId);
    const approval = session.approve(valid, "pointer", "2026-11-25T13:05:00.000Z");
    if ("refused" in approval) throw new Error(`approval refused: ${approval.refused}`);
    const report = await session.execute(approval, executor);
    return { result, report };
  };
  return {
    session,
    capture,
    recognizer,
    spy,
    executor,
    say,
    proposeAndApply,
    setScope: (s: AccountScope | null) => (scope = s),
    advance: (ms: number) => (now += ms),
  };
}

const valid = (r: EchoResult | null) => (r?.proposals ?? []).filter((p) => p.state === "valid");
const num = (v: { kind: string; value?: unknown } | null) => (v && v.kind === "number" ? (v.value as number) : null);

/* ── the microphone and the audio ──────────────────────────── */

test("the microphone opens on start and closes on stop; only 16 kHz windows reach the recogniser; the audio is then dropped", async () => {
  const h = harness();
  assert.equal(h.capture.starts, 0, "nothing on construction");
  h.recognizer.texts.push("I studied Polity for two hours.");
  await h.session.start();
  assert.equal(h.capture.live, true);
  assert.equal(h.session.view().microphoneOn, true);
  h.capture.feed("silence", 0.5);
  h.capture.feed("speech", 1.5);
  h.capture.feed("silence", 0.5);
  assert.ok(h.session.view().holdingAudio);
  assert.ok(Math.abs(h.session.view().recordedMs - 2500) < 100);
  await h.session.stop();
  const v = h.session.view();
  assert.equal(h.capture.live, false);
  assert.equal(v.microphoneOn, false);
  assert.equal(v.holdingAudio, false, "the audio is gone once transcribed");
  assert.equal(v.state, "review");
  assert.equal(v.utterance?.transcript, "I studied Polity for two hours.");
  const finals = h.recognizer.jobs.filter((j) => j.final);
  assert.equal(finals.length, 1);
  assert.ok(finals[0].audio.length <= 2.6 * 16000 && finals[0].audio.length >= 1.5 * 16000, `window of ${finals[0].audio.length} samples`);
  assert.equal(h.recognizer.generation, 1);
});

test("silence alone never reaches the recogniser", async () => {
  const h = harness();
  await h.session.start();
  h.capture.feed("silence", 2);
  await h.session.stop();
  assert.equal(h.recognizer.jobs.length, 0);
  assert.equal(h.session.view().error, "no_speech");
  assert.equal(h.session.view().holdingAudio, false);
});

test("partial transcripts are asked for while someone speaks, and only shown", async () => {
  const h = harness({ partialEveryMs: 0 });
  h.recognizer.texts.push("final words");
  await h.session.start();
  h.capture.feed("speech", 1);
  await new Promise((r) => setImmediate(r));
  assert.ok(h.recognizer.jobs.some((j) => !j.final && j.windowIndex === -1));
  assert.equal(h.session.view().partial, "(partial)");
  await h.session.stop();
  assert.equal(h.session.view().utterance?.transcript, "final words");
  assert.equal(h.session.view().partial, "");
});

test("cancel, pause, a lost device and a refused microphone: what each keeps", async () => {
  const h = harness();
  await h.session.start();
  h.capture.feed("speech", 1);
  h.session.cancel();
  assert.deepEqual([h.capture.live, h.session.state, h.session.view().holdingAudio, h.session.view().utterance], [false, "idle", false, null]);
  assert.ok(h.recognizer.cancelled.some((c) => c.endsWith(":cancelled")));
  // Pause releases the microphone and keeps the audio; resume asks for it again.
  h.recognizer.texts.push("two hours of polity");
  await h.session.start();
  h.capture.feed("speech", 0.8);
  h.session.pause();
  assert.deepEqual([h.capture.live, h.session.state, h.session.view().holdingAudio], [false, "paused", true]);
  await h.session.resume();
  assert.equal(h.capture.live, true);
  assert.equal(h.capture.starts, 3);
  h.capture.feed("speech", 0.5);
  h.capture.feed("silence", 0.5);
  await h.session.stop();
  assert.equal(h.session.view().utterance?.transcript, "two hours of polity");
  // The device goes away mid-sentence: what was said is still transcribed.
  h.recognizer.texts.push("one hour of economy");
  await h.session.start();
  h.capture.feed("speech", 1);
  h.capture.disconnect();
  await new Promise((r) => setImmediate(r));
  assert.equal(h.session.view().notice, "device_disconnected");
  assert.equal(h.session.view().utterance?.transcript, "one hour of economy");
  // The browser refuses the microphone.
  h.capture.fail = "permission_denied";
  await h.session.start();
  assert.deepEqual([h.session.state, h.session.view().error, h.session.view().microphoneOn, h.session.view().holdingAudio], ["error", "permission_denied", false, false]);
});

test("a recording stops by itself at its limit", async () => {
  const h = harness({ maxRecordingMs: 1500 });
  h.recognizer.texts.push("long talk");
  await h.session.start();
  h.capture.feed("speech", 3);
  await new Promise((r) => setImmediate(r));
  assert.equal(h.session.view().notice, "max_duration");
  assert.equal(h.capture.live, false);
  assert.equal(h.session.view().utterance?.transcript, "long talk");
});

/* ── the transcript ────────────────────────────────────────── */

test("spoken repairs: in one breath, in a follow-up recording, and as a question when the target is unclear", async () => {
  const h = harness();
  let v = await h.say("I studied Polity for four hours, actually make it three and a half hours.");
  assert.equal(v.utterance?.transcript, "I studied Polity for three and a half hours.");
  assert.equal(v.utterance?.repairs.length, 1);
  // A draft, then a second recording that corrects it: the same utterance changes.
  v = await h.say("Aaj maine Economy fifty minutes padhi.");
  const id = v.utterance!.id;
  v = await h.say("Actually fifty nahi, fifteen minutes.");
  assert.equal(v.utterance?.id, id);
  assert.equal(v.utterance?.transcript, "Aaj maine Economy fifteen minutes padhi.");
  assert.equal(v.utterance?.revision, 1);
  v = await h.say("Actually teen ghante nahi, dhaai ghante.");
  assert.notEqual(v.utterance?.id, id, "nothing to repair in the draft: a new utterance");
  // Two amounts and "make it three": which one?
  v = await h.say("Two hours of polity and one hour of economy.");
  v = await h.say("Actually make it three.");
  assert.deepEqual(v.utterance?.question?.candidates, ["Two hours", "one hour"]);
  h.session.answerRepair("one hour");
  assert.equal(h.session.view().utterance?.transcript, "Two hours of polity and three hour of economy.");
  // Cancelling a repair recording brings the draft back as it was.
  await h.session.start();
  h.capture.feed("speech", 0.5);
  h.session.cancel();
  assert.equal(h.session.view().utterance?.transcript, "Two hours of polity and three hour of economy.");
  assert.equal(h.session.state, "review");
});

test("corrections never guess: an addition isn't a repair, and a cue with nothing to change changes nothing", () => {
  assert.equal(applyCorrections("I studied Polity for two hours.", "Actually, I also studied Economy for one hour.", ref).kind, "none");
  assert.equal(applyCorrections("", "Maine aaj Economy padhi, actually fifty nahi, fifteen minutes.", ref).kind, "none");
  assert.deepEqual(applyCorrections("I studied Polity for two hours.", "Scratch that.", ref), { kind: "applied", text: "", edits: [{ kind: "cancel_last", text: "I studied Polity for two hours." }] });
});

test("an edit invalidates the proposals made before it; the request id stays the utterance's own", async () => {
  const h = harness();
  await h.say("Yesterday I studied two more hours of Polity.");
  const first = await h.session.propose();
  assert.ok(first && valid(first).length === 1);
  h.session.edit("Yesterday I studied three more hours of Polity.");
  const v = h.session.view();
  assert.equal(v.utterance?.result, null);
  assert.equal(v.utterance?.revision, 1);
  assert.deepEqual(h.session.approve([first.proposals[0].proposalId], "pointer", "2026-11-25T13:00:00Z"), { refused: "nothing_proposed" });
  const second = await h.session.propose();
  assert.equal(second?.requestId, first.requestId);
  assert.notEqual(second?.batchId, first.batchId);
  assert.equal(num(valid(second)[0].proposed), 360);
  assert.equal(h.spy.requests.at(-1)?.source.kind, "local-speech");
});

test("approval comes from a pointer or the keyboard only", async () => {
  const h = harness();
  await h.say("Yesterday I studied two more hours of Polity.");
  const r = await h.session.propose();
  assert.equal(valid(r).length, 1);
  assert.deepEqual(h.session.approve(valid(r).map((p) => p.proposalId), "voice" as never, "2026-11-25T13:00:00Z"), { refused: "approval_requires_gesture" });
});

/* ── applying ──────────────────────────────────────────────── */

test("demo 1: Polity at 180 min, “I studied two more hours of Polity” → 300, applied once", async () => {
  const h = harness();
  assert.equal(polity(YESTERDAY), 180);
  await h.say("Yesterday I studied two more hours of Polity.");
  const { result, report } = await h.proposeAndApply();
  const p = valid(result)[0];
  assert.deepEqual([p.fieldId, p.operation, num(p.existing), num(p.proposed)], ["journal.study.minutes", "increment", 180, 300]);
  assert.equal((report as { status: string }).status, "applied");
  assert.equal(polity(YESTERDAY), 300);
  // Locked: no edit, no second proposal from it.
  h.session.edit("Yesterday I studied five more hours of Polity.");
  assert.equal(h.session.view().utterance?.transcript, "Yesterday I studied two more hours of Polity.");
  assert.equal(await h.session.propose(), null);
  assert.equal(polity(YESTERDAY), 300);
});

test("demo 2: “Change my total Polity study time to two hours” → 120, flagged as a reduction", async () => {
  const h = harness();
  await h.say("Change my total Polity study time to two hours yesterday.");
  const { result } = await h.proposeAndApply();
  const p = valid(result)[0];
  assert.deepEqual([p.operation, num(p.existing), num(p.proposed)], ["replace", 180, 120]);
  assert.ok(p.warnings.includes("reduces_existing_value"));
  assert.equal(polity(YESTERDAY), 120);
});

test("demo 3: water at 1.5 L, “Maine ek litre aur paani piya” → 2.5 L", async () => {
  useChronicle.setState({ lifeLog: state().lifeLog.map((l) => (l.date === TODAY ? { ...l, waterLiters: 1.5 } : l)) } as never);
  const h = harness();
  await h.say("Maine ek litre aur paani piya.");
  const { result } = await h.proposeAndApply();
  const p = valid(result)[0];
  assert.deepEqual([p.fieldId, p.operation, num(p.existing), num(p.proposed)], ["life.waterLiters", "increment", 1.5, 2.5]);
  assert.equal(state().lifeLog.find((l) => l.date === TODAY)?.waterLiters, 2.5);
});

test("demo 4: an objective already completed, “Mark that objective completed” → no duplicate", async () => {
  useChronicle.setState({ plans: state().plans.map((p) => ({ ...p, items: p.items?.map((i) => (i.id === "item-federalism" ? { ...i, status: "completed" as const, completedOn: TODAY, completedAt: `${TODAY}T08:00:00.000Z` } : i)) })) } as never);
  const h = harness();
  await h.say("Mark my weekly Polity objective completed.");
  const r = await h.session.propose();
  assert.ok(r && r.proposals.length > 0);
  assert.equal(valid(r).length, 0, `proposals: ${r.proposals.map((p) => `${p.fieldId}:${p.state}:${p.reasons}`)}`);
  assert.ok(r.proposals.some((p) => p.state === "noop" || p.state === "duplicate"));
});

test("saying the same thing again soon after it was applied needs its own confirmation", async () => {
  const h = harness();
  await h.say("Yesterday I studied two more hours of Polity.");
  await h.proposeAndApply();
  h.advance(60_000);
  await h.say("Yesterday I studied two more hours of Polity.");
  const v = h.session.view();
  assert.ok(v.utterance?.repeatOf, "the repeat isn't flagged");
  const r = await h.session.propose();
  const ids = valid(r).map((p) => p.proposalId);
  assert.ok(ids.length === 1, "a repeat isn't silently dropped either");
  assert.deepEqual(h.session.approve(ids, "pointer", "2026-11-25T13:10:00Z"), { refused: "repeat_not_confirmed" });
  h.session.confirmRepeat();
  const a = h.session.approve(ids, "pointer", "2026-11-25T13:10:00Z");
  assert.ok(!("refused" in a));
  await h.session.execute(a as EchoApproval, h.executor);
  assert.equal(polity(YESTERDAY), 420, "confirmed: a second, separate two hours");
  // Long after, the same words are just a new utterance.
  h.advance(3_600_000);
  await h.say("Yesterday I studied two more hours of Polity.");
  assert.equal(h.session.view().utterance?.repeatOf, null);
});

/* ── accounts ──────────────────────────────────────────────── */

test("an account switch mid-recording stops the microphone, cancels recognition and forgets the utterance", async () => {
  const h = harness();
  h.recognizer.texts.push("I studied Polity for two hours.");
  await h.session.start();
  h.capture.feed("speech", 1);
  h.setScope({ accountId: B, generation: 2 });
  h.session.onAccountChanged();
  const v = h.session.view();
  assert.deepEqual([h.capture.live, v.state, v.holdingAudio, v.utterance], [false, "idle", false, null]);
  assert.ok(h.recognizer.cancelled.some((c) => c.endsWith(":account_changed")));
  assert.equal(h.recognizer.generation, 2);
});

test("proposals made for one account can't be approved or applied after a switch", async () => {
  const h = harness();
  await h.say("Yesterday I studied two more hours of Polity.");
  const r = await h.session.propose();
  h.setScope({ accountId: B, generation: 2 });
  assert.deepEqual(h.session.approve(valid(r).map((p) => p.proposalId), "pointer", "2026-11-25T13:00:00Z"), { refused: "account_changed" });
  h.setScope(null);
  await h.session.start();
  assert.equal(h.session.view().error, "account_changed", "signed out: nothing records");
  assert.equal(h.capture.live, false);
});

test("typed text goes through the same steps, marked as typed", async () => {
  const h = harness();
  h.session.typed("Maine kal Economy revise ki.");
  const r = await h.session.propose();
  assert.equal(h.spy.requests.at(-1)?.source.kind, "typed");
  assert.ok(r && r.proposals.length === 1);
  h.session.dispose();
  await assert.rejects(h.session.start(), /ended/);
});
