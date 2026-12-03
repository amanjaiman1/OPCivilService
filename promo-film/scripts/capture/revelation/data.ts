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
 */
export type Variant = "story" | "captured" | "showcase";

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

const today = new Date();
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

/** Today, as Daily Capture saves what the film types. */
function todayEntry(): JournalEntry {
  const date = daysAgo(0);
  return {
    id: `j-${date}`,
    date,
    wakeTime: "05:11",
    sleepTime: "22:41",
    blocks: CAPTURE.blocks.map((b) => ({ subjectId: b.subjectId, hours: b.hours, topics: [] })),
    totalHours: CAPTURE.blocks.reduce((a, b) => a + b.hours, 0),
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

/** Every interactive walkthrough already watched: none opens over a shot. */
const WALKTHROUGHS: Record<string, number> = {
  "daily-capture": 1, focus: 1, echo: 1, journal: 1, goals: 2, habits: 2, roadmap: 1, subjects: 1, revision: 1, life: 1,
  sleep: 1, mocks: 1, "current-affairs": 1, library: 1, mistakes: 1, diary: 1, "performance-review": 1, coach: 1,
  "knowledge-graph": 1, feedback: 1, "product-review": 1,
};

export function revelationData(themeMode: ThemeMode, variant: Variant): ChronicleData & Record<string, unknown> {
  seed = 20261203;
  // `story`: today isn't logged yet. `intent`: the film's goal and habit exist.
  const story = variant !== "showcase";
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
    // The last three days are always logged: the week the film is set in.
    if (BREAK.has(i) || (i > 3 && rand() < 0.09)) continue;
    const date = daysAgo(i);
    const weekday = new Date(`${date}T12:00:00`).getDay();
    const ramp = 4 + ((START - i) / START) * 3.4;
    const fixed: Record<number, number> = { 3: 7.5, 2: 6, 1: 7 };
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
  if (!story) journal.push(todayEntry());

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
    const odds = habitOdds[h.id];
    if (!odds) continue;
    for (let i = START - 6; i >= 1; i--) if (rand() < odds) h.log[daysAgo(i)] = true;
  }
  if (intent) habits.push(intentHabit());

  /* My Health: a year of nights; the routine settles earlier over the year */
  const lifeLog: LifeEntry[] = [];
  for (let i = START - 2; i >= 0; i--) {
    const date = daysAgo(i);
    const study = i === 0 ? (story ? 0 : 6.5) : journal.find((e) => e.date === date)?.totalHours ?? 0;
    const settle = Math.min(1, (START - i) / START);
    let bedMins = 23 * 60 + 40 - settle * 55 + between(-22, 22);
    let sleepHours = Math.round(between(6.3, 7.4) * 10) / 10;
    if (i === 0) {
      bedMins = 22 * 60 + 41;
      sleepHours = 6.5;
    }
    lifeLog.push({
      id: `l-${date}`,
      date,
      sleepHours,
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
    { id: "g2", title: "Take four Prelims mocks this month", horizon: "Monthly", metric: "mocksTaken", target: 4, unit: "mocks", status: "Active", createdOn: daysAgo(2) },
    { id: "g3", title: "Bring Polity to 80% mastery", horizon: "Quarterly", metric: "subjectMastery", linkedSubjectId: "polity", target: 80, unit: "%", deadline: daysAgo(-28), status: "Active", createdOn: daysAgo(60) },
    { id: "g4", title: "Finish three standard books", horizon: "Long-term", metric: "booksCompleted", target: 3, unit: "books", deadline: daysAgo(-120), status: "Active", createdOn: daysAgo(200) },
    { id: "g5", title: "Ninety revision passes this quarter", horizon: "Quarterly", metric: "revisionPasses", target: 90, unit: "passes", status: "Active", createdOn: daysAgo(60) },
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
  const reflectionTexts = [
    "The mock result stung, but the review showed most marks were lost to careless reading, which is fixable.",
    "A good week. Waking up early made the mornings mine again.",
    "Felt behind on GS3. Writing it down helped: it is two weeks of work, not a crisis.",
    "Answer writing is slower than I want, but the structure is finally there.",
    "Took the festival days off without guilt. Back with a plan.",
  ];
  const reflections: Reflection[] = [2, 8, 15, 24, 33, 47].map((d, i) => ({
    id: `rf-${i}`,
    date: daysAgo(d),
    prompt: "What drained you this week, and what gave you energy?",
    content: reflectionTexts[i % reflectionTexts.length],
    mood: int(3, 5),
    gratitude: ["A quiet morning", "Friends who ask how it is going"],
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

  const walkthroughs = Object.fromEntries(Object.entries(WALKTHROUGHS).map(([id, v]) => [id, { status: "completed", v, at: stampAgo(START - 1) }]));

  return {
    profile: {
      name: "Meera",
      targetExam: "UPSC CSE 2027",
      examDate: "2027-05-23",
      attemptNumber: 1,
      optionalSubject: "Sociology",
      startDate: daysAgo(START - 2),
      dailyHourTarget: 8,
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
    lastSleepPrompt: sleepDayKey(new Date()),
  };
}

/* ── the Roadmap: this year, this month, last week and this week ── */

function roadmap(story: boolean, intent: boolean): RoadmapPlan[] {
  const year = today.getFullYear();
  const monthKey = `${year}-${pad2(today.getMonth() + 1)}`;
  const monthEnd = toISODate(new Date(year, today.getMonth() + 1, 0, 12));
  const lastWk = (n: number) => {
    const d = new Date(WEEK);
    d.setDate(d.getDate() - 7 + n);
    return toISODate(d);
  };
  const created = stampAgo(20);
  let n = 0;
  const item = (kind: PlanItem["kind"], title: string, status: PlanItem["status"], extra: Partial<PlanItem> = {}): PlanItem => ({
    id: `pi-${++n}`,
    kind,
    title,
    status,
    createdAt: created,
    ...(status === "completed" ? { completedAt: stampAgo(2, 18) } : {}),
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
      item("milestone", "First reading of Polity, Economy and Modern History", "completed", { targetDate: `${year}-08-31` }),
      item("activity", "Prelims test series: fourteen full-length GS mocks", "completed", { priority: "High", category: "Mocks" }),
      item("activity", "Sociology optional: both papers once", "inProgress", { priority: "High", subjectId: "sociology" }),
      item("milestone", "Begin the Prelims-only phase", "notStarted", { targetDate: `${year}-12-31` }),
    ],
    createdAt: stampAgo(START - 2),
    updatedAt: created,
  };
  const monthPlan: RoadmapPlan = {
    id: "mo-demo",
    level: "month",
    parentId: yearPlan.id,
    start: `${monthKey}-01`,
    end: monthEnd,
    focus: "Consolidate Prelims GS: revision first, then new topics.",
    objectives: ["Four Prelims mocks with full analysis", "Polity to 80% mastery", "Start Science & Tech basics"],
    goalIds: ["g2", "g3", "g5"],
    items: [
      item("activity", "Four Prelims GS mocks, each analysed", "inProgress", { priority: "High", category: "Mocks", goalId: "g2" }),
      item("activity", "Economy: inflation, banking and the budget", "inProgress", { priority: "High", subjectId: "economy" }),
      item("activity", "Environment: conventions and protected areas", "notStarted", { priority: "Medium", subjectId: "environment" }),
      item("milestone", "Polity at 80% mastery", "notStarted", { targetDate: monthEnd, goalId: "g3" }),
    ],
    createdAt: stampAgo(3),
    updatedAt: created,
  };
  // Last week's plan, with two things left open: the Study Coach offers to carry them.
  const lastWeekPlan: RoadmapPlan = {
    id: "wk-last",
    level: "week",
    parentId: undefined,
    start: lastWk(0),
    end: lastWk(6),
    focus: "Economy and Environment, one CSAT set a day.",
    objectives: ["Forty hours of study"],
    items: [
      item("activity", "Economy: the budget chapter", "completed", { priority: "High", subjectId: "economy", targetDate: lastWk(1), completedOn: lastWk(1) }),
      item("activity", "Environment: wetlands and Ramsar sites", "notStarted", { priority: "Medium", subjectId: "environment", targetDate: lastWk(4) }),
      item("activity", "Two CSAT comprehension sets", "inProgress", { priority: "Medium", subjectId: "csat", targetDate: lastWk(5) }),
    ],
    createdAt: stampAgo(10),
    updatedAt: stampAgo(4),
  };
  const today0 = daysAgo(0);
  const weekPlan: RoadmapPlan = {
    id: "wk-demo",
    level: "week",
    parentId: monthPlan.id,
    start: wkDay(0),
    end: wkDay(6),
    focus: "Polity, one full mock, and ten timed answers.",
    objectives: ["Forty hours of study", "Clear the revision queue every day"],
    goalIds: intent ? ["g-week"] : [],
    items: [
      // Matches the topic the film logs today (roadmap.ts suggestsWeeklyTarget).
      item("objective", "Complete Parliament", story ? "notStarted" : "completed", {
        priority: "High",
        subjectId: "polity",
        targetDate: today0,
        ...(story ? {} : { completedOn: today0, journalDates: [today0] }),
      }),
      item("activity", "Prelims GS Mock 14, with analysis", "completed", { priority: "High", category: "Mocks", targetDate: wkDay(1), completedOn: wkDay(1) }),
      item("activity", "Ten GS Paper II answers, timed", "inProgress", { priority: "High", category: "Answer writing", targetDate: wkDay(5) }),
      item("activity", "Sociology: Durkheim and Weber compared", "notStarted", { priority: "Medium", subjectId: "sociology", targetDate: wkDay(4) }),
      item("activity", "Monetary policy notes from the RBI review", "completed", { priority: "Medium", subjectId: "economy", targetDate: wkDay(1), completedOn: wkDay(1) }),
      item("milestone", "Revision queue empty on Sunday", "notStarted", { targetDate: wkDay(6) }),
    ],
    createdAt: stampAgo(3),
    updatedAt: stampAgo(1),
  };
  return [yearPlan, monthPlan, lastWeekPlan, weekPlan];
}
