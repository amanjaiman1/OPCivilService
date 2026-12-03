import { test } from "node:test";
import assert from "node:assert/strict";
import { RecognizerClient, type Timers, type WorkerPort } from "@/lib/echo/speech/client";
import { SPEECH_PROTOCOL, type FromWorker, type ToWorker } from "@/lib/echo/speech/protocol";
import { SpeechError, type TranscriptSegment } from "@/lib/echo/speech/contracts";
import { runTranscriptionWorker, type WorkerRuntime, type WorkerScope } from "@/lib/echo/browser/transcription-worker";
import { artifactKey, type ModelStore, type StoredMeta } from "@/lib/echo/models/installer";
import { manifestEntry } from "@/lib/echo/models/manifest";
import { fakeModel, fakeRuntime, ID, MODEL } from "./echo/speech-fakes";

/* ════════════════════════════════════════════════════════════════
   PROJECT ECHO — the page and its transcription worker
   The client's lifecycle against a fake worker and a fake clock:
   loading once, one job at a time, partials coalesced, finals never
   dropped, a bounded queue, account switches, stale replies, crashes,
   hangs, cancellation and idle release. Then the worker itself, on a
   scripted runtime and an in-memory model store: it loads only
   verified files, never downloads, answers only well-formed messages,
   and cancels between decoder steps.
   ════════════════════════════════════════════════════════════════ */

/** Each worker message without its protocol field (the fake adds it). */
type WithoutProtocol<T> = T extends unknown ? Omit<T, "protocol"> : never;

class FakeWorker implements WorkerPort {
  onmessage: ((event: { data: unknown }) => void) | null = null;
  onerror: ((event: { message?: string }) => void) | null = null;
  sent: ToWorker[] = [];
  transfers: Transferable[][] = [];
  terminated = false;
  postMessage(message: ToWorker, transfer?: Transferable[]) {
    this.sent.push(message);
    this.transfers.push(transfer ?? []);
  }
  terminate() {
    this.terminated = true;
  }
  reply(m: WithoutProtocol<FromWorker>) {
    this.onmessage?.({ data: { protocol: SPEECH_PROTOCOL, ...m } });
  }
  last<T extends ToWorker["type"]>(type: T): Extract<ToWorker, { type: T }> {
    const m = [...this.sent].reverse().find((x) => x.type === type);
    if (!m) throw new Error(`no ${type} sent`);
    return m as Extract<ToWorker, { type: T }>;
  }
}

class FakeTimers implements Timers {
  now = 0;
  private queue: { at: number; fn: () => void; id: number }[] = [];
  private n = 0;
  setTimeout(fn: () => void, ms: number) {
    const id = ++this.n;
    this.queue.push({ at: this.now + ms, fn, id });
    return id;
  }
  clearTimeout(handle: unknown) {
    this.queue = this.queue.filter((t) => t.id !== handle);
  }
  advance(ms: number) {
    this.now += ms;
    for (;;) {
      const due = this.queue.filter((t) => t.at <= this.now).sort((a, b) => a.at - b.at)[0];
      if (!due) return;
      this.queue = this.queue.filter((t) => t !== due);
      due.fn();
    }
  }
}

const tick = () => new Promise((r) => setImmediate(r));
const segment = (text: string, final = true): TranscriptSegment => ({ windowIndex: 0, text, startMs: 0, endMs: 1000, final, language: "en", languageProbability: 0.9, noSpeechProbability: 0, score: 0.9, repetition: false });
const timings = { featuresMs: 1, encoderMs: 1, decoderMs: 1, steps: 1, totalMs: 3, audioMs: 1000 };
const job = (recordingId: string, final = true) => ({ recordingId, windowIndex: 0, final, audio: new Float32Array(1600).fill(0.1), startMs: 0, endMs: 100, language: "auto" as const });

function setup(opts: { maxQueue?: number } = {}) {
  const workers: FakeWorker[] = [];
  const timers = new FakeTimers();
  const client = new RecognizerClient({
    createWorker: () => {
      const w = new FakeWorker();
      workers.push(w);
      return w;
    },
    timers,
    idleMs: 60_000,
    jobTimeoutMs: 10_000,
    loadTimeoutMs: 20_000,
    maxQueue: opts.maxQueue ?? 4,
  });
  const loadNow = async () => {
    const p = client.load("whisper-base-int8", "wasm", 2);
    const w = workers[workers.length - 1];
    const m = w.last("load");
    w.reply({ type: "loaded", requestId: m.requestId, generation: m.generation, modelId: "whisper-base-int8", device: "wasm", loadMs: 42, reused: false });
    return p;
  };
  return { client, workers, timers, loadNow, worker: () => workers[workers.length - 1] };
}

const rejection = async (p: Promise<unknown>) => {
  try {
    await p;
  } catch (e) {
    return (e as SpeechError).code;
  }
  return "resolved";
};

test("client: a model loads once; asking again for the same one reuses it", async () => {
  const { client, workers, loadNow } = setup();
  assert.deepEqual(await loadNow(), { loadMs: 42, reused: false });
  assert.deepEqual(await client.load("whisper-base-int8", "wasm", 2), { loadMs: 0, reused: true });
  assert.equal(workers.length, 1);
  assert.equal(workers[0].sent.filter((m) => m.type === "load").length, 1);
  assert.equal(await rejection(new RecognizerClient({ createWorker: () => new FakeWorker() }).transcribe(job("r"))), "model_not_installed");
});

test("client: one job at a time; the audio crosses as a copy the worker owns", async () => {
  const { client, worker, loadNow } = setup();
  await loadNow();
  const mine = job("rec-1");
  const a = client.transcribe(mine);
  const b = client.transcribe(job("rec-1"));
  const w = worker();
  assert.equal(w.sent.filter((m) => m.type === "transcribe").length, 1, "the second job waits");
  const first = w.last("transcribe");
  assert.notEqual(first.audio, mine.audio);
  assert.equal(w.transfers[w.sent.indexOf(first)][0], first.audio.buffer, "transferred, not cloned");
  assert.equal(mine.audio[0], Math.fround(0.1), "the caller's buffer is untouched");
  w.reply({ type: "result", requestId: first.requestId, generation: first.generation, recordingId: "rec-1", segment: segment("one"), timings });
  assert.equal((await a).segment.text, "one");
  await tick();
  const second = w.last("transcribe");
  assert.notEqual(second.requestId, first.requestId);
  w.reply({ type: "result", requestId: second.requestId, generation: second.generation, recordingId: "rec-1", segment: segment("two"), timings });
  assert.equal((await b).segment.text, "two");
});

test("client: a newer partial replaces a waiting one; finals are never dropped; the queue is bounded", async () => {
  const { client, worker, loadNow } = setup({ maxQueue: 3 });
  await loadNow();
  const running = client.transcribe(job("rec", true));
  const p1 = client.transcribe(job("rec", false));
  const f2 = client.transcribe(job("rec", true));
  const p2 = client.transcribe(job("rec", false));
  assert.equal(await rejection(p1), "cancelled");
  const extra = client.transcribe(job("other", true));
  const overflow = client.transcribe(job("other", true));
  assert.equal(await rejection(overflow), "recognition_failed");
  const w = worker();
  for (const expected of ["running", "f2", "p2", "extra"]) {
    const m = w.last("transcribe");
    w.reply({ type: "result", requestId: m.requestId, generation: m.generation, recordingId: m.recordingId, segment: segment(expected, m.final), timings });
    await tick();
  }
  assert.equal((await running).segment.text, "running");
  assert.equal((await f2).segment.text, "f2");
  assert.equal((await p2).segment.text, "p2");
  assert.equal((await extra).segment.text, "extra");
});

test("client: an account switch drops every request made before it, and late replies with them", async () => {
  const { client, worker, loadNow } = setup();
  await loadNow();
  const running = client.transcribe(job("rec"));
  const queued = client.transcribe(job("rec"));
  const w = worker();
  const m = w.last("transcribe");
  client.setGeneration(2);
  assert.equal(await rejection(running), "account_changed");
  assert.equal(await rejection(queued), "account_changed");
  assert.equal(w.last("cancel").requestId, m.requestId);
  // The old request's result arrives anyway: it is the drain, not an answer.
  w.reply({ type: "result", requestId: m.requestId, generation: 1, recordingId: "rec", segment: segment("old account"), timings });
  const next = client.transcribe(job("rec"));
  await tick();
  const n = w.last("transcribe");
  assert.equal(n.generation, 2);
  // A reply that claims another generation is refused.
  w.reply({ type: "result", requestId: n.requestId, generation: 1, recordingId: "rec", segment: segment("forged"), timings });
  assert.equal(await rejection(next), "stale_result");
});

test("client: cancelling a recording waits for the worker before the next job", async () => {
  const { client, worker, loadNow } = setup();
  await loadNow();
  const running = client.transcribe(job("rec"));
  const w = worker();
  const m = w.last("transcribe");
  client.cancelRecording("rec");
  assert.equal(await rejection(running), "cancelled");
  const next = client.transcribe(job("rec-2"));
  await tick();
  assert.equal(w.sent.filter((x) => x.type === "transcribe").length, 1, "nothing new until the cancel is acknowledged");
  w.reply({ type: "cancelled", requestId: m.requestId });
  await tick();
  const n = w.last("transcribe");
  assert.equal(n.recordingId, "rec-2");
  w.reply({ type: "result", requestId: n.requestId, generation: n.generation, recordingId: "rec-2", segment: segment("ok"), timings });
  assert.equal((await next).segment.text, "ok");
});

test("client: a crashed or hung worker fails its jobs and is rebuilt; a lost GPU restarts it", async () => {
  const { client, workers, timers, loadNow, worker } = setup();
  await loadNow();
  const running = client.transcribe(job("rec"));
  const queued = client.transcribe(job("rec"));
  worker().onerror?.({ message: "boom" });
  assert.equal(await rejection(running), "worker_crashed");
  assert.equal(await rejection(queued), "worker_crashed");
  assert.equal(workers[0].terminated, true);
  assert.equal(client.state.crashes, 1);
  assert.equal(await rejection(client.transcribe(job("rec"))), "model_not_installed", "the model must be loaded again");
  await loadNow();
  assert.equal(workers.length, 2);
  const hung = client.transcribe(job("rec"));
  timers.advance(10_001);
  assert.equal(await rejection(hung), "recognition_timeout");
  assert.equal(workers[1].terminated, true);
  await loadNow();
  const gpu = client.transcribe(job("rec"));
  const m = worker().last("transcribe");
  worker().reply({ type: "error", requestId: m.requestId, code: "gpu_device_lost", message: "device lost" });
  assert.equal(await rejection(gpu), "gpu_device_lost");
  assert.equal(workers[2].terminated, true);
});

test("client: malformed messages change nothing; after a quiet spell the model is released", async () => {
  const { client, worker, timers, loadNow } = setup();
  await loadNow();
  const w = worker();
  w.onmessage?.({ data: { type: "result", requestId: "x" } });
  w.onmessage?.({ data: { protocol: SPEECH_PROTOCOL, type: "loaded" } });
  w.onmessage?.({ data: "hello" });
  assert.equal(client.state.worker, "ready");
  const p = client.transcribe(job("rec"));
  const m = w.last("transcribe");
  w.reply({ type: "result", requestId: m.requestId, generation: m.generation, recordingId: "rec", segment: segment("x"), timings });
  await p;
  await tick();
  timers.advance(60_001);
  assert.equal(w.last("dispose").type, "dispose");
  assert.equal(w.terminated, true);
  assert.equal(client.state.worker, "none");
});

/* ── the worker ────────────────────────────────────────────── */

/** An in-memory store holding Whisper tiny's catalogue files, with stand-in bytes of the right sizes. */
function storeWithTiny(corrupt?: string): { store: ModelStore; hasher: { sha256(b: Uint8Array): Promise<string> } } {
  const entry = manifestEntry("whisper-tiny-int8")!;
  const files = new Map<string, { bytes: Uint8Array; meta: StoredMeta }>();
  const json = (v: unknown, size: number) => {
    const text = JSON.stringify(v);
    const bytes = new Uint8Array(size).fill(0x20);
    bytes.set(new TextEncoder().encode(text));
    return bytes;
  };
  const contentFor: Record<string, unknown> = { config: MODEL.config, generation: MODEL.generation, tokenizer: MODEL.tokenizer };
  for (const f of entry.files) {
    const bytes = contentFor[f.role] ? json(contentFor[f.role], f.size) : new Uint8Array(f.size);
    files.set(artifactKey(entry, f), { bytes, meta: { sha256: f.sha256, size: f.size, revision: entry.revision } });
  }
  const bySize = new Map(entry.files.map((f) => [f.size, f] as const));
  return {
    store: {
      read: async (k) => files.get(k)?.bytes ?? null,
      meta: async (k) => files.get(k)?.meta ?? null,
      write: async (k, bytes, meta) => void files.set(k, { bytes, meta }),
      remove: async (k) => void files.delete(k),
      keys: async () => [...files.keys()],
      estimate: async () => ({ quota: null, usage: null }),
    },
    // Each file has its own size, so the size says which hash the bytes "have".
    hasher: { sha256: async (b) => (bySize.get(b.length)?.role === corrupt ? "0".repeat(64) : (bySize.get(b.length)?.sha256 ?? "unknown")) },
  };
}

function workerHarness(opts: { corrupt?: string; failWebGpu?: boolean; steps?: number[][]; slow?: boolean } = {}) {
  const out: FromWorker[] = [];
  let listener: ((e: { data: unknown }) => void) | null = null;
  const scope: WorkerScope = { postMessage: (m) => void out.push(m), addEventListener: (_t, fn) => (listener = fn) };
  const model = fakeModel(opts.steps ?? [[ID.hello], [ID.world], [ID.dot]], undefined, undefined, { slow: opts.slow });
  let sessions = 0;
  const runtime: WorkerRuntime = {
    ...fakeRuntime,
    createSession: async (_bytes, device) => {
      if (device === "webgpu" && opts.failWebGpu) throw new Error("no WebGPU adapter");
      return sessions++ % 2 === 0 ? model.encoder : model.decoder;
    },
  };
  const { store, hasher } = storeWithTiny(opts.corrupt);
  runTranscriptionWorker(scope, runtime, { store, hasher });
  const send = (m: unknown) => listener?.({ data: m });
  const until = async (pred: (m: FromWorker) => boolean) => {
    for (let i = 0; i < 200; i++) {
      const hit = out.find(pred);
      if (hit) return hit;
      await tick();
    }
    throw new Error(`no message matched; got ${out.map((m) => m.type).join(",")}`);
  };
  return { out, send, until };
}

const P = SPEECH_PROTOCOL;

test("worker: loads only verified files, transcribes, streams partials, and never touches the network", async () => {
  const realFetch = globalThis.fetch;
  let fetched = 0;
  globalThis.fetch = (async () => {
    fetched++;
    throw new Error("no network in the worker");
  }) as typeof fetch;
  try {
    const h = workerHarness();
    h.send({ protocol: P, type: "load", requestId: "l1", generation: 1, modelId: "whisper-tiny-int8", device: "wasm", threads: 1 });
    const loaded = await h.until((m) => m.type === "loaded" || m.type === "error");
    assert.equal(loaded.type, "loaded", JSON.stringify(loaded));
    assert.ok(h.out.some((m) => m.type === "progress"));
    h.send({ protocol: P, type: "transcribe", requestId: "t1", generation: 1, recordingId: "r", windowIndex: 0, final: true, audio: new Float32Array(16000), startMs: 0, endMs: 1000, language: "en" });
    const result = (await h.until((m) => m.type === "result")) as Extract<FromWorker, { type: "result" }>;
    assert.equal(result.segment.text, "Hello world.");
    assert.equal(result.segment.final, true);
    assert.ok(result.segment.score > 0 && result.segment.score <= 1);
    assert.equal(result.timings.audioMs, 1000);
    // Malformed or foreign messages are ignored.
    h.send({ type: "transcribe", requestId: "bad" });
    h.send({ protocol: P, type: "transcribe", requestId: "bad2", generation: 1, recordingId: "r", windowIndex: 0, final: true, audio: [1, 2], startMs: 0, endMs: 1, language: "en" });
    await tick();
    assert.ok(!h.out.some((m) => m.requestId === "bad" || m.requestId === "bad2"));
    // Same model again: reused.
    h.send({ protocol: P, type: "load", requestId: "l2", generation: 1, modelId: "whisper-tiny-int8", device: "wasm", threads: 1 });
    const again = (await h.until((m) => m.type === "loaded" && m.requestId === "l2")) as Extract<FromWorker, { type: "loaded" }>;
    assert.equal(again.reused, true);
    h.send({ protocol: P, type: "dispose", requestId: "d1" });
    await h.until((m) => m.type === "disposed");
    assert.equal(fetched, 0);
  } finally {
    globalThis.fetch = realFetch;
  }
});

test("worker: a job cancelled before or while it runs answers 'cancelled'", async () => {
  const h = workerHarness({ steps: Array.from({ length: 60 }, (_, i) => [i % 2 ? ID.world : ID.hello]), slow: true });
  h.send({ protocol: P, type: "load", requestId: "l1", generation: 1, modelId: "whisper-tiny-int8", device: "wasm", threads: 1 });
  await h.until((m) => m.type === "loaded");
  const t = { protocol: P, type: "transcribe", generation: 1, recordingId: "r", windowIndex: 0, final: false, startMs: 0, endMs: 1000, language: "en" };
  h.send({ ...t, requestId: "a", audio: new Float32Array(16000) });
  h.send({ protocol: P, type: "cancel", requestId: "a" });
  h.send({ ...t, requestId: "b", audio: new Float32Array(16000) });
  await tick();
  h.send({ protocol: P, type: "cancel", requestId: "b" });
  assert.equal((await h.until((m) => m.requestId === "a" && m.type !== "partial")).type, "cancelled");
  assert.equal((await h.until((m) => m.requestId === "b" && m.type !== "partial")).type, "cancelled");
});

test("worker: a model that fails verification, or a device that can't start it, is reported as such", async () => {
  const bad = workerHarness({ corrupt: "decoder" });
  bad.send({ protocol: P, type: "load", requestId: "l1", generation: 1, modelId: "whisper-tiny-int8", device: "wasm", threads: 1 });
  const e1 = (await bad.until((m) => m.type === "error")) as Extract<FromWorker, { type: "error" }>;
  assert.equal(e1.code, "model_corrupt");
  const gpu = workerHarness({ failWebGpu: true });
  gpu.send({ protocol: P, type: "load", requestId: "l1", generation: 1, modelId: "whisper-tiny-int8", device: "webgpu", threads: 1 });
  const e2 = (await gpu.until((m) => m.type === "error")) as Extract<FromWorker, { type: "error" }>;
  assert.equal(e2.code, "webgpu_failed");
  const none = workerHarness();
  none.send({ protocol: P, type: "transcribe", requestId: "t", generation: 1, recordingId: "r", windowIndex: 0, final: true, audio: new Float32Array(10), startMs: 0, endMs: 1, language: "en" });
  assert.equal(((await none.until((m) => m.type === "error")) as Extract<FromWorker, { type: "error" }>).code, "model_not_installed");
  none.send({ protocol: P, type: "load", requestId: "l", generation: 1, modelId: "whisper-large-v9", device: "wasm", threads: 1 });
  assert.equal(((await none.until((m) => m.type === "error" && m.requestId === "l")) as Extract<FromWorker, { type: "error" }>).code, "model_not_installed");
});
