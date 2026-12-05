import { test } from "node:test";
import assert from "node:assert/strict";
import { buildRecommendations, visibleRecommendations, type CoachInput } from "@/lib/coach";
import type { ContinuitySource } from "@/lib/continuity/context";
import { dailyBriefing } from "@/lib/continuity/briefing";
import { learningSummary } from "@/lib/continuity/learning";
import { decisionFor, stillCurrent } from "@/lib/continuity/lifecycle";
import { prioritize } from "@/lib/continuity/priority";
import { daySummary, dayWords } from "@/lib/continuity/selectors";
import { finish, startSession } from "@/lib/focus/engine";
import { recordOf } from "@/lib/focus/records";
import type { CoachDecision, CoachLog } from "@/lib/types";
import { ctxOf, goal, item, rev, source, study, TODAY, weekPlan, YESTERDAY } from "./continuity/helpers";

/* ════════════════════════════════════════════════════════════════
   ECHO CONTINUITY — the briefing, the priority engine and the
   recommendation lifecycle (F04–F10, F20)
   ════════════════════════════════════════════════════════════════ */

const LAST_WEEK = weekPlan([item("i-old", "Finish the Polity notes", { status: "inProgress" })], { id: "w-47", start: "2026-11-16", end: "2026-11-22" });

function busy(over: Partial<ContinuitySource> = {}): ContinuitySource {
  return source({
    journal: [study(YESTERDAY, [["polity", 3]])],
    revisions: [rev("r-fr", "polity", "p1", "Fundamental Rights", "2026-11-22")],
    plans: [LAST_WEEK, weekPlan([item("i-today", "Mock answer writing", { targetDate: TODAY }), item("i-open", "Read the Economic Survey", { priority: "High" })])],
    goals: [goal({ id: "g-hours", title: "Study 40 hours this week", metric: "studyHours", target: 40 })],
    ...over,
  });
}

const log = (...decisions: Omit<CoachDecision, "id" | "at">[]): CoachLog => ({ decisions: decisions.map((d, i) => ({ ...d, id: `cd-${i}`, at: `2026-11-25T0${i + 1}:00:00Z` })), briefings: [] });

test("F04 the last day recorded is named as it was: yesterday only when it was yesterday", () => {
  const y = dailyBriefing(ctxOf(source({ journal: [study(YESTERDAY, [["polity", 3], ["history", 1.5]], { completedTopics: [{ id: "c1", name: "Parliament", subjectId: "polity", topicId: "p2" }] })] })));
  assert.deepEqual([y.last?.relation, y.last?.date, y.last?.hours], ["yesterday", YESTERDAY, 4.5]);
  assert.equal(daySummary(y.last!), "3 h of Polity and 1.5 h of Modern History; completed Parliament");
  assert.equal(dayWords(y.last!), "Yesterday");

  // Nothing yesterday: the day it really was, never called yesterday.
  const earlier = dailyBriefing(ctxOf(source({ journal: [study("2026-11-21", [["history", 2]])] })));
  assert.deepEqual([earlier.last?.relation, earlier.last?.date, earlier.last?.daysAgo], ["earlier", "2026-11-21", 4]);
  assert.match(dayWords(earlier.last!), /^On 21 Nov 2026$/);

  // Today's study so far is today's, and the last day before it is still the last one.
  const both = dailyBriefing(ctxOf(source({ journal: [study("2026-11-21", [["history", 2]]), study(TODAY, [["polity", 1]])] })));
  assert.deepEqual([both.today?.relation, both.last?.date], ["today", "2026-11-21"]);
  // A day with a journal entry but nothing studied, completed or revised isn't a recorded day.
  const empty = dailyBriefing(ctxOf(source({ journal: [study("2026-11-21", [["history", 2]]), study(YESTERDAY, [])] })));
  assert.equal(empty.last?.date, "2026-11-21");
});

test("F05 a brand-new account gets a first step, never an invented history", () => {
  const fresh = dailyBriefing(ctxOf(source({ subjects: [] })));
  assert.deepEqual([fresh.isNew, fresh.last, fresh.today, fresh.primary?.id], [true, null, null, "begin-subjects"]);
  assert.deepEqual(fresh.others.map((r) => r.id), ["begin-record", "begin-goal"]);
  assert.ok([fresh.primary!, ...fresh.others].every((r) => r.class === 5 && r.evidence.length === 0));
  // With the starting syllabus but nothing recorded: recording comes first.
  assert.equal(dailyBriefing(ctxOf(source())).primary?.id, "begin-record");
  // Records, nothing pressing and nothing today: today's record is the step.
  const quiet = dailyBriefing(ctxOf(source({ journal: [study(YESTERDAY, [])], revisions: [rev("r1", "polity", "p1", "Fundamental Rights", "2026-12-01")] })));
  assert.deepEqual([quiet.isNew, quiet.primary?.id], [false, "record-today"]);
});

test("F06 the five classes come in order, ties by date, plan priority, order and id; the same records, the same order; no scores", () => {
  const ranked = prioritize(ctxOf(busy())).ranked;
  assert.deepEqual(
    ranked.map((r) => [r.class, r.kind]),
    [
      [1, "revision"],
      [1, "planned"],
      [2, "carry"],
      [2, "planned"],
      [3, "goal"],
      [4, "continue"],
    ],
  );
  // Within class 1, the overdue revision (due 22 Nov) before the work planned for today.
  assert.deepEqual([ranked[0].order.date, ranked[1].order.date], ["2026-11-22", TODAY]);
  assert.equal(ranked[1].id, "echo:planned:w-48:i-today");
  // Within class 2, last week's open work (dated by the end of its week) before this week's undated activity.
  assert.deepEqual([ranked[2].id, ranked[2].order.date, ranked[3].id, ranked[3].order.date], ["carry:w-47", "2026-11-22", "echo:planned:w-48:i-open", undefined]);
  // The same records in another order: the same recommendations in the same order.
  const s = busy();
  const shuffled = { ...s, journal: [...s.journal].reverse(), plans: [...s.plans].reverse(), goals: [...s.goals].reverse() };
  assert.deepEqual(prioritize(ctxOf(shuffled)).ranked.map((r) => r.id), ranked.map((r) => r.id));
  // Ordered by facts a student can check, never by a score.
  for (const r of ranked) {
    assert.ok(!("score" in r) && !("rank" in r));
    for (const k of Object.keys(r.order)) assert.ok(["date", "overdueDays", "priority", "position"].includes(k), k);
  }
  // An optional class never pushes a fixed commitment aside: with no revision due, class 1 is still the planned work.
  const noRevision = prioritize(ctxOf(busy({ revisions: [] }))).ranked;
  assert.equal(noRevision[0].id, "echo:planned:w-48:i-today");
  // Continuing is "Continue learning": a Focus session prepared on the topic to pick up.
  const cont = ranked.find((r) => r.kind === "continue")!;
  assert.deepEqual([cont.actions[0].kind, cont.actions[0].label, cont.actions[1].kind], ["focus", "Continue learning: Introduction, 45 min", "map"]);
});

test("F07 a revision on the Roadmap is one recommendation with both records, and a later plan date is said plainly", () => {
  const s = busy({ revisions: [rev("r-parl", "polity", "p2", "Parliament", "2026-11-23")], plans: [weekPlan([item("i-rev", "Revise Parliament", { subjectId: "polity", targetDate: "2026-11-27" })])] });
  const ranked = prioritize(ctxOf(s)).ranked;
  assert.ok(!ranked.some((r) => r.id === "echo:planned:w-48:i-rev"), "the planned item isn't a second recommendation");
  const r = ranked.find((x) => x.id === "echo:revision:due")!;
  assert.deepEqual(r.evidence.map((e) => e.source.collection), ["revisions", "plans"]);
  assert.equal(r.conflict, "You planned “Revise Parliament” for 27 Nov 2026 on your Roadmap, but your revision schedule has Parliament due since 23 Nov 2026.");
  // Planned for today: one recommendation, nothing to reconcile.
  const today = prioritize(ctxOf({ ...s, plans: [weekPlan([item("i-rev", "Revise Parliament", { subjectId: "polity", targetDate: TODAY })])] })).ranked;
  assert.equal(today.filter((x) => x.id === "echo:revision:due" || x.id === "echo:planned:w-48:i-rev").length, 1);
  assert.equal(today.find((x) => x.id === "echo:revision:due")!.conflict, undefined);
  // Not in so many words, or another subject's: two separate things.
  for (const other of [item("i-x", "Parliament reading", { subjectId: "polity", targetDate: TODAY }), item("i-x", "Revise Parliament", { subjectId: "history", targetDate: TODAY })]) {
    const ids = prioritize(ctxOf({ ...s, plans: [weekPlan([other])] })).ranked.map((x) => x.id);
    assert.ok(ids.includes("echo:revision:due") && ids.includes("echo:planned:w-48:i-x"), ids.join(","));
  }
});

test("F08 accepted stays and isn't done; Not now holds while the records are the same and lifts when they change; a stale press does nothing", () => {
  const s = busy();
  const first = prioritize(ctxOf(s)).ranked[0];
  assert.equal(first.id, "echo:revision:due");

  const accepted = prioritize(ctxOf({ ...s, coach: log(decisionFor(first, "accepted")) })).ranked;
  assert.deepEqual([accepted[0].id, accepted[0].decision?.status], [first.id, "accepted"]);

  const dismissedCtx = ctxOf({ ...s, coach: log(decisionFor(first, "dismissed")) });
  const dismissed = prioritize(dismissedCtx);
  assert.ok(!dismissed.ranked.some((r) => r.id === first.id));
  assert.deepEqual(dismissed.hidden.map((r) => [r.id, r.decision?.status]), [[first.id, "dismissed"]]);
  const b = dailyBriefing(dismissedCtx);
  assert.deepEqual([b.hidden, b.primary?.id], [1, "echo:planned:w-48:i-today"]);
  // Done, by the Coach's own word: hidden the same way.
  assert.ok(!prioritize(ctxOf({ ...s, coach: log(decisionFor(first, "done")) })).ranked.some((r) => r.id === first.id));

  // Another topic falls due: new evidence, and the recommendation is back as a suggestion.
  const moved = { ...s, revisions: [...s.revisions, rev("r-mon", "geography", "g1", "Monsoon", TODAY)], coach: log(decisionFor(first, "dismissed")) };
  const back = prioritize(ctxOf(moved)).ranked.find((r) => r.id === first.id)!;
  assert.equal(back.decision, undefined);
  assert.notEqual(back.fingerprint, first.fingerprint);
  // A press made on the old card isn't applied to the new one.
  assert.equal(stillCurrent(first, prioritize(ctxOf(moved)).ranked), null);
  assert.equal(stillCurrent(first, prioritize(ctxOf(s)).ranked)?.id, first.id);
  // The last decision is the one that counts.
  const later = log(decisionFor(first, "dismissed"), decisionFor(first, "accepted"));
  assert.equal(prioritize(ctxOf({ ...s, coach: later })).ranked[0].decision?.status, "accepted");
});

test("F09 accepting a recommendation, or a Focus session on a topic, completes nothing", () => {
  const s = busy();
  const first = prioritize(ctxOf(s)).ranked[0];
  const before = learningSummary(ctxOf(s));
  const after = learningSummary(ctxOf({ ...s, coach: log(decisionFor(first, "accepted")) }));
  assert.deepEqual([after.totals.completed, after.totals.due], [before.totals.completed, before.totals.due]);

  // A finished Focus session on Parliament, credited to the journal as Focus credits it: time, not a completion.
  const ZONE = "Asia/Kolkata";
  const t = Date.UTC(2026, 10, 25, 4, 30);
  let fs = startSession({ id: "fs-parl", accountId: "acct-c", mode: "countdown", plan: { focusMin: 50, shortBreakMin: 5, longBreakMin: 15, longEvery: 4, cycles: null, autoBreak: false }, subjectId: "polity", topicId: "p2", roadmap: null, objective: "Complete Parliament", zone: ZONE }, t);
  fs = finish(fs, t + 50 * 60_000);
  const credited = {
    ...s,
    journal: [...s.journal, study(TODAY, [["polity", 50 / 60]], { focusCredits: [{ id: "fc-1", sessionId: "fs-parl", subjectId: "polity", minutes: 50, at: "2026-11-25T05:20:00Z" }] })],
    profile: { ...s.profile, focus: { v: 1 as const, sessions: [recordOf(fs)] } },
  };
  const ctx = ctxOf(credited);
  assert.equal(ctx.records.focus.length, 1, "the Focus record is read");
  const parl = learningSummary(ctx).subjects.find((x) => x.subjectId === "polity")!.topics.find((x) => x.topicId === "p2")!;
  assert.deepEqual([parl.state, parl.completion], ["notStarted", null]);
  assert.equal(learningSummary(ctx).totals.completed, before.totals.completed);
  // The day shows the time, as studied.
  assert.equal(dailyBriefing(ctx).today?.subjects[0]?.name, "Polity");
});

test("F10 a Study Coach recommendation keeps its id and key in Echo: one decision holds on both", () => {
  const s = busy();
  const coachInput = { ...s, profile: { ...s.profile, name: "", exam: "UPSC CSE" } } as unknown as CoachInput;
  const coach = buildRecommendations(coachInput, TODAY);
  const echo = prioritize(ctxOf(s)).ranked.filter((r) => r.coach);
  assert.ok(echo.length >= 2);
  for (const r of echo) {
    const c = coach.find((x) => x.id === r.id);
    assert.ok(c, `${r.id} is the Coach's own`);
    assert.deepEqual([r.fingerprint, r.title, r.reason], [c!.fingerprint, c!.title, c!.why]);
  }
  // Not now in Echo: the Coach's page settles it too.
  const goalRec = echo.find((r) => r.kind === "goal")!;
  const fromEcho = log(decisionFor(goalRec, "dismissed"));
  assert.ok(visibleRecommendations(coach, fromEcho).settled.some((x) => x.id === goalRec.id));
  // Dismissed on the Coach's page: Echo holds it back as well.
  const c = coach.find((x) => x.id === goalRec.id)!;
  const fromCoach = log({ recId: c.id, status: "dismissed", title: c.title, fingerprint: c.fingerprint });
  assert.ok(!prioritize(ctxOf({ ...s, coach: fromCoach })).ranked.some((r) => r.id === goalRec.id));
});

test("F20 the Study Coach's own list is unchanged by Echo's use of it, and Echo's decisions sit in its history", () => {
  const s = busy();
  const coachInput = { ...s, profile: { ...s.profile, name: "", exam: "UPSC CSE" } } as unknown as CoachInput;
  const before = JSON.stringify(buildRecommendations(coachInput, TODAY));
  // Echo works out its list, and records a decision about an Echo-only recommendation.
  const first = prioritize(ctxOf(s)).ranked[0];
  const withEcho = log(decisionFor(first, "dismissed"));
  assert.equal(JSON.stringify(buildRecommendations(coachInput, TODAY)), before, "reading never changes the Coach's list");
  // An Echo-only decision is ignored by the Coach's own list, and kept in the one shared log the Coach's history shows.
  const v = visibleRecommendations(buildRecommendations(coachInput, TODAY), withEcho);
  assert.equal(v.shown.length + v.settled.length, JSON.parse(before).length);
  assert.ok(!v.settled.some((x) => x.id === first.id));
  assert.deepEqual(withEcho.decisions.map((d) => [d.recId, d.status, d.title]), [["echo:revision:due", "dismissed", first.title]]);
});
