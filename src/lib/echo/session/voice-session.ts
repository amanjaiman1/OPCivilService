import type { AccountScope, Clarification, EchoPermissions, EchoReference, EchoRequest, EchoResult, PlannedOperation } from "../types";
import type { EchoSnapshot } from "../context";
import type { ProposeOptions } from "../orchestrator";
import type { EchoApproval } from "../actions/protocol";
import { HighPass, Resampler, TARGET_SAMPLE_RATE, levels } from "../speech/audio";
import { SpeechError, speechInputSource, type SpeechErrorCode, type SpeechLanguage, type SpeechPrompt, type TranscriptSegment } from "../speech/contracts";
import type { JobResult, TranscribeJob } from "../speech/client";
import type { RecognitionTimings } from "../speech/protocol";
import { isSilenceArtefact, joinWindows } from "../speech/merge";
import { planWindows, samplesToMs } from "../speech/segmentation";
import { StreamingVad } from "../speech/vad";
import { applyCorrections, type CorrectionEdit } from "./corrections";

/* ════════════════════════════════════════════════════════════════
   PROJECT ECHO — one voice session
   What happens between pressing the microphone button and a change
   landing in the records, as a state machine with every outside
   dependency passed in (the microphone, the recogniser, the agents,
   the clock), so it runs the same in a browser and in a test.

     idle → recording ⇄ paused → transcribing → review → proposing
          → proposed → (approve, execute) → done

   The rules it keeps:
   - The microphone is on only between start() and stop(), cancel(),
     pause(), an account change or dispose(). Pausing releases it.
   - Audio lives in one bounded buffer (maxRecordingMs) and is dropped
     as soon as the final transcript exists. It is never stored.
   - The person reads, and can edit, the transcript before anything is
     proposed. An edit invalidates the proposals made from the text
     before it.
   - One utterance is one request id, so proposing it again (after an
     edit, or a retry) never applies the same change twice: the ledger
     knows the key. Once anything from an utterance has been applied,
     its transcript is locked.
   - Saying the same thing again soon after it was applied is flagged
     (`repeatOf`) and needs its own confirmation: it is not silently
     dropped, and not silently applied twice.
   - An account change cancels the recording, the recognition and the
     proposals, and drops the transcript.
   - Approval comes from a pointer or the keyboard, never from speech.
   ════════════════════════════════════════════════════════════════ */

export type VoiceState = "idle" | "recording" | "paused" | "transcribing" | "review" | "proposing" | "proposed" | "executing" | "done" | "error";

/** What a recording made while a draft waits does to it (see VoiceSession.start). */
export type FollowUp = "auto" | "append" | "fresh";

/** The microphone, as the session sees it (browser/capture.ts in a page, a fake in tests). */
export interface AudioCapturePort {
  /** Asks for the microphone and starts delivering mono audio. Rejects with a SpeechError. */
  start(handlers: { onAudio(chunk: Float32Array, sampleRate: number): void; onEnded(code: SpeechErrorCode): void }): Promise<void>;
  /** Stops every track. Safe to call when already stopped. */
  stop(): void;
}

export interface RecognizerPort {
  transcribe(job: TranscribeJob): Promise<JobResult>;
  cancelRecording(recordingId: string, code?: "cancelled" | "account_changed"): void;
  setGeneration(generation: number): void;
}

export interface ProposerPort {
  propose(request: EchoRequest, snapshot: EchoSnapshot, options?: ProposeOptions): Promise<EchoResult>;
  approve(result: EchoResult, proposalIds: string[], approvedAt: string): EchoApproval | { refused: string; proposalId?: string };
}

export interface ExecutorPort<R = unknown> {
  /** Runs an approved batch; `applied` says whether any write reached the records. */
  execute(result: EchoResult, approval: EchoApproval): Promise<{ applied: boolean; report: R }>;
}

export interface VoiceSettings {
  language: SpeechLanguage;
  /** A recording stops by itself at this length. */
  maxRecordingMs: number;
  /** How often a partial transcript is asked for while someone speaks. */
  partialEveryMs: number;
  /** Exam vocabulary for the recogniser (speech/vocabulary.ts). */
  prompt?: SpeechPrompt;
  /** Identifies the recogniser in each request's InputSource. */
  providerId: string;
  /** An applied utterance said again within this long is flagged. */
  repeatWindowMs: number;
}

export const DEFAULT_VOICE_SETTINGS: VoiceSettings = {
  language: "auto",
  maxRecordingMs: 120_000,
  partialEveryMs: 1_500,
  providerId: "echo-local-whisper",
  repeatWindowMs: 10 * 60_000,
};

export interface Utterance {
  id: string;
  /** The same for every proposal made from this utterance. */
  requestId: string;
  scope: AccountScope;
  /** Goes up with every edit; proposals belong to one revision. */
  revision: number;
  /** What the recogniser wrote, windows joined. */
  heard: string;
  /** What the agents will read: `heard` with spoken repairs applied, then the person's edits. */
  transcript: string;
  /** Spoken repairs applied to `heard`. */
  repairs: CorrectionEdit[];
  /** A spoken repair that couldn't be placed: which amount did it mean? (`draft` and `said` replay it with the answer.) */
  question: { candidates: string[]; repair: string; draft: string; said: string } | null;
  /** The person changed the text by hand. */
  edited: boolean;
  segments: TranscriptSegment[];
  /** What each final window cost the recogniser, as the worker measured it. */
  timings: RecognitionTimings[];
  /** Typed instead of spoken: no audio, no recogniser. */
  typed: boolean;
  /** The person's answers to Echo's questions on this revision; an edit clears them. */
  clarifications: Clarification[];
  result: EchoResult | null;
  resultRevision: number | null;
  /** Something from this utterance was applied: the transcript is locked. */
  applied: boolean;
  appliedAt: number | null;
  /** An earlier applied utterance with the same words, said recently. */
  repeatOf: string | null;
  repeatConfirmed: boolean;
  /**
   * ECHO CONTINUITY: a plan the person reviewed, as the changes it asks for. The
   * transcript is then the plan's own lines, shown in the review; editing them
   * makes them the person's words, and the plan's changes no longer count.
   */
  planned?: PlannedOperation[];
  /** ECHO CONTINUITY · ONE ECHO: the save the planned operations undo. */
  undoOf?: string;
}

export interface VoiceView {
  state: VoiceState;
  error: SpeechErrorCode | null;
  /** Why a recording stopped other than by the person (max_duration, device_disconnected). */
  notice: SpeechErrorCode | null;
  partial: string;
  /**
   * The last block of audio as measured: its loudness, its peak, whether any of it
   * clipped, and whether voice activity counts it as speech. All zero-ish when nothing
   * is being recorded.
   */
  level: { rmsDb: number; peakDb: number; clipped: boolean; speaking: boolean };
  /** The browser is being asked for the microphone (start or resume), and hasn't answered. */
  requestingMicrophone: boolean;
  recordedMs: number;
  speechMs: number;
  utterance: Utterance | null;
  /** The recording is holding audio in memory right now. */
  holdingAudio: boolean;
  /** The microphone is on. */
  microphoneOn: boolean;
  /**
   * While a recording follows a draft (it may repair it or add to it), that draft's
   * words, so a screen can keep showing them; null otherwise.
   */
  following: string | null;
}

export interface Clock {
  now(): number;
}

export interface VoiceSessionDeps {
  capture: AudioCapturePort;
  recognizer: RecognizerPort;
  echo: ProposerPort;
  /** The signed-in account now, or null when signed out. */
  scope: () => AccountScope | null;
  /** The account's records, for the agents. */
  snapshot: () => EchoSnapshot;
  reference: () => EchoReference;
  permissions: () => EchoPermissions;
  settings?: Partial<VoiceSettings>;
  /** The caller's clock: Echo reads none of its own (tests/echo-isolation.test.ts). */
  clock: Clock;
  onChange?: (view: VoiceView) => void;
}

const comparable = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{M}\p{N} ]/gu, " ").replace(/\s+/g, " ").trim();

/** `more` after `text`, as the next sentence: "…of Polity." + "Also drank water" → "…of Polity. Also drank water". */
function joinSentences(text: string, more: string): string {
  const a = text.trim();
  const b = more.trim();
  if (!a) return b;
  if (!b) return a;
  return /[.!?।]$/.test(a) ? `${a} ${b}` : `${a}. ${b}`;
}

let sessions = 0;

export class VoiceSession {
  private readonly settings: VoiceSettings;
  private readonly clock: Clock;
  private readonly sessionId: string;
  private counter = 0;
  private recordingId: string | null = null;
  private stateValue: VoiceState = "idle";
  private error: SpeechErrorCode | null = null;
  private notice: SpeechErrorCode | null = null;
  private buffer: Float32Array | null = null;
  private length = 0;
  private resampler: Resampler | null = null;
  private resamplerRate = 0;
  private highPass: HighPass | null = null;
  private vad: StreamingVad | null = null;
  private partial = "";
  private partialInFlight = false;
  private lastPartialAt = 0;
  private level = { rmsDb: -120, peakDb: -120, clipped: false, speaking: false };
  private micOn = false;
  private requesting = false;
  private utterance: Utterance | null = null;
  /** The unapplied utterance before this recording: "actually fifteen, not fifty" repairs it. */
  private draft: Utterance | null = null;
  /** What this recording does to the draft when it isn't a repair: start afresh, or add to it. */
  private followUp: FollowUp = "auto";
  private readonly applied: Utterance[] = [];
  private proposeAbort: AbortController | null = null;
  private disposed = false;

  constructor(private readonly deps: VoiceSessionDeps) {
    this.settings = { ...DEFAULT_VOICE_SETTINGS, ...deps.settings };
    this.clock = deps.clock;
    this.sessionId = `vs${++sessions}`;
  }

  get state(): VoiceState {
    return this.stateValue;
  }

  /** Changes settings between recordings (language, vocabulary, partials); ignored while one runs. */
  configure(settings: Partial<VoiceSettings>): boolean {
    if (["recording", "paused", "transcribing", "proposing", "executing"].includes(this.stateValue)) return false;
    Object.assign(this.settings, settings);
    return true;
  }

  view(): VoiceView {
    return {
      state: this.stateValue,
      error: this.error,
      notice: this.notice,
      partial: this.partial,
      level: { ...this.level },
      requestingMicrophone: this.requesting,
      recordedMs: samplesToMs(this.length),
      speechMs: this.vad ? this.vad.regions.reduce((a, r) => a + samplesToMs(r.end - r.start), 0) : 0,
      utterance: this.utterance
        ? { ...this.utterance, segments: [...this.utterance.segments], timings: [...this.utterance.timings], repairs: [...this.utterance.repairs], clarifications: [...this.utterance.clarifications] }
        : null,
      holdingAudio: this.buffer !== null,
      microphoneOn: this.micOn,
      following: this.draft && ["recording", "paused", "transcribing"].includes(this.stateValue) ? this.draft.transcript : null,
    };
  }

  private set(state: VoiceState) {
    this.stateValue = state;
    this.emit();
  }

  private emit() {
    this.deps.onChange?.(this.view());
  }

  private fail(code: SpeechErrorCode) {
    this.releaseMic();
    this.dropAudio();
    this.error = code;
    this.set("error");
  }

  private releaseMic() {
    if (this.micOn) this.deps.capture.stop();
    this.micOn = false;
    this.requesting = false;
    // Nothing is being heard: the meter rests.
    this.level = { rmsDb: -120, peakDb: -120, clipped: false, speaking: false };
  }

  private dropAudio() {
    this.buffer = null;
    this.length = 0;
    this.resampler = null;
    this.highPass = null;
  }

  private sameScope(scope: AccountScope | null | undefined): boolean {
    const now = this.deps.scope();
    return !!scope && !!now && now.accountId === scope.accountId && now.generation === scope.generation;
  }

  /* ── recording ───────────────────────────────────────────── */

  /**
   * Starts a new recording. Call it from a click or key press: that is when the browser asks for the microphone.
   *
   * With a transcript still waiting to be applied, `followUp` says what the new recording is:
   *   auto    a spoken repair of the draft if it is one ("actually fifteen, not fifty"), else a new utterance
   *   append  a repair if it is one, else more for the same draft (it's added to the end)
   *   fresh   a new utterance; the draft is left out of it entirely
   */
  async start(options: { followUp?: FollowUp } = {}): Promise<void> {
    if (this.disposed) throw new SpeechError("cancelled", "This session has ended.");
    if (["recording", "paused", "transcribing", "proposing", "executing"].includes(this.stateValue)) return;
    const scope = this.deps.scope();
    if (!scope) return this.fail("account_changed");
    this.deps.recognizer.setGeneration(scope.generation);
    this.error = null;
    this.notice = null;
    this.partial = "";
    this.followUp = options.followUp ?? "auto";
    this.recordingId = `${this.sessionId}-r${++this.counter}`;
    // A transcript still waiting to be applied is the draft a spoken repair can change.
    const draft = this.utterance;
    this.draft =
      this.followUp !== "fresh" && draft && !draft.applied && draft.transcript.trim() && ["review", "proposed"].includes(this.stateValue) && this.sameScope(draft.scope) ? draft : null;
    this.utterance = this.newUtterance(scope, false);
    this.buffer = new Float32Array(Math.ceil((this.settings.maxRecordingMs / 1000) * TARGET_SAMPLE_RATE));
    this.length = 0;
    this.vad = new StreamingVad();
    this.highPass = new HighPass();
    this.resampler = null;
    this.set("recording");
    await this.acquire();
  }

  private newUtterance(scope: AccountScope, typed: boolean): Utterance {
    const n = ++this.counter;
    return {
      id: `${this.sessionId}-u${n}`,
      requestId: `${typed ? "typed" : "voice"}-${this.sessionId}-${n}-${this.clock.now().toString(36)}`,
      scope: { ...scope },
      revision: 0,
      heard: "",
      transcript: "",
      repairs: [],
      question: null,
      edited: false,
      segments: [],
      timings: [],
      typed,
      clarifications: [],
      result: null,
      resultRevision: null,
      applied: false,
      appliedAt: null,
      repeatOf: null,
      repeatConfirmed: false,
    };
  }

  /**
   * ECHO CONTINUITY: a reviewed plan's changes, proposed like typed words. `text`
   * is the plan's lines, one per change, as the review shows them.
   */
  planned(text: string, operations: PlannedOperation[], undoOf?: string): void {
    if (!operations.length) return;
    this.typed(text);
    const u = this.utterance;
    if (u && u.typed && u.transcript === text.trim() && !u.result) {
      u.planned = operations.map((o) => ({ ...o }));
      if (undoOf) u.undoOf = undoOf;
    }
  }

  /** Typed text instead of speech, for when there is no microphone or no model: read and proposed the same way. */
  typed(text: string): void {
    if (this.disposed || ["recording", "paused", "transcribing", "proposing", "executing"].includes(this.stateValue)) return;
    const scope = this.deps.scope();
    if (!scope) return this.fail("account_changed");
    this.recordingId = null;
    this.error = null;
    this.notice = null;
    this.partial = "";
    const u = this.newUtterance(scope, true);
    u.transcript = text.trim();
    u.repeatOf = this.repeatOf(u);
    this.utterance = u;
    this.set("review");
  }

  private async acquire() {
    const recording = this.recordingId;
    try {
      this.micOn = true;
      this.requesting = true;
      this.emit();
      await this.deps.capture.start({
        onAudio: (chunk, rate) => {
          if (this.recordingId === recording) this.onAudio(chunk, rate);
        },
        onEnded: (code) => {
          if (this.recordingId === recording) this.onCaptureEnded(code);
        },
      });
      if (this.recordingId === recording) {
        this.requesting = false;
        this.emit();
      }
    } catch (e) {
      this.micOn = false;
      this.requesting = false;
      if (this.recordingId !== recording) return;
      // A draft this recording would have added to is still there.
      const draft = this.draft && this.sameScope(this.draft.scope) ? this.draft : null;
      this.draft = null;
      this.utterance = draft;
      this.fail(e instanceof SpeechError ? e.code : "capture_failed");
    }
  }

  private onAudio(chunk: Float32Array, rate: number) {
    if (this.stateValue !== "recording" || !this.buffer || !this.vad || !this.highPass) return;
    if (!this.resampler || this.resamplerRate !== rate) {
      this.resampler = new Resampler(rate);
      this.resamplerRate = rate;
    }
    const at16k = this.highPass.process(this.resampler.push(chunk));
    const room = this.buffer.length - this.length;
    const take = Math.min(room, at16k.length);
    this.buffer.set(at16k.subarray(0, take), this.length);
    this.length += take;
    this.vad.push(at16k.subarray(0, take));
    // Measured before the high-pass and resampling, as it arrived: that is where clipping shows.
    const raw = levels(chunk);
    const l = levels(at16k);
    this.level = { rmsDb: l.rmsDb, peakDb: raw.peakDb, clipped: raw.clipped > 0.001, speaking: this.vad.speaking };
    if (take < at16k.length || this.length >= this.buffer.length) {
      this.notice = "max_duration";
      void this.stop();
      return;
    }
    this.maybePartial();
    this.emit();
  }

  private onCaptureEnded(code: SpeechErrorCode) {
    this.micOn = false;
    if (this.stateValue !== "recording") return;
    // What was said before the microphone went away is still transcribed.
    this.notice = code;
    void this.stop();
  }

  private maybePartial() {
    const now = this.clock.now();
    if (this.partialInFlight || !this.vad?.speaking || now - this.lastPartialAt < this.settings.partialEveryMs || !this.buffer || !this.recordingId) return;
    this.lastPartialAt = now;
    this.partialInFlight = true;
    const recording = this.recordingId;
    const window = 30 * TARGET_SAMPLE_RATE;
    const from = Math.max(0, this.length - window);
    this.deps.recognizer
      .transcribe({
        recordingId: recording,
        windowIndex: -1,
        final: false,
        audio: this.buffer.subarray(from, this.length),
        startMs: samplesToMs(from),
        endMs: samplesToMs(this.length),
        language: this.settings.language,
        prompt: this.settings.prompt,
        onPartial: (text) => {
          if (this.recordingId === recording && this.stateValue === "recording") {
            this.partial = text;
            this.emit();
          }
        },
      })
      .then((r) => {
        if (this.recordingId === recording && this.stateValue === "recording") {
          this.partial = r.segment.text;
          this.emit();
        }
      })
      .catch(() => {
        // A partial that was replaced, cancelled or failed changes nothing.
      })
      .finally(() => {
        if (this.recordingId === recording) this.partialInFlight = false;
      });
  }

  /** Releases the microphone and keeps what was recorded; resume() asks for it again. */
  pause(): void {
    if (this.stateValue !== "recording") return;
    this.releaseMic();
    this.set("paused");
  }

  async resume(): Promise<void> {
    if (this.stateValue !== "paused") return;
    if (!this.sameScope(this.utterance?.scope)) return this.onAccountChanged();
    this.set("recording");
    await this.acquire();
  }

  /** Stops the microphone and transcribes the recording. */
  async stop(): Promise<void> {
    if (this.stateValue !== "recording" && this.stateValue !== "paused") return;
    this.releaseMic();
    const recording = this.recordingId;
    const u = this.utterance;
    if (!recording || !u || !this.buffer || !this.vad) return;
    if (this.resampler) {
      const tail = this.highPass ? this.highPass.process(this.resampler.flush()) : this.resampler.flush();
      const take = Math.min(tail.length, this.buffer.length - this.length);
      this.buffer.set(tail.subarray(0, take), this.length);
      this.length += take;
      this.vad.push(tail.subarray(0, take));
    }
    this.deps.recognizer.cancelRecording(recording);
    this.partialInFlight = false;
    const vad = this.vad.finish();
    this.set("transcribing");
    if (vad.silenceOnly) {
      this.dropAudio();
      this.restoreDraftAfterNothing();
      this.error = "no_speech";
      this.set("review");
      return;
    }
    const audio = this.buffer.subarray(0, this.length);
    const windows = planWindows(this.length, vad.regions);
    const parts: { windowIndex: number; text: string; overlapsPrevious: boolean }[] = [];
    const segments: TranscriptSegment[] = [];
    const timings: RecognitionTimings[] = [];
    try {
      for (const w of windows) {
        const r = await this.deps.recognizer.transcribe({
          recordingId: recording,
          windowIndex: w.index,
          final: true,
          audio: audio.subarray(w.start, w.end),
          startMs: samplesToMs(w.start),
          endMs: samplesToMs(w.end),
          language: this.settings.language,
          prompt: this.settings.prompt,
        });
        if (this.recordingId !== recording) return;
        segments.push(r.segment);
        timings.push(r.timings);
        parts.push({ windowIndex: w.index, text: r.segment.text, overlapsPrevious: w.overlap > 0 });
      }
    } catch (e) {
      if (this.recordingId !== recording) return;
      const code = e instanceof SpeechError ? e.code : "recognition_failed";
      if (code === "cancelled" || code === "stale_result" || code === "account_changed") return;
      // The recording is lost; a draft it would have repaired is not.
      const draft = this.draft && this.sameScope(this.draft.scope) ? this.draft : null;
      this.draft = null;
      this.utterance = draft;
      if (draft) {
        this.dropAudio();
        this.error = code;
        this.set("review");
        return;
      }
      return this.fail(code);
    }
    // The audio has done its job.
    this.dropAudio();
    let heard = joinWindows(parts);
    if (isSilenceArtefact(heard, vad.speechMs)) heard = "";
    u.segments = segments;
    u.timings = timings;
    u.heard = heard;
    this.partial = "";
    if (!heard) {
      this.restoreDraftAfterNothing();
      this.error = "no_speech";
      this.set("review");
      return;
    }
    const reference = this.deps.reference();
    const draft = this.draft;
    this.draft = null;
    if (draft && this.sameScope(draft.scope)) {
      const onDraft = applyCorrections(draft.transcript, heard, reference);
      const append = onDraft.kind === "none" && this.followUp === "append";
      if (onDraft.kind !== "none" || append) {
        // A repair of what was said before ("actually fifteen, not fifty"), or more of it:
        // that draft changes, its proposals and answers no longer count, and no new
        // utterance starts.
        draft.heard = `${draft.heard} ${heard}`.trim();
        draft.segments = [...draft.segments, ...segments];
        draft.timings = [...draft.timings, ...timings];
        if (append) {
          draft.transcript = joinSentences(draft.transcript, heard);
          draft.question = null;
        } else if (onDraft.kind === "applied") {
          draft.transcript = onDraft.text;
          draft.repairs = [...draft.repairs, ...onDraft.edits];
          draft.question = null;
        } else if (onDraft.kind === "ask") draft.question = { candidates: onDraft.candidates, repair: onDraft.repair, draft: draft.transcript, said: heard };
        draft.revision++;
        draft.clarifications = [];
        draft.result = null;
        draft.resultRevision = null;
        draft.repeatOf = this.repeatOf(draft);
        draft.repeatConfirmed = false;
        this.utterance = draft;
        this.set("review");
        return;
      }
    }
    const repaired = applyCorrections("", heard, reference);
    u.transcript = repaired.kind === "applied" ? repaired.text : heard;
    u.repairs = repaired.kind === "applied" ? repaired.edits : [];
    u.question = repaired.kind === "ask" ? { candidates: repaired.candidates, repair: repaired.repair, draft: "", said: heard } : null;
    u.repeatOf = this.repeatOf(u);
    this.set("review");
  }

  /** A recording that held nothing usable leaves the draft before it as it was, on screen. */
  private restoreDraftAfterNothing() {
    const draft = this.draft && this.sameScope(this.draft.scope) ? this.draft : null;
    this.draft = null;
    if (draft) this.utterance = draft;
  }

  /** Stops everything for this recording and forgets it. A draft it would have repaired comes back as it was. */
  cancel(): void {
    this.proposeAbort?.abort();
    this.proposeAbort = null;
    if (this.recordingId) this.deps.recognizer.cancelRecording(this.recordingId);
    this.releaseMic();
    this.dropAudio();
    this.recordingId = null;
    this.partial = "";
    this.partialInFlight = false;
    const restore = this.draft && this.sameScope(this.draft.scope) && ["recording", "paused", "transcribing"].includes(this.stateValue) ? this.draft : null;
    this.draft = null;
    this.error = null;
    this.notice = null;
    if (restore) {
      this.utterance = restore;
      this.set("review");
      return;
    }
    if (this.utterance && !this.utterance.applied) this.utterance = null;
    this.set("idle");
  }

  /* ── the transcript ──────────────────────────────────────── */

  /** The person's own text replaces the transcript. Proposals made before it no longer count. */
  edit(text: string): void {
    const u = this.utterance;
    if (!u || u.applied || !["review", "proposed", "error"].includes(this.stateValue)) return;
    if (text === u.transcript) return;
    this.proposeAbort?.abort();
    u.transcript = text;
    u.edited = true;
    // Words the person wrote are theirs: a plan's changes no longer stand for them.
    delete u.planned;
    delete u.undoOf;
    u.revision++;
    // Answers given about the old words don't carry over to new ones.
    u.clarifications = [];
    u.result = null;
    u.resultRevision = null;
    u.question = null;
    u.repeatOf = this.repeatOf(u);
    u.repeatConfirmed = false;
    this.error = null;
    this.set("review");
  }

  /** The person's answer to "which amount did you mean?": the repair is applied to that one. */
  answerRepair(candidate: string): void {
    const u = this.utterance;
    const q = u?.question;
    if (!u || !q || !q.candidates.includes(candidate) || u.applied) return;
    const repaired = applyCorrections(q.draft, q.said, this.deps.reference(), { target: candidate });
    if (repaired.kind !== "applied") return;
    this.proposeAbort?.abort();
    u.transcript = repaired.text;
    u.repairs = [...u.repairs, ...repaired.edits];
    u.question = null;
    u.revision++;
    u.clarifications = [];
    u.result = null;
    u.resultRevision = null;
    u.repeatOf = this.repeatOf(u);
    u.repeatConfirmed = false;
    this.set("review");
  }

  private repeatOf(u: Utterance): string | null {
    const words = comparable(u.transcript);
    if (!words) return null;
    const now = this.clock.now();
    const earlier = this.applied.find(
      (a) => a.id !== u.id && a.scope.accountId === u.scope.accountId && a.appliedAt !== null && now - a.appliedAt <= this.settings.repeatWindowMs && comparable(a.transcript) === words,
    );
    return earlier?.id ?? null;
  }

  /** The person says the repeat is meant: a second, separate change. */
  confirmRepeat(): void {
    if (this.utterance?.repeatOf) {
      this.utterance.repeatConfirmed = true;
      this.emit();
    }
  }

  /* ── proposing, approving, executing ─────────────────────── */

  /**
   * Proposes the transcript as it stands. `clarifications`, when given, are the
   * person's answers to Echo's questions about this same revision: they replace
   * the earlier ones, and the proposals are worked out again with the same
   * request id, so an answer can never make a change apply twice. Every earlier
   * proposal (and anything approved from it) stops counting the moment this
   * starts.
   */
  async propose(clarifications?: Clarification[], options: { retry?: boolean } = {}): Promise<EchoResult | null> {
    const u = this.utterance;
    // A retry after a partial save proposes the same, locked words again: the receipts of what
    // was applied make those changes "already applied", so only what failed can apply now.
    const states = options.retry ? ["review", "proposed", "done"] : ["review", "proposed"];
    if (!u || (u.applied && !options.retry) || !states.includes(this.stateValue) || !u.transcript.trim()) return null;
    if (!this.sameScope(u.scope)) {
      this.onAccountChanged();
      return null;
    }
    if (clarifications) u.clarifications = [...clarifications];
    u.result = null;
    u.resultRevision = null;
    const revision = u.revision;
    const request: EchoRequest = {
      requestId: u.requestId,
      scope: { ...u.scope },
      text: u.transcript,
      source: u.typed ? { kind: "typed", providerId: "keyboard" } : speechInputSource(this.settings.providerId, u.segments),
      reference: this.deps.reference(),
      permissions: this.deps.permissions(),
      ...(u.clarifications.length ? { clarifications: [...u.clarifications] } : {}),
      ...(u.planned?.length ? { planned: u.planned.map((o) => ({ ...o })) } : {}),
      ...(u.planned?.length && u.undoOf ? { undoOf: u.undoOf } : {}),
    };
    const abort = new AbortController();
    this.proposeAbort?.abort();
    this.proposeAbort = abort;
    this.set("proposing");
    let result: EchoResult;
    try {
      result = await this.deps.echo.propose(request, this.deps.snapshot(), {
        signal: abort.signal,
        session: { accountId: () => this.deps.scope()?.accountId ?? null, generation: () => this.deps.scope()?.generation ?? -1 },
      });
    } catch {
      if (this.proposeAbort === abort) this.proposeAbort = null;
      if (this.utterance === u && u.revision === revision) {
        this.error = "recognition_failed";
        this.set("review");
      }
      return null;
    }
    if (this.proposeAbort === abort) this.proposeAbort = null;
    // Edited, cancelled or switched away while the agents worked: this result belongs to nothing.
    if (abort.signal.aborted || this.utterance !== u || u.revision !== revision || !this.sameScope(u.scope)) return null;
    u.result = result;
    u.resultRevision = revision;
    this.set("proposed");
    return result;
  }

  /**
   * Approves the chosen proposals. Only a pointer or keyboard action on a
   * shown proposal can call this; nothing said is ever an approval.
   */
  approve(proposalIds: string[], via: "pointer" | "keyboard", approvedAt: string): EchoApproval | { refused: string } {
    const u = this.utterance;
    if (via !== "pointer" && via !== "keyboard") return { refused: "approval_requires_gesture" };
    if (!u?.result || this.stateValue !== "proposed") return { refused: "nothing_proposed" };
    if (u.resultRevision !== u.revision) return { refused: "stale_proposals" };
    if (!this.sameScope(u.scope)) return { refused: "account_changed" };
    if (u.repeatOf && !u.repeatConfirmed) return { refused: "repeat_not_confirmed" };
    const a = this.deps.echo.approve(u.result, proposalIds, approvedAt);
    return "refused" in a ? { refused: a.refused } : a;
  }

  async execute<R>(approval: EchoApproval, executor: ExecutorPort<R>): Promise<R | null> {
    const u = this.utterance;
    if (!u?.result || this.stateValue !== "proposed" || u.resultRevision !== u.revision || !this.sameScope(u.scope)) return null;
    this.set("executing");
    let outcome: { applied: boolean; report: R };
    try {
      outcome = await executor.execute(u.result, approval);
    } catch (e) {
      // Nothing is known to have been written: the proposals stay as they were, and a retry keeps the request id.
      if (this.utterance === u) this.set("proposed");
      throw e;
    }
    const { applied, report } = outcome;
    if (applied) {
      u.applied = true;
      u.appliedAt = this.clock.now();
      this.applied.push(u);
      if (this.applied.length > 50) this.applied.shift();
    }
    this.set(this.sameScope(u.scope) ? "done" : "idle");
    return report;
  }

  /* ── the account ─────────────────────────────────────────── */

  /** The signed-in account changed (switch, sign-out): stop and forget everything of the old one. */
  onAccountChanged(): void {
    this.proposeAbort?.abort();
    this.proposeAbort = null;
    if (this.recordingId) this.deps.recognizer.cancelRecording(this.recordingId, "account_changed");
    const now = this.deps.scope();
    if (now) this.deps.recognizer.setGeneration(now.generation);
    this.releaseMic();
    this.dropAudio();
    this.recordingId = null;
    this.utterance = null;
    this.draft = null;
    this.applied.length = 0;
    this.partial = "";
    this.partialInFlight = false;
    this.error = null;
    this.notice = null;
    this.set("idle");
  }

  /** Ends the session: the microphone off, recognition cancelled, nothing kept. */
  dispose(): void {
    if (this.disposed) return;
    this.cancel();
    this.utterance = null;
    this.applied.length = 0;
    this.disposed = true;
  }
}
