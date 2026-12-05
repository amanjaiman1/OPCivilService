/* ════════════════════════════════════════════════════════════════
   SIGNAL CORE — the student's notification settings, read whole
   The settings live where they always have, in the synced `notify`
   object (lib/notifications.ts), so they follow the account to every
   device and the server reads the same values. This turns them into
   the decisions SIGNAL makes.

   An account saved before SIGNAL (no `version`) keeps exactly what it
   had: its daily digest if that was on, and never more interruptions
   than its old "most per day". Nothing here raises a limit someone set;
   SIGNAL's budgets apply only once they choose (or a new account starts
   with them). SIGNAL's choices are its own fields, so nothing chosen here
   changes what the earlier dispatcher does for an account it serves.
   ════════════════════════════════════════════════════════════════ */

import { withDefaults, type NotifySettings } from "../notifications";
import { PERSONALITIES, isPersonality, type Personality } from "./personality";

export interface SignalSettings {
  enabled: boolean;
  /** Device notifications (needs the device's permission and a connection). */
  deliver: boolean;
  /** Banners inside the open app. */
  inApp: boolean;
  /** What a notification is about, on the lock screen. */
  details: boolean;
  personality: Personality;
  /** The account uses SIGNAL's settings (rather than an older account's own). */
  current: boolean;
  /** One summary a day instead of the day's rhythm. */
  summary: boolean;
  summaryHour: number;
  quietFrom: number;
  quietTo: number;
  minGapMinutes: number;
  reminderHour: number;
  /** Interruptions a day at most, across every channel. */
  budget: number;
  mutedRules: NotifySettings["mutedRules"];
  mutedCategories: NotifySettings["mutedCategories"];
}

export function signalSettings(stored?: Partial<NotifySettings> | null): SignalSettings {
  const s = withDefaults(stored);
  const current = typeof s.version === "number" && s.version >= 1;
  const personality: Personality = isPersonality(s.personality) ? s.personality : s.maxPerDay <= 2 ? "essential" : "smart";
  const cap = Number.isFinite(s.maxPerDay) && s.maxPerDay > 0 ? Math.floor(s.maxPerDay) : PERSONALITIES[personality].budget;
  return {
    enabled: s.enabled !== false,
    deliver: s.deliver === true,
    inApp: s.inApp !== false,
    details: s.details === true,
    personality,
    current,
    // SIGNAL's own choice once made; until then, the earlier digest.
    summary: current ? s.summary === true : s.digest === true,
    summaryHour: clampHour(s.digestHour, 7),
    quietFrom: clampHour(s.quietFrom, 22),
    quietTo: clampHour(s.quietTo, 7),
    minGapMinutes: Number.isFinite(s.minGapMinutes) ? Math.max(0, Math.min(600, s.minGapMinutes)) : 45,
    reminderHour: clampHour(s.reminderHour, 18),
    budget: current ? PERSONALITIES[personality].budget : Math.max(1, Math.min(PERSONALITIES[personality].budget, cap)),
    mutedRules: Array.isArray(s.mutedRules) ? s.mutedRules : [],
    mutedCategories: Array.isArray(s.mutedCategories) ? s.mutedCategories : [],
  };
}

function clampHour(v: unknown, fallback: number): number {
  return typeof v === "number" && Number.isInteger(v) && v >= 0 && v <= 23 ? v : fallback;
}

/**
 * What choosing a personality writes: SIGNAL's own fields, and the day's
 * rhythm instead of a single summary. The earlier "most per day" follows
 * the choice, so the two settings never disagree; the earlier digest is
 * left as it was.
 */
export function choosePersonality(personality: Personality): Partial<NotifySettings> {
  return { personality, maxPerDay: PERSONALITIES[personality].budget, summary: false, version: 1 };
}

/** The settings a new account starts with (the store's initial state; never merged into an older account's). */
export const NEW_ACCOUNT_SIGNAL: Partial<NotifySettings> = {
  personality: "smart",
  summary: false,
  inApp: true,
  details: false,
  version: 1,
};
