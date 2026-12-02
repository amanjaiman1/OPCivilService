import { isSpeechPrompt, type SpeechErrorCode, type SpeechLanguage, type SpeechPrompt, type TranscriptSegment } from "./contracts";

/* ════════════════════════════════════════════════════════════════
   PROJECT ECHO — the transcription worker protocol (echo.speech/1)
   Messages between the page and the worker that runs the recogniser.
   Every message names a request id; requests also carry the session's
   account generation, so a reply that arrives after an account switch
   or a cancellation is recognised and dropped. Audio crosses as a
   transferred buffer and is never echoed back. No message has a place
   for an account id, a record or a transcript from the agents.
   ════════════════════════════════════════════════════════════════ */

export const SPEECH_PROTOCOL = "echo.speech/1" as const;

export type Device = "webgpu" | "wasm";

export type ToWorker =
  | { protocol: typeof SPEECH_PROTOCOL; type: "load"; requestId: string; generation: number; modelId: string; device: Device; threads: number }
  | {
      protocol: typeof SPEECH_PROTOCOL;
      type: "transcribe";
      requestId: string;
      generation: number;
      recordingId: string;
      windowIndex: number;
      final: boolean;
      audio: Float32Array;
      startMs: number;
      endMs: number;
      language: SpeechLanguage;
      /** A short list of likely words (bounded, see vocabulary.ts). Never records or ids. */
      prompt?: SpeechPrompt;
    }
  | { protocol: typeof SPEECH_PROTOCOL; type: "cancel"; requestId: string }
  | { protocol: typeof SPEECH_PROTOCOL; type: "dispose"; requestId: string };

export interface RecognitionTimings {
  featuresMs: number;
  encoderMs: number;
  decoderMs: number;
  steps: number;
  totalMs: number;
  audioMs: number;
}

export type FromWorker =
  | { protocol: typeof SPEECH_PROTOCOL; type: "loaded"; requestId: string; generation: number; modelId: string; device: Device; loadMs: number; reused: boolean }
  | { protocol: typeof SPEECH_PROTOCOL; type: "progress"; requestId: string; stage: "read" | "compile"; loaded: number; total: number }
  | { protocol: typeof SPEECH_PROTOCOL; type: "partial"; requestId: string; generation: number; text: string }
  | { protocol: typeof SPEECH_PROTOCOL; type: "result"; requestId: string; generation: number; recordingId: string; segment: TranscriptSegment; timings: RecognitionTimings }
  | { protocol: typeof SPEECH_PROTOCOL; type: "cancelled"; requestId: string }
  | { protocol: typeof SPEECH_PROTOCOL; type: "disposed"; requestId: string }
  | { protocol: typeof SPEECH_PROTOCOL; type: "error"; requestId: string; code: SpeechErrorCode; message: string };

const TYPES = new Set(["loaded", "progress", "partial", "result", "cancelled", "disposed", "error"]);

/** Whether a message from a worker is a well-formed protocol message. */
export function isFromWorker(m: unknown): m is FromWorker {
  const x = m as Partial<FromWorker> | null;
  if (!x || typeof x !== "object" || x.protocol !== SPEECH_PROTOCOL || typeof x.type !== "string" || !TYPES.has(x.type) || typeof x.requestId !== "string") return false;
  if (x.type === "result") {
    const r = x as Extract<FromWorker, { type: "result" }>;
    return typeof r.generation === "number" && typeof r.recordingId === "string" && !!r.segment && typeof r.segment.text === "string" && typeof r.segment.final === "boolean";
  }
  if (x.type === "partial") return typeof (x as { text?: unknown }).text === "string";
  if (x.type === "error") return typeof (x as { code?: unknown }).code === "string";
  return true;
}

/** Whether a message to a worker is well formed (the worker checks every message it receives). */
export function isToWorker(m: unknown): m is ToWorker {
  const x = m as Partial<ToWorker> | null;
  if (!x || typeof x !== "object" || x.protocol !== SPEECH_PROTOCOL || typeof x.requestId !== "string") return false;
  switch (x.type) {
    case "load":
      return typeof x.modelId === "string" && (x.device === "webgpu" || x.device === "wasm") && Number.isInteger(x.threads) && typeof x.generation === "number";
    case "transcribe":
      return x.audio instanceof Float32Array && typeof x.recordingId === "string" && Number.isInteger(x.windowIndex) && typeof x.final === "boolean" && ["auto", "en", "hi"].includes(String(x.language)) && (x.prompt === undefined || isSpeechPrompt(x.prompt));
    case "cancel":
    case "dispose":
      return true;
    default:
      return false;
  }
}
