import { test } from "node:test";
import assert from "node:assert/strict";
import { FocusController, type FocusEvent } from "@/lib/focus/controller";
import { focusInsights, filterHistory, lastDays } from "@/lib/focus/analytics";
import { focusAvailable, focusRollout } from "@/lib/focus/availability";
import { finish, startSession } from "@/lib/focus/engine";
import { recordOf } from "@/lib/focus/records";
import type { FocusPlan, FocusRecord } from "@/lib/focus/types";
import type { JournalEntry } from "@/lib/types";

/* ════════════════════════════════════════════════════════════════
   PROJECT FOCUS — the device controller, the insights and the rollout
   The controller keeps a session alive across components and reloads:
   stored on every change and on a half-minute heartbeat, never per
   tick; deadlines handled when they passed; tabs kept in step.
   ════════════════════════════════════════════════════════════════ */

const MIN = 60_000;
const T = Date.UTC(2026, 11, 2, 4, 30);
const plan = (over: Partial<FocusPlan> = {}): FocusPlan => ({ focusMin: 25, shortBreakMin: 5, longBreakMin: 15, longEvery: 4, cycles: 4, autoBreak: true, ...over });

function rig() {
  let value: string | null = null;
  let writes = 0;
  const storage = { read: () => value, write: (v: string) => ((value = v), writes++, true), remove: () => void (value = null) };
  const clock = { t: T, now: () => clock.t };
  return { storage, clock, writes: () => writes, raw: () => value, set: (v: string | null) => (value = v) };
}
const start = (c: FocusController, over: Partial<FocusPlan> = {}, mode: "pomodoro" | "countdown" | "stopwatch" = "pomodoro") =>
  c.start({ id: "fs_c", mode, plan: plan(mode === "stopwatch" ? { focusMin: null, cycles: null, autoBreak: false, ...over } : over), subjectId: "polity", topicId: null, roadmap: null, objective: "", zone: "Asia/Kolkata" });

test("a reload picks the session up from storage, measured from the clock", () => {
  const r = rig();
  const a = new FocusController("acct", r.storage, r.clock);
  start(a);
  r.clock.t += 10 * MIN;
  const b = new FocusController("acct", r.storage, r.clock); // the page reloaded
  assert.equal(b.current?.state, "running");
  r.clock.t += 18 * MIN; // 28 minutes in: the first cycle ended at 25 and its break started by itself
  b.tick();
  assert.equal(b.current?.state, "break_running");
});

test("ticking every second writes only on changes and a half-minute heartbeat", () => {
  const r = rig();
  const c = new FocusController("acct", r.storage, r.clock);
  start(c, { focusMin: 60 }, "countdown");
  const after = r.writes();
  for (let i = 0; i < 120; i++) {
    r.clock.t += 1000;
    c.tick();
  }
  assert.ok(r.writes() - after <= 4, `${r.writes() - after} writes in two minutes`);
});

test("deadline events are told once, in order, however late the tick", () => {
  const r = rig();
  const c = new FocusController("acct", r.storage, r.clock);
  const events: FocusEvent["kind"][] = [];
  c.onEvent((e) => events.push(e.kind));
  start(c);
  r.clock.t += 24 * MIN;
  c.tick();
  r.clock.t += 2 * MIN;
  c.tick();
  c.tick();
  assert.deepEqual(events, ["focus_done"]);
  r.clock.t += 10 * MIN;
  c.tick();
  assert.deepEqual(events, ["focus_done", "break_done"]);
  assert.ok(c.run({ do: "finish" }));
  assert.deepEqual(events, ["focus_done", "break_done", "ended"]);
});

test("a double press is a no-op, not a second change", () => {
  const r = rig();
  const c = new FocusController("acct", r.storage, r.clock);
  start(c, {}, "countdown");
  r.clock.t += MIN;
  assert.equal(c.run({ do: "pause" }), true);
  const rev = c.current!.rev;
  assert.equal(c.run({ do: "pause" }), false);
  assert.equal(c.current!.rev, rev);
});

test("another tab's change is taken up; an older copy from it is ignored; a cleared session goes", () => {
  const r = rig();
  const c = new FocusController("acct", r.storage, r.clock);
  start(c, {}, "countdown");
  const older = r.raw();
  r.clock.t += MIN;
  c.run({ do: "pause" });
  c.external(older);
  assert.equal(c.current?.state, "paused", "an older copy doesn't undo a newer change");
  const finished = new FocusController("acct", r.storage, r.clock);
  finished.run({ do: "finish" });
  c.external(r.raw());
  assert.equal(c.current?.state, "completed");
  c.clear("fs_c");
  assert.equal(c.current, null);
  assert.equal(JSON.parse(r.raw()!).session, null);
});

test("a finished session isn't cleared before it's a record, and an active one never is", () => {
  const r = rig();
  const c = new FocusController("acct", r.storage, r.clock);
  start(c, {}, "countdown");
  c.clear("fs_c");
  assert.equal(c.current?.state, "running");
  c.dispose();
  assert.throws(() => c.run({ do: "pause" }), /closed/);
});

test("Focus is on where the build says: everywhere, the demo and local accounts only, or nowhere; a mistyped switch is off", () => {
  assert.equal(focusRollout(undefined), "on");
  assert.equal(focusRollout(""), "on");
  assert.equal(focusRollout("on"), "on");
  assert.equal(focusRollout("demo"), "demo");
  assert.equal(focusRollout("off"), "off");
  for (const typo of ["nonsense", "OFF", "Off", "false", "0", "disabled", "On"]) assert.equal(focusRollout(typo), "off", typo);
  assert.deepEqual((["cloud", "local", "demo"] as const).map((m) => focusAvailable(m, "demo")), [false, true, true]);
  assert.deepEqual((["cloud", "local", "demo"] as const).map((m) => focusAvailable(m, "off")), [false, false, false]);
  assert.deepEqual((["cloud", "local", "demo"] as const).map((m) => focusAvailable(m, "on")), [true, true, true]);
});

/* ── insights ─────────────────────────────────────────────────── */

const rec = (id: string, startMs: number, minutes: number, over: Partial<FocusRecord> = {}): FocusRecord => {
  const s = finish(startSession({ id, accountId: "acct", mode: "countdown", plan: plan({ focusMin: Math.min(240, minutes), cycles: null, autoBreak: false }), subjectId: "polity", topicId: null, roadmap: null, objective: "", zone: "Asia/Kolkata" }, startMs), startMs + minutes * MIN);
  return { ...recordOf(s), ...over };
};

test("insights count timer-measured focus by day and subject, and keep journal study apart", () => {
  const today = "2026-12-02";
  const days = lastDays(today, 7);
  assert.deepEqual([days[0], days[6]], ["2026-11-26", today]);
  const records = [
    rec("a", T, 45, { credit: { status: "applied", subjectId: "polity", entries: [{ date: today, entryId: "j", minutes: 45, before: 180, after: 225 }] } }),
    rec("b", T + 120 * MIN, 20, { subjectId: "history" }),
    rec("c", T - 3 * 1440 * MIN, 90),
    { ...rec("d", T, 30), outcome: "cancelled" as const },
  ];
  const journal: JournalEntry[] = [{ id: "j", date: today, blocks: [{ subjectId: "polity", hours: 3.75 }], totalHours: 3.8, mood: 3, energy: 3, motivation: 3, focus: 3 }];
  const x = focusInsights(records, journal, days, today);
  assert.deepEqual([x.todayMin, x.weekMin, x.sessions, x.averageMin], [65, 155, 3, 51.7]);
  assert.deepEqual(x.bySubject, [{ subjectId: "polity", minutes: 135 }, { subjectId: "history", minutes: 20 }]);
  assert.deepEqual([x.uncreditedMin, x.creditedMin, x.journalMin], [110, 45, 225]);
  // 20 → 15–30, 45 → 30–60, 90 → 90 or more.
  assert.deepEqual(x.distribution.map((d) => d.count), [0, 1, 1, 0, 1]);
  assert.deepEqual(x.planned, { plannedMin: 155, focusedMin: 155, sessions: 3 });
  assert.equal(filterHistory(records, { period: "today", subjectId: "all", mode: "all", status: "credited" }, today).length, 1);
  assert.equal(filterHistory(records, { period: "all", subjectId: "all", mode: "all", status: "cancelled" }, today).length, 1);
  assert.equal(filterHistory(records, { period: "week", subjectId: "history", mode: "all", status: "all" }, today).length, 1);
});
