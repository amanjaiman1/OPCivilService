/* ════════════════════════════════════════════════════════════════
   SIGNAL CONNECT — turning on device notifications, simply
   Where this device stands (can it receive notifications at all, does it
   need installing first, has the browser been told no), whether to
   invite the student now, and what to tell them for their platform.

   The invitation is a question asked rarely, never a nag: not before
   they've used the app a little, never in the middle of something, and
   after "Maybe later" not again for 3 days, then 7, 14 and 30. "Don't
   ask again" is for good, on every device (it is a synced setting).

   Pure: every input is passed in.
   ════════════════════════════════════════════════════════════════ */

import type { InviteState } from "./local";

export type ConnectState =
  /** This build has no push keys, or the account has no cloud: nothing to connect to. */
  | "unavailable"
  /** The browser can't receive push at all. */
  | "unsupported"
  /** iPhone or iPad in a browser tab: push needs the app on the Home Screen first. */
  | "install"
  /** Ready to ask. */
  | "ask"
  /** The browser was told no: only its own settings can change that. */
  | "denied"
  /** Allowed, but this device isn't registered (or its registration went missing): one tap repairs it. */
  | "repair"
  | "connected";

export interface ConnectInput {
  configured: boolean;
  cloud: boolean;
  supported: boolean;
  platform: string | null;
  standalone: boolean;
  permission: "unsupported" | "default" | "granted" | "denied";
  /** This browser has a push subscription; null while unknown. */
  subscribed: boolean | null;
  /** The server knows this device's subscription (Settings checks); undefined when not asked. */
  registered?: boolean;
}

export function connectState(i: ConnectInput): ConnectState {
  if (!i.configured || !i.cloud) return "unavailable";
  // iOS and iPadOS only offer Web Push to an app added to the Home Screen.
  if (i.platform === "ios" && !i.standalone) return "install";
  if (!i.supported || i.permission === "unsupported") return "unsupported";
  if (i.permission === "denied") return "denied";
  if (i.permission === "default") return "ask";
  if (i.subscribed === false || i.registered === false) return "repair";
  return "connected";
}

/** Days before asking again after each "Maybe later". */
export const LATER_DAYS = [3, 7, 14, 30] as const;
/** The first invitation waits until the app has been open this long in a visit. */
export const INVITE_AFTER_MS = 45_000;

export function laterUntil(invite: InviteState, now: number): InviteState {
  const days = LATER_DAYS[Math.min(invite.later, LATER_DAYS.length - 1)];
  return { shownAt: invite.shownAt ?? now, later: invite.later + 1, until: now + days * 86_400_000 };
}

export interface InviteInput {
  state: ConnectState;
  /** "Don't ask again", synced. */
  declined: boolean;
  invite: InviteState;
  now: number;
  /** How long the app has been open in this visit. */
  openFor: number;
  /** The account has records on at least two different days: it is being used, not tried. */
  engaged: boolean;
  /** Device notifications are already wanted (notify.deliver), so this device should join. */
  wanted: boolean;
}

/** Whether to invite now. The host decides the moment (nothing open, nothing being typed). */
export function inviteDue(i: InviteInput): boolean {
  if (i.declined) return false;
  if (i.state !== "ask" && i.state !== "install") return false;
  if (i.invite.until !== null && i.now < i.invite.until) return false;
  // Shown once this week already, and not answered (closed some other way): not again yet.
  if (i.invite.shownAt !== null && i.invite.later === 0 && i.now - i.invite.shownAt < 3 * 86_400_000) return false;
  if (i.openFor < INVITE_AFTER_MS) return false;
  return i.engaged || i.wanted;
}

/** The records that say the app is being used for real. What a new account starts with (its template habits and books) doesn't count. */
export interface UsefulRecords {
  journal: readonly unknown[];
  revisions: readonly unknown[];
  mistakes: readonly unknown[];
  mocks: readonly unknown[];
  goals: readonly unknown[];
  currentAffairs: readonly unknown[];
  reflections: readonly unknown[];
  plans: readonly { items?: readonly unknown[] }[];
  habits: readonly { log: Record<string, unknown> }[];
}

/** At least one thing the student made: a day logged, a revision, a goal, a planned activity, a habit ticked… */
export function hasUsefulRecord(d: UsefulRecords): boolean {
  return (
    d.journal.length > 0 ||
    d.revisions.length > 0 ||
    d.mistakes.length > 0 ||
    d.mocks.length > 0 ||
    d.goals.length > 0 ||
    d.currentAffairs.length > 0 ||
    d.reflections.length > 0 ||
    d.plans.some((p) => (p.items?.length ?? 0) > 0) ||
    d.habits.some((h) => Object.keys(h.log).length > 0)
  );
}

export interface CardInput {
  state: ConnectState;
  /** Notifications are on (notify.enabled). */
  enabled: boolean;
  /** "Don't show again" (or the invitation's "Don't ask again"), synced. */
  declined: boolean;
  /** The invitation's own record on this device: "Not now" here waits as "Maybe later" does there. */
  invite: InviteState;
  now: number;
  useful: boolean;
  /** Device notifications are wanted (notify.deliver). */
  deliver: boolean;
  /** This device was disconnected here on purpose (Settings). */
  disconnected: boolean;
}

/**
 * The dashboard's card: for a device that isn't connected, once the
 * account has something worth being reminded of. It never asks the
 * browser anything itself; only its button does, when tapped.
 */
export function connectCardDue(i: CardInput): boolean {
  if (!i.enabled || i.declined || !i.useful) return false;
  if (i.invite.until !== null && i.now < i.invite.until) return false;
  if (i.state === "ask" || i.state === "install") return true;
  // Allowed but not registered: worth a word only if device notifications are wanted, and nobody disconnected it on purpose.
  return i.state === "repair" && i.deliver && !i.disconnected;
}

export interface Guide {
  title: string;
  steps: string[];
  note?: string;
}

/** How to add DoOrDie to the Home Screen on an iPhone or iPad. */
export const IOS_INSTALL_GUIDE: Guide = {
  title: "Add DoOrDie to your Home Screen",
  steps: [
    "Tap the Share button in Safari's toolbar (the square with an arrow).",
    "Choose \u201cAdd to Home Screen\u201d, then \u201cAdd\u201d.",
    "Open DoOrDie from your Home Screen and turn on notifications there.",
  ],
  note: "Apple allows notifications for web apps only once they're on the Home Screen (iOS 16.4 or later).",
};

/** What to do once the browser has been told no, by platform. */
export function deniedGuide(platform: string | null, standalone: boolean): Guide {
  if (platform === "ios") {
    return {
      title: "Allow notifications in Settings",
      steps: ["Open the Settings app, then Notifications.", "Find DoOrDie in the list and turn on Allow Notifications.", "Come back here and reconnect this device."],
    };
  }
  if (platform === "android") {
    return standalone
      ? {
          title: "Allow notifications for the app",
          steps: ["Press and hold the DoOrDie icon, then tap App info.", "Open Notifications and turn them on.", "Come back here and reconnect this device."],
        }
      : {
          title: "Allow notifications for this site",
          steps: ["Tap the icon beside the address bar, then Permissions (or Site settings).", "Set Notifications to Allow.", "Reload the page and reconnect this device."],
        };
  }
  if (platform === "macos") {
    return {
      title: "Allow notifications",
      steps: [
        "Click the icon beside the address bar (in Safari: Settings → Websites → Notifications).",
        "Set Notifications for this site to Allow.",
        "Check System Settings → Notifications too: your browser must be allowed to show them.",
      ],
    };
  }
  if (platform === "windows") {
    return {
      title: "Allow notifications",
      steps: [
        "Click the icon beside the address bar, then Site permissions.",
        "Set Notifications to Allow.",
        "Check Windows Settings → System → Notifications too: your browser must be on.",
      ],
    };
  }
  return {
    title: "Allow notifications for this site",
    steps: ["Open this site's settings from the icon beside the address bar.", "Set Notifications to Allow.", "Reload the page and reconnect this device."],
  };
}

/** Why a notification may not appear even with everything connected, for "No, I didn't". */
export function notArrivedChecks(platform: string | null): string[] {
  const common = ["Do Not Disturb or a Focus mode may be on: notifications wait until it ends."];
  if (platform === "ios") return [...common, "In Settings → Notifications → DoOrDie, check Lock Screen and Banners are on.", "Open DoOrDie from the Home Screen icon, not from Safari."];
  if (platform === "android") return [...common, "Battery saving can hold notifications back: set DoOrDie (or your browser) to Unrestricted.", "In the app's notification settings, check the categories are on."];
  if (platform === "macos") return [...common, "In System Settings → Notifications, check your browser is allowed and its style isn't None."];
  if (platform === "windows") return [...common, "In Settings → System → Notifications, check your browser is on."];
  return common;
}

/** A short name for a device, from what it reported. Never its address. */
export function platformLabel(platform: string | null, installed: boolean | null): string {
  const name =
    platform === "android" ? "Android" : platform === "ios" ? "iPhone or iPad" : platform === "macos" ? "Mac" : platform === "windows" ? "Windows" : platform === "linux" ? "Linux" : "Browser";
  return installed ? `${name} · installed app` : name;
}
