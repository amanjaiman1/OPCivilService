import { test } from "node:test";
import assert from "node:assert/strict";
import {
  addDistraction,
  advance,
  allowedActions,
  beginBreak,
  cancel,
  checkPlan,
  continueFocus,
  extend,
  finish,
  FOCUS_GAPS,
  FOCUS_LIMITS,
  FocusError,
  measure,
  pause,
  reconcile,
  resolveInterruption,
  resume,
  seen,
  skipBreak,
  startSession,
  type StartInput,
} from "@/lib/focus/engine";
import { creditMinutes, dayIn, nextDayStart, splitByDay } from "@/lib/focus/days";
import { recordOf } from "@/lib/focus/records";
import type { FocusMode, FocusPlan, FocusSession } from "@/lib/focus/types";

/* ════════════════════════════════════════════════════════════════
   PROJECT FOCUS — the timer engine, on a controlled clock
   Every test drives the engine with explicit timestamps: there is no
   real clock, no interval and no wait. Elapsed focus must come only
   from timestamps, never from how often anything ran.
   ════════════════════════════════════════════════════════════════ */

const MIN = 60_000;
const T0 = Date.UTC(2026, 11, 2, 4, 0); // 09:30 in Kolkata
const PLANS: Record<FocusMode, FocusPlan> = {
  pomodoro: { focusMin: 25, shortBreakMin: 5, longBreakMin: 15, longEvery: 4, cycles: 4, autoBreak: true },
  deep: { focusMin: 60, shortBreakMin: 10, longBreakMin: 15, longEvery: 4, cycles: null, autoBreak: false },
  countdown: { focusMin: 30, shortBreakMin: 5, longBreakMin: 15, longEvery: 4, cycles: null, autoBreak: false },
  stopwatch: { focusMin: null, shortBreakMin: 5, longBreakMin: 15, longEvery: 4, cycles: null, autoBreak: false },
};
const input = (mode: FocusMode, plan: Partial<FocusPlan> = {}): StartInput => ({
  id: `fs_${mode}`,
  accountId: "acct-a",
  mode,
  plan: { ...PLANS[mode], ...plan },
  subjectId: "polity",
  topicId: null,
  roadmap: null,
  objective: "Revise Parliament",
  zone: "Asia/Kolkata",
});
const start = (mode: FocusMode, plan: Partial<FocusPlan> = {}, at = T0) => startSession(input(mode, plan), at);
const focusMin = (s: FocusSession, now: number) => measure(s, now).focusMs / MIN;
const throwsTransition = (fn: () => unknown) => assert.throws(fn, (e: unknown) => e instanceof FocusError && e.code === "invalid_transition");

test("a countdown starts counting at once, from zero, towards its length", () => {
  const s = start("countdown");
  assert.equal(s.state, "running");
  const m = measure(s, T0);
  assert.deepEqual([m.focusMs, m.remainingMs, m.intervalMs, m.progress], [0, 30 * MIN, 30 * MIN, 0]);
  assert.equal(measure(s, T0 + 10 * MIN).remainingMs, 20 * MIN);
  assert.equal(s.open!.deadline, T0 + 30 * MIN);
});

test("a stopwatch starts at zero and has no length, only its limit", () => {
  const s = start("stopwatch");
  const m = measure(s, T0 + 7 * MIN);
  assert.deepEqual([m.focusMs, m.remainingMs, m.intervalMs, m.progress], [7 * MIN, null, null, null]);
  assert.equal(s.open!.deadline, T0 + FOCUS_LIMITS.stopwatchMax * MIN);
});

test("invalid plans and durations are refused before anything starts", () => {
  assert.match(checkPlan("countdown", { ...PLANS.countdown, focusMin: 0 }) ?? "", /1 to 240/);
  assert.match(checkPlan("deep", { ...PLANS.deep, focusMin: 10 }) ?? "", /15 to 240/);
  assert.match(checkPlan("pomodoro", { ...PLANS.pomodoro, focusMin: 25.5 }) ?? "", /5 to 120/);
  assert.match(checkPlan("pomodoro", { ...PLANS.pomodoro, longEvery: 1 }) ?? "", /2 to 8/);
  assert.match(checkPlan("stopwatch", { ...PLANS.stopwatch, focusMin: 30 }) ?? "", /no set length/);
  assert.throws(() => start("countdown", { focusMin: 241 }), (e: unknown) => e instanceof FocusError && e.code === "invalid_plan");
  assert.throws(() => extend(start("countdown"), 0, T0), (e: unknown) => e instanceof FocusError && e.code === "invalid_input");
  assert.equal(checkPlan("pomodoro", PLANS.pomodoro), null);
});

test("pausing excludes the pause; pausing twice or resuming twice changes nothing measured", () => {
  let s = start("countdown");
  s = pause(s, T0 + 10 * MIN);
  throwsTransition(() => pause(s, T0 + 11 * MIN));
  // Ten minutes paused count nowhere as focus.
  assert.equal(focusMin(s, T0 + 20 * MIN), 10);
  assert.equal(measure(s, T0 + 20 * MIN).pausedMs, 10 * MIN);
  s = resume(s, T0 + 20 * MIN);
  throwsTransition(() => resume(s, T0 + 21 * MIN));
  assert.equal(s.open!.deadline, T0 + 40 * MIN, "the deadline moved by the pause");
  assert.equal(focusMin(s, T0 + 25 * MIN), 15);
  const m = measure(s, T0 + 25 * MIN);
  assert.equal(m.focusMs + m.pausedMs + m.breakMs, m.elapsedMs);
});

test("a countdown ends at its deadline however late anything runs: delayed and throttled callbacks add nothing", () => {
  const s = start("countdown");
  // The page was throttled or asleep: the first look after the start is 3 hours later.
  const late = advance(s, T0 + 180 * MIN);
  assert.equal(late.state, "awaiting_break");
  assert.equal(focusMin(late, T0 + 180 * MIN), 30, "exactly the planned 30, never 180");
  assert.equal(late.idleSince, T0 + 30 * MIN);
  // Ticking every second for an hour, or once, measures the same.
  let ticked = s;
  for (let t = T0; t <= T0 + 60 * MIN; t += 1000) ticked = advance(ticked, t);
  assert.equal(focusMin(ticked, T0 + 60 * MIN), 30);
  assert.equal(advance(late, T0 + 181 * MIN), late, "nothing more was due: the same session back");
});

test("extending moves the deadline without touching what was measured; finishing early keeps only what was focused", () => {
  let s = start("countdown");
  s = extend(s, 10, T0 + 20 * MIN);
  assert.equal(s.open!.deadline, T0 + 40 * MIN);
  assert.equal(focusMin(s, T0 + 20 * MIN), 20);
  assert.equal(s.extraTotalMin, 10);
  s = finish(s, T0 + 22 * MIN);
  assert.equal(s.state, "completed");
  assert.equal(focusMin(s, T0 + 99 * MIN), 22, "22 focused, not the planned 40");
  assert.equal(recordOf(s).plannedMin, 40);
  // A countdown that ran out goes on only when extended.
  let out = advance(start("countdown"), T0 + 31 * MIN);
  assert.equal(out.state, "awaiting_break");
  out = extend(out, 5, T0 + 33 * MIN);
  assert.equal(out.state, "running");
  assert.equal(out.open!.deadline, T0 + 38 * MIN);
  assert.equal(focusMin(advance(out, T0 + 50 * MIN), T0 + 50 * MIN), 35, "30 + the 5 asked for; the 2 minutes waiting count nowhere");
});

test("cancelling ends a session as cancelled; it can't then be finished, resumed or cancelled again", () => {
  const s = cancel(start("deep"), T0 + 5 * MIN);
  assert.equal(s.state, "cancelled");
  throwsTransition(() => finish(s, T0 + 6 * MIN));
  throwsTransition(() => resume(s, T0 + 6 * MIN));
  throwsTransition(() => cancel(s, T0 + 6 * MIN));
  const done = finish(start("deep"), T0 + 5 * MIN);
  throwsTransition(() => finish(done, T0 + 6 * MIN));
  throwsTransition(() => resume(done, T0 + 6 * MIN));
  assert.equal(allowedActions(done).size, 0);
});

test("Pomodoro: cycles, automatic short breaks, the long break after four, and the goal; breaks are never focus", () => {
  let s = start("pomodoro");
  // Cycle 1 ends at 25: the short break starts by itself and ends at 30.
  s = advance(s, T0 + 31 * MIN);
  assert.equal(s.state, "awaiting_next_cycle");
  assert.deepEqual([s.completedCycles, focusMin(s, T0 + 31 * MIN), measure(s, T0 + 31 * MIN).breakMs / MIN], [1, 25, 5]);
  // The next cycle waits for the person: away for 9 minutes, nothing counts.
  assert.equal(focusMin(s, T0 + 40 * MIN), 25);
  s = continueFocus(s, T0 + 40 * MIN);
  assert.equal(s.cycle, 2);
  // Cycles 2, 3 and 4, each continued at once after its break.
  for (let c = 2; c <= 4; c++) {
    const deadline = s.open!.deadline;
    s = advance(s, deadline);
    if (c < 4) {
      assert.equal(s.state, "break_running");
      assert.equal(s.open!.long, false);
      s = continueFocus(advance(s, s.open!.deadline), s.open!.deadline);
    }
  }
  // The fourth cycle reached the goal: no break starts by itself; the person finishes.
  assert.equal(s.state, "awaiting_break");
  assert.equal(s.completedCycles, 4);
  const at = s.idleSince!;
  assert.equal(focusMin(s, at), 100);
  // Another cycle anyway: its break would be the long one.
  const more = beginBreak(s, at + MIN);
  assert.equal(more.open!.long, true);
  assert.equal(more.open!.deadline - more.open!.start, 15 * MIN);
  const r = recordOf(finish(s, at + 2 * MIN));
  assert.deepEqual([r.cycles, r.focusMs / MIN, r.breakMs / MIN, r.plannedMin], [4, 100, 15, 100]);
});

test("Pomodoro without automatic breaks waits after each cycle; skipping a break goes straight on", () => {
  let s = start("pomodoro", { autoBreak: false });
  s = advance(s, T0 + 25 * MIN);
  assert.equal(s.state, "awaiting_break");
  assert.ok(allowedActions(s).has("skip_break") && allowedActions(s).has("break"));
  s = skipBreak(s, T0 + 27 * MIN);
  assert.deepEqual([s.state, s.cycle, s.open!.deadline], ["running", 2, T0 + 52 * MIN]);
  // A break can be skipped part-way too: the break counts only what was taken.
  s = beginBreak(advance(s, T0 + 52 * MIN), T0 + 52 * MIN);
  s = skipBreak(s, T0 + 54 * MIN);
  assert.equal(measure(s, T0 + 54 * MIN).breakMs, 2 * MIN);
  assert.equal(s.cycle, 3);
  throwsTransition(() => beginBreak(s, T0 + 55 * MIN));
});

test("a paused break keeps what was left of it", () => {
  let s = advance(start("pomodoro"), T0 + 26 * MIN); // break since 25
  s = pause(s, T0 + 27 * MIN);
  assert.equal(s.state, "break_paused");
  assert.equal(measure(s, T0 + 40 * MIN).remainingMs, 3 * MIN);
  s = resume(s, T0 + 40 * MIN);
  assert.equal(s.open!.deadline, T0 + 43 * MIN);
  s = advance(s, T0 + 50 * MIN);
  assert.equal(s.state, "awaiting_next_cycle");
  const m = measure(s, T0 + 50 * MIN);
  assert.deepEqual([m.focusMs / MIN, m.breakMs / MIN], [25, 5]);
});

test("deep work: an optional break part-way, then the rest of the block", () => {
  let s = start("deep");
  s = beginBreak(s, T0 + 40 * MIN, 10);
  s = advance(s, T0 + 55 * MIN);
  assert.equal(s.state, "awaiting_next_cycle");
  s = continueFocus(s, T0 + 55 * MIN);
  assert.equal(s.cycle, 1, "the same block goes on");
  assert.equal(s.open!.deadline, T0 + 75 * MIN, "its last 20 minutes");
  s = advance(s, T0 + 80 * MIN);
  const m = measure(s, T0 + 80 * MIN);
  // Waiting counts as neither: 5 minutes before continuing, 5 since the block ended.
  assert.deepEqual([s.state, m.focusMs / MIN, m.breakMs / MIN, m.pausedMs / MIN], ["awaiting_break", 60, 10, 10]);
  assert.equal(m.focusMs + m.breakMs + m.pausedMs, m.elapsedMs);
});

test("a stopwatch stops itself at its limit, at the limit", () => {
  const s = advance(start("stopwatch"), T0 + 10 * 60 * MIN);
  assert.deepEqual([s.state, s.endReason, s.endedAt], ["completed", "max_duration", T0 + FOCUS_LIMITS.stopwatchMax * MIN]);
  assert.equal(focusMin(s, T0 + 10 * 60 * MIN), FOCUS_LIMITS.stopwatchMax);
});

test("a refresh restores the session from what was stored, and the clock measures what it missed", () => {
  const s = start("countdown");
  const stored = JSON.parse(JSON.stringify(seen(s, T0 + 4 * MIN))) as FocusSession;
  // Reloaded 2 minutes later: running, 6 minutes in.
  const back = reconcile(stored, T0 + 6 * MIN);
  assert.equal(back.state, "running");
  assert.equal(focusMin(back, T0 + 6 * MIN), 6);
  // A phone locked for the whole countdown: it ended on time, with its 30 minutes.
  const locked = reconcile(stored, T0 + 95 * MIN);
  assert.deepEqual([locked.state, focusMin(locked, T0 + 95 * MIN)], ["awaiting_break", 30]);
});

test("the clock set back stops the session at the last moment seen, for the person to decide", () => {
  let s = seen(start("countdown"), T0 + 10 * MIN);
  s = reconcile(s, T0 + 10 * MIN - 2 * 3600_000);
  assert.equal(s.state, "interrupted");
  assert.equal(s.interruption!.reason, "clock_changed");
  assert.equal(focusMin(s, T0), 10, "what was measured before the change stays");
  // Small steps back (a sync) aren't a change.
  const jitter = reconcile(seen(start("countdown"), T0 + 10 * MIN), T0 + 10 * MIN - FOCUS_GAPS.skewMs + 1000);
  assert.equal(jitter.state, "running");
  // Resume carries on from the new now, with the rest of the countdown.
  const resumed = resolveInterruption(s, "resume", T0 - 100 * MIN);
  assert.equal(resumed.state, "running");
  assert.equal(measure(resumed, T0 - 100 * MIN).remainingMs, 20 * MIN);
});

test("a stopwatch left unattended for over 30 minutes stops where it was last seen; the person may keep the time", () => {
  const s = seen(start("stopwatch"), T0 + 20 * MIN);
  const away = reconcile(s, T0 + 80 * MIN);
  assert.deepEqual([away.state, away.interruption!.reason], ["interrupted", "unattended"]);
  assert.equal(focusMin(away, T0 + 80 * MIN), 20);
  assert.equal(measure(away, T0 + 80 * MIN).unmeasuredMs, 60 * MIN);
  const keep = resolveInterruption(away, "keep", T0 + 81 * MIN);
  assert.equal(keep.state, "running");
  const m = measure(keep, T0 + 81 * MIN);
  assert.deepEqual([m.focusMs / MIN, m.confirmedMs / MIN, m.unmeasuredMs], [81, 61, 0]);
  const stop = resolveInterruption(away, "finish", T0 + 81 * MIN);
  assert.deepEqual([stop.state, stop.endedAt, focusMin(stop, T0 + 81 * MIN)], ["completed", T0 + 20 * MIN, 20]);
  // Within 30 minutes, it simply ran (a locked phone, a throttled tab).
  assert.equal(reconcile(s, T0 + 45 * MIN).state, "running");
  // Countdowns can't be kept this way: they measure their own length.
  throwsTransition(() => resolveInterruption(reconcile(seen(start("countdown"), T0), T0 - 3600_000), "keep", T0));
});

test("not seen for over 12 hours, a session counts nothing after the last moment seen", () => {
  const s = seen(start("deep", { focusMin: 240 }), T0 + 30 * MIN);
  const stale = reconcile(s, T0 + 13 * 60 * MIN);
  assert.deepEqual([stale.state, stale.interruption!.reason, focusMin(stale, T0 + 13 * 60 * MIN)], ["interrupted", "stale", 30]);
});

test("a stale callback holding an older copy can be recognised: every change bumps the revision", () => {
  const a = start("countdown");
  const b = pause(a, T0 + MIN);
  const c = resume(b, T0 + 2 * MIN);
  assert.ok(a.rev < b.rev && b.rev < c.rev);
  assert.equal(seen(c, T0 + 3 * MIN).rev, c.rev, "a heartbeat isn't a change");
});

test("distractions are the person's own notes, bounded, and never take time off", () => {
  let s = start("countdown");
  s = addDistraction(s, T0 + 5 * MIN, "phone");
  s = addDistraction(s, T0 + 6 * MIN, null, "  Doorbell  ");
  assert.deepEqual(s.distractions.map((d) => [d.category, d.note]), [["phone", undefined], [null, "Doorbell"]]);
  assert.equal(focusMin(s, T0 + 10 * MIN), 10);
  let full = s;
  for (let i = full.distractions.length; i < FOCUS_LIMITS.distractions; i++) full = addDistraction(full, T0 + 7 * MIN, "other");
  assert.throws(() => addDistraction(full, T0 + 8 * MIN, "other"), (e: unknown) => e instanceof FocusError && e.code === "limit");
});

test("finishing while waiting ends the session where its last stretch ended", () => {
  const s = finish(advance(start("countdown"), T0 + 90 * MIN), T0 + 120 * MIN);
  assert.equal(s.endedAt, T0 + 30 * MIN);
  const r = recordOf(s);
  assert.deepEqual([r.focusMs / MIN, r.pausedMs, r.endedAt], [30, 0, new Date(T0 + 30 * MIN).toISOString()]);
});

/* ── days, midnight and zones ───────────────────────────────── */

test("a session from 23:30 to 00:30 is split at midnight: 30 minutes to each day", () => {
  const start2330 = Date.UTC(2026, 11, 2, 18, 0); // 23:30 in Kolkata
  const s = finish(startSession({ ...input("stopwatch"), zone: "Asia/Kolkata" }, start2330), start2330 + 60 * MIN);
  const r = recordOf(s);
  assert.deepEqual(r.days, [
    { date: "2026-12-02", ms: 30 * MIN },
    { date: "2026-12-03", ms: 30 * MIN },
  ]);
  assert.deepEqual(creditMinutes(r.days), [
    { date: "2026-12-02", minutes: 30 },
    { date: "2026-12-03", minutes: 30 },
  ]);
});

test("pauses and breaks around midnight are left out of each day", () => {
  const z = "Asia/Kolkata";
  const t = Date.UTC(2026, 11, 2, 18, 10); // 23:40
  let s = startSession({ ...input("deep"), zone: z }, t);
  s = pause(s, t + 10 * MIN); // 23:50
  s = resume(s, t + 30 * MIN); // 00:10
  s = finish(s, t + 50 * MIN); // 00:30
  assert.deepEqual(recordOf(s).days, [
    { date: "2026-12-02", ms: 10 * MIN },
    { date: "2026-12-03", ms: 20 * MIN },
  ]);
});

test("month, year and leap-day boundaries, in the session's own zone", () => {
  const z = "UTC";
  const segs = (a: number, b: number) => splitByDay([{ start: a, end: b }], z);
  assert.deepEqual(segs(Date.UTC(2026, 11, 31, 23, 45), Date.UTC(2027, 0, 1, 0, 15)), [
    { date: "2026-12-31", ms: 15 * MIN },
    { date: "2027-01-01", ms: 15 * MIN },
  ]);
  assert.deepEqual(segs(Date.UTC(2028, 1, 28, 23, 50), Date.UTC(2028, 2, 1, 0, 10)).map((d) => [d.date, d.ms / MIN]), [
    ["2028-02-28", 10],
    ["2028-02-29", 1440],
    ["2028-03-01", 10],
  ]);
  assert.deepEqual(segs(Date.UTC(2026, 10, 30, 23, 0), Date.UTC(2026, 11, 1, 1, 0)).map((d) => d.date), ["2026-11-30", "2026-12-01"]);
});

test("daylight saving: a 23-hour and a 25-hour day are split at their real midnights", () => {
  const ny = "America/New_York";
  // 8 March 2026: clocks go forward at 02:00, so the day is 23 hours.
  const spring = splitByDay([{ start: Date.UTC(2026, 2, 8, 4, 0), end: Date.UTC(2026, 2, 9, 5, 0) }], ny); // 23:00 on the 7th → 01:00 on the 9th
  assert.deepEqual(spring.map((d) => [d.date, d.ms / MIN]), [
    ["2026-03-07", 60],
    ["2026-03-08", 23 * 60],
    ["2026-03-09", 60],
  ]);
  // 1 November 2026: clocks go back, so the day is 25 hours.
  const autumn = splitByDay([{ start: Date.UTC(2026, 10, 1, 4, 0), end: Date.UTC(2026, 10, 2, 5, 0) }], ny);
  assert.deepEqual(autumn.map((d) => [d.date, d.ms / MIN]), [["2026-11-01", 25 * 60]]);
  assert.equal(dayIn(nextDayStart(Date.UTC(2026, 2, 8, 12, 0), ny), ny), "2026-03-09");
});

test("the same instant falls on different days in different zones; the session's zone decides", () => {
  const t = Date.UTC(2026, 11, 2, 20, 0);
  assert.equal(dayIn(t, "Asia/Kolkata"), "2026-12-03");
  assert.equal(dayIn(t, "America/Los_Angeles"), "2026-12-02");
  const s = finish(startSession({ ...input("countdown"), zone: "America/Los_Angeles" }, t), t + 20 * MIN);
  assert.deepEqual(recordOf(s).days.map((d) => d.date), ["2026-12-02"]);
});

test("credit is whole minutes, never more than measured, shared out across days", () => {
  assert.deepEqual(creditMinutes([{ date: "2026-12-02", ms: 30 * MIN + 500 }, { date: "2026-12-03", ms: 29 * MIN + 59_500 }]), [
    { date: "2026-12-02", minutes: 30 },
    { date: "2026-12-03", minutes: 30 },
  ]);
  assert.deepEqual(creditMinutes([{ date: "2026-12-02", ms: 59_999 }]), []);
  assert.deepEqual(creditMinutes([{ date: "2026-12-02", ms: 24 * MIN + 59_000 }]), [{ date: "2026-12-02", minutes: 24 }]);
});
