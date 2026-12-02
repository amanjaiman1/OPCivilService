import { test } from "node:test";
import assert from "node:assert/strict";
import {
  ARC_CENTRES,
  CELEBRATE_AFTER_MS,
  CLOSE_LABEL,
  CLOSE_RING,
  INVITE,
  MOTION_LIMIT,
  RING,
  TODAY_LABEL,
  closesRing,
  onRing,
  ringArcs,
  ringMask,
  todayButtonName,
  todayState,
} from "@/lib/dock-today";
import { CAPTURE_ACTION, WHEEL_LAYOUT } from "@/lib/radial-actions";
import { DIVIDER_ANGLES } from "@/lib/radial-wheel";

/* The dock's "Log today" button: what it says, how today stands, the
   ring's shape and how long anything moves. The look and the motion in a
   browser are tests/e2e/dock.e2e.mjs. */

test("the button says what it's for, and its name starts with the words on it", () => {
  assert.equal(TODAY_LABEL, "Log today");
  assert.equal(CLOSE_LABEL, "Close");
  assert.equal(todayButtonName({ open: false, state: "waiting" }), "Log today, nothing logged yet");
  assert.equal(todayButtonName({ open: false, state: "done" }), "Log today, already logged");
  assert.equal(todayButtonName({ open: false, state: "unknown" }), "Log today");
  // Something waiting in the wheel is said too, after how today stands.
  assert.equal(
    todayButtonName({ open: false, state: "waiting", waiting: ["Help & feedback: the team answered a message"] }),
    "Log today, nothing logged yet. Help & feedback: the team answered a message",
  );
  // Open, it closes the wheel, and its name starts with what it shows then.
  assert.equal(todayButtonName({ open: true, state: "done", waiting: ["x"] }), "Close quick actions");
  for (const [open, state] of [[false, "waiting"], [false, "done"], [true, "waiting"]] as const) {
    const name = todayButtonName({ open, state });
    assert.ok(name.startsWith(open ? CLOSE_LABEL : TODAY_LABEL), `${name} starts with its visible words`);
  }
});

test("today is unknown until the store has loaded, then waiting or done", () => {
  assert.equal(todayState(false, true), "unknown");
  assert.equal(todayState(true, false), "waiting");
  assert.equal(todayState(true, true), "done");
});

test("the ring is the wheel in small: four arcs, one per sector, with the X's arms as the gaps", () => {
  const arcs = ringArcs();
  assert.equal(arcs.length, 4);
  assert.deepEqual([...ARC_CENTRES], [0, 90, 180, 270]);
  // Each arc starts and ends on the ring, symmetric about its sector's middle.
  for (const [i, d] of arcs.entries()) {
    const nums = d.match(/-?\d+(\.\d+)?/g)!.map(Number);
    const [x0, y0] = nums;
    const [x1, y1] = nums.slice(-2);
    for (const [x, y] of [[x0, y0], [x1, y1]]) assert.ok(Math.abs(Math.hypot(x, y) - RING.r) < 0.01, `arc ${i} ends on the ring`);
    const deg = (x: number, y: number) => ((Math.atan2(x, -y) * 180) / Math.PI + 360) % 360;
    const mid = (deg(x0, y0) + ((deg(x1, y1) - deg(x0, y0) + 360) % 360) / 2) % 360;
    assert.ok(Math.abs(mid - ARC_CENTRES[i]) < 0.01, `arc ${i} is centred on its sector (${mid}°)`);
  }
  // The gaps sit exactly where the wheel draws its X.
  const gaps = ARC_CENTRES.map((c) => (c + 45) % 360);
  assert.deepEqual([...gaps].sort((a, b) => a - b), [...DIVIDER_ANGLES].map((a) => (a + 360) % 360).sort((a, b) => a - b));
  assert.ok(RING.half < 45 && 2 * (45 - RING.half) >= 10, "the gaps are wide enough to read as an X");
  assert.deepEqual(onRing(0, 10), { x: 0, y: -10 });
  assert.deepEqual(onRing(90, 10), { x: 10, y: 0 });
});

test("the comet's mask is the same four arcs, a little wider than the drawn ring", () => {
  const mask = ringMask();
  assert.ok(mask.startsWith('url("data:image/svg+xml,'));
  const svg = decodeURIComponent(mask.slice('url("data:image/svg+xml,'.length, -2));
  assert.equal((svg.match(/<path /g) ?? []).length, 4);
  for (const d of ringArcs()) assert.ok(svg.includes(d), "the mask draws the ring's own arcs");
  const width = Number(/stroke-width='([\d.]+)'/.exec(svg)![1]);
  assert.ok(width > RING.width, "the mask covers the whole drawn ring");
  assert.ok(svg.includes(`viewBox='${-RING.box / 2} ${-RING.box / 2} ${RING.box} ${RING.box}'`));
});

test("the invitation ends by itself well inside five seconds (WCAG 2.2.2); the ring closes in about a second", () => {
  assert.equal(MOTION_LIMIT, 5);
  assert.ok(INVITE.delay + INVITE.duration <= MOTION_LIMIT - 0.75, `the invitation lasts ${INVITE.delay + INVITE.duration}s`);
  assert.ok(INVITE.delay >= 0.3, "the page settles before it starts");
  const lastArcStarts = CLOSE_RING.delay + (ARC_CENTRES.length - 1) * CLOSE_RING.stagger;
  const lastArcEnds = lastArcStarts + CLOSE_RING.draw;
  const check = CLOSE_RING.check.delay + CLOSE_RING.check.duration;
  // The check arrives as the last arc closes the ring, and settles after it.
  assert.ok(CLOSE_RING.check.delay > lastArcStarts && check > lastArcEnds, "the check comes as the ring closes");
  assert.ok(check <= 1.3, `closing takes ${check}s`);
});

test("the ring closes only when today is logged while the page is open, not when the account loads", () => {
  const waiting = { state: "waiting" as const, since: 1000, account: "a" };
  // Logged a while after the page opened: close the ring.
  assert.equal(closesRing(waiting, { state: "done", at: 1000 + CELEBRATE_AFTER_MS + 1, account: "a" }), true);
  // The store loading: nothing before, or "unknown" before.
  assert.equal(closesRing(null, { state: "done", at: 5000, account: "a" }), false);
  assert.equal(closesRing({ state: "unknown", since: 0, account: "a" }, { state: "done", at: 5000, account: "a" }), false);
  // "Waiting" for only a moment (the data still arriving).
  assert.equal(closesRing(waiting, { state: "done", at: 1000 + CELEBRATE_AFTER_MS - 1, account: "a" }), false);
  // Another account, or a new day starting.
  assert.equal(closesRing(waiting, { state: "done", at: 9000, account: "b" }), false);
  assert.equal(closesRing({ state: "done", since: 0, account: "a" }, { state: "waiting", at: 9000, account: "a" }), false);
});

test("the wheel's centre carries the dock button's pen, and is still Daily Capture", () => {
  assert.equal(WHEEL_LAYOUT.center, CAPTURE_ACTION);
  assert.equal(CAPTURE_ACTION.label, "Log entry");
  assert.equal((CAPTURE_ACTION.icon as { displayName?: string }).displayName, "PenLine");
});
