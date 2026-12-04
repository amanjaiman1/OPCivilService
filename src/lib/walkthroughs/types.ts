import type { ISODate } from "../types";

/* ════════════════════════════════════════════════════════════════
   INTERACTIVE WALKTHROUGHS — the shapes
   A walkthrough is a short, animated demonstration of one entry form:
   the form filling itself in, a simulated save, and the records that
   saving really changes elsewhere. Everything a walkthrough shows runs
   on synthetic data in a sandbox (components/walkthrough/player); none
   of it can reach the account's records.

   These types are shared by the pure parts (registry, progress,
   fixtures, outcomes) and the lazily loaded player.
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

/* ── progress, stored per account in profile.walkthroughs ─────── */

/**
 * One walkthrough's progress for one account. Written only when the state
 * changes (started, postponed, completed), never while it plays.
 *
 * - `started`: opened and shown, not finished and not put off.
 * - `postponed`: the person chose "Learn later". It never opens by itself
 *   again; the How to fill button keeps a dot until it is watched.
 * - `completed`: the last step was reached. Replays never undo it.
 */
export interface WalkthroughRecord {
  status: "started" | "postponed" | "completed";
  /** The walkthrough version this applies to. A newer version is offered again. */
  v: number;
  /** ISO timestamp of the change. */
  at: string;
  /** Where to resume a postponed walkthrough: the chapter index. */
  chapter?: number;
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

/** Values in the sandbox: one flat map per walkthrough, keyed by field id. */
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

/** A marker beside the caption that says what kind of field it is. */
export type FieldTag = "Required" | "Optional" | "Automatic" | "Your choice" | "Simulated";

export interface FormScene {
  kind: "form";
  title: string;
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
  /** Seconds to read before moving on, or "manual" to wait for Next (none of the walkthroughs do). */
  hold?: number | "manual";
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
  title: string;
  text: string;
  /** What was learned, three short lines at most. */
  recap: string[];
}

export type Scene = FormScene | EcosystemScene | FinaleScene;

export interface Chapter {
  id: string;
  label: string;
  scenes: Scene[];
}

/**
 * A control the walkthrough shows, tied to the real form: the real form's
 * visible label for it and the file that renders it. A contract test reads
 * the file and fails if the label is gone, so a walkthrough can't quietly
 * drift from the form it teaches.
 */
export interface FieldContract {
  label: string;
  source: string;
}

/** Preferences of the person watching, so the example reads like their app. */
export interface DemoPrefs {
  today: ISODate;
  timeFormat: "12h" | "24h";
  weekStart: number;
}
