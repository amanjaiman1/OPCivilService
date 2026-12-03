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
