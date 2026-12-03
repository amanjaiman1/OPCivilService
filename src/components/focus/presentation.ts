import type { AccountMode } from "@/lib/account/session";
import { FOCUS_LIMITS, type FocusAction } from "@/lib/focus/engine";
import type { FocusMode, FocusPlan, FocusPreferences, FocusRecord, FocusSession, FocusState } from "@/lib/focus/types";

/* ════════════════════════════════════════════════════════════════
   PROJECT FLOW — Focus as the student sees it: Choose → Focus → Accomplish
   Pure mappings from the engine's own session (its state, what
   allowedActions() permits, what measure() reads) and the account's
   records to what the workspace shows. Nothing here keeps time or
   decides what may happen: a control appears only when the engine
   would accept it, a phase only when the session is in it, and a
   credit is called verified only when the cloud check said so.
   ════════════════════════════════════════════════════════════════ */

export type FocusStage = "choose" | "focus" | "accomplish";

export const FOCUS_STEPS = [
  { id: "choose", label: "Choose" },
  { id: "focus", label: "Focus" },
  { id: "accomplish", label: "Accomplish" },
] as const;

/** A session going is the Focus stage; a finished one waiting for its summary is Accomplish; else Choose. */
export function focusStage(active: boolean, summaryId: string | null): FocusStage {
  if (active) return "focus";
  return summaryId ? "accomplish" : "choose";
}

/* ── the four ways to study ──────────────────────────────────── */

export const MODE_CARDS: Record<FocusMode, { title: string; technical: string; description: string }> = {
  pomodoro: { title: "Quick focus", technical: "Pomodoro", description: "Study in focused intervals with short breaks." },
  deep: { title: "Deep concentration", technical: "Deep Work", description: "A longer, uninterrupted study block." },
  countdown: { title: "Set my own time", technical: "Countdown", description: "Choose how long you want to study." },
  stopwatch: { title: "Study freely", technical: "Stopwatch", description: "Start now and track your study time." },
};

/** "45 min", "1 h 30 min", "2 h"; a dash for a length not yet entered. */
export function lengthText(minutes: number): string {
  if (!Number.isFinite(minutes)) return "—";
  const m = Math.max(0, Math.round(minutes));
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  const r = m % 60;
  return r ? `${h} h ${r} min` : `${h} h`;
}

/** What a mode is set to now, from the person's own values: the card's one line. */
export function modeSetting(mode: FocusMode, v: Pick<FocusPreferences, "pomodoroMin" | "shortBreakMin" | "deepMin" | "countdownMin">): string {
  switch (mode) {
    case "pomodoro":
      return `${lengthText(v.pomodoroMin)} focus · ${lengthText(v.shortBreakMin)} breaks`;
    case "deep":
      return lengthText(v.deepMin);
    case "countdown":
      return lengthText(v.countdownMin);
    case "stopwatch":
      return `Up to ${lengthText(FOCUS_LIMITS.stopwatchMax)}`;
  }
}

/* ── the plan, as a timeline ─────────────────────────────────── */

export interface PlanSegment {
  kind: "focus" | "short" | "long";
  minutes: number;
  round: number;
}

export interface PlanTimeline {
  segments: PlanSegment[];
  /** Pomodoro until finished, or a stopwatch: the timeline shows one pattern, and it goes on. */
  openEnded: boolean;
  /** Rounds planned; null when open-ended. */
  rounds: number | null;
  /** The whole planned length, breaks included; null when open-ended. */
  totalMin: number | null;
  /** The planned focus alone; null when open-ended. */
  focusMin: number | null;
}

/**
 * The plan as it would run: focus, then a break, then the next round, with a long break
 * every `longEvery` rounds. Built from the plan itself, so an open-ended Pomodoro or one
 * of six rounds shows as exactly that.
 */
export function planTimeline(mode: FocusMode, plan: FocusPlan): PlanTimeline {
  if (mode === "stopwatch" || plan.focusMin === null) return { segments: [], openEnded: true, rounds: null, totalMin: null, focusMin: null };
  if (mode !== "pomodoro") return { segments: [{ kind: "focus", minutes: plan.focusMin, round: 1 }], openEnded: false, rounds: 1, totalMin: plan.focusMin, focusMin: plan.focusMin };
  const rounds = plan.cycles;
  const shown = rounds ?? Math.max(2, plan.longEvery);
  const segments: PlanSegment[] = [];
  for (let r = 1; r <= shown; r++) {
    segments.push({ kind: "focus", minutes: plan.focusMin, round: r });
    // The last planned round ends the plan: no break after it.
    if (rounds !== null && r === rounds) break;
    const long = r % plan.longEvery === 0;
    segments.push({ kind: long ? "long" : "short", minutes: long ? plan.longBreakMin : plan.shortBreakMin, round: r });
  }
  const totalMin = rounds === null ? null : segments.reduce((a, s) => a + s.minutes, 0);
  return { segments, openEnded: rounds === null, rounds, totalMin, focusMin: rounds === null ? null : rounds * plan.focusMin };
}

/** How breaks begin, said plainly: a break may start by itself; a new round never does. */
export function breakRule(plan: Pick<FocusPlan, "autoBreak">): string {
  return plan.autoBreak ? "Breaks start by themselves. You start each new round." : "You start each break and each new round.";
}

/** The plan in one sentence, for the setup's summary line. */
export function planSummary(mode: FocusMode, plan: FocusPlan): string {
  const t = planTimeline(mode, plan);
  if (mode === "stopwatch") return `Counts up from the moment you start, and stops by itself at ${lengthText(FOCUS_LIMITS.stopwatchMax)}.`;
  if (mode !== "pomodoro") return `${lengthText(plan.focusMin ?? 0)} of focus. Extend it or finish early.`;
  const rounds = t.rounds === null ? "Rounds until you finish" : `${t.rounds} round${t.rounds === 1 ? "" : "s"}`;
  const long = t.rounds !== null && t.rounds <= plan.longEvery ? "" : ` · ${lengthText(plan.longBreakMin)} long break after every ${plan.longEvery}`;
  const total = t.totalMin !== null ? ` · about ${lengthText(t.totalMin)}` : "";
  return `${rounds} of ${lengthText(plan.focusMin ?? 0)} · ${lengthText(plan.shortBreakMin)} breaks${long}${total}`;
}

/** Which setting a checkPlan() problem is about, so the setup can open it and say so there. */
export type PlanField = "focus" | "shortBreak" | "longBreak" | "longEvery" | "cycles" | null;

export function problemField(problem: string | null): PlanField {
  if (!problem) return null;
  if (problem.startsWith("Focus for")) return "focus";
  if (problem.startsWith("A short break")) return "shortBreak";
  if (problem.startsWith("A long break is")) return "longBreak";
  if (problem.startsWith("A long break comes")) return "longEvery";
  if (problem.startsWith("Aim for")) return "cycles";
  return null;
}

/* ── a session in progress ───────────────────────────────────── */

export type LivePhase = "focusing" | "paused" | "break" | "break-paused" | "interval-complete" | "next-round" | "interrupted";

export function livePhase(state: FocusState): LivePhase | null {
  switch (state) {
    case "running":
      return "focusing";
    case "paused":
      return "paused";
    case "break_running":
      return "break";
    case "break_paused":
      return "break-paused";
    case "awaiting_break":
      return "interval-complete";
    case "awaiting_next_cycle":
      return "next-round";
    case "interrupted":
      return "interrupted";
    default:
      return null;
  }
}

export const PHASE_WORDS: Record<LivePhase, string> = {
  focusing: "Focusing",
  paused: "Paused",
  break: "Break",
  "break-paused": "Break paused",
  "interval-complete": "Time's up",
  "next-round": "Next round",
  interrupted: "Needs you",
};

export type LiveCommand =
  | { do: "pause" }
  | { do: "resume" }
  | { do: "break"; minutes?: number }
  | { do: "skip_break" }
  | { do: "continue" }
  | { do: "finish" };

export interface LiveAction {
  cmd: LiveCommand;
  label: string;
  testId: string;
}

/**
 * The one action that matters now, from what the engine allows: pause while it counts,
 * resume when paused, the break (Pomodoro) or finishing (the others) when an interval is
 * done, the next round when a break is over. Null when the session needs a decision
 * that isn't a single press (an interruption).
 */
export function primaryAction(s: Pick<FocusSession, "state" | "mode">, can: ReadonlySet<FocusAction>): LiveAction | null {
  switch (s.state) {
    case "running":
      return can.has("pause") ? { cmd: { do: "pause" }, label: "Pause", testId: "focus-pause" } : null;
    case "paused":
      return can.has("resume") ? { cmd: { do: "resume" }, label: "Resume", testId: "focus-resume" } : null;
    case "break_running":
      return can.has("pause") ? { cmd: { do: "pause" }, label: "Pause break", testId: "focus-pause" } : null;
    case "break_paused":
      return can.has("resume") ? { cmd: { do: "resume" }, label: "Resume break", testId: "focus-resume" } : null;
    case "awaiting_break":
      if (s.mode === "pomodoro" && can.has("break")) return { cmd: { do: "break" }, label: "Take a break", testId: "focus-break" };
      return can.has("finish") ? { cmd: { do: "finish" }, label: "Finish session", testId: "focus-finish" } : null;
    case "awaiting_next_cycle":
      return can.has("continue") ? { cmd: { do: "continue" }, label: s.mode === "pomodoro" ? "Start next round" : "Back to focus", testId: "focus-continue" } : null;
    default:
      return null;
  }
}

/** Everything else the engine allows now that is a single press, the primary one apart. */
export function secondaryActions(s: Pick<FocusSession, "state" | "mode" | "plan">, can: ReadonlySet<FocusAction>, primary: LiveAction | null): LiveAction[] {
  const out: LiveAction[] = [];
  const same = (cmd: LiveCommand) => primary !== null && primary.cmd.do === cmd.do;
  if (s.state === "interrupted") return out;
  if (can.has("finish") && !same({ do: "finish" })) out.push({ cmd: { do: "finish" }, label: "Finish", testId: "focus-finish" });
  if (can.has("break") && !same({ do: "break" })) {
    if (s.state === "awaiting_break") out.push({ cmd: { do: "break" }, label: `Take a ${lengthText(s.plan.shortBreakMin)} break`, testId: "focus-break" });
    else out.push({ cmd: { do: "break", minutes: s.plan.shortBreakMin }, label: `Break ${lengthText(s.plan.shortBreakMin)}`, testId: "focus-break-now" });
  }
  if (can.has("skip_break")) {
    const label = s.state === "awaiting_break" ? (s.mode === "pomodoro" ? "Skip the break" : "Another interval") : "End the break";
    out.push({ cmd: { do: "skip_break" }, label, testId: "focus-skip-break" });
  }
  return out;
}

/** The line under the clock: the round of a Pomodoro, or what kind of session this is. */
export function roundText(s: Pick<FocusSession, "mode" | "cycle" | "plan">): string {
  if (s.mode === "pomodoro") {
    const goal = s.plan.cycles;
    return goal === null ? `Round ${s.cycle}` : `Round ${Math.min(s.cycle, goal)} of ${goal}`;
  }
  if (s.mode === "stopwatch") return `Studying freely · up to ${lengthText(FOCUS_LIMITS.stopwatchMax)}`;
  return `${MODE_CARDS[s.mode].technical} · ${lengthText(s.plan.focusMin ?? 0)}`;
}

/** What the clock face says each phase is, beyond the digits. */
export function phaseMessage(s: Pick<FocusSession, "state" | "mode">): string | null {
  switch (s.state) {
    case "awaiting_break":
      return s.mode === "pomodoro" ? "Your focus interval is complete." : "Your planned time is complete.";
    case "awaiting_next_cycle":
      return "Ready for the next round?";
    case "paused":
      return "Paused time never counts.";
    case "break_running":
    case "break_paused":
      return "Break time is never added as study.";
    default:
      return null;
  }
}

/* ── crediting, said as it stands ────────────────────────────── */

export type CreditTone = "accent" | "quiet" | "pending" | "done" | "problem";

/**
 * Where the session's minutes stand, in the person's words. "Verified" only after a fresh
 * read of the cloud copy held them; saved on this device is never called synced.
 */
export function creditStatus(r: Pick<FocusRecord, "outcome" | "credit" | "focusMs">, mode: AccountMode): { label: string; tone: CreditTone } {
  switch (r.credit.status) {
    case "none":
      if (r.outcome === "cancelled") return { label: "Discarded · not added to your journal", tone: "quiet" };
      return { label: "Not yet added to your Daily Journal", tone: "accent" };
    case "kept":
      return { label: "Kept in Focus history only", tone: "quiet" };
    case "applied":
      if (mode === "cloud") return { label: "Saved on this device · waiting to sync", tone: "pending" };
      if (mode === "demo") return { label: "Added to the demo's journal (nothing is kept)", tone: "done" };
      return { label: "Saved in your journal on this device", tone: "done" };
    case "synced":
      return { label: "Synced · not yet verified", tone: "pending" };
    case "verified":
      return { label: "In your journal · verified in the cloud", tone: "done" };
    case "conflicted":
      return { label: "Needs attention: the cloud copy differs", tone: "problem" };
  }
}

/** The same, short enough for a history row. */
export function historyStatus(r: Pick<FocusRecord, "outcome" | "credit" | "focusMs">, mode: AccountMode): { label: string; tone: CreditTone } {
  if (r.outcome === "cancelled") return { label: "Discarded", tone: "quiet" };
  switch (r.credit.status) {
    case "verified":
      return { label: "In journal · verified", tone: "done" };
    case "synced":
      return { label: "In journal · synced", tone: "pending" };
    case "applied":
      return mode === "cloud" ? { label: "In journal · waiting to sync", tone: "pending" } : { label: "In journal", tone: "done" };
    case "conflicted":
      return { label: "Needs a look", tone: "problem" };
    case "kept":
      return { label: "Focus history only", tone: "quiet" };
    default:
      return r.focusMs >= 60_000 ? { label: "Not in journal", tone: "accent" } : { label: "Under a minute", tone: "quiet" };
  }
}

/** A day heading for the history: "Today", "Yesterday", or the date. */
export function dayHeading(date: string, today: string): string {
  if (date === today) return "Today";
  const t = Date.parse(`${today}T12:00:00Z`);
  const d = Date.parse(`${date}T12:00:00Z`);
  if (Number.isFinite(t) && Number.isFinite(d) && Math.round((t - d) / 86_400_000) === 1) return "Yesterday";
  return Number.isFinite(d) ? new Date(d).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }) : date;
}
