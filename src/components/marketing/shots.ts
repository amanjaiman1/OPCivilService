/**
 * Product screenshots used on the public site. They come from
 * scripts/seo-screenshots.ts, which runs the real app with a made-up sample
 * account ("Meera"), so no real person's data appears anywhere.
 *
 * Desktop shots are 1280×800 CSS pixels at 1.5×; phone shots 390×844 at 1.5×.
 * Re-taken on 4 December 2026 for DoOrDie 2.0: the new Home, Roadmap, Your day,
 * Short Term Goals, My Habits, Personal Diary and My Health, the "Update
 * today" dock, and Echo and Focus Mode on a phone.
 */

export interface Shot {
  src: string;
  width: number;
  height: number;
  alt: string;
}

const desktop = { width: 1920, height: 1200 };
const phone = { width: 585, height: 1266 };

export const SHOTS = {
  dashboard: {
    src: "/product/dashboard.webp",
    ...desktop,
    alt: "DoOrDie Home for a sample aspirant: a greeting, day 150 of preparation for UPSC CSE 2027 with 170 days to go, one next step (continue today's entry) and Your Today, with 3h 30m of an 8-hour study target recorded",
  },
  dashboardMobile: {
    src: "/product/dashboard-mobile.webp",
    ...phone,
    alt: "DoOrDie Home on a phone: 170 days to go, the greeting, day 150 of preparation for UPSC CSE 2027, and the next step, continue today's entry, with 3h 30m of the 8-hour target recorded",
  },
  roadmap: {
    src: "/product/roadmap.webp",
    ...desktop,
    alt: "The Roadmap: a path from this week and this month, each with 4 of 6 activities done, to this year, not yet planned, then the next step, continue this week's plan, and where today falls, the week of 30 November 2026",
  },
  roadmapMobile: {
    src: "/product/roadmap-mobile.webp",
    ...phone,
    alt: "The Roadmap on a phone: My plans and Create a plan, the path from this week and this month, each 4 of 6 done, to this year, and the next step, continue this week's plan",
  },
  subjects: {
    src: "/product/subjects.webp",
    ...desktop,
    alt: "Subject Progress: 29% syllabus confidence across 108 topics, 4 topics mastered, 20% revised or better and 11 topics untouched for 45 days or more, with where the syllabus stands, the weakest ground and what has gone cold",
  },
  subjectsMobile: {
    src: "/product/subjects-mobile.webp",
    ...phone,
    alt: "Subject Progress on a phone: 29% syllabus confidence across 108 topics, 4 of 108 mastered, 20% revised or better and 11 topics untouched for 45 days or more",
  },
  journal: {
    src: "/product/journal.webp",
    ...desktop,
    alt: "The Daily Journal: Entries, Topics and Analysis views, search and filters, and 111 entries by day, each with its hours, subjects, a line from the day and its mood",
  },
  journalMobile: {
    src: "/product/journal-mobile.webp",
    ...phone,
    alt: "The Daily Journal on a phone: search and filters, 111 entries, and December 2026's days, each with its hours, subjects and mood",
  },
  journalEntry: {
    src: "/product/journal-entry.webp",
    ...desktop,
    alt: "Your day, the daily entry: Daily Journal, Life, Goals and Habits, and what you studied: 3h 30m, 4h 30m short of the 8-hour target, by subject (Economy, Ethics and Current Affairs), with topics completed and Review & finish",
  },
  journalEntryMobile: {
    src: "/product/journal-entry-mobile.webp",
    ...phone,
    alt: "Your day on a phone: the Daily Journal, Life, Goals and Habits tabs, and what you studied: 3h 30m, 4h 30m short of the 8-hour target, by subject, with Review & finish",
  },
  revision: {
    src: "/product/revision.webp",
    ...desktop,
    alt: "Revision: 3 items overdue, 4 due today, 8 in the next seven days and an average confidence of 2.5 out of 5, with a chart of items falling due over the fortnight ahead and how confident each item is",
  },
  revisionMobile: {
    src: "/product/revision-mobile.webp",
    ...phone,
    alt: "Revision on a phone: 3 overdue, 4 due today, 8 in the next seven days and an average confidence of 2.5 out of 5, above the items falling due in the fortnight ahead",
  },
  heatmap: {
    src: "/product/heatmap.webp",
    ...desktop,
    alt: "Study Heatmap: a current streak of 15 days and a longest of 22, 686 hours over 111 active days, 6.2 hours per active day, a best day of 9 hours, and the past 12 months shaded by hours studied",
  },
  mocks: {
    src: "/product/mocks.webp",
    ...desktop,
    alt: "Mock Analytics for Prelims GS: a latest score of 86.9 out of 200, a 39.2% average over 10 mocks, a best of 47.5%, 61% accuracy, 21.3 marks lost per mock to negative marking and a projected 91, above the chart of scores",
  },
  mocksMobile: {
    src: "/product/mocks-mobile.webp",
    ...phone,
    alt: "Mock Analytics on a phone for Prelims GS: a latest score of 86.9 out of 200, a 39.2% average, a best of 47.5%, 61% accuracy, 21.3 marks lost per mock to negative marking and a projected 91",
  },
  mistakes: {
    src: "/product/mistakes.webp",
    ...desktop,
    alt: "Mistake Tracker: 16 mistakes, 12 active, 5 due now and 4 mastered, a review card asking about the rights that cannot be suspended during an Emergency, and recurring mistakes grouped by topic",
  },
  goals: {
    src: "/product/goals.webp",
    ...desktop,
    alt: "Short Term Goals: the goal in focus, study 50 hours this week, on track at 37 of 50 hours (74%) and updated from the Daily Journal, with Log study hours and View progress",
  },
  goalsMobile: {
    src: "/product/goals-mobile.webp",
    ...phone,
    alt: "Short Term Goals on a phone: New goal, then the goal in focus, study 50 hours this week, on track at 37 of 50 hours with 13 hours remaining",
  },
  habits: {
    src: "/product/habits.webp",
    ...desktop,
    alt: "My Habits for today: 2 of 4 done, then each habit with its state, such as answer writing ready for its check-in and waking up early, from My Health, not recorded yet",
  },
  habitsMobile: {
    src: "/product/habits-mobile.webp",
    ...phone,
    alt: "My Habits on a phone: 2 of 4 done today, answer writing ready for its check-in, and waking up early not recorded yet",
  },
  diary: {
    src: "/product/diary.webp",
    ...desktop,
    alt: "The Personal Diary: a little space for yourself, Write a new entry, a note that the writing is private, and a prompt to start from: What am I avoiding, and why?",
  },
  diaryMobile: {
    src: "/product/diary-mobile.webp",
    ...phone,
    alt: "The Personal Diary on a phone: Write a new entry, the note that the writing is private, and a prompt: What am I avoiding, and why?",
  },
  coach: {
    src: "/product/coach.webp",
    ...desktop,
    alt: "Study Coach: 170 days to the exam, a 15-day streak, 31% readiness, a 45% mock average, 7 revisions due and an average mood of 3.8 out of 5, with a short written read on what to focus on next",
  },
  reviews: {
    src: "/product/reviews.webp",
    ...desktop,
    alt: "Performance Review: choose a week, month, year or custom dates to look back on, each already measured, above study hours for the last 8 weeks",
  },
  wellbeing: {
    src: "/product/wellbeing.webp",
    ...desktop,
    alt: "My Health for today: 43 minutes of exercise, 3.5 km walked, 2.4 litres of water, 143 minutes of screen time, a weight of 67.5 kg and 2.4 hours of deep work, with last night's sleep below",
  },
  wellbeingMobile: {
    src: "/product/wellbeing-mobile.webp",
    ...phone,
    alt: "My Health on a phone: today's exercise, walking, running, water, meditation, screen time, weight and deep work, beside the 3h 30m studied in the journal",
  },
  echoMobile: {
    src: "/product/echo-mobile.webp",
    ...phone,
    alt: "Echo in Your day on a phone, at Review: 3 changes to the Daily Journal, such as 2 hours of Polity & Governance today and Fundamental Rights completed, each ticked, above Confirm and save 3 changes",
  },
  focusMobile: {
    src: "/product/focus-mobile.webp",
    ...phone,
    alt: "Focus Mode on a phone in a session on Polity & Governance: 20:43 left in round 1 of 4 and 4 minutes focused, with Pause, Finish, and buttons to add 5, 10 or 15 minutes",
  },
} satisfies Record<string, Shot>;

export type ShotKey = keyof typeof SHOTS;

export const SAMPLE_NOTE = "Screenshots from the app, using a sample account with made-up data.";
