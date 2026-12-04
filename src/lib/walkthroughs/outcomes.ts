import type { Connection } from "./types";
import type { DemoWorld } from "./fixtures";
import { computeGoalProgress, emptyGoal, type GoalData } from "../goals";
import { recognizeIntent } from "../intent/recognize";
import { blankPlan, goalFromPlan, planFromIntent, progressSentence } from "../intent/goal-adapter";
import { describeSchedule, describeTarget, habitContext, habitStreaks, progressText, todayHabits } from "../habit-engine";
import { calendarSummary, rhythmWeeks, todayRhythm } from "../rhythm";
import { creditFinishedTopics, journalRevisionChanges, queueFinishedTopics } from "../journal-effects";
import { mockMarks, normalizeMockSections } from "../mock-analytics";
import { applyRevision } from "../revision";
import { STATUS_LABEL, applyWeeklyTargets, weeklyTargets } from "../roadmap";
import { weeklyGoalItems } from "../weekly-goal-items";
import { creditTopics } from "../topic-credit";
import { subjectMastery } from "../selectors";
import { formatDayShort, fromISODate, round } from "../utils";
import { goalsModel, habitsModel, homeStage, planModel, revisionModel, studyModel } from "../genesis/home-context";
import { nextSteps } from "../genesis/next-step";
import { momentsOfProgress } from "../genesis/moments";
import type { Habit, JournalEntry, MockType, Subject } from "../types";

/* ════════════════════════════════════════════════════════════════
   INTERACTIVE WALKTHROUGHS — the connected ecosystem, worked out
   Every "after" a walkthrough shows for a connected module is computed
   here, by the same domain functions the app runs when a real save
   happens (journal-effects.ts, revision.ts, roadmap.ts, goals.ts,
   topic-credit.ts). So the demonstration can't promise an effect the
   app doesn't actually produce; tests/walkthroughs.test.ts checks each
   number against these functions.

   It all runs on the example world (fixtures.ts), never on the account.
   ════════════════════════════════════════════════════════════════ */

const goalData = (w: DemoWorld): GoalData => ({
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

const topic = (subjects: Subject[], topicId: string) => subjects.flatMap((s) => s.topics).find((t) => t.id === topicId);

const statusConfidence = (subjects: Subject[], topicId: string): string => {
  const t = topic(subjects, topicId);
  if (!t) return "—";
  const label = t.status.charAt(0).toUpperCase() + t.status.slice(1);
  return `${label} · confidence ${t.confidence}`;
};

/**
 * The example day Daily Capture and the Journal demonstrate: History 4h and
 * Polity 2h, and "Fundamental Rights" revised from the queue (Daily Capture
 * shows that pass; the Journal's form doesn't, so its reveal leaves it out).
 */
function exampleDay(w: DemoWorld): JournalEntry {
  return {
    ...w.journal[0],
    id: "demo-j-today",
    date: w.today,
    totalHours: 6,
    blocks: [
      { subjectId: "demo-ancient", hours: 4 },
      { subjectId: "demo-polity", hours: 2 },
    ],
    revisionSessions: [{ revisionItemId: "rev_topic_demo-t-fr", topic: "Fundamental Rights", subjectId: "demo-polity", recalled: true }],
  };
}

/**
 * The 40-hour weekly goal before and after the example day's hours, both by
 * computeGoalProgress, so the connected-ecosystem reveal and Daily Capture's
 * closing recap can only quote the same figures.
 */
export function hoursGoalShift(w: DemoWorld): { before: number; after: number } {
  const goal = w.goals.find((g) => g.id === "demo-g-hours")!;
  const withToday: DemoWorld = { ...w, journal: [...w.journal, exampleDay(w)] };
  return {
    before: computeGoalProgress(goal, goalData(w), w.today).pct ?? 0,
    after: computeGoalProgress(goal, goalData(withToday), w.today).pct ?? 0,
  };
}

/**
 * What Daily Capture's / the Journal's study entry changes elsewhere, worked
 * out on the example world: finishing "The Mauryan Empire" (a new topic),
 * the day's hours, and — when the form shows one — revising "Fundamental
 * Rights" from the queue.
 */
export function studyOutcomes(w: DemoWorld, { revisionPass = true }: { revisionPass?: boolean } = {}): Connection[] {
  const freshTopicId = "demo-t-maurya";
  const fresh = [{ id: "demo-tc-x", name: "The Mauryan Empire", subjectId: "demo-ancient", topicId: freshTopicId }];

  // Subject Progress: the finished topic becomes at least Learning.
  const credited = creditFinishedTopics(w.subjects, fresh, w.today).subjects;
  const subjectAfter = statusConfidence(credited, freshTopicId);

  // Revision: the finished topic is queued for tomorrow (schedule-revision on).
  const queued = queueFinishedTopics(w.revisions, credited, fresh, w.today, w.today);
  const newItem = queued.revisions.find((r) => r.topicId === freshTopicId);

  // Revision pass: revising the due "Fundamental Rights" from the queue.
  const passed = journalRevisionChanges(exampleDay(w), w.revisions, credited);
  const frAfter = passed.revisions.find((r) => r.id === "rev_topic_demo-t-fr");

  // Habits: the study habit counts the day's hours; the revision habit counts the pass.
  // Goals: hours this week move toward the 40-hour goal.
  const goal = hoursGoalShift(w);

  return [
    {
      module: "Subject Progress",
      icon: "Layers",
      kind: "automatic",
      before: statusConfidence(w.subjects, freshTopicId),
      after: subjectAfter,
      detail: "A finished syllabus topic is marked at least Learning, with its confidence raised.",
    },
    {
      module: "Revision",
      icon: "Repeat",
      kind: "conditional",
      condition: "when “Put this topic on the revision queue” is ticked",
      before: "Not queued",
      after: newItem ? `Due ${relative(newItem.nextDue, w.today)}` : "Queued",
      detail: "A newly finished topic joins the revision queue, first due the day after.",
    },
    ...(revisionPass
      ? [
          {
            module: "Revision",
            icon: "Repeat",
            kind: "automatic",
            before: "Due today · Fundamental Rights",
            after: frAfter ? `Recalled · next in ${frAfter.intervalDays} days` : "Recalled",
            detail: "Revising a due topic from the queue advances its schedule and credits the subject.",
          } satisfies Connection,
        ]
      : []),
    {
      module: "My Habits",
      icon: "ListChecks",
      kind: "automatic",
      before: "Daily study · not yet",
      after: "Daily study · done from your journal",
      detail: "Habits that count study hours, topics or revision check themselves off from the entry.",
    },
    {
      module: "Short Term Goals",
      icon: "Target",
      kind: "derived",
      before: `Study 40 hours a week · ${goal.before}%`,
      after: `Study 40 hours a week · ${goal.after}%`,
      detail: "A goal measured by study hours recounts itself from the journal. Nothing is copied.",
    },
  ];
}

/** The sentence the walkthrough types into the goal form. */
export const GOAL_INTENT = "Study 40 hours this week";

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
 * The worked mock: one Prelims GS paper of 100 questions, 82 attempted and 54
 * right, scored by the mock form's own rules (normalizeMockSections, with its
 * negative marking), so the walkthrough shows the score the form would save.
 */
export function mockScoreExample(): { type: MockType; attempted: number; correct: number; score: number; max: number; negative: number } {
  const type: MockType = "Prelims GS";
  const [s] = normalizeMockSections(
    [{ name: "General Studies", questions: 100, attempted: 82, correct: 54, wrong: 0, score: 0, max: 0 }],
    type,
  );
  return { type, attempted: s.attempted, correct: s.correct, score: s.score, max: s.max, negative: round(s.wrong * mockMarks(type).neg, 1) };
}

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
      detail: "Ticking a weekly target marks the original plan item completed, linked to this day.",
    },
    {
      module: "Performance Review",
      icon: "CalendarCheck",
      kind: "derived",
      after: "This week's completed work is counted",
      detail: "A review of the period gathers the plan's completed items among its figures.",
    },
  ];
}

/** Life readings: sleep habit, the sleep timeline, the journal's morning line. */
export function lifeOutcomes(_w: DemoWorld): Connection[] {
  return [
    {
      module: "My Health",
      icon: "HeartPulse",
      kind: "automatic",
      after: "The night and the day's readings join the trends",
      detail: "Reports, the sleep timeline and each metric page include the day. Blank fields stay unrecorded.",
    },
    {
      module: "My Habits",
      icon: "ListChecks",
      kind: "conditional",
      condition: "when the reading meets the habit's target",
      before: "Sleep seven hours · not yet",
      after: "Sleep seven hours · done from My Health",
      detail: "Habits that count sleep, bedtime, exercise, water and the rest read these readings.",
    },
    {
      module: "Daily Journal",
      icon: "NotebookPen",
      kind: "automatic",
      after: "Bedtime and wake-up appear on the day's entry",
      detail: "The morning check-in's times are mirrored onto that day's journal entry, if one exists.",
    },
  ];
}

/** Revising a due topic on the Revision page. */
export function revisionOutcomes(w: DemoWorld): Connection[] {
  const item = w.revisions.find((r) => r.id === "rev_topic_demo-t-fr")!;
  const after = applyRevision(item, true, fromISODate(w.today));
  const credited = creditTopics(w.subjects, [item.topicId!], w.today);
  return [
    {
      module: "Revision",
      icon: "Repeat",
      kind: "automatic",
      before: `R${item.repetitions} · due today`,
      after: `Recalled · next in ${after.intervalDays} days (R${after.repetitions})`,
      detail: "Recalled steps the interval up the 1, 3, 7, 14, 30, 60-day ladder; Forgot starts again at 1 day.",
    },
    {
      module: "Subject Progress",
      icon: "Layers",
      kind: "automatic",
      before: statusConfidence(w.subjects, item.topicId!),
      after: statusConfidence(credited, item.topicId!),
      detail: "A recalled syllabus topic gains confidence and can ratchet its status upward.",
    },
    {
      module: "My Habits",
      icon: "ListChecks",
      kind: "automatic",
      before: "Revise every day · not yet",
      after: "Revise every day · done",
      detail: "Habits that count revision count the pass, once a day, whether marked here or in the journal.",
    },
  ];
}

/**
 * Project ASCEND: the example goal's figures after Finish, a goal you track
 * yourself moving with two updates to its target, and the target shared from
 * the example week's Roadmap plan. Each is the Goals Engine's own reading
 * (computeGoalProgress) or the Roadmap's own row (weeklyGoalItems) on the
 * example world, so the walkthrough shows what the page would.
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
export function goalsOutcomes(w: DemoWorld): Connection[] {
  const p = computeGoalProgress(intentGoal(w).goal, goalData(w), w.today);
  return [
    {
      module: "Short Term Goals",
      icon: "Target",
      kind: "derived",
      after: `${p.current ?? 0} of ${p.target} hours · ${p.pct ?? 0}%`,
      detail: "A goal that updates automatically reads your records; one you update yourself waits for your updates.",
    },
    {
      module: "Home",
      icon: "LayoutDashboard",
      kind: "automatic",
      after: "The goal's progress and whether it's on track",
      detail: "Home shows the goal's progress and pace once it's active.",
    },
    {
      module: "Daily Capture",
      icon: "PenSquare",
      kind: "manual",
      after: "Update your progress or tick a step each day",
      detail: "The Goals tab in Daily Capture is where you update a goal you track yourself, or tick off a step.",
    },
    {
      module: "Roadmap",
      icon: "Route",
      kind: "explicit",
      after: "Link the goal from a plan to see them together",
      detail: "A linked plan shows the goal beside it. The goal's own progress is unchanged.",
    },
  ];
}

/** Creating a habit: automatic vs manual, where it shows. */
/** The sentence the walkthrough types into the habit form. */
export const HABIT_INTENT = "Study for 6 hours every day";

/**
 * The habit the real form would save for `HABIT_INTENT`, read on the example
 * world by the Habit Engine: what its preview would say today.
 */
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
  const ctx = habitContext({ journal: w.journal, lifeLog: w.lifeLog, revisions: w.revisions, plans: w.plans, subjects: w.subjects, profile: { weekStart: w.weekStart } }, w.today);
  const item = todayHabits([h], ctx)[0];
  return `${describeTarget(h)} · ${describeSchedule(h)} · Today: ${item ? progressText(item) : "not due"}`;
}

/**
 * What the My Habits walkthrough shows after Finish (Project RHYTHM), read
 * from the example world by the Habit Engine: today's count, a habit you
 * check off before and after its check-in, an automatic one as it stands,
 * and the last five weeks of the newspaper habit on the Rhythm Calendar.
 */
export function rhythmExample(w: DemoWorld) {
  const ctx = habitContext({ journal: w.journal, lifeLog: w.lifeLog, revisions: w.revisions, plans: w.plans, subjects: w.subjects, profile: { weekStart: w.weekStart } }, w.today);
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
  const newsDone: Habit = { ...news, log: { ...news.log, [w.today]: true } };
  const after = todayRhythm(habits.map((h) => (h.id === news.id ? newsDone : h)), ctx).summary;
  const study = todayHabits([built], ctx)[0];
  const streak = habitStreaks(newsDone, ctx);
  return {
    before: `${before.done} of ${before.due} done today`,
    after: `${after.done} of ${after.due} done today`,
    news: news.name,
    built: study ? `${HABIT_INTENT} · ${progressText(study)} · Updates from Daily Journal` : `${HABIT_INTENT} · Updates from Daily Journal`,
    builtDone: `${HABIT_INTENT} · Done automatically, once 6 hours are recorded`,
    calendar: calendarSummary(newsDone, rhythmWeeks(newsDone, ctx)),
    streak: `${news.name}: ${streak.current} ${streak.current === 1 ? "day" : "days"} in a row`,
  };
}

export function habitsOutcomes(_w: DemoWorld): Connection[] {
  return [
    {
      module: "My Habits",
      icon: "ListChecks",
      kind: "automatic",
      after: "Checked off by the hours you record",
      detail: "A habit that updates from your journal, My Health, Revision or Roadmap completes from those records.",
    },
    {
      module: "Daily Capture",
      icon: "PenSquare",
      kind: "manual",
      after: "Habits you check off yourself wait for a tick",
      detail: "A habit you check off is ticked on My Habits or in Daily Capture when it's due. A tick never adds hours to your journal.",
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

/**
 * Home, worked out on the example world by Home's own readers and its Next
 * Step Engine (lib/genesis), the same ones the real Home runs: the step it
 * leads with, what Your Today says, the last fourteen days and the moments,
 * before and after the example day is recorded in Daily Capture.
 */
export function homeExample(w: DemoWorld) {
  const target = 6;
  const day = exampleDay(w);
  const study = studyModel(w.journal, w.mocks, w.revisions, w.today, target);
  const after = studyModel([...w.journal, day], w.mocks, w.revisions, w.today, target);
  const revision = revisionModel(w.revisions, w.today);
  const plan = planModel(w.plans, w.today, w.weekStart);
  const gd = goalData(w);
  const goals = goalsModel(w.goals, gd, w.today);
  const ctx = habitContext({ journal: w.journal, lifeLog: w.lifeLog, revisions: w.revisions, plans: w.plans, subjects: w.subjects, profile: { weekStart: w.weekStart } }, w.today);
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
  return { target, study, after, revision, plan, habits, steps, moments, goal: hoursGoalShift(w) };
}

/** What recording the example day in Daily Capture changes, as Home and the modules it reads show it. */
export function homeOutcomes(w: DemoWorld): Connection[] {
  const ex = homeExample(w);
  const h = (n: number) => `${round(n, 1)}h`;
  return [
    {
      module: "Home",
      icon: "LayoutDashboard",
      kind: "derived",
      before: `Study · ${ex.study.todayHours > 0 ? `${h(ex.study.todayHours)} of ${h(ex.target)}` : "nothing recorded yet"}`,
      after: `Study · ${h(ex.after.todayHours)} of ${h(ex.target)} recorded`,
      detail: "Your Today reads the journal's own entry for today; nothing is copied into Home.",
    },
    {
      module: "Your Growth",
      icon: "BarChart3",
      kind: "derived",
      before: `${h(ex.study.total14)} in the last 14 days`,
      after: `${h(ex.after.total14)}, today's lantern lit`,
      detail: "The last fourteen days add today's hours, and today's mark on the road lights up.",
    },
    {
      module: "My Habits",
      icon: "ListChecks",
      kind: "automatic",
      before: "Daily study · not yet",
      after: "Daily study · done",
      detail: "A habit that reads your hours completes from them, with nothing to tick.",
    },
    {
      module: "Short Term Goals",
      icon: "Target",
      kind: "automatic",
      before: `Study 40 hours a week · ${ex.goal.before}%`,
      after: `${ex.goal.after}%`,
      detail: "Goals that count study hours move from the same entry.",
    },
  ];
}

/** Adding a topic to the syllabus. */
export function subjectsOutcomes(w: DemoWorld): Connection[] {
  const mastery = subjectMastery(w.subjects.find((s) => s.id === "demo-ancient")!);
  return [
    {
      module: "Subject Progress",
      icon: "Layers",
      kind: "automatic",
      after: `Ancient Indian History · ${mastery}% mastery`,
      detail: "Mastery is the mean confidence across a subject's topics, so a new topic lowers it until studied.",
    },
    {
      module: "Revision",
      icon: "Repeat",
      kind: "manual",
      after: "Send a shaky topic to the queue",
      detail: "Use “Add to the revision queue” on a topic to have it scheduled; studying it in the journal does this too.",
    },
    {
      module: "Study Coach",
      icon: "Sparkles",
      kind: "derived",
      after: "Syllabus figures and suggestions update",
      detail: "The coach reads the syllabus status when it suggests what to work on next.",
    },
  ];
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
