import { validCaptureDraft } from "./draft-validation";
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
  v: 1 | 2;
  accountId?: string;
  /** The saved records the edits started from, so a change made elsewhere meanwhile is noticed at save. */
  base?: { journal?: JournalEntry | null; life?: LifeEntry | null };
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
export const DRAFT_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_DRAFT_LENGTH = 1024 * 1024;
const validAccount = (id: string) => /^[a-zA-Z0-9_-]+$/.test(id);
const validDay = (date: string) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const at = new Date(date);
  return Number.isFinite(at.getTime()) && at.toISOString().slice(0, 10) === date;
};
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

function stripLegacyPhotos(value: unknown) {
  if (!value || typeof value !== "object" || Array.isArray(value) || !Object.hasOwn(value, "attachments")) return false;
  delete (value as { attachments?: unknown }).attachments;
  return true;
}

function validateStored(s: Storage, accountId: string, date: ISODate): CaptureDraft | null {
  const entryKey = key(accountId, date);
  const raw = s.getItem(entryKey);
  if (!raw) return null;
  try {
    const draft = raw.length <= MAX_DRAFT_LENGTH ? JSON.parse(raw) as CaptureDraft : null;
    const at = typeof draft?.at === "string" ? Date.parse(draft.at) : NaN;
    const now = Date.now();
    if (draft && at <= now && now - at < DRAFT_TTL_MS) {
      // Older builds carried embedded photos copied from the saved journal.
      const journalStripped = stripLegacyPhotos(draft.journal?.draft);
      const baseStripped = stripLegacyPhotos(draft.base?.journal);
      if (validCaptureDraft(draft, accountId, date)) {
        if (draft.v === 1 || journalStripped || baseStripped) {
          draft.v = 2;
          draft.accountId = accountId;
          s.setItem(entryKey, JSON.stringify(draft));
        }
        return draft;
      }
    }
  } catch {
    // Invalid or inaccessible stored data is never restored.
  }
  s.removeItem(entryKey);
  return null;
}

export function readDraft(accountId: string, date: ISODate): CaptureDraft | null {
  if (!validAccount(accountId) || !validDay(date)) return null;
  try {
    const s = storage();
    return s ? validateStored(s, accountId, date) : null;
  } catch {
    return null;
  }
}

/** Writes (or, with null, removes) a day's draft. False when this tab's storage refused it. */
export function writeDraft(accountId: string, date: ISODate, draft: Omit<CaptureDraft, "v" | "at" | "accountId"> | null): boolean {
  const s = storage();
  if (!s || !validAccount(accountId) || !validDay(date)) return false;
  try {
    const entryKey = key(accountId, date);
    const before = s.getItem(entryKey);
    if (!draft) s.removeItem(entryKey);
    else {
      // Do not mutate the editor's base or persist its legacy photo data.
      const withoutPhotos = <T extends JournalEntry | null | undefined>(entry: T): T => {
        if (!entry) return entry;
        const copy = { ...entry };
        delete copy.attachments;
        return copy;
      };
      const value: CaptureDraft = {
        ...draft,
        base: draft.base && { ...draft.base, journal: withoutPhotos(draft.base.journal) },
        journal: draft.journal && { ...draft.journal, draft: withoutPhotos(draft.journal.draft) },
        v: 2, accountId, at: new Date().toISOString(),
      };
      const serialized = JSON.stringify(value);
      if (serialized.length > MAX_DRAFT_LENGTH || !validCaptureDraft(value, accountId, date)) return false;
      s.setItem(entryKey, serialized);
    }
    if (Boolean(before) !== Boolean(draft)) changed();
    return true;
  } catch {
    // The edit is still on screen, and leaving warns.
    return false;
  }
}

function draftKeys(s: Storage): string[] {
  return Array.from({ length: s.length }, (_, i) => s.key(i)).filter((k): k is string => Boolean(k?.startsWith(PREFIX)));
}

/** Remove expired or invalid records for all accounts in this tab. */
export function pruneDrafts(): void {
  const s = storage();
  if (!s) return;
  try {
    for (const entryKey of draftKeys(s)) {
      const [accountId, date, extra] = entryKey.slice(PREFIX.length).split(":");
      if (extra !== undefined || !validAccount(accountId) || !validDay(date)) s.removeItem(entryKey);
      else validateStored(s, accountId, date);
    }
  } catch {
    // Browser storage may be unavailable.
  }
}

export function eraseDrafts(accountId: string): void {
  if (!validAccount(accountId)) return;
  const s = storage();
  if (!s) return;
  try {
    const prefix = `${PREFIX}${accountId}:`;
    for (const entryKey of draftKeys(s)) {
      if (entryKey.startsWith(prefix)) s.removeItem(entryKey);
    }
    changed();
  } catch {
    // Browser storage may be unavailable.
  }
}

/** Days with recoverable unsaved edits for this account, newest first. */
export function draftDates(accountId: string): ISODate[] {
  const s = storage();
  if (!s || !validAccount(accountId)) return [];
  const prefix = `${PREFIX}${accountId}:`;
  try {
    return draftKeys(s).filter((k) => k.startsWith(prefix))
      .map((k) => k.slice(prefix.length))
      .filter((date) => validDay(date) && validateStored(s, accountId, date) !== null)
      .sort().reverse();
  } catch {
    return [];
  }
}

/** Called whenever a day gains or loses a draft in this tab. Returns the unsubscribe. */
export function subscribeDrafts(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
