import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import postcss, { type Rule } from "postcss";
import {
  ADD_LABEL,
  ARC_CENTRES,
  CELEBRATE_AFTER_MS,
  CLOSE_LABEL,
  CLOSE_RING,
  CONTINUE_LABEL,
  ENTRY_LABELS,
  INVITE,
  LEGACY_LABELS,
  LOGGED_LABEL,
  MOTION_LIMIT,
  RING,
  TODAY_LABEL,
  UPDATE_LABEL,
  closeRingEnds,
  closesRing,
  dockLayout,
  entryButtonName,
  entryLabel,
  onRing,
  quickActionsName,
  ringArcs,
  ringMask,
  todayLabel,
  todayState,
} from "@/lib/dock-today";
import { CAPTURE_ACTION, DAY_ACTION, NEXT_CHAPTER_WHEEL, WHEEL_LAYOUT } from "@/lib/radial-actions";
import { DIVIDER_ANGLES } from "@/lib/radial-wheel";

/* The dock's central control, the Crown: what its nameplate says, how
   today stands, which controls the dock has (and the quick-actions
   button beside it), the orb's and the plate's geometry, the ring's
   shape and how long anything moves. The look and the motion in a
   browser are tests/e2e/dock.e2e.mjs and tests/e2e/project-one.e2e.mjs. */

test("the nameplate says what pressing it finds: a new entry, today's entry to update, or a draft to continue", () => {
  assert.deepEqual([ADD_LABEL, UPDATE_LABEL, CONTINUE_LABEL], ["Add entry", "Update today", "Continue entry"]);
  assert.deepEqual([...ENTRY_LABELS], ["Add entry", "Update today", "Continue entry"]);
  assert.equal(entryLabel("unknown", false), "Add entry");
  assert.equal(entryLabel("waiting", false), "Add entry");
  assert.equal(entryLabel("done", false), "Update today");
  // A draft waiting wins, whatever today's journal holds: the press restores it.
  for (const state of ["unknown", "waiting", "done"] as const) assert.equal(entryLabel(state, true), "Continue entry");
});

test("the Crown's name starts with the words on it, and never claims the day is complete", () => {
  assert.equal(entryButtonName({ state: "waiting", draft: false }), "Add entry. Nothing recorded in today's journal yet");
  assert.equal(entryButtonName({ state: "unknown", draft: false }), "Add entry");
  assert.equal(entryButtonName({ state: "done", draft: false }), "Update today. Today's journal has an entry; open your day to add to it");
  assert.doesNotMatch(entryButtonName({ state: "done", draft: false }), /complete|finished|all done|target/i);
  assert.equal(entryButtonName({ state: "waiting", draft: true, draftDay: "Tuesday 1 December" }), "Continue entry. Your unfinished entry for Tuesday 1 December is kept on this device");
  assert.equal(entryButtonName({ state: "done", draft: true }), "Continue entry. Your unfinished entry is kept on this device");
  for (const draft of [false, true]) {
    for (const state of ["unknown", "waiting", "done"] as const) {
      const name = entryButtonName({ state, draft, draftDay: "today" });
      assert.ok(name.startsWith(entryLabel(state, draft)), `"${name}" starts with its visible words (WCAG 2.5.3)`);
    }
  }
});

test("the quick-actions button says what it opens, then what the wheel has waiting", () => {
  assert.equal(quickActionsName({ open: false }), "Quick actions");
  assert.equal(
    quickActionsName({ open: false, waiting: ["Help & feedback: the team answered a message"] }),
    "Quick actions. Help & feedback: the team answered a message",
  );
  // Open, it closes the wheel.
  assert.equal(quickActionsName({ open: true, waiting: ["x"] }), "Close quick actions");
});

test("The Next Chapter's words are kept for its own demonstration, and the app's dock no longer says them", () => {
  assert.deepEqual([...LEGACY_LABELS], [TODAY_LABEL, LOGGED_LABEL, CLOSE_LABEL]);
  assert.deepEqual([TODAY_LABEL, LOGGED_LABEL, CLOSE_LABEL], ["Log today", "Logged", "Close"]);
  assert.equal(todayLabel(false, "unknown"), "Log today");
  assert.equal(todayLabel(false, "waiting"), "Log today");
  assert.equal(todayLabel(false, "done"), "Logged");
  for (const state of ["unknown", "waiting", "done"] as const) assert.equal(todayLabel(true, state), "Close");
  for (const w of LEGACY_LABELS) assert.ok(!(ENTRY_LABELS as readonly string[]).includes(w), `${w} isn't one of the Crown's words now`);
  // The dock itself draws the new words; Discover's demonstration pins the old ones.
  const dock = readFileSync(join(process.cwd(), "src/components/layout/bottom-nav.tsx"), "utf8");
  assert.doesNotMatch(dock, /todayLabel|TODAY_LABEL|LOGGED_LABEL/);
  const replica = readFileSync(join(process.cwd(), "src/components/discover/art.tsx"), "utf8");
  assert.match(replica, /words=\{todayLabel\(wheelOpen, today\)\}/);
  assert.match(replica, /wordSet=\{LEGACY_LABELS\}/);
  const engine = readFileSync(join(process.cwd(), "src/lib/discover/demos/dock.ts"), "utf8");
  assert.match(engine, /label: todayLabel\(s\.wheel, s\.today\)/);
  const demo = readFileSync(join(process.cwd(), "src/components/discover/demos/dock-demo.tsx"), "utf8");
  assert.match(demo, /NEXT_CHAPTER_WHEEL\[spot\]/);
});

test("the dock keeps no space for what the account can't use; with the Crown, the wheel has its own button beside it", () => {
  const cases: [Parameters<typeof dockLayout>[0], string, string][] = [
    // [what the account has, the controls in the capsule, the key]
    [{ home: true, wheel: true, capture: true, note: true }, "home crown note", "home crown note quick"],
    [{ home: true, wheel: true, capture: true, note: false }, "home crown", "home crown quick"],
    [{ home: false, wheel: true, capture: true, note: true }, "crown note", "crown note quick"],
    [{ home: false, wheel: true, capture: true, note: false }, "crown", "crown quick"],
    // Daily Capture with nothing else in the wheel: the Crown alone, no quick-actions button.
    [{ home: true, wheel: false, capture: true, note: true }, "home crown note", "home crown note"],
    [{ home: true, wheel: false, capture: false, note: false }, "home", "home"],
    [{ home: false, wheel: false, capture: false, note: true }, "note", "note"],
    [{ home: true, wheel: false, capture: false, note: true }, "home note", "home note"],
    // Without Daily Capture the wheel holds only the other actions: the plain Plus, as before.
    [{ home: true, wheel: true, capture: false, note: true }, "home plus note", "home plus note"],
    [{ home: false, wheel: true, capture: false, note: false }, "plus", "plus"],
  ];
  for (const [input, controls, key] of cases) {
    const l = dockLayout(input);
    assert.equal(l.controls.join(" "), controls, JSON.stringify(input));
    assert.equal(l.key, key, JSON.stringify(input));
    assert.equal(l.single, l.controls.length === 1, key);
    assert.equal(l.crown, l.controls.includes("crown"), key);
    assert.equal(l.quick, l.crown && input.wheel, key);
    // The Crown, or the Plus, is the middle one whenever both neighbours are there.
    if (input.home && input.note && (input.wheel || input.capture)) assert.equal(l.controls[1], input.capture ? "crown" : "plus");
    // The Crown and the Plus are never both there: one control in the middle.
    assert.ok(!(l.controls.includes("crown") && l.controls.includes("plus")), key);
  }
  assert.deepEqual(dockLayout({ home: false, wheel: false, capture: false, note: false }).controls, []);
  // globals.css reads the key word by word, so the orb's rise still applies with the quick-actions button.
  const globals = readFileSync(join(process.cwd(), "src/app/globals.css"), "utf8");
  assert.match(globals, /html\[data-quick-actions-dock~="crown"\]/);
});

test("the Crown opens Your day in one press, and the quick-actions button opens the wheel", () => {
  const dock = readFileSync(join(process.cwd(), "src/components/layout/bottom-nav.tsx"), "utf8");
  const crown = dock.slice(dock.indexOf('data-testid="dock-add-entry"') - 600, dock.indexOf('data-testid="dock-add-entry"') + 400);
  assert.match(crown, /aria-haspopup="dialog"/);
  assert.match(crown, /onClick=\{openEntry\}/);
  assert.match(dock, /const openEntry = \(\) => \{[\s\S]*?capture\.open\(draftDay \? \{ date: draftDay \} : \{\}\);/);
  // The wheel's button: one id for the e2e suites, whichever button it is.
  assert.match(dock, /"aria-haspopup": "menu"/);
  assert.match(dock, /"data-testid": "quick-actions-plus"/);
  assert.match(dock, /\{layout\.quick && \(\s*<motion\.button \{\.\.\.wheelButton\}/);
});

/* ── the Crown's geometry, as globals.css sets it ──────────────── */

const css = (file: string) => postcss.parse(readFileSync(join(process.cwd(), file), "utf8"));
const REM = 16;

/** Whether a rule's @media applies at a given width (only the min-/max-width queries the dock uses). */
function appliesAt(rule: Rule, width: number): boolean {
  const parent = rule.parent;
  if (!(parent?.type === "atrule" && (parent as postcss.AtRule).name === "media")) return true;
  const media = (parent as postcss.AtRule).params;
  const min = /min-width:\s*(\d+)px/.exec(media);
  const max = /max-width:\s*(\d+)px/.exec(media);
  if (!min && !max) return false;
  return !((min && width < Number(min[1])) || (max && width > Number(max[1])));
}

/** The custom properties rules for `selector` set, at a given width, in the file's order. */
function tokens(file: string, selector: string, width: number): Record<string, string> {
  const out: Record<string, string> = {};
  css(file).walkRules((rule: Rule) => {
    if (!rule.selectors.includes(selector) || !appliesAt(rule, width)) return;
    rule.walkDecls((d) => {
      if (d.prop.startsWith("--")) out[d.prop] = d.value;
    });
  });
  return out;
}

/** The custom properties on the root at a given width (the media queries in globals.css). */
const rootTokens = (width: number) => tokens("src/app/globals.css", ":root", width);

/** A length in px: rem values and calc() sums of other tokens, as the browser would work them out. */
function px(value: string, scope: Record<string, string>): number {
  const expr = value
    .replace(/^calc\((.*)\)$/s, "$1")
    .replace(/var\((--[\w-]+)\)/g, (_, name: string) => `(${px(scope[name], scope)})`)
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
    label: get("--crown-label"),
    quick: get("--quick-button"),
  };
};

const WIDTHS = [
  [320, true],
  [390, true],
  [768, true],
  [1024, false],
  [1920, false],
] as const;

test("the orb rises out of the capsule, and the plate covers its lower edge, inside the capsule, at every size", () => {
  for (const [width, phone] of WIDTHS) {
    const c = crownAt(width);
    // How far the orb stands above the capsule follows from its parts.
    const plateTop = c.capsule - c.gap - c.plateH;
    const orbBottom = c.orb - c.rise;
    assert.ok(Math.abs(orbBottom - plateTop - c.overlap) < 0.01, `${width}px: the plate covers ${orbBottom - plateTop}px of the orb, not ${c.overlap}`);
    // The proportions it was designed to: compact, the orb more important than its neighbours, never bulky.
    // The plate is wider since Project ONE, for its longest words, "Continue entry".
    const [orb, rise, plateW, plateH, overlap] = phone ? [[56, 62], [22, 28], [100, 112], [20, 23], [4, 6]] : [[64, 70], [26, 32], [106, 116], [23, 26], [5, 7]];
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
    // Its words stay legible: never under 10 px, and they fit the plate's height.
    assert.ok(c.label >= 10 && c.label < c.plateH, `${width}px: the plate's words are ${c.label}px`);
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
    assert.ok(slot - c.plateW >= 12 && slot > c.orb, `${width}px: the Crown's ${slot}px slot leaves ${slot - c.plateW}px round its plate`);
  }
});

test("the quick-actions button sits outside the capsule, on its left, centred on the dock's line, with a hit area of its own", () => {
  const rules: Record<string, string> = {};
  css("src/components/layout/bottom-nav.module.css").walkRules((rule: Rule) => {
    if (rule.selector !== ".quick" || rule.parent?.type === "atrule") return;
    rule.walkDecls((d) => {
      rules[d.prop] = d.value;
    });
  });
  assert.equal(rules.position, "absolute");
  assert.equal(rules.right, "calc(100% + var(--quick-gap))");
  assert.equal(rules.top, "50%");
  assert.equal(rules.width, "var(--quick-button)");
  assert.equal(rules.height, "var(--quick-button)");
  assert.equal(rules["margin-top"], "calc(var(--quick-button) / -2)");
  assert.equal(rules["border-radius"], "50%");
  // A finger's size at every width (WCAG 2.5.8 asks for 24 px; 40 is comfortable), the size of Focus's capsule beside the dock.
  for (const [width] of WIDTHS) {
    const c = crownAt(width);
    assert.ok(c.quick >= 40 && c.quick <= c.capsule, `${width}px: the quick-actions button is ${c.quick}px`);
  }
  const focusPill = (width: number) => {
    const t = tokens("src/components/focus/focus.module.css", ".pill", width);
    return px(t["--pill-h"], t);
  };
  assert.equal(crownAt(390).quick, focusPill(390));
  assert.equal(crownAt(320).quick, focusPill(320));
});

test("at 320 px the quick-actions button, the dock and Focus's minimized capsule all fit, with nothing touching", () => {
  for (const width of [320, 360, 390]) {
    const c = crownAt(width);
    const dock = tokens("src/components/layout/bottom-nav.module.css", ".withCrown", width);
    const quick = tokens("src/components/layout/bottom-nav.module.css", ".quick", width);
    const pill = tokens("src/components/focus/focus.module.css", ".pill", width);
    const slot = px(dock["--slot"], dock);
    const crownW = px(dock["--crown-w"], dock);
    // Home, the Crown, Personal note: the widest dock with the Crown.
    const dockW = slot + crownW + slot;
    const left = (width - dockW) / 2;
    const quickGap = px(quick["--quick-gap"], quick);
    const quickLeft = left - quickGap - c.quick;
    const pillGap = px(pill["--pill-gap"], pill);
    const pillH = px(pill["--pill-h"], pill);
    const pillRight = left + dockW + pillGap + pillH;
    assert.ok(quickLeft >= 8, `${width}px: the quick-actions button is ${quickLeft}px from the left edge`);
    assert.ok(width - pillRight >= 8, `${width}px: Focus's capsule is ${width - pillRight}px from the right edge`);
    assert.ok(quickGap >= 6 && pillGap >= 6, `${width}px: the gaps either side of the dock`);
    // The plate keeps a margin either side inside its slot.
    assert.ok((crownW - c.plateW) / 2 >= 6, `${width}px: the plate has ${(crownW - c.plateW) / 2}px either side`);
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
  // Then the reflection crosses the plate, starting as the check lands, and halfway across it the words say Update today.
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

test("the wheel's centre says Add entry under a plus, and is still Daily Capture; My day holds the top", () => {
  assert.equal(WHEEL_LAYOUT.center, CAPTURE_ACTION);
  assert.equal(CAPTURE_ACTION.label, "Add entry");
  assert.equal(CAPTURE_ACTION.ariaLabel, "Add entry");
  assert.equal((CAPTURE_ACTION.icon as { displayName?: string }).displayName, "Plus");
  assert.equal(WHEEL_LAYOUT.top, DAY_ACTION);
  assert.equal(DAY_ACTION.label, "My day");
  // The centre's words are drawn, not left to a tooltip.
  const wheel = readFileSync(join(process.cwd(), "src/components/layout/radial-action-wheel.tsx"), "utf8");
  assert.match(wheel, /<span className=\{styles\.hubLabel\} data-wheel-part="hub-label">\s*\{hubAction\.label\}\s*<\/span>/);
  // The Next Chapter's own demonstration still draws that release's wheel: "Log entry" with the pen, the top kept free.
  assert.equal(NEXT_CHAPTER_WHEEL.center?.label, "Log entry");
  assert.equal((NEXT_CHAPTER_WHEEL.center?.icon as { displayName?: string }).displayName, "PenLine");
  assert.equal(NEXT_CHAPTER_WHEEL.top, null);
});
