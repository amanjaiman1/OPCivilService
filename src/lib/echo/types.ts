import type {
  Book,
  BookRead,
  BookStatus,
  CACategory,
  CARef,
  CurrentAffair,
  Goal,
  GoalStatus,
  HabitSchedule,
  ISODate,
  Mistake,
  MistakeStatus,
  MockRef,
  MockTest,
  PaperCode,
  PlanItem,
  PlanItemStatus,
  PlanPriority,
  Review,
  RevisionItem,
  RoadmapPlan,
  TopicStatus,
} from "@/lib/types";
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
  /**
   * ECHO CONTINUITY: the changes a plan the person reviewed asks for, as data
   * rather than words. Each becomes its allowlisted action's change and goes
   * through the same reconciliation, validation, review, approval, execution
   * and read-back as words do. `text` is then what the review shows them as.
   */
  planned?: PlannedOperation[];
  /** ECHO CONTINUITY · ONE ECHO: these planned operations undo an earlier save (its batch id), and their receipts say so. */
  undoOf?: string;
}

/**
 * ECHO CONTINUITY: one change a plan asks for, with the record as the plan saw
 * it (`expected`). A record that no longer looks like that is left out
 * (`changed_since_plan`) rather than written over: the plan is made again.
 */
export type PlannedOperation =
  | { kind: "roadmap.plan.create"; level: "week"; at: ISODate; words: string }
  | { kind: "roadmap.item.create"; planId: string; title: string; subjectId?: string; targetDate?: ISODate; priority?: PlanPriority; words: string }
  | {
      kind: "roadmap.item.update";
      planId: string;
      itemId: string;
      targetDate?: ISODate;
      status?: PlanItemStatus;
      expected: { title: string; status: PlanItemStatus; targetDate?: ISODate };
      words: string;
    }
  | { kind: "revision.item.reschedule"; itemId: string; nextDue: ISODate; expectedNextDue: ISODate; words: string }
  | { kind: "goal.update"; goalId: string; target?: number; deadline?: ISODate; expected: { target: number | null; deadline: ISODate | null }; words: string }
  /**
   * ECHO CONTINUITY · ONE ECHO: one subject's study rows on a day set to exactly `rows`, from
   * `expected` (the rows as the correction or undo saw them). How Echo corrects or takes back
   * study it saved, and only that: the day's other subjects and lists are untouched.
   */
  | { kind: "journal.study.rows"; date: ISODate; subjectId: string; rows: StudyRow[]; expected: StudyRow[]; words: string };

/** A journal study row as a correction or an undo sets it: its hours, and its topics as written. */
export interface StudyRow {
  hours: number;
  topics?: string[];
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
  | "read"
  /** Phase 03: a command or a dictated text, recognised by language/capture.ts. */
  | "capture";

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
  /**
   * Phase 03: a command ("add a book titled …") or dictated text ("my biggest
   * achievement was …"). Its body is the person's own words: no record,
   * amount or date is read out of it, and it is stored as said.
   */
  capture?: CaptureSpan;
}

export type SecurityFlag = "account_reference" | "embedded_instruction" | "markup" | "bulk_request";

/** What a capture is for: a field the text goes into, or a record a command creates. */
export type CaptureKind =
  | "journal.wins"
  | "journal.failures"
  | "journal.lessons"
  | "journal.highlights"
  | "journal.reflection"
  | "journal.tags"
  | "life.note"
  | "create.topic"
  | "create.subject"
  | "create.book"
  | "create.currentAffair"
  | "create.mistake"
  | "create.habit"
  | "create.goal"
  | "create.planItem"
  | "create.plan"
  | "create.diary"
  | "mistake.question"
  | "mistake.userAnswer"
  | "mistake.correctAnswer"
  | "mistake.explanation"
  | "mistake.source"
  | "currentAffair.summary"
  | "currentAffair.source"
  | "review.answer"
  | "goal.note"
  | "plan.notes";

export interface CaptureSpan {
  kind: CaptureKind;
  /** The cue's tokens, global indexes [from, to). */
  cue: [number, number];
  /** The body's tokens, [from, to); from === to when nothing followed the cue. */
  body: [number, number];
  /** The body as said, without a leading "that", colon or comma. */
  text: string;
  /** Where the body is in the original text. */
  span: Span;
  /** Words the cue itself carried: a plan item's kind, a review question, a goal's category. */
  detail?: string;
}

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
  // Phase 03
  | "journal.text"
  | "journal.link"
  | "life.note"
  | "topic.progress"
  | "topic.create"
  | "subject.create"
  | "revision.add"
  | "revision.schedule"
  | "plan.create"
  | "plan.update"
  | "planItem.create"
  | "planItem.update"
  | "goal.create"
  | "goal.update"
  | "goal.link"
  | "habit.create"
  | "habit.update"
  | "habit.correct"
  | "mock.record"
  | "mistake.create"
  | "mistake.update"
  | "ca.create"
  | "ca.update"
  | "book.create"
  | "book.update"
  | "review.answer"
  | "graph.link"
  | "alias.set"
  | "record.attribute"
  | "unsupported"
  | "none";

/** Journal fields that take the person's own words. */
export type JournalTextField = "wins" | "failures" | "lessons" | "highlights" | "reflection" | "tags";

/** Something said about a record created earlier in the same request ("put it under …"). */
export type AttributeKind =
  | "category"
  | "tags"
  | "bookmark"
  | "source"
  | "summary"
  | "question"
  | "userAnswer"
  | "correctAnswer"
  | "explanation"
  | "mockSection"
  | "mockSectionTime"
  | "mockCounts";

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
  /** Phase 03: the token ranges a command's parts cover ("x": the record named, "b": a second one…). */
  slots?: Partial<Record<"x" | "b" | "value" | "date" | "name" | "section", [number, number]>>;
  /** Phase 03 details the words decided. */
  textField?: JournalTextField;
  attribute?: AttributeKind;
  topicStatus?: TopicStatus;
  planItemStatus?: PlanItemStatus;
  priority?: PlanPriority;
  bookStatus?: BookStatus;
  goalStatus?: GoalStatus;
  mistakeStatus?: MistakeStatus;
}

/* ── entities ──────────────────────────────────────────────── */

export type EntityKind = "subject" | "topic" | "book" | "goal" | "milestone" | "habit" | "plan_item" | "revision_item" | "mock" | "mistake" | "current_affair";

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

export type EntityRole =
  | "subject"
  | "topic"
  | "book"
  | "goal"
  | "milestone"
  | "habit"
  | "plan_item"
  | "from_subject"
  | "to_subject"
  | "mock"
  | "mistake"
  | "current_affair"
  | "revision_item"
  | "source_topic"
  | "target_topic";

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
  /** ECHO CONTINUITY · ONE ECHO: a subject's rows set exactly, from a planned correction or undo. */
  | { kind: "journal.rows"; subjectId: string; rows: StudyRow[]; expected: StudyRow[] }
  /** PROJECT NEXUS: `newName`, the words naming a topic the subject doesn't have yet, which can be added in the same save. */
  | { kind: "journal.topic"; subjectId: string | null; topicId: string | null; name: string | null; newName?: string | null }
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
  | { kind: "diary.entry"; title?: string }
  | { kind: "journal.text"; field: JournalTextField; values: string[] }
  | { kind: "journal.link"; field: "booksStudied" | "mocksAttempted" | "currentAffairs"; refId: string | null }
  | { kind: "life.note"; text: string }
  | ModuleTarget;

/* ── Phase 03 module actions ───────────────────────────────── */

/**
 * The data a module change carries before reconciliation, by action. Ids
 * are records this account has (or null when not found yet); names and
 * texts are as said.
 */
export interface ModuleData {
  "topic.progress.set": { subjectId: string | null; topicId: string | null; status: TopicStatus | null; confidence: number | null; start: boolean };
  "topic.create": { subjectId: string | null; name: string | null };
  "subject.create": { name: string | null; paper: PaperCode | null };
  "revision.item.add": { subjectId: string | null; topicId: string | null; name: string | null };
  "revision.item.reschedule": { itemId: string | null; nextDue: ISODate | null };
  "roadmap.plan.create": { level: "year" | "month" | "week"; at: ISODate | null; year: number | null; title: string | null; focus: string | null };
  "roadmap.plan.update": { planId: string | null; focus: string | null; notes: string | null };
  "roadmap.item.create": { planId: string | null; itemKind: "activity" | "milestone" | "objective"; title: string | null; subjectId: string | null; targetDate: ISODate | null; priority: PlanPriority | null };
  "roadmap.item.update": { planId: string | null; itemId: string | null; priority: PlanPriority | null; targetDate: ISODate | null; status: PlanItemStatus | null };
  "goal.create": { title: string | null; category: string | null; horizon: string | null; metric: string | null; target: number | null; unit: string | null; deadline: ISODate | null; subjectId: string | null };
  "goal.update": { goalId: string | null; target: number | null; unit: string | null; deadline: ISODate | null; status: GoalStatus | null; note: string | null; direction?: "up" | "down" | null };
  "goal.link.day": { goalId: string | null };
  "habit.create": { name: string | null; schedule: HabitSchedule | null; category: string | null };
  "habit.update": { habitId: string | null; name: string | null; schedule: HabitSchedule | null; target: number | null; unit?: CanonicalUnit | null };
  "habit.correct": { habitId: string | null; done: boolean };
  "mock.create": { mockId: string | null; name: string | null; type: string | null; typeHint?: "prelims" | null; provider: string | null; score: number | null; max: number | null; correct: number | null; wrong: number | null; attempted: number | null; unattempted: number | null; questions: number | null; negative: number | null; timeTakenMin: number | null; sections: MockSectionDraft[] };
  "mistake.create": { subjectId: string | null; topic: string | null; category: string | null; question: string | null; userAnswer: string | null; correctAnswer: string | null; explanation: string | null; source: string | null };
  "mistake.update": { mistakeId: string | null; status: MistakeStatus | null };
  "currentAffair.create": { title: string | null; summary: string | null; category: CACategory | null; tags: string[]; source: string | null; bookmarked: boolean | null };
  "currentAffair.update": { caId: string | null; bookmarked: boolean | null; tags: string[]; category: CACategory | null };
  "book.create": { title: string | null; author: string | null; totalPages: number | null; subjectId: string | null; status: BookStatus | null };
  "book.update": { bookId: string | null; status: BookStatus | null; rating: number | null };
  "review.answer.record": { periodType: "Weekly" | "Monthly" | "Yearly"; offset: 0 | -1; key: string | null; text: string | null };
  "graph.link.create": { source: string | null; target: string | null; relation: string | null };
  "personal.alias.set": { phrase: string | null; kind: EntityKind | null; recordId: string | null };
}

export type ModuleAction = keyof ModuleData;

/** One section of a mock, as said: unknown parts are null, never guessed. */
export interface MockSectionDraft {
  name: string;
  questions: number | null;
  attempted: number | null;
  correct: number | null;
  wrong: number | null;
  timeSpent: number | null;
  /** Clause the section was said in. */
  clauseIndex: number;
}

export type ModuleTarget = { [A in ModuleAction]: { kind: "module"; action: A; data: ModuleData[A] } }[ModuleAction];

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
  /** Later clauses whose words were folded into this change ("put it under …"). */
  merged?: { clauseIndex: number; span: Span; text: string; attribute: AttributeKind }[];
}

/** Something the app will do by itself, worth telling the person, where Echo writes nothing. */
export interface Notice {
  code: NoticeCode;
  module: ModuleId;
  clauseIndex: number;
  ref?: { kind: EntityKind; id: string; label: string };
}

export type NoticeCode =
  | "habit_updates_automatically"
  | "goal_measures_automatically"
  | "weekly_target_matches_topic"
  /** Phase 03: a clause's words went into a record created earlier in the request. */
  | "folded_into_earlier_record"
  /** Phase 03: a goal measured from other records: its target or deadline can change, its figure can't. */
  | "goal_figure_measured";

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
  | "diary.entry.create"
  | ModuleAction;

/** What the proposal does to the record it targets. */
export type RecordOperation = "create" | "increment" | "replace" | "append" | "complete" | "check" | "correct" | "noop";

export type ProposalState = "valid" | "invalid" | "ambiguous" | "needs_info" | "conflicting" | "duplicate" | "noop";

export type Value =
  | { kind: "number"; value: number; unit: CanonicalUnit }
  | { kind: "ref"; id: string; label: string }
  | { kind: "flag"; value: boolean }
  | { kind: "clock"; value: string }
  | { kind: "night"; bedtime: string | null; wakeTime: string | null; hoursMinutes: number | null; quality: number | null }
  /** Words to keep as said. `text` is shown for journal and record fields; diary text never is. */
  | { kind: "text"; length: number; digest: string; text?: string }
  /** Items added to a list ("wins", "tags"), as said. */
  | { kind: "list"; items: string[] }
  /** A record a proposal creates or changes, field by field, as the confirmation shows it. */
  | { kind: "record"; label: string; fields: RecordField[] };

/** One field of a record in a confirmation: what it is called, its value, and where it came from. */
export interface RecordField {
  /** Registry field id. */
  fieldId: string;
  label: string;
  value: string;
  /** "said": from the person's words; "default": the form's own default; "derived": worked out by the app's rules. */
  origin: "said" | "default" | "derived" | "existing";
}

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
  | { kind: "freehand_revision" }
  /**
   * Phase 03: a value the person picks for something they didn't say, from
   * the options offered (a paper, a category, a name made from their own
   * words, the form's default page count), or "create" to make a record
   * even though a similar one exists.
   */
  | { kind: "value"; name: ClarifiedValue; value: string };

export type ClarifiedValue = "name" | "paper" | "category" | "metric" | "pages" | "max" | "type" | "create" | "keep" | "relation" | "questions" | "target" | "advance";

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
      /** ECHO CONTINUITY · ONE ECHO: the subject's rows on the day, exactly (a correction or an undo of Echo's own study). */
      studyRows?: { subjectId: string; rows: StudyRow[] };
      /** `create`: the topic is new; the journal save adds it to its subject under `topicId` (customTopicId) and completes it, together or not at all. */
      topic?: { subjectId: string; topicId: string; name: string; create?: true };
      revision?: { revisionItemId: string | null; subjectId: string | null; topic: string; recalled: boolean };
      rating?: { key: JournalRatingKey; value: number };
      /** Phase 03: the person's words added to a list, or appended to a text, of the day. */
      text?: { field: JournalTextField; values: string[] };
      /** Phase 03: a book, mock or current-affairs item linked to the day, as the journal links them. */
      link?: { field: "booksStudied"; ref: BookRead } | { field: "mocksAttempted"; ref: MockRef } | { field: "currentAffairs"; ref: CARef };
    }
  | { action: "life.day.apply"; date: ISODate; key?: LifeNumberKey; value?: number; exerciseType?: string; night?: { bedtime: string | null; wakeTime: string | null; hoursMinutes: number | null; quality: number | null }; note?: string }
  | { action: "roadmap.target.complete"; date: ISODate; intent: WeeklyTargetIntent }
  | { action: "goal.reading.log"; goalId: string; date: ISODate; value: number }
  | { action: "goal.milestone.complete"; goalId: string; milestoneId: string; date: ISODate }
  | { action: "habit.checkin.set"; habitId: string; date: ISODate }
  | { action: "book.progress.set"; bookId: string; page: number }
  | { action: "diary.entry.create"; entryId: string; date: ISODate; content: string; title?: string }
  | ModuleParams;

/** The execution parameters of each Phase 03 action: everything its trusted writer needs, nothing to interpret. */
export interface ModuleParamsMap {
  "topic.progress.set": { subjectId: string; topicId: string; status: TopicStatus; confidence?: number; expected: { status: TopicStatus; confidence: number } };
  "topic.create": { subjectId: string; name: string; topicId: string };
  "subject.create": { subjectId: string; name: string; paper: PaperCode };
  "revision.item.add": { item: RevisionItem };
  "revision.item.reschedule": { itemId: string; nextDue: ISODate; expectedNextDue: ISODate };
  "roadmap.plan.create": { plan: RoadmapPlan };
  "roadmap.plan.update": { planId: string; focus?: string; notes?: string; expectedUpdatedAt: string };
  "roadmap.item.create": { planId: string; item: PlanItem };
  "roadmap.item.update": { planId: string; itemId: string; priority?: PlanPriority; targetDate?: ISODate; status?: PlanItemStatus; date: ISODate; expected: { status: PlanItemStatus; title: string; priority?: PlanPriority; targetDate?: ISODate } };
  "goal.create": { goal: Goal };
  "goal.update": { goalId: string; target?: number; unit?: string; deadline?: ISODate; status?: GoalStatus; note?: { text: string; date: ISODate } };
  "goal.link.day": { goalId: string; date: ISODate };
  "habit.create": { name: string; schedule: HabitSchedule; category?: string; createdOn: ISODate };
  "habit.update": { habitId: string; name?: string; schedule?: HabitSchedule; target?: number };
  "habit.correct": { habitId: string; date: ISODate; mode: "untick" | "override_missed" };
  "mock.create": { mock: MockTest };
  "mistake.create": { mistake: Mistake };
  "mistake.update": { mistakeId: string; status: MistakeStatus; expectedStatus: MistakeStatus };
  "currentAffair.create": { item: CurrentAffair };
  "currentAffair.update": { caId: string; bookmarked?: boolean; addTags?: string[]; category?: CACategory };
  "book.create": { book: Book };
  "book.update": { bookId: string; status?: BookStatus; rating?: number };
  "review.answer.record": { review: Review; key: string; text: string; isNew: boolean };
  "graph.link.create": { source: string; target: string; relation: string };
  "personal.alias.set": { phrase: string[]; kind: EntityKind; recordId: string; aliasId: string };
}

export type ModuleParams = { [A in ModuleAction]: { action: A } & ModuleParamsMap[A] }[ModuleAction];
export type ParamsOf<A extends ModuleAction> = { action: A } & ModuleParamsMap[A];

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
  /** The day and zone everything was measured against, and the moment ("now") the request was made: an approval is good for a while after it. */
  reference: { today: ISODate; timeZone: string; now: string };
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
  /** ECHO CONTINUITY · ONE ECHO: the save these proposals undo, from the request. */
  undoOf?: string;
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
  // PROJECT NEXUS: "I want to run 30 km" is an aim, never a record of a run.
  "intention_not_a_record",
  // PROJECT NEXUS: a topic named for the first time, offered to be added and completed in one save.
  "topic_not_in_syllabus",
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
  /** ECHO CONTINUITY: the record changed after the plan asking for this was made. */
  "changed_since_plan",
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
  // Phase 03: what a new record or a change needs, and what already exists
  "missing_name",
  "missing_category",
  "missing_paper",
  "missing_metric",
  "missing_pages",
  "missing_questions",
  "missing_mock_type",
  "ambiguous_mock_type",
  "missing_max_marks",
  "mains_sections_unsupported",
  "not_queued_for_revision",
  "missing_section_counts",
  "missing_period",
  "missing_relation_target",
  "already_exists",
  "close_match_exists",
  "no_record_to_attach_to",
  "no_plan_for_period",
  "several_plans_for_period",
  "plan_period_taken",
  "plan_archived",
  "score_contradicts_marking",
  "sections_contradict_total",
  "counts_contradict_questions",
  "mock_counts_need_section",
  "name_taken",
  "relation_unsupported",
  "self_link",
  "link_exists",
  "deadline_in_past",
  "target_date_in_past",
  "device_day_differs",
  "review_completed",
  "alias_limit_reached",
  "alias_target_missing",
  "not_a_topic",
  "item_carried_forward",
  "unsupported_value",
  // the runtime's switches
  "echo_disabled",
  "kill_switch_engaged",
  // execution and verification
  "invalid_params",
  "approval_expired",
  "execution_locked",
  "concurrent_change",
  "receipt_unresolved",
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
  // saving to a signed-in account (echo_commit)
  "server_authority_missing",
  "echo_paused",
  "typed_paused",
  "voice_paused",
  "not_saved",
  "commit_conflict",
  "account_recovered",
  "commit_refused",
  "commit_outdated",
  "commit_limited",
  "commit_unconfirmed",
  "commit_expired",
  "commit_out_of_scope",
  "sync_pending",
  "another_tab_syncs",
  "offline",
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
  // Phase 03
  "lowers_topic_status",
  "lowers_confidence",
  "lowers_target",
  "correct_answer_not_given",
  "form_default_used",
  "target_date_outside_plan",
  "reopens_item",
  "appends_to_existing_text",
  "existing_review_draft",
  "relation_defaulted",
  "rating_not_in_library_form",
  "subject_not_in_library_form",
  "connected_habit_override",
  "unticks_check_in",
  "text_shortened_whitespace",
  "date_said_for_scheduling",
] as const;

export type WarningCode = (typeof WARNING_CODES)[number];
