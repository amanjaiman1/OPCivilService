import type { AccountMode } from "../account/session";
import { isDiscoverId } from "./schema";

/* ════════════════════════════════════════════════════════════════
   PROJECT DISCOVER — what a student has explored
   One small record per release, kept where walkthrough progress is
   already kept: the account's profile (`profile.discover`, wired in
   Phase 02 exactly like `profile.walkthroughs`). That choice means:

     - no new table, no new request: the record rides the existing sync;
     - account isolation for free: each account's profile is its own
       store key on the device and its own row in the cloud (RLS);
     - it is inside the account snapshot, so Data Guardian's backups
       and Restore from file carry it like the rest of the profile;
     - older app versions keep profile fields they don't know, so an
       older device can't drop it (lib/types.ts, the Echo note).

   What it holds, and nothing else: the revision it was written against,
   started or completed, the chapters finished (ids only), where to
   resume, and the highest announcement already dismissed or finished.
   No timestamps per chapter, no time spent, no clicks, nothing typed in
   a demonstration, no counts of anything. Opening a chapter isn't
   mastering it, so "completed" is only ever the student's own explicit
   finish or every chapter finished.

   The demo, the public page and a page without an account keep
   progress in memory only: it never reaches an account.
   ════════════════════════════════════════════════════════════════ */

export interface DiscoverRecord {
  /** The release revision this record was last written against. */
  v: number;
  status: "started" | "completed";
  /** ISO time of the last change. */
  at: string;
  /** Chapters finished, by id. */
  chapters: string[];
  /** Where to pick up. */
  resume?: string;
  /** The highest announcement revision dismissed or finished: none is shown again at or below it. */
  seen?: number;
}

export type DiscoverRecords = Record<string, DiscoverRecord>;

/** What progress needs to know about a release. */
export interface ReleaseShape {
  id: string;
  revision: number;
  chapters: readonly string[];
  announceRevision: number;
}

export type ProgressEvent =
  | { type: "open"; chapter?: string }
  | { type: "chapter-done"; chapter: string }
  | { type: "complete" }
  | { type: "dismiss-announcement" }
  | { type: "replay-chapter"; chapter: string }
  | { type: "replay-release" };

export const MAX_RELEASE_RECORDS = 24;
export const MAX_CHAPTERS = 24;

const isIso = (v: unknown): v is string => typeof v === "string" && v.length <= 40 && Number.isFinite(Date.parse(v));

/** One persisted record, read strictly: anything malformed is no record. */
export function parseRecord(raw: unknown): DiscoverRecord | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  if (!Number.isSafeInteger(r.v) || (r.v as number) < 1) return null;
  if (r.status !== "started" && r.status !== "completed") return null;
  if (!isIso(r.at)) return null;
  const chapters = Array.isArray(r.chapters) ? [...new Set(r.chapters.filter(isDiscoverId))].slice(0, MAX_CHAPTERS) : [];
  const out: DiscoverRecord = { v: r.v as number, status: r.status, at: r.at, chapters };
  if (isDiscoverId(r.resume)) out.resume = r.resume;
  if (Number.isSafeInteger(r.seen) && (r.seen as number) >= 1) out.seen = r.seen as number;
  return out;
}

/**
 * The records as persisted, cleaned: malformed entries and ids are
 * dropped, and at most MAX_RELEASE_RECORDS are kept (the most recently
 * changed). Records for releases this version doesn't know are kept,
 * so a newer device's progress survives an older one.
 */
export function parseDiscoverRecords(raw: unknown): DiscoverRecords {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const kept = Object.entries(raw as Record<string, unknown>)
    .filter(([id]) => isDiscoverId(id))
    .flatMap(([id, v]) => {
      const r = parseRecord(v);
      return r ? [[id, r] as const] : [];
    })
    .sort(([, a], [, b]) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0))
    .slice(0, MAX_RELEASE_RECORDS);
  return Object.fromEntries(kept);
}

/** A record read against the release as it is now: chapters it no longer has are forgotten. */
function current(record: DiscoverRecord | undefined, release: ReleaseShape): DiscoverRecord | undefined {
  if (!record) return undefined;
  const chapters = record.chapters.filter((c) => release.chapters.includes(c));
  const resume = record.resume && release.chapters.includes(record.resume) ? record.resume : undefined;
  return { ...record, chapters, ...(resume ? { resume } : { resume: undefined }) };
}

const allDone = (chapters: readonly string[], release: ReleaseShape) => release.chapters.length > 0 && release.chapters.every((c) => chapters.includes(c));

function clean(r: DiscoverRecord): DiscoverRecord {
  const out: DiscoverRecord = { v: r.v, status: r.status, at: r.at, chapters: r.chapters };
  if (r.resume) out.resume = r.resume;
  if (r.seen) out.seen = r.seen;
  return out;
}

/**
 * The record after an event, or the same object when nothing changes,
 * so a caller can skip the write (progress is written only when it
 * changes, never while a chapter plays). A chapter id the release
 * doesn't have is ignored.
 */
export function nextDiscoverRecord(prev: DiscoverRecord | undefined, event: ProgressEvent, release: ReleaseShape, at: string): DiscoverRecord | undefined {
  const known = (c: string) => release.chapters.includes(c);
  const base = current(prev, release);
  const start = (): DiscoverRecord => ({ v: release.revision, status: "started", at, chapters: [] });
  switch (event.type) {
    case "open": {
      if (event.chapter !== undefined && !known(event.chapter)) return prev;
      const r = base ?? start();
      const resume = event.chapter ?? r.resume;
      if (prev && base && base.v === release.revision && r.resume === resume) return prev;
      return clean({ ...r, v: release.revision, at, ...(resume ? { resume } : {}) });
    }
    case "chapter-done": {
      if (!known(event.chapter)) return prev;
      const r = base ?? start();
      if (prev && base && base.v === release.revision && r.chapters.includes(event.chapter)) return prev;
      const chapters = r.chapters.includes(event.chapter) ? r.chapters : [...r.chapters, event.chapter];
      const next = release.chapters.find((c) => !chapters.includes(c));
      const done = allDone(chapters, release);
      return clean({
        ...r,
        v: release.revision,
        at,
        chapters,
        status: done || r.status === "completed" ? "completed" : "started",
        ...(next ? { resume: next } : { resume: undefined }),
        ...(done ? { seen: Math.max(r.seen ?? 0, release.announceRevision) } : {}),
      });
    }
    case "complete": {
      const r = base ?? start();
      if (prev && base && base.v === release.revision && r.status === "completed" && (r.seen ?? 0) >= release.announceRevision) return prev;
      return clean({ ...r, v: release.revision, at, status: "completed", seen: Math.max(r.seen ?? 0, release.announceRevision) });
    }
    case "dismiss-announcement": {
      if ((prev?.seen ?? 0) >= release.announceRevision) return prev;
      const r = base ?? start();
      return clean({ ...r, at, seen: release.announceRevision });
    }
    case "replay-chapter": {
      // Replaying never undoes what was finished: it only moves where to resume.
      if (!known(event.chapter)) return prev;
      const r = base ?? start();
      if (prev && r.resume === event.chapter) return prev;
      return clean({ ...r, at, resume: event.chapter });
    }
    case "replay-release": {
      const first = release.chapters[0];
      const r = base ?? start();
      if (prev && r.resume === first) return prev;
      return clean({ ...r, at, ...(first ? { resume: first } : {}) });
    }
    default:
      return prev;
  }
}

/** What a student sees for a release: new, started, completed, or updated (completed, with chapters added since). */
export type DiscoverStatus = "new" | "started" | "completed" | "updated";

export function discoverStatus(record: DiscoverRecord | undefined, release: ReleaseShape): DiscoverStatus {
  const r = current(record, release);
  if (!r) return "new";
  if (r.status === "completed") return allDone(r.chapters, release) || r.v >= release.revision ? "completed" : "updated";
  return "started";
}

/** The chapter to open: where the student left off, else the first one not finished, else the first. */
export function resumeChapter(record: DiscoverRecord | undefined, release: ReleaseShape): string | undefined {
  const r = current(record, release);
  if (r?.resume) return r.resume;
  return release.chapters.find((c) => !r?.chapters.includes(c)) ?? release.chapters[0];
}

/**
 * Two devices changed one release's record. Not a clash worth showing:
 * keep the newer revision, every chapter either finished, completed if
 * either completed at that revision, the later resume point, and the
 * higher announcement seen. (Phase 02 mirrors this in lib/sync/merge.ts,
 * which takes no imports, the way walkthrough records are merged.)
 */
export function mergeDiscoverRecords(a: DiscoverRecord, b: DiscoverRecord): DiscoverRecord {
  const v = Math.max(a.v, b.v);
  const top = [a, b].filter((r) => r.v === v);
  const later = a.at >= b.at ? a : b;
  const seen = Math.max(a.seen ?? 0, b.seen ?? 0);
  return clean({
    v,
    status: top.some((r) => r.status === "completed") ? "completed" : "started",
    at: later.at,
    // A set: sorted, so the merge reads the same whichever device's record comes first.
    chapters: [...new Set([...a.chapters, ...b.chapters])].sort().slice(0, MAX_CHAPTERS),
    ...(later.resume ? { resume: later.resume } : {}),
    ...(seen ? { seen } : {}),
  });
}

/* ── where records are kept ──────────────────────────────────── */

/**
 * The account's own place for its records. Phase 02 implements it over
 * the profile: `read` is `profile.discover`, `write` is
 * `updateProfile({ discover })`, both for the account the port was made for.
 */
export interface ProgressPort {
  read(): unknown;
  write(records: DiscoverRecords): void;
}

export interface ProgressStore {
  readonly owner: string | null;
  /** Kept with the account (true), or in memory only (the demo, the public page, no account). */
  readonly persistent: boolean;
  get(releaseId: string): DiscoverRecord | undefined;
  all(): DiscoverRecords;
  /** Applies an event; returns the record now held. Writes only when it changed, and only for its own account. */
  apply(release: ReleaseShape, event: ProgressEvent, at: string): DiscoverRecord | undefined;
}

/**
 * The progress store for one account. `activeAccount` is asked before
 * every write: if the active account is no longer the owner (a switch
 * in progress), nothing is written, so one account's progress can't
 * land in another's profile. The demo and anything without an account
 * keep records in memory and never touch a port.
 */
export function createProgressStore(options: { mode: AccountMode | null; accountId: string | null; port?: ProgressPort; activeAccount: () => string | null }): ProgressStore {
  const persistent = Boolean(options.port && options.accountId && (options.mode === "cloud" || options.mode === "local"));
  let memory: DiscoverRecords = {};
  const records = (): DiscoverRecords => (persistent ? parseDiscoverRecords(options.port!.read()) : memory);
  return {
    owner: options.accountId,
    persistent,
    get: (id) => records()[id],
    all: () => ({ ...records() }),
    apply(release, event, at) {
      const all = records();
      const prev = all[release.id];
      const next = nextDiscoverRecord(prev, event, release, at);
      if (next === prev || !next) return prev;
      const updated = parseDiscoverRecords({ ...all, [release.id]: next });
      if (!persistent) {
        memory = updated;
        return next;
      }
      if (options.activeAccount() !== options.accountId) return prev;
      options.port!.write(updated);
      return next;
    },
  };
}
