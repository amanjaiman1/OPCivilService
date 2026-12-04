/**
 * PROJECT REVELATION — the demonstration account filmed for DoOrDie 2.0.
 *
 * One made-up aspirant, Meera, followed through a year of preparation: every
 * name, number and note is invented. Built from the first film's account
 * (../demo-data.ts) and extended so a 2026 film can show what the app does
 * now: a populated year for the Study Heatmap, mocks across that year, the
 * Roadmap from year to week, the goal and habit the film creates from a
 * sentence (Project INTENT), weekly targets that match the topic logged on
 * camera, and a last week with open work for the Study Coach to carry.
 *
 * Two versions of the same account:
 *   story     the account the interactions are filmed on. Today's study is
 *             not logged yet (the film logs it in Daily Capture), and the
 *             goal "Study 40 hours this week" and the habit "Wake up before
 *             6 AM" don't exist yet (the film creates them from a sentence).
 *   showcase  the same account a moment later: today is logged exactly as
 *             the film logs it, and the goal and habit exist exactly as the
 *             app creates them. Every other shot is filmed on this one, so
 *             the whole film shows one consistent day.
 *
 * Nothing here computes a result: progress, streaks, analytics, the
 * heatmap, the coach's suggestions and the review's figures are worked out
 * by the app from these records. Dates are relative to the day the capture
 * runs and the randomness is seeded, so a re-run films the same account.
 *
 * It is restored into a fresh account on the local mock Supabase
 * (scripts/mock-supabase.mjs), an in-memory database discarded when the
 * capture ends. No real account or production data is touched.
 */

import { buildBooks, buildHabits, buildSyllabus, buildTopicLinks } from "../../../../src/lib/seed";
import { sleepDayKey, toISODate } from "../../../../src/lib/utils";
import { SR_INTERVALS } from "../../../../src/lib/revision";
import { WALKTHROUGHS as REGISTRY } from "../../../../src/lib/walkthroughs/registry";
import type {
  Book,
  ChronicleData,
  CurrentAffair,
  Goal,
  Habit,
  JournalEntry,
  LifeEntry,
  Mistake,
  MistakeCategory,
  MockSection,
  MockTest,
  PlanItem,
  Reflection,
  Review,
  RevisionItem,
  RoadmapPlan,
  ThemeMode,
  TopicStatus,
} from "../../../../src/lib/types";

/**
 * story     before the film's two sentences: no INTENT goal or habit, today not logged
 * captured  after them, before Daily Capture: the goal and habit exist (as the app
 *           made them on camera), today not logged
 * showcase  after Daily Capture too
 * focused   after Focus Mode too: the film's 45-minute Polity session added to
 *           today's journal, as Focus's "Add 45 min to Journal" adds it (the
 *           Echo take starts from this day)
 */
export type Variant = "story" | "captured" | "showcase" | "focused";

/* ── deterministic randomness ─────────────────────────────────── */

let seed = 20261203;
function rand(): number {
  seed |= 0;
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const between = (a: number, b: number) => a + rand() * (b - a);
const int = (a: number, b: number) => Math.floor(between(a, b + 1));
const pick = <T,>(xs: T[]): T => xs[Math.floor(rand() * xs.length)];
const half = (n: number) => Math.round(n * 2) / 2;
const pad2 = (n: number) => String(n).padStart(2, "0");

/**
 * The moment the film is set: Thursday 3 December 2026, 18:54 in India. The
 * browser's clock is installed at this instant (stage.ts), and every date here
 * is counted from it, so takes filmed hours apart still show the same day.
 */
export const FILM_NOW = new Date(process.env.FILM_NOW ?? "2026-12-03T13:24:00.000Z");
const today = new Date(FILM_NOW);
today.setHours(12, 0, 0, 0);
export const daysAgo = (n: number): string => {
  const d = new Date(today);
  d.setDate(d.getDate() - n);
  return toISODate(d);
};
const stampAgo = (n: number, hour = 9) => {
  const d = new Date(today);
  d.setDate(d.getDate() - n);
  d.setHours(hour, 0, 0, 0);
  return d.toISOString();
};
const clock = (mins: number) => {
  const m = ((Math.round(mins) % 1440) + 1440) % 1440;
  return `${pad2(Math.floor(m / 60))}:${pad2(m % 60)}`;
};

/** The aspirant began a little under a year ago. */
export const START = 330;
/** Days off around a festival, about three and a half weeks ago. */
const BREAK = new Set([23, 24, 25]);

function weekStartMonday(d: Date): Date {
  const x = new Date(d);
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
  x.setHours(12, 0, 0, 0);
  return x;
}
const WEEK = weekStartMonday(today);
const wkDay = (n: number) => {
  const d = new Date(WEEK);
  d.setDate(d.getDate() + n);
  return toISODate(d);
};

/* ── what the film does on camera, and its exact result ───────── */

/** What the film types into Daily Capture. */
export const CAPTURE = {
  blocks: [
    { label: "Polity & Governance", subjectId: "polity", hours: 2.5 },
    { label: "Economy", subjectId: "economy", hours: 2 },
    { label: "Sociology (Optional)", subjectId: "sociology", hours: 2 },
  ],
  topic: { search: "Parliam", name: "Parliament", subjectId: "polity", topicId: "polity-t3" },
  highlight: "Parliament and its committees, with notes",
} as const;

export const INTENT_GOAL = "Study 40 hours this week";
export const INTENT_HABIT = "Wake up before 6 AM";

/** Next week's plan, made in the Roadmap's Planning Studio on camera. */
export const HORIZON = {
  title: "Ethics and a CSAT mock",
  activities: ["Ethics: two case studies a day", "CSAT Mock 06, with analysis"],
  /** This week's activity ticked off in the Execution Workspace. */
  tick: "Ten GS Paper II answers, timed",
} as const;

/** The diary entry written on camera (made up). */
export const DIARY = {
  title: "Up before six",
  body: "Finished Parliament today, and the committees finally make sense. Up before six again.",
} as const;

/** What the film types into Echo: four changes across three modules, from Meera's own records. */
export const ECHO_SENTENCE =
  "Today I studied two more hours of Polity, revised Fundamental Rights, drank another litre of water and read thirty more pages of Indian Economy.";

/** The Focus session the film runs, in minutes of Polity & Governance. */
export const FOCUS_MINUTES = 45;

/** Today, as Daily Capture saves what the film types (and, `focused`, with Focus's 45 minutes added). */
function todayEntry(focused = false): JournalEntry {
  const date = daysAgo(0);
  const extra = (id: string) => (focused && id === "polity" ? FOCUS_MINUTES / 60 : 0);
  return {
    id: `j-${date}`,
    date,
    wakeTime: "05:11",
    sleepTime: "22:41",
    blocks: CAPTURE.blocks.map((b) => ({ subjectId: b.subjectId, hours: b.hours + extra(b.subjectId), topics: [] })),
    totalHours: CAPTURE.blocks.reduce((a, b) => a + b.hours + extra(b.subjectId), 0),
    completedTopics: [{ id: `tc-${date}`, name: CAPTURE.topic.name, subjectId: CAPTURE.topic.subjectId, topicId: CAPTURE.topic.topicId }],
    booksStudied: [],
    revisionSessions: [],
    mocksAttempted: [],
    currentAffairs: [],
    mood: 4,
    energy: 4,
    motivation: 4,
    focus: 5,
    wins: [],
    failures: [],
    lessons: [],
    highlights: CAPTURE.highlight,
    reflection: "",
    tags: [],
  };
}

/** The goal INTENT makes of "Study 40 hours this week" (lib/goals.ts emptyGoal via goal-adapter). */
function intentGoal(): Goal {
  return {
    id: "g-week",
    title: INTENT_GOAL,
    horizon: "Weekly",
    metric: "studyHours",
    target: 40,
    current: 0,
    status: "Active",
    createdOn: daysAgo(0),
    category: "Study",
    priority: "Medium",
    deadline: wkDay(6),
  } as Goal;
}

/** The habit INTENT makes of "Wake up before 6 AM" (habit-adapter planToInput). */
function intentHabit(): Habit {
  return {
    id: "h-wake",
    name: INTENT_HABIT,
    icon: "sunrise",
    category: "Sleep",
    source: "life",
    metric: "wakeBy",
    target: 6 * 60,
    schedule: { kind: "daily" },
    cadence: "daily",
    createdOn: daysAgo(0),
    countFrom: daysAgo(0),
    targetPerWeek: 7,
    log: {},
  } as Habit;
}

/**
 * Every interactive walkthrough already watched, at its current version (an
 * older version reads as "updated" and puts a dot on How to fill): none opens
 * over a shot, and no button carries the dot.
 */
const WATCHED: Record<string, number> = Object.fromEntries(REGISTRY.map((w) => [w.id, w.version]));

export function revelationData(themeMode: ThemeMode, variant: Variant): ChronicleData & Record<string, unknown> {
  seed = 20261203;
  // `story`: today isn't logged yet. `intent`: the film's goal and habit exist.
  // `story` and `captured`: today isn't logged yet. `showcase` and `focused`: it is.
  const story = variant === "story" || variant === "captured";
  const intent = variant !== "story";
  const subjects = buildSyllabus("Sociology");
  const progress: Record<string, TopicStatus[]> = {
    // Parliament (the fourth) is what the film completes today.
    polity: ["mastered", "mastered", "revised", story ? "untouched" : "learning", "revised", "revised", "learning", "revised", "learning"],
    economy: ["revised", "revised", "learning", "revised", "learning", "learning", "untouched", "learning"],
    geography: ["revised", "learning", "untouched", "revised", "learning", "learning", "untouched"],
    "modern-history": ["revised", "revised", "revised", "mastered", "revised", "learning", "learning", "untouched"],
    environment: ["learning", "revised", "learning", "untouched", "learning", "untouched", "untouched"],
    ethics: ["learning", "learning", "untouched", "untouched", "untouched", "learning", "untouched", "untouched"],
    sociology: ["revised", "learning", "learning", "learning", "untouched", "learning", "untouched"],
    csat: ["revised", "learning", "revised", "learning", "untouched"],
    "current-affairs": ["learning", "learning", "revised", "learning", "learning", "untouched"],
    "art-culture": ["learning", "untouched", "untouched", "untouched", "learning", "untouched", "untouched"],
    ir: ["learning", "learning", "untouched", "untouched", "learning", "untouched"],
    society: ["learning", "untouched", "learning", "untouched", "untouched", "untouched"],
    "social-justice": ["learning", "untouched", "untouched", "learning", "untouched", "untouched"],
    "sci-tech": ["untouched", "untouched", "untouched", "untouched", "untouched", "learning"],
    essay: ["learning", "untouched", "untouched", "learning", "untouched", "learning"],
  };
  for (const s of subjects) {
    const plan = progress[s.id] ?? [];
    s.topics = s.topics.map((t, i) => {
      const status = plan[i] ?? "untouched";
      if (status === "untouched") return t;
      if (t.id === CAPTURE.topic.topicId) return { ...t, status, confidence: 35, revisionCount: 0, lastTouched: daysAgo(0) };
      const confidence = status === "mastered" ? int(82, 95) : status === "revised" ? int(58, 76) : int(28, 50);
      const revisionCount = status === "mastered" ? int(4, 5) : status === "revised" ? int(2, 3) : int(0, 1);
      return { ...t, status, confidence, revisionCount, lastTouched: daysAgo(int(2, 60)) };
    });
  }
  const studied = subjects.flatMap((s) =>
    s.topics.filter((t) => t.status !== "untouched" && t.id !== CAPTURE.topic.topicId).map((t) => ({ s, t })),
  );

  /* journal: a year of study, rising from four hours to seven and a half */
  const pool = ["polity", "polity", "economy", "economy", "geography", "modern-history", "environment", "sociology", "sociology", "csat", "current-affairs", "ethics", "ir", "art-culture"];
  const highlights = [
    "Two hours of answer writing, slow but better structured",
    "Revised Fundamental Rights from my own notes",
    "Mock review took longer than the mock, worth it",
    "Economy: inflation and monetary policy finally clicked",
    "Sociology thinkers, Durkheim and Weber compared",
    "Short day, but the revision queue is clear",
    "Mapped the monsoon chapter onto PYQ themes",
    "CSAT practice: comprehension accuracy up",
    "Environment: protected areas and conventions",
    "Ethics case study practice with a timer",
    "Newspaper plus two editorials summarised",
    "Temple architecture, with sketches",
  ];
  const gsDays = [184, 170, 156, 142, 128, 114, 100, 86, 72, 58, 44, 30, 16, 2];
  const mockDays = new Map<number, string>();
  gsDays.forEach((d, n) => mockDays.set(d, `Prelims GS Mock ${pad2(n + 1)}`));
  const journal: JournalEntry[] = [];
  const accomplished: string[] = [];
  for (let i = START - 2; i >= 1; i--) {
    // The last two weeks are always logged, and fixed: this week so far (Monday
    // to Wednesday, 20.5 h before today) and a last week of 44 h, up on the one before.
    if (BREAK.has(i) || (i > 13 && rand() < 0.09)) continue;
    const date = daysAgo(i);
    const weekday = new Date(`${date}T12:00:00`).getDay();
    const ramp = 4 + ((START - i) / START) * 3.4;
    const fixed: Record<number, number> = { 13: 5, 12: 6, 11: 5.5, 10: 6.5, 9: 5, 8: 6, 7: 5.5, 6: 7.5, 5: 6.5, 4: 7, 3: 7.5, 2: 6, 1: 7 };
    const hours = fixed[i] ?? Math.max(2.5, Math.min(10, half(ramp + between(-1.2, 1.3) - (weekday === 0 ? 1.5 : 0))));
    const subjectsToday = [...new Set(Array.from({ length: int(2, 4) }, () => pick(pool)))];
    let left = hours;
    const blocks = subjectsToday
      .map((id, k) => {
        const share = k === subjectsToday.length - 1 ? left : Math.max(0.5, half(hours / subjectsToday.length + between(-0.5, 0.5)));
        left = Math.max(0, left - share);
        const subject = subjects.find((s) => s.id === id)!;
        return { subjectId: id, hours: share, topics: [pick(subject.topics).name] };
      })
      .filter((b) => b.hours > 0);
    const total = blocks.reduce((a, b) => a + b.hours, 0);
    const good = total >= 7;
    const done = rand() < 0.3 ? pick(studied) : null;
    journal.push({
      id: `j-${date}`,
      date,
      wakeTime: clock(5 * 60 + int(0, 75)),
      sleepTime: clock(22 * 60 + int(20, 80)),
      blocks,
      totalHours: total,
      completedTopics: done ? [{ id: `tc-${date}`, name: done.t.name, subjectId: done.s.id, topicId: done.t.id }] : [],
      booksStudied: [],
      revisionSessions:
        rand() < 0.6
          ? Array.from({ length: int(1, 2) }, () => {
              const { s, t } = pick(studied);
              return { subjectId: s.id, topic: t.name, minutes: pick([20, 30, 40]) };
            })
          : [],
      mocksAttempted: mockDays.has(i) ? [{ name: mockDays.get(i)! }] : [],
      currentAffairs: [],
      mood: Math.min(5, Math.max(2, Math.round(between(2.6, 4.4) + (good ? 0.5 : -0.3)))),
      energy: int(2, 5),
      motivation: Math.min(5, int(3, 5)),
      focus: Math.min(5, Math.max(2, Math.round(between(2.5, 4.5) + (good ? 0.4 : 0)))),
      wins: rand() < 0.4 ? [pick(["Hit the daily target", "Cleared every revision due", "First answer under 7 minutes", "No phone until noon"])] : [],
      failures: rand() < 0.22 ? [pick(["Lost an hour to scrolling", "Skipped answer writing", "Slept late"])] : [],
      lessons: rand() < 0.3 ? [pick(["Revise before starting new topics", "Short breaks keep the afternoon alive", "Write the answer outline first"])] : [],
      highlights: pick(highlights),
      reflection: "",
      tags: [],
    });
    if (good && rand() < 0.45) accomplished.push(date);
  }
  if (!story) journal.push(todayEntry(variant === "focused"));

  /* mocks across the year: fourteen Prelims GS, five CSAT, three Mains answer-writing tests */
  const mocks: MockTest[] = [];
  const gsSections: [string, number][] = [["Polity", 15], ["Modern History", 12], ["Geography", 14], ["Economy", 14], ["Environment", 15], ["Science & Tech", 12], ["Current Affairs", 18]];
  gsDays.forEach((d, n) => {
    const p = n / (gsDays.length - 1);
    const accuracy = 0.52 + p * 0.16 + between(-0.035, 0.035);
    const attemptRate = 0.76 + p * 0.11;
    const sections: MockSection[] = gsSections.map(([name, q]) => {
      const strong = name === "Polity" ? 0.12 : name === "Science & Tech" ? -0.1 : name === "Current Affairs" ? -0.05 : 0;
      const attempted = Math.min(q, Math.round(q * (attemptRate + between(-0.08, 0.06))));
      const correct = Math.min(attempted, Math.round(attempted * Math.min(0.92, accuracy + strong + between(-0.06, 0.06))));
      const wrong = attempted - correct;
      return { name, questions: q, attempted, correct, wrong, score: Math.round((correct * 2 - wrong * 0.66) * 10) / 10, max: q * 2, timeSpent: Math.round(q * between(1.05, 1.25)) };
    });
    const attempted = sections.reduce((a, s) => a + s.attempted, 0);
    const correct = sections.reduce((a, s) => a + s.correct, 0);
    const wrong = attempted - correct;
    mocks.push({
      id: `m-gs-${n + 1}`,
      date: daysAgo(d),
      name: `Prelims GS Mock ${pad2(n + 1)}`,
      type: "Prelims GS",
      category: "Prelims",
      provider: "Practice test series",
      score: Math.round((correct * 2 - wrong * 0.66) * 10) / 10,
      max: 200,
      attempted,
      correct,
      wrong,
      unattempted: 100 - attempted,
      negative: Math.round(wrong * 0.66 * 10) / 10,
      markPerQ: 2,
      negPerWrong: 0.66,
      durationMin: 120,
      timeTakenMin: sections.reduce((a, s) => a + (s.timeSpent ?? 0), 0),
      sections,
      weakAreas: ["Science & Tech", "Current Affairs"],
    });
  });
  const csatSections: [string, number][] = [["Comprehension", 27], ["Quantitative", 26], ["Reasoning", 18], ["Data Interpretation", 9]];
  [200, 150, 100, 60, 20].forEach((d, n) => {
    const sections: MockSection[] = csatSections.map(([name, q]) => {
      const attempted = Math.min(q, Math.round(q * between(0.72, 0.9)));
      const correct = Math.min(attempted, Math.round(attempted * (0.64 + n * 0.03 + between(-0.05, 0.05))));
      const wrong = attempted - correct;
      return { name, questions: q, attempted, correct, wrong, score: Math.round((correct * 2.5 - wrong * 0.83) * 10) / 10, max: q * 2.5, timeSpent: Math.round(q * between(1.3, 1.6)) };
    });
    const attempted = sections.reduce((a, s) => a + s.attempted, 0);
    const correct = sections.reduce((a, s) => a + s.correct, 0);
    const wrong = attempted - correct;
    mocks.push({
      id: `m-csat-${n + 1}`,
      date: daysAgo(d),
      name: `CSAT Mock ${pad2(n + 1)}`,
      type: "Prelims CSAT",
      category: "Prelims",
      provider: "Practice test series",
      score: Math.round((correct * 2.5 - wrong * 0.83) * 10) / 10,
      max: 200,
      attempted,
      correct,
      wrong,
      unattempted: 80 - attempted,
      negative: Math.round(wrong * 0.83 * 10) / 10,
      markPerQ: 2.5,
      negPerWrong: 0.83,
      durationMin: 120,
      timeTakenMin: sections.reduce((a, s) => a + (s.timeSpent ?? 0), 0),
      sections,
    });
  });
  [90, 58, 28].forEach((d, n) => {
    const score = [82, 88, 101][n];
    mocks.push({
      id: `m-mains-${n + 1}`,
      date: daysAgo(d),
      name: `GS Paper II answer-writing test ${n + 1}`,
      type: "Mains GS",
      category: "Mains",
      provider: "Practice test series",
      score,
      max: 250,
      durationMin: 180,
      timeTakenMin: 180,
      sections: [{ name: "GS Paper II", attempted: 0, correct: 0, wrong: 0, score, max: 250, timeSpent: 180 }],
    });
  });

  /* revisions: a few overdue, some due today, most ahead */
  const offsets = [-3, -2, -1, 0, 0, 0, 0, 1, 1, 2, 3, 3, 4, 5, 6, 8, 9, 11, 13, 15, 18, 21, 25, 29, 34, 40];
  const revisions: RevisionItem[] = offsets.map((off, i) => {
    const { s, t } = studied[(i * 7) % studied.length];
    const repetitions = t.status === "mastered" ? int(3, 5) : t.status === "revised" ? int(1, 3) : int(0, 1);
    const intervalDays = SR_INTERVALS[Math.min(repetitions, SR_INTERVALS.length - 1)];
    return {
      id: `r-${i}`,
      subjectId: s.id,
      topic: t.name,
      addedOn: daysAgo(intervalDays - off + int(5, 30)),
      lastRevised: daysAgo(intervalDays - off),
      nextDue: daysAgo(-off),
      intervalDays,
      repetitions,
      confidence: Math.min(5, Math.max(1, repetitions + int(1, 2))),
    };
  });
  if (!story) {
    // What saving today's completed topic adds to the schedule.
    revisions.push({ id: "r-today", subjectId: "polity", topic: CAPTURE.topic.name, addedOn: daysAgo(0), nextDue: daysAgo(-1), intervalDays: 1, repetitions: 0, confidence: 2 });
  }

  /* mistakes: correct facts only, since they appear on screen */
  const mistakeDefs: [string, string, MistakeCategory, string, string][] = [
    ["polity", "Constitutional Bodies", "Factual", "Tenure of the Comptroller and Auditor General", "Six years, or until the age of 65, whichever is earlier."],
    ["polity", "Fundamental Rights", "Conceptual", "Rights that cannot be suspended during an Emergency", "Articles 20 and 21 (after the 44th Amendment)."],
    ["economy", "Money & Banking", "Conceptual", "What a cut in the repo rate does", "Banks borrow from the RBI more cheaply, which tends to lower lending rates."],
    ["geography", "Climatology", "Factual", "Coriolis deflection in the southern hemisphere", "To the left of the direction of motion."],
    ["environment", "Agreements", "Factual", "Year the Kyoto Protocol was adopted", "1997."],
    ["modern-history", "Gandhian Era", "Factual", "Year of the Champaran Satyagraha", "1917."],
    ["csat", "Quantitative Aptitude", "Time Pressure", "Left two percentage questions unattempted", "Do the quick arithmetic questions first, then return."],
    ["environment", "Biodiversity", "Guessing", "Biodiversity hotspots with parts in India", "Four: the Himalaya, Indo-Burma, the Western Ghats and Sri Lanka, and Sundaland."],
    ["economy", "Inflation", "Careless", "Marked the statement about WPI as CPI", "Read each statement to the end before marking."],
    ["polity", "Parliament", "Revision Failure", "Quorum of the Lok Sabha", "One-tenth of the total membership of the House."],
    ["sociology", "Sociological Thinkers", "Conceptual", "Weber's ideal type", "An analytical construct for comparison, not an average or a moral ideal."],
    ["geography", "Indian Physiography", "Factual", "Highest peak of the Western Ghats", "Anamudi."],
  ];
  const mistakes: Mistake[] = [];
  mistakeDefs.forEach(([subjectId, topic, category, question, correctAnswer], i) => {
    for (const copy of [0, 1]) {
      if (copy === 1 && i % 3 !== 0) continue;
      const reviewCount = (i + copy) % 4;
      const status = reviewCount >= 3 ? "Mastered" : reviewCount === 0 ? "Open" : "Reviewing";
      mistakes.push({
        id: `x-${i}-${copy}`,
        date: daysAgo(int(3, 80)),
        subjectId,
        topic,
        category,
        question,
        correctAnswer,
        source: pick(["Prelims GS Mock", "Sectional test", "PYQ practice"]),
        status,
        reviewCount,
        lastReviewed: reviewCount ? daysAgo(int(1, 6)) : undefined,
        nextReview: daysAgo(-pick([0, 0, 1, 2, 4, 7])),
        intervalDays: [1, 3, 7, 16][reviewCount] ?? 35,
      });
    }
  });

  /* habits: daily study and revision fill in from the records; news and answer writing are ticked */
  const habits = buildHabits(["study", "news", "answer", "revise"], daysAgo(START - 5), 6);
  const habitOdds: Record<string, number> = { news: 0.84, answer: 0.58 };
  for (const h of habits) {
    // The festival days were a planned break: paused, so they break no streak.
    h.pauses = [{ from: daysAgo(Math.max(...BREAK)), to: daysAgo(Math.min(...BREAK)) }];
    const odds = habitOdds[h.id];
    if (!odds) continue;
    for (let i = START - 6; i >= 1; i--) if (!BREAK.has(i) && rand() < odds) h.log[daysAgo(i)] = true;
    // Yesterday was kept, so today opens on the day's rhythm rather than a missed day.
    h.log[daysAgo(1)] = true;
    // The newspaper every day since the festival: a long streak the pause didn't break.
    if (h.id === "news") for (let i = 1; i <= 34; i++) if (!BREAK.has(i)) h.log[daysAgo(i)] = true;
  }
  // A practice set three days a week (today, a Thursday, is a rest day for it).
  const csat: Habit = {
    id: "csat",
    name: "CSAT practice set",
    icon: "target",
    category: "Study",
    cadence: "daily",
    schedule: { kind: "weekdays", days: [1, 3, 5] },
    createdOn: daysAgo(150),
    log: {},
  };
  for (let i = 150; i >= 1; i--) {
    const wd = new Date(`${daysAgo(i)}T12:00:00`).getDay();
    if ([1, 3, 5].includes(wd) && !BREAK.has(i) && (i <= 3 || rand() < 0.8)) csat.log[daysAgo(i)] = true;
  }
  // Two runs a week, read from My Health; an evening walk paused for now.
  const run: Habit = {
    id: "run",
    name: "Run 3 km",
    icon: "footprints",
    category: "Health",
    cadence: "weekly",
    schedule: { kind: "weekly", timesPerWeek: 2 },
    source: "life",
    metric: "runKm",
    target: 3,
    createdOn: daysAgo(150),
    countFrom: daysAgo(150),
    log: {},
  };
  const walk: Habit = {
    id: "walk",
    name: "Evening walk",
    icon: "heart",
    category: "Health",
    cadence: "daily",
    schedule: { kind: "daily" },
    source: "life",
    metric: "walkKm",
    target: 2,
    createdOn: daysAgo(90),
    countFrom: daysAgo(90),
    pauses: [{ from: daysAgo(4) }],
    log: {},
  };
  habits.push(csat, run, walk);
  if (intent) habits.push(intentHabit());

  /* My Health: a year of nights; the routine settles earlier over the year */
  const lifeLog: LifeEntry[] = [];
  for (let i = START - 2; i >= 0; i--) {
    const date = daysAgo(i);
    const study = i === 0 ? (story ? 0 : variant === "focused" ? 6.5 + FOCUS_MINUTES / 60 : 6.5) : journal.find((e) => e.date === date)?.totalHours ?? 0;
    const settle = Math.min(1, (START - i) / START);
    let bedMins = 23 * 60 + 40 - settle * 55 + between(-22, 22);
    let sleepHours = Math.round(between(6.3, 7.4) * 10) / 10;
    if (i === 0) {
      bedMins = 22 * 60 + 41;
      sleepHours = 6.5;
    }
    lifeLog.push({
      // As the app's own day writer saves a day (store.ts upsertLifeEntry, life-entry.ts).
      id: `life-${date}`,
      date,
      sleepHours,
      sleepHoursSource: "reported",
      sleepTimezone: "Asia/Kolkata",
      sleepQuality: Math.min(5, Math.max(2, Math.round(sleepHours - 2.6 + between(-0.6, 0.6)))),
      bedtime: clock(bedMins),
      wakeTime: clock(bedMins + sleepHours * 60),
      walkKm: Math.round(between(1.2, 4.6) * 10) / 10,
      runKm: rand() < 0.34 ? Math.round(between(3, 6.5) * 10) / 10 : 0,
      exerciseMinutes: int(15, 55),
      exerciseType: pick(["Walk", "Run", "Yoga"]),
      waterLiters: Math.round(between(2, 3.4) * 10) / 10,
      meditationMin: pick([0, 5, 10, 10, 15]),
      weightKg: Math.round((69.4 - settle * 2.1 + between(-0.3, 0.3)) * 10) / 10,
      screenTimeMin: int(65, 185),
      deepWorkHours: Math.round(study * between(0.55, 0.75) * 10) / 10,
    });
  }

  /* goals, books, reviews, reflections, current affairs */
  const goals: Goal[] = [
    ...(intent ? [intentGoal()] : []),
    { id: "g2", title: "Take four Prelims mocks this month", horizon: "Monthly", metric: "mocksTaken", target: 4, unit: "mocks", status: "Active", createdOn: daysAgo(2), category: "Mock tests", priority: "High" },
    {
      id: "g3",
      title: "Bring Polity to 80% mastery",
      horizon: "Quarterly",
      metric: "subjectMastery",
      linkedSubjectId: "polity",
      target: 80,
      unit: "%",
      deadline: daysAgo(-28),
      status: "Active",
      createdOn: daysAgo(60),
      category: "Syllabus",
      priority: "High",
      notes: [
        { id: "gn-1", date: daysAgo(30), text: "Start with the chapters the last mock exposed: Parliament, then the Judiciary." },
        { id: "gn-2", date: daysAgo(9), text: "Revise from my own notes, not the book. It is twice as fast." },
      ],
    },
    { id: "g4", title: "Finish three standard books", horizon: "Long-term", metric: "booksCompleted", target: 3, unit: "books", deadline: daysAgo(-120), status: "Active", createdOn: daysAgo(200), category: "Study", priority: "Medium" },
    { id: "g5", title: "Ninety revision passes this quarter", horizon: "Quarterly", metric: "revisionPasses", target: 90, unit: "passes", status: "Active", createdOn: daysAgo(60), category: "Revision", priority: "Medium" },
    {
      id: "g6",
      title: "Write 100 timed answers",
      horizon: "Long-term",
      metric: "manual",
      target: 100,
      current: 63,
      unit: "answers",
      deadline: daysAgo(-45),
      status: "Active",
      createdOn: daysAgo(70),
      category: "Study",
      priority: "Medium",
      progressLog: [
        { id: "gp-1", date: daysAgo(63), value: 8 },
        { id: "gp-2", date: daysAgo(49), value: 19 },
        { id: "gp-3", date: daysAgo(35), value: 31, note: "First week with an answer every day" },
        { id: "gp-4", date: daysAgo(21), value: 44 },
        { id: "gp-5", date: daysAgo(9), value: 56 },
        { id: "gp-6", date: daysAgo(2), value: 63, note: "Seven GS Paper II answers this week, all under eight minutes" },
      ],
    },
    {
      id: "g7",
      title: "Finish the Ethics case-study module",
      horizon: "Monthly",
      metric: "milestones",
      target: 4,
      status: "Active",
      createdOn: daysAgo(18),
      deadline: daysAgo(-12),
      category: "Syllabus",
      priority: "Medium",
      milestones: [
        { id: "gm-1", title: "Read the module notes", doneOn: daysAgo(15) },
        { id: "gm-2", title: "Ten case studies, timed", doneOn: daysAgo(8) },
        { id: "gm-3", title: "Compare with the model answers", doneOn: daysAgo(3) },
        { id: "gm-4", title: "Write the last two cases", dueOn: daysAgo(-5) },
      ],
    },
    { id: "g8", title: "Learn 200 map locations", horizon: "Long-term", metric: "manual", target: 200, current: 74, unit: "places", status: "Paused", createdOn: daysAgo(120), category: "Syllabus", priority: "Low" },
    // Achievements: goals already reached and marked complete.
    { id: "g9", title: "First reading of Modern History", horizon: "Quarterly", metric: "manual", target: 8, current: 8, unit: "chapters", status: "Completed", createdOn: daysAgo(150), completedOn: daysAgo(96), category: "Syllabus", priority: "High" },
    { id: "g10", title: "Ten Prelims mocks with analysis", horizon: "Long-term", metric: "manual", target: 10, current: 10, unit: "mocks", status: "Completed", createdOn: daysAgo(180), completedOn: daysAgo(44), category: "Mock tests", priority: "High" },
    { id: "g11", title: "Thirty days of answer writing", horizon: "Monthly", metric: "manual", target: 30, current: 30, unit: "days", status: "Completed", createdOn: daysAgo(45), completedOn: daysAgo(12), category: "Study", priority: "Medium" },
  ];
  const books: Book[] = buildBooks("Sociology").map((b, i) => {
    const plan: [Book["status"], number][] = [["Completed", 1], ["Reading", 0.62], ["Reading", 0.71], ["Completed", 1], ["Reading", 0.44], ["To Read", 0], ["Reading", 0.28], ["Reading", 0.19], ["To Read", 0], ["Reading", 0.41]];
    const [status, share] = plan[i] ?? ["To Read", 0];
    return {
      ...b,
      status,
      currentPage: Math.round(b.totalPages * share),
      startedOn: share > 0 ? daysAgo(int(60, 300)) : undefined,
      finishedOn: status === "Completed" ? daysAgo(int(30, 120)) : undefined,
    };
  });
  const reviews: Review[] = [1, 2].map((w) => {
    const end = daysAgo(7 * (w - 1) + 4);
    const start = daysAgo(7 * (w - 1) + 10);
    return {
      id: `rv-${w}`,
      type: "Weekly",
      periodLabel: `Week ending ${end}`,
      startDate: start,
      endDate: end,
      totalHours: journal.filter((e) => e.date >= start && e.date <= end).reduce((a, e) => a + e.totalHours, 0),
      mocksTaken: 1,
      rating: w === 1 ? 4 : 3,
      wins: ["Revision queue cleared on five days", "Mock accuracy up on the week before"],
      struggles: ["Science & Tech still untouched", "Two late nights"],
      lessons: ["Revision first, new topics after"],
      nextFocus: ["Start Science & Tech basics", "One full CSAT mock"],
    };
  });
  /* the Personal Diary: private entries, made up for the film */
  const diaryDefs: { d: number; title: string; category: string; tags: string[]; content: string; pinned?: boolean; important?: boolean; prompt?: string }[] = [
    {
      d: 2, title: "The mock that stung", category: "Reflection", tags: ["mocks", "mindset"], important: true,
      prompt: "What would I tell a friend who had my day?",
      content: "Mock 14 stung. Then the review showed most of the marks went on careless reading, not on what I don't know.\n\nThat is fixable. Read every statement to the end, and mark only after.",
    },
    {
      d: 6, title: "A letter to May", category: "Letter to myself", tags: ["prelims", "mindset"], pinned: true,
      content: "Dear Meera,\n\nBy the time you read this you will be a few days from the exam hall. You have done the work: the mornings, the mocks, the revision that nobody saw.\n\nBreathe. Read slowly. Trust the year.",
    },
    {
      d: 9, title: "Mornings are mine again", category: "Gratitude", tags: ["mornings", "sleep"],
      content: "Third week of waking before six. The first two hours are the quietest of the day, and the best.\n\nGrateful for an early night and a cup of tea before anyone else is up.",
    },
    {
      d: 15, title: "Two weeks of work, not a crisis", category: "Worry", tags: ["gs3", "planning"], important: true,
      content: "Felt far behind on GS Paper III today. Writing it down helped: it is two weeks of steady work, not a crisis.\n\nOne chapter a day, revised on Sunday.",
    },
    {
      d: 24, title: "Festival days", category: "Daily note", tags: ["rest", "family"],
      content: "Took three days off for the festival, without guilt. Lamps on the balcony, food with everyone, no books.\n\nBack tomorrow with a plan.",
    },
    {
      d: 33, title: "What the model answers do differently", category: "Idea", tags: ["answer writing"],
      content: "They answer the question in the first line, then prove it. Mine circle around it for a paragraph first.\n\nTry it on every answer this week: the conclusion first.",
    },
    {
      d: 47, title: "Slow, but the structure is there", category: "Reflection", tags: ["answer writing", "progress"],
      content: "Answer writing is still slower than I want. But the introduction, body and conclusion are finally there without thinking about them.",
    },
    {
      d: 64, title: "Small things that went right", category: "Gratitude", tags: ["gratitude", "family"], pinned: true,
      prompt: "What is one thing I'm grateful for right now?",
      content: "A friend who calls every Sunday to ask how it is going.\n\nA quiet desk by the window.\n\nThe day the Economy chapter finally clicked.",
    },
    {
      d: 92, title: "Halfway through the syllabus", category: "Reflection", tags: ["progress", "planning"], important: true,
      content: "The first reading is half done. It felt endless in March; now it feels like a road with markers on it.",
    },
    {
      d: 130, title: "Why I started", category: "Letter to myself", tags: ["why"],
      content: "To serve, and to do it well. Read this on the days it feels too long.",
    },
    {
      d: 171, title: "First week of the timetable", category: "Daily note", tags: ["planning"],
      content: "Kept to the timetable five days out of seven. Not perfect. A beginning.",
    },
  ];
  const reflections: Reflection[] = diaryDefs.map((e, i) => ({
    id: `rf-${i}`,
    date: daysAgo(e.d),
    title: e.title,
    content: e.content,
    category: e.category,
    tags: e.tags,
    ...(e.pinned ? { pinned: true } : {}),
    ...(e.important ? { important: true } : {}),
    ...(e.prompt ? { prompt: e.prompt } : {}),
    createdAt: stampAgo(e.d, 21),
    updatedAt: stampAgo(e.d, 21),
  }));
  const caTitles: [string, CurrentAffair["category"], string, string, string[]][] = [
    ["Monetary policy review: key points", "Economy", "RBI", "economy", ["monetary policy", "repo rate"]],
    ["Notes on a new biodiversity report", "Environment", "PIB", "environment", ["biodiversity", "reports"]],
    ["Bilateral summit: outcomes to remember", "International", "The Hindu", "ir", ["bilateral", "summits"]],
    ["A Supreme Court judgment on federalism", "Polity", "Indian Express", "polity", ["federalism", "judiciary"]],
    ["Union scheme for rural housing: features", "Schemes", "PIB", "social-justice", ["housing", "welfare"]],
    ["Space mission milestones this month", "Science & Tech", "PIB", "sci-tech", ["space", "isro"]],
    ["Index rankings to note for Prelims", "Reports & Indices", "The Hindu", "current-affairs", ["indices", "rankings"]],
    ["Monsoon forecast and its regional pattern", "Geography", "IMD", "geography", ["monsoon", "climate"]],
  ];
  const currentAffairs: CurrentAffair[] = caTitles.map(([title, category, source, subjectId, tags], i) => ({
    id: `ca-${i}`,
    date: daysAgo(i * 3 + 1),
    title,
    source,
    category,
    tags,
    summary: "Short notes on what happened and why it matters for the syllabus.",
    prelimsRelevant: i % 2 === 0,
    mainsRelevant: i % 3 !== 1,
    linkedSubjectId: subjectId,
    bookmarked: i < 2,
  }));

  const walkthroughs = Object.fromEntries(Object.entries(WATCHED).map(([id, v]) => [id, { status: "completed", v, at: stampAgo(START - 1) }]));

  return {
    profile: {
      name: "Meera",
      targetExam: "UPSC CSE 2027",
      examDate: "2027-05-23",
      attemptNumber: 1,
      optionalSubject: "Sociology",
      startDate: daysAgo(START - 2),
      dailyHourTarget: 8,
      weekStart: 1,
      timezone: "Asia/Kolkata",
      lifeFields: ["sleep", "exercise", "walk", "run", "water", "meditation", "screen", "weight", "deepWork"],
      sleepTarget: { bedtime: "22:45", wakeTime: "05:45" },
      onboardedAt: daysAgo(START - 2),
      tourSeenAt: daysAgo(START - 2),
      walkthroughs,
    },
    accomplished: story ? accomplished : [...accomplished, daysAgo(0)],
    subjects,
    journal,
    mocks,
    revisions,
    currentAffairs,
    mistakes,
    habits,
    sleep: [],
    exercise: [],
    lifeLog,
    goals,
    books,
    milestones: [],
    coach: { decisions: [], briefings: [] },
    reflections,
    reviews,
    topicLinks: buildTopicLinks(subjects, daysAgo(START - 2)),
    selection: [],
    files: [],
    plans: roadmap(story, intent),
    themeMode,
    reduceTransparency: false,
    lastSleepPrompt: sleepDayKey(FILM_NOW),
  };
}

/* ── the Roadmap: the year, a plan for every month, the last weeks and this week ── */

/** The months before this one: a title, a focus and what was done. */
const MONTHS: { title: string; focus: string; items: [PlanItem["kind"], string][]; review?: [string, string, string] }[] = [
  { title: "A beginning", focus: "Start the habit: Polity and Modern History every day.", items: [["activity", "Polity: the Constitution and Fundamental Rights"], ["activity", "Modern History: 1857 to 1905"], ["milestone", "A timetable kept for three weeks"]] },
  { title: "Polity, first reading", focus: "Finish Polity once, and keep Modern History moving.", items: [["activity", "Polity: Parliament and the Executive"], ["activity", "Modern History: the Gandhian era"], ["milestone", "A month of newspaper notes"]] },
  { title: "Geography from the ground up", focus: "Physical and Indian geography, with maps every week.", items: [["activity", "Landforms and climate"], ["activity", "Rivers, soils and agriculture"], ["activity", "Maps every Sunday"]] },
  { title: "Economy foundations", focus: "Growth, inflation and money, then ecology.", items: [["activity", "Economy: growth, inflation and money"], ["activity", "Environment: ecology basics"], ["milestone", "The first full-length mock"]] },
  { title: "Sociology, paper one", focus: "The optional begins: thinkers and theories.", items: [["activity", "Sociology: thinkers and theories"], ["activity", "Ten answers a week"]] },
  { title: "Sociology, paper two", focus: "Indian society, and the first look at Ethics.", items: [["activity", "Sociology: Indian society"], ["activity", "Ethics: thinkers and terms"]] },
  { title: "The halfway mark", focus: "Art and Culture, and half the syllabus read once.", items: [["activity", "Art and Culture: architecture"], ["activity", "International Relations: India and its neighbours"], ["milestone", "Half the syllabus read once"]] },
  { title: "First reading complete", focus: "Close the first reading of GS.", items: [["milestone", "First reading of Polity, Economy and Modern History"], ["activity", "Governance and social justice"]] },
  {
    title: "Answer writing begins", focus: "One answer every day, reviewed against a model.", items: [["activity", "One answer every day"], ["activity", "GS Paper II: governance"]],
    review: ["An answer on 27 of 30 days.", "Introductions run too long.", "Start the Prelims test series."],
  },
  {
    title: "Prelims test series", focus: "Five full-length GS mocks, each analysed.", items: [["activity", "Five full-length GS mocks"], ["activity", "A mistake log after every mock"]],
    review: ["All five mocks taken and analysed.", "Science and Technology is still the weakest section.", "Revise Economy and Environment."],
  },
  {
    title: "Economy and Environment, revised", focus: "Revise Economy and Environment; two CSAT mocks.", items: [["activity", "Economy: the budget and banking"], ["activity", "Environment: conventions and protected areas"], ["activity", "Two CSAT mocks"]],
    review: ["Economy finally feels connected.", "Three late nights in the festival week.", "Polity to 80% mastery, and four mocks in December."],
  },
];

function roadmap(story: boolean, intent: boolean): RoadmapPlan[] {
  const year = today.getFullYear();
  const month = today.getMonth();
  const monthKey = `${year}-${pad2(month + 1)}`;
  const endOf = (m: number) => toISODate(new Date(year, m + 1, 0, 12));
  const startOf = (m: number) => `${year}-${pad2(m + 1)}-01`;
  /** Day `n` of the week `k` weeks from this one (k = -1 is last week). */
  const week = (k: number, n = 0) => {
    const d = new Date(WEEK);
    d.setDate(d.getDate() + 7 * k + n);
    return toISODate(d);
  };
  const at = (date: string, hour = 18) => new Date(`${date}T${pad2(hour)}:00:00`).toISOString();
  const created = stampAgo(20);
  let n = 0;
  const item = (kind: PlanItem["kind"], title: string, status: PlanItem["status"], extra: Partial<PlanItem> = {}): PlanItem => ({
    id: `pi-${++n}`,
    kind,
    title,
    status,
    createdAt: created,
    ...(status === "completed" && extra.completedOn ? { completedAt: at(extra.completedOn) } : status === "completed" ? { completedAt: stampAgo(2, 18) } : {}),
    ...extra,
  });

  const yearPlan: RoadmapPlan = {
    id: "yr-demo",
    level: "year",
    year,
    start: `${year}-01-01`,
    end: `${year}-12-31`,
    title: "Foundation year",
    focus: "Finish the first full reading of GS, then move to revision and answer writing.",
    objectives: ["Cover every GS paper once", "Fourteen full-length Prelims mocks", "Daily answer writing from September"],
    goalIds: ["g3", "g4"],
    items: [
      item("milestone", "First reading of Polity, Economy and Modern History", "completed", { targetDate: `${year}-08-31`, completedOn: `${year}-08-28` }),
      item("activity", "Prelims test series: fourteen full-length GS mocks", "completed", { priority: "High", category: "Mocks", completedOn: daysAgo(2) }),
      item("activity", "Sociology optional: both papers once", "inProgress", { priority: "High", subjectId: "sociology" }),
      item("milestone", "Begin the Prelims-only phase", "notStarted", { targetDate: `${year}-12-31` }),
    ],
    createdAt: stampAgo(START - 2),
    updatedAt: created,
  };

  // A plan for every month so far, each done and the last three reviewed.
  const pastMonths: RoadmapPlan[] = MONTHS.slice(0, month).map((m, i) => {
    const end = endOf(i);
    const done = toISODate(new Date(year, i, 24, 12));
    return {
      id: `mo-${pad2(i + 1)}`,
      level: "month",
      parentId: yearPlan.id,
      title: m.title,
      start: startOf(i),
      end,
      focus: m.focus,
      items: m.items.map(([kind, title], k) => item(kind, title, "completed", { completedOn: toISODate(new Date(year, i, 8 + k * 7, 12)), ...(kind === "milestone" ? { targetDate: end } : { priority: k === 0 ? "High" : "Medium" }) })),
      ...(m.review ? { review: { wentWell: m.review[0], improve: m.review[1], nextPriorities: m.review[2], reviewedAt: at(end, 20) } } : {}),
      createdAt: at(startOf(i), 9),
      updatedAt: at(done),
    };
  });

  const monthPlan: RoadmapPlan = {
    id: "mo-demo",
    level: "month",
    parentId: yearPlan.id,
    title: "Consolidate Prelims GS",
    start: `${monthKey}-01`,
    end: endOf(month),
    focus: "Consolidate Prelims GS: revision first, then new topics.",
    objectives: ["Four Prelims mocks with full analysis", "Polity to 80% mastery", "Start Science & Tech basics"],
    goalIds: ["g2", "g3", "g5"],
    items: [
      item("activity", "Four Prelims GS mocks, each analysed", "inProgress", { priority: "High", category: "Mocks", goalId: "g2" }),
      item("activity", "Economy: inflation, banking and the budget", "inProgress", { priority: "High", subjectId: "economy" }),
      item("activity", "Environment: conventions and protected areas", "notStarted", { priority: "Medium", subjectId: "environment" }),
      item("milestone", "Polity at 80% mastery", "notStarted", { targetDate: endOf(month), goalId: "g3" }),
    ],
    createdAt: stampAgo(3),
    updatedAt: created,
  };

  // The weeks before last: done, two of them reviewed.
  const monthOf = (date: string) => {
    const m = Number(date.slice(5, 7)) - 1;
    return m === month ? monthPlan.id : `mo-${pad2(m + 1)}`;
  };
  const pastWeeks: RoadmapPlan[] = [
    { k: -4, title: "Mock week", items: ["Prelims GS Mock 12, with analysis", "CSAT comprehension: three sets", "Revise Modern History"] },
    { k: -3, title: "Back after the festival", items: ["Economy: the budget chapter, first half", "Two editorials summarised a day"], review: ["Back to full days by Thursday.", "Mornings slipped after the break.", "Economy and Environment next week."] },
    { k: -2, title: "Economy, then Environment", items: ["Economy: banking and money", "Environment: biodiversity and hotspots", "Prelims GS Mock 13, with analysis"], review: ["Mock 13 was the best so far.", "Revision skipped on two days.", "Finish Economy; wetlands and Ramsar sites."] },
  ].map((w) => ({
    id: `wk${w.k}`,
    level: "week" as const,
    parentId: monthOf(week(w.k)),
    title: w.title,
    start: week(w.k),
    end: week(w.k, 6),
    items: w.items.map((title, k) => item("activity", title, "completed", { priority: k === 0 ? "High" : "Medium", targetDate: week(w.k, 1 + k * 2), completedOn: week(w.k, 1 + k * 2) })),
    ...(w.review ? { review: { wentWell: w.review[0], improve: w.review[1], nextPriorities: w.review[2], reviewedAt: at(week(w.k, 6), 20) } } : {}),
    createdAt: at(week(w.k - 1, 6), 19),
    updatedAt: at(week(w.k, 6)),
  }));

  // Last week's plan, with two things left open: the Study Coach offers to carry them.
  const lastWeekPlan: RoadmapPlan = {
    id: "wk-last",
    level: "week",
    parentId: monthOf(week(-1)),
    title: "Economy and Environment",
    start: week(-1),
    end: week(-1, 6),
    focus: "Economy and Environment, one CSAT set a day.",
    items: [
      item("objective", "Forty hours of study", "completed", { completedOn: week(-1, 6) }),
      item("activity", "Economy: the budget chapter", "completed", { priority: "High", subjectId: "economy", targetDate: week(-1, 1), completedOn: week(-1, 1) }),
      item("activity", "Environment: wetlands and Ramsar sites", "notStarted", { priority: "Medium", subjectId: "environment", targetDate: week(-1, 4) }),
      item("activity", "Two CSAT comprehension sets", "inProgress", { priority: "Medium", subjectId: "csat", targetDate: week(-1, 5) }),
    ],
    createdAt: stampAgo(10),
    updatedAt: stampAgo(4),
  };
  const today0 = daysAgo(0);
  const weekPlan: RoadmapPlan = {
    id: "wk-demo",
    level: "week",
    parentId: monthPlan.id,
    title: "Polity and a full mock",
    start: week(0),
    end: week(0, 6),
    focus: "Polity, one full mock, and ten timed answers.",
    goalIds: intent ? ["g-week"] : [],
    items: [
      item("objective", "Forty hours of study", "inProgress"),
      item("objective", "Clear the revision queue every day", "inProgress"),
      // Matches the topic the film logs today (roadmap.ts suggestsWeeklyTarget).
      item("objective", "Complete Parliament", story ? "notStarted" : "completed", {
        priority: "High",
        subjectId: "polity",
        targetDate: today0,
        ...(story ? {} : { completedOn: today0, journalDates: [today0] }),
      }),
      item("activity", "Prelims GS Mock 14, with analysis", "completed", { priority: "High", category: "Mocks", targetDate: week(0, 1), completedOn: week(0, 1) }),
      item("activity", "Ten GS Paper II answers, timed", "inProgress", { priority: "High", category: "Answer writing", targetDate: week(0, 5) }),
      item("activity", "Sociology: Durkheim and Weber compared", "notStarted", { priority: "Medium", subjectId: "sociology", targetDate: week(0, 4) }),
      item("activity", "Monetary policy notes from the RBI review", "completed", { priority: "Medium", subjectId: "economy", targetDate: week(0, 1), completedOn: week(0, 1) }),
      item("milestone", "Revision queue empty on Sunday", "notStarted", { targetDate: week(0, 6) }),
    ],
    createdAt: stampAgo(3),
    updatedAt: stampAgo(1),
  };
  return [yearPlan, ...pastMonths, monthPlan, ...pastWeeks, lastWeekPlan, weekPlan];
}
