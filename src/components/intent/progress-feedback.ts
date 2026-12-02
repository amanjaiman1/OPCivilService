"use client";

import type { ISODate } from "@/lib/types";
import { useChronicle } from "@/lib/store";
import { timeFormatOf } from "@/lib/sleep";
import { progressFeedback, type ProgressState } from "@/lib/intent/impact";

/* ════════════════════════════════════════════════════════════════
   PROJECT INTENT — what a save moved, for its toast
   Take `progressBefore()` just before writing, then `progressSince()`
   once written: the goals and habits each engine now reads differently,
   as a few short lines. A save that changes nothing returns no lines, so
   a retry or an unrelated edit never celebrates the same target twice.
   ════════════════════════════════════════════════════════════════ */

export function progressBefore(): ProgressState {
  return useChronicle.getState();
}

export function progressSince(before: ProgressState, date: ISODate, today: ISODate): { lines?: string[]; more?: number } {
  const after = useChronicle.getState();
  const fb = progressFeedback(before, after, date, today, { timeFormat: timeFormatOf(after.profile) });
  return fb.lines.length ? { lines: fb.lines, more: fb.more } : {};
}
