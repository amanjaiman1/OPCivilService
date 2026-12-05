/* ════════════════════════════════════════════════════════════════
   SIGNAL CORE — personalities and the day's rhythm
   How much DoOrDie may interrupt in a day, and when.

   A personality is a budget, not a quota: the day is split into a few
   windows, and each window may carry at most one interruption, only if
   something in it is genuinely due. With nothing pending, nothing is
   sent. Ignoring reminders never earns more of them.

     Essential       2 windows   deadlines, reminders you set, what is urgent
     Smart           5 windows   the recommended default
     Accountability  7 windows   chosen explicitly; may follow up once

   Windows are local wall-clock times in the account's time zone. Quiet
   hours close any window they cover.
   ════════════════════════════════════════════════════════════════ */

import type { RuleId } from "../notifications";

export type Personality = "essential" | "smart" | "accountability";
export const PERSONALITY_IDS: readonly Personality[] = ["essential", "smart", "accountability"];

export type WindowId = "morning" | "late-morning" | "midday" | "afternoon" | "evening" | "late-evening" | "night";

/** What part of the day a rule's subject belongs to. A window serves one or more phases. */
export type Phase = "morning" | "daytime" | "evening" | "night";

export interface RhythmWindow {
  id: WindowId;
  /** Minutes after local midnight. */
  start: number;
  label: string;
  phases: readonly Phase[];
}

export interface PersonalityDef {
  id: Personality;
  label: string;
  summary: string;
  /** Interruptions in a day at most, counted across every channel. */
  budget: number;
  windows: readonly RhythmWindow[];
  /** Normal-priority reminders may interrupt. Essential keeps to what is urgent or asked for. */
  allowNormal: boolean;
  /** A high-priority reminder still open may come back once, in a later window. */
  followUps: boolean;
}

const at = (h: number, m = 0) => h * 60 + m;

export const PERSONALITIES: Record<Personality, PersonalityDef> = {
  essential: {
    id: "essential",
    label: "Essential",
    summary: "One or two a day at most: deadlines, reminders you set, and what can't wait.",
    budget: 2,
    allowNormal: false,
    followUps: false,
    windows: [
      { id: "morning", start: at(8), label: "Morning", phases: ["morning", "daytime"] },
      { id: "evening", start: at(19), label: "Evening", phases: ["evening", "night"] },
    ],
  },
  smart: {
    id: "smart",
    label: "Smart",
    summary: "Up to five well-timed reminders a day, only when something is genuinely due.",
    budget: 5,
    allowNormal: true,
    followUps: false,
    windows: [
      { id: "morning", start: at(7, 30), label: "Morning", phases: ["morning"] },
      { id: "late-morning", start: at(11), label: "Late morning", phases: ["daytime"] },
      { id: "afternoon", start: at(15), label: "Afternoon", phases: ["daytime"] },
      { id: "evening", start: at(18, 30), label: "Evening", phases: ["evening"] },
      { id: "night", start: at(21), label: "Night", phases: ["night", "evening"] },
    ],
  },
  accountability: {
    id: "accountability",
    label: "Accountability",
    summary: "Up to seven a day, with one follow-up for what is still open. Quiet hours still hold.",
    budget: 7,
    allowNormal: true,
    followUps: true,
    windows: [
      { id: "morning", start: at(7, 30), label: "Morning", phases: ["morning"] },
      { id: "late-morning", start: at(10, 30), label: "Late morning", phases: ["daytime"] },
      { id: "midday", start: at(13), label: "Midday", phases: ["daytime"] },
      { id: "afternoon", start: at(15, 30), label: "Afternoon", phases: ["daytime"] },
      { id: "evening", start: at(18), label: "Evening", phases: ["evening"] },
      { id: "late-evening", start: at(20), label: "Late evening", phases: ["evening"] },
      { id: "night", start: at(21, 15), label: "Night", phases: ["night", "evening"] },
    ],
  },
};

/**
 * The part of the day each rule belongs in. Revision and goals in the
 * morning and daytime, the day's record and habits in the evening, bedtime
 * at night. Rules not listed never interrupt (they are low priority, or
 * shown in the app only).
 */
export const RULE_PHASES: Partial<Record<RuleId, readonly Phase[]>> = {
  "revision-overdue": ["morning", "daytime"],
  "revision-due-today": ["morning", "daytime"],
  "mistakes-due": ["daytime"],
  "goal-deadline": ["morning", "daytime"],
  "goal-at-risk": ["daytime"],
  "goal-ready": ["morning", "daytime", "evening"],
  "roadmap-due-today": ["morning", "daytime"],
  "roadmap-overdue": ["daytime"],
  "roadmap-milestone": ["morning", "daytime"],
  "review-unwritten": ["morning", "daytime"],
  "mock-drought": ["daytime"],
  "exam-countdown": ["morning"],
  "first-study-entry": ["evening"],
  "journal-unlogged": ["evening"],
  "journal-streak-risk": ["evening", "night"],
  "habits-pending": ["evening", "night"],
  "sleep-debt": ["evening"],
  "bedtime-reminder": ["night"],
};

/** The window `minutes` falls in, for this personality. Before the first window of the day there is none. */
export function windowAt(minutes: number, personality: Personality): RhythmWindow | null {
  const windows = PERSONALITIES[personality].windows;
  let current: RhythmWindow | null = null;
  for (const w of windows) if (minutes >= w.start) current = w;
  return current;
}

/** Whether a rule's notice belongs in this window. */
export function fitsWindow(ruleId: RuleId, window: RhythmWindow): boolean {
  const phases = RULE_PHASES[ruleId];
  return Boolean(phases && phases.some((p) => window.phases.includes(p)));
}

export function isPersonality(v: unknown): v is Personality {
  return typeof v === "string" && (PERSONALITY_IDS as readonly string[]).includes(v);
}

/** "07:30". */
export const clockOf = (minutes: number) => `${String(Math.floor(minutes / 60) % 24).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
