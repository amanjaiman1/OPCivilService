import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { MemoryStorage } from "./memory-storage";
import { batchAccountWrites, enableWrites, setActiveAccount, setStorageBackend } from "@/lib/account/scope";
import { useChronicle, blankChronicleState } from "@/lib/store";
import type { JournalEntry, PlanItem, RoadmapPlan } from "@/lib/types";
import { blankItem, blankPlan, buildPlanReviewSnapshot, carryForward, weekStartOf } from "@/lib/roadmap";
import {
  carryPlanFor,
  childrenToCreate,
  cleanNewItems,
  draftPlanFor,
  independentsFor,
  journeyPicture,
  landedAsIntended,
  librarySections,
  monthPath,
  nextActivity,
  nextStep,
  nowIndex,
  parseView,
  periodChosen,
  periodInWords,
  planFieldsSignature,
  planToSave,
  reviewEvidence,
  savedWords,
  splitLines,
  studioConflict,
  studioItem,
  studioSignature,
  summarize,
  viewHref,
  weekPath,
  yearPath,
  NO_OPTIONS,
} from "@/lib/horizon";

/* ════════════════════════════════════════════════════════════════
   PROJECT HORIZON — the Roadmap's views and decisions (lib/horizon.ts)
   The addresses (old and new), the next step and why it was chosen, the
   Journey's picture, My plans' sections, the Horizon Path, what Finish
   planning saves (and that a retry never adds twice), changes made
   elsewhere, carrying forward, the review's evidence and the save words.
   ════════════════════════════════════════════════════════════════ */

const T = "2027-01-01T09:00:00.000Z";
const store = () => useChronicle.getState();
const week = (start: string, over: Partial<RoadmapPlan> = {}): RoadmapPlan => ({ ...blankPlan("week", { start }, T), ...over });
const month = (key: string, over: Partial<RoadmapPlan> = {}): RoadmapPlan => ({ ...blankPlan("month", { month: key }, T), ...over });
const year = (y: number, over: Partial<RoadmapPlan> = {}): RoadmapPlan => ({ ...blankPlan("year", { year: y }, T), ...over });
const act = (title: string, over: Partial<PlanItem> = {}): PlanItem => ({ ...blankItem("activity", title, T), ...over });
const obj = (title: string, over: Partial<PlanItem> = {}): PlanItem => ({ ...blankItem("objective", title, T), ...over });
const mile = (title: string, over: Partial<PlanItem> = {}): PlanItem => ({ ...blankItem("milestone", title, T), ...over });
const q = (s: string) => new URLSearchParams(s);

beforeEach(() => {
  setStorageBackend(new MemoryStorage() as unknown as Storage);
  setActiveAccount(null);
  useChronicle.setState(blankChronicleState());
});

/* ── addresses ───────────────────────────────────────────────────── */

test("every older Roadmap address still opens what it opened", () => {
  assert.deepEqual(parseView(q("")), { kind: "journey" });
  assert.deepEqual(parseView(q("tab=overview")), { kind: "journey" });
  assert.deepEqual(parseView(q("tab=years")), { kind: "library", level: "year", find: false, overdue: false });
  assert.deepEqual(parseView(q("tab=months")), { kind: "library", level: "month", find: false, overdue: false });
  assert.deepEqual(parseView(q("tab=weeks")), { kind: "library", level: "week", find: false, overdue: false });
  assert.deepEqual(parseView(q("tab=find&overdue=1")), { kind: "library", level: "all", find: true, overdue: true });
  assert.deepEqual(parseView(q("plan=wk_1")), { kind: "plan", planId: "wk_1" });
  assert.deepEqual(parseView(q("plan=wk_1&item=pa_2")), { kind: "plan", planId: "wk_1", item: "pa_2" });
  // The dashboard's "Plan this week": the Studio, with the week chosen.
  assert.deepEqual(parseView(q("new=week&start=2027-01-11")), { kind: "studio", request: { mode: "new", level: "week", start: "2027-01-11" } });
  assert.deepEqual(parseView(q("new=month&month=2027-02")), { kind: "studio", request: { mode: "new", level: "month", month: "2027-02" } });
  // Nonsense in the address is ignored rather than guessed at.
  assert.deepEqual(parseView(q("new=week&start=2027-02-30")), { kind: "studio", request: { mode: "new", level: "week" } });
  assert.deepEqual(parseView(q("tab=nowhere")), { kind: "journey" });
});

test("the new views have addresses of their own, and they read back the same", () => {
  const views = [
    { kind: "journey" },
    { kind: "library", level: "all", find: false, overdue: false },
    { kind: "library", level: "week", find: false, overdue: false },
    { kind: "studio", request: { mode: "new" } },
    { kind: "studio", request: { mode: "new", level: "week", start: "2027-01-11", parentId: null, carryFrom: "wk_0" } },
    { kind: "studio", request: { mode: "new", level: "year", year: 2028 } },
    { kind: "studio", request: { mode: "edit", planId: "mo_1" } },
    { kind: "plan", planId: "wk_1", item: "pa_1" },
    { kind: "plan", planId: "wk_1", add: true },
    { kind: "plan", planId: "wk_1", carry: true },
    { kind: "review", planId: "wk_1" },
  ] as const;
  for (const v of views) {
    const href = viewHref(v as never);
    assert.ok(href.startsWith("/roadmap"));
    assert.deepEqual(parseView(new URL(href, "http://x").searchParams), v, href);
  }
  assert.equal(viewHref({ kind: "journey" }), "/roadmap");
  assert.equal(viewHref({ kind: "review", planId: "wk_1" }), "/roadmap?plan=wk_1&view=review");
});

test("a period chosen elsewhere skips the Studio's first step; a level alone doesn't", () => {
  assert.equal(periodChosen({ mode: "new" }), false);
  assert.equal(periodChosen({ mode: "new", level: "week" }), false);
  assert.equal(periodChosen({ mode: "new", level: "week", start: "2027-01-11" }), true);
  assert.equal(periodChosen({ mode: "new", level: "month", month: "2027-02" }), true);
  assert.equal(periodChosen({ mode: "new", level: "year", year: 2027 }), true);
  assert.equal(periodChosen({ mode: "edit", planId: "x" }), true);
});

/* ── the next step ───────────────────────────────────────────────── */

test("next step: an empty Roadmap asks for a first plan; nothing is created for you", () => {
  const s = nextStep([], "2027-01-13", 1);
  assert.equal(s.id, "first-plan");
  assert.equal(s.label, "Create my first plan");
  assert.deepEqual(s.action, { kind: "studio", request: { mode: "new" } });
});

test("next step: a week with nothing in it asks for its first activity", () => {
  const w = week("2027-01-11");
  const s = nextStep([w], "2027-01-13", 1);
  assert.equal(s.id, "add-activity");
  assert.deepEqual(s.action, { kind: "plan", planId: w.id, add: true });
});

test("next step: the activity suggested next, and the reason it was chosen", () => {
  const today = "2027-01-13";
  const first = act("Read chapter 1");
  const high = act("Revise Polity", { priority: "High" });
  const late = act("Notes on the Revolt", { targetDate: "2027-01-12" });
  const w = week("2027-01-11", { items: [first, high, late] });
  // An earlier date still open comes first, and says why.
  let n = nextActivity([w], w, today)!;
  assert.equal(n.item.id, late.id);
  assert.match(n.why, /12 Jan/);
  // Then High priority…
  const w2 = { ...w, items: [first, high] };
  n = nextActivity([w2], w2, today)!;
  assert.equal(n.item.id, high.id);
  assert.equal(n.why, "It's marked High priority.");
  // …then your own order.
  const w3 = { ...w, items: [first, act("Second")] };
  assert.equal(nextActivity([w3], w3, today)!.why, "It's the first open activity in your list.");
  const s = nextStep([w], today, 1);
  assert.equal(s.id, "continue-week");
  assert.deepEqual(s.action, { kind: "plan", planId: w.id, item: late.id });
  assert.match(s.detail, /0 of 3 activities done/);
  assert.ok(s.reason);
});

test("next step: at the end of a week, review it; once reviewed, plan the next", () => {
  const w = week("2027-01-11", { items: [act("Read", { status: "completed", completedAt: T, completedOn: "2027-01-12" }), act("Write")] });
  // Sunday, the last day.
  const s = nextStep([w], "2027-01-17", 1);
  assert.equal(s.id, "review-week");
  assert.deepEqual(s.action, { kind: "review", planId: w.id });
  const reviewed = { ...w, review: { reviewedAt: "2027-01-17T10:00:00.000Z" } };
  const n = nextStep([reviewed], "2027-01-17", 1);
  assert.equal(n.id, "plan-next-week");
  assert.equal(n.action.kind, "studio");
  if (n.action.kind === "studio") {
    assert.equal(n.action.request.start, "2027-01-18");
    // The unfinished activity is offered, not moved.
    assert.equal(n.action.request.carryFrom, w.id);
  }
});

test("next step: no plan this week but last week ended unreviewed: review it, or plan this week instead", () => {
  const last = week("2027-01-04", { items: [act("Open one")] });
  const s = nextStep([last], "2027-01-13", 1);
  assert.equal(s.id, "review-last-week");
  assert.deepEqual(s.action, { kind: "review", planId: last.id });
  assert.equal(s.secondary?.action.kind, "studio");
  // Reviewed: plan this week, with its unfinished work offered.
  const reviewed = { ...last, review: { reviewedAt: T } };
  const p = nextStep([reviewed], "2027-01-13", 1);
  assert.equal(p.id, "plan-week");
  assert.deepEqual(p.action, { kind: "studio", request: { mode: "new", level: "week", start: "2027-01-11", carryFrom: last.id } });
  assert.match(p.reason ?? "", /unfinished item/);
});

test("next step: plan this week follows the week start you chose", () => {
  const m = month("2027-01");
  const s = nextStep([m], "2027-01-13", 0);
  assert.equal(s.id, "plan-week");
  // Weeks starting on Sunday: Sunday 10 January.
  assert.deepEqual(s.action, { kind: "studio", request: { mode: "new", level: "week", start: "2027-01-10" } });
  assert.match(s.detail, /10 – 16 Jan 2027/);
});

test("next step reads the plans and never changes them", () => {
  const plans = [year(2027), month("2027-01"), week("2027-01-11", { items: [act("A"), obj("B"), mile("C")] })];
  const before = structuredClone(plans);
  for (const day of ["2027-01-11", "2027-01-13", "2027-01-17", "2027-01-20"]) nextStep(plans, day, 1);
  assert.deepEqual(plans, before);
});

/* ── the Journey's picture ───────────────────────────────────────── */

test("the Living Journey joins plans only where one really sits inside the other", () => {
  const y = year(2027);
  const m = month("2027-01", { parentId: y.id });
  const w = week("2027-01-11");
  let p = journeyPicture([y, m, w], "2027-01-13", 1);
  assert.equal(p.links.monthYear, true);
  assert.equal(p.links.weekMonth, false, "a week standing alone is drawn apart");
  assert.equal(p.empty, false);
  p = journeyPicture([y, m, { ...w, parentId: m.id }], "2027-01-13", 1);
  assert.equal(p.links.weekMonth, true);
  const none = journeyPicture([], "2027-01-13", 1);
  assert.equal(none.empty, true);
  assert.equal(none.week.plan, undefined);
  assert.equal(none.week.period, "11 – 17 Jan 2027");
});

/* ── My plans ────────────────────────────────────────────────────── */

test("My plans: now, coming up and earlier; a plan whose dates passed is earlier, not completed", () => {
  const now = week("2027-01-11", { items: [act("A")] });
  const next = week("2027-01-18");
  const past = week("2027-01-04", { items: [act("Open")] });
  const y = year(2027, { archivedAt: T });
  const inside = month("2027-02", { parentId: y.id });
  const s = librarySections([now, next, past, y, inside], "2027-01-13", "all", false);
  assert.deepEqual(
    s.map((x) => [x.key, x.plans.map((p) => p.id)]),
    [
      ["now", [now.id]],
      ["upcoming", [next.id]],
      ["earlier", [past.id]],
    ],
  );
  const shown = librarySections([now, next, past, y, inside], "2027-01-13", "all", true);
  assert.deepEqual(shown.find((x) => x.key === "archived")?.plans.map((p) => p.id).sort(), [y.id, inside.id].sort(), "a plan inside an archived one is archived with it");
  const sum = summarize([past], past, "2027-01-13");
  assert.equal(sum.when, "ended");
  assert.equal(sum.allDone, false);
  assert.match(sum.whenLabel, /^Ended/);
  assert.equal(librarySections([now, next], "2027-01-13", "month", false).length, 0);
});

/* ── the Horizon Path ────────────────────────────────────────────── */

test("a year's path follows its own dates, even when they don't run January to December", () => {
  const y = year(2026, { start: "2026-07-01", end: "2027-06-30" });
  const mine = month("2026-09", { parentId: y.id, items: [act("A", { status: "completed", completedAt: T }), act("B")] });
  const other = month("2026-10");
  const ms = mile("Prelims mock", { targetDate: "2026-11-15" });
  const plans = [{ ...y, items: [ms] }, mine, other];
  const path = yearPath(plans, plans[0], "2026-09-10");
  assert.equal(path.length, 12);
  assert.equal(path[0].key, "2026-07");
  assert.equal(path[11].key, "2027-06");
  const sep = path.find((p) => p.key === "2026-09")!;
  assert.equal(sep.plan?.id, mine.id);
  assert.equal(sep.when, "current");
  assert.equal(sep.work, "partial");
  assert.equal(sep.summary, "1 of 2 done");
  const oct = path.find((p) => p.key === "2026-10")!;
  assert.equal(oct.plan?.id, other.id);
  assert.ok(oct.elsewhere, "a month on its own is shown, and said to be elsewhere");
  assert.equal(path.find((p) => p.key === "2026-08")!.work, "unplanned");
  assert.deepEqual(path.find((p) => p.key === "2026-11")!.milestones.map((m) => m.title), ["Prelims mock"]);
  assert.equal(nowIndex(path), 2);
});

test("a month's path: the weeks that belong to it, and a week planned inside it that leans into the month before", () => {
  const m = month("2027-01");
  const own = week("2027-01-25", { parentId: m.id });
  let keys = monthPath([m, own], m, "2027-01-13", 1).map((p) => p.key);
  assert.deepEqual(keys, ["2027-01-04", "2027-01-11", "2027-01-18", "2027-01-25"], "the week of 28 Dec belongs to December");
  // Planned inside January although most of it is in December: it's on January's path, as January's.
  const lean = week("2026-12-28", { parentId: m.id });
  const path = monthPath([m, own, lean], m, "2027-01-13", 1);
  keys = path.map((p) => p.key);
  assert.equal(keys[0], "2026-12-28");
  assert.equal(path[0].elsewhere, undefined);
  assert.equal(path.find((p) => p.key === "2027-01-11")!.work, "unplanned");
  assert.equal(path.find((p) => p.key === "2027-01-11")!.when, "current");
  // A week planned on its own is shown, and said to be elsewhere.
  const alone = week("2027-01-18");
  assert.ok(monthPath([m, alone], m, "2027-01-13", 1).find((p) => p.key === "2027-01-18")!.elsewhere);
});

test("a week's path: seven days, with what's due on each; undated work isn't on a day", () => {
  const w = week("2027-01-11", {
    items: [act("Mon", { targetDate: "2027-01-11", status: "completed", completedAt: T }), act("Wed", { targetDate: "2027-01-13" }), act("No date"), mile("Test", { targetDate: "2027-01-17" })],
  });
  const days = weekPath(w, "2027-01-13");
  assert.equal(days.length, 7);
  assert.equal(days[0].work, "done");
  assert.equal(days[2].work, "partial");
  assert.equal(days[2].when, "current");
  assert.equal(days[1].work, "empty");
  assert.equal(days[6].milestones[0].title, "Test");
  assert.equal(days.reduce((n, d) => n + (d.itemIds?.length ?? 0), 0), 3);
});

/* ── the Planning Studio ─────────────────────────────────────────── */

test("a Studio draft is only the period, with its parent suggested; on its own when asked", () => {
  const m = month("2027-01");
  const d = draftPlanFor({ mode: "new", level: "week", start: "2027-01-11" }, "week", [m], "2027-01-13", 1);
  assert.equal(d.start, "2027-01-11");
  assert.equal(d.end, "2027-01-17");
  assert.equal(d.parentId, m.id);
  assert.equal(d.title, undefined);
  assert.equal(d.items, undefined);
  const alone = draftPlanFor({ mode: "new", level: "week", start: "2027-01-11", parentId: null }, "week", [m], "2027-01-13", 1);
  assert.equal(alone.parentId, undefined);
  const thisWeek = draftPlanFor({ mode: "new" }, "week", [], "2027-01-13", 0);
  assert.equal(thisWeek.start, weekStartOf("2027-01-13", 0));
});

test("pasted lines become one item each, in the words written; list marks are left off", () => {
  assert.deepEqual(splitLines("- Read Chapter 1\n• Make revision notes\n\n3. Solve 25 practice questions\n   "), ["Read Chapter 1", "Make revision notes", "Solve 25 practice questions"]);
  assert.deepEqual(splitLines("Revise fundamental rights"), ["Revise fundamental rights"]);
  // A hyphen inside the words stays.
  assert.deepEqual(splitLines("Self-study - Part 2"), ["Self-study - Part 2"]);
});

test("Finish planning: a new plan saves its period, its strategic objectives and only real items", () => {
  const m = draftPlanFor({ mode: "new", level: "month", month: "2027-02" }, "month", [], "2027-01-13", 1);
  const draft = { ...m, title: "  Polity foundation  ", objectives: [" Finish Laxmikanth ", "", "Answer writing"], goalIds: ["g2", "g1", "g2"] };
  const items = [studioItem("activity", " Read Chapter 1 "), studioItem("activity", "   "), studioItem("milestone", "Unit test", "2027-02-20")];
  const out = planToSave(draft, items);
  assert.deepEqual(out.objectives, ["Finish Laxmikanth", "Answer writing"]);
  assert.deepEqual(out.goalIds, ["g1", "g2"]);
  assert.deepEqual(out.items?.map((i) => [i.kind, i.title, i.targetDate]), [
    ["activity", "Read Chapter 1", undefined],
    ["milestone", "Unit test", "2027-02-20"],
  ]);
  assert.equal(store().savePlan(out), true);
  const back = store().plans.find((p) => p.id === out.id);
  assert.equal(landedAsIntended(out, back), true);
  assert.equal(back?.title, "Polity foundation");
  // A week's objectives are actionable items, never strategic text.
  const w = draftPlanFor({ mode: "new", level: "week", start: "2027-01-11" }, "week", [], "2027-01-13", 1);
  const wk = planToSave({ ...w, objectives: ["ignored"] }, [studioItem("objective", "Revise the Revolt of 1857")]);
  assert.equal(wk.objectives, undefined);
  assert.equal(wk.items?.[0].kind, "objective");
});

test("Finish planning on a plan being changed keeps its ids, its items, its review; a retry adds nothing twice", () => {
  const w = week("2027-01-11", { title: "Old", items: [act("Done one", { status: "completed", completedAt: T, completedOn: "2027-01-12" })], review: { wentWell: "Kept", reviewedAt: T } });
  store().savePlan(w);
  const stored = store().plans.find((p) => p.id === w.id)!;
  const added = studioItem("activity", "New one");
  const draft = { ...stored, title: "New title", items: undefined, review: undefined };
  const once = planToSave(draft, [added], stored);
  store().savePlan(once);
  const after = store().plans.find((p) => p.id === w.id)!;
  assert.equal(after.id, w.id);
  assert.equal(after.title, "New title");
  assert.deepEqual(after.items?.map((i) => i.id), [w.items![0].id, added.id]);
  assert.equal(after.items?.[0].completedOn, "2027-01-12", "a completion is kept as it was");
  assert.equal(after.review?.wentWell, "Kept");
  // Again (a retry after a refused write): the new item isn't added a second time.
  const twice = planToSave(draft, [added], after);
  assert.equal(twice.items?.filter((i) => i.id === added.id).length, 1);
  assert.equal(landedAsIntended(twice, after), true);
});

test("a change made elsewhere while editing is noticed: deleted, archived, or its fields changed", () => {
  const w = week("2027-01-11", { title: "Mine" });
  const sig = planFieldsSignature(w);
  assert.equal(studioConflict(null, undefined, []), null, "a new plan has nothing to clash with");
  assert.equal(studioConflict(sig, undefined, []), "deleted");
  assert.equal(studioConflict(sig, w, [w]), null);
  // A tick on one of its activities isn't a change to the plan's own fields.
  const ticked = { ...w, updatedAt: "2027-01-12T10:00:00.000Z", items: [act("A", { status: "completed" })] };
  assert.equal(studioConflict(sig, ticked, [ticked]), null);
  const renamed = { ...w, title: "Theirs" };
  assert.equal(studioConflict(sig, renamed, [renamed]), "changed");
  const y = year(2027, { archivedAt: T });
  const inside = { ...w, parentId: y.id };
  assert.equal(studioConflict(planFieldsSignature(inside), inside, [y, inside]), "archived");
});

test("the Studio knows when anything was written in it", () => {
  const plan = week("2027-01-11");
  const base = studioSignature({ level: "week", plan, items: [], options: NO_OPTIONS });
  assert.equal(studioSignature({ level: "week", plan: { ...plan }, items: [], options: { ...NO_OPTIONS } }), base);
  assert.notEqual(studioSignature({ level: "week", plan: { ...plan, focus: "History" }, items: [], options: NO_OPTIONS }), base);
  assert.notEqual(studioSignature({ level: "week", plan, items: [studioItem("activity", "Read")], options: NO_OPTIONS }), base);
  assert.equal(cleanNewItems([studioItem("activity", "  ")]).length, 0);
});

test("child plans and plans brought in: only the unplanned, only the ones standing alone", () => {
  const y = year(2027);
  const jan = month("2027-01");
  const febInside = month("2027-02", { parentId: "elsewhere" });
  const kids = childrenToCreate([y, jan, febInside], y, 1);
  assert.equal(kids.length, 10, "January and February already have plans");
  assert.ok(kids.every((k) => k.parentId === y.id && k.level === "month"));
  assert.deepEqual(independentsFor([y, jan, febInside], y).map((p) => p.id), [jan.id]);
  const m = month("2027-03");
  const ws = childrenToCreate([m], m, 1);
  assert.equal(ws.length, 4, "March 2027's own weeks start 1, 8, 15 and 22 March; the week of 29 March belongs to April");
});

test("a new plan's period words name the days, so a week starting midweek is plain", () => {
  assert.equal(periodInWords(week("2027-01-11")), "Mon 11 – Sun 17 Jan 2027");
  assert.equal(periodInWords(week("2026-12-31")), "Thu 31 Dec 2026 – Wed 6 Jan 2027");
  assert.equal(periodInWords(month("2027-02")), "February 2027");
});

/* ── carrying forward ────────────────────────────────────────────── */

test("carrying forward: into the next period, or, when that has gone by, the one you're in", () => {
  const a = act("Open");
  const done = act("Done", { status: "completed", completedAt: T });
  const ms = mile("Milestone");
  const w1 = week("2027-01-04", { items: [a, done, ms] });
  // On time: the next week, made blank if need be.
  let c = carryPlanFor([w1], w1, "2027-01-09", 1);
  assert.deepEqual(c.eligible.map((i) => i.id), [a.id], "only unfinished activities and objectives");
  assert.equal(c.targets.length, 1);
  assert.equal(c.targets[0].key, "next");
  assert.equal(c.targets[0].draft?.start, "2027-01-11");
  // Behind: the week of 11 Jan is over too, so this week is offered first.
  c = carryPlanFor([w1], w1, "2027-01-20", 1);
  assert.deepEqual(c.targets.map((t) => t.key), ["next", "current"]);
  assert.equal(c.preferred, "current");
  assert.equal(c.targets[1].draft?.start, "2027-01-18");
  // An archived destination can't take work.
  const y = year(2027, { archivedAt: T });
  const next = week("2027-01-11", { parentId: y.id });
  c = carryPlanFor([w1, y, next], w1, "2027-01-09", 1);
  assert.ok(c.targets[0].blocked);
  // A year doesn't carry.
  assert.deepEqual(carryPlanFor([y], y, "2027-01-09", 1).eligible, []);
});

test("carrying keeps the record: the original stays, marked, and the review counts it as carried", () => {
  const a = act("Open");
  const w1 = week("2027-01-04", { items: [a] });
  const w2 = week("2027-01-11");
  const { plans } = carryForward([w1, w2], w1.id, [a.id], w2.id, T);
  const from = plans.find((p) => p.id === w1.id)!;
  assert.equal(from.items?.[0].status, "deferred");
  const ev = reviewEvidence(plans, from, [], "2027-01-12");
  assert.deepEqual(ev.carried.map((i) => i.title), ["Open"]);
  assert.equal(ev.open.length, 0);
});

/* ── looking back ────────────────────────────────────────────────── */

test("the review's evidence follows the saved snapshot's own rules, and keeps the journal apart", () => {
  const m = month("2027-01");
  const w = week("2027-01-11", {
    parentId: m.id,
    items: [act("Read", { status: "completed", completedAt: T }), act("Write"), obj("Objective", { status: "completed", completedAt: T }), mile("Test"), act("Later", { status: "deferred" })],
  });
  const plans = [m, w];
  const journal: JournalEntry[] = [{ id: "j", date: "2027-01-12", totalHours: 3, blocks: [], mood: 3, energy: 3, motivation: 3, focus: 3 } as unknown as JournalEntry];
  const ev = reviewEvidence(plans, m, journal, "2027-01-31");
  const snap = buildPlanReviewSnapshot(plans, m, journal, "2027-01-31");
  assert.deepEqual(ev.completed.activity.map((i) => i.title), snap.activities);
  assert.deepEqual(ev.completed.objective.map((i) => i.title), snap.objectives);
  assert.deepEqual(ev.open.map((i) => i.title), snap.remaining);
  assert.deepEqual(ev.deferred.map((i) => i.title), snap.deferred);
  assert.equal(ev.planned.activity.length, 3);
  assert.equal(ev.recorded.hours, snap.studyHours);
  assert.equal(ev.plans, 2);
});

/* ── saving, as it stands ────────────────────────────────────────── */

test("save words: synced only once a sync has finished after the save", () => {
  const at = "2027-01-13T10:00:00.000Z";
  assert.equal(savedWords(at, { mode: "demo" }, false).text, "Saved in this demo");
  assert.equal(savedWords(at, { mode: "local" }, false).text, "Saved on this device");
  assert.equal(savedWords(at, { mode: "cloud", status: "synced", pending: false, lastSyncedAt: "2027-01-13T09:59:00.000Z" }, false).text, "Saved on this device", "a sync before the save isn't this save");
  assert.equal(savedWords(at, { mode: "cloud", status: "synced", pending: false, lastSyncedAt: "2027-01-13T10:00:05.000Z" }, false).text, "Synced");
  assert.equal(savedWords(at, { mode: "cloud", status: "synced", pending: true, lastSyncedAt: "2027-01-13T10:00:05.000Z" }, false).tone, "pending");
  const off = savedWords(at, { mode: "cloud", status: "offline", pending: true, lastSyncedAt: null }, false);
  assert.equal(off.text, "Saved on this device");
  assert.match(off.detail, /offline/);
  assert.equal(savedWords(at, { mode: "cloud", status: "synced" }, true).text, "Couldn't save on this device");
});

test("Finish planning's writes go to this browser together, in one write", () => {
  setActiveAccount("acct-1");
  useChronicle.setState(blankChronicleState());
  const storage = new MemoryStorage();
  let writes = 0;
  const real = storage.setItem.bind(storage);
  storage.setItem = (k: string, v: string) => {
    if (k.startsWith("upsc-chronicle-store:")) writes++;
    real(k, v);
  };
  setStorageBackend(storage as unknown as Storage);
  enableWrites();
  const y = year(2027);
  const kids = childrenToCreate([], y, 1);
  batchAccountWrites(() => {
    store().savePlan(y);
    store().addPlans(kids);
  });
  assert.equal(store().plans.length, 13);
  assert.equal(writes, 1, `${writes} writes for one Finish`);
});
