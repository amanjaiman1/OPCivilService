import { test } from "node:test";
import assert from "node:assert/strict";
import { allowedActions, beginBreak, checkPlan, measure, pause, reconcile, startSession, type FocusAction, type StartInput } from "@/lib/focus/engine";
import { FocusController, type FocusCommand } from "@/lib/focus/controller";
import type { FocusMode, FocusPlan, FocusRecord, FocusSession } from "@/lib/focus/types";
import { ACTIVE_STATES, FOCUS_MODES } from "@/lib/focus/types";
import {
  breakRule,
  creditStatus,
  dayHeading,
  focusStage,
  historyStatus,
  lengthText,
  livePhase,
  MODE_CARDS,
  modeSetting,
  planTimeline,
  primaryAction,
  problemField,
  roundText,
  secondaryActions,
  type LiveAction,
} from "@/components/focus/presentation";

/* ════════════════════════════════════════════════════════════════
   PROJECT FLOW — Focus's presentation, checked against its engine
   Every control the session screen offers comes from allowedActions()
   and must be one the engine then accepts; the plan's timeline is the
   plan's own; a credit is "verified" only when the cloud check said
   so. Sessions here are real ones, made and moved by the engine on a
   fake clock.
   ════════════════════════════════════════════════════════════════ */

const MIN = 60_000;
const T0 = Date.UTC(2026, 11, 3, 9, 0, 0);

const PLAN: Record<FocusMode, FocusPlan> = {
  pomodoro: { focusMin: 25, shortBreakMin: 5, longBreakMin: 15, longEvery: 4, cycles: 4, autoBreak: false },
  deep: { focusMin: 60, shortBreakMin: 5, longBreakMin: 15, longEvery: 4, cycles: null, autoBreak: false },
  countdown: { focusMin: 30, shortBreakMin: 5, longBreakMin: 15, longEvery: 4, cycles: null, autoBreak: false },
  stopwatch: { focusMin: null, shortBreakMin: 5, longBreakMin: 15, longEvery: 4, cycles: null, autoBreak: false },
};

const input = (mode: FocusMode, plan = PLAN[mode]): StartInput => ({ id: `s-${mode}`, accountId: "acct", mode, plan, subjectId: null, topicId: null, roadmap: null, objective: "", zone: "UTC" });

function memory() {
  let value: string | null = null;
  return { read: () => value, write: (v: string) => ((value = v), true), remove: () => void (value = null) };
}

const ACTION_OF: Record<LiveAction["cmd"]["do"], FocusAction> = { pause: "pause", resume: "resume", break: "break", skip_break: "skip_break", continue: "continue", finish: "finish" };

/** Every active state each mode reaches, made by the engine. */
function reachable(mode: FocusMode): FocusSession[] {
  const out: FocusSession[] = [];
  const running = startSession(input(mode), T0);
  out.push(running);
  out.push(pause(running, T0 + 5 * MIN));
  if (mode !== "stopwatch") {
    const done = reconcile(running, T0 + (PLAN[mode].focusMin ?? 0) * MIN + 1000);
    out.push(done);
    if (done.state === "awaiting_break") {
      const onBreak = beginBreak(done, T0 + (PLAN[mode].focusMin ?? 0) * MIN + 2000);
      out.push(onBreak);
      out.push(pause(onBreak, T0 + (PLAN[mode].focusMin ?? 0) * MIN + 60_000));
      out.push(reconcile(onBreak, T0 + (PLAN[mode].focusMin ?? 0) * MIN + 30 * MIN));
    }
  }
  if (mode !== "pomodoro") {
    const brk = beginBreak(running, T0 + 2 * MIN, 5);
    out.push(brk);
  }
  if (mode === "stopwatch") {
    // Not seen for 31 minutes: interrupted.
    out.push(reconcile({ ...running, seenAt: T0 + MIN }, T0 + 33 * MIN));
  }
  return out;
}

test("the stage: a session going is Focus, a finished one waiting is Accomplish, else Choose", () => {
  assert.equal(focusStage(true, null), "focus");
  assert.equal(focusStage(true, "s1"), "focus");
  assert.equal(focusStage(false, "s1"), "accomplish");
  assert.equal(focusStage(false, null), "choose");
});

test("every active state has a phase, and finished ones have none", () => {
  for (const s of ACTIVE_STATES) assert.ok(livePhase(s), s);
  assert.equal(livePhase("completed"), null);
  assert.equal(livePhase("cancelled"), null);
});

test("every control offered is one the engine allows, in every state each mode reaches", () => {
  const seen = new Set<string>();
  for (const mode of FOCUS_MODES) {
    for (const s of reachable(mode)) {
      seen.add(s.state);
      const can = allowedActions(s);
      const primary = primaryAction(s, can);
      const rest = secondaryActions(s, can, primary);
      for (const a of [primary, ...rest].filter((x): x is LiveAction => Boolean(x))) {
        assert.ok(can.has(ACTION_OF[a.cmd.do]), `${mode} ${s.state}: ${a.label} isn't allowed`);
      }
      assert.ok(!rest.some((a) => primary && a.cmd.do === primary.cmd.do && a.testId === primary.testId), `${mode} ${s.state}: the primary action is offered twice`);
      if (s.state === "interrupted") {
        assert.equal(primary, null, "an interruption is a decision, not one press");
        assert.equal(rest.length, 0);
      } else assert.ok(primary, `${mode} ${s.state} has no primary action`);
    }
  }
  for (const s of ["running", "paused", "awaiting_break", "break_running", "break_paused", "awaiting_next_cycle", "interrupted"]) assert.ok(seen.has(s), `never reached ${s}`);
});

test("the primary action really runs: the engine accepts it on the session it was offered for", () => {
  for (const mode of FOCUS_MODES) {
    for (const s of reachable(mode)) {
      if (s.state === "interrupted") continue;
      const now = { t: s.seenAt };
      const c = new FocusController("acct", memory(), { now: () => now.t });
      // Hand the controller this session as if it were stored.
      (c as unknown as { session: FocusSession }).session = s;
      const primary = primaryAction(s, allowedActions(s))!;
      assert.equal(c.run(primary.cmd as FocusCommand), true, `${mode} ${s.state}: ${primary.label} was refused`);
    }
  }
});

test("the right action leads: pause while counting, the break or finishing when time's up, the next round after a break", () => {
  const p = startSession(input("pomodoro"), T0);
  assert.equal(primaryAction(p, allowedActions(p))?.label, "Pause");
  const pDone = reconcile(p, T0 + 25 * MIN + 1);
  assert.equal(pDone.state, "awaiting_break");
  assert.equal(primaryAction(pDone, allowedActions(pDone))?.label, "Take a break");
  const c = reconcile(startSession(input("countdown"), T0), T0 + 31 * MIN);
  assert.equal(primaryAction(c, allowedActions(c))?.label, "Finish session");
  assert.ok(secondaryActions(c, allowedActions(c), primaryAction(c, allowedActions(c))).some((a) => a.label === "Another interval"));
  const after = reconcile(beginBreak(pDone, T0 + 26 * MIN), T0 + 40 * MIN);
  assert.equal(after.state, "awaiting_next_cycle");
  assert.equal(primaryAction(after, allowedActions(after))?.label, "Start next round");
});

test("a stopwatch never shows a fake percentage: the engine measures no interval for it", () => {
  const s = startSession(input("stopwatch"), T0);
  const m = measure(s, T0 + 10 * MIN);
  assert.equal(m.progress, null);
  assert.equal(m.remainingMs, null);
  assert.match(roundText(s), /Studying freely · up to 4 h/);
});

/* ── the plan, as a timeline ─────────────────────────────────── */

test("the timeline is the plan's own: four rounds end on focus, with no break after the last", () => {
  const t = planTimeline("pomodoro", PLAN.pomodoro);
  assert.deepEqual(t.segments.map((s) => s.kind), ["focus", "short", "focus", "short", "focus", "short", "focus"]);
  assert.equal(t.rounds, 4);
  assert.equal(t.totalMin, 4 * 25 + 3 * 5);
  assert.equal(t.focusMin, 100);
  assert.equal(t.openEnded, false);
});

test("a long break comes where longEvery puts it, and six rounds are six", () => {
  const t = planTimeline("pomodoro", { ...PLAN.pomodoro, cycles: 6, longEvery: 2 });
  assert.equal(t.segments.filter((s) => s.kind === "focus").length, 6);
  // As the engine's nextBreak(): long once every second round is done (after rounds 2 and 4), none after the last.
  assert.deepEqual(t.segments.filter((s) => s.kind !== "focus").map((s) => s.kind), ["short", "long", "short", "long", "short"]);
  const one = planTimeline("pomodoro", { ...PLAN.pomodoro, cycles: 1 });
  assert.deepEqual(one.segments.map((s) => s.kind), ["focus"]);
});

test("the timeline's breaks are the breaks the engine really runs", () => {
  const plan: FocusPlan = { ...PLAN.pomodoro, cycles: 6, longEvery: 2, autoBreak: true };
  let s = startSession(input("pomodoro", plan), T0);
  let now = T0;
  const kinds: string[] = [];
  for (let guard = 0; guard < 40 && s.state !== "awaiting_break"; guard++) {
    now = s.open!.deadline + 1;
    s = reconcile({ ...s, seenAt: now - 1 }, now);
    if (s.state === "break_running") kinds.push(s.open!.long ? "long" : "short");
    if (s.state === "awaiting_next_cycle") {
      const c = new FocusController("acct", memory(), { now: () => now });
      (c as unknown as { session: FocusSession }).session = s;
      c.run({ do: "continue" });
      s = c.current!;
    }
  }
  assert.equal(s.completedCycles, 6);
  assert.deepEqual(kinds, planTimeline("pomodoro", plan).segments.filter((x) => x.kind !== "focus").map((x) => x.kind));
});

test("an open-ended Pomodoro isn't drawn as four rounds: one pattern, and it goes on", () => {
  const t = planTimeline("pomodoro", { ...PLAN.pomodoro, cycles: null, longEvery: 3 });
  assert.equal(t.openEnded, true);
  assert.equal(t.rounds, null);
  assert.equal(t.totalMin, null);
  assert.equal(t.segments.filter((s) => s.kind === "focus").length, 3);
  assert.equal(t.segments[t.segments.length - 1].kind, "long");
  assert.deepEqual(planTimeline("deep", PLAN.deep).segments, [{ kind: "focus", minutes: 60, round: 1 }]);
  assert.deepEqual(planTimeline("stopwatch", PLAN.stopwatch).segments, []);
  assert.equal(planTimeline("stopwatch", PLAN.stopwatch).openEnded, true);
});

test("a break that starts by itself and a round that never does are said apart", () => {
  assert.equal(breakRule({ autoBreak: true }), "Breaks start by themselves. You start each new round.");
  assert.equal(breakRule({ autoBreak: false }), "You start each break and each new round.");
});

test("every checkPlan problem points at the setting it's about", () => {
  const cases: [FocusMode, Partial<FocusPlan>, string][] = [
    ["pomodoro", { focusMin: 3 }, "focus"],
    ["pomodoro", { shortBreakMin: 0 }, "shortBreak"],
    ["pomodoro", { longBreakMin: 99 }, "longBreak"],
    ["pomodoro", { longEvery: 1 }, "longEvery"],
    ["pomodoro", { cycles: 40 }, "cycles"],
    ["countdown", { focusMin: Number.NaN }, "focus"],
  ];
  for (const [mode, patch, field] of cases) {
    const problem = checkPlan(mode, { ...PLAN[mode], ...patch });
    assert.ok(problem, JSON.stringify(patch));
    assert.equal(problemField(problem), field, problem!);
  }
  assert.equal(problemField(checkPlan("pomodoro", PLAN.pomodoro)), null);
});

test("the four ways keep their engine names, and show the student's own settings", () => {
  assert.deepEqual(FOCUS_MODES.map((m) => MODE_CARDS[m].technical), ["Pomodoro", "Deep Work", "Countdown", "Stopwatch"]);
  const v = { pomodoroMin: 50, shortBreakMin: 10, deepMin: 90, countdownMin: 45 };
  assert.equal(modeSetting("pomodoro", v), "50 min focus · 10 min breaks");
  assert.equal(modeSetting("deep", v), "1 h 30 min");
  assert.equal(modeSetting("countdown", v), "45 min");
  assert.equal(modeSetting("stopwatch", v), "Up to 4 h");
  assert.equal(lengthText(Number.NaN), "—");
});

test("rounds are counted honestly, open-ended or not", () => {
  const goal = startSession(input("pomodoro"), T0);
  assert.equal(roundText(goal), "Round 1 of 4");
  const open = startSession(input("pomodoro", { ...PLAN.pomodoro, cycles: null }), T0);
  assert.equal(roundText({ ...open, cycle: 3 }), "Round 3");
});

/* ── crediting, said as it stands ────────────────────────────── */

const rec = (status: FocusRecord["credit"]["status"], outcome: FocusRecord["outcome"] = "completed") => ({ outcome, credit: { status }, focusMs: 25 * MIN }) as FocusRecord;

test("verified only when the cloud check said so; saved on a device is never called synced", () => {
  assert.equal(creditStatus(rec("verified"), "cloud").label, "In your journal · verified in the cloud");
  for (const status of ["none", "kept", "applied", "synced", "conflicted"] as const) {
    for (const mode of ["cloud", "local", "demo"] as const) assert.doesNotMatch(creditStatus(rec(status), mode).label, /verified in the cloud/, `${status} ${mode}`);
  }
  assert.equal(creditStatus(rec("applied"), "cloud").label, "Saved on this device · waiting to sync");
  assert.equal(creditStatus(rec("applied"), "cloud").tone, "pending");
  assert.match(creditStatus(rec("applied"), "demo").label, /demo/);
  assert.equal(creditStatus(rec("synced"), "cloud").label, "Synced · not yet verified");
  assert.equal(creditStatus(rec("conflicted"), "cloud").tone, "problem");
  assert.equal(creditStatus(rec("kept"), "cloud").label, "Kept in Focus history only");
  assert.match(creditStatus(rec("none", "cancelled"), "cloud").label, /Discarded/);
  assert.equal(historyStatus(rec("verified"), "cloud").label, "In journal · verified");
  assert.equal(historyStatus(rec("applied"), "cloud").label, "In journal · waiting to sync");
  assert.equal(historyStatus(rec("none", "cancelled"), "cloud").label, "Discarded");
});

test("history days read as a person says them", () => {
  assert.equal(dayHeading("2026-12-03", "2026-12-03"), "Today");
  assert.equal(dayHeading("2026-12-02", "2026-12-03"), "Yesterday");
  assert.match(dayHeading("2026-11-28", "2026-12-03"), /28 Nov/);
});
