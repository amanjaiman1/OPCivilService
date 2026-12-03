import type { InputSegment, InputSource } from "../types";

/* ════════════════════════════════════════════════════════════════
   PROJECT ECHO — the speech layer's contracts
   The speech layer turns sound into words. It never sees an account's
   records: it is given audio, a language setting and, at most, a short
   list of words likely to be said, and it returns text with what the
   recogniser itself measured. Where those words belong in the app is
   the agents' business, after a person has read (and can correct) the
   transcript.
   ════════════════════════════════════════════════════════════════ */

/** "auto" detects between the languages DoOrDie supports. */
export type SpeechLanguage = "auto" | "en" | "hi";
export const SUPPORTED_LANGUAGES = ["en", "hi"] as const;

/** Vocabulary for the recogniser: one text, or one per language (chosen after detection). */
export type SpeechPrompt = string | { en?: string; hi?: string };

/** Longest prompt text the worker accepts, per language. */
export const MAX_PROMPT_CHARS = 600;

export function isSpeechPrompt(p: unknown): p is SpeechPrompt {
  const ok = (s: unknown) => s === undefined || (typeof s === "string" && s.length <= MAX_PROMPT_CHARS);
  if (typeof p === "string") return ok(p);
  if (!p || typeof p !== "object" || Array.isArray(p)) return false;
  const keys = Object.keys(p);
  return keys.every((k) => k === "en" || k === "hi") && ok((p as { en?: unknown }).en) && ok((p as { hi?: unknown }).hi);
}

/** One window's words, as the recogniser returned them. */
export interface TranscriptSegment {
  windowIndex: number;
  text: string;
  /** Where the window sits in the recording, from sample positions. */
  startMs: number;
  endMs: number;
  /** A partial result can still change; only final segments make a transcript. */
  final: boolean;
  /** The language the recogniser wrote in. */
  language: string;
  /** Detected-language probability, or null when the language was set. */
  languageProbability: number | null;
  /** Probability of "no speech" the recogniser gave. */
  noSpeechProbability: number;
  /** exp(mean token log-probability): the recogniser's own score, 0–1. Not authorisation. */
  score: number;
  /** Generation stopped on a loop of repeated words. */
  repetition: boolean;
}

export type SpeechErrorCode =
  | "insecure_context"
  | "capture_unsupported"
  | "permission_denied"
  | "no_microphone"
  | "device_in_use"
  | "device_disconnected"
  | "capture_failed"
  | "max_duration"
  | "model_not_installed"
  | "model_corrupt"
  | "model_load_failed"
  | "webgpu_failed"
  | "gpu_device_lost"
  | "out_of_memory"
  | "worker_crashed"
  | "worker_unavailable"
  | "recognition_failed"
  | "recognition_timeout"
  | "no_speech"
  | "cancelled"
  | "stale_result"
  | "account_changed";

export class SpeechError extends Error {
  constructor(readonly code: SpeechErrorCode, message: string = code) {
    super(message);
    this.name = "SpeechError";
  }
}

/** The InputSource an Echo request gets for recognised speech: real positions and the recogniser's own scores. */
export function speechInputSource(providerId: string, segments: readonly TranscriptSegment[]): InputSource {
  const finals = segments.filter((s) => s.final && s.text.trim());
  const mapped: InputSegment[] = finals.map((s) => ({
    text: s.text,
    startMs: s.startMs,
    endMs: s.endMs,
    language: s.language === "hi" ? "hi" : s.language === "en" ? "en" : s.language,
    confidence: Math.round(s.score * 1000) / 1000,
  }));
  return { kind: "local-speech", providerId, segments: mapped };
}
