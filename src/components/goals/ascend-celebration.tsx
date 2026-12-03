"use client";

import { useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import styles from "./ascend.module.css";

/* ════════════════════════════════════════════════════════════════
   PROJECT ASCEND — a goal, completed
   Shown once, right after the student marks a goal complete (never
   when a completed goal is merely opened): a fine check draws itself
   inside a closing ring, the words say it plainly, and the next step
   is one press away. No confetti, no points, no score. Undo puts the
   goal back as it was (reopening clears the completion day, as the
   store always has). Reduced motion shows it all at once.
   ════════════════════════════════════════════════════════════════ */

export function Celebration({
  title,
  detail,
  onContinue,
  onUndo,
  continueLabel = "See your achievements",
  compact = false,
}: {
  title: string;
  detail: string;
  onContinue: () => void;
  onUndo: () => void;
  continueLabel?: string;
  compact?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  // The moment is announced, and the keyboard lands on what comes next.
  useEffect(() => {
    const id = window.setTimeout(() => ref.current?.querySelector<HTMLButtonElement>("[data-continue]")?.focus({ preventScroll: true }), 420);
    return () => window.clearTimeout(id);
  }, []);
  return (
    <div ref={ref} className={styles.celebrate} data-compact={compact ? "true" : undefined} data-testid="goal-celebration">
      <span className={styles.celebrateSeal} aria-hidden>
        <svg viewBox="0 0 64 64">
          <circle cx="32" cy="32" r="27" pathLength={1} className={styles.celebrateRing} />
          <path d="M20.5 33l7.5 7.5L44 24.5" pathLength={1} className={styles.celebrateCheck} />
        </svg>
      </span>
      <div className={styles.celebrateText} role="status" aria-live="polite">
        <p className={styles.celebrateTitle}>You did it.</p>
        <p className={styles.celebrateLine}>Another promise to yourself, fulfilled.</p>
        <p className={styles.celebrateGoal}>
          <span className="font-semibold text-paper">{title}</span> · {detail}
        </p>
      </div>
      <div className={styles.celebrateActions}>
        <Button size="sm" onClick={onContinue} data-continue="">
          {continueLabel}
        </Button>
        <Button size="sm" variant="subtle" onClick={onUndo}>
          Undo
        </Button>
      </div>
    </div>
  );
}
