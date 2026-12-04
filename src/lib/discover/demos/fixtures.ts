import { deepFreeze } from "../demo-runtime";

/* ════════════════════════════════════════════════════════════════
   PROJECT DISCOVER — synthetic fixtures
   Everything a demonstration starts from. Made up for the purpose:
   no student's subjects, words, records or ids, and no account id a
   real account could have (real ones are UUIDs; these aren't).
   Frozen, so a demonstration can't change them for the next run.
   ════════════════════════════════════════════════════════════════ */

/** Marks anything a demonstration produces. A real account id is a UUID, so this can never be one. */
export const SYNTHETIC_ACCOUNT_ID = "discover-sample";

export const DEMO_SUBJECTS = deepFreeze([
  { id: "demo-polity", name: "Polity" },
  { id: "demo-history", name: "Modern History" },
  { id: "demo-geography", name: "Geography" },
  { id: "demo-economy", name: "Economy" },
  { id: "demo-ethics", name: "Ethics" },
] as const);

/** The demonstrations' "today": a Monday, so a week reads Monday to Sunday. */
export const DEMO_TODAY = "2026-12-07";

export const GOAL_SENTENCES = deepFreeze(["Study 40 hours this week", "Finish Modern History by 31 December", "Score 120 in my next mock"] as const);

export const HABIT_SENTENCES = deepFreeze(["Wake up before 6 AM", "Study for 6 hours every day", "Read the newspaper daily"] as const);

/** A made-up week of Focus sessions, for the sample's history and insights. */
export const FOCUS_HISTORY = deepFreeze([
  { id: "sample-h1", mode: "deep" as const, minutes: 90, when: "Monday" },
  { id: "sample-h2", mode: "pomodoro" as const, minutes: 50, when: "Yesterday" },
  { id: "sample-h3", mode: "countdown" as const, minutes: 30, when: "Yesterday" },
]);

/**
 * A made-up diary, for the SOLACE sample. Nobody wrote these: they show the
 * library, reading and writing on entries that belong to no one.
 */
export const DIARY_ENTRIES = deepFreeze([
  {
    id: "sample-d1",
    date: "2026-12-06",
    title: "A slow Sunday, on purpose",
    content: "Took the morning off revision and walked to the lake. Came back and finished the Polity notes without forcing it.",
    tags: ["rest", "polity"],
    category: "Reflection",
    pinned: true,
  },
  {
    id: "sample-d2",
    date: "2026-12-04",
    title: "The mock went better than I feared",
    content: "Scored better in CSAT than last time. Two silly mistakes in economy, both from reading too fast. Noted them for tomorrow.",
    tags: ["mocks"],
    category: "Progress",
    important: true,
  },
  {
    id: "sample-d3",
    date: "2026-11-29",
    title: "",
    content: "Couldn't sleep, so I wrote down everything worrying me. It looked smaller on paper.",
    tags: [],
    category: "Reflection",
  },
  {
    id: "sample-d4",
    date: "2026-11-21",
    title: "Why I started",
    content: "Reading my first entry again. I want to remember how much I wanted this on the hard days.",
    tags: ["motivation"],
    category: "Gratitude",
    pinned: true,
  },
]);

/** A short Pomodoro, so the whole session plays in a few virtual minutes. */
export const FOCUS_FIXTURE = deepFreeze({
  mode: "pomodoro" as const,
  plan: { focusMin: 25, shortBreakMin: 5, longBreakMin: 15, longEvery: 4, cycles: 2, autoBreak: false },
  objective: "Polity: Fundamental Rights",
  subjectId: "demo-polity",
  zone: "Asia/Kolkata",
  /** What the made-up journal holds for the subject before the session. */
  journalHoursBefore: 2.5,
});
