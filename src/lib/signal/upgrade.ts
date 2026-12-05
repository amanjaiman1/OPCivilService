/* ════════════════════════════════════════════════════════════════
   SIGNAL — inviting an existing account to Smart mode
   An account saved before SIGNAL keeps exactly what it had
   (settings.ts): its one summary a day, or its own "most a day". This
   decides when to offer Smart mode instead, and how to say what they
   have now. It never changes anything itself: only the student's tap
   on "Switch to Smart mode" does (choosePersonality).

   Offered to an account still on its earlier settings, with
   notifications on, and not one that chose two a day or fewer (Smart
   would be more). At a calm moment, once the app has been open a while,
   and at most one invitation a visit. "Not now" (or closing it) waits 7
   days on this device, then 14, then 30; "Keep my daily summary" is an
   answer, kept on every device.

   Pure: every input is passed in.
   ════════════════════════════════════════════════════════════════ */

import type { InviteState } from "./local";
import { PERSONALITIES } from "./personality";
import type { SignalSettings } from "./settings";

/** The invitation waits until the app has been open this long in a visit. */
export const UPGRADE_AFTER_MS = 30_000;
/** Days before offering again after each "Not now". */
export const UPGRADE_LATER_DAYS = [7, 14, 30] as const;
/** Shown and closed some other way (the page reloaded under it): not again before this. */
const UNANSWERED_MS = 3 * 86_400_000;

export interface UpgradeOffer {
  /** What they have now, in a few words. */
  now: string;
  /** The button that keeps it. */
  keep: string;
  /** They have one summary a day now. */
  summary: boolean;
  /** Smart's own words. */
  smart: string;
}

const hour = (h: number) => `${String(h).padStart(2, "0")}:00`;

/** What to offer this account, or null when there is nothing to offer. */
export function upgradeOffer(s: SignalSettings): UpgradeOffer | null {
  if (!s.enabled || s.current) return null;
  const smart = `Up to ${PERSONALITIES.smart.budget} a day, only when something is due`;
  if (s.summary) return { now: `One summary a day, at ${hour(s.summaryHour)}`, keep: "Keep my daily summary", summary: true, smart };
  // Two a day or fewer was a choice for few: Smart would mean more.
  if (s.budget <= 2) return null;
  return { now: `Up to ${s.budget} a day, whenever something is due`, keep: "Keep my current settings", summary: false, smart };
}

export function upgradeLaterUntil(state: InviteState, now: number): InviteState {
  const days = UPGRADE_LATER_DAYS[Math.min(state.later, UPGRADE_LATER_DAYS.length - 1)];
  return { shownAt: state.shownAt ?? now, later: state.later + 1, until: now + days * 86_400_000 };
}

export interface UpgradeInput {
  offer: UpgradeOffer | null;
  /** "Keep my daily summary", synced. */
  declined: boolean;
  /** This device's own record of the invitation. */
  state: InviteState;
  now: number;
  /** How long the app has been open in this visit. */
  openFor: number;
}

/** Whether to offer now. The host decides the moment (nothing open, nothing being typed). */
export function upgradeDue(i: UpgradeInput): boolean {
  if (!i.offer || i.declined) return false;
  if (i.state.until !== null && i.now < i.state.until) return false;
  if (i.state.shownAt !== null && i.state.later === 0 && i.now - i.state.shownAt < UNANSWERED_MS) return false;
  return i.openFor >= UPGRADE_AFTER_MS;
}
