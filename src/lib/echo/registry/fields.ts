import type { BookStatus, CACategory, GoalHorizon, GoalStatus, HabitCategory, HabitSource, MistakeStatus, ReviewType } from "@/lib/types";
import { LIFE_INPUTS, EXERCISE_TYPES, type LifeNumberKey } from "@/lib/life-entry";
import { MISTAKE_CATEGORIES } from "@/lib/mistakes";
import { MOCK_TYPES } from "@/lib/mock-analytics";
import { GOAL_CATEGORIES, GOAL_METRICS, GOAL_PRIORITIES } from "@/lib/goals";
import { ITEM_STATUSES, PLAN_LEVELS, PLAN_PRIORITIES } from "@/lib/roadmap";
import { PAPER_ORDER, STATUS_ORDER } from "@/lib/subjects";
import { DIARY_CATEGORIES } from "@/lib/diary";
import { HABIT_METRICS } from "@/lib/habit-engine";
import { MAX_SLEEP_HOURS } from "@/lib/sleep";
import { MAX_DAY_STUDY_HOURS } from "@/lib/journal-draft";
import type {
  DownstreamCode,
  EchoSupport,
  FieldDefinition,
  ModuleId,
  SnapshotKey,
  TrustedWriterRef,
} from "./types";

/* ════════════════════════════════════════════════════════════════
   THE UNIVERSAL FIELD REGISTRY
   Every user-writable field DoOrDie keeps, where it is stored, what it
   accepts, which trusted store action writes it, what that write sets
   in motion, and whether Echo can interpret it in this phase. Limits
   and choices are read from the modules that own them (LIFE_INPUTS,
   MISTAKE_CATEGORIES, GOAL_METRICS...), never restated, so the registry
   can't drift from the forms.

   Every property of every domain type is accounted for in audit.ts,
   which the compiler holds to lib/types.ts: a field added to, or removed
   from, a record type fails the build until it is classified here.
   ════════════════════════════════════════════════════════════════ */

/** Bump when a field is added, removed or changes meaning. Proposals carry it. */
export const REGISTRY_VERSION = "2026-12-01.1";

/* ── enum lists the app doesn't already export ─────────────── */

type Equals<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;
/** Compile-time proof a literal list names every member of a union, and nothing else. */
function exhaustive<U extends string>() {
  return <const L extends readonly U[]>(list: L & (Equals<L[number], U> extends true ? unknown : never)) => list;
}

export const CA_CATEGORY_VALUES = exhaustive<CACategory>()(["Polity", "Economy", "Environment", "International", "Science & Tech", "Society", "Schemes", "Reports & Indices", "Geography", "Misc"]);
export const BOOK_STATUS_VALUES = exhaustive<BookStatus>()(["To Read", "Reading", "Completed", "Reference"]);
export const GOAL_HORIZON_VALUES = exhaustive<GoalHorizon>()(["Daily", "Weekly", "Monthly", "Quarterly", "Long-term"]);
export const GOAL_STATUS_VALUES = exhaustive<GoalStatus>()(["Active", "Completed", "Missed", "Paused"]);
export const MISTAKE_STATUS_VALUES = exhaustive<MistakeStatus>()(["Open", "Reviewing", "Mastered"]);
export const HABIT_CATEGORY_VALUES = exhaustive<HabitCategory>()(["Study", "Revision", "Sleep", "Health", "Mind", "Planning", "Other"]);
export const HABIT_SOURCE_VALUES = exhaustive<HabitSource>()(["manual", "journal", "life", "revision", "roadmap"]);
export const REVIEW_TYPE_VALUES = exhaustive<ReviewType>()(["Weekly", "Monthly", "Yearly", "Custom"]);
export const JOURNAL_RATING_KEYS = ["mood", "energy", "motivation", "focus"] as const;
export type JournalRatingKey = (typeof JOURNAL_RATING_KEYS)[number];

/* ── trusted writers ───────────────────────────────────────── */

const store = (action: string, validatedBy?: string): TrustedWriterRef => ({ action, file: "src/lib/store.ts", ...(validatedBy ? { validatedBy } : {}) });

export const WRITERS = {
  journal: store("saveJournalEntry", "prepareJournalDraft (src/lib/journal-draft.ts)"),
  weeklyTargets: store("completeWeeklyTargets", "applyWeeklyTargets (src/lib/roadmap.ts)"),
  life: store("upsertLifeEntry", "entryFromDraft (src/lib/life-entry.ts)"),
  sleep: store("upsertLifeEntry", "entryFromDraft and checkSleep (src/lib/life-entry.ts, src/lib/sleep.ts)"),
  goalReading: { action: "applyGoalDraft → logGoalProgress", file: "src/lib/daily-capture.ts" },
  goalMilestone: { action: "applyGoalDraft → toggleGoalMilestone", file: "src/lib/daily-capture.ts" },
  goalNote: { action: "applyGoalDraft → addGoalNote", file: "src/lib/daily-capture.ts" },
  goalStatus: store("setGoalStatus"),
  goalLinks: { action: "applyGoalLinks → setGoalJournalDates", file: "src/lib/daily-capture.ts" },
  goal: store("upsertGoal", "validateGoal (src/lib/goals.ts)"),
  habitCheckin: { action: "applyHabitDrafts → toggleHabit", file: "src/lib/daily-capture.ts" },
  habit: store("addHabit / updateHabit"),
  habitOverride: store("setHabitOverride"),
  habitArchive: store("setHabitArchived"),
  habitPause: store("setHabitPaused"),
  bookProgress: store("updateBookProgress"),
  book: store("upsertBook"),
  diary: store("saveDiaryEntry"),
  diaryFlag: store("setDiaryFlag"),
  subject: store("upsertSubject"),
  topic: store("addTopic / updateTopic"),
  topicProgress: store("setTopicProgress"),
  revisionItem: store("upsertRevision"),
  revisionReview: store("reviseItem"),
  plan: store("savePlan"),
  planItem: store("savePlanItem"),
  planItemStatus: store("setPlanItemStatus"),
  planReview: store("savePlanReview"),
  planArchive: store("setPlanArchived"),
  mock: store("upsertMock", "normalizeMockSections (src/lib/mock-analytics.ts)"),
  mistake: store("upsertMistake"),
  mistakeReview: store("reviewMistake"),
  currentAffair: store("upsertCurrentAffair"),
  bookmark: store("toggleBookmark"),
  review: store("upsertReview"),
  topicLink: store("addTopicLink"),
  profile: store("updateProfile"),
  files: store("saveJournalEntry / linkFiles"),
} as const satisfies Record<string, TrustedWriterRef>;

/* ── builders ──────────────────────────────────────────────── */

type Spec = Partial<Omit<FieldDefinition, "id" | "name" | "module" | "storage" | "echo">> & {
  path: string;
  storageUnit?: string;
  echo?: Partial<EchoSupport>;
};

const UNSUPPORTED = "Recognised but not interpreted in Phase 01.";

function moduleFields(module: ModuleId, collection: SnapshotKey, defaults: Partial<FieldDefinition>) {
  return (id: string, name: string, spec: Spec): FieldDefinition => {
    const { path, storageUnit, echo, ...rest } = spec;
    const supported = Boolean(echo?.interpretation);
    return {
      id,
      name,
      module,
      storage: { collection, path, ...(storageUnit ? { storageUnit } : {}) },
      type: "text",
      inputFormats: [],
      units: null,
      required: false,
      operations: ["set"],
      constraints: {},
      dateSemantics: "none",
      lookup: "record-by-id",
      entity: null,
      related: [],
      writability: "direct",
      privacy: "standard",
      writer: null,
      downstream: [],
      conflict: "record-fingerprint",
      idempotency: "fingerprint-and-ledger",
      ...defaults,
      ...rest,
      echo: {
        interpretation: supported,
        adapter: echo?.adapter ?? null,
        production: false,
        operations: echo?.operations ?? [],
        ...(supported ? {} : { unsupportedReason: echo?.unsupportedReason ?? UNSUPPORTED }),
      },
    };
  };
}

const lifeDef = (key: LifeNumberKey) => {
  const def = LIFE_INPUTS.find((d) => d.key === key);
  if (!def) throw new Error(`No Life Dashboard input for ${key}`);
  return def;
};

/* ── Daily Journal ─────────────────────────────────────────── */

const journal = moduleFields("journal", "journal", {
  dateSemantics: "day",
  lookup: "journal-by-date",
  writer: WRITERS.journal,
  conflict: "record-fingerprint",
  idempotency: "fingerprint-and-ledger",
});

const JOURNAL_DOWNSTREAM: DownstreamCode[] = ["habit_evidence", "goal_measure", "performance_review_figures", "coach_evidence"];

const JOURNAL_FIELDS: FieldDefinition[] = [
  journal("journal.date", "Day", { path: "journal[].date", type: "date", writability: "identity", required: true, operations: ["create"], inputFormats: ["relative-date", "named-date"], echo: { unsupportedReason: "Moving a day to another date is done in the journal itself." } }),
  journal("journal.study.subject", "Study subject", {
    path: "journal[date].blocks[].subjectId",
    type: "reference",
    writability: "reference",
    required: true,
    operations: ["set", "correct"],
    inputFormats: ["entity-name"],
    entity: { kind: "subject", required: true },
    related: ["journal.study.minutes"],
    downstream: JOURNAL_DOWNSTREAM,
    echo: { interpretation: true, adapter: "journal.day.apply", operations: ["correct"] },
  }),
  journal("journal.study.minutes", "Study time", {
    path: "journal[date].blocks[subjectId].hours",
    storageUnit: "hours (fractional)",
    type: "duration",
    units: { canonical: "minute", accepted: ["minute", "hour", "ghanta", "घंटा"] },
    required: true,
    operations: ["set", "add", "create"],
    inputFormats: ["number", "number-words-en", "number-words-hi", "fraction-words", "duration-phrase"],
    constraints: { min: 0, max: MAX_DAY_STUDY_HOURS * 60, rules: ["day-total-at-most-24h", "date-not-in-future"] },
    entity: { kind: "subject", required: true },
    related: ["journal.study.subject", "journal.totalHours"],
    downstream: JOURNAL_DOWNSTREAM,
    echo: { interpretation: true, adapter: "journal.day.apply", operations: ["add", "set", "unspecified"] },
  }),
  journal("journal.study.topics", "Topics noted on a study row", { path: "journal[date].blocks[].topics", type: "text-list", operations: ["append"] }),
  journal("journal.completedTopics", "Topics completed", {
    path: "journal[date].completedTopics[]",
    type: "record-list",
    operations: ["append"],
    inputFormats: ["entity-name"],
    entity: { kind: "topic", required: true },
    downstream: ["syllabus_credit", "revision_scheduled", ...JOURNAL_DOWNSTREAM],
    idempotency: "dedupe-per-day",
    conflict: "append-dedupe",
    echo: { interpretation: true, adapter: "journal.day.apply", operations: ["append", "mark"] },
  }),
  journal("journal.revisionSessions", "Revision sessions", {
    path: "journal[date].revisionSessions[]",
    type: "record-list",
    operations: ["append"],
    inputFormats: ["entity-name"],
    entity: { kind: "revision_item", required: false },
    related: ["revision.item.passes"],
    downstream: ["revision_advanced", "syllabus_credit", ...JOURNAL_DOWNSTREAM],
    idempotency: "dedupe-per-day",
    conflict: "append-dedupe",
    echo: { interpretation: true, adapter: "journal.day.apply", operations: ["append", "mark"] },
  }),
  journal("journal.booksStudied", "Books read on the day", { path: "journal[date].booksStudied[]", type: "record-list", operations: ["append"], entity: { kind: "book", required: false }, echo: { unsupportedReason: "Echo records reading as Library progress; the day's book list isn't linked to it by the app." } }),
  journal("journal.mocksAttempted", "Mocks attempted on the day", { path: "journal[date].mocksAttempted[]", type: "record-list", operations: ["append"] }),
  journal("journal.currentAffairs", "Current affairs covered on the day", { path: "journal[date].currentAffairs[]", type: "record-list", operations: ["append"] }),
  ...JOURNAL_RATING_KEYS.map((key) =>
    journal(`journal.${key}`, key[0].toUpperCase() + key.slice(1), {
      path: `journal[date].${key}`,
      type: "rating",
      units: { canonical: "rating", accepted: ["1-5"] },
      required: true,
      operations: ["set"],
      inputFormats: ["number", "number-words-en", "number-words-hi"],
      constraints: { min: 1, max: 5, integer: true },
      privacy: "sensitive",
      downstream: ["performance_review_figures", "coach_evidence"],
      echo: { interpretation: true, adapter: "journal.day.apply", operations: ["set"] },
    }),
  ),
  journal("journal.wins", "Wins", { path: "journal[date].wins", type: "text-list", operations: ["append"], privacy: "sensitive" }),
  journal("journal.failures", "Failures", { path: "journal[date].failures", type: "text-list", operations: ["append"], privacy: "sensitive" }),
  journal("journal.lessons", "Lessons", { path: "journal[date].lessons", type: "text-list", operations: ["append"], privacy: "sensitive" }),
  journal("journal.highlights", "Highlights", { path: "journal[date].highlights", type: "text", constraints: {}, privacy: "sensitive" }),
  journal("journal.reflection", "Reflection", { path: "journal[date].reflection", type: "text", privacy: "sensitive" }),
  journal("journal.tags", "Tags", { path: "journal[date].tags", type: "text-list", operations: ["append"] }),
  journal("journal.fileIds", "Attached files", { path: "journal[date].fileIds", type: "reference-list", writability: "reference", operations: ["append", "remove"], echo: { unsupportedReason: "Files are uploaded from a device; speech can't carry them." } }),
  journal("journal.totalHours", "Total study hours", { path: "journal[date].totalHours", type: "duration", writability: "derived", operations: [], related: ["journal.study.minutes"], echo: { unsupportedReason: "Calculated from the study rows by prepareJournalDraft." } }),
  journal("journal.sleepTimes", "Bedtime and wake-up on the day", { path: "journal[date].sleepTime, wakeTime", type: "clock", writability: "derived", operations: [], related: ["life.bedtime", "life.wakeTime"], echo: { unsupportedReason: "Mirrored from the Life Dashboard by upsertLifeEntry and recordSleep." } }),
];

/* ── Subject Progress (the syllabus) ───────────────────────── */

const subjects = moduleFields("subjects", "subjects", { lookup: "subject-by-id", writer: WRITERS.subject });

const SUBJECT_FIELDS: FieldDefinition[] = [
  subjects("subjects.subject.name", "Subject name", { path: "subjects[].name", required: true, inputFormats: ["free-text"], operations: ["create", "set"] }),
  subjects("subjects.subject.paper", "Paper", { path: "subjects[].paper", type: "enum", constraints: { enumValues: PAPER_ORDER } }),
  subjects("subjects.subject.description", "Subject description", { path: "subjects[].description" }),
  subjects("subjects.subject.weightage", "Weightage", { path: "subjects[].weightage", type: "number", constraints: { min: 0, max: 100 } }),
  subjects("subjects.topic.name", "Topic name", { path: "subjects[].topics[].name", required: true, writer: WRITERS.topic, operations: ["create", "set"], lookup: "topic-by-id" }),
  subjects("subjects.topic.status", "Topic status", {
    path: "subjects[].topics[].status",
    type: "enum",
    constraints: { enumValues: STATUS_ORDER },
    writer: WRITERS.topicProgress,
    lookup: "topic-by-id",
    related: ["journal.completedTopics", "journal.revisionSessions"],
    downstream: ["goal_measure", "coach_evidence"],
    echo: { unsupportedReason: "Echo credits topics through the journal, as Daily Capture does; setting a status by hand isn't interpreted yet." },
  }),
  subjects("subjects.topic.confidence", "Topic confidence", { path: "subjects[].topics[].confidence", type: "integer", constraints: { min: 0, max: 100, integer: true }, writer: WRITERS.topicProgress, lookup: "topic-by-id" }),
  subjects("subjects.topic.revisionCount", "Topic revision count", { path: "subjects[].topics[].revisionCount", type: "integer", writability: "derived", operations: [] }),
  subjects("subjects.topic.lastTouched", "Topic last touched", { path: "subjects[].topics[].lastTouched", type: "date", writability: "derived", operations: [] }),
];

/* ── Revision ──────────────────────────────────────────────── */

const revision = moduleFields("revision", "revisions", { lookup: "revision-by-topic", writer: WRITERS.revisionItem });

const REVISION_FIELDS: FieldDefinition[] = [
  revision("revision.item.create", "Revision queue item", { path: "revisions[]", type: "record-list", operations: ["create"], entity: { kind: "topic", required: true }, echo: { unsupportedReason: "Echo puts a finished topic on the queue the way the journal does; adding an item directly isn't interpreted yet." } }),
  revision("revision.item.review", "A pass on the Revision page", { path: "revisions[].journalPasses[date] (confirmed), with passes and schedule", type: "boolean", writer: WRITERS.revisionReview, operations: ["mark"], echo: { unsupportedReason: "Echo records revision through the day's revision sessions, which advance the same schedule." } }),
  revision("revision.item.passes", "Revision days", { path: "revisions[].passes", type: "text-list", writability: "derived", operations: [], related: ["journal.revisionSessions"] }),
  revision("revision.item.schedule", "Next due, interval and repetitions", { path: "revisions[].nextDue, intervalDays, repetitions, lastRevised, confidence", type: "date", writability: "derived", operations: [] }),
];

/* ── Roadmap ───────────────────────────────────────────────── */

const roadmap = moduleFields("roadmap", "plans", { lookup: "plan-by-id", writer: WRITERS.plan, dateSemantics: "plan-period" });

const ROADMAP_FIELDS: FieldDefinition[] = [
  roadmap("roadmap.plan.period", "Plan period", { path: "plans[].level, year, start, end", type: "enum", constraints: { enumValues: PLAN_LEVELS }, operations: ["create"] }),
  roadmap("roadmap.plan.title", "Plan title", { path: "plans[].title" }),
  roadmap("roadmap.plan.focus", "Plan focus", { path: "plans[].focus" }),
  roadmap("roadmap.plan.objectives", "Strategic objectives (year and month plans)", { path: "plans[].objectives", type: "text-list" }),
  roadmap("roadmap.plan.outcomes", "Plan outcomes", { path: "plans[].outcomes" }),
  roadmap("roadmap.plan.notes", "Plan notes", { path: "plans[].notes", privacy: "sensitive" }),
  roadmap("roadmap.plan.goalIds", "Goals a plan serves", { path: "plans[].goalIds", type: "reference-list", writability: "reference", operations: ["link"] }),
  roadmap("roadmap.plan.parentId", "Parent plan", { path: "plans[].parentId", type: "reference", writability: "reference", operations: ["link"] }),
  roadmap("roadmap.plan.archived", "Plan archived", { path: "plans[].archivedAt", type: "boolean", writer: WRITERS.planArchive }),
  roadmap("roadmap.review", "Plan review answers", { path: "plans[].review.wentWell, improve, nextPriorities", privacy: "sensitive", writer: WRITERS.planReview }),
  roadmap("roadmap.item.title", "Planned item title", { path: "plans[].items[].title", writer: WRITERS.planItem, required: true }),
  roadmap("roadmap.item.kind", "Planned item kind", { path: "plans[].items[].kind", type: "enum", constraints: { enumValues: ["activity", "milestone", "objective"] }, writer: WRITERS.planItem }),
  roadmap("roadmap.item.details", "Planned item details", { path: "plans[].items[].description, notes, category", writer: WRITERS.planItem }),
  roadmap("roadmap.item.priority", "Planned item priority", { path: "plans[].items[].priority", type: "enum", constraints: { enumValues: PLAN_PRIORITIES }, writer: WRITERS.planItem }),
  roadmap("roadmap.item.targetDate", "Planned item target date", { path: "plans[].items[].targetDate", type: "date", writer: WRITERS.planItem }),
  roadmap("roadmap.item.links", "Planned item subject and goal", { path: "plans[].items[].subjectId, goalId, goalMilestoneId", type: "reference", writability: "reference", writer: WRITERS.planItem, operations: ["link"] }),
  roadmap("roadmap.item.status", "Planned item status", {
    path: "plans[].items[].status",
    type: "enum",
    constraints: { enumValues: ITEM_STATUSES, rules: ["week-plan-contains-date", "not-deferred-or-carried", "date-not-in-future"] },
    writer: WRITERS.weeklyTargets,
    operations: ["mark", "set"],
    dateSemantics: "week",
    lookup: "plan-item-in-week",
    entity: { kind: "plan_item", required: true },
    downstream: ["weekly_target_journal_link", "habit_evidence", "performance_review_figures", "coach_evidence"],
    conflict: "weekly-target-intent",
    idempotency: "state-check",
    echo: { interpretation: true, adapter: "roadmap.target.complete", operations: ["mark"] },
  }),
  roadmap("roadmap.item.completedOn", "Day a planned item was completed", { path: "plans[].items[].completedOn, completedAt", type: "date", writability: "derived", operations: [], related: ["roadmap.item.status"] }),
  roadmap("roadmap.item.journalDates", "Journal days linked to a planned item", { path: "plans[].items[].journalDates", type: "reference-list", writability: "reference", operations: ["link"], related: ["roadmap.item.status"] }),
];

/* ── Short Term Goals ──────────────────────────────────────── */

const goals = moduleFields("goals", "goals", { lookup: "goal-by-id", writer: WRITERS.goal, entity: { kind: "goal", required: true } });

const GOAL_FIELDS: FieldDefinition[] = [
  goals("goals.goal.title", "Goal name", { path: "goals[].title", required: true, constraints: { maxLength: 120 } }),
  goals("goals.goal.horizon", "Goal horizon", { path: "goals[].horizon", type: "enum", constraints: { enumValues: GOAL_HORIZON_VALUES } }),
  goals("goals.goal.metric", "What a goal measures", { path: "goals[].metric", type: "enum", constraints: { enumValues: GOAL_METRICS.map((m) => m.id) } }),
  goals("goals.goal.target", "Goal target", { path: "goals[].target, unit, metricLabel", type: "number", constraints: { min: 0 } }),
  goals("goals.goal.deadline", "Goal deadline", { path: "goals[].deadline", type: "date" }),
  goals("goals.goal.category", "Goal category and priority", { path: "goals[].category, priority", type: "enum", constraints: { enumValues: [...GOAL_CATEGORIES, ...GOAL_PRIORITIES] } }),
  goals("goals.goal.linkedSubjectId", "Goal subject", { path: "goals[].linkedSubjectId", type: "reference", writability: "reference", operations: ["link"] }),
  goals("goals.goal.status", "Goal status", { path: "goals[].status", type: "enum", constraints: { enumValues: GOAL_STATUS_VALUES }, writer: WRITERS.goalStatus }),
  goals("goals.reading", "A hand-tracked goal's total", {
    path: "goals[].progressLog[date].value → goals[].current",
    type: "number",
    operations: ["set", "add"],
    inputFormats: ["number", "number-words-en", "number-words-hi"],
    constraints: { min: 0, decimals: 2, rules: ["manual-goals-only", "one-reading-per-day"] },
    dateSemantics: "day",
    writer: WRITERS.goalReading,
    downstream: ["goal_current_figure", "performance_review_figures", "coach_evidence"],
    idempotency: "absolute-value",
    echo: { interpretation: true, adapter: "goal.reading.log", operations: ["add", "set"] },
  }),
  goals("goals.goal.current", "A measured goal's figure", { path: "goals[].current (measured goals)", type: "number", writability: "derived", operations: [], echo: { unsupportedReason: "Measured goals read their figure from the records they name (src/lib/goals.ts)." } }),
  goals("goals.milestone.done", "Goal milestone done", {
    path: "goals[].milestones[].doneOn",
    type: "boolean",
    operations: ["mark"],
    dateSemantics: "day",
    writer: WRITERS.goalMilestone,
    entity: { kind: "milestone", required: true },
    downstream: ["goal_measure", "performance_review_figures"],
    conflict: "toggle-state",
    idempotency: "state-check",
    echo: { interpretation: true, adapter: "goal.milestone.complete", operations: ["mark"] },
  }),
  goals("goals.milestone.definition", "Goal milestone title and due date", { path: "goals[].milestones[].title, dueOn" }),
  goals("goals.note", "Goal note", { path: "goals[].notes[]", type: "record-list", operations: ["append"], writer: WRITERS.goalNote, privacy: "sensitive" }),
  goals("goals.journalDates", "Journal days linked to a goal", { path: "goals[].journalDates", type: "reference-list", writability: "reference", operations: ["link"], writer: WRITERS.goalLinks, echo: { unsupportedReason: "Linking a day to a goal is recognised (a link request) but not proposed in Phase 01." } }),
  goals("goals.fileIds", "Files linked to a goal", { path: "goals[].fileIds", type: "reference-list", writability: "reference", operations: ["link"], writer: WRITERS.files }),
];

/* ── My Habits ─────────────────────────────────────────────── */

const habits = moduleFields("habits", "habits", { lookup: "habit-by-id", writer: WRITERS.habit, entity: { kind: "habit", required: true } });

const HABIT_FIELDS: FieldDefinition[] = [
  habits("habits.checkin", "A manual habit's check-in", {
    path: "habits[].log[date]",
    type: "boolean",
    operations: ["mark"],
    dateSemantics: "day",
    writer: WRITERS.habitCheckin,
    constraints: { rules: ["manual-or-hybrid-habits-only", "not-paused", "not-archived"] },
    downstream: ["goal_measure", "performance_review_figures", "coach_evidence"],
    conflict: "toggle-state",
    idempotency: "state-check",
    echo: { interpretation: true, adapter: "habit.checkin.set", operations: ["mark"] },
  }),
  habits("habits.override", "A day's correction", { path: "habits[].overrides[date]", type: "map", writer: WRITERS.habitOverride, dateSemantics: "day" }),
  habits("habits.habit.name", "Habit name", { path: "habits[].name", required: true }),
  habits("habits.habit.settings", "Habit description, icon and category", { path: "habits[].description, icon, category", constraints: { enumValues: HABIT_CATEGORY_VALUES } }),
  habits("habits.habit.source", "What a habit reads", { path: "habits[].source, metric, subjectId, allowManual, countFrom", type: "enum", constraints: { enumValues: [...HABIT_SOURCE_VALUES, ...HABIT_METRICS.map((m) => m.id)] } }),
  habits("habits.habit.schedule", "Habit schedule and target", { path: "habits[].schedule, target, remindAt", type: "map" }),
  habits("habits.archived", "Habit archived", { path: "habits[].archived", type: "boolean", writer: WRITERS.habitArchive }),
  habits("habits.pauses", "Habit pauses", { path: "habits[].pauses", type: "record-list", writer: WRITERS.habitPause }),
  habits("habits.evidence", "What a connected habit counts", { path: "derived by activityEvents (src/lib/habit-engine.ts)", type: "map", writability: "derived", operations: [], echo: { unsupportedReason: "Connected habits fill in from the records they read; Echo never ticks them." } }),
];

/* ── My Health (Life Dashboard) ────────────────────────────── */

const life = moduleFields("life", "lifeLog", {
  dateSemantics: "day",
  lookup: "life-by-date",
  writer: WRITERS.life,
  privacy: "health",
  conflict: "record-fingerprint",
  idempotency: "fingerprint-and-ledger",
});

const LIFE_DOWNSTREAM: DownstreamCode[] = ["habit_evidence", "goal_measure", "performance_review_figures"];

function lifeMetric(key: LifeNumberKey, canonical: "minute" | "km" | "liter" | "kg", accepted: string[], operations: ("add" | "set" | "unspecified")[], storageUnit?: string): FieldDefinition {
  const def = lifeDef(key);
  const scale = storageUnit === "hours" ? 60 : 1;
  return life(`life.${key}`, def.label, {
    path: `lifeLog[date].${key}`,
    ...(storageUnit ? { storageUnit } : {}),
    type: canonical === "minute" ? "duration" : "number",
    units: { canonical, accepted },
    operations: operations.includes("add") ? ["set", "add"] : ["set"],
    inputFormats: ["number", "number-words-en", "number-words-hi", "fraction-words"],
    constraints: { min: def.min * scale, max: def.max * scale, ...(def.integer ? { integer: true } : { decimals: 2 }), rules: ["date-not-in-future"] },
    downstream: LIFE_DOWNSTREAM,
    echo: { interpretation: true, adapter: "life.day.apply", operations },
  });
}

const LIFE_FIELDS: FieldDefinition[] = [
  lifeMetric("waterLiters", "liter", ["liter", "milliliter", "litre", "लीटर"], ["add", "set", "unspecified"]),
  lifeMetric("runKm", "km", ["km", "kilometre", "metre", "किलोमीटर"], ["add", "set", "unspecified"]),
  lifeMetric("walkKm", "km", ["km", "kilometre", "metre", "किलोमीटर"], ["add", "set", "unspecified"]),
  lifeMetric("exerciseMinutes", "minute", ["minute", "hour"], ["add", "set", "unspecified"]),
  lifeMetric("meditationMin", "minute", ["minute", "hour"], ["add", "set", "unspecified"]),
  lifeMetric("screenTimeMin", "minute", ["minute", "hour"], ["add", "set", "unspecified"]),
  lifeMetric("deepWorkHours", "minute", ["minute", "hour"], ["add", "set", "unspecified"], "hours"),
  lifeMetric("weightKg", "kg", ["kg", "kilogram"], ["set", "unspecified"]),
  life("life.exerciseType", "Exercise type", { path: "lifeLog[date].exerciseType", type: "enum", constraints: { enumValues: EXERCISE_TYPES }, inputFormats: ["enum-word"], echo: { interpretation: true, adapter: "life.day.apply", operations: ["set"] } }),
  life("life.sleepHours", "Time asleep", {
    path: "lifeLog[date].sleepHours",
    storageUnit: "hours",
    type: "duration",
    units: { canonical: "minute", accepted: ["minute", "hour"] },
    dateSemantics: "night",
    constraints: { min: lifeDef("sleepHours").min * 60, max: MAX_SLEEP_HOURS * 60, decimals: 2, rules: ["not-more-than-time-in-bed"] },
    writer: WRITERS.sleep,
    downstream: ["habit_evidence", "goal_measure", "performance_review_figures", "journal_sleep_mirrored"],
    echo: { interpretation: true, adapter: "life.day.apply", operations: ["set"] },
  }),
  life("life.bedtime", "Bedtime", {
    path: "lifeLog[date].bedtime",
    type: "clock",
    units: { canonical: "clock", accepted: ["HH:MM", "am/pm", "baje"] },
    inputFormats: ["clock-time"],
    dateSemantics: "night",
    constraints: { rules: ["valid-night", "at-most-18h-in-bed"] },
    writer: WRITERS.sleep,
    downstream: ["journal_sleep_mirrored", "sleep_hours_derived", "habit_evidence"],
    related: ["life.wakeTime", "life.sleepHours"],
    echo: { interpretation: true, adapter: "life.day.apply", operations: ["set"] },
  }),
  life("life.wakeTime", "Wake-up", {
    path: "lifeLog[date].wakeTime",
    type: "clock",
    units: { canonical: "clock", accepted: ["HH:MM", "am/pm", "baje"] },
    inputFormats: ["clock-time"],
    dateSemantics: "night",
    constraints: { rules: ["valid-night", "at-most-18h-in-bed"] },
    writer: WRITERS.sleep,
    downstream: ["journal_sleep_mirrored", "sleep_hours_derived", "habit_evidence"],
    related: ["life.bedtime", "life.sleepHours"],
    echo: { interpretation: true, adapter: "life.day.apply", operations: ["set"] },
  }),
  life("life.sleepQuality", "Sleep quality", { path: "lifeLog[date].sleepQuality", type: "rating", units: { canonical: "rating", accepted: ["1-5"] }, constraints: { min: 1, max: 5, integer: true }, dateSemantics: "night", writer: WRITERS.sleep, echo: { interpretation: true, adapter: "life.day.apply", operations: ["set"] } }),
  life("life.note", "A line about the day", { path: "lifeLog[date].note", constraints: { maxLength: 280 }, privacy: "sensitive" }),
  life("life.fileIds", "Files linked to a day", { path: "lifeLog[date].fileIds", type: "reference-list", writability: "reference", operations: ["link"], writer: WRITERS.files }),
  life("life.sleepMeta", "Where the night's times came from", { path: "lifeLog[date].sleepHoursSource, sleepTimezone", writability: "derived", operations: [] }),
];

/* ── Mock Analytics ────────────────────────────────────────── */

const mocks = moduleFields("mocks", "mocks", { writer: WRITERS.mock, dateSemantics: "any-date" });
const MOCK_FIELDS: FieldDefinition[] = [
  mocks("mocks.test.identity", "Mock name, date, type and provider", { path: "mocks[].name, date, type, category, provider", required: true, type: "enum", constraints: { enumValues: MOCK_TYPES } }),
  mocks("mocks.test.marks", "Mock marks", { path: "mocks[].score, max, attempted, correct, wrong, unattempted, negative", type: "number", echo: { unsupportedReason: "A mock's score is worked out from its sections and negative marking by the composer; Echo recognises the module only." } }),
  mocks("mocks.test.marking", "Mock marking scheme and time", { path: "mocks[].markPerQ, negPerWrong, durationMin, timeTakenMin", type: "number" }),
  mocks("mocks.test.sections", "Mock sections", { path: "mocks[].sections[]", type: "record-list" }),
  mocks("mocks.test.notes", "Mock notes and weak areas", { path: "mocks[].notes, weakAreas", type: "text-list", privacy: "sensitive" }),
];

/* ── Mistake Tracker ───────────────────────────────────────── */

const mistakes = moduleFields("mistakes", "mistakes", { writer: WRITERS.mistake, dateSemantics: "any-date" });
const MISTAKE_FIELDS: FieldDefinition[] = [
  mistakes("mistakes.mistake.where", "Mistake date, subject and topic", { path: "mistakes[].date, subjectId, topic", required: true, entity: { kind: "subject", required: true } }),
  mistakes("mistakes.mistake.category", "Error category", { path: "mistakes[].category", type: "enum", constraints: { enumValues: MISTAKE_CATEGORIES } }),
  mistakes("mistakes.mistake.content", "Question, answers and explanation", { path: "mistakes[].question, userAnswer, correctAnswer, explanation, source" }),
  mistakes("mistakes.mistake.status", "Mistake status", { path: "mistakes[].status", type: "enum", constraints: { enumValues: MISTAKE_STATUS_VALUES }, writer: store("setMistakeStatus") }),
  mistakes("mistakes.mistake.review", "Mistake review", { path: "mistakes[].reviewCount, lastReviewed, nextReview, intervalDays", writability: "derived", operations: [], writer: WRITERS.mistakeReview }),
];

/* ── Current Affairs ───────────────────────────────────────── */

const ca = moduleFields("currentAffairs", "currentAffairs", { writer: WRITERS.currentAffair, dateSemantics: "any-date" });
const CA_FIELDS: FieldDefinition[] = [
  ca("currentAffairs.item.content", "Headline, source and summary", { path: "currentAffairs[].date, title, source, summary", required: true }),
  ca("currentAffairs.item.category", "Category", { path: "currentAffairs[].category", type: "enum", constraints: { enumValues: CA_CATEGORY_VALUES } }),
  ca("currentAffairs.item.tags", "Tags and relevance", { path: "currentAffairs[].tags, prelimsRelevant, mainsRelevant, linkedSubjectId", type: "text-list" }),
  ca("currentAffairs.item.bookmarked", "Bookmarked", { path: "currentAffairs[].bookmarked", type: "boolean", writer: WRITERS.bookmark }),
];

/* ── Library ───────────────────────────────────────────────── */

const library = moduleFields("library", "books", { lookup: "book-by-id", writer: WRITERS.book, entity: { kind: "book", required: true } });
const LIBRARY_FIELDS: FieldDefinition[] = [
  library("library.book.currentPage", "Current page", {
    path: "books[].currentPage",
    type: "integer",
    units: { canonical: "page", accepted: ["page", "pages", "panna", "पन्ने"] },
    operations: ["set", "add"],
    inputFormats: ["number", "number-words-en", "number-words-hi"],
    constraints: { min: 0, integer: true, rules: ["at-most-total-pages"] },
    writer: WRITERS.bookProgress,
    downstream: ["book_status", "goal_measure"],
    idempotency: "absolute-value",
    echo: { interpretation: true, adapter: "book.progress.set", operations: ["add", "set"] },
  }),
  library("library.book.details", "Title, author, subject and pages", { path: "books[].title, author, subjectId, paper, totalPages, isStandard", required: true }),
  library("library.book.status", "Reading status", { path: "books[].status", type: "enum", constraints: { enumValues: BOOK_STATUS_VALUES } }),
  library("library.book.rating", "Book rating and dates", { path: "books[].rating, startedOn, finishedOn", type: "rating" }),
];

/* ── Personal Diary ────────────────────────────────────────── */

const diary = moduleFields("diary", "reflections", { writer: WRITERS.diary, privacy: "private", lookup: "none" });
const DIARY_FIELDS: FieldDefinition[] = [
  diary("diary.entry.content", "Diary entry", {
    path: "reflections[].content (new entry)",
    type: "text",
    operations: ["create"],
    inputFormats: ["free-text"],
    constraints: { maxLength: 4000, rules: ["explicit-diary-request", "diary-permission"] },
    dateSemantics: "day",
    conflict: "not-applicable",
    idempotency: "ledger-and-deterministic-id",
    echo: { interpretation: true, adapter: "diary.entry.create", operations: ["append"] },
  }),
  diary("diary.entry.details", "Diary title, prompt, tags and category", { path: "reflections[].title, prompt, tags, category", constraints: { enumValues: DIARY_CATEGORIES } }),
  diary("diary.entry.flags", "Pinned and important", { path: "reflections[].pinned, important", type: "boolean", writer: WRITERS.diaryFlag }),
  diary("diary.entry.fileIds", "Diary files", { path: "reflections[].fileIds", type: "reference-list", writability: "reference" }),
];

/* ── Performance Review ────────────────────────────────────── */

const reviews = moduleFields("reviews", "reviews", { writer: WRITERS.review, privacy: "sensitive" });
const REVIEW_FIELDS: FieldDefinition[] = [
  reviews("reviews.review.period", "Review type and period", { path: "reviews[].type, periodLabel, startDate, endDate", type: "enum", constraints: { enumValues: REVIEW_TYPE_VALUES } }),
  reviews("reviews.review.answers", "Review answers", { path: "reviews[].answers, rating, wins, struggles, lessons, nextFocus", type: "map" }),
  reviews("reviews.review.status", "Draft or completed", { path: "reviews[].status", type: "enum", constraints: { enumValues: ["draft", "completed"] } }),
  reviews("reviews.review.snapshot", "A completed review's figures", { path: "reviews[].snapshot", type: "map", writability: "derived", operations: [] }),
];

/* ── Knowledge Graph ───────────────────────────────────────── */

const graph = moduleFields("knowledgeGraph", "topicLinks", { writer: WRITERS.topicLink });
const GRAPH_FIELDS: FieldDefinition[] = [
  graph("knowledgeGraph.link", "A link between two topics", { path: "topicLinks[].source, target, relation", type: "reference", writability: "reference", operations: ["link", "remove"], entity: { kind: "topic", required: true } }),
];

/* ── Profile and preferences (read to interpret, never written) ─ */

const profile = moduleFields("profile", "profile", { writer: WRITERS.profile, lookup: "profile" });
const PROFILE_FIELDS: FieldDefinition[] = [
  profile("profile.preferences", "Time zone, week start, clock and tracked readings", { path: "profile.timezone, weekStart, timeFormat, lifeFields", writability: "context", echo: { unsupportedReason: "Read to interpret dates, times and which readings are tracked; Echo never changes settings." } }),
  profile("profile.identity", "Name, exam and targets", { path: "profile.name, tagline, mission, targetExam, examDate, attemptNumber, optionalSubject, startDate, dailyHourTarget", writability: "direct" }),
  profile("profile.sleepTarget", "Sleep target", { path: "profile.sleepTarget", type: "clock", privacy: "health" }),
];

export const FIELD_REGISTRY: readonly FieldDefinition[] = [
  ...JOURNAL_FIELDS,
  ...SUBJECT_FIELDS,
  ...REVISION_FIELDS,
  ...ROADMAP_FIELDS,
  ...GOAL_FIELDS,
  ...HABIT_FIELDS,
  ...LIFE_FIELDS,
  ...MOCK_FIELDS,
  ...MISTAKE_FIELDS,
  ...CA_FIELDS,
  ...LIBRARY_FIELDS,
  ...DIARY_FIELDS,
  ...REVIEW_FIELDS,
  ...GRAPH_FIELDS,
  ...PROFILE_FIELDS,
];
