import { test } from "node:test";
import assert from "node:assert/strict";
import type { Goal, JournalEntry } from "@/lib/types";
import { computeGoalProgress, emptyGoal, type GoalData } from "@/lib/goals";
import { blankItem, blankPlan, withStatus } from "@/lib/roadmap";
import { weeklyGoalItems } from "@/lib/weekly-goal-items";
import { resolveIntent } from "@/lib/intent/recognize";
import { blankPlan as blankGoalPlan, goalFromPlan, planFromIntent, validatePlan } from "@/lib/intent/goal-adapter";
import { goalTemplates } from "@/lib/intent/templates";
import {
  DEFAULT_FILTER,
  EXAMPLE_INTENTS,
  achievementGroups,
  achievementLine,
  activeFilterChips,
  attentionText,
  chooseFocus,
  clearFilters,
  decideGoalSave,
  editChanges,
  focusReasonText,
  glance,
  goalMatches,
  goalSaveLabel,
  needsAttention,
  paceLine,
  progressFigure,
  rawPercent,
  rebaseGoal,
  remainingText,
  revealGoal,
  sortGoals,
  startingReading,
  timeLeft,
  verifySaved,
  weeklyMatches,
  windowChange,
  withRefine,
  withView,
} from "@/lib/ascend";

/* Thursday 3 December 2026: the Goals Engine's week runs Monday 30 Nov to Sunday 6 Dec. */
const TODAY = "2026-12-03";
const empty: GoalData = { journal: [], subjects: [], mocks: [], revisions: [], books: [], currentAffairs: [], reflections: [], mistakes: [], lifeLog: [] };
const day = (date: string, totalHours: number): JournalEntry => ({ date, totalHours, blocks: [] }) as unknown as JournalEntry;
const goal = (over: Partial<Goal>): Goal => ({ id: "g", title: "A goal", horizon: "Long-term", metric: "manual", target: 10, current: 0, status: "Active", createdOn: "2026-11-20", ...over });
const prog = (g: Goal, data: GoalData = empty) => computeGoalProgress(g, data, TODAY);

/* ── the focus ─────────────────────────────────────────────────── */

test("the focus: a reached target first, then the nearest date, then high priority, then the furthest behind", () => {
  const reached = goal({ id: "reached", target: 5, current: 5 });
  const soon = goal({ id: "soon", deadline: "2026-12-05" });
  const later = goal({ id: "later", deadline: "2026-12-09" });
  const high = goal({ id: "high", priority: "High", deadline: "2027-02-01" });
  const paused = goal({ id: "paused", status: "Paused", target: 5, current: 5 });
  assert.equal(chooseFocus([soon, later, high, reached, paused].map((g) => prog(g)))?.reason, "ready");
  assert.equal(chooseFocus([soon, later, high, reached, paused].map((g) => prog(g)))?.p.goal.id, "reached");
  const f = chooseFocus([later, high, soon].map((g) => prog(g)));
  assert.deepEqual([f?.p.goal.id, f?.reason], ["soon", "dueSoon"]);
  const h = chooseFocus([goal({ id: "plain", deadline: "2027-03-01" }), high].map((g) => prog(g)));
  assert.deepEqual([h?.p.goal.id, h?.reason], ["high", "priority"]);
  // Nothing but a goal past its date: still shown, and said so.
  const late = chooseFocus([goal({ id: "late", deadline: "2026-11-30" })].map((g) => prog(g)));
  assert.deepEqual([late?.p.goal.id, late?.reason], ["late", "overdue"]);
  assert.equal(chooseFocus([goal({ status: "Completed" })].map((g) => prog(g))), null, "no active goal, no focus");
  // A goal that starts again each week is due when the week ends.
  const weekly = chooseFocus([goal({ id: "month", deadline: "2027-01-20" }), goal({ id: "week", horizon: "Weekly", metric: "studyHours", target: 40 })].map((g) => prog(g)));
  assert.deepEqual([weekly?.p.goal.id, weekly?.reason], ["week", "dueSoon"]);
  assert.equal(focusReasonText("dueSoon", weekly!.p), "This week ends in 3 days.");
});

test("the focus never changes a goal: the same goals give the same choice, and nothing is written", () => {
  const goals = [goal({ id: "a", deadline: "2026-12-06" }), goal({ id: "b" })];
  const before = JSON.stringify(goals);
  const one = chooseFocus(goals.map((g) => prog(g)));
  const two = chooseFocus(goals.map((g) => prog(g)));
  assert.equal(one?.p.goal.id, two?.p.goal.id);
  assert.equal(JSON.stringify(goals), before);
});

/* ── needs attention and recovery ─────────────────────────────── */

test("needs attention uses the engine's health and overdue rules, and explains what happened in the goal's figures", () => {
  const late = prog(goal({ id: "late", title: "Finish notes", deadline: "2026-11-30", target: 20, current: 12, unit: "pages" }));
  assert.equal(needsAttention(late, TODAY), true);
  const text = attentionText(late, TODAY);
  assert.match(text, /Your target date, 30 Nov 2026, has passed at 12 of 20 pages\./);
  assert.doesNotMatch(text, /fail|lazy|undisciplined/i);
  // Study hours behind an even pace this week: the engine's own pace figure.
  const hours = goal({ id: "hours", metric: "studyHours", horizon: "Weekly", target: 40, deadline: "2026-12-06" });
  const behind = prog(hours, { ...empty, journal: [day("2026-11-30", 2)] });
  assert.equal(behind.health, "behind");
  assert.equal(needsAttention(behind, TODAY), true);
  assert.match(attentionText(behind, TODAY), /^2 of 40 hours so far\. About 12\.7 hours a day over the 3 days left would reach it\.$/);
  assert.equal(needsAttention(prog(goal({ status: "Paused", deadline: "2026-11-30" })), TODAY), false, "a paused goal isn't asking for attention");
  // Set this morning in a week that began on Monday: behind by the engine's even pace, but not flagged for it yet.
  const fresh = prog({ ...hours, id: "fresh", createdOn: TODAY });
  assert.equal(fresh.health, "behind");
  assert.equal(needsAttention(fresh, TODAY), false);
  // A goal that can't measure itself until a subject is chosen needs a look; one with nothing recorded yet doesn't.
  assert.equal(needsAttention(prog(goal({ metric: "subjectHours", horizon: "Weekly" })), TODAY), true);
  assert.equal(needsAttention(prog(goal({ metric: "mockAverage", horizon: "Monthly", target: 60 })), TODAY), false);
});

/* ── the library ──────────────────────────────────────────────── */

test("views, refinements, category and search combine, and the weekly Roadmap targets follow the same filters", () => {
  const list = [
    goal({ id: "a", title: "Polity notes", category: "Syllabus", milestones: [{ id: "m", title: "Emergency provisions" }] }),
    goal({ id: "b", title: "Mock series", status: "Completed", completedOn: "2026-12-01" }),
    goal({ id: "c", title: "Late one", deadline: "2026-11-30" }),
    goal({ id: "d", title: "Rest", status: "Paused" }),
  ].map((g) => prog(g));
  const ids = (f: typeof DEFAULT_FILTER) => list.filter((p) => goalMatches(p, f, TODAY)).map((p) => p.goal.id);
  assert.deepEqual(ids(DEFAULT_FILTER), ["a", "c"]);
  assert.deepEqual(ids({ ...DEFAULT_FILTER, view: "completed" }), ["b"]);
  assert.deepEqual(ids({ ...DEFAULT_FILTER, view: "all" }), ["a", "b", "c", "d"]);
  assert.deepEqual(ids(withRefine(DEFAULT_FILTER, "overdue")), ["c"]);
  assert.deepEqual(ids(withRefine(DEFAULT_FILTER, "paused")), ["d"], "Paused widens the view to all goals");
  assert.equal(withRefine(DEFAULT_FILTER, "paused").view, "all");
  assert.equal(withView(withRefine(DEFAULT_FILTER, "paused"), "active").refine, null, "a refinement that doesn't fit the view goes");
  assert.deepEqual(ids({ ...DEFAULT_FILTER, query: "emergency" }), ["a"], "search reads steps");
  assert.deepEqual(ids({ ...DEFAULT_FILTER, category: "Syllabus" }), ["a"]);
  assert.deepEqual(activeFilterChips({ ...DEFAULT_FILTER, query: "x", category: "Health" }).map((c) => c.key), ["query", "category"]);
  assert.deepEqual(clearFilters({ ...DEFAULT_FILTER, query: "x", category: "Health", sort: "priority" }), { ...DEFAULT_FILTER, sort: "priority" });

  const objective = blankItem("objective", "Complete a practice set");
  const done = withStatus(blankItem("milestone", "Finish revision"), "completed");
  const week = { ...blankPlan("week", { start: "2026-11-30" }), items: [objective, done, blankItem("activity", "Read notes")] };
  const rows = weeklyGoalItems([week], TODAY);
  assert.deepEqual(rows.filter((r) => weeklyMatches(r, DEFAULT_FILTER)).map((r) => r.item.title), ["Complete a practice set"]);
  assert.deepEqual(rows.filter((r) => weeklyMatches(r, { ...DEFAULT_FILTER, view: "completed" })).map((r) => r.item.title), ["Finish revision"]);
  assert.equal(rows.filter((r) => weeklyMatches(r, { ...DEFAULT_FILTER, category: "Health" })).length, 0, "shared targets count as Study");
  assert.equal(rows.filter((r) => weeklyMatches(r, { ...DEFAULT_FILTER, query: "practice" })).length, 1);
});

test("a goal saved under a filter that would hide it is brought into view", () => {
  const p = prog(goal({ id: "new", title: "Read 100 pages" }));
  const hiding = { ...DEFAULT_FILTER, view: "completed" as const, query: "mock", sort: "priority" as const };
  assert.deepEqual(revealGoal(p, hiding, TODAY), { ...DEFAULT_FILTER, sort: "priority" });
  const showing = { ...DEFAULT_FILTER, query: "read" };
  assert.equal(revealGoal(p, showing, TODAY), showing, "a filter that already shows it stays");
  assert.equal(revealGoal(prog(goal({ status: "Paused" })), DEFAULT_FILTER, TODAY).view, "all");
});

test("sorting by progress puts the furthest along first", () => {
  const list = [goal({ id: "a", current: 2 }), goal({ id: "b", current: 8 }), goal({ id: "c", current: 5 })].map((g) => prog(g));
  assert.deepEqual(sortGoals(list, "progress").map((p) => p.goal.id), ["b", "c", "a"]);
});

/* ── remaining work, time and pace ────────────────────────────── */

test("remaining work is said only where the metric adds up that way", () => {
  const hours = prog(goal({ metric: "studyHours", horizon: "Weekly", target: 40 }), { ...empty, journal: [day("2026-11-30", 20), day("2026-12-01", 8.5)] });
  assert.equal(remainingText(hours), "11.5 hours remaining");
  assert.deepEqual(progressFigure(hours), { current: "28.5", target: "40", unit: "hours" });
  assert.equal(remainingText(prog(goal({ target: 130, current: 45, unit: "lectures" }))), "85 lectures remaining");
  const steps = prog(goal({ metric: "milestones", milestones: [{ id: "a", title: "A", doneOn: TODAY }, { id: "b", title: "B" }, { id: "c", title: "C" }] }));
  assert.equal(remainingText(steps), "2 steps left");
  assert.deepEqual(progressFigure(steps), { current: "1", target: "3", unit: "steps" });
  assert.equal(remainingText(prog(goal({ metric: "mockAverage", horizon: "Monthly", target: 65 }), { ...empty, mocks: [{ id: "m", date: "2026-12-02", score: 116, max: 200 }] as never })), "Aiming for 65%", "an average isn't work left to do");
  assert.equal(remainingText(prog(goal({ target: undefined, current: 0 }))), null, "a goal with no number says nothing");
  assert.equal(progressFigure(prog(goal({ target: undefined }))), null);
  assert.equal(remainingText(prog(goal({ target: 10, current: 12 }))), "Target reached");
});

test("progress beyond the target is shown as it is, never capped", () => {
  const p = prog(goal({ target: 40, current: 48 }));
  assert.equal(p.pct, 100, "the engine's bar figure stops at 100");
  assert.equal(rawPercent(p), 120);
  assert.equal(rawPercent(prog(goal({ target: 10, current: 0 }))), 0);
  assert.equal(rawPercent(prog(goal({ target: undefined }))), null);
});

test("time left says the exact day; the pace line only appears for amounts that add up", () => {
  assert.deepEqual(timeLeft(prog(goal({ deadline: "2026-12-06" })), TODAY), { text: "3 days left · until Sun 6 Dec", tone: "soon" });
  assert.deepEqual(timeLeft(prog(goal({ deadline: TODAY })), TODAY), { text: "Due today", tone: "soon" });
  assert.equal(timeLeft(prog(goal({ deadline: "2026-11-30" })), TODAY)?.tone, "past");
  assert.equal(timeLeft(prog(goal({ horizon: "Weekly" })), TODAY)?.text, "Every week · this week ends Sun 6 Dec");
  const hours = goal({ metric: "studyHours", horizon: "Weekly", target: 40, deadline: "2026-12-06" });
  assert.match(paceLine(prog(hours, { ...empty, journal: [day("2026-11-30", 10)] })) ?? "", /^About 10 hours a day over the 3 days left would reach it\.$/);
  assert.equal(paceLine(prog(goal({ metric: "mockAverage", horizon: "Monthly", target: 60 }))), null, "no linear pace for an average");
  assert.equal(paceLine(prog(goal({ metric: "studyStreak", target: 30 }))), null, "nor for a streak");
});

/* ── achievements ─────────────────────────────────────────────── */

test("achievements are completed goals by month, newest first; no completion date is made up", () => {
  const list = [
    goal({ id: "nov", title: "November", status: "Completed", completedOn: "2026-11-20" }),
    goal({ id: "dec", title: "December", status: "Completed", completedOn: "2026-12-02" }),
    goal({ id: "old", title: "Before dates were kept", status: "Completed" }),
    goal({ id: "open", title: "Still going" }),
  ].map((g) => prog(g));
  const groups = achievementGroups(list);
  assert.deepEqual(groups.map((g) => [g.label, g.items.map((p) => p.goal.id)]), [
    ["December 2026", ["dec"]],
    ["November 2026", ["nov"]],
    ["Completed earlier", ["old"]],
  ]);
  assert.equal(groups[2].items[0].goal.completedOn, undefined);
  assert.equal(achievementLine(prog(goal({ status: "Completed", target: undefined }))), "Marked complete");
  assert.equal(achievementLine(prog(goal({ status: "Completed", target: 3, current: 3, unit: "chapters" }))), "3 of 3 chapters");
});

test("at a glance keeps personal goals and shared Roadmap targets apart", () => {
  const list = [goal({ id: "a" }), goal({ id: "b", metric: "studyHours", horizon: "Weekly", target: 4 }), goal({ id: "c", status: "Completed" })].map((g) => prog(g));
  const week = { ...blankPlan("week", { start: "2026-11-30" }), items: [blankItem("objective", "Shared"), withStatus(blankItem("milestone", "Done"), "completed")] };
  const g = glance(list, { avgProgress: 0, completionRate: 0.33 }, weeklyGoalItems([week], TODAY), TODAY);
  assert.deepEqual([g.active, g.automatic, g.completed, g.sharedOpen, g.sharedCompleted], [2, 1, 1, 1, 1]);
});

/* ── Finish ───────────────────────────────────────────────────── */

test("Finish decides in order: invalid, a yes for a changed measure or period, the account, deleted elsewhere, nothing new, save", () => {
  const ok = { isNew: false, valid: true, measureNeedsYes: false, periodNeedsYes: false, sameAccount: true, existsInStore: true, changed: true };
  assert.equal(decideGoalSave({ ...ok, valid: false, measureNeedsYes: true }), "invalid");
  assert.equal(decideGoalSave({ ...ok, measureNeedsYes: true }), "confirm-measure");
  assert.equal(decideGoalSave({ ...ok, periodNeedsYes: true }), "confirm-period");
  assert.equal(decideGoalSave({ ...ok, sameAccount: false }), "account-changed");
  assert.equal(decideGoalSave({ ...ok, existsInStore: false }), "deleted-elsewhere");
  assert.equal(decideGoalSave({ ...ok, changed: false }), "nothing-new");
  assert.equal(decideGoalSave(ok), "save");
  assert.equal(decideGoalSave({ ...ok, isNew: true, existsInStore: false, changed: false }), "save", "a new goal always saves");
});

test("an edit is written on top of the goal as it is now: changes made elsewhere meanwhile are kept", () => {
  const opened = goal({
    id: "keep",
    title: "Polity",
    metric: "milestones",
    target: 2,
    milestones: [{ id: "a", title: "Part 1" }, { id: "b", title: "Part 2" }],
    notes: [{ id: "n1", date: "2026-12-01", text: "First note" }],
  });
  // While the Studio was open: a step ticked, a step added and a note written elsewhere.
  const stored: Goal = {
    ...opened,
    milestones: [{ id: "a", title: "Part 1", doneOn: TODAY }, { id: "b", title: "Part 2" }, { id: "c", title: "Added on the phone" }],
    notes: [...(opened.notes ?? []), { id: "n2", date: TODAY, text: "Second note" }],
    journalDates: [TODAY],
  };
  // In the Studio: renamed, step B renamed.
  const draft: Goal = { ...opened, title: "Finish Polity", milestones: [{ id: "a", title: "Part 1" }, { id: "b", title: "Part two" }] };
  const out = rebaseGoal(draft, opened, stored);
  assert.equal(out.id, "keep", "the same identifier");
  assert.equal(out.title, "Finish Polity");
  assert.deepEqual(out.milestones?.map((m) => [m.id, m.title, m.doneOn ?? null]), [
    ["a", "Part 1", TODAY],
    ["b", "Part two", null],
    ["c", "Added on the phone", null],
  ]);
  assert.equal(out.target, 3, "a checklist's target is its number of steps");
  assert.deepEqual(out.notes?.map((n) => n.id), ["n1", "n2"]);
  assert.deepEqual(out.journalDates, [TODAY]);
  assert.equal(editChanges(opened, draft), true);
  assert.equal(editChanges(opened, { ...opened }), false);
});

test("a progress update made elsewhere isn't written over by the figure the Studio opened with", () => {
  const opened = goal({ id: "lectures", target: 130, current: 40, unit: "lectures", progressLog: [{ id: "p1", date: "2026-12-01", value: 40 }] });
  const stored: Goal = { ...opened, current: 45, progressLog: [...(opened.progressLog ?? []), { id: "p2", date: TODAY, value: 45 }] };
  const draft: Goal = { ...opened, title: "Complete 130 lectures" };
  const out = rebaseGoal(draft, opened, stored);
  assert.equal(out.current, 45);
  assert.equal(out.progressLog?.length, 2);
  assert.equal(startingReading(draft, opened), null, "no new reading unless the figure was changed");
  assert.equal(startingReading({ ...draft, current: 50 }, opened), 50);
  assert.equal(startingReading({ ...draft, metric: "studyHours", current: 50 }, opened), null, "only a goal you update yourself takes a reading");
});

test("a save is confirmed by reading it back, starting reading included", () => {
  const intended = goal({ id: "x", title: "Read 100 pages", target: 100, current: 12, unit: "pages" });
  const back: Goal = { ...intended, current: 12, progressLog: [{ id: "p", date: TODAY, value: 12 }] };
  assert.equal(verifySaved(back, intended, 12, TODAY), true);
  assert.equal(verifySaved({ ...back, progressLog: [] }, intended, 12, TODAY), false, "the reading wasn't kept");
  assert.equal(verifySaved({ ...back, title: "Something else" }, intended, 12, TODAY), false);
  assert.equal(verifySaved(undefined, intended, null, TODAY), false);
});

test("changing the period of an automatically counted goal changes which records count, and says so", () => {
  const opened = goal({ metric: "studyHours", horizon: "Weekly", target: 40, deadline: "2026-12-06", createdOn: "2026-11-30" });
  const change = windowChange(opened, { ...opened, horizon: "Monthly", deadline: "2026-12-31" }, TODAY);
  assert.deepEqual(change, { from: { start: "2026-11-30", end: "2026-12-06" }, to: { start: "2026-12-01", end: "2026-12-31" } });
  assert.equal(windowChange(opened, { ...opened, title: "Renamed" }, TODAY), null);
  const manual = goal({ deadline: "2026-12-06" });
  assert.equal(windowChange(manual, { ...manual, deadline: "2026-12-20" }, TODAY), null, "a goal you update yourself reads no records");
});

test("the save state says Synced only once a sync has finished after the save", () => {
  const saved = { phase: "saved" as const, at: "2026-12-03T10:00:00.000Z", durability: "device" as const };
  assert.equal(goalSaveLabel({ phase: "saving" }, { mode: "cloud" }).text, "Saving…");
  assert.equal(goalSaveLabel(saved, { mode: "cloud", status: "syncing", pending: true, lastSyncedAt: "2026-12-03T09:00:00.000Z" }).text, "Waiting to sync");
  assert.equal(goalSaveLabel(saved, { mode: "cloud", status: "synced", pending: false, lastSyncedAt: "2026-12-03T09:59:00.000Z" }).text, "Waiting to sync", "a sync from before the save doesn't count");
  assert.equal(goalSaveLabel(saved, { mode: "cloud", status: "synced", pending: false, lastSyncedAt: "2026-12-03T10:00:05.000Z" }).text, "Synced");
  assert.equal(goalSaveLabel(saved, { mode: "cloud", status: "offline", pending: true }).text, "Saved on this device");
  assert.equal(goalSaveLabel(saved, { mode: "local" }).text, "Saved on this device");
  assert.equal(goalSaveLabel({ phase: "saved", at: saved.at, durability: "demo" }, { mode: "demo" }).text, "Saved in this demo");
  const failed = goalSaveLabel({ phase: "failed", reason: "storage" }, { mode: "cloud" });
  assert.deepEqual([failed.text, failed.retry], ["Couldn't save — try again", true]);
});

/* ── the first goal ───────────────────────────────────────────── */

test("each first-goal example is a template the INTENT Engine reads completely", () => {
  const templates = goalTemplates({ dailyHourTarget: 6 });
  const ctx = { entity: "goal" as const, today: TODAY, subjects: [], dailyHourTarget: 6 };
  for (const ex of EXAMPLE_INTENTS) {
    const t = templates.find((x) => x.id === ex.template);
    assert.ok(t, ex.template);
    const r = resolveIntent(ex.text, {}, ctx);
    assert.equal(r.clarify, undefined, `${ex.text}: asks a question`);
    const plan = planFromIntent(r, blankGoalPlan(), new Set(), TODAY);
    assert.equal(plan.type, t!.type, `${ex.text}: read as ${plan.type}`);
    const base = emptyGoal({ id: "example", createdOn: TODAY });
    assert.deepEqual(validatePlan(plan, base, TODAY, true), {}, `${ex.text}: not complete`);
    assert.equal(goalFromPlan(plan, base, TODAY).id, "example");
  }
});
