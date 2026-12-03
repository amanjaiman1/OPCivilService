import type { ISODate } from "../types";

/* ════════════════════════════════════════════════════════════════
   PROJECT FOCUS — the shapes
   A Focus session is measured by one engine (engine.ts) from wall-clock
   timestamps and closed stretches of focus and break, never from a
   counter. While it runs it lives on this device only (controller.ts);
   once it ends it becomes a compact record in the account's synced
   profile (`profile.focus`), and its focused minutes may be credited to
   the Daily Journal, which stays the record of study time.

   Pure types: nothing here touches the browser or the store.
   ════════════════════════════════════════════════════════════════ */

export type FocusMode = "pomodoro" | "deep" | "countdown" | "stopwatch";

export const FOCUS_MODES: readonly FocusMode[] = ["pomodoro", "deep", "countdown", "stopwatch"];

/** What a session is set up to do. Minutes throughout; validated by `checkPlan`. */
export interface FocusPlan {
  /** Minutes of focus per interval: one Pomodoro cycle, or the whole countdown or deep-work block. Null for a stopwatch. */
  focusMin: number | null;
  /** A Pomodoro short break, and the length offered for a break in the other modes. */
  shortBreakMin: number;
  /** A Pomodoro long break. */
  longBreakMin: number;
  /** A Pomodoro long break comes after this many focus cycles. */
  longEvery: number;
  /** How many Pomodoro cycles the session aims for; null: until finished. */
  cycles: number | null;
  /** A Pomodoro break starts by itself when a focus interval ends. Break time is never study, so this can't add any. */
  autoBreak: boolean;
}

/**
 * Where a session is.
 *
 * - `running`, `break_running`: a stretch of focus or break is open and counting.
 * - `paused`, `break_paused`: stopped by the person; nothing counts.
 * - `awaiting_break`: a focus interval reached its end (a Pomodoro cycle, or a
 *   countdown's "time's up"); nothing counts until the person chooses.
 * - `awaiting_next_cycle`: a break ended or was skipped; the next focus
 *   interval starts only when the person says so.
 * - `interrupted`: time stopped being measurable (the clock went back, a
 *   stopwatch was left unattended); nothing counts until the person decides.
 * - `completed`, `cancelled`: ended. A completed session can be credited; a
 *   cancelled one can't.
 */
export type FocusState =
  | "running"
  | "paused"
  | "break_running"
  | "break_paused"
  | "awaiting_break"
  | "awaiting_next_cycle"
  | "interrupted"
  | "completed"
  | "cancelled";

export const ACTIVE_STATES: readonly FocusState[] = ["running", "paused", "break_running", "break_paused", "awaiting_break", "awaiting_next_cycle", "interrupted"];

export type FocusPhase = "focus" | "break";

/** A closed stretch, in wall-clock milliseconds. `confirmed`: time the page couldn't watch, kept because the person said so. */
export interface FocusSegment {
  kind: FocusPhase;
  start: number;
  end: number;
  cycle: number;
  confirmed?: boolean;
}

/** The stretch counting now. */
export interface FocusOpen {
  kind: FocusPhase;
  start: number;
  /** When it ends by itself: a countdown's, a cycle's or a break's end, or a stopwatch's limit. */
  deadline: number;
  /** The deadline is the session's limit, not the interval's own end. */
  capped: boolean;
  cycle: number;
  long?: boolean;
}

export type DistractionCategory = "phone" | "social" | "interruption" | "concentration" | "other";

export const DISTRACTION_CATEGORIES: readonly DistractionCategory[] = ["phone", "social", "interruption", "concentration", "other"];

/** Self-reported, and nothing else: the app never watches for distractions. */
export interface FocusDistraction {
  at: number;
  category: DistractionCategory | null;
  note?: string;
}

export type InterruptionReason = "clock_changed" | "unattended" | "stale";

export interface FocusInterruption {
  /** The last moment the time was measurable. */
  at: number;
  /** When it was noticed. The time between is counted nowhere, unless the person keeps it (stopwatch only). */
  detectedAt: number;
  reason: InterruptionReason;
  /** What was counting when it stopped. */
  was: FocusPhase;
}

export type FocusEndReason = "finished" | "max_duration" | "cancelled";

export interface FocusSession {
  v: 1;
  id: string;
  accountId: string;
  mode: FocusMode;
  plan: FocusPlan;
  subjectId: string | null;
  topicId: string | null;
  roadmap: { planId: string; itemId: string } | null;
  objective: string;
  /** The device's time zone when it started: days are split in it. */
  zone: string;
  state: FocusState;
  createdAt: number;
  segments: FocusSegment[];
  open: FocusOpen | null;
  /** When the current stop began, in any state where nothing counts. */
  idleSince: number | null;
  /** Closed stops: pauses and waits between intervals. */
  pausedMs: number;
  /** Time nobody could measure (interruptions not kept). */
  unmeasuredMs: number;
  /** Minutes added to the current focus interval. */
  extraMin: number;
  /** Minutes added over the whole session, for the planned length. */
  extraTotalMin: number;
  /** A paused break: what was left of it, and whether it was a long one. */
  held: { remainingMs: number; long: boolean } | null;
  /** The focus interval now (1-based). A countdown or deep-work block is one interval. */
  cycle: number;
  completedCycles: number;
  distractions: FocusDistraction[];
  interruption: FocusInterruption | null;
  endedAt: number | null;
  endReason: FocusEndReason | null;
  /** Bumped by every change, so a stale callback or another tab's older copy is refused. */
  rev: number;
  /** The last time this session was seen live on this device. */
  seenAt: number;
}

/** What the session has measured at a moment. Milliseconds. */
export interface FocusMeasure {
  focusMs: number;
  breakMs: number;
  pausedMs: number;
  unmeasuredMs: number;
  /** Focus kept from an interruption because the person said so (part of `focusMs`). */
  confirmedMs: number;
  /** From the start to now (or the end). */
  elapsedMs: number;
  phase: FocusPhase | "idle";
  /** The current interval's length; null for a stopwatch's focus. */
  intervalMs: number | null;
  intervalDoneMs: number;
  /** Until the open stretch ends by itself (or would, once resumed); null for a stopwatch's focus. */
  remainingMs: number | null;
  /** 0–1 through the current interval; null without one. */
  progress: number | null;
  cycle: number;
  completedCycles: number;
}

/* ── the synced record ───────────────────────────────────────── */

export type FocusCreditStatus =
  /** Not in the journal. */
  | "none"
  /** The person chose not to credit it (it can be credited later). */
  | "kept"
  /** Written to the journal on this device; the cloud hasn't confirmed it. */
  | "applied"
  /** The cloud confirmed the push. */
  | "synced"
  /** A fresh read of the cloud copy holds exactly the credit. */
  | "verified"
  /** The cloud copy differs (another device changed the day): look at it; nothing is re-applied. */
  | "conflicted";

export interface FocusCreditEntry {
  date: ISODate;
  entryId: string;
  minutes: number;
  /** The subject's minutes on that day before and after the credit. */
  before: number;
  after: number;
}

export interface FocusCredit {
  status: FocusCreditStatus;
  at?: string;
  subjectId?: string;
  entries?: FocusCreditEntry[];
  checkedAt?: string;
  problem?: string;
}

/** A finished session, as the account keeps it (`profile.focus.sessions`). Compact: no ticks, no segments. */
export interface FocusRecord {
  id: string;
  mode: FocusMode;
  outcome: "completed" | "cancelled";
  subjectId: string | null;
  topicId: string | null;
  roadmap?: { planId: string; itemId: string };
  objective?: string;
  note?: string;
  zone: string;
  startedAt: string;
  endedAt: string;
  /** The planned length of the focus (countdown, deep work, Pomodoro cycles × length); null for a stopwatch or open-ended Pomodoro. */
  plannedMin: number | null;
  focusMs: number;
  breakMs: number;
  pausedMs: number;
  unmeasuredMs?: number;
  confirmedMs?: number;
  cycles: number;
  distractions: { at: string; category: DistractionCategory | null; note?: string }[];
  /** Focus per local day in `zone`: what a credit adds. */
  days: { date: ISODate; ms: number }[];
  interrupted?: boolean;
  endReason: FocusEndReason;
  credit: FocusCredit;
}

/* ── preferences and the account's Focus data ─────────────────── */

export interface FocusPreferences {
  mode: FocusMode;
  pomodoroMin: number;
  shortBreakMin: number;
  longBreakMin: number;
  longEvery: number;
  cycles: number | null;
  deepMin: number;
  countdownMin: number;
  autoBreak: boolean;
  sound: boolean;
  /** 0–100. */
  volume: number;
  notify: boolean;
  lastSubjectId: string | null;
}

/** `profile.focus`: inside the profile, so older clients keep it (they keep every profile field they don't know). */
export interface FocusAccountData {
  v: 1;
  prefs?: FocusPreferences;
  sessions?: FocusRecord[];
}

/** The marker a credited session leaves on its journal day, in the same record as the minutes it added. */
export interface FocusJournalCredit {
  /** `<session id>@<date>`. */
  id: string;
  sessionId: string;
  subjectId: string;
  minutes: number;
  at: string;
}
