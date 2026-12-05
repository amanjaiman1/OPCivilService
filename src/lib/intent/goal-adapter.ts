import type { Goal, GoalCategory, GoalHorizon, GoalMilestone, GoalPriority, ISODate } from "../types";
import { NO_RECORD, goalWindow, healthLabel, validateGoal, type GoalProgress } from "../goals";
import { formatDate, round, uid } from "../utils";
import { goalCapability, goalTypeOf, goalUpdatesText, type GoalCapability, type GoalTypeId } from "./capabilities";
import { PERIOD_LABEL } from "./labels";
import type { IntentResult, PeriodChoice } from "./types";

/* ════════════════════════════════════════════════════════════════
   PROJECT INTENT — goals
   The goal form works on a `GoalPlan`: the handful of things a student
   decides (what, how much, by when), in the form's own terms. This file
   turns a plan into the `Goal` record the Goals Engine has always read,
   and a saved goal back into a plan, without ever reinterpreting what was
   saved: a goal opened for editing keeps its metric, its window, its
   readings, its milestones and its links unless the student changes them.
   ════════════════════════════════════════════════════════════════ */

export interface GoalPlan {
  type: GoalTypeId;
  title: string;
  /** As typed, so a half-typed number can be shown back. */
  target: string;
  /** A personal goal's unit: "lectures". */
  unit: string;
  /** A personal goal's progress so far. */
  current: string;
  /** `keep` leaves an edited goal's saved horizon exactly as it was. */
  period: PeriodChoice | "keep" | null;
  /** The goal's deadline. The period fills it in; the student can change it. */
  deadline: ISODate | "";
  subjectId: string;
  category: GoalCategory;
  priority: GoalPriority;
  steps: GoalMilestone[];
  /** What done looks like, for a goal with no number. */
  description: string;
}

export type PlanField = keyof GoalPlan;

/** The choices of the time period control, in the order shown. */
export const PERIOD_OPTIONS: { id: PeriodChoice; label: string; group: "once" | "repeat" | "open" }[] = [
  { id: "today", label: "Today", group: "once" },
  { id: "thisWeek", label: "This week", group: "once" },
  { id: "thisMonth", label: "This month", group: "once" },
  { id: "thisQuarter", label: "This quarter", group: "once" },
  { id: "byDate", label: "By a date", group: "once" },
  { id: "everyDay", label: "Every day", group: "repeat" },
  { id: "everyWeek", label: "Every week", group: "repeat" },
  { id: "everyMonth", label: "Every month", group: "repeat" },
  { id: "everyQuarter", label: "Every quarter", group: "repeat" },
  { id: "none", label: "No end date", group: "open" },
];

const HORIZON: Record<Exclude<PeriodChoice, "byDate" | "none">, GoalHorizon> = {
  today: "Daily",
  thisWeek: "Weekly",
  thisMonth: "Monthly",
  thisQuarter: "Quarterly",
  everyDay: "Daily",
  everyWeek: "Weekly",
  everyMonth: "Monthly",
  everyQuarter: "Quarterly",
};
const REPEATING: Record<Exclude<GoalHorizon, "Long-term">, PeriodChoice> = { Daily: "everyDay", Weekly: "everyWeek", Monthly: "everyMonth", Quarterly: "everyQuarter" };
const ONCE: Record<Exclude<GoalHorizon, "Long-term">, PeriodChoice> = { Daily: "today", Weekly: "thisWeek", Monthly: "thisMonth", Quarterly: "thisQuarter" };

/** The last day of the current period for a horizon, exactly as the Goals Engine counts it (weeks run Monday to Sunday). */
export function periodEnd(horizon: GoalHorizon, today: ISODate): ISODate {
  return goalWindow({ id: "period", title: "", horizon, status: "Active", createdOn: today }, today).end;
}

/** The first and last day a period choice covers today, for "Mon 30 Nov – Sun 6 Dec". */
export function periodSpan(choice: PeriodChoice, today: ISODate): { start: ISODate; end: ISODate } | null {
  if (choice === "byDate" || choice === "none") return null;
  const w = goalWindow({ id: "period", title: "", horizon: HORIZON[choice], status: "Active", createdOn: today }, today);
  return { start: w.start, end: w.end };
}

/**
 * The horizon and deadline a period saves. A one-time period ("this week")
 * is the matching horizon with its last day as the deadline, so the goal
 * is answerable by then and doesn't quietly start again next week. A
 * repeating period is the horizon with no deadline, as before.
 */
export function periodFields(choice: PeriodChoice, today: ISODate, date?: ISODate | ""): { horizon: GoalHorizon; deadline?: ISODate } {
  if (choice === "byDate") return { horizon: "Long-term", ...(date ? { deadline: date } : {}) };
  if (choice === "none") return { horizon: "Long-term" };
  const horizon = HORIZON[choice];
  if (choice === "today" || choice === "thisWeek" || choice === "thisMonth" || choice === "thisQuarter") return { horizon, deadline: periodEnd(horizon, today) };
  return { horizon };
}

/**
 * The period choice a saved goal's horizon and deadline match, or `keep`
 * when none matches exactly: an older goal with a weekly horizon and a
 * deadline in March is shown as it is, not squeezed into a choice that
 * would change it.
 */
export function periodOf(goal: Pick<Goal, "horizon" | "deadline" | "createdOn">, today: ISODate): PeriodChoice | "keep" {
  if (goal.horizon === "Long-term") return goal.deadline ? "byDate" : "none";
  if (!(goal.horizon in REPEATING)) return "keep";
  const h = goal.horizon as Exclude<GoalHorizon, "Long-term">;
  if (!goal.deadline) return REPEATING[h];
  // Set for the period it was made in, and that period is still the current one.
  if (goal.deadline === periodEnd(h, goal.createdOn) && goal.deadline === periodEnd(h, today)) return ONCE[h];
  return "keep";
}

/** The saved period in words, for the `keep` choice: "Weekly, due 6 Dec 2026". */
export function keptPeriodLabel(goal: Pick<Goal, "horizon" | "deadline">): string {
  const base = goal.horizon === "Long-term" ? "Until the deadline" : `${goal.horizon} window`;
  return goal.deadline ? `${base}, due ${formatDate(goal.deadline)}` : base;
}

/** The period's words in a sentence: "this week", "every month", "by 10 Jan 2027". */
export function periodPhrase(choice: PeriodChoice | "keep" | null, deadline?: ISODate | ""): string {
  if (!choice || choice === "keep") return "";
  if (choice === "byDate") return deadline ? `by ${formatDate(deadline)}` : "";
  if (choice === "none") return "";
  return PERIOD_LABEL[choice].toLowerCase();
}

export function blankPlan(): GoalPlan {
  return {
    type: "studyHours",
    title: "",
    target: "",
    unit: "",
    current: "0",
    period: null,
    deadline: "",
    subjectId: "",
    category: "Study",
    priority: "Medium",
    steps: [],
    description: "",
  };
}

/** The plan for an existing goal, exactly as it was saved. */
export function planFromGoal(goal: Goal, today: ISODate): GoalPlan {
  const type = goalTypeOf(goal);
  return {
    type,
    title: goal.title,
    target: type === "done" || type === "milestones" ? "" : goal.target != null ? String(goal.target) : "",
    unit: goal.unit ?? "",
    current: String(goal.current ?? 0),
    period: periodOf(goal, today),
    deadline: goal.deadline ?? "",
    subjectId: goal.linkedSubjectId ?? "",
    category: goal.category ?? goalCapability(type).category,
    priority: goal.priority ?? "Medium",
    steps: (goal.milestones ?? []).map((m) => ({ ...m })),
    description: goal.metricLabel ?? "",
  };
}

/**
 * The goal a plan saves, on top of `base` (the goal being edited, or a new
 * empty one). Everything the plan doesn't decide is carried over untouched:
 * id, status, created day, readings, notes, journal links, files.
 */
export function goalFromPlan(plan: GoalPlan, base: Goal, today: ISODate): Goal {
  const cap = goalCapability(plan.type);
  const steps = plan.steps.map((m) => ({ ...m, title: m.title.trim() })).filter((m) => m.title);
  const goal: Goal = { ...base, title: plan.title.trim(), metric: cap.metric, category: plan.category, priority: plan.priority };

  if (plan.period === "keep") goal.horizon = base.horizon;
  else if (plan.period) goal.horizon = periodFields(plan.period, today, plan.deadline).horizon;
  // No period: measured from the day it was set, like any long-term goal.
  else goal.horizon = "Long-term";
  if (plan.deadline) goal.deadline = plan.deadline;
  else delete goal.deadline;

  if (cap.tracking === "steps") goal.target = steps.length;
  else if (cap.tracking === "done") {
    // An older goal saved with a target of 0 keeps it: it reads the same.
    if (base.target === 0 && goalTypeOf(base) === "done") goal.target = 0;
    else delete goal.target;
  }
  else {
    const t = Number(plan.target);
    goal.target = plan.target.trim() !== "" && Number.isFinite(t) ? t : 0;
  }

  if (cap.tracking === "self") {
    goal.unit = plan.unit.trim() || undefined;
    const c = Number(plan.current);
    goal.current = plan.current.trim() !== "" && Number.isFinite(c) ? Math.max(0, c) : 0;
  } else if (base.metric === cap.metric && base.unit) {
    goal.unit = base.unit;
  } else {
    delete goal.unit;
  }
  if (!goal.unit) delete goal.unit;

  if (cap.needsSubject || cap.tracking === "steps") {
    if (plan.subjectId) goal.linkedSubjectId = plan.subjectId;
    else if (cap.needsSubject) delete goal.linkedSubjectId;
  }

  if (steps.length) goal.milestones = steps;
  else delete goal.milestones;
  const description = plan.description.trim();
  if (description) goal.metricLabel = description;
  else delete goal.metricLabel;
  return goal;
}

export type PlanErrors = Partial<Record<"title" | "target" | "subject" | "period" | "deadline" | "steps" | "current", string>>;

/** What has to be fixed before the plan can be saved, by field. */
export function validatePlan(plan: GoalPlan, base: Goal, today: ISODate, isNew: boolean): PlanErrors {
  const cap = goalCapability(plan.type);
  const goal = goalFromPlan(plan, base, today);
  const engine = validateGoal(goal, today, isNew);
  const errors: PlanErrors = {};
  if (engine.title) errors.title = engine.title;
  if (engine.subject) errors.subject = engine.subject;
  if (engine.deadline) errors.deadline = engine.deadline;
  if (engine.milestones || (cap.tracking === "steps" && !goal.milestones?.length)) errors.steps = "Add at least one step.";
  if (cap.tracking === "auto" || cap.tracking === "self") {
    const t = Number(plan.target);
    if (plan.target.trim() === "" || !Number.isFinite(t)) errors.target = "Enter the number you're aiming for.";
    else if (t <= 0) errors.target = "Enter a number above zero.";
    else if (engine.target) errors.target = engine.target;
  }
  if (cap.tracking === "self") {
    const c = Number(plan.current);
    if (plan.current.trim() !== "" && (!Number.isFinite(c) || c < 0)) errors.current = "Enter zero or more.";
  }
  if (!plan.period && cap.usesPeriod && cap.tracking === "auto") errors.period = "Choose a time period.";
  if (plan.period === "byDate" && !plan.deadline) errors.deadline = "Choose the date.";
  return errors;
}

/**
 * The plan an intention suggests, on top of the current plan. A field the
 * student has set by hand (`explicit`) is never overwritten: typing more
 * of the sentence refines the suggestion without undoing their choices.
 */
export function planFromIntent(r: IntentResult, prev: GoalPlan, explicit: ReadonlySet<PlanField>, today: ISODate): GoalPlan {
  const next = { ...prev };
  const keep = (f: PlanField) => explicit.has(f);
  if (!keep("title")) next.title = r.title;
  if (r.goal && !keep("type")) {
    const type: GoalTypeId = r.goal.tracking === "done" ? "done" : r.goal.metric;
    next.type = type;
    if (!keep("category")) next.category = (r.category as GoalCategory | undefined) ?? goalCapability(type).category;
  }
  if (!keep("target")) next.target = r.quantity ? String(r.quantity.value) : "";
  if (!keep("unit")) next.unit = r.goal?.unit ?? "";
  if (!keep("subjectId")) next.subjectId = r.subjectId ?? "";
  if (!keep("period")) next.period = r.period ?? null;
  if (!keep("deadline")) next.deadline = r.deadline ?? (r.period ? periodFields(r.period, today).deadline ?? "" : "");
  if (r.goal?.tracking === "steps" && !keep("steps") && next.steps.length === 0) next.steps = [{ id: uid("gm"), title: "" }];
  return next;
}

/**
 * When the period changes, the deadline follows it, unless the student
 * chose a deadline themselves.
 */
export function withPeriod(plan: GoalPlan, period: PeriodChoice, today: ISODate, deadlineIsExplicit: boolean): GoalPlan {
  if (deadlineIsExplicit) return { ...plan, period };
  const f = periodFields(period, today, plan.deadline);
  return { ...plan, period, deadline: period === "byDate" ? plan.deadline : f.deadline ?? "" };
}

/** A goal's name from its settings, for a template the student hasn't renamed. */
export function suggestedTitle(plan: GoalPlan, subjectName?: string): string {
  const cap = goalCapability(plan.type);
  const n = Number(plan.target);
  const amount = Number.isFinite(n) && n > 0 ? n : null;
  const unit = amount === 1 ? cap.unit.one : cap.unit.many;
  const when = periodPhrase(plan.period, plan.deadline);
  const tail = when ? ` ${when}` : "";
  switch (plan.type) {
    case "studyHours":
      return amount ? `Study ${amount} ${unit}${tail}` : `Study more${tail}`;
    case "subjectHours":
      return amount ? `Study ${amount} ${unit} of ${subjectName ?? "a subject"}${tail}` : `Study ${subjectName ?? "a subject"}${tail}`;
    case "topicsCompleted":
      return amount ? `Finish ${amount} ${unit}${tail}` : `Finish topics${tail}`;
    case "revisionPasses":
      return amount ? `Revise ${amount} ${unit}${tail}` : `Revise regularly${tail}`;
    case "mocksTaken":
      return amount ? `Attempt ${amount} ${unit}${tail}` : `Take mock tests${tail}`;
    case "mockAverage":
      return amount ? `Average ${amount}% in mocks${tail}` : `Improve my mock scores${tail}`;
    case "booksCompleted":
      return amount ? `Finish ${amount} ${unit}${tail}` : `Finish books${tail}`;
    case "studyDays":
      return amount ? `Study on ${amount} ${unit}${tail}` : `Study regularly${tail}`;
    case "studyStreak":
      return amount ? `Keep a ${amount}-day study streak` : "Keep a study streak";
    case "deepWorkHours":
      return amount ? `Do ${amount} ${unit} of deep work${tail}` : `Do more deep work${tail}`;
    case "subjectMastery":
      return amount ? `Raise ${subjectName ?? "a subject"} confidence to ${amount}%` : `Raise ${subjectName ?? "a subject"} confidence`;
    case "currentAffairsLogged":
      return amount ? `Log ${amount} current affairs ${unit}${tail}` : `Keep up with current affairs${tail}`;
    case "reflectionsWritten":
      return amount ? `Write ${amount} diary ${unit}${tail}` : `Write in my diary${tail}`;
    case "mistakesMastered":
      return amount ? `Master ${amount} ${unit}` : "Master my mistakes";
    case "revisionPassesTotal":
      return amount ? `Do ${amount} revision ${unit}${tail}` : `Revise regularly${tail}`;
    case "subjectTopicsCompleted":
      return amount ? `Finish ${amount} ${subjectName ?? "subject"} ${unit}${tail}` : `Finish ${subjectName ?? "subject"} topics${tail}`;
    case "subjectRevisions":
      return amount ? `Revise ${amount} ${subjectName ?? "subject"} ${unit}${tail}` : `Revise ${subjectName ?? "a subject"}${tail}`;
    case "roadmapActivities":
      return amount ? `Finish ${amount} planned ${unit}${tail}` : `Finish my planned activities${tail}`;
    case "runKm":
      return amount ? `Run ${amount} km${tail}` : `Run more${tail}`;
    case "walkKm":
      return amount ? `Walk ${amount} km${tail}` : `Walk more${tail}`;
    case "exerciseMinutes":
      return amount ? `Exercise ${amount} ${unit}${tail}` : `Exercise more${tail}`;
    case "meditationMinutes":
      return amount ? `Meditate ${amount} ${unit}${tail}` : `Meditate regularly${tail}`;
    case "sleepHours":
      return amount ? `Sleep ${amount} ${unit} a night${tail}` : `Sleep well${tail}`;
    case "waterLiters":
      return amount ? `Drink ${amount} ${unit} of water a day${tail}` : `Drink enough water${tail}`;
    case "screenTimeHours":
      return amount ? `Keep screen time under ${amount} ${unit} a day${tail}` : `Cut down screen time${tail}`;
    case "milestones":
      return subjectName ? `Complete ${subjectName}` : "Complete it step by step";
    default:
      return plan.title;
  }
}

/** How a goal's progress moves, in one heading and one sentence, with where to record it. */
export interface GoalExplanation {
  tracking: GoalCapability["tracking"];
  heading: string;
  text: string;
  action: { label: string; href: string } | null;
  limitation?: string;
}

export function explainGoal(goal: Pick<Goal, "metric" | "target" | "linkedSubjectId">, subjectName?: string): GoalExplanation {
  const cap = goalCapability(goalTypeOf(goal));
  const heading =
    cap.tracking === "auto"
      ? "Updates automatically"
      : cap.tracking === "self"
        ? "You update your progress"
        : cap.tracking === "steps"
          ? "Tick off each step"
          : "Mark it complete when it's done";
  return { tracking: cap.tracking, heading, text: goalUpdatesText(cap, subjectName), action: cap.record, limitation: cap.limitation };
}

/** Whether changing a goal's type changes what its number means, and so needs a yes first. */
export function changesMeasurement(before: Goal, plan: GoalPlan): boolean {
  const was = goalTypeOf(before);
  if (was !== plan.type) return true;
  if (goalCapability(plan.type).needsSubject && (before.linkedSubjectId ?? "") !== plan.subjectId) return true;
  return false;
}

/**
 * "24 of 40 hours so far this week (60%)": a goal as it reads today, in the
 * words the goal form, the walkthrough and the cards share. Null for a goal
 * with no number, which has nothing to report but done or not.
 */
export function progressSentence(p: GoalProgress, plan: Pick<GoalPlan, "type" | "period" | "steps">, unit: string): string | null {
  const cap = goalCapability(plan.type);
  if (cap.tracking === "done") return null;
  if (cap.tracking === "steps") {
    const n = plan.steps.filter((s) => s.title.trim()).length;
    const done = plan.steps.filter((s) => s.title.trim() && s.doneOn).length;
    return n ? `${done} of ${n} ${n === 1 ? "step" : "steps"} completed.` : "Add the steps to complete.";
  }
  if (cap.tracking === "self") {
    if (!p.target) return "Set a target to see your progress.";
    return `Starts at ${round(p.current ?? 0, 1)} of ${round(p.target, 1)}${unit ? ` ${unit}` : ""}.`;
  }
  if (cap.usesPeriod && !plan.period) return "Choose a time period to see your progress.";
  if (p.problem) return p.problem === NO_RECORD ? "Nothing recorded yet. It updates as you record." : p.problem;
  const when = cap.usesPeriod ? ` so far ${p.window.label}` : "";
  const now = round(p.current ?? 0, 1);
  if (cap.percent) return `${now}%${when}${p.target != null ? `, aiming for ${p.target}%` : ""}.`;
  return `${now}${p.target != null ? ` of ${round(p.target, 1)}` : ""}${unit ? ` ${unit}` : ""}${when}${p.pct != null ? ` (${p.pct}%)` : ""}.`;
}

/** A saved goal's time period in a few words, for cards: "This week", "Every week", "Until 10 Jan 2027". */
export function periodLabelOf(goal: Pick<Goal, "horizon" | "deadline" | "createdOn">, today: ISODate): string {
  const choice = periodOf(goal, today);
  if (choice === "byDate") return `Until ${formatDate(goal.deadline!)}`;
  if (choice === "keep") return goal.deadline ? `${goal.horizon}, until ${formatDate(goal.deadline)}` : goal.horizon;
  return PERIOD_LABEL[choice];
}

/**
 * The goal's state in the words used on every screen. A goal with no number
 * is "Not done yet" rather than "No target set", and a measured goal with
 * nothing recorded says so, instead of asking to be set up.
 */
export function goalStatusLabel(p: GoalProgress): string {
  if (p.goal.status === "Completed") return "Completed";
  if (p.goal.status === "Paused") return "Paused";
  if (p.goal.status === "Missed") return "Missed";
  if (p.overdue && p.health !== "achieved") return "Overdue";
  if (p.problem === NO_RECORD) return "No record yet";
  if (goalTypeOf(p.goal) === "done") return "Not done yet";
  if (p.pct === 0 && p.health !== "unmeasurable" && p.target != null) return "Not started";
  return healthLabel(p.health);
}

/** Where a goal's progress comes from, in a few words: "Updates from Daily Journal". */
export function goalSourceText(p: GoalProgress): string {
  const cap = goalCapability(goalTypeOf(p.goal));
  if (cap.tracking === "auto") return `Updates from ${cap.module}`;
  if (cap.tracking === "self") return "You update it";
  if (cap.tracking === "steps") return "Steps you tick off";
  return "You mark it complete";
}
