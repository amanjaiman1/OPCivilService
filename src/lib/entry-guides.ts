import type { CaptureSection } from "./daily-capture";
import { featureForPath, type FeatureKey } from "./features";

/* ════════════════════════════════════════════════════════════════
   ENTRY GUIDES
   For each page where something is recorded: how to fill the form in
   (three steps), what a useful entry looks like, and what saving it does
   elsewhere in the app. The example is words on screen only: nothing in a
   guide ever reaches the store, so it can't land in anyone's records.

   What saving does is split three ways, so the guide never blurs them:
   - automatic: happens on save, with nothing more to do;
   - optional:  happens when the form's own option is used (a link, a tick);
   - next:      the person's own follow-up, somewhere else.
   Every statement here must stay true to the code it describes
   (docs/connected-ecosystem.md has the map).
   ════════════════════════════════════════════════════════════════ */

export type GuideEffectKind = "automatic" | "optional" | "next";

export interface GuideEffect {
  /** The page or module that changes, as the navigation names it. */
  module: string;
  text: string;
  kind: GuideEffectKind;
}

export interface EntryGuide {
  title: string;
  steps: readonly [string, string, string];
  /** A filled-in form, field by field, as a person might write it. */
  example: { title: string; fields: readonly (readonly [label: string, value: string])[] };
  effects: readonly GuideEffect[];
  /** Something worth knowing that changes nowhere else ("nothing else reads it"). */
  note?: string;
}

export const EFFECT_LABEL: Record<GuideEffectKind, string> = {
  automatic: "Automatic",
  optional: "If you choose it",
  next: "Your next step",
};

export const captureGuide: EntryGuide = {
  title: "Record a day",
  steps: [
    "Pick the day. In Study, add a subject and the time you spent on it.",
    "Choose a completed topic or enter a new one. Check off any weekly work you finished.",
    "Open Life, Goals or Habits if you have something else to record, then choose Save All Changes.",
  ],
  example: {
    title: "A study day",
    fields: [
      ["Subject and time", "Polity & Governance · 2 h 30 min"],
      ["Topic finished", "Fundamental Rights"],
      ["Revised", "Preamble · Recalled"],
      ["Highlight", "Finished Part III and its landmark cases"],
    ],
  },
  effects: [
    { module: "Subject Progress", text: "A finished syllabus topic is marked at least Learning.", kind: "automatic" },
    { module: "Revision", text: "With “Put this topic on the revision queue” ticked, the topic is due for revision tomorrow.", kind: "optional" },
    { module: "Revision", text: "Revising a topic from the queue counts as that topic’s pass for the day.", kind: "automatic" },
    { module: "My Habits", text: "Habits that count study hours, topics or revision check off this day.", kind: "automatic" },
    { module: "Roadmap", text: "Weekly targets you tick are completed in their plan.", kind: "optional" },
  ],
};

const lifeGuide: EntryGuide = {
  title: "Log a Life reading",
  steps: [
    "Choose Log today or Edit today, or open Life in Daily Capture.",
    "Enter only the readings you have. Choose which fields to track if a metric is missing.",
    "Save the day. Leave a field blank when you have no reading.",
  ],
  example: {
    title: "A Life day",
    fields: [
      ["Went to bed / woke up", "11:30 PM, last night · 6:45 AM, today"],
      ["Exercise", "30 min · Yoga"],
      ["Water", "2.5 L"],
      ["Screen time", "Left blank: not tracked today"],
    ],
  },
  effects: [
    { module: "My Health", text: "Reports, the sleep timeline and the metric pages include the day.", kind: "automatic" },
    { module: "My Habits", text: "Habits that count sleep, bedtime, waking, exercise, walking, running, meditation, water or screen time count it.", kind: "automatic" },
  ],
  note: "A blank field stays unrecorded and never counts as zero. A zero you enter does count.",
};

const goalsGuide: EntryGuide = {
  title: "Create and update a goal",
  steps: [
    "Choose New goal, or Add goal in a category to start there.",
    "Set what you want to achieve and how to measure progress.",
    "Open a goal to add a manual reading, milestone or note when relevant.",
  ],
  example: {
    title: "A measured goal",
    fields: [
      ["Goal", "Study 50 hours this week"],
      ["Measured by", "Hours studied"],
      ["Target", "50 h by Sunday"],
    ],
  },
  effects: [
    { module: "Short Term Goals", text: "A measured goal fills in from your records. One you track yourself waits for your readings.", kind: "automatic" },
    { module: "Home", text: "The goal’s progress and whether it is on track show on Home.", kind: "automatic" },
    { module: "Daily Capture", text: "Record a reading or tick a milestone for the day from the Goals tab.", kind: "next" },
    { module: "Roadmap", text: "Link the goal from a plan to see them together. The goal itself doesn’t change.", kind: "optional" },
  ],
};

const habitsGuide: EntryGuide = {
  title: "Set up and check in on a habit",
  steps: [
    "Choose Create a habit and name the behavior.",
    "Pick the schedule and whether to check in manually or connect activity.",
    "Check in on My Habits or in Daily Capture when the habit is due.",
  ],
  example: {
    title: "A connected habit",
    fields: [
      ["Habit", "Study six hours"],
      ["Schedule", "Every day"],
      ["Counts from", "Hours studied, at least 6"],
    ],
  },
  effects: [
    { module: "My Habits", text: "A connected habit checks itself off from your journal, Life entries, revision or Roadmap.", kind: "automatic" },
    { module: "My Habits", text: "A manual habit waits for your check-in, here or in Daily Capture.", kind: "next" },
    { module: "Home and Study Coach", text: "Today’s habits show on Home and in the coach’s briefing.", kind: "automatic" },
  ],
};

const guides: Partial<Record<FeatureKey, EntryGuide>> = {
  dashboard: captureGuide,
  journal: captureGuide,
  subjects: {
    title: "Update subject progress",
    steps: ["Choose New subject and enter its name and paper.", "Open the subject and use Add a topic to build your syllabus.", "Set a topic's status or confidence as you study it."],
    example: {
      title: "A syllabus topic",
      fields: [
        ["Subject", "Polity & Governance"],
        ["Topic", "Emergency provisions"],
        ["Status", "Learning"],
      ],
    },
    effects: [
      { module: "Study Coach", text: "The briefing’s syllabus figures and the suggestions use the new status.", kind: "automatic" },
      { module: "Short Term Goals", text: "A goal measuring the subject’s mastery moves with it.", kind: "automatic" },
      { module: "Revision", text: "Send a shaky topic to the revision queue when you want it scheduled.", kind: "next" },
    ],
  },
  revision: {
    title: "Log a revision",
    steps: ["Use Add item for a topic that isn't already queued.", "Open the due topic. Choose Recalled or Forgot based on what you could remember.", "Check its next due date before moving to the next topic."],
    example: {
      title: "A due topic",
      fields: [
        ["Topic", "Fundamental Rights"],
        ["Subject", "Polity & Governance"],
        ["Result", "Recalled"],
        ["Next due", "In 3 days"],
      ],
    },
    effects: [
      { module: "Revision", text: "Recalled moves the next date up the ladder of 1, 3, 7, 14, 30 and 60 days. Forgot starts again at 1 day.", kind: "automatic" },
      { module: "Subject Progress", text: "A recalled syllabus topic gains confidence.", kind: "automatic" },
      { module: "My Habits", text: "Habits that count revision count the pass, once a day.", kind: "automatic" },
    ],
  },
  goals: goalsGuide,
  roadmap: {
    title: "Plan and complete weekly work",
    steps: ["Choose Create a plan and select a week.", "Add objectives, activities or milestones. Link a goal if it helps.", "Check off the original item here or under Your weekly targets in Daily Capture."],
    example: {
      title: "A weekly plan",
      fields: [
        ["Week", "30 Nov – 6 Dec"],
        ["Objective", "Finish Polity Part III"],
        ["Activity", "Revise Fundamental Rights"],
        ["Linked goal", "Study 50 hours this week"],
      ],
    },
    effects: [
      { module: "Daily Capture", text: "This week’s open items appear under Your weekly targets.", kind: "automatic" },
      { module: "My Habits", text: "A habit that counts planned activities counts each one you complete.", kind: "automatic" },
      { module: "Performance Review", text: "A review of the period includes the plan’s completed work.", kind: "automatic" },
      { module: "Short Term Goals", text: "A linked goal shows beside the plan. Its progress is unchanged.", kind: "optional" },
    ],
  },
  habits: habitsGuide,
  life: lifeGuide,
  mocks: {
    title: "Record a mock test",
    steps: ["Choose Log mock.", "Enter the test, date and score. Add section detail if you have it.", "Save and open the attempt to check its breakdown."],
    example: {
      title: "A prelims mock",
      fields: [
        ["Test name", "Prelims GS · Mock 12"],
        ["Score", "104 of 200"],
        ["Attempted / correct", "82 / 54"],
      ],
    },
    effects: [
      { module: "Mock Analytics", text: "Score and accuracy trends, and the marks lost to negative marking, include it.", kind: "automatic" },
      { module: "Short Term Goals", text: "Goals measuring mocks attempted or the average score move.", kind: "automatic" },
      { module: "Study Coach", text: "The coach reads your recent mocks when it suggests what to work on.", kind: "automatic" },
    ],
  },
  currentAffairs: {
    title: "Capture a current affairs note",
    steps: ["Choose Add note.", "Give it a title and record the key point. Add source and tags when useful.", "Save and use search or filters to find it later."],
    example: {
      title: "A news note",
      fields: [
        ["Headline", "RBI holds the repo rate at 6.5%"],
        ["Category", "Economy"],
        ["Source", "The Hindu, 6 Dec"],
        ["Tags", "monetary policy, inflation"],
      ],
    },
    effects: [
      { module: "Current Affairs", text: "Search and the filters find it by headline, tag or category.", kind: "automatic" },
      { module: "Short Term Goals", text: "A goal counting current affairs logged counts it.", kind: "automatic" },
    ],
  },
  library: {
    title: "Add a book and track reading",
    steps: ["Choose Add book and enter its title.", "Fill in the subject or reading details you know.", "Open the saved book to update its progress."],
    example: {
      title: "A book in progress",
      fields: [
        ["Title", "Indian Polity"],
        ["Author", "M. Laxmikanth"],
        ["Total pages", "820"],
        ["Current page", "310"],
      ],
    },
    effects: [
      { module: "Library", text: "Progress follows the page you reach. Reaching the last page marks it finished.", kind: "automatic" },
      { module: "Short Term Goals", text: "A goal counting books finished counts it once you finish.", kind: "automatic" },
    ],
  },
  mistakes: {
    title: "Record and correct a mistake",
    steps: ["Choose Log mistake.", "Enter the topic or question, then note what went wrong.", "Review the mistake later and update its status when you can answer it."],
    example: {
      title: "A mistake from a mock",
      fields: [
        ["Topic", "Writ jurisdiction"],
        ["Error category", "Conceptual"],
        ["Question", "Which courts can issue writs to enforce any legal right?"],
        ["Correct answer", "High Courts, under Article 226"],
      ],
    },
    effects: [
      { module: "Mistake Tracker", text: "Each review you get right pushes the next one further out: 3, 7, 16, then 35 days. A miss brings it back tomorrow.", kind: "automatic" },
      { module: "Mistake Tracker", text: "Three right in a row marks it mastered.", kind: "automatic" },
      { module: "Short Term Goals", text: "A goal counting mistakes mastered counts it then.", kind: "automatic" },
    ],
  },
  knowledgeGraph: {
    title: "Connect topics",
    steps: ["Select a topic node in the graph.", "Open its details and choose the topic to connect it with.", "Use Create link to save the relationship between the two topics."],
    example: {
      title: "A link between topics",
      fields: [
        ["Topic", "Fundamental Rights"],
        ["Linked to", "Directive Principles of State Policy"],
      ],
    },
    effects: [
      { module: "Knowledge Graph", text: "Both topics show the link, in the graph and in each topic’s details.", kind: "automatic" },
    ],
    note: "A link changes neither topic’s progress.",
  },
  diary: {
    title: "Write a diary entry",
    steps: ["Choose New entry and check its date.", "Write what you want to remember in the editor.", "Save the entry and find it again in the diary list."],
    example: {
      title: "A diary entry",
      fields: [
        ["Date", "Today"],
        ["Title", "Second thoughts about the optional"],
        ["Entry", "Whatever you want to remember, in your own words"],
      ],
    },
    effects: [
      { module: "Short Term Goals", text: "Only a goal you set to count diary entries counts it, as a number.", kind: "optional" },
    ],
    note: "Nothing else reads your diary: not your reviews, the coach, your habits or reminders.",
  },
  performanceReview: {
    title: "Write a performance review",
    steps: ["Choose a period and open its review.", "Read the figures gathered from your records, then add your reflection.", "Save a draft to finish later or complete the review."],
    example: {
      title: "A weekly review",
      fields: [
        ["Period", "Week of 23 – 29 Nov"],
        ["What went well?", "Kept to the morning revision every day"],
        ["What will you change?", "Phone in another room after 9 PM"],
      ],
    },
    effects: [
      { module: "Performance Review", text: "Completing it keeps the period’s figures as they were, beside your answers.", kind: "automatic" },
    ],
    note: "Reviews never read your Personal Diary.",
  },
  coach: {
    title: "Act on a Study Coach suggestion",
    steps: ["Open a suggestion in your briefing.", "Check the evidence and read the proposed action.", "Apply it when you agree, or use the available controls to defer or dismiss it."],
    example: {
      title: "A suggestion",
      fields: [
        ["Suggestion", "Economy has had no study time for two weeks"],
        ["Evidence", "Last studied on 19 Nov · 12 of 18 topics not started"],
        ["Proposed change", "Add “Economy: inflation” to this week’s plan, high priority"],
      ],
    },
    effects: [
      { module: "Roadmap or Revision", text: "Applying makes only the change the suggestion shows.", kind: "next" },
      { module: "Study Coach", text: "A suggestion you defer or dismiss is remembered, so it doesn’t keep coming back.", kind: "automatic" },
    ],
  },
};

export function entryGuideForPath(pathname: string): EntryGuide | undefined {
  const feature = featureForPath(pathname);
  return feature ? guides[feature] : undefined;
}

/** The guide for a Daily Capture section, which shares the standalone pages' forms. */
export function entryGuideForSection(section: CaptureSection): EntryGuide {
  return section === "life" ? lifeGuide : section === "goals" ? goalsGuide : section === "habit" ? habitsGuide : captureGuide;
}
