import { probeCapabilities } from "@/lib/echo/browser/capabilities";
import { MicrophoneCapture } from "@/lib/echo/browser/capture";
import { INSTALL_PROTOCOL, isFromInstaller, type FromInstaller } from "@/lib/echo/browser/install-worker";
import { CacheModelStore, SubtleHasher } from "@/lib/echo/browser/model-store";
import { planExecution, withoutWebGpu, type CapabilityReport, type ExecutionPlan, type PlanBlocker } from "@/lib/echo/models/capability";
import { InstallError, ModelInstaller, type Fetcher, type InstallErrorCode, type InstallProgress, type ModelStatus } from "@/lib/echo/models/installer";
import { downloadSize, productModels, type ModelEntry } from "@/lib/echo/models/manifest";
import { RecognizerClient, type JobResult, type TranscribeJob, type WorkerPort } from "@/lib/echo/speech/client";
import { SpeechError } from "@/lib/echo/speech/contracts";
import type { Device } from "@/lib/echo/speech/protocol";
import type { RecognizerPort } from "@/lib/echo/session/voice-session";
import { echoRuntimeBase, echoVoiceOffered } from "./availability";

/* ════════════════════════════════════════════════════════════════
   PROJECT ECHO — voice, on this device
   What the workspace needs to offer speech, and nothing it doesn't ask
   for: nothing here runs until the person chooses voice.

     probe     measures the browser (capabilities.ts), never asks for anything
     plan      the approved model and the device to run it on, or why not
     status    what Cache Storage holds of the model (no network)
     install   downloads it in the download worker, after the person said yes
     load      starts the transcription worker on WebGPU, falling back to
               WebAssembly on one thread when WebGPU can't run it
     capture   the microphone (browser/capture.ts), opened by Record only

   Only models the product may offer (manifest.ts productModels) are
   ever planned, installed or loaded, and voice is English only in
   Phase 05: spoken Hindi and Hinglish aren't accurate enough yet.
   ════════════════════════════════════════════════════════════════ */

export type VoiceBlocker = PlanBlocker | "no_runtime_in_build" | "no_approved_model" | "voice_off_in_build";

export interface VoicePlan {
  /** Local recognition can run here (typed entry works either way). */
  available: boolean;
  /** The microphone can be captured here. */
  capture: boolean;
  model: ModelEntry | null;
  device: Device | null;
  threads: number;
  /** Re-transcribing while someone speaks is affordable here; otherwise the transcript comes at Stop. */
  partials: boolean;
  blockers: VoiceBlocker[];
  /** Bytes to download, and the free space the browser reports (null when it doesn't). */
  downloadBytes: number;
  freeBytes: number | null;
  webgpu: CapabilityReport["webgpu"];
}

/** Never downloads: the page reads Cache Storage and nothing else. */
const NO_NETWORK: Fetcher = {
  get: async () => {
    throw new Error("The page doesn't download models; the download worker does.");
  },
};

export function planVoice(report: CapabilityReport, runtimeBase: string = echoRuntimeBase(), voiceOffered: boolean = echoVoiceOffered()): VoicePlan {
  const model = productModels()[0] ?? null;
  const free = report.storage.quotaBytes !== null && report.storage.usageBytes !== null ? Math.max(0, report.storage.quotaBytes - report.storage.usageBytes) : null;
  const empty = { capture: false, device: null, threads: 1, partials: false, freeBytes: free, webgpu: report.webgpu };
  if (!voiceOffered) return { ...empty, available: false, model, blockers: ["voice_off_in_build"], downloadBytes: model ? downloadSize(model) : 0 };
  if (!runtimeBase) return { ...empty, available: false, model, blockers: ["no_runtime_in_build"], downloadBytes: model ? downloadSize(model) : 0 };
  if (!model) return { ...empty, available: false, model: null, blockers: ["no_approved_model"], downloadBytes: 0 };
  const plan: ExecutionPlan = planExecution(report, model);
  return {
    available: plan.recognition,
    capture: plan.capture,
    model,
    device: plan.device,
    threads: plan.threads,
    partials: plan.partials,
    blockers: plan.blockers,
    downloadBytes: downloadSize(model),
    freeBytes: free,
    webgpu: report.webgpu,
  };
}

/** A recogniser the voice session can hold on to while the worker behind it changes (a WebGPU fallback). */
class RecognizerProxy implements RecognizerPort {
  client: RecognizerClient | null = null;
  private generation = 0;
  transcribe(job: TranscribeJob): Promise<JobResult> {
    if (!this.client) return Promise.reject(new SpeechError("model_not_installed", "The model isn't loaded."));
    return this.client.transcribe(job);
  }
  cancelRecording(recordingId: string, code?: "cancelled" | "account_changed"): void {
    this.client?.cancelRecording(recordingId, code);
  }
  setGeneration(generation: number): void {
    this.generation = generation;
    this.client?.setGeneration(generation);
  }
  adopt(client: RecognizerClient): void {
    this.client?.dispose();
    client.setGeneration(this.generation);
    this.client = client;
  }
}

export interface InstallHandle {
  done: Promise<ModelStatus>;
  cancel(): void;
}

export class VoiceEngine {
  /** The worklet comes from the speech runtime on this origin: the page's policy refuses a Blob URL. */
  readonly capture: MicrophoneCapture;
  readonly recognizer = new RecognizerProxy();
  private report: CapabilityReport | null = null;
  private plan: VoicePlan | null = null;
  private readonly store = new CacheModelStore();
  private readonly installer = new ModelInstaller(this.store, NO_NETWORK, new SubtleHasher());
  private loaded: { modelId: string; device: Device } | null = null;
  private installWorker: Worker | null = null;
  private disposed = false;

  constructor(private readonly base: string = echoRuntimeBase()) {
    this.capture = new MicrophoneCapture(base ? { workletUrl: `${base}/capture-worklet.js` } : {});
  }

  async probe(): Promise<VoicePlan> {
    this.report = await probeCapabilities();
    this.plan = planVoice(this.report, this.base);
    return this.plan;
  }

  get currentPlan(): VoicePlan | null {
    return this.plan;
  }

  get loadedOn(): { modelId: string; device: Device } | null {
    return this.loaded;
  }

  private model(): ModelEntry {
    const m = this.plan?.model;
    if (!m) throw new SpeechError("model_not_installed", "No approved model.");
    return m;
  }

  /** What this browser holds of the model: read from Cache Storage, nothing downloaded. */
  async status(): Promise<ModelStatus> {
    return this.installer.status(this.model());
  }

  /** Downloads the approved model in the download worker. Only call it after the person agreed. */
  install(onProgress: (p: InstallProgress) => void): InstallHandle {
    const entry = this.model();
    const requestId = `install-${entry.id}-${Math.round(performance.now())}`;
    this.installWorker?.terminate();
    const worker = new Worker(`${this.base}/install.js`, { type: "module", name: "echo-model-download" });
    this.installWorker = worker;
    const done = new Promise<ModelStatus>((resolve, reject) => {
      const finish = () => {
        worker.terminate();
        if (this.installWorker === worker) this.installWorker = null;
      };
      worker.onmessage = (e) => {
        if (!isFromInstaller(e.data) || e.data.requestId !== requestId) return;
        const m = e.data as FromInstaller;
        if (m.type === "progress") onProgress(m.progress);
        else if (m.type === "done") {
          finish();
          resolve(m.status);
        } else if (m.type === "error") {
          finish();
          const code: InstallErrorCode = m.code === "not_approved" || m.code === "failed" ? "network_error" : m.code;
          reject(Object.assign(new InstallError(code, m.message, m.file), { workerCode: m.code }));
        }
      };
      worker.onerror = (e) => {
        finish();
        reject(new InstallError("network_error", e.message || "The download worker stopped."));
      };
    });
    worker.postMessage({ protocol: INSTALL_PROTOCOL, type: "install", requestId, modelId: entry.id });
    return {
      done,
      cancel: () => worker.postMessage({ protocol: INSTALL_PROTOCOL, type: "cancel", requestId }),
    };
  }

  /** Re-checks every stored file against its SHA-256 and removes the ones that no longer match. */
  async repair(): Promise<{ ok: string[]; removed: string[] }> {
    this.unload();
    return this.installer.validate(this.model());
  }

  /** Removes the model from this browser. */
  async remove(): Promise<number> {
    this.unload();
    return this.installer.remove(this.model());
  }

  private workerFor(device: Device): () => WorkerPort {
    const flavor = device === "webgpu" ? "webgpu" : "wasm";
    return () => new Worker(`${this.base}/transcribe-${flavor}.js`, { type: "module", name: "echo-transcription" }) as unknown as WorkerPort;
  }

  /**
   * Starts the model in the transcription worker. WebGPU first where the plan has a
   * real adapter and device; if the model won't start there, WebAssembly instead.
   */
  async load(): Promise<{ device: Device; loadMs: number; fellBack: boolean }> {
    const plan = this.plan;
    const entry = this.model();
    if (!plan?.available || !plan.device || !this.report) throw new SpeechError("model_load_failed", "Local recognition isn't available here.");
    if (this.loaded?.modelId === entry.id) return { device: this.loaded.device, loadMs: 0, fellBack: false };
    const start = async (device: Device, threads: number) => {
      const client = new RecognizerClient({ createWorker: this.workerFor(device), idleMs: 10 * 60_000 });
      this.recognizer.adopt(client);
      return client.load(entry.id, device, threads);
    };
    try {
      const r = await start(plan.device, plan.threads);
      this.loaded = { modelId: entry.id, device: plan.device };
      return { device: plan.device, loadMs: r.loadMs, fellBack: false };
    } catch (e) {
      if (!(e instanceof SpeechError) || plan.device !== "webgpu" || (e.code !== "webgpu_failed" && e.code !== "gpu_device_lost")) throw e;
      const fallback = withoutWebGpu({ recognition: true, capture: plan.capture, device: "webgpu", threads: plan.threads, partials: plan.partials, blockers: [], notes: [] }, this.report);
      this.plan = { ...plan, device: "wasm", threads: fallback.threads, partials: false };
      const r = await start("wasm", fallback.threads);
      this.loaded = { modelId: entry.id, device: "wasm" };
      return { device: "wasm", loadMs: r.loadMs, fellBack: true };
    }
  }

  /** Releases the model and its worker; the next load starts afresh. */
  unload(): void {
    this.recognizer.client?.dispose();
    this.recognizer.client = null;
    this.loaded = null;
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.capture.stop();
    this.unload();
    this.installWorker?.terminate();
    this.installWorker = null;
  }
}
