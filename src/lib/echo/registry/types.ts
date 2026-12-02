import type { SNAPSHOT_KEYS } from "@/lib/store";

/* ════════════════════════════════════════════════════════════════
   THE UNIVERSAL FIELD REGISTRY — its vocabulary
   ════════════════════════════════════════════════════════════════ */

/** The modules a field belongs to, as the app names them. */
export type ModuleId =
  | "journal"
  | "subjects"
  | "revision"
  | "roadmap"
  | "goals"
  | "habits"
  | "life"
  | "mocks"
  | "mistakes"
  | "currentAffairs"
  | "library"
  | "diary"
  | "reviews"
  | "knowledgeGraph"
  | "profile"
  | "coach"
  | "files"
  | "settings"
  | "retired";

/** A key of the synced snapshot (`SNAPSHOT_KEYS` in lib/store.ts). */
export type SnapshotKey = (typeof SNAPSHOT_KEYS)[number];

/**
 * How a value comes to be:
 * - direct: the person writes it, through a trusted store action.
 * - derived: the app calculates it from other records; never written by Echo.
 * - reference: an id pointing at another record, written with its owner.
 * - context: read to interpret what was said (preferences), not a destination.
 * - identity: a record's id or key.
 * - legacy: kept so older records load; nothing writes it any more.
 * - system: written by the app on the person's behalf (timestamps, bookkeeping).
 */
export type Writability = "direct" | "derived" | "reference" | "context" | "identity" | "legacy" | "system";

/**
 * - standard: study and planning records.
 * - health: Life Dashboard readings; read only when the request may.
 * - sensitive: free writing about the day or a period.
 * - private: the Personal Diary. Never read into Echo's context.
 */
export type Privacy = "standard" | "health" | "sensitive" | "private";

export type FieldValueType =
  | "duration"
  | "number"
  | "integer"
  | "rating"
  | "text"
  | "text-list"
  | "date"
  | "clock"
  | "enum"
  | "boolean"
  | "reference"
  | "reference-list"
  | "record-list"
  | "map";

/** Echo's canonical units. Storage units can differ (study is stored in hours). */
export type CanonicalUnit = "minute" | "km" | "liter" | "page" | "kg" | "rating" | "clock" | "count";

/** What a person can say a value in. */
export type InputFormat =
  | "number"
  | "number-words-en"
  | "number-words-hi"
  | "fraction-words"
  | "duration-phrase"
  | "clock-time"
  | "relative-date"
  | "named-date"
  | "entity-name"
  | "free-text"
  | "enum-word";

/** What can be done to a field through the app's own paths. */
export type FieldOperation = "set" | "add" | "append" | "mark" | "correct" | "link" | "create" | "remove";

/** Which of those Echo can interpret in this phase. */
export type EchoOperation = "add" | "set" | "unspecified" | "append" | "mark" | "correct";

/**
 * - day: a calendar date, no later than today (journal, life).
 * - night: the night ending on the date (sleep is kept on the day you woke).
 * - week: inside a weekly plan's dates.
 * - instant: a timestamp the app stamps.
 * - none: not dated.
 */
export type DateSemantics = "day" | "night" | "week" | "plan-period" | "instant" | "any-date" | "none";

/** How the existing record is found. */
export type LookupStrategy =
  | "journal-by-date"
  | "life-by-date"
  | "subject-by-id"
  | "topic-by-id"
  | "revision-by-topic"
  | "plan-item-in-week"
  | "plan-by-id"
  | "goal-by-id"
  | "habit-by-id"
  | "book-by-id"
  | "record-by-id"
  | "profile"
  | "none";

export type EntityRequirement =
  | { kind: "subject" | "topic" | "book" | "goal" | "milestone" | "habit" | "plan_item" | "revision_item"; required: boolean }
  | null;

/** How a concurrent change is noticed. */
export type ConflictStrategy =
  | "record-fingerprint"
  | "weekly-target-intent"
  | "append-dedupe"
  | "toggle-state"
  | "not-applicable";

/** What keeps the same change from applying twice. */
export type IdempotencyRule =
  | "absolute-value"
  | "fingerprint-and-ledger"
  | "dedupe-per-day"
  | "state-check"
  | "ledger-and-deterministic-id"
  | "not-applicable";

/** What a write sets in motion that the app works out by itself. */
export type DownstreamCode =
  | "syllabus_credit"
  | "revision_scheduled"
  | "revision_advanced"
  | "habit_evidence"
  | "goal_measure"
  | "performance_review_figures"
  | "coach_evidence"
  | "journal_sleep_mirrored"
  | "sleep_hours_derived"
  | "accomplished_day"
  | "weekly_target_journal_link"
  | "book_status"
  | "goal_current_figure";

export interface TrustedWriterRef {
  /** The store action, or the shared applier that calls it. */
  action: string;
  file: string;
  /** The checks it runs before the action, when they live elsewhere. */
  validatedBy?: string;
}

export interface FieldConstraints {
  min?: number;
  max?: number;
  /** The smallest step the app stores (two decimals, whole numbers...). */
  decimals?: number;
  integer?: boolean;
  enumValues?: readonly string[];
  maxLength?: number;
  /** Rules that span records, by name. */
  rules?: string[];
}

export interface EchoSupport {
  /** Echo can turn speech or text into a proposal for this field. */
  interpretation: boolean;
  /** The allowlisted action that would write it, with a synthetic test adapter. */
  adapter: string | null;
  /** Always false in Phase 01. */
  production: false;
  operations: EchoOperation[];
  /** Why it isn't supported, when it isn't. */
  unsupportedReason?: string;
}

export interface FieldDefinition {
  id: string;
  name: string;
  module: ModuleId;
  storage: { collection: SnapshotKey; path: string; storageUnit?: string };
  type: FieldValueType;
  inputFormats: InputFormat[];
  units: { canonical: CanonicalUnit; accepted: string[] } | null;
  required: boolean;
  operations: FieldOperation[];
  constraints: FieldConstraints;
  dateSemantics: DateSemantics;
  lookup: LookupStrategy;
  entity: EntityRequirement;
  related: string[];
  writability: Writability;
  privacy: Privacy;
  writer: TrustedWriterRef | null;
  downstream: DownstreamCode[];
  conflict: ConflictStrategy;
  idempotency: IdempotencyRule;
  echo: EchoSupport;
}
