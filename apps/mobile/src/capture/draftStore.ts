/*
 * Unsaved Daily Capture edits (src/components/capture/draft-store.ts), kept
 * so another page or another day never loses them: per account and per day,
 * for as long as the app runs, as the web keeps them per browser tab. Only
 * drafts live here; the records themselves are only ever written by saving.
 * The encrypted local copy (05F) will keep them across restarts too.
 */
import type { GoalDraft, HabitDrafts } from "@/lib/daily-capture";
import type { JournalDraftSnapshot } from "@/lib/journal-editor";
import type { LifeDraft } from "@/lib/life-entry";
import type { ISODate, JournalEntry, LifeEntry } from "@/lib/types";

export interface CaptureDraft {
  v: 1;
  /** The saved records the edits started from, so a change made elsewhere meanwhile is noticed at save. */
  base?: { journal: JournalEntry | null; life: LifeEntry | null };
  journal?: JournalDraftSnapshot;
  life?: LifeDraft;
  goals?: Record<string, GoalDraft>;
  /** Goal ids the day's journal entry should be linked to. */
  links?: string[];
  habits?: HabitDrafts;
  at: string;
}

const drafts = new Map<string, string>();
const key = (accountId: string, date: ISODate) => `${accountId}:${date}`;

export function readDraft(accountId: string, date: ISODate): CaptureDraft | null {
  const raw = drafts.get(key(accountId, date));
  if (!raw) return null;
  try {
    const d = JSON.parse(raw) as CaptureDraft;
    return d && d.v === 1 ? d : null;
  } catch {
    return null;
  }
}

export function writeDraft(accountId: string, date: ISODate, draft: Omit<CaptureDraft, "v" | "at"> | null): void {
  if (!draft) drafts.delete(key(accountId, date));
  else drafts.set(key(accountId, date), JSON.stringify({ ...draft, v: 1, at: new Date().toISOString() }));
}

/** Days with unsaved edits for this account, newest first. */
export function draftDates(accountId: string): ISODate[] {
  const prefix = `${accountId}:`;
  return [...drafts.keys()].filter((k) => k.startsWith(prefix)).map((k) => k.slice(prefix.length)).sort().reverse();
}

/** Tests only. */
export function clearDrafts(): void {
  drafts.clear();
}
