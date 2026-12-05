import type { WalkthroughId } from "./types";

/* ════════════════════════════════════════════════════════════════
   INTERACTIVE WALKTHROUGHS — the form replicas, as data
   A faithful description of each real entry form: its sections, its
   fields in order, their labels, placeholders and options, and the
   `data-demo` id the virtual pointer and the sandbox use for each. The
   player (components/walkthrough/player/replica.tsx) renders these with
   the app's own form primitives (ui/form), so the demonstration shows
   the real controls and layout, not a drawing of them.

   The labels here are checked against the real form files by a contract
   test (contracts.ts, tests/walkthroughs-contract), so a field that is
   renamed or removed in the form makes the walkthrough's test fail
   rather than letting it drift out of date.
   ════════════════════════════════════════════════════════════════ */

export type FieldKind =
  | "text"
  | "textarea"
  | "number"
  | "date"
  | "select"
  | "segmented"
  | "rating"
  | "quality"
  | "checkbox"
  | "toggle"
  | "stepper"
  | "chips"
  | "timefield"
  | "studyRows"
  | "readout"
  | "note";

export interface FieldOption {
  value: string;
  label: string;
}

export interface FieldDef {
  /** The id the sandbox keys this field's value by, and the pointer targets. */
  demo: string;
  kind: FieldKind;
  label?: string;
  hint?: string;
  placeholder?: string;
  options?: FieldOption[];
  /** For number/stepper: the unit shown inside or after the box. */
  unit?: string;
  /** For a readout: a format hint the renderer understands ("percent", "hours"). */
  format?: string;
  /** Marks a field the form requires, for the renderer's quiet asterisk. */
  required?: boolean;
  /** Narrow a field so a row can hold two. */
  width?: "full" | "half" | "auto";
}

export type GroupVariant = "hero" | "plain" | "section" | "bare" | "well";

export interface Group {
  id: string;
  heading?: string;
  hint?: string;
  icon?: string;
  variant?: GroupVariant;
  fields: FieldDef[];
  /** Lay the fields out in two columns from `sm`. */
  columns?: boolean;
}

export interface TabDef {
  id: string;
  label: string;
  icon: string;
}

export interface ReplicaSchema {
  /** The form's own title, as its dialog or page shows it. */
  title: string;
  subtitle?: string;
  /**
   * A field holding an ISO date, shown under the title the way the real form's
   * dialog shows its date (formatDate). Takes the place of `subtitle`.
   */
  subtitleDate?: string;
  /** Daily Capture and a few others switch sections; the active one is `sectionField`. */
  tabs?: { demo: string; items: TabDef[] };
  sectionField?: string;
  /** When tabs are present, groups are keyed by tab id; otherwise it's a flat list. */
  body: Group[] | Record<string, Group[]>;
  /** The Save control's demo id and label. */
  save: { demo: string; label: string };
}

/* ── shared option lists, from the real forms ─────────────────── */

const SUBJECTS: FieldOption[] = [
  { value: "demo-ancient", label: "Ancient Indian History" },
  { value: "demo-polity", label: "Polity & Governance" },
  { value: "demo-economy", label: "Economy" },
  { value: "demo-geography", label: "Geography" },
];

const GOAL_PERIODS: FieldOption[] = [
  { value: "thisWeek", label: "This week" },
  { value: "thisMonth", label: "This month" },
  { value: "everyWeek", label: "Every week" },
  { value: "byDate", label: "By a date" },
];

/* ── the replicas ─────────────────────────────────────────────── */

const studyGroup: Group = {
  id: "study",
  heading: "Study",
  hint: "What you studied today, and for how long.",
  icon: "GraduationCap",
  variant: "hero",
  fields: [{ demo: "study.rows", kind: "studyRows", label: "Study by subject" }],
};

const topicsGroup: Group = {
  id: "topics",
  heading: "Topics completed",
  hint: "Choose a subject, then find or add a topic.",
  icon: "BookOpenCheck",
  variant: "hero",
  fields: [
    { demo: "topics.subject", kind: "select", label: "Topic subject", options: [{ value: "", label: "All subjects · new topics stay unassigned" }, ...SUBJECTS] },
    { demo: "topics.search", kind: "text", placeholder: "Search the syllabus or type a topic…" },
    { demo: "topics.chips", kind: "chips", label: "Topics completed" },
    { demo: "topics.schedule", kind: "checkbox", label: "Put this topic on the revision queue." },
  ],
};

/**
 * Daily Capture as Project ONE shows it: Your day, opened by the dock's Add
 * entry. Its overview (the question, Echo, Quick log and the four
 * categories), then each category, then Review & finish.
 */
const DAILY_CAPTURE: ReplicaSchema = {
  title: "Your day",
  subtitle: "Daily Capture",
  tabs: {
    demo: "capture.section",
    items: [
      { id: "overview", label: "Your day", icon: "Sparkles" },
      { id: "day", label: "Daily Journal", icon: "NotebookPen" },
      { id: "life", label: "Life", icon: "Activity" },
      { id: "goals", label: "Goals", icon: "Target" },
      { id: "habit", label: "Habits", icon: "CircleCheck" },
    ],
  },
  sectionField: "capture.section",
  save: { demo: "capture.save", label: "Review & finish" },
  body: {
    overview: [
      {
        id: "ask",
        heading: "What did you do today?",
        hint: "Speak, type or enter your progress manually.",
        variant: "bare",
        fields: [],
      },
      {
        id: "echo",
        heading: "Tell Echo, or ask it.",
        hint: "Record your study, topics, revision and health, set a goal, or ask how your preparation is going. You review every change first.",
        icon: "AudioLines",
        variant: "hero",
        fields: [
          {
            demo: "echo.input",
            kind: "segmented",
            label: "How to tell Echo",
            options: [
              { value: "voice", label: "Speak" },
              { value: "typed", label: "Type" },
            ],
          },
          { demo: "echo.words", kind: "textarea", label: "What you did", placeholder: "For example: I studied Polity for two hours and revised Parliament." },
          { demo: "echo.review", kind: "readout", label: "What Echo would change" },
        ],
      },
      {
        id: "quick",
        heading: "Quick log",
        hint: "One tap adds to your entry. Nothing is saved until you finish.",
        variant: "section",
        fields: [{ demo: "quick.items", kind: "chips", label: "Quick log" }],
      },
      {
        id: "manual",
        heading: "Prefer to enter it yourself?",
        hint: "Open any of them. None has to be filled.",
        variant: "section",
        fields: [{ demo: "capture.categories", kind: "chips", label: "Categories" }],
      },
    ],
    day: [
      studyGroup,
      topicsGroup,
      {
        id: "weekly",
        heading: "Your weekly targets",
        hint: "Check off the work you finished on this day.",
        variant: "section",
        fields: [{ demo: "weekly.items", kind: "chips", label: "Weekly targets" }],
      },
      {
        id: "revision",
        heading: "Revision",
        icon: "Repeat",
        variant: "plain",
        fields: [{ demo: "revision.due", kind: "chips", label: "Due revisions" }],
      },
      {
        id: "feelings",
        heading: "How the day felt",
        icon: "Activity",
        variant: "plain",
        columns: true,
        fields: [
          { demo: "feel.mood", kind: "rating", label: "Mood" },
          { demo: "feel.focus", kind: "rating", label: "Focus" },
        ],
      },
    ],
    life: [
      {
        id: "sleep",
        heading: "Sleep",
        icon: "Moon",
        variant: "section",
        fields: [
          { demo: "life.bedtime", kind: "timefield", label: "Went to bed" },
          { demo: "life.wake", kind: "timefield", label: "Woke up" },
          { demo: "life.quality", kind: "quality", label: "How well you slept" },
        ],
      },
      {
        id: "movement",
        heading: "Movement",
        icon: "Activity",
        variant: "section",
        columns: true,
        fields: [
          { demo: "life.exercise", kind: "number", label: "Exercise (min)", unit: "min", placeholder: "Not recorded" },
          { demo: "life.water", kind: "number", label: "Water (L)", unit: "L", placeholder: "Not recorded" },
        ],
      },
    ],
    goals: [
      {
        id: "goals",
        heading: "Goals you're working on",
        hint: "Update the ones you worked on; the rest can wait.",
        variant: "section",
        fields: [
          { demo: "goals.reading", kind: "stepper", label: "Your new total", unit: "of 3 chapters" },
          { demo: "goals.link", kind: "toggle", label: "Worked on this" },
        ],
      },
    ],
    habit: [
      {
        id: "habits",
        heading: "Habits",
        hint: "Habits that update from your records fill in by themselves.",
        variant: "section",
        fields: [
          { demo: "habit.study", kind: "readout", label: "Daily study", hint: "Done from your journal" },
          { demo: "habit.news", kind: "toggle", label: "Read the newspaper" },
        ],
      },
    ],
  },
};

/**
 * Home (Project GENESIS), as its three zones and the Daily Capture it opens:
 * a section each, so the walkthrough can show one at a time. The figures
 * are worked out on the example world by Home's own readers (outcomes.ts).
 */
const HOME: ReplicaSchema = {
  title: "Home",
  tabs: {
    demo: "home.zone",
    items: [
      { id: "world", label: "World", icon: "Sparkles" },
      { id: "today", label: "Today", icon: "CalendarCheck" },
      { id: "growth", label: "Growth", icon: "BarChart3" },
      { id: "capture", label: "Capture", icon: "PenSquare" },
    ],
  },
  sectionField: "home.zone",
  save: { demo: "home.save", label: "Finish my entry" },
  body: {
    world: [
      {
        id: "world",
        heading: "Your World",
        hint: "Who, which day, and what it's all for.",
        icon: "Sparkles",
        variant: "hero",
        fields: [
          { demo: "home.greeting", kind: "readout", label: "Greeting" },
          { demo: "home.journey", kind: "readout", label: "Your preparation" },
        ],
      },
      {
        id: "next",
        heading: "Your next step",
        hint: "One thing that matters now, and why it's there.",
        icon: "Target",
        variant: "well",
        fields: [
          { demo: "home.next", kind: "readout", label: "Next step" },
          { demo: "home.why", kind: "readout", label: "Why" },
          { demo: "home.choice", kind: "chips", label: "Your choice" },
        ],
      },
    ],
    today: [
      {
        id: "today",
        heading: "Your Today",
        hint: "Today, from your own records.",
        icon: "CalendarCheck",
        variant: "section",
        fields: [
          { demo: "home.study", kind: "readout", label: "Study" },
          { demo: "home.revision", kind: "readout", label: "Revision" },
          { demo: "home.plan", kind: "readout", label: "This week's plan" },
          { demo: "home.habit", kind: "toggle", label: "Read the newspaper" },
        ],
      },
    ],
    growth: [
      {
        id: "growth",
        heading: "Your Growth",
        hint: "Recorded effort, and the moments that mattered.",
        icon: "BarChart3",
        variant: "section",
        fields: [
          { demo: "home.effort", kind: "readout", label: "Last 14 days" },
          { demo: "home.moments", kind: "chips", label: "Moments of progress" },
          { demo: "home.insights", kind: "readout", label: "More insights" },
        ],
      },
    ],
    capture: [studyGroup],
  },
};

const JOURNAL: ReplicaSchema = {
  title: "New entry",
  subtitleDate: "journal.date",
  save: { demo: "journal.save", label: "Save entry" },
  body: [
    { id: "date", heading: "Date", variant: "bare", columns: true, fields: [{ demo: "journal.date", kind: "date", label: "Date" }] },
    { id: "study", heading: "Study", variant: "section", fields: [{ demo: "study.rows", kind: "studyRows", label: "Study by subject" }] },
    topicsGroup,
    {
      id: "notes",
      heading: "Notes",
      variant: "section",
      fields: [
        { demo: "journal.highlight", kind: "text", placeholder: "One line that captures the day" },
        { demo: "journal.reflection", kind: "textarea", placeholder: "How did today really go?" },
      ],
    },
  ],
};

/**
 * Short Term Goals (Project ASCEND): New goal, one sentence, how it will be
 * tracked, Finish, the goal in focus, progress (by itself, or two presses
 * for a goal you update), Mark complete, achievements, and the targets
 * shared from the weekly Roadmap. The groups follow the page top to bottom.
 */
const GOALS: ReplicaSchema = {
  title: "Short Term Goals",
  subtitle: "Decide. Begin. Progress. Achieve. Nothing in this example is saved.",
  save: { demo: "goals.save", label: "Finish & create goal" },
  body: [
    {
      id: "space",
      heading: "Small victories. Extraordinary destinations.",
      variant: "well",
      fields: [{ demo: "goal.start", kind: "segmented", label: "Start", options: [{ value: "new", label: "New goal" }, { value: "example", label: "Start from an example" }] }],
    },
    {
      id: "intent",
      heading: "What would you like to achieve?",
      variant: "section",
      fields: [
        { demo: "goal.intent", kind: "text", placeholder: "e.g. Study 40 hours this week", required: true },
        { demo: "goal.understood", kind: "chips", label: "Understood" },
        { demo: "goal.templates", kind: "chips", label: "Suggested goals" },
      ],
    },
    {
      id: "suggested",
      heading: "Here's how we'll track it",
      variant: "section",
      columns: true,
      fields: [
        { demo: "goal.target", kind: "number", label: "Number of hours", unit: "hours", width: "half" },
        { demo: "goal.period", kind: "select", label: "Time period", options: GOAL_PERIODS, width: "half" },
      ],
    },
    { id: "tracking", heading: "Updates automatically", variant: "well", fields: [{ demo: "goal.tracking", kind: "readout", format: "text" }] },
    { id: "reading", heading: "Your current progress", variant: "well", fields: [{ demo: "goal.preview", kind: "readout", format: "text" }] },
    {
      id: "focus",
      heading: "Your focus right now",
      variant: "well",
      fields: [
        { demo: "goal.focus", kind: "readout", label: "In focus", format: "text" },
        { demo: "goal.progress", kind: "readout", label: "Updates from Daily Journal", format: "percent" },
      ],
    },
    {
      id: "own",
      heading: "Update progress",
      hint: "For a goal you update yourself: a new total, or the plus button to add to it.",
      variant: "well",
      fields: [
        { demo: "goal.own", kind: "stepper", label: "Your new total", unit: "chapters" },
        { demo: "goal.reached", kind: "readout", label: "Then", format: "text" },
      ],
    },
    {
      id: "achieve",
      heading: "Look how far you've come.",
      variant: "well",
      fields: [
        { demo: "goal.complete", kind: "segmented", label: "When it's done", options: [{ value: "done", label: "Mark complete" }] },
        { demo: "goal.achievements", kind: "chips", label: "Your achievements" },
      ],
    },
    { id: "shared", heading: "From your weekly Roadmap", variant: "well", fields: [{ demo: "goal.shared", kind: "readout", label: "Shared, not copied", format: "text" }] },
  ],
};

const HABITS: ReplicaSchema = {
  title: "Habit Studio",
  subtitle: "Say what you'd like to do consistently. DoOrDie checks it for you where it can.",
  save: { demo: "habit.save", label: "Finish & build habit" },
  body: [
    {
      id: "start",
      heading: "My Habits",
      hint: "Find your rhythm. Small actions. Repeated with purpose.",
      variant: "well",
      fields: [{ demo: "habit.start", kind: "segmented", label: "Begin", options: [{ value: "new", label: "New habit" }] }],
    },
    {
      id: "intent",
      heading: "What would you like to do consistently?",
      variant: "section",
      fields: [
        { demo: "habit.intent", kind: "text", placeholder: "e.g. Study for 6 hours every day", required: true },
        { demo: "habit.understood", kind: "chips", label: "Understood" },
        { demo: "habit.templates", kind: "chips", label: "Suggested habits" },
      ],
    },
    {
      id: "yours",
      heading: "Here's your habit",
      variant: "section",
      fields: [
        { demo: "habit.what", kind: "readout", label: "Your habit", format: "text" },
        { demo: "habit.when", kind: "readout", label: "When", format: "text" },
        { demo: "habit.progress", kind: "readout", label: "Progress", format: "text" },
        { demo: "habit.target", kind: "number", label: "Study at least", unit: "hours" },
        { demo: "habit.schedule", kind: "segmented", label: "How often?", options: [{ value: "daily", label: "Every day" }, { value: "weekdays", label: "Selected days" }, { value: "weekly", label: "A few days each week" }] },
      ],
    },
    {
      id: "tracking",
      heading: "We'll check this automatically",
      variant: "well",
      fields: [
        { demo: "habit.tracking", kind: "readout", format: "text" },
        { demo: "habit.manual", kind: "checkbox", label: "Let me also mark it done myself" },
      ],
    },
    { id: "preview", heading: "How it would look today", variant: "well", fields: [{ demo: "habit.preview", kind: "readout", format: "text" }] },
    {
      id: "today",
      heading: "Today's Rhythm",
      variant: "well",
      fields: [
        { demo: "habit.today", kind: "readout", label: "The Rhythm Ring", format: "text" },
        { demo: "habit.check", kind: "checkbox", label: "Read the newspaper: done today" },
        { demo: "habit.auto", kind: "readout", label: "Updates from Daily Journal", format: "text" },
      ],
    },
    {
      id: "recover",
      heading: "Your rhythm over time",
      variant: "well",
      fields: [
        { demo: "habit.calendar", kind: "readout", label: "The Rhythm Calendar", format: "text" },
        { demo: "habit.rest", kind: "readout", label: "Rest days and pauses", format: "text" },
      ],
    },
  ],
};

/** The Roadmap (Project HORIZON): the next step, the Planning Studio's four steps, Finish, then the plan worked through and reviewed. */
const ROADMAP: ReplicaSchema = {
  title: "Roadmap",
  subtitle: "Every destination begins with a direction. Nothing here is saved.",
  save: { demo: "roadmap.finish", label: "Finish planning" },
  body: [
    {
      id: "journey",
      heading: "Your next step",
      hint: "A new Roadmap starts empty. Nothing is planned for you.",
      variant: "well",
      fields: [
        { demo: "roadmap.journey", kind: "readout", label: "Where you are now", format: "text" },
        { demo: "roadmap.start", kind: "segmented", label: "Start", options: [{ value: "first", label: "Create my first plan" }, { value: "explore", label: "Explore how it works" }] },
      ],
    },
    {
      id: "direction",
      heading: "How far ahead would you like to plan?",
      variant: "section",
      fields: [
        { demo: "plan.level", kind: "segmented", options: [{ value: "week", label: "The next 7 days" }, { value: "month", label: "A month" }, { value: "year", label: "A year" }] },
        { demo: "plan.window", kind: "readout", label: "Which week?", format: "text" },
      ],
    },
    {
      id: "intention",
      heading: "What would you like to achieve?",
      variant: "section",
      fields: [{ demo: "plan.title", kind: "text", label: "Title", placeholder: "e.g. Finish five chapters of Modern History" }],
    },
    {
      id: "actions",
      heading: "Make it actionable",
      hint: "Activity: the work you will actually do.",
      variant: "section",
      fields: [
        { demo: "plan.activities", kind: "chips", label: "Activities" },
        { demo: "plan.status", kind: "readout", label: "Saving", format: "text" },
      ],
    },
    {
      id: "work",
      heading: "My plans",
      variant: "well",
      fields: [
        { demo: "plan.saved", kind: "readout", label: "Find a plan…", format: "text" },
        { demo: "plan.progress", kind: "readout", label: "Planned work done", format: "percent" },
        { demo: "plan.review", kind: "segmented", label: "Review this week", options: [{ value: "planned", label: "What you planned" }, { value: "completed", label: "What you completed" }, { value: "finish", label: "Finish review" }] },
      ],
    },
  ],
};

const SUBJECTS_SCHEMA: ReplicaSchema = {
  title: "Subject Progress",
  save: { demo: "subject.save", label: "Add subject" },
  body: [
    {
      id: "subject",
      heading: "New subject",
      hint: "Add a subject, then fill in its topics from the card.",
      variant: "section",
      columns: true,
      fields: [
        { demo: "subject.name", kind: "text", label: "Name", placeholder: "e.g. Internal Security", required: true },
        { demo: "subject.paper", kind: "select", label: "Paper", options: [{ value: "GS1", label: "General Studies I" }, { value: "GS2", label: "General Studies II" }, { value: "GS3", label: "General Studies III" }, { value: "GS4", label: "Ethics (GS IV)" }] },
      ],
    },
    {
      id: "topics",
      heading: "Topics",
      hint: "Add a topic, then set its status as you study.",
      variant: "section",
      fields: [
        { demo: "subject.topic", kind: "text", placeholder: "Add a topic…" },
        { demo: "subject.status", kind: "segmented", label: "Status", options: [{ value: "untouched", label: "Untouched" }, { value: "learning", label: "Learning" }, { value: "revised", label: "Revised" }, { value: "mastered", label: "Mastered" }] },
        { demo: "subject.confidence", kind: "readout", label: "Confidence", format: "percent" },
      ],
    },
  ],
};

const REVISION: ReplicaSchema = {
  title: "Revision",
  save: { demo: "revision.record", label: "Recalled" },
  body: [
    {
      id: "due",
      heading: "Due today",
      hint: "Tick what you actually revised — saving reschedules it.",
      variant: "section",
      fields: [
        { demo: "revision.topic", kind: "readout", label: "Topic", format: "text" },
        { demo: "revision.result", kind: "segmented", label: "Result", options: [{ value: "recalled", label: "Recalled" }, { value: "forgot", label: "Didn't stick" }] },
        { demo: "revision.next", kind: "readout", label: "Next due", format: "text" },
      ],
    },
  ],
};

const LIFE: ReplicaSchema = {
  title: "Log the day",
  subtitle: "Fill in what you know. Empty boxes are saved as not recorded, never as zero.",
  save: { demo: "life.save", label: "Save" },
  body: [
    {
      id: "sleep",
      heading: "Sleep",
      icon: "Moon",
      variant: "section",
      fields: [
        { demo: "life.bedtime", kind: "timefield", label: "Went to bed" },
        { demo: "life.wake", kind: "timefield", label: "Woke up" },
        { demo: "life.asleep", kind: "number", label: "Time asleep, if different (h)", unit: "h", placeholder: "Not recorded" },
        { demo: "life.quality", kind: "quality", label: "How well you slept" },
      ],
    },
    {
      id: "movement",
      heading: "Movement",
      icon: "Activity",
      variant: "section",
      columns: true,
      fields: [
        { demo: "life.exercise", kind: "number", label: "Exercise (min)", unit: "min", placeholder: "Not recorded" },
        { demo: "life.water", kind: "number", label: "Water (L)", unit: "L", placeholder: "Not recorded" },
      ],
    },
  ],
};

const SLEEP: ReplicaSchema = {
  title: "How did you sleep?",
  subtitle: "Last night's bedtime and wake-up, before the day starts.",
  save: { demo: "sleep.save", label: "Save and start my day" },
  body: [
    {
      id: "times",
      heading: "Your night",
      variant: "section",
      fields: [
        { demo: "sleep.bedtime", kind: "timefield", label: "Last night · Went to bed" },
        { demo: "sleep.wake", kind: "timefield", label: "Today morning · Woke up" },
        { demo: "sleep.duration", kind: "readout", label: "Time in bed", format: "text" },
      ],
    },
    {
      id: "asleep",
      heading: "Did you fall asleep later?",
      hint: "Enter actual time asleep if you were awake for part of the night.",
      variant: "well",
      fields: [{ demo: "sleep.asleep", kind: "number", label: "Actual time asleep (hours)", unit: "h", placeholder: "e.g. 6.5" }],
    },
  ],
};

const MOCKS: ReplicaSchema = {
  title: "Log a mock test",
  subtitle: "Capture section-wise detail to unlock the full analytics.",
  save: { demo: "mock.save", label: "Save mock" },
  body: [
    {
      id: "test",
      heading: "The test",
      variant: "section",
      columns: true,
      fields: [
        { demo: "mock.name", kind: "text", label: "Test name", placeholder: "e.g. Prelims GS FLT #14", required: true },
        { demo: "mock.type", kind: "select", label: "Type", options: [{ value: "Prelims GS", label: "Prelims GS" }, { value: "Prelims CSAT", label: "Prelims CSAT" }, { value: "Mains GS", label: "Mains GS" }] },
      ],
    },
    {
      id: "section",
      heading: "Section breakdown",
      variant: "section",
      columns: true,
      fields: [
        { demo: "mock.attempted", kind: "number", label: "Attempted" },
        { demo: "mock.correct", kind: "number", label: "Correct" },
        { demo: "mock.score", kind: "readout", label: "Score", format: "text" },
      ],
    },
  ],
};

const CURRENT_AFFAIRS: ReplicaSchema = {
  title: "Add note",
  save: { demo: "ca.save", label: "Save" },
  body: [
    {
      id: "note",
      heading: "The note",
      variant: "section",
      fields: [
        { demo: "ca.title", kind: "text", label: "Headline", placeholder: "What happened?", required: true },
        { demo: "ca.summary", kind: "textarea", label: "Summary", placeholder: "Why it matters for the exam…" },
        { demo: "ca.category", kind: "select", label: "Category", options: [{ value: "Economy", label: "Economy" }, { value: "Polity", label: "Polity" }, { value: "Environment", label: "Environment" }] },
        { demo: "ca.tags", kind: "chips", label: "Tags" },
        { demo: "ca.prelims", kind: "checkbox", label: "Prelims" },
      ],
    },
  ],
};

const LIBRARY: ReplicaSchema = {
  title: "Add a book",
  save: { demo: "book.save", label: "Save" },
  body: [
    {
      id: "book",
      heading: "The book",
      variant: "section",
      fields: [
        { demo: "book.title", kind: "text", label: "Title", placeholder: "e.g. Indian Polity", required: true },
        { demo: "book.author", kind: "text", label: "Author", placeholder: "e.g. M. Laxmikanth" },
        { demo: "book.total", kind: "number", label: "Total pages", width: "half" },
        { demo: "book.current", kind: "number", label: "Current page", hint: "Use 0 if you haven't started reading.", width: "half" },
      ],
    },
  ],
};

const MISTAKES: ReplicaSchema = {
  title: "Log a mistake",
  subtitle: "Enter a topic or the question. Add the correction when you know it.",
  save: { demo: "mistake.save", label: "Save mistake" },
  body: [
    {
      id: "mistake",
      heading: "The mistake",
      variant: "section",
      fields: [
        { demo: "mistake.subject", kind: "select", label: "Subject", options: SUBJECTS },
        { demo: "mistake.category", kind: "select", label: "Error category", options: [{ value: "Conceptual", label: "Conceptual" }, { value: "Factual", label: "Factual" }, { value: "Careless", label: "Careless" }] },
        { demo: "mistake.topic", kind: "text", label: "Topic", placeholder: "e.g. Anti-Defection Law" },
        { demo: "mistake.correct", kind: "text", label: "Correct answer", placeholder: "The right answer" },
        { demo: "mistake.explanation", kind: "textarea", label: "Explanation / takeaway", placeholder: "Why the correct answer is right — and how you'll remember it." },
      ],
    },
  ],
};

/** The Personal Diary (Project SOLACE): open it, write, see it save itself, Finish, find it again. */
const DIARY: ReplicaSchema = {
  title: "Personal Diary",
  subtitle: "Open. Write. Finish. Revisit. Only you can read it.",
  save: { demo: "diary.finish", label: "Finish" },
  body: [
    {
      id: "open",
      heading: "A little space for yourself.",
      hint: "Nothing to set up first: no title, category, tags or prompt is needed.",
      variant: "well",
      fields: [{ demo: "diary.start", kind: "segmented", label: "Start", options: [{ value: "new", label: "Write a new entry" }, { value: "prompt", label: "Write with this prompt" }] }],
    },
    {
      id: "write",
      heading: "Write",
      variant: "bare",
      fields: [
        { demo: "diary.status", kind: "readout", label: "Saves automatically", format: "text" },
        { demo: "diary.title", kind: "text", placeholder: "Give this moment a title..." },
        { demo: "diary.body", kind: "textarea", placeholder: "Whatever is on your mind, this space is yours." },
        { demo: "diary.optional", kind: "chips", label: "Optional, if you want them" },
      ],
    },
    {
      id: "entries",
      heading: "Your entries",
      variant: "well",
      fields: [
        { demo: "diary.entries", kind: "readout", label: "In your diary", format: "text" },
        { demo: "diary.reopen", kind: "segmented", label: "Open it again", options: [{ value: "read", label: "Read" }, { value: "edit", label: "Edit entry" }] },
      ],
    },
  ],
};

const PERFORMANCE_REVIEW: ReplicaSchema = {
  title: "Weekly review",
  subtitle: "The figures are gathered for you; you answer six questions.",
  save: { demo: "review.save", label: "Complete review" },
  body: [
    { id: "figures", heading: "Figures", variant: "well", fields: [{ demo: "review.figures", kind: "readout", label: "Figures", format: "text" }] },
    {
      id: "reflection",
      heading: "Your reflection",
      variant: "section",
      fields: [
        { demo: "review.well", kind: "textarea", label: "What went well?", placeholder: "Kept to the morning revision every day." },
        { demo: "review.change", kind: "textarea", label: "What will you change?", placeholder: "Phone in another room after 9 PM." },
      ],
    },
  ],
};

const COACH: ReplicaSchema = {
  title: "A suggestion",
  subtitle: "Worked out by fixed rules from your records, with the evidence.",
  save: { demo: "coach.apply", label: "Apply changes" },
  body: [
    {
      id: "suggestion",
      heading: "Economy has had no study time for two weeks",
      variant: "section",
      fields: [
        { demo: "coach.evidence", kind: "readout", label: "The evidence", format: "text" },
        { demo: "coach.change", kind: "readout", label: "If you apply it", format: "text" },
      ],
    },
  ],
};

const KNOWLEDGE_GRAPH: ReplicaSchema = {
  title: "Connect topics",
  save: { demo: "graph.link", label: "Create link" },
  body: [
    {
      id: "link",
      heading: "Link to a topic",
      variant: "section",
      fields: [
        { demo: "graph.topic", kind: "readout", label: "Topic", format: "text" },
        { demo: "graph.search", kind: "text", placeholder: "Search topics to link…" },
        { demo: "graph.target", kind: "readout", label: "Linked to", format: "text" },
      ],
    },
  ],
};

const FEEDBACK: ReplicaSchema = {
  title: "Help & feedback",
  subtitle: "A bug, an idea, a question — with a screenshot if it helps.",
  save: { demo: "feedback.send", label: "Send to the team" },
  body: [
    {
      id: "message",
      heading: "What it's about",
      variant: "section",
      fields: [
        { demo: "feedback.topic", kind: "segmented", label: "What it's about", options: [{ value: "bug", label: "Bug report" }, { value: "feature", label: "Feature request" }, { value: "suggestion", label: "Suggestion" }] },
        { demo: "feedback.message", kind: "textarea", label: "Your message", placeholder: "It would help if the Roadmap could…" },
        { demo: "feedback.details", kind: "toggle", label: "Include technical details" },
      ],
    },
  ],
};

const PRODUCT_REVIEW: ReplicaSchema = {
  title: "Review DoOrDie",
  subtitle: "Rate the app, say what helped, and choose what may be shared.",
  save: { demo: "product.send", label: "Send review" },
  body: [
    {
      id: "rating",
      heading: "Your rating",
      variant: "section",
      fields: [
        { demo: "product.rating", kind: "rating", label: "Your rating" },
        { demo: "product.headline", kind: "text", label: "A headline", placeholder: "Finally, one place for my whole preparation" },
        { demo: "product.public", kind: "toggle", label: "Public student testimonial" },
      ],
    },
  ],
};

/** Focus Mode (components/focus), Project FLOW: choose a way to study, focus, then decide about the journal. */
const FOCUS: ReplicaSchema = {
  title: "Focus Mode",
  subtitle: "Choose · Focus · Accomplish. Measured from the clock.",
  save: { demo: "focus.save", label: "Add 45 minutes to Journal" },
  body: [
    {
      id: "choose",
      heading: "Make this moment count.",
      hint: "How would you like to study?",
      variant: "section",
      columns: true,
      fields: [
        { demo: "focus.mode", kind: "segmented", label: "How would you like to study?", width: "full", options: [{ value: "pomodoro", label: "Quick focus" }, { value: "deep", label: "Deep concentration" }, { value: "countdown", label: "Set my own time" }, { value: "stopwatch", label: "Study freely" }] },
        { demo: "focus.length", kind: "segmented", label: "Focus for", options: [{ value: "25", label: "25 min" }, { value: "45", label: "45 min" }, { value: "60", label: "60 min" }, { value: "90", label: "90 min" }] },
        { demo: "focus.subject", kind: "select", label: "What are you studying?", options: SUBJECTS },
      ],
    },
    {
      id: "session",
      heading: "Focus",
      hint: "One clock, the action that matters now, and nothing else competing.",
      variant: "hero",
      fields: [
        { demo: "focus.timer", kind: "readout", label: "Timer", format: "text" },
        { demo: "focus.control", kind: "segmented", label: "Controls", options: [{ value: "start", label: "Start focusing" }, { value: "pause", label: "Pause" }, { value: "resume", label: "Resume" }, { value: "finish", label: "Finish" }] },
        { demo: "focus.minimized", kind: "toggle", label: "Minimize: the session keeps running beside the dock" },
      ],
    },
    {
      id: "review",
      heading: "Add this study time to your Daily Journal?",
      variant: "well",
      fields: [
        { demo: "focus.measured", kind: "readout", label: "Another step forward.", format: "text" },
        { demo: "focus.journal", kind: "readout", label: "Polity in today's journal", format: "text" },
      ],
    },
  ],
};

/** Project Echo (components/echo), Project FLOW: tell it, check it, answer it, review it, confirm it. */
const ECHO: ReplicaSchema = {
  title: "Echo",
  subtitle: "Tell · Review · Done. Nothing is saved until you confirm.",
  save: { demo: "echo.save", label: "Confirm and save 3 changes" },
  body: [
    {
      id: "tell",
      heading: "How was your study day?",
      hint: "Tell Echo what you accomplished. Review the changes before saving them.",
      variant: "section",
      fields: [
        { demo: "echo.mode", kind: "segmented", label: "Speak or type", options: [{ value: "voice", label: "Start speaking" }, { value: "typed", label: "I'd rather type" }] },
        { demo: "echo.text", kind: "textarea", label: "What did you accomplish?", placeholder: "For example: I studied Polity for two hours and revised Parliament." },
        { demo: "echo.read", kind: "segmented", label: "Then", options: [{ value: "idle", label: "Not reviewed yet" }, { value: "read", label: "Review changes" }] },
      ],
    },
    {
      id: "clarify",
      heading: "Which topic did you mean?",
      hint: "One question at a time, with the choices your own records offer.",
      variant: "well",
      fields: [{ demo: "echo.answer", kind: "segmented", label: "You said “Fedralism”", options: [{ value: "", label: "Not answered" }, { value: "federalism", label: "Federalism" }, { value: "rights", label: "Fundamental Rights" }] }],
    },
    {
      id: "review",
      heading: "Here's what I'll update",
      variant: "well",
      fields: [
        { demo: "echo.study", kind: "readout", label: "Study time · Polity · Today", format: "text" },
        { demo: "echo.revision", kind: "readout", label: "Revision · Federalism · Today", format: "text" },
        { demo: "echo.water", kind: "readout", label: "My Health · Water · Today", format: "text" },
        { demo: "echo.health", kind: "toggle", label: "Allow health readings" },
      ],
    },
    {
      id: "done",
      heading: "Done",
      variant: "plain",
      fields: [{ demo: "echo.outcome", kind: "readout", label: "What became of it", format: "text" }],
    },
  ],
};

export const REPLICAS: Record<WalkthroughId, ReplicaSchema> = {
  home: HOME,
  "daily-capture": DAILY_CAPTURE,
  focus: FOCUS,
  echo: ECHO,
  journal: JOURNAL,
  goals: GOALS,
  habits: HABITS,
  roadmap: ROADMAP,
  subjects: SUBJECTS_SCHEMA,
  revision: REVISION,
  life: LIFE,
  sleep: SLEEP,
  mocks: MOCKS,
  "current-affairs": CURRENT_AFFAIRS,
  library: LIBRARY,
  mistakes: MISTAKES,
  diary: DIARY,
  "performance-review": PERFORMANCE_REVIEW,
  coach: COACH,
  "knowledge-graph": KNOWLEDGE_GRAPH,
  feedback: FEEDBACK,
  "product-review": PRODUCT_REVIEW,
};
