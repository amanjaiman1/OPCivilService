import assert from "node:assert/strict";
import { test } from "node:test";
import { buildSampleChronicle } from "@/lib/demo/sample-chronicle";
import { habitContext } from "@/lib/habit-engine";
import {
  activityFigures,
  activityStats,
  coachTop,
  focusFigures,
  goalProgressLine,
  goalsFigures,
  greetingFor,
  habitsFigures,
  metricFigures,
  mockFigures,
  moodHint,
  revisionFigures,
  roadmapWeekFigures,
  todayFigures,
  trendFigures,
  welcomeFigures,
} from "@/lib/home";
import { planName } from "@/lib/roadmap";
import { formatHours } from "@/lib/utils";

// Home's figures for the demo's sample account on the day the web's
// reference screenshots were taken (the dashboard images in
// docs/mobile-revised/evidence/web/phone/): 10:00 on 1 December 2026.
// Every expected value below is read off those screenshots, so the web and
// the native Home are held to what the approved web app shows.

const NOW = new Date(2026, 11, 1, 10, 0, 0);
const TODAY = "2026-12-01";
const s = buildSampleChronicle(NOW);

test("the greeting follows the hour", () => {
  assert.equal(greetingFor(4), "Burning the midnight oil");
  assert.equal(greetingFor(10), "Good morning");
  assert.equal(greetingFor(12), "Good afternoon");
  assert.equal(greetingFor(17), "Good evening");
  assert.equal(greetingFor(21), "Good night");
});

test("welcome: day 150, 173 days to go, the first quote", () => {
  const w = welcomeFigures(s.profile, NOW);
  assert.equal(w.firstName, "Meera");
  assert.equal(w.journeyDay, 150);
  assert.equal(w.daysLeft, 173);
  assert.equal(w.quote, "Discipline is choosing between what you want now and what you want most.");
  assert.ok(Math.abs(w.elapsed - (150 / 323) * 100) < 1e-9);
});

test("headline numbers", () => {
  const m = metricFigures(s.journal, NOW);
  assert.deepEqual(
    { streak: m.streak, longest: m.longest, total: m.total, last7: m.last7, change: m.change, days: m.days, active30: m.active30, mood: m.mood },
    { streak: 6, longest: 22, total: 679, last7: 38.5, change: -15, days: 110, active30: 27, mood: 3.9 },
  );
  assert.equal(formatHours(m.last7), "38h 30m");
  assert.equal(moodHint(m.mood), "Good, last 14 days");
  assert.equal(m.days14.length, 14);
  assert.equal(m.days14.at(-1)?.date, TODAY);
});

test("today: 3h 30m of an 8h target, four subjects, one planned activity", () => {
  const t = todayFigures({ journal: s.journal, accomplished: s.accomplished, target: s.profile.dailyHourTarget, plans: s.plans }, TODAY);
  assert.equal(formatHours(t.hours), "3h 30m");
  assert.equal(s.profile.dailyHourTarget, 8);
  assert.equal(Math.round(t.pct), 44);
  assert.equal(t.entry?.blocks.length, 4);
  assert.deepEqual([t.entry?.mood, t.entry?.focus], [4, 4]);
  assert.equal(t.planned.length, 1);
  assert.match(t.planned[0].item.title, /^Economy: inflation and mon/);
  assert.match(planName(t.planned[0].plan), /^Week of 30 Nov/);
});

test("revision: 7 due, 3 overdue, the oldest four first", () => {
  const r = revisionFigures(s.revisions, TODAY);
  assert.equal(r.title, "7 due");
  assert.equal(r.description, "3 overdue");
  assert.deepEqual(
    r.due.map((x) => [x.topic, x.repetitions, x.nextDue < TODAY]),
    [
      ["Advent of Europeans", 1, true],
      ["Indus Valley", 0, true],
      ["Salient Features", 1, true],
      ["Federalism", 2, false],
    ],
  );
});

test("a year of activity", () => {
  const a = activityFigures(s.journal, NOW);
  assert.equal(a.cells.length, 365);
  assert.deepEqual(
    activityStats(a).map((x) => x.v),
    ["679h", 110, "6h 12m", "22 days"],
  );
});

test("study hours per day and where they went", () => {
  const t = trendFigures(s.journal, NOW);
  assert.equal(formatHours(t.total), "84h");
  assert.equal(formatHours(t.average), "6h");
  assert.deepEqual(
    t.data.map((d) => d.label).join(""),
    "WTFSSMTWTFSSMT",
  );
  assert.equal(t.data.at(-1)?.value, 3.5);

  const f = focusFigures(s.journal, s.subjects, NOW);
  assert.equal(f.total, 145);
  assert.deepEqual(
    f.data.map((d) => d.label),
    ["Economy", "Sociology (Optional)", "Polity & Governance", "International Relations", "Modern History", "Ethics (GS4)"],
  );
});

test("mock performance", () => {
  const m = mockFigures(s.mocks);
  assert.equal(m.title, "Prelims GS");
  assert.deepEqual(
    { latest: m.latest?.pct, delta: m.delta, count: m.series.length, best: m.best, avg: m.avg },
    { latest: 52, delta: 8, count: 10, best: 52, avg: 41 },
  );
  assert.deepEqual(m.weakest, { name: "Science & Tech", pct: 39 });
  assert.deepEqual(m.areas.slice(0, 3), ["Science & Tech", "Current Affairs"]);
});

test("short term goals: 5 in motion, the slipping one first", () => {
  const g = goalsFigures(
    s.goals,
    {
      journal: s.journal,
      subjects: s.subjects,
      mocks: s.mocks,
      revisions: s.revisions,
      books: s.books,
      currentAffairs: s.currentAffairs,
      reflections: s.reflections,
      mistakes: s.mistakes,
      lifeLog: s.lifeLog,
    },
    TODAY,
  );
  assert.equal(g.title, "5 in motion");
  assert.deepEqual(
    g.active.map((p) => [p.goal.title, p.health, goalProgressLine(p)]),
    [
      ["Study 50 hours this week", "atRisk", "10 of 50 h · 20%"],
      ["Bring Polity to 80% mastery", "onTrack", "64 of 80 % · 80%"],
      ["Finish three standard books", "onTrack", "2 of 3 books · 67%"],
      ["Sixty revision passes this month", "onTrack", "1 of 60 passes · 2%"],
    ],
  );
});

test("this week's plan", () => {
  const r = roadmapWeekFigures(s.plans, TODAY);
  assert.ok(r?.week && r.counts);
  assert.equal(planName(r.week), "Week of 30 Nov 2026");
  assert.equal(r.week.focus, "Revision first, then new Economy topics");
  assert.deepEqual([r.counts.completed, r.counts.total, r.counts.pct], [1, 6, 17]);
  assert.deepEqual(
    r.open.map((i) => i.targetDate),
    ["2026-12-01", "2026-12-02", "2026-12-03"],
  );
  assert.equal(roadmapWeekFigures([], TODAY), null);
});

test("habits: 3 of 4 done, the open one first", () => {
  const ctx = habitContext({ journal: s.journal, lifeLog: s.lifeLog, revisions: s.revisions, plans: s.plans, subjects: s.subjects, profile: { weekStart: s.profile.weekStart } }, TODAY);
  const h = habitsFigures(s.habits, ctx);
  assert.equal(h.title, "3 of 4 done today");
  assert.equal(h.description, "1 pending · 75% done");
  assert.deepEqual(
    h.list.map((t) => [t.habit.name, t.done]),
    [
      // Shown cut short as "Wake up…" beside "Nothing recorded yet".
      ["Wake up early", false],
      ["Read the newspaper", true],
      ["Answer writing", true],
      ["Revise every day", true],
    ],
  );
});

test("the coach's read", () => {
  const top = coachTop(
    {
      profile: s.profile,
      journal: s.journal,
      subjects: s.subjects,
      revisions: s.revisions,
      plans: s.plans,
      habits: s.habits,
      goals: s.goals,
      mocks: s.mocks,
      lifeLog: s.lifeLog,
      books: s.books,
      currentAffairs: s.currentAffairs,
      mistakes: s.mistakes,
    },
    s.coach,
    TODAY,
  );
  assert.equal(top?.title, "Clear 3 overdue revisions");
  assert.equal(top?.action.label, "Open the revision queue");
});
