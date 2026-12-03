"use client";

import Link from "next/link";
import { ArrowUpRight, Flame } from "lucide-react";
import type { Habit } from "@/lib/types";
import { SOURCE_HREF, SOURCE_LABEL, habitMetric, habitSource, type HabitToday } from "@/lib/habit-engine";
import { habitCapability } from "@/lib/intent/capabilities";
import { ROW_LABEL, rowState, type RowState } from "@/lib/rhythm";
import { cn } from "@/lib/utils";
import { habitIcon } from "./habit-ui";
import styles from "./rhythm.module.css";

/* ════════════════════════════════════════════════════════════════
   PROJECT RHYTHM — small shared pieces
   A habit's glyph, the check-in button (with the one celebration the
   page has: a check drawn once, when a day is genuinely kept), the link
   to where an automatic habit's records are kept, and a habit's state
   in words. Colour is never the only signal: every state is said.
   ════════════════════════════════════════════════════════════════ */

export function HabitGlyph({ habit, done, size = "md" }: { habit: Pick<Habit, "icon" | "source">; done?: boolean; size?: "sm" | "md" | "lg" }) {
  const Icon = habitIcon(habit);
  return (
    <span className={styles.glyph} data-size={size} data-done={done ? "true" : undefined} aria-hidden>
      <Icon className={styles.glyphIcon} />
    </span>
  );
}

/**
 * Today's check-in: pressed, a check draws itself once (not with reduced
 * motion). Unpressing takes the check-in away again.
 */
export function CheckButton({
  name,
  checked,
  hybrid,
  onToggle,
  testId,
}: {
  name: string;
  checked: boolean;
  /** An automatic habit you may also mark done yourself: the secondary form, said as such. */
  hybrid?: boolean;
  onToggle: () => void;
  testId?: string;
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={checked}
      aria-label={checked ? `Untick ${name} for today` : hybrid ? `Mark ${name} done myself today` : `Mark ${name} as done today`}
      className={cn(styles.check, hybrid && styles.checkHybrid)}
      data-checked={checked ? "true" : undefined}
      data-testid={testId}
    >
      <svg viewBox="0 0 24 24" aria-hidden className={styles.checkSvg}>
        <circle cx="12" cy="12" r="10.5" className={styles.checkRing} />
        <path d="M7 12.4l3.3 3.3L17.2 8.6" pathLength={1} className={styles.checkMark} key={checked ? "on" : "off"} />
      </svg>
      {hybrid && !checked && <span className={styles.checkText}>Mark done myself</span>}
    </button>
  );
}

/** Where an automatic habit's records are kept: "Log study time", "Record a revision". */
export function SourceLink({ habit, primary }: { habit: Habit; primary?: boolean }) {
  const source = habitSource(habit);
  const record = habitCapability(habitMetric(habit).id).record;
  const href = record?.href ?? SOURCE_HREF[source];
  return (
    <Link href={href} className={cn(styles.sourceLink, primary && styles.sourceLinkPrimary)} data-testid="habit-source-link">
      {record?.label ? record.label.replace(/^\w/, (c) => c.toUpperCase()) : `Open ${SOURCE_LABEL[source]}`}
      <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
      <span className="sr-only"> in {SOURCE_LABEL[source]}</span>
    </Link>
  );
}

export function StatePill({ state, className }: { state: RowState; className?: string }) {
  const tone = state.startsWith("done") ? "done" : state === "partial" || state === "weekly" ? "moving" : "calm";
  return (
    <span className={cn(styles.pill, className)} data-tone={tone} data-testid="habit-state">
      {ROW_LABEL[state]}
    </span>
  );
}

export function rowStateOf(t: HabitToday): RowState {
  return rowState(t);
}

/** "5 days in a row", only when there's a run worth saying. */
export function Streak({ current, unit }: { current: number; unit: "day" | "week" }) {
  if (current < 2) return null;
  return (
    <span className={styles.streak}>
      <Flame className="h-3 w-3" aria-hidden />
      {current} {unit === "week" ? "weeks" : "days"} in a row
    </span>
  );
}
