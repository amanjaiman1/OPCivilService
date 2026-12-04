import type { ISODate, JournalEntry, LifeEntry } from "@/lib/types";
import type { LifeDraft } from "@/lib/life-entry";
import type { GoalDraft, HabitDrafts } from "@/lib/daily-capture";
import type { JournalDraftSnapshot } from "@/components/journal/journal-editor";
import type { ReconcileQuestion } from "@/lib/project-one/reconcile";

/**
 * Unsaved Daily Capture edits, kept so a reload, a tap on another page or
 * a switch to another day never loses them. Per browser tab
 * (sessionStorage), per account and per day:
 * `upsc-capture-draft:<account id>:<date>`. Only drafts live here; the
 * records themselves are only ever written by saving.
 *
 * Project ONE: the dock's Crown reads these to say "Continue entry", so a
 * write or a removal tells whoever listens (`subscribeDrafts`).
 */
export interface CaptureDraft {
  v: 1;
  /** The saved records the edits started from, so a change made elsewhere meanwhile is noticed at save. */
  base?: { journal: JournalEntry | null; life: LifeEntry | null };
  journal?: JournalDraftSnapshot;
  life?: LifeDraft;
  goals?: Record<string, GoalDraft>;
  /** Goal ids the day's journal entry should be linked to. */
  links?: string[];
  /** The goals linked to the day when the edits started, so links made elsewhere meanwhile are kept. */
  baseLinks?: string[];
  habits?: HabitDrafts;
  /** Where Echo's saves and these edits disagree: the choices still to make (lib/project-one/reconcile.ts). */
  questions?: ReconcileQuestion[];
  /** Echo saved changes to this day while these edits were kept and they couldn't be combined: saving asks first. */
  echoChanged?: boolean;
  at: string;
}

const PREFIX = "upsc-capture-draft:";
const key = (accountId: string, date: ISODate) => `${PREFIX}${accountId}:${date}`;
const listeners = new Set<() => void>();

function storage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.sessionStorage;
  } catch {
    return null;
  }
}

function changed() {
  for (const l of [...listeners]) l();
}

export function readDraft(accountId: string, date: ISODate): CaptureDraft | null {
  try {
    const raw = storage()?.getItem(key(accountId, date));
    if (!raw) return null;
    const d = JSON.parse(raw) as CaptureDraft;
    return d && d.v === 1 ? d : null;
  } catch {
    return null;
  }
}

/** Writes (or, with null, removes) a day's draft. False when this tab's storage refused it. */
export function writeDraft(accountId: string, date: ISODate, draft: Omit<CaptureDraft, "v" | "at"> | null): boolean {
  const s = storage();
  if (!s) return false;
  try {
    const before = s.getItem(key(accountId, date));
    if (!draft) s.removeItem(key(accountId, date));
    else s.setItem(key(accountId, date), JSON.stringify({ ...draft, v: 1, at: new Date().toISOString() }));
    if (Boolean(before) !== Boolean(draft)) changed();
    return true;
  } catch {
    // Storage full or blocked: the edit is still on screen, and leaving warns.
    return false;
  }
}

/** Days with unsaved edits for this account, newest first. */
export function draftDates(accountId: string): ISODate[] {
  const s = storage();
  if (!s) return [];
  const prefix = `${PREFIX}${accountId}:`;
  const out: ISODate[] = [];
  try {
    for (let i = 0; i < s.length; i++) {
      const k = s.key(i);
      if (k?.startsWith(prefix)) out.push(k.slice(prefix.length));
    }
  } catch {
    return [];
  }
  return out.sort().reverse();
}

/** Called whenever a day gains or loses a draft in this tab. Returns the unsubscribe. */
export function subscribeDrafts(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
