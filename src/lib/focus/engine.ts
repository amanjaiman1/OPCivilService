import type { FocusDistraction, FocusMeasure, FocusMode, FocusOpen, FocusPhase, FocusPlan, FocusSession, FocusState, InterruptionReason, DistractionCategory } from "./types";
import { ACTIVE_STATES } from "./types";

/* ════════════════════════════════════════════════════════════════
   PROJECT FOCUS — the timer engine
   One engine for all four modes. A session is a list of closed
   stretches of focus and break, each with a wall-clock start and end,
   plus the one stretch counting now, which ends by itself at its
   deadline. Elapsed time is always worked out from those timestamps:
   nothing is decremented, so a late or skipped callback, a throttled
   background tab or a page that slept can't add or lose a second. A
   deadline that passed while nobody was looking closes the stretch at
   the deadline, not when the page woke up.

   Pure and immutable: every transition takes a session and a time and
   returns a new session (or throws FocusError for one it doesn't
   allow), so it can be tested with a fake clock and shared with a
   native app later. The browser part is controller.ts.
   ════════════════════════════════════════════════════════════════ */

const MIN = 60_000;

/** Validated limits, in minutes unless named otherwise. */
export const FOCUS_LIMITS = {
  pomodoro: { min: 5, max: 120 },
  deep: { min: 15, max: 240 },
  countdown: { min: 1, max: 240 },
  shortBreak: { min: 1, max: 30 },
  longBreak: { min: 5, max: 60 },
  longEvery: { min: 2, max: 8 },
  cycles: { min: 1, max: 12 },
  manualBreak: { min: 1, max: 60 },
  extend: { min: 1, max: 60 },
  /** Most one focus interval may hold, extensions included. */
  intervalMax: 480,
  /** A stopwatch stops itself after this much focus. */
  stopwatchMax: 240,
  /** Most focus one session may hold. */
  sessionMax: 600,
  objective: 140,
  note: 500,
  distractions: 100,
  distractionNote: 140,
} as const;

/** When time stops being measurable. */
export const FOCUS_GAPS = {
  /** A stopwatch not seen for longer than this was left unattended. */
  unattendedMs: 30 * MIN,
  /** A session not seen for longer than this can't be measured at all. */
  staleMs: 12 * 60 * MIN,
  /** The clock may step back this much (a sync, rounding) without counting as a change. */
  skewMs: 5_000,
} as const;

export type FocusErrorCode = "invalid_plan" | "invalid_transition" | "limit" | "invalid_input";

export class FocusError extends Error {
  constructor(
    readonly code: FocusErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "FocusError";
  }
}

const deny = (s: FocusSession, action: string): never => {
  throw new FocusError("invalid_transition", `Can't ${action} a session that is ${s.state.replace(/_/g, " ")}.`);
};

const isWhole = (n: unknown): n is number => typeof n === "number" && Number.isInteger(n);
const within = (n: unknown, r: { min: number; max: number }) => isWhole(n) && n >= r.min && n <= r.max;

/** Why a plan can't run, or null when it can. */
export function checkPlan(mode: FocusMode, plan: FocusPlan): string | null {
  if (!plan || typeof plan !== "object") return "Choose how long to focus.";
  if (mode === "stopwatch") {
    if (plan.focusMin !== null) return "A stopwatch has no set length.";
  } else {
    const range = FOCUS_LIMITS[mode];
    if (!within(plan.focusMin, range)) return `Focus for ${range.min} to ${range.max} minutes.`;
  }
  if (!within(plan.shortBreakMin, mode === "pomodoro" ? FOCUS_LIMITS.shortBreak : FOCUS_LIMITS.manualBreak)) return "A short break is 1 to 30 minutes.";
  if (mode === "pomodoro") {
    if (!within(plan.longBreakMin, FOCUS_LIMITS.longBreak)) return "A long break is 5 to 60 minutes.";
    if (!within(plan.longEvery, FOCUS_LIMITS.longEvery)) return "A long break comes after 2 to 8 cycles.";
    if (plan.cycles !== null && !within(plan.cycles, FOCUS_LIMITS.cycles)) return "Aim for 1 to 12 cycles, or leave it open.";
  }
  if (typeof plan.autoBreak !== "boolean") return "Choose whether breaks start by themselves.";
  return null;
}

export interface StartInput {
  id: string;
  accountId: string;
  mode: FocusMode;
  plan: FocusPlan;
  subjectId: string | null;
  topicId: string | null;
  roadmap: { planId: string; itemId: string } | null;
  objective: string;
  zone: string;
}

/* ── small helpers ───────────────────────────────────────────── */

const isActive = (s: FocusSession) => ACTIVE_STATES.includes(s.state);

function bump(s: FocusSession, patch: Partial<FocusSession>): FocusSession {
  return { ...s, ...patch, rev: s.rev + 1 };
}

/** The current interval's length; null for a stopwatch. */
function targetMs(s: FocusSession): number | null {
  return s.plan.focusMin === null ? null : (s.plan.focusMin + s.extraMin) * MIN;
}

function focusClosed(s: FocusSession, cycle?: number): number {
  let n = 0;
  for (const g of s.segments) if (g.kind === "focus" && (cycle === undefined || g.cycle === cycle)) n += g.end - g.start;
  return n;
}

function openPart(s: FocusSession, now: number): number {
  return s.open ? Math.max(0, Math.min(now, s.open.deadline) - s.open.start) : 0;
}

/** Closes the counting stretch at `at` (never past its deadline). */
function closeOpen(s: FocusSession, at: number): FocusSession {
  if (!s.open) return s;
  const end = Math.max(s.open.start, Math.min(at, s.open.deadline));
  const segments = end > s.open.start ? [...s.segments, { kind: s.open.kind, start: s.open.start, end, cycle: s.open.cycle }] : s.segments;
  return { ...s, segments, open: null };
}

function endIdle(s: FocusSession, at: number): FocusSession {
  if (s.idleSince === null) return s;
  return { ...s, pausedMs: s.pausedMs + Math.max(0, at - s.idleSince), idleSince: null };
}

/** Opens a focus stretch for what's left of the current interval, within the session's limits. */
function openFocus(s: FocusSession, now: number): FocusSession {
  const total = focusClosed(s);
  const sessionLeft = FOCUS_LIMITS.sessionMax * MIN - total;
  const target = targetMs(s);
  const own = target === null ? FOCUS_LIMITS.stopwatchMax * MIN - total : target - focusClosed(s, s.cycle);
  const left = Math.min(own, sessionLeft);
  if (left <= 0) throw new FocusError("limit", "This session has reached its limit. Finish it to save what it measured.");
  const open: FocusOpen = { kind: "focus", start: now, deadline: now + left, capped: target === null || sessionLeft < own, cycle: s.cycle };
  return { ...s, open };
}

function openBreak(s: FocusSession, now: number, ms: number, long: boolean): FocusSession {
  return { ...s, open: { kind: "break", start: now, deadline: now + ms, capped: false, cycle: s.cycle, long } };
}

/** The next Pomodoro break's length and kind, after `completed` cycles. */
function nextBreak(s: FocusSession): { ms: number; long: boolean } {
  const long = s.mode === "pomodoro" && s.completedCycles > 0 && s.completedCycles % s.plan.longEvery === 0;
  return { ms: (long ? s.plan.longBreakMin : s.plan.shortBreakMin) * MIN, long };
}

/** Whether the current interval's focus is all done. */
function intervalDone(s: FocusSession): boolean {
  const target = targetMs(s);
  return target !== null && focusClosed(s, s.cycle) >= target;
}

/* ── starting ────────────────────────────────────────────────── */

export function startSession(input: StartInput, now: number): FocusSession {
  const problem = checkPlan(input.mode, input.plan);
  if (problem) throw new FocusError("invalid_plan", problem);
  if (typeof input.id !== "string" || !input.id || typeof input.accountId !== "string" || !input.accountId) throw new FocusError("invalid_input", "A session needs an id and an account.");
  const objective = (input.objective ?? "").trim().slice(0, FOCUS_LIMITS.objective);
  const base: FocusSession = {
    v: 1,
    id: input.id,
    accountId: input.accountId,
    mode: input.mode,
    plan: { ...input.plan, autoBreak: input.mode === "pomodoro" ? input.plan.autoBreak : false },
    subjectId: input.subjectId,
    topicId: input.subjectId ? input.topicId : null,
    roadmap: input.roadmap,
    objective,
    zone: input.zone,
    state: "running",
    createdAt: now,
    segments: [],
    open: null,
    idleSince: null,
    pausedMs: 0,
    unmeasuredMs: 0,
    extraMin: 0,
    extraTotalMin: 0,
    held: null,
    cycle: 1,
    completedCycles: 0,
    distractions: [],
    interruption: null,
    endedAt: null,
    endReason: null,
    rev: 1,
    seenAt: now,
  };
  return openFocus(base, now);
}

/* ── deadlines ───────────────────────────────────────────────── */

/**
 * Brings a session up to `now`: every deadline that has passed is handled
 * at the moment it passed, in order (a Pomodoro cycle that ended, the break
 * that started by itself, that break ending). Nothing past a deadline is
 * counted, however late this runs. Returns the same object when nothing was due.
 */
export function advance(s: FocusSession, now: number): FocusSession {
  let cur = s;
  for (let guard = 0; guard < 64 && cur.open && now >= cur.open.deadline; guard++) {
    const open = cur.open;
    const at = open.deadline;
    if (open.kind === "focus") {
      cur = closeOpen(cur, at);
      if (open.capped && !intervalDone(cur)) {
        // The stopwatch's or the session's limit: it ends here, with what it measured.
        cur = bump(cur, { state: "completed", endedAt: at, endReason: "max_duration", idleSince: null });
        break;
      }
      cur = { ...cur, completedCycles: cur.completedCycles + 1 };
      const goalReached = cur.mode === "pomodoro" && cur.plan.cycles !== null && cur.completedCycles >= cur.plan.cycles;
      if (cur.mode === "pomodoro" && cur.plan.autoBreak && !goalReached) {
        const b = nextBreak(cur);
        cur = bump(openBreak(cur, at, b.ms, b.long), { state: "break_running" });
        continue;
      }
      cur = bump(cur, { state: "awaiting_break", idleSince: at });
      break;
    }
    cur = bump(closeOpen(cur, at), { state: "awaiting_next_cycle", idleSince: at, held: null });
  }
  return cur;
}

/* ── the person's actions ────────────────────────────────────── */

export function pause(s: FocusSession, now: number): FocusSession {
  const cur = advance(s, now);
  if (cur.state === "running") return bump(closeOpen(cur, now), { state: "paused", idleSince: now });
  if (cur.state === "break_running") {
    const remainingMs = Math.max(0, cur.open!.deadline - now);
    return bump(closeOpen(cur, now), { state: "break_paused", idleSince: now, held: { remainingMs, long: Boolean(cur.open!.long) } });
  }
  return deny(cur, "pause");
}

export function resume(s: FocusSession, now: number): FocusSession {
  const cur = advance(s, now);
  if (cur.state === "paused") return bump(openFocus(endIdle(cur, now), now), { state: "running" });
  if (cur.state === "break_paused") {
    const held = cur.held ?? { remainingMs: cur.plan.shortBreakMin * MIN, long: false };
    if (held.remainingMs <= 0) return bump(endIdle(cur, now), { state: "awaiting_next_cycle", idleSince: now, held: null });
    return bump(openBreak(endIdle(cur, now), now, held.remainingMs, held.long), { state: "break_running", held: null });
  }
  return deny(cur, "resume");
}

/** Adds minutes to the current focus interval. A countdown that has run out reopens for them. */
export function extend(s: FocusSession, minutes: number, now: number): FocusSession {
  if (!within(minutes, FOCUS_LIMITS.extend)) throw new FocusError("invalid_input", "Extend by 1 to 60 minutes.");
  const cur = advance(s, now);
  if (cur.mode === "stopwatch") return deny(cur, "extend");
  const target = (cur.plan.focusMin ?? 0) + cur.extraMin + minutes;
  if (target > FOCUS_LIMITS.intervalMax) throw new FocusError("limit", `One interval holds at most ${FOCUS_LIMITS.intervalMax / 60} hours.`);
  if (focusClosed(cur) + openPart(cur, now) >= FOCUS_LIMITS.sessionMax * MIN) throw new FocusError("limit", "This session has reached its limit.");
  const grown = { ...cur, extraMin: cur.extraMin + minutes, extraTotalMin: cur.extraTotalMin + minutes };
  if (cur.state === "running") {
    // Re-open from the same start with the longer interval: nothing measured changes.
    const closed = closeOpen(grown, now);
    return bump(openFocus(closed, now), { state: "running" });
  }
  if (cur.state === "paused") return bump(grown, {});
  if (cur.state === "awaiting_break") {
    // The interval had ended; with more time it goes on.
    const reopened = { ...endIdle(grown, now), completedCycles: Math.max(0, cur.completedCycles - 1) };
    return bump(openFocus(reopened, now), { state: "running" });
  }
  return deny(cur, "extend");
}

/** A break: the next Pomodoro break, or one of `minutes` in the other modes. */
export function beginBreak(s: FocusSession, now: number, minutes?: number): FocusSession {
  const cur = advance(s, now);
  const pomodoro = cur.mode === "pomodoro";
  if (minutes !== undefined && !within(minutes, FOCUS_LIMITS.manualBreak)) throw new FocusError("invalid_input", "A break is 1 to 60 minutes.");
  const manual = { ms: (minutes ?? cur.plan.shortBreakMin) * MIN, long: false };
  if (cur.state === "awaiting_break") {
    const b = pomodoro && minutes === undefined ? nextBreak(cur) : manual;
    return bump(openBreak(endIdle(cur, now), now, b.ms, b.long), { state: "break_running" });
  }
  // A Pomodoro's breaks come between cycles; the other modes may take one any time.
  if (pomodoro) return deny(cur, "take a break in");
  if (cur.state === "running") return bump(openBreak(closeOpen(cur, now), now, manual.ms, false), { state: "break_running" });
  if (cur.state === "paused") return bump(openBreak(endIdle(cur, now), now, manual.ms, false), { state: "break_running" });
  return deny(cur, "take a break in");
}

/** Straight on to focus: the next interval when this one is done, the rest of it when it isn't. */
function nextFocus(cur: FocusSession, now: number): FocusSession {
  const done = intervalDone(cur);
  const moved = done ? { ...cur, cycle: cur.cycle + 1, extraMin: 0 } : cur;
  return bump(openFocus(moved, now), { state: "running", held: null });
}

export function skipBreak(s: FocusSession, now: number): FocusSession {
  const cur = advance(s, now);
  if (cur.state === "awaiting_break") return nextFocus(endIdle(cur, now), now);
  if (cur.state === "break_running") return nextFocus(closeOpen(cur, now), now);
  if (cur.state === "break_paused") return nextFocus(endIdle(cur, now), now);
  return deny(cur, "skip the break of");
}

export function continueFocus(s: FocusSession, now: number): FocusSession {
  const cur = advance(s, now);
  if (cur.state !== "awaiting_next_cycle") return deny(cur, "continue");
  return nextFocus(endIdle(cur, now), now);
}

function end(s: FocusSession, now: number, state: "completed" | "cancelled"): FocusSession {
  const cur = advance(s, now);
  if (!isActive(cur)) return deny(cur, state === "completed" ? "finish" : "cancel");
  if (cur.open) return bump(closeOpen(cur, now), { state, endedAt: now, endReason: state === "completed" ? "finished" : "cancelled", idleSince: null, held: null });
  // Ended while nothing counted: the session ends where its last stretch did; the wait after it isn't part of it.
  const last = cur.segments.length ? cur.segments[cur.segments.length - 1].end : cur.createdAt;
  const at = cur.state === "interrupted" && cur.interruption ? Math.max(last, Math.min(cur.interruption.at, now)) : last;
  return bump(cur, { state, endedAt: at, endReason: state === "completed" ? "finished" : "cancelled", idleSince: null, held: null });
}

export const finish = (s: FocusSession, now: number) => end(s, now, "completed");
export const cancel = (s: FocusSession, now: number) => end(s, now, "cancelled");

export function addDistraction(s: FocusSession, now: number, category: DistractionCategory | null, note?: string): FocusSession {
  if (!isActive(s)) return deny(s, "note a distraction in");
  if (s.distractions.length >= FOCUS_LIMITS.distractions) throw new FocusError("limit", "This session has as many distractions noted as it can hold.");
  const d: FocusDistraction = { at: now, category };
  const text = note?.trim().slice(0, FOCUS_LIMITS.distractionNote);
  if (text) d.note = text;
  return bump(s, { distractions: [...s.distractions, d] });
}

/* ── when time can't be measured ─────────────────────────────── */

function interrupt(s: FocusSession, at: number, detectedAt: number, reason: InterruptionReason): FocusSession {
  let cur = advance(s, at);
  if (!cur.open) {
    // Nothing was counting: the gap is a wait like any other. A stop, or the end, is what it was.
    return cur;
  }
  const was: FocusPhase = cur.open.kind;
  cur = closeOpen(cur, at);
  const gap = Math.max(0, detectedAt - at);
  return bump(cur, { state: "interrupted", idleSince: Math.max(at, detectedAt), unmeasuredMs: cur.unmeasuredMs + gap, interruption: { at, detectedAt, reason, was }, held: null });
}

/**
 * Checks a session seen at `s.seenAt` against the clock now, before anything
 * reads it: after a reload, a sleep, a frozen tab or a clock change.
 *
 * - The clock is behind the last moment seen: it was changed. Counting stops
 *   at the last moment seen, for the person to decide.
 * - Not seen for 12 hours: nothing after the last moment seen is counted.
 * - A stopwatch not seen for 30 minutes was unattended: it stops at the last
 *   moment seen, and the person may keep the time if they were studying.
 * - Otherwise the wall clock measured it: deadlines that passed are handled
 *   at the deadline, so a countdown on a locked phone ends on time and
 *   counts exactly its length.
 */
export function reconcile(s: FocusSession, now: number): FocusSession {
  if (!isActive(s)) return s;
  if (now < s.seenAt - FOCUS_GAPS.skewMs) return { ...interrupt(s, s.seenAt, now, "clock_changed"), seenAt: now };
  const gap = now - s.seenAt;
  if (gap > FOCUS_GAPS.staleMs) return { ...interrupt(s, s.seenAt, now, "stale"), seenAt: now };
  if (s.mode === "stopwatch" && gap > FOCUS_GAPS.unattendedMs) {
    const atSeen = advance(s, s.seenAt);
    if (atSeen.open?.kind === "focus") return { ...interrupt(atSeen, s.seenAt, now, "unattended"), seenAt: now };
  }
  const cur = advance(s, now);
  return cur.seenAt === now ? cur : { ...cur, seenAt: Math.max(cur.seenAt, now) };
}

/**
 * The person's answer to an interruption: carry on from now, finish with
 * what was measured, or (a stopwatch left unattended) keep the time it was
 * away because they were studying all along.
 */
export function resolveInterruption(s: FocusSession, choice: "resume" | "finish" | "keep", now: number): FocusSession {
  if (s.state !== "interrupted" || !s.interruption) return deny(s, "resolve");
  const i = s.interruption;
  if (choice === "finish") return finish(s, now);
  if (choice === "keep") {
    if (s.mode !== "stopwatch" || i.reason !== "unattended" || i.was !== "focus") return deny(s, "keep the time of");
    const total = focusClosed(s);
    const room = Math.max(0, FOCUS_LIMITS.stopwatchMax * MIN - total);
    const end = Math.min(now, i.at + room);
    const kept = end > i.at ? [...s.segments, { kind: "focus" as const, start: i.at, end, cycle: s.cycle, confirmed: true }] : s.segments;
    const back = { ...s, segments: kept, unmeasuredMs: Math.max(0, s.unmeasuredMs - (i.detectedAt - i.at)), idleSince: null, interruption: null };
    if (end < now) return bump(back, { state: "completed", endedAt: end, endReason: "max_duration" });
    return bump(openFocus(back, now), { state: "running" });
  }
  const back = { ...endIdle(s, now), interruption: null };
  if (i.was === "break") return bump(back, { state: "awaiting_next_cycle", idleSince: now });
  if (intervalDone(back)) return bump(back, { state: "awaiting_break", idleSince: now });
  return bump(openFocus(back, now), { state: "running" });
}

/** Stamps the session as seen live now (a heartbeat), without changing anything it measured. */
export function seen(s: FocusSession, now: number): FocusSession {
  return now > s.seenAt ? { ...s, seenAt: now } : s;
}

/* ── reading it ──────────────────────────────────────────────── */

export function measure(s: FocusSession, now: number): FocusMeasure {
  const at = s.endedAt ?? now;
  let focusMs = 0;
  let breakMs = 0;
  let confirmedMs = 0;
  for (const g of s.segments) {
    const d = g.end - g.start;
    if (g.kind === "focus") {
      focusMs += d;
      if (g.confirmed) confirmedMs += d;
    } else breakMs += d;
  }
  const part = openPart(s, at);
  if (s.open?.kind === "focus") focusMs += part;
  else if (s.open?.kind === "break") breakMs += part;
  const pausedMs = s.pausedMs + (s.idleSince !== null && isActive(s) ? Math.max(0, at - s.idleSince) : 0);
  const target = targetMs(s);
  let intervalMs: number | null = null;
  let intervalDoneMs = 0;
  let remainingMs: number | null = null;
  if (s.open?.kind === "break") {
    intervalDoneMs = part;
    intervalMs = s.open.deadline - s.open.start;
    remainingMs = Math.max(0, s.open.deadline - at);
  } else if (s.state === "break_paused" && s.held) {
    remainingMs = s.held.remainingMs;
  } else {
    intervalDoneMs = focusClosed(s, s.cycle) + (s.open?.kind === "focus" ? part : 0);
    intervalMs = target;
    remainingMs = target === null ? null : Math.max(0, target - intervalDoneMs);
  }
  return {
    focusMs,
    breakMs,
    pausedMs,
    unmeasuredMs: s.unmeasuredMs,
    confirmedMs,
    elapsedMs: Math.max(0, at - s.createdAt),
    phase: s.open ? s.open.kind : "idle",
    intervalMs,
    intervalDoneMs,
    remainingMs,
    progress: intervalMs ? Math.min(1, intervalDoneMs / intervalMs) : null,
    cycle: s.cycle,
    completedCycles: s.completedCycles,
  };
}

export type FocusAction = "pause" | "resume" | "extend" | "break" | "skip_break" | "continue" | "finish" | "cancel" | "distraction" | "resolve";

/** What the person may do now: the controls to show. */
export function allowedActions(s: FocusSession): Set<FocusAction> {
  const a = new Set<FocusAction>();
  if (!isActive(s)) return a;
  a.add("finish").add("cancel").add("distraction");
  const timed = s.mode !== "stopwatch";
  switch (s.state as FocusState) {
    case "running":
      a.add("pause");
      if (timed) a.add("extend");
      if (s.mode !== "pomodoro") a.add("break");
      break;
    case "paused":
      a.add("resume");
      if (timed) a.add("extend");
      if (s.mode !== "pomodoro") a.add("break");
      break;
    case "break_running":
      a.add("pause").add("skip_break");
      break;
    case "break_paused":
      a.add("resume").add("skip_break");
      break;
    case "awaiting_break":
      a.add("break").add("skip_break");
      if (timed) a.add("extend");
      break;
    case "awaiting_next_cycle":
      a.add("continue");
      break;
    case "interrupted":
      a.add("resolve");
      break;
  }
  return a;
}

/** The focused stretches, closed and open, up to `now`: what the day split and the credit read. */
export function focusStretches(s: FocusSession, now: number): { start: number; end: number }[] {
  const out = s.segments.filter((g) => g.kind === "focus").map((g) => ({ start: g.start, end: g.end }));
  if (s.open?.kind === "focus") {
    const end = Math.min(s.endedAt ?? now, s.open.deadline);
    if (end > s.open.start) out.push({ start: s.open.start, end });
  }
  return out;
}

/** The planned focus, in minutes: a countdown's or deep-work block's length with its extensions, a Pomodoro goal's cycles; null when open-ended. */
export function plannedMinutes(s: FocusSession): number | null {
  if (s.plan.focusMin === null) return null;
  if (s.mode === "pomodoro") return s.plan.cycles === null ? null : s.plan.cycles * s.plan.focusMin + s.extraTotalMin;
  return s.plan.focusMin + s.extraTotalMin;
}
