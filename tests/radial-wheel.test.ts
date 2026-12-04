import { test } from "node:test";
import assert from "node:assert/strict";
import {
  CLOSE,
  DIVIDER_ANGLES,
  HUB_SHARE,
  OPEN,
  OUTER_POSITIONS,
  RADIUS,
  REDUCED_FADE,
  SECTOR_ANGLE,
  SECTOR_SPAN,
  WHEEL_ORDER,
  badgeText,
  dampingRatio,
  dividerLine,
  openingEnds,
  overshoot,
  polar,
  sectorAnchor,
  sectorBounds,
  sectorLayout,
  sectorPath,
  settleTime,
  wheelBadges,
  wheelFocusTarget,
  wheelOrigin,
  type OuterPosition,
  type SectorLayout,
  type WheelPosition,
} from "@/lib/radial-wheel";
import {
  CAPTURE_ACTION,
  DAY_ACTION,
  ECHO_ACTION,
  FOCUS_ACTION,
  HELP_ACTION,
  RESERVED,
  WHEEL_LAYOUT,
  placeActions,
  reservedPositions,
  type RadialActionBindings,
  type RadialActionDefinition,
} from "@/lib/radial-actions";
import type { FeatureKey } from "@/lib/features";

/* ── the shape ───────────────────────────────────────────────── */

const norm = (deg: number) => ((deg % 360) + 360) % 360;

test("the wheel is four equal outer sectors between the arms of an X, round a central button", () => {
  assert.deepEqual([...OUTER_POSITIONS], ["top", "right", "bottom", "left"]);
  assert.equal(SECTOR_SPAN * OUTER_POSITIONS.length, 360);
  assert.deepEqual(OUTER_POSITIONS.map((p) => SECTOR_ANGLE[p]), [0, 90, 180, 270]);
  // The arms are the diagonals, and each sector runs from one arm to the next.
  assert.deepEqual([...DIVIDER_ANGLES], [45, 135, 225, 315]);
  OUTER_POSITIONS.forEach((p, i) => {
    const [a0, a1] = sectorBounds(p);
    assert.equal(a1 - a0, SECTOR_SPAN);
    assert.equal(norm(a1), norm(DIVIDER_ANGLES[i]), `${p} ends on an arm`);
    assert.equal(norm(a0), norm(DIVIDER_ANGLES[(i + 3) % 4]), `${p} starts on an arm`);
  });
  // The centre button, the groove, the icons, the face, the rim and the edge, from the middle out.
  assert.ok(RADIUS.hub < RADIUS.well && RADIUS.well < RADIUS.anchor && RADIUS.anchor < RADIUS.face && RADIUS.face < RADIUS.rim && RADIUS.rim <= RADIUS.edge);
  // The sizes the design asked for: since Project ONE an 87 px centre in a 290 px wheel, 75 in 250,
  // so "Add entry" fits under its plus in words.
  assert.ok(Math.abs(290 * HUB_SHARE - 87) <= 2, `desktop centre ${290 * HUB_SHARE}px`);
  assert.ok(Math.abs(250 * HUB_SHARE - 75) <= 2, `phone centre ${250 * HUB_SHARE}px`);
  // Each sector keeps a wide band of ring from the groove to the face.
  assert.ok(RADIUS.face - RADIUS.well >= 60, `the sectors are ${RADIUS.face - RADIUS.well} units deep`);
});

/** A point given in percentages of a sector's box, back in the drawing space, as a radius and an angle. */
function fromBox(box: SectorLayout["box"], left: number, top: number): { r: number; deg: number } {
  const x = box.left * 2 - 100 + (left / 100) * box.width * 2;
  const y = box.top * 2 - 100 + (top / 100) * box.height * 2;
  return { r: Math.hypot(x, y), deg: norm((Math.atan2(x, -y) * 180) / Math.PI) };
}

/** A sector's hit outline back in the drawing space. */
function polygonPoints(p: OuterPosition): { r: number; deg: number }[] {
  const { box, polygon } = sectorLayout(p);
  return [...polygon.matchAll(/([\d.]+)% ([\d.]+)%/g)].map((m) => fromBox(box, Number(m[1]), Number(m[2])));
}

const within = (deg: number, [a0, a1]: [number, number], eps = 0.05) => {
  const d = norm(deg - a0);
  return d <= a1 - a0 + eps || d >= 360 - eps;
};
/** The shorter way round between two angles. */
const apart = (a: number, b: number) => Math.min(norm(a - b), 360 - norm(a - b));

test("a sector is pressed only within its own quarter of the ring", () => {
  for (const p of OUTER_POSITIONS) {
    const points = polygonPoints(p);
    assert.ok(points.length > 20, `${p} has a smooth outline`);
    for (const pt of points) {
      assert.ok(pt.r >= RADIUS.well - 0.2 && pt.r <= RADIUS.edge + 0.2, `${p}: radius ${pt.r}`);
      assert.ok(within(pt.deg, sectorBounds(p)), `${p}: angle ${pt.deg}`);
    }
    // It reaches all the way to both arms and to the edge.
    for (const arm of sectorBounds(p)) {
      assert.ok(points.some((pt) => Math.abs(pt.r - RADIUS.edge) < 0.2 && apart(pt.deg, arm) < 0.2), `${p} reaches the arm at ${arm}°`);
    }
  }
  // The four are the same shape turned: bottom is top turned half way round.
  const top = polygonPoints("top");
  const bottom = polygonPoints("bottom");
  top.forEach((pt, i) => {
    assert.ok(Math.abs(pt.r - bottom[i].r) < 0.05);
    assert.ok(apart(pt.deg + 180, bottom[i].deg) < 0.05);
  });
});

test("a sector's button is the box round its quarter, and the middle of that box is its own ground", () => {
  for (const p of OUTER_POSITIONS) {
    const { box, anchor, viewBox } = sectorLayout(p);
    assert.ok(box.left >= 0 && box.top >= 0 && box.left + box.width <= 100.001 && box.top + box.height <= 100.001, `${p}: ${JSON.stringify(box)}`);
    // Not the whole wheel: about 71% by 38%, a quarter of the ring's bounds.
    assert.ok(Math.abs(Math.max(box.width, box.height) - 70.711) < 0.01 && Math.abs(Math.min(box.width, box.height) - 37.626) < 0.01, `${p}: ${JSON.stringify(box)}`);
    // Where a tool presses "the button": on the sector, past the groove, so never the centre's.
    const middle = fromBox(box, 50, 50);
    assert.ok(within(middle.deg, sectorBounds(p)) && middle.r > RADIUS.well + 5 && middle.r < RADIUS.edge, `${p}: its middle is ${JSON.stringify(middle)}`);
    // The icon's spot, in the box, is the same point as on the wheel.
    const icon = fromBox(box, anchor.left, anchor.top);
    assert.ok(Math.abs(icon.r - RADIUS.anchor) < 0.01 && apart(icon.deg, SECTOR_ANGLE[p]) < 0.01);
    // The focus ring's drawing space is the box.
    const [vx, vy, vw, vh] = viewBox.split(" ").map(Number);
    assert.ok(Math.abs(vx - (box.left * 2 - 100)) < 0.01 && Math.abs(vy - (box.top * 2 - 100)) < 0.01 && Math.abs(vw - box.width * 2) < 0.01 && Math.abs(vh - box.height * 2) < 0.01);
  }
});

test("each sector's icon sits in its middle, and its outline runs from the groove to the face", () => {
  for (const p of OUTER_POSITIONS) {
    const a = sectorAnchor(p);
    const x = (a.left - 50) * 2;
    const y = (a.top - 50) * 2;
    assert.ok(Math.abs(Math.hypot(x, y) - RADIUS.anchor) < 0.01);
    assert.ok(apart((Math.atan2(x, -y) * 180) / Math.PI, SECTOR_ANGLE[p]) < 0.01, `${p}'s icon is on its middle line`);
    const d = sectorPath(p);
    assert.match(d, /^M/);
    assert.match(d, /Z$/);
    assert.ok(d.includes(`A${RADIUS.face} ${RADIUS.face} 0 0 1`), "the outer arc, clockwise");
    assert.ok(d.includes(`A${RADIUS.well} ${RADIUS.well} 0 0 0`), "the groove, back");
  }
  assert.deepEqual(sectorAnchor("bottom"), { left: 50, top: 82.625 });
  assert.deepEqual(polar(10, 90), { x: 10, y: 0 });
  assert.deepEqual(polar(10, 180), { x: 0, y: 10 });
});

test("the X's arms stop short of the groove and the rim", () => {
  for (const deg of DIVIDER_ANGLES) {
    const l = dividerLine(deg);
    const r1 = Math.hypot(l.x1, l.y1);
    const r2 = Math.hypot(l.x2, l.y2);
    assert.ok(r1 > RADIUS.well && r2 < RADIUS.face && r1 < r2, `${deg}°: ${r1}–${r2}`);
  }
});

/* ── what each position holds ────────────────────────────────── */

const both: RadialActionBindings = {
  capture: { available: true, run: () => {} },
  // My day not offered here (it is wherever Daily Capture is): the top sector stays empty.
  day: { available: false, run: () => {} },
  help: { available: true, run: () => {}, unread: 2, ariaLabel: "Help & feedback: the team answered 2 messages" },
  // Focus Mode not offered (the default here): the right sector stays empty, as before it existed.
  focus: { available: false, run: () => {} },
  // Nor Echo (it's offered in the interactive demo only): the left sector stays empty.
  echo: { available: false, run: () => {} },
};
const everything = () => true;

test("the centre adds an entry, the top opens My day, the right Focus Mode, the left Echo, the bottom Help & feedback", () => {
  assert.equal(WHEEL_LAYOUT.center, CAPTURE_ACTION);
  assert.equal(WHEEL_LAYOUT.top, DAY_ACTION);
  assert.equal(WHEEL_LAYOUT.right, FOCUS_ACTION);
  assert.equal(WHEEL_LAYOUT.bottom, HELP_ACTION);
  assert.equal(WHEEL_LAYOUT.left, ECHO_ACTION);
  // Since Project ONE every position holds an action.
  assert.deepEqual(reservedPositions(), []);
  assert.notEqual(WHEEL_LAYOUT.top, RESERVED);
  // The centre says what it does in words, under a plus.
  assert.deepEqual([CAPTURE_ACTION.label, CAPTURE_ACTION.ariaLabel], ["Add entry", "Add entry"]);
  // My day: the Daily Journal's own pages, for accounts with the journal.
  assert.deepEqual([DAY_ACTION.label, DAY_ACTION.ariaLabel, DAY_ACTION.feature], ["My day", "My day — Daily Journal", "journal"]);
  // Focus: "Focus" on the sector, "Focus Mode" to a screen reader, for accounts with the feature.
  assert.deepEqual([FOCUS_ACTION.label, FOCUS_ACTION.ariaLabel, FOCUS_ACTION.feature], ["Focus", "Focus Mode", "focus"]);
  // Echo: "Echo" on the sector, its purpose to a screen reader, for accounts with the feature.
  assert.deepEqual([ECHO_ACTION.label, ECHO_ACTION.ariaLabel, ECHO_ACTION.feature], ["Echo", "Echo — Voice data entry", "echo"]);
  // Daily Capture needs the journal, like the page; Alt+N does the same from anywhere.
  assert.equal(CAPTURE_ACTION.feature, "journal");
  assert.equal(CAPTURE_ACTION.shortcut, "Alt+N");
  const defs = WHEEL_ORDER.map((p) => WHEEL_LAYOUT[p]).filter((d): d is RadialActionDefinition => d !== null);
  assert.equal(new Set(defs.map((d) => d.id)).size, defs.length, "an action is in one place");
  for (const d of defs) assert.ok(d.label && d.ariaLabel && d.icon, `${d.id} is named and drawn`);
});

test("only actions that are available, and that the account may use, become controls", () => {
  assert.deepEqual(placeActions(both, everything).map((a) => a.position), ["center", "bottom"]);
  // Help & feedback isn't offered (the demo, signed out): the bottom stays empty too.
  assert.deepEqual(placeActions({ ...both, help: { ...both.help, available: false } }, everything).map((a) => a.id), ["capture"]);
  // No journal for this account: no Daily Capture, whatever it says about itself.
  const noJournal = (f: FeatureKey) => f !== "journal";
  assert.deepEqual(placeActions(both, noJournal).map((a) => a.id), ["help"]);
  // A reserved position never yields a control.
  for (const a of placeActions(both, everything)) assert.ok(!reservedPositions().includes(a.position));
  // The binding's name and count win over the definition's.
  const help = placeActions(both, everything).find((a) => a.id === "help")!;
  assert.equal(help.ariaLabel, "Help & feedback: the team answered 2 messages");
  assert.equal(help.unread, 2);
  assert.equal(placeActions(both, everything)[0].ariaLabel, "Add entry");
});

test("My day takes the top sector wherever Daily Capture is, and the keys reach it", () => {
  const withDay: RadialActionBindings = { ...both, day: { available: true, run: () => {} } };
  const placed = placeActions(withDay, everything);
  assert.deepEqual(placed.map((a) => a.position), ["center", "top", "bottom"]);
  const day = placed.find((a) => a.id === "day")!;
  assert.deepEqual([day.label, day.ariaLabel, day.indicator, day.unread], ["My day", "My day — Daily Journal", null, 0]);
  // No journal: neither the centre nor My day.
  assert.deepEqual(placeActions(withDay, (f) => f !== "journal").map((a) => a.id), ["help"]);
  const keys = new Set<WheelPosition>(placed.map((a) => a.position));
  assert.equal(wheelFocusTarget("center", "ArrowUp", keys), "top");
  assert.equal(wheelFocusTarget("top", "ArrowDown", keys), "center");
  assert.equal(wheelFocusTarget("top", "ArrowUp", keys), null);
});

test("a future action needs only a definition in a reserved position", () => {
  const future = { ...HELP_ACTION, id: "help", label: "Later" } as const;
  const layout = { ...WHEEL_LAYOUT, top: future, bottom: RESERVED };
  assert.deepEqual(placeActions(both, everything, layout).map((a) => [a.position, a.label]), [["center", "Add entry"], ["top", "Later"]]);
  assert.deepEqual(reservedPositions(layout), ["bottom"]);
});

test("Echo takes the left sector when offered, with no dot or count, and the keys reach it", () => {
  const withEcho: RadialActionBindings = { ...both, echo: { available: true, run: () => {}, ariaLabel: ECHO_ACTION.ariaLabel } };
  const placed = placeActions(withEcho, everything);
  assert.deepEqual(placed.map((a) => a.position), ["center", "bottom", "left"]);
  const echo = placed.find((a) => a.id === "echo")!;
  // It never records in the background, so it has nothing to show on the wheel.
  assert.deepEqual([echo.label, echo.ariaLabel, echo.indicator, echo.unread], ["Echo", "Echo — Voice data entry", null, 0]);
  assert.deepEqual([wheelBadges(false, placed).plus, wheelBadges(true, placed).action(echo)], [2, 0]);
  // An account without the feature: the sector stays empty.
  assert.deepEqual(placeActions(withEcho, (f) => f !== "echo").map((a) => a.id), ["capture", "help"]);
  // Left from the centre, and back.
  const keys = new Set<WheelPosition>(placed.map((a) => a.position));
  assert.equal(wheelFocusTarget("center", "ArrowLeft", keys), "left");
  assert.equal(wheelFocusTarget("left", "ArrowRight", keys), "center");
  assert.equal(wheelFocusTarget("left", "ArrowLeft", keys), null);
});

test("Focus Mode takes the right sector when offered; its session shows as a dot, never as a count", () => {
  const withFocus: RadialActionBindings = { ...both, focus: { available: true, run: () => {}, ariaLabel: "Focus Mode: a session is running", indicator: "on" } };
  const placed = placeActions(withFocus, everything);
  assert.deepEqual(placed.map((a) => a.position), ["center", "right", "bottom"]);
  const focus = placed.find((a) => a.id === "focus")!;
  assert.deepEqual([focus.label, focus.ariaLabel, focus.indicator, focus.unread], ["Focus", "Focus Mode: a session is running", "on", 0]);
  // Help's unread count is untouched by it, on the Plus and on the wheel.
  assert.deepEqual([wheelBadges(false, placed).plus, wheelBadges(true, placed).action(focus)], [2, 0]);
  // An account without the feature: the sector stays empty.
  assert.deepEqual(placeActions(withFocus, (f) => f !== "focus").map((a) => a.id), ["capture", "help"]);
  // The keys reach it the way they point: Right from the centre, and on round.
  const avail = new Set<WheelPosition>(placed.map((a) => a.position));
  assert.equal(wheelFocusTarget("center", "ArrowRight", avail), "right");
  assert.equal(wheelFocusTarget("right", "ArrowLeft", avail), "center");
  assert.equal(wheelFocusTarget("right", "ArrowDown", avail), "bottom");
  assert.equal(wheelFocusTarget("bottom", "ArrowUp", avail), "center");
  assert.equal(wheelFocusTarget("right", "ArrowRight", avail), null);
});

/* ── the keyboard ────────────────────────────────────────────── */

const avail = (...p: WheelPosition[]) => new Set<WheelPosition>(p);

test("arrow keys move the way they point, and never land on a reserved sector", () => {
  const now = avail("center", "bottom");
  assert.equal(wheelFocusTarget("center", "ArrowDown", now), "bottom");
  assert.equal(wheelFocusTarget("bottom", "ArrowUp", now), "center");
  // Towards an empty position: on through the actions instead, so no key is dead.
  assert.equal(wheelFocusTarget("center", "ArrowUp", now), "bottom");
  assert.equal(wheelFocusTarget("center", "ArrowRight", now), "bottom");
  assert.equal(wheelFocusTarget("bottom", "ArrowLeft", now), "center");
  assert.equal(wheelFocusTarget("bottom", "ArrowRight", now), "center");
  // Outwards from a sector there's nothing.
  assert.equal(wheelFocusTarget("bottom", "ArrowDown", now), null);
  for (const key of ["ArrowUp", "ArrowRight", "ArrowDown", "ArrowLeft"]) {
    for (const from of ["center", "bottom"] as const) {
      const to = wheelFocusTarget(from, key, now);
      assert.ok(to === null || now.has(to), `${from} ${key} → ${to}`);
    }
  }
  assert.equal(wheelFocusTarget("bottom", "Home", now), "center");
  assert.equal(wheelFocusTarget("center", "End", now), "bottom");
  assert.equal(wheelFocusTarget("center", "Home", now), null);
  assert.equal(wheelFocusTarget("center", "Enter", now), null);
  // One action: nowhere to go.
  assert.equal(wheelFocusTarget("center", "ArrowDown", avail("center")), null);
  // With all four sectors, a sideways arrow goes to the sector on that side.
  const full = avail("center", "top", "right", "bottom", "left");
  assert.equal(wheelFocusTarget("bottom", "ArrowLeft", full), "left");
  assert.equal(wheelFocusTarget("bottom", "ArrowRight", full), "right");
  assert.equal(wheelFocusTarget("left", "ArrowRight", full), "center");
  assert.equal(wheelFocusTarget("top", "ArrowUp", full), null);
});

/* ── unread ──────────────────────────────────────────────────── */

test("what's waiting shows on the Plus while the wheel is closed, and on its action once it's open", () => {
  const actions = [{ unread: 0 }, { unread: 3 }];
  const closed = wheelBadges(false, actions);
  assert.equal(closed.plus, 3);
  assert.deepEqual(actions.map(closed.action), [0, 0]);
  const open = wheelBadges(true, actions);
  assert.equal(open.plus, 0);
  assert.deepEqual(actions.map(open.action), [0, 3]);
  // Nothing waiting, or nonsense: no badge anywhere.
  assert.equal(wheelBadges(false, [{ unread: -2 }, {}]).plus, 0);
  assert.equal(badgeText(3), "3");
  assert.equal(badgeText(12), "9+");
});

/* ── the motion ──────────────────────────────────────────────── */

test("the opening settles in about half a second on a computer and 0.4 s on a phone, without bouncing", () => {
  for (const [device, c] of Object.entries(OPEN)) {
    const ratio = dampingRatio(c.rise);
    assert.ok(ratio >= 0.7 && ratio < 1, `${device}: the rise settles with a touch of give (${ratio.toFixed(2)})`);
    assert.ok(overshoot(c.rise) < 0.03, `${device}: overshoot ${(overshoot(c.rise) * 100).toFixed(1)}%`);
    assert.ok(overshoot(c.hub) < 0.03, `${device}: the centre barely overshoots`);
    assert.ok(Math.abs(openingEnds(c) - c.total) <= 0.05, `${device}: ends at ${openingEnds(c).toFixed(3)}s, aimed at ${c.total}s`);
    // The choreography's order: the rim and the centre, then the arms, then icons and labels.
    assert.ok(c.rim.delay <= c.dividers.delay && c.hub.delay <= c.dividers.delay && c.dividers.delay < c.content.delay);
    // It starts at about the Plus's size and turns only a little.
    assert.ok(c.from > 0.1 && c.from <= 0.2 && Math.abs(c.turn) <= 20);
  }
  assert.equal(OPEN.desktop.total, 0.5);
  assert.equal(OPEN.phone.total, 0.4);
  assert.ok(settleTime(OPEN.phone.rise) < settleTime(OPEN.desktop.rise), "a phone's is quicker");
});

test("closing lands in the Plus without bouncing, quicker than it opened; reduced motion is a short fade", () => {
  assert.ok(dampingRatio(CLOSE.fall) >= 1, "over-damped");
  assert.equal(overshoot(CLOSE.fall), 0);
  assert.ok(settleTime(CLOSE.fall) < OPEN.phone.total);
  assert.ok(CLOSE.content.duration < CLOSE.fade.delay + CLOSE.fade.duration, "icons and labels go before the wheel does");
  assert.ok(REDUCED_FADE > 0 && REDUCED_FADE <= 0.2);
});

test("the wheel rises from the centre of what was pressed, the Crown's orb, not the centre of the whole button", () => {
  // As at 390 × 844: the wheel's place is 250 px square above the dock; the
  // orb (56 px) stands 27 px above the capsule; the button's box, which also
  // holds the nameplate, is the capsule's height.
  const slot = { left: 70, top: 495, width: 250, height: 250 };
  const orb = { left: 167, top: 759, width: 56, height: 56 };
  const button = { left: 139, top: 786, width: 112, height: 50 };
  assert.deepEqual(wheelOrigin(orb, slot), { x: 0, y: 167 });
  // The button's own centre is 24 px lower: the wheel would come out of the nameplate.
  assert.deepEqual(wheelOrigin(button, slot), { x: 0, y: 191 });
  // Off the middle (a dock with Home but no Personal note), and in whole pixels.
  assert.deepEqual(wheelOrigin({ left: 194.4, top: 759.2, width: 56, height: 56 }, slot), { x: 27, y: 167 });
  // A wheel shrunk to fit a short screen still measures from its own centre.
  assert.deepEqual(wheelOrigin(orb, { left: 92.5, top: 600, width: 205, height: 205 }), { x: 0, y: 85 });
});
