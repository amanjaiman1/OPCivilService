import type { Goal, GoalCategory, GoalHorizon, GoalMetric, GoalStatus, PlanItem, PlanItemStatus, PlanPriority, RoadmapPlan } from "@/lib/types";
import { blankItem as blankPlanItem, blankPlan, ITEM_STATUSES, isArchived, isCarried, monthKeyOf, outsidePlan, PLAN_PRIORITIES, samePeriod, validateItem, validatePlan, weekStartOf } from "@/lib/roadmap";
import { categoryForGoal, emptyGoal, GOAL_CATEGORIES, goalForSave, metricDef, validateGoal } from "@/lib/goals";
import { recognizeIntent } from "@/lib/intent/recognize";
import { periodFields } from "@/lib/intent/goal-adapter";
import { normName } from "@/lib/topics";
import { AdapterError } from "../actions/adapters";
import { blankItem, type WorkItem } from "../agents/work";
import type { ParamsOf, ReasonCode } from "../types";
import type { ModuleHandler } from "./handler";
import { Checks, echoRecordId, field, isDay, isId, isNum, isObj, isText, recordValue, shownText } from "./kit";
import { picked } from "./map";

/* ════════════════════════════════════════════════════════════════
   PROJECT ECHO — the Roadmap and Short Term Goals
   Plans through savePlan (one per period, as the Roadmap allows),
   items through savePlanItem, statuses through setPlanItemStatus,
   goals through upsertGoal with the goal form's own save rules
   (goalForSave, validateGoal), statuses through setGoalStatus, notes
   through addGoalNote, journal days through setGoalJournalDates. Echo
   records what was said in the period said: it never moves, carries
   or plans anything for the person.
   ════════════════════════════════════════════════════════════════ */

const HORIZONS: GoalHorizon[] = ["Daily", "Weekly", "Monthly", "Quarterly", "Long-term"];

/** A goal's target as the review shows it: "30 km", "80%", "40 hrs". */
function targetText(target: number, unit: string): string {
  if (!unit) return String(target);
  return unit === "%" ? `${target}%` : `${target} ${unit}`;
}

/**
 * PROJECT NEXUS: what the Goal Studio reads from a goal's words, when it is
 * a goal the records measure: the metric, the amount (in the metric's own
 * unit), the period as the form saves it, and the subject. Null for anything
 * the Studio would ask about first, or track by hand.
 */
export function readGoalWords(
  title: string,
  today: string,
  subjects: { id: string; name: string }[],
): { metric: GoalMetric; target: number | null; suggested: number | null; horizon: GoalHorizon | null; deadline: string | null; subjectId: string | null } | null {
  const r = recognizeIntent(title, { entity: "goal", today, subjects: subjects.map((s) => ({ id: s.id, name: s.name })) });
  if (!r.goal || r.goal.tracking !== "auto") return null;
  // A question the Studio would ask first (which subject, a habit instead) isn't answered here by a guess.
  if (r.clarify && r.clarify.id !== "range") return null;
  const period = r.period ? periodFields(r.period, today, r.deadline) : null;
  const said = r.quantity && !r.defaults.includes("target") ? r.quantity.value : null;
  return {
    metric: r.goal.metric,
    target: said,
    // The Studio's suggestion when no amount was said: offered, never saved without a yes.
    suggested: said === null && r.quantity ? r.quantity.value : null,
    horizon: period?.horizon ?? null,
    deadline: period?.deadline ?? r.deadline ?? null,
    subjectId: r.subjectId ?? null,
  };
}

function planOf(plans: RoadmapPlan[], id: string | null) {
  return id ? plans.find((p) => p.id === id) : undefined;
}

/* ── plans ─────────────────────────────────────────────────── */

export const planCreate: ModuleHandler<"roadmap.plan.create"> = {
  action: "roadmap.plan.create",
  module: "roadmap",
  fields: ["roadmap.plan.period", "roadmap.plan.title", "roadmap.plan.focus"],
  writer: "savePlan (blankPlan; one plan per period)",
  order: 3,
  reconcile(change, data, virtual, request) {
    const item = blankItem(change);
    item.action = "roadmap.plan.create";
    item.operation = "create";
    if (!data.at && data.year === null) return item;
    const ctx = virtual.ctx;
    const at = data.at ?? ctx.today;
    const plan = blankPlan(data.level, data.level === "year" ? { year: data.year ?? Number(at.slice(0, 4)) } : data.level === "month" ? { month: monthKeyOf(at) } : { start: weekStartOf(at, ctx.weekStart) }, request.reference.now);
    plan.id = echoRecordId(data.level === "year" ? "yr" : data.level === "month" ? "mo" : "wk", request, change);
    if (data.title) plan.title = data.title;
    if (data.focus) plan.focus = data.focus;
    item.recordKey = item.writeGroup = `plan:${plan.id}`;
    item.scopes = [`plan-new:${plan.level}:${plan.start}`];
    item.proposed = recordValue(plan.title ?? `${plan.level} plan`, [
      field("roadmap.plan.period", "Period", `${plan.start} to ${plan.end}`, data.at || data.year ? "said" : "derived"),
      plan.title ? field("roadmap.plan.title", "Title", plan.title) : null,
      plan.focus ? field("roadmap.plan.focus", "Focus", plan.focus) : null,
    ]);
    const twin = samePeriod(ctx.records.plans, plan);
    if (twin || virtual.created.has(`plan:${plan.level}:${plan.start}`)) {
      item.state = twin ? "noop" : "duplicate";
      item.reasons.push(twin ? "plan_period_taken" : "duplicate_in_request");
      return item;
    }
    const errors = validatePlan(plan, ctx.records.plans);
    if (Object.keys(errors).length) {
      item.state = "invalid";
      item.reasons.push(errors.period ? "plan_period_taken" : "value_out_of_range");
      return item;
    }
    item.params = { action: "roadmap.plan.create", plan };
    return item;
  },
  commit(p, virtual) {
    virtual.created.add(`plan:${p.plan.level}:${p.plan.start}`);
  },
  apply(ac, p) {
    const s = ac.store.getState();
    if (s.plans.some((x) => x.id === p.plan.id)) return { status: "already_there" };
    if (!s.savePlan(p.plan)) throw new AdapterError("rejected_by_rules", "That period already has a plan.");
    return { status: "written" };
  },
  holds: (p, state) => Boolean(state.plans?.find((x) => x.id === p.plan.id && x.level === p.plan.level && x.start === p.plan.start && x.end === p.plan.end && (x.title ?? null) === (p.plan.title ?? null))),
  touches: (p) => [{ recordKey: `plan:${p.plan.id}`, keys: "new" }],
  check(p) {
    const x = (p as Partial<ParamsOf<"roadmap.plan.create">>).plan as Partial<RoadmapPlan> | undefined;
    return new Checks().ok(isObj(x), "plan").ok(x && isId(x.id) && ["year", "month", "week"].includes(x.level as string) && isDay(x.start) && isDay(x.end), "fields").ok(!x?.items?.length, "no_items").problems;
  },
};

export const planUpdate: ModuleHandler<"roadmap.plan.update"> = {
  action: "roadmap.plan.update",
  module: "roadmap",
  fields: ["roadmap.plan.notes", "roadmap.plan.focus"],
  writer: "savePlan (the plan as it is, with the words added)",
  order: 3,
  reconcile(change, data, virtual) {
    const item = blankItem(change);
    item.action = "roadmap.plan.update";
    item.operation = "append";
    const plan = planOf(virtual.ctx.records.plans, data.planId);
    if (!data.planId || item.reasons.length) return item;
    if (!plan) {
      item.state = "invalid";
      item.reasons.push("entity_missing");
      return item;
    }
    if (isArchived(virtual.ctx.records.plans, plan)) {
      item.state = "invalid";
      item.reasons.push("plan_archived");
      return item;
    }
    item.recordKey = item.writeGroup = `plan:${plan.id}`;
    item.scopes = [`plan:${plan.id}|notes`];
    const notes = data.notes ? (plan.notes?.trim() ? `${plan.notes.trim()}\n${data.notes}` : data.notes) : undefined;
    if (notes && plan.notes?.trim()) item.warnings.push("appends_to_existing_text");
    item.existing = plan.notes ? shownText(plan.notes) : null;
    item.proposed = notes ? shownText(notes) : null;
    if (!notes && !data.focus) return item;
    item.params = { action: "roadmap.plan.update", planId: plan.id, ...(notes ? { notes } : {}), ...(data.focus ? { focus: data.focus } : {}), expectedUpdatedAt: plan.updatedAt };
    return item;
  },
  apply(ac, p) {
    const s = ac.store.getState();
    const plan = s.plans.find((x) => x.id === p.planId);
    if (!plan) throw new AdapterError("rejected_by_rules", "This plan no longer exists.");
    if (!s.savePlan({ ...plan, ...(p.notes !== undefined ? { notes: p.notes } : {}), ...(p.focus !== undefined ? { focus: p.focus } : {}) })) throw new AdapterError("rejected_by_rules", "The plan wasn't saved.");
    return { status: "written" };
  },
  holds(p, state) {
    const plan = state.plans?.find((x) => x.id === p.planId);
    return Boolean(plan && (p.notes === undefined || plan.notes === p.notes) && (p.focus === undefined || plan.focus === p.focus));
  },
  touches: (p) => [{ recordKey: `plan:${p.planId}`, keys: ["notes", "focus", "updatedAt"] }],
  check(p) {
    const x = p as Partial<ParamsOf<"roadmap.plan.update">>;
    return new Checks().ok(isId(x.planId), "plan").ok(x.notes === undefined || isText(x.notes, 4000), "notes").ok(x.focus === undefined || isText(x.focus, 200), "focus").ok(x.notes !== undefined || x.focus !== undefined, "nothing").problems;
  },
};

/* ── planned items ─────────────────────────────────────────── */

export const planItemCreate: ModuleHandler<"roadmap.item.create"> = {
  action: "roadmap.item.create",
  module: "roadmap",
  fields: ["roadmap.item.title", "roadmap.item.kind", "roadmap.item.targetDate", "roadmap.item.priority", "roadmap.item.links"],
  writer: "savePlanItem (blankItem)",
  order: 4,
  reconcile(change, data, virtual, request) {
    const item = blankItem(change);
    item.action = "roadmap.item.create";
    item.operation = "create";
    const plans = virtual.ctx.records.plans;
    const plan = planOf(plans, data.planId);
    if (!data.title || !data.planId || item.reasons.length) return item;
    if (!plan) {
      item.state = "invalid";
      item.reasons.push("entity_missing");
      return item;
    }
    if (isArchived(plans, plan)) {
      item.state = "invalid";
      item.reasons.push("plan_archived");
      return item;
    }
    const planned: PlanItem = { ...blankPlanItem(data.itemKind, data.title, request.reference.now), id: echoRecordId(data.itemKind === "milestone" ? "pm" : data.itemKind === "objective" ? "po" : "pa", request, change) };
    if (data.subjectId) planned.subjectId = data.subjectId;
    if (data.targetDate) planned.targetDate = data.targetDate;
    if (data.priority) planned.priority = data.priority;
    item.recordKey = item.writeGroup = `plan:${plan.id}`;
    item.scopes = [`plan:${plan.id}|item-new:${normName(planned.title)}`];
    const subjectLabel = data.subjectId ? virtual.ctx.entities("subject").find((x) => x.id === data.subjectId)?.label : undefined;
    item.proposed = recordValue(planned.title, [
      field("roadmap.item.title", "Title", planned.title),
      field("roadmap.item.kind", "Kind", planned.kind, change.source.text.match(/\b(objective|activity|milestone|task)\b/i) ? "said" : "default"),
      field("roadmap.plan.period", "Plan", `${plan.title ?? plan.level} (${plan.start} to ${plan.end})`, "existing"),
      planned.targetDate ? field("roadmap.item.targetDate", "Target date", planned.targetDate) : null,
      planned.priority ? field("roadmap.item.priority", "Priority", planned.priority) : null,
      subjectLabel ? field("roadmap.item.links", "Subject", subjectLabel, "derived") : null,
    ]);
    if ((plan.items ?? []).some((i) => normName(i.title) === normName(planned.title) && i.kind === planned.kind) || virtual.created.has(`item:${plan.id}:${normName(planned.title)}`)) {
      item.state = (plan.items ?? []).some((i) => normName(i.title) === normName(planned.title)) ? "noop" : "duplicate";
      item.reasons.push(item.state === "noop" ? "already_exists" : "duplicate_in_request");
      return item;
    }
    if (planned.priority && planned.kind !== "activity") {
      item.state = "invalid";
      item.reasons.push("operation_not_allowed");
      return item;
    }
    if (planned.targetDate && planned.targetDate < virtual.ctx.today) {
      item.state = "invalid";
      item.reasons.push("target_date_in_past");
      return item;
    }
    if (Object.keys(validateItem(planned)).length) {
      item.state = "invalid";
      item.reasons.push("value_out_of_range");
      return item;
    }
    if (outsidePlan(planned, plan)) item.warnings.push("target_date_outside_plan");
    item.downstream = [{ module: "roadmap", effect: "performance_review_figures" }, { module: "roadmap", effect: "habit_evidence" }];
    item.params = { action: "roadmap.item.create", planId: plan.id, item: planned };
    return item;
  },
  commit(p, virtual) {
    virtual.created.add(`item:${p.planId}:${normName(p.item.title)}`);
  },
  apply(ac, p) {
    const s = ac.store.getState();
    const plan = s.plans.find((x) => x.id === p.planId);
    if (!plan) throw new AdapterError("rejected_by_rules", "This plan no longer exists.");
    if (plan.items?.some((i) => i.id === p.item.id)) return { status: "already_there" };
    s.savePlanItem(p.planId, p.item);
    return { status: "written" };
  },
  holds(p, state) {
    const i = state.plans?.find((x) => x.id === p.planId)?.items?.find((x) => x.id === p.item.id);
    return Boolean(i && i.title === p.item.title && i.kind === p.item.kind && i.targetDate === p.item.targetDate && i.priority === p.item.priority && i.subjectId === p.item.subjectId);
  },
  touches: (p) => [{ recordKey: `plan:${p.planId}`, keys: [`items+${p.item.id}`, "updatedAt"] }],
  check(p) {
    const x = p as Partial<ParamsOf<"roadmap.item.create">>;
    const i = x.item as Partial<PlanItem> | undefined;
    return new Checks()
      .ok(isId(x.planId), "plan")
      .ok(i && isId(i.id) && ["activity", "objective", "milestone"].includes(i.kind as string) && isText(i.title, 200), "item")
      .ok(i?.status === "notStarted", "status")
      .ok(i?.targetDate === undefined || isDay(i.targetDate), "date")
      .ok(i?.priority === undefined || PLAN_PRIORITIES.includes(i.priority), "priority").problems;
  },
};

export const planItemUpdate: ModuleHandler<"roadmap.item.update"> = {
  action: "roadmap.item.update",
  module: "roadmap",
  fields: ["roadmap.item.priority", "roadmap.item.targetDate", "roadmap.item.status"],
  writer: "savePlanItem (priority, target date) and setPlanItemStatus (status)",
  order: 4,
  reconcile(change, data, virtual) {
    const item = blankItem(change);
    item.action = "roadmap.item.update";
    item.operation = "replace";
    const plans = virtual.ctx.records.plans;
    const plan = planOf(plans, data.planId);
    const planned = plan?.items?.find((i) => i.id === data.itemId);
    if (!data.planId || !data.itemId || item.reasons.length) return item;
    if (!plan || !planned) {
      item.state = "invalid";
      item.reasons.push("entity_missing");
      return item;
    }
    if (isArchived(plans, plan)) {
      item.state = "invalid";
      item.reasons.push("plan_archived");
      return item;
    }
    item.recordKey = item.writeGroup = `plan:${plan.id}`;
    const fieldName = data.priority ? "priority" : data.targetDate ? "targetDate" : "status";
    item.scopes = [`plan:${plan.id}|item:${planned.id}|${fieldName}`];
    const current = fieldName === "priority" ? (planned.priority ?? "Medium") : fieldName === "targetDate" ? (planned.targetDate ?? "none") : planned.status;
    const next = (data.priority ?? data.targetDate ?? data.status) as string | null;
    item.existing = recordValue(planned.title, [field(`roadmap.item.${fieldName}`, fieldName, String(current), "existing")]);
    if (!next) return item;
    item.proposed = recordValue(planned.title, [field(`roadmap.item.${fieldName}`, fieldName, next)]);
    if (data.priority && planned.kind !== "activity") {
      item.state = "invalid";
      item.reasons.push("operation_not_allowed");
      return item;
    }
    if (data.status && isCarried(plans, planned)) {
      item.state = "invalid";
      item.reasons.push("item_carried_forward");
      return item;
    }
    if (data.targetDate && data.targetDate < virtual.ctx.today) {
      item.state = "invalid";
      item.reasons.push("target_date_in_past");
      return item;
    }
    if (current === next) {
      item.state = "noop";
      item.reasons.push("already_recorded");
      return item;
    }
    if (data.status && planned.status === "completed") item.warnings.push("reopens_item");
    if (data.targetDate && outsidePlan({ ...planned, targetDate: data.targetDate }, plan)) item.warnings.push("target_date_outside_plan");
    item.params = {
      action: "roadmap.item.update",
      planId: plan.id,
      itemId: planned.id,
      ...(data.priority ? { priority: data.priority } : {}),
      ...(data.targetDate ? { targetDate: data.targetDate } : {}),
      ...(data.status ? { status: data.status } : {}),
      date: virtual.ctx.today,
      expected: { status: planned.status, title: planned.title, ...(planned.priority ? { priority: planned.priority } : {}), ...(planned.targetDate ? { targetDate: planned.targetDate } : {}) },
    };
    return item;
  },
  apply(ac, p) {
    const s = ac.store.getState();
    const plan = s.plans.find((x) => x.id === p.planId);
    const planned = plan?.items?.find((i) => i.id === p.itemId);
    if (!plan || !planned) throw new AdapterError("rejected_by_rules", "This item no longer exists.");
    if (p.status) s.setPlanItemStatus(p.planId, p.itemId, p.status);
    if (p.priority || p.targetDate) s.savePlanItem(p.planId, { ...planned, ...(p.status ? { status: p.status } : {}), ...(p.priority ? { priority: p.priority } : {}), ...(p.targetDate ? { targetDate: p.targetDate } : {}) });
    return { status: "written" };
  },
  holds(p, state) {
    const i = state.plans?.find((x) => x.id === p.planId)?.items?.find((x) => x.id === p.itemId);
    return Boolean(i && (!p.priority || i.priority === p.priority) && (!p.targetDate || i.targetDate === p.targetDate) && (!p.status || i.status === p.status));
  },
  touches: (p) => [{ recordKey: `plan:${p.planId}`, keys: [`items.${p.itemId}.priority`, `items.${p.itemId}.targetDate`, `items.${p.itemId}.status`, `items.${p.itemId}.completedAt`, `items.${p.itemId}.completedOn`, "updatedAt"] }],
  check(p) {
    const x = p as Partial<ParamsOf<"roadmap.item.update">>;
    return new Checks()
      .ok(isId(x.planId) && isId(x.itemId), "ids")
      .ok(Boolean(x.priority || x.targetDate || x.status), "nothing")
      .ok(x.priority === undefined || PLAN_PRIORITIES.includes(x.priority as PlanPriority), "priority")
      .ok(x.targetDate === undefined || isDay(x.targetDate), "date")
      .ok(x.status === undefined || (ITEM_STATUSES.includes(x.status as PlanItemStatus) && x.status !== "completed"), "status")
      .ok(isObj(x.expected), "expected").problems;
  },
};

/* ── goals ─────────────────────────────────────────────────── */

export const goalCreate: ModuleHandler<"goal.create"> = {
  action: "goal.create",
  module: "goals",
  fields: ["goals.goal.title", "goals.goal.horizon", "goals.goal.metric", "goals.goal.target", "goals.goal.deadline", "goals.goal.category", "goals.goal.linkedSubjectId"],
  writer: "upsertGoal (emptyGoal, goalForSave, validateGoal: the goal form's save)",
  order: 4,
  reconcile(change, data, virtual, request) {
    const item = blankItem(change);
    item.action = "goal.create";
    item.operation = "create";
    const ctx = virtual.ctx;
    if (!data.title || item.reasons.includes("missing_name")) return item;
    const metricPick = (data.metric ?? picked(change, "metric")) as GoalMetric | null;
    // PROJECT NEXUS: the Goal Studio's own reading of the same words (Project Intent's
    // recognizeIntent), so "run 30 km this week" is the same goal whether it is typed into the
    // form or said to Echo: what measures it, how much, over which period, for which subject.
    // The whole clause is read, so a period said before the goal's words ("my target this month is to …") counts.
    const read = metricPick ? null : (readGoalWords(change.source.text, ctx.today, ctx.records.subjects) ?? readGoalWords(data.title, ctx.today, ctx.records.subjects));
    // A number to reach with no measure the app can read is a hand-tracked goal.
    const metric: GoalMetric | null = metricPick ?? read?.metric ?? (data.target !== null ? "manual" : null);
    // A horizon said in words ("a weekly goal") or picked wins; one only worked out from a deadline gives way to
    // the Studio's reading, which keeps "by 31 December" as a goal measured from today to that day.
    const saidHorizon = /\b(daily|weekly|monthly|quarterly|long[ -]?term)\b/i.test(change.source.text);
    const horizon = ((saidHorizon ? data.horizon : null) ?? picked(change, "category") ?? read?.horizon ?? data.horizon ?? null) as GoalHorizon | null;
    // One category rule for the form and Echo: a run you track by hand is still a Health goal.
    const category = (data.category as GoalCategory | null) ?? (metric ? categoryForGoal(metric, data.title) : null);
    const targetPick = picked(change, "target");
    const measured = Boolean(read && metric === read.metric);
    const target =
      targetPick !== null && Number.isFinite(Number(targetPick)) && Number(targetPick) > 0
        ? Number(targetPick)
        : measured
          ? (read!.target ?? null)
          : data.target;
    const deadline = data.deadline ?? (read && metric === read.metric ? read.deadline : null);
    const subjectId = data.subjectId ?? (read && metric === read.metric ? read.subjectId : null);
    const goal: Goal = {
      ...emptyGoal({ id: echoRecordId("g", request, change), createdOn: ctx.today }),
      title: data.title,
      horizon: horizon ?? "Weekly",
      metric: metric ?? "manual",
      category: category ?? "Personal",
      target: target ?? undefined,
      unit: read && metric === read.metric ? "" : (data.unit ?? ""),
      ...(deadline ? { deadline } : {}),
      ...(subjectId ? { linkedSubjectId: subjectId } : {}),
    };
    const saved = goalForSave(goal);
    if (saved.target === undefined) delete saved.target;
    item.recordKey = item.writeGroup = `goal:${saved.id}`;
    item.scopes = [`goal-new:${normName(saved.title)}`];
    item.proposed = recordValue(saved.title, [
      field("goals.goal.title", "Goal", saved.title),
      field("goals.goal.category", "Category", saved.category ?? "", data.category ? "said" : "derived"),
      field("goals.goal.horizon", "Horizon", saved.horizon, data.horizon ? (change.source.text.match(/\b(daily|weekly|monthly|quarterly|long[ -]?term)\b/i) ? "said" : "derived") : "said"),
      metric ? field("goals.goal.metric", "Measured by", metricDef(metric).label, metricPick ? "said" : "derived") : null,
      // Where its progress will come from, so the review says it tracks itself before it is saved.
      metric && metric !== "manual" && metric !== "milestones" ? field("goals.goal.metric", "Updates from", `${metricDef(metric).source}, automatically`, "derived") : null,
      saved.target !== undefined ? field("goals.goal.target", "Target", targetText(saved.target, saved.unit || (metric ? metricDef(metric).unit : ""))) : null,
      saved.deadline ? field("goals.goal.deadline", "Deadline", saved.deadline) : null,
    ]);
    if (ctx.records.goals.some((g) => g.status === "Active" && normName(g.title) === normName(saved.title)) || virtual.created.has(`goal:${normName(saved.title)}`)) {
      item.state = ctx.records.goals.some((g) => normName(g.title) === normName(saved.title)) ? "noop" : "duplicate";
      item.reasons.push(item.state === "noop" ? "already_exists" : "duplicate_in_request");
      return item;
    }
    if (!metric) {
      item.state = "needs_info";
      item.reasons.push("missing_metric");
      item.options.push({ id: `${change.key}:metric:manual`, label: "Track it by hand: you update the figure as you go", choice: { kind: "value", name: "metric", value: "manual" } });
      return item;
    }
    if (!horizon) {
      item.state = "needs_info";
      item.reasons.push("missing_period");
      item.options.push(...HORIZONS.map((h) => ({ id: `${change.key}:horizon:${h}`, label: h, choice: { kind: "value" as const, name: "category" as const, value: h } })));
      return item;
    }
    // A goal that measures itself needs the amount it aims for: asked, with the Studio's suggestion, never assumed.
    if (measured && saved.target === undefined) {
      item.state = "needs_info";
      item.reasons.push("missing_value");
      const unit = metricDef(metric).unit;
      if (read!.suggested !== null) item.options.push({ id: `${change.key}:target:${read!.suggested}`, label: `Aim for ${read!.suggested} ${unit}`, choice: { kind: "value", name: "target", value: String(read!.suggested) } });
      return item;
    }
    const errors = validateGoal(saved, ctx.today, true);
    if (errors.deadline) {
      item.state = "invalid";
      item.reasons.push("deadline_in_past");
      return item;
    }
    if (Object.keys(errors).length) {
      item.state = "invalid";
      item.reasons.push(errors.subject ? "missing_subject" : "value_out_of_range");
      return item;
    }
    item.downstream = [{ module: "goals", effect: "performance_review_figures" }, { module: "goals", effect: "coach_evidence" }];
    item.params = { action: "goal.create", goal: saved };
    return item;
  },
  commit(p, virtual) {
    virtual.created.add(`goal:${normName(p.goal.title)}`);
  },
  apply(ac, p) {
    const s = ac.store.getState();
    if (s.goals.some((g) => g.id === p.goal.id)) return { status: "already_there" };
    s.upsertGoal(p.goal);
    return { status: "written" };
  },
  holds(p, state) {
    const g = state.goals?.find((x) => x.id === p.goal.id);
    return Boolean(g && g.title === p.goal.title && g.metric === p.goal.metric && g.target === p.goal.target && g.deadline === p.goal.deadline && g.status === "Active");
  },
  touches: (p) => [{ recordKey: `goal:${p.goal.id}`, keys: "new" }],
  check(p) {
    const g = (p as Partial<ParamsOf<"goal.create">>).goal as Partial<Goal> | undefined;
    return new Checks()
      .ok(isObj(g) && isId(g.id) && isText(g.title, 120), "goal")
      .ok(g?.status === "Active", "status")
      .ok(g && HORIZONS.includes(g.horizon as GoalHorizon), "horizon")
      .ok(g?.category === undefined || GOAL_CATEGORIES.includes(g.category), "category")
      .ok(g?.target === undefined || isNum(g.target, 0, 1e6), "target")
      .ok(g?.deadline === undefined || isDay(g.deadline), "deadline").problems;
  },
};

export const goalUpdate: ModuleHandler<"goal.update"> = {
  action: "goal.update",
  module: "goals",
  fields: ["goals.goal.target", "goals.goal.deadline", "goals.goal.status", "goals.note"],
  writer: "upsertGoal (goalForSave), setGoalStatus, addGoalNote",
  order: 4,
  reconcile(change, data, virtual) {
    const item = blankItem(change);
    item.action = "goal.update";
    item.operation = "replace";
    const goal = data.goalId ? virtual.ctx.records.goals.find((g) => g.id === data.goalId) : undefined;
    if (!data.goalId || item.reasons.length) return item;
    if (!goal) {
      item.state = "invalid";
      item.reasons.push("entity_missing");
      return item;
    }
    item.recordKey = item.writeGroup = `goal:${goal.id}`;
    const date = change.date?.kind === "date" ? change.date.date : virtual.ctx.today;
    if (data.note) {
      item.operation = "append";
      item.scopes = [`goal:${goal.id}|note`];
      item.proposed = shownText(data.note);
      if ((goal.notes ?? []).some((n) => n.date === date && n.text.trim() === data.note)) {
        item.state = "noop";
        item.reasons.push("already_recorded");
        return item;
      }
      item.params = { action: "goal.update", goalId: goal.id, note: { text: data.note, date } };
      return item;
    }
    if (data.status) {
      item.scopes = [`goal:${goal.id}|status`];
      item.existing = recordValue(goal.title, [field("goals.goal.status", "Status", goal.status, "existing")]);
      item.proposed = recordValue(goal.title, [field("goals.goal.status", "Status", data.status)]);
      if (goal.status === data.status) {
        item.state = "noop";
        item.reasons.push(data.status === "Completed" ? "already_completed" : "already_recorded");
        return item;
      }
      item.downstream = [{ module: "goals", effect: "performance_review_figures" }];
      item.params = { action: "goal.update", goalId: goal.id, status: data.status };
      return item;
    }
    if (data.deadline) {
      item.scopes = [`goal:${goal.id}|deadline`];
      item.existing = recordValue(goal.title, [field("goals.goal.deadline", "Deadline", goal.deadline ?? "none", "existing")]);
      item.proposed = recordValue(goal.title, [field("goals.goal.deadline", "Deadline", data.deadline)]);
      if (goal.deadline === data.deadline) {
        item.state = "noop";
        item.reasons.push("already_recorded");
        return item;
      }
      if (Object.keys(validateGoal({ ...goal, deadline: data.deadline }, virtual.ctx.today, false)).length || data.deadline < virtual.ctx.today) {
        item.state = "invalid";
        item.reasons.push("deadline_in_past");
        return item;
      }
      item.params = { action: "goal.update", goalId: goal.id, deadline: data.deadline };
      return item;
    }
    // A new target.
    item.scopes = [`goal:${goal.id}|target`];
    item.unit = "count";
    item.existing = recordValue(goal.title, [field("goals.goal.target", "Target", goal.target !== undefined ? `${goal.target}${goal.unit ? ` ${goal.unit}` : ""}` : "none", "existing")]);
    if (data.target === null) return item;
    const def = metricDef(goal.metric);
    if (def.id === "milestones") {
      item.state = "invalid";
      item.reasons.push("derived_field_not_written");
      return item;
    }
    const unit = (goal.unit ?? def.unit ?? "").toLowerCase();
    if (data.unit && unit && !sameUnit(unit, data.unit)) {
      item.state = "needs_info";
      item.reasons.push("ambiguous_unit");
      return item;
    }
    item.proposed = recordValue(goal.title, [field("goals.goal.target", "Target", `${data.target}${goal.unit ? ` ${goal.unit}` : data.unit ? ` ${data.unit}` : ""}`)]);
    if (goal.target === data.target) {
      item.state = "noop";
      item.reasons.push("already_recorded");
      return item;
    }
    if (goal.target !== undefined && ((data.direction === "up" && data.target < goal.target) || (data.direction === "down" && data.target > goal.target))) {
      item.state = "conflicting";
      item.reasons.push("conflicting_values");
      return item;
    }
    if (goal.target !== undefined && data.target < goal.target) item.warnings.push("lowers_target");
    if (Object.keys(validateGoal({ ...goal, target: data.target }, virtual.ctx.today, false)).length) {
      item.state = "invalid";
      item.reasons.push("value_out_of_range");
      return item;
    }
    if (def.id !== "manual") item.warnings.push("form_default_used");
    item.params = { action: "goal.update", goalId: goal.id, target: data.target, ...(data.unit && !goal.unit ? { unit: data.unit } : {}) };
    return item;
  },
  apply(ac, p) {
    const s = ac.store.getState();
    const goal = s.goals.find((g) => g.id === p.goalId);
    if (!goal) throw new AdapterError("rejected_by_rules", "This goal no longer exists.");
    if (p.note) s.addGoalNote(p.goalId, p.note.text, p.note.date);
    if (p.status) s.setGoalStatus(p.goalId, p.status);
    if (p.target !== undefined || p.deadline !== undefined) s.upsertGoal(goalForSave({ ...goal, ...(p.target !== undefined ? { target: p.target } : {}), ...(p.unit !== undefined ? { unit: p.unit } : {}), ...(p.deadline !== undefined ? { deadline: p.deadline } : {}) }));
    return { status: "written" };
  },
  holds(p, state) {
    const g = state.goals?.find((x) => x.id === p.goalId);
    if (!g) return false;
    if (p.note && !(g.notes ?? []).some((n) => n.date === p.note!.date && n.text === p.note!.text)) return false;
    if (p.status && g.status !== p.status) return false;
    if (p.target !== undefined && g.target !== p.target) return false;
    if (p.deadline !== undefined && g.deadline !== p.deadline) return false;
    return true;
  },
  touches: (p) => [{ recordKey: `goal:${p.goalId}`, keys: ["target", "unit", "deadline", "status", "completedOn", "notes+*"] }],
  // upsertGoal stamps completedOn from the device's clock.
  stampsDeviceDay: (p) => p.status === "Completed",
  check(p) {
    const x = p as Partial<ParamsOf<"goal.update">>;
    return new Checks()
      .ok(isId(x.goalId), "goal")
      .ok([x.target, x.deadline, x.status, x.note].filter((v) => v !== undefined).length === 1, "one_change")
      .ok(x.target === undefined || isNum(x.target, 0, 1e6), "target")
      .ok(x.deadline === undefined || isDay(x.deadline), "deadline")
      .ok(x.status === undefined || ["Active", "Completed", "Missed", "Paused"].includes(x.status as GoalStatus), "status")
      .ok(x.note === undefined || (isText(x.note.text, 2000) && isDay(x.note.date)), "note").problems;
  },
};

function sameUnit(a: string, b: string): boolean {
  const norm = (u: string) => u.toLowerCase().replace(/s$/, "").replace(/^hr$|^hour$|^h$/, "hr").replace(/^min(ute)?$/, "min").replace(/^pg$|^page$/, "page");
  return norm(a) === norm(b);
}

export const goalLinkDay: ModuleHandler<"goal.link.day"> = {
  action: "goal.link.day",
  module: "goals",
  fields: ["goals.journalDates"],
  writer: "setGoalJournalDates (applyGoalLinks: the day added, nothing else changed)",
  order: 4,
  reconcile(change, data, virtual) {
    const item = blankItem(change);
    item.action = "goal.link.day";
    item.operation = "create";
    const goal = data.goalId ? virtual.ctx.records.goals.find((g) => g.id === data.goalId) : undefined;
    const date = change.date?.kind === "date" ? change.date.date : null;
    if (!data.goalId || !date || item.reasons.length) return item;
    if (!goal) {
      item.state = "invalid";
      item.reasons.push("entity_missing");
      return item;
    }
    item.recordKey = item.writeGroup = `goal:${goal.id}`;
    item.scopes = [`goal:${goal.id}|day:${date}`];
    item.proposed = recordValue(goal.title, [field("goals.journalDates", "Journal day", date)]);
    if (!virtual.ctx.records.journal.some((j) => j.date === date)) {
      item.state = "invalid";
      item.reasons.push("entity_missing" as ReasonCode);
      return item;
    }
    if ((goal.journalDates ?? []).includes(date)) {
      item.state = "noop";
      item.reasons.push("already_recorded");
      return item;
    }
    item.params = { action: "goal.link.day", goalId: goal.id, date };
    return item;
  },
  apply(ac, p) {
    const s = ac.store.getState();
    const goal = s.goals.find((g) => g.id === p.goalId);
    if (!goal) throw new AdapterError("rejected_by_rules", "This goal no longer exists.");
    if ((goal.journalDates ?? []).includes(p.date)) return { status: "already_there" };
    s.setGoalJournalDates(p.goalId, [...(goal.journalDates ?? []), p.date]);
    return { status: "written" };
  },
  holds: (p, state) => Boolean(state.goals?.find((g) => g.id === p.goalId)?.journalDates?.includes(p.date)),
  touches: (p) => [{ recordKey: `goal:${p.goalId}`, keys: ["journalDates"] }],
  check(p) {
    const x = p as Partial<ParamsOf<"goal.link.day">>;
    return new Checks().ok(isId(x.goalId), "goal").ok(isDay(x.date), "date").problems;
  },
};

export type { WorkItem };
