import { advance, allowedActions, finish, measure, pause, resume, startSession } from "../../focus/engine";
import type { FocusSession } from "../../focus/types";
import { DemoActionError, type DemoEngine } from "../demo-runtime";
import { FOCUS_FIXTURE, SYNTHETIC_ACCOUNT_ID } from "./fixtures";

/* ════════════════════════════════════════════════════════════════
   PROJECT DISCOVER — "A Focus session in a minute"
   Focus's real timer engine (lib/focus/engine.ts), which is pure: every
   transition takes a session and a time and returns a new session. Here
   the time is the demonstration's virtual clock, so the session runs
   without any real timer, and nothing is stored: the session lives in
   the demonstration's state and ends with it. It is never handed to
   Focus's controller, which is what stores and syncs real sessions.

   The summary works out what adding the time to a journal would show,
   on made-up journal hours. Nothing is credited anywhere.
   ════════════════════════════════════════════════════════════════ */

export interface FocusDemoState {
  session: FocusSession | null;
  focusMinutes: number;
  remainingMinutes: number | null;
  phase: string;
  allowed: string[];
  /** The journal line the summary would show: before and after, in hours. */
  credit: { before: number; after: number } | null;
  simulated: true;
}

export type FocusDemoAction = { type: "start" } | { type: "pause" } | { type: "resume" } | { type: "finish" } | { type: "reset" };

const round1 = (n: number) => Math.round(n * 10) / 10;

function view(session: FocusSession | null, now: number): FocusDemoState {
  if (!session) return { session: null, focusMinutes: 0, remainingMinutes: null, phase: "idle", allowed: ["start"], credit: null, simulated: true };
  const m = measure(session, now);
  const focusMinutes = Math.floor(m.focusMs / 60_000);
  const ended = session.state === "completed" || session.state === "cancelled";
  return {
    session,
    focusMinutes,
    remainingMinutes: m.remainingMs === null ? null : Math.ceil(m.remainingMs / 60_000),
    phase: ended ? session.state : m.phase,
    allowed: ended ? [] : [...allowedActions(session)].sort(),
    credit: session.state === "completed" ? { before: FOCUS_FIXTURE.journalHoursBefore, after: round1(FOCUS_FIXTURE.journalHoursBefore + m.focusMs / 3_600_000) } : null,
    simulated: true,
  };
}

export const focusSessionEngine: DemoEngine<FocusDemoState, FocusDemoAction> = {
  init: () => view(null, 0),
  reduce(state, action, clock) {
    const now = clock.now();
    const s = state.session;
    switch (action.type) {
      case "start":
        if (s && s.state !== "completed" && s.state !== "cancelled") throw new DemoActionError("A session is already running.");
        return view(
          startSession(
            {
              id: "discover-focus-preview",
              accountId: SYNTHETIC_ACCOUNT_ID,
              mode: FOCUS_FIXTURE.mode,
              plan: { ...FOCUS_FIXTURE.plan },
              subjectId: FOCUS_FIXTURE.subjectId,
              topicId: null,
              roadmap: null,
              objective: FOCUS_FIXTURE.objective,
              zone: FOCUS_FIXTURE.zone,
            },
            now,
          ),
          now,
        );
      case "pause":
        if (!s || !allowedActions(s).has("pause")) throw new DemoActionError("Nothing to pause.");
        return view(pause(s, now), now);
      case "resume":
        if (!s || !allowedActions(s).has("resume")) throw new DemoActionError("Nothing to resume.");
        return view(resume(s, now), now);
      case "finish":
        if (!s || !allowedActions(s).has("finish")) throw new DemoActionError("Nothing to finish.");
        return view(finish(s, now), now);
      case "reset":
        return view(null, now);
      default:
        throw new DemoActionError("Unknown action.");
    }
  },
  tick(state, clock) {
    const now = clock.now();
    return state.session ? view(advance(state.session, now), now) : state;
  },
};
