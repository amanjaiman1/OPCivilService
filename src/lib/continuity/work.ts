import type { ISODate, PlanItem, PlanItemStatus, PlanPriority, RoadmapPlan } from "../types";
import { formatDate } from "../utils";
import { subjectLearning } from "./learning";
import { continuation, lastRecorded, revisionPlannedAs, revisionWorkload, roadmapCommitments, subjectById, type DueRevision } from "./selectors";
import type { PlanWindow, UnitEstimate } from "./capacity";
import type { ContextSnapshot, EvidenceRef } from "./types";

/* ════════════════════════════════════════════════════════════════
   ECHO CONTINUITY · HORIZON — the work there is to plan
   Steps 1–3 and 6 of allocation, from the canonical records only:

   1. what is unfinished and in reach: revisions due by the period's end
      (the schedule's own buckets), open Roadmap activities on the
      current plans (dated in the period or overdue; undated ones on
      this week's plan only), the topic being learnt, and, when the
      student asks to finish a subject, its topics not yet completed;
   2. never completed, deferred, archived, carried-forward or objective
      items, topics no longer in the syllabus, or a past week's plan;
   3. one task per piece of work: a revision the Roadmap names in so
      many words is one task with both records; a planned activity
      naming a topic is that topic's task;
   6. a duration only from the student: what they said, or the median
      of the revision sessions they recorded with minutes. Nothing is
      guessed from a subject's or a topic's name; a task without one is
      listed, counted and asked about, never timed.
   ════════════════════════════════════════════════════════════════ */

export interface Estimates {
  /** Minutes one revision takes, as the student said. */
  revision?: number;
  /** Minutes to study one topic to completion, as the student said. */
  topic?: number;
  /** Minutes for particular Roadmap activities, by item id. */
  items?: Readonly<Record<string, number>>;
  /** Minutes per unit of a goal (a page, an answer), by goal id. */
  perUnit?: Readonly<Record<string, number>>;
}

export const NO_ESTIMATES: Estimates = Object.freeze({});

export type TaskKind = "revision" | "planned" | "topic";

export interface PlanTask {
  /** `rev:<item>`, `item:<plan>:<item>`, `topic:<topic>`. */
  id: string;
  kind: TaskKind;
  title: string;
  subjectId?: string;
  topicId?: string;
  /** The revision item behind it. */
  revisionItemId?: string;
  revisionDue?: ISODate;
  /** The Roadmap activity behind it. */
  plan?: { planId: string; itemId: string; title: string; status: PlanItemStatus; targetDate?: ISODate; position: number; priority?: PlanPriority };
  /** The Phase 01 priority class: 1 due or dated, 2 committed this week, 4 continuing what's being learnt. */
  class: 1 | 2 | 4;
  /** The day it's due or planned for (for ordering). */
  date?: ISODate;
  overdueDays: number;
  /** Planned by the student for this day: it stays there. */
  fixedDate?: ISODate;
  /** It isn't worth doing before this day (an upcoming revision's due day). */
  earliest?: ISODate;
  /** It belongs no later than this day (an undated activity on this week's plan). */
  latest?: ISODate;
  /** Work that can wait without missing anything dated. */
  optional: boolean;
  estimate: UnitEstimate | null;
  /** Why it's in the plan, in plain words. */
  reason: string;
  /** The student's own plan disagrees with the schedule. */
  conflict?: string;
  evidence: EvidenceRef[];
}

export interface TaskScope {
  period: PlanWindow;
  revisions: boolean;
  planned: boolean;
  /** The topic being learnt (from the last day recorded). */
  continuation: boolean;
  /** Only this subject's work; with `topics`, its topics not yet completed. */
  subjectId?: string;
  topics?: boolean;
}

const words = (s: string) => ` ${s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim()} `;
const PRIORITY_RANK = { High: 0, Medium: 1, Low: 2 } as const;

/** The median of the revision sessions the journal recorded with minutes, when there are at least three. */
export function recordedRevisionMinutes(ctx: ContextSnapshot): { minutes: number; sessions: number } | null {
  const mins: number[] = [];
  for (const e of ctx.records.journal) {
    if (e.date > ctx.day.today) continue;
    for (const s of e.revisionSessions ?? []) if (typeof s.minutes === "number" && Number.isFinite(s.minutes) && s.minutes > 0 && s.minutes <= 600) mins.push(s.minutes);
  }
  if (mins.length < 3) return null;
  mins.sort((a, b) => a - b);
  const mid = Math.floor(mins.length / 2);
  const median = mins.length % 2 ? mins[mid] : (mins[mid - 1] + mins[mid]) / 2;
  return { minutes: Math.round(median), sessions: mins.length };
}

/** How long one revision takes: what the student said, else their recorded sessions' median, else unknown. */
export function revisionEstimate(ctx: ContextSnapshot, estimates: Estimates): UnitEstimate | null {
  if (estimates.revision && estimates.revision > 0) return { minutes: estimates.revision, provenance: "estimate", basis: "you said" };
  const r = recordedRevisionMinutes(ctx);
  return r ? { minutes: r.minutes, provenance: "recorded", basis: `the middle of the ${r.sessions} revision sessions your journal records with minutes` } : null;
}

const said = (minutes: number | undefined): UnitEstimate | null => (minutes && minutes > 0 ? { minutes, provenance: "estimate", basis: "you said" } : null);

function planEvidence(ctx: ContextSnapshot, plan: RoadmapPlan, item: PlanItem): EvidenceRef {
  return {
    source: { collection: "plans", id: plan.id },
    entity: { kind: "planItem", id: item.id, label: item.title },
    ...(item.targetDate ? { date: item.targetDate } : {}),
    basis: item.targetDate ? `Roadmap: planned for ${formatDate(item.targetDate)}, ${item.status === "inProgress" ? "in progress" : "not started"}` : "Roadmap: on this week's plan, no date set",
    provenance: ctx.sync.provenance,
    current: true,
    href: `/roadmap?plan=${plan.id}&item=${item.id}`,
  };
}

function revisionEvidence(ctx: ContextSnapshot, item: { id: string; nextDue: ISODate }, topic: string, subjectName: string, topicId: string | null): EvidenceRef {
  const overdue = item.nextDue < ctx.day.today;
  return {
    source: { collection: "revisions", id: item.id },
    entity: topicId ? { kind: "topic", id: topicId, label: topic } : { kind: "revision", id: item.id, label: topic },
    date: item.nextDue,
    basis: overdue ? `Revision Tracker: due ${formatDate(item.nextDue)} (${subjectName})` : item.nextDue === ctx.day.today ? `Revision Tracker: due today (${subjectName})` : `Revision Tracker: due ${formatDate(item.nextDue)} (${subjectName})`,
    provenance: ctx.sync.provenance,
    current: true,
    href: "/revision",
  };
}

/** The work in reach for a period, one task per piece of work, most pressing first. */
export function collectTasks(ctx: ContextSnapshot, scope: TaskScope, estimates: Estimates): PlanTask[] {
  if (ctx.phase === "loading") return [];
  const today = ctx.day.today;
  const end = scope.period.end;
  const inSubject = (subjectId: string | undefined) => !scope.subjectId || subjectId === scope.subjectId;
  const tasks: PlanTask[] = [];
  const revEstimate = revisionEstimate(ctx, estimates);

  // 1. Revisions: due and overdue (the schedule's buckets), then those falling due by the period's end.
  const work = revisionWorkload(ctx);
  const upcoming: DueRevision[] = work.upcoming
    .filter((u) => u.item.nextDue <= end)
    .map((u) => ({ item: u.item, topicId: u.item.topicId ?? null, topic: u.topic, subjectId: u.item.subjectId, subjectName: u.subjectName, bucket: "dueToday" as const, overdueDays: 0 }));
  const revisions = scope.revisions ? [...work.due, ...upcoming].filter((d) => inSubject(d.subjectId)) : [];
  const byItem = new Map<string, PlanTask>();
  for (const d of revisions) {
    const due = d.item.nextDue;
    const later = due > today;
    const t: PlanTask = {
      id: `rev:${d.item.id}`,
      kind: "revision",
      title: `Revise ${d.topic}`,
      subjectId: d.subjectId,
      ...(d.topicId ? { topicId: d.topicId } : {}),
      revisionItemId: d.item.id,
      revisionDue: due,
      class: 1,
      date: due,
      overdueDays: d.overdueDays,
      ...(later ? { earliest: due } : {}),
      optional: false,
      estimate: revEstimate,
      reason: d.bucket === "overdue" && !later ? `Due in your revision schedule since ${formatDate(due)}.` : later ? `Due in your revision schedule on ${formatDate(due)}.` : "Due today in your revision schedule.",
      evidence: [revisionEvidence(ctx, d.item, d.topic, d.subjectName, d.topicId)],
    };
    tasks.push(t);
    byItem.set(d.item.id, t);
  }

  // 2. The Roadmap's open activities on the current plans.
  if (scope.planned) {
    const commitments = roadmapCommitments(ctx).open;
    for (const c of commitments) {
      const { plan, item } = c;
      if (item.kind !== "activity") continue;
      if (item.targetDate && item.targetDate > end) continue;
      const ref = { planId: plan.id, itemId: item.id, title: item.title, status: item.status, ...(item.targetDate ? { targetDate: item.targetDate } : {}), position: c.position, ...(item.priority ? { priority: item.priority } : {}) };
      // 3. A revision the plan names in so many words is that revision's task, with both records.
      const named = revisions.length ? revisionPlannedAs(item, revisions) : null;
      const twin = named ? byItem.get(named.item.id) : undefined;
      if (twin && !twin.plan) {
        twin.plan = ref;
        twin.evidence.push(planEvidence(ctx, plan, item));
        if (item.targetDate && item.targetDate >= today) {
          twin.fixedDate = item.targetDate;
          // Planned later than it falls due. An overdue revision planned for today is as soon as it can be: no conflict.
          if (twin.revisionDue && item.targetDate > today && twin.revisionDue < item.targetDate) twin.conflict = `You planned “${item.title}” for ${formatDate(item.targetDate)}; your revision schedule has it due ${twin.revisionDue < today ? `since ${formatDate(twin.revisionDue)}` : formatDate(twin.revisionDue)}.`;
        }
        if (estimates.items?.[item.id]) twin.estimate = said(estimates.items[item.id]);
        continue;
      }
      if (!inSubject(item.subjectId)) continue;
      const overdue = c.due === "overdue";
      const dated = c.due === "today" || c.due === "later";
      tasks.push({
        id: `item:${plan.id}:${item.id}`,
        kind: "planned",
        title: item.title,
        ...(item.subjectId ? { subjectId: item.subjectId } : {}),
        plan: ref,
        class: overdue || c.due === "today" ? 1 : 2,
        ...(item.targetDate ? { date: item.targetDate } : {}),
        overdueDays: overdue && item.targetDate ? Math.max(0, Math.round((Date.parse(today) - Date.parse(item.targetDate)) / 86_400_000)) : 0,
        ...(dated ? { fixedDate: item.targetDate } : {}),
        ...(c.due === "undated" ? { latest: c.plan.end < end ? c.plan.end : end } : {}),
        optional: c.due === "undated",
        estimate: said(estimates.items?.[item.id]),
        reason: overdue ? `Planned on your Roadmap for ${formatDate(item.targetDate!)} and still open.` : dated ? `Planned on your Roadmap for ${item.targetDate === today ? "today" : formatDate(item.targetDate!)}.` : "On this week's Roadmap plan, with no date set.",
        evidence: [planEvidence(ctx, plan, item)],
      });
    }
  }

  // 4. The topic being learnt, and a subject's topics when the student asks to finish them.
  const topicTasks: { subjectId: string; topicId: string; name: string; why: string; position: number; inProgress: boolean }[] = [];
  if (scope.topics && scope.subjectId) {
    const s = subjectLearning(ctx, scope.subjectId);
    for (const t of s?.topics ?? []) if (t.state === "inProgress" || t.state === "notStarted") topicTasks.push({ subjectId: t.subjectId, topicId: t.topicId, name: t.name, why: t.state === "inProgress" ? "Marked Learning in Subject Progress." : `Not started yet in your ${s!.name} syllabus.`, position: t.position, inProgress: t.state === "inProgress" });
    topicTasks.sort((a, b) => Number(b.inProgress) - Number(a.inProgress) || a.position - b.position);
  } else if (scope.continuation) {
    const { today: t, last } = lastRecorded(ctx);
    const c = continuation(ctx, t ?? last);
    if (c?.topic && inSubject(c.subjectId)) topicTasks.push({ subjectId: c.subjectId, topicId: c.topic.id, name: c.topic.name, why: c.topic.why === "inProgress" ? `In progress in ${c.subjectName}, the subject you last recorded.` : `Next in your ${c.subjectName} list, the subject you last recorded.`, position: 0, inProgress: c.topic.why === "inProgress" });
  }
  for (const t of topicTasks) {
    // A planned activity naming the topic already stands for it.
    const planned = tasks.find((x) => x.kind === "planned" && (!x.subjectId || x.subjectId === t.subjectId) && words(x.title).includes(words(t.name)) && words(t.name).trim().length > 2);
    if (planned) {
      planned.topicId = t.topicId;
      // Studying the topic is what the activity is: the time the student gave for a topic is its time, unless they gave it one of its own.
      if (!planned.estimate) planned.estimate = said(estimates.topic);
      continue;
    }
    const subjectName = subjectById(ctx, t.subjectId)?.name ?? "";
    tasks.push({
      id: `topic:${t.topicId}`,
      kind: "topic",
      title: `Study ${t.name}`,
      subjectId: t.subjectId,
      topicId: t.topicId,
      class: 4,
      overdueDays: 0,
      optional: true,
      estimate: said(estimates.topic),
      reason: t.why,
      evidence: [{ source: { collection: "subjects", id: t.subjectId }, entity: { kind: "topic", id: t.topicId, label: t.name }, basis: `Subject Progress: ${t.inProgress ? "Learning" : "Untouched"} (${subjectName})`, provenance: ctx.sync.provenance, current: true, href: "/subjects" }],
    });
  }

  return tasks.sort(compareTasks);
}

/**
 * Work the student dated for a day outside the period stays on that day, so it isn't the period's to plan:
 * a revision planned for today is not part of tomorrow's plan, and one planned for Friday is not part of today's.
 */
export function datedElsewhere(tasks: readonly PlanTask[], period: PlanWindow): { inPeriod: PlanTask[]; elsewhere: PlanTask[] } {
  const inPeriod: PlanTask[] = [];
  const elsewhere: PlanTask[] = [];
  for (const t of tasks) (t.fixedDate && (t.fixedDate < period.start || t.fixedDate > period.end) ? elsewhere : inPeriod).push(t);
  return { inPeriod, elsewhere };
}

/** Phase 01's order: class, then the earlier date (the longest overdue first), the plan's priority, its order, the id. */
export function compareTasks(a: PlanTask, b: PlanTask): number {
  if (a.class !== b.class) return a.class - b.class;
  const ad = a.date ?? "9999-12-31";
  const bd = b.date ?? "9999-12-31";
  if (ad !== bd) return ad.localeCompare(bd);
  if (a.overdueDays !== b.overdueDays) return b.overdueDays - a.overdueDays;
  const ap = PRIORITY_RANK[a.plan?.priority ?? "Medium"];
  const bp = PRIORITY_RANK[b.plan?.priority ?? "Medium"];
  if (ap !== bp) return ap - bp;
  const apos = a.plan?.position ?? 0;
  const bpos = b.plan?.position ?? 0;
  if (apos !== bpos) return apos - bpos;
  return a.id.localeCompare(b.id);
}

/** The week plan a day belongs to, when the Roadmap has one. */
export function weekPlanFor(ctx: ContextSnapshot, date: ISODate): RoadmapPlan | undefined {
  return ctx.records.plans.filter((p) => p.level === "week" && p.start <= date && date <= p.end).sort((a, b) => b.start.localeCompare(a.start))[0];
}
