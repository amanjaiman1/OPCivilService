"use client";

import { Maximize2, Minimize2, Minus, Pause, Play, Plus, RotateCcw, SkipForward, Square } from "lucide-react";
import { useRef } from "react";
import { clockText } from "@/components/focus/focus-time";
import { MODE_CARDS } from "@/components/focus/presentation";
import { Button } from "@/components/ui/button";
import { FOCUS_FIXTURE } from "@/lib/discover/demos/fixtures";
import { focusSessionEngine, type FocusDemoAction, type FocusDemoState } from "@/lib/discover/demos/focus";
import type { FocusMode } from "@/lib/focus/types";
import { cn } from "@/lib/utils";
import { FocusRingArt } from "../art";
import styles from "../discover.module.css";
import type { DemoProps } from "../demo-stage";
import { useDemoSession, useVirtualTime } from "./use-session";

/* ════════════════════════════════════════════════════════════════
   PROJECT DISCOVER — "A Focus session in a minute"
   Focus's real timer engine on the sample's virtual clock, which runs
   a minute every second while the sample is on screen (and not at all
   when it isn't, or the page is hidden). The four modes with their own
   names, a length to customise, pause and resume, a break and its
   skip, the minimised capsule, the summary's journal line worked out
   on made-up hours, and a short history with insights. The session is
   never Focus's: nothing is stored, credited or notified.
   ════════════════════════════════════════════════════════════════ */

const SPEED = 60;
const MODES: FocusMode[] = ["pomodoro", "deep", "countdown", "stopwatch"];

const phaseWords = (s: FocusDemoState): string => {
  const st = s.session?.state;
  if (!st) return "Ready";
  if (st === "running") return "Focus";
  if (st === "paused" || st === "break_paused") return "Paused";
  if (st === "break_running") return "Break";
  if (st === "awaiting_break") return "Time for a break";
  if (st === "awaiting_next_cycle") return "Break over";
  if (st === "completed") return "Finished";
  return "Waiting";
};

export function FocusDemo({ id, owner }: DemoProps) {
  const { session, state, dispatch } = useDemoSession<FocusDemoState, FocusDemoAction>(id, "focus-session", focusSessionEngine, owner);
  const frame = useRef<HTMLDivElement>(null);
  const ticking = state?.phase === "focus" || state?.phase === "break";
  useVirtualTime(session, frame, Boolean(ticking), SPEED);
  return <div ref={frame}>{state && <FocusBody state={state} dispatch={dispatch} skipAhead={() => session?.advance(5 * 60_000)} />}</div>;
}

function FocusBody({ state: s, dispatch, skipAhead }: { state: Readonly<FocusDemoState>; dispatch: (a: FocusDemoAction) => void; skipAhead: () => void }) {
  const ticking = s.phase === "focus" || s.phase === "break";
  const can = (a: string) => s.allowed.includes(a);
  const idle = s.phase === "idle" || s.phase === "completed";
  const time = s.mode === "stopwatch" ? clockText(s.focusMinutes * 60_000) : clockText(s.remainingMs ?? (s.plan.focusMin ?? 0) * 60_000);

  const controls = (
    <div className={styles.focusControls}>
      {can("pause") && (
        <Button variant="outline" onClick={() => dispatch({ type: "pause" })} data-testid="discover-focus-pause">
          <Pause className="h-4 w-4" aria-hidden /> Pause
        </Button>
      )}
      {can("resume") && (
        <Button onClick={() => dispatch({ type: "resume" })} data-testid="discover-focus-resume">
          <Play className="h-4 w-4" aria-hidden /> Resume
        </Button>
      )}
      {can("break") && (
        <Button variant={s.phase === "waiting" ? "primary" : "outline"} onClick={() => dispatch({ type: "break" })} data-testid="discover-focus-break">
          Start a break
        </Button>
      )}
      {can("skip_break") && (
        <Button variant="outline" onClick={() => dispatch({ type: "skip-break" })} data-testid="discover-focus-skip-break">
          <SkipForward className="h-4 w-4" aria-hidden /> Skip the break
        </Button>
      )}
      {can("continue") && (
        <Button onClick={() => dispatch({ type: "continue" })} data-testid="discover-focus-continue">
          <Play className="h-4 w-4" aria-hidden /> Next round
        </Button>
      )}
      {can("finish") && (
        <Button variant="subtle" onClick={() => dispatch({ type: "finish" })} data-testid="discover-focus-finish">
          <Square className="h-4 w-4" aria-hidden /> Finish
        </Button>
      )}
    </div>
  );

  return (
    <div className={styles.demoGrid} data-testid="discover-focus" data-phase={s.phase} data-state={s.session?.state ?? "none"}>
      <div className={styles.panel}>
        {idle && (
          <>
            <fieldset className="grid gap-2">
              <legend className={styles.featureLabel}>How do you want to study?</legend>
              <div className={styles.modes}>
                {MODES.map((m) => (
                  <button key={m} type="button" className={styles.modeCard} aria-pressed={s.mode === m} onClick={() => dispatch({ type: "choose", mode: m })} data-testid={`discover-focus-mode-${m}`}>
                    {MODE_CARDS[m].title}
                    <small>{MODE_CARDS[m].technical}</small>
                  </button>
                ))}
              </div>
            </fieldset>
            {s.plan.focusMin !== null && (
              <div className={styles.stepper} role="group" aria-label="Focus length">
                <span className={styles.featureLabel}>Focus</span>
                <Button variant="outline" size="icon" aria-label="Five minutes shorter" onClick={() => dispatch({ type: "customise", focusMin: (s.plan.focusMin ?? 25) - 5 })}>
                  <Minus className="h-4 w-4" aria-hidden />
                </Button>
                <span className={styles.stepperValue} aria-live="polite" data-testid="discover-focus-length">
                  {s.plan.focusMin} min
                </span>
                <Button variant="outline" size="icon" aria-label="Five minutes longer" onClick={() => dispatch({ type: "customise", focusMin: (s.plan.focusMin ?? 25) + 5 })}>
                  <Plus className="h-4 w-4" aria-hidden />
                </Button>
                <span className={styles.small}>
                  Break {s.plan.shortBreakMin} min{s.plan.cycles ? ` · ${s.plan.cycles} rounds` : ""}
                </span>
              </div>
            )}
            <p className={styles.small}>Objective: {FOCUS_FIXTURE.objective}. A fast clock: a minute passes every second.</p>
            <div className="flex flex-wrap gap-2">
              <Button onClick={() => dispatch(s.phase === "completed" ? { type: "reset" } : { type: "start" })} data-testid="discover-focus-start">
                {s.phase === "completed" ? (
                  <>
                    <RotateCcw className="h-4 w-4" aria-hidden /> New sample session
                  </>
                ) : (
                  <>
                    <Play className="h-4 w-4" aria-hidden /> Start the sample
                  </>
                )}
              </Button>
            </div>
          </>
        )}
        {!idle && !s.minimised && (
          <div className={styles.focusStage}>
            <FocusRingArt progress={s.progress ?? 0} time={time} label={phaseWords(s)} className={styles.focusRingLive} />
            {s.mode !== "stopwatch" && s.plan.cycles && <p className={styles.focusRound}>{`Round ${s.cycle} of ${s.plan.cycles}`}</p>}
            <p className="sr-only" aria-live="polite">
              {phaseWords(s)}
            </p>
            {controls}
            <div className="flex flex-wrap gap-2">
              {ticking && (
                <Button variant="subtle" size="sm" onClick={skipAhead} data-testid="discover-focus-skip-ahead">
                  Skip ahead 5 minutes
                </Button>
              )}
              <Button variant="subtle" size="sm" onClick={() => dispatch({ type: "minimise", on: true })} data-testid="discover-focus-minimise">
                <Minimize2 className="h-4 w-4" aria-hidden /> Minimise
              </Button>
            </div>
          </div>
        )}
        {!idle && s.minimised && (
          <div className={styles.focusStage}>
            <p className={styles.small}>Minimised: Focus folds into a capsule beside the dock, and you keep using the app.</p>
            <span className={styles.capsule} data-testid="discover-focus-capsule">
              <span>{time}</span>
              <Button variant="subtle" size="sm" className="text-white hover:text-white" onClick={() => dispatch({ type: "minimise", on: false })} aria-label="Open the sample session again">
                <Maximize2 className="h-4 w-4" aria-hidden />
              </Button>
            </span>
          </div>
        )}
        {s.summary && (
          <div className={styles.notice} data-testid="discover-focus-summary">
            <p className="font-semibold text-paper">{s.summary.focusMinutes} minutes of focus</p>
            <div className={styles.credit}>
              <span className={styles.stat}>
                <span className={styles.statValue}>{s.summary.credit.before} h</span>
                <span className={styles.statLabel}>Polity in the journal</span>
              </span>
              <span className={styles.creditArrow} aria-hidden>
                →
              </span>
              <span className={styles.stat}>
                <span className={styles.statValue}>{s.summary.credit.after} h</span>
                <span className={styles.statLabel}>with this session</span>
              </span>
            </div>
            {s.summary.decided === null ? (
              <div className="mt-2 flex flex-wrap gap-2">
                <Button size="sm" onClick={() => dispatch({ type: "credit", add: true })} data-testid="discover-focus-credit">
                  Add to the sample journal
                </Button>
                <Button size="sm" variant="outline" onClick={() => dispatch({ type: "credit", add: false })}>
                  Keep it out
                </Button>
              </div>
            ) : (
              <p className="mt-2" role="status" data-testid="discover-focus-decided">
                {s.summary.decided === "added" ? "Added to the sample's journal. Your own journal is untouched." : "Kept out of the sample's journal."}
              </p>
            )}
          </div>
        )}
      </div>
      <div className={styles.panel}>
        <p className={styles.featureLabel}>This week, in the sample</p>
        <div className={styles.stats}>
          <span className={styles.stat}>
            <span className={styles.statValue}>{s.insights.weekMinutes}</span>
            <span className={styles.statLabel}>minutes</span>
          </span>
          <span className={styles.stat}>
            <span className={styles.statValue}>{s.insights.sessions}</span>
            <span className={styles.statLabel}>sessions</span>
          </span>
          <span className={styles.stat}>
            <span className={styles.statValue}>{s.insights.longest}</span>
            <span className={styles.statLabel}>longest, in minutes</span>
          </span>
        </div>
        <ul className={styles.history} aria-label="Sample sessions" data-testid="discover-focus-history">
          {s.history.map((h) => (
            <li key={h.id} className={cn(styles.historyItem)}>
              <span>{MODE_CARDS[h.mode].technical}</span>
              <span>
                {h.minutes} min · {h.when}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
