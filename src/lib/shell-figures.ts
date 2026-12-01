/* ════════════════════════════════════════════════════════════════
   THE FIGURES THE APP SHELL SHOWS ON EVERY PAGE
   The days to the exam, how much of the preparation time has passed,
   and how many revisions are waiting. The web's sidebar and the native
   drawer both read them from here, so the two always agree.
   ════════════════════════════════════════════════════════════════ */

import { daysBetween } from "./utils";
import type { ISODate } from "./types";

export interface ExamCountdown {
  /** Days from today to the exam; negative once it has passed. */
  daysLeft: number;
  /** How much of the time from the start to the exam has gone, 0 to 100. */
  elapsed: number;
}

export function examCountdown(profile: { examDate: ISODate; startDate: ISODate }, today: ISODate): ExamCountdown {
  const daysLeft = daysBetween(today, profile.examDate);
  const journey = daysBetween(profile.startDate, today);
  const elapsed =
    journey + daysLeft > 0 ? Math.max(0, Math.min(100, (journey / (journey + Math.max(0, daysLeft))) * 100)) : 0;
  return { daysLeft, elapsed };
}

/** Revisions due today or earlier: the count beside Revision in the menu. */
export function revisionsDue(revisions: readonly { nextDue: ISODate }[], today: ISODate): number {
  return revisions.filter((r) => r.nextDue <= today).length;
}
