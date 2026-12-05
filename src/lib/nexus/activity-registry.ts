import type { GoalMetric, HabitMetric } from "../types";

/* ════════════════════════════════════════════════════════════════
   PROJECT NEXUS — the activity registry
   Every measurable activity DoOrDie keeps, described once: the record
   that owns it (the only source of truth), the day it counts on, its
   unit, how each engine adds it up, which goal and habit metrics read
   it, how it relates to the Roadmap, where its values come from, the
   permission it needs and what a correction does.

   This is a description, not a second store or a second calculation:
   the numbers are always worked out by the engines that already own
   them (the Goals Engine in lib/goals.ts, the Habit Engine in
   lib/habit-engine.ts), from the records named here, with the shared
   reading rules in nexus/readings.ts. Tests hold this list to the
   engines (tests/nexus-goals.test.ts), so a metric can't be described
   here and missing there, or the other way round.
   ════════════════════════════════════════════════════════════════ */

export type ActivityArea = "study" | "learning" | "revision" | "health" | "mocks" | "mistakes" | "currentAffairs" | "library" | "roadmap" | "reflection";

export interface ActivityDefinition {
  /** Stable identity, never reused. */
  id: string;
  name: string;
  area: ActivityArea;
  /** The record that owns the value: nothing else is authoritative. */
  source: { module: string; record: string; field: string; href: string };
  /** The day a value counts on. */
  effectiveDate: string;
  /** The unit it is kept and measured in. */
  unit: string;
  /** How a period of it adds up, for goals and for habits, each said plainly. */
  aggregation: { goals: string; habits: string };
  /** The record a value can belong to, beyond the day. */
  entity: "subject" | "topic" | "book" | "plan item" | null;
  /** The goal metrics that read it (lib/goals.ts GOAL_METRICS). */
  goalMetrics: GoalMetric[];
  /** The habit metrics that read it (lib/habit-engine.ts HABIT_METRICS). */
  habitMetrics: HabitMetric[];
  /** How the Roadmap relates to it. */
  roadmap: string;
  /** Where values come from. */
  provenance: string[];
  /** What has to be allowed before Echo reads or writes it. */
  permission: "none" | "health" | "diary";
  /** What correcting or deleting the source does to everything that reads it. */
  correction: string;
  /** What it can't do, said plainly, when there is something. */
  limitation?: string;
}

const LIFE_CORRECTION =
  "The day holds one value. Correcting it replaces the value, so every goal and habit reading the day moves to the new figure; clearing it or deleting the day removes the day's contribution everywhere. Nothing keeps a copy.";

export const ACTIVITY_REGISTRY: readonly ActivityDefinition[] = [
  /* ── study ─────────────────────────────────────────────── */
  {
    id: "study.hours",
    name: "Study time",
    area: "study",
    source: { module: "Daily Journal", record: "JournalEntry", field: "blocks[].hours, totalHours", href: "/journal" },
    effectiveDate: "The journal day (JournalEntry.date), one entry per day.",
    unit: "hours",
    aggregation: { goals: "Sum of the days' total hours in the period (studyHours); days with hours (studyDays); consecutive days (studyStreak).", habits: "The day's hours against the target, or the week's total." },
    entity: "subject",
    goalMetrics: ["studyHours", "studyDays", "studyStreak"],
    habitMetrics: ["studyHours"],
    roadmap: "Supporting evidence only: study time on a subject never completes a planned activity by itself.",
    provenance: ["The journal form", "Daily Capture", "Echo (journal.day.apply)", "Focus Mode credit (once per session per day, marked on the day)"],
    permission: "none",
    correction: "Editing a day's rows replaces its hours; deleting the day removes them. A Focus credit is marked on the day, so it is never credited twice.",
  },
  {
    id: "study.subjectHours",
    name: "Study time on one subject",
    area: "study",
    source: { module: "Daily Journal", record: "JournalEntry", field: "blocks[].subjectId, blocks[].hours", href: "/subjects" },
    effectiveDate: "The journal day.",
    unit: "hours",
    aggregation: { goals: "Sum of the subject's rows in the period.", habits: "The subject's hours on the day, or in the week." },
    entity: "subject",
    goalMetrics: ["subjectHours"],
    habitMetrics: ["subjectHours"],
    roadmap: "Supporting evidence for activities on that subject; never a completion.",
    provenance: ["The journal form", "Daily Capture", "Echo", "Focus Mode credit"],
    permission: "none",
    correction: "Moving hours to another subject (Echo's study correction or the journal) moves them in every reader.",
  },
  {
    id: "study.deepWork",
    name: "Deep-work hours",
    area: "study",
    source: { module: "My Health", record: "LifeEntry", field: "deepWorkHours", href: "/wellbeing" },
    effectiveDate: "The My Health day (LifeEntry.date).",
    unit: "hours",
    aggregation: { goals: "Sum of the days in the period.", habits: "Not read by habits." },
    entity: null,
    goalMetrics: ["deepWorkHours"],
    habitMetrics: [],
    roadmap: "None.",
    provenance: ["My Health form", "Daily Capture", "Echo (life.day.apply)"],
    permission: "health",
    correction: LIFE_CORRECTION,
  },
  /* ── learning ──────────────────────────────────────────── */
  {
    id: "learning.topicCompleted",
    name: "Topics completed",
    area: "learning",
    source: { module: "Daily Journal", record: "JournalEntry", field: "completedTopics[] (topicId, subjectId)", href: "/subjects" },
    effectiveDate: "The journal day the completion is recorded on.",
    unit: "topics",
    aggregation: {
      goals: "Count of completions in the period (topicsCompleted); different topics of one subject (subjectTopicsCompleted).",
      habits: "Completions on the day, or in the week.",
    },
    entity: "topic",
    goalMetrics: ["topicsCompleted", "subjectTopicsCompleted"],
    habitMetrics: ["topicsCompleted"],
    roadmap: "None. A planned activity can name a subject, a goal or a milestone, but not a topic, so finishing a topic completes no activity; a similar title never does either.",
    provenance: ["The journal form (existing or new topic of a subject)", "Daily Capture", "Echo, including a new topic created in the same reviewed save"],
    permission: "none",
    correction:
      "One completion per topic per day (id tc_<topicId>). Removing it from the day removes it from every count; the topic's syllabus status is not lowered, since a completion is only one reason a status moves.",
  },
  /* ── revision ──────────────────────────────────────────── */
  {
    id: "revision.pass",
    name: "Revision passes",
    area: "revision",
    source: { module: "Revision Tracker", record: "RevisionItem and JournalEntry", field: "RevisionItem.passes[] (each day revised); JournalEntry.revisionSessions[]", href: "/revision" },
    effectiveDate: "Each day a topic was revised: the item's pass history, and the journal day of a session.",
    unit: "passes (one per topic per day)",
    aggregation: {
      goals: "Different topics revised in the period (revisionPasses), every pass (revisionPassesTotal), different topics of one subject (subjectRevisions). All read the pass history, so a past period keeps its count after a topic is revised again.",
      habits: "Passes on the day, or in the week.",
    },
    entity: "topic",
    goalMetrics: ["revisionPasses", "revisionPassesTotal", "subjectRevisions"],
    habitMetrics: ["revisionPasses"],
    roadmap: "None automatically.",
    provenance: ["Revision Tracker", "Journal revision sessions", "Echo (linked to the queue item when the topic has one)"],
    permission: "none",
    correction: "The same revision marked in the Revision Tracker and in the journal is one pass. A failed recall is still a pass; it moves the schedule back to the first rung.",
  },
  {
    id: "revision.minutes",
    name: "Revision time",
    area: "revision",
    source: { module: "Daily Journal", record: "JournalEntry", field: "revisionSessions[].minutes", href: "/journal" },
    effectiveDate: "The journal day.",
    unit: "minutes",
    aggregation: { goals: "Not read by goals.", habits: "Sum of the day's sessions, or the week's." },
    entity: "topic",
    goalMetrics: [],
    habitMetrics: ["revisionMinutes"],
    roadmap: "None.",
    provenance: ["The journal form"],
    permission: "none",
    correction: "Editing the session edits the minutes.",
  },
  /* ── My Health ─────────────────────────────────────────── */
  {
    id: "health.run",
    name: "Running distance",
    area: "health",
    source: { module: "My Health", record: "LifeEntry", field: "runKm", href: "/wellbeing" },
    effectiveDate: "The My Health day.",
    unit: "km",
    aggregation: { goals: "Sum of the days in the period: a cumulative distance.", habits: "The day's distance against the target, or the week's total." },
    entity: null,
    goalMetrics: ["runKm"],
    habitMetrics: ["runKm"],
    roadmap: "None.",
    provenance: ["My Health form", "Daily Capture", "Echo: 'I ran 4 km' (asks add or total when a run is already recorded; 'another' adds, 'actually' and 'only' correct)"],
    permission: "health",
    correction: LIFE_CORRECTION,
  },
  {
    id: "health.walk",
    name: "Walking distance",
    area: "health",
    source: { module: "My Health", record: "LifeEntry", field: "walkKm", href: "/wellbeing" },
    effectiveDate: "The My Health day.",
    unit: "km",
    aggregation: { goals: "Sum of the days in the period.", habits: "The day's distance, or the week's total." },
    entity: null,
    goalMetrics: ["walkKm"],
    habitMetrics: ["walkKm"],
    roadmap: "None.",
    provenance: ["My Health form", "Daily Capture", "Echo"],
    permission: "health",
    correction: LIFE_CORRECTION,
    limitation: "Steps aren't recorded.",
  },
  {
    id: "health.exercise",
    name: "Exercise duration",
    area: "health",
    source: { module: "My Health", record: "LifeEntry", field: "exerciseMinutes (exerciseType names it)", href: "/wellbeing" },
    effectiveDate: "The My Health day.",
    unit: "minutes",
    aggregation: { goals: "Sum of the days in the period.", habits: "The day's minutes, or the week's total." },
    entity: null,
    goalMetrics: ["exerciseMinutes"],
    habitMetrics: ["exerciseMinutes"],
    roadmap: "None.",
    provenance: ["My Health form", "Daily Capture", "Echo ('ran for 30 minutes' is exercise time)"],
    permission: "health",
    correction: LIFE_CORRECTION,
  },
  {
    id: "health.meditation",
    name: "Meditation duration",
    area: "health",
    source: { module: "My Health", record: "LifeEntry", field: "meditationMin", href: "/wellbeing" },
    effectiveDate: "The My Health day.",
    unit: "minutes",
    aggregation: { goals: "Sum of the days in the period.", habits: "The day's minutes, or the week's total." },
    entity: null,
    goalMetrics: ["meditationMinutes"],
    habitMetrics: ["meditationMinutes"],
    roadmap: "None.",
    provenance: ["My Health form", "Daily Capture", "Echo"],
    permission: "health",
    correction: LIFE_CORRECTION,
  },
  {
    id: "health.water",
    name: "Water intake",
    area: "health",
    source: { module: "My Health", record: "LifeEntry", field: "waterLiters", href: "/wellbeing" },
    effectiveDate: "The My Health day.",
    unit: "litres",
    aggregation: { goals: "Average of the days recorded in the period: a daily intake, so a week isn't added up.", habits: "The day's litres against the target." },
    entity: null,
    goalMetrics: ["waterLiters"],
    habitMetrics: ["waterLiters"],
    roadmap: "None.",
    provenance: ["My Health form", "Daily Capture", "Echo"],
    permission: "health",
    correction: LIFE_CORRECTION,
    limitation: "A day not recorded is unknown, not zero, so it isn't in the average.",
  },
  {
    id: "health.sleep",
    name: "Sleep duration",
    area: "health",
    source: { module: "My Health", record: "LifeEntry", field: "sleepHours (reported, or worked out from bedtime and wake time)", href: "/wellbeing" },
    effectiveDate: "The morning of the My Health day the night ends on.",
    unit: "hours",
    aggregation: {
      goals: "Average of the nights recorded in the period (sleepHours). A nightly minimum is a habit, which judges each night on its own.",
      habits: "The night's hours against the target (sleepHours); bedtime and wake time by a clock time (bedtimeBy, wakeBy).",
    },
    entity: null,
    goalMetrics: ["sleepHours"],
    habitMetrics: ["sleepHours", "bedtimeBy", "wakeBy"],
    roadmap: "None.",
    provenance: ["My Health form and the sleep prompt", "Daily Capture", "Echo"],
    permission: "health",
    correction: LIFE_CORRECTION,
    limitation: "A bedtime or wake-up time is a time of day: only a habit keeps it.",
  },
  {
    id: "health.screen",
    name: "Screen time",
    area: "health",
    source: { module: "My Health", record: "LifeEntry", field: "screenTimeMin", href: "/wellbeing" },
    effectiveDate: "The My Health day.",
    unit: "minutes (goals show hours)",
    aggregation: {
      goals: "Average of the days recorded, kept at or under a limit (screenTimeHours, direction 'at most'): met only when the period ends within it.",
      habits: "The day's minutes at or under the limit (screenTimeUnder).",
    },
    entity: null,
    goalMetrics: ["screenTimeHours"],
    habitMetrics: ["screenTimeUnder"],
    roadmap: "None.",
    provenance: ["My Health form", "Daily Capture", "Echo"],
    permission: "health",
    correction: LIFE_CORRECTION,
    limitation: "Zero is a real reading here: a day with no screen time keeps any limit.",
  },
  /* ── mocks, mistakes, current affairs, library ─────────── */
  {
    id: "mocks.attempt",
    name: "Mock attempts and scores",
    area: "mocks",
    source: { module: "Mock Tests", record: "MockTest", field: "date, score, max", href: "/mocks" },
    effectiveDate: "The mock's date.",
    unit: "mocks; percent of the paper's maximum",
    aggregation: { goals: "Count in the period (mocksTaken); mean of score/max (mockAverage).", habits: "Not read by habits." },
    entity: null,
    goalMetrics: ["mocksTaken", "mockAverage"],
    habitMetrics: [],
    roadmap: "None automatically.",
    provenance: ["The mock composer", "Echo (mock.create)"],
    permission: "none",
    correction: "Editing a mock's score or date changes its contribution; deleting it removes it.",
  },
  {
    id: "mistakes.mastered",
    name: "Mistakes mastered",
    area: "mistakes",
    source: { module: "Mistake Tracker", record: "Mistake", field: "status", href: "/mistakes" },
    effectiveDate: "None: a reading of today.",
    unit: "mistakes",
    aggregation: { goals: "All-time count of mistakes marked mastered.", habits: "Not read by habits." },
    entity: "topic",
    goalMetrics: ["mistakesMastered"],
    habitMetrics: [],
    roadmap: "None. A recurring mistake doesn't suggest a revision either: that connection isn't built.",
    provenance: ["Mistake Tracker", "Echo (mistake.create, mistake.update)"],
    permission: "none",
    correction: "Changing a mistake's status changes the count.",
    limitation: "Reviews aren't dated, so mistakes reviewed in a period can't be counted.",
  },
  {
    id: "currentAffairs.logged",
    name: "Current affairs logged",
    area: "currentAffairs",
    source: { module: "Current Affairs", record: "CurrentAffair", field: "date", href: "/current-affairs" },
    effectiveDate: "The item's date.",
    unit: "items",
    aggregation: { goals: "Count in the period.", habits: "Not read by habits." },
    entity: "subject",
    goalMetrics: ["currentAffairsLogged"],
    habitMetrics: [],
    roadmap: "None.",
    provenance: ["Current Affairs", "Echo (currentAffair.create)"],
    permission: "none",
    correction: "Editing or deleting the item changes the count.",
    limitation: "It counts items logged; it can't tell whether the newspaper was read.",
  },
  {
    id: "library.bookFinished",
    name: "Books finished",
    area: "library",
    source: { module: "Library", record: "Book", field: "status, finishedOn", href: "/books" },
    effectiveDate: "The day the book was finished (Book.finishedOn).",
    unit: "books",
    aggregation: { goals: "Count of books finished in the period.", habits: "Not read by habits." },
    entity: "book",
    goalMetrics: ["booksCompleted"],
    habitMetrics: [],
    roadmap: "None.",
    provenance: ["Library", "Echo (book.progress.set reaching the last page)"],
    permission: "none",
    correction: "A book counts only while it is marked Completed: reopening it stops it counting. Its finish day stays on the record.",
    limitation:
      "Pages read in a period can't be measured: a book keeps only its current page, not the day each page was read, so no pages-read goal is offered. A reading goal is tracked by hand.",
  },
  /* ── Roadmap and reflection ────────────────────────────── */
  {
    id: "roadmap.activityCompleted",
    name: "Planned activities completed",
    area: "roadmap",
    source: { module: "Roadmap", record: "RoadmapPlan.items[]", field: "status 'completed', completedOn", href: "/roadmap" },
    effectiveDate: "The day the activity was completed (completedOn).",
    unit: "activities",
    aggregation: { goals: "Count of activities completed in the period.", habits: "Activities completed on the day, or in the week." },
    entity: "plan item",
    goalMetrics: ["roadmapActivities"],
    habitMetrics: ["roadmapActivities"],
    roadmap: "This is the Roadmap's own record.",
    provenance: ["Roadmap", "Daily Capture weekly targets", "Echo (roadmap.target.complete)"],
    permission: "none",
    correction: "Reopening an activity clears its completion day, so it stops counting.",
  },
  {
    id: "reflection.diaryEntry",
    name: "Diary entries",
    area: "reflection",
    source: { module: "Personal Diary", record: "Reflection", field: "date (never the text)", href: "/diary" },
    effectiveDate: "The entry's date.",
    unit: "entries",
    aggregation: { goals: "Count in the period; nothing an entry says is read.", habits: "Not read by habits." },
    entity: null,
    goalMetrics: ["reflectionsWritten"],
    habitMetrics: [],
    roadmap: "None.",
    provenance: ["Personal Diary", "Echo (diary.entry.create, with the diary permission)"],
    permission: "diary",
    correction: "Deleting an entry removes it from the count.",
  },
];

export function activityById(id: string): ActivityDefinition | undefined {
  return ACTIVITY_REGISTRY.find((a) => a.id === id);
}

/** The activity a goal metric reads, if one does (a hand-tracked goal or a checklist reads none). */
export function activityForGoalMetric(metric: GoalMetric): ActivityDefinition | undefined {
  return ACTIVITY_REGISTRY.find((a) => a.goalMetrics.includes(metric));
}

/** The activity a habit metric reads, if one does. */
export function activityForHabitMetric(metric: HabitMetric): ActivityDefinition | undefined {
  return ACTIVITY_REGISTRY.find((a) => a.habitMetrics.includes(metric));
}
