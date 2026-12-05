import type { Book, Goal, Habit, ISODate, JournalEntry, LifeEntry, Mistake, MockTest, RevisionItem, RoadmapPlan, Subject } from "../types";
import { addDays, weekStartOf } from "../roadmap";

/* ════════════════════════════════════════════════════════════════
   INTERACTIVE WALKTHROUGHS — the example world
   One made-up aspirant's records, dated around today, that every
   demonstration is drawn from and every outcome is worked out on. It is
   built fresh each time a walkthrough opens and lives only in the
   player's sandbox: nothing here is written to the store, synced or
   uploaded, and every id starts with "demo-" so it could never be
   mistaken for one of the account's own records.
   ════════════════════════════════════════════════════════════════ */

export const DEMO_PREFIX = "demo-";

export interface DemoWorld {
  today: ISODate;
  weekStart: number;
  subjects: Subject[];
  journal: JournalEntry[];
  revisions: RevisionItem[];
  goals: Goal[];
  habits: Habit[];
  plans: RoadmapPlan[];
  lifeLog: LifeEntry[];
  mocks: MockTest[];
  mistakes: Mistake[];
  books: Book[];
}

const day = (hours: number, blocks: [string, number][], date: ISODate, extra: Partial<JournalEntry> = {}): JournalEntry => ({
  id: `demo-j-${date}`,
  date,
  blocks: blocks.map(([subjectId, h]) => ({ subjectId, hours: h })),
  totalHours: hours,
  mood: 4,
  energy: 3,
  motivation: 4,
  focus: 4,
  ...extra,
});

export function demoWorld(today: ISODate, weekStart = 1): DemoWorld {
  const d = (n: number) => addDays(today, n);
  const start = weekStartOf(today, weekStart);
  const end = addDays(start, 6);
  const stamp = `${d(-2)}T08:00:00.000Z`;

  const subjects: Subject[] = [
    {
      id: "demo-ancient",
      name: "Ancient Indian History",
      paper: "GS1",
      topics: [
        { id: "demo-t-harappa", name: "Harappan Civilisation", status: "revised", confidence: 70, revisionCount: 2, lastTouched: d(-9) },
        { id: "demo-t-maurya", name: "The Mauryan Empire", status: "untouched", confidence: 0, revisionCount: 0 },
        { id: "demo-t-gupta", name: "The Gupta Age", status: "learning", confidence: 40, revisionCount: 0, lastTouched: d(-4) },
        { id: "demo-t-sangam", name: "The Sangam Age", status: "untouched", confidence: 0, revisionCount: 0 },
      ],
    },
    {
      id: "demo-polity",
      name: "Polity & Governance",
      paper: "GS2",
      topics: [
        { id: "demo-t-fr", name: "Fundamental Rights", status: "learning", confidence: 46, revisionCount: 1, lastTouched: d(-3) },
        { id: "demo-t-preamble", name: "Preamble", status: "revised", confidence: 68, revisionCount: 2, lastTouched: d(-6) },
        { id: "demo-t-parliament", name: "Parliament", status: "untouched", confidence: 0, revisionCount: 0 },
      ],
    },
    {
      id: "demo-economy",
      name: "Economy",
      paper: "GS3",
      topics: [
        { id: "demo-t-money", name: "Money & Banking", status: "learning", confidence: 40, revisionCount: 0, lastTouched: d(-2) },
        { id: "demo-t-inflation", name: "Inflation", status: "untouched", confidence: 0, revisionCount: 0 },
      ],
    },
    {
      id: "demo-geography",
      name: "Geography",
      paper: "GS1",
      topics: [
        { id: "demo-t-monsoon", name: "Monsoon System", status: "learning", confidence: 42, revisionCount: 0, lastTouched: d(-5) },
        { id: "demo-t-climate", name: "Climatology", status: "untouched", confidence: 0, revisionCount: 0 },
      ],
    },
  ];

  const journal: JournalEntry[] = [
    day(5, [["demo-polity", 3], ["demo-economy", 2]], d(-1), { completedTopics: [{ id: "demo-tc-1", name: "Money & Banking", subjectId: "demo-economy", topicId: "demo-t-money" }] }),
    day(6, [["demo-ancient", 4], ["demo-geography", 2]], d(-2)),
    day(4.5, [["demo-polity", 2.5], ["demo-ancient", 2]], d(-3), { revisionSessions: [{ revisionItemId: "rev_topic_demo-t-fr", topic: "Fundamental Rights", subjectId: "demo-polity", recalled: true }] }),
    day(6.5, [["demo-geography", 3.5], ["demo-economy", 3]], d(-4)),
    day(3, [["demo-ancient", 3]], d(-5)),
  ].sort((a, b) => a.date.localeCompare(b.date));

  const revisions: RevisionItem[] = [
    {
      id: "rev_topic_demo-t-preamble",
      subjectId: "demo-polity",
      topicId: "demo-t-preamble",
      topic: "Preamble",
      addedOn: d(-20),
      lastRevised: d(-4),
      nextDue: d(-1),
      intervalDays: 3,
      repetitions: 1,
      confidence: 2,
      passes: [d(-4)],
    },
    {
      id: "rev_topic_demo-t-fr",
      subjectId: "demo-polity",
      topicId: "demo-t-fr",
      topic: "Fundamental Rights",
      addedOn: d(-10),
      lastRevised: d(-3),
      nextDue: today,
      intervalDays: 3,
      repetitions: 1,
      confidence: 3,
      passes: [d(-3)],
      journalPasses: { [d(-3)]: "journal" },
    },
    {
      id: "rev_topic_demo-t-harappa",
      subjectId: "demo-ancient",
      topicId: "demo-t-harappa",
      topic: "Harappan Civilisation",
      addedOn: d(-25),
      lastRevised: d(-5),
      nextDue: d(2),
      intervalDays: 7,
      repetitions: 2,
      confidence: 4,
      passes: [d(-12), d(-5)],
    },
  ];

  const goals: Goal[] = [
    {
      id: "demo-g-hours",
      title: "Study 40 hours a week",
      horizon: "Weekly",
      metric: "studyHours",
      target: 40,
      status: "Active",
      createdOn: d(-21),
      category: "Study",
      priority: "High",
    },
    {
      id: "demo-g-chapters",
      title: "Complete three chapters this week",
      horizon: "Weekly",
      metric: "manual",
      target: 3,
      current: 1,
      unit: "chapters",
      status: "Active",
      createdOn: d(-3),
      category: "Syllabus",
      priority: "Medium",
      progressLog: [{ id: "demo-gp-1", date: d(-2), value: 1 }],
    },
    {
      id: "demo-g-ancient",
      title: "Finish Ancient History",
      horizon: "Long-term",
      metric: "milestones",
      target: 3,
      status: "Active",
      createdOn: d(-30),
      category: "Syllabus",
      priority: "Medium",
      milestones: [
        { id: "demo-gm-1", title: "Harappan Civilisation", doneOn: d(-9) },
        { id: "demo-gm-2", title: "The Mauryan Empire" },
        { id: "demo-gm-3", title: "The Gupta Age" },
      ],
    },
  ];

  const habit = (h: Partial<Habit> & Pick<Habit, "id" | "name">): Habit => ({
    cadence: "daily",
    createdOn: d(-30),
    log: {},
    schedule: { kind: "daily" },
    ...h,
  });
  const habits: Habit[] = [
    habit({ id: "demo-h-study", name: "Daily study", icon: "book", category: "Study", source: "journal", metric: "studyHours", target: 6 }),
    habit({ id: "demo-h-revise", name: "Revise every day", icon: "repeat", category: "Revision", source: "revision", metric: "revisionPasses", target: 1 }),
    habit({ id: "demo-h-news", name: "Read the newspaper", icon: "newspaper", category: "Study", source: "manual", metric: "check", log: { [d(-1)]: true, [d(-2)]: true, [d(-3)]: true } }),
    habit({ id: "demo-h-sleep", name: "Sleep seven hours", icon: "moon", category: "Sleep", source: "life", metric: "sleepHours", target: 7 }),
  ];

  const plans: RoadmapPlan[] = [
    {
      id: "demo-wk",
      level: "week",
      title: "Finish Ancient History Unit 2",
      start,
      end,
      focus: "The Mauryas, then the first full Ancient History test.",
      goalIds: ["demo-g-ancient"],
      createdAt: stamp,
      updatedAt: stamp,
      items: [
        { id: "demo-po-1", kind: "objective", title: "Complete the Mauryan Empire", status: "notStarted", subjectId: "demo-ancient", createdAt: stamp },
        { id: "demo-pa-1", kind: "activity", title: "Read the Mauryan administration chapter", status: "notStarted", priority: "High", subjectId: "demo-ancient", createdAt: stamp },
        { id: "demo-pa-2", kind: "activity", title: "Revise Fundamental Rights", status: "completed", priority: "Medium", subjectId: "demo-polity", completedAt: stamp, completedOn: start < today ? start : today, createdAt: stamp },
        { id: "demo-pm-1", kind: "milestone", title: "Unit 2 test", status: "notStarted", targetDate: end, createdAt: stamp },
      ],
    },
  ];

  const night = (date: ISODate, bedtime: string, wakeTime: string, sleepHours: number, extra: Partial<LifeEntry> = {}): LifeEntry => ({
    id: `life-${date}`,
    date,
    bedtime,
    wakeTime,
    sleepHours,
    sleepHoursSource: "estimated",
    ...extra,
  });
  const lifeLog: LifeEntry[] = [
    night(d(-5), "23:40", "06:30", 6.83, { exerciseMinutes: 30, exerciseType: "Walk", waterLiters: 2 }),
    night(d(-4), "23:10", "06:40", 7.5, { waterLiters: 2.5, screenTimeMin: 95 }),
    night(d(-3), "00:20", "07:10", 6.83, { exerciseMinutes: 25, exerciseType: "Yoga", waterLiters: 2.25 }),
    night(d(-2), "23:00", "06:30", 7.5, { waterLiters: 3, screenTimeMin: 80 }),
    night(d(-1), "23:30", "06:45", 7.25, { exerciseMinutes: 40, exerciseType: "Run", runKm: 5, waterLiters: 2.5 }),
  ];

  const mocks: MockTest[] = [
    { id: "demo-m-1", name: "Prelims GS · Mock 10", type: "Prelims GS", category: "Prelims", date: d(-14), score: 96, max: 200 },
    { id: "demo-m-2", name: "Prelims GS · Mock 11", type: "Prelims GS", category: "Prelims", date: d(-7), score: 101.3, max: 200 },
  ];

  const mistakes: Mistake[] = [];
  const books: Book[] = [
    { id: "demo-b-polity", title: "Indian Polity", author: "M. Laxmikanth", totalPages: 820, currentPage: 310, status: "Reading", isStandard: true },
  ];

  return { today, weekStart, subjects, journal, revisions, goals, habits, plans, lifeLog, mocks, mistakes, books };
}

/**
 * The example world for Echo's lesson: the same aspirant, who recorded an
 * hour and a half of Polity this morning. So "I studied Polity for two
 * hours" really could mean two more hours or two in total, and Echo asks,
 * exactly as it would (tests/lumen-echo.test.ts runs the real engine on
 * this world and holds the lesson to what it proposes).
 */
export function echoWorld(today: ISODate, weekStart = 1): DemoWorld {
  const w = demoWorld(today, weekStart);
  const morning: JournalEntry = { ...day(1.5, [["demo-polity", 1.5]], today), id: "demo-j-morning" };
  return { ...w, journal: [...w.journal, morning] };
}
