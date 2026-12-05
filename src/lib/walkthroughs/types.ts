import type { ISODate } from "../types";

/* ════════════════════════════════════════════════════════════════
   PROJECT LUMEN — the shapes
   A lesson teaches one feature three ways: Show me (a short animated
   demonstration), Let me try (the student does it, on made-up records)
   and Guide me (a light coach on the real page). Everything a lesson
   shows or lets the student change runs on synthetic data in a sandbox
   (components/walkthrough/player); none of it can reach the account's
   records.

   These types are shared by the pure parts (registry, progress,
   fixtures, outcomes, lessons) and the lazily loaded player. The ids
   and the progress record keep the shape the interactive walkthroughs
   had, so every account's progress carries over unchanged.
   ════════════════════════════════════════════════════════════════ */

export type WalkthroughId =
  | "home"
  | "daily-capture"
  | "focus"
  | "echo"
  | "journal"
  | "goals"
  | "habits"
  | "roadmap"
  | "subjects"
  | "revision"
  | "life"
  | "sleep"
  | "mocks"
  | "current-affairs"
  | "library"
  | "mistakes"
  | "diary"
  | "performance-review"
  | "coach"
  | "knowledge-graph"
  | "feedback"
  | "product-review";

/** The three ways a lesson can be taken. */
export type LearningMode = "show" | "try" | "guide";

/* ── progress, stored per account in profile.walkthroughs ─────── */

/**
 * One lesson's progress for one account. Written only when the state
 * changes (started, postponed, completed), never while it plays.
 *
 * - `started`: a way to learn was chosen, not finished and not put off.
 * - `postponed`: the person chose "Maybe later", or closed a lesson part
 *   way. It never opens by itself again; the Show me how button keeps a
 *   dot until it is finished, and the lesson resumes at `chapter`.
 * - `completed`: the demonstration reached its end, the practice was
 *   finished, or the guide was followed. Replays never undo it.
 */
export interface WalkthroughRecord {
  status: "started" | "postponed" | "completed";
  /** The lesson version this applies to. A newer version is offered again. */
  v: number;
  /** ISO timestamp of the change. */
  at: string;
  /** Where to resume a postponed demonstration: the chapter index. */
  chapter?: number;
  /** How it was completed. Absent on records written before Project LUMEN. */
  via?: LearningMode;
}

export type WalkthroughRecords = Partial<Record<WalkthroughId, WalkthroughRecord>>;

/** What a person sees: the record read against the current version. */
export type WalkthroughStatus = "new" | "started" | "postponed" | "completed" | "updated";

/* ── connected modules ───────────────────────────────────────── */

/**
 * How a saved entry reaches another module. Every one of these is checked
 * against the code it describes (tests/walkthroughs.test.ts):
 *
 * - automatic:   the save itself updates the other module;
 * - conditional: it does, but only when a stated condition holds;
 * - explicit:    the person links or ticks it deliberately in the form;
 * - derived:     the other module calculates from the record; nothing is copied;
 * - manual:      nothing happens until the person acts there.
 */
export type ConnectionKind = "automatic" | "conditional" | "explicit" | "derived" | "manual";

export interface Connection {
  /** The module as the navigation names it. */
  module: string;
  /** Icon key, resolved by the player (components/walkthrough/player/icons.ts). */
  icon: string;
  kind: ConnectionKind;
  /** What it showed before the save, when that helps: "Untouched". */
  before?: string;
  /** What it shows after: "Learning · confidence 40". */
  after: string;
  /** One sentence on what happens. */
  detail: string;
  /** For a conditional connection: when it applies. */
  condition?: string;
}

/* ── the demonstration ───────────────────────────────────────── */

/** Values in the sandbox: one flat map per lesson, keyed by field id. */
export type DemoValue =
  | string
  | number
  | boolean
  | null
  | readonly string[]
  | ReadonlyArray<Readonly<Record<string, unknown>>>
  | Readonly<Record<string, unknown>>;
export type DemoValues = Readonly<Record<string, DemoValue>>;
export type DemoPatch = Record<string, DemoValue>;

/**
 * One thing the virtual pointer does. `at` is the `data-demo` id of the
 * control in the replica; the value it changes is `field` (default `at`).
 */
export type DemoAction =
  | { do: "point"; at: string; say?: string }
  | { do: "type"; at: string; text: string; field?: string; say?: string }
  | { do: "pick"; at: string; value: string; field?: string; say?: string }
  | { do: "tap"; at: string; patch?: DemoPatch; say?: string }
  | { do: "set"; patch: DemoPatch }
  | { do: "wait"; ms: number }
  | { do: "save"; at: string; result?: DemoPatch; say?: string };

/** A marker beside the explanation that says what kind of field it is. */
export type FieldTag = "Required" | "Optional" | "Automatic" | "Your choice" | "Simulated";

export interface FormScene {
  kind: "form";
  /** One short headline. */
  title: string;
  /** One concise supporting sentence. */
  text: string;
  tags?: FieldTag[];
  /** Applied the moment the scene starts, before its actions (a view change, say). */
  set?: DemoPatch;
  actions: DemoAction[];
  /**
   * "focus" brings each control the scene touches to the middle of the stage;
   * "fit" (or none) leaves the form where it is, scrolling only to bring a
   * touched control into view.
   */
  camera?: "fit" | "focus";
  /** Seconds to read once its actions have played, before it moves on. */
  hold?: number;
  /** Wait for Continue once it has played: an important moment. */
  pause?: boolean;
}

/** A graphical composition (components/walkthrough/player/stage-*.tsx) that explains an idea. */
export interface VisualScene {
  kind: "visual";
  title: string;
  text: string;
  visual: Visual;
  /** Moves on by itself after its choreography instead of waiting (it waits by default). */
  flow?: boolean;
  /** How long its choreography takes at 1×, in seconds (for the honest duration). */
  seconds: number;
}

export interface EcosystemScene {
  kind: "ecosystem";
  title: string;
  text: string;
  source: { title: string; lines: string[]; icon: string };
  links: Connection[];
}

export interface FinaleScene {
  kind: "finale";
  /** One reassuring headline: "You're ready to record your day." */
  title: string;
  /** What was learned, in one sentence. */
  text: string;
  /** What was learned, three short lines at most. */
  recap: string[];
  /** A short signature line ("Tell. Review. Done."). */
  signature?: string;
}

export type Scene = FormScene | VisualScene | EcosystemScene | FinaleScene;

export interface Chapter {
  id: string;
  label: string;
  scenes: Scene[];
}

/* ── the graphical compositions ──────────────────────────────── */

export interface StructureSlot {
  /** What the slot is: "What", "How much", "When", "Progress". */
  key: string;
  /** What fills it: "40 hours". */
  value: string;
  /** The words of the sentence it came from, when they appear in it. */
  from?: string;
}

export interface PathStep {
  label: string;
  detail?: string;
  kind: "activity" | "milestone" | "objective";
  done?: boolean;
}

export interface MarkDay {
  /** A short weekday or date label. */
  label: string;
  mark: "kept" | "partly" | "missed" | "rest" | "paused" | "today" | "future";
}

export interface ChoiceCard {
  title: string;
  line: string;
  /** The technical name, shown quietly: "Pomodoro". */
  tech?: string;
  /** A detail line: "25 min focus · 5 min breaks". */
  meta?: string;
  icon: string;
}

export type Visual =
  /** A sentence whose words resolve into structured fields (Goals, Habits, Echo). */
  | { type: "structure"; sentence: string; slots: StructureSlot[]; result: string; icon: string }
  /** Many small tasks, or scattered attention, resolving into one thing (Echo, Focus, Daily Capture). */
  | { type: "resolve"; variant: "tasks" | "attention"; items: string[]; center: string; caption: string }
  /** Options side by side, one of them chosen (Focus modes, two ways to record). */
  | { type: "choose"; cards: ChoiceCard[]; chosen: number }
  /** An ambition becoming a path of steps (Roadmap). */
  | { type: "direction"; ambition: string; horizon: string; steps: PathStep[] }
  /** A focus session on its ring, and what it becomes (Focus Mode). */
  | { type: "orbit"; minutes: number; subject: string; phase: "focus" | "break"; breakMinutes?: number; credit?: { before: string; after: string; added: string } }
  /** A topic travelling through its revision schedule (Revision, Mistake Tracker). */
  | { type: "memory"; topic: string; ladder: number[]; at: number; recalled: { days: number; label: string }; forgot: { days: number; label: string }; note?: string }
  /** A score turned into what it means (Mock Analytics). */
  | { type: "insight"; attempted: number; correct: number; wrong: number; plus: number; minus: number; score: number; max: number; accuracy: number; lesson: string }
  /** Days forming a rhythm (My Habits). */
  | { type: "rhythm"; habit: string; days: MarkDay[]; streak: string }
  /** A night from bedtime to waking (Sleep). */
  | { type: "night"; bedtime: string; wake: string; inBed: string; asleep?: string }
  /** A week of readings where a missing day stays missing (My Health). */
  | { type: "trend"; label: string; unit: string; values: (number | null)[]; days: string[]; average: string }
  /** Topics linked into a web (Knowledge Graph). */
  | { type: "web"; center: string; links: { label: string; subject: string; fresh?: boolean }[] }
  /** Echo reading a sentence: the words, typed or spoken (Echo). */
  | { type: "echo-tell"; sentence: string; voice: boolean }
  /** Echo asking one question (Echo). */
  | { type: "echo-ask"; question: string; said: string; options: string[]; chosen: number }
  /** Echo's review: every change, before anything is saved (Echo). */
  | { type: "echo-review"; changes: { field: string; record: string; before?: string; after: string; badge: string }[]; footer: string };

/**
 * A control the lesson shows, tied to the real form: the real form's
 * visible label for it and the file that renders it. A contract test reads
 * the file and fails if the label is gone, so a lesson can't quietly drift
 * from the form it teaches.
 */
export interface FieldContract {
  label: string;
  source: string;
}

/** Preferences and availability of the person learning, so the example reads like their app. */
export interface DemoPrefs {
  today: ISODate;
  timeFormat: "12h" | "24h";
  weekStart: number;
  /** Echo is offered to this account (the lessons that mention it adapt). */
  echo?: boolean;
  /** Echo's voice is offered too. */
  voice?: boolean;
}

/* ── Let me try ──────────────────────────────────────────────── */

/** How the student works the control a practice step is about. */
export type PracticeInput =
  | "text"
  | "textarea"
  | "number"
  | "select"
  | "segmented"
  | "toggle"
  | "checkbox"
  | "stepper"
  | "rating"
  | "time"
  | "chips"
  | "study"
  | "press";

export interface PracticeStep {
  id: string;
  /** The control in the replica: its `data-demo` id. */
  at: string;
  input: PracticeInput;
  /** One short instruction: "What would you like to achieve?" */
  title: string;
  /** One sentence on how: "Write it the way you'd say it." */
  text: string;
  /** The student may move on without it. */
  optional?: boolean;
  /** A value the student can use with one tap. */
  example?: { label: string; value: DemoValue };
  /** For "chips": the chips the student can add (or tick, with `tick`). */
  choices?: string[];
  /** For "chips": tapping ticks a chip ("✓") instead of adding it. */
  tick?: boolean;
  /** For "number" and "stepper": the bounds. */
  min?: number;
  max?: number;
  /** Applied as the step begins: a view change, say. */
  set?: DemoPatch;
  /** Null when the step is done; otherwise a gentle sentence on what to change. */
  check?: (values: DemoValues) => string | null;
  /** Derived values the real app works out once the step is done. */
  effect?: (values: DemoValues) => DemoPatch;
}

export interface PracticeResult {
  /** "You've created your first practice goal." */
  title: string;
  text: string;
  /** What changed, worked out by the real rules on the example records. */
  links: Connection[];
  /** A composition drawn from what the student entered, for the completion. */
  visual?: Visual;
}

export interface Practice {
  /** "Your turn: create a goal." */
  title: string;
  text: string;
  /**
   * Echo and Focus Mode have practices of their own, on their real engines
   * (player/echo-practice.tsx, player/focus-practice.tsx), instead of steps
   * on a replica.
   */
  custom?: "echo" | "focus";
  /** The replica's starting values for the practice. */
  initial: DemoValues;
  steps: PracticeStep[];
  /** What the finished practice changed. */
  result: (values: DemoValues) => PracticeResult;
}

/* ── Guide me ────────────────────────────────────────────────── */

export interface GuideStep {
  /** A selector for the real control; alternatives separated by commas, the first visible wins. */
  target: string;
  title: string;
  text: string;
  /** Moves on once the person presses the control themselves. */
  advanceOnPress?: boolean;
}
