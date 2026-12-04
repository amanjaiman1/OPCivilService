/**
 * The demonstration account filmed for PROJECT MAGNUM (based on the one
 * promo-film/ used). Changes for this film: the day is planned ("empty" for
 * the morning shots and the Daily Capture take, "captured" for everything
 * after it: Economy 2.5 h with Industry & Infra finished), Fundamental Rights
 * is due on the revision queue (Echo revises it on camera), today's health
 * readings are left for Echo to record, the habits include walking and sleep,
 * and the diary entries have titles like the redesigned diary's.
 *
 * Every name, number and note here is made up. It follows the sample account
 * the public site's screenshots use (scripts/seo-screenshots.ts) and adds the
 * parts a film needs to look lived-in: Roadmap plans for this year, month and
 * week, bedtimes and wake-up times for the sleep views, and every Life
 * Dashboard field switched on. Dates are relative to the day the capture runs,
 * and the randomness is seeded, so a re-run films the same account.
 *
 * It is restored into a fresh account on the local mock Supabase
 * (scripts/mock-supabase.mjs), an in-memory database that is thrown away when
 * the capture ends. No real account or production data is touched.
 */

import { buildBooks, buildHabits, buildSyllabus, buildTopicLinks } from "../../../src/lib/seed";
import { sleepDayKey, toISODate } from "../../../src/lib/utils";
import { SR_INTERVALS } from "../../../src/lib/revision";
import type {
  Book,
  ChronicleData,
  CurrentAffair,
  Goal,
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
} from "../../../src/lib/types";

/* ── deterministic randomness ─────────────────────────────────── */

let seed = 20270523;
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
export type DayPlan = { today: "empty" | "captured" };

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

/** "HH:MM" from minutes after midnight (wrapping past 24h). */
const clock = (mins: number) => {
  const m = ((Math.round(mins) % 1440) + 1440) % 1440;
  return `${pad2(Math.floor(m / 60))}:${pad2(m % 60)}`;
};

const START = 150;

/**
 * Today as the Daily Capture take records it on camera: Economy for two and a
 * half hours, with Industry & Infra finished. Accounts filmed after that take
 * start with it already saved, so every later shot shows the same day.
 */
export const CAPTURED_TOPIC = "Industry & Infra";
function todayEntry(): JournalEntry {
  const date = daysAgo(0);
  return {
    id: `j-${date}`,
    date,
    wakeTime: "05:12",
    sleepTime: "",
    blocks: [{ subjectId: "economy", hours: 2.5, topics: [CAPTURED_TOPIC] }],
    totalHours: 2.5,
    topicsCompleted: [CAPTURED_TOPIC],
    booksStudied: [],
    revisionSessions: [],
    mocksAttempted: [],
    currentAffairs: [],
    mood: 4,
    energy: 4,
    motivation: 5,
    focus: 4,
    wins: [],
    failures: [],
    lessons: [],
    highlights: "",
    reflection: "",
    tags: [],
  };
}

export function demoData(themeMode: ThemeMode = "light", plan: DayPlan = { today: "captured" }): ChronicleData & Record<string, unknown> {
  const captured = plan.today === "captured";
  seed = 20270523;
  const subjects = buildSyllabus("Sociology");
  const progress: Record<string, TopicStatus[]> = {
    polity: ["mastered", "mastered", "revised", "mastered", "revised", "revised", "learning", "revised", "learning"],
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
      const confidence = status === "mastered" ? int(82, 95) : status === "revised" ? int(58, 76) : int(28, 50);
      const revisionCount = status === "mastered" ? int(4, 5) : status === "revised" ? int(2, 3) : int(0, 1);
      return { ...t, status, confidence, revisionCount, lastTouched: daysAgo(int(1, 50)) };
    });
  }
  if (captured) {
    const econ = subjects.find((x) => x.id === "economy")!;
    econ.topics = econ.topics.map((t) => (t.name === CAPTURED_TOPIC ? { ...t, status: "learning", confidence: 40, revisionCount: 0, lastTouched: daysAgo(0) } : t));
  }
  const studied = subjects.flatMap((s) => s.topics.filter((t) => t.status !== "untouched").map((t) => ({ s, t })));

  /* journal */
  const pool = ["polity", "polity", "economy", "economy", "geography", "modern-history", "environment", "sociology", "sociology", "csat", "current-affairs", "ethics", "ir"];
  const highlights = [
    "Finished Parliament and its committees, with notes",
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
  ];
  const mockDays = new Map<number, string>();
  const journal: JournalEntry[] = [];
  const accomplished: string[] = [];
  // Today is left empty: the film logs it in the journal, on camera.
  for (let i = 120; i >= 1; i--) {
    if (i > 0 && rand() < 0.1) continue;
    const date = daysAgo(i);
    const weekday = new Date(`${date}T12:00:00`).getDay();
    const ramp = 5 + ((120 - i) / 120) * 2.6;
    const hours = i === 0 ? 3.5 : Math.max(2.5, Math.min(10, half(ramp + between(-1.2, 1.3) - (weekday === 0 ? 1.5 : 0))));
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
    const entry: JournalEntry = {
      id: `j-${date}`,
      date,
      wakeTime: `0${int(5, 6)}:${pick(["10", "20", "30", "45"])}`,
      sleepTime: `${pick(["22", "23"])}:${pick(["15", "30", "45"])}`,
      blocks,
      totalHours: total,
      topicsCompleted: rand() < 0.35 ? [pick(studied).t.name] : [],
      booksStudied: [],
      revisionSessions:
        rand() < 0.55
          ? Array.from({ length: int(1, 2) }, () => {
              const { s, t } = pick(studied);
              return { subjectId: s.id, topic: t.name, minutes: pick([20, 30, 40]) };
            })
          : [],
      mocksAttempted: [],
      currentAffairs: [],
      mood: Math.min(5, Math.max(2, Math.round(between(2.6, 4.4) + (good ? 0.5 : -0.3)))),
      energy: int(2, 5),
      motivation: Math.min(5, int(3, 5)),
      focus: Math.min(5, Math.max(2, Math.round(between(2.5, 4.5) + (good ? 0.4 : 0)))),
      wins: rand() < 0.4 ? [pick(["Hit the daily target", "Cleared every revision due", "First answer under 7 minutes", "No phone until noon"])] : [],
      failures: rand() < 0.25 ? [pick(["Lost an hour to scrolling", "Skipped answer writing", "Slept late"])] : [],
      lessons: rand() < 0.3 ? [pick(["Revise before starting new topics", "Short breaks keep the afternoon alive", "Write the answer outline first"])] : [],
      highlights: pick(highlights),
      reflection: "",
      tags: [],
    };
    journal.push(entry);
    if (good && rand() < 0.45) accomplished.push(date);
  }

  /* mocks */
  const mocks: MockTest[] = [];
  const gsSections: [string, number][] = [["Polity", 15], ["Modern History", 12], ["Geography", 14], ["Economy", 14], ["Environment", 15], ["Science & Tech", 12], ["Current Affairs", 18]];
  const gsDays = [96, 86, 76, 66, 56, 46, 36, 26, 16, 6];
  gsDays.forEach((d, n) => {
    const accuracy = 0.55 + (n / (gsDays.length - 1)) * 0.13 + between(-0.03, 0.03);
    const attemptRate = 0.78 + (n / (gsDays.length - 1)) * 0.1;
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
    const score = Math.round((correct * 2 - wrong * 0.66) * 10) / 10;
    const date = daysAgo(d);
    mockDays.set(d, `Prelims GS Mock ${pad2(n + 1)}`);
    mocks.push({
      id: `m-gs-${n + 1}`,
      date,
      name: `Prelims GS Mock ${pad2(n + 1)}`,
      type: "Prelims GS",
      category: "Prelims",
      provider: "Practice test series",
      score,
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
  [80, 50, 20].forEach((d, n) => {
    const sections: MockSection[] = csatSections.map(([name, q]) => {
      const attempted = Math.min(q, Math.round(q * between(0.72, 0.9)));
      const correct = Math.min(attempted, Math.round(attempted * (0.68 + n * 0.04 + between(-0.05, 0.05))));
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
  [58, 28].forEach((d, n) => {
    const score = n === 0 ? 88 : 101;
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
  for (const e of journal) {
    const d = Math.round((today.getTime() - new Date(`${e.date}T12:00:00`).getTime()) / 86_400_000);
    const name = mockDays.get(d);
    if (name) e.mocksAttempted = [{ name }];
  }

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

  const fixed = (subjectId: string, topic: string, off: number, intervalDays: number, repetitions: number, id: string): RevisionItem => ({
    id,
    subjectId,
    topic,
    addedOn: daysAgo(intervalDays - off + 40),
    lastRevised: daysAgo(intervalDays - off),
    nextDue: daysAgo(-off),
    intervalDays,
    repetitions,
    confidence: Math.min(5, repetitions + 1),
  });
  const keep = revisions.filter((r) => !["Fundamental Rights", "Monsoon System", CAPTURED_TOPIC].includes(r.topic));
  revisions.length = 0;
  revisions.push(fixed("geography", "Monsoon System", -3, 7, 2, "r-monsoon"), fixed("polity", "Fundamental Rights", 0, 14, 3, "r-fr"), ...keep);
  if (captured) {
    revisions.push({ id: "r-industry", subjectId: "economy", topic: CAPTURED_TOPIC, addedOn: daysAgo(0), nextDue: daysAgo(-1), intervalDays: 1, repetitions: 0, confidence: 1 });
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

  /* habits: most fill in from the records (journal, revision, My Health); two are ticked by hand */
  const habits = [
    ...buildHabits(["study", "news", "answer", "revise", "wake"], daysAgo(START), 6),
    { id: "walk", name: "Walk 2 km", icon: "footprints", cadence: "daily", createdOn: daysAgo(START), targetPerWeek: 7, log: {}, schedule: { kind: "daily" }, category: "Health", source: "life", metric: "walkKm", target: 2 },
    { id: "sleep", name: "Sleep seven hours", icon: "moon", cadence: "daily", createdOn: daysAgo(START), targetPerWeek: 7, log: {}, schedule: { kind: "daily" }, category: "Sleep", source: "life", metric: "sleepHours", target: 7 },
  ] as ChronicleData["habits"];
  const habitOdds: Record<string, number> = { news: 0.85, answer: 0.62 };
  for (const h of habits) {
    if (!(h.id in habitOdds)) continue;
    for (let i = 100; i >= 1; i--) if (rand() < habitOdds[h.id]) h.log[daysAgo(i)] = true;
  }
  if (captured) habits.find((h) => h.id === "news")!.log[daysAgo(0)] = true;

  /* life dashboard, with the times each night began and ended */
  const lifeLog: LifeEntry[] = [];
  for (let i = 100; i >= 1; i--) {
    const date = daysAgo(i);
    const study = journal.find((e) => e.date === date)?.totalHours ?? 0;
    // Bedtime drifts earlier as the routine settles; wake-up follows.
    const bedMins = 23 * 60 + 25 - ((100 - i) / 100) * 30 + between(-25, 25);
    const sleepHours = Math.round(between(6.2, 8) * 10) / 10;
    const wakeMins = bedMins + sleepHours * 60;
    lifeLog.push({
      id: `l-${date}`,
      date,
      sleepHours,
      sleepQuality: Math.min(5, Math.max(2, Math.round(sleepHours - 3 + between(-0.6, 0.6)))),
      bedtime: clock(bedMins),
      wakeTime: clock(wakeMins),
      walkKm: Math.round(between(1, 4.5) * 10) / 10,
      runKm: rand() < 0.35 ? Math.round(between(3, 6) * 10) / 10 : 0,
      exerciseMinutes: int(15, 55),
      exerciseType: pick(["Walk", "Run", "Yoga"]),
      waterLiters: Math.round(between(2, 3.4) * 10) / 10,
      meditationMin: pick([0, 0, 5, 10, 10, 15]),
      weightKg: Math.round((68.6 - ((100 - i) / 100) * 1.3 + between(-0.3, 0.3)) * 10) / 10,
      screenTimeMin: int(70, 190),
      deepWorkHours: Math.round(study * between(0.55, 0.75) * 10) / 10,
    });
  }

  /* goals, books, reviews, reflections, current affairs */
  const goals: Goal[] = [
    { id: "g1", title: "Study 50 hours this week", horizon: "Weekly", metric: "studyHours", target: 50, unit: "h", status: "Active", createdOn: daysAgo(20) },
    { id: "g2", title: "Take four Prelims mocks this month", horizon: "Monthly", metric: "mocksTaken", target: 4, unit: "mocks", status: "Active", createdOn: daysAgo(15) },
    { id: "g3", title: "Bring Polity to 80% mastery", horizon: "Quarterly", metric: "subjectMastery", linkedSubjectId: "polity", target: 80, unit: "%", deadline: daysAgo(-45), status: "Active", createdOn: daysAgo(40) },
    { id: "g4", title: "Finish three standard books", horizon: "Long-term", metric: "booksCompleted", target: 3, unit: "books", deadline: daysAgo(-120), status: "Active", createdOn: daysAgo(100) },
    { id: "g5", title: "Sixty revision passes this month", horizon: "Monthly", metric: "revisionPasses", target: 60, unit: "passes", status: "Active", createdOn: daysAgo(10) },
  ];
  const books: Book[] = buildBooks("Sociology").map((b, i) => {
    const plan: [Book["status"], number][] = [["Completed", 1], ["Reading", 0.54], ["Reading", 0.7], ["Completed", 1], ["Reading", 0.37], ["To Read", 0], ["To Read", 0], ["Reading", 0.19], ["To Read", 0], ["Reading", 0.39]];
    const [status, share] = plan[i] ?? ["To Read", 0];
    return {
      ...b,
      status,
      currentPage: Math.round(b.totalPages * share),
      startedOn: share > 0 ? daysAgo(int(40, 140)) : undefined,
      finishedOn: status === "Completed" ? daysAgo(int(20, 60)) : undefined,
    };
  });
  const reviews: Review[] = [1, 2].map((w) => {
    const end = daysAgo(7 * (w - 1) + 1);
    const start = daysAgo(7 * (w - 1) + 7);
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
  const diary: [number, string, string][] = [
    [1, "Small wins", "Finished the Economy chapter I kept moving to tomorrow. It was not as hard as I had made it in my head. Slept on time, for once."],
    [6, "After Mock 10", "The score stung. Then I read the mistakes one by one and most of them were careless reading, which is fixable. Fixable is a good word."],
    [5, "A slow Sunday", "Walked to the market with Amma and did not think about the syllabus for an hour. Came back lighter. Revised Polity in the evening."],
    [16, "Why I started", "Some days I need to remember it plainly: I want to work for the place I grew up in. Writing it down helps on the tired days."],
    [27, "Letter to May", "Dear me in May: whatever the paper looks like, you did the work. Breathe, read every option twice, and trust your notes."],
  ];
  const reflections: Reflection[] = diary.map(([d, title, content], i) => ({ id: `rf-${i}`, date: daysAgo(d), title, content }));
  const caTitles: [string, CurrentAffair["category"], string][] = [
    ["Monetary policy review: key points", "Economy", "RBI"],
    ["Notes on a new biodiversity report", "Environment", "PIB"],
    ["Bilateral summit: outcomes to remember", "International", "The Hindu"],
    ["A Supreme Court judgment on federalism", "Polity", "Indian Express"],
    ["Union scheme for rural housing: features", "Schemes", "PIB"],
    ["Space mission milestones this month", "Science & Tech", "PIB"],
    ["Index rankings to note for Prelims", "Reports & Indices", "The Hindu"],
    ["Monsoon forecast and its regional pattern", "Geography", "IMD"],
  ];
  const currentAffairs: CurrentAffair[] = caTitles.map(([title, category, source], i) => ({
    id: `ca-${i}`,
    date: daysAgo(i * 3 + 1),
    title,
    source,
    category,
    tags: [category.toLowerCase()],
    linkedSubjectId: ({ Economy: "economy", Environment: "environment", International: "ir", Polity: "polity", Schemes: "social-justice", "Science & Tech": "sci-tech", Geography: "geography" } as Record<string, string>)[category],
    summary: "Short notes on what happened and why it matters for the syllabus.",
    prelimsRelevant: i % 2 === 0,
    mainsRelevant: i % 3 !== 1,
    bookmarked: i < 2,
  }));

  return {
    profile: {
      name: "Meera",
      targetExam: "UPSC CSE 2027",
      examDate: "2027-05-23",
      attemptNumber: 1,
      optionalSubject: "Sociology",
      startDate: daysAgo(START),
      dailyHourTarget: 8,
      timezone: "Asia/Kolkata",
      lifeFields: ["sleep", "exercise", "walk", "run", "water", "meditation", "screen", "weight", "deepWork"],
      sleepTarget: { bedtime: "23:00", wakeTime: "06:00" },
      onboardedAt: daysAgo(START),
      // Long past its first week: the tour has been seen, so its button carries no dot.
      tourSeenAt: daysAgo(START),
      // Every walkthrough already seen, so no offer opens over a take (v 99: newer than any version).
      walkthroughs: Object.fromEntries(
        ["home", "daily-capture", "focus", "echo", "journal", "goals", "habits", "roadmap", "subjects", "revision", "life", "sleep", "mocks", "current-affairs", "library", "mistakes", "diary", "performance-review", "coach", "knowledge-graph", "feedback", "product-review"].map((id) => [id, { status: "completed", v: 99, at: stampAgo(START) }]),
      ),
    },
    accomplished: captured ? [...accomplished, daysAgo(0)] : accomplished,
    subjects,
    journal: captured ? [...journal, todayEntry()] : journal,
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
    topicLinks: buildTopicLinks(subjects, daysAgo(START)),
    selection: [],
    files: [],
    plans: roadmap(),
    themeMode,
    reduceTransparency: false,
    lastSleepPrompt: sleepDayKey(new Date()),
  };
}

/* ── the Roadmap: this year, this month, this week ─────────────── */

function weekStartMonday(d: Date): Date {
  const x = new Date(d);
  const day = x.getDay(); // 0 Sunday
  x.setDate(x.getDate() - ((day + 6) % 7));
  x.setHours(12, 0, 0, 0);
  return x;
}

function roadmap(): RoadmapPlan[] {
  const year = today.getFullYear();
  const monthKey = `${year}-${pad2(today.getMonth() + 1)}`;
  const monthStart = `${monthKey}-01`;
  const monthEnd = toISODate(new Date(year, today.getMonth() + 1, 0, 12));
  const wk = weekStartMonday(today);
  const wkStart = toISODate(wk);
  const wkDay = (n: number) => {
    const d = new Date(wk);
    d.setDate(d.getDate() + n);
    return toISODate(d);
  };
  const created = stampAgo(20);
  let n = 0;
  const item = (
    kind: PlanItem["kind"],
    title: string,
    status: PlanItem["status"],
    extra: Partial<PlanItem> = {},
  ): PlanItem => ({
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
    objectives: ["Cover every GS paper once", "Thirty full-length mocks", "Daily answer writing from September"],
    goalIds: ["g3", "g4"],
    items: [
      item("milestone", "First reading of Polity, Economy and Modern History", "completed", { targetDate: `${year}-08-31` }),
      item("activity", "Prelims test series: ten full-length GS mocks", "inProgress", { priority: "High", category: "Mocks" }),
      item("activity", "Sociology optional: both papers once", "inProgress", { priority: "High", subjectId: "sociology" }),
      item("milestone", "Begin the Prelims-only phase", "notStarted", { targetDate: `${year}-12-31` }),
    ],
    createdAt: stampAgo(140),
    updatedAt: created,
  };
  const monthPlan: RoadmapPlan = {
    id: "mo-demo",
    level: "month",
    parentId: yearPlan.id,
    start: monthStart,
    end: monthEnd,
    focus: "Consolidate Prelims GS: revision first, then new topics.",
    objectives: ["Four Prelims mocks with full analysis", "Polity to 80% mastery", "Start Science & Tech basics"],
    goalIds: ["g2", "g3", "g5"],
    items: [
      item("activity", "Four Prelims GS mocks, each analysed", "inProgress", { priority: "High", category: "Mocks", goalId: "g2" }),
      item("activity", "Economy: inflation, banking and the budget", "completed", { priority: "High", subjectId: "economy" }),
      item("activity", "Environment: conventions and protected areas", "inProgress", { priority: "Medium", subjectId: "environment" }),
      item("milestone", "Polity at 80% mastery", "notStarted", { targetDate: monthEnd, goalId: "g3" }),
    ],
    createdAt: stampAgo(18),
    updatedAt: created,
  };
  const weekPlan: RoadmapPlan = {
    id: "wk-demo",
    level: "week",
    parentId: monthPlan.id,
    start: wkStart,
    end: wkDay(6),
    focus: "Polity revision, one full mock, and ten answers.",
    objectives: ["Fifty hours", "Clear the revision queue every day"],
    goalIds: ["g1"],
    items: [
      item("activity", "Revise Parliament and its committees", "completed", { priority: "High", subjectId: "polity", targetDate: wkDay(0) }),
      item("activity", "Prelims GS Mock 11, with analysis", "inProgress", { priority: "High", category: "Mocks", targetDate: wkDay(3) }),
      item("activity", "Ten GS Paper II answers, timed", "inProgress", { priority: "High", category: "Answer writing", targetDate: wkDay(5) }),
      item("activity", "Sociology: Durkheim and Weber compared", "notStarted", { priority: "Medium", subjectId: "sociology", targetDate: wkDay(4) }),
      item("activity", "Monetary policy notes from the RBI review", "completed", { priority: "Medium", subjectId: "economy", targetDate: wkDay(1) }),
      item("milestone", "Revision queue empty on Sunday", "notStarted", { targetDate: wkDay(6) }),
    ],
    createdAt: stampAgo(3),
    updatedAt: stampAgo(1),
  };
  return [yearPlan, monthPlan, weekPlan];
}
