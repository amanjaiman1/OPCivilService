"use client";

import { useState } from "react";
import { Check, ChevronRight, Circle, Flag } from "lucide-react";
import type { ISODate } from "@/lib/types";
import { useChronicle } from "@/lib/store";
import { goalPriority, milestoneCounts, type GoalProgress } from "@/lib/goals";
import { goalSourceText } from "@/lib/intent/goal-adapter";
import { achievementLine, progressFigure, remainingText, targetReached, timeLeft, trackingOf } from "@/lib/ascend";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { AscendBar, GoalGlyph, ProgressUpdater, RecordLink, StatusPill, StepBar } from "./ascend-parts";
import { Celebration } from "./ascend-celebration";
import styles from "./ascend.module.css";

/* ════════════════════════════════════════════════════════════════
   PROJECT ASCEND — one goal in the list
   Shaped by how the goal moves, so each card shows what is true of it
   and offers the one thing to do next:

     updates automatically   28 / 40 hours, 12 hours remaining, where
                             it updates from; View progress, and the
                             place to record what moves it. No box to
                             type a number into: the records decide.
     you update it           45 / 130 lectures, 85 remaining; Update
                             progress, in place, as a new total.
     a checklist             8 of 12 steps completed; the next steps to
                             tick, and View steps.
     mark it complete        no number and no percentage: Mark complete.

   A reached target is said as such, and Mark complete is offered; it is
   never completed for you. The whole card opens the goal.
   ════════════════════════════════════════════════════════════════ */

export function AscendGoalCard({
  p,
  today,
  onOpen,
  onComplete,
  onUndoComplete,
  onSeeAchievements,
  highlight,
  celebrating,
}: {
  p: GoalProgress;
  today: ISODate;
  onOpen: () => void;
  onComplete: (p: GoalProgress) => void;
  onUndoComplete: (p: GoalProgress) => void;
  onSeeAchievements: () => void;
  highlight: boolean;
  celebrating: boolean;
}) {
  const g = p.goal;
  const kind = trackingOf(g);
  const toggleGoalMilestone = useChronicle((s) => s.toggleGoalMilestone);
  const [updating, setUpdating] = useState(false);
  const [justSaved, setJustSaved] = useState(false);
  const figure = progressFigure(p);
  const remain = remainingText(p);
  const time = timeLeft(p, today);
  const reached = targetReached(p);
  const active = g.status === "Active";
  const steps = milestoneCounts(g);
  const nextSteps = (g.milestones ?? []).filter((m) => !m.doneOn).slice(0, 2);
  const high = goalPriority(g) === "High" && active;

  if (celebrating) {
    return (
      <article className={styles.card} data-testid="goal-card" data-goal-id={g.id} data-kind={kind} data-celebrating="true">
        <Celebration title={g.title} detail={achievementLine(p)} onContinue={onSeeAchievements} onUndo={() => onUndoComplete(p)} compact />
      </article>
    );
  }

  return (
    <article
      className={styles.card}
      data-testid="goal-card"
      data-goal-id={g.id}
      data-kind={kind}
      data-status={g.status}
      data-highlight={highlight ? "true" : undefined}
    >
      <header className={styles.cardHead}>
        <GoalGlyph goal={g} />
        <div className={styles.cardTitleBlock}>
          <h3 className={styles.cardTitle}>
            <button type="button" className={styles.cardOpen} onClick={onOpen} aria-label={`Open goal: ${g.title}`}>
              {g.title}
            </button>
          </h3>
          <p className={styles.cardMeta}>
            {high && <span className={styles.cardHigh}>High priority</span>}
            {time && <span data-tone={time.tone}>{time.text}</span>}
          </p>
        </div>
        <StatusPill p={p} className={styles.cardPill} />
        {highlight && (
          <span className={styles.savedMark} data-testid="goal-saved-mark" aria-hidden>
            <svg viewBox="0 0 24 24">
              <path d="M5 12.5l4.5 4.5L19 7.5" pathLength={1} />
            </svg>
          </span>
        )}
      </header>

      {kind === "done" ? (
        <p className={styles.cardDone}>{g.status === "Completed" ? achievementLine(p) : g.metricLabel?.trim() || "No number to track. Mark it complete when it's done."}</p>
      ) : (
        <div className={styles.cardProgress}>
          {figure ? (
            <p className={styles.cardFigure}>
              <span className={styles.cardFigureNow}>{figure.current}</span>
              {figure.target && (
                <span className={styles.cardFigureOf}>
                  {kind === "steps" ? " of " : " / "}
                  {figure.target}
                  {figure.unit ? ` ${figure.unit}` : ""}
                  {kind === "steps" ? " completed" : ""}
                </span>
              )}
            </p>
          ) : (
            <p className={styles.cardProblem}>{p.problem ?? "Nothing recorded yet."}</p>
          )}
          {kind === "steps" ? <StepBar goal={g} /> : p.target != null && p.current != null && <AscendBar p={p} label={`${g.title}: progress towards the target`} />}
          <p className={styles.cardRemain}>
            {[remain, goalSourceText(p)].filter(Boolean).join(" · ")}
          </p>
        </div>
      )}

      {kind === "steps" && active && nextSteps.length > 0 && (
        <ul className={styles.quickSteps} aria-label={`Next steps for ${g.title}`}>
          {nextSteps.map((m) => (
            <li key={m.id}>
              <button
                type="button"
                role="checkbox"
                aria-checked={false}
                onClick={() => toggleGoalMilestone(g.id, m.id)}
                className={styles.quickStep}
              >
                <Circle className="h-4 w-4 shrink-0" aria-hidden />
                <span className="min-w-0 truncate">{m.title}</span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {updating ? (
        <ProgressUpdater
          p={p}
          date={today}
          onDone={(r) => {
            setUpdating(false);
            if (r === "saved") {
              setJustSaved(true);
              window.setTimeout(() => setJustSaved(false), 2600);
            }
          }}
        />
      ) : (
        <footer className={styles.cardActions}>
          {active && reached ? (
            <Button size="sm" onClick={() => onComplete(p)} data-testid="goal-mark-complete">
              <Check className="h-3.5 w-3.5" aria-hidden /> Mark complete
            </Button>
          ) : active && kind === "done" ? (
            <Button size="sm" onClick={() => onComplete(p)} data-testid="goal-mark-complete">
              <Flag className="h-3.5 w-3.5" aria-hidden /> Mark complete
            </Button>
          ) : active && kind === "self" ? (
            <Button size="sm" onClick={() => setUpdating(true)} data-testid="goal-update-progress">
              Update progress
            </Button>
          ) : null}
          {active && kind === "auto" && !reached && <RecordLink goal={g} />}
          <button type="button" className={styles.cardMore} onClick={onOpen}>
            {kind === "steps" && active ? `View ${steps.total ? "steps" : "goal"}` : kind === "auto" && active ? "View progress" : g.status === "Completed" ? "View achievement" : "Open"}
            <ChevronRight className="h-3.5 w-3.5" aria-hidden />
          </button>
          {justSaved && (
            <span className={styles.cardSaved} role="status">
              <Check className="h-3.5 w-3.5" aria-hidden /> Progress saved
            </span>
          )}
        </footer>
      )}
    </article>
  );
}

/** The card for a goal that needs a look: what happened, in its own figures, and what can be done about it. */
export function AttentionCard({
  p,
  text,
  onOpen,
  onEdit,
  onAdjustDate,
  onPause,
  onComplete,
}: {
  p: GoalProgress;
  text: string;
  onOpen: () => void;
  onEdit: () => void;
  onAdjustDate: () => void;
  onPause: () => void;
  onComplete: () => void;
}) {
  const g = p.goal;
  const kind = trackingOf(g);
  const reached = targetReached(p);
  return (
    <article className={cn(styles.card, styles.attentionCard)} data-testid="goal-attention-card" data-goal-id={g.id}>
      <header className={styles.cardHead}>
        <GoalGlyph goal={g} />
        <div className={styles.cardTitleBlock}>
          <h3 className={styles.cardTitle}>
            <button type="button" className={styles.cardOpen} onClick={onOpen} aria-label={`Open goal: ${g.title}`}>
              {g.title}
            </button>
          </h3>
        </div>
        <StatusPill p={p} className={styles.cardPill} />
      </header>
      <p className={styles.attentionText}>{text}</p>
      <footer className={styles.cardActions}>
        {reached ? (
          <Button size="sm" onClick={onComplete}>
            <Check className="h-3.5 w-3.5" aria-hidden /> Mark complete
          </Button>
        ) : kind === "auto" ? (
          <RecordLink goal={g} primary />
        ) : (
          <Button size="sm" onClick={onOpen}>
            Continue working
          </Button>
        )}
        <Button size="sm" variant="ghost" onClick={onEdit}>
          Update the goal
        </Button>
        {g.deadline && (
          <Button size="sm" variant="ghost" onClick={onAdjustDate}>
            Adjust the date
          </Button>
        )}
        <Button size="sm" variant="subtle" onClick={onPause}>
          Pause
        </Button>
      </footer>
    </article>
  );
}
