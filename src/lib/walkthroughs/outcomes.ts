import type { Connection, MarkDay } from "./types";
import type { DemoWorld } from "./fixtures";
import { computeGoalProgress, emptyGoal, type GoalData } from "../goals";
import { recognizeIntent } from "../intent/recognize";
import { blankPlan, goalFromPlan, planFromIntent, progressSentence, validatePlan, type GoalPlan } from "../intent/goal-adapter";
import { applyInput, blankHabitPlan, habitPlanFromIntent, planToInput, targetWords, validateHabitPlan, type HabitPlan } from "../intent/habit-adapter";
import { goalCapability, habitCapability, habitCompletesText } from "../intent/capabilities";
import { PERIOD_LABEL } from "../intent/labels";
import type { IntentResult, PeriodChoice } from "../intent/types";
import { describeSchedule, describeTarget, habitContext, habitStreaks, progressText, todayHabits } from "../habit-engine";
import { calendarSummary, rhythmWeeks, todayRhythm } from "../rhythm";
import { creditFinishedTopics, journalRevisionChanges, queueFinishedTopics } from "../journal-effects";
import { mockMarks, normalizeMockSections } from "../mock-analytics";
import { SR_INTERVALS, applyRevision } from "../revision";
import { STATUS_LABEL, applyWeeklyTargets, weeklyTargets } from "../roadmap";
import { weeklyGoalItems } from "../weekly-goal-items";
import { STATUS_CONF, creditTopics } from "../topic-credit";
import { subjectMastery } from "../selectors";
import { formatDuration, sleepMinutes } from "../sleep";
import { MISTAKE_INTERVALS } from "../mistakes";
import { addDays } from "../roadmap";
import { formatDayShort, fromISODate, round } from "../utils";
import { goalsModel, habitsModel, homeStage, planModel, revisionModel, studyModel } from "../genesis/home-context";
import { nextSteps } from "../genesis/next-step";
import { momentsOfProgress } from "../genesis/moments";
import type { Habit, JournalEntry, MockType, Subject, Topic } from "../types";

/* ════════════════════════════════════════════════════════════════
   PROJECT LUMEN — the connected outcomes, worked out
   Every "after" a lesson shows for a connected module, and every figure
   a practice works out from what the student entered, is computed here
   by the same domain functions the app runs when a real save happens
   (journal-effects.ts, revision.ts, roadmap.ts, goals.ts, topic-credit.ts,
   the INTENT Engine, the Habit Engine). So a lesson can't promise an
   effect the app doesn't produce; tests/walkthroughs.test.ts and
   tests/lumen.test.ts check the numbers against these functions.

   It all runs on the example world (fixtures.ts), never on the account.
   ════════════════════════════════════════════════════════════════ */

export interface Block {
  subjectId: string;
  hours: number;
}

/** The example day the demonstrations record: History 4h and Polity 2h. */
export const EXAMPLE_BLOCKS: readonly Block[] = [
  { subjectId: "demo-ancient", hours: 4 },
  { subjectId: "demo-polity", hours: 2 },
];

export const goalData = (w: DemoWorld): GoalData => ({
  journal: w.journal,
  subjects: w.subjects,
  mocks: w.mocks,
  revisions: w.revisions,
  books: w.books,
  currentAffairs: [],
  reflections: [],
  mistakes: w.mistakes,
  lifeLog: w.lifeLog,
});

const habitCtx = (w: DemoWorld) =>
  habitContext({ journal: w.journal, lifeLog: w.lifeLog, revisions: w.revisions, plans: w.plans, subjects: w.subjects, profile: { weekStart: w.weekStart } }, w.today);

const topicOf = (subjects: Subject[], topicId: string): Topic | undefined => subjects.flatMap((s) => s.topics).find((t) => t.id === topicId);

const statusConfidence = (subjects: Subject[], topicId: string): string => {
  const t = topicOf(subjects, topicId);
  if (!t) return "—";
  const label = t.status.charAt(0).toUpperCase() + t.status.slice(1);
  return `${label} · confidence ${t.confidence}`;
};

const h1 = (n: number) => `${round(n, 1)}h`;

const WEEKDAY = new Intl.DateTimeFormat("en-GB", { weekday: "short", timeZone: "UTC" });
/** "Mon", for a day on a small calendar. */
export const weekdayShort = (iso: string) => WEEKDAY.format(new Date(`${iso}T12:00:00Z`));

export function subjectName(w: DemoWorld, id: string): string {
  return w.subjects.find((s) => s.id === id)?.name ?? "a subject";
}

/** The example syllabus's topics, for a practice to choose from. */
export function syllabusTopics(w: DemoWorld): { id: string; name: string; subjectId: string; subject: string }[] {
  return w.subjects.flatMap((s) => s.topics.map((t) => ({ id: t.id, name: t.name, subjectId: s.id, subject: s.name })));
}

/**
 * The day being recorded, as the journal would save it: the hours by
 * subject, and (when the form shows one) "Fundamental Rights" revised from
 * the queue.
 */
function exampleDay(w: DemoWorld, blocks: readonly Block[] = EXAMPLE_BLOCKS, revisionPass = true): JournalEntry {
  const kept = blocks.filter((b) => b.subjectId && b.hours > 0);
  return {
    ...w.journal[0],
    id: "demo-j-today",
    date: w.today,
    totalHours: round(kept.reduce((n, b) => n + b.hours, 0), 2),
    blocks: kept.map((b) => ({ ...b })),
    completedTopics: undefined,
    revisionSessions: revisionPass ? [{ revisionItemId: "rev_topic_demo-t-fr", topic: "Fundamental Rights", subjectId: "demo-polity", recalled: true }] : undefined,
  };
}

/**
 * The 40-hour weekly goal before and after the day's hours, both by
 * computeGoalProgress, so the outcomes and a closing recap can only quote
 * the same figures.
 */
export function hoursGoalShift(w: DemoWorld, blocks: readonly Block[] = EXAMPLE_BLOCKS): { before: number; after: number } {
  const goal = w.goals.find((g) => g.id === "demo-g-hours")!;
  const withToday: DemoWorld = { ...w, journal: [...w.journal.filter((j) => j.date !== w.today), exampleDay(w, blocks)] };
  return {
    before: computeGoalProgress(goal, goalData(w), w.today).pct ?? 0,
    after: computeGoalProgress(goal, goalData(withToday), w.today).pct ?? 0,
  };
}

/**
 * What a study entry changes elsewhere, worked out on the example world:
 * the day's hours, finishing a topic (by default "The Mauryan Empire", a
 * new one), and — when the form shows one — revising "Fundamental Rights"
 * from the queue.
 */
export function studyOutcomes(
  w: DemoWorld,
  { revisionPass = true, blocks = EXAMPLE_BLOCKS, topicId = "demo-t-maurya" }: { revisionPass?: boolean; blocks?: readonly Block[]; topicId?: string | null } = {},
): Connection[] {
  const out: Connection[] = [];
  const topic = topicId ? topicOf(w.subjects, topicId) : undefined;
  const subjectId = topic ? w.subjects.find((s) => s.topics.some((t) => t.id === topic.id))?.id : undefined;
  let subjects = w.subjects;

  if (topic && subjectId) {
    const fresh = [{ id: "demo-tc-x", name: topic.name, subjectId, topicId: topic.id }];
    // Subject Progress: the finished topic becomes at least Learning.
    subjects = creditFinishedTopics(w.subjects, fresh, w.today).subjects;
    out.push({
      module: "Subject Progress",
      icon: "Layers",
      kind: "automatic",
      before: statusConfidence(w.subjects, topic.id),
      after: statusConfidence(subjects, topic.id),
      detail: "A finished topic is marked at least Learning, and its confidence goes up.",
    });
    // Revision: the finished topic is queued (schedule-revision on).
    const queued = queueFinishedTopics(w.revisions, subjects, fresh, w.today, w.today);
    const newItem = queued.revisions.find((r) => r.topicId === topic.id && !w.revisions.some((o) => o.id === r.id));
    if (newItem) {
      out.push({
        module: "Revision",
        icon: "Repeat",
        kind: "conditional",
        condition: "when “Put this topic on the revision queue” is ticked",
        before: "Not queued",
        after: `Due ${relative(newItem.nextDue, w.today)}`,
        detail: "A newly finished topic joins your revision queue, first due the next day.",
      });
    }
  }

  if (revisionPass) {
    const passed = journalRevisionChanges(exampleDay(w, blocks), w.revisions, subjects);
    const frAfter = passed.revisions.find((r) => r.id === "rev_topic_demo-t-fr");
    out.push({
      module: "Revision",
      icon: "Repeat",
      kind: "automatic",
      before: "Due today · Fundamental Rights",
      after: frAfter ? `Recalled · next in ${frAfter.intervalDays} days` : "Recalled",
      detail: "Revising a due topic moves its next date further out.",
    });
  }

  const goal = hoursGoalShift(w, blocks);
  const hours = blocks.reduce((n, b) => n + (b.hours > 0 ? b.hours : 0), 0);
  out.push(
    {
      module: "Short Term Goals",
      icon: "Target",
      kind: "derived",
      before: `Study 40 hours a week · ${goal.before}%`,
      after: `Study 40 hours a week · ${goal.after}%`,
      detail: "A goal counted in study hours recounts itself from your journal. Nothing is copied.",
    },
    {
      module: "My Habits",
      icon: "ListChecks",
      kind: "automatic",
      before: "Daily study · not yet",
      after: hours >= 6 ? "Daily study · done from your journal" : `Daily study · ${h1(hours)} of 6h`,
      detail: "A habit that counts study hours checks itself from the entry.",
    },
    {
      module: "Daily Journal",
      icon: "NotebookPen",
      kind: "automatic",
      after: `Today · ${h1(hours)} studied`,
      detail: "The day is kept as one journal entry you can open and edit any time.",
    },
  );
  return out;
}

/* ── Goals (Project ASCEND) ───────────────────────────────────── */

/** The sentence the lesson types into the goal form. */
export const GOAL_INTENT = "Study 40 hours this week";

export interface GoalReading {
  result: IntentResult;
  plan: GoalPlan;
  goal: ReturnType<typeof goalFromPlan>;
  /** The first thing the form would ask the student to fix, in its words. */
  problem: string | null;
  /** "Your current progress", as the form says it. */
  reading: string;
  pct: number;
  /** The time period, in words. */
  period: string;
  /** How progress moves, in the form's words (the goal type's own sentence). */
  tracking: string;
  /** The target field's label and unit, as the form names them. */
  targetLabel: string;
  unit: string;
  automatic: boolean;
}

/**
 * Any goal sentence, read as the Goal Studio reads it: the INTENT Engine,
 * the same adapter and validation the form uses (lib/intent/goal-adapter.ts),
 * and the Goals Engine's measure on the example world.
 */
export function readGoal(w: DemoWorld, text: string, period?: PeriodChoice): GoalReading {
  const result = recognizeIntent(text, { entity: "goal", today: w.today, subjects: w.subjects.map((s) => ({ id: s.id, name: s.name })) });
  let plan = planFromIntent(result, blankPlan(), new Set(), w.today);
  if (period) plan = { ...plan, period };
  const base = emptyGoal({ id: "demo-g-new", createdOn: w.today });
  const goal = goalFromPlan(plan, base, w.today);
  const errors = validatePlan(plan, base, w.today, true);
  const problem = result.clarify
    ? `${result.clarify.question} Here, try a goal with a number and a time, like “Read 3 chapters this week”.`
    : (errors.target ?? errors.period ?? errors.title ?? errors.steps ?? errors.deadline ?? errors.subject ?? null);
  const p = computeGoalProgress(goal, goalData(w), w.today);
  const cap = goalCapability(plan.type);
  const unit = plan.unit || cap.unit.many;
  return {
    result,
    plan,
    goal,
    problem,
    reading: progressSentence(p, plan, unit) ?? "Marked done when you say so.",
    pct: p.pct ?? 0,
    period: plan.period && plan.period !== "keep" ? PERIOD_LABEL[plan.period] : "No time period yet",
    tracking: cap.updates.replace("{subject}", plan.subjectId ? subjectName(w, plan.subjectId) : "the subject"),
    targetLabel: cap.targetLabel,
    unit,
    automatic: cap.tracking === "auto",
  };
}

/**
 * The goal the real form would save for `GOAL_INTENT` on the example
 * world: read by the INTENT Engine, turned into a goal by the same adapter
 * the form uses (lib/intent/goal-adapter.ts).
 */
export function intentGoal(w: DemoWorld) {
  const r = recognizeIntent(GOAL_INTENT, { entity: "goal", today: w.today, subjects: w.subjects.map((s) => ({ id: s.id, name: s.name })) });
  const plan = planFromIntent(r, blankPlan(), new Set(), w.today);
  return { result: r, plan, goal: goalFromPlan(plan, emptyGoal({ id: "demo-g-new", createdOn: w.today }), w.today) };
}

/**
 * The goal form's "Your current progress" line for that goal, in the form's
 * own words (progressSentence), measured on the example world by
 * computeGoalProgress: the line the real form would show.
 */
export function goalReading(w: DemoWorld): string {
  const { plan, goal } = intentGoal(w);
  const p = computeGoalProgress(goal, goalData(w), w.today);
  return progressSentence(p, plan, "hours") ?? "";
}

/**
 * Project ASCEND: the example goal's figures after Finish, a goal you track
 * yourself moving with two updates to its target, and the target shared from
 * the example week's Roadmap plan. Each is the Goals Engine's own reading
 * (computeGoalProgress) or the Roadmap's own row (weeklyGoalItems) on the
 * example world, so the lesson shows what the page would.
 */
export function ascendExample(w: DemoWorld) {
  const auto = computeGoalProgress(intentGoal(w).goal, goalData(w), w.today);
  const own = w.goals.find((g) => g.id === "demo-g-chapters")!;
  const unit = own.unit ?? "";
  const at = (value: number) => computeGoalProgress({ ...own, current: value }, goalData(w), w.today);
  const start = own.current ?? 0;
  const reached = at(own.target ?? start);
  const shared = weeklyGoalItems(w.plans, w.today).find((r) => r.item.kind === "objective");
  return {
    focus: `${intentGoal(w).goal.title} · ${auto.current ?? 0} of ${auto.target} hours`,
    autoPct: auto.pct ?? 0,
    own: { title: own.title, start: String(start), target: own.target ?? start, unit, reached: `${reached.current} of ${reached.target} ${unit} · Target reached` },
    shared: shared ? `${shared.item.title} · ${shared.item.kind === "milestone" ? "Milestone" : "Objective"} · ${shared.planTitle} · ${STATUS_LABEL[shared.item.status]}` : "",
  };
}

/** Saving a goal: how it measures itself, where it shows, how to update it. */
export function goalsOutcomes(w: DemoWorld, reading?: GoalReading): Connection[] {
  const r = reading ?? readGoal(w, GOAL_INTENT);
  const p = computeGoalProgress(r.goal, goalData(w), w.today);
  const auto = r.automatic;
  return [
    {
      module: "Short Term Goals",
      icon: "Target",
      kind: auto ? "derived" : "manual",
      after: auto ? `${p.current ?? 0} of ${p.target} ${r.unit} · ${p.pct ?? 0}%` : r.reading,
      detail: auto ? "It reads the records you already keep, so it starts counting straight away." : "A goal you track yourself waits for your updates, two taps each time.",
    },
    {
      module: "Home",
      icon: "LayoutDashboard",
      kind: "automatic",
      after: "Shows the goal's progress and whether it's on track",
      detail: "Home shows an active goal's progress and pace.",
    },
    {
      module: "Daily Capture",
      icon: "PenSquare",
      kind: "manual",
      after: "Update it, or tick a step, as you record your day",
      detail: "The Goals section of Daily Capture is where a goal you track yourself is updated.",
    },
    {
      module: "Roadmap",
      icon: "Route",
      kind: "explicit",
      after: "Link it from a plan to see them together",
      detail: "Linking shows the goal beside a plan. The goal's own progress doesn't change.",
    },
  ];
}

/* ── Habits (Project RHYTHM) ──────────────────────────────────── */

/** The sentence the lesson types into the habit form. */
export const HABIT_INTENT = "Study for 6 hours every day";

export interface HabitReading {
  plan: HabitPlan;
  habit: Habit;
  problem: string | null;
  what: string;
  when: string;
  progress: string;
  tracking: string;
  automatic: boolean;
  preview: string;
}

/**
 * Any habit sentence, read as the Habit Studio reads it: the INTENT Engine,
 * the habit adapter and its validation (lib/intent/habit-adapter.ts), and
 * the Habit Engine's reading of today on the example world.
 */
export function readHabit(w: DemoWorld, text: string, scheduleKind?: HabitPlan["scheduleKind"]): HabitReading {
  const r = recognizeIntent(text, { entity: "habit", today: w.today, subjects: w.subjects.map((s) => ({ id: s.id, name: s.name })), dailyHourTarget: 6 });
  let plan = habitPlanFromIntent(r, blankHabitPlan(w.today, 6), new Set());
  if (scheduleKind) plan = { ...plan, scheduleKind };
  if (!plan.scheduleKind) plan = { ...plan, scheduleKind: "daily" };
  const errors = validateHabitPlan(plan, w.habits, w.today);
  const base: Habit = { id: "demo-h-new", name: plan.name, createdOn: w.today, cadence: "daily", log: {} };
  const habit = applyInput(base, planToInput(plan));
  const ctx = habitCtx(w);
  const item = todayHabits([habit], ctx)[0];
  const automatic = plan.mode === "records";
  const problem = r.clarify ? `${r.clarify.question} Here, try something you'd do regularly, like “Read the newspaper every day”.` : (errors.name ?? errors.amount ?? errors.subject ?? errors.schedule ?? errors.days ?? null);
  return {
    plan,
    habit,
    problem,
    what: automatic ? `${describeTarget(habit)}.` : `${plan.name}.`,
    when: `${describeSchedule(habit)}.`,
    progress: automatic ? "Updates from your records." : "You check it off.",
    tracking: automatic ? habitCompletesText(habitCapability(plan.metric), targetWords(plan, (t) => t)) : "You tick it off on the days you do it. Nothing is counted for you.",
    automatic,
    preview: item ? `Today: ${progressText(item)}` : "Not due today",
  };
}

/** The habit the lesson builds, read on the example world by the Habit Engine: what its preview would say today. */
export function habitReading(w: DemoWorld): string {
  const h: Habit = {
    id: "demo-h-new",
    name: HABIT_INTENT,
    createdOn: w.today,
    cadence: "daily",
    log: {},
    source: "journal",
    metric: "studyHours",
    target: 6,
    schedule: { kind: "daily" },
    countFrom: w.today,
    allowManual: true,
  };
  const item = todayHabits([h], habitCtx(w))[0];
  return `${describeTarget(h)} · ${describeSchedule(h)} · Today: ${item ? progressText(item) : "not due"}`;
}

const MARK: Record<string, MarkDay["mark"]> = { done: "kept", partial: "partly", missed: "missed", open: "today", rest: "rest", paused: "paused", before: "future", future: "future" };

/**
 * What the My Habits lesson shows after Finish (Project RHYTHM), read from
 * the example world by the Habit Engine: today's count, a habit you check
 * off before and after its check-in, an automatic one as it stands, and the
 * last two weeks of the newspaper habit as the Rhythm Calendar marks them.
 */
export function rhythmExample(w: DemoWorld) {
  const ctx = habitCtx(w);
  const built: Habit = {
    id: "demo-h-new",
    name: HABIT_INTENT,
    createdOn: w.today,
    cadence: "daily",
    log: {},
    source: "journal",
    metric: "studyHours",
    target: 6,
    schedule: { kind: "daily" },
    countFrom: w.today,
  };
  const habits = [...w.habits, built];
  const before = todayRhythm(habits, ctx).summary;
  const news = w.habits.find((h) => h.id === "demo-h-news") ?? w.habits[0];
  // The newspaper habit, kept most days, with one rest day a week (Sunday) and a short pause.
  const newsDone: Habit = { ...news, log: { ...news.log, [w.today]: true } };
  const after = todayRhythm(habits.map((h) => (h.id === news.id ? newsDone : h)), ctx).summary;
  const study = todayHabits([built], ctx)[0];
  const streak = habitStreaks(newsDone, ctx);
  const weeks = rhythmWeeks(newsDone, ctx, 2);
  const days: MarkDay[] = weeks.flatMap((wk) => wk.days).map((d) => ({ label: weekdayShort(d.date), mark: d.date === w.today && d.status === "done" ? "kept" : (MARK[d.status] ?? "future") }));
  return {
    before: `${before.done} of ${before.due} done today`,
    after: `${after.done} of ${after.due} done today`,
    news: news.name,
    built: study ? `${HABIT_INTENT} · ${progressText(study)} · Updates from Daily Journal` : `${HABIT_INTENT} · Updates from Daily Journal`,
    builtDone: `${HABIT_INTENT} · Done automatically, once 6 hours are recorded`,
    calendar: calendarSummary(newsDone, rhythmWeeks(newsDone, ctx)),
    streak: `${news.name}: ${streak.current} ${streak.current === 1 ? "day" : "days"} in a row`,
    days,
  };
}

export function habitsOutcomes(_w: DemoWorld, reading?: HabitReading): Connection[] {
  const automatic = reading ? reading.automatic : true;
  return [
    automatic
      ? {
          module: "My Habits",
          icon: "ListChecks",
          kind: "automatic",
          after: "Checked off by the records you already keep",
          detail: "A habit that reads your journal, health, revision or Roadmap completes from those records.",
        }
      : {
          module: "My Habits",
          icon: "ListChecks",
          kind: "manual",
          after: "Waits for your tick on the days it's due",
          detail: "A habit you keep yourself is ticked on My Habits or in Daily Capture. A tick never adds hours.",
        },
    {
      module: "Daily Capture",
      icon: "PenSquare",
      kind: "manual",
      after: "Tick habits you keep yourself as you record your day",
      detail: "Daily Capture lists today's habits. Automatic ones fill in by themselves.",
    },
    {
      module: "Home and Study Coach",
      icon: "Sparkles",
      kind: "automatic",
      after: "Today's habits and streaks",
      detail: "Today's habits show on Home and in the coach's briefing.",
    },
  ];
}

/* ── Roadmap (Project HORIZON) ────────────────────────────────── */

/** Ticking the week's objective in Daily Capture's weekly targets. */
export function weeklyTargetOutcomes(w: DemoWorld): Connection[] {
  const open = weeklyTargets(w.plans, w.today);
  const objective = open[0]?.items.find((i) => i.kind === "objective") ?? open[0]?.items[0];
  const after = objective
    ? applyWeeklyTargets(
        w.plans,
        [{ planId: open[0].plan.id, itemId: objective.id, complete: true, expectedStatus: objective.status, expectedTitle: objective.title, expectedTargetDate: objective.targetDate }],
        w.today,
        true,
      )
    : w.plans;
  const done = after.flatMap((p) => p.items ?? []).find((i) => i.id === objective?.id);
  return [
    {
      module: "Roadmap",
      icon: "Route",
      kind: "explicit",
      before: objective ? `${objective.title} · Not started` : "This week's plan",
      after: done ? `${done.title} · Completed` : "Completed",
      detail: "Ticking a weekly target in Daily Capture completes it in your plan, linked to that day.",
    },
    {
      module: "Performance Review",
      icon: "CalendarCheck",
      kind: "derived",
      after: "This week's completed work is counted",
      detail: "A review of the week gathers the plan's completed work among its figures.",
    },
  ];
}

/* ── Health and sleep ─────────────────────────────────────────── */

/** Life readings: sleep habit, the sleep timeline, the journal's morning line. */
export function lifeOutcomes(_w: DemoWorld): Connection[] {
  return [
    {
      module: "My Health",
      icon: "HeartPulse",
      kind: "automatic",
      after: "The day's readings join your trends",
      detail: "Reports and each metric's page include the day. Blank fields stay unrecorded.",
    },
    {
      module: "My Habits",
      icon: "ListChecks",
      kind: "conditional",
      condition: "when the reading meets the habit's target",
      before: "Sleep seven hours · not yet",
      after: "Sleep seven hours · done from My Health",
      detail: "Habits that count sleep, water, exercise and the rest read these readings.",
    },
    {
      module: "Daily Journal",
      icon: "NotebookPen",
      kind: "automatic",
      after: "Bedtime and wake-up appear on that day's entry",
      detail: "The night's times show on the day's journal entry, if there is one.",
    },
  ];
}

/** A night from two times, as the sleep form works it out (lib/sleep.ts), even across midnight. */
export function nightExample(w: DemoWorld, bedtime = "23:30", wake = "06:45", asleepHours?: number) {
  const minutes = sleepMinutes(w.today, bedtime, wake) ?? 0;
  return {
    minutes,
    inBed: `${formatDuration(minutes)} in bed`,
    asleep: asleepHours !== undefined && asleepHours > 0 ? `${formatDuration(Math.round(asleepHours * 60))} asleep` : undefined,
  };
}

/** A week of water readings with one day left blank: the trend keeps it blank, and the average counts only the days recorded. */
export function waterWeek(w: DemoWorld) {
  const days = Array.from({ length: 7 }, (_, i) => addDays(w.today, i - 6));
  const byDate = new Map(w.lifeLog.map((e) => [e.date, e.waterLiters ?? null] as const));
  const values = days.map((d) => (d === w.today ? 2.5 : byDate.get(d) ?? null));
  const kept = values.filter((v): v is number => v !== null);
  const average = kept.length ? round(kept.reduce((n, v) => n + v, 0) / kept.length, 1) : 0;
  return { days: days.map(weekdayShort), values, average: `${average} L a day, over the ${kept.length} days recorded` };
}

/* ── Revision ─────────────────────────────────────────────────── */

/** Revising a due topic on the Revision page. */
export function revisionOutcomes(w: DemoWorld, recalled = true): Connection[] {
  const item = w.revisions.find((r) => r.id === "rev_topic_demo-t-fr")!;
  const after = applyRevision(item, recalled, fromISODate(w.today));
  const credited = recalled ? creditTopics(w.subjects, [item.topicId!], w.today) : w.subjects;
  return [
    {
      module: "Revision",
      icon: "Repeat",
      kind: "automatic",
      before: `Due today`,
      after: recalled ? `Recalled · next in ${after.intervalDays} days` : `Back tomorrow · next in ${after.intervalDays} day`,
      detail: "Recalled moves it up the 1, 3, 7, 14, 30, 60-day ladder; Didn't stick starts again at 1 day.",
    },
    ...(recalled
      ? [
          {
            module: "Subject Progress",
            icon: "Layers",
            kind: "automatic",
            before: statusConfidence(w.subjects, item.topicId!),
            after: statusConfidence(credited, item.topicId!),
            detail: "A recalled topic gains confidence, and its status can move up.",
          } satisfies Connection,
        ]
      : []),
    {
      module: "My Habits",
      icon: "ListChecks",
      kind: "automatic",
      before: "Revise every day · not yet",
      after: "Revise every day · done",
      detail: "Habits that count revision count the pass, once a day.",
    },
  ];
}

/** The revision schedule for the lesson's topic, both ways, by applyRevision. */
export function revisionLadder(w: DemoWorld) {
  const item = w.revisions.find((r) => r.id === "rev_topic_demo-t-fr")!;
  const now = fromISODate(w.today);
  const yes = applyRevision(item, true, now);
  const no = applyRevision(item, false, now);
  const label = (days: number) => (days === 1 ? "Back tomorrow" : `Next in ${days} days`);
  return {
    topic: item.topic,
    ladder: [...SR_INTERVALS],
    at: item.intervalDays,
    recalled: { days: yes.intervalDays, label: label(yes.intervalDays) },
    forgot: { days: no.intervalDays, label: label(no.intervalDays) },
  };
}

/** A mistake's review ladder (lib/mistakes.ts): each right review pushes the next one out. */
export const MISTAKE_LADDER = [...MISTAKE_INTERVALS];

/* ── Mock Analytics ───────────────────────────────────────────── */

/**
 * A Prelims GS paper of 100 questions, scored by the mock form's own rules
 * (normalizeMockSections, with its negative marking), so a lesson shows the
 * score the form would save.
 */
export function mockScore(attempted: number, correct: number, type: MockType = "Prelims GS") {
  const [s] = normalizeMockSections([{ name: "General Studies", questions: 100, attempted, correct, wrong: 0, score: 0, max: 0 }], type);
  const { mark, neg } = mockMarks(type);
  const wrong = s.wrong;
  return {
    type,
    attempted: s.attempted,
    correct: s.correct,
    wrong,
    score: s.score,
    max: s.max,
    plus: round(s.correct * mark, 2),
    negative: round(wrong * neg, 2),
    accuracy: s.attempted ? Math.round((s.correct / s.attempted) * 100) : 0,
  };
}

/** The worked mock: 82 attempted and 54 right. */
export function mockScoreExample() {
  const m = mockScore(82, 54);
  return { type: m.type, attempted: m.attempted, correct: m.correct, score: m.score, max: m.max, negative: round(m.negative, 1) };
}

/** What a mock's numbers mean, in one sentence. */
export function mockLesson(m: ReturnType<typeof mockScore>): string {
  if (!m.wrong) return "No marks lost to negative marking. Every attempt counted.";
  return `${m.wrong} wrong ${m.wrong === 1 ? "answer" : "answers"} cost ${round(m.negative, 1)} marks. Fewer guesses could lift the score.`;
}

/* ── Home (Project GENESIS) ───────────────────────────────────── */

/**
 * Home, worked out on the example world by Home's own readers and its Next
 * Step Engine (lib/genesis), the same ones the real Home runs: the step it
 * leads with, what Your Today says, the last fourteen days and the moments,
 * before and after the example day is recorded in Daily Capture.
 */
export function homeExample(w: DemoWorld, blocks: readonly Block[] = EXAMPLE_BLOCKS) {
  const target = 6;
  const day = exampleDay(w, blocks);
  const study = studyModel(w.journal, w.mocks, w.revisions, w.today, target);
  const after = studyModel([...w.journal, day], w.mocks, w.revisions, w.today, target);
  const revision = revisionModel(w.revisions, w.today);
  const plan = planModel(w.plans, w.today, w.weekStart);
  const gd = goalData(w);
  const goals = goalsModel(w.goals, gd, w.today);
  const ctx = habitCtx(w);
  const habits = habitsModel(w.habits, todayHabits(w.habits, ctx));
  const stage = homeStage({ study, plan, goals, habits: w.habits, revisions: w.revisions.length });
  const steps = nextSteps({
    today: w.today,
    phase: "afternoon",
    stage,
    study,
    revision,
    plan,
    goals,
    habits,
    life: { tracksSleep: true, sleepRecorded: true },
    review: { lastWeek: null, lived: false, written: false },
    coach: [],
    coachIds: new Set(),
    can: () => true,
    putOff: {},
  });
  const moments = momentsOfProgress({ study, goals, plan, revision }, formatDayShort);
  return { target, study, after, revision, plan, habits, steps, moments, goal: hoursGoalShift(w, blocks) };
}

/** What recording a day in Daily Capture changes, as Home and the modules it reads show it. */
export function homeOutcomes(w: DemoWorld, blocks: readonly Block[] = EXAMPLE_BLOCKS): Connection[] {
  const ex = homeExample(w, blocks);
  return [
    {
      module: "Home",
      icon: "LayoutDashboard",
      kind: "derived",
      before: `Study · ${ex.study.todayHours > 0 ? `${h1(ex.study.todayHours)} of ${h1(ex.target)}` : "nothing recorded yet"}`,
      after: `Study · ${h1(ex.after.todayHours)} of ${h1(ex.target)} recorded`,
      detail: "Your Today reads the journal's entry for today. Nothing is copied into Home.",
    },
    {
      module: "Your Growth",
      icon: "BarChart3",
      kind: "derived",
      before: `${h1(ex.study.total14)} in the last 14 days`,
      after: `${h1(ex.after.total14)} in the last 14 days`,
      detail: "The last fourteen days add today's hours.",
    },
    {
      module: "My Habits",
      icon: "ListChecks",
      kind: "automatic",
      before: "Daily study · not yet",
      after: ex.after.todayHours >= 6 ? "Daily study · done" : `Daily study · ${h1(ex.after.todayHours)} of 6h`,
      detail: "A habit that reads your hours completes from them, with nothing to tick.",
    },
    {
      module: "Short Term Goals",
      icon: "Target",
      kind: "derived",
      before: `Study 40 hours a week · ${ex.goal.before}%`,
      after: `Study 40 hours a week · ${ex.goal.after}%`,
      detail: "Goals that count study hours move from the same entry.",
    },
  ];
}

/* ── Subjects ─────────────────────────────────────────────────── */

/** Adding a topic to the syllabus. */
export function subjectsOutcomes(w: DemoWorld): Connection[] {
  const mastery = subjectMastery(w.subjects.find((s) => s.id === "demo-ancient")!);
  return [
    {
      module: "Subject Progress",
      icon: "Layers",
      kind: "automatic",
      after: `Ancient Indian History · ${mastery}% mastery`,
      detail: "Mastery is the average confidence across a subject's topics, so a new topic lowers it until you study it.",
    },
    {
      module: "Revision",
      icon: "Repeat",
      kind: "manual",
      after: "Send a shaky topic to your queue",
      detail: "“Add to the revision queue” on a topic schedules it. Finishing it in the journal does this too.",
    },
    {
      module: "Study Coach",
      icon: "Sparkles",
      kind: "derived",
      after: "Suggestions read your syllabus",
      detail: "The coach reads where each topic stands when it suggests what to work on next.",
    },
  ];
}

/**
 * A practice subject's mastery, as Subject Progress works it out: a status
 * sets at least its confidence (STATUS_CONF, the store's own rule when a
 * status is picked), and mastery is the subject's average (subjectMastery).
 */
export function practiceMastery(name: string, topic: string, status: Topic["status"]): { mastery: number; confidence: number } {
  const confidence = STATUS_CONF[status];
  const s: Subject = { id: "demo-new", name: name || "New subject", paper: "GS1", topics: [{ id: "demo-new-t", name: topic || "First topic", status, confidence, revisionCount: 0 }] };
  return { mastery: subjectMastery(s), confidence };
}

/** A simple set of connections for a module whose save is mostly self-contained. */
export function simpleOutcomes(
  entries: { module: string; icon: string; kind: Connection["kind"]; after: string; detail: string; before?: string; condition?: string }[],
): Connection[] {
  return entries;
}

function relative(date: string, today: string): string {
  const diff = Math.round((fromISODate(date).getTime() - fromISODate(today).getTime()) / 86_400_000);
  if (diff <= 0) return "today";
  if (diff === 1) return "tomorrow";
  return `in ${diff} days`;
}
