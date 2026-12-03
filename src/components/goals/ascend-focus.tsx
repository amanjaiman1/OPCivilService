"use client";

import { useState } from "react";
import { Check, ChevronRight, Flag } from "lucide-react";
import type { ISODate } from "@/lib/types";
import { milestoneCounts, type GoalProgress } from "@/lib/goals";
import { goalSourceText } from "@/lib/intent/goal-adapter";
import { achievementLine, focusReasonText, progressFigure, rawPercent, remainingText, targetReached, timeLeft, trackingOf, type FocusReason } from "@/lib/ascend";
import { Button } from "@/components/ui/button";
import { useMatchMedia } from "@/lib/hooks";
import { AchievementRing } from "./ascend-achievement-ring";
import { Celebration } from "./ascend-celebration";
import { ProgressUpdater, RecordLink, StatusPill } from "./ascend-parts";
import styles from "./ascend.module.css";

/* ════════════════════════════════════════════════════════════════
   PROJECT ASCEND — Your focus right now
   One active goal, chosen from what the goals already say (lib/ascend.ts
   chooseFocus) and said why, so the page answers at a glance: what am I
   working towards, how far have I come, what remains, and what can I do
   next. Nothing about the goal is changed by being chosen. A goal with
   no number gets no ring and no percentage: a flag, and Mark complete.
   ════════════════════════════════════════════════════════════════ */

export function AscendFocus({
  focus,
  today,
  onOpen,
  onComplete,
  onUndoComplete,
  onSeeAchievements,
  onSeeAll,
  highlight,
  celebrating,
}: {
  focus: { p: GoalProgress; reason: FocusReason };
  today: ISODate;
  onOpen: () => void;
  onComplete: (p: GoalProgress) => void;
  onUndoComplete: (p: GoalProgress) => void;
  onSeeAchievements: () => void;
  onSeeAll: () => void;
  highlight: boolean;
  celebrating: boolean;
}) {
  const { p, reason } = focus;
  const g = p.goal;
  const kind = trackingOf(g);
  const wide = useMatchMedia("(min-width: 640px)");
  const [updating, setUpdating] = useState(false);
  const figure = progressFigure(p);
  const remain = remainingText(p);
  const time = timeLeft(p, today);
  const reached = targetReached(p);
  const raw = rawPercent(p);
  const steps = milestoneCounts(g);
  const reading = figure ? `${figure.current}${figure.target ? ` of ${figure.target}` : ""}${figure.unit ? ` ${figure.unit}` : ""}` : "";

  return (
    <section className={styles.focus} aria-labelledby="ascend-focus-title" data-testid="goal-focus" data-goal-id={g.id} data-highlight={highlight ? "true" : undefined}>
      <div className={styles.focusHead}>
        <h2 id="ascend-focus-title" className={styles.eyebrowTitle}>
          Your focus right now
        </h2>
        <p className={styles.focusWhy} data-testid="goal-focus-why">
          <span className="sr-only">Why this goal: </span>
          {focusReasonText(reason, p)}
        </p>
      </div>

      {celebrating ? (
        <Celebration title={g.title} detail={achievementLine(p)} onContinue={onSeeAchievements} onUndo={() => onUndoComplete(p)} />
      ) : (
        <div className={styles.focusBody}>
          <div className={styles.focusVisual}>
            {raw != null ? (
              <AchievementRing
                memoryKey={`${g.id}:ring`}
                value={raw}
                size={wide ? 148 : 96}
                state={g.status === "Paused" ? "paused" : p.window.closed || p.overdue ? "ended" : "active"}
                label={`${reading}${raw != null ? `, ${raw}%` : ""}`}
              >
                <span className={styles.ringPct} data-size={wide ? undefined : "small"}>
                  {raw}
                  <span className={styles.ringPctSign}>%</span>
                </span>
                {wide && <span className={styles.ringSub}>{kind === "steps" ? "of the steps" : "of the target"}</span>}
              </AchievementRing>
            ) : (
              <span className={styles.flagSeal} aria-hidden>
                <Flag className="h-8 w-8" />
              </span>
            )}
          </div>

          <h3 className={styles.focusTitle}>
            <button type="button" className={styles.focusOpen} onClick={onOpen} aria-label={`Open goal: ${g.title}`}>
              {g.title}
            </button>
          </h3>
          <div className={styles.focusStatus}>
            <StatusPill p={p} />
            {time && (
              <span className={styles.focusTime} data-tone={time.tone}>
                {time.text}
              </span>
            )}
          </div>
          {figure ? (
            <p className={styles.focusFigure} data-testid="goal-focus-figure">
              <span className={styles.focusFigureNow}>{figure.current}</span>
              {figure.target && (
                <span className={styles.focusFigureOf}>
                  {kind === "steps" ? " of " : " / "}
                  {figure.target}
                  {figure.unit ? ` ${figure.unit}` : ""}
                </span>
              )}
            </p>
          ) : kind === "done" ? (
            <p className={styles.focusFigureWords}>{g.metricLabel?.trim() || "No number to track: it's done when you say it is."}</p>
          ) : (
            <p className={styles.focusFigureWords}>{p.problem ?? "Nothing recorded yet."}</p>
          )}
          <ul className={styles.focusFacts}>
            {remain && <li>{remain}</li>}
            {kind === "steps" && steps.total > 0 && <li>{`${steps.done} of ${steps.total} steps completed`}</li>}
            <li>{goalSourceText(p)}</li>
          </ul>

          {updating ? (
            <div className={styles.focusActions}>
              <ProgressUpdater p={p} date={today} onDone={() => setUpdating(false)} />
            </div>
          ) : (
            <div className={styles.focusActions}>
              {reached || kind === "done" ? (
                <Button onClick={() => onComplete(p)} data-testid="goal-focus-complete">
                  <Check className="h-4 w-4" aria-hidden /> Mark complete
                </Button>
              ) : kind === "self" ? (
                <Button onClick={() => setUpdating(true)} data-testid="goal-focus-update">
                  Update progress
                </Button>
              ) : kind === "auto" ? (
                <RecordLink goal={g} primary />
              ) : (
                <Button onClick={onOpen}>View steps</Button>
              )}
              <button type="button" className={styles.focusMore} onClick={onOpen}>
                {kind === "auto" ? "View progress" : "Open goal"} <ChevronRight className="h-3.5 w-3.5" aria-hidden />
              </button>
            </div>
          )}
        </div>
      )}
      <button type="button" className={styles.focusAll} onClick={onSeeAll}>
        See all your goals <ChevronRight className="h-3.5 w-3.5" aria-hidden />
      </button>
    </section>
  );
}
