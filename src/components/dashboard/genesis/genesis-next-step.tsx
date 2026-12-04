"use client";

import { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { ChevronDown } from "lucide-react";
import { useChronicle } from "@/lib/store";
import { cn } from "@/lib/utils";
import type { NextStep, NextStepResult } from "@/lib/genesis/next-step";
import type { DayPhase } from "@/lib/genesis/day-atmosphere";
import { StepActionControl } from "./step-action";
import styles from "./genesis.module.css";

/* ════════════════════════════════════════════════════════════════
   PROJECT GENESIS — Your next step
   The one thing that matters now, with one sentence on why, and one
   action. "Not now" puts it off: one of Home's own steps until its facts
   change (this device), one of the Study Coach's as a dismissal the
   coach records itself, so the Study Coach page agrees. The next step
   takes its place; the others are a press away. When nothing is
   relevant, Home says so calmly instead of making something up.
   ════════════════════════════════════════════════════════════════ */

export function GenesisNextStep({
  steps,
  phase,
  todayHours,
  hasStudy,
  canCoach,
  onPutOff,
}: {
  steps: NextStepResult;
  phase: DayPhase;
  todayHours: number;
  hasStudy: boolean;
  canCoach: boolean;
  onPutOff: (step: NextStep) => void;
}) {
  const labelId = useId();
  const listId = useId();
  const label = useRef<HTMLHeadingElement>(null);
  const [showOthers, setShowOthers] = useState(false);
  const [said, setSaid] = useState("");
  const recordCoachDecision = useChronicle((s) => s.recordCoachDecision);
  const step = steps.primary;
  const moved = useRef(false);

  // After Not now, focus rests on the step's label, so the next one is read from its start.
  useEffect(() => {
    if (!moved.current) return;
    moved.current = false;
    label.current?.focus({ preventScroll: true });
  }, [step?.id]);

  const putOff = (s: NextStep) => {
    if (s.source === "coach" && s.recId) recordCoachDecision({ recId: s.recId, status: "dismissed", title: s.title, fingerprint: s.fingerprint });
    else onPutOff(s);
    const next = steps.ranked.find((c) => c.id !== s.id && (phase !== "night" || c.calm));
    setSaid(next ? `Put off. Next: ${next.title}` : "Put off. Nothing else needs your attention right now.");
    moved.current = true;
  };

  const quiet = steps.quiet !== "none";
  const title = step
    ? step.title
    : steps.quiet === "night"
      ? todayHours > 0
        ? "Today is recorded."
        : "The day is done."
      : "You're up to date.";
  const reason = step
    ? step.reason
    : steps.quiet === "night"
      ? todayHours > 0
        ? "Rest well. Tomorrow starts fresh."
        : "Rest is part of the preparation. Tomorrow starts fresh."
      : "Nothing needs your attention right now.";

  return (
    <div className={cn(styles.next, quiet && styles.nextQuiet)} role="group" aria-labelledby={labelId} data-genesis-next={step?.id ?? steps.quiet}>
      <h3 id={labelId} ref={label} tabIndex={-1} className={styles.nextLabel}>
        Your next step
      </h3>
      <p className={styles.nextTitle}>{title}</p>
      <p className={styles.nextReason}>{reason}</p>
      <div className={styles.nextActions}>
        {step ? (
          <StepActionControl action={step.action} tone="accent" primary className={styles.nextCta} />
        ) : hasStudy ? (
          <StepActionControl action={{ kind: "scroll", label: "See your progress", target: "growth" }} tone="quiet" primary className={styles.nextCta} />
        ) : null}
        <div className={styles.nextAside}>
          {step && (
            <button
              type="button"
              className={styles.notNow}
              onClick={() => putOff(step)}
              title={step.source === "coach" ? "Hide this until its evidence changes. The Study Coach keeps the same decision." : "Hide this until something about it changes."}
            >
              Not now
            </button>
          )}
          {steps.others.length > 0 && (
            <button type="button" className={styles.othersToggle} aria-expanded={showOthers} aria-controls={listId} onClick={() => setShowOthers((v) => !v)}>
              {step ? "Other suggestions" : "Suggestions"} <span className={styles.othersCount}>{steps.others.length}</span>
              <ChevronDown className={cn("h-4 w-4 transition-transform duration-200", showOthers && "rotate-180")} aria-hidden />
            </button>
          )}
        </div>
      </div>

      {steps.others.length > 0 && (
        <ul id={listId} className={styles.othersList} hidden={!showOthers}>
          {steps.others.map((s) => (
            <li key={s.id} className={styles.otherItem}>
              <p className={styles.otherTitle}>{s.title}</p>
              <StepActionControl action={s.action} tone="plain" />
            </li>
          ))}
          {canCoach && (
            <li className={styles.otherFoot}>
              <Link href="/coach?tab=suggestions" className={styles.ctaPlain}>
                All suggestions in Study Coach
              </Link>
            </li>
          )}
        </ul>
      )}
      <p className="sr-only" role="status" aria-live="polite">
        {said}
      </p>
    </div>
  );
}
