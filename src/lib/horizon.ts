import type { ISODate, PlanItem, PlanItemKind, PlanLevel, RoadmapPlan } from "./types";
import {
  LEVEL_NOUN,
  LIMITS,
  activePlans,
  addDays,
  addMonths,
  blankItem,
  blankPlan,
  carryable,
  currentPlans,
  daysOf,
  descendantIds,
  formatDay,
  formatDayShort,
  formatSpan,
  isArchived,
  isCarried,
  isISODate,
  isMonthKey,
  milestonesOf,
  monthKeyOf,
  monthLabel,
  monthName,
  monthsBetween,
  nextPeriodStart,
  nextPlanOf,
  ownCounts,
  periodLabel,
  planName,
  recordedBetween,
  rollupCounts,
  suggestedParent,
  tidyPlan,
  timingOf,
  weekEnd,
  weekSlots,
  weekStartOf,
  type ExecutionCounts,
  type Recorded,
} from "./roadmap";
import type { JournalEntry } from "./types";
import { daysBetween, fromISODate } from "./utils";

/* ════════════════════════════════════════════════════════════════
   PROJECT HORIZON — the Roadmap's views and decisions, without React
   Envision. Plan. Execute. Review. Evolve. Five views, one at a time,
   each with a place in the address so the back button works:

     /roadmap                         the Journey: where you are going,
                                      where you are now, the next step
     /roadmap?tab=plans[&level=…]     My plans: every plan, found again
     /roadmap?new=week[&start=…]      the Planning Studio, a new plan
     /roadmap?edit=<id>               the Planning Studio, changing one
     /roadmap?plan=<id>[&item=…]      a plan to work through
     /roadmap?plan=<id>&view=review   looking back on it

   The older addresses still open what they opened (tab=years|months|
   weeks|find, overdue=1, new=…&start=…&month=…). Nothing here writes a
   record: these are pure readings of the plans (lib/roadmap.ts keeps the
   rules) and of what the Studio holds, so they can be tested.
   ════════════════════════════════════════════════════════════════ */

/* ── the views ───────────────────────────────────────────────────── */

export type LevelFilter = PlanLevel | "all";

/** What the Planning Studio opens for. */
export interface StudioRequest {
  mode: "new" | "edit";
  /** Editing: the plan. */
  planId?: string;
  /** New: the level chosen already (Step 1 still shows it unless a period was chosen too). */
  level?: PlanLevel;
  start?: ISODate;
  month?: string;
  year?: number;
  /** A parent to start with; null means on its own; absent means suggested from the dates. */
  parentId?: string | null;
  /** New week: offer the unfinished work of this plan (left unticked: it moves only if chosen). */
  carryFrom?: string;
}

export type HorizonView =
  | { kind: "journey" }
  | { kind: "library"; level: LevelFilter; find: boolean; overdue: boolean }
  | { kind: "studio"; request: StudioRequest }
  /** `add`: open with the new-activity field ready. `carry`: open with Carry forward. Both only as it opens. */
  | { kind: "plan"; planId: string; item?: string; add?: boolean; carry?: boolean }
  | { kind: "review"; planId: string };

const LEVEL_SET = new Set<string>(["year", "month", "week"]);
const LEGACY_TABS: Record<string, PlanLevel> = { years: "year", months: "month", weeks: "week" };

export function parseView(q: URLSearchParams): HorizonView {
  const edit = q.get("edit");
  if (edit) return { kind: "studio", request: { mode: "edit", planId: edit } };
  const fresh = q.get("new");
  if (fresh) {
    const start = q.get("start");
    const month = q.get("month");
    const year = q.get("year");
    const parent = q.get("parent");
    const carry = q.get("carry");
    return {
      kind: "studio",
      request: {
        mode: "new",
        ...(LEVEL_SET.has(fresh) ? { level: fresh as PlanLevel } : {}),
        ...(isISODate(start) ? { start } : {}),
        ...(isMonthKey(month) ? { month } : {}),
        ...(year && /^\d{4}$/.test(year) ? { year: Number(year) } : {}),
        ...(parent ? { parentId: parent === "none" ? null : parent } : {}),
        ...(carry ? { carryFrom: carry } : {}),
      },
    };
  }
  const plan = q.get("plan");
  if (plan) {
    if (q.get("view") === "review") return { kind: "review", planId: plan };
    const item = q.get("item");
    return { kind: "plan", planId: plan, ...(item ? { item } : {}), ...(q.get("add") === "1" ? { add: true } : {}), ...(q.get("carry") === "1" ? { carry: true } : {}) };
  }
  const tab = q.get("tab");
  // Own keys only: "toString" and the like aren't tabs.
  const legacy = tab && Object.prototype.hasOwnProperty.call(LEGACY_TABS, tab) ? LEGACY_TABS[tab] : undefined;
  if (tab && (tab === "plans" || tab === "find" || legacy)) {
    const level = q.get("level");
    return {
      kind: "library",
      level: legacy ?? (level && LEVEL_SET.has(level) ? (level as PlanLevel) : "all"),
      find: tab === "find",
      overdue: q.get("overdue") === "1",
    };
  }
  return { kind: "journey" };
}

export function viewHref(v: HorizonView): string {
  const q = new URLSearchParams();
  switch (v.kind) {
    case "journey":
      break;
    case "library":
      q.set("tab", v.find ? "find" : "plans");
      if (v.level !== "all") q.set("level", v.level);
      if (v.overdue) q.set("overdue", "1");
      break;
    case "studio": {
      const r = v.request;
      if (r.mode === "edit" && r.planId) q.set("edit", r.planId);
      else {
        q.set("new", r.level ?? "any");
        if (r.start) q.set("start", r.start);
        if (r.month) q.set("month", r.month);
        if (r.year) q.set("year", String(r.year));
        if (r.parentId !== undefined) q.set("parent", r.parentId ?? "none");
        if (r.carryFrom) q.set("carry", r.carryFrom);
      }
      break;
    }
    case "plan":
      q.set("plan", v.planId);
      if (v.item) q.set("item", v.item);
      if (v.add) q.set("add", "1");
      if (v.carry) q.set("carry", "1");
      break;
    case "review":
      q.set("plan", v.planId);
      q.set("view", "review");
      break;
  }
  const s = q.toString();
  return s ? `/roadmap?${s}` : "/roadmap";
}

/** One key per place, for remembering where the page was scrolled. */
export function viewKey(v: HorizonView): string {
  switch (v.kind) {
    case "library":
      return `library:${v.level}`;
    case "studio":
      return `studio:${v.request.mode}:${v.request.planId ?? v.request.level ?? ""}`;
    case "plan":
    case "review":
      return `${v.kind}:${v.planId}`;
    default:
      return v.kind;
  }
}

/* ── words ───────────────────────────────────────────────────────── */

export const LEVEL_TITLE: Record<PlanLevel, string> = { week: "The next 7 days", month: "A month", year: "A year" };

export const LEVEL_PROMISE: Record<PlanLevel, string> = {
  week: "Start with a few achievable activities.",
  month: "Build momentum towards something important.",
  year: "Give your bigger ambitions a direction.",
};

/** The planning levels in human words, for the first-time page. */
export const LEVEL_MEANING: Record<PlanLevel, string> = {
  week: "what I want to do",
  month: "what I want to achieve",
  year: "where I want to go",
};

/** Examples to start from. Never saved unless chosen, and then only as typed into the field. */
export const INTENTION_EXAMPLES: Record<PlanLevel, string[]> = {
  week: ["Finish five chapters of Modern History", "Revise fundamental rights", "Attempt two mock tests"],
  month: ["Complete the foundation of Indian Polity", "Strengthen answer-writing skills"],
  year: ["Complete the preparation foundation", "Finish the optional subject syllabus"],
};

export const ITEM_MEANING: Record<PlanItemKind, string> = {
  objective: "What you want to achieve.",
  activity: "The work you will actually do.",
  milestone: "An important point you want to reach.",
};

export const ITEM_NOUN: Record<PlanItemKind, { one: string; many: string }> = {
  activity: { one: "activity", many: "activities" },
  objective: { one: "objective", many: "objectives" },
  milestone: { one: "milestone", many: "milestones" },
};

export const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** "This week", "This month", "This year". */
export const THIS_LEVEL: Record<PlanLevel, string> = { week: "This week", month: "This month", year: "This year" };

/* ── a plan at a glance ──────────────────────────────────────────── */

export type PlanWhen = "current" | "upcoming" | "ended";

export interface PlanSummary {
  counts: ExecutionCounts;
  /** Counted with the plans under it. */
  rollup: boolean;
  when: PlanWhen;
  archived: boolean;
  parent?: RoadmapPlan;
  /** "This week · 4 days left", "Starts 7 Dec", "Ended 29 Nov 2026". Never "completed": a date passing finishes nothing. */
  whenLabel: string;
  /** "3 of 8 activities done", "Nothing planned yet". */
  workLabel: string;
  /** Planned work exists and every piece of it is done. */
  allDone: boolean;
  /** Objectives, activities and milestones together. */
  items: number;
}

export function whenLabel(plan: RoadmapPlan, today: ISODate): string {
  const t = timingOf(plan, today);
  if (t.state === "upcoming") return `Starts ${formatDayShort(plan.start)}${plan.start.slice(0, 4) !== today.slice(0, 4) ? ` ${plan.start.slice(0, 4)}` : ""}`;
  if (t.state === "ended") return `Ended ${formatDay(plan.end)}`;
  const left = t.daysLeft === 0 ? "last day" : `${t.daysLeft} day${t.daysLeft === 1 ? "" : "s"} left`;
  return `${THIS_LEVEL[plan.level]} · ${left}`;
}

export function workLabel(c: ExecutionCounts): string {
  if (c.total) return `${c.completed} of ${c.total} ${c.total === 1 ? "activity" : "activities"} done`;
  if (c.objectives) return `${c.objectivesDone} of ${c.objectives} ${c.objectives === 1 ? "objective" : "objectives"} done`;
  if (c.milestones) return `${c.milestonesDone} of ${c.milestones} ${c.milestones === 1 ? "milestone" : "milestones"} reached`;
  return "Nothing planned yet";
}

export function allWorkDone(c: ExecutionCounts): boolean {
  const items = c.total + c.objectives + c.milestones;
  return items > 0 && c.completed === c.total && c.objectivesDone === c.objectives && c.milestonesDone === c.milestones;
}

export function summarize(plans: RoadmapPlan[], plan: RoadmapPlan, today: ISODate): PlanSummary {
  const rollup = plan.level !== "week" && descendantIds(plans, plan.id).size > 0;
  const counts = rollup ? rollupCounts(plans, plan, today) : ownCounts(plans, plan, today);
  const t = timingOf(plan, today);
  return {
    counts,
    rollup,
    when: t.state,
    archived: isArchived(plans, plan),
    parent: plan.parentId ? plans.find((p) => p.id === plan.parentId) : undefined,
    whenLabel: whenLabel(plan, today),
    workLabel: workLabel(counts),
    allDone: allWorkDone(counts),
    items: counts.total + counts.objectives + counts.milestones,
  };
}

/* ── the Journey's picture ───────────────────────────────────────── */

export interface Station {
  level: PlanLevel;
  plan?: RoadmapPlan;
  summary?: PlanSummary;
  /** The period today sits in, planned or not. */
  period: string;
}

export interface JourneyPicture {
  week: Station;
  month: Station;
  year: Station;
  /** Only real links are drawn as one path: a week inside the month, a month inside the year. */
  links: { weekMonth: boolean; monthYear: boolean; weekYear: boolean };
  /** No plans at all: possibilities, not progress. */
  empty: boolean;
}

export function journeyPicture(plans: RoadmapPlan[], today: ISODate, weekStart: number): JourneyPicture {
  const now = currentPlans(plans, today);
  const ws = weekStartOf(today, weekStart);
  const station = (level: PlanLevel, plan: RoadmapPlan | undefined, period: string): Station => ({
    level,
    plan,
    summary: plan ? summarize(plans, plan, today) : undefined,
    period: plan ? periodLabel(plan) : period,
  });
  return {
    week: station("week", now.week, formatSpan(ws, weekEnd(ws))),
    month: station("month", now.month, monthLabel(monthKeyOf(today))),
    year: station("year", now.year, today.slice(0, 4)),
    links: {
      weekMonth: Boolean(now.week && now.month && now.week.parentId === now.month.id),
      monthYear: Boolean(now.month && now.year && now.month.parentId === now.year.id),
      weekYear: Boolean(now.week && now.year && now.week.parentId === now.year.id),
    },
    empty: plans.length === 0,
  };
}

/* ── your next step ──────────────────────────────────────────────── */

export type StepAction = HorizonView;

export interface NextStep {
  id: "first-plan" | "add-activity" | "continue-week" | "review-week" | "plan-next-week" | "open-week" | "review-last-week" | "plan-week";
  title: string;
  detail: string;
  /** Why this, when it isn't obvious. */
  reason?: string;
  label: string;
  action: StepAction;
  secondary?: { label: string; action: StepAction };
}

const openStatus = (i: PlanItem) => i.status === "notStarted" || i.status === "inProgress";

/**
 * The open activity to suggest next, and why it was chosen: an earlier date
 * first (today's or one that has gone by), then High priority, then your own
 * order. The reason is said, so it never reads as the one right answer.
 */
export function nextActivity(plans: RoadmapPlan[], plan: RoadmapPlan, today: ISODate): { item: PlanItem; why: string } | null {
  const open = (plan.items ?? []).filter((i) => i.kind === "activity" && openStatus(i) && !isCarried(plans, i));
  if (!open.length) return null;
  const dated = open.filter((i) => i.targetDate && i.targetDate <= today).sort((a, b) => a.targetDate!.localeCompare(b.targetDate!));
  if (dated.length) {
    const item = dated[0];
    return { item, why: item.targetDate === today ? "It's planned for today." : `It was planned for ${formatDayShort(item.targetDate!)} and is still open.` };
  }
  const high = open.find((i) => i.priority === "High");
  if (high) return { item: high, why: "It's marked High priority." };
  return { item: open[0], why: "It's the first open activity in your list." };
}

export function nextStep(plans: RoadmapPlan[], today: ISODate, weekStart: number): NextStep {
  if (!plans.length) {
    return {
      id: "first-plan",
      title: "Create your first plan",
      detail: "Start with the next 7 days: a few activities you can actually do.",
      label: "Create my first plan",
      action: { kind: "studio", request: { mode: "new" } },
    };
  }
  const live = activePlans(plans);
  const { week, month } = currentPlans(plans, today);
  const ws = weekStartOf(today, weekStart);
  const span = formatSpan(ws, weekEnd(ws));

  if (week) {
    const c = ownCounts(plans, week, today);
    const t = timingOf(week, today);
    const reviewed = Boolean(week.review?.reviewedAt);
    const nextWeek = nextPlanOf(plans, week);
    const planNext: StepAction = {
      kind: "studio",
      request: { mode: "new", level: "week", start: nextPeriodStart(week), ...(carryable(plans, week).length ? { carryFrom: week.id } : {}) },
    };
    if (c.total + c.objectives + c.milestones === 0) {
      return {
        id: "add-activity",
        title: "Add your first activity",
        detail: `“${planName(week)}” is ready. What will you actually do this week?`,
        label: "Add an activity",
        action: { kind: "plan", planId: week.id, add: true },
      };
    }
    if (t.daysLeft <= 1 && !reviewed) {
      return {
        id: "review-week",
        title: "Review this week",
        detail: `It ends ${t.daysLeft === 0 ? "today" : "tomorrow"}. See what you finished, and choose what to take forward.`,
        reason: "Suggested because this week's plan ends soon and hasn't been reviewed.",
        label: "Review this week",
        action: { kind: "review", planId: week.id },
      };
    }
    if (t.daysLeft <= 1 && reviewed && !nextWeek) {
      return {
        id: "plan-next-week",
        title: "Plan the next week",
        detail: `${formatSpan(nextPeriodStart(week), weekEnd(nextPeriodStart(week)))} has no plan yet.`,
        reason: "Suggested because this week is reviewed and ends soon.",
        label: "Plan next week",
        action: planNext,
      };
    }
    const next = nextActivity(plans, week, today);
    const openObjectives = (week.items ?? []).filter((i) => i.kind === "objective" && openStatus(i) && !isCarried(plans, i));
    if (next || openObjectives.length) {
      return {
        id: "continue-week",
        title: "Continue this week's plan",
        detail: next
          ? `${c.completed} of ${c.total} ${c.total === 1 ? "activity" : "activities"} done. Next: “${next.item.title}”.`
          : `${c.objectivesDone} of ${c.objectives} ${c.objectives === 1 ? "objective" : "objectives"} done.`,
        reason: next ? next.why : undefined,
        label: "Continue this week",
        action: { kind: "plan", planId: week.id, ...(next ? { item: next.item.id } : {}) },
      };
    }
    if (!reviewed) {
      return {
        id: "review-week",
        title: "Review this week",
        detail: "Everything you planned for this week is done or set aside. Look back while it's fresh.",
        label: "Review this week",
        action: { kind: "review", planId: week.id },
      };
    }
    if (!nextWeek) {
      return {
        id: "plan-next-week",
        title: "Plan the next week",
        detail: "This week is done and reviewed.",
        label: "Plan next week",
        action: planNext,
      };
    }
    return {
      id: "open-week",
      title: "This week is on track",
      detail: `This week is reviewed, and “${planName(nextWeek)}” is ready for next week.`,
      label: "Open this week",
      action: { kind: "plan", planId: week.id },
    };
  }

  // Nothing planned for this week.
  const last = live
    .filter((p) => p.level === "week" && p.end < today)
    .sort((a, b) => b.end.localeCompare(a.end))[0];
  const lastOpen = last ? carryable(plans, last) : [];
  const planThisWeek: StepAction = {
    kind: "studio",
    request: { mode: "new", level: "week", start: ws, ...(last && lastOpen.length ? { carryFrom: last.id } : {}) },
  };
  if (last && !last.review?.reviewedAt && (last.items?.length ?? 0) > 0 && daysBetween(last.end, today) <= 7) {
    return {
      id: "review-last-week",
      title: "Review your completed week",
      detail: `“${planName(last)}” ended on ${formatDay(last.end)}.`,
      reason: "A short look back makes this week easier to plan.",
      label: "Review last week",
      action: { kind: "review", planId: last.id },
      secondary: { label: "Plan this week instead", action: planThisWeek },
    };
  }
  return {
    id: "plan-week",
    title: "Plan this week",
    detail: `${span} has no plan yet.`,
    reason:
      last && lastOpen.length
        ? `You can bring ${count(lastOpen.length, "unfinished item", "unfinished items")} from “${planName(last)}” with you.`
        : month
          ? `It can sit inside “${planName(month)}”, or stand on its own.`
          : "A week is where planning turns into work you can tick off.",
    label: "Plan this week",
    action: planThisWeek,
  };
}

/* ── My plans ────────────────────────────────────────────────────── */

export interface LibrarySection {
  key: "now" | "upcoming" | "earlier" | "archived";
  title: string;
  hint: string;
  plans: RoadmapPlan[];
}

const LEVEL_ORDER: Record<PlanLevel, number> = { week: 0, month: 1, year: 2 };

/**
 * Plans by where they stand in time: now (the nearest level first), coming
 * up (soonest first), earlier (latest first), and, when asked for, archived.
 * Ended isn't the same as completed, so earlier plans are called earlier.
 */
export function librarySections(plans: RoadmapPlan[], today: ISODate, level: LevelFilter, showArchived: boolean): LibrarySection[] {
  const pool = plans.filter((p) => level === "all" || p.level === level);
  const archived = pool.filter((p) => isArchived(plans, p));
  const live = pool.filter((p) => !isArchived(plans, p));
  const now = live.filter((p) => p.start <= today && today <= p.end).sort((a, b) => LEVEL_ORDER[a.level] - LEVEL_ORDER[b.level] || b.start.localeCompare(a.start));
  const upcoming = live.filter((p) => p.start > today).sort((a, b) => a.start.localeCompare(b.start) || LEVEL_ORDER[a.level] - LEVEL_ORDER[b.level]);
  const earlier = live.filter((p) => p.end < today).sort((a, b) => b.start.localeCompare(a.start) || LEVEL_ORDER[a.level] - LEVEL_ORDER[b.level]);
  const out: LibrarySection[] = [];
  if (now.length) out.push({ key: "now", title: "Now", hint: "The plans today falls in.", plans: now });
  if (upcoming.length) out.push({ key: "upcoming", title: "Coming up", hint: "Planned ahead.", plans: upcoming });
  if (earlier.length) out.push({ key: "earlier", title: "Earlier", hint: "Their dates have passed. Open one to see what was done.", plans: earlier });
  if (showArchived && archived.length) {
    out.push({ key: "archived", title: "Archived", hint: "Kept as history. Restore one to plan in it again.", plans: [...archived].sort((a, b) => b.start.localeCompare(a.start)) });
  }
  return out;
}

/* ── the Horizon Path ────────────────────────────────────────────── */

export type CheckpointWork = "unplanned" | "empty" | "partial" | "done";

export interface PathMilestone {
  planId: string;
  itemId: string;
  title: string;
  date: ISODate;
  done: boolean;
}

export interface Checkpoint {
  key: string;
  /** Short, for the path: "Jan", "7 Dec", "Mon". */
  label: string;
  /** Long, for screen readers and the vertical path: "January 2027". */
  longLabel: string;
  start: ISODate;
  end: ISODate;
  when: PlanWhen;
  work: CheckpointWork;
  plan?: RoadmapPlan;
  counts?: ExecutionCounts;
  /** Real share done (0–1) of what's counted here, for the ring. Null with nothing planned. */
  share: number | null;
  /** "3 of 5 done", "All done", "Nothing planned", "Not planned". */
  summary: string;
  milestones: PathMilestone[];
  /** Planned, but as part of another plan (or on its own): said, never redrawn as this plan's. */
  elsewhere?: { plan?: RoadmapPlan };
  /** Day checkpoints: the items due that day, to jump to. */
  itemIds?: string[];
}

function whenOf(start: ISODate, end: ISODate, today: ISODate): PlanWhen {
  return today < start ? "upcoming" : today > end ? "ended" : "current";
}

/**
 * The share a progress ring shows: completed activities out of all of them,
 * the same rule as every percentage on the Roadmap (docs/roadmap.md, rule 2).
 * Objectives and milestones keep their own counts. With no activities there
 * is no percentage, and the ring is drawn empty.
 */
export function activityShare(c: Pick<ExecutionCounts, "total" | "completed">): number | null {
  return c.total ? c.completed / c.total : null;
}

function workOf(c: ExecutionCounts | undefined): { work: CheckpointWork; share: number | null; summary: string } {
  if (!c) return { work: "unplanned", share: null, summary: "Not planned" };
  const items = c.total + c.objectives + c.milestones;
  if (!items) return { work: "empty", share: null, summary: "Nothing planned in it yet" };
  const done = c.completed + c.objectivesDone + c.milestonesDone;
  if (done === items) return { work: "done", share: activityShare(c), summary: "All done" };
  return { work: "partial", share: activityShare(c), summary: c.total ? `${c.completed} of ${c.total} done` : `${done} of ${items} done` };
}

function milestonesIn(plans: RoadmapPlan[], scope: Set<string>, start: ISODate, end: ISODate): PathMilestone[] {
  const out: PathMilestone[] = [];
  for (const p of plans) {
    if (!scope.has(p.id)) continue;
    for (const m of milestonesOf(p)) {
      if (!m.targetDate || m.targetDate < start || m.targetDate > end || m.status === "deferred") continue;
      out.push({ planId: p.id, itemId: m.id, title: m.title, date: m.targetDate, done: m.status === "completed" });
    }
  }
  return out.sort((a, b) => a.date.localeCompare(b.date) || a.title.localeCompare(b.title));
}

/**
 * A year's months, as they are: each month's own plan where there is one
 * (in this year, or said to be elsewhere), the months still open, and the
 * milestones that fall in each. A year needn't run January to December.
 */
export function yearPath(plans: RoadmapPlan[], year: RoadmapPlan, today: ISODate): Checkpoint[] {
  const scope = new Set([year.id, ...descendantIds(plans, year.id)]);
  return monthsBetween(year.start, year.end).map((key) => {
    const start = `${key}-01` < year.start ? year.start : `${key}-01`;
    const lastDay = addDays(`${addMonths(key, 1)}-01`, -1);
    const end = lastDay > year.end ? year.end : lastDay;
    const all = plans.filter((p) => p.level === "month" && monthKeyOf(p.start) === key);
    const mine = all.find((p) => p.parentId === year.id);
    const other = mine ? undefined : all[0];
    const plan = mine ?? other;
    const counts = plan ? rollupCounts(plans, plan, today) : undefined;
    const w = workOf(counts);
    return {
      key,
      label: monthName(key, true),
      longLabel: monthLabel(key),
      start,
      end,
      when: whenOf(start, end, today),
      ...w,
      plan,
      counts,
      milestones: milestonesIn(plans, scope, start, end),
      ...(other ? { elsewhere: { plan: other.parentId ? plans.find((p) => p.id === other.parentId) : undefined } } : {}),
    };
  });
}

/**
 * A month's weeks: the weeks that belong to it (most of their days in it),
 * and any week planned inside this month even if it leans into the next.
 * A week planned elsewhere is shown, and said to be elsewhere.
 */
export function monthPath(plans: RoadmapPlan[], month: RoadmapPlan, today: ISODate, weekStart: number): Checkpoint[] {
  const key = monthKeyOf(month.start);
  const scope = new Set([month.id, ...descendantIds(plans, month.id)]);
  return weekSlots(plans, key, weekStart)
    .filter((s) => s.home === key || s.plan?.parentId === month.id)
    .map((s) => {
      const plan = s.plan;
      const counts = plan ? ownCounts(plans, plan, today) : undefined;
      const w = workOf(counts);
      const elsewhere = plan && plan.parentId !== month.id;
      return {
        key: s.start,
        label: formatDayShort(s.start),
        longLabel: `Week of ${formatDay(s.start)}`,
        start: s.start,
        end: s.end,
        when: whenOf(s.start, s.end, today),
        ...w,
        plan,
        counts,
        milestones: milestonesIn(plans, scope, s.start, s.end),
        ...(elsewhere ? { elsewhere: { plan: plan.parentId ? plans.find((p) => p.id === plan.parentId) : undefined } } : {}),
      };
    });
}

const WEEKDAY_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** A week day by day: what's planned on each day (undated work isn't on a day). */
export function weekPath(plan: RoadmapPlan, today: ISODate): Checkpoint[] {
  return daysOf(plan).map((d) => {
    const due = (plan.items ?? []).filter((i) => i.targetDate === d && i.status !== "deferred");
    const done = due.filter((i) => i.status === "completed").length;
    const work: CheckpointWork = !due.length ? "empty" : done === due.length ? "done" : "partial";
    const day = fromISODate(d);
    return {
      key: d,
      label: WEEKDAY_SHORT[day.getDay()],
      longLabel: `${["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][day.getDay()]} ${formatDayShort(d)}`,
      start: d,
      end: d,
      when: whenOf(d, d, today),
      work,
      share: due.length ? done / due.length : null,
      summary: !due.length ? "Nothing dated" : done === due.length ? (due.length === 1 ? "Done" : `All ${due.length} done`) : `${done} of ${due.length} done`,
      milestones: due
        .filter((i) => i.kind === "milestone")
        .map((m) => ({ planId: plan.id, itemId: m.id, title: m.title, date: d, done: m.status === "completed" })),
      itemIds: due.map((i) => i.id),
    };
  });
}

/** Where today sits on a path: the current checkpoint, or the last one gone by. -1 before it starts. */
export function nowIndex(points: Checkpoint[]): number {
  const cur = points.findIndex((p) => p.when === "current");
  if (cur >= 0) return cur;
  let last = -1;
  points.forEach((p, i) => {
    if (p.when === "ended") last = i;
  });
  return last;
}

/** How a checkpoint is named for a screen reader: "January 2027, now: 3 of 8 done, 1 milestone". */
export function checkpointName(p: Checkpoint): string {
  const when = p.when === "current" ? ", now" : "";
  const where = p.elsewhere ? (p.elsewhere.plan ? `, in ${planName(p.elsewhere.plan)}` : ", on its own") : "";
  const ms = p.milestones.length ? `, ${count(p.milestones.length, "milestone", "milestones")}` : "";
  return `${p.longLabel}${when}: ${p.summary}${where}${ms}`;
}

/* ── the Planning Studio ─────────────────────────────────────────── */

export interface StudioOptions {
  /** Create an empty plan for each unplanned month (a year) or week (a month). */
  children: boolean;
  /** Bring in plans already made for these dates that stand alone. */
  adopt: boolean;
  /** Carry the previous week's unfinished work into this one. */
  carry: boolean;
}

export const NO_OPTIONS: StudioOptions = { children: false, adopt: false, carry: false };

/** A specific period was chosen elsewhere (a week's start, a month, a year): Step 1 can be skipped. */
export function periodChosen(r: StudioRequest): boolean {
  if (r.mode === "edit") return true;
  if (!r.level) return false;
  if (r.level === "week") return Boolean(r.start);
  if (r.level === "month") return Boolean(r.month || r.start);
  return Boolean(r.year || r.start);
}

/** The plan a new Studio starts from: the period asked for (or this one), its parent suggested. Nothing else filled in. */
export function draftPlanFor(r: StudioRequest, level: PlanLevel, plans: RoadmapPlan[], today: ISODate, weekStart: number, stamp?: string): RoadmapPlan {
  const plan = blankPlan(
    level,
    {
      year: r.year ?? Number((r.start ?? today).slice(0, 4)),
      month: r.month ?? monthKeyOf(r.start ?? today),
      start: level === "week" ? (r.start ?? weekStartOf(today, weekStart)) : r.start,
    },
    stamp,
  );
  const parent = r.parentId === null ? undefined : (r.parentId ?? suggestedParent(plans, plan));
  if (parent && plans.some((p) => p.id === parent)) plan.parentId = parent;
  return plan;
}

/** The same plan for another period, keeping what was written and re-suggesting the parent unless one was picked. */
export function withPeriod(plan: RoadmapPlan, next: Partial<Pick<RoadmapPlan, "start" | "end" | "year">>, plans: RoadmapPlan[], keepParent: boolean): RoadmapPlan {
  const out: RoadmapPlan = { ...plan, ...next };
  if (!keepParent) {
    const parent = suggestedParent(plans, out);
    if (parent) out.parentId = parent;
    else delete out.parentId;
  }
  return out;
}

/** Quick choices for the period. */
export function periodChoices(level: PlanLevel, today: ISODate, weekStart: number): { id: string; label: string; start: ISODate; end: ISODate; year?: number }[] {
  if (level === "week") {
    const ws = weekStartOf(today, weekStart);
    return [
      { id: "this", label: "This week", start: ws, end: weekEnd(ws) },
      { id: "next", label: "Next week", start: addDays(ws, 7), end: weekEnd(addDays(ws, 7)) },
    ];
  }
  if (level === "month") {
    const k = monthKeyOf(today);
    const n = addMonths(k, 1);
    return [
      { id: "this", label: "This month", start: `${k}-01`, end: addDays(`${addMonths(k, 1)}-01`, -1) },
      { id: "next", label: "Next month", start: `${n}-01`, end: addDays(`${addMonths(n, 1)}-01`, -1) },
    ];
  }
  const y = Number(today.slice(0, 4));
  return [
    { id: "this", label: "This year", start: `${y}-01-01`, end: `${y}-12-31`, year: y },
    { id: "next", label: "Next year", start: `${y + 1}-01-01`, end: `${y + 1}-12-31`, year: y + 1 },
  ];
}

/** "Mon 30 Nov – Sun 6 Dec 2026": a period with its days named, so a week starting midweek is plain. */
export function periodInWords(plan: Pick<RoadmapPlan, "level" | "start" | "end" | "year">): string {
  if (plan.level !== "week") return periodLabel(plan);
  const wd = (iso: ISODate) => WEEKDAY_SHORT[fromISODate(iso).getDay()];
  return `${wd(plan.start)} ${formatSpan(plan.start, plan.end).replace(" – ", ` – ${wd(plan.end)} `)}`;
}

/**
 * Lines typed or pasted at once, one item each. A leading list mark
 * ("- ", "• ", "1. ") is left off; the words themselves are kept as written.
 */
export function splitLines(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((l) => l.replace(/^\s*(?:[-*•–]\s+|\d{1,2}[.)]\s+)/, "").trim())
    .filter(Boolean);
}

/** New items as they're kept: trimmed titles, none empty, dates only when real. */
export function cleanNewItems(items: PlanItem[]): PlanItem[] {
  return items
    .filter((i) => i.title.trim())
    .map((i) => {
      const out: PlanItem = { ...i, title: i.title.trim() };
      if (!isISODate(out.targetDate)) delete out.targetDate;
      for (const k of ["description", "notes", "category", "subjectId", "goalId", "goalMilestoneId"] as const) if (!out[k]) delete out[k];
      if (out.kind !== "activity") delete out.priority;
      return out;
    });
}

/** A new item for the Studio, of one kind, with this title. */
export function studioItem(kind: PlanItemKind, title: string, targetDate?: ISODate): PlanItem {
  const item = blankItem(kind, title);
  item.title = title.trim();
  if (targetDate && isISODate(targetDate)) item.targetDate = targetDate;
  return item;
}

/**
 * What Finish planning saves. A new plan: the draft, its strategic
 * objectives (a year's or month's text; a week's objectives are items) and
 * the new items. A plan being changed: the draft's own fields, the plan's
 * items as they are in the store now with the new ones after them (a retry
 * never adds them twice), and its review and archive state untouched.
 */
export function planToSave(draft: RoadmapPlan, newItems: PlanItem[], stored?: RoadmapPlan): RoadmapPlan {
  const objectives = draft.level === "week" ? undefined : (draft.objectives ?? []).map((o) => o.trim()).filter(Boolean);
  const base: RoadmapPlan = { ...draft, goalIds: [...new Set(draft.goalIds ?? [])].sort() };
  if (objectives?.length) base.objectives = objectives;
  else delete base.objectives;
  const fresh = cleanNewItems(newItems);
  if (!stored) {
    // Items the draft already holds (a plan saved as a new one keeps its own) come first.
    const held = draft.items ?? [];
    const out: RoadmapPlan = { ...base, items: [...held, ...fresh.filter((it) => !held.some((x) => x.id === it.id))] };
    delete out.review;
    delete out.archivedAt;
    return out;
  }
  const items = [...(stored.items ?? [])];
  for (const it of fresh) if (!items.some((x) => x.id === it.id)) items.push(it);
  const out: RoadmapPlan = { ...base, id: stored.id, level: stored.level, createdAt: stored.createdAt, items };
  if (stored.review) out.review = stored.review;
  else delete out.review;
  if (stored.archivedAt) out.archivedAt = stored.archivedAt;
  else delete out.archivedAt;
  return out;
}

/** The plan's own fields (not its items or stamps): what an edit changes, and what another device might have changed meanwhile. */
export function planFieldsSignature(p: RoadmapPlan): string {
  return JSON.stringify([
    p.level,
    p.title?.trim() ?? "",
    p.year ?? null,
    p.start,
    p.end,
    p.parentId ?? "",
    p.focus?.trim() ?? "",
    (p.objectives ?? []).map((o) => o.trim()).filter(Boolean),
    p.outcomes?.trim() ?? "",
    p.notes?.trim() ?? "",
    [...new Set(p.goalIds ?? [])].sort(),
    p.archivedAt ?? "",
  ]);
}

/** The store holds the plan as Finish meant it: the same fields, and every item it was given. */
export function landedAsIntended(intended: RoadmapPlan, stored: RoadmapPlan | undefined): boolean {
  if (!stored) return false;
  const want = tidyPlan(intended);
  if (planFieldsSignature(want) !== planFieldsSignature(stored)) return false;
  return (want.items ?? []).every((it) => stored.items?.some((s) => s.id === it.id && s.title === it.title && s.kind === it.kind));
}

export type StudioConflict = "deleted" | "archived" | "changed";

/** Editing: the plan went, was archived, or had its own fields changed in another tab or device since the Studio opened. */
export function studioConflict(openedSig: string | null, stored: RoadmapPlan | undefined, plans: RoadmapPlan[]): StudioConflict | null {
  if (openedSig === null) return null;
  if (!stored) return "deleted";
  if (isArchived(plans, stored)) return "archived";
  if (planFieldsSignature(stored) !== openedSig) return "changed";
  return null;
}

/**
 * What was written in a new plan, beyond choosing its period: worth asking
 * about before leaving, and worth keeping to come back to.
 */
export function studioWorkSignature(s: { plan: RoadmapPlan; items: PlanItem[]; options: StudioOptions }): string {
  const p = s.plan;
  return JSON.stringify([
    p.title?.trim() ?? "",
    p.focus?.trim() ?? "",
    (p.objectives ?? []).map((o) => o.trim()).filter(Boolean),
    p.outcomes?.trim() ?? "",
    p.notes?.trim() ?? "",
    [...new Set(p.goalIds ?? [])].sort(),
    s.items.filter((i) => i.title.trim()).map((i) => [i.kind, i.title.trim(), i.targetDate ?? "", i.priority ?? "", i.subjectId ?? "", i.category ?? "", i.goalId ?? ""]),
    s.options.children,
    s.options.carry,
  ]);
}

/** Everything the Studio holds, to tell whether anything was changed since it opened. */
export function studioSignature(s: { level: PlanLevel | null; plan: RoadmapPlan; items: PlanItem[]; options: StudioOptions }): string {
  return JSON.stringify([
    s.level,
    planFieldsSignature(s.plan),
    s.items.map((i) => [i.kind, i.title, i.targetDate ?? "", i.priority ?? "", i.subjectId ?? "", i.category ?? "", i.goalId ?? "", i.description ?? "", i.notes ?? ""]),
    s.options,
  ]);
}

/** Months a new year would create, or weeks a new month would. */
export function childrenToCreate(plans: RoadmapPlan[], plan: RoadmapPlan, weekStart: number): RoadmapPlan[] {
  if (plan.level === "year") {
    const planned = new Set(plans.filter((p) => p.level === "month").map((p) => monthKeyOf(p.start)));
    return monthsBetween(plan.start, plan.end)
      .filter((m) => !planned.has(m))
      .map((month) => ({ ...blankPlan("month", { month }), parentId: plan.id }));
  }
  if (plan.level === "month") {
    const key = monthKeyOf(plan.start);
    return weekSlots(plans, key, weekStart)
      .filter((s) => s.home === key && !s.plan)
      .map((s) => ({ ...blankPlan("week", { start: s.start }), parentId: plan.id }));
  }
  return [];
}

/** Plans that stand alone inside a new year (months) or month (weeks), which it could take in. */
export function independentsFor(plans: RoadmapPlan[], plan: RoadmapPlan): RoadmapPlan[] {
  if (plan.level === "week") return [];
  return plans.filter((p) => {
    if (p.parentId || p.archivedAt || p.id === plan.id) return false;
    if (plan.level === "year") return p.level === "month" && p.start >= plan.start && p.end <= plan.end;
    return p.level === "week" && monthKeyOf(addDays(p.start, 3)) === monthKeyOf(plan.start);
  });
}

/** The week a new week could carry from: the one asked for, or the latest earlier week. */
export function carrySourceFor(plans: RoadmapPlan[], plan: RoadmapPlan, carryFrom?: string): RoadmapPlan | undefined {
  if (plan.level !== "week") return undefined;
  if (carryFrom) {
    const asked = plans.find((p) => p.id === carryFrom && p.id !== plan.id);
    if (asked && !isArchived(plans, asked)) return asked;
  }
  return plans
    .filter((p) => p.level === "week" && p.start < plan.start && p.id !== plan.id && !isArchived(plans, p))
    .sort((a, b) => b.start.localeCompare(a.start))[0];
}

/* ── carrying work forward ───────────────────────────────────────── */

export interface CarryTarget {
  key: "next" | "current";
  /** "Next week", "This week". */
  label: string;
  period: string;
  /** The plan it goes into, when there is one. */
  plan?: RoadmapPlan;
  /** Otherwise the blank plan that would be made for it, and where that would sit. */
  draft?: RoadmapPlan;
  parent?: RoadmapPlan;
  /** Why it can't take work, if it can't (an archived plan). */
  blocked?: string;
}

export interface CarryPlan {
  /** Unfinished activities and objectives that haven't moved on already. */
  eligible: PlanItem[];
  /** The period after this one, and, when that has gone by too, the one today is in. */
  targets: CarryTarget[];
  preferred: CarryTarget["key"];
}

function carryTarget(plans: RoadmapPlan[], level: PlanLevel, start: ISODate, key: CarryTarget["key"]): CarryTarget {
  const label = key === "next" ? (level === "week" ? "Next week" : "Next month") : level === "week" ? "This week" : "This month";
  const existing =
    level === "week"
      ? plans.find((p) => p.level === "week" && p.start === start)
      : plans.find((p) => p.level === "month" && monthKeyOf(p.start) === monthKeyOf(start));
  if (existing) {
    return {
      key,
      label,
      period: periodLabel(existing),
      plan: existing,
      ...(isArchived(plans, existing) ? { blocked: `“${planName(existing)}” is archived. Restore it to carry work into it.` } : {}),
    };
  }
  const draft = blankPlan(level, { start, month: monthKeyOf(start), year: Number(start.slice(0, 4)) });
  const parent = suggestedParent(plans, draft);
  if (parent) draft.parentId = parent;
  return { key, label, period: periodLabel(draft), draft, parent: parent ? plans.find((p) => p.id === parent) : undefined };
}

/**
 * Where a plan's unfinished work could go. Always the period after it; when
 * that period is already over (you've fallen behind), the one today is in
 * as well, and that's the one offered first. Nothing moves until chosen.
 */
export function carryPlanFor(plans: RoadmapPlan[], plan: RoadmapPlan, today: ISODate, weekStart: number): CarryPlan {
  if (plan.level === "year") return { eligible: [], targets: [], preferred: "next" };
  const eligible = carryable(plans, plan);
  const nextStart = nextPeriodStart(plan);
  const targets = [carryTarget(plans, plan.level, nextStart, "next")];
  const currentStart = plan.level === "week" ? weekStartOf(today, weekStart) : `${monthKeyOf(today)}-01`;
  const nextEnd = plan.level === "week" ? weekEnd(nextStart) : addDays(`${addMonths(monthKeyOf(nextStart), 1)}-01`, -1);
  if (nextEnd < today && currentStart > nextStart) targets.push(carryTarget(plans, plan.level, currentStart, "current"));
  const usable = targets.filter((t) => !t.blocked);
  const preferred = usable.some((t) => t.key === "current") ? "current" : "next";
  return { eligible, targets, preferred };
}

/* ── looking back ────────────────────────────────────────────────── */

export interface ReviewEvidence {
  planned: Record<PlanItemKind, PlanItem[]>;
  completed: Record<PlanItemKind, PlanItem[]>;
  open: PlanItem[];
  deferred: PlanItem[];
  carried: PlanItem[];
  recorded: Recorded;
  /** Plans looked at: this one and the ones under it. */
  plans: number;
}

/**
 * The evidence a review starts from, by the same rules as the snapshot a
 * saved review keeps (buildPlanReviewSnapshot): this plan and the plans
 * under it, completed work by kind, and what was left open, deferred or
 * carried. The journal's figures for the plan's dates, up to today.
 */
export function reviewEvidence(plans: RoadmapPlan[], plan: RoadmapPlan, journal: JournalEntry[], today: ISODate): ReviewEvidence {
  const ids = new Set([plan.id, ...descendantIds(plans, plan.id)]);
  const scope = [plan, ...plans.filter((p) => ids.has(p.id) && p.id !== plan.id).sort((a, b) => a.start.localeCompare(b.start))];
  const empty = (): Record<PlanItemKind, PlanItem[]> => ({ activity: [], objective: [], milestone: [] });
  const out: ReviewEvidence = { planned: empty(), completed: empty(), open: [], deferred: [], carried: [], recorded: recordedBetween(journal, plan.start, plan.end, today), plans: scope.length };
  for (const p of scope) {
    for (const it of p.items ?? []) {
      out.planned[it.kind].push(it);
      if (it.status === "completed") out.completed[it.kind].push(it);
      else if (isCarried(plans, it)) out.carried.push(it);
      else if (it.status === "deferred") out.deferred.push(it);
      else out.open.push(it);
    }
  }
  return out;
}

/** "this week", "this month", "this year": what a review looks back on. */
export function periodNoun(level: PlanLevel): string {
  return `this ${LEVEL_NOUN[level]}`;
}

/* ── saving, as it stands ────────────────────────────────────────── */

/** What the account's sync says, as far as a save's status needs it. */
export interface SyncLook {
  mode: "cloud" | "local" | "demo";
  status?: string;
  pending?: boolean;
  lastSyncedAt?: string | null;
}

export type SaveTone = "done" | "pending" | "problem";

export interface SaveWords {
  text: string;
  short: string;
  tone: SaveTone;
  detail: string;
}

const PAUSED = new Set(["offline", "error", "held", "recovery", "outdated"]);

/**
 * Where a save is: in this demo, on this device, on its way, or in the
 * account. "Synced" only once a sync has finished after the save; local
 * storage succeeding is never called synced.
 */
export function savedWords(savedAt: string, sync: SyncLook, failed: boolean): SaveWords {
  if (failed) {
    return { text: "Couldn't save on this device", short: "Couldn't save", tone: "problem", detail: "This browser didn't keep the last change. It's only in this tab for now." };
  }
  if (sync.mode === "demo") return { text: "Saved in this demo", short: "Saved", tone: "done", detail: "The demo keeps nothing once you leave it." };
  if (sync.mode !== "cloud") return { text: "Saved on this device", short: "Saved", tone: "done", detail: "Kept in this browser." };
  const synced = !sync.pending && sync.status === "synced" && Boolean(sync.lastSyncedAt && sync.lastSyncedAt >= savedAt);
  if (synced) return { text: "Synced", short: "Synced", tone: "done", detail: "Saved on this device and in your account." };
  if (sync.status && PAUSED.has(sync.status)) {
    return {
      text: "Saved on this device",
      short: "On this device",
      tone: "pending",
      detail: sync.status === "offline" ? "You're offline. It syncs to your account when you're back." : "It syncs to your account once syncing can carry on.",
    };
  }
  return { text: "Saved on this device", short: "Not synced yet", tone: "pending", detail: "Saved on this device, and on its way to your account." };
}

/* ── limits, for the Studio's quick entry ────────────────────────── */

export function roomFor(plan: RoadmapPlan | undefined, adding: number): number {
  return Math.max(0, LIMITS.items - (plan?.items?.length ?? 0) - adding);
}
