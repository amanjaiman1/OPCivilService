import type { ISODate, Reflection } from "./types";
import { byMonth, cleanTag, filterEntries, NO_DIARY_FILTER, sortEntries, type DiaryFilter } from "./diary";
import { fromISODate } from "./utils";

/* ════════════════════════════════════════════════════════════════
   PROJECT SOLACE — a writing sitting, worked out without React
   The editor (components/diary/use-diary-saver.ts) keeps one draft and
   saves it by one path: 1.2 s after the last change, when Finish or
   Back is pressed, and when the entry, the page or the tab is left.
   What that path does each time is decided here, so it can be tested:

     wait-for-uploads   a file is still uploading: nothing half-attached
                        is saved; Finish waits for it
     deleted-elsewhere  the entry was deleted (another tab or device)
                        after it was opened: it isn't written back
     nothing-new        the draft is what was last saved
     empty-new          a new entry with nothing in it: no record is made
     save               everything else, including an entry that existed
                        and has been cleared (its record stays, emptied,
                        rather than its old words coming back)

   A save goes to the app's store, which writes this browser's copy at
   once; the account's sync takes it to the cloud later. So a save is
   "on this device" until the sync says otherwise, and the words are
   only said to be synced once a sync has finished after the save.
   ════════════════════════════════════════════════════════════════ */

/** How long after the last change the draft saves itself. */
export const AUTOSAVE_MS = 1200;

/** The most tags an entry keeps. */
export const MAX_TAGS = 12;

/** The fields that make a draft different from what was saved. */
export function draftSignature(r: Reflection): string {
  return JSON.stringify([r.date, r.title ?? "", r.content, r.prompt ?? "", r.category ?? "", r.tags ?? [], Boolean(r.pinned), Boolean(r.important), r.fileIds ?? []]);
}

/** Something worth keeping: words, a title or a file. A prompt or tags alone aren't an entry. */
export function hasWords(r: Pick<Reflection, "content" | "title" | "fileIds">): boolean {
  return Boolean(r.content.trim() || r.title?.trim() || r.fileIds?.length);
}

/** Only the fields worth keeping: empty ones are left off. */
export function tidyEntry(r: Reflection): Reflection {
  const out: Reflection = { ...r, content: r.content, title: r.title?.trim() || undefined, prompt: r.prompt || undefined, category: r.category || undefined };
  if (!out.tags?.length) delete out.tags;
  if (!out.pinned) delete out.pinned;
  if (!out.important) delete out.important;
  for (const k of ["title", "prompt", "category"] as const) if (out[k] === undefined) delete out[k];
  return out;
}

/** A tag typed but not yet added (no Enter or comma), added as Enter would add it. */
export function withPendingTag(r: Reflection, typed: string): Reflection {
  const t = cleanTag(typed);
  const tags = r.tags ?? [];
  if (!t || tags.includes(t) || tags.length >= MAX_TAGS) return r;
  return { ...r, tags: [...tags, t] };
}

export type SaveDecision = "wait-for-uploads" | "deleted-elsewhere" | "nothing-new" | "empty-new" | "save";

export function decideSave(i: {
  draft: Reflection;
  /** The signature of what this sitting last saved, or of the entry as it was opened; null if never saved. */
  lastSaved: string | null;
  /** Files uploaded in this sitting and not yet in the diary. */
  unsavedFiles: number;
  /** A file is still uploading. */
  uploading: boolean;
  /** The entry is in the store now. */
  existsInStore: boolean;
  /** The entry was in the diary when opened, or has been saved in this sitting. */
  kept: boolean;
}): SaveDecision {
  if (i.uploading) return "wait-for-uploads";
  if (i.kept && !i.existsInStore) return "deleted-elsewhere";
  if (!i.kept && !hasWords(i.draft)) return "empty-new";
  if (i.lastSaved !== null && draftSignature(i.draft) === i.lastSaved && !i.unsavedFiles) return "nothing-new";
  return "save";
}

/**
 * At Finish (or Back): a new entry this sitting saved and then emptied is let go of,
 * as an empty new entry would never have been kept. An entry that existed before
 * stays, cleared.
 */
export function letGoOfEmpty(i: { createdHere: boolean; kept: boolean; draft: Reflection }): boolean {
  return i.createdHere && i.kept && !hasWords(i.draft);
}

/* ── how a save stands ───────────────────────────────────────── */

/** Where the last save is: this browser's storage, only in memory (storage refused it), or the demo, which keeps nothing. */
export type Durability = "device" | "memory" | "demo";

export type SaveStatus =
  | { phase: "blank" }
  | { phase: "saved"; at: string; durability: Exclude<Durability, "memory"> }
  | { phase: "failed"; reason: "storage" | "error" | "deleted" | "account" };

/** What the account's sync says, as far as the status needs it (components/account/account-session.tsx). */
export interface SyncView {
  mode: "cloud" | "local" | "demo";
  status?: string;
  pending?: boolean;
  lastSyncedAt?: string | null;
}

export type StatusTone = "quiet" | "busy" | "done" | "pending" | "problem";

export interface StatusLabel {
  text: string;
  /** For a narrow header. */
  short: string;
  tone: StatusTone;
  /** A line more, for the tooltip and screen readers. */
  detail: string;
  /** Offer "Try again". */
  retry: boolean;
}

const PAUSED = new Set(["offline", "error", "held", "recovery", "outdated"]);

/**
 * The save indicator's words. `waiting` is true while a change hasn't been saved
 * (the 1.2 s pause) or a file is uploading. "Synced" only when a sync finished
 * after the save; before that, "Waiting to sync", or "Saved on this device"
 * when the sync can't go on (offline, an error, a held save).
 */
export function saveLabel(s: SaveStatus, sync: SyncView, waiting: { changes: boolean; uploads: boolean }): StatusLabel {
  if (s.phase === "failed") {
    switch (s.reason) {
      case "storage":
        return { text: "Couldn't save — try again", short: "Couldn't save", tone: "problem", detail: "This browser didn't keep the last change, so it's only in this tab. Your words are still here.", retry: true };
      case "deleted":
        return { text: "This entry was deleted", short: "Deleted", tone: "problem", detail: "It was deleted in another tab or on another device. Your words are still here: you can save them as a new entry.", retry: false };
      case "account":
        return { text: "Not saved: the account changed", short: "Not saved", tone: "problem", detail: "Another account is open now, so this entry wasn't saved to it.", retry: false };
      default:
        return { text: "Couldn't save — try again", short: "Couldn't save", tone: "problem", detail: "Something went wrong while saving. Your words are still here.", retry: true };
    }
  }
  if (waiting.uploads) return { text: "Attaching a file…", short: "Attaching…", tone: "busy", detail: "It saves once the file has uploaded.", retry: false };
  if (waiting.changes) return { text: "Saving…", short: "Saving…", tone: "busy", detail: "It saves a moment after you pause.", retry: false };
  if (s.phase === "blank") return { text: "Saves automatically", short: "Autosave", tone: "quiet", detail: "Start writing: it saves itself a moment after you pause.", retry: false };
  if (s.durability === "demo") return { text: "Saved in this demo", short: "Saved", tone: "done", detail: "The demo keeps nothing once you leave it.", retry: false };
  if (sync.mode !== "cloud") return { text: "Saved on this device", short: "Saved", tone: "done", detail: "Kept in this browser.", retry: false };
  const synced = !sync.pending && sync.status === "synced" && Boolean(sync.lastSyncedAt && sync.lastSyncedAt >= s.at);
  if (synced) return { text: "Synced", short: "Synced", tone: "done", detail: "Saved on this device and in your account.", retry: false };
  if (sync.status && PAUSED.has(sync.status))
    return {
      text: "Saved on this device",
      short: "On this device",
      tone: "pending",
      detail: sync.status === "offline" ? "You're offline. It syncs to your account when you're back." : "It syncs to your account once syncing can carry on.",
      retry: false,
    };
  return { text: "Waiting to sync", short: "Not synced yet", tone: "pending", detail: "Saved on this device, and on its way to your account.", retry: false };
}

/* ── the library ─────────────────────────────────────────────── */

export type LibraryView = "list" | "timeline" | "calendar";

export interface LibrarySection {
  key: string;
  label: string;
  entries: Reflection[];
}

/** Pinned entries first, as their own section; then the rest by month, newest first. */
export function librarySections(list: Reflection[]): LibrarySection[] {
  const sorted = sortEntries(list);
  const pinned = sorted.filter((r) => r.pinned);
  const rest = sorted.filter((r) => !r.pinned);
  return [...(pinned.length ? [{ key: "pinned", label: "Pinned", entries: pinned }] : []), ...byMonth(rest)];
}

export function isFiltering(f: DiaryFilter): boolean {
  return Boolean(f.query.trim() || f.category || f.tag || f.flag !== "all" || f.date);
}

const FLAG_LABEL: Record<Exclude<DiaryFilter["flag"], "all">, string> = { pinned: "Pinned", important: "Important", files: "With attachments" };

/** The filters in use, as chips: what each is called, and the filter without it. */
export function activeFilters(f: DiaryFilter, formatDay: (d: ISODate) => string): { key: string; label: string; without: DiaryFilter }[] {
  const out: { key: string; label: string; without: DiaryFilter }[] = [];
  if (f.query.trim()) out.push({ key: "query", label: `“${f.query.trim()}”`, without: { ...f, query: "" } });
  if (f.flag !== "all") out.push({ key: "flag", label: FLAG_LABEL[f.flag], without: { ...f, flag: "all" } });
  if (f.category) out.push({ key: "category", label: f.category, without: { ...f, category: "" } });
  if (f.tag) out.push({ key: "tag", label: `#${f.tag}`, without: { ...f, tag: "" } });
  if (f.date) out.push({ key: "date", label: formatDay(f.date), without: { ...f, date: null } });
  return out;
}

/** Whether a view shows the entry: the calendar shows its month (or its picked day). */
function shows(entry: Reflection, filter: DiaryFilter, view: LibraryView, month: string): boolean {
  if (!filterEntries([entry], filter).length) return false;
  return view !== "calendar" || filter.date !== null || entry.date.startsWith(month);
}

/**
 * Back in the library after Finish: the view as it was if it shows the entry;
 * otherwise the filters are cleared, and the calendar gives way to the list
 * (the calendar keeps its place when only its month was elsewhere).
 */
export function revealEntry(entry: Reflection, at: { filter: DiaryFilter; view: LibraryView; month: string }): { filter: DiaryFilter; view: LibraryView; month: string } {
  if (shows(entry, at.filter, at.view, at.month)) return at;
  const month = entry.date.slice(0, 7);
  if (filterEntries([entry], at.filter).length && at.view === "calendar") return { ...at, month };
  return { filter: NO_DIARY_FILTER, view: at.view === "calendar" ? "list" : at.view, month };
}

/** A card's date tile: "03", "Dec", "Thu". */
export function dateTile(date: ISODate): { day: string; month: string; weekday: string; year: string } {
  const d = fromISODate(date);
  return {
    day: String(d.getDate()).padStart(2, "0"),
    month: d.toLocaleDateString("en-GB", { month: "short" }),
    weekday: d.toLocaleDateString("en-GB", { weekday: "short" }),
    year: String(d.getFullYear()),
  };
}

/** "Thursday, 3 December 2026", for the reading and writing views. */
export function longDate(date: ISODate): string {
  return fromISODate(date).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
}
