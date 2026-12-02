import type { ISODate } from "../types";
import { WALKTHROUGHS_RELEASED } from "./registry";
import type { WalkthroughId, WalkthroughRecord, WalkthroughRecords, WalkthroughStatus } from "./types";

/* ════════════════════════════════════════════════════════════════
   INTERACTIVE WALKTHROUGHS — progress and when one plays by itself
   Pure, so every rule here is tested without a browser
   (tests/walkthroughs.test.ts). The records live in
   profile.walkthroughs, one per walkthrough, so finishing Goals never
   marks Journal as seen, and they sync with the account like the rest
   of the profile (lib/sync/merge.ts keeps the most advanced record when
   two devices disagree).
   ════════════════════════════════════════════════════════════════ */

export type ProgressEvent = "start" | "postpone" | "complete";

/**
 * The record after an event, or the same object when nothing changes, so a
 * caller can skip the write. A completed walkthrough stays completed when it
 * is replayed and closed early; a newer version starts over.
 */
export function nextRecord(
  prev: WalkthroughRecord | undefined,
  event: ProgressEvent,
  version: number,
  at: string,
  chapter?: number,
): WalkthroughRecord | undefined {
  const current = prev && prev.v >= version ? prev : undefined;
  if (current?.status === "completed") return prev;
  if (event === "start") {
    if (current) return prev; // started or postponed already: opening again changes nothing
    return { status: "started", v: version, at };
  }
  if (event === "postpone") {
    if (current?.status === "postponed" && current.chapter === chapter) return prev;
    return chapter != null && chapter > 0 ? { status: "postponed", v: version, at, chapter } : { status: "postponed", v: version, at };
  }
  return { status: "completed", v: version, at };
}

/** The record as the person sees it, against the current version. */
export function walkthroughStatus(record: WalkthroughRecord | undefined, version: number): WalkthroughStatus {
  if (!record) return "new";
  if (record.v < version) return record.status === "completed" ? "updated" : "new";
  return record.status;
}

/** Statuses that keep a dot on the How to fill button: something not yet watched. */
export function isUnwatched(status: WalkthroughStatus): boolean {
  return status !== "completed";
}

/** Where a walkthrough picks up: a postponed one at its chapter, everything else at the start. */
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
  /** The person chose "Learn later" recently on this device (quiet for a while). */
  quiet: boolean;
  /** It already played or was offered during this visit. */
  seenThisVisit: boolean;
}

/**
 * Whether a walkthrough plays by itself the first time its page or form
 * appears:
 *
 * - "launch": a new account meets it for the first time. It opens, with
 *   Learn later always one click away.
 * - "offer": an account that used the app before walkthroughs existed, an
 *   updated version, or one that was opened and left unfinished. A small
 *   card offers it; nothing covers the page.
 * - "none": finished, put off with Learn later, in the demo, during setup,
 *   already shown this visit, or the person asked for quiet.
 *
 * Whether the page is ready and free (no unsaved entry, no other dialog) is
 * the caller's to check at the moment it would open.
 */
export function autoLaunchDecision(input: AutoLaunchInput): "launch" | "offer" | "none" {
  const { record, version, onboardedAt, demo, quiet, seenThisVisit } = input;
  if (demo || !onboardedAt || seenThisVisit || quiet) return "none";
  const status = walkthroughStatus(record, version);
  if (status === "completed" || status === "postponed") return "none";
  if (status === "updated" || status === "started") return "offer";
  return onboardedAt < WALKTHROUGHS_RELEASED ? "offer" : "launch";
}

/** How long "Learn later" keeps walkthroughs from opening by themselves on this device. */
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
