import type { Goal, GoalCategory, GoalMetric, HabitMetric, HabitSource } from "../types";
import type { GoalTracking } from "./types";
import { RECORDS } from "./activities";

/* ════════════════════════════════════════════════════════════════
   PROJECT INTENT — the tracking capability registry
   Every way DoOrDie can track a goal or a habit, described once, in the
   student's words: what it's called, where its progress comes from,
   what exactly it counts (edge cases included), what an empty record
   means, and what it can't do. Forms, cards, explanations and the
   walkthroughs read from here, so the same metric is never described two
   different ways on two screens.

   The engines stay the source of truth for the numbers. A capability
   only names a metric the Goals Engine (GOAL_METRICS) or the Habit
   Engine (HABIT_METRICS) already measures; tests check the two agree.
   See docs/intent/TRACKING_CAPABILITIES.md before adding one.
   ════════════════════════════════════════════════════════════════ */

/** Icon names, kept as strings so this file stays free of UI code. */
export type IconKey =
  | "clock"
  | "book"
  | "check"
  | "repeat"
  | "target"
  | "trending"
  | "list"
  | "flag"
  | "newspaper"
  | "notebook"
  | "brain"
  | "flame"
  | "calendar"
  | "moon"
  | "sunrise"
  | "dumbbell"
  | "footprints"
  | "droplets"
  | "smartphone"
  | "route"
  | "pen"
  | "sparkles"
  | "lotus"
  | "library"
  | "award"
  | "zap";

/** Where to go to record what moves the progress. */
export interface RecordAction {
  label: string;
  href: string;
}

/** A goal type: a Goals Engine metric, or a goal with no number at all ("done"). */
export type GoalTypeId = GoalMetric | "done";

export interface GoalCapability {
  id: GoalTypeId;
  /** The metric the goal is saved with. */
  metric: GoalMetric;
  tracking: GoalTracking;
  /** What you're working towards: "Study hours". */
  name: string;
  /** A line under the name in the goal type list. */
  summary: string;
  icon: IconKey;
  category: GoalCategory;
  /** The module whose records move it, or null when the student does. */
  module: string | null;
  record: RecordAction | null;
  /** One sentence: how progress moves. `{subject}` is replaced with the subject's name. */
  updates: string;
  /** Exactly what is counted. */
  counts: string;
  /** What an empty record means. */
  missing: string;
  /** What it can't do, said plainly. */
  limitation?: string;
  /** The unit beside the target. Empty for a personal goal, whose unit is the student's. */
  unit: { one: string; many: string };
  /** The label of the target field. */
  targetLabel: string;
  /** Pace and "per day" only make sense for amounts that add up. */
  aggregation: "sum" | "average" | "snapshot" | "steps" | "personal" | "none";
  /** False for a reading of right now (a streak, a lifetime count), which no time period changes. */
  usesPeriod: boolean;
  needsSubject?: boolean;
  percent?: boolean;
  /** Listed under More goal types rather than among the first suggestions. */
  advanced?: boolean;
  examples: string[];
}

const JOURNAL: RecordAction = { label: "Log study hours", href: "/journal?new=1" };

export const GOAL_CAPABILITIES: GoalCapability[] = [
  {
    id: "studyHours",
    metric: "studyHours",
    tracking: "auto",
    name: "Study hours",
    summary: "Hours you log in Daily Journal",
    icon: "clock",
    category: "Study",
    module: "Daily Journal",
    record: JOURNAL,
    updates: "Your goal updates whenever you record study hours in Daily Journal.",
    counts: "Adds up the study hours of every journal day inside the time period. Days still to come never count.",
    missing: "A day with no journal entry adds nothing.",
    unit: { one: "hour", many: "hours" },
    targetLabel: "Number of hours",
    aggregation: "sum",
    usesPeriod: true,
    examples: ["Study 40 hours this week", "Study 6 hours today"],
  },
  {
    id: "subjectHours",
    metric: "subjectHours",
    tracking: "auto",
    name: "Hours on one subject",
    summary: "Hours logged against one subject",
    icon: "book",
    category: "Study",
    module: "Daily Journal",
    record: JOURNAL,
    updates: "Your goal updates whenever you record hours for {subject} in Daily Journal.",
    counts: "Adds up only the study hours logged against this subject inside the time period.",
    missing: "Hours logged without a subject don't count towards it.",
    unit: { one: "hour", many: "hours" },
    targetLabel: "Number of hours",
    aggregation: "sum",
    usesPeriod: true,
    needsSubject: true,
    examples: ["Study 15 hours of Polity this week"],
  },
  {
    id: "topicsCompleted",
    metric: "topicsCompleted",
    tracking: "auto",
    name: "Topics finished",
    summary: "Topics you tick off in Daily Journal",
    icon: "check",
    category: "Syllabus",
    module: "Daily Journal",
    record: { label: "Log a finished topic", href: "/journal?new=1" },
    updates: "Your goal updates whenever you mark a topic finished in Daily Journal.",
    counts: "Counts the topics marked completed in journal entries inside the time period.",
    missing: "A day without finished topics adds nothing.",
    unit: { one: "topic", many: "topics" },
    targetLabel: "Number of topics",
    aggregation: "sum",
    usesPeriod: true,
    examples: ["Complete 10 topics this week"],
  },
  {
    id: "revisionPasses",
    metric: "revisionPasses",
    tracking: "auto",
    name: "Topics revised",
    summary: "Topics you revise in the Revision Tracker",
    icon: "repeat",
    category: "Revision",
    module: "Revision Tracker",
    record: { label: "Record a revision", href: "/revision" },
    updates: "Your goal updates whenever you revise a topic, in the Revision Tracker or in a Daily Journal revision session.",
    counts: "Counts the different topics you revised inside the time period, from every day each topic was revised.",
    missing: "Topics not revised in the period add nothing.",
    limitation: "It counts topics revised, not revision sessions: revising the same topic twice in the period counts once. To count every pass, choose Revision passes.",
    unit: { one: "topic", many: "topics" },
    targetLabel: "Number of topics",
    aggregation: "sum",
    usesPeriod: true,
    examples: ["Revise 15 topics this week"],
  },
  {
    id: "mocksTaken",
    metric: "mocksTaken",
    tracking: "auto",
    name: "Mock tests attempted",
    summary: "Mocks you record in Mock Tests",
    icon: "target",
    category: "Mock tests",
    module: "Mock Tests",
    record: { label: "Record a mock", href: "/mocks" },
    updates: "Your goal updates whenever you record a mock test.",
    counts: "Counts the mock tests dated inside the time period.",
    missing: "Mocks you haven't recorded don't count.",
    unit: { one: "mock test", many: "mock tests" },
    targetLabel: "Number of mock tests",
    aggregation: "sum",
    usesPeriod: true,
    examples: ["Attempt 5 mocks this month"],
  },
  {
    id: "mockAverage",
    metric: "mockAverage",
    tracking: "auto",
    name: "Average mock score",
    summary: "Your average percentage across mocks",
    icon: "trending",
    category: "Mock tests",
    module: "Mock Tests",
    record: { label: "Record a mock", href: "/mocks" },
    updates: "Your goal updates whenever you record a mock test.",
    counts:
      "The average percentage across the mocks dated inside the time period. Each mock counts as its score out of its own maximum, so tests with different total marks compare fairly.",
    missing: "With no mocks recorded in the period there is no average yet.",
    limitation: "It's the average over the period, not the score of one test.",
    unit: { one: "%", many: "%" },
    targetLabel: "Target average",
    aggregation: "average",
    usesPeriod: true,
    percent: true,
    examples: ["Average 65% in mocks this month"],
  },
  {
    id: "booksCompleted",
    metric: "booksCompleted",
    tracking: "auto",
    name: "Books finished",
    summary: "Books you mark finished in your Library",
    icon: "library",
    category: "Syllabus",
    module: "Library",
    record: { label: "Update your Library", href: "/books" },
    updates: "Your goal updates whenever you mark a book finished in your Library.",
    counts: "Counts the books marked finished inside the time period.",
    missing: "Books still being read don't count until they're finished.",
    limitation: "Finishing a book is what counts. Pages read and time spent reading don't move it.",
    unit: { one: "book", many: "books" },
    targetLabel: "Number of books",
    aggregation: "sum",
    usesPeriod: true,
    examples: ["Finish 2 books this month"],
  },
  {
    id: "milestones",
    metric: "milestones",
    tracking: "steps",
    name: "Steps to complete",
    summary: "A checklist you work through",
    icon: "list",
    category: "Syllabus",
    module: null,
    record: null,
    updates: "Progress moves as you tick off each step.",
    counts: "The share of this goal's steps you've ticked off.",
    missing: "A step stays open until you tick it.",
    unit: { one: "step", many: "steps" },
    targetLabel: "Steps",
    aggregation: "steps",
    usesPeriod: false,
    examples: ["Complete Modern History"],
  },
  {
    id: "manual",
    metric: "manual",
    tracking: "self",
    name: "Your own progress",
    summary: "A number you update yourself",
    icon: "pen",
    category: "Personal",
    module: null,
    record: null,
    updates: "You update the number yourself, on the goal or in Daily Capture.",
    counts: "Your latest update is your progress. Every update is kept in the goal's history.",
    missing: "Until you update it, progress stays where you left it.",
    unit: { one: "", many: "" },
    targetLabel: "Target",
    aggregation: "personal",
    usesPeriod: true,
    examples: ["Finish 130 lectures in 40 days", "Read 100 pages"],
  },
  {
    id: "done",
    metric: "manual",
    tracking: "done",
    name: "Just mark it complete",
    summary: "No number: tick it off when it's done",
    icon: "flag",
    category: "Personal",
    module: null,
    record: null,
    updates: "Mark it complete when it's done.",
    counts: "There's no number to track, so there's no percentage either.",
    missing: "It stays open until you mark it complete.",
    unit: { one: "", many: "" },
    targetLabel: "",
    aggregation: "none",
    usesPeriod: false,
    examples: ["Register for a test series"],
  },
  {
    id: "studyDays",
    metric: "studyDays",
    tracking: "auto",
    name: "Days studied",
    summary: "Days with study hours in your journal",
    icon: "calendar",
    category: "Study",
    module: "Daily Journal",
    record: JOURNAL,
    updates: "Your goal updates whenever you record study hours in Daily Journal.",
    counts: "Counts the days inside the time period that have study hours.",
    missing: "A day without study hours isn't counted.",
    limitation: "It counts days, not days in a row. For days in a row, choose Study streak.",
    unit: { one: "day", many: "days" },
    targetLabel: "Number of days",
    aggregation: "sum",
    usesPeriod: true,
    advanced: true,
    examples: ["Study on 20 days this month"],
  },
  {
    id: "studyStreak",
    metric: "studyStreak",
    tracking: "auto",
    name: "Study streak",
    summary: "Days in a row with study hours",
    icon: "flame",
    category: "Study",
    module: "Daily Journal",
    record: JOURNAL,
    updates: "Your goal updates whenever you record study hours in Daily Journal.",
    counts: "Your current run of consecutive days with study hours, counted back from today.",
    missing: "A day without study hours starts the run again.",
    limitation: "The time period doesn't apply: it is always your current streak.",
    unit: { one: "day", many: "days" },
    targetLabel: "Days in a row",
    aggregation: "snapshot",
    usesPeriod: false,
    advanced: true,
    examples: ["Keep a 30-day study streak"],
  },
  {
    id: "deepWorkHours",
    metric: "deepWorkHours",
    tracking: "auto",
    name: "Deep-work hours",
    summary: "Deep-work hours you record in My Health",
    icon: "zap",
    category: "Study",
    module: "My Health",
    record: { label: "Record deep work", href: "/wellbeing" },
    updates: "Your goal updates whenever you record deep-work hours in My Health.",
    counts: "Adds up the deep-work hours recorded in My Health inside the time period.",
    missing: "A day with no deep-work reading adds nothing.",
    unit: { one: "hour", many: "hours" },
    targetLabel: "Number of hours",
    aggregation: "sum",
    usesPeriod: true,
    advanced: true,
    examples: ["Do 20 hours of deep work this week"],
  },
  {
    id: "subjectMastery",
    metric: "subjectMastery",
    tracking: "auto",
    name: "Subject confidence",
    summary: "Average confidence across a subject's topics",
    icon: "brain",
    category: "Syllabus",
    module: "Syllabus Tracker",
    record: { label: "Update topic confidence", href: "/subjects" },
    updates: "Your goal updates as you change the confidence of {subject} topics in the Syllabus Tracker.",
    counts: "The average confidence you've given the subject's topics, as it stands today.",
    missing: "Topics you haven't rated pull the average down.",
    limitation: "This is confidence, not how much of the syllabus you've covered. To finish a subject, use Steps to complete.",
    unit: { one: "%", many: "%" },
    targetLabel: "Target confidence",
    aggregation: "snapshot",
    usesPeriod: false,
    needsSubject: true,
    percent: true,
    advanced: true,
    examples: ["Raise Polity confidence to 80%"],
  },
  {
    id: "currentAffairsLogged",
    metric: "currentAffairsLogged",
    tracking: "auto",
    name: "Current affairs logged",
    summary: "Items you add to Current Affairs",
    icon: "newspaper",
    category: "Current affairs",
    module: "Current Affairs",
    record: { label: "Add current affairs", href: "/current-affairs" },
    updates: "Your goal updates whenever you add a current affairs item.",
    counts: "Counts the current affairs items dated inside the time period.",
    missing: "Days with nothing logged add nothing.",
    limitation: "It counts the items you log. It can't tell whether you read the newspaper.",
    unit: { one: "item", many: "items" },
    targetLabel: "Number of items",
    aggregation: "sum",
    usesPeriod: true,
    advanced: true,
    examples: ["Log 60 current affairs items this month"],
  },
  {
    id: "reflectionsWritten",
    metric: "reflectionsWritten",
    tracking: "auto",
    name: "Diary entries",
    summary: "Entries in your Personal Diary, counted only",
    icon: "notebook",
    category: "Personal",
    module: "Personal Diary",
    record: { label: "Write in your diary", href: "/diary" },
    updates: "Your goal updates whenever you write a diary entry. Only the number of entries is used, never what you write.",
    counts: "Counts the diary entries dated inside the time period.",
    missing: "Days without an entry add nothing.",
    unit: { one: "entry", many: "entries" },
    targetLabel: "Number of entries",
    aggregation: "sum",
    usesPeriod: true,
    advanced: true,
    examples: ["Write 20 diary entries this month"],
  },
  {
    id: "mistakesMastered",
    metric: "mistakesMastered",
    tracking: "auto",
    name: "Mistakes mastered",
    summary: "Mistakes you mark mastered, all time",
    icon: "award",
    category: "Revision",
    module: "Mistake Tracker",
    record: { label: "Review mistakes", href: "/mistakes" },
    updates: "Your goal updates whenever you mark a mistake mastered.",
    counts: "Counts every mistake marked mastered so far.",
    missing: "Mistakes still being reviewed don't count.",
    limitation: "It's a lifetime count: mistakes mastered before you set this goal count too.",
    unit: { one: "mistake", many: "mistakes" },
    targetLabel: "Number of mistakes",
    aggregation: "snapshot",
    usesPeriod: false,
    advanced: true,
    examples: ["Master 50 mistakes"],
  },
  /* ── PROJECT NEXUS: learning, by subject and by pass ───────── */
  {
    id: "revisionPassesTotal",
    metric: "revisionPassesTotal",
    tracking: "auto",
    name: "Revision passes",
    summary: "Every revision, counted each time",
    icon: "repeat",
    category: "Revision",
    module: "Revision Tracker",
    record: { label: "Record a revision", href: "/revision" },
    updates: "Your goal updates whenever you revise a topic, in the Revision Tracker or in a Daily Journal revision session.",
    counts: "Counts every revision inside the time period: one topic revised on two days is two passes. The same revision marked in both places counts once.",
    missing: "Days without a revision add nothing.",
    unit: { one: "pass", many: "passes" },
    targetLabel: "Number of passes",
    aggregation: "sum",
    usesPeriod: true,
    advanced: true,
    examples: ["Do 25 revision passes this week"],
  },
  {
    id: "subjectTopicsCompleted",
    metric: "subjectTopicsCompleted",
    tracking: "auto",
    name: "Topics finished in one subject",
    summary: "Topics of one subject you tick off",
    icon: "check",
    category: "Syllabus",
    module: "Daily Journal",
    record: { label: "Log a finished topic", href: "/journal?new=1" },
    updates: "Your goal updates whenever you mark a {subject} topic finished in Daily Journal or with Echo.",
    counts: "Counts the different topics of this subject marked completed inside the time period.",
    missing: "Topics of other subjects don't count towards it.",
    unit: { one: "topic", many: "topics" },
    targetLabel: "Number of topics",
    aggregation: "sum",
    usesPeriod: true,
    needsSubject: true,
    advanced: true,
    examples: ["Finish 5 Polity topics this week"],
  },
  {
    id: "subjectRevisions",
    metric: "subjectRevisions",
    tracking: "auto",
    name: "Topics revised in one subject",
    summary: "Topics of one subject you revise",
    icon: "repeat",
    category: "Revision",
    module: "Revision Tracker",
    record: { label: "Record a revision", href: "/revision" },
    updates: "Your goal updates whenever you revise a {subject} topic.",
    counts: "Counts the different topics of this subject revised inside the time period.",
    missing: "Revisions of other subjects don't count towards it.",
    limitation: "Revising the same topic twice in the period counts once.",
    unit: { one: "topic", many: "topics" },
    targetLabel: "Number of topics",
    aggregation: "sum",
    usesPeriod: true,
    needsSubject: true,
    advanced: true,
    examples: ["Revise 6 History topics this week"],
  },
  {
    id: "roadmapActivities",
    metric: "roadmapActivities",
    tracking: "auto",
    name: "Planned activities finished",
    summary: "Roadmap activities you complete",
    icon: "route",
    category: "Study",
    module: "Roadmap",
    record: { label: "Open Roadmap", href: "/roadmap" },
    updates: "Your goal updates whenever you mark a planned activity completed on your Roadmap.",
    counts: "Counts the Roadmap activities completed on a day inside the time period.",
    missing: "Planned activities you haven't finished never count.",
    unit: { one: "activity", many: "activities" },
    targetLabel: "Number of activities",
    aggregation: "sum",
    usesPeriod: true,
    advanced: true,
    examples: ["Finish 8 planned activities this week"],
  },
  /* ── PROJECT NEXUS: My Health ───────────────────────────────── */
  {
    id: "runKm",
    metric: "runKm",
    tracking: "auto",
    name: "Distance run",
    summary: "Kilometres you record in My Health",
    icon: "footprints",
    category: "Health",
    module: "My Health",
    record: { label: "Record a run", href: "/wellbeing" },
    updates: "Your goal updates whenever you record a run in My Health, or tell Echo about it.",
    counts: "Adds up the kilometres run on each day inside the time period. Correcting a day's distance corrects the goal; days still to come never count.",
    missing: "A day with no run recorded adds nothing.",
    unit: { one: "km", many: "km" },
    targetLabel: "Kilometres",
    aggregation: "sum",
    usesPeriod: true,
    examples: ["Run 30 km this week"],
  },
  {
    id: "walkKm",
    metric: "walkKm",
    tracking: "auto",
    name: "Distance walked",
    summary: "Kilometres you record in My Health",
    icon: "footprints",
    category: "Health",
    module: "My Health",
    record: { label: "Record a walk", href: "/wellbeing" },
    updates: "Your goal updates whenever you record a walk in My Health, or tell Echo about it.",
    counts: "Adds up the kilometres walked on each day inside the time period.",
    missing: "A day with no walk recorded adds nothing.",
    limitation: "Steps aren't recorded, so walks count in kilometres.",
    unit: { one: "km", many: "km" },
    targetLabel: "Kilometres",
    aggregation: "sum",
    usesPeriod: true,
    examples: ["Walk 40 km this month"],
  },
  {
    id: "exerciseMinutes",
    metric: "exerciseMinutes",
    tracking: "auto",
    name: "Exercise time",
    summary: "Minutes of exercise in My Health",
    icon: "dumbbell",
    category: "Health",
    module: "My Health",
    record: { label: "Record exercise", href: "/wellbeing" },
    updates: "Your goal updates whenever you record exercise in My Health, or tell Echo about it.",
    counts: "Adds up the minutes of exercise recorded on each day inside the time period.",
    missing: "A day with no exercise recorded adds nothing.",
    unit: { one: "minute", many: "minutes" },
    targetLabel: "Minutes",
    aggregation: "sum",
    usesPeriod: true,
    examples: ["Exercise 150 minutes this week"],
  },
  {
    id: "meditationMinutes",
    metric: "meditationMinutes",
    tracking: "auto",
    name: "Meditation time",
    summary: "Minutes of meditation in My Health",
    icon: "lotus",
    category: "Health",
    module: "My Health",
    record: { label: "Record meditation", href: "/wellbeing" },
    updates: "Your goal updates whenever you record meditation in My Health, or tell Echo about it.",
    counts: "Adds up the minutes of meditation recorded on each day inside the time period.",
    missing: "A day with no meditation recorded adds nothing.",
    unit: { one: "minute", many: "minutes" },
    targetLabel: "Minutes",
    aggregation: "sum",
    usesPeriod: true,
    advanced: true,
    examples: ["Meditate 100 minutes this month"],
  },
  {
    id: "sleepHours",
    metric: "sleepHours",
    tracking: "auto",
    name: "Sleep a night",
    summary: "Your average night in My Health",
    icon: "moon",
    category: "Health",
    module: "My Health",
    record: { label: "Record sleep", href: "/wellbeing" },
    updates: "Your goal updates whenever you record a night's sleep in My Health.",
    counts: "The average hours of the nights you recorded inside the time period.",
    missing: "A night you didn't record isn't counted, as either enough or too little.",
    limitation: "It's an average: a short night and a long one balance out. To get enough sleep every night, make it a habit.",
    unit: { one: "hour", many: "hours" },
    targetLabel: "Hours a night",
    aggregation: "average",
    usesPeriod: true,
    advanced: true,
    examples: ["Average 7 hours of sleep this month"],
  },
  {
    id: "waterLiters",
    metric: "waterLiters",
    tracking: "auto",
    name: "Water a day",
    summary: "Your average day of water in My Health",
    icon: "droplets",
    category: "Health",
    module: "My Health",
    record: { label: "Record water", href: "/wellbeing" },
    updates: "Your goal updates whenever you record water in My Health, or tell Echo about it.",
    counts: "The average litres of the days you recorded water inside the time period.",
    missing: "A day with no water recorded isn't counted.",
    limitation: "It's an average of the days you recorded. To drink enough every day, make it a habit.",
    unit: { one: "litre", many: "litres" },
    targetLabel: "Litres a day",
    aggregation: "average",
    usesPeriod: true,
    advanced: true,
    examples: ["Average 3 litres of water a day this week"],
  },
  {
    id: "screenTimeHours",
    metric: "screenTimeHours",
    tracking: "auto",
    name: "Screen time limit",
    summary: "Your average day of screen time, kept under a limit",
    icon: "smartphone",
    category: "Health",
    module: "My Health",
    record: { label: "Record screen time", href: "/wellbeing" },
    updates: "Your goal updates whenever you record screen time in My Health.",
    counts: "The average screen time of the days you recorded inside the time period. The goal is met by staying at or under the limit until the period ends.",
    missing: "A day with no screen-time reading isn't counted, even though it might have been low.",
    limitation: "Less is better here: the goal is a limit you keep, so it's met only when the period ends within it.",
    unit: { one: "hour", many: "hours" },
    targetLabel: "Hours a day, at most",
    aggregation: "average",
    usesPeriod: true,
    advanced: true,
    examples: ["Keep screen time under 2 hours a day this week"],
  },
];

const GOAL_BY_ID = new Map(GOAL_CAPABILITIES.map((c) => [c.id, c]));

export function goalCapability(id: GoalTypeId): GoalCapability {
  return GOAL_BY_ID.get(id) ?? GOAL_BY_ID.get("manual")!;
}

/**
 * Which kind of goal a saved goal is, read from what it already stores: a
 * goal you track by hand with no target is one you simply mark complete.
 * Nothing is rewritten; old goals read exactly as they always did.
 */
export function goalTypeOf(goal: Pick<Goal, "metric" | "target">): GoalTypeId {
  const metric = goal.metric ?? "manual";
  if (metric === "manual" && !(typeof goal.target === "number" && goal.target > 0)) return "done";
  return GOAL_BY_ID.has(metric) ? metric : "manual";
}

export function goalTrackingOf(goal: Pick<Goal, "metric" | "target">): GoalTracking {
  return goalCapability(goalTypeOf(goal)).tracking;
}

/** The sentence that explains a goal's progress, with its subject named. */
export function goalUpdatesText(cap: GoalCapability, subjectName?: string): string {
  return cap.updates.replace("{subject}", subjectName || "the subject");
}

/** "hour"/"hours" for an amount, or the goal's own unit for a personal goal. */
export function goalUnitWord(cap: GoalCapability, amount: number | null | undefined, custom?: string): string {
  if (cap.tracking === "self") return custom?.trim() || "";
  if (cap.percent) return "%";
  return amount === 1 ? cap.unit.one : cap.unit.many;
}

/* ── habits ──────────────────────────────────────────────────── */

export interface HabitCapability {
  metric: HabitMetric;
  source: HabitSource;
  /** Short: "Study", "Wake up". */
  name: string;
  icon: IconKey;
  /** The words before the target in the form's sentence: "Study at least". */
  verb: string;
  /** The unit after the target, as a person says it. */
  unit: { one: string; many: string };
  /** Shown in place of a number for a time target. */
  time?: boolean;
  /** Screen time is set in hours and kept in minutes. */
  displayScale?: number;
  module: string | null;
  record: RecordAction | null;
  /** What is read from the module, for "We can use the study hours you already record in Daily Journal." */
  records: string;
  /** How a day completes, with `{target}` replaced: "When you reach 6 hours, this habit is complete." */
  completes: string;
  /** The same, when the target is just one: "One revision completes this habit…". */
  completesOne?: string;
  /** What a day with nothing recorded means. */
  missing: string;
  /** A week's total makes sense for amounts that add up. */
  weeklyTotal: boolean;
  examples: string[];
}

export const HABIT_CAPABILITIES: HabitCapability[] = [
  {
    metric: "check",
    source: "manual",
    name: "Check it off",
    icon: "check",
    verb: "",
    unit: { one: "", many: "" },
    module: null,
    record: null,
    records: RECORDS.studyHours,
    completes: "Simply check it off when you're done.",
    missing: "A day you don't check off isn't counted as done.",
    weeklyTotal: false,
    examples: ["Read the newspaper every day"],
  },
  {
    metric: "studyHours",
    source: "journal",
    name: "Study",
    icon: "book",
    verb: "Study at least",
    unit: { one: "hour", many: "hours" },
    module: "Daily Journal",
    record: { label: "Log study time", href: "/journal?new=1" },
    records: RECORDS.studyHours,
    completes: "Record your study hours in Daily Journal. When you reach {target}, this habit is complete.",
    missing: "A day with no hours logged counts as nothing studied yet.",
    weeklyTotal: true,
    examples: ["Study for 6 hours every day", "Study for a total of 40 hours each week"],
  },
  {
    metric: "subjectHours",
    source: "journal",
    name: "Study one subject",
    icon: "book",
    verb: "Study the subject for at least",
    unit: { one: "hour", many: "hours" },
    module: "Daily Journal",
    record: { label: "Log study time", href: "/journal?new=1" },
    records: RECORDS.subjectHours,
    completes: "Record hours for {subject} in Daily Journal. When you reach {target}, this habit is complete.",
    missing: "Hours logged without this subject don't count.",
    weeklyTotal: true,
    examples: ["Study Polity for 1 hour every weekday"],
  },
  {
    metric: "topicsCompleted",
    source: "journal",
    name: "Finish topics",
    icon: "check",
    verb: "Finish at least",
    unit: { one: "topic", many: "topics" },
    module: "Daily Journal",
    record: { label: "Log a finished topic", href: "/journal?new=1" },
    records: RECORDS.topicsCompleted,
    completes: "Mark topics finished in Daily Journal. When you reach {target}, this habit is complete.",
    missing: "A day without finished topics isn't done yet.",
    weeklyTotal: true,
    examples: ["Finish a topic every weekday"],
  },
  {
    metric: "sleepHours",
    source: "life",
    name: "Sleep",
    icon: "moon",
    verb: "Sleep at least",
    unit: { one: "hour", many: "hours" },
    module: "My Health",
    record: { label: "Record sleep", href: "/wellbeing" },
    records: RECORDS.sleepHours,
    completes: "Record your sleep in My Health. A night of {target} or more completes the morning you wake.",
    missing: "A night you don't record isn't counted, as either enough or too little.",
    weeklyTotal: true,
    examples: ["Sleep at least 7 hours"],
  },
  {
    metric: "bedtimeBy",
    source: "life",
    name: "Bedtime",
    icon: "moon",
    verb: "Go to bed by",
    unit: { one: "", many: "" },
    time: true,
    module: "My Health",
    record: { label: "Record bedtime", href: "/wellbeing" },
    records: RECORDS.bedtimeBy,
    completes: "Record when you went to bed in My Health. Any time up to {target} completes it.",
    missing: "A night with no bedtime recorded isn't counted.",
    weeklyTotal: false,
    examples: ["Go to bed by 11 PM"],
  },
  {
    metric: "wakeBy",
    source: "life",
    name: "Wake up",
    icon: "sunrise",
    verb: "Wake up by",
    unit: { one: "", many: "" },
    time: true,
    module: "My Health",
    record: { label: "Record wake-up time", href: "/wellbeing" },
    records: RECORDS.wakeBy,
    completes: "Record when you woke up in My Health. Any time up to {target} completes it.",
    missing: "A morning with no wake-up time recorded isn't counted.",
    weeklyTotal: false,
    examples: ["Wake up before 6 AM"],
  },
  {
    metric: "exerciseMinutes",
    source: "life",
    name: "Exercise",
    icon: "dumbbell",
    verb: "Exercise for at least",
    unit: { one: "minute", many: "minutes" },
    module: "My Health",
    record: { label: "Record exercise", href: "/wellbeing" },
    records: RECORDS.exerciseMinutes,
    completes: "Record your exercise in My Health. When you reach {target}, this habit is complete.",
    missing: "A day with no exercise recorded isn't done yet.",
    weeklyTotal: true,
    examples: ["Exercise for 30 minutes, 3 times a week"],
  },
  {
    metric: "walkKm",
    source: "life",
    name: "Walk",
    icon: "footprints",
    verb: "Walk at least",
    unit: { one: "km", many: "km" },
    module: "My Health",
    record: { label: "Record a walk", href: "/wellbeing" },
    records: RECORDS.walkKm,
    completes: "Record the distance you walk in My Health. When you reach {target}, this habit is complete.",
    missing: "A day with no walk recorded isn't done yet.",
    weeklyTotal: true,
    examples: ["Walk 3 km every day"],
  },
  {
    metric: "runKm",
    source: "life",
    name: "Run",
    icon: "footprints",
    verb: "Run at least",
    unit: { one: "km", many: "km" },
    module: "My Health",
    record: { label: "Record a run", href: "/wellbeing" },
    records: RECORDS.runKm,
    completes: "Record the distance you run in My Health. When you reach {target}, this habit is complete.",
    missing: "A day with no run recorded isn't done yet.",
    weeklyTotal: true,
    examples: ["Run 4 km every day"],
  },
  {
    metric: "meditationMinutes",
    source: "life",
    name: "Meditate",
    icon: "lotus",
    verb: "Meditate for at least",
    unit: { one: "minute", many: "minutes" },
    module: "My Health",
    record: { label: "Record meditation", href: "/wellbeing" },
    records: RECORDS.meditationMinutes,
    completes: "Record your meditation in My Health. When you reach {target}, this habit is complete.",
    missing: "A day with no meditation recorded isn't done yet.",
    weeklyTotal: true,
    examples: ["Meditate for 10 minutes every morning"],
  },
  {
    metric: "waterLiters",
    source: "life",
    name: "Drink water",
    icon: "droplets",
    verb: "Drink at least",
    unit: { one: "litre", many: "litres" },
    module: "My Health",
    record: { label: "Record water", href: "/wellbeing" },
    records: RECORDS.waterLiters,
    completes: "Record the water you drink in My Health. When you reach {target}, this habit is complete.",
    missing: "A day with no water recorded isn't done yet.",
    weeklyTotal: true,
    examples: ["Drink 2 litres of water daily"],
  },
  {
    metric: "screenTimeUnder",
    source: "life",
    name: "Screen time",
    icon: "smartphone",
    verb: "Keep screen time within",
    unit: { one: "hour", many: "hours" },
    displayScale: 60,
    module: "My Health",
    record: { label: "Record screen time", href: "/wellbeing" },
    records: RECORDS.screenTimeUnder,
    completes: "Record your screen time in My Health. A day at or under {target} completes it.",
    missing: "A day with no screen-time reading isn't counted, even though it might have been low.",
    weeklyTotal: false,
    examples: ["Keep screen time below 2 hours"],
  },
  {
    metric: "revisionPasses",
    source: "revision",
    name: "Revise",
    icon: "repeat",
    verb: "Revise at least",
    unit: { one: "topic", many: "topics" },
    module: "Revision",
    record: { label: "Record a revision", href: "/revision" },
    records: RECORDS.revisionPasses,
    completes: "Mark topics revised in Revision or Daily Journal. When you reach {target}, this habit is complete.",
    completesOne: "One revision completes this habit automatically on a scheduled day.",
    missing: "A day with no revision recorded isn't done yet.",
    weeklyTotal: true,
    examples: ["Revise every day"],
  },
  {
    metric: "revisionMinutes",
    source: "revision",
    name: "Revision time",
    icon: "repeat",
    verb: "Revise for at least",
    unit: { one: "minute", many: "minutes" },
    module: "Daily Journal",
    record: { label: "Log revision time", href: "/journal?new=1" },
    records: RECORDS.revisionMinutes,
    completes: "Log revision sessions in Daily Journal. When they add up to {target}, this habit is complete.",
    missing: "A day with no revision session logged isn't done yet.",
    weeklyTotal: true,
    examples: ["Revise for 30 minutes every day"],
  },
  {
    metric: "roadmapActivities",
    source: "roadmap",
    name: "Planned activities",
    icon: "route",
    verb: "Finish at least",
    unit: { one: "planned activity", many: "planned activities" },
    module: "Roadmap",
    record: { label: "Open Roadmap", href: "/roadmap" },
    records: RECORDS.roadmapActivities,
    completes: "Mark planned activities completed on your Roadmap. When you reach {target}, this habit is complete.",
    missing: "Planned activities you haven't finished never count.",
    weeklyTotal: true,
    examples: ["Finish 5 planned activities each week"],
  },
];

const HABIT_BY_METRIC = new Map(HABIT_CAPABILITIES.map((c) => [c.metric, c]));

export function habitCapability(metric: HabitMetric | undefined): HabitCapability {
  return HABIT_BY_METRIC.get(metric ?? "check") ?? HABIT_BY_METRIC.get("check")!;
}

/** "Record your study hours… When you reach 6 hours, this habit is complete." */
export function habitCompletesText(cap: HabitCapability, target: string, subjectName?: string, amount?: number): string {
  if (amount === 1 && cap.completesOne) return cap.completesOne;
  return cap.completes.replace("{target}", target).replace("{subject}", subjectName || "the subject");
}

/** Where a habit's progress comes from, in a few words, for chips and rows. */
export function habitSourceText(cap: HabitCapability, allowManual?: boolean): string {
  if (!cap.module) return "You check it off";
  return `Updates from ${cap.module}${allowManual ? " · or mark it done yourself" : ""}`;
}
