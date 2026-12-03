import { advance, allowedActions, beginBreak, checkPlan, continueFocus, FOCUS_LIMITS, finish, measure, pause, resume, skipBreak, startSession } from "../../focus/engine";
import type { FocusMode, FocusPlan, FocusSession } from "../../focus/types";
import { DemoActionError, type DemoEngine } from "../demo-runtime";
import { FOCUS_FIXTURE, FOCUS_HISTORY, SYNTHETIC_ACCOUNT_ID } from "./fixtures";

/* ════════════════════════════════════════════════════════════════
   PROJECT DISCOVER — "A Focus session in a minute"
   Focus's real timer engine (lib/focus/engine.ts), which is pure: every
   transition takes a session and a time and returns a new session. Here
   the time is the demonstration's virtual clock, which Discover runs
   faster than real time while the sample is on screen, so a whole
   Pomodoro plays in seconds without any real timer. The session lives
   only in this state: it is never handed to Focus's controller (which
   stores and syncs real sessions), never credited and never notified.

   All four modes, a customised length, pause and resume, a break and
   its skip, the minimised view, the summary's journal credit (worked
   out on made-up journal hours) and a short history with insights.
   ════════════════════════════════════════════════════════════════ */

export interface FocusDemoSummary {
  focusMinutes: number;
  /** The journal line the summary would show: the subject's hours before and after adding the session. */
  credit: { before: number; after: number };
  /** What the student chose in the sample: add it, or keep it out of the journal. Null until they choose. */
  decided: "added" | "kept" | null;
}

export interface FocusHistoryItem {
  id: string;
  mode: FocusMode;
  minutes: number;
  when: string;
}

export interface FocusDemoState {
  mode: FocusMode;
  plan: FocusPlan;
  session: FocusSession | null;
  /** The workspace folded into the small capsule beside the dock. */
  minimised: boolean;
  phase: "idle" | "focus" | "break" | "paused" | "waiting" | "completed";
  focusMinutes: number;
  remainingMs: number | null;
  /** 0–1 through the current interval, for the ring; null for a stopwatch. */
  progress: number | null;
  cycle: number;
  completedCycles: number;
  allowed: string[];
  summary: FocusDemoSummary | null;
  history: FocusHistoryItem[];
  insights: { weekMinutes: number; sessions: number; longest: number };
  simulated: true;
}

export type FocusDemoAction =
  | { type: "choose"; mode: FocusMode }
  | { type: "customise"; focusMin?: number; breakMin?: number }
  | { type: "start" }
  | { type: "pause" }
  | { type: "resume" }
  | { type: "break" }
  | { type: "skip-break" }
  | { type: "continue" }
  | { type: "finish" }
  | { type: "minimise"; on: boolean }
  | { type: "credit"; add: boolean }
  | { type: "reset" };

const round1 = (n: number) => Math.round(n * 10) / 10;

/** The plan each mode starts from: the app's own defaults, shortened only where a sample needs it to finish quickly. */
export const DEMO_PLANS: Record<FocusMode, FocusPlan> = {
  pomodoro: { ...FOCUS_FIXTURE.plan },
  deep: { focusMin: 60, shortBreakMin: 10, longBreakMin: 15, longEvery: 4, cycles: null, autoBreak: false },
  countdown: { focusMin: 30, shortBreakMin: 5, longBreakMin: 15, longEvery: 4, cycles: null, autoBreak: false },
  stopwatch: { focusMin: null, shortBreakMin: 5, longBreakMin: 15, longEvery: 4, cycles: null, autoBreak: false },
};

function insightsOf(history: FocusHistoryItem[]): FocusDemoState["insights"] {
  return {
    weekMinutes: history.reduce((a, h) => a + h.minutes, 0),
    sessions: history.length,
    longest: history.reduce((a, h) => Math.max(a, h.minutes), 0),
  };
}

function phaseOf(s: FocusSession | null): FocusDemoState["phase"] {
  if (!s) return "idle";
  switch (s.state) {
    case "running":
      return "focus";
    case "break_running":
      return "break";
    case "paused":
    case "break_paused":
      return "paused";
    case "awaiting_break":
    case "awaiting_next_cycle":
    case "interrupted":
      return "waiting";
    default:
      return "completed";
  }
}

function view(base: Omit<FocusDemoState, "phase" | "focusMinutes" | "remainingMs" | "progress" | "cycle" | "completedCycles" | "allowed" | "insights" | "simulated">, now: number): FocusDemoState {
  const s = base.session;
  const m = s ? measure(s, now) : null;
  const ended = s?.state === "completed" || s?.state === "cancelled";
  return {
    ...base,
    phase: phaseOf(s),
    focusMinutes: m ? Math.floor(m.focusMs / 60_000) : 0,
    remainingMs: m?.remainingMs ?? null,
    progress: m?.progress ?? null,
    cycle: m?.cycle ?? 1,
    completedCycles: m?.completedCycles ?? 0,
    allowed: !s ? ["start"] : ended ? [] : [...allowedActions(s)].sort(),
    insights: insightsOf(base.history),
    simulated: true,
  };
}

function fresh(mode: FocusMode = FOCUS_FIXTURE.mode, plan: FocusPlan = DEMO_PLANS[mode]): Omit<FocusDemoState, "phase" | "focusMinutes" | "remainingMs" | "progress" | "cycle" | "completedCycles" | "allowed" | "insights" | "simulated"> {
  return { mode, plan: { ...plan }, session: null, minimised: false, summary: null, history: FOCUS_HISTORY.map((h) => ({ ...h })) };
}

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, Math.round(n)));

export const focusSessionEngine: DemoEngine<FocusDemoState, FocusDemoAction> = {
  init: () => view(fresh(), 0),
  reduce(state, action, clock) {
    const now = clock.now();
    const s = state.session;
    const active = s !== null && s.state !== "completed" && s.state !== "cancelled";
    const keep = { mode: state.mode, plan: state.plan, session: s, minimised: state.minimised, summary: state.summary, history: state.history };
    const need = (a: string) => {
      if (!s || !allowedActions(s).has(a as never)) throw new DemoActionError(`The sample session can't ${a} now.`);
      return s;
    };
    switch (action.type) {
      case "choose":
        if (active) throw new DemoActionError("Finish the sample session before choosing another mode.");
        if (!DEMO_PLANS[action.mode]) throw new DemoActionError("Unknown mode.");
        return view(fresh(action.mode), now);
      case "customise": {
        if (active) throw new DemoActionError("Customise before starting.");
        const lim = state.mode === "pomodoro" ? FOCUS_LIMITS.pomodoro : state.mode === "deep" ? FOCUS_LIMITS.deep : FOCUS_LIMITS.countdown;
        const plan: FocusPlan = {
          ...state.plan,
          ...(action.focusMin !== undefined && state.plan.focusMin !== null ? { focusMin: clamp(action.focusMin, lim.min, lim.max) } : {}),
          ...(action.breakMin !== undefined ? { shortBreakMin: clamp(action.breakMin, FOCUS_LIMITS.shortBreak.min, FOCUS_LIMITS.shortBreak.max) } : {}),
        };
        if (checkPlan(state.mode, plan) !== null) throw new DemoActionError("That plan isn't one Focus allows.");
        return view({ ...keep, plan, summary: null }, now);
      }
      case "start":
        if (active) throw new DemoActionError("A sample session is already running.");
        return view(
          {
            ...keep,
            summary: null,
            session: startSession(
              {
                id: "discover-focus-preview",
                accountId: SYNTHETIC_ACCOUNT_ID,
                mode: state.mode,
                plan: { ...state.plan },
                subjectId: FOCUS_FIXTURE.subjectId,
                topicId: null,
                roadmap: null,
                objective: FOCUS_FIXTURE.objective,
                zone: FOCUS_FIXTURE.zone,
              },
              now,
            ),
          },
          now,
        );
      case "pause":
        return view({ ...keep, session: pause(need("pause"), now) }, now);
      case "resume":
        return view({ ...keep, session: resume(need("resume"), now) }, now);
      case "break":
        return view({ ...keep, session: beginBreak(need("break"), now) }, now);
      case "skip-break":
        return view({ ...keep, session: skipBreak(need("skip_break"), now) }, now);
      case "continue":
        return view({ ...keep, session: continueFocus(need("continue"), now) }, now);
      case "finish": {
        const done = finish(need("finish"), now);
        const minutes = Math.floor(measure(done, now).focusMs / 60_000);
        const before = FOCUS_FIXTURE.journalHoursBefore;
        return view(
          {
            ...keep,
            session: done,
            minimised: false,
            summary: { focusMinutes: minutes, credit: { before, after: round1(before + minutes / 60) }, decided: null },
            history: [{ id: `sample-${state.history.length + 1}`, mode: state.mode, minutes, when: "Just now" }, ...state.history],
          },
          now,
        );
      }
      case "minimise":
        if (!active) throw new DemoActionError("There's no session to minimise.");
        return view({ ...keep, minimised: Boolean(action.on) }, now);
      case "credit":
        if (!state.summary || state.summary.decided !== null) throw new DemoActionError("There's nothing to add.");
        // Worked out for the sample only: nothing reaches any journal.
        return view({ ...keep, summary: { ...state.summary, decided: action.add ? "added" : "kept" } }, now);
      case "reset":
        return view(fresh(state.mode, DEMO_PLANS[state.mode]), now);
      default:
        throw new DemoActionError("Unknown action.");
    }
  },
  tick(state, clock) {
    const now = clock.now();
    return state.session ? view({ mode: state.mode, plan: state.plan, session: advance(state.session, now), minimised: state.minimised, summary: state.summary, history: state.history }, now) : state;
  },
};
