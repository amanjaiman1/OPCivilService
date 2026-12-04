import type { ConfirmationContract } from "@/lib/echo/confirmation";
import type { ISODate } from "@/lib/types";

/* ════════════════════════════════════════════════════════════════
   PROJECT ONE — which day Echo writes to
   Echo reads the day from the words ("yesterday", "on Wednesday"), and
   a sentence without one means today. Inside Your day the student may
   be editing an earlier day, so before Echo's changes can be saved
   from there, each one's day is checked against the day open in the
   form. If any differs, saving waits until the student either puts
   the day in the words ("On 2 December 2026, …", which Echo reads and
   applies to every part of the sentence that doesn't name its own) or
   confirms the days Echo found. Changing the form's day while a review
   is open checks again, so a review prepared for one day can't be
   saved to another without being looked at.
   ════════════════════════════════════════════════════════════════ */

export interface DateGate {
  /** The day open in Your day. */
  day: ISODate;
  /** Other days Echo would save to, in order. */
  others: ISODate[];
  /** The words already begin with the open day. */
  named: boolean;
}

/**
 * Where the selected changes in a review would be saved, against the day
 * open in the form: null when they all go to that day (or there's nothing
 * selected), else the other days.
 */
export function dateGate(contract: Pick<ConfirmationContract, "items"> | null, selected: readonly string[], day: ISODate, words = ""): DateGate | null {
  if (!contract || !selected.length) return null;
  const chosen = new Set(selected);
  const others = new Set<ISODate>();
  for (const item of contract.items) {
    if (!chosen.has(item.proposalId) || !item.approvable || !item.date) continue;
    if (item.date !== day) others.add(item.date);
  }
  if (!others.size) return null;
  return { day, others: [...others].sort(), named: startsWithDay(words, day) };
}

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** "On 2 December 2026, ": the day in words Echo's date reader understands (lib/echo/language/dates.ts). */
export function dayPhrase(day: ISODate): string {
  const [y, m, d] = day.split("-").map(Number);
  return `On ${d} ${MONTHS[m - 1]} ${y}, `;
}

/** Whether the words already begin with the day, as `dayPhrase` writes it. */
export function startsWithDay(words: string, day: ISODate): boolean {
  return words.trimStart().toLowerCase().startsWith(dayPhrase(day).trim().toLowerCase().replace(/,$/, ""));
}

/** The words with the day put first, once. The student's own words are kept as they wrote them. */
export function withDay(words: string, day: ISODate): string {
  if (startsWithDay(words, day)) return words;
  return `${dayPhrase(day)}${words.trimStart()}`;
}

/** A key for the student's "keep these days" answer: it holds only for this review and this open day. */
export function gateKey(contract: Pick<ConfirmationContract, "batchId"> | null, day: ISODate): string {
  return `${contract?.batchId ?? ""}|${day}`;
}
