import { SpeechError, type SpeechErrorCode, type TranscriptSegment } from "../speech/contracts";
import { heardNothing } from "../speech/merge";
import { isToWorker, SPEECH_PROTOCOL, type Device, type FromWorker, type ToWorker } from "../speech/protocol";
import { RecognitionCancelled, WhisperRecognizer, type OrtRuntime, type OrtSession, type WhisperModelConfig } from "../speech/whisper/recognizer";
import { ModelInstaller, type Fetcher, type Hasher, type ModelStore } from "../models/installer";
import { manifestEntry, type ArtifactRole } from "../models/manifest";
import { CacheModelStore, SubtleHasher } from "./model-store";

/* ════════════════════════════════════════════════════════════════
   PROJECT ECHO — the transcription worker (echo.speech/1)
   Runs in a dedicated Web Worker, off the page's thread. It loads one
   installed model from the model store, verifying every file's
   SHA-256 again, and transcribes the windows it is sent, one at a
   time. It answers only well-formed protocol messages.

   What it can't do, by construction: download (its fetcher refuses),
   read an account's records (it imports nothing of the agents,
   context or store), keep audio (each window is a local variable,
   gone when the job ends) or send anything anywhere but its parent.

   The ONNX runtime is handed in (the developer lab binds
   onnxruntime-web), so this file names no runtime package and the
   product can choose how to load one.
   ════════════════════════════════════════════════════════════════ */

export interface WorkerRuntime extends OrtRuntime {
  /** An inference session for model bytes, on the device asked for. Rejects if it can't start there. */
  createSession(bytes: Uint8Array, device: Device, threads: number): Promise<OrtSession>;
}

export interface WorkerScope {
  postMessage(message: FromWorker, transfer?: Transferable[]): void;
  addEventListener(type: "message", listener: (event: { data: unknown }) => void): void;
}

/** Loading reads the store only: a worker never downloads. */
const NO_NETWORK: Fetcher = {
  get: async () => {
    throw new Error("The transcription worker doesn't download.");
  },
};

const clock = () => (typeof performance !== "undefined" ? performance.now() : 0);

function errorCode(e: unknown, fallback: SpeechErrorCode): SpeechErrorCode {
  if (e instanceof SpeechError) return e.code;
  const message = String((e as Error)?.message ?? e);
  if (/device (was )?lost|DeviceLost/i.test(message)) return "gpu_device_lost";
  if (e instanceof RangeError || /out of memory|memory access out of bounds|allocation failed|OOM/i.test(message)) return "out_of_memory";
  return fallback;
}

export function runTranscriptionWorker(scope: WorkerScope, runtime: WorkerRuntime, deps: { store?: ModelStore; hasher?: Hasher } = {}): void {
  const installer = new ModelInstaller(deps.store ?? new CacheModelStore(), NO_NETWORK, deps.hasher ?? new SubtleHasher());
  let loaded: { key: string; modelId: string; device: Device; recognizer: WhisperRecognizer } | null = null;
  const cancelled = new Set<string>();
  /** Jobs run one after another, in the order they arrive. */
  let chain: Promise<void> = Promise.resolve();
  const post = (m: FromWorker) => scope.postMessage(m);
  const fail = (requestId: string, code: SpeechErrorCode, message: string) => post({ protocol: SPEECH_PROTOCOL, type: "error", requestId, code, message });

  scope.addEventListener("message", (event) => {
    const m = event.data;
    if (!isToWorker(m)) return;
    if (m.type === "cancel") {
      cancelled.add(m.requestId);
      return;
    }
    chain = chain.then(() => handle(m)).catch(() => undefined);
  });

  async function handle(m: ToWorker): Promise<void> {
    if (m.type === "load") return load(m);
    if (m.type === "transcribe") return transcribe(m);
    if (m.type === "dispose") {
      await loaded?.recognizer.dispose();
      loaded = null;
      cancelled.clear();
      post({ protocol: SPEECH_PROTOCOL, type: "disposed", requestId: m.requestId });
    }
  }

  async function load(m: Extract<ToWorker, { type: "load" }>): Promise<void> {
    const key = `${m.modelId}|${m.device}|${m.threads}`;
    if (loaded?.key === key) {
      post({ protocol: SPEECH_PROTOCOL, type: "loaded", requestId: m.requestId, generation: m.generation, modelId: m.modelId, device: m.device, loadMs: 0, reused: true });
      return;
    }
    const entry = manifestEntry(m.modelId);
    if (!entry) return fail(m.requestId, "model_not_installed", `${m.modelId} isn't in the catalogue.`);
    const t0 = clock();
    try {
      await loaded?.recognizer.dispose();
      loaded = null;
      const status = await installer.status(entry);
      if (!status.installed) throw new SpeechError("model_not_installed", `${entry.label} isn't installed.`);
      const total = status.bytesTotal;
      let read = 0;
      const bytesOf = async (role: ArtifactRole) => {
        const bytes = await installer.load(entry, role, true);
        // It was installed a moment ago; missing now means it no longer matched its hash and was removed.
        if (!bytes) throw new SpeechError("model_corrupt", `${entry.label}: ${role} failed verification and was removed. Install it again.`);
        read += bytes.length;
        post({ protocol: SPEECH_PROTOCOL, type: "progress", requestId: m.requestId, stage: "read", loaded: read, total });
        return bytes;
      };
      const json = async (role: ArtifactRole) => JSON.parse(new TextDecoder().decode(await bytesOf(role)));
      const model: WhisperModelConfig = { config: await json("config"), generation: await json("generation"), tokenizer: await json("tokenizer") };
      const start = async (role: ArtifactRole) => {
        const bytes = await bytesOf(role);
        try {
          return await runtime.createSession(bytes, m.device, m.threads);
        } catch (e) {
          throw new SpeechError(m.device === "webgpu" ? "webgpu_failed" : errorCode(e, "model_load_failed"), (e as Error)?.message ?? "The model didn't start.");
        }
      };
      const encoder = await start("encoder");
      post({ protocol: SPEECH_PROTOCOL, type: "progress", requestId: m.requestId, stage: "compile", loaded: read, total });
      const decoder = await start("decoder");
      loaded = { key, modelId: m.modelId, device: m.device, recognizer: new WhisperRecognizer(runtime, encoder, decoder, model) };
      post({ protocol: SPEECH_PROTOCOL, type: "loaded", requestId: m.requestId, generation: m.generation, modelId: m.modelId, device: m.device, loadMs: clock() - t0, reused: false });
    } catch (e) {
      fail(m.requestId, errorCode(e, "model_load_failed"), (e as Error)?.message ?? "The model didn't load.");
    }
  }

  async function transcribe(m: Extract<ToWorker, { type: "transcribe" }>): Promise<void> {
    if (cancelled.delete(m.requestId)) {
      post({ protocol: SPEECH_PROTOCOL, type: "cancelled", requestId: m.requestId });
      return;
    }
    if (!loaded) return fail(m.requestId, "model_not_installed", "No model is loaded.");
    const t0 = clock();
    let lastPartial = 0;
    try {
      const out = await loaded.recognizer.transcribe(m.audio, {
        language: m.language,
        languages: ["en", "hi"],
        prompt: m.prompt,
        isCancelled: () => cancelled.has(m.requestId),
        onToken: (text) => {
          const t = clock();
          if (t - lastPartial < 120) return;
          lastPartial = t;
          post({ protocol: SPEECH_PROTOCOL, type: "partial", requestId: m.requestId, generation: m.generation, text });
        },
      });
      const segment: TranscriptSegment = {
        windowIndex: m.windowIndex,
        text: heardNothing(out.noSpeechProbability, out.avgLogProb) ? "" : out.text,
        startMs: m.startMs,
        endMs: m.endMs,
        final: m.final,
        language: out.language,
        languageProbability: out.languageProbability,
        noSpeechProbability: out.noSpeechProbability,
        score: Math.exp(out.avgLogProb),
        repetition: out.repetition,
      };
      post({
        protocol: SPEECH_PROTOCOL,
        type: "result",
        requestId: m.requestId,
        generation: m.generation,
        recordingId: m.recordingId,
        segment,
        timings: { ...out.timings, totalMs: clock() - t0, audioMs: (m.audio.length / 16000) * 1000 },
      });
    } catch (e) {
      if (e instanceof RecognitionCancelled) post({ protocol: SPEECH_PROTOCOL, type: "cancelled", requestId: m.requestId });
      else fail(m.requestId, errorCode(e, "recognition_failed"), (e as Error)?.message ?? "Recognition failed.");
    } finally {
      cancelled.delete(m.requestId);
    }
  }
}
