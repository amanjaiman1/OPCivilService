import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import postcss, { type Rule } from "postcss";
import {
  ARC_CENTRES,
  CELEBRATE_AFTER_MS,
  CLOSE_LABEL,
  CLOSE_RING,
  INVITE,
  LOGGED_LABEL,
  MOTION_LIMIT,
  RING,
  TODAY_LABEL,
  closeRingEnds,
  closesRing,
  dockLayout,
  onRing,
  ringArcs,
  ringMask,
  todayButtonName,
  todayLabel,
  todayState,
} from "@/lib/dock-today";
import { CAPTURE_ACTION, WHEEL_LAYOUT } from "@/lib/radial-actions";
import { DIVIDER_ANGLES } from "@/lib/radial-wheel";

/* The dock's central control, the Crown: what its nameplate says, how
   today stands, which controls the dock has, the orb's and the plate's
   geometry, the ring's shape and how long anything moves. The look and
   the motion in a browser are tests/e2e/dock.e2e.mjs. */

test("the nameplate says what pressing it does, and the name starts with the words on it", () => {
  assert.equal(TODAY_LABEL, "Log today");
  assert.equal(LOGGED_LABEL, "Logged");
  assert.equal(CLOSE_LABEL, "Close");
  assert.equal(todayLabel(false, "unknown"), "Log today");
  assert.equal(todayLabel(false, "waiting"), "Log today");
  assert.equal(todayLabel(false, "done"), "Logged");
  for (const state of ["unknown", "waiting", "done"] as const) assert.equal(todayLabel(true, state), "Close");
  assert.equal(todayButtonName({ open: false, state: "waiting" }), "Log today, nothing logged yet");
  assert.equal(todayButtonName({ open: false, state: "unknown" }), "Log today");
  // Logged: only that today's entry is saved (not that every target is met), and the wheel is still there.
  assert.equal(todayButtonName({ open: false, state: "done" }), "Logged, today's entry is saved. Open quick actions");
  assert.doesNotMatch(todayButtonName({ open: false, state: "done" }), /complete|finished|all done|target/i);
  // Something waiting in the wheel is said too, after how today stands.
  assert.equal(
    todayButtonName({ open: false, state: "waiting", waiting: ["Help & feedback: the team answered a message"] }),
    "Log today, nothing logged yet. Help & feedback: the team answered a message",
  );
  assert.equal(
    todayButtonName({ open: false, state: "done", waiting: ["Help & feedback: the team answered a message"] }),
    "Logged, today's entry is saved. Open quick actions. Help & feedback: the team answered a message",
  );
  // Open, it closes the wheel, and its name starts with what it shows then.
  assert.equal(todayButtonName({ open: true, state: "done", waiting: ["x"] }), "Close quick actions");
  for (const open of [false, true]) {
    for (const state of ["unknown", "waiting", "done"] as const) {
      const name = todayButtonName({ open, state });
      assert.ok(name.startsWith(todayLabel(open, state)), `"${name}" starts with its visible words (WCAG 2.5.3)`);
    }
  }
});

test("the dock keeps no space for what the account can't use, and the Crown only where the wheel opens Daily Capture", () => {
  const cases: [Parameters<typeof dockLayout>[0], string][] = [
    [{ home: true, wheel: true, capture: true, note: true }, "home crown note"],
    [{ home: true, wheel: true, capture: true, note: false }, "home crown"],
    [{ home: false, wheel: true, capture: true, note: true }, "crown note"],
    [{ home: false, wheel: true, capture: true, note: false }, "crown"],
    [{ home: true, wheel: false, capture: false, note: false }, "home"],
    [{ home: false, wheel: false, capture: false, note: true }, "note"],
    [{ home: true, wheel: false, capture: false, note: true }, "home note"],
    // Without Daily Capture the wheel holds only the other actions: the plain Plus, as before.
    [{ home: true, wheel: true, capture: false, note: true }, "home plus note"],
    [{ home: false, wheel: true, capture: false, note: false }, "plus"],
  ];
  for (const [input, key] of cases) {
    const l = dockLayout(input);
    assert.equal(l.key, key, JSON.stringify(input));
    assert.equal(l.controls.join(" "), key);
    assert.equal(l.single, l.controls.length === 1, key);
    assert.equal(l.crown, key.split(" ").includes("crown"), key);
    // The wheel's button, when there is one, is the middle one whenever both neighbours are there.
    if (input.home && input.note && input.wheel) assert.equal(l.controls[1], input.capture ? "crown" : "plus");
  }
  assert.deepEqual(dockLayout({ home: false, wheel: false, capture: false, note: false }).controls, []);
});

/* ── the Crown's geometry, as globals.css sets it ──────────────── */

const css = (file: string) => postcss.parse(readFileSync(join(process.cwd(), file), "utf8"));
const REM = 16;

/** The custom properties a rule sets, for the root at a given width (the media queries in globals.css). */
function rootTokens(width: number): Record<string, string> {
  const out: Record<string, string> = {};
  css("src/app/globals.css").walkRules((rule: Rule) => {
    if (!rule.selectors.includes(":root")) return;
    const media = rule.parent?.type === "atrule" && (rule.parent as postcss.AtRule).name === "media" ? (rule.parent as postcss.AtRule).params : null;
    if (media) {
      const min = /min-width:\s*(\d+)px/.exec(media);
      const max = /max-width:\s*(\d+)px/.exec(media);
      if ((min && width < Number(min[1])) || (max && width > Number(max[1])) || (!min && !max)) return;
    }
    rule.walkDecls((d) => {
      if (d.prop.startsWith("--")) out[d.prop] = d.value;
    });
  });
  return out;
}

/** A length in px: rem values and calc() sums of other tokens, as the browser would work them out. */
function px(value: string, tokens: Record<string, string>): number {
  const expr = value
    .replace(/^calc\((.*)\)$/s, "$1")
    .replace(/var\((--[\w-]+)\)/g, (_, name: string) => `(${px(tokens[name], tokens)})`)
    .replace(/(-?[\d.]+)rem/g, (_, n: string) => String(Number(n) * REM))
    .replace(/(-?[\d.]+)px/g, "$1");
  assert.match(expr, /^[\d.\s()+\-*/]+$/, `can't work out ${value}`);
  return Number(new Function(`return (${expr});`)());
}

const crownAt = (width: number) => {
  const t = rootTokens(width);
  const get = (n: string) => px(t[n], t);
  return {
    capsule: get("--quick-actions-height"),
    orb: get("--crown-orb"),
    plateW: get("--crown-plate-w"),
    plateH: get("--crown-plate-h"),
    gap: get("--crown-plate-gap"),
    overlap: get("--crown-overlap"),
    rise: get("--crown-rise"),
  };
};

test("the orb rises out of the capsule, and the plate covers its lower edge, inside the capsule, at every size", () => {
  for (const [width, phone] of [
    [320, true],
    [390, true],
    [768, true],
    [1024, false],
    [1920, false],
  ] as const) {
    const c = crownAt(width);
    // How far the orb stands above the capsule follows from its parts.
    const plateTop = c.capsule - c.gap - c.plateH;
    const orbBottom = c.orb - c.rise;
    assert.ok(Math.abs(orbBottom - plateTop - c.overlap) < 0.01, `${width}px: the plate covers ${orbBottom - plateTop}px of the orb, not ${c.overlap}`);
    // The proportions it was designed to: compact, the orb more important than its neighbours, never bulky.
    const [orb, rise, plateW, plateH, overlap] = phone ? [[56, 62], [22, 28], [78, 88], [20, 23], [4, 6]] : [[64, 70], [26, 32], [88, 100], [23, 26], [5, 7]];
    for (const [name, v, [lo, hi]] of [
      ["orb", c.orb, orb],
      ["rise", c.rise, rise],
      ["plate width", c.plateW, plateW],
      ["plate height", c.plateH, plateH],
      ["overlap", c.overlap, overlap],
    ] as const) {
      assert.ok(v >= lo && v <= hi, `${width}px: the ${name} is ${v}px, outside ${lo}–${hi}`);
    }
    // The plate sits inside the capsule, clear of its bottom edge, and is wider than the orb it carries.
    assert.ok(plateTop > 0 && c.gap >= 4, `${width}px: the plate isn't inside the capsule`);
    assert.ok(c.plateW > c.orb, `${width}px: the plate is narrower than the orb`);
    // The orb's centre is about the capsule's top edge: half of it above, half in the dock.
    assert.ok(Math.abs(c.orb / 2 - c.rise) <= 3, `${width}px: the orb's centre is ${c.orb / 2 - c.rise}px from the capsule's top edge`);
  }
});

test("everything that keeps clear of the dock keeps clear of the orb, and nothing assumes the dock's width", () => {
  const globals = readFileSync(join(process.cwd(), "src/app/globals.css"), "utf8");
  assert.match(globals, /--bottom-nav-h: calc\(var\(--quick-actions-height\) \+ var\(--quick-actions-bottom\) \+ var\(--dock-rise, 0px\)\)/);
  assert.match(globals, /html\[data-quick-actions-dock~="crown"\] \{\s*--dock-rise: var\(--crown-rise\);/);
  // The wheel opens a gap above the orb, and its size allows for it.
  const wheel = readFileSync(join(process.cwd(), "src/components/layout/radial-action-wheel.module.css"), "utf8");
  assert.match(wheel, /bottom: calc\(100% \+ var\(--dock-rise, 0px\) \+ var\(--wheel-gap\)\)/);
  const dock = readFileSync(join(process.cwd(), "src/components/layout/bottom-nav.module.css"), "utf8");
  assert.equal((dock.match(/- var\(--dock-rise, 0px\) - var\(--wheel-gap\)/g) ?? []).length, 2, "both wheel sizes leave room for the orb");
  assert.match(dock, /\.wrap\[data-crown\] \{ --dock-rise: var\(--crown-rise\); \}/);
  // Focus's capsule reads the width the dock publishes, with no copy of the dock's sizes.
  const focus = readFileSync(join(process.cwd(), "src/components/focus/focus.module.css"), "utf8");
  const pill = focus.slice(focus.indexOf(".pill {"), focus.indexOf("}", focus.indexOf(".pill {")));
  assert.match(pill, /--dock-half: calc\(var\(--quick-actions-w, [\d.]+rem\) \/ 2\)/);
  assert.doesNotMatch(focus, /--dock-half: [\d.]+rem/);
  // The Crown's slot holds its plate with room either side, at every size.
  const slots: [number, number][] = [];
  postcss.parse(dock).walkRules((rule: Rule) => {
    if (rule.selector !== ".withCrown") return;
    const media = rule.parent?.type === "atrule" ? (rule.parent as postcss.AtRule).params : "";
    const width = /max-width: 359px/.test(media) ? 320 : /min-width: 1024px/.test(media) ? 1440 : 390;
    rule.walkDecls("--crown-w", (d) => {
      slots.push([width, px(d.value, {})]);
    });
  });
  assert.equal(slots.length, 3);
  for (const [width, slot] of slots) {
    const c = crownAt(width);
    assert.ok(slot - c.plateW >= 24 && slot > c.orb, `${width}px: the Crown's ${slot}px slot leaves ${slot - c.plateW}px round its plate`);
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

test("the invitation ends by itself well inside five seconds (WCAG 2.2.2); the ring closes, and the words change, in about a second and a half", () => {
  assert.equal(MOTION_LIMIT, 5);
  assert.ok(INVITE.delay + INVITE.duration <= MOTION_LIMIT - 0.75, `the invitation lasts ${INVITE.delay + INVITE.duration}s`);
  assert.ok(INVITE.delay >= 0.3, "the page settles before it starts");
  const lastArcStarts = CLOSE_RING.delay + (ARC_CENTRES.length - 1) * CLOSE_RING.stagger;
  const lastArcEnds = lastArcStarts + CLOSE_RING.draw;
  const check = CLOSE_RING.check.delay + CLOSE_RING.check.duration;
  // The check arrives as the last arc closes the ring, and settles after it.
  assert.ok(CLOSE_RING.check.delay > lastArcStarts && check > lastArcEnds, "the check comes as the ring closes");
  assert.ok(check <= 1.3, `the check settles at ${check}s`);
  // Then the reflection crosses the plate, starting as the check lands, and halfway across it the words say Logged.
  const plate = CLOSE_RING.plate;
  assert.ok(plate.delay >= CLOSE_RING.check.delay && plate.delay < check, "the reflection starts as the check lands");
  assert.ok(plate.duration >= 0.35 && plate.duration <= 0.6, `the reflection takes ${plate.duration}s`);
  const halfway = plate.delay + plate.duration / 2;
  assert.ok(Math.abs(CLOSE_RING.label.delay - halfway) <= 0.12, `the words change at ${CLOSE_RING.label.delay}s, the reflection is halfway at ${halfway}s`);
  // Everything has settled within a second and a half, well inside five.
  assert.equal(closeRingEnds(), Math.max(lastArcEnds, check, plate.delay + plate.duration, CLOSE_RING.label.delay + CLOSE_RING.label.duration));
  assert.ok(closeRingEnds() <= 1.5, `closing takes ${closeRingEnds()}s`);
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
