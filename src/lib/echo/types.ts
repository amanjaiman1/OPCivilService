import type { ISODate } from "@/lib/types";
import type { LifeNumberKey } from "@/lib/life-entry";
import type { WeeklyTargetIntent } from "@/lib/roadmap";
import type { CanonicalUnit, DownstreamCode, ModuleId } from "./registry/types";
import type { JournalRatingKey } from "./registry/fields";

/* ════════════════════════════════════════════════════════════════
   PROJECT ECHO — the shared vocabulary of the agents
   ════════════════════════════════════════════════════════════════ */

export type { CanonicalUnit, DownstreamCode, ModuleId } from "./registry/types";

/** [start, end) character offsets into the original text. */
export type Span = [number, number];

/* ── the request ───────────────────────────────────────────── */

/**
 * Who is asking. It comes from the signed-in session, never from what was
 * said: no instruction can name, select or switch an account. `generation`
 * changes whenever the session's account does, so a result computed for an
 * earlier session is recognised as stale and discarded.
 */
export interface AccountScope {
  accountId: string;
  generation: number;
}

export type InputSourceKind = "typed" | "local-speech" | "native-transcription";

/** One stretch of transcribed speech, from a future local recogniser. */
export interface InputSegment {
  text: string;
  startMs?: number;
  endMs?: number;
  /** BCP 47 tag the recogniser reported, e.g. "hi-Latn" or "en-IN". */
  language?: string;
  /** The recogniser's own score, 0-1. Recorded, never used to authorise anything. */
  confidence?: number;
}

export interface InputSource {
  kind: InputSourceKind;
  providerId: string;
  segments?: InputSegment[];
}

/** What this request may read and write beyond study records. */
export interface EchoPermissions {
  /** Life Dashboard readings (sleep, water, exercise, weight...). */
  health: boolean;
  /** Writing a new Personal Diary entry. Diary contents are never read. */
  diary: boolean;
}

/** The moment relative dates are measured from. */
export interface EchoReference {
  /** ISO timestamp of "now". */
  now: string;
  /** IANA zone the person's days are counted in. */
  timeZone: string;
  /** 0 (Sunday) to 6; Monday when absent, as the Roadmap. */
  weekStart?: number;
  timeFormat?: "12h" | "24h";
}

export interface EchoRequest {
  /** One per utterance or submission, from the input provider. A resubmission repeats it. */
  requestId: string;
  scope: AccountScope;
  text: string;
  source: InputSource;
  reference: EchoReference;
  permissions: EchoPermissions;
  /** Answers to clarifications on an earlier result for the same request. */
  clarifications?: Clarification[];
}

/* ── language ──────────────────────────────────────────────── */

export type TokenKind = "word" | "number" | "punct" | "symbol";

export interface Token {
  i: number;
  /** The text as written. */
  raw: string;
  /** Lower-case, digits normalised, Devanagari words mapped to their romanised form. */
  norm: string;
  start: number;
  end: number;
  kind: TokenKind;
}

export type QuantityKind = "duration" | "distance" | "volume" | "pages" | "page" | "count" | "rating" | "weight" | "clock";

export interface Quantity {
  kind: QuantityKind;
  /** In the canonical unit: minutes, km, litres, pages, a page number, a count, a 1-5 rating, kg, or minutes after midnight. */
  value: number;
  unit: CanonicalUnit;
  span: Span;
  tokens: [number, number];
  text: string;
  /** "another", "more", "additional", "aur": an amount on top of what's there. */
  incremental: boolean;
  /**
   * For a clock time: the reading as HH:MM and whether AM/PM was said.
   * `leadOnly`: only "at" or "by" made it a time ("at 7"); outside a clause
   * about sleep it is read as a plain number instead ("my goal is at 15").
   */
  clock?: { hours: number; minutes: number; meridiem: "am" | "pm" | null; leadOnly?: boolean };
  /** The unit as said, e.g. "ghante" or "ml". */
  sourceUnit?: string;
}

export type DateAmbiguity = "kal_tense" | "parso_tense" | "weekday_is_today" | "numeric_date_format";

export type DateResolution =
  | { kind: "date"; date: ISODate; evidence: string; span: Span; text: string }
  | { kind: "ambiguous"; candidates: ISODate[]; reason: DateAmbiguity; span: Span; text: string }
  | { kind: "unresolved"; reason: "past_week_reference" | "unparsed_date"; span: Span; text: string };

export type Tense = "past" | "present" | "future" | "unknown";

/** The kind of record a clause is about, from the words that start it. */
export type AnchorKind =
  | "study"
  | "revision"
  | "complete"
  | "run"
  | "walk"
  | "water"
  | "exercise"
  | "meditation"
  | "screen"
  | "weight"
  | "deepWork"
  | "sleep"
  | "wake"
  | "rating"
  | "habit"
  | "book"
  | "goal"
  | "milestone"
  | "diary"
  | "correction"
  | "destructive"
  | "mock"
  | "mistake"
  | "currentAffairs"
  | "link"
  | "read";

export interface ClauseAnchor {
  kind: AnchorKind;
  /** Index of its first token in the whole input. */
  token: number;
  length: number;
  text: string;
  /** A record's own name ("Read the newspaper"), not a word about one: its words still name the record. */
  named?: boolean;
  /**
   * The verb of another part of the same sentence, shared by this one:
   * "my weekly Polity objective" in "Completed Federalism and my weekly
   * Polity objective". Its token lies outside this clause.
   */
  inherited?: boolean;
}

export interface Clause {
  index: number;
  text: string;
  span: Span;
  tokens: Token[];
  /** The anchor that decides the clause's record: its first primary one. */
  anchor: ClauseAnchor | null;
  /** Every anchor in the clause, in order ("change … study time" has two). */
  anchors: ClauseAnchor[];
  quantities: Quantity[];
  /** Dates said in this clause. */
  dates: DateResolution[];
  /** The date that applies: said here, or carried from an earlier clause. */
  effectiveDate: DateResolution | null;
  dateInherited: boolean;
  tense: Tense;
  negated: boolean;
  question: boolean;
  /** Markers the intent agent reads: "another", "in total", "each"... */
  markers: string[];
  /** Words that look like instructions to software rather than a record. */
  security: SecurityFlag[];
}

export type SecurityFlag = "account_reference" | "embedded_instruction" | "markup" | "bulk_request";

export interface NormalizedInput {
  original: string;
  normalized: string;
  tokens: Token[];
  clauses: Clause[];
  /** Text no clause took, with why. */
  unresolved: UnresolvedSegment[];
}

export interface UnresolvedSegment {
  text: string;
  span: Span;
  reason: ReasonCode;
}

/* ── intents ───────────────────────────────────────────────── */

export type IntentKind =
  | "study.log"
  | "study.correct"
  | "topic.complete"
  | "revision.record"
  | "life.measure"
  | "sleep.record"
  | "journal.rating"
  | "roadmap.complete"
  | "goal.progress"
  | "goal.milestone"
  | "habit.check"
  | "book.progress"
  | "diary.write"
  | "unsupported"
  | "none";

/** How an amount relates to what is already recorded. */
export type IntentMode = "add" | "set" | "unspecified" | "mark" | "correct" | "append";

/** The operation the person asked for, in the brief's terms. */
export type IntentCategory =
  | "create"
  | "update"
  | "append"
  | "set"
  | "add"
  | "correct"
  | "link"
  | "mark_completed"
  | "record_revision"
  | "log_measurement";

export interface ClauseIntent {
  clauseIndex: number;
  kind: IntentKind;
  mode: IntentMode;
  category: IntentCategory;
  /** The Life Dashboard field, for `life.measure`. */
  lifeKey?: LifeNumberKey;
  /** The journal rating, for `journal.rating`. */
  ratingKey?: JournalRatingKey;
  /** Which words decided it. */
  evidence: string[];
  /** For `unsupported`: the module recognised and why it isn't handled. */
  unsupported?: { module: ModuleId | null; reason: ReasonCode };
}

/* ── entities ──────────────────────────────────────────────── */

export type EntityKind = "subject" | "topic" | "book" | "goal" | "milestone" | "habit" | "plan_item" | "revision_item";

/**
 * The strongest kind of evidence behind a match, best first. `context` is a
 * record named earlier in the same request, or the only one the day holds
 * ("another two hours" on a day with one subject).
 */
export type MatchTier = "exact" | "personal_alias" | "alias" | "context" | "token" | "fuzzy";

export interface EntityCandidate {
  kind: EntityKind;
  id: string;
  label: string;
  /** The subject a topic belongs to, the goal a milestone belongs to, the plan an item is in. */
  parentId?: string;
  tier: MatchTier;
  /**
   * A ranking score in [0, 1] from the documented evidence weights
   * (entities/resolve.ts). Not a calibrated probability.
   */
  score: number;
  evidence: string[];
}

export type EntityRole = "subject" | "topic" | "book" | "goal" | "milestone" | "habit" | "plan_item" | "from_subject" | "to_subject";

export interface EntityResolution {
  role: EntityRole;
  mention: string;
  span: Span;
  status: "resolved" | "ambiguous" | "unknown" | "needs_confirmation";
  selected: EntityCandidate | null;
  candidates: EntityCandidate[];
}

/* ── mapping ───────────────────────────────────────────────── */

export type ChangeTarget =
  | { kind: "journal.study"; subjectId: string | null }
  | { kind: "journal.correct"; fromSubjectId: string | null; toSubjectId: string | null }
  | { kind: "journal.topic"; subjectId: string | null; topicId: string | null; name: string | null }
  | { kind: "journal.revision"; subjectId: string | null; topicId: string | null; name: string | null; recalled: boolean }
  | { kind: "journal.rating"; key: JournalRatingKey }
  | { kind: "life.metric"; key: LifeNumberKey; exerciseType?: string }
  | { kind: "life.exerciseType"; exerciseType: string }
  | { kind: "life.sleep"; bedtime: string | null; wakeTime: string | null; hoursMinutes: number | null; quality: number | null }
  | { kind: "roadmap.item"; planId: string | null; itemId: string | null }
  | { kind: "goal.reading"; goalId: string | null }
  | { kind: "goal.milestone"; goalId: string | null; milestoneId: string | null }
  | { kind: "habit.checkin"; habitId: string | null }
  | { kind: "book.page"; bookId: string | null }
  | { kind: "diary.entry" };

/** One field-level change the Field Mapping Agent found in a clause. */
export interface MappedChange {
  /** Stable within a request: `c<clause>.<n>`. Clarifications refer to it. */
  key: string;
  clauseIndex: number;
  source: { text: string; span: Span };
  intent: IntentKind;
  mode: IntentMode;
  category: IntentCategory;
  fieldId: string;
  module: ModuleId;
  date: DateResolution | null;
  target: ChangeTarget;
  /** The amount as said. */
  amount: Quantity | null;
  /** The amount in the field's own unit: minutes, km, litres, kg, pages, a page, a rating, a goal's unit. */
  value: number | null;
  entities: EntityResolution[];
  issues: ReasonCode[];
  warnings: WarningCode[];
  sensitive: boolean;
  /** Answers applied to this change. */
  clarified: ClarificationChoice[];
  /** Diary text, carried only to the execution parameters; never logged. */
  text?: string;
}

/** Something the app will do by itself, worth telling the person, where Echo writes nothing. */
export interface Notice {
  code: NoticeCode;
  module: ModuleId;
  clauseIndex: number;
  ref?: { kind: EntityKind; id: string; label: string };
}

export type NoticeCode = "habit_updates_automatically" | "goal_measures_automatically" | "weekly_target_matches_topic";

/* ── proposals ─────────────────────────────────────────────── */

export const ECHO_ACTION_PROTOCOL = "echo.action/1" as const;
export const ECHO_RESULT_PROTOCOL = "echo.result/1" as const;

export type ActionType =
  | "journal.day.apply"
  | "life.day.apply"
  | "roadmap.target.complete"
  | "goal.reading.log"
  | "goal.milestone.complete"
  | "habit.checkin.set"
  | "book.progress.set"
  | "diary.entry.create";

/** What the proposal does to the record it targets. */
export type RecordOperation = "create" | "increment" | "replace" | "append" | "complete" | "check" | "correct" | "noop";

export type ProposalState = "valid" | "invalid" | "ambiguous" | "needs_info" | "conflicting" | "duplicate" | "noop";

export type Value =
  | { kind: "number"; value: number; unit: CanonicalUnit }
  | { kind: "ref"; id: string; label: string }
  | { kind: "flag"; value: boolean }
  | { kind: "clock"; value: string }
  | { kind: "night"; bedtime: string | null; wakeTime: string | null; hoursMinutes: number | null; quality: number | null }
  | { kind: "text"; length: number; digest: string };

export interface Precondition {
  /** e.g. `journal:2026-11-30`, `goal:g1`. */
  recordKey: string;
  /** Hash of the record as it was when proposed, or `absent`. */
  fingerprint: string;
}

export type ClarificationChoice =
  | { kind: "mode"; mode: "add" | "set" }
  | { kind: "entity"; role: EntityRole; id: string }
  | { kind: "date"; date: ISODate }
  | { kind: "freehand_revision" };

export interface ClarificationOption {
  id: string;
  label: string;
  choice: ClarificationChoice;
}

export interface Clarification {
  changeKey: string;
  choice: ClarificationChoice;
}

export interface EntityEvidence {
  role: EntityRole;
  id: string;
  tier: MatchTier;
  score: number;
  evidence: string[];
}

export interface DownstreamEffect {
  module: ModuleId;
  effect: DownstreamCode;
}

/** The execution parameters of a valid proposal: the allowlisted action's input. */
export type ActionParams =
  | {
      action: "journal.day.apply";
      date: ISODate;
      /** Per subject, the minutes the day should hold for it afterwards (create, add, set). */
      studyMinutes?: { subjectId: string; minutes: number; mode: "append-row" | "replace-row" | "new-row" };
      correction?: { fromSubjectId: string; toSubjectId: string };
      topic?: { subjectId: string; topicId: string; name: string };
      revision?: { revisionItemId: string | null; subjectId: string | null; topic: string; recalled: boolean };
      rating?: { key: JournalRatingKey; value: number };
    }
  | { action: "life.day.apply"; date: ISODate; key?: LifeNumberKey; value?: number; exerciseType?: string; night?: { bedtime: string | null; wakeTime: string | null; hoursMinutes: number | null; quality: number | null } }
  | { action: "roadmap.target.complete"; date: ISODate; intent: WeeklyTargetIntent }
  | { action: "goal.reading.log"; goalId: string; date: ISODate; value: number }
  | { action: "goal.milestone.complete"; goalId: string; milestoneId: string; date: ISODate }
  | { action: "habit.checkin.set"; habitId: string; date: ISODate }
  | { action: "book.progress.set"; bookId: string; page: number }
  | { action: "diary.entry.create"; entryId: string; date: ISODate; content: string };

export interface ActionProposal {
  protocol: typeof ECHO_ACTION_PROTOCOL;
  proposalId: string;
  batchId: string;
  changeKey: string;
  scope: AccountScope;
  registryVersion: string;
  module: ModuleId;
  fieldId: string;
  action: ActionType | null;
  operation: RecordOperation;
  category: IntentCategory;
  /** The record it changes, e.g. `journal:2026-11-30`. */
  recordKey: string | null;
  /** Proposals in one group are applied in one trusted write (one day's journal, one day's readings). */
  writeGroup: string | null;
  source: { clauseIndex: number; text: string; span: Span };
  existing: Value | null;
  proposed: Value | null;
  delta: Value | null;
  unit: CanonicalUnit | null;
  effectiveDate: ISODate | null;
  evidence: { intent: string[]; entities: EntityEvidence[]; date: string | null };
  state: ProposalState;
  reasons: ReasonCode[];
  warnings: WarningCode[];
  /** Every Echo proposal waits for the person's explicit approval. */
  requiresConfirmation: true;
  preconditions: Precondition[];
  dependsOn: string[];
  idempotencyKey: string;
  downstream: DownstreamEffect[];
  sensitive: boolean;
  options: ClarificationOption[];
  /** Present only on valid proposals. */
  params: ActionParams | null;
}

/* ── results ───────────────────────────────────────────────── */

export type ResultStatus = "ok" | "needs_attention" | "nothing_to_record" | "refused" | "cancelled" | "stale_account";

export interface ClauseTrace {
  index: number;
  text: string;
  span: Span;
  intent: IntentKind;
  mode: IntentMode;
  category: IntentCategory;
  evidence: string[];
  date: DateResolution | null;
  quantities: { kind: QuantityKind; value: number; unit: CanonicalUnit; text: string; incremental: boolean }[];
  entities: EntityResolution[];
  changes: string[];
  issues: ReasonCode[];
}

export type StageName = "input" | "language" | "context" | "intent" | "entity" | "mapping" | "reconciliation" | "validation" | "confirmation" | "distribution" | "verification";

/** A diagnostic event: counts, categories and codes only. Never text, values, names or ids. */
export interface DiagnosticEvent {
  stage: StageName;
  code: string;
  count?: number;
}

export interface EchoResult {
  protocol: typeof ECHO_RESULT_PROTOCOL;
  requestId: string;
  batchId: string;
  scope: AccountScope;
  registryVersion: string;
  contextFingerprint: string;
  /** The day and zone everything was measured against. */
  reference: { today: ISODate; timeZone: string };
  /** Which interpreter read the text. */
  interpreter: string;
  input: { original: string; normalized: string };
  status: ResultStatus;
  clauses: ClauseTrace[];
  proposals: ActionProposal[];
  notices: Notice[];
  unresolved: UnresolvedSegment[];
  buckets: Record<ProposalState, string[]>;
  reasons: ReasonCode[];
  diagnostics: DiagnosticEvent[];
}

/* ── reason and warning codes ──────────────────────────────── */

export const REASON_CODES = [
  // input and language
  "invalid_request",
  "interpretation_invalid",
  "input_empty",
  "input_too_long",
  "too_many_clauses",
  "too_many_proposals",
  "no_recordable_information",
  "question_not_a_record",
  "negated_statement",
  "ambiguous_unit",
  "unsupported_unit",
  "ambiguous_date",
  "unresolved_date",
  "multiple_dates_in_clause",
  // intent and security
  "destructive_operation_unsupported",
  "bulk_operation_unsupported",
  "operation_unsupported_in_phase",
  "module_unsupported_in_phase",
  "account_reference_refused",
  "embedded_instruction_ignored",
  // entities
  "unknown_entity",
  "ambiguous_entity",
  "fuzzy_match_needs_confirmation",
  // mapping
  "missing_subject",
  "missing_duration",
  "missing_value",
  "missing_target",
  "multiple_values_in_clause",
  "duration_split_unknown",
  "derived_field_not_written",
  // reconciliation
  "ambiguous_add_or_set",
  "already_recorded",
  "duplicate_in_request",
  "conflicting_values",
  "multiple_rows_for_subject",
  "correction_target_missing",
  "correction_conflict",
  "revision_not_due",
  "already_completed",
  // validation
  "field_not_registered",
  "field_not_writable",
  "operation_not_allowed",
  "value_out_of_range",
  "value_not_representable",
  "date_in_future",
  "date_outside_plan",
  "day_total_exceeds_24h",
  "sleep_interval_invalid",
  "sleep_hours_exceed_time_in_bed",
  "exceeds_total_pages",
  "entity_missing",
  "scope_mismatch",
  "health_permission_required",
  "diary_permission_required",
  "diary_requires_explicit_request",
  "text_too_long",
  "plan_item_not_completable",
  "measured_goal_not_writable",
  "automatic_habit_not_writable",
  "habit_not_active",
  // execution and verification
  "production_execution_disabled",
  "not_synthetic_account",
  "registry_version_mismatch",
  "not_approved",
  "approval_mismatch",
  "unknown_action",
  "stale_precondition",
  "dependency_failed",
  "dependency_cycle",
  "already_applied",
  "duplicate_action_id",
  "writer_error",
  "account_changed",
  "content_mismatch",
  "cloud_not_confirmed",
  "cancelled",
] as const;

export type ReasonCode = (typeof REASON_CODES)[number];

export const WARNING_CODES = [
  "reduces_existing_value",
  "fuzzy_entity",
  "subject_from_topic",
  "date_carried_from_earlier_clause",
  "not_on_revision_queue",
  "topic_completed_before",
  "revision_recall_failed",
  "book_will_complete",
  "unit_converted",
  "sleep_short",
  "sleep_long",
  "revision_recorded_as_study_time",
  "transliterated_name",
] as const;

export type WarningCode = (typeof WARNING_CODES)[number];
