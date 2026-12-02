import { SpeechError, type SpeechLanguage, type SpeechPrompt, type TranscriptSegment } from "./contracts";
import { isFromWorker, SPEECH_PROTOCOL, type Device, type FromWorker, type RecognitionTimings, type ToWorker } from "./protocol";

/* ════════════════════════════════════════════════════════════════
   PROJECT ECHO — the recogniser client (the page's side)
   Talks to one transcription worker: loads the model once and keeps
   it, runs one recognition at a time, and keeps a bounded queue behind
   it. A preliminary (partial) job waiting in the queue is replaced by
   a newer one for the same recording; final jobs are never dropped.

   Results are accepted only for a request this client still waits for,
   in the session generation it was asked in: a reply after a
   cancellation, an account switch or a worker restart is dropped. A
   crashed or hung worker is terminated and rebuilt on the next request.
   After `idleMs` without work, the model is released.
   ════════════════════════════════════════════════════════════════ */

export interface WorkerPort {
  postMessage(message: ToWorker, transfer?: Transferable[]): void;
  terminate(): void;
  onmessage: ((event: { data: unknown }) => void) | null;
  onerror: ((event: { message?: string }) => void) | null;
}

export interface Timers {
  setTimeout(fn: () => void, ms: number): unknown;
  clearTimeout(handle: unknown): void;
}

export interface ClientOptions {
  createWorker: () => WorkerPort;
  timers?: Timers;
  /** Release the model after this long without work. */
  idleMs?: number;
  /** A recognition that takes longer is treated as a hung worker. */
  jobTimeoutMs?: number;
  loadTimeoutMs?: number;
  /** Jobs waiting behind the running one. */
  maxQueue?: number;
}

export interface TranscribeJob {
  recordingId: string;
  windowIndex: number;
  final: boolean;
  audio: Float32Array;
  startMs: number;
  endMs: number;
  language: SpeechLanguage;
  prompt?: SpeechPrompt;
  onPartial?: (text: string) => void;
}

export interface JobResult {
  segment: TranscriptSegment;
  timings: RecognitionTimings;
}

interface Pending {
  id: string;
  generation: number;
  job: TranscribeJob;
  resolve: (r: JobResult) => void;
  reject: (e: SpeechError) => void;
  timer?: unknown;
}

export interface ClientState {
  worker: "none" | "starting" | "ready" | "busy" | "dead";
  modelId: string | null;
  device: Device | null;
  queued: number;
  lastError: string | null;
  loads: number;
  crashes: number;
}

const DEFAULT_TIMERS: Timers = { setTimeout: (fn, ms) => setTimeout(fn, ms), clearTimeout: (h) => clearTimeout(h as ReturnType<typeof setTimeout>) };

export class RecognizerClient {
  private worker: WorkerPort | null = null;
  private generation = 0;
  private counter = 0;
  private loaded: { modelId: string; device: Device; threads: number } | null = null;
  private loading: { id: string; promise: Promise<{ loadMs: number; reused: boolean }>; resolve: (v: { loadMs: number; reused: boolean }) => void; reject: (e: SpeechError) => void; timer?: unknown; key: string } | null = null;
  private running: Pending | null = null;
  /** A cancelled job still running in the worker: the next job waits for its acknowledgement. */
  private draining: string | null = null;
  private readonly queue: Pending[] = [];
  private idleTimer: unknown = null;
  private readonly timers: Timers;
  readonly state: ClientState = { worker: "none", modelId: null, device: null, queued: 0, lastError: null, loads: 0, crashes: 0 };

  constructor(private readonly opts: ClientOptions) {
    this.timers = opts.timers ?? DEFAULT_TIMERS;
  }

  private nextId(kind: string) {
    return `${kind}-${this.generation}-${++this.counter}`;
  }

  /** The session's account generation. A change drops every request made before it. */
  setGeneration(generation: number): void {
    if (generation === this.generation) return;
    this.generation = generation;
    this.cancelAll("account_changed");
  }

  private ensureWorker(): WorkerPort {
    if (this.worker) return this.worker;
    let w: WorkerPort;
    try {
      w = this.opts.createWorker();
    } catch {
      throw new SpeechError("worker_unavailable", "Workers aren't available here.");
    }
    w.onmessage = (e) => this.onMessage(e.data);
    w.onerror = (e) => this.crash(e?.message ?? "worker error");
    this.worker = w;
    this.state.worker = "starting";
    return w;
  }

  private post(message: ToWorker, transfer?: Transferable[]) {
    this.ensureWorker().postMessage(message, transfer);
  }

  /** Loads the model in the worker, once: the same model and device again reuses it. */
  load(modelId: string, device: Device, threads: number): Promise<{ loadMs: number; reused: boolean }> {
    const key = `${modelId}|${device}|${threads}`;
    if (this.loaded && `${this.loaded.modelId}|${this.loaded.device}|${this.loaded.threads}` === key && this.worker) return Promise.resolve({ loadMs: 0, reused: true });
    if (this.loading?.key === key) return this.loading.promise;
    if (this.loading) this.loading.reject(new SpeechError("cancelled", "Another model was asked for."));
    const id = this.nextId("load");
    let resolve!: (v: { loadMs: number; reused: boolean }) => void;
    let reject!: (e: SpeechError) => void;
    const promise = new Promise<{ loadMs: number; reused: boolean }>((res, rej) => {
      resolve = res;
      reject = rej;
    });
    this.loading = { id, promise, resolve, reject, key };
    this.loading.timer = this.timers.setTimeout(() => this.crash("load timed out", "recognition_timeout"), this.opts.loadTimeoutMs ?? 300_000);
    this.loaded = null;
    this.state.loads++;
    this.post({ protocol: SPEECH_PROTOCOL, type: "load", requestId: id, generation: this.generation, modelId, device, threads });
    return promise;
  }

  /** Recognises one window. Rejects with "cancelled" if replaced or cancelled first. */
  transcribe(job: TranscribeJob): Promise<JobResult> {
    if (!this.loaded && !this.loading) return Promise.reject(new SpeechError("model_not_installed", "Load a model first."));
    this.clearIdle();
    return new Promise<JobResult>((resolve, reject) => {
      const p: Pending = { id: this.nextId("asr"), generation: this.generation, job, resolve, reject };
      if (!job.final) {
        // Only the newest preliminary job for a recording is worth running.
        for (let i = this.queue.length - 1; i >= 0; i--) {
          const q = this.queue[i];
          if (!q.job.final && q.job.recordingId === job.recordingId) {
            this.queue.splice(i, 1);
            q.reject(new SpeechError("cancelled", "Replaced by a newer partial."));
          }
        }
      }
      if (this.queue.length >= (this.opts.maxQueue ?? 4)) {
        reject(new SpeechError("recognition_failed", "Too many recognitions waiting."));
        return;
      }
      this.queue.push(p);
      this.state.queued = this.queue.length;
      this.pump();
    });
  }

  private pump() {
    if (this.running || this.draining || this.loading || !this.loaded) return;
    const next = this.queue.shift();
    this.state.queued = this.queue.length;
    if (!next) {
      this.state.worker = this.worker ? "ready" : "none";
      this.scheduleIdle();
      return;
    }
    if (next.generation !== this.generation) {
      next.reject(new SpeechError("stale_result", "The account changed."));
      this.pump();
      return;
    }
    this.running = next;
    this.state.worker = "busy";
    next.timer = this.timers.setTimeout(() => this.crash("recognition timed out", "recognition_timeout"), this.opts.jobTimeoutMs ?? 180_000);
    const { job } = next;
    // The worker gets its own copy to transfer: the caller's buffer stays usable.
    const audio = job.audio.slice();
    this.post(
      { protocol: SPEECH_PROTOCOL, type: "transcribe", requestId: next.id, generation: next.generation, recordingId: job.recordingId, windowIndex: job.windowIndex, final: job.final, audio, startMs: job.startMs, endMs: job.endMs, language: job.language, prompt: job.prompt },
      [audio.buffer],
    );
  }

  /** Stops one recording's jobs: queued ones at once, the running one as soon as the worker can. */
  cancelRecording(recordingId: string, code: "cancelled" | "account_changed" = "cancelled"): void {
    for (let i = this.queue.length - 1; i >= 0; i--) {
      if (this.queue[i].job.recordingId !== recordingId) continue;
      const [q] = this.queue.splice(i, 1);
      q.reject(new SpeechError(code));
    }
    this.state.queued = this.queue.length;
    if (this.running?.job.recordingId === recordingId) this.cancelRunning(code);
  }

  private cancelRunning(code: "cancelled" | "account_changed") {
    const r = this.running;
    if (!r) return;
    this.timers.clearTimeout(r.timer);
    this.running = null;
    this.draining = r.id;
    this.post({ protocol: SPEECH_PROTOCOL, type: "cancel", requestId: r.id });
    // The caller is told now; the result, if it still comes, is dropped.
    r.reject(new SpeechError(code));
    // A worker that never acknowledges is restarted.
    const watchdog = this.timers.setTimeout(() => {
      if (this.draining === r.id) this.crash("cancel not acknowledged", "recognition_timeout");
    }, 30_000);
    this.drainWatchdog = watchdog;
  }

  private drainWatchdog: unknown = null;

  cancelAll(code: "cancelled" | "account_changed" = "cancelled"): void {
    for (const q of this.queue.splice(0)) q.reject(new SpeechError(code));
    this.state.queued = 0;
    this.cancelRunning(code);
  }

  private onMessage(data: unknown) {
    if (!isFromWorker(data)) return;
    const m = data as FromWorker;
    switch (m.type) {
      case "loaded":
        if (this.loading?.id !== m.requestId) return;
        this.timers.clearTimeout(this.loading.timer);
        this.loaded = { modelId: m.modelId, device: m.device, threads: Number(this.loading.key.split("|")[2]) };
        this.state.modelId = m.modelId;
        this.state.device = m.device;
        this.state.worker = "ready";
        this.loading.resolve({ loadMs: m.loadMs, reused: m.reused });
        this.loading = null;
        this.pump();
        return;
      case "partial":
        if (this.running?.id === m.requestId && m.generation === this.generation) this.running.job.onPartial?.(m.text);
        return;
      case "result": {
        if (this.draining === m.requestId) return this.drained();
        const r = this.running;
        if (!r || r.id !== m.requestId) return;
        this.timers.clearTimeout(r.timer);
        this.running = null;
        if (m.generation !== this.generation || r.generation !== this.generation) r.reject(new SpeechError("stale_result"));
        else r.resolve({ segment: m.segment, timings: m.timings });
        this.pump();
        return;
      }
      case "cancelled":
        if (this.draining === m.requestId) this.drained();
        return;
      case "error": {
        if (this.loading?.id === m.requestId) {
          this.timers.clearTimeout(this.loading.timer);
          this.state.lastError = m.code;
          this.loading.reject(new SpeechError(m.code, m.message));
          this.loading = null;
          this.pump();
          return;
        }
        if (this.draining === m.requestId) return this.drained();
        const r = this.running;
        if (!r || r.id !== m.requestId) return;
        this.timers.clearTimeout(r.timer);
        this.running = null;
        this.state.lastError = m.code;
        r.reject(new SpeechError(m.code, m.message));
        // A lost GPU device leaves the worker's sessions unusable: start over.
        if (m.code === "gpu_device_lost" || m.code === "out_of_memory") this.restart();
        this.pump();
        return;
      }
      case "disposed":
        return;
      default:
        return;
    }
  }

  private drained() {
    this.draining = null;
    this.timers.clearTimeout(this.drainWatchdog);
    this.pump();
  }

  private restart() {
    this.worker?.terminate();
    this.worker = null;
    this.loaded = null;
    this.state.worker = "dead";
    this.state.modelId = null;
    this.state.device = null;
  }

  private crash(message: string, code: "worker_crashed" | "recognition_timeout" = "worker_crashed") {
    this.state.crashes++;
    this.state.lastError = code;
    const err = () => new SpeechError(code, message);
    if (this.loading) {
      this.timers.clearTimeout(this.loading.timer);
      this.loading.reject(err());
      this.loading = null;
    }
    if (this.running) {
      this.timers.clearTimeout(this.running.timer);
      this.running.reject(err());
      this.running = null;
    }
    for (const q of this.queue.splice(0)) q.reject(err());
    this.state.queued = 0;
    this.draining = null;
    this.restart();
  }

  private scheduleIdle() {
    this.clearIdle();
    const ms = this.opts.idleMs ?? 5 * 60_000;
    this.idleTimer = this.timers.setTimeout(() => this.dispose(), ms);
  }

  private clearIdle() {
    if (this.idleTimer !== null) this.timers.clearTimeout(this.idleTimer);
    this.idleTimer = null;
  }

  /** Releases the model and stops the worker. The next request starts a new one. */
  dispose(): void {
    this.clearIdle();
    this.cancelAll("cancelled");
    if (this.worker) {
      try {
        this.worker.postMessage({ protocol: SPEECH_PROTOCOL, type: "dispose", requestId: this.nextId("dispose") });
      } catch {
        // The worker is gone already.
      }
    }
    this.restart();
    this.state.worker = "none";
  }
}
