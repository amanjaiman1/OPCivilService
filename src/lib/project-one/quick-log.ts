import type { JournalEntry, LifeField, StudyBlock } from "@/lib/types";
import { inputDef } from "@/lib/life-entry";
import { round } from "@/lib/utils";

/* ════════════════════════════════════════════════════════════════
   PROJECT ONE — Quick Log
   The few things recorded most often, one tap each, faster than
   opening a section: study time for the subject you last studied,
   a glass of water, last night's sleep, the day's mood, a habit you
   check off yourself. Only what the records can hold (there is no
   step count, so there's no step button) and only what this account
   uses: a reading it doesn't track, or a feature it doesn't have,
   isn't offered.

   Every action changes the open draft, never a record: the result is
   shown with an Undo, and nothing is saved until the day is finished.
   Amounts are the ones on the button ("+30 min", "+250 ml"); sleep
   and mood ask which before they set anything.
   ════════════════════════════════════════════════════════════════ */

export type QuickLogId = "study" | "water" | "sleep" | "mood" | "habit";

export interface QuickLogOffer {
  id: QuickLogId;
  /** What the button says. */
  label: string;
}

/** How much one press adds. */
export const STUDY_STEP_MINUTES = 30;
export const WATER_STEP_LITRES = 0.25;
/** The most Quick Log shows at once: a few useful buttons, never a dashboard of them. */
export const MAX_OFFERS = 5;

/**
 * The subject a study press goes to unless the student picks another: the
 * last one in today's draft (the journal editor's own "last selected"
 * rule), else the last one studied on any day, else the first subject.
 */
export function preferredSubject(input: { draft: Pick<JournalEntry, "blocks"> | null; journal: readonly Pick<JournalEntry, "date" | "blocks">[]; subjects: readonly { id: string }[]; lastSelected?: string | null }): string | null {
  const known = new Set(input.subjects.map((s) => s.id));
  if (input.lastSelected && known.has(input.lastSelected)) return input.lastSelected;
  const inDraft = [...(input.draft?.blocks ?? [])].reverse().find((b) => b.subjectId && known.has(b.subjectId));
  if (inDraft) return inDraft.subjectId;
  const latest = [...input.journal].sort((a, b) => b.date.localeCompare(a.date));
  for (const day of latest) {
    const row = [...day.blocks].reverse().find((b) => b.subjectId && known.has(b.subjectId) && Number(b.hours) > 0);
    if (row) return row.subjectId;
  }
  return input.subjects[0]?.id ?? null;
}

/** The Quick Log buttons this account and this day can use, most useful first. */
export function quickLogOffers(input: {
  journal: boolean;
  subjects: number;
  life: boolean;
  tracked: readonly LifeField[];
  manualHabitsOpen: number;
}): QuickLogOffer[] {
  const out: QuickLogOffer[] = [];
  if (input.journal && input.subjects > 0) out.push({ id: "study", label: `+${STUDY_STEP_MINUTES} min study` });
  if (input.life && input.tracked.includes("water")) out.push({ id: "water", label: "+250 ml water" });
  if (input.life && input.tracked.includes("sleep")) out.push({ id: "sleep", label: "Sleep" });
  if (input.journal) out.push({ id: "mood", label: "Mood" });
  if (input.manualHabitsOpen > 0) out.push({ id: "habit", label: "Check in a habit" });
  return out.slice(0, MAX_OFFERS);
}

/**
 * The day's rows with `minutes` more of `subjectId`: added to that subject's
 * first row, or filling the editor's empty starter row (whose two hours are
 * only a suggestion, never a reading), or as a new row.
 */
export function addStudyMinutes(blocks: readonly StudyBlock[], subjectId: string, minutes: number): StudyBlock[] {
  const next = blocks.map((b) => ({ ...b }));
  const hours = minutes / 60;
  const i = next.findIndex((b) => b.subjectId === subjectId && Number(b.hours) > 0);
  if (i >= 0) {
    next[i].hours = Math.min(24, round((Number(next[i].hours) || 0) + hours, 2));
    return next;
  }
  const empty = next.findIndex((b) => !b.subjectId);
  if (empty >= 0) {
    next[empty] = { ...next[empty], subjectId, hours: round(hours, 2) };
    return next;
  }
  return [...next, { subjectId, hours: round(hours, 2) }];
}

/** Hours of one subject in the day's rows. */
export function subjectHours(blocks: readonly StudyBlock[], subjectId: string): number {
  return round(blocks.filter((b) => b.subjectId === subjectId).reduce((a, b) => a + (Number(b.hours) || 0), 0), 2);
}

/** The water box with `litres` more: an empty box is nothing so far, not a reading of zero kept. Null when it would pass the form's limit. */
export function addWater(current: string, litres: number): string | null {
  const raw = current.trim();
  const now = raw === "" ? 0 : Number(raw);
  if (!Number.isFinite(now)) return null;
  const next = round(now + litres, 2);
  return next > inputDef("waterLiters").max ? null : String(next);
}

/** Sleep hours someone can pick with a press, as the form stores them (quarter hours). */
export function sleepChoices(): number[] {
  return [5, 6, 6.5, 7, 7.5, 8, 9];
}
