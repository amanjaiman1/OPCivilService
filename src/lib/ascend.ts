import type { Goal, GoalCategory, GoalMilestone, ISODate } from "./types";
import {
  GOAL_CATEGORIES,
  NO_RECORD,
  byPriority,
  byUrgency,
  goalCategory,
  goalPriority,
  goalWindow,
  inGoalView,
  isOverdue,
  milestoneCounts,
  type GoalProgress,
  type GoalView,
} from "./goals";
import { goalCapability, goalTypeOf, goalUnitWord } from "./intent/capabilities";
import type { GoalTracking } from "./intent/types";
import { weeklyGoalInView, type WeeklyGoalItem } from "./weekly-goal-items";
import { daysBetween, formatDate, fromISODate, round } from "./utils";

/* ════════════════════════════════════════════════════════════════
   PROJECT ASCEND — Short Term Goals, worked out without React
   Decide. Begin. Progress. Achieve.

   The page shows one goal to focus on, the rest of the goals, the
   targets shared from the weekly Roadmap and the goals already
   achieved. Everything it decides lives here, as plain functions of
   the Goals Engine's own readings (lib/goals.ts computeGoalProgress),
   so it can be tested and never computes a number of its own:

     the library      which goals a view, search and filters show
     the focus        which active goal leads the page, and why
     remaining work   "12 hours remaining", "4 steps left", only when
                      the metric adds up that way
     achievements     completed goals by the month they were completed
     Finish           what a save does (decideGoalSave), and the goal it
                      writes for an edit, on top of the goal as it is
                      stored now (rebaseGoal)
     save state       Saving, Saved on this device, Synced, Couldn't save

   Nothing here is persisted. Goal records, metrics, windows and
   readings are exactly the Goals Engine's.
   ════════════════════════════════════════════════════════════════ */

/* ── the library: views, search and filters ──────────────────── */

/** The three views always on show. */
export type LibraryView = "active" | "completed" | "all";

/** The other existing views, behind Filters: they narrow (or, for Paused, widen) the view. */
export type Refine = "attention" | "overdue" | "paused";

export type GoalSort = "urgency" | "priority" | "deadline" | "progress";

export interface LibraryFilter {
  view: LibraryView;
  refine: Refine | null;
  category: "all" | GoalCategory;
  query: string;
  sort: GoalSort;
}

export const DEFAULT_FILTER: LibraryFilter = { view: "active", refine: null, category: "all", query: "", sort: "urgency" };

export const LIBRARY_VIEWS: { id: LibraryView; label: string }[] = [
  { id: "active", label: "Active" },
  { id: "completed", label: "Completed" },
  { id: "all", label: "All goals" },
];

export const REFINES: { id: Refine; label: string; hint: string }[] = [
  { id: "attention", label: "Needs attention", hint: "Behind, at risk, or past the target date" },
  { id: "overdue", label: "Overdue", hint: "Still open after the target date or period" },
  { id: "paused", label: "Paused", hint: "Set aside for now" },
];

export const SORTS: { id: GoalSort; label: string }[] = [
  { id: "urgency", label: "Most urgent first" },
  { id: "priority", label: "Highest priority first" },
  { id: "deadline", label: "Nearest target date" },
  { id: "progress", label: "Furthest along" },
];

/** The Goals Engine's view a filter amounts to (Overdue and Paused are views of their own there). */
export function engineView(f: Pick<LibraryFilter, "view" | "refine">): GoalView {
  if (f.refine === "overdue") return "overdue";
  if (f.refine === "paused") return "paused";
  return f.view;
}

/**
 * Picking a refinement keeps the view that contains it: Needs attention and
 * Overdue are kinds of active goal, Paused goals are only in All goals.
 */
export function withRefine(f: LibraryFilter, refine: Refine | null): LibraryFilter {
  if (refine === null) return { ...f, refine };
  return { ...f, refine, view: refine === "paused" ? "all" : "active" };
}

/** A view picked from the three: a refinement that doesn't fit it goes. */
export function withView(f: LibraryFilter, view: LibraryView): LibraryFilter {
  const fits = f.refine === null || (f.refine === "paused" ? view === "all" : view === "active");
  return { ...f, view, refine: fits ? f.refine : null };
}

/**
 * Behind, at risk or past its time, by the Goals Engine's own health and
 * overdue rules, or unable to measure itself until something is chosen (a
 * subject, its steps). "Nothing recorded yet" isn't a problem to fix.
 *
 * Being behind an even pace needs a goal that has had time to keep it: the
 * engine measures pace from the start of the period, so a goal set this
 * morning in a week that began on Monday reads as behind before anything
 * could have been done. Pace alone flags a goal only once it is two days
 * old. Past its date, or a period over, is said at once.
 */
export function needsAttention(p: GoalProgress, today: ISODate): boolean {
  if (p.goal.status !== "Active") return false;
  if (isOverdue(p)) return true;
  if (p.health === "missed") return true;
  if (p.health === "behind" || p.health === "atRisk") return daysBetween(p.goal.createdOn, today) >= 2;
  return p.health === "unmeasurable" && p.problem !== NO_RECORD;
}

/** The fields search reads: the name, what it measures, its period and category, its steps and notes. */
export function goalMatchesQuery(p: GoalProgress, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return (
    p.goal.title.toLowerCase().includes(q) ||
    p.metric.label.toLowerCase().includes(q) ||
    p.goal.horizon.toLowerCase().includes(q) ||
    goalCategory(p.goal).toLowerCase().includes(q) ||
    (p.goal.milestones ?? []).some((m) => m.title.toLowerCase().includes(q)) ||
    (p.goal.notes ?? []).some((n) => n.text.toLowerCase().includes(q))
  );
}

export function goalMatches(p: GoalProgress, f: LibraryFilter, today: ISODate): boolean {
  if (!inGoalView(p, engineView(f))) return false;
  if (f.refine === "attention" && !needsAttention(p, today)) return false;
  if (f.category !== "all" && goalCategory(p.goal) !== f.category) return false;
  return goalMatchesQuery(p, f.query);
}

/**
 * A target shared from a weekly Roadmap plan, under the same filters, with
 * the rules the page has always used for them: they count as Study, an
 * archived plan's targets show only under All goals, and needing attention
 * means overdue.
 */
export function weeklyMatches(row: WeeklyGoalItem, f: LibraryFilter): boolean {
  if (!weeklyGoalInView(row, engineView(f))) return false;
  if (f.refine === "attention" && !row.overdue) return false;
  if (f.category !== "all" && f.category !== "Study") return false;
  const q = f.query.trim().toLowerCase();
  if (!q) return true;
  return [row.item.title, row.item.kind, row.planTitle, row.item.description, row.item.notes, "Study"].some((v) => v?.toLowerCase().includes(q));
}

export function sortGoals(list: GoalProgress[], sort: GoalSort): GoalProgress[] {
  const out = [...list];
  if (sort === "urgency") return out.sort(byUrgency);
  if (sort === "priority") return out.sort(byPriority);
  if (sort === "progress") return out.sort((a, b) => (b.pct ?? -1) - (a.pct ?? -1));
  return out.sort((a, b) => (a.daysToDeadline ?? Number.POSITIVE_INFINITY) - (b.daysToDeadline ?? Number.POSITIVE_INFINITY));
}

/** Shared targets by due date; "Furthest along" puts the completed ones first. */
export function sortWeekly(list: WeeklyGoalItem[], sort: GoalSort): WeeklyGoalItem[] {
  return [...list].sort((a, b) => {
    if (sort === "progress") {
      const done = Number(b.item.status === "completed") - Number(a.item.status === "completed");
      if (done) return done;
    }
    return a.due.localeCompare(b.due);
  });
}

export function isFiltering(f: LibraryFilter): boolean {
  return Boolean(f.query.trim()) || f.refine !== null || f.category !== "all";
}

/** The filters in use as chips, each with the filter it leaves when removed. */
export function activeFilterChips(f: LibraryFilter): { key: string; label: string; without: LibraryFilter }[] {
  const out: { key: string; label: string; without: LibraryFilter }[] = [];
  if (f.query.trim()) out.push({ key: "query", label: `“${f.query.trim()}”`, without: { ...f, query: "" } });
  if (f.refine) out.push({ key: "refine", label: REFINES.find((r) => r.id === f.refine)!.label, without: { ...f, refine: null } });
  if (f.category !== "all") out.push({ key: "category", label: f.category, without: { ...f, category: "all" } });
  return out;
}

/** Clears search and filters, keeping the view and the sort. */
export function clearFilters(f: LibraryFilter): LibraryFilter {
  return { ...f, query: "", refine: null, category: "all" };
}

/** Categories in use, in the product's order; Study too when shared Roadmap targets are shown. */
export function usedCategories(goals: Goal[], hasWeekly: boolean): GoalCategory[] {
  const used = new Set(goals.map(goalCategory));
  if (hasWeekly) used.add("Study");
  return GOAL_CATEGORIES.filter((c) => used.has(c));
}

/**
 * Back on the page after Finish: the filter as it was if it shows the goal;
 * otherwise search and filters clear and the view becomes the goal's own,
 * so a goal just saved is never hidden by a filter set earlier.
 */
export function revealGoal(p: GoalProgress, f: LibraryFilter, today: ISODate): LibraryFilter {
  if (goalMatches(p, f, today)) return f;
  const view: LibraryView = p.goal.status === "Active" ? "active" : p.goal.status === "Completed" ? "completed" : "all";
  return { ...clearFilters(f), view };
}

/* ── the focus ───────────────────────────────────────────────── */

export type FocusReason = "ready" | "dueSoon" | "priority" | "behind" | "next" | "overdue";

/** The measured target is met while the goal is still open: one press finishes it. */
export function targetReached(p: GoalProgress): boolean {
  return p.goal.status === "Active" && p.target != null && p.current != null && p.current >= p.target;
}

/**
 * The one active goal the page leads with, chosen only from what the goals
 * already say (status, target, deadline, priority, the engine's health), in
 * this order:
 *   1. a goal whose target is reached: marking it complete is the next step
 *   2. the goal due soonest, within a week
 *   3. a high-priority goal
 *   4. the goal furthest behind an even pace
 *   5. the next by the engine's urgency order
 *   6. only if every active goal is past its time, the most urgent of those
 * Nothing is saved: the choice changes as the goals do, and every other goal
 * is listed under it.
 */
export function chooseFocus(list: GoalProgress[]): { p: GoalProgress; reason: FocusReason } | null {
  const active = list.filter((p) => p.goal.status === "Active");
  if (!active.length) return null;
  const ready = active.filter(targetReached).sort(byUrgency);
  if (ready.length) return { p: ready[0], reason: "ready" };
  const open = active.filter((p) => !isOverdue(p) && !p.window.closed);
  const soon = open
    .filter((p) => {
      const d = daysUntilDue(p);
      return d != null && d >= 0 && d <= 7;
    })
    .sort((a, b) => (daysUntilDue(a) as number) - (daysUntilDue(b) as number) || byPriority(a, b));
  if (soon.length) return { p: soon[0], reason: "dueSoon" };
  const high = open.filter((p) => goalPriority(p.goal) === "High").sort(byUrgency);
  if (high.length) return { p: high[0], reason: "priority" };
  const behind = open.filter((p) => p.health === "behind" || p.health === "atRisk").sort(byUrgency);
  if (behind.length) return { p: behind[0], reason: "behind" };
  if (open.length) return { p: [...open].sort(byUrgency)[0], reason: "next" };
  return { p: [...active].sort(byUrgency)[0], reason: "overdue" };
}

const PERIOD_WORD: Record<Exclude<Goal["horizon"], "Long-term">, string> = { Daily: "day", Weekly: "week", Monthly: "month", Quarterly: "quarter" };

/**
 * Days until the goal is answerable: its deadline, or, for a goal that
 * starts again each period, the end of the current one ("this week ends in
 * 3 days"). Null for a goal with no end. A goal with no number has no
 * period to run out.
 */
export function daysUntilDue(p: GoalProgress): number | null {
  if (p.daysToDeadline != null) return p.daysToDeadline;
  if (p.goal.horizon !== "Long-term" && trackingOf(p.goal) !== "done") return p.window.daysLeft;
  return null;
}

/** Why the focus is this goal, in a few words. */
export function focusReasonText(reason: FocusReason, p: GoalProgress): string {
  switch (reason) {
    case "ready":
      return "You've reached its target.";
    case "dueSoon": {
      const d = daysUntilDue(p) ?? 0;
      if (!p.goal.deadline && p.goal.horizon !== "Long-term") {
        const word = PERIOD_WORD[p.goal.horizon];
        return d === 0 ? `It's the last day of this ${word}.` : `This ${word} ends in ${d} day${d === 1 ? "" : "s"}.`;
      }
      return d === 0 ? "It's due today." : `It's due soonest, in ${d} day${d === 1 ? "" : "s"}.`;
    }
    case "priority":
      return "It's marked high priority.";
    case "behind":
      return "It has the most left for the time remaining.";
    case "overdue":
      return "Its target date has passed.";
    default:
      return p.goal.deadline ? "Its target date comes next." : "It's next among your active goals.";
  }
}

/* ── what a goal says about itself ───────────────────────────── */

export function trackingOf(goal: Pick<Goal, "metric" | "target">): GoalTracking {
  return goalCapability(goalTypeOf(goal)).tracking;
}

const fmt = (n: number) => String(round(n, 1));

/** The unit a goal's figures are in, as a person says it for `amount`: "hours", "lectures", "%". */
export function unitFor(p: GoalProgress, amount: number | null): string {
  const cap = goalCapability(goalTypeOf(p.goal));
  if (cap.tracking === "steps") return amount === 1 ? "step" : "steps";
  return goalUnitWord(cap, amount, p.goal.unit) || (cap.tracking === "self" ? "" : p.metric.unit);
}

/**
 * The progress as it is, uncapped: 120 when 48 of 40 hours are done. The
 * engine's `pct` stops at 100 for its bars; this is what a reader is told.
 */
export function rawPercent(p: GoalProgress): number | null {
  if (p.target == null || p.target <= 0 || p.current == null) return null;
  return Math.max(0, Math.round((p.current / p.target) * 100));
}

/** "28.5 / 40 hours", in parts, for a card or the workspace. Null for a goal with no number. */
export function progressFigure(p: GoalProgress): { current: string; target: string | null; unit: string } | null {
  const tracking = trackingOf(p.goal);
  if (tracking === "done") return null;
  if (tracking === "steps") {
    const { done, total } = milestoneCounts(p.goal);
    if (!total) return null;
    return { current: String(done), target: String(total), unit: total === 1 ? "step" : "steps" };
  }
  const cap = goalCapability(goalTypeOf(p.goal));
  const current = p.current == null ? "—" : cap.percent ? `${fmt(p.current)}%` : fmt(p.current);
  if (p.target == null) return { current, target: null, unit: cap.percent ? "" : unitFor(p, p.current) };
  return { current, target: cap.percent ? `${fmt(p.target)}%` : fmt(p.target), unit: cap.percent ? "" : unitFor(p, p.target) };
}

/**
 * What's left, in plain words, only where the metric adds up that way:
 * "11.5 hours remaining", "85 lectures remaining", "4 steps left",
 * "3 more days in a row". An average or a confidence percentage isn't work
 * left to do, so it says what it's aiming for instead. Null when there's
 * nothing honest to say (no target, no number).
 */
export function remainingText(p: GoalProgress): string | null {
  const cap = goalCapability(goalTypeOf(p.goal));
  if (cap.tracking === "done") return null;
  if (cap.tracking === "steps") {
    const { done, total } = milestoneCounts(p.goal);
    if (!total) return null;
    const left = total - done;
    return left === 0 ? "Every step is done" : `${left} ${left === 1 ? "step" : "steps"} left`;
  }
  if (p.target == null) return null;
  if (p.current == null) return p.problem === NO_RECORD || !p.problem ? "Nothing recorded yet" : null;
  const left = round(p.target - p.current, 1);
  if (left <= 0) return "Target reached";
  if (cap.percent || cap.aggregation === "average") return `Aiming for ${fmt(p.target)}%`;
  const unit = unitFor(p, left);
  if (cap.aggregation === "snapshot") return cap.id === "studyStreak" ? `${fmt(left)} more ${left === 1 ? "day" : "days"} in a row` : `${fmt(left)} more ${unit}`.trim();
  return `${fmt(left)} ${unit ? `${unit} ` : ""}remaining`;
}

/** "Sun 6 Dec": a day in the week it falls in. */
export function dayLabel(iso: ISODate): string {
  const d = fromISODate(iso);
  return `${d.toLocaleDateString("en-GB", { weekday: "short" })} ${d.toLocaleDateString("en-GB", { day: "numeric", month: "short" })}`;
}

/**
 * The time a goal has, exactly: "3 days left · until Sun 6 Dec", "Due today",
 * "Target date was Mon 30 Nov", "Starts again each week · this week ends
 * Sun 6 Dec", or "No end date". Null for a goal that is closed.
 */
export function timeLeft(p: GoalProgress, today: ISODate): { text: string; tone: "quiet" | "soon" | "past" } | null {
  const g = p.goal;
  if (g.status === "Completed") return g.completedOn ? { text: `Completed ${formatDate(g.completedOn)}`, tone: "quiet" } : { text: "Completed", tone: "quiet" };
  if (g.status === "Paused") return { text: "Paused", tone: "quiet" };
  if (g.deadline) {
    const d = daysBetween(today, g.deadline);
    if (d < 0) return { text: `Target date was ${dayLabel(g.deadline)}`, tone: "past" };
    if (d === 0) return { text: "Due today", tone: "soon" };
    return { text: `${d} day${d === 1 ? "" : "s"} left · until ${dayLabel(g.deadline)}`, tone: d <= 3 ? "soon" : "quiet" };
  }
  if (g.horizon !== "Long-term") {
    const word = PERIOD_WORD[g.horizon];
    if (g.horizon === "Daily") return { text: "Every day · starts again tomorrow", tone: "quiet" };
    return { text: `Every ${word} · this ${word} ends ${dayLabel(p.window.end)}`, tone: p.window.daysLeft <= 1 ? "soon" : "quiet" };
  }
  return { text: "No end date", tone: "quiet" };
}

/**
 * The pace needed, only where an even pace means something: an amount that
 * adds up day by day (the engine gives no daily figure for averages,
 * streaks or lifetime counts), still open, short of the target, with days
 * to go. The figure is the engine's own `requiredPerDay`.
 */
export function paceLine(p: GoalProgress): string | null {
  if (p.goal.status !== "Active" || p.requiredPerDay == null || p.metric.kind !== "sum") return null;
  if (p.window.daysLeft <= 0 || (p.pct ?? 0) >= 100 || p.requiredPerDay <= 0) return null;
  const unit = unitFor(p, p.requiredPerDay);
  return `About ${fmt(p.requiredPerDay)}${unit ? ` ${unit}` : ""} a day over the ${p.window.daysLeft} day${p.window.daysLeft === 1 ? "" : "s"} left would reach it.`;
}

/**
 * What happened, for a goal that needs attention, in the goal's own figures
 * and without judgement. Paired with the actions the page offers: carry on,
 * update the goal, adjust the date, pause.
 */
export function attentionText(p: GoalProgress, today: ISODate): string {
  const figure = progressFigure(p);
  const now = figure ? `${figure.current}${figure.target ? ` of ${figure.target}` : ""}${figure.unit ? ` ${figure.unit}` : ""}` : null;
  if (p.problem && p.problem !== NO_RECORD) return p.problem;
  if (targetReached(p)) return "You've reached the target. Mark it complete when you're ready.";
  if (p.goal.deadline && p.goal.deadline < today) {
    return `Your target date, ${formatDate(p.goal.deadline)}, has passed${now ? ` at ${now}` : ""}. You can review this goal and decide what to do next.`;
  }
  if (p.window.closed) return `The period ended on ${formatDate(p.window.end)}${now ? ` at ${now}` : ""}. You can review this goal and decide what to do next.`;
  const pace = paceLine(p);
  if (p.health === "behind" || p.health === "atRisk") return `${now ? `${now} so far. ` : ""}${pace ?? "It's behind an even pace for the time it has."}`;
  return "This goal could use a look.";
}

/* ── achievements ────────────────────────────────────────────── */

export interface AchievementGroup {
  key: string;
  label: string;
  items: GoalProgress[];
}

/**
 * Completed goals, newest first, by the month they were completed. A goal
 * completed before completion days were recorded has no date, and none is
 * made up for it: those are listed last, as they are.
 */
export function achievementGroups(list: GoalProgress[]): AchievementGroup[] {
  const done = list.filter((p) => p.goal.status === "Completed");
  const dated = done.filter((p) => p.goal.completedOn).sort((a, b) => (b.goal.completedOn as string).localeCompare(a.goal.completedOn as string));
  const groups: AchievementGroup[] = [];
  for (const p of dated) {
    const key = (p.goal.completedOn as string).slice(0, 7);
    let g = groups.find((x) => x.key === key);
    if (!g) {
      g = { key, label: fromISODate(`${key}-01`).toLocaleDateString("en-GB", { month: "long", year: "numeric" }), items: [] };
      groups.push(g);
    }
    g.items.push(p);
  }
  const undated = done.filter((p) => !p.goal.completedOn).sort((a, b) => b.goal.createdOn.localeCompare(a.goal.createdOn));
  if (undated.length) groups.push({ key: "undated", label: "Completed earlier", items: undated });
  return groups;
}

/** What an achievement came to, from its recorded progress: "42 of 40 hours", "5 of 5 steps", "Marked complete". */
export function achievementLine(p: GoalProgress): string {
  const figure = progressFigure(p);
  if (!figure) return "Marked complete";
  const value = `${figure.current}${figure.target ? ` of ${figure.target}` : ""}${figure.unit ? ` ${figure.unit}` : ""}`;
  // A goal that starts again each period is read for the current one: say which.
  const recurring = p.goal.horizon !== "Long-term" && !p.goal.deadline && trackingOf(p.goal) === "auto";
  return recurring ? `${value} ${p.window.label}` : value;
}

/* ── at a glance ─────────────────────────────────────────────── */

export interface Glance {
  /** Personal goals: the student's own records. */
  active: number;
  automatic: number;
  completed: number;
  /** Mean progress across active goals with a target, 0–100, from the engine's portfolio. */
  avgProgress: number | null;
  /** Completed as a share of personal goals that aren't paused, 0–1. */
  completionRate: number | null;
  attention: number;
  /** Targets shared from weekly Roadmap plans, counted apart (archived plans left out). */
  sharedOpen: number;
  sharedCompleted: number;
}

export function glance(all: GoalProgress[], portfolio: { avgProgress: number | null; completionRate: number | null }, weekly: WeeklyGoalItem[], today: ISODate): Glance {
  return {
    active: all.filter((p) => p.goal.status === "Active").length,
    automatic: all.filter((p) => p.goal.status === "Active" && trackingOf(p.goal) === "auto").length,
    completed: all.filter((p) => p.goal.status === "Completed").length,
    avgProgress: portfolio.avgProgress,
    completionRate: portfolio.completionRate,
    attention: all.filter((p) => needsAttention(p, today)).length,
    sharedOpen: weekly.filter((r) => weeklyGoalInView(r, "active")).length,
    sharedCompleted: weekly.filter((r) => weeklyGoalInView(r, "completed")).length,
  };
}

/* ── Finish: one way a goal is saved ─────────────────────────── */

export type GoalSaveDecision = "invalid" | "confirm-measure" | "confirm-period" | "account-changed" | "deleted-elsewhere" | "nothing-new" | "save";

/**
 * What Finish does with the draft, in order: an invalid draft goes nowhere;
 * a change to how an existing goal is measured, or to which records it
 * counts, needs a yes first; nothing is written to another account; an edit
 * of a goal deleted elsewhere isn't written back; an edit that changes
 * nothing writes nothing; everything else saves.
 */
export function decideGoalSave(i: {
  isNew: boolean;
  valid: boolean;
  measureNeedsYes: boolean;
  periodNeedsYes: boolean;
  sameAccount: boolean;
  existsInStore: boolean;
  changed: boolean;
}): GoalSaveDecision {
  if (!i.valid) return "invalid";
  if (i.measureNeedsYes) return "confirm-measure";
  if (i.periodNeedsYes) return "confirm-period";
  if (!i.sameAccount) return "account-changed";
  if (!i.isNew && !i.existsInStore) return "deleted-elsewhere";
  if (!i.isNew && !i.changed) return "nothing-new";
  return "save";
}

/** The fields the Studio decides. Everything else on a goal is kept as it is stored. */
export const STUDIO_FIELDS = ["title", "metric", "category", "priority", "horizon", "deadline", "target", "unit", "current", "linkedSubjectId", "milestones", "metricLabel"] as const;
type StudioField = (typeof STUDIO_FIELDS)[number];

const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

/** The Studio's part of a goal, for telling whether an edit changed anything and whether a save was accepted. */
export function goalSignature(g: Goal): string {
  return JSON.stringify(STUDIO_FIELDS.map((k) => g[k] ?? null).concat([g.id, g.status]));
}

/** Whether an edit changes anything the Studio decides. */
export function editChanges(opened: Goal, draft: Goal): boolean {
  return STUDIO_FIELDS.some((k) => !same(opened[k], draft[k]));
}

function mergeSteps(opened: GoalMilestone[] | undefined, draft: GoalMilestone[] | undefined, stored: GoalMilestone[] | undefined): GoalMilestone[] | undefined {
  const before = new Map((opened ?? []).map((m) => [m.id, m]));
  const now = new Map((stored ?? []).map((m) => [m.id, m]));
  const out: GoalMilestone[] = [];
  for (const m of draft ?? []) {
    const was = before.get(m.id);
    const there = now.get(m.id);
    if (was && !there) continue; // deleted elsewhere while the Studio was open
    const step: GoalMilestone = { id: m.id, title: m.title };
    const title = was && there && same(was.title, m.title) ? there.title : m.title;
    const dueOn = was && there && same(was.dueOn, m.dueOn) ? there.dueOn : m.dueOn;
    step.title = title;
    if (dueOn) step.dueOn = dueOn;
    // Ticking a step is done on the goal, never in the Studio: its state is the stored one.
    const doneOn = there ? there.doneOn : m.doneOn;
    if (doneOn) step.doneOn = doneOn;
    out.push(step);
  }
  // Steps added elsewhere in the meantime stay.
  for (const m of stored ?? []) if (!before.has(m.id) && !out.some((x) => x.id === m.id)) out.push({ ...m });
  return out.length ? out : undefined;
}

/**
 * The goal Finish writes for an edit: the goal as it is stored now, with
 * the Studio's changes on top. A field the student changed in the Studio
 * takes their value; one they left alone keeps whatever it is now, so a
 * progress update, a ticked step, a note, a link or a status change made
 * elsewhere while the Studio was open is never written over with the copy
 * the Studio opened with.
 */
export function rebaseGoal(draft: Goal, opened: Goal, stored: Goal | undefined): Goal {
  if (!stored) return draft;
  const out: Goal = { ...stored };
  const w = out as unknown as Record<StudioField, unknown>;
  for (const k of STUDIO_FIELDS) {
    if (k === "milestones") continue;
    const changed = !same(opened[k], draft[k]);
    const value = changed ? draft[k] : stored[k];
    if (value === undefined) delete w[k];
    else w[k] = value;
  }
  const steps = mergeSteps(opened.milestones, draft.milestones, stored.milestones);
  if (steps) out.milestones = steps;
  else delete out.milestones;
  if (out.metric === "milestones") out.target = steps?.length ?? 0;
  return out;
}

/** Whether a starting figure typed in the Studio is a reading to keep in the goal's history. */
export function startingReading(draft: Goal, opened: Goal): number | null {
  if (trackingOf(draft) !== "self") return null;
  const now = draft.current ?? 0;
  return round(now, 2) !== round(opened.current ?? 0, 2) ? Math.max(0, now) : null;
}

/**
 * The store accepted the goal as intended, read back rather than assumed,
 * and with it the starting reading when there was one (the store keeps a
 * reading to two decimals, one per day).
 */
export function verifySaved(back: Goal | undefined, intended: Goal, reading: number | null, today: ISODate): boolean {
  if (!back) return false;
  const current = reading == null ? intended.current : Math.round(reading * 100) / 100;
  if (goalSignature(back) !== goalSignature({ ...intended, current })) return false;
  if (reading == null) return true;
  return (back.progressLog ?? []).some((e) => e.date === today && e.value === current);
}

/**
 * Whether an edit changes which records an automatically counted goal
 * reads: the dates its window covers today. Changing the period of a goal
 * you update yourself, or of a checklist, changes no record's meaning.
 */
export function windowChange(opened: Goal, draft: Goal, today: ISODate): { from: { start: ISODate; end: ISODate }; to: { start: ISODate; end: ISODate } } | null {
  if (trackingOf(draft) !== "auto" || trackingOf(opened) !== "auto" || opened.metric !== draft.metric) return null;
  if (!goalCapability(goalTypeOf(draft)).usesPeriod) return null;
  const a = goalWindow(opened, today);
  const b = goalWindow(draft, today);
  if (a.start === b.start && a.end === b.end) return null;
  return { from: { start: a.start, end: a.end }, to: { start: b.start, end: b.end } };
}

/* ── how a save stands ───────────────────────────────────────── */

export type GoalSaveStatus =
  | { phase: "idle" }
  | { phase: "saving" }
  | { phase: "saved"; at: string; durability: "device" | "demo" }
  | { phase: "failed"; reason: "storage" | "error" | "deleted" | "account" };

export interface SyncView {
  mode: "cloud" | "local" | "demo";
  status?: string;
  pending?: boolean;
  lastSyncedAt?: string | null;
}

export interface SaveLabel {
  text: string;
  tone: "quiet" | "busy" | "done" | "pending" | "problem";
  detail: string;
  retry: boolean;
}

const PAUSED = new Set(["offline", "error", "held", "recovery", "outdated"]);

/**
 * The save state, in four words a student can rely on: Saving…, Saved on
 * this device, Synced (only once a sync has finished after the save), or
 * Couldn't save. Waiting to sync sits between the last two.
 */
export function goalSaveLabel(s: GoalSaveStatus, sync: SyncView): SaveLabel {
  if (s.phase === "saving") return { text: "Saving…", tone: "busy", detail: "Saving your goal.", retry: false };
  if (s.phase === "failed") {
    if (s.reason === "storage") return { text: "Couldn't save — try again", tone: "problem", detail: "This browser didn't keep the goal, so it isn't saved yet. Everything you entered is still here.", retry: true };
    if (s.reason === "deleted") return { text: "This goal was deleted elsewhere", tone: "problem", detail: "It was deleted in another tab or on another device, so these changes weren't written back.", retry: false };
    if (s.reason === "account") return { text: "Not saved: the account changed", tone: "problem", detail: "Another account is open now, so nothing was saved to it.", retry: false };
    return { text: "Couldn't save — try again", tone: "problem", detail: "Something went wrong while saving. Everything you entered is still here.", retry: true };
  }
  if (s.phase === "idle") return { text: "", tone: "quiet", detail: "", retry: false };
  if (s.durability === "demo") return { text: "Saved in this demo", tone: "done", detail: "The demo keeps nothing once you leave it.", retry: false };
  if (sync.mode !== "cloud") return { text: "Saved on this device", tone: "done", detail: "Kept in this browser.", retry: false };
  const synced = !sync.pending && sync.status === "synced" && Boolean(sync.lastSyncedAt && sync.lastSyncedAt >= s.at);
  if (synced) return { text: "Synced", tone: "done", detail: "Saved on this device and in your account.", retry: false };
  if (sync.status && PAUSED.has(sync.status))
    return {
      text: "Saved on this device",
      tone: "pending",
      detail: sync.status === "offline" ? "You're offline. It syncs to your account when you're back." : "It syncs to your account once syncing can carry on.",
      retry: false,
    };
  return { text: "Waiting to sync", tone: "pending", detail: "Saved on this device, and on its way to your account.", retry: false };
}

/* ── the first goal ──────────────────────────────────────────── */

/**
 * Sentences to start from, each the words of an existing template
 * (lib/intent/templates.ts) that the INTENT Engine reads completely: a
 * supported metric, a target and a period. Choosing one fills the Studio
 * in; nothing is saved until Finish.
 */
export const EXAMPLE_INTENTS: { template: string; text: string }[] = [
  { template: "study", text: "Study 40 hours this week" },
  { template: "topics", text: "Complete 10 topics this week" },
  { template: "mocks", text: "Attempt five mock tests this month" },
  { template: "books", text: "Finish reading a book this month" },
];
