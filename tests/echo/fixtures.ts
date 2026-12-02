import type { Book, ChronicleData, Goal, Habit, ISODate, JournalEntry, LifeEntry, Reflection, RevisionItem, RoadmapPlan, Subject } from "@/lib/types";
import { buildBooks, buildHabits, buildSyllabus, createAccountTemplate, defaultSetup, HABIT_TEMPLATES } from "@/lib/seed";
import type { EchoSnapshot } from "@/lib/echo/context";
import { SYNTHETIC_ACCOUNT_PREFIX } from "@/lib/echo/config";
import { addDaysIso } from "@/lib/echo/language/dates";
import type { Clarification, EchoPermissions, EchoRequest } from "@/lib/echo/types";

/* ════════════════════════════════════════════════════════════════
   PROJECT ECHO — synthetic accounts
   Deterministic accounts for tests, benchmarks and the demo. No real
   student data: every record is generated here from fixed rules, and
   every account id carries the synthetic prefix that execution
   requires. "Today" is a fixed reference day in the account's zone, so
   results never depend on when or where the tests run.
   ════════════════════════════════════════════════════════════════ */

export const ZONE = "Asia/Kolkata";
/** Wednesday 25 November 2026, 18:30 in Kolkata. */
export const NOW = "2026-11-25T18:30:00+05:30";
export const TODAY: ISODate = "2026-11-25";
export const YESTERDAY: ISODate = "2026-11-24";
/** The week, Monday to Sunday, that holds TODAY. */
export const WEEK_START: ISODate = "2026-11-23";
export const WEEK_END: ISODate = "2026-11-29";

export type AccountSize = "small" | "medium" | "large";

export const accountId = (name: string) => `${SYNTHETIC_ACCOUNT_PREFIX}${name}`;

const day = (date: ISODate, blocks: { subjectId: string; hours: number }[], extra: Partial<JournalEntry> = {}): JournalEntry => ({
  id: `j-${date}`,
  date,
  blocks,
  totalHours: Math.round(blocks.reduce((a, b) => a + b.hours, 0) * 10) / 10,
  completedTopics: [],
  revisionSessions: [],
  mood: 3,
  energy: 3,
  motivation: 3,
  focus: 3,
  ...extra,
});

const ROTATION = ["polity", "economy", "geography", "modern-history", "environment", "ethics", "sci-tech", "ir"];

function journalFor(size: AccountSize): JournalEntry[] {
  const days = size === "small" ? 3 : size === "medium" ? 45 : 365;
  const out: JournalEntry[] = [];
  for (let i = days; i >= 3; i--) {
    const date = addDaysIso(TODAY, -i);
    const a = ROTATION[i % ROTATION.length];
    const b = ROTATION[(i * 3 + 1) % ROTATION.length];
    out.push(day(date, a === b ? [{ subjectId: a, hours: 2 + (i % 3) }] : [{ subjectId: a, hours: 2 + (i % 3) }, { subjectId: b, hours: 1 + (i % 2) * 0.5 }]));
  }
  // The days the tests talk about.
  out.push(day(addDaysIso(TODAY, -2), [{ subjectId: "economy", hours: 2 }, { subjectId: "economy", hours: 1 }]));
  out.push(day(YESTERDAY, [{ subjectId: "polity", hours: 3 }]));
  out.push(day(TODAY, [{ subjectId: "modern-history", hours: 1.5 }]));
  return out;
}

function lifeFor(size: AccountSize): LifeEntry[] {
  const days = size === "small" ? 2 : size === "medium" ? 30 : 365;
  const out: LifeEntry[] = [];
  for (let i = days; i >= 2; i--) {
    const date = addDaysIso(TODAY, -i);
    out.push({ id: `life-${date}`, date, waterLiters: 2 + (i % 3) * 0.5, bedtime: "23:00", wakeTime: "06:30", sleepHours: 7.5, sleepHoursSource: "estimated", sleepTimezone: ZONE });
  }
  out.push({ id: `life-${YESTERDAY}`, date: YESTERDAY, waterLiters: 2, runKm: 3, bedtime: "23:30", wakeTime: "06:30", sleepHours: 7, sleepHoursSource: "estimated", sleepTimezone: ZONE });
  out.push({ id: `life-${TODAY}`, date: TODAY, waterLiters: 1 });
  return out;
}

function revisionsFor(): RevisionItem[] {
  return [
    { id: "rev-fr", subjectId: "polity", topicId: "polity-t1", topic: "Fundamental Rights", addedOn: "2026-11-01", lastRevised: "2026-11-17", nextDue: YESTERDAY, intervalDays: 7, repetitions: 2, confidence: 3, passes: ["2026-11-10", "2026-11-17"] },
    { id: "rev-dpsp", subjectId: "polity", topicId: "polity-t2", topic: "DPSP", addedOn: "2026-11-01", lastRevised: "2026-11-22", nextDue: "2026-12-05", intervalDays: 14, repetitions: 3, confidence: 4, passes: ["2026-11-22"] },
    { id: "rev-monsoon", subjectId: "geography", topicId: "geography-t4", topic: "Monsoon System", addedOn: "2026-11-05", nextDue: "2026-11-20", intervalDays: 3, repetitions: 1, confidence: 3, passes: ["2026-11-17"], lastRevised: "2026-11-17" },
  ];
}

function plansFor(): RoadmapPlan[] {
  const stamp = "2026-11-22T10:00:00.000Z";
  return [
    {
      id: "plan-week-48",
      level: "week",
      start: WEEK_START,
      end: WEEK_END,
      title: "Week 48",
      createdAt: stamp,
      updatedAt: stamp,
      items: [
        { id: "item-gandhi", kind: "objective", title: "Finish Gandhian Era", status: "notStarted", subjectId: "modern-history", createdAt: stamp },
        { id: "item-fr", kind: "activity", title: "Revise Fundamental Rights", status: "notStarted", subjectId: "polity", targetDate: YESTERDAY, createdAt: stamp },
        { id: "item-federalism", kind: "objective", title: "Federalism", status: "notStarted", subjectId: "polity", createdAt: stamp },
        { id: "item-essay", kind: "activity", title: "Write one essay", status: "deferred", subjectId: "essay", createdAt: stamp },
      ],
    },
  ];
}

function goalsFor(size: AccountSize): Goal[] {
  const goals: Goal[] = [
    {
      id: "g-answers",
      title: "Answer writing practice",
      horizon: "Monthly",
      metric: "manual",
      target: 50,
      current: 10,
      unit: "answers",
      status: "Active",
      createdOn: "2026-11-01",
      progressLog: [{ id: "gp-1", date: "2026-11-20", value: 10 }],
      milestones: [
        { id: "ms-25", title: "First 25 answers" },
        { id: "ms-50", title: "All 50 answers" },
      ],
    },
    { id: "g-hours", title: "Prelims study hours", horizon: "Weekly", metric: "studyHours", target: 40, status: "Active", createdOn: "2026-11-01" },
    { id: "g-lectures", title: "Economy lectures", horizon: "Monthly", metric: "manual", target: 30, unit: "lectures", status: "Active", createdOn: "2026-11-01" },
  ];
  if (size === "large") {
    for (let i = 0; i < 40; i++) goals.push({ id: `g-extra-${i}`, title: `Practice set ${i}`, horizon: "Weekly", metric: "manual", target: 10, unit: "sets", status: i % 4 === 0 ? "Completed" : "Active", createdOn: "2026-10-01" });
  }
  return goals;
}

function habitsFor(size: AccountSize): Habit[] {
  const habits = buildHabits(HABIT_TEMPLATES.map((h) => h.id), "2026-11-01", 8);
  if (size === "large") {
    for (let i = 0; i < 30; i++) habits.push({ id: `h-extra-${i}`, name: `Routine ${i}`, cadence: "daily", createdOn: "2026-10-01", log: {}, schedule: { kind: "daily" } });
  }
  return habits;
}

function booksFor(): Book[] {
  return buildBooks("").map((b) => (b.id === "book-0" ? { ...b, currentPage: 120, status: "Reading" as const, startedOn: "2026-11-01" } : b));
}

function subjectsFor(size: AccountSize): Subject[] {
  const subjects = buildSyllabus("");
  if (size !== "large") return subjects;
  // A big custom syllabus, to measure matching against hundreds of topics.
  return subjects.map((s) => ({
    ...s,
    topics: [...s.topics, ...Array.from({ length: 60 }, (_, i) => ({ id: `${s.id}-x${i}`, name: `${s.name.split(" ")[0]} reading ${i + 1}`, status: "untouched" as const, confidence: 0, revisionCount: 0 }))],
  }));
}

/** Diary entries exist in the account, so tests can prove Echo never reads them. */
export const DIARY_SECRET = "SECRET-DIARY-TEXT";
function diaryFor(): Reflection[] {
  return [{ id: "rf-private-1", date: "2026-11-20", content: `${DIARY_SECRET}: worried about prelims and polity`, createdAt: "2026-11-20T20:00:00.000Z", updatedAt: "2026-11-20T20:00:00.000Z" }];
}

/** A complete synthetic account, as the store holds it. */
export function syntheticData(size: AccountSize = "medium"): ChronicleData {
  const base = createAccountTemplate({ ...defaultSetup(new Date("2026-11-01T00:00:00Z")), name: "Synthetic Student", timezone: ZONE, habits: HABIT_TEMPLATES.map((h) => h.id) }, new Date("2026-11-01T00:00:00Z"));
  return {
    ...base,
    profile: { ...base.profile, timezone: ZONE, weekStart: 1 },
    subjects: subjectsFor(size),
    journal: journalFor(size),
    lifeLog: lifeFor(size),
    revisions: revisionsFor(),
    plans: plansFor(),
    goals: goalsFor(size),
    habits: habitsFor(size),
    books: booksFor(),
    reflections: diaryFor(),
  };
}

/** What a host would pass Echo for the account: the store's collections, the diary included, which Echo must drop. */
export function snapshotOf(data: ChronicleData, id: string): EchoSnapshot & { reflections?: Reflection[] } {
  return {
    accountId: id,
    profile: { timezone: data.profile.timezone, weekStart: data.profile.weekStart, timeFormat: data.profile.timeFormat, lifeFields: data.profile.lifeFields },
    subjects: data.subjects,
    journal: data.journal,
    revisions: data.revisions,
    plans: data.plans,
    goals: data.goals,
    habits: data.habits,
    books: data.books,
    lifeLog: data.lifeLog,
    reflections: data.reflections,
  };
}

export const ALL_PERMISSIONS: EchoPermissions = { health: true, diary: true };
export const STUDY_ONLY: EchoPermissions = { health: false, diary: false };

let counter = 0;
export function request(
  text: string,
  opts: { account?: string; generation?: number; requestId?: string; now?: string; permissions?: EchoPermissions; clarifications?: Clarification[]; timeFormat?: "12h" | "24h" } = {},
): EchoRequest {
  return {
    requestId: opts.requestId ?? `req-${++counter}`,
    scope: { accountId: opts.account ?? accountId("medium-a"), generation: opts.generation ?? 1 },
    text,
    source: { kind: "typed", providerId: "test-keyboard" },
    reference: { now: opts.now ?? NOW, timeZone: ZONE, weekStart: 1, ...(opts.timeFormat ? { timeFormat: opts.timeFormat } : {}) },
    permissions: opts.permissions ?? { health: true, diary: false },
    ...(opts.clarifications ? { clarifications: opts.clarifications } : {}),
  };
}
