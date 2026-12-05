import type {
  Book,
  BookRead,
  CARef,
  CoachBriefingRecord,
  CoachDecision,
  CurrentAffair,
  EchoAccountData,
  EchoAlias,
  EchoReceipt,
  ExerciseLog,
  FileRecord,
  Goal,
  GoalMilestone,
  GoalNote,
  GoalProgressEntry,
  Habit,
  HabitOverride,
  HabitPause,
  JournalEntry,
  LifeEntry,
  Milestone,
  Mistake,
  MockRef,
  MockSection,
  MockTest,
  PlanItem,
  PlanReview,
  Profile,
  Reflection,
  Review,
  RevisionItem,
  RevisionSession,
  RoadmapPlan,
  SelectionStage,
  SleepLog,
  SleepTarget,
  StudyBlock,
  Subject,
  Topic,
  TopicCompletion,
  TopicLink,
} from "@/lib/types";
import type { SnapshotKey, Writability } from "./types";

/* ════════════════════════════════════════════════════════════════
   THE FIELD AUDIT
   Every property of every record type in lib/types.ts, classified.
   Each table is typed as exactly the keys of its type, so adding a
   property to a record (or removing one) fails `tsc` until the audit
   says what it is: a registered field (by id) or a property that isn't
   a destination (an id, a derived figure, a legacy field...).
   tests/echo-registry.test.ts checks that every id named here exists in
   the registry, and that every registered field is audited.
   ════════════════════════════════════════════════════════════════ */

export type AuditEntry = string | { class: Exclude<Writability, "direct" | "reference">; note: string };
type Audit<T> = { [K in keyof Required<T>]: AuditEntry };

const id = (note = "The record's id."): AuditEntry => ({ class: "identity", note });
const derived = (note: string): AuditEntry => ({ class: "derived", note });
const legacy = (note: string): AuditEntry => ({ class: "legacy", note });
const system = (note: string): AuditEntry => ({ class: "system", note });
const context = (note: string): AuditEntry => ({ class: "context", note });

export const PROFILE_AUDIT: Audit<Profile> = {
  name: "profile.identity",
  tagline: "profile.identity",
  mission: "profile.identity",
  targetExam: "profile.identity",
  examDate: "profile.identity",
  attemptNumber: "profile.identity",
  optionalSubject: "profile.identity",
  startDate: "profile.identity",
  dailyHourTarget: "profile.identity",
  timezone: "profile.preferences",
  weekStart: "profile.preferences",
  lifeFields: "profile.preferences",
  sleepTarget: "profile.sleepTarget",
  timeFormat: "profile.preferences",
  onboardedAt: system("Set when first-run setup finishes."),
  tourSeenAt: system("Set when the feature tour was first closed."),
  walkthroughs: system("Walkthrough progress, written by the walkthrough provider."),
  discover: system("Discover exploration progress, written by the Discover workspace (lib/discover/progress). Echo never writes it."),
  crashReports: context("A privacy setting; Echo never changes settings."),
  // Phase 03: Echo's own data for the account (personal words and receipts).
  echo: "profile.echo.aliases",
  focus: system("Project Focus: its preferences and finished sessions, written by Focus Mode (lib/focus). Echo never writes them."),
};

export const ECHO_DATA_AUDIT: Audit<EchoAccountData> = {
  v: system("The format of Echo's account data."),
  aliases: "profile.echo.aliases",
  receipts: "profile.echo.receipts",
};

export const ECHO_ALIAS_AUDIT: Audit<EchoAlias> = {
  id: id("One per phrase and kind, so devices merge the same alias."),
  phrase: "profile.echo.aliases",
  kind: "profile.echo.aliases",
  recordId: "profile.echo.aliases",
  at: system("When the person confirmed it."),
};

export const ECHO_RECEIPT_AUDIT: Audit<EchoReceipt> = {
  id: "profile.echo.receipts",
  at: "profile.echo.receipts",
  r: "profile.echo.receipts",
  f: "profile.echo.receipts",
  b: "profile.echo.receipts",
  a: "profile.echo.receipts",
  c: "profile.echo.receipts",
  u: "profile.echo.receipts",
};

export const SLEEP_TARGET_AUDIT: Audit<SleepTarget> = { bedtime: "profile.sleepTarget", wakeTime: "profile.sleepTarget" };

export const SUBJECT_AUDIT: Audit<Subject> = {
  id: id(),
  name: "subjects.subject.name",
  paper: "subjects.subject.paper",
  description: "subjects.subject.description",
  weightage: "subjects.subject.weightage",
  topics: "subjects.topic.name",
};

export const TOPIC_AUDIT: Audit<Topic> = {
  id: id("Stable topic id (`<subject>-t<n>` or customTopicId)."),
  name: "subjects.topic.name",
  status: "subjects.topic.status",
  confidence: "subjects.topic.confidence",
  revisionCount: "subjects.topic.revisionCount",
  lastTouched: "subjects.topic.lastTouched",
};

export const JOURNAL_AUDIT: Audit<JournalEntry> = {
  id: id("Journal ids are unique; days are matched by date."),
  date: "journal.date",
  wakeTime: "journal.sleepTimes",
  sleepTime: "journal.sleepTimes",
  blocks: "journal.study.minutes",
  totalHours: "journal.totalHours",
  completedTopics: "journal.completedTopics",
  topicsCompleted: legacy("Free-text topics from before syllabus links; never written."),
  booksStudied: "journal.booksStudied",
  revisionSessions: "journal.revisionSessions",
  mocksAttempted: "journal.mocksAttempted",
  currentAffairs: "journal.currentAffairs",
  mood: "journal.mood",
  energy: "journal.energy",
  motivation: "journal.motivation",
  focus: "journal.focus",
  wins: "journal.wins",
  failures: "journal.failures",
  lessons: "journal.lessons",
  highlights: "journal.highlights",
  reflection: "journal.reflection",
  tags: "journal.tags",
  fileIds: "journal.fileIds",
  attachments: legacy("Base64 photos from before files; never created."),
  tasksPlanned: legacy("Planning counts from an early version."),
  tasksDone: legacy("Planning counts from an early version."),
  focusCredits: system("Focus sessions credited to the day, written with their minutes by Focus Mode (lib/focus/credit.ts)."),
};

export const STUDY_BLOCK_AUDIT: Audit<StudyBlock> = {
  subjectId: "journal.study.subject",
  hours: "journal.study.minutes",
  topics: "journal.study.topics",
};

export const TOPIC_COMPLETION_AUDIT: Audit<TopicCompletion> = {
  id: id("`tc_<topicId>` for syllabus topics."),
  name: "journal.completedTopics",
  subjectId: "journal.completedTopics",
  topicId: "journal.completedTopics",
};

export const BOOK_READ_AUDIT: Audit<BookRead> = {
  bookId: "journal.booksStudied",
  title: "journal.booksStudied",
  fromPage: "journal.booksStudied",
  toPage: "journal.booksStudied",
};

export const REVISION_SESSION_AUDIT: Audit<RevisionSession> = {
  subjectId: "journal.revisionSessions",
  topic: "journal.revisionSessions",
  minutes: "journal.revisionSessions",
  revisionItemId: "journal.revisionSessions",
  recalled: "journal.revisionSessions",
};

export const MOCK_REF_AUDIT: Audit<MockRef> = {
  mockId: "journal.mocksAttempted",
  name: "journal.mocksAttempted",
  score: "journal.mocksAttempted",
  max: "journal.mocksAttempted",
};

export const CA_REF_AUDIT: Audit<CARef> = {
  caId: "journal.currentAffairs",
  title: "journal.currentAffairs",
  source: "journal.currentAffairs",
};

export const MOCK_AUDIT: Audit<MockTest> = {
  id: id(),
  date: "mocks.test.identity",
  name: "mocks.test.identity",
  type: "mocks.test.identity",
  category: "mocks.test.identity",
  provider: "mocks.test.identity",
  score: "mocks.test.marks",
  max: "mocks.test.marks",
  attempted: "mocks.test.marks",
  correct: "mocks.test.marks",
  wrong: "mocks.test.marks",
  unattempted: "mocks.test.marks",
  negative: "mocks.test.marks",
  markPerQ: "mocks.test.marking",
  negPerWrong: "mocks.test.marking",
  durationMin: "mocks.test.marking",
  timeTakenMin: "mocks.test.marking",
  sections: "mocks.test.sections",
  notes: "mocks.test.notes",
  weakAreas: "mocks.test.notes",
};

export const MOCK_SECTION_AUDIT: Audit<MockSection> = {
  name: "mocks.test.sections",
  questions: "mocks.test.sections",
  attempted: "mocks.test.sections",
  correct: "mocks.test.sections",
  wrong: "mocks.test.sections",
  score: "mocks.test.sections",
  max: "mocks.test.sections",
  timeSpent: "mocks.test.sections",
};

export const REVISION_AUDIT: Audit<RevisionItem> = {
  id: id("`rev_topic_<topicId>` for syllabus topics."),
  subjectId: "revision.item.create",
  topicId: "revision.item.create",
  topic: "revision.item.create",
  addedOn: "revision.item.create",
  lastRevised: "revision.item.ladder",
  nextDue: "revision.item.schedule",
  intervalDays: "revision.item.ladder",
  repetitions: "revision.item.ladder",
  confidence: "revision.item.ladder",
  passes: "revision.item.passes",
  // "confirmed" by a pass on the Revision page; "journal" entries are kept by journalRevisionChanges.
  journalPasses: "revision.item.review",
};

export const CURRENT_AFFAIR_AUDIT: Audit<CurrentAffair> = {
  id: id(),
  date: "currentAffairs.item.content",
  title: "currentAffairs.item.content",
  source: "currentAffairs.item.content",
  category: "currentAffairs.item.category",
  tags: "currentAffairs.item.tags",
  summary: "currentAffairs.item.content",
  prelimsRelevant: "currentAffairs.item.tags",
  mainsRelevant: "currentAffairs.item.tags",
  linkedSubjectId: "currentAffairs.item.tags",
  bookmarked: "currentAffairs.item.bookmarked",
};

export const MISTAKE_AUDIT: Audit<Mistake> = {
  id: id(),
  date: "mistakes.mistake.where",
  subjectId: "mistakes.mistake.where",
  topic: "mistakes.mistake.where",
  category: "mistakes.mistake.category",
  question: "mistakes.mistake.content",
  userAnswer: "mistakes.mistake.content",
  correctAnswer: "mistakes.mistake.content",
  explanation: "mistakes.mistake.content",
  source: "mistakes.mistake.content",
  status: "mistakes.mistake.status",
  reviewCount: "mistakes.mistake.review",
  lastReviewed: "mistakes.mistake.review",
  nextReview: "mistakes.mistake.review",
  intervalDays: "mistakes.mistake.review",
};

export const HABIT_AUDIT: Audit<Habit> = {
  id: id(),
  name: "habits.habit.name",
  cadence: legacy("Kept in step with `schedule` for older devices."),
  icon: "habits.habit.settings",
  createdOn: system("Stamped when the habit is created."),
  targetPerWeek: legacy("Kept in step with `schedule` for older devices."),
  archived: "habits.archived",
  log: "habits.checkin",
  description: "habits.habit.settings",
  category: "habits.habit.settings",
  schedule: "habits.habit.schedule",
  source: "habits.habit.source",
  metric: "habits.habit.source",
  target: "habits.habit.schedule",
  subjectId: "habits.habit.source",
  allowManual: "habits.habit.source",
  countFrom: "habits.habit.source",
  overrides: "habits.override",
  pauses: "habits.pauses",
  remindAt: "habits.habit.schedule",
};

export const HABIT_OVERRIDE_AUDIT: Audit<HabitOverride> = { kind: "habits.override", value: "habits.override", at: system("When the correction was made.") };
export const HABIT_PAUSE_AUDIT: Audit<HabitPause> = { from: "habits.pauses", to: "habits.pauses" };

export const SLEEP_LOG_AUDIT: Audit<SleepLog> = {
  id: legacy("Retired sleep list; nights are on the Life Dashboard."),
  date: legacy("Retired sleep list."),
  hours: legacy("Retired sleep list."),
  quality: legacy("Retired sleep list."),
  bedtime: legacy("Retired sleep list."),
  wakeup: legacy("Retired sleep list."),
};

export const EXERCISE_LOG_AUDIT: Audit<ExerciseLog> = {
  id: legacy("Retired exercise list; exercise is on the Life Dashboard."),
  date: legacy("Retired exercise list."),
  type: legacy("Retired exercise list."),
  minutes: legacy("Retired exercise list."),
  intensity: legacy("Retired exercise list."),
  note: legacy("Retired exercise list."),
};

export const LIFE_AUDIT: Audit<LifeEntry> = {
  id: id("`life-<date>`."),
  date: id("One record per day."),
  sleepHours: "life.sleepHours",
  sleepHoursSource: "life.sleepMeta",
  sleepQuality: "life.sleepQuality",
  bedtime: "life.bedtime",
  sleepTimezone: "life.sleepMeta",
  wakeTime: "life.wakeTime",
  walkKm: "life.walkKm",
  runKm: "life.runKm",
  exerciseMinutes: "life.exerciseMinutes",
  exerciseType: "life.exerciseType",
  waterLiters: "life.waterLiters",
  meditationMin: "life.meditationMin",
  weightKg: "life.weightKg",
  screenTimeMin: "life.screenTimeMin",
  deepWorkHours: "life.deepWorkHours",
  note: "life.note",
  fileIds: "life.fileIds",
};

export const GOAL_AUDIT: Audit<Goal> = {
  id: id(),
  title: "goals.goal.title",
  horizon: "goals.goal.horizon",
  metricLabel: "goals.goal.target",
  target: "goals.goal.target",
  current: "goals.goal.current",
  unit: "goals.goal.target",
  deadline: "goals.goal.deadline",
  status: "goals.goal.status",
  createdOn: system("Stamped when the goal is created."),
  linkedSubjectId: "goals.goal.linkedSubjectId",
  metric: "goals.goal.metric",
  category: "goals.goal.category",
  priority: "goals.goal.category",
  completedOn: derived("Set and cleared with the status."),
  milestones: "goals.milestone.done",
  progressLog: "goals.reading",
  notes: "goals.note",
  journalDates: "goals.journalDates",
  fileIds: "goals.fileIds",
};

export const GOAL_MILESTONE_AUDIT: Audit<GoalMilestone> = {
  id: id(),
  title: "goals.milestone.definition",
  dueOn: "goals.milestone.definition",
  doneOn: "goals.milestone.done",
};

export const GOAL_PROGRESS_AUDIT: Audit<GoalProgressEntry> = {
  id: id(),
  date: "goals.reading",
  value: "goals.reading",
  note: "goals.reading",
};

export const GOAL_NOTE_AUDIT: Audit<GoalNote> = { id: id(), date: "goals.note", text: "goals.note" };

export const BOOK_AUDIT: Audit<Book> = {
  id: id(),
  title: "library.book.details",
  author: "library.book.details",
  subjectId: "library.book.details",
  paper: "library.book.details",
  totalPages: "library.book.details",
  currentPage: "library.book.currentPage",
  status: "library.book.status",
  rating: "library.book.rating",
  startedOn: "library.book.dates",
  finishedOn: "library.book.dates",
  isStandard: "library.book.details",
};

export const MILESTONE_AUDIT: Audit<Milestone> = {
  id: legacy("The Milestone Timeline is retired; kept as it was."),
  date: legacy("Retired."),
  title: legacy("Retired."),
  type: legacy("Retired."),
  description: legacy("Retired."),
  pinned: legacy("Retired."),
};

export const REFLECTION_AUDIT: Audit<Reflection> = {
  id: id(),
  date: "diary.entry.content",
  prompt: "diary.entry.details",
  content: "diary.entry.content",
  mood: legacy("Older reflections asked for a mood."),
  gratitude: legacy("Older reflections asked for gratitude notes."),
  title: "diary.entry.details",
  tags: "diary.entry.details",
  category: "diary.entry.details",
  pinned: "diary.entry.flags",
  important: "diary.entry.flags",
  fileIds: "diary.entry.fileIds",
  createdAt: system("Stamped by saveDiaryEntry."),
  updatedAt: system("Stamped by saveDiaryEntry."),
};

export const REVIEW_AUDIT: Audit<Review> = {
  id: id(),
  type: "reviews.review.period",
  periodLabel: "reviews.review.period",
  startDate: "reviews.review.period",
  endDate: "reviews.review.period",
  totalHours: legacy("Figures typed into reviews before snapshots."),
  mocksTaken: legacy("Figures typed into reviews before snapshots."),
  rating: "reviews.review.answers",
  wins: "reviews.review.answers",
  struggles: "reviews.review.answers",
  lessons: "reviews.review.answers",
  nextFocus: "reviews.review.answers",
  status: "reviews.review.status",
  answers: "reviews.review.answers",
  snapshot: "reviews.review.snapshot",
  createdAt: system("Stamped by upsertReview."),
  updatedAt: system("Stamped by upsertReview."),
  completedAt: system("Stamped when the review is completed."),
};

export const TOPIC_LINK_AUDIT: Audit<TopicLink> = {
  id: id(),
  source: "knowledgeGraph.link",
  target: "knowledgeGraph.link",
  relation: "knowledgeGraph.link",
  createdOn: system("Stamped by addTopicLink."),
};

export const SELECTION_AUDIT: Audit<SelectionStage> = {
  id: legacy("The Selection Archive is retired; kept as it was."),
  name: legacy("Retired."),
  attempt: legacy("Retired."),
  status: legacy("Retired."),
  date: legacy("Retired."),
  score: legacy("Retired."),
  notes: legacy("Retired."),
};

export const FILE_AUDIT: Audit<FileRecord> = {
  id: id(),
  sha256: system("Content hash of the uploaded bytes."),
  path: system("Storage path, `<user id>/<sha256>`."),
  name: system("The uploaded file's name."),
  type: system("MIME type."),
  size: system("Bytes stored."),
  width: system("Image width."),
  height: system("Image height."),
  addedAt: system("When it was first attached."),
};

export const PLAN_AUDIT: Audit<RoadmapPlan> = {
  id: id(),
  level: "roadmap.plan.period",
  title: "roadmap.plan.title",
  year: "roadmap.plan.period",
  start: "roadmap.plan.period",
  end: "roadmap.plan.period",
  parentId: "roadmap.plan.parentId",
  focus: "roadmap.plan.focus",
  objectives: "roadmap.plan.objectives",
  outcomes: "roadmap.plan.outcomes",
  notes: "roadmap.plan.notes",
  goalIds: "roadmap.plan.goalIds",
  items: "roadmap.item.title",
  review: "roadmap.review",
  archivedAt: "roadmap.plan.archived",
  createdAt: system("Stamped when the plan is created."),
  updatedAt: system("Stamped on every save."),
};

export const PLAN_ITEM_AUDIT: Audit<PlanItem> = {
  id: id(),
  kind: "roadmap.item.kind",
  title: "roadmap.item.title",
  description: "roadmap.item.details",
  priority: "roadmap.item.priority",
  targetDate: "roadmap.item.targetDate",
  status: "roadmap.item.status",
  subjectId: "roadmap.item.links",
  category: "roadmap.item.details",
  goalId: "roadmap.item.links",
  goalMilestoneId: "roadmap.item.links",
  notes: "roadmap.item.details",
  completedAt: "roadmap.item.completedOn",
  completedOn: "roadmap.item.completedOn",
  journalDates: "roadmap.item.journalDates",
  carriedFrom: system("Set by carryForward."),
  carriedTo: system("Set by carryForward."),
  createdAt: system("Stamped when the item is created."),
};

export const PLAN_REVIEW_AUDIT: Audit<PlanReview> = {
  wentWell: "roadmap.review",
  improve: "roadmap.review",
  nextPriorities: "roadmap.review",
  reviewedAt: system("Stamped by savePlanReview."),
  snapshot: derived("The period's evidence, built by buildPlanReviewSnapshot."),
};

export const COACH_DECISION_AUDIT: Audit<CoachDecision> = {
  id: system("Study Coach history."),
  recId: system("Study Coach history."),
  status: system("Study Coach history."),
  title: system("Study Coach history."),
  fingerprint: system("Study Coach history."),
  at: system("Study Coach history."),
  changes: system("Study Coach history."),
};

export const COACH_BRIEFING_AUDIT: Audit<CoachBriefingRecord> = {
  id: system("Study Coach briefings."),
  date: system("Study Coach briefings."),
  headlines: system("Study Coach briefings."),
};

/** The synced snapshot, list by list (SNAPSHOT_KEYS in lib/store.ts). */
export const SNAPSHOT_AUDIT: Record<SnapshotKey, AuditEntry> = {
  profile: context("Preferences read to interpret dates and times; see PROFILE_AUDIT."),
  subjects: "subjects.subject.name",
  journal: "journal.date",
  mocks: "mocks.test.identity",
  revisions: "revision.item.create",
  currentAffairs: "currentAffairs.item.content",
  mistakes: "mistakes.mistake.where",
  habits: "habits.habit.name",
  sleep: legacy("Retired sleep list."),
  exercise: legacy("Retired exercise list."),
  lifeLog: "life.waterLiters",
  goals: "goals.goal.title",
  books: "library.book.details",
  milestones: legacy("Retired Milestone Timeline."),
  reflections: "diary.entry.content",
  reviews: "reviews.review.period",
  topicLinks: "knowledgeGraph.link",
  selection: legacy("Retired Selection Archive."),
  accomplished: derived("Marked when a day's first journal entry is saved (commitJournalEntry)."),
  files: system("Uploaded file descriptions; see FILE_AUDIT."),
  plans: "roadmap.plan.period",
  coach: system("Study Coach history."),
  themeMode: context("Appearance setting."),
  reduceTransparency: context("Appearance setting."),
  lastSleepPrompt: system("The morning check-in already answered."),
  notify: context("Notification preferences."),
  notifyState: system("Read and dismissed notices."),
};

/** Every audit table, named by the type it covers. */
export const FIELD_AUDIT = {
  Profile: PROFILE_AUDIT,
  SleepTarget: SLEEP_TARGET_AUDIT,
  Subject: SUBJECT_AUDIT,
  Topic: TOPIC_AUDIT,
  JournalEntry: JOURNAL_AUDIT,
  StudyBlock: STUDY_BLOCK_AUDIT,
  TopicCompletion: TOPIC_COMPLETION_AUDIT,
  BookRead: BOOK_READ_AUDIT,
  RevisionSession: REVISION_SESSION_AUDIT,
  MockRef: MOCK_REF_AUDIT,
  CARef: CA_REF_AUDIT,
  MockTest: MOCK_AUDIT,
  MockSection: MOCK_SECTION_AUDIT,
  RevisionItem: REVISION_AUDIT,
  CurrentAffair: CURRENT_AFFAIR_AUDIT,
  Mistake: MISTAKE_AUDIT,
  Habit: HABIT_AUDIT,
  HabitOverride: HABIT_OVERRIDE_AUDIT,
  HabitPause: HABIT_PAUSE_AUDIT,
  SleepLog: SLEEP_LOG_AUDIT,
  ExerciseLog: EXERCISE_LOG_AUDIT,
  LifeEntry: LIFE_AUDIT,
  Goal: GOAL_AUDIT,
  GoalMilestone: GOAL_MILESTONE_AUDIT,
  GoalProgressEntry: GOAL_PROGRESS_AUDIT,
  GoalNote: GOAL_NOTE_AUDIT,
  Book: BOOK_AUDIT,
  Milestone: MILESTONE_AUDIT,
  Reflection: REFLECTION_AUDIT,
  Review: REVIEW_AUDIT,
  TopicLink: TOPIC_LINK_AUDIT,
  SelectionStage: SELECTION_AUDIT,
  FileRecord: FILE_AUDIT,
  RoadmapPlan: PLAN_AUDIT,
  PlanItem: PLAN_ITEM_AUDIT,
  PlanReview: PLAN_REVIEW_AUDIT,
  CoachDecision: COACH_DECISION_AUDIT,
  CoachBriefingRecord: COACH_BRIEFING_AUDIT,
  EchoAccountData: ECHO_DATA_AUDIT,
  EchoAlias: ECHO_ALIAS_AUDIT,
  EchoReceipt: ECHO_RECEIPT_AUDIT,
  Snapshot: SNAPSHOT_AUDIT,
} as const;
