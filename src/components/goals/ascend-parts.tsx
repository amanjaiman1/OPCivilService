"use client";

import { useEffect, useId, useState } from "react";
import Link from "next/link";
import { ArrowRight, Check, Minus, Plus } from "lucide-react";
import type { Goal, ISODate } from "@/lib/types";
import { useChronicle } from "@/lib/store";
import { batchAccountWrites, didAccountSnapshotWriteFail } from "@/lib/account/scope";
import type { GoalProgress } from "@/lib/goals";
import { goalCapability, goalTypeOf } from "@/lib/intent/capabilities";
import { goalStatusLabel } from "@/lib/intent/goal-adapter";
import { readingOn, parseAmount } from "@/lib/daily-capture";
import { rawPercent, targetReached } from "@/lib/ascend";
import { INTENT_ICON } from "@/components/intent/intent-ui";
import { Button } from "@/components/ui/button";
import { cn, formatDate, round, toISODate } from "@/lib/utils";
import { useEasedValue } from "./ascend-achievement-ring";
import styles from "./ascend.module.css";

/* ════════════════════════════════════════════════════════════════
   PROJECT ASCEND — small pieces the page, the cards and the goal's
   workspace share: the status pill (one colour for one meaning, never
   alarm red for a goal that slipped), the goal's icon, the progress bar
   and the step bar, the link to where a goal's records are kept, and
   the progress update for a goal you track yourself.
   ════════════════════════════════════════════════════════════════ */

export type PillTone = "done" | "good" | "calm" | "attention" | "quiet";

/** The goal's state in the words every screen uses (goalStatusLabel), with a tone that never shouts. */
export function statusOf(p: GoalProgress): { label: string; tone: PillTone } {
  const label = goalStatusLabel(p);
  if (p.goal.status === "Completed") return { label, tone: "done" };
  if (p.goal.status === "Paused" || p.goal.status === "Missed") return { label, tone: "quiet" };
  if (targetReached(p)) return { label: "Target reached", tone: "done" };
  // Not started yet, or nothing recorded yet: said plainly, not as a warning.
  if (label === "Not started" || label === "No record yet" || label === "Not done yet") return { label, tone: "calm" };
  switch (p.health) {
    case "onTrack":
      return { label, tone: "good" };
    case "atRisk":
    case "behind":
    case "missed":
      return { label, tone: "attention" };
    case "unmeasurable":
      return { label, tone: label === "No record yet" ? "calm" : "attention" };
    default:
      return { label, tone: p.overdue ? "attention" : "calm" };
  }
}

export function StatusPill({ p, className }: { p: GoalProgress; className?: string }) {
  const s = statusOf(p);
  return (
    <span className={cn(styles.pill, className)} data-tone={s.tone} data-testid="goal-status">
      <span className={styles.pillDot} aria-hidden />
      {s.label}
    </span>
  );
}

/** The goal's icon: what it counts, from the capability registry. */
export function GoalGlyph({ goal, className }: { goal: Pick<Goal, "metric" | "target">; className?: string }) {
  const Icon = INTENT_ICON[goalCapability(goalTypeOf(goal)).icon];
  return (
    <span className={cn(styles.glyph, className)} aria-hidden>
      <Icon className="h-[1.05rem] w-[1.05rem]" />
    </span>
  );
}

/** A thin progress bar for the goal's real progress; past the target it stays full and says so in words. */
export function AscendBar({ p, label }: { p: GoalProgress; label: string }) {
  const raw = rawPercent(p) ?? 0;
  const { shown, moving, settle } = useEasedValue(`${p.goal.id}:bar`, raw);
  return (
    <span
      className={styles.bar}
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.min(100, raw)}
      aria-valuetext={`${raw}% of the target`}
      data-moving={moving ? "true" : undefined}
      data-complete={raw >= 100 ? "true" : undefined}
      data-paused={p.goal.status === "Paused" ? "true" : undefined}
    >
      <span className={styles.barFill} style={{ width: `${Math.min(100, shown)}%` }} onTransitionEnd={settle} />
    </span>
  );
}

/** A checklist's steps as segments, one per step (a plain bar beyond a dozen). */
export function StepBar({ goal }: { goal: Goal }) {
  const steps = goal.milestones ?? [];
  if (steps.length > 12 || steps.length === 0) {
    const done = steps.filter((m) => m.doneOn).length;
    return (
      <span className={styles.bar} aria-hidden>
        <span className={styles.barFill} style={{ width: `${steps.length ? (done / steps.length) * 100 : 0}%` }} />
      </span>
    );
  }
  return (
    <span className={styles.stepBar} aria-hidden>
      {steps.map((m) => (
        <span key={m.id} className={styles.stepSeg} data-done={m.doneOn ? "true" : undefined} />
      ))}
    </span>
  );
}

/** Where to record what moves an automatic goal: "Log study hours", into Daily Journal. */
export function RecordLink({ goal, className, primary }: { goal: Pick<Goal, "metric" | "target">; className?: string; primary?: boolean }) {
  const cap = goalCapability(goalTypeOf(goal));
  if (cap.tracking !== "auto" || !cap.record) return null;
  return (
    <Link href={cap.record.href} className={cn(primary ? styles.primaryLink : styles.recordLink, className)} data-testid="goal-record-link">
      {cap.record.label} <ArrowRight className="h-3.5 w-3.5" aria-hidden />
    </Link>
  );
}

/**
 * Saving a new total for a goal you track yourself, through the store's
 * logGoalProgress (one reading a day; a second replaces the first), then
 * reading it back and checking the browser kept it.
 */
export function useLogProgress(goalId: string) {
  const logGoalProgress = useChronicle((s) => s.logGoalProgress);
  return (value: number, note?: string): "saved" | "failed" => {
    const today = toISODate(new Date());
    try {
      batchAccountWrites(() => logGoalProgress(goalId, value, note));
      const back = useChronicle.getState().goals.find((g) => g.id === goalId);
      const v = Math.round(Math.max(0, value) * 100) / 100;
      if (!back || !(back.progressLog ?? []).some((e) => e.date === today && e.value === v)) return "failed";
      // Only in memory: this browser refused to keep it (the demo never writes, so it never refuses).
      if (didAccountSnapshotWriteFail()) return "failed";
      return "saved";
    } catch {
      return "failed";
    }
  };
}

/**
 * The update for a goal you track yourself, in one place: a new total, with
 * buttons that add to it, said plainly ("Typing a number sets your new
 * total; the plus buttons add to it"), and a warning when today already has
 * an update, which this one replaces. Two presses from a goal: Update
 * progress, then Save progress.
 */
export function ProgressUpdater({
  p,
  date,
  withNote = false,
  onDone,
  autoFocus = true,
}: {
  p: GoalProgress;
  date: ISODate;
  withNote?: boolean;
  onDone: (result: "saved" | "cancelled") => void;
  autoFocus?: boolean;
}) {
  const g = p.goal;
  const reading = readingOn(g, date);
  const [value, setValue] = useState(String(reading.value));
  const [note, setNote] = useState("");
  const [failed, setFailed] = useState(false);
  const save = useLogProgress(g.id);
  const ids = useId();
  const typed = parseAmount(value);
  const unit = g.unit?.trim() || "";
  const steps = p.target != null && p.target >= 200 ? [1, 10] : p.target != null && p.target > 10 ? [1, 5] : [1];
  // A reading saved elsewhere (another tab, Daily Capture) moves the box too, until the student types.
  const [typedByHand, setTypedByHand] = useState(false);
  useEffect(() => {
    if (!typedByHand) setValue(String(readingOn(g, date).value));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [g.current, g.progressLog]);

  function submit() {
    if (typed === null) return;
    const out = save(typed, withNote ? note : undefined);
    if (out === "failed") {
      setFailed(true);
      return;
    }
    setFailed(false);
    onDone("saved");
  }

  return (
    <form
      className={styles.updater}
      aria-label={`Update progress for ${g.title}`}
      data-testid="goal-updater"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <label htmlFor={`${ids}-total`} className={styles.updaterLabel}>
        Your new total
      </label>
      <div className={styles.updaterRow}>
        <div className={styles.updaterField}>
          <button
            type="button"
            aria-label="One less"
            className={styles.stepButton}
            onClick={() => {
              setTypedByHand(true);
              setValue(String(Math.max(0, round((typed ?? reading.value) - 1, 2))));
            }}
          >
            <Minus className="h-4 w-4" aria-hidden />
          </button>
          <input
            id={`${ids}-total`}
            type="number"
            inputMode="decimal"
            min={0}
            step="any"
            value={value}
            autoFocus={autoFocus}
            onChange={(e) => {
              setTypedByHand(true);
              setValue(e.target.value);
            }}
            aria-describedby={`${ids}-hint`}
            aria-invalid={typed === null}
            className={cn("field tabular", styles.updaterInput)}
          />
          <span className={styles.updaterUnit}>{p.target != null ? `of ${round(p.target, 2)}${unit ? ` ${unit}` : ""}` : unit}</span>
        </div>
        <div className={styles.updaterAdd} role="group" aria-label="Add to your total">
          {steps.map((n) => (
            <button
              key={n}
              type="button"
              className={styles.addButton}
              aria-label={`Add ${n} to your total`}
              onClick={() => {
                setTypedByHand(true);
                setValue(String(round((typed ?? reading.value) + n, 2)));
              }}
            >
              <Plus className="h-3.5 w-3.5" aria-hidden />
              {n}
            </button>
          ))}
        </div>
      </div>
      <p id={`${ids}-hint`} className={cn(styles.updaterHint, typed === null && styles.updaterHintError)}>
        {typed === null
          ? "Enter a number of zero or more."
          : reading.onDay
            ? `${date === toISODate(new Date()) ? "Today" : formatDate(date)} already has an update of ${reading.value}. Saving replaces it.`
            : "Typing a number sets your new total; the plus buttons add to it. One update is kept per day."}
      </p>
      {withNote && (
        <input
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="What moved it? (optional)"
          maxLength={200}
          aria-label="Note for this update"
          className={cn("field", styles.updaterNote)}
        />
      )}
      {failed && (
        <p className={styles.updaterFailed} role="alert" data-testid="goal-update-failed">
          Couldn&apos;t save — try again. This browser didn&apos;t keep the update; your number is still here.
        </p>
      )}
      <div className={styles.updaterActions}>
        <Button type="button" size="sm" variant="ghost" onClick={() => onDone("cancelled")}>
          Cancel
        </Button>
        <Button type="submit" size="sm" disabled={typed === null} data-testid="goal-update-save">
          <Check className="h-3.5 w-3.5" aria-hidden /> {failed ? "Try again" : "Save progress"}
        </Button>
      </div>
    </form>
  );
}
