/**
 * Product screenshots used on the public site. They come from
 * scripts/seo-screenshots.ts, which runs the real app with a made-up sample
 * account ("Meera"), so no real person's data appears anywhere.
 *
 * Desktop shots are 1280×800 CSS pixels at 1.5×; phone shots 390×844 at 1.5×.
 * Re-taken on 2 December 2026, with the navigation, the Log today dock and
 * Daily Capture as the app has them today.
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
    alt: "DoOrDie dashboard for a sample aspirant: a greeting with the day of preparation and the days left to the exam, then the study streak, total hours with the last seven days' trend, days studied and average mood",
  },
  dashboardMobile: {
    src: "/product/dashboard-mobile.webp",
    ...phone,
    alt: "The DoOrDie dashboard on a phone, with the days-to-go counter, the greeting, and the streak and study totals",
  },
  roadmap: {
    src: "/product/roadmap.webp",
    ...desktop,
    alt: "Roadmap overview: this month's and this week's plans, each with its aim and the share of its activities done, the year still to plan, and tiles for this week's progress, overdue activities, milestones ahead and months planned",
  },
  roadmapMobile: {
    src: "/product/roadmap-mobile.webp",
    ...phone,
    alt: "The Roadmap on a phone: overview, yearly, monthly, weekly and find views, the year still to plan, and this month's and this week's plans with their activities done",
  },
  subjects: {
    src: "/product/subjects.webp",
    ...desktop,
    alt: "Syllabus tracker showing overall syllabus confidence, topics mastered, the share revised or better, topics untouched for 45 days, and a bar of untouched, learning, revised and mastered topics",
  },
  subjectsMobile: {
    src: "/product/subjects-mobile.webp",
    ...phone,
    alt: "The syllabus tracker on a phone: overall syllabus confidence, topics mastered, the share revised or better and topics untouched for 45 days",
  },
  journal: {
    src: "/product/journal.webp",
    ...desktop,
    alt: "Daily study journal listing each day with its total hours, the subjects studied, a one-line highlight and the day's mood",
  },
  journalMobile: {
    src: "/product/journal-mobile.webp",
    ...phone,
    alt: "The daily study journal on a phone: search and filters, then each day with its total hours, the subjects studied, a one-line highlight and the day's mood",
  },
  journalEntry: {
    src: "/product/journal-entry.webp",
    ...desktop,
    alt: "Daily Capture, the day's entry form: the past week to pick a day, tabs for study, life, goals and habits, and the study tab with hours by subject against the daily target beside topics completed",
  },
  journalEntryMobile: {
    src: "/product/journal-entry-mobile.webp",
    ...phone,
    alt: "Daily Capture, the day's entry form, on a phone: the past week, the study, life, goals and habits tabs, and the day's hours by subject against the daily target",
  },
  revision: {
    src: "/product/revision.webp",
    ...desktop,
    alt: "Revision tracker with overdue, due-today and next-seven-days counts, a chart of revisions falling due over the next fortnight, and how confident each item is",
  },
  revisionMobile: {
    src: "/product/revision-mobile.webp",
    ...phone,
    alt: "The revision tracker on a phone: overdue, due-today, next-seven-days and average-confidence counts above a chart of items falling due over the next fortnight",
  },
  heatmap: {
    src: "/product/heatmap.webp",
    ...desktop,
    alt: "Study heatmap with the current and longest streak, total hours, active days, average hours per active day, best day, and a year of daily squares shaded by hours studied",
  },
  mocks: {
    src: "/product/mocks.webp",
    ...desktop,
    alt: "Mock test analytics for Prelims GS: latest score, average, best, accuracy of attempted questions, marks lost to negative marking per mock, and a chart of scores across mocks",
  },
  mocksMobile: {
    src: "/product/mocks-mobile.webp",
    ...phone,
    alt: "Mock test analytics on a phone for Prelims GS: latest score, average, best, accuracy of attempted questions, marks lost to negative marking per mock and a projected score",
  },
  mistakes: {
    src: "/product/mistakes.webp",
    ...desktop,
    alt: "Mistake tracker with totals, a review card asking a question from a past mistake, and recurring mistakes grouped by topic and error type",
  },
  goals: {
    src: "/product/goals.webp",
    ...desktop,
    alt: "Short Term Goals that measure themselves: counts of active, completed and overdue goals and overall progress, filters, and a goal of 50 study hours this week, fed by the journal and marked at risk",
  },
  coach: {
    src: "/product/coach.webp",
    ...desktop,
    alt: "Study coach summary: days to the exam, streak, readiness, mock average, revisions due and mood, with a short written read on what to focus on next",
  },
  reviews: {
    src: "/product/reviews.webp",
    ...desktop,
    alt: "Performance review: choose a week, month, year or custom dates to look back on, each already measured, above a chart of study hours over the last eight weeks",
  },
  wellbeing: {
    src: "/product/wellbeing.webp",
    ...desktop,
    alt: "My Health for the day: exercise, walking, running, water, meditation, screen time, weight and deep work, with last night's sleep and sleep averages below",
  },
} satisfies Record<string, Shot>;

export type ShotKey = keyof typeof SHOTS;

export const SAMPLE_NOTE = "Screenshots from the app, using a sample account with made-up data.";
