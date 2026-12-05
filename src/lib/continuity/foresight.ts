import type { Goal, ISODate } from "../types";
import type { GoalProgress } from "../goals";
import { addDays } from "../roadmap";
import { fromISODate } from "../utils";
import { availabilityKey, availabilityWords, saidAnything, type Availability } from "./availability";
import { EPSILON, workload, type FixedWork, type PlanWindow, type UnitEstimate, type Workload } from "./capacity";
import { hashText } from "./fingerprint";
import { formatAmount, formatMinutes, formatPace, isPlannable, quantityOf, type QuantityKind, type QuantitySpec } from "./quantity";
import { dayKey, goalProgress, memo, revisionWorkload } from "./selectors";
import type { ContextSnapshot, EvidenceRef } from "./types";
import { collectTasks, datedElsewhere, revisionEstimate, type Estimates } from "./work";

/* ════════════════════════════════════════════════════════════════
   ECHO CONTINUITY · HORIZON — Foresight: what if
   "Can I complete 120 topics in 60 days?", "What if I study six hours
   daily?", "How many pages should I complete every day?", "What if I
   miss tomorrow?", "Can I revise all my pending topics this week?",
   "How much additional time would I need?". Read-only: a scenario is
   never a task, a commitment or a change to a goal, and nothing here
   writes. "Use this plan" only opens the planner with the scenario's
   time, where the student reviews it like any plan.

   It is the planner's own arithmetic (capacity.ts: workload), not a
   second set of rules. A scenario is a base worked out once from the
   records (the goal's target, its verified progress, its window, the
   fixed work) and a few hypothetical inputs applied to it: time per
   day, days missed, another deadline, another estimate. Moving a
   slider re-runs only the second part, over the window's days; the
   account is not read again.

   What is recorded and what is supposed are kept apart, and said: the
   verified figure comes from the records; every hypothetical input is
   listed as an assumption or the student's own estimate.
   ════════════════════════════════════════════════════════════════ */

export type ScenarioSource = "goal" | "custom" | "revisions";

/** A target to explore, from a goal or said outright ("120 topics in 60 days"). */
export interface CustomTarget {
  kind: Exclude<QuantityKind, "days" | "activities" | "passes">;
  amount: number;
  /** "In N days": today and the N − 1 days after it. */
  days: number;
  unit?: string;
}

export interface ScenarioAsk {
  goalId?: string;
  custom?: CustomTarget;
  /** The revisions due by the end of this week. */
  revisions?: boolean;
}

/** What is worked out once from the records. */
export interface ScenarioBase {
  id: string;
  source: ScenarioSource;
  title: string;
  spec: QuantitySpec;
  target: number;
  /** Verified progress inside the window, from the Goals Engine (0 for a target said outright: it starts now). */
  verified: number;
  window: PlanWindow;
  today: ISODate;
  goal: Goal | null;
  fixed: FixedWork[];
  /** Minutes per unit the records support, for a target that isn't time. */
  perUnit: UnitEstimate | null;
  evidence: EvidenceRef[];
  notes: string[];
}

/** The hypothetical inputs a scenario changes. Anything left out keeps the student's actual availability. */
export interface ScenarioParams {
  /** Minutes on each eligible day (replaces the every-day figure; days with their own figure keep it unless `uniform`). */
  perDayMinutes?: number | null;
  uniform?: boolean;
  /** Days that are missed: no time on them. */
  missed?: readonly ISODate[];
  /** Another last day for the window. */
  deadline?: ISODate | null;
  /** Another minutes-per-unit. */
  perUnitMinutes?: number | null;
  /** ECHO CONTINUITY · ONE ECHO: another target, in the goal's unit ("What if I increase my target to 40 hours?"). Never the goal's own. */
  target?: number | null;
}

export interface ScenarioResult {
  id: string;
  hypothetical: boolean;
  label: string;
  /** What the result rests on. `when` is a hypothetical input as the clause of "If …": "you miss Sun 6 Dec". */
  assumptions: { text: string; provenance: "verified" | "estimate" | "assumption"; when?: string }[];
  availability: Availability;
  workload: Workload;
  outcomes: { label: string; text: string }[];
  evidence: EvidenceRef[];
  basis: string;
}

const dayWord = (iso: ISODate) => {
  const d = fromISODate(iso);
  return `${d.toLocaleDateString("en-GB", { weekday: "short" })} ${d.getDate()} ${d.toLocaleDateString("en-GB", { month: "short" })}`;
};
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const CUSTOM_UNITS: Record<CustomTarget["kind"], QuantitySpec> = {
  time: { kind: "time", unit: "hrs", factor: 60, whole: false, source: "what you said" },
  topics: { kind: "topics", unit: "topics", factor: 1, whole: true, source: "what you said" },
  pages: { kind: "pages", unit: "pages", factor: 1, whole: true, source: "what you said" },
  revisions: { kind: "revisions", unit: "revisions", factor: 1, whole: true, source: "what you said" },
  count: { kind: "count", unit: "items", factor: 1, whole: true, source: "what you said" },
};

/** The goals a scenario can be about: active, with a target, counted as a sum (Foresight can't project an average). */
export function scenarioGoals(ctx: ContextSnapshot): { progress: GoalProgress; spec: QuantitySpec }[] {
  return goalProgress(ctx)
    .filter((p) => p.target != null && !p.window.closed)
    .map((p) => ({ progress: p, spec: quantityOf(p.goal) }))
    .filter((x): x is { progress: GoalProgress; spec: QuantitySpec } => isPlannable(x.spec));
}

/** The base for a scenario: from a goal, the week's due revisions, or a target said outright. Worked out once per records and day. */
export function scenarioBase(ctx: ContextSnapshot, ask: ScenarioAsk, estimates: Estimates): ScenarioBase | null {
  if (ctx.phase === "loading") return null;
  const key = hashText(JSON.stringify([ask, estimates, ctx.versions.key]));
  return memo("scenario-base", [ctx.records.goals, ctx.records.journal, ctx.records.revisions, ctx.records.plans, dayKey(ctx.day.today), keyObject(key)], () => makeBase(ctx, ask, estimates));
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

function makeBase(ctx: ContextSnapshot, ask: ScenarioAsk, estimates: Estimates): ScenarioBase | null {
  const today = ctx.day.today;
  if (ask.custom) {
    const c = ask.custom;
    if (!(c.amount > 0) || !(c.days >= 1) || c.days > 366) return null;
    const spec = { ...CUSTOM_UNITS[c.kind], ...(c.unit ? { unit: c.unit } : {}) };
    const window = { start: today, end: addDays(today, Math.round(c.days) - 1) };
    const perUnit = c.kind === "topics" && estimates.topic ? { minutes: estimates.topic, provenance: "estimate" as const, basis: "you said" } : c.kind === "revisions" ? revisionEstimate(ctx, estimates) : null;
    const notes: string[] = [];
    if (c.kind === "topics") {
      const left = ctx.records.subjects.reduce((n, s) => n + s.topics.length, 0);
      if (left && c.amount > left) notes.push(`Your syllabus has ${plural(left, "topic")} in all.`);
    }
    return { id: `custom:${c.kind}:${c.amount}:${c.days}`, source: "custom", title: `${formatAmount(c.amount, spec)} in ${plural(Math.round(c.days), "day")}`, spec, target: c.amount, verified: 0, window, today, goal: null, fixed: [], perUnit, evidence: [], notes };
  }
  if (ask.revisions) {
    const w = revisionWorkload(ctx);
    const end = ctx.day.week.end;
    const due = [...w.due.map((d) => d.item), ...w.upcoming.filter((u) => u.item.nextDue <= end).map((u) => u.item)];
    const spec: QuantitySpec = { kind: "revisions", unit: "revisions", factor: 1, whole: true, source: "Revision Tracker" };
    return {
      id: "revisions:week",
      source: "revisions",
      title: "Your revisions due this week",
      spec,
      target: due.length,
      verified: 0,
      window: { start: today, end },
      today,
      goal: null,
      fixed: fixedWork(ctx, { start: today, end }, estimates),
      perUnit: revisionEstimate(ctx, estimates),
      evidence: due.slice(0, 8).map((i) => ({ source: { collection: "revisions" as const, id: i.id }, entity: { kind: "revision" as const, id: i.id, label: i.topic }, date: i.nextDue, basis: `Revision Tracker: due ${i.nextDue < today ? `since ${dayWord(i.nextDue)}` : i.nextDue === today ? "today" : dayWord(i.nextDue)}`, provenance: ctx.sync.provenance, current: true, href: "/revision" })),
      notes: w.overdue ? [`${plural(w.overdue, "revision")} ${w.overdue === 1 ? "is" : "are"} already overdue.`] : [],
    };
  }
  const found = scenarioGoals(ctx).find((g) => g.progress.goal.id === ask.goalId) ?? (!ask.goalId ? scenarioGoals(ctx)[0] : undefined);
  if (!found) return null;
  const { progress: p, spec } = found;
  const own = estimates.perUnit?.[p.goal.id];
  const perUnit = spec.kind === "time" ? null : own ? { minutes: own, provenance: "estimate" as const, basis: "you said" } : spec.kind === "topics" && estimates.topic ? { minutes: estimates.topic, provenance: "estimate" as const, basis: "you said" } : spec.kind === "revisions" || spec.kind === "passes" ? revisionEstimate(ctx, estimates) : null;
  const window = { start: p.window.start, end: p.window.end };
  return {
    id: `goal:${p.goal.id}`,
    source: "goal",
    title: p.goal.title,
    spec,
    target: p.target!,
    verified: p.current ?? 0,
    window,
    today,
    goal: p.goal,
    fixed: spec.kind === "time" ? [] : fixedWork(ctx, { start: today, end: window.end }, estimates),
    perUnit,
    evidence: [
      {
        source: { collection: "goals", id: p.goal.id },
        entity: { kind: "goal", id: p.goal.id, label: p.goal.title },
        ...(p.current != null ? { measure: { value: Math.round(p.current * 10) / 10, unit: p.goal.unit || p.metric.unit } } : {}),
        period: { start: p.window.start, end: p.window.end },
        basis: `Short Term Goals: measured by the Goals Engine from ${p.metric.source}`,
        provenance: ctx.sync.provenance,
        current: true,
        href: `/goals?goal=${p.goal.id}`,
      },
    ],
    notes: p.current == null ? ["Nothing is recorded for this goal yet, so it starts from zero."] : [],
  };
}

function fixedWork(ctx: ContextSnapshot, period: PlanWindow, estimates: Estimates): FixedWork[] {
  return datedElsewhere(collectTasks(ctx, { period, revisions: false, planned: true, continuation: false }, estimates), period)
    .inPeriod.filter((t) => t.fixedDate)
    .map((t) => ({ date: t.fixedDate!, minutes: t.estimate?.minutes ?? null, id: t.id }));
}

/** The availability a scenario's inputs describe, on top of the student's own. */
export function scenarioAvailability(actual: Availability, params: ScenarioParams): Availability {
  const next: { -readonly [K in keyof Availability]: Availability[K] } = { ...actual };
  if (params.perDayMinutes !== undefined && params.perDayMinutes !== null) {
    next.perDay = params.perDayMinutes;
    if (params.uniform) {
      delete next.days;
      delete next.today;
    }
  }
  if (params.missed?.length) next.off = [...new Set([...(actual.off ?? []), ...params.missed])].sort();
  return next;
}

/** One scenario: the base with these inputs, through the one workload rule. Cheap: only the window's days. */
export function runScenario(base: ScenarioBase, actual: Availability, params: ScenarioParams, hypothetical: boolean): ScenarioResult {
  const availability = hypothetical ? scenarioAvailability(actual, params) : actual;
  const window = hypothetical && params.deadline && params.deadline >= base.today ? { start: base.window.start, end: params.deadline } : base.window;
  const perUnit = hypothetical && params.perUnitMinutes && params.perUnitMinutes > 0 ? { minutes: params.perUnitMinutes, provenance: "estimate" as const, basis: "for this scenario" } : base.perUnit;
  const target = hypothetical && params.target && params.target > 0 ? params.target : base.target;
  const w = workload({ spec: base.spec, target, verified: base.verified, window, today: base.today, availability, commitments: base.fixed, perUnit });
  const s = base.spec;
  const assumptions: ScenarioResult["assumptions"] = [];
  if (base.source === "goal") assumptions.push({ text: `${formatAmount(base.verified, s)} so far, measured by the Goals Engine from your records`, provenance: "verified" });
  if (base.source === "custom") assumptions.push({ text: `Starting from today, ${dayWord(window.start)}, to ${dayWord(window.end)}`, provenance: "assumption" });
  const said = (d: ISODate) => (d === base.today ? "today" : dayWord(d));
  if (hypothetical) {
    if (params.perDayMinutes !== undefined && params.perDayMinutes !== null) {
      const m = formatMinutes(params.perDayMinutes);
      assumptions.push({ text: `${m} on each day${params.uniform ? "" : " without its own figure"}`, provenance: "assumption", when: params.uniform ? `you study ${m} on each day` : `you have ${m} on each day without its own figure` });
    }
    const missed = [...new Set(params.missed ?? [])].sort();
    for (const d of missed) assumptions.push({ text: `${dayWord(d)} missed`, provenance: "assumption", ...(d === missed[0] ? { when: `you miss ${missed.map(said).join(" and ")}` } : {}) });
    if (params.deadline && params.deadline !== base.window.end) assumptions.push({ text: `A last day of ${dayWord(params.deadline)} instead of ${dayWord(base.window.end)}`, provenance: "assumption", when: `the last day is ${dayWord(params.deadline)}` });
    if (params.target && params.target > 0 && params.target !== base.target) assumptions.push({ text: `A target of ${formatAmount(params.target, s)} instead of ${formatAmount(base.target, s)}`, provenance: "assumption", when: `the target were ${formatAmount(params.target, s)}` });
    if (params.perUnitMinutes) assumptions.push({ text: `${formatMinutes(params.perUnitMinutes)} for each ${s.unit.replace(/s$/, "")}`, provenance: "assumption", when: `one ${s.unit.replace(/s$/, "")} takes ${formatMinutes(params.perUnitMinutes)}` });
  } else if (saidAnything(availability)) {
    // The student's own statement of their time: shown as theirs ("You said"), in their terms.
    assumptions.push({ text: availabilityWords(availability, base.today), provenance: "estimate" });
  }
  if (w.perUnit && !hypothetical) assumptions.push({ text: `${formatMinutes(w.perUnit.minutes)} for each ${s.kind === "time" ? "one" : s.unit.replace(/s$/, "")}${w.perUnit.provenance === "recorded" ? ` (${w.perUnit.basis})` : ""}`, provenance: w.perUnit.provenance === "recorded" ? "verified" : "estimate" });
  return {
    id: `${base.id}|${hypothetical ? hashText(JSON.stringify(params)) : "actual"}|${availabilityKey(availability)}`,
    hypothetical,
    label: hypothetical ? "What if" : "As things are",
    assumptions,
    availability,
    workload: w,
    outcomes: outcomesOf(w),
    evidence: base.evidence,
    basis: "Worked out from your records and the inputs listed: a calculation, not a prediction of what you will do or score.",
  };
}

function outcomesOf(w: Workload): { label: string; text: string }[] {
  const s = w.spec;
  const out: { label: string; text: string }[] = [];
  if (w.remaining !== null) out.push({ label: "Remaining", text: formatAmount(w.remaining, s, "up") });
  if (w.pace !== null && w.remaining) out.push({ label: "Needed", text: `${formatPace(w.pace, s)} over ${plural(w.eligibleDays, "day")}` });
  if (w.capacity.units !== null) out.push({ label: "Your time holds", text: formatAmount(w.capacity.units, s, "down") });
  if (w.projected !== null) out.push({ label: "Reaches", text: `${formatAmount(w.projected, s, "down")} of ${formatAmount(w.target, s)}` });
  if (w.shortfall && w.shortfall > EPSILON) out.push({ label: "Short by", text: formatAmount(w.shortfall, s, "up") });
  if (w.unused && w.unused > EPSILON && w.status === "fits") out.push({ label: "Left over", text: formatAmount(w.unused, s, "down") });
  return out;
}

export interface ScenarioComparison {
  /** Projected and shortfall, before and after, in the goal's unit. */
  projected: { before: number | null; after: number | null };
  shortfall: { before: number | null; after: number | null };
  pace: { before: number | null; after: number | null };
  changed: boolean;
  words: string;
}

export function compareScenarios(actual: ScenarioResult, what: ScenarioResult): ScenarioComparison {
  const a = actual.workload;
  const b = what.workload;
  const s = a.spec;
  const changed = a.projected !== b.projected || a.pace !== b.pace || a.status !== b.status;
  const words = !changed
    ? "The same as things are."
    : b.status === "fits" && a.status !== "fits"
      ? `With these inputs it fits: ${formatAmount(b.projected ?? 0, s, "down")} of ${formatAmount(b.target, s)}.`
      : b.status === "shortfall" && (a.status === "fits" || a.status === "achieved")
        ? `With these inputs it no longer fits: ${formatAmount(b.shortfall ?? 0, s, "up")} short.`
        : b.projected !== null && a.projected !== null
          ? `${formatAmount(a.projected, s, "down")} becomes ${formatAmount(b.projected, s, "down")} of ${formatAmount(b.target, s)}.`
          : "These inputs change the result.";
  return { projected: { before: a.projected, after: b.projected }, shortfall: { before: a.shortfall, after: b.shortfall }, pace: { before: a.pace, after: b.pace }, changed, words };
}
