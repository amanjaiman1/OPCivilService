import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { artifactUrl, ARTIFACT_HOSTS, downloadSize, manifestEntry, MODEL_CATALOGUE, type ModelEntry } from "@/lib/echo/models/manifest";
import { artifactKey, InstallError, ModelInstaller, type Fetcher, type InstallProgress, type ModelStore, type StoredMeta } from "@/lib/echo/models/installer";
import { planExecution, recommendModel, withoutWebGpu, type CapabilityReport } from "@/lib/echo/models/capability";
import { wasmSimdSupported } from "@/lib/echo/browser/capabilities";

/* ════════════════════════════════════════════════════════════════
   PROJECT ECHO — models: the catalogue, installing, and the device plan
   The catalogue is pinned (revision and SHA-256 per file) and points
   only at the model host. The installer, on in-memory ports: a file is
   stored only after its size and hash matched; interruptions, wrong
   bytes, full storage, a refused write and cancellation all leave
   nothing half-installed; what is verified isn't downloaded again;
   validate and prune clean up. The plan decides from measured
   capabilities, never from a browser's name.
   ════════════════════════════════════════════════════════════════ */

test("the catalogue: every model pinned to a commit, every file to a size and SHA-256, all from the model host", () => {
  assert.ok(MODEL_CATALOGUE.length >= 1);
  const ids = new Set<string>();
  for (const m of MODEL_CATALOGUE) {
    assert.ok(!ids.has(m.id), `duplicate ${m.id}`);
    ids.add(m.id);
    assert.match(m.revision, /^[0-9a-f]{40}$/, m.id);
    assert.match(m.upstream.revision, /^[0-9a-f]{40}$/, m.id);
    assert.equal(m.upstream.license, "Apache-2.0");
    assert.deepEqual(m.files.map((f) => f.role).sort(), ["config", "decoder", "encoder", "generation", "tokenizer"]);
    for (const f of m.files) {
      assert.match(f.sha256, /^[0-9a-f]{64}$/, `${m.id} ${f.path}`);
      assert.ok(f.size > 0);
      const url = new URL(artifactUrl(m, f));
      assert.equal(url.protocol, "https:");
      assert.ok((ARTIFACT_HOSTS as readonly string[]).includes(url.hostname));
      assert.ok(url.pathname.includes(`/resolve/${m.revision}/`), "never a branch name, always the pinned commit");
    }
    assert.ok(m.note.length > 0, `${m.id} has no note`);
  }
  assert.equal(manifestEntry("whisper-base-int8")?.status, "selected");
  assert.equal(manifestEntry("whisper-small-int8")?.status, "selected");
  assert.equal(manifestEntry("whisper-tiny-int8")?.status, "evaluated");
  assert.equal(downloadSize(manifestEntry("whisper-base-int8")!), 79_381_170);
  assert.equal(artifactUrl(MODEL_CATALOGUE[0], MODEL_CATALOGUE[0].files[0], "http://localhost:4100/mirror/"), `http://localhost:4100/mirror/${MODEL_CATALOGUE[0].repository}/${MODEL_CATALOGUE[0].revision}/config.json`);
});

/* ── the installer, on in-memory ports ─────────────────────── */

/** A small made-up model, so the installer's rules run on real bytes and real hashes. */
const sha = (b: Uint8Array) => createHash("sha256").update(b).digest("hex");
const bytesOf = (n: number, seed: number) => Uint8Array.from({ length: n }, (_, i) => (i * 31 + seed) % 251);
const BLOBS: Record<string, Uint8Array> = { "config.json": bytesOf(300, 1), "generation_config.json": bytesOf(200, 2), "tokenizer.json": bytesOf(1000, 3), "onnx/encoder_model_quantized.onnx": bytesOf(5000, 4), "onnx/decoder_model_merged_quantized.onnx": bytesOf(7000, 5) };
const ROLES = { "config.json": "config", "generation_config.json": "generation", "tokenizer.json": "tokenizer", "onnx/encoder_model_quantized.onnx": "encoder", "onnx/decoder_model_merged_quantized.onnx": "decoder" } as const;
const TEST_MODEL: ModelEntry = {
  ...MODEL_CATALOGUE[0],
  id: "test-model",
  revision: "a".repeat(40),
  files: Object.entries(BLOBS).map(([path, b]) => ({ role: ROLES[path as keyof typeof ROLES], path, size: b.length, sha256: sha(b) })),
};

class MemoryStore implements ModelStore {
  files = new Map<string, { bytes: Uint8Array; meta: StoredMeta }>();
  quota: number | null = null;
  refuseWrites = false;
  async read(k: string) {
    return this.files.get(k)?.bytes ?? null;
  }
  async meta(k: string) {
    return this.files.get(k)?.meta ?? null;
  }
  async write(k: string, bytes: Uint8Array, meta: StoredMeta) {
    if (this.refuseWrites) throw Object.assign(new Error("full"), { name: "QuotaExceededError" });
    this.files.set(k, { bytes: bytes.slice(), meta });
  }
  async remove(k: string) {
    this.files.delete(k);
  }
  async keys() {
    return [...this.files.keys()];
  }
  async estimate() {
    return { quota: this.quota, usage: this.quota === null ? null : 0 };
  }
}

/** Serves the made-up files in chunks; can cut a download short or swap bytes. */
function server(opts: { cutAfter?: string; swap?: string; status?: number; onChunk?: () => void } = {}) {
  const urls: string[] = [];
  const fetcher: Fetcher = {
    async get(url, signal) {
      urls.push(url);
      const path = Object.keys(BLOBS).find((p) => url.endsWith(`/${p}`));
      if (!path) return { status: 404, chunks: (async function* () {})() };
      let body = BLOBS[path];
      if (opts.swap === path) {
        body = body.slice();
        body[0] ^= 0xff;
      }
      async function* chunks() {
        for (let i = 0; i < body.length; i += 512) {
          if (signal.aborted) throw new Error("aborted");
          if (opts.cutAfter === path && i >= 1024) throw new Error("connection reset");
          opts.onChunk?.();
          yield body.subarray(i, i + 512);
        }
      }
      return { status: opts.status ?? 200, chunks: chunks() };
    },
  };
  return { fetcher, urls };
}

const hasher = { sha256: async (b: Uint8Array) => sha(b) };
const install = (store: MemoryStore, fetcher: Fetcher, signal = new AbortController().signal, progress: InstallProgress[] = []) => new ModelInstaller(store, fetcher, hasher).install(TEST_MODEL, (p) => progress.push(p), signal);
const failure = async (p: Promise<unknown>) => {
  try {
    await p;
  } catch (e) {
    return e instanceof InstallError ? e.code : `other: ${(e as Error).message}`;
  }
  return "installed";
};

test("installing: each file fetched once from the pinned path, verified, then stored; progress adds up", async () => {
  const store = new MemoryStore();
  const { fetcher, urls } = server();
  const progress: InstallProgress[] = [];
  const status = await install(store, fetcher, undefined, progress);
  assert.equal(status.installed, true);
  assert.equal(urls.length, 5);
  assert.ok(urls.every((u) => u.startsWith(`https://huggingface.co/${TEST_MODEL.repository}/resolve/${TEST_MODEL.revision}/`)));
  assert.equal(progress[0].phase, "checking");
  assert.equal(progress[progress.length - 1].phase, "done");
  assert.equal(progress[progress.length - 1].loaded, downloadSize(TEST_MODEL));
  assert.ok(progress.some((p) => p.phase === "verifying") && progress.some((p) => p.phase === "storing"));
  // Installed already: nothing is fetched again.
  const again = server();
  await install(store, again.fetcher);
  assert.equal(again.urls.length, 0);
});

test("installing: an interrupted download, wrong bytes or a wrong status store nothing of that file", async () => {
  const cut = new MemoryStore();
  assert.equal(await failure(install(cut, server({ cutAfter: "onnx/encoder_model_quantized.onnx" }).fetcher)), "network_error");
  const enc = TEST_MODEL.files.find((f) => f.role === "encoder")!;
  assert.equal(await cut.meta(artifactKey(TEST_MODEL, enc)), null, "no partial file");
  // Files verified before the failure stay, and aren't fetched again.
  const resume = server();
  assert.equal((await install(cut, resume.fetcher)).installed, true);
  assert.deepEqual(resume.urls.map((u) => u.split("/").pop()), ["encoder_model_quantized.onnx", "decoder_model_merged_quantized.onnx"]);

  const swapped = new MemoryStore();
  assert.equal(await failure(install(swapped, server({ swap: "tokenizer.json" }).fetcher)), "integrity_mismatch");
  assert.equal(await swapped.meta(artifactKey(TEST_MODEL, TEST_MODEL.files.find((f) => f.role === "tokenizer")!)), null);

  assert.equal(await failure(install(new MemoryStore(), server({ status: 404 }).fetcher)), "http_error");
  const longer: Fetcher = { get: async () => ({ status: 200, chunks: (async function* () { yield new Uint8Array(100_000); })() }) };
  assert.equal(await failure(install(new MemoryStore(), longer)), "size_mismatch");
});

test("installing: too little storage is found before downloading; a refused write is reported; cancelling stops it", async () => {
  const small = new MemoryStore();
  small.quota = 1000;
  const s = server();
  assert.equal(await failure(install(small, s.fetcher)), "insufficient_storage");
  assert.equal(s.urls.length, 0, "nothing was downloaded");

  const refusing = new MemoryStore();
  refusing.refuseWrites = true;
  assert.equal(await failure(install(refusing, server().fetcher)), "quota_exceeded");
  assert.equal(refusing.files.size, 0);

  const controller = new AbortController();
  let chunks = 0;
  const store = new MemoryStore();
  const slow = server({ onChunk: () => ++chunks === 3 && controller.abort() });
  assert.equal(await failure(install(store, slow.fetcher, controller.signal)), "cancelled");
  assert.ok(store.files.size < 5);
});

test("installed files: loading re-checks them, validate removes what no longer matches, prune removes what isn't listed", async () => {
  const store = new MemoryStore();
  await install(store, server().fetcher);
  const installer = new ModelInstaller(store, server().fetcher, hasher);
  assert.deepEqual(await installer.load(TEST_MODEL, "config", true), BLOBS["config.json"]);
  // Something changed the stored decoder.
  const dec = artifactKey(TEST_MODEL, TEST_MODEL.files.find((f) => f.role === "decoder")!);
  store.files.get(dec)!.bytes[10] ^= 1;
  assert.equal(await installer.load(TEST_MODEL, "decoder", true), null);
  assert.equal(await store.meta(dec), null, "a file that failed its check is removed");
  assert.equal((await installer.status(TEST_MODEL)).installed, false);
  await install(store, server().fetcher);
  store.files.get(artifactKey(TEST_MODEL, TEST_MODEL.files[0]))!.bytes[0] ^= 1;
  const v = await installer.validate(TEST_MODEL);
  assert.equal(v.removed.length, 1);
  assert.equal(v.ok.length, 4);
  // Prune: files of a revision the catalogue doesn't list (this test model) go.
  const gone = await installer.prune();
  assert.equal(gone.length, 4);
  assert.equal(store.files.size, 0);
  assert.equal(await installer.remove(TEST_MODEL), 0);
});

/* ── the device plan ───────────────────────────────────────── */

const DEVICE: CapabilityReport = {
  secureContext: true,
  workers: true,
  wasm: true,
  wasmSimd: true,
  wasmThreads: true,
  hardwareConcurrency: 8,
  deviceMemoryGb: 8,
  webgpu: { api: true, adapter: true, device: true, shaderF16: true, maxBufferMb: 2048, error: null },
  storage: { quotaBytes: 10e9, usageBytes: 1e6, persisted: false, cacheApi: true },
  capture: { mediaDevices: true, getUserMedia: true, audioWorklet: true, audioContext: true },
};
const base = manifestEntry("whisper-base-int8")!;
const smallModel = manifestEntry("whisper-small-int8")!;
const with_ = (over: Partial<CapabilityReport>): CapabilityReport => ({ ...DEVICE, ...over });

test("the plan: WebGPU only with a real device, WebAssembly otherwise, threads only when isolated", () => {
  assert.deepEqual([planExecution(DEVICE, base).device, planExecution(DEVICE, base).threads, planExecution(DEVICE, base).partials], ["webgpu", 4, true]);
  const noAdapter = planExecution(with_({ webgpu: { ...DEVICE.webgpu, adapter: false, device: false, error: "no adapter" } }), base);
  assert.equal(noAdapter.device, "wasm");
  assert.ok(noAdapter.notes.some((n) => n.includes("no adapter")));
  assert.equal(planExecution(with_({ webgpu: { ...DEVICE.webgpu, device: false } }), base).device, "wasm", "an adapter without a device isn't WebGPU");
  const single = planExecution(with_({ wasmThreads: false, webgpu: { ...DEVICE.webgpu, api: false, adapter: false, device: false } }), base);
  assert.deepEqual([single.device, single.threads, single.partials], ["wasm", 1, false]);
  const fallback = withoutWebGpu(planExecution(DEVICE, base), DEVICE);
  assert.equal(fallback.device, "wasm");
  assert.ok(fallback.notes.at(-1)?.includes("WebAssembly instead"));
});

test("the plan: local recognition is refused, with reasons, where it can't work; typed input remains", () => {
  const insecure = planExecution(with_({ secureContext: false }), base);
  assert.equal(insecure.recognition, false);
  assert.equal(insecure.capture, false);
  assert.ok(insecure.blockers.includes("insecure_context"));
  assert.ok(planExecution(with_({ wasmSimd: false }), base).blockers.includes("no_wasm_simd"));
  assert.ok(planExecution(with_({ storage: { ...DEVICE.storage, cacheApi: false } }), base).blockers.includes("no_cache_storage"));
  assert.ok(planExecution(with_({ storage: { ...DEVICE.storage, quotaBytes: 50e6, usageBytes: 0 } }), base).blockers.includes("insufficient_storage"));
  assert.ok(planExecution(with_({ deviceMemoryGb: 2 }), smallModel).blockers.includes("low_memory"));
  assert.equal(planExecution(with_({ deviceMemoryGb: 2 }), base).recognition, true, "base fits in 2 GB");
  const noMic = planExecution(with_({ capture: { ...DEVICE.capture, audioWorklet: false } }), base);
  assert.deepEqual([noMic.recognition, noMic.capture], [true, false]);
  assert.ok(noMic.notes.some((n) => n.includes("typed input")));
});

test("the recommendation: base for English, small for Hindi where it fits, and a note where it doesn't", () => {
  const cat = { base, small: smallModel };
  assert.equal(recommendModel(DEVICE, "en", cat).modelId, "whisper-base-int8");
  assert.equal(recommendModel(DEVICE, "hi", cat).modelId, "whisper-small-int8");
  assert.equal(recommendModel(DEVICE, "auto", cat).modelId, "whisper-small-int8");
  const slowCpu = with_({ hardwareConcurrency: 4, webgpu: { ...DEVICE.webgpu, adapter: false, device: false } });
  assert.deepEqual([recommendModel(slowCpu, "auto", cat).modelId, recommendModel(slowCpu, "auto", cat).note], ["whisper-base-int8", "hindi_accuracy_limited"]);
  assert.equal(recommendModel(slowCpu, "hi", cat).modelId, "whisper-small-int8", "asked for Hindi, small is worth the wait");
  const lowMemory = with_({ deviceMemoryGb: 2 });
  assert.deepEqual([recommendModel(lowMemory, "hi", cat).modelId, recommendModel(lowMemory, "hi", cat).note], ["whisper-base-int8", "hindi_accuracy_limited"]);
});

test("the SIMD probe validates on this runtime (Node has WebAssembly SIMD)", () => {
  assert.equal(wasmSimdSupported(), true);
});
