import { holdReason, type Hold, type SafetySignals } from "../popups/delivery";
import type { DiscoverRecord } from "./progress";
import type { DiscoverRelease } from "./schema";

/* ════════════════════════════════════════════════════════════════
   PROJECT DISCOVER — when an announcement may appear
   Discover never interrupts on its own terms. An announcement of a new
   release is delivered through Popup Studio (Phase 03 links a campaign
   to the release), so it already obeys Popup Studio's rules: at most
   one popup per opening, at a safe moment (lib/popups/delivery.ts
   holdReason), always closable. This file adds what a release
   announcement must also wait for, and the policy for whether to
   announce at all.

   Waits (in this order): a Focus session in progress, even minimised;
   Echo open or listening; unsaved work (a diary entry being written,
   a dirty form); an upload still running; an account switch, sign-in
   or sign-out under way; any popup already showing. Then everything
   holdReason checks: hidden, a dialog or the shell's menus, a
   walkthrough, Daily Capture, a focused field, typing in the last 8 s,
   the first 3.5 s of an opening, another interruption in 10 minutes.

   Manual access is never held: the Discover entry points in Help &
   feedback and Settings always open the release.
   ════════════════════════════════════════════════════════════════ */

export interface DiscoverSignals extends SafetySignals {
  /** A Focus session is in progress on this device (useFocus().status), minimised or not. */
  focusActive: boolean;
  /** Echo's workspace is open, or the microphone is in use. */
  echoActive: boolean;
  /** A form or diary entry has changes not yet saved. */
  unsavedWork: boolean;
  /** An attachment is still uploading. */
  uploadsPending: boolean;
  /** An account switch, sign-in or sign-out is under way. */
  accountTransition: boolean;
  /** A Popup Studio campaign or the review invitation is on screen. */
  popupShowing: boolean;
}

export type DiscoverHold = "focus" | "echo" | "unsaved" | "uploading" | "account" | "popup" | Exclude<Hold, null> | null;

/** Why an automatic announcement must wait now, or null when it may appear. */
export function discoverHold(s: DiscoverSignals, now: number): DiscoverHold {
  if (s.accountTransition) return "account";
  if (s.focusActive) return "focus";
  if (s.echoActive) return "echo";
  if (s.unsavedWork) return "unsaved";
  if (s.uploadsPending) return "uploading";
  if (s.popupShowing) return "popup";
  return holdReason(s, now);
}

export interface AnnouncementInput {
  release: Pick<DiscoverRelease, "id" | "kind" | "revision" | "status" | "announcement" | "publishedAt">;
  /** The latest published release: only it is ever announced. */
  latestId: string | null;
  record: DiscoverRecord | undefined;
  viewer: "student" | "demo" | "public";
  /** When the account finished first-run setup; none means setup isn't finished. */
  onboardedAt: string | undefined;
}

/**
 * Whether to announce a release to this student:
 *
 * - "announce": an existing student meets the latest major release for
 *   the first time (or a revision the owner chose to announce again).
 * - "offer": a student who joined after it was published gets a quiet
 *   card instead of a popup; for them the whole app is new, and its
 *   walkthroughs come first.
 * - "none": not published, not the latest, minor, announcements off,
 *   already dismissed or finished at this announcement revision, during
 *   setup, in the demo or on the public page.
 *
 * Older releases are never announced, so a new student isn't walked
 * through every historical announcement; they stay in history.
 */
export function announcementDecision(input: AnnouncementInput): "announce" | "offer" | "none" {
  const { release, latestId, record, viewer, onboardedAt } = input;
  if (viewer !== "student" || !onboardedAt) return "none";
  if (release.status !== "published" || release.id !== latestId) return "none";
  if (release.kind !== "major" || !release.announcement.enabled) return "none";
  if ((record?.seen ?? 0) >= release.announcement.announceRevision) return "none";
  if (record?.status === "completed" && (record.seen ?? 0) >= release.announcement.announceRevision) return "none";
  const published = release.publishedAt ? Date.parse(release.publishedAt) : NaN;
  const joined = Date.parse(onboardedAt);
  if (Number.isFinite(published) && Number.isFinite(joined) && joined > published) return "offer";
  return "announce";
}
