import type { ISODate } from "../types";
import { WALKTHROUGHS_RELEASED } from "./registry";
import type { LearningMode, WalkthroughId, WalkthroughRecord, WalkthroughRecords, WalkthroughStatus } from "./types";

/* ════════════════════════════════════════════════════════════════
   PROJECT LUMEN — progress, and when a lesson is offered by itself
   Pure, so every rule here is tested without a browser
   (tests/walkthroughs.test.ts, tests/lumen.test.ts). The records live in
   profile.walkthroughs, one per lesson, so finishing Goals never marks
   Journal as seen, and they sync with the account like the rest of the
   profile (lib/sync/merge.ts keeps the most advanced record when two
   devices disagree).

   Opening a lesson's introduction writes nothing. Choosing a way to learn
   starts it; finishing the demonstration, the practice or the guide
   completes it; "Maybe later", or closing part way, puts it off.
   ════════════════════════════════════════════════════════════════ */

export type ProgressEvent = "start" | "postpone" | "complete";

/**
 * The record after an event, or the same object when nothing changes, so a
 * caller can skip the write. A completed lesson stays completed when it is
 * replayed and closed early; a newer version starts over. Completing again
 * by practising records that it was practised, once.
 */
export function nextRecord(
  prev: WalkthroughRecord | undefined,
  event: ProgressEvent,
  version: number,
  at: string,
  chapter?: number,
  via?: LearningMode,
): WalkthroughRecord | undefined {
  const current = prev && prev.v >= version ? prev : undefined;
  if (current?.status === "completed") {
    if (event === "complete" && via === "try" && current.via !== "try") return { ...current, via, at };
    return prev;
  }
  if (event === "start") {
    if (current) return prev; // started or postponed already: opening again changes nothing
    return { status: "started", v: version, at };
  }
  if (event === "postpone") {
    if (current?.status === "postponed" && current.chapter === chapter) return prev;
    return chapter != null && chapter > 0 ? { status: "postponed", v: version, at, chapter } : { status: "postponed", v: version, at };
  }
  return via ? { status: "completed", v: version, at, via } : { status: "completed", v: version, at };
}

/** The record as the person sees it, against the current version. */
export function walkthroughStatus(record: WalkthroughRecord | undefined, version: number): WalkthroughStatus {
  if (!record) return "new";
  if (record.v < version) return record.status === "completed" ? "updated" : "new";
  return record.status;
}

/** Statuses that keep a dot on the Show me how button: something not yet learned. */
export function isUnwatched(status: WalkthroughStatus): boolean {
  return status !== "completed";
}

/** Where a demonstration picks up: a postponed one at its chapter, everything else at the start. */
export function resumeChapter(record: WalkthroughRecord | undefined, version: number): number {
  return record && record.v >= version && record.status === "postponed" ? (record.chapter ?? 0) : 0;
}

export interface AutoLaunchInput {
  record: WalkthroughRecord | undefined;
  version: number;
  /** The account's first-run setup date; none means setup isn't finished. */
  onboardedAt: ISODate | undefined;
  /** The sample account of the public demo. */
  demo: boolean;
  /** The person chose "Maybe later" recently on this device (quiet for a while). */
  quiet: boolean;
  /** It was already offered during this visit. */
  seenThisVisit: boolean;
}

/**
 * Whether a lesson is offered by itself the first time its page or form
 * appears. Nothing ever starts by itself: both answers only offer.
 *
 * - "launch": a new account meets the feature for the first time. Its
 *   welcoming introduction appears beside the page, one tap from gone.
 * - "offer": an account that used the app before lessons existed, an
 *   updated version, or one started and left unfinished. A small card
 *   mentions it; nothing covers the page.
 * - "none": finished, put off with Maybe later, in the demo, during setup,
 *   already offered this visit, or the person asked for quiet.
 *
 * Whether the page is ready and free (no unsaved entry, no other dialog,
 * no Focus session) is the caller's to check at the moment it would appear.
 */
export function autoLaunchDecision(input: AutoLaunchInput): "launch" | "offer" | "none" {
  const { record, version, onboardedAt, demo, quiet, seenThisVisit } = input;
  if (demo || !onboardedAt || seenThisVisit || quiet) return "none";
  const status = walkthroughStatus(record, version);
  if (status === "completed" || status === "postponed") return "none";
  if (status === "updated" || status === "started") return "offer";
  return onboardedAt < WALKTHROUGHS_RELEASED ? "offer" : "launch";
}

/** How long "Maybe later" keeps lessons from being offered by themselves on this device. */
export const QUIET_HOURS = 12;

export function isQuiet(until: string | null, now: Date): boolean {
  if (!until) return false;
  const t = Date.parse(until);
  return Number.isFinite(t) && t > now.getTime();
}

export function quietUntil(now: Date): string {
  return new Date(now.getTime() + QUIET_HOURS * 3_600_000).toISOString();
}

/** A copy of the records with one replaced, for `updateProfile`. */
export function withRecord(records: WalkthroughRecords | undefined, id: WalkthroughId, record: WalkthroughRecord): WalkthroughRecords {
  return { ...(records ?? {}), [id]: record };
}

/** The Learning Centre's word for where a lesson stands. */
export function statusWord(status: WalkthroughStatus, record: WalkthroughRecord | undefined): string {
  if (status === "completed") return record?.via === "try" ? "Practised" : record?.via === "guide" ? "Followed" : "Done";
  if (status === "updated") return "Updated";
  if (status === "postponed" || status === "started") return "Continue";
  return "New";
}
