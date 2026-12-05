import type {
  Book,
  CoachDecision,
  CoachLog,
  CurrentAffair,
  Goal,
  Habit,
  ISODate,
  JournalEntry,
  LifeEntry,
  Mistake,
  MockTest,
  PaperCode,
  Profile,
  RevisionItem,
  RoadmapPlan,
  Subject,
  TopicStatus,
} from "../types";
import type { FocusRecord } from "../focus/types";
import type { ProgressFeedback } from "../intent/impact";

/* ════════════════════════════════════════════════════════════════
   ECHO CONTINUITY — the shared contracts
   One set of types for every Continuity phase. The flow they carry:

     the account's records (NEXUS's, unchanged)
       → ContextSnapshot      one account, one day, what may be read
       → evidence selectors   bounded reads of canonical entities
       → intelligence         pure functions: briefing, priority, learning
       → Recommendation / LearningSummary, each with its EvidenceRef[]
       → Echo's presentation
       → the trusted actions that already exist (Echo's review and
         Confirm, Focus, the pages), which are the only writes.

   Where NEXUS already has a contract, it's reused rather than copied:
   an action is NEXUS's EchoAction (defined here, re-exported by
   lib/nexus/awareness.ts), a save's outcome carries NEXUS's
   ProgressFeedback, and a decision about a recommendation is the
   Study Coach's CoachDecision, kept in the same log.
   ════════════════════════════════════════════════════════════════ */

/** How a fact stands. Unavailable information is "missing", never zero. */
export type Provenance =
  /** The account's synced record. */
  | "verified"
  /** On this device only: not yet synced, offline, a local-only account, or the demo's sample. */
  | "local"
  /** A figure the student gave ("I have 45 minutes"). */
  | "estimate"
  /** Something taken as given, said so wherever it's used. */
  | "assumption"
  /** Not recorded. */
  | "missing";

export type EvidenceCollection = "journal" | "revisions" | "subjects" | "plans" | "goals" | "focus" | "profile";

/** One record a statement rests on, enough to find it, check it and explain it. */
export interface EvidenceRef {
  /** The record. */
  source: { collection: EvidenceCollection; id: string };
  /** What it's about, by the record's own id: a topic is never matched by its title alone. */
  entity?: { kind: "subject" | "topic" | "revision" | "planItem" | "goal" | "day"; id: string; label: string };
  /** A figure and its unit. */
  measure?: { value: number; unit: string };
  /** The day it applies to, or the period. */
  date?: ISODate;
  period?: { start: ISODate; end: ISODate };
  /** How it was worked out, in plain words. */
  basis: string;
  provenance: Provenance;
  /** False when the record no longer exists or has changed since this was worked out. */
  current: boolean;
  /** Shown only with this permission. */
  permission?: "health";
  /** Where the student can see the record. */
  href?: string;
}

/** Something a recommendation or an answer offers to do (NEXUS's contract, extended with the Learning Map and Phase 02's panels). */
export interface EchoAction {
  id: string;
  label: string;
  /**
   * compose: words into Echo's composer, never sent by themselves;
   * link: a page; focus: a Focus session prepared for the student to start;
   * map: Echo's Learning Map, optionally on one subject;
   * plan: the planner, on a request; foresight: what-if, on a goal or a target;
   * comeback: picking up after a gap. None of them saves anything.
   */
  kind: "compose" | "link" | "focus" | "map" | "plan" | "foresight" | "comeback" | "resolve" | "history" | "ask" | "panel";
  text?: string;
  href?: string;
  focus?: { subjectId: string | null; topicId: string | null; minutes: number; objective: string };
  subjectId?: string;
  plan?: import("./planner").PlanAsk;
  scenario?: import("./foresight").ScenarioAsk & { params?: import("./foresight").ScenarioParams };
  /**
   * ECHO CONTINUITY · ONE ECHO: resolve: the request as read, with the record the student chose (a
   * clarification's answer). history: Echo's history of saves. ask: `text`, a question, answered from
   * the records at once (reading only).
   */
  resolve?: import("./conversation").ConversationRead;
  /**
   * ECHO CONTINUITY · LUCID: panel: one of Echo's guided panels (recording, your progress, more things
   * Echo can do). Each only prepares words or opens a view; nothing is saved without Echo's review.
   */
  panel?: GuidedPanel;
  /** LUCID: with `plan`, ask first what to plan (today, this week, a goal, this week's plan). */
  choose?: boolean;
}

/** LUCID: what a guided recording starts with. */
export type RecordWhat = "study" | "topic" | "revision" | "health" | "other";

/** LUCID: the guided panels an action can open. */
export type GuidedPanel = { kind: "record"; what?: RecordWhat } | { kind: "progress" } | { kind: "discover"; intention?: string };

/* ── the context ───────────────────────────────────────────── */

export type ScopeMode = "cloud" | "local" | "demo" | "sample";

/** Whether the account's features are open to it. A closed feature's records are never surfaced. */
export interface ContinuityFeatures {
  journal: boolean;
  subjects: boolean;
  revision: boolean;
  roadmap: boolean;
  goals: boolean;
  /** Focus Mode can be opened here, now. */
  focus: boolean;
  coach: boolean;
  /** My Health, as a feature (its readings also need Echo's health permission). */
  life: boolean;
}

export type SyncState = "synced" | "pending" | "offline" | "paused" | "device" | "sample";

/** A fingerprint of each source, so only what a change touches is worked out again. */
export interface SourceVersions {
  journal: string;
  subjects: string;
  revisions: string;
  plans: string;
  goals: string;
  habits: string;
  focus: string;
  decisions: string;
  lifeLog: string;
  profile: string;
  /** All of the above with the account, the day, the permissions and the features. */
  key: string;
}

/**
 * The canonical collections the intelligence may read. The Personal Diary,
 * files and free-text notes are not among them; My Health's readings are
 * present only with the health permission.
 */
export interface ContinuityRecords {
  journal: JournalEntry[];
  subjects: Subject[];
  revisions: RevisionItem[];
  /** Plans that aren't archived. */
  plans: RoadmapPlan[];
  /** Active goals the student may see now (goals read from My Health need the health permission). */
  goals: Goal[];
  habits: Habit[];
  /** Finished Focus sessions, newest first. */
  focus: FocusRecord[];
  decisions: CoachLog;
  /** For measuring goals only. */
  mocks: MockTest[];
  books: Book[];
  currentAffairs: CurrentAffair[];
  mistakes: Mistake[];
  /** Empty without the health permission. */
  lifeLog: LifeEntry[];
  profile: Pick<Profile, "weekStart" | "dailyHourTarget"> & Partial<Pick<Profile, "examDate" | "targetExam" | "timezone" | "optionalSubject">>;
}

export interface ContextSnapshot {
  scope: { accountId: string | null; mode: ScopeMode };
  /** "loading" until the account's records are in: nothing is worked out from a blank store. */
  phase: "loading" | "ready";
  day: { today: ISODate; yesterday: ISODate; timeZone: string; weekStart: number; week: { start: ISODate; end: ISODate } };
  sync: { state: SyncState; provenance: Provenance; label: string };
  features: ContinuityFeatures;
  permissions: { health: boolean };
  /** Time the student said they have, when they said it. */
  availability: { minutes: number; provenance: "estimate" } | null;
  /** What was left out for privacy, so it can be said rather than hidden. */
  withheld: {
    /** Goals measured from My Health, without the health permission. */
    healthGoals: number;
    /** Goals counted from the Personal Diary, which Continuity never reads. */
    diaryGoals: number;
  };
  versions: SourceVersions;
  records: ContinuityRecords;
}

/* ── recommendations ───────────────────────────────────────── */

/**
 * The priority classes, most pressing first:
 * 1 due revisions and explicit deadlines; 2 committed, unfinished work;
 * 3 measurable goal gaps; 4 continuing what was being learnt;
 * 5 a useful first step when the records don't say enough.
 */
export type PriorityClass = 1 | 2 | 3 | 4 | 5;

export type RecommendationKind = "revision" | "planned" | "carry" | "goal" | "continue" | "firstStep";

export interface Recommendation {
  /** Semantic and stable: the same situation always has the same id. A decision is recorded against it. */
  id: string;
  /** The meaningful evidence, as a key: a decision holds while it's unchanged. */
  fingerprint: string;
  class: PriorityClass;
  kind: RecommendationKind;
  title: string;
  /** Why, from the records: never a judgement of the student. */
  reason: string;
  /** Functional actions only, the first being the main one. */
  actions: EchoAction[];
  evidence: EvidenceRef[];
  /** The facts it was ordered by, so the order can be explained. */
  order: { date?: ISODate; overdueDays?: number; priority?: "High" | "Medium" | "Low"; position?: number };
  /** Said plainly when the student's own plan disagrees with it. */
  conflict?: string;
  /** Set when a Study Coach recommendation stands behind it: the same id and key, so a decision holds on both. */
  coach?: boolean;
  /** The student's last decision about it, while its evidence is unchanged. */
  decision?: { status: CoachDecision["status"]; at: string };
  /** What it's about, by id. */
  subjectId?: string;
  topicIds?: string[];
  planItem?: { planId: string; itemId: string };
}

/* ── learning ──────────────────────────────────────────────── */

/** A ratio with its parts, or "unavailable" with why: never a made-up percentage. */
export type Measure =
  | { status: "available"; numerator: number; denominator: number; ratio: number; scope: "lifetime"; basis: string }
  | { status: "unavailable"; reason: string };

/** The Learning Map's word for a topic, from canonical records only. */
export type TopicState = "notStarted" | "inProgress" | "completed" | "revisionDue";

export interface TopicLearning {
  topicId: string;
  subjectId: string;
  name: string;
  /** Its place in the subject's syllabus list. */
  position: number;
  /** Subject Progress's own status, unchanged. */
  status: TopicStatus;
  state: TopicState;
  /** The latest journal day recording it as completed. */
  completion: { date: ISODate; entryId: string } | null;
  /** Counted as completed by its status (Revised or Mastered) rather than a journal completion. */
  marked: boolean;
  revision: { itemId: string; nextDue: ISODate; bucket: "overdue" | "dueToday" | "upcoming"; overdueDays: number } | null;
  /** Days a revision pass is recorded, oldest first, one per day; and revisions counted without a day. */
  passes: { days: ISODate[]; undated: number };
  /** Recall as recorded in the journal: never inferred from time spent. */
  recall: { last: { date: ISODate; recalled: boolean } | null; recorded: number; notRecalled: number };
  /** Subject Progress's confidence figure: set by the student, adjusted by revisions, no day kept. Not mastery. */
  confidence: { value: number; basis: string };
  lastTouched?: ISODate;
  evidence: EvidenceRef[];
  /** What to do with it next, from its state: revise it when due, continue it, or start it. Nothing for a completed topic not yet due. */
  action: EchoAction | null;
}

export interface SubjectLearning {
  subjectId: string;
  name: string;
  paper: PaperCode;
  position: number;
  eligible: number;
  completed: number;
  inProgress: number;
  notStarted: number;
  coverage: Measure;
  revisionCoverage: Measure;
  due: number;
  overdue: number;
  lastStudied: ISODate | null;
  topics: TopicLearning[];
  /** The next step in this subject: a due revision first, then the topic in progress, then the next one not started. */
  next: { verb: "revise" | "continue" | "start"; topic: { id: string | null; name: string }; action: EchoAction; reason: string } | null;
}

export interface LearningSummary {
  status: "loading" | "ready" | "noSubjects" | "noTopics";
  subjects: SubjectLearning[];
  totals: { eligible: number; completed: number; coverage: Measure; revisionCoverage: Measure; due: number; overdue: number };
  /** Revision items for topics no longer in the syllabus: kept by the queue, never recommended. */
  unlinkedRevisions: number;
  /** Revision items for topics still in the syllabus, due or not. */
  revisionItems: number;
  provenance: Provenance;
}

/* ── Phase 02: planning and foresight ──────────────────────── */

/*
 * A plan (planner.ts) and a scenario (foresight.ts) are defined beside the
 * functions that make them, from the shared capacity engine (capacity.ts);
 * they are the contracts later phases build on.
 */
export type { PlanAsk, PlanChange, PlanNeed, PlanAlternative, PlanProposal, PlanPurpose, AlternativeId } from "./planner";
export type { ScenarioAsk, ScenarioParams, ScenarioResult, ScenarioBase, ScenarioComparison, CustomTarget } from "./foresight";

/**
 * What a confirmed action did: Echo's save as its execution report says,
 * with NEXUS's connected progress (each goal and habit measured before and
 * after by its own engine).
 */
export interface ActionOutcome {
  status: "applied" | "partially_applied" | "conflicted" | "refused" | "failed" | "cancelled" | "nothing_to_do";
  saved: number;
  progress: ProgressFeedback | null;
}
