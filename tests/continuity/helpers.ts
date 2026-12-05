import { buildContext, type ContextInput, type ContinuitySource } from "@/lib/continuity/context";
import type { ContextSnapshot } from "@/lib/continuity/types";
import type { Goal, ISODate, JournalEntry, PlanItem, RevisionItem, RoadmapPlan, Subject, Topic, TopicStatus } from "@/lib/types";

/* ECHO CONTINUITY — small, explicit records for the Continuity tests: a Wednesday, a week from
   Monday, three subjects (two of them with a topic called "Introduction"), and builders for
   journal days, revision items, plans and goals. */

export const TODAY: ISODate = "2026-11-25";
export const YESTERDAY: ISODate = "2026-11-24";
export const WEEK = { start: "2026-11-23", end: "2026-11-29" } as const;

export const topic = (id: string, name: string, status: TopicStatus = "untouched", over: Partial<Topic> = {}): Topic => ({ id, name, status, confidence: status === "untouched" ? 0 : 40, revisionCount: 0, ...over });

export function subjects(): Subject[] {
  return [
    {
      id: "polity",
      name: "Polity",
      paper: "GS2",
      topics: [topic("p0", "Introduction"), topic("p1", "Fundamental Rights"), topic("p2", "Parliament"), topic("p3", "Judiciary")],
    },
    {
      id: "history",
      name: "Modern History",
      paper: "GS1",
      topics: [topic("h0", "Introduction"), topic("h1", "Revolt of 1857"), topic("h2", "Gandhian Era")],
    },
    { id: "geography", name: "Geography", paper: "GS1", topics: [topic("g1", "Monsoon")] },
  ];
}

export const day = (date: ISODate, over: Partial<JournalEntry> = {}): JournalEntry => ({ id: `j-${date}`, date, blocks: [], totalHours: 0, mood: 3, energy: 3, motivation: 3, focus: 3, ...over });

/** A day's study rows, in hours, with the journal's total. */
export const study = (date: ISODate, rows: [string, number][], over: Partial<JournalEntry> = {}): JournalEntry =>
  day(date, { blocks: rows.map(([subjectId, hours]) => ({ subjectId, hours })), totalHours: rows.reduce((a, [, h]) => a + h, 0), ...over });

export const rev = (id: string, subjectId: string, topicId: string | undefined, name: string, nextDue: ISODate, over: Partial<RevisionItem> = {}): RevisionItem => ({
  id,
  subjectId,
  ...(topicId ? { topicId } : {}),
  topic: name,
  addedOn: "2026-11-01",
  nextDue,
  intervalDays: 3,
  repetitions: 1,
  confidence: 3,
  ...over,
});

export const item = (id: string, title: string, over: Partial<PlanItem> = {}): PlanItem => ({ id, kind: "activity", title, status: "notStarted", createdAt: "2026-11-23T00:00:00Z", ...over });

export const weekPlan = (items: PlanItem[], over: Partial<RoadmapPlan> = {}): RoadmapPlan => ({
  id: "w-48",
  level: "week",
  start: WEEK.start,
  end: WEEK.end,
  items,
  createdAt: "2026-11-23T00:00:00Z",
  updatedAt: "2026-11-23T00:00:00Z",
  ...over,
});

export const goal = (over: Partial<Goal>): Goal => ({ id: "g", title: "A goal", horizon: "Weekly", target: 10, status: "Active", createdOn: "2026-11-23", ...over });

export function source(over: Partial<ContinuitySource> = {}): ContinuitySource {
  return {
    journal: [],
    subjects: subjects(),
    revisions: [],
    plans: [],
    goals: [],
    habits: [],
    mocks: [],
    books: [],
    currentAffairs: [],
    mistakes: [],
    lifeLog: [],
    profile: { weekStart: 1, dailyHourTarget: 8, timezone: "Asia/Kolkata" },
    coach: { decisions: [], briefings: [] },
    ...over,
  };
}

export function ctxOf(src: ContinuitySource, opts: Partial<Omit<ContextInput, "source">> & { health?: boolean } = {}): ContextSnapshot {
  const { health, ...rest } = opts;
  return buildContext({ accountId: "acct-c", mode: "local", hydrated: true, today: TODAY, permissions: { health: Boolean(health) }, ...rest, source: src });
}
