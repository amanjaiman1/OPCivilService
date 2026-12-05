import type { EchoStudyRow, Goal, GoalHorizon, ISODate, PlanItemStatus } from "../types";
import type { GoalProgress } from "../goals";
import { addDays } from "../roadmap";
import { fromISODate } from "../utils";
import { allocate, placedIds, type Allocation, type DayPlan, type Unplaced } from "./allocate";
import { availabilityKey, type Availability } from "./availability";
import { dayCovering, EPSILON, planDays, workload, type EligibleDay, type ExcludedDay, type FixedWork, type PlanWindow, type UnitEstimate, type Workload } from "./capacity";
import { hashText } from "./fingerprint";
import { formatAmount, formatMinutes, formatPace, isPlannable, quantityOf, type QuantitySpec } from "./quantity";
import { dayKey, goalProgress, memo, subjectById } from "./selectors";
import type { ContextSnapshot, EchoAction, EvidenceRef } from "./types";
import { collectTasks, datedElsewhere, revisionEstimate, weekPlanFor, type Estimates, type PlanTask } from "./work";

/* ════════════════════════════════════════════════════════════════
   ECHO CONTINUITY · HORIZON — the Adaptive Planner
   "Plan my preparation today", "Make a plan for the rest of this week",
   "I have three hours today", "Help me finish my remaining Polity
   topics", "Can I still complete my weekly study goal?", "I have an
   important revision tomorrow", "Adjust my remaining plan", and the
   comeback's recovery plan: one function, from the shared context,
   the shared capacity engine and the shared allocation.

   For each request: the period it means; the goal and the commitments
   that matter; the time the student gave; what is missing (time,
   estimates, a unit) and is asked for rather than assumed; a plan that
   fits; and, when the target doesn't fit, alternatives that are each
   different and each honest. Nothing is saved here. A plan becomes
   ordinary Echo changes (`changes`), reviewed and confirmed by the
   student, through the actions Echo already has. Fixed commitments
   are never moved unless that move is itself one of the changes the
   student approves; targets and deadlines change only by an
   alternative of their own, approved on its own.
   ════════════════════════════════════════════════════════════════ */

export type PlanPurpose = "today" | "week" | "goal" | "subject" | "revisionDay" | "adjust" | "recovery";

/** What the student asked to plan. */
export interface PlanAsk {
  purpose: PlanPurpose;
  goalId?: string;
  subjectId?: string;
  /** The day a "revisionDay" plan is for. */
  date?: ISODate;
}

export interface PlanInputs {
  availability: Availability;
  estimates: Estimates;
}

/** A change saving the plan makes, through Echo's existing actions. */
export type PlanChange =
  | { kind: "createWeekPlan"; at: ISODate; start: ISODate; end: ISODate; label: string }
  | { kind: "addActivity"; planId: string; title: string; subjectId?: string; date: ISODate; taskId: string; label: string }
  | { kind: "dateActivity"; planId: string; itemId: string; title: string; status: PlanItemStatus; date: ISODate; from: ISODate | null; taskId: string; label: string }
  | { kind: "moveRevision"; itemId: string; topic: string; date: ISODate; from: ISODate; taskId: string; label: string }
  | { kind: "changeGoal"; goalId: string; title: string; field: "target" | "deadline"; from: number | ISODate | null; to: number | ISODate; label: string }
  /** ECHO CONTINUITY · ONE ECHO: a subject's study rows on a day set exactly (a correction or an undo of Echo's own study), from the rows as they are. */
  | { kind: "studyRows"; date: ISODate; subjectId: string; subjectName: string; rows: EchoStudyRow[]; expected: EchoStudyRow[]; taskId: string; label: string };

/** Something Echo needs from the student before it can plan, or plan fully. */
export type PlanNeed =
  | { kind: "availability"; scope: "today" | "days"; dates: ISODate[] }
  | { kind: "estimate"; for: "revision" | "topic" | "item"; count: number; itemIds: string[] }
  | { kind: "units"; goalId: string; reason: string };

export type AlternativeId = "keep" | "workload" | "target" | "deadline" | "none";

export interface PlanAlternative {
  id: AlternativeId;
  label: string;
  summary: string;
  detail: string[];
  changes: PlanChange[];
  /** A change to a goal itself: reviewed and approved on its own, never with the schedule. */
  separate: boolean;
  /** The goal as this alternative leaves it. */
  workload?: Workload;
  allocation?: Allocation;
}

export interface PlanProposal {
  id: string;
  /** The records, day, time and estimates it was made from: any change makes a new plan. */
  versions: string;
  ask: PlanAsk;
  period: PlanWindow;
  title: string;
  objective: string;
  phase: "loading" | "needsAvailability" | "needsEstimates" | "nothingToPlan" | "ready";
  needs: PlanNeed[];
  goal: { goal: Goal; progress: GoalProgress; spec: QuantitySpec; workload: Workload } | null;
  /** Why the goal can't be planned against time, when it can't. */
  unplannableGoal: { goal: Goal; reason: string } | null;
  days: EligibleDay[];
  excluded: ExcludedDay[];
  allocation: Allocation;
  tasks: PlanTask[];
  /** What saving does (the "keep" alternative's changes, or this week's plan first). */
  changes: PlanChange[];
  /** Changes waiting for this week's plan to exist. */
  held: PlanChange[];
  alternatives: PlanAlternative[];
  summary: { available: number; knownDays: number; unknownDays: number; committed: number; needed: number; unestimated: number; fits: boolean };
  /** The first thing to do today, ready for Focus. */
  next: EchoAction | null;
  evidence: EvidenceRef[];
  notes: string[];
}

const dayWord = (iso: ISODate) => {
  const d = fromISODate(iso);
  return `${d.toLocaleDateString("en-GB", { weekday: "short" })} ${d.getDate()} ${d.toLocaleDateString("en-GB", { month: "short" })}`;
};
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const RECURRING: Partial<Record<GoalHorizon, string>> = { Daily: "day", Weekly: "week", Monthly: "month", Quarterly: "quarter" };

/** The days a request is about. */
export function planPeriod(ctx: ContextSnapshot, ask: PlanAsk, goal: GoalProgress | null): PlanWindow {
  const today = ctx.day.today;
  const weekEnd = ctx.day.week.end;
  switch (ask.purpose) {
    case "today":
    case "recovery":
      return { start: today, end: today };
    case "revisionDay": {
      const d = ask.date && ask.date >= today ? ask.date : addDays(today, 1);
      return { start: d, end: d };
    }
    case "goal":
      return goal ? { start: today, end: goal.window.end < today ? today : goal.window.end } : { start: today, end: weekEnd };
    case "subject":
      return goal && goal.window.end >= today ? { start: today, end: goal.window.end } : { start: today, end: weekEnd };
    default:
      return { start: today, end: weekEnd };
  }
}

/** The goal a request is about: the one named, else the week's own study-time goal, else a subject's topics goal. */
function objectiveGoal(ctx: ContextSnapshot, ask: PlanAsk): GoalProgress | null {
  const all = goalProgress(ctx);
  if (ask.goalId) return all.find((p) => p.goal.id === ask.goalId) ?? null;
  if (ask.purpose === "subject" && ask.subjectId) return all.find((p) => p.goal.linkedSubjectId === ask.subjectId && p.goal.metric === "subjectTopicsCompleted" && !p.window.closed) ?? null;
  if (ask.purpose === "week" || ask.purpose === "adjust") {
    return all.find((p) => p.goal.metric === "studyHours" && p.goal.horizon === "Weekly" && !p.window.closed) ?? null;
  }
  return null;
}

function perUnitFor(ctx: ContextSnapshot, goal: Goal, spec: QuantitySpec, estimates: Estimates): UnitEstimate | null {
  const own = estimates.perUnit?.[goal.id];
  if (own && own > 0) return { minutes: own, provenance: "estimate", basis: "you said" };
  if (spec.kind === "topics" && estimates.topic) return { minutes: estimates.topic, provenance: "estimate", basis: "you said" };
  if (spec.kind === "revisions" || spec.kind === "passes") return revisionEstimate(ctx, estimates);
  return null;
}

/* ── changes ──────────────────────────────────────────────── */

function changesOf(ctx: ContextSnapshot, a: Allocation): { changes: PlanChange[]; held: PlanChange[] } {
  const today = ctx.day.today;
  const changes: PlanChange[] = [];
  const held: PlanChange[] = [];
  const newWeeks = new Map<ISODate, PlanChange & { kind: "createWeekPlan" }>();
  for (const d of a.days) {
    for (const s of d.slots) {
      if (s.fixed) continue;
      const t = s.task;
      if (t.kind === "revision" && t.revisionItemId && t.revisionDue) {
        const stays = s.date === t.revisionDue || (t.revisionDue <= today && s.date === today);
        if (!stays) changes.push({ kind: "moveRevision", itemId: t.revisionItemId, topic: t.title.replace(/^Revise /, ""), date: s.date, from: t.revisionDue, taskId: t.id, label: `Move the revision of ${t.title.replace(/^Revise /, "")} from ${dayWord(t.revisionDue)} to ${dayWord(s.date)}` });
        if (t.plan && t.plan.targetDate !== s.date) changes.push(dateChange(t, s.date));
        continue;
      }
      if (t.plan) {
        if (t.plan.targetDate !== s.date) changes.push(dateChange(t, s.date));
        continue;
      }
      if (t.kind === "topic" && t.subjectId) {
        const week = weekPlanFor(ctx, s.date);
        if (week) {
          changes.push({ kind: "addActivity", planId: week.id, title: t.title, subjectId: t.subjectId, date: s.date, taskId: t.id, label: `Add “${t.title}” to the Roadmap on ${dayWord(s.date)}` });
        } else {
          const start = ctx.day.week.start <= s.date && s.date <= ctx.day.week.end ? ctx.day.week.start : s.date;
          if (!newWeeks.has(start)) newWeeks.set(start, { kind: "createWeekPlan", at: s.date, start, end: addDays(start, 6), label: `Create the Roadmap plan for the week of ${dayWord(start)}` });
          held.push({ kind: "addActivity", planId: "", title: t.title, subjectId: t.subjectId, date: s.date, taskId: t.id, label: `Add “${t.title}” to the Roadmap on ${dayWord(s.date)}` });
        }
      }
    }
  }
  // A week without a plan: its plan first, on its own; the activities follow once it exists.
  if (newWeeks.size) return { changes: [...newWeeks.values()], held: [...changes, ...held] };
  return { changes, held };
}

function dateChange(t: PlanTask, date: ISODate): PlanChange {
  const p = t.plan!;
  const from = p.targetDate ?? null;
  return {
    kind: "dateActivity",
    planId: p.planId,
    itemId: p.itemId,
    title: p.title,
    status: p.status,
    date,
    from,
    taskId: t.id,
    label: from ? `Move “${p.title}” from ${dayWord(from)} to ${dayWord(date)}` : `Plan “${p.title}” for ${dayWord(date)}`,
  };
}

/* ── the plan ─────────────────────────────────────────────── */

const TITLES: Record<PlanPurpose, string> = {
  today: "Today's plan",
  week: "The rest of this week",
  goal: "Your goal",
  subject: "Finishing a subject",
  revisionDay: "A day for revision",
  adjust: "Adjusting this week's plan",
  recovery: "Getting back on track",
};

function objectiveText(ctx: ContextSnapshot, ask: PlanAsk, period: PlanWindow, goal: PlanProposal["goal"], inputs: PlanInputs): string {
  if (goal) {
    const g = goal.goal;
    return `Reach ${formatAmount(goal.workload.target, goal.spec)} of “${g.title}” by ${period.end === ctx.day.today ? "today" : dayWord(goal.workload.window.end)}`;
  }
  const subject = ask.subjectId ? subjectById(ctx, ask.subjectId)?.name : undefined;
  switch (ask.purpose) {
    case "today":
    case "recovery":
      return inputs.availability.today !== undefined ? `Make the most of ${formatMinutes(inputs.availability.today, "down")} today` : "Choose what fits in today";
    case "revisionDay":
      return `Keep ${dayWord(period.start)} for revision`;
    case "subject":
      return subject ? `Finish your remaining ${subject} topics` : "Finish a subject's remaining topics";
    default:
      return `Fit the week's work into the time you have, to ${dayWord(period.end)}`;
  }
}

/** The plan for a request: worked out once for the same records, day, time, estimates and request. */
export function buildPlan(ctx: ContextSnapshot, ask: PlanAsk, inputs: PlanInputs): PlanProposal {
  const askKey = `${ask.purpose}|${ask.goalId ?? ""}|${ask.subjectId ?? ""}|${ask.date ?? ""}`;
  const v = ctx.versions;
  const versions = hashText([ctx.scope.accountId ?? "", ctx.day.today, v.journal, v.subjects, v.revisions, v.plans, v.goals, v.decisions, ctx.permissions.health ? "h" : "-", availabilityKey(inputs.availability), hashText(JSON.stringify(inputs.estimates)), askKey].join("|"));
  return memo("plan", [ctx.records.plans, ctx.records.revisions, ctx.records.goals, ctx.records.journal, ctx.records.subjects, dayKey(ctx.day.today), keyObject(versions)], () => makePlan(ctx, ask, inputs, versions));
}

const keyObjects = new Map<string, object>();
function keyObject(k: string): object {
  let o = keyObjects.get(k);
  if (!o) {
    if (keyObjects.size > 128) keyObjects.clear();
    keyObjects.set(k, (o = {}));
  }
  return o;
}

function makePlan(ctx: ContextSnapshot, ask: PlanAsk, inputs: PlanInputs, versions: string): PlanProposal {
  const today = ctx.day.today;
  const progress = objectiveGoal(ctx, ask);
  const period = planPeriod(ctx, ask, progress);
  const id = `plan:${ask.purpose}:${ask.goalId ?? ask.subjectId ?? ""}:${period.start}`;
  const notes: string[] = [];
  const blank = (phase: PlanProposal["phase"]): PlanProposal => ({
    id,
    versions,
    ask,
    period,
    title: TITLES[ask.purpose],
    objective: "",
    phase,
    needs: [],
    goal: null,
    unplannableGoal: null,
    days: [],
    excluded: [],
    allocation: { days: [], unplaced: [], deferred: [], minutes: { placed: 0, free: 0, unknownDays: 0 } },
    tasks: [],
    changes: [],
    held: [],
    alternatives: [],
    summary: { available: 0, knownDays: 0, unknownDays: 0, committed: 0, needed: 0, unestimated: 0, fits: true },
    next: null,
    evidence: [],
    notes,
  });
  if (ctx.phase === "loading") return blank("loading");

  // 1–3, 6: the work in reach, one task per piece of work; what the student dated for another day stays there.
  const { inPeriod: tasks, elsewhere } = datedElsewhere(
    collectTasks(
      ctx,
      {
        period,
        revisions: true,
        planned: true,
        continuation: ask.purpose === "today" || ask.purpose === "recovery" || ask.purpose === "week" || ask.purpose === "adjust",
        ...(ask.subjectId ? { subjectId: ask.subjectId } : {}),
        topics: ask.purpose === "subject",
      },
      inputs.estimates,
    ),
    period,
  );
  // On a revision day, revision comes first: everything else waits unless it was planned for that day.
  if (ask.purpose === "revisionDay") for (const t of tasks) if (t.kind !== "revision" && !t.fixedDate) t.optional = true;

  // The fixed work, and the days it sits on.
  const fixed: FixedWork[] = tasks.filter((t) => t.fixedDate).map((t) => ({ date: t.fixedDate!, minutes: t.estimate?.minutes ?? null, id: t.id }));
  const { days, excluded } = planDays(period, today, inputs.availability, fixed);

  // The goal, measured by the Goals Engine and planned by the one workload rule.
  let goal: PlanProposal["goal"] = null;
  let unplannableGoal: PlanProposal["unplannableGoal"] = null;
  if (progress && progress.target != null) {
    const spec = quantityOf(progress.goal);
    if (isPlannable(spec)) {
      const w = workload({ spec, target: progress.target, verified: progress.current, window: progress.window, today, availability: inputs.availability, commitments: spec.kind === "time" ? [] : fixed, perUnit: perUnitFor(ctx, progress.goal, spec, inputs.estimates), status: progress.goal.status, todayCounted: spec.kind === "days" && ctx.records.journal.some((e) => e.date === today && e.totalHours > 0) });
      goal = { goal: progress.goal, progress, spec, workload: w };
    } else unplannableGoal = { goal: progress.goal, reason: spec.incompatible };
  } else if (ask.goalId && progress && progress.target == null) unplannableGoal = { goal: progress.goal, reason: "This goal has no target, so there is nothing to plan towards." };

  // 4–8: fit the work into the time given.
  const allocation = allocate(tasks, days, { today });
  const needs: PlanNeed[] = [];
  const unknown = days.filter((d) => d.minutes === null).map((d) => d.date);
  if (unknown.length) needs.push({ kind: "availability", scope: period.start === today && period.end === today ? "today" : "days", dates: unknown });
  // Work without a duration: what couldn't be placed, and dated work that holds its day with no time known (that day's free time is unknown until it has one).
  const untimedFixed = allocation.days.flatMap((d) => d.slots.filter((s) => s.fixed && s.minutes === null).map((s) => s.task));
  for (const kind of ["revision", "topic", "planned"] as const) {
    const missing = [...allocation.unplaced.filter((u) => u.reason === "noEstimate").map((u) => u.task), ...untimedFixed].filter((t) => t.kind === kind);
    if (missing.length) needs.push({ kind: "estimate", for: kind === "planned" ? "item" : kind, count: missing.length, itemIds: missing.map((t) => t.plan?.itemId ?? t.id) });
  }
  if (goal?.workload.status === "needsEstimate") needs.push({ kind: "units", goalId: goal.goal.id, reason: `“${goal.goal.title}” counts ${goal.spec.unit}, not time. How long does one take you?` });
  if (unplannableGoal) needs.push({ kind: "units", goalId: unplannableGoal.goal.id, reason: unplannableGoal.reason });

  const { changes, held } = changesOf(ctx, allocation);
  const committed = days.reduce((n, d) => n + d.committed, 0);
  const available = days.reduce((n, d) => n + (d.minutes ?? 0), 0);
  const needed = tasks.reduce((n, t) => n + (t.estimate?.minutes ?? 0), 0);
  const unestimated = tasks.filter((t) => !t.estimate).length;
  const capacityShort = allocation.unplaced.some((u) => u.reason === "noTime" || u.reason === "tooLong");
  const goalShort = goal?.workload.status === "shortfall";
  const fits = !capacityShort && !goalShort && !allocation.unplaced.some((u) => u.reason === "dayUnavailable");

  const plan: PlanProposal = {
    ...blank("ready"),
    objective: "",
    needs,
    goal,
    unplannableGoal,
    days,
    excluded,
    allocation,
    tasks,
    changes,
    held,
    summary: { available, knownDays: days.length - unknown.length, unknownDays: unknown.length, committed, needed, unestimated, fits },
  };
  plan.objective = objectiveText(ctx, ask, period, goal, inputs);

  // What is asked for before anything can be planned.
  if (!days.length && !excluded.length) plan.phase = "nothingToPlan";
  // Every day is marked unavailable, a rest day or given no time: there's no time to plan in until one has some.
  else if (!days.length) plan.phase = "needsAvailability";
  else if (unknown.length === days.length) plan.phase = "needsAvailability";
  else if (!tasks.length && !goal) plan.phase = "nothingToPlan";
  // With nothing timed, a schedule would be invented: Echo asks first (a study-time goal still has its figures).
  else if (tasks.length && tasks.every((t) => !t.estimate) && !(goal && goal.spec.kind === "time")) plan.phase = "needsEstimates";

  if (excluded.length) notes.push(`${plural(excluded.length, "day")} left out: ${excluded.map((e) => `${dayWord(e.date)} (${e.why === "off" ? "unavailable" : e.why === "rest" ? "rest day" : "no time given"})`).join(", ")}.`);
  for (const d of days) if (d.over > EPSILON) notes.push(`What you planned on ${dayWord(d.date)} takes ${formatMinutes(d.committed, "up")}, more than the ${formatMinutes(d.minutes ?? 0, "down")} you have that day.`);
  for (const t of untimedFixed) notes.push(`“${t.plan?.title ?? t.title}” has no time given, so ${t.fixedDate === today ? "today's" : `${dayWord(t.fixedDate!)}'s`} free time may be less than shown.`);
  for (const u of allocation.unplaced) if (u.reason === "dayUnavailable") notes.push(`You planned “${u.task.title}” for ${dayWord(u.task.fixedDate!)}, a day you have no time. Echo doesn't move it by itself.`);
  for (const t of tasks) if (t.conflict) notes.push(t.conflict);
  // A revision the schedule has due in the period, but the student planned for another day: said, and left where it is.
  for (const t of elsewhere) if (t.kind === "revision") notes.push(`You planned “${t.plan?.title ?? t.title}” for ${t.fixedDate === today ? "today" : dayWord(t.fixedDate!)}, so it stays there.`);
  if (held.length && changes.some((c) => c.kind === "createWeekPlan")) notes.push(`Your Roadmap has no plan for that week yet. Saving creates it; then Echo can add ${plural(held.filter((h) => h.kind === "addActivity").length, "activity", "activities")} to it.`);

  plan.alternatives = alternativesFor(ctx, plan, inputs);
  plan.evidence = tasks.flatMap((t) => t.evidence).slice(0, 12);
  plan.next = nextAction(ctx, allocation);
  return plan;
}

/** The first thing planned today, as a Focus session to prepare (or the composer when Focus isn't open). */
function nextAction(ctx: ContextSnapshot, a: Allocation): EchoAction | null {
  const day = a.days.find((d) => d.day.date === ctx.day.today);
  const slot = day?.slots[0];
  if (!slot) return null;
  const t = slot.task;
  // The session's length is the task's own estimate; without one, Focus's usual starting length (Phase 01's), said as no estimate.
  const minutes = Math.max(5, Math.min(240, Math.round(slot.minutes ?? (t.kind === "revision" ? 25 : 45))));
  if (!ctx.features.focus) return t.kind === "revision" ? { id: "plan-next", label: `Record a revision of ${t.title.replace(/^Revise /, "")}`, kind: "compose", text: `I revised ${t.title.replace(/^Revise /, "")} today` } : null;
  return { id: "plan-next", label: slot.minutes ? `Prepare Focus: ${t.title}, ${formatMinutes(minutes)}` : `Prepare Focus: ${t.title}`, kind: "focus", focus: { subjectId: t.subjectId ?? null, topicId: t.topicId ?? null, minutes, objective: t.title } };
}

/* ── alternatives ─────────────────────────────────────────── */

function alternativesFor(ctx: ContextSnapshot, plan: PlanProposal, inputs: PlanInputs): PlanAlternative[] {
  const g = plan.goal;
  const goalShort = g?.workload.status === "shortfall" && (g.workload.shortfall ?? 0) > EPSILON;
  const workShort = plan.allocation.unplaced.some((u) => u.reason === "noTime" || u.reason === "tooLong");
  if (plan.phase !== "ready" || (!goalShort && !workShort)) return [];
  const out: PlanAlternative[] = [];
  const left = (a: Allocation) => a.unplaced.filter((u) => u.reason === "noTime" || u.reason === "tooLong");

  // A: the target and every commitment as they are; what fits, and the shortfall said plainly.
  const keepDetail: string[] = [];
  if (goalShort && g) keepDetail.push(shortfallWords(g.workload, g.goal));
  if (workShort) keepDetail.push(`${plural(left(plan.allocation).length, "task")} won't fit: ${left(plan.allocation).slice(0, 4).map((u) => u.task.title).join(", ")}${left(plan.allocation).length > 4 ? "…" : ""}.`);
  // Without a goal there is no target to keep: what stays is the student's commitments.
  out.push({ id: "keep", label: g ? "Keep my current goal" : "Keep what I've planned", summary: goalShort ? "Plan what fits. The goal and its deadline stay as they are, and the shortfall is shown." : "Plan what fits; the rest stays as it is.", detail: keepDetail, changes: plan.changes, separate: false, ...(g ? { workload: g.workload } : {}), allocation: plan.allocation });

  // B: what can't wait first; optional work waits (only when that is really a different plan).
  const fixed: FixedWork[] = plan.tasks.filter((t) => t.fixedDate).map((t) => ({ date: t.fixedDate!, minutes: t.estimate?.minutes ?? null, id: t.id }));
  const { days } = planDays(plan.period, ctx.day.today, inputs.availability, fixed);
  const required = allocate(plan.tasks, days, { today: ctx.day.today, requiredOnly: true });
  if (required.deferred.length && placedIds(required).join() !== placedIds(plan.allocation).join()) {
    const { changes } = changesOf(ctx, required);
    out.push({
      id: "workload",
      label: "Focus on the most important work",
      summary: "Due revisions and dated commitments first; optional work waits.",
      detail: [`Waits: ${required.deferred.slice(0, 5).map((t) => t.title).join(", ")}${required.deferred.length > 5 ? "…" : ""}.`, ...(left(required).length ? [`Still doesn't fit: ${left(required).map((u) => u.task.title).join(", ")}.`] : [])],
      changes,
      separate: false,
      allocation: required,
    });
  }

  // C: the target, or the deadline, changed on its own, with the old and the new values.
  if (goalShort && g && g.workload.projected !== null && g.workload.verified !== null) {
    const w = g.workload;
    const spec = g.spec;
    const verified = w.verified ?? 0;
    const lower = spec.kind === "time" ? Math.floor((w.projected! + EPSILON) * 2) / 2 : Math.floor(w.projected! + EPSILON);
    if (lower > verified + EPSILON && lower < w.target - EPSILON && lower > 0) {
      const every = RECURRING[g.goal.horizon];
      out.push({
        id: "target",
        label: "Change my target",
        summary: `Lower the target from ${formatAmount(w.target, spec)} to ${formatAmount(lower, spec)}: what your time reaches.`,
        detail: [every ? `This changes “${g.goal.title}” for every ${every}, not only this one.` : `This changes “${g.goal.title}” itself.`, "It is saved only if you approve this change on its own."],
        changes: [{ kind: "changeGoal", goalId: g.goal.id, title: g.goal.title, field: "target", from: w.target, to: lower, label: `Change “${g.goal.title}” from ${formatAmount(w.target, spec)} to ${formatAmount(lower, spec)}` }],
        separate: true,
      });
    }
    if (g.goal.horizon === "Long-term" && g.goal.deadline && inputs.availability.perDay) {
      const minutes = spec.kind === "time" ? (w.shortfall ?? 0) * spec.factor : w.perUnit ? (w.shortfall ?? 0) * w.perUnit.minutes : null;
      const later = minutes !== null ? dayCovering(minutes, w.window.end, ctx.day.today, inputs.availability) : null;
      if (later && later > g.goal.deadline) {
        out.push({
          id: "deadline",
          label: "Change my deadline",
          summary: `Move the deadline from ${dayWord(g.goal.deadline)} to ${dayWord(later)}: when ${formatMinutes(inputs.availability.perDay, "down")} a day reaches the target.`,
          detail: [`Keeps the target of ${formatAmount(w.target, spec)}.`, "It is saved only if you approve this change on its own."],
          changes: [{ kind: "changeGoal", goalId: g.goal.id, title: g.goal.title, field: "deadline", from: g.goal.deadline, to: later, label: `Move “${g.goal.title}”'s deadline from ${dayWord(g.goal.deadline)} to ${dayWord(later)}` }],
          separate: true,
        });
      }
    }
  }

  // D: nothing changes.
  out.push({ id: "none", label: "Leave everything as it is", summary: "Keep every record as it is. Nothing is saved.", detail: [], changes: [], separate: false });
  return out;
}

/** "4 h short of 40 h: 18 h recorded and 18 h of time to come. 1 h 20 min more on each of the 3 days would close it." */
export function shortfallWords(w: Workload, goal: Pick<Goal, "title">): string {
  const s = w.spec;
  const parts = [`${formatAmount(w.shortfall ?? 0, s, "up")} short of ${formatAmount(w.target, s)} for “${goal.title}”: ${formatAmount(w.verified ?? 0, s)} recorded and ${formatAmount(w.capacity.units ?? 0, s, "down")} of time to come.`];
  const each = w.eligibleDays === 1 ? "that day" : `each of the ${plural(w.eligibleDays, "day")}`;
  if (w.extraMinutesPerDay && w.eligibleDays) parts.push(`${formatMinutes(w.extraMinutesPerDay, "up")} more on ${each} would close it.`);
  else if (w.extraPerDay && w.eligibleDays) parts.push(`${formatAmount(w.extraPerDay, s, "up")} more on ${each} would close it.`);
  return parts.join(" ");
}

/**
 * ECHO CONTINUITY · LUCID: "Can I reach my goal?", answered in one sentence, result first: "You would be
 * 4 h short with your current time." The whole arithmetic stays in workloadWords, beside it.
 */
export function reachHeadline(w: Workload, hypothetical: boolean): string {
  const s = w.spec;
  const time = hypothetical ? "this time" : "your current time";
  switch (w.status) {
    case "achieved":
      return "You've already reached it.";
    case "shortfall":
      return `You would be ${formatAmount(w.shortfall ?? 0, s, "up")} short with ${time}.`;
    case "fits":
      return w.unused && w.unused > EPSILON ? `You can reach it with ${time}, with ${formatAmount(w.unused, s, "down")} to spare.` : `You can reach it with ${time}.`;
    case "needsAvailability":
      return hypothetical ? "Give every day some time, and Echo can tell whether it fits." : "Echo doesn't know your time for every day yet. Try a time below to see whether it fits.";
    case "needsEstimate":
      return "Say how long one takes you, and Echo can tell whether it fits.";
    case "closed":
      return "This goal's period has ended.";
    case "noDaysLeft":
      return "There's no day with time left before its deadline.";
    case "unknownProgress":
      return "Echo can't measure this goal from your records yet.";
  }
}

/** The pace and the projection in words: what the card says first. */
export function workloadWords(w: Workload, goal: Pick<Goal, "title">): string {
  const s = w.spec;
  switch (w.status) {
    case "achieved":
      return w.exceededBy > EPSILON ? `Done: ${formatAmount(w.verified ?? 0, s)} recorded, ${formatAmount(w.exceededBy, s)} past the target.` : "Done: the target is reached.";
    case "closed":
      return `This goal's period ended on ${dayWord(w.window.end)}, ${formatAmount(w.remaining ?? 0, s, "up")} short.`;
    case "noDaysLeft":
      return `No day with time is left before ${dayWord(w.window.end)}: ${formatAmount(w.remaining ?? 0, s, "up")} remain.`;
    case "unknownProgress":
      return `Echo can't measure “${goal.title}” from your records yet.`;
    case "needsEstimate":
      return `${formatAmount(w.remaining ?? 0, s, "up")} remain: ${w.pace !== null ? formatPace(w.pace, s) : ""} over ${plural(w.eligibleDays, "day")}. Echo needs to know how long one takes you to tell whether it fits.`;
    case "needsAvailability":
      return `${formatAmount(w.remaining ?? 0, s, "up")} remain: ${w.pace !== null ? formatPace(w.pace, s) : ""} over ${plural(w.eligibleDays, "day")}.${w.capacity.unknownDays ? ` ${plural(w.capacity.unknownDays, "day")} ${w.capacity.unknownDays === 1 ? "has" : "have"} no time given yet.` : ""}`;
    case "fits":
      return `It fits: ${formatAmount(w.remaining ?? 0, s, "up")} remain, and your time to ${dayWord(w.window.end)} holds ${formatAmount(w.capacity.units ?? 0, s, "down")}.${w.unused && w.unused > EPSILON ? ` ${formatAmount(w.unused, s, "down")} would be left over.` : ""}`;
    case "shortfall":
      return shortfallWords(w, goal);
  }
}

export type { Allocation, DayPlan, Unplaced };
