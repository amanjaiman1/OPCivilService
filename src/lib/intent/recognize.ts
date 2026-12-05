import type { GoalMetric, HabitMetric, HabitSchedule, TimeFormat } from "../types";
import { formatDate } from "../utils";
import { categoryForGoal } from "../goals";
import { formatClock } from "../sleep";
import { habitRecordFor, isNegated, recognizeActivity } from "./activities";
import { goalCapability, habitCapability } from "./capabilities";
import { matchSubject, type SubjectMatch } from "./subjects";
import {
  PERIOD_LABEL,
  normalizeIntent,
  quantityLabel,
  readBareHour,
  readClock,
  readDeadline,
  readPeriod,
  readQuantities,
  readRange,
  readSchedule,
  readWeeklyTotal,
  saysTotal,
  scheduleLabel,
  type DeadlineRead,
} from "./text";
import type {
  ActivityId,
  Clarification,
  IntentAnswer,
  IntentContext,
  IntentResult,
  PeriodChoice,
  Quantity,
  Understood,
} from "./types";

/* ════════════════════════════════════════════════════════════════
   PROJECT INTENT — recognising an intention
   `recognizeIntent("Study 40 hours this week", ctx)` reads the words
   into a suggestion: the activity, the amount, the time period, the
   subject, and the existing goal or habit configuration that tracks it.

   It is conservative on purpose. Two activities in one sentence, two
   subjects, a range of targets, a mock "performance" that could mean two
   things: each becomes one short question, never a silent guess. Anything
   no record can prove (reading the newspaper) is offered as something the
   student checks off, never connected to a record that would only look
   related. The student's own choices in the form always win over these
   suggestions; this only proposes.
   ════════════════════════════════════════════════════════════════ */

/** The longest title or habit name the forms accept. */
const TITLE_MAX = { goal: 120, habit: 60 } as const;

/** The intention as a title: trimmed, first letter capitalised, held to the form's limit. */
export function tidyTitle(text: string, max = 120): string {
  const t = text.replace(/\s+/g, " ").trim().replace(/[.!]+$/, "");
  const capped = t.length > max ? t.slice(0, max).replace(/\s+\S*$/, "") : t;
  return capped ? capped[0].toUpperCase() + capped.slice(1) : "";
}

/** Activities the Daily Journal, Revision or Mock Tests record that can name one subject. */
const SUBJECT_ACTIVITIES = new Set<ActivityId>(["study", "topics", "revision", "mastery", "syllabus", "mocks", "custom"]);

/** Habits whose natural rhythm isn't every day, so "how often?" is asked rather than assumed. */
const ASK_HOW_OFTEN = new Set<ActivityId>(["exercise", "walk", "run", "meditation", "topics", "revision", "plannedActivities"]);

/** Routines My Health or the Roadmap records, which habits keep day by day. */
const ROUTINES = new Set<ActivityId>(["sleep", "bedtime", "wake", "exercise", "walk", "run", "meditation", "water", "screen", "plannedActivities"]);

/**
 * PROJECT NEXUS: the routines a goal can measure too, over a period, from
 * the same records the habits read. A bedtime or a wake-up time is a time
 * of day, which only a habit keeps.
 */
const ROUTINE_GOAL: Partial<Record<ActivityId, GoalMetric>> = {
  run: "runKm",
  walk: "walkKm",
  exercise: "exerciseMinutes",
  meditation: "meditationMinutes",
  water: "waterLiters",
  sleep: "sleepHours",
  screen: "screenTimeHours",
  plannedActivities: "roadmapActivities",
};

/** Periods a measured routine goal is read over without asking: a stretch of time, not every single day. */
const GOAL_PERIODS = new Set<PeriodChoice>(["today", "thisWeek", "thisMonth", "thisQuarter", "everyWeek", "everyMonth", "everyQuarter", "byDate"]);

const ONE_TIME: PeriodChoice[] = ["today", "thisWeek", "thisMonth", "thisQuarter"];

/**
 * A suggested target for a recognised goal with no number, for one week.
 * Scaled to the period (a day is a fifth of a study week, a month four
 * weeks); readings of right now (a streak, an average) are not scaled.
 */
const WEEKLY_DEFAULT: Partial<Record<GoalMetric, number>> = {
  studyHours: 30,
  subjectHours: 10,
  studyDays: 5,
  deepWorkHours: 15,
  topicsCompleted: 10,
  revisionPasses: 15,
  mocksTaken: 1,
  booksCompleted: 0.5,
  currentAffairsLogged: 15,
  reflectionsWritten: 5,
  revisionPassesTotal: 25,
  subjectTopicsCompleted: 4,
  subjectRevisions: 5,
  roadmapActivities: 5,
  runKm: 15,
  walkKm: 20,
  exerciseMinutes: 150,
  meditationMinutes: 70,
};
const FIXED_DEFAULT: Partial<Record<GoalMetric, number>> = {
  studyStreak: 30,
  mockAverage: 60,
  mistakesMastered: 50,
  subjectMastery: 75,
  // Averages a day or a night: the same whatever the period.
  sleepHours: 7,
  waterLiters: 2.5,
  screenTimeHours: 2,
};

export function defaultGoalTarget(metric: GoalMetric, period: PeriodChoice | undefined): number | null {
  if (FIXED_DEFAULT[metric] != null) return FIXED_DEFAULT[metric]!;
  const weekly = WEEKLY_DEFAULT[metric];
  if (weekly == null) return null;
  const scale = period === "today" || period === "everyDay" ? 0.2 : period === "thisMonth" || period === "everyMonth" ? 4 : period === "thisQuarter" || period === "everyQuarter" ? 12 : 1;
  return Math.max(1, Math.round(weekly * scale));
}

function splitCompound(n: string): string[] {
  const parts = n
    .split(/\s(?:and then|and also|as well as|and|plus|then|also)\s|\s*[,;+]\s*/)
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length < 2) return [];
  const acts = parts.map((p) => ({ p, a: recognizeActivity(p) })).filter((x) => x.a !== "custom" && x.a !== "oneOff");
  return new Set(acts.map((x) => x.a)).size >= 2 ? acts.map((x) => x.p) : [];
}

function capitalise(s: string): string {
  return s ? s[0].toUpperCase() + s.slice(1) : s;
}

/** Hours, whether written as hours or minutes ("90 min" is 1.5 hours). */
function asHours(q: Quantity | undefined): number | null {
  if (!q) return null;
  if (q.kind === "hours") return q.value;
  if (q.kind === "minutes") return Math.round((q.value / 60) * 100) / 100;
  return null;
}

function asMinutes(q: Quantity | undefined): number | null {
  if (!q) return null;
  if (q.kind === "minutes") return q.value;
  if (q.kind === "hours") return Math.round(q.value * 60);
  return null;
}

/** "6 hours and 30 minutes" is one amount of time. */
function combineTime(qs: Quantity[]): Quantity[] {
  const h = qs.filter((q) => q.kind === "hours");
  const m = qs.filter((q) => q.kind === "minutes");
  if (h.length === 1 && m.length === 1 && m[0].value < 60) {
    const value = Math.round((h[0].value + m[0].value / 60) * 100) / 100;
    return [{ value, kind: "hours", text: `${h[0].text} ${m[0].text}` }, ...qs.filter((q) => q !== h[0] && q !== m[0])];
  }
  return qs;
}

function subjectClarify(match: SubjectMatch, ctx: IntentContext, allLabel: string): Clarification {
  const list = match.kind === "many" ? match.candidates : ctx.subjects;
  const options = list.slice(0, 8).map((s) => ({ id: `subject:${s.id}`, label: s.name, answer: { subjectId: s.id } as IntentAnswer }));
  options.push({ id: "subject:all", label: allLabel, answer: { subjectId: null } });
  return {
    id: "subject",
    question:
      match.kind === "unknown" ? `“${capitalise(match.text)}” isn't one of your subjects. Which subject is this for?` : "Which subject is this for?",
    options,
  };
}

/**
 * Read an intention. Pure and fast: a bounded string and a few regular
 * expressions, so it can run on every keystroke.
 */
export function recognizeIntent(raw: string, ctx: IntentContext & { timeFormat?: TimeFormat }): IntentResult {
  const text = raw.trim();
  const entity = ctx.entity;
  const answer: IntentAnswer = ctx.answer ?? {};
  const result: IntentResult = {
    text,
    entity,
    state: "custom",
    activity: "custom",
    understood: [],
    title: tidyTitle(text, TITLE_MAX[entity]),
    missing: [],
    defaults: [],
  };
  const n = normalizeIntent(text);
  if (!n) return result;

  // Two things at once are asked about, never saved as two records.
  const parts = answer.activity ? [] : splitCompound(n);
  if (parts.length >= 2) {
    return {
      ...result,
      state: "clarify",
      clarify: {
        id: "compound",
        question: `This sounds like ${parts.length} separate ${entity === "goal" ? "goals" : "habits"}. Create them one at a time:`,
        options: parts.map((p, i) => ({ id: `part:${i}`, label: capitalise(p), answer: { text: capitalise(p) } })),
      },
    };
  }

  // Read the words most likely to be mistaken first, and blank each out.
  let rest = n;
  const clockRead = readClock(rest);
  const clock = clockRead.clock;
  rest = clockRead.rest;
  let deadline: DeadlineRead | null = null;
  let period: { choice: PeriodChoice; text: string } | null = null;
  let schedule: HabitSchedule | null = null;
  if (entity === "goal") {
    const d = readDeadline(rest, ctx.today);
    deadline = d.deadline;
    rest = d.rest;
    const p = readPeriod(rest);
    if (p) {
      period = { choice: p.choice, text: p.text };
      rest = p.rest;
    }
  } else {
    const s = readSchedule(rest);
    if (s.read) {
      schedule = s.read.schedule;
      rest = s.rest;
    }
    const p = readPeriod(rest);
    if (p && ONE_TIME.includes(p.choice)) {
      period = { choice: p.choice, text: p.text };
      rest = p.rest;
    }
    const d = readDeadline(rest, ctx.today);
    if (d.deadline) {
      deadline = d.deadline;
      rest = d.rest;
    }
  }
  const range = readRange(rest);
  const read = readQuantities(rest);
  rest = read.rest;
  const quantities = combineTime(read.quantities);
  const weekPhrase = entity === "habit" && !schedule && quantities.length > 0 && (Boolean(readWeeklyTotal(rest)) || saysTotal(n));
  // A number with nothing after it ("Finish 130 in 40 days") still says how many.
  const bareMatch = quantities.length ? null : rest.match(/(?:^|\s)(\d+(?:\.\d+)?)(?=\s|$)/);
  const bare = bareMatch ? Number(bareMatch[1]) : null;

  let activity: ActivityId = answer.activity ?? recognizeActivity(n);
  const negated = isNegated(n);
  const subjectMatch = SUBJECT_ACTIVITIES.has(activity) ? matchSubject(n, ctx.subjects) : null;
  if (activity === "custom" && subjectMatch && quantities.some((q) => q.kind === "hours" || q.kind === "minutes")) activity = "study";
  if (
    (activity === "custom" || activity === "study") &&
    quantities.every((q) => q.kind === "percent") &&
    /\b(?:complete|finish|cover|wrap up|done with)\b/.test(n) &&
    ((subjectMatch && subjectMatch.kind !== "unknown") || /\bsyllabus\b/.test(n))
  ) {
    activity = "syllabus";
  }
  if (activity === "custom" && !quantities.length && bare === null && /\b(?:register|enrol|enroll|join|buy|submit|apply|book|fill|pay|download|print)\b/.test(n)) {
    activity = "oneOff";
  }
  result.activity = activity;

  let subjectId: string | undefined;
  if (answer.subjectId !== undefined) subjectId = answer.subjectId ?? undefined;
  else if (subjectMatch?.kind === "one") subjectId = subjectMatch.subject.id;
  const subjectName = subjectId ? ctx.subjects.find((s) => s.id === subjectId)?.name : undefined;
  const subjectOpen = answer.subjectId === undefined && subjectMatch !== null && subjectMatch.kind !== "one";

  const understood: Understood[] = [];
  const say = (u: Understood) => {
    if (!understood.some((x) => x.key === u.key)) understood.push(u);
  };
  const ask = (c: Clarification) => {
    if (!result.clarify) {
      result.clarify = c;
      result.state = "clarify";
    }
  };
  if (range && answer.target === undefined) {
    ask({
      id: "range",
      question: "Which target would you like to aim for?",
      options: [range.low, range.high].map((v) => ({ id: `target:${v}`, label: String(v), answer: { target: v } })),
    });
  }

  if (entity === "goal") readGoal();
  else readHabit();
  result.understood = understood;
  return result;

  /* ── goals ─────────────────────────────────────────────────── */
  function readGoal() {
    const counted = quantities.find((q) => q.kind === "count");
    const time = asHours(quantities.find((q) => q.kind === "hours" || q.kind === "minutes"));
    const pct = quantities.find((q) => q.kind === "percent");
    const choice = period?.choice ?? (deadline && !deadline.past ? "byDate" : undefined);

    const auto = (metric: GoalMetric, target: number | null) => {
      const cap = goalCapability(metric);
      result.goal = { metric, tracking: cap.tracking };
      say({ key: "activity", label: metric === "subjectHours" ? "Study hours" : cap.name });
      const value = answer.target ?? target;
      if (value != null && Number.isFinite(value)) {
        result.quantity = { value, kind: cap.percent ? "percent" : "count", noun: cap.percent ? undefined : value === 1 ? cap.unit.one : cap.unit.many, text: String(value) };
        say({ key: "amount", label: cap.percent ? `${value}%` : `${value} ${value === 1 ? cap.unit.one : cap.unit.many}` });
      } else {
        const fallback = defaultGoalTarget(metric, choice);
        if (fallback != null) {
          result.quantity = { value: fallback, kind: cap.percent ? "percent" : "count", noun: cap.percent ? undefined : cap.unit.many, text: "" };
          result.defaults.push("target");
        }
      }
      if (cap.usesPeriod && !choice) result.missing.push("period");
      if (result.state !== "clarify") result.state = "recognized";
    };
    const personal = (unit?: string, value?: number | null) => {
      const numeric = value !== undefined && value !== null;
      result.goal = { metric: "manual", tracking: numeric ? "self" : "done", ...(unit ? { unit } : {}) };
      if (numeric) {
        result.quantity = { value: value!, kind: "count", noun: unit, text: String(value) };
        say({ key: "amount", label: unit ? quantityLabel({ value: value!, kind: "count", noun: unit }) : String(value) });
      }
      if (result.state !== "clarify") result.state = "custom";
    };
    const firstAmount = (): [string | undefined, number | null] => {
      const q = quantities[0];
      if (!q) return [undefined, bare];
      if (q.kind === "count") return [q.noun, q.value];
      if (q.kind === "percent") return ["%", q.value];
      return [quantityLabel(q).replace(/^[\d.]+\s*/, ""), q.value];
    };
    /** A routine My Health (or the Roadmap) records, measured over the goal's period. */
    const routine = (metric: GoalMetric) => {
      const km = quantities.find((q) => q.kind === "km")?.value ?? null;
      const litres = quantities.find((q) => q.kind === "litres")?.value ?? null;
      const minutes = asMinutes(quantities.find((q) => q.kind === "hours" || q.kind === "minutes"));
      switch (metric) {
        case "runKm":
        case "walkKm":
          // Time on its own isn't a distance: running by the clock is exercise time, as My Health keeps it.
          if (km == null && minutes != null) {
            auto("exerciseMinutes", minutes);
            result.note = "My Health records runs and walks in kilometres, so time spent is counted as exercise.";
            return;
          }
          auto(metric, km ?? bare);
          return;
        case "exerciseMinutes":
        case "meditationMinutes":
          auto(metric, minutes ?? bare);
          return;
        case "waterLiters":
          auto(metric, litres ?? bare);
          return;
        case "sleepHours":
        case "screenTimeHours":
          auto(metric, time ?? bare);
          return;
        default:
          auto(metric, counted?.value ?? bare);
      }
    };

    // A screen-time limit is a reduction by nature ("cut down to 2 hours"): that is what its goal measures.
    const routineGoal = ROUTINE_GOAL[activity];
    const measurable = routineGoal && (!negated || activity === "screen");
    if (answer.personal) {
      const [unit, value] = firstAmount();
      personal(unit, value);
    } else if (ROUTINES.has(activity) && measurable && (answer.keep || (choice && GOAL_PERIODS.has(choice)))) {
      routine(routineGoal);
    } else if (ROUTINES.has(activity)) {
      say({ key: "activity", label: habitCapability(habitRecordFor(activity)?.metric).name });
      ask({
        id: "habit-or-goal",
        question: measurable
          ? "Do you want to do this every day, or reach it over a period?"
          : "This is tracked automatically as a habit. How would you like to track it?",
        options: [
          { id: "habit", label: "Make it a habit", hint: "Checked from My Health or your Roadmap", answer: { href: `/habits?new=1&intent=${encodeURIComponent(text)}` } },
          ...(measurable
            ? [{ id: "measured", label: "Make it a goal that updates itself", hint: `Read from ${goalCapability(routineGoal).module}`, answer: { keep: true } as IntentAnswer }]
            : []),
          { id: "goal", label: "Keep it as a goal I update myself", answer: { personal: true } },
        ],
      });
      const [unit, value] = firstAmount();
      result.goal = { metric: "manual", tracking: value != null ? "self" : "done", ...(unit ? { unit } : {}) };
    } else if (negated) {
      personal();
      result.note = "Your records show what you did, not what you avoided, so you'll mark this complete yourself.";
    } else {
      if (period?.choice === "everyDay" && !quantities.length && !answer.keep && activity !== "custom" && activity !== "oneOff") {
        ask({
          id: "habit-or-goal",
          question: "Doing this every day works best as a habit. How would you like to track it?",
          options: [
            { id: "habit", label: "Make it a habit", hint: "Checked each day it's due", answer: { href: `/habits?new=1&intent=${encodeURIComponent(text)}` } },
            { id: "goal", label: "Keep it as a daily goal", answer: { keep: true } },
          ],
        });
      }
      switch (activity) {
        case "study": {
          if (subjectOpen && subjectMatch) ask(subjectClarify(subjectMatch, ctx, "All my study hours"));
          const streak = /\bstreak\b|\bin a row\b|\bconsecutive\b|\bstraight\b/.test(n);
          const days = counted && /^days?$/.test(counted.noun ?? "") ? counted.value : null;
          if (streak) auto("studyStreak", days ?? counted?.value ?? bare);
          else if (days != null) auto("studyDays", days);
          else if (subjectId) auto("subjectHours", time);
          else {
            if (quantities.length && time == null) result.note = "Study goals are counted in hours.";
            auto("studyHours", time);
          }
          break;
        }
        case "deepWork":
          auto("deepWorkHours", time);
          break;
        case "topics":
        case "revision":
        case "mocks": {
          const metric: GoalMetric = activity === "topics" ? "topicsCompleted" : activity === "revision" ? "revisionPasses" : "mocksTaken";
          const improve = activity === "mocks" && !counted && /\b(?:improve|better|performance|increase|raise|boost|perform)\b/.test(n);
          if (improve && !answer.activity) {
            ask({
              id: "mock-aim",
              question: "What would you like to improve?",
              options: [
                { id: "more", label: "Attempt more mock tests", answer: { activity: "mocks" } },
                { id: "score", label: "Improve my average mock score", answer: { activity: "mockScore" } },
                { id: "else", label: "Something else", answer: { personal: true } },
              ],
            });
            say({ key: "activity", label: "Mock tests" });
            break;
          }
          if (subjectId || subjectOpen) {
            const name = subjectName ?? (subjectMatch ? capitalise(subjectMatch.text) : "this subject");
            ask({
              id: "subject-scope",
              question: `${goalCapability(metric).name} are counted across all your subjects. How should this goal be tracked?`,
              options: [
                { id: "all", label: "Count all subjects automatically", answer: { subjectId: null, activity } },
                { id: "self", label: `Track ${name} myself`, answer: { personal: true } },
              ],
            });
          }
          auto(metric, counted?.value ?? bare);
          break;
        }
        case "mockScore":
          if (pct) auto("mockAverage", pct.value);
          else {
            auto("mockAverage", null);
            if (counted || bare !== null) result.note = "Mock goals use your average percentage, since tests have different total marks. Enter the percentage you're aiming for.";
          }
          break;
        case "books":
          auto("booksCompleted", counted?.value ?? (/\b(?:a|one) (?:book|novel)\b/.test(n) ? 1 : null));
          break;
        case "pages": {
          const value = counted?.value ?? bare;
          personal("pages", value ?? 100);
          if (value == null) result.defaults.push("target");
          result.state = "unsupported";
          result.note = "DoOrDie doesn't record pages read, so you'll update this one yourself.";
          break;
        }
        case "currentAffairs":
          auto("currentAffairsLogged", counted?.value ?? bare);
          break;
        case "diary":
          auto("reflectionsWritten", counted?.value ?? bare);
          result.note = "Only the number of entries is counted. What you write is never read.";
          break;
        case "mistakes":
          auto("mistakesMastered", counted?.value ?? bare);
          result.note = "This counts every mistake you've mastered, including ones mastered before today.";
          break;
        case "mastery":
          if (subjectOpen && subjectMatch) ask(subjectClarify(subjectMatch, ctx, "Not a subject"));
          else if (!subjectId) {
            const c = subjectClarify({ kind: "unknown", text: "" }, ctx, "Not a subject");
            ask({ ...c, question: "Which subject's confidence would you like to raise?" });
          } else if (!pct && answer.target === undefined) {
            ask({
              id: "mastery-kind",
              question: "How would you like to measure this?",
              options: [
                { id: "confidence", label: `Raise my confidence in ${subjectName} to a target`, answer: { activity: "mastery", target: 80 } },
                { id: "steps", label: "Finish it step by step", answer: { activity: "syllabus" } },
                { id: "done", label: "Mark it complete when it's done", answer: { personal: true } },
              ],
            });
          }
          if (subjectId) auto("subjectMastery", pct?.value ?? null);
          break;
        case "syllabus":
          // Saved as something to mark complete, with steps offered: nothing has to be listed before it can be saved.
          result.goal = { metric: "manual", tracking: "done" };
          result.offerSteps = true;
          say({ key: "activity", label: "Something to complete" });
          if (result.state !== "clarify") result.state = "recognized";
          if (pct) result.note = "Finishing a subject is tracked as steps you tick off, not as a confidence percentage.";
          break;
        case "answerWriting":
          personal(counted?.noun, counted?.value ?? null);
          break;
        case "newspaper":
          personal();
          result.state = "unsupported";
          result.note = "DoOrDie can't see whether you read the newspaper, so you'll mark this complete yourself.";
          break;
        case "oneOff":
          personal();
          break;
        default: {
          const [unit, value] = firstAmount();
          personal(unit, value);
          if (value != null && !unit) result.missing.push("unit");
        }
      }
    }

    const metric = result.goal?.metric;
    if (subjectId && (metric === "subjectHours" || metric === "subjectMastery" || metric === "milestones" || result.offerSteps)) {
      result.subjectId = subjectId;
      if (subjectName) say({ key: "subject", label: subjectName });
    }
    // "This week, by Friday" keeps the calendar week and ends it on Friday,
    // the way the Goals Engine lets a deadline close a period early.
    if (period) {
      result.period = period.choice;
      say({ key: "period", label: PERIOD_LABEL[period.choice] });
    }
    if (deadline) {
      if (deadline.past) {
        result.note = "That date has already passed. Choose a date from today on.";
        if (!period && !result.missing.includes("period")) result.missing.push("period");
      } else {
        if (!period) result.period = "byDate";
        result.deadline = deadline.date;
        say({ key: "deadline", label: `By ${formatDate(deadline.date)}` });
      }
    }
    // A streak, a lifetime count or a checklist isn't measured over a period.
    if (result.goal) {
      const type = result.goal.tracking === "done" ? "done" : result.goal.metric;
      if (!goalCapability(type).usesPeriod || result.goal.tracking !== "auto") result.missing = result.missing.filter((m) => m !== "period" || Boolean(deadline?.past));
      // PROJECT NEXUS: one category rule for the Goal Studio and Echo. A run you update yourself is still Health.
      result.category = categoryForGoal(result.goal.metric, text);
    }
  }

  /* ── habits ────────────────────────────────────────────────── */
  function readHabit() {
    const record = answer.personal || negated ? null : habitRecordFor(activity);
    const time = quantities.find((q) => q.kind === "hours" || q.kind === "minutes");
    const counted = quantities.find((q) => q.kind === "count");
    const set = (metric: HabitMetric) => {
      const cap = habitCapability(metric);
      result.habit = { source: cap.source, metric };
      say({ key: "activity", label: metric === "subjectHours" ? "Study" : cap.name });
      if (result.state !== "clarify") result.state = "recognized";
    };
    const amount = (value: number | null, kind: Quantity["kind"], fallback: number) => {
      const cap = habitCapability(result.habit?.metric);
      const v = answer.target ?? value;
      const noun = kind === "count" ? (v === 1 ? cap.unit.one : cap.unit.many) : undefined;
      if (v != null) {
        result.quantity = { value: v, kind, noun, text: String(v) };
        say({ key: "amount", label: quantityLabel({ value: v, kind, noun }) });
      } else {
        result.quantity = { value: fallback, kind, noun: kind === "count" ? cap.unit.many : undefined, text: "" };
        result.defaults.push("target");
      }
    };

    if (!record) {
      result.habit = { source: "manual", metric: "check" };
      result.state = negated || activity === "custom" || activity === "answerWriting" || activity === "oneOff" || answer.personal ? "custom" : "unsupported";
      if (negated) result.note = "Your records show what you did, not what you avoided, so you'll check this off yourself.";
      else if (activity === "newspaper") result.note = "Logging current affairs doesn't show the paper was read, so this is a simple check-off.";
      else if (activity === "mocks" || activity === "mockScore" || activity === "books") result.note = "Habits can't count this, so you'll check it off. A goal can count it for you.";
      else if (activity === "deepWork") result.note = "Habits can't read deep-work hours, so you'll check this off yourself.";
      if (activity !== "custom") say({ key: "activity", label: "Check it off" });
    } else {
      switch (activity) {
        case "study":
          if (subjectOpen && subjectMatch) ask(subjectClarify(subjectMatch, ctx, "All my study hours"));
          set(subjectId ? "subjectHours" : "studyHours");
          amount(asHours(time), "hours", subjectId ? 1 : ctx.dailyHourTarget && ctx.dailyHourTarget > 0 ? Math.min(16, ctx.dailyHourTarget) : 6);
          if (quantities.length && !time) result.note = "Study habits are counted in hours.";
          break;
        case "sleep":
          set("sleepHours");
          amount(asHours(time), "hours", 7);
          if (/\b(?:at most|no more than|less than|under|below|max(?:imum)?)\b/.test(n)) result.note = "Sleep habits check for at least this much sleep.";
          break;
        case "bedtime":
        case "wake": {
          set(activity === "bedtime" ? "bedtimeBy" : "wakeBy");
          let hhmm = clock?.hhmm ?? null;
          if (!hhmm) {
            const bareHour = readBareHour(n);
            if (bareHour) {
              const h = bareHour.hour;
              // Mornings for waking; nights for going to bed (1 to 4 is after midnight).
              const hour = activity === "wake" ? (h === 12 ? 12 : h % 12) : h === 12 || h === 24 ? 0 : h <= 4 ? h : h < 12 ? h + 12 : h;
              hhmm = `${String(hour).padStart(2, "0")}:00`;
              result.defaults.push("time");
            }
          }
          if (!hhmm) {
            hhmm = activity === "wake" ? (/\bearly\b/.test(n) ? "06:00" : "06:30") : /\bearly\b/.test(n) ? "22:30" : "23:00";
            result.defaults.push("time");
          } else say({ key: "time", label: formatClock(hhmm, ctx.timeFormat ?? "12h") });
          result.time = hhmm;
          break;
        }
        case "exercise":
        case "meditation":
          set(activity === "exercise" ? "exerciseMinutes" : "meditationMinutes");
          amount(asMinutes(time), "minutes", activity === "exercise" ? 30 : 10);
          break;
        case "walk":
        case "run": {
          const km = quantities.find((q) => q.kind === "km");
          if ((time || /\bsteps\b/.test(n)) && !km && !answer.activity) {
            ask({
              id: "distance",
              question: `DoOrDie records ${activity === "walk" ? "walks" : "runs"} by distance. How would you like to track it?`,
              options: [
                { id: "km", label: `Track kilometres ${activity === "walk" ? "walked" : "run"}`, answer: { activity } },
                { id: "self", label: "I'll check it off myself", answer: { personal: true } },
              ],
            });
          }
          set(activity === "walk" ? "walkKm" : "runKm");
          amount(km?.value ?? null, "km", activity === "walk" ? 3 : 5);
          break;
        }
        case "water": {
          const l = quantities.find((q) => q.kind === "litres");
          set("waterLiters");
          amount(l?.value ?? null, "litres", 2.5);
          if (quantities.length && !l) result.note = "Water is recorded in litres.";
          break;
        }
        case "screen":
          set("screenTimeUnder");
          amount(asMinutes(time), "minutes", 120);
          break;
        case "revision":
          if (time) {
            set("revisionMinutes");
            amount(asMinutes(time), "minutes", 30);
          } else {
            set("revisionPasses");
            amount(counted?.value ?? null, "count", 1);
          }
          break;
        case "topics":
          set("topicsCompleted");
          amount(counted?.value ?? null, "count", 1);
          break;
        case "plannedActivities":
          set("roadmapActivities");
          amount(counted?.value ?? null, "count", weekPhrase ? 5 : 1);
          break;
        default:
          break;
      }
      const metric = result.habit?.metric;
      const filters = metric === "subjectHours" || metric === "topicsCompleted" || metric === "revisionPasses" || metric === "roadmapActivities";
      if (subjectId && filters) {
        result.subjectId = subjectId;
        if (subjectName) say({ key: "subject", label: subjectName });
      } else if ((subjectId || subjectOpen) && metric && metric !== "studyHours" && metric !== "subjectHours") {
        ask({
          id: "subject-scope",
          question: `${habitCapability(metric).name} is counted across all your subjects. How should this habit be tracked?`,
          options: [
            { id: "all", label: "Count all subjects automatically", answer: { subjectId: null, activity } },
            { id: "self", label: "I'll check it off myself", answer: { personal: true } },
          ],
        });
      }
    }

    // When it's due.
    const cap = habitCapability(result.habit?.metric);
    const automatic = result.habit?.source !== "manual";
    const oneTime = period?.choice;
    if (oneTime && !answer.repeat) {
      const word = oneTime === "today" ? "day" : oneTime === "thisWeek" ? "week" : oneTime === "thisMonth" ? "month" : "quarter";
      // `from` returns the student to My Habits after the goal is created (Project ASCEND).
      const goalHref = `/goals?new=1&intent=${encodeURIComponent(text)}&from=habits`;
      ask(
        word === "day" || word === "week"
          ? {
              id: "habit-or-goal",
              question: "Is this something to repeat, or a one-time target?",
              options: [
                { id: "repeat", label: `Every ${word}${word === "week" && cap.weeklyTotal && automatic ? ", as a weekly total" : ""}`, answer: { repeat: true } },
                { id: "once", label: `Just ${PERIOD_LABEL[oneTime].toLowerCase()}, as a goal`, hint: "A goal tracks a one-time target", answer: { href: goalHref } },
              ],
            }
          : {
              id: "habit-or-goal",
              question: `Habits repeat every day or every week. A target for ${PERIOD_LABEL[oneTime].toLowerCase()} works best as a goal.`,
              options: [
                { id: "once", label: "Create it as a goal", answer: { href: goalHref } },
                { id: "repeat", label: "Make it a weekly habit instead", answer: { repeat: true } },
              ],
            },
      );
    }
    const weekly = weekPhrase || answer.weeklyTotal || (answer.repeat && oneTime !== undefined && oneTime !== "today");
    if (weekly && cap.weeklyTotal && automatic && result.quantity) {
      result.schedule = { kind: "weeklyTotal" };
      say({ key: "schedule", label: "A total each week" });
    } else if (schedule) {
      result.schedule = schedule;
      say({ key: "schedule", label: scheduleLabel(schedule) });
    } else if (answer.repeat && oneTime === "today") {
      result.schedule = { kind: "daily" };
      say({ key: "schedule", label: "Every day" });
    } else if (ASK_HOW_OFTEN.has(activity) && automatic) {
      result.missing.push("schedule");
    } else {
      result.schedule = { kind: "daily" };
      result.defaults.push("schedule");
    }
    if (deadline) result.note = result.note ?? "Habits keep going until you pause them, so the end date isn't used.";
  }
}

/**
 * Read an intention with every clarification already answered for it: each
 * answer is applied only while its question is the one being asked, so a
 * stale answer never leaks into a sentence it wasn't given for.
 */
export function resolveIntent(
  text: string,
  answers: Record<string, IntentAnswer>,
  ctx: IntentContext & { timeFormat?: TimeFormat },
): IntentResult {
  let merged: IntentAnswer = {};
  let r = recognizeIntent(text, ctx);
  for (let i = 0; i < 4 && r.clarify && answers[r.clarify.id]; i++) {
    merged = { ...merged, ...answers[r.clarify.id] };
    r = recognizeIntent(text, { ...ctx, answer: merged });
  }
  return r;
}
