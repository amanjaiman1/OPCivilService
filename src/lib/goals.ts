import type {
  Book,
  CurrentAffair,
  Goal,
  GoalCategory,
  GoalHorizon,
  GoalMetric,
  GoalPriority,
  ISODate,
  JournalEntry,
  LifeEntry,
  Mistake,
  MockTest,
  Reflection,
  RevisionItem,
  RoadmapPlan,
  Subject,
} from "./types";
import { fromISODate, toISODate, daysBetween, round, avg, uid } from "./utils";
import { currentStreak, subjectMastery } from "./selectors";
import { completedTopicsOf, countCompletedTopics, normName } from "./topics";
import { lifeReading, type LifeActivity } from "./nexus/readings";
import { recognizeActivity } from "./intent/activities";

/* ════════════════════════════════════════════════════════════════
   Goals that measure themselves.

   A goal's `current` used to be a number you typed in by hand, and
   `linkedSubjectId` was on the type but read by nothing — so "study 40
   hours this week" sat at whatever figure you last remembered to update,
   while the journal right next door already knew the answer.

   A goal now names *what to measure*, and the number is read from the
   data every render. Everything here is a pure function of
   (goal, data, today), which is what makes it testable and keeps the
   page a rendering concern.
   ════════════════════════════════════════════════════════════════ */

/* `GoalMetric` lives in types.ts with the rest of the domain model — that file
   deliberately imports nothing, so defining it here would be circular. */
export type { GoalMetric } from "./types";

/**
 * How a metric relates to its window.
 *  - `sum`      adds up the days inside it (40 hours *this week*)
 *  - `average`  means the readings inside it (average mock score)
 *  - `snapshot` is a reading of the here and now, so the window doesn't
 *               apply (a streak, a mastery percentage, a lifetime count)
 *
 * Pace and projection only make sense for `sum`; the others can't be
 * "half done by Wednesday".
 */
export type MetricKind = "sum" | "average" | "snapshot";

export interface MetricDef {
  id: GoalMetric;
  label: string;
  /** Default unit, used when the goal doesn't override it. */
  unit: string;
  kind: MetricKind;
  /** Meaningless without `linkedSubjectId`. */
  needsSubject?: boolean;
  /** Where this number comes from, for attribution and a link through. */
  source: string;
  href: string;
  hint: string;
  /**
   * `atMost` for a limit kept rather than an amount reached (screen time):
   * the goal is met by staying at or under the target, and only the end of
   * its window can say it was met. Absent means `atLeast`.
   */
  direction?: "atMost";
  /** An `average` read per recorded day (sleep a night, water a day), for the words around it. */
  perDay?: boolean;
  /** Read from My Health: shown only where health readings may be shown. */
  privacy?: "health";
}

/** The My Health measurement a goal metric reads, if it reads one. */
export const LIFE_METRIC: Partial<Record<GoalMetric, LifeActivity>> = {
  deepWorkHours: "deepWork",
  runKm: "run",
  walkKm: "walk",
  exerciseMinutes: "exercise",
  meditationMinutes: "meditation",
  waterLiters: "water",
  sleepHours: "sleep",
  screenTimeHours: "screen",
};

export const GOAL_METRICS: MetricDef[] = [
  {
    /* Counted as `sum` so a hand-tracked goal still gets a pace projection —
       "15 of 130 lectures with 40 days left" is exactly where that's useful.
       Measurement short-circuits before the window is consulted, and
       `contributionSeries` skips it, since a typed total has no daily shape. */
    id: "manual",
    label: "I'll update my progress",
    unit: "",
    kind: "sum",
    source: "You",
    href: "/goals",
    hint: "You update the number yourself. Use this for anything the app can't see.",
  },
  {
    id: "studyHours",
    label: "Hours studied",
    unit: "hrs",
    kind: "sum",
    source: "Daily Journal",
    href: "/journal",
    hint: "Total hours logged in your journal across the goal's window.",
  },
  {
    id: "studyDays",
    label: "Days studied",
    unit: "days",
    kind: "sum",
    source: "Daily Journal",
    href: "/heatmap",
    hint: "Days in the window that carry study hours.",
  },
  {
    id: "studyStreak",
    label: "Current study streak",
    unit: "days",
    kind: "snapshot",
    source: "Daily Journal",
    href: "/heatmap",
    hint: "Consecutive days studied, counting back from today.",
  },
  {
    id: "deepWorkHours",
    label: "Deep-work hours",
    unit: "hrs",
    kind: "sum",
    source: "My Health",
    href: "/wellbeing",
    hint: "Deep-work hours recorded in My Health.",
    privacy: "health",
  },
  {
    id: "topicsCompleted",
    label: "Topics completed",
    unit: "topics",
    kind: "sum",
    source: "Daily Journal",
    href: "/subjects",
    hint: "Topics you ticked off in journal entries inside the window.",
  },
  {
    /* Distinct topics, read from every revision day each topic has (its pass
       history), so last week's figure stays last week's after a topic is
       revised again this week. */
    id: "revisionPasses",
    label: "Topics revised",
    unit: "topics",
    kind: "sum",
    source: "Revision Tracker",
    href: "/revision",
    hint: "Different topics revised inside the window, in the Revision Tracker or in a journal revision session.",
  },
  {
    id: "revisionPassesTotal",
    label: "Revision passes",
    unit: "passes",
    kind: "sum",
    source: "Revision Tracker",
    href: "/revision",
    hint: "Every revision inside the window: one topic revised on two days is two passes.",
  },
  {
    id: "mocksTaken",
    label: "Mocks attempted",
    unit: "mocks",
    kind: "sum",
    source: "Mock Tests",
    href: "/mocks",
    hint: "Mock tests dated inside the window.",
  },
  {
    id: "mockAverage",
    label: "Average mock score",
    unit: "%",
    kind: "average",
    source: "Mock Tests",
    href: "/mocks",
    hint: "Mean percentage across mocks sat inside the window.",
  },
  {
    id: "subjectHours",
    label: "Hours on one subject",
    unit: "hrs",
    kind: "sum",
    needsSubject: true,
    source: "Daily Journal",
    href: "/subjects",
    hint: "Hours from journal study blocks for the linked subject.",
  },
  {
    id: "subjectMastery",
    label: "Subject mastery",
    unit: "%",
    kind: "snapshot",
    needsSubject: true,
    source: "Syllabus Tracker",
    href: "/subjects",
    hint: "Average confidence across the linked subject's topics.",
  },
  {
    id: "booksCompleted",
    label: "Books finished",
    unit: "books",
    kind: "sum",
    source: "Library",
    href: "/books",
    hint: "Books marked finished inside the window.",
  },
  {
    id: "currentAffairsLogged",
    label: "Current affairs logged",
    unit: "items",
    kind: "sum",
    source: "Current Affairs",
    href: "/current-affairs",
    hint: "Current-affairs items dated inside the window.",
  },
  {
    id: "reflectionsWritten",
    label: "Diary entries written",
    unit: "entries",
    kind: "sum",
    source: "Personal Diary",
    href: "/diary",
    // Counts entries by date only: no goal ever reads what an entry says.
    hint: "Diary entries dated inside the window. Only the count is used.",
  },
  {
    id: "mistakesMastered",
    label: "Mistakes mastered",
    unit: "mistakes",
    kind: "snapshot",
    source: "Mistake Tracker",
    href: "/mistakes",
    hint: "Mistakes that have graduated to mastered, all time.",
  },
  {
    id: "subjectTopicsCompleted",
    label: "Topics finished in one subject",
    unit: "topics",
    kind: "sum",
    needsSubject: true,
    source: "Daily Journal",
    href: "/subjects",
    hint: "Topics of the linked subject ticked off in journal entries inside the window.",
  },
  {
    id: "subjectRevisions",
    label: "Topics revised in one subject",
    unit: "topics",
    kind: "sum",
    needsSubject: true,
    source: "Revision Tracker",
    href: "/revision",
    hint: "Different topics of the linked subject revised inside the window.",
  },
  {
    id: "roadmapActivities",
    label: "Planned activities finished",
    unit: "activities",
    kind: "sum",
    source: "Roadmap",
    href: "/roadmap",
    hint: "Roadmap activities marked completed on a day inside the window.",
  },
  /* ── My Health ─────────────────────────────────────────────── */
  {
    id: "runKm",
    label: "Distance run",
    unit: "km",
    kind: "sum",
    source: "My Health",
    href: "/wellbeing",
    hint: "Kilometres run, as recorded in My Health, inside the window.",
    privacy: "health",
  },
  {
    id: "walkKm",
    label: "Distance walked",
    unit: "km",
    kind: "sum",
    source: "My Health",
    href: "/wellbeing",
    hint: "Kilometres walked, as recorded in My Health, inside the window.",
    privacy: "health",
  },
  {
    id: "exerciseMinutes",
    label: "Exercise time",
    unit: "min",
    kind: "sum",
    source: "My Health",
    href: "/wellbeing",
    hint: "Minutes of exercise recorded in My Health inside the window.",
    privacy: "health",
  },
  {
    id: "meditationMinutes",
    label: "Meditation time",
    unit: "min",
    kind: "sum",
    source: "My Health",
    href: "/wellbeing",
    hint: "Minutes of meditation recorded in My Health inside the window.",
    privacy: "health",
  },
  {
    /* A daily intake: adding a week of water together says nothing useful,
       so it is the average of the days you recorded. */
    id: "waterLiters",
    label: "Water a day, on average",
    unit: "L",
    kind: "average",
    perDay: true,
    source: "My Health",
    href: "/wellbeing",
    hint: "The average of the days you recorded water in My Health inside the window.",
    privacy: "health",
  },
  {
    id: "sleepHours",
    label: "Sleep a night, on average",
    unit: "hrs",
    kind: "average",
    perDay: true,
    source: "My Health",
    href: "/wellbeing",
    hint: "The average of the nights you recorded in My Health inside the window.",
    privacy: "health",
  },
  {
    /* A limit kept, not an amount reached: less is better, and only the
       window's end can say it was kept. */
    id: "screenTimeHours",
    label: "Screen time a day, on average",
    unit: "hrs",
    kind: "average",
    perDay: true,
    direction: "atMost",
    source: "My Health",
    href: "/wellbeing",
    hint: "The average daily screen time recorded in My Health inside the window, kept at or under the limit.",
    privacy: "health",
  },
  {
    /* For goals that are a list of steps rather than a number: "finish
       Laxmikanth" as its parts. The target is however many steps there are. */
    id: "milestones",
    label: "Steps to complete",
    unit: "steps",
    kind: "snapshot",
    source: "This goal",
    href: "/goals",
    hint: "Progress is the share of this goal's steps you've ticked off.",
  },
];

/* ── categories and priorities ───────────────────────────────── */

export const GOAL_CATEGORIES: GoalCategory[] = [
  "Study",
  "Syllabus",
  "Revision",
  "Mock tests",
  "Current affairs",
  "Health",
  "Personal",
];

export const GOAL_PRIORITIES: GoalPriority[] = ["High", "Medium", "Low"];

const PRIORITY_RANK: Record<GoalPriority, number> = { High: 0, Medium: 1, Low: 2 };

/** The category a metric naturally belongs to, as the form's starting point. */
export function suggestedCategory(metric: GoalMetric | undefined): GoalCategory {
  switch (metric) {
    case "studyHours":
    case "studyDays":
    case "studyStreak":
    case "subjectHours":
    case "deepWorkHours":
      return "Study";
    case "topicsCompleted":
    case "subjectTopicsCompleted":
    case "subjectMastery":
    case "booksCompleted":
      return "Syllabus";
    case "revisionPasses":
    case "revisionPassesTotal":
    case "subjectRevisions":
    case "mistakesMastered":
      return "Revision";
    case "mocksTaken":
    case "mockAverage":
      return "Mock tests";
    case "currentAffairsLogged":
      return "Current affairs";
    case "runKm":
    case "walkKm":
    case "exerciseMinutes":
    case "meditationMinutes":
    case "waterLiters":
    case "sleepHours":
    case "screenTimeHours":
      return "Health";
    case "reflectionsWritten":
      return "Personal";
    case "roadmapActivities":
      return "Study";
    default:
      return "Study";
  }
}

/** Activities a goal's words can name, by the category they belong to. */
const ACTIVITY_CATEGORY: Partial<Record<ReturnType<typeof recognizeActivity>, GoalCategory>> = {
  study: "Study",
  deepWork: "Study",
  answerWriting: "Study",
  topics: "Syllabus",
  syllabus: "Syllabus",
  mastery: "Syllabus",
  books: "Syllabus",
  pages: "Syllabus",
  revision: "Revision",
  mistakes: "Revision",
  mocks: "Mock tests",
  mockScore: "Mock tests",
  currentAffairs: "Current affairs",
  newspaper: "Current affairs",
  sleep: "Health",
  bedtime: "Health",
  wake: "Health",
  exercise: "Health",
  walk: "Health",
  run: "Health",
  meditation: "Health",
  water: "Health",
  screen: "Health",
  diary: "Personal",
};

/**
 * The category a goal belongs to, from what it measures and, for a goal the
 * app can't measure (one you update yourself, steps, or simply done), from
 * what its words are about. One rule for the Goal Studio, Echo and goals saved
 * before categories existed: "Run 50 km" is a Health goal however it is
 * tracked, never Study because no record measures it.
 */
export function categoryForGoal(metric: GoalMetric | undefined, title: string): GoalCategory {
  const m = metric ?? "manual";
  if (m !== "manual" && m !== "milestones") return suggestedCategory(m);
  const named = ACTIVITY_CATEGORY[recognizeActivity(title.toLowerCase())];
  if (named) return named;
  return m === "milestones" ? "Syllabus" : "Personal";
}

export function goalCategory(goal: Goal): GoalCategory {
  return goal.category && GOAL_CATEGORIES.includes(goal.category) ? goal.category : categoryForGoal(goal.metric, goal.title);
}

/**
 * A category worth suggesting for a saved goal: its words or its measure
 * clearly belong elsewhere than where it is filed. Only ever offered, never
 * applied: a category the student chose stays theirs. Null when it fits.
 */
export function suggestedRecategorisation(goal: Goal): GoalCategory | null {
  const now = goalCategory(goal);
  const fit = categoryForGoal(goal.metric, goal.title);
  // Only a clear mismatch: a health goal filed under Study or Personal, or a measured goal outside its measure's home.
  if (fit === now) return null;
  const measured = (goal.metric ?? "manual") !== "manual" && goal.metric !== "milestones";
  if (fit === "Health" && (now === "Study" || now === "Personal")) return fit;
  if (measured && suggestedCategory(goal.metric) === fit && now === "Study" && fit !== "Study") return fit;
  return null;
}

/** Preserve the caller's search/sort order within the product's category order. */
export function groupGoalProgress<T extends { goal: Goal }>(goals: T[]) {
  const groups = new Map<GoalCategory, T[]>();
  for (const progress of goals) {
    const category = goalCategory(progress.goal);
    const records = groups.get(category) ?? [];
    records.push(progress);
    groups.set(category, records);
  }
  return GOAL_CATEGORIES.flatMap((category) => {
    const records = groups.get(category);
    return records ? [{ category, records }] : [];
  });
}

export function goalPriority(goal: Goal): GoalPriority {
  return goal.priority ?? "Medium";
}

/** Milestones done and in total. */
export function milestoneCounts(goal: Goal): { done: number; total: number } {
  const list = goal.milestones ?? [];
  return { done: list.filter((m) => m.doneOn).length, total: list.length };
}

export function metricDef(id: GoalMetric | undefined): MetricDef {
  return GOAL_METRICS.find((m) => m.id === (id ?? "manual")) ?? GOAL_METRICS[0];
}

/** The slice of the store a goal can measure itself against. */
export interface GoalData {
  journal: JournalEntry[];
  subjects: Subject[];
  mocks: MockTest[];
  revisions: RevisionItem[];
  books: Book[];
  currentAffairs: CurrentAffair[];
  reflections: Reflection[];
  mistakes: Mistake[];
  lifeLog: LifeEntry[];
  /** The Roadmap, for goals that count finished planned activities. Without it they read as nothing recorded. */
  plans?: RoadmapPlan[];
}

/* ── the window a goal is judged over ────────────────────────── */

export interface GoalWindow {
  start: ISODate;
  end: ISODate;
  /** Human phrasing of the span, e.g. "this week". */
  label: string;
  /** Days in the window, inclusive. */
  totalDays: number;
  /** Days of it already gone, inclusive of today, clamped to the window. */
  elapsedDays: number;
  /** Days remaining, 0 once the window has closed. */
  daysLeft: number;
  /** True once today is past the end. */
  closed: boolean;
}

function shift(iso: ISODate, delta: number): ISODate {
  const d = fromISODate(iso);
  d.setDate(d.getDate() + delta);
  return toISODate(d);
}

function startOfWeek(iso: ISODate): ISODate {
  const d = fromISODate(iso);
  return shift(iso, -((d.getDay() + 6) % 7)); // Monday-first, as elsewhere
}

/**
 * Which stretch of time a goal is measured over, from its horizon.
 *
 * Recurring horizons resolve to the *current* calendar period, so a weekly goal
 * starts again each Monday rather than accumulating forever. A long-term goal
 * runs from when it was set to its deadline. The window is shown on screen next
 * to every goal, because a progress bar whose span you can't see is a guess.
 */
/** The calendar period of a recurring horizon that contains `anchor`. */
function periodAround(horizon: Exclude<GoalHorizon, "Long-term">, anchor: ISODate): { start: ISODate; end: ISODate } {
  if (horizon === "Daily") return { start: anchor, end: anchor };
  if (horizon === "Weekly") {
    const start = startOfWeek(anchor);
    return { start, end: shift(start, 6) };
  }
  const d = fromISODate(anchor);
  if (horizon === "Monthly") {
    return {
      start: toISODate(new Date(d.getFullYear(), d.getMonth(), 1)),
      end: toISODate(new Date(d.getFullYear(), d.getMonth() + 1, 0)),
    };
  }
  const q = Math.floor(d.getMonth() / 3);
  return {
    start: toISODate(new Date(d.getFullYear(), q * 3, 1)),
    end: toISODate(new Date(d.getFullYear(), q * 3 + 3, 0)),
  };
}

const CURRENT_LABEL: Record<Exclude<GoalHorizon, "Long-term">, string> = {
  Daily: "today",
  Weekly: "this week",
  Monthly: "this month",
  Quarterly: "this quarter",
};
const PAST_LABEL: Record<Exclude<GoalHorizon, "Long-term">, string> = {
  Daily: "that day",
  Weekly: "that week",
  Monthly: "that month",
  Quarterly: "that quarter",
};

export function goalWindow(goal: Goal, today: ISODate): GoalWindow {
  let start: ISODate;
  let end: ISODate;
  let label: string;

  const horizon: GoalHorizon = goal.horizon;
  if (horizon === "Daily" || horizon === "Weekly" || horizon === "Monthly" || horizon === "Quarterly") {
    ({ start, end } = periodAround(horizon, today));
    label = CURRENT_LABEL[horizon];
    /* A goal whose deadline fell before the current period began is judged
       over the period that deadline closed, the one it was set for: "40
       hours this week" is still read from that week after Monday comes,
       not from a new week it was never meant to cover. A goal with no
       deadline, or one still running, keeps the current period as before. */
    if (goal.deadline && /^\d{4}-\d{2}-\d{2}$/.test(goal.deadline) && goal.deadline < start) {
      ({ start, end } = periodAround(horizon, goal.deadline));
      label = PAST_LABEL[horizon];
    }
  } else {
    start = goal.createdOn <= today ? goal.createdOn : today;
    end = goal.deadline && goal.deadline >= start ? goal.deadline : today;
    label = goal.deadline ? "until the deadline" : "since you set it";
  }

  /* A deadline inside the period ends the window early — that is the date the
     goal is actually answerable by. A deadline beyond it is left to drive
     urgency only, so the window stays the clean calendar period. */
  if (goal.deadline && goal.deadline >= start && goal.deadline < end) {
    end = goal.deadline;
  }

  const totalDays = Math.max(1, daysBetween(start, end) + 1);
  const cappedToday = today > end ? end : today < start ? start : today;
  const elapsedDays = Math.max(0, Math.min(totalDays, daysBetween(start, cappedToday) + 1));
  return {
    start,
    end,
    label,
    totalDays,
    elapsedDays,
    daysLeft: Math.max(0, daysBetween(today, end)),
    closed: today > end,
  };
}

/* ── measuring ───────────────────────────────────────────────── */

function inRange<T extends { date: ISODate }>(rows: T[], w: GoalWindow, today: ISODate): T[] {
  // Never count the future: a window that runs past today must not be credited
  // with days that haven't happened.
  const end = w.end > today ? today : w.end;
  return rows.filter((r) => r.date >= w.start && r.date <= end);
}

function mockPct(m: MockTest): number | null {
  return m.max > 0 ? (m.score / m.max) * 100 : null;
}

/** One topic revised on one day. */
export interface RevisionPass {
  /** The topic's identity: its revision item, or its subject and name for a session off the list. */
  topic: string;
  date: ISODate;
  subjectId?: string;
}

/**
 * Every revision inside the window, one per topic per day, from both places
 * a revision is recorded: each revision item's pass history (its last pass,
 * for items revised before history was kept) and the journal's revision
 * sessions. A session logged against an item, or naming exactly one item of
 * its subject, is that item: the same revision marked in both places is one
 * pass. This is the history, so a past window keeps its count after a topic
 * is revised again.
 */
export function revisionPassesIn(data: Pick<GoalData, "revisions" | "journal">, w: Pick<GoalWindow, "start" | "end">, today: ISODate): RevisionPass[] {
  const end = w.end > today ? today : w.end;
  const inside = (d: ISODate | undefined): d is ISODate => Boolean(d) && (d as ISODate) >= w.start && (d as ISODate) <= end;
  const out = new Map<string, RevisionPass>();
  const add = (topic: string, date: ISODate, subjectId?: string) => {
    const key = `${topic}|${date}`;
    if (!out.has(key)) out.set(key, { topic, date, ...(subjectId ? { subjectId } : {}) });
  };
  const byId = new Map(data.revisions.map((item) => [item.id, item]));
  const byName = new Map<string, RevisionItem[]>();
  for (const item of data.revisions) {
    const key = normName(item.topic);
    byName.set(key, [...(byName.get(key) ?? []), item]);
    const days = item.passes?.length ? item.passes : item.lastRevised ? [item.lastRevised] : [];
    for (const d of days) if (inside(d)) add(`item:${item.id}`, d, item.subjectId);
  }
  for (const e of data.journal) {
    if (!inside(e.date)) continue;
    for (const s of e.revisionSessions ?? []) {
      const name = normName(s.topic ?? "");
      const linked = s.revisionItemId ? byId.get(s.revisionItemId) : undefined;
      const named = !linked && name ? (byName.get(name) ?? []).filter((item) => !s.subjectId || item.subjectId === s.subjectId) : [];
      const item = linked ?? (named.length === 1 ? named[0] : undefined);
      if (item) add(`item:${item.id}`, e.date, item.subjectId);
      else if (s.revisionItemId) add(`item:${s.revisionItemId}`, e.date, s.subjectId);
      else if (name) add(`name:${s.subjectId ?? ""}|${name}`, e.date, s.subjectId);
    }
  }
  return [...out.values()];
}

/** The measured value of a goal's metric. `null` when it can't be computed. */
export function measureGoal(
  goal: Goal,
  data: GoalData,
  w: GoalWindow,
  today: ISODate,
): number | null {
  const def = metricDef(goal.metric);
  if (def.id === "manual") return goal.current ?? 0;
  if (def.needsSubject && !goal.linkedSubjectId) return null;

  const entries = inRange(data.journal, w, today);

  switch (def.id) {
    case "studyHours":
      return round(entries.reduce((a, e) => a + e.totalHours, 0), 1);
    case "studyDays":
      return entries.filter((e) => e.totalHours > 0).length;
    case "studyStreak":
      return currentStreak(data.journal, fromISODate(today));
    case "deepWorkHours":
      return round(
        inRange(data.lifeLog, w, today).reduce((a, e) => a + (lifeReading(e, "deepWork") ?? 0), 0),
        1,
      );
    case "runKm":
    case "walkKm":
    case "exerciseMinutes":
    case "meditationMinutes":
      return round(inRange(data.lifeLog, w, today).reduce((a, e) => a + (lifeReading(e, LIFE_METRIC[def.id]!) ?? 0), 0), 2);
    case "waterLiters":
    case "sleepHours":
    case "screenTimeHours": {
      // The average of the days that carry a reading: a day left blank is unknown, not zero.
      const kind = LIFE_METRIC[def.id]!;
      const readings = inRange(data.lifeLog, w, today)
        .map((e) => lifeReading(e, kind))
        .filter((v): v is number => v !== null);
      if (!readings.length) return null;
      const mean = avg(readings);
      return round(def.id === "screenTimeHours" ? mean / 60 : mean, 2);
    }
    case "topicsCompleted":
      return entries.reduce((a, e) => a + countCompletedTopics(e), 0);
    case "subjectTopicsCompleted": {
      // One topic finished once in the window, even if two days list it.
      const seen = new Set<string>();
      for (const e of entries) for (const c of completedTopicsOf(e)) if (c.subjectId === goal.linkedSubjectId) seen.add(c.topicId ?? `name:${normName(c.name)}`);
      return seen.size;
    }
    case "revisionPasses":
      return new Set(revisionPassesIn(data, w, today).map((p) => p.topic)).size;
    case "revisionPassesTotal":
      return revisionPassesIn(data, w, today).length;
    case "subjectRevisions":
      return new Set(revisionPassesIn(data, w, today).filter((p) => p.subjectId === goal.linkedSubjectId).map((p) => p.topic)).size;
    case "roadmapActivities": {
      if (!data.plans) return null;
      const end = w.end > today ? today : w.end;
      let n = 0;
      for (const plan of data.plans) {
        for (const item of plan.items ?? []) {
          // Finished work only, on the day it was finished, exactly as the Habit Engine counts it.
          if (item.kind !== "activity" || item.status !== "completed" || !item.completedAt) continue;
          const at = new Date(item.completedAt);
          if (!item.completedOn && Number.isNaN(at.getTime())) continue;
          const day = item.completedOn ?? toISODate(at);
          if (day >= w.start && day <= end) n++;
        }
      }
      return n;
    }
    case "mocksTaken":
      return inRange(data.mocks, w, today).length;
    case "mockAverage": {
      const pcts = inRange(data.mocks, w, today)
        .map(mockPct)
        .filter((v): v is number => v != null);
      return pcts.length ? round(avg(pcts), 1) : null;
    }
    case "subjectHours": {
      let hours = 0;
      for (const e of entries) {
        for (const b of e.blocks ?? []) {
          if (b?.subjectId === goal.linkedSubjectId && b.hours > 0) hours += b.hours;
        }
      }
      return round(hours, 1);
    }
    case "subjectMastery": {
      const subject = data.subjects.find((s) => s.id === goal.linkedSubjectId);
      return subject ? subjectMastery(subject) : null;
    }
    case "booksCompleted":
      return data.books.filter(
        (b) =>
          b.status === "Completed" &&
          b.finishedOn &&
          b.finishedOn >= w.start &&
          b.finishedOn <= (w.end > today ? today : w.end),
      ).length;
    case "currentAffairsLogged":
      return inRange(data.currentAffairs, w, today).length;
    case "reflectionsWritten":
      return inRange(data.reflections, w, today).length;
    case "mistakesMastered":
      return data.mistakes.filter((m) => m.status === "Mastered").length;
    case "milestones":
      return milestoneCounts(goal).done;
    default:
      return goal.current ?? 0;
  }
}

/* ── progress, pace and health ───────────────────────────────── */

export type GoalHealth =
  | "achieved"
  | "onTrack"
  | "atRisk"
  | "behind"
  | "missed"
  | "paused"
  | "unmeasurable"
  | "open";

export interface GoalProgress {
  goal: Goal;
  metric: MetricDef;
  window: GoalWindow;
  /** Whether the number came from the data rather than being typed in. */
  tracked: boolean;
  current: number | null;
  target: number | null;
  /** 0–100, clamped. Null when there's nothing to measure against. */
  pct: number | null;
  health: GoalHealth;
  /** Where progress "should" be by now if spread evenly, 0–100. */
  expectedPct: number | null;
  /** How far ahead (+) or behind (−) the even pace, in percentage points. */
  paceDelta: number | null;
  /** What's still needed per remaining day to land on target. */
  requiredPerDay: number | null;
  /** Current rate per elapsed day. */
  perDay: number | null
  /** Days until the deadline; negative once it's passed. Null without one. */
  daysToDeadline: number | null;
  overdue: boolean;
  /** Set when a tracked goal has hit its target but is still marked Active. */
  readyToComplete: boolean;
  /** Why the number can't be computed, when it can't. */
  problem: string | null;
}

const HEALTH_LABEL: Record<GoalHealth, string> = {
  achieved: "Target reached",
  onTrack: "On track",
  atRisk: "At risk",
  behind: "Behind",
  missed: "Period ended",
  paused: "Paused",
  unmeasurable: "Needs attention",
  open: "No target set",
};

/** The problem a measured goal reports before anything has been recorded for it. */
export const NO_RECORD = "Nothing recorded yet.";

export function healthLabel(h: GoalHealth): string {
  return HEALTH_LABEL[h];
}

export function computeGoalProgress(
  goal: Goal,
  data: GoalData,
  today: ISODate = toISODate(new Date()),
): GoalProgress {
  const metric = metricDef(goal.metric);
  const window = goalWindow(goal, today);
  const tracked = metric.id !== "manual";
  const steps = milestoneCounts(goal);
  // A milestone goal's target is its number of steps, whatever was typed.
  const target =
    metric.id === "milestones"
      ? steps.total > 0
        ? steps.total
        : null
      : goal.target && goal.target > 0
        ? goal.target
        : null;

  let problem: string | null = null;
  if (metric.needsSubject && !goal.linkedSubjectId) {
    problem = "Choose the subject this goal is for.";
  }
  if (metric.id === "milestones" && steps.total === 0) {
    problem = "Add the steps to complete.";
  }

  const current = measureGoal(goal, data, window, today);
  if (tracked && current === null && !problem) {
    problem = NO_RECORD;
  }

  /* A limit (screen time) is kept by staying at or under it: its percentage is
     how well it is being kept (100 while within it), not how much is done,
     and only the end of the window can say the goal was met. */
  const atMost = metric.direction === "atMost";
  const kept = atMost && target != null && current != null && current <= target + 1e-9;
  const pct =
    target != null && current != null
      ? atMost
        ? kept
          ? 100
          : Math.max(0, Math.min(99, round((target / Math.max(current, 1e-9)) * 100, 0)))
        : Math.max(0, Math.min(100, round((current / target) * 100, 0)))
      : null;

  const daysToDeadline = goal.deadline ? daysBetween(today, goal.deadline) : null;
  const overdue =
    goal.status === "Active" && daysToDeadline != null && daysToDeadline < 0;

  /* Even pace only applies to something that accumulates day by day. An average
     score or a streak isn't "40% done on Tuesday", so those get no projection
     and are judged purely on whether they've hit the number. */
  const paceApplies = metric.kind === "sum" && target != null && pct != null;
  const expectedPct = paceApplies
    ? round((window.elapsedDays / window.totalDays) * 100, 0)
    : null;
  const paceDelta = expectedPct != null && pct != null ? pct - expectedPct : null;

  const remaining = target != null && current != null ? Math.max(0, target - current) : null;
  const requiredPerDay =
    paceApplies && remaining != null
      ? round(remaining / Math.max(1, window.daysLeft || 1), 2)
      : null;
  const perDay =
    metric.kind === "sum" && current != null && window.elapsedDays > 0
      ? round(current / window.elapsedDays, 2)
      : null;

  let health: GoalHealth;
  if (atMost) {
    const over = window.closed || overdue;
    if (goal.status === "Completed" || (over && kept)) health = "achieved";
    else if (goal.status === "Paused") health = "paused";
    else if (problem) health = "unmeasurable";
    else if (target == null) health = "open";
    else if (over) health = "missed";
    else if (kept) health = "onTrack";
    else health = (current ?? 0) <= target * 1.2 ? "atRisk" : "behind";
  }
  else if (goal.status === "Completed" || (pct != null && pct >= 100)) health = "achieved";
  /* Parked on purpose, so it isn't failing. Without this a paused goal in a
     window that has run on reads as 100 points behind pace and shouts for
     attention it explicitly isn't asking for. */
  else if (goal.status === "Paused") health = "paused";
  else if (problem) health = "unmeasurable";
  else if (target == null) health = "open";
  else if (window.closed || overdue) health = "missed";
  else if (paceDelta == null) health = "onTrack";
  else if (paceDelta >= -5) health = "onTrack";
  else if (paceDelta >= -20) health = "atRisk";
  else health = "behind";

  return {
    goal,
    metric,
    window,
    tracked,
    current,
    target,
    pct,
    health,
    expectedPct,
    paceDelta,
    requiredPerDay,
    perDay,
    daysToDeadline,
    overdue,
    readyToComplete: atMost
      ? tracked && goal.status === "Active" && kept && (window.closed || overdue)
      : tracked && goal.status === "Active" && pct != null && pct >= 100,
    problem,
  };
}

/**
 * Whether a goal stands at its target: an amount reached, or a limit kept
 * through its whole window. A limit still being kept mid-week isn't "reached".
 */
export function atTarget(p: Pick<GoalProgress, "metric" | "current" | "target" | "window" | "overdue">): boolean {
  if (p.target == null || p.current == null) return false;
  if (p.metric.direction === "atMost") return p.current <= p.target + 1e-9 && (p.window.closed || p.overdue);
  return p.current >= p.target;
}

/**
 * Per-day contribution across the window, for a sparkline. Only summable
 * metrics have a shape worth drawing; the rest return an empty series.
 */
export function contributionSeries(
  goal: Goal,
  data: GoalData,
  today: ISODate = toISODate(new Date()),
  maxPoints = 31,
): { date: ISODate; value: number }[] {
  const metric = metricDef(goal.metric);
  // A hand-typed total is a single number with no per-day shape — measuring it
  // day by day would draw a flat line at the full value.
  if (metric.kind !== "sum" || metric.id === "manual") return [];
  const w = goalWindow(goal, today);
  const end = w.end > today ? today : w.end;
  const days = daysBetween(w.start, end) + 1;
  if (days < 2) return [];

  // Long windows are sampled from the tail so the line stays readable.
  const from = days > maxPoints ? shift(end, -(maxPoints - 1)) : w.start;
  const out: { date: ISODate; value: number }[] = [];
  for (let d = from; d <= end; d = shift(d, 1)) {
    const day: GoalWindow = { ...w, start: d, end: d, totalDays: 1, elapsedDays: 1, daysLeft: 0, closed: false };
    out.push({ date: d, value: measureGoal(goal, data, day, today) ?? 0 });
  }
  return out;
}

export interface GoalPortfolio {
  total: number;
  active: number;
  completed: number;
  onTrack: number;
  atRisk: number;
  behind: number;
  missed: number;
  readyToComplete: number;
  overdue: number;
  tracked: number;
  /** Mean progress across active goals that have a target, 0–100. */
  avgProgress: number | null;
  /** Completed as a share of everything that isn't paused, 0–1. */
  completionRate: number | null;
}

export function goalPortfolio(progress: GoalProgress[]): GoalPortfolio {
  const active = progress.filter((p) => p.goal.status === "Active");
  const measurable = active.filter((p) => p.pct != null);
  const counted = progress.filter((p) => p.goal.status !== "Paused");
  const completed = progress.filter((p) => p.goal.status === "Completed").length;
  return {
    total: progress.length,
    active: active.length,
    completed,
    onTrack: active.filter((p) => p.health === "onTrack").length,
    atRisk: active.filter((p) => p.health === "atRisk").length,
    behind: active.filter((p) => p.health === "behind").length,
    missed: active.filter((p) => p.health === "missed").length,
    readyToComplete: progress.filter((p) => p.readyToComplete).length,
    overdue: active.filter((p) => p.overdue).length,
    tracked: progress.filter((p) => p.tracked).length,
    avgProgress: measurable.length
      ? round(avg(measurable.map((p) => p.pct as number)), 0)
      : null,
    completionRate: counted.length ? round(completed / counted.length, 4) : null,
  };
}

/** Most urgent first: things slipping, then things closing soon. */
const HEALTH_ORDER: GoalHealth[] = [
  "behind",
  "atRisk",
  "missed",
  "unmeasurable",
  "onTrack",
  "open",
  "paused",
  "achieved",
];

export function byUrgency(a: GoalProgress, b: GoalProgress): number {
  const rank = HEALTH_ORDER.indexOf(a.health) - HEALTH_ORDER.indexOf(b.health);
  if (rank !== 0) return rank;
  const ad = a.daysToDeadline ?? Number.POSITIVE_INFINITY;
  const bd = b.daysToDeadline ?? Number.POSITIVE_INFINITY;
  if (ad !== bd) return ad - bd;
  return a.goal.title.localeCompare(b.goal.title);
}

/** One line describing where a goal stands, for a card footer. */
export function paceNote(p: GoalProgress): string {
  if (p.goal.status === "Completed") return "Marked complete.";
  if (p.goal.status === "Paused") return "Paused — not being tracked for now.";
  if (p.problem) return p.problem;
  if (p.health === "achieved") return p.metric.direction === "atMost" ? "Limit kept for the whole period — mark it complete." : "Target reached — mark it complete.";
  if (p.target == null) return p.goal.metricLabel || "Mark it complete when it's done.";
  if (p.health === "missed")
    return p.overdue
      ? `Deadline passed ${Math.abs(p.daysToDeadline ?? 0)} day${Math.abs(p.daysToDeadline ?? 0) === 1 ? "" : "s"} ago.`
      : "The period ended short of the target.";
  if (p.metric.id === "milestones") {
    const left = (p.target ?? 0) - (p.current ?? 0);
    return `${p.current ?? 0} of ${p.target} steps done${left > 0 ? `, ${left} to go` : ""}.`;
  }
  if (p.metric.perDay) {
    const unit = p.goal.unit || p.metric.unit;
    const per = p.metric.id === "sleepHours" ? "a night" : "a day";
    if (p.metric.direction === "atMost")
      return (p.current ?? 0) <= (p.target ?? 0)
        ? `Averaging ${p.current} ${unit} ${per}, within your limit of ${p.target}.`
        : `Averaging ${p.current} ${unit} ${per}, over your limit of ${p.target}.`;
    return `Averaging ${p.current} ${unit} ${per}, aiming for ${p.target}.`;
  }
  if (p.metric.kind !== "sum")
    return `${p.current ?? 0}${p.metric.unit === "%" ? "%" : ""} of ${p.target} needed.`;
  if (p.requiredPerDay != null && p.window.daysLeft > 0)
    return `${p.requiredPerDay} ${p.goal.unit || p.metric.unit} a day for the last ${p.window.daysLeft} day${p.window.daysLeft === 1 ? "" : "s"}.`;
  return `${p.window.daysLeft === 0 ? "Last day" : "Keep going"} — ${round((p.target ?? 0) - (p.current ?? 0), 1)} ${p.goal.unit || p.metric.unit} to go.`;
}

/* ── views of the portfolio ──────────────────────────────────── */

export type GoalView = "active" | "overdue" | "completed" | "paused" | "all";

export const GOAL_VIEWS: { id: GoalView; label: string }[] = [
  { id: "active", label: "Active" },
  { id: "overdue", label: "Overdue" },
  { id: "completed", label: "Completed" },
  { id: "paused", label: "Paused" },
  { id: "all", label: "All" },
];

/**
 * Overdue means still open after its time: past the deadline, or a recurring
 * window that closed short of the target. Overdue goals are also active.
 */
export function isOverdue(p: GoalProgress): boolean {
  return p.goal.status === "Active" && (p.overdue || p.health === "missed");
}

export function inGoalView(p: GoalProgress, view: GoalView): boolean {
  switch (view) {
    case "active":
      return p.goal.status === "Active";
    case "overdue":
      return isOverdue(p);
    case "completed":
      return p.goal.status === "Completed";
    case "paused":
      return p.goal.status === "Paused";
    default:
      return true;
  }
}

export function goalViewCounts(progress: GoalProgress[]): Record<GoalView, number> {
  const out: Record<GoalView, number> = { active: 0, overdue: 0, completed: 0, paused: 0, all: progress.length };
  for (const p of progress) {
    if (p.goal.status === "Active") out.active++;
    if (isOverdue(p)) out.overdue++;
    if (p.goal.status === "Completed") out.completed++;
    if (p.goal.status === "Paused") out.paused++;
  }
  return out;
}

/** High priority first, then the usual urgency order. */
export function byPriority(a: GoalProgress, b: GoalProgress): number {
  const r = PRIORITY_RANK[goalPriority(a.goal)] - PRIORITY_RANK[goalPriority(b.goal)];
  return r !== 0 ? r : byUrgency(a, b);
}

/**
 * A new goal as the goal form starts it: weekly, measured by hours studied,
 * 10 to reach. `at` fixes the id and the day it was set for a caller that
 * must not read the device clock (Project Echo).
 */
export function emptyGoal(at: { id?: string; createdOn?: ISODate } = {}): Goal {
  return {
    id: at.id ?? uid("g"),
    title: "",
    horizon: "Weekly",
    metric: "studyHours",
    metricLabel: "",
    target: 10,
    current: 0,
    unit: "",
    status: "Active",
    createdOn: at.createdOn ?? toISODate(new Date()),
    category: "Study",
    priority: "Medium",
  };
}

/**
 * The goal the form saves from a draft: names trimmed, blank labels and
 * milestones dropped, and a milestone goal's target set to its number of
 * milestones.
 */
export function goalForSave(draft: Goal): Goal {
  const metric = metricDef(draft.metric);
  const milestones = (draft.milestones ?? [])
    .map((m) => ({ ...m, title: m.title.trim() }))
    .filter((m) => m.title);
  const goal: Goal = {
    ...draft,
    title: draft.title.trim(),
    metricLabel: draft.metricLabel?.trim() || undefined,
    unit: draft.unit?.trim() || undefined,
    milestones: milestones.length ? milestones : undefined,
    target: metric.id === "milestones" ? milestones.length : draft.target,
  };
  if (!goal.milestones) delete goal.milestones;
  return goal;
}

/**
 * The checks a goal must pass before it's saved. Returns field → message, so
 * the form can show each next to its field.
 */
export function validateGoal(goal: Goal, today: ISODate, isNew: boolean): Partial<Record<"title" | "target" | "subject" | "deadline" | "milestones", string>> {
  const errors: Partial<Record<"title" | "target" | "subject" | "deadline" | "milestones", string>> = {};
  const title = goal.title.trim();
  if (!title) errors.title = "Give the goal a name.";
  else if (title.length > 120) errors.title = "Keep the name under 120 characters.";
  const def = metricDef(goal.metric);
  if (def.needsSubject && !goal.linkedSubjectId) errors.subject = "Choose the subject this goal measures.";
  if (def.id !== "milestones" && goal.target != null) {
    if (!Number.isFinite(goal.target) || goal.target < 0) errors.target = "The target can't be negative.";
    else if (def.unit === "%" && goal.target > 100) errors.target = "A percentage target can't be over 100.";
  }
  if (def.id === "milestones" && !(goal.milestones ?? []).some((m) => m.title.trim())) {
    errors.milestones = "Add at least one milestone.";
  }
  if (goal.deadline) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(goal.deadline)) errors.deadline = "Pick a valid date.";
    else if (isNew && goal.deadline < today) errors.deadline = "A new goal's target date can't be in the past.";
    else if (goal.deadline < goal.createdOn) errors.deadline = "The target date is before the goal was set.";
  }
  return errors;
}
