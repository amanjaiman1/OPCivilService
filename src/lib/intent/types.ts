import type { GoalCategory, GoalMetric, HabitCategory, HabitMetric, HabitSchedule, HabitSource, ISODate } from "../types";

/* ════════════════════════════════════════════════════════════════
   PROJECT INTENT — the shared vocabulary of the INTENT Engine
   The engine reads what a student wants to do ("Study 40 hours this
   week") and suggests the existing configuration that tracks it. It
   never measures anything itself: the Goals Engine (lib/goals.ts) and
   the Habit Engine (lib/habit-engine.ts) still compute every number.

   Everything here is a plain value, so a result can be tested, shown,
   compared and thrown away without touching the store.
   ════════════════════════════════════════════════════════════════ */

export type IntentEntity = "goal" | "habit";

/**
 * What the student is doing, before anything is decided about how it is
 * tracked. One activity can map to a goal metric, a habit metric, both or
 * neither (reading the newspaper is an activity with no record behind it).
 */
export type ActivityId =
  | "study"
  | "deepWork"
  | "topics"
  | "revision"
  | "mocks"
  | "mockScore"
  | "books"
  | "pages"
  | "currentAffairs"
  | "newspaper"
  | "diary"
  | "mistakes"
  | "mastery"
  | "syllabus"
  | "sleep"
  | "bedtime"
  | "wake"
  | "exercise"
  | "walk"
  | "run"
  | "meditation"
  | "water"
  | "screen"
  | "plannedActivities"
  | "answerWriting"
  | "oneOff"
  | "custom";

/**
 * How sure the engine is, in words rather than invented percentages.
 *  - `recognized`  a supported activity with what it needs
 *  - `clarify`     one short question decides between real readings
 *  - `custom`      nothing the app records; tracked by the student
 *  - `unsupported` a recognised activity that no record can prove, so it is
 *                  offered as a personal check-off or personal progress
 */
export type IntentState = "recognized" | "clarify" | "custom" | "unsupported";

export type UnitKind = "hours" | "minutes" | "km" | "litres" | "percent" | "count";

export interface Quantity {
  value: number;
  kind: UnitKind;
  /** For counted things, the noun in the plural as the student wrote it: "lectures". */
  noun?: string;
  /** The words it was read from: "6.5 hrs". */
  text: string;
}

/**
 * The time a goal is measured over, in the student's words. The one-time
 * choices end on a deadline; the repeating ones start again each period,
 * the way the Goals Engine has always measured a horizon.
 */
export type PeriodChoice =
  | "today"
  | "thisWeek"
  | "thisMonth"
  | "thisQuarter"
  | "everyDay"
  | "everyWeek"
  | "everyMonth"
  | "everyQuarter"
  | "byDate"
  | "none";

/**
 * How a goal's progress moves:
 *  - `auto`  read from records the student already keeps
 *  - `self`  a number the student updates
 *  - `steps` a checklist of steps (the existing milestones)
 *  - `done`  no number at all: marked complete when it's done
 */
export type GoalTracking = "auto" | "self" | "steps" | "done";

export interface ClarifyOption {
  id: string;
  label: string;
  hint?: string;
  /** Choosing it re-reads the intention with this decided. */
  answer: IntentAnswer;
}

export interface Clarification {
  /** Stable, so the form can remember the answer: "mock-aim", "subject". */
  id: string;
  question: string;
  options: ClarifyOption[];
}

/** What a clarification settles. Applied on top of the text, never instead of it. */
export interface IntentAnswer {
  activity?: ActivityId;
  /** A subject id, or null for "all my study hours". */
  subjectId?: string | null;
  /** Use this text instead (splitting a compound intention). */
  text?: string;
  /** Send the student to a different form: a one-time total is a goal, not a habit. */
  href?: string;
  /** Keep it personal: no automatic tracking. */
  personal?: boolean;
  /** For a habit with a total over a week: the week's total, every week. */
  weeklyTotal?: boolean;
  /** A habit named for one period ("this week") is meant to repeat. */
  repeat?: boolean;
  /** A goal for something done every day stays a goal, as asked. */
  keep?: boolean;
  /** One of two targets the student wrote ("6 to 8 hours"). */
  target?: number;
}

/** One thing the engine understood, for the "✓ Polity" strip under the input. */
export interface Understood {
  key: "activity" | "subject" | "amount" | "period" | "schedule" | "deadline" | "time";
  label: string;
}

export interface GoalSuggestion {
  metric: GoalMetric;
  tracking: GoalTracking;
  /** The unit a personal goal counts in, when it isn't the metric's own. */
  unit?: string;
}

export interface HabitSuggestion {
  source: HabitSource;
  metric: HabitMetric;
}

/** What a field's value came from. Explicit choices always win over the rest. */
export type ValueOrigin = "text" | "default";

export interface IntentResult {
  /** The intention as typed. */
  text: string;
  entity: IntentEntity;
  state: IntentState;
  activity: ActivityId;
  understood: Understood[];
  /** A tidy title in the student's own words. */
  title: string;
  category?: GoalCategory | HabitCategory;
  /** The amount to reach. */
  quantity?: Quantity;
  /** A clock target ("HH:MM", 24-hour) for bedtime and wake-up. */
  time?: string;
  subjectId?: string;
  /** Goals: the time period. */
  period?: PeriodChoice;
  /** Goals: an explicit end date, from "by 15 Dec" or "in 40 days". */
  deadline?: ISODate;
  /** Habits: when it's due. */
  schedule?: HabitSchedule;
  goal?: GoalSuggestion;
  habit?: HabitSuggestion;
  /** What still has to be chosen before it can be saved. */
  missing: ("target" | "period" | "schedule" | "subject" | "unit")[];
  /** Values the engine filled in itself, shown as suggestions to change. */
  defaults: ("target" | "period" | "schedule" | "time")[];
  clarify?: Clarification;
  /** One plain sentence, when something needs saying. */
  note?: string;
  /**
   * Finishing something big ("Complete Modern History"): offer to break it
   * into steps rather than demand them, so it can be saved as it is.
   */
  offerSteps?: boolean;
}

/** What the engine needs to know about the account, and nothing else. */
export interface IntentContext {
  entity: IntentEntity;
  today: ISODate;
  /** The student's own subjects, for matching names to ids. */
  subjects: { id: string; name: string }[];
  /** The profile's daily hour target, for sensible study defaults. */
  dailyHourTarget?: number;
  /** A clarification already answered for this text. */
  answer?: IntentAnswer;
}
