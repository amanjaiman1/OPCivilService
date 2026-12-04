import { test } from "node:test";
import assert from "node:assert/strict";
import type { Goal, Habit, JournalEntry, LifeEntry, PlanItem, Review, RevisionItem, RoadmapPlan } from "@/lib/types";
import type { FeatureKey } from "@/lib/features";
import type { ShownRecommendation } from "@/lib/coach";
import { firstNameOf, greetingFor, nextPhaseChange, phaseOf, taglineFor, type DayPhase } from "@/lib/genesis/day-atmosphere";
import {
  examState,
  goalsModel,
  habitsModel,
  homeStage,
  journeyDay,
  lifeModel,
  planModel,
  reviewModel,
  revisionModel,
  studyModel,
  type HabitsModel,
} from "@/lib/genesis/home-context";
import { countWord, nextSteps, type NextStepFacts } from "@/lib/genesis/next-step";
import { articleFor, momentsOfProgress } from "@/lib/genesis/moments";
import { along, journeyMarks, roadWidth } from "@/lib/genesis/journey";
import { habitContext, todayHabits } from "@/lib/habit-engine";
import type { GoalData } from "@/lib/goals";

/* Thursday 19 November 2026. The week (Monday start) runs from the 16th. */
const TODAY = "2026-11-19";
const at = (hh: number, mm = 0) => new Date(2026, 10, 19, hh, mm, 0, 0);

const day = (date: string, hours: number, extra: Partial<JournalEntry> = {}): JournalEntry => ({
  id: `j-${date}`,
  date,
  blocks: hours ? [{ subjectId: "polity", hours }] : [],
  totalHours: hours,
  mood: 4,
  energy: 3,
  motivation: 3,
  focus: 3,
  ...extra,
});
const rev = (id: string, nextDue: string, passes: string[] = []): RevisionItem => ({
  id,
  subjectId: "polity",
  topic: id,
  addedOn: "2026-10-01",
  nextDue,
  intervalDays: 3,
  repetitions: passes.length,
  confidence: 3,
  ...(passes.length ? { passes, lastRevised: passes[passes.length - 1] } : {}),
});
const goalData = (journal: JournalEntry[] = []): GoalData => ({ journal, subjects: [], mocks: [], revisions: [], books: [], currentAffairs: [], reflections: [], mistakes: [], lifeLog: [] });

/** Everything empty, as a new account is; each test changes what it needs. */
function facts(over: Partial<NextStepFacts> = {}, phase: DayPhase = "afternoon"): NextStepFacts {
  const study = studyModel([], [], [], TODAY, 6);
  const plan = planModel([], TODAY, 1);
  const goals = goalsModel([], goalData(), TODAY);
  return {
    today: TODAY,
    phase,
    stage: "beginning",
    study,
    revision: revisionModel([], TODAY),
    plan,
    goals,
    habits: { hasHabits: false, due: 0, done: 0, openManual: [] },
    life: { tracksSleep: true, sleepRecorded: false },
    review: { lastWeek: null, lived: false, written: false },
    coach: [],
    coachIds: new Set(),
    can: () => true,
    putOff: {},
    ...over,
  };
}

const established = (over: Partial<NextStepFacts> = {}, phase: DayPhase = "afternoon") => {
  const journal = ["2026-11-10", "2026-11-11", "2026-11-12", "2026-11-13", "2026-11-14", "2026-11-15", "2026-11-17", "2026-11-18"].map((d) => day(d, 5));
  return facts({ stage: "motion", study: studyModel(journal, [], [], TODAY, 6), ...over }, phase);
};

const coachRec = (id: string, rank: number, extra: Partial<ShownRecommendation> = {}): ShownRecommendation => ({
  id,
  area: "revision",
  rank,
  title: `Coach ${id}`,
  why: "Because the records say so.",
  evidence: [],
  action: { label: "Open the revision queue", href: "/revision" },
  fingerprint: `fp-${id}`,
  ...extra,
});

/* ── the day's atmosphere ─────────────────────────────────────── */

test("the phase of the day follows the local clock, with night running past midnight", () => {
  const cases: [number, number, DayPhase][] = [
    [0, 0, "night"],
    [4, 59, "night"],
    [5, 0, "dawn"],
    [6, 59, "dawn"],
    [7, 0, "morning"],
    [11, 59, "morning"],
    [12, 0, "afternoon"],
    [16, 59, "afternoon"],
    [17, 0, "evening"],
    [20, 59, "evening"],
    [21, 0, "night"],
    [23, 59, "night"],
  ];
  for (const [h, m, phase] of cases) assert.equal(phaseOf(at(h, m)), phase, `${h}:${m}`);
});

test("the next change of phase is the next boundary, crossing midnight to the next dawn", () => {
  assert.deepEqual(nextPhaseChange(at(12, 0)), at(17, 0));
  assert.deepEqual(nextPhaseChange(at(16, 59)), at(17, 0));
  assert.deepEqual(nextPhaseChange(at(4, 10)), at(5, 0));
  assert.deepEqual(nextPhaseChange(at(23, 30)), new Date(2026, 10, 20, 5, 0, 0, 0));
  assert.deepEqual(nextPhaseChange(at(21, 0)), new Date(2026, 10, 20, 5, 0, 0, 0));
});

test("greetings and lines say the time of day, and a name is greeted by its first word", () => {
  assert.equal(greetingFor("dawn"), "Good morning");
  assert.equal(greetingFor("night"), "Good night");
  assert.equal(taglineFor("morning"), "A new day, a little closer to your ambition.");
  assert.equal(taglineFor("afternoon"), "Keep moving, one meaningful step at a time.");
  assert.equal(firstNameOf("  Meera   Iyer "), "Meera");
  assert.equal(firstNameOf(""), "there");
});

/* ── what Home reads ──────────────────────────────────────────── */

test("study: a sleep-only stub isn't study, and the week's lights are days with hours", () => {
  const journal = [day("2026-11-13", 4), day("2026-11-17", 3), day("2026-11-18", 0, { sleepTime: "23:00", wakeTime: "06:30" }), day(TODAY, 2.5)];
  const s = studyModel(journal, [], [], TODAY, 6);
  assert.equal(s.todayHours, 2.5);
  assert.equal(s.daysStudied, 3);
  assert.equal(s.firstStudyDate, "2026-11-13");
  assert.deepEqual(s.week, [true, false, false, false, true, false, true]);
  assert.equal(s.streak, 1);
  assert.equal(s.streakIncludesToday, true);
  assert.equal(s.total14, 9.5);
  assert.equal(studyModel([day(TODAY, 0)], [], [], TODAY, 6).hasStudyEvidence, false);
  // A mock or a revision pass is study on record, as the first-entry notice counts it.
  assert.equal(studyModel([], [], [rev("r1", TODAY, ["2026-11-10"])], TODAY, 6).hasStudyEvidence, true);
});

test("revision: due counts today and earlier; passes are every recorded day", () => {
  const r = revisionModel([rev("a", "2026-11-17", ["2026-11-01", "2026-11-09"]), rev("b", TODAY), rev("c", "2026-11-22")], TODAY);
  assert.equal(r.due, 2);
  assert.equal(r.overdue, 1);
  assert.equal(r.nextDue, "2026-11-22");
  assert.deepEqual(r.passDates, ["2026-11-01", "2026-11-09"]);
});

const item = (id: string, extra: Partial<PlanItem> = {}): PlanItem => ({ id, kind: "activity", title: id, status: "notStarted", createdAt: "2026-11-16T08:00:00Z", ...extra });
const week = (items: PlanItem[], extra: Partial<RoadmapPlan> = {}): RoadmapPlan => ({
  id: "wk",
  level: "week",
  start: "2026-11-16",
  end: "2026-11-22",
  items,
  createdAt: "2026-11-16T08:00:00Z",
  updatedAt: "2026-11-16T08:00:00Z",
  ...extra,
});

test("the Roadmap: today's planned work comes high priority first, with the week's own counts", () => {
  const p = planModel(
    [
      week([
        item("low", { targetDate: TODAY, priority: "Low" }),
        item("high", { targetDate: TODAY, priority: "High" }),
        item("done", { status: "completed", completedOn: "2026-11-17" }),
        item("later", { targetDate: "2026-11-21" }),
        { ...item("m1"), kind: "milestone", status: "completed", completedOn: "2026-11-18" },
      ]),
    ],
    TODAY,
    1,
  );
  assert.deepEqual(p.dueToday.map((d) => d.item.id), ["high", "low"]);
  assert.equal(p.week?.counts.total, 4);
  assert.equal(p.week?.counts.completed, 1);
  assert.equal(p.week?.open, 3);
  assert.equal(p.milestonesReached[0]?.on, "2026-11-18");
  assert.equal(p.weekStartDate, "2026-11-16");
  assert.equal(planModel([], TODAY, 1).usesRoadmap, false);
  assert.equal(planModel([week([], { archivedAt: "2026-11-17T00:00:00Z" })], TODAY, 1).usesRoadmap, false);
});

test("goals: the Goal Engine's own progress; a measured goal at its target is ready, a completed one keeps its day", () => {
  const goals: Goal[] = [
    { id: "g1", title: "Study 10 hours this week", horizon: "Weekly", metric: "studyHours", target: 10, status: "Active", createdOn: "2026-11-01" },
    { id: "g2", title: "Finish Polity", horizon: "Long-term", metric: "manual", target: 3, current: 1, status: "Completed", createdOn: "2026-10-01", completedOn: "2026-11-15" },
  ];
  const journal = [day("2026-11-16", 6), day("2026-11-17", 5)];
  const g = goalsModel(goals, goalData(journal), TODAY);
  assert.equal(g.count, 2);
  assert.equal(g.active.length, 1);
  assert.equal(g.ready[0]?.goal.id, "g1");
  assert.deepEqual(g.completed.map((c) => [c.goal.id, c.on]), [["g2", "2026-11-15"]]);
});

test("health: last night is today's entry, accepted from the check-in or counted hours, and never read out", () => {
  const life = (e: Partial<LifeEntry>): LifeEntry[] => [{ id: "l", date: TODAY, ...e }];
  assert.equal(lifeModel(life({ bedtime: "23:00", wakeTime: "06:30" }), [], TODAY, {}).sleepRecorded, true);
  assert.equal(lifeModel(life({ sleepHours: 7 }), [], TODAY, {}).sleepRecorded, true);
  assert.equal(lifeModel(life({ waterLiters: 2 }), [], TODAY, {}).sleepRecorded, false);
  assert.equal(lifeModel([], [day(TODAY, 0, { sleepTime: "23:10", wakeTime: "06:40" })], TODAY, {}).sleepRecorded, true);
  assert.equal(lifeModel([], [], TODAY, { lifeFields: ["water"] }).tracksSleep, false);
  assert.deepEqual(Object.keys(lifeModel([], [], TODAY, {})).sort(), ["sleepRecorded", "tracksSleep"]);
});

test("the exam: a missing or broken date shows no countdown; the day itself and a passed date are said plainly", () => {
  assert.deepEqual(examState("", TODAY), { kind: "none" });
  assert.deepEqual(examState("2027-13-45", TODAY), { kind: "none" });
  assert.deepEqual(examState("soon", TODAY), { kind: "none" });
  assert.deepEqual(examState("2026-11-29", TODAY), { kind: "ahead", days: 10 });
  assert.deepEqual(examState(TODAY, TODAY), { kind: "today" });
  assert.deepEqual(examState("2026-11-01", TODAY), { kind: "passed", days: 18 });
  assert.equal(journeyDay("2026-11-19", TODAY), 1);
  assert.equal(journeyDay("2026-11-09", TODAY), 10);
  assert.equal(journeyDay("2026-12-01", TODAY), null);
});

test("the last week's review: lived in and unwritten, or written", () => {
  const journal = [day("2026-11-10", 4)];
  assert.deepEqual(reviewModel([], journal, TODAY), { lastWeek: { key: "Weekly:2026-11-09", label: "9–15 Nov" }, lived: true, written: false });
  const done: Review = { id: "rv", type: "Weekly", periodLabel: "9–15 Nov", startDate: "2026-11-09", endDate: "2026-11-15", status: "completed" };
  assert.equal(reviewModel([done], journal, TODAY).written, true);
  assert.equal(reviewModel([{ ...done, status: "draft" }], journal, TODAY).written, false);
});

/* ── the stage ────────────────────────────────────────────────── */

const habit = (id: string, extra: Partial<Habit> = {}): Habit => ({ id, name: id, cadence: "daily", createdOn: "2026-11-01", log: {}, schedule: { kind: "daily" }, ...extra });

test("the stage comes from records, never from the account's age; setup's own habits aren't progress", () => {
  const none = studyModel([], [], [], TODAY, 6);
  const some = studyModel([day("2026-11-18", 3)], [], [], TODAY, 6);
  const week7 = studyModel(["11", "12", "13", "14", "15", "17", "18"].map((d) => day(`2026-11-${d}`, 3)), [], [], TODAY, 6);
  const noPlan = { usesRoadmap: false };
  assert.equal(homeStage({ study: none, plan: noPlan, goals: { count: 0 }, habits: [habit("news"), habit("study", { source: "journal" })], revisions: 0 }), "beginning");
  assert.equal(homeStage({ study: none, plan: { usesRoadmap: true }, goals: { count: 1 }, habits: [], revisions: 0 }), "motion");
  assert.equal(homeStage({ study: some, plan: noPlan, goals: { count: 0 }, habits: [], revisions: 0 }), "direction");
  assert.equal(homeStage({ study: some, plan: { usesRoadmap: true }, goals: { count: 0 }, habits: [habit("news", { log: { "2026-11-18": true } })], revisions: 0 }), "motion");
  assert.equal(homeStage({ study: week7, plan: noPlan, goals: { count: 0 }, habits: [], revisions: 0 }), "motion");
});

/* ── the Next Step Engine ─────────────────────────────────────── */

test("a new account has one step: record the first study session, in Daily Capture", () => {
  const r = nextSteps(facts());
  assert.equal(r.primary?.id, "first-entry");
  assert.deepEqual(r.primary?.action, { kind: "capture", label: "Record my first study session" });
  assert.equal(r.quiet, "none");
});

test("before the account is established the coach's suggestions stay on the Study Coach page", () => {
  const r = nextSteps(facts({ coach: [coachRec("neglected:ca", 89, { area: "study" })], coachIds: new Set(["neglected:ca"]) }));
  assert.ok(!r.ranked.some((s) => s.source === "coach"));
  const later = nextSteps(established({ coach: [coachRec("neglected:ca", 89, { area: "study" })], coachIds: new Set(["neglected:ca"]) }));
  assert.equal(later.primary?.id, "coach:neglected:ca");
});

test("due revision: the count in words, the reason, and Start revision", () => {
  const r = nextSteps(established({ revision: revisionModel([rev("a", TODAY), rev("b", TODAY), rev("c", TODAY)], TODAY) }));
  assert.equal(r.primary?.id, "revision-due");
  assert.equal(r.primary?.title, "Three topics are ready for revision.");
  assert.equal(r.primary?.reason, "Reviewing them is your next scheduled revision activity.");
  assert.deepEqual(r.primary?.action, { kind: "link", label: "Start revision", href: "/revision" });
  assert.equal(countWord(1), "One");
  assert.equal(countWord(14), "14");
});

test("the coach owns clearing overdue revision: Home doesn't repeat it, shown or dismissed", () => {
  const revision = revisionModel([rev("a", "2026-11-10"), rev("b", "2026-11-11"), rev("c", "2026-11-12")], TODAY);
  const shown = nextSteps(established({ revision, coach: [coachRec("revision:overdue", 93)], coachIds: new Set(["revision:overdue"]) }));
  assert.equal(shown.primary?.id, "coach:revision:overdue");
  assert.ok(!shown.ranked.some((s) => s.id === "revision-due"));
  const dismissed = nextSteps(established({ revision, coach: [], coachIds: new Set(["revision:overdue"]) }));
  assert.ok(!dismissed.ranked.some((s) => s.id === "revision-due" || s.id === "coach:revision:overdue"));
});

test("at night Home doesn't push more study: recording the day leads, study waits among the others", () => {
  const revision = revisionModel([rev("a", TODAY)], TODAY);
  const r = nextSteps(established({ revision }, "night"));
  assert.equal(r.primary?.id, "record-today");
  assert.ok(r.others.some((s) => s.id === "revision-due"));
  // The day recorded and nothing calm left: no step at all, said as night.
  const journal = [day("2026-11-18", 5), day(TODAY, 6)];
  const done = nextSteps(established({ revision, study: studyModel(journal, [], [], TODAY, 6) }, "night"));
  assert.equal(done.primary, null);
  assert.equal(done.quiet, "night");
  assert.equal(done.others[0]?.id, "revision-due");
});

test("Not now holds while the facts are the same, and lets the step back when they change", () => {
  const two = revisionModel([rev("a", TODAY), rev("b", TODAY)], TODAY);
  const first = nextSteps(established({ revision: two }));
  assert.equal(first.primary?.id, "revision-due");
  const putOff = { [first.primary!.id]: first.primary!.fingerprint };
  assert.notEqual(nextSteps(established({ revision: two, putOff })).primary?.id, "revision-due");
  const three = revisionModel([rev("a", TODAY), rev("b", TODAY), rev("c", TODAY)], TODAY);
  assert.equal(nextSteps(established({ revision: three, putOff })).primary?.id, "revision-due");
});

test("features the account can't open never appear, the coach's included", () => {
  const revision = revisionModel([rev("a", TODAY)], TODAY);
  const noRevision = (f: FeatureKey) => f !== "revision";
  assert.ok(!nextSteps(established({ revision, can: noRevision })).ranked.some((s) => s.feature === "revision"));
  const coach = [coachRec("mocks:gap", 60, { area: "mocks", action: { label: "Open Mock Analytics", href: "/mocks" } })];
  assert.ok(!nextSteps(established({ coach, coachIds: new Set(["mocks:gap"]), can: (f) => f !== "mocks" })).ranked.some((s) => s.source === "coach"));
  assert.ok(!nextSteps(established({ coach, coachIds: new Set(["mocks:gap"]), can: (f) => f !== "coach" })).ranked.some((s) => s.source === "coach"));
  assert.equal(nextSteps(facts({ can: (f) => f !== "journal" })).primary, null);
});

test("the coach's log-today opens Daily Capture in place; its other actions stay links", () => {
  const pace = coachRec("pace:2026-11-16", 66, { area: "study", action: { label: "Log today's study", href: "/journal?new=1" } });
  const r = nextSteps(established({ coach: [pace], coachIds: new Set([pace.id]) }));
  assert.deepEqual(r.primary?.action, { kind: "capture", label: "Log today's study" });
  assert.equal(r.primary?.recId, "pace:2026-11-16");
});

test("a goal at its target, planned work for today and open habits, in their documented order", () => {
  const goals = goalsModel(
    [{ id: "g1", title: "Study 10 hours this week", horizon: "Weekly", metric: "studyHours", target: 10, status: "Active", createdOn: "2026-11-01" }],
    goalData([day("2026-11-16", 6), day("2026-11-17", 5)]),
    TODAY,
  );
  const plan = planModel([week([item("Read Laxmikanth ch. 12", { targetDate: TODAY })])], TODAY, 1);
  const habits: HabitsModel = { hasHabits: true, due: 2, done: 0, openManual: [{ id: "news", name: "Read the newspaper" }] };
  const r = nextSteps(established({ goals, plan, habits }));
  assert.deepEqual(r.ranked.map((s) => s.id).slice(0, 3), ["plan-today", "goal-reached", "habits-pending"]);
  assert.equal(r.primary?.id, "plan-today");
  assert.equal(r.primary?.title, "“Read Laxmikanth ch. 12” is planned for today.");
  assert.ok(r.ranked.some((s) => s.id === "goal-reached" && s.title === "“Study 10 hours this week” reached its target."));
  assert.ok(r.ranked.some((s) => s.id === "habits-pending" && s.action.kind === "scroll"));
  assert.equal(r.others.length, Math.min(3, r.ranked.length - 1));
});

test("finding direction: one next part of the system leads, never a list of homework", () => {
  const study = studyModel([day("2026-11-17", 3), day("2026-11-18", 2)], [], [], TODAY, 6);
  const r = nextSteps(facts({ stage: "direction", study }, "morning"));
  assert.equal(r.primary?.id, "first-plan");
  assert.equal(r.primary?.action.kind, "link");
  assert.ok(r.others.length <= 3);
  // In motion, Home never asks for a plan you've chosen not to make.
  assert.ok(!nextSteps(established({}, "morning")).ranked.some((s) => s.id === "first-plan"));
});

test("nothing relevant: no made-up task, Home is simply clear", () => {
  const journal = [day("2026-11-18", 5), day(TODAY, 6)];
  const r = nextSteps(established({ study: studyModel(journal, [], [], TODAY, 6), life: { tracksSleep: true, sleepRecorded: true } }));
  assert.equal(r.primary, null);
  assert.equal(r.quiet, "clear");
});

test("the same records at the same time give the same step, ties broken by id", () => {
  const input = established({ revision: revisionModel([rev("a", TODAY)], TODAY), coach: [coachRec("z", 82), coachRec("a", 82)], coachIds: new Set(["a", "z"]) });
  assert.deepEqual(nextSteps(input), nextSteps(input));
  const ids = nextSteps(input).ranked.filter((s) => s.rank === 82).map((s) => s.id);
  assert.deepEqual(ids, [...ids].sort());
});

test("habits: only habits with no record behind them count as open to check off", () => {
  const habits = [habit("news"), habit("study", { source: "journal", metric: "studyHours", target: 6 })];
  const ctx = habitContext({ journal: [], lifeLog: [], revisions: [], plans: [], subjects: [], profile: { weekStart: 1 } }, TODAY);
  const m = habitsModel(habits, todayHabits(habits, ctx));
  assert.equal(m.due, 2);
  assert.deepEqual(m.openManual, [{ id: "news", name: "news" }]);
});

/* ── Moments of Progress ──────────────────────────────────────── */

const fmt = (d: string) => d;

test("moments come only from records, dated only when a record holds the date", () => {
  const empty = momentsOfProgress({ study: studyModel([], [], [], TODAY, 6), goals: goalsModel([], goalData(), TODAY), plan: planModel([], TODAY, 1), revision: revisionModel([], TODAY) }, fmt);
  assert.deepEqual(empty, []);

  const journal = ["2026-11-15", "2026-11-16", "2026-11-17", "2026-11-18"].map((d) => day(d, 4));
  const passes = Array.from({ length: 26 }, (_, i) => `2026-10-${String(i + 1).padStart(2, "0")}`);
  const goals = goalsModel([{ id: "g2", title: "Finish Polity", horizon: "Long-term", metric: "manual", target: 3, current: 3, status: "Completed", createdOn: "2026-10-01", completedOn: "2026-11-12" }], goalData(journal), TODAY);
  const m = momentsOfProgress({ study: studyModel(journal, [], [], TODAY, 6), goals, plan: planModel([], TODAY, 1), revision: revisionModel([rev("r", "2026-11-25", passes)], TODAY) }, fmt);
  assert.deepEqual(m.map((x) => x.kind), ["streak", "first-entry", "goal-completed", "revision"]);
  assert.equal(m.find((x) => x.kind === "revision")?.title, "25 revision passes recorded");
  assert.equal(m.find((x) => x.kind === "revision")?.date, "2026-10-25");
  assert.equal(m.find((x) => x.kind === "first-entry")?.date, "2026-11-15");
  assert.equal(m.find((x) => x.kind === "streak")?.date, null);
});

test("a streak keeps one identity as it grows, so it is acknowledged once", () => {
  const journal = ["2026-11-15", "2026-11-16", "2026-11-17", "2026-11-18"].map((d) => day(d, 4));
  const base = { goals: goalsModel([], goalData(), TODAY), plan: planModel([], TODAY, 1), revision: revisionModel([], TODAY) };
  const before = momentsOfProgress({ ...base, study: studyModel(journal, [], [], TODAY, 6) }, fmt).find((x) => x.kind === "streak");
  const after = momentsOfProgress({ ...base, study: studyModel([...journal, day(TODAY, 3)], [], [], TODAY, 6) }, fmt).find((x) => x.kind === "streak");
  assert.equal(before?.id, "streak:2026-11-15");
  assert.equal(after?.id, before?.id);
  assert.equal(after?.title, "A 5-day study streak");
  assert.deepEqual([8, 11, 18, 80, 5, 1, 21, 100].map(articleFor), ["An", "An", "An", "An", "A", "A", "A", "A"]);
});

/* ── the Living Horizon's marks ───────────────────────────────── */

test("the road's lights are the last seven days with recorded study; resting never moves anyone back", () => {
  const study = studyModel([day("2026-11-13", 4), day(TODAY, 2)], [], [], TODAY, 6);
  const marks = journeyMarks(study.week);
  assert.equal(marks.length, 7);
  assert.deepEqual(marks.map((m) => m.lit), [true, false, false, false, false, false, true]);
  assert.equal(marks[6].today, true);
  // The traveller always stands at today's mark, whatever the week held.
  const rested = journeyMarks(studyModel([], [], [], TODAY, 6).week);
  assert.equal(rested[6].at, marks[6].at);
});

test("the road's edges never fold back on a bend, from its foot to the light", () => {
  let prev: { l: [number, number]; r: [number, number] } | null = null;
  for (let k = 0; k <= 400; k++) {
    const f = k / 400;
    const { x, y, dx, dy } = along(f);
    const w = roadWidth(f) / 2;
    const l: [number, number] = [x - dy * w, y + dx * w];
    const r: [number, number] = [x + dy * w, y - dx * w];
    if (prev) {
      assert.ok((l[0] - prev.l[0]) * dx + (l[1] - prev.l[1]) * dy > 0, `the left edge folds at ${f}`);
      assert.ok((r[0] - prev.r[0]) * dx + (r[1] - prev.r[1]) * dy > 0, `the right edge folds at ${f}`);
    }
    prev = { l, r };
  }
});
