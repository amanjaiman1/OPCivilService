#!/usr/bin/env node
/**
 * The dock and its radial command wheel in a real browser, against the local
 * mock Supabase, signed in, so Daily Capture and Help & feedback are both on
 * the wheel.
 *
 *     npx playwright install chromium     # once
 *     npm run test:e2e:dock                # builds against the mock, then runs
 *     npm run test:e2e:dock -- --no-build  # reuse the last build
 *
 * Every account here is local and thrown away at the end. The build points at
 * the mock, so run `npm run build` again before using the app for real.
 */
import { spawn, execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const APP = "http://localhost:3100";
const MOCK = "http://localhost:54321";
const PASSWORD = `Dock-${Date.now()}!`;
const RUN = Date.now().toString(36);

const mockEnv = Object.fromEntries(
  execFileSync("node", ["scripts/mock-supabase.mjs", "--print-env"], { cwd: root, encoding: "utf8" })
    .trim()
    .split("\n")
    .map((line) => line.split(/=(.*)/s).slice(0, 2)),
);
const env = { ...process.env, ...mockEnv, NEXT_TELEMETRY_DISABLED: "1", MOCK_APP_URL: APP };
const ANON = mockEnv.NEXT_PUBLIC_SUPABASE_ANON_KEY;

/* ── processes ─────────────────────────────────────────────────── */

const children = [];
function start(cmd, args, ready) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { cwd: root, env, stdio: ["ignore", "pipe", "pipe"] });
    children.push(child);
    let out = "";
    const onData = (d) => {
      out += d;
      if (out.includes(ready)) resolve(child);
    };
    child.stdout.on("data", onData);
    child.stderr.on("data", onData);
    child.on("exit", (code) => reject(new Error(`${cmd} ${args.join(" ")} exited (${code}):\n${out.slice(-2000)}`)));
  });
}
const stopAll = () => children.forEach((c) => c.kill("SIGTERM"));

/* ── checks ────────────────────────────────────────────────────── */

let passed = 0;
async function scenario(name, fn) {
  process.stdout.write(`• ${name} … `);
  await fn();
  passed++;
  console.log("✓");
}
function check(cond, message) {
  if (!cond) throw new Error(message);
}
async function waitFor(what, test, timeout = 15_000) {
  const until = Date.now() + timeout;
  for (;;) {
    const value = await test();
    if (value) return value;
    if (Date.now() > until) throw new Error(`timed out waiting for ${what}`);
    await new Promise((r) => setTimeout(r, 100));
  }
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* ── the mock and the app's API ────────────────────────────────── */

async function signUpApi(name, email) {
  const res = await fetch(`${MOCK}/auth/v1/signup`, {
    method: "POST",
    headers: { "content-type": "application/json", apikey: ANON },
    body: JSON.stringify({ email, password: PASSWORD, data: { name } }),
  });
  const j = await res.json();
  check(res.ok && j.access_token, `couldn't sign up ${email}: ${JSON.stringify(j)}`);
  return { name, email, id: j.user.id, token: j.access_token };
}

async function sql(query) {
  const res = await fetch(`${MOCK}/__mock/sql`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ sql: query }) });
  check(res.ok, `sql: ${await res.text()}`);
}

async function api(token, method, path, body) {
  const headers = { origin: APP, authorization: `Bearer ${token}` };
  if (body !== undefined) headers["content-type"] = "application/json";
  const res = await fetch(`${APP}${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  const json = await res.json().catch(() => null);
  check(res.ok, `${method} ${path}: ${res.status} ${JSON.stringify(json)}`);
  return json?.data ?? json;
}

/** The setup guide's own statement makes the owner a Super Admin. */
async function makeOwner(owner) {
  const guide = readFileSync(join(root, "docs", "ADMIN_SETUP.md"), "utf8");
  const block = /<!-- bootstrap-sql:start -->\s*```sql\n([\s\S]*?)```/.exec(guide)?.[1];
  check(block, "the setup guide has the bootstrap SQL");
  await sql(block.replace("00000000-0000-0000-0000-000000000000", owner.id));
}

/* ── in the browser ────────────────────────────────────────────── */

async function signInUi(page, who) {
  await page.goto(`${APP}/login?next=%2Fdashboard`);
  await page.getByLabel("Email").fill(who.email);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  const field = page.getByLabel("What should we call you?");
  if (await field.waitFor({ timeout: 10_000 }).then(() => true, () => false)) {
    if (!(await field.inputValue())) await field.fill(who.name);
    await page.getByRole("button", { name: "Continue" }).click();
    await page.getByText("Which attempt are you preparing for?").waitFor();
    await page.getByRole("button", { name: "Continue" }).click();
    await page.getByRole("button", { name: "Start my chronicle" }).click();
  }
  const prompt = page.getByTestId("sleep-prompt");
  if (await prompt.waitFor({ timeout: 4000 }).then(() => true, () => false)) {
    await prompt.getByRole("button", { name: "Skip for today" }).click();
    await prompt.waitFor({ state: "detached" });
  }
  await page.getByRole("button", { name: /^Account:/ }).waitFor({ timeout: 30_000 });
  await plus(page).waitFor();
}

async function newContext(browser, opts = {}) {
  const ctx = await browser.newContext(opts);
  // The first-use walkthroughs stay away: they'd stand over what's tested.
  await ctx.addInitScript(() => {
    try {
      localStorage.setItem("doordie:walkthrough:auto", "off");
    } catch {}
  });
  return ctx;
}

const dock = (page) => page.getByRole("navigation", { name: "Dock" });
const plus = (page) => page.getByTestId("quick-actions-plus");
const home = (page) => dock(page).getByRole("link", { name: "Home", exact: true });
const note = (page) => dock(page).getByRole("link", { name: "Personal note", exact: true });
/** CSS animations running in one of the dock's links (Home, Personal note) now. */
const runningOn = (link) => link.evaluate((a) => a.getAnimations({ subtree: true }).filter((x) => x.playState === "running").length);
/** How a link's face stands: the doorway's light, the note's tilt. */
const faceOf = (link) =>
  link.evaluate((a) => {
    const door = a.querySelector('[data-dock-part="home-door"]');
    const card = a.querySelector('[data-dock-part="note-card"]');
    return { door: door ? Number(getComputedStyle(door).opacity) : null, tilt: card ? getComputedStyle(card).transform : null };
  });
/** Waits until a link's animations have started, then until they've all ended; how long they ran, in ms. */
async function arrivalOf(link, what) {
  await waitFor(`${what} to start`, async () => (await runningOn(link)) > 0, 3000);
  const t0 = Date.now();
  await waitFor(`${what} to end`, async () => (await runningOn(link)) === 0, 5000);
  return Date.now() - t0;
}
const wheel = (page) => page.getByRole("menu", { name: /^Quick actions/ });
const logEntry = (page) => wheel(page).getByRole("menuitem", { name: "Log entry" });
const helpItem = (page) => wheel(page).getByRole("menuitem", { name: /^Help & feedback/ });
const capture = (page) => page.getByRole("dialog", { name: "Daily Capture", exact: true });
const helpPanel = (page) => page.getByRole("dialog", { name: "Help & feedback" });
const expanded = async (page) => (await plus(page).getAttribute("aria-expanded")) === "true";
/** The count of what's waiting on the button (its words aren't counted). */
const plusCount = async (page) => (await plus(page).innerText()).match(/\d+/)?.[0] ?? "";
const part = (page, name) => plus(page).locator(`[data-dock-part="${name}"]`);
const shown = (locator) => locator.evaluate((el) => Number(getComputedStyle(el).opacity) > 0.5);
/** CSS animations and transitions running in the button now. */
const runningIn = (page) =>
  plus(page).evaluate((b) => b.getAnimations({ subtree: true }).filter((a) => a.playState === "running").length);
const focusedTestId = (page) => page.evaluate(() => document.activeElement?.getAttribute("data-testid") ?? document.activeElement?.tagName);

/** The Crown's size for a screen width (globals.css): its orb, how far it rises, its plate, and the dock with all three controls. */
const crownSize = (w) =>
  w >= 1024 ? { orb: 64, rise: 30, plateW: 94, plateH: 24, gap: 6, overlap: 6, dock: 248, height: 58 } : { orb: 56, rise: 27, plateW: w < 360 ? 80 : 84, plateH: 21, gap: 5, overlap: 5, dock: w < 360 ? 192 : 220, height: 50 };

/** The Crown's parts as drawn, with the pointer moved off it first (it lifts under the pointer). */
async function crownBoxes(page) {
  await page.mouse.move(1, 1);
  await sleep(350);
  return page.evaluate(() => {
    const btn = document.querySelector('[data-testid="quick-actions-plus"]');
    const cap = document.querySelector('nav[aria-label="Dock"] > div:last-child');
    const r = (el) => {
      if (!el) return null;
      const b = el.getBoundingClientRect();
      return { x: b.x, y: b.y, w: b.width, h: b.height, cx: b.x + b.width / 2, cy: b.y + b.height / 2, r: b.right, b: b.bottom };
    };
    const part = (n) => btn?.querySelector(`[data-dock-part="${n}"]`);
    const words = [...(btn?.querySelectorAll('[data-dock-part$="label"]') ?? [])].find((l) => Number(getComputedStyle(l).opacity) > 0.5);
    const check = part("check");
    return {
      capsule: r(cap),
      button: r(btn),
      orb: r(part("orb")),
      plate: r(part("plate")),
      label: r(words),
      words: words?.textContent ?? null,
      check: r(check),
      checkShown: check ? Number(getComputedStyle(check).opacity) > 0.5 : false,
      badge: r(part("badge")),
      home: r(cap.querySelector('a[aria-label="Home"]')),
      note: r(cap.querySelector('a[aria-label="Personal note"]')),
      inside: btn ? btn.querySelectorAll("a, button, input, select, textarea, [tabindex]").length : null,
    };
  });
}
const overlaps = (a, b) => Boolean(a && b) && a.x < b.r && b.x < a.r && a.y < b.b && b.y < a.b;
const near = (a, b, tolerance = 0.6) => Math.abs(a - b) <= tolerance;

/** The Crown drawn as designed at this size: centred, the orb risen out of the capsule, the plate over its lower edge, the words inside the plate. */
function checkCrown(c, w, what) {
  const z = crownSize(w);
  check(c.orb && c.plate, `${what}: no orb or plate`);
  check(near(c.orb.w, z.orb) && near(c.orb.h, z.orb), `${what}: the orb is ${c.orb.w}×${c.orb.h}, not ${z.orb}`);
  check(near(c.capsule.y - c.orb.y, z.rise), `${what}: the orb rises ${c.capsule.y - c.orb.y}px above the capsule, not ${z.rise}`);
  check(near(c.plate.w, z.plateW) && near(c.plate.h, z.plateH), `${what}: the plate is ${c.plate.w}×${c.plate.h}`);
  check(near(c.capsule.b - c.plate.b, z.gap), `${what}: the plate sits ${c.capsule.b - c.plate.b}px off the capsule's bottom edge`);
  check(near(c.orb.b - c.plate.y, z.overlap), `${what}: the plate covers ${c.orb.b - c.plate.y}px of the orb, not ${z.overlap}`);
  check(near(c.orb.cx, c.button.cx) && near(c.plate.cx, c.button.cx), `${what}: the orb or the plate is off the button's centre`);
  check(c.orb.x >= c.button.x && c.orb.r <= c.button.r, `${what}: the orb reaches over a neighbour's ground`);
  check(c.label && c.label.x >= c.plate.x + 6 && c.label.r <= c.plate.r - 6, `${what}: "${c.words}" doesn't fit the plate: ${JSON.stringify({ label: c.label, plate: c.plate })}`);
  check(near(c.label.cx, c.plate.cx, 1) && near(c.label.cy, c.plate.cy, 1.5), `${what}: "${c.words}" isn't centred on the plate`);
  for (const side of [c.home, c.note]) if (side) check(!overlaps(side, c.button) && side.w >= 44 && side.h >= 44, `${what}: a neighbour overlaps the Crown or is too small`);
  check(c.badge === null || !overlaps(c.badge, c.plate), `${what}: the count covers the plate`);
  check(!c.checkShown || (!overlaps(c.check, c.plate) && !overlaps(c.check, c.badge)), `${what}: the check covers the plate or the count`);
  check(c.inside === 0, `${what}: the Crown holds ${c.inside} controls of its own`);
}

/** The wheel as it stands: open and usable, or closed and gone from view. */
const wheelState = (page) =>
  page.evaluate(() => {
    const el = document.querySelector('[role="menu"][data-wheel]');
    if (!el) return { mounted: false, count: 0 };
    const style = getComputedStyle(el);
    return {
      mounted: true,
      count: document.querySelectorAll('[role="menu"][data-wheel]').length,
      state: el.getAttribute("data-state"),
      rest: el.getAttribute("data-rest"),
      visible: style.visibility !== "hidden" && Number(style.opacity) > 0.01,
      inert: el.hasAttribute("inert"),
      opacity: Number(style.opacity),
      transform: style.transform,
    };
  });

async function openWheel(page) {
  await plus(page).click();
  await logEntry(page).waitFor();
  await waitFor("the wheel to settle", async () => {
    const s = await wheelState(page);
    return s.rest === "open" && s.opacity === 1;
  });
}

async function closedAndGone(page, why) {
  await waitFor(`the wheel to close (${why})`, async () => {
    const s = await wheelState(page);
    return !s.mounted || (s.state === "closed" && !s.visible && s.inert);
  });
  check(!(await expanded(page)), `the Plus still says it's open (${why})`);
}

/* ── the scenarios ─────────────────────────────────────────────── */

async function scenarios(browser, { student, waiting, owner }) {
  const desk = await newContext(browser, { viewport: { width: 1440, height: 900 } });
  const page = await desk.newPage();
  await signInUi(page, student);

  await scenario("the dock holds Home, the Crown in the middle, and Personal note, centred, as a black capsule", async () => {
    const controls = dock(page).locator("a, button");
    check((await controls.count()) === 3, `the dock has ${await controls.count()} controls`);
    const names = await controls.evaluateAll((els) => els.map((e) => e.getAttribute("aria-label")));
    check(names[0] === "Home" && names[1].startsWith("Log today") && names[2] === "Personal note", `the dock's controls, in order: ${names.join(" | ")}`);
    check((await note(page).getAttribute("href")) === "/diary", "Personal note doesn't open the Personal Diary");
    check(!(await dock(page).getByTestId("help-feedback-button").count()), "Help & feedback is still in the dock");
    check(!(await page.locator("[data-dock-lens]").count()), "the sliding lens is still there");
    check((await plus(page).getAttribute("aria-label")).startsWith("Log today"), `the button is named "${await plus(page).getAttribute("aria-label")}"`);
    const box = await dock(page).locator("> div").last().boundingBox();
    check(Math.abs(box.width - 248) <= 1 && Math.abs(box.height - 58) <= 1, `desktop dock is ${box.width}×${box.height}`);
    check(Math.abs(box.x + box.width / 2 - 720) <= 1, "the dock isn't centred");
    // The Crown in the middle: the wheel rises from the dock's centre.
    const pb = await plus(page).boundingBox();
    check(Math.abs(pb.x + pb.width / 2 - 720) <= 1, `the Crown isn't in the dock's middle: ${JSON.stringify(pb)}`);
    // One object: the orb risen out of the capsule, the plate over its lower edge, the words on the plate.
    const c = await crownBoxes(page);
    checkCrown(c, 1440, "1440 × 900");
    check(near(c.orb.cx, 720) && c.words === "Log today", `the orb is at ${c.orb.cx}, the plate says "${c.words}"`);
    // The orb is part of the one button, up to its top: pressing above the capsule is pressing the Crown.
    const hit = await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.closest("button")?.getAttribute("data-testid") ?? null, [c.orb.cx, c.orb.y + 5]);
    check(hit === "quick-actions-plus", `the top of the orb belongs to ${hit}`);
    check(await page.evaluate(() => document.documentElement.dataset.quickActionsDock) === "home crown note", "<html> doesn't say which controls the dock has");
    check(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--quick-actions-w").trim()) === "248px", "the dock didn't publish its width");
    for (const link of [dock(page).getByRole("link", { name: "Home", exact: true }), note(page)]) {
      const b = await link.boundingBox();
      check(b.width >= 44 && b.height >= 44, `a dock button is ${b.width}×${b.height}`);
    }
    const bg = await dock(page).locator("> div").last().evaluate((el) => getComputedStyle(el).backgroundColor);
    check(bg === "rgb(5, 5, 5)", `the dock is ${bg}, not black`);
    check((await plus(page).getAttribute("aria-haspopup")) === "menu" && !(await expanded(page)), "the Plus isn't a closed menu button");
  });

  await scenario("Log today opens the wheel above the dock with focus on Log entry, says Close, and closes it again", async () => {
    await openWheel(page);
    check(await expanded(page), "aria-expanded isn't true");
    check((await plus(page).getAttribute("aria-label")) === "Close quick actions", `open, it's named "${await plus(page).getAttribute("aria-label")}"`);
    check((await shown(part(page, "close-label"))) && !(await shown(part(page, "label"))), "open, it doesn't say Close");
    check(await shown(part(page, "cross")), "open, its centre isn't a ×");
    check((await focusedTestId(page)) === "wheel-log-entry", `focus is on ${await focusedTestId(page)}`);
    const w = await wheel(page).boundingBox();
    const d = await dock(page).locator("> div").last().boundingBox();
    check(Math.abs(w.width - 290) <= 1 && Math.abs(w.height - 290) <= 1, `the wheel is ${w.width}×${w.height}`);
    check(w.y + w.height <= d.y && Math.abs(w.x + w.width / 2 - 720) <= 1, `the wheel isn't centred above the dock: ${JSON.stringify({ w, d })}`);
    const orbOpen = await part(page, "orb").boundingBox();
    check(w.y + w.height <= orbOpen.y - 8, `the wheel doesn't clear the orb: ${JSON.stringify({ w, orbOpen })}`);
    await plus(page).click();
    await closedAndGone(page, "the Plus again");
    // It fell back into the orb's centre, not the middle of the button (which holds the plate too),
    // where the orb rests, with nothing under the pointer to lift it.
    await page.mouse.move(1, 1);
    await sleep(350);
    const fell = await page.evaluate(() => {
      const wheel = document.querySelector('[role="menu"][data-wheel]').getBoundingClientRect();
      const orb = document.querySelector('[data-dock-part="orb"]').getBoundingClientRect();
      const btn = document.querySelector('[data-testid="quick-actions-plus"]').getBoundingClientRect();
      return { dx: wheel.x + wheel.width / 2 - (orb.x + orb.width / 2), dy: wheel.y + wheel.height / 2 - (orb.y + orb.height / 2), toButton: wheel.y + wheel.height / 2 - (btn.y + btn.height / 2) };
    });
    check(Math.abs(fell.dx) <= 1.5 && Math.abs(fell.dy) <= 1.5, `the wheel came to rest off the orb's centre: ${JSON.stringify(fell)}`);
    check(Math.abs(fell.toButton) >= 15, `the wheel came to rest at the button's centre: ${JSON.stringify(fell)}`);
    check((await focusedTestId(page)) === "quick-actions-plus", "focus didn't stay on the Plus");
    await waitFor("the words back to Log today", async () => (await shown(part(page, "label"))) && !(await shown(part(page, "close-label"))));
    check((await plus(page).getAttribute("aria-label")).startsWith("Log today"), "closed, it isn't Log today again");
  });

  await scenario("rapid presses leave one wheel, in the state of the last press, and nothing stuck over the page", async () => {
    for (let i = 0; i < 7; i++) await plus(page).click({ delay: 0 });
    await waitFor("one open wheel", async () => {
      const s = await wheelState(page);
      return s.count === 1 && s.state === "open" && s.opacity === 1 && !s.inert;
    });
    check(await expanded(page), "seven presses should leave it open");
    for (let i = 0; i < 5; i++) await plus(page).click({ delay: 0 });
    await closedAndGone(page, "five more presses");
    check((await wheelState(page)).count === 1, "more than one wheel");
    // The page under it takes a press again: search opens from the top bar.
    await page.getByRole("button", { name: /^Search/ }).first().click();
    const search = page.getByRole("textbox", { name: "Search pages" });
    await search.waitFor();
    // Search takes focus a moment after it opens (command-palette.tsx), and
    // Escape closes it from its field.
    await waitFor("focus in search", () => search.evaluate((el) => el === document.activeElement));
    await page.keyboard.press("Escape");
    await search.waitFor({ state: "detached" });
  });

  // The top is reserved; the left is Echo's, which Phase 05 offers in the interactive demo only
  // (tests/e2e/echo.e2e.mjs), so for this signed-in account it's drawn and empty too.
  await scenario("the reserved top and Echo's left (not offered to a signed-in account) are drawn, not controls: nothing to press, focus or hear; Focus holds the right", async () => {
    await openWheel(page);
    const items = wheel(page).getByRole("menuitem");
    check((await items.count()) === 3, `${await items.count()} menu items`);
    const w = await wheel(page).boundingBox();
    const cx = w.x + w.width / 2;
    const cy = w.y + w.height / 2;
    // The right sector is Focus Mode now: a control, centred on its own quarter.
    const right = await page.evaluate(([px, py]) => document.elementFromPoint(px, py)?.closest("[role=menuitem]")?.getAttribute("aria-label") ?? null, [w.x + w.width * 0.82, cy]);
    check(right === "Focus Mode", `the right sector holds ${right}`);
    for (const [name, x, y] of [["top", cx, w.y + w.height * 0.18], ["left", w.x + w.width * 0.18, cy]]) {
      const hit = await page.evaluate(([px, py]) => {
        const el = document.elementFromPoint(px, py);
        return { button: Boolean(el?.closest("button, a, [role=menuitem]")), inWheel: Boolean(el?.closest('[role="menu"]')) };
      }, [x, y]);
      check(hit.inWheel && !hit.button, `the ${name} sector holds a control: ${JSON.stringify(hit)}`);
      await page.mouse.click(x, y);
      check((await wheelState(page)).state === "open" && page.url().endsWith("/dashboard"), `pressing the ${name} sector did something`);
    }
    // The keys go round the actions only.
    await logEntry(page).focus();
    const seen = new Set();
    for (const key of ["ArrowUp", "ArrowRight", "ArrowDown", "ArrowLeft", "ArrowDown", "Home", "End"]) {
      await page.keyboard.press(key);
      seen.add(await focusedTestId(page));
    }
    check([...seen].every((id) => id === "wheel-log-entry" || id === "help-feedback-button" || id === "wheel-focus"), `focus reached ${[...seen]}`);
    check(seen.has("wheel-focus"), "the keys never reached Focus");
    await plus(page).click();
    await closedAndGone(page, "the Plus");
  });

  await scenario("the keyboard: Enter opens it, Down reaches Help, Up returns, Tab closes and moves on", async () => {
    await plus(page).focus();
    await page.keyboard.press("Enter");
    await logEntry(page).waitFor();
    await waitFor("focus on Log entry", async () => (await focusedTestId(page)) === "wheel-log-entry");
    await page.keyboard.press("ArrowDown");
    check((await focusedTestId(page)) === "help-feedback-button", "Down didn't reach Help");
    await page.keyboard.press("ArrowUp");
    check((await focusedTestId(page)) === "wheel-log-entry", "Up didn't return to Log entry");
    // The ring eases in; once it has, it's a solid white circle round the centre.
    check(await logEntry(page).evaluate((el) => el.matches(":focus-visible")), "Log entry isn't focus-visible from the keyboard");
    await waitFor("a visible focus ring on Log entry", () =>
      logEntry(page).evaluate((el) => getComputedStyle(el).boxShadow.includes("rgb(255, 255, 255) 0px 0px 0px 4px")), 3000);
    await page.keyboard.press("Tab");
    await closedAndGone(page, "Tab");
    check((await focusedTestId(page)) !== "wheel-log-entry", "Tab left focus in the closed wheel");
    await plus(page).focus();
    await page.keyboard.press("Space");
    await logEntry(page).waitFor();
    await page.keyboard.press("Escape");
    await closedAndGone(page, "Escape");
    check((await focusedTestId(page)) === "quick-actions-plus", "Escape didn't return focus to the Plus");
  });

  await scenario("a tap outside closes it without pressing what's underneath", async () => {
    await openWheel(page);
    const search = await page.getByRole("button", { name: /^Search/ }).first().boundingBox();
    await page.mouse.click(search.x + search.width / 2, search.y + search.height / 2);
    await closedAndGone(page, "a tap outside");
    check(!(await page.getByRole("textbox", { name: "Search pages" }).count()), "the tap outside also opened search");
  });

  await scenario("Home and another page close it; Home still goes home", async () => {
    // Within the app, so the dock stays the same one throughout.
    await page.evaluate(() => (window.__sameDocument = true));
    await page.getByRole("link", { name: "Daily Journal", exact: true }).first().click();
    await page.getByRole("heading", { name: "Daily Journal", exact: true }).waitFor();
    await openWheel(page);
    await dock(page).getByRole("link", { name: "Home", exact: true }).click();
    await page.waitForURL(`${APP}/dashboard`);
    await closedAndGone(page, "Home");
    check((await dock(page).getByRole("link", { name: "Home", exact: true }).getAttribute("aria-current")) === "page", "Home isn't marked current");
    // Back to the journal while it's open: the page changes under it.
    await openWheel(page);
    await page.goBack();
    await page.waitForURL(`${APP}/journal`);
    await closedAndGone(page, "Back to another page");
    check(await page.evaluate(() => window.__sameDocument === true), "the page reloaded instead of moving within the app");
    await page.goto(`${APP}/dashboard`);
  });

  await scenario("Personal note opens the Personal Diary, closes the wheel on the way, and is marked as the page showing", async () => {
    await page.evaluate(() => (window.__sameDocument = true));
    await openWheel(page);
    await note(page).click();
    await page.waitForURL(`${APP}/diary`);
    await closedAndGone(page, "Personal note");
    await page.getByRole("heading", { name: "Personal Diary", exact: true }).waitFor();
    check((await note(page).getAttribute("aria-current")) === "page", "Personal note isn't marked current");
    check(!(await home(page).getAttribute("aria-current")), "Home is still marked current");
    check(await page.evaluate(() => window.__sameDocument === true), "the page reloaded instead of moving within the app");
    await page.goto(`${APP}/dashboard`);
  });

  await scenario("Home and Personal note play their arrival as their page opens, are still within two seconds, and stay lit and straight", async () => {
    await page.evaluate(() => (window.__sameDocument = true));
    await page.getByRole("link", { name: "Daily Journal", exact: true }).first().click();
    await page.getByRole("heading", { name: "Daily Journal", exact: true }).waitFor();
    await sleep(600);
    check((await runningOn(home(page))) === 0 && (await runningOn(note(page))) === 0, "Home or Personal note moves on a page of neither");
    check((await faceOf(home(page))).door === 0, "the doorway is lit away from Home");
    const askew = (await faceOf(note(page))).tilt;
    check(askew !== "none" && askew !== "matrix(1, 0, 0, 1, 0, 0)", `the note hangs straight away from the diary: ${askew}`);
    // Home: settles, the doorway lights, smoke rises; then nothing moves, the light stays on.
    await home(page).click();
    await page.waitForURL(`${APP}/dashboard`);
    const homeMs = await arrivalOf(home(page), "Home's arrival");
    check(homeMs <= 2000, `Home moved for ${homeMs} ms`);
    check((await faceOf(home(page))).door > 0.5, "the doorway isn't lit at Home");
    // Personal note: swings and settles straight, its lines write themselves in.
    await note(page).click();
    await page.waitForURL(`${APP}/diary`);
    const noteMs = await arrivalOf(note(page), "Personal note's arrival");
    check(noteMs <= 2000, `Personal note moved for ${noteMs} ms`);
    const straight = (await faceOf(note(page))).tilt;
    check(straight === "none" || straight === "matrix(1, 0, 0, 1, 0, 0)", `the note isn't straight on the diary: ${straight}`);
    await sleep(1500);
    check((await runningOn(note(page))) === 0 && (await runningOn(home(page))) === 0, "they started again by themselves");
    check(await page.evaluate(() => window.__sameDocument === true), "the page reloaded instead of moving within the app");
    await page.goto(`${APP}/dashboard`);
  });

  await scenario("Log entry opens the existing Daily Capture, unblocked, and focus comes back to the Plus", async () => {
    await page.goto(`${APP}/subjects`);
    await page.getByRole("heading", { level: 1 }).first().waitFor();
    const address = page.url();
    await openWheel(page);
    await logEntry(page).click();
    await capture(page).waitFor();
    await closedAndGone(page, "Log entry");
    check(page.url() === address, "opening Daily Capture changed the page");
    await waitFor("focus in Daily Capture", () => capture(page).evaluate((el) => el.contains(document.activeElement)));
    // It's the real form: its tabs, its save, its own walkthrough.
    for (const tab of [/^Study/, /^Life/, /^Goals/, /^Habits/]) check(await capture(page).getByRole("tab", { name: tab }).count(), `Daily Capture has no ${tab} tab`);
    check(await capture(page).getByRole("button", { name: "Save All Changes", exact: true }).count(), "no Save All Changes");
    check(await capture(page).getByRole("button", { name: /^How to fill this form/ }).count(), "no How to fill button in Daily Capture");
    await capture(page).getByRole("button", { name: "Close", exact: true }).first().click();
    await capture(page).waitFor({ state: "detached" });
    check((await focusedTestId(page)) === "quick-actions-plus", "closing Daily Capture didn't return focus to the Plus");
  });

  await scenario("Alt+N still opens Daily Capture directly, and closes the wheel if it's open", async () => {
    await page.keyboard.press("Alt+n");
    await capture(page).waitFor();
    check(!(await wheelState(page)).visible, "Alt+N opened the wheel");
    await capture(page).getByRole("button", { name: "Close", exact: true }).first().click();
    await capture(page).waitFor({ state: "detached" });
    await openWheel(page);
    await page.keyboard.press("Alt+n");
    await capture(page).waitFor();
    await closedAndGone(page, "Alt+N");
    check((await capture(page).count()) === 1, "two Daily Captures");
    await capture(page).getByRole("button", { name: "Close", exact: true }).first().click();
    await capture(page).waitFor({ state: "detached" });
    check((await focusedTestId(page)) === "quick-actions-plus", "focus didn't come back to the Plus after Alt+N from the wheel");
  });

  await scenario("search (Ctrl+K) opens over it and closes it", async () => {
    await openWheel(page);
    await page.keyboard.press("Control+k");
    const search = page.getByRole("textbox", { name: "Search pages" });
    await search.waitFor();
    await closedAndGone(page, "Ctrl+K");
    await page.keyboard.press("Escape");
    await search.waitFor({ state: "detached" });
  });

  await scenario("Help opens the existing Help & feedback panel from the bottom sector", async () => {
    await openWheel(page);
    const item = helpItem(page);
    const box = await item.boundingBox();
    const w = await wheel(page).boundingBox();
    // Its button is the box round the bottom quarter of the ring, below the centre.
    check(box && Math.abs(box.width - w.width * 0.7071) <= 2 && Math.abs(box.y + box.height - (w.y + w.height)) <= 2 && box.y > w.y + w.height / 2,
      `the sector's button isn't its quarter of the ring: ${JSON.stringify({ box, w })}`);
    // Pressed in its own quarter: below the centre.
    await page.mouse.click(w.x + w.width / 2, w.y + w.height * 0.84);
    await helpPanel(page).waitFor();
    await closedAndGone(page, "Help");
    check(await helpPanel(page).getByRole("button", { name: "Send to the team" }).count(), "it isn't the feedback form");
    await helpPanel(page).getByRole("button", { name: "Close", exact: true }).click();
    await helpPanel(page).waitFor({ state: "detached" });
    check((await focusedTestId(page)) === "quick-actions-plus", "closing Help didn't return focus to the Plus");
  });

  await scenario("reduced motion: a short fade, with no size, turn or travel", async () => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await plus(page).click();
    const frames = await page.evaluate(
      () =>
        new Promise((resolve) => {
          const out = [];
          const started = performance.now();
          const tick = () => {
            const el = document.querySelector('[role="menu"][data-wheel]');
            if (el) out.push({ t: performance.now() - started, transform: getComputedStyle(el).transform, opacity: Number(getComputedStyle(el).opacity) });
            if (performance.now() - started < 400) requestAnimationFrame(tick);
            else resolve(out);
          };
          requestAnimationFrame(tick);
        }),
    );
    check(frames.length > 5, "no frames");
    check(frames.every((f) => f.transform === "none" || f.transform === "matrix(1, 0, 0, 1, 0, 0)"), `it moved: ${frames.map((f) => f.transform).join(" ")}`);
    check(frames.at(-1).opacity === 1, "it didn't finish fading in");
    check(frames.filter((f) => f.opacity === 1).length > 0 && frames.find((f) => f.opacity === 1).t < 260, "the fade took too long");
    await plus(page).click();
    await closedAndGone(page, "the Plus, reduced motion");
    await page.emulateMedia({ reducedMotion: "no-preference" });
    // With motion, it rises: smaller to start with than it ends.
    await plus(page).click();
    const first = await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => r(getComputedStyle(document.querySelector('[role="menu"][data-wheel]')).transform))));
    check(first !== "none" && first !== "matrix(1, 0, 0, 1, 0, 0)", `with motion it didn't scale: ${first}`);
    await plus(page).click();
    await closedAndGone(page, "the Plus");
  });
  await desk.close();

  await scenario("what's waiting shows on the Plus while it's closed and moves to Help as it opens", async () => {
    const sent = await api(waiting.token, "POST", "/api/feedback", {
      category: "general",
      message: `DOCK-${RUN}: where did the Help button go?`,
      includeDetails: false,
      context: {},
      screenshot: null,
    });
    await api(owner.token, "PUT", `/api/admin/feedback/${sent.id}/response`, { response: `It's in the Plus now (${RUN}).` });
    const ctx = await newContext(browser, { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
    const p = await ctx.newPage();
    await signInUi(p, waiting);
    const named = p.getByRole("button", { name: /^Log today, nothing logged yet\. Help & feedback: the team answered a message$/ });
    await named.waitFor({ timeout: 20_000 });
    check((await plusCount(p)) === "1", `the Plus shows "${await plus(p).innerText()}"`);
    const counted = await crownBoxes(p);
    checkCrown(counted, 390, "a count waiting");
    check(counted.badge && counted.badge.b <= counted.orb.cy && counted.badge.r > counted.orb.cx, `the count isn't at the orb's upper right: ${JSON.stringify(counted.badge)}`);
    await openWheel(p);
    check((await plusCount(p)) === "", "the Plus kept the count with the wheel open");
    check((await helpItem(p).innerText()).includes("1"), "Help doesn't show the count");
    check((await helpItem(p).getAttribute("aria-label")) === "Help & feedback: the team answered a message", "Help's name doesn't say so");
    await helpItem(p).tap();
    await helpPanel(p).getByText(`It's in the Plus now (${RUN}).`).waitFor();
    await waitFor("the answer marked as read", async () => !(await plusCount(p)));
    await helpPanel(p).getByRole("button", { name: "Close", exact: true }).tap();
    await helpPanel(p).waitFor({ state: "detached" });
    check((await plus(p).getAttribute("aria-label")) === "Log today, nothing logged yet", "the Plus still says something's waiting");
    await openWheel(p);
    check(!(await helpItem(p).innerText()).match(/\d/), "Help still shows a count");
    await ctx.close();
  });

  await scenario("on every screen, the wheel fits above the dock, centred, with nothing running off the side", async () => {
    const ctx = await newContext(browser, { viewport: { width: 390, height: 844 } });
    const p = await ctx.newPage();
    await signInUi(p, student);
    for (const [w, h, size] of [[320, 640, 250], [375, 812, 250], [390, 844, 250], [430, 932, 250], [768, 1024, 250], [1024, 768, 290], [1440, 900, 290], [1920, 1080, 290], [844, 390, 0], [568, 320, 0]]) {
      await p.setViewportSize({ width: w, height: h });
      await sleep(250);
      checkCrown(await crownBoxes(p), w, `${w}×${h}`);
      await openWheel(p);
      const wb = await wheel(p).boundingBox();
      const db = await dock(p).locator("> div").last().boundingBox();
      check(wb.x >= 0 && wb.x + wb.width <= w && wb.y >= 0, `${w}×${h}: the wheel runs off the screen: ${JSON.stringify(wb)}`);
      check(wb.y + wb.height <= db.y, `${w}×${h}: the wheel overlaps the dock`);
      const orbBox = await part(p, "orb").boundingBox();
      check(orbBox.y >= 0 && wb.y + wb.height <= orbBox.y - 6, `${w}×${h}: the wheel doesn't clear the orb: ${JSON.stringify({ wb, orbBox })}`);
      check(Math.abs(wb.x + wb.width / 2 - w / 2) <= 1, `${w}×${h}: the wheel isn't centred`);
      if (size) check(Math.abs(wb.width - size) <= 1, `${w}×${h}: the wheel is ${wb.width}px, not ${size}`);
      else check(wb.width >= 180, `${w}×${h}: the wheel shrank to ${wb.width}px`);
      check(Math.abs(db.width - crownSize(w).dock) <= 1, `${w}×${h}: the dock is ${db.width}px`);
      check(db.x >= 0 && db.x + db.width <= w, `${w}×${h}: the dock runs off the screen`);
      // Each of its words fits, whole, on the plate, on every screen.
      const words = await plus(p).evaluate((btn) => {
        const plate = btn.querySelector('[data-dock-part="plate"]').getBoundingClientRect();
        return [...btn.querySelectorAll('[data-dock-part$="label"]')].map((el) => {
          const r = el.getBoundingClientRect();
          return { text: el.textContent, cut: el.scrollWidth > el.clientWidth + 1, inside: r.left >= plate.left + 4 && r.right <= plate.right - 4 };
        });
      });
      check(words.length === 3 && words.every((x) => !x.cut && x.inside), `${w}×${h}: a word doesn't fit the plate: ${JSON.stringify(words)}`);
      const overflow = await p.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
      check(!overflow, `${w}×${h}: the page scrolls sideways`);
      // Every action has a comfortable target.
      for (const item of [logEntry(p), helpItem(p)]) {
        const b = await item.boundingBox();
        check(b.width >= 44 && b.height >= 44, `${w}×${h}: a target is ${b.width}×${b.height}`);
      }
      await plus(p).click();
      await closedAndGone(p, `${w}×${h}`);
    }
    await ctx.close();
  });

  await scenario("Log today invites on arriving at a page while today is empty, and is still again within five seconds", async () => {
    const ctx = await newContext(browser, { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
    const p = await ctx.newPage();
    await signInUi(p, student);
    for (const [w, h, path] of [[390, 844, "/goals"], [1440, 900, "/revision"]]) {
      await p.setViewportSize({ width: w, height: h });
      await p.goto(`${APP}${path}`);
      await p.locator("main h1").first().waitFor();
      check((await plus(p).getAttribute("data-today")) === "waiting", `${w}px: today isn't waiting`);
      check((await plus(p).getAttribute("aria-label")) === "Log today, nothing logged yet", `${w}px: it's named "${await plus(p).getAttribute("aria-label")}"`);
      check(await shown(part(p, "label")), `${w}px: "Log today" isn't showing`);
      // The comet, the pen and the ripple play by themselves...
      await waitFor(`${w}px: the invitation`, async () => (await runningIn(p)) >= 5, 3000);
      const started = Date.now();
      // ...and stop inside five seconds (WCAG 2.2.2), leaving a dot parked on the ring.
      await waitFor(`${w}px: the invitation to end`, async () => (await runningIn(p)) === 0, 5500);
      check(Date.now() - started <= 5000, `${w}px: it moved for ${Date.now() - started} ms`);
      check(await shown(part(p, "dot")), `${w}px: no dot on the ring once it's still`);
      check(!(await shown(part(p, "check"))), `${w}px: a check before anything was logged`);
      await sleep(1500);
      check((await runningIn(p)) === 0, `${w}px: it started again by itself`);
    }
    // Opening the wheel mid-way stops it, and closing doesn't play it again.
    await p.goto(`${APP}/subjects`);
    await p.locator("main h1").first().waitFor();
    await waitFor("the invitation", async () => (await runningIn(p)) >= 5, 3000);
    await openWheel(p);
    await plus(p).click();
    await closedAndGone(p, "mid-invitation");
    await sleep(600);
    check((await runningIn(p)) === 0, "closing the wheel played the invitation again");
    await ctx.close();
  });

  await scenario("with reduced motion, Log today is drawn still: no sweep, no ripple, the dot already parked", async () => {
    const ctx = await newContext(browser, { viewport: { width: 390, height: 844 }, reducedMotion: "reduce" });
    const p = await ctx.newPage();
    await signInUi(p, student);
    await p.goto(`${APP}/goals`);
    await p.locator("main h1").first().waitFor();
    for (let i = 0; i < 8; i++) {
      check((await runningIn(p)) === 0, `something moves with reduced motion (${i * 200} ms)`);
      await sleep(200);
    }
    check(await shown(part(p, "dot")), "no dot on the ring");
    check((await plus(p).getAttribute("aria-label")) === "Log today, nothing logged yet", "its name");
    // Home and Personal note arrive still too, and still show where you are.
    for (const [path, link, what] of [["/dashboard", home(p), "Home"], ["/diary", note(p), "Personal note"]]) {
      await p.goto(`${APP}${path}`);
      await p.locator("main h1").first().waitFor();
      for (let i = 0; i < 6; i++) {
        check((await runningOn(link)) === 0, `${what} moves with reduced motion (${i * 200} ms)`);
        await sleep(200);
      }
      check((await link.getAttribute("aria-current")) === "page", `${what} isn't marked current`);
    }
    check((await faceOf(home(p))).door === 0, "the doorway stays lit away from Home");
    const tilt = (await faceOf(note(p))).tilt;
    check(tilt === "none" || tilt === "matrix(1, 0, 0, 1, 0, 0)", `the note isn't straight on the diary: ${tilt}`);
    await ctx.close();
  });

  await scenario("saving today's entry closes the ring once the form has gone, says so, and then nothing moves", async () => {
    const ctx = await newContext(browser, { viewport: { width: 1440, height: 900 } });
    const p = await ctx.newPage();
    await signInUi(p, student);
    await p.goto(`${APP}/subjects`);
    await p.locator("main h1").first().waitFor();
    await openWheel(p);
    await logEntry(p).click();
    await capture(p).waitFor();
    await capture(p).getByRole("button", { name: /Add a subject/ }).click();
    await capture(p).getByLabel("Subject 1", { exact: true }).selectOption({ label: "Polity & Governance" });
    await capture(p).getByLabel("Hours for subject 1", { exact: true }).fill("2");
    // Every frame from the save on: is the form there, is the ring closing, and what do the check, the plate and its words show?
    const watching = p.evaluate(() => new Promise((resolve) => {
      const frames = [];
      const t0 = performance.now();
      const btn = document.querySelector('[data-testid="quick-actions-plus"]');
      const op = (name) => Number(getComputedStyle(btn.querySelector(`[data-dock-part="${name}"]`)).opacity);
      const tick = () => {
        const dialog = document.querySelector('[role="dialog"]');
        frames.push({
          t: Math.round(performance.now() - t0),
          form: Boolean(dialog) && Number(getComputedStyle(dialog).opacity) > 0.5,
          closing: Boolean(btn.querySelector("[data-closing]")),
          check: op("check"),
          sheen: op("sheen"),
          logged: op("logged-label"),
          today: op("label"),
        });
        if (performance.now() - t0 < 3500) requestAnimationFrame(tick);
        else resolve(frames);
      };
      tick();
    }));
    await capture(p).getByRole("button", { name: "Save All Changes", exact: true }).click();
    const frames = await watching;
    check(frames.some((f) => f.closing), "the ring didn't close when today was logged");
    check(!frames.some((f) => f.form && f.closing), "the ring closed behind the form");
    // In order, once the form has gone: the check settles, the reflection crosses the plate, and the words become Logged.
    const during = frames.filter((f) => f.closing);
    const at = (test) => during.find(test)?.t ?? Infinity;
    const checkAt = at((f) => f.check > 0.5);
    const sheenAt = at((f) => f.sheen > 0.5);
    const loggedAt = at((f) => f.logged > 0.5 && f.today < 0.5);
    check(during[0].today > 0.5 && during[0].logged < 0.5, `the plate didn't still say Log today as the ring began to close: ${JSON.stringify(during[0])}`);
    check(checkAt < sheenAt && sheenAt < loggedAt && loggedAt < Infinity, `out of order: check ${checkAt}, reflection ${sheenAt}, Logged ${loggedAt} ms`);
    check(loggedAt - during[0].t <= 1600, `the words changed ${loggedAt - during[0].t} ms after the ring began to close`);
    await waitFor("today logged", async () => (await plus(p).getAttribute("data-today")) === "done");
    await waitFor("the closing to end", async () => (await runningIn(p)) === 0, 3000);
    check(await shown(part(p, "check")), "no check once today is logged");
    check(!(await shown(part(p, "dot"))), "the dot is still parked once today is logged");
    check((await shown(part(p, "logged-label"))) && !(await shown(part(p, "label"))), "the plate doesn't say Logged");
    check((await plus(p).getAttribute("aria-label")) === "Logged, today's entry is saved. Open quick actions", `it's named "${await plus(p).getAttribute("aria-label")}"`);
    checkCrown(await crownBoxes(p), 1440, "logged");
    // Logged, it still opens the wheel, which says Close, and closing it says Logged again.
    await openWheel(p);
    check((await shown(part(p, "close-label"))) && !(await shown(part(p, "logged-label"))), "open, the plate doesn't say Close");
    await plus(p).click();
    await closedAndGone(p, "the Crown, logged");
    await waitFor("Logged again", async () => (await shown(part(p, "logged-label"))) && !(await shown(part(p, "close-label"))));
    check((await runningIn(p)) === 0 || (await waitFor("still", async () => (await runningIn(p)) === 0, 1500)), "closing replayed the ring");
    // Logged, with an answer waiting too: the check, the count and the plate each keep their own place.
    const sent = await api(student.token, "POST", "/api/feedback", { category: "general", message: `DOCK-${RUN}: logged and waiting`, includeDetails: false, context: {}, screenshot: null });
    await api(owner.token, "PUT", `/api/admin/feedback/${sent.id}/response`, { response: `Logged and answered (${RUN}).` });
    await p.getByRole("button", { name: /^Logged, today's entry is saved\. Open quick actions\. Help & feedback: the team answered a message$/ }).waitFor({ timeout: 20_000 });
    const both = await crownBoxes(p);
    check(both.checkShown && both.badge, "the check or the count isn't showing");
    checkCrown(both, 1440, "logged, with a count");
    // Another page, today done: no invitation, and the ring doesn't close again.
    await p.goto(`${APP}/goals`);
    await p.locator("main h1").first().waitFor();
    for (let i = 0; i < 6; i++) {
      check((await runningIn(p)) === 0, `something moves with today logged (${i * 300} ms)`);
      await sleep(300);
    }
    check(await shown(part(p, "check")), "the check went on another page");
    await ctx.close();
  });

  await scenario("loading a day that's already logged shows Logged at once, with no celebration, and nothing moves", async () => {
    const ctx = await newContext(browser, { viewport: { width: 390, height: 844 } });
    const p = await ctx.newPage();
    await signInUi(p, student);
    // From the very first frame of a fresh load: what the Crown says, and whether the ring ever closes.
    await p.addInitScript(() => {
      window.__crownFrames = [];
      const t0 = performance.now();
      const tick = () => {
        const btn = document.querySelector('[data-testid="quick-actions-plus"]');
        if (btn) {
          const shownWords = [...btn.querySelectorAll('[data-dock-part$="label"]')].filter((l) => Number(getComputedStyle(l).opacity) > 0.5).map((l) => l.textContent);
          window.__crownFrames.push({
            t: Math.round(performance.now() - t0),
            today: btn.getAttribute("data-today"),
            closing: Boolean(btn.querySelector("[data-closing]")),
            invite: Boolean(btn.querySelector("[data-invite]")),
            words: shownWords.join("|"),
            moving: btn.getAnimations({ subtree: true }).filter((a) => a.playState === "running" && a.animationName).length,
          });
        }
        if (performance.now() - t0 < 6000) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
    for (const path of ["/goals", "/subjects"]) {
      await p.goto(`${APP}${path}`);
      await p.locator("main h1").first().waitFor();
      await sleep(2500);
      const frames = await p.evaluate(() => window.__crownFrames);
      check(frames.length > 10, `${path}: the Crown was never drawn`);
      check(!frames.some((f) => f.closing), `${path}: the ring closed on loading a logged day`);
      check(!frames.some((f) => f.invite), `${path}: the invitation played on loading a logged day`);
      // Nothing plays while the account is still loading: the neutral state is still.
      check(frames.filter((f) => f.today !== "done").every((f) => f.moving === 0), `${path}: something moved before the day was known`);
      check(frames.at(-1).words === "Logged" && frames.at(-1).moving === 0, `${path}: the Crown says "${frames.at(-1).words}" and ${frames.at(-1).moving} things move`);
      console.log(`\n    ${path}: first drawn at ${frames[0].t} ms as ${frames[0].today}, "${frames[0].words}"`);
    }
    await ctx.close();
  });

  await scenario("signing out in another tab closes it: the account changed", async () => {
    const ctx = await newContext(browser, { viewport: { width: 1440, height: 900 } });
    const a = await ctx.newPage();
    await signInUi(a, student);
    const b = await ctx.newPage();
    await b.goto(`${APP}/dashboard`);
    await b.getByRole("button", { name: /^Account:/ }).waitFor();
    await openWheel(a);
    await b.getByRole("button", { name: /^Account:/ }).click();
    await b.getByRole("button", { name: "Sign out" }).click();
    await b.waitForURL((url) => !url.pathname.startsWith("/dashboard"), { timeout: 20_000 });
    await waitFor("the wheel gone from the other tab", async () => {
      const s = await wheelState(a);
      return !s.mounted || !s.visible;
    }, 20_000);
    await ctx.close();
  });
}

/* ── run ───────────────────────────────────────────────────────── */

async function main() {
  console.log("Starting the mock Supabase…");
  await start("node", ["scripts/mock-supabase.mjs"], "Mock Supabase on");
  if (!process.argv.includes("--no-build")) {
    console.log("Building the app against it (a minute or two)…");
    execFileSync("npx", ["next", "build"], { cwd: root, env, stdio: "ignore" });
  }
  await start(process.execPath, ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", "3100"], "Ready");
  const browser = await chromium.launch();
  try {
    // Focus for signed-in accounts needs its runtime control as well as the build (Admin Center → Platform settings).
    await sql("insert into public.platform_settings (key, value) values ('focus_enabled', 'true'::jsonb) on conflict (key) do update set value = excluded.value");
    const owner = await signUpApi("Dock Owner", `dock-owner-${RUN}@example.com`);
    await makeOwner(owner);
    const student = await signUpApi("Asha Rao", `dock-student-${RUN}@example.com`);
    const waiting = await signUpApi("Vikram Iyer", `dock-waiting-${RUN}@example.com`);
    await scenarios(browser, { student, waiting, owner });
    console.log(`\nAll ${passed} scenarios passed.`);
  } catch (e) {
    console.log("✗");
    console.error(`\n${e.stack ?? e}`);
    process.exitCode = 1;
  } finally {
    await browser.close().catch(() => {});
    stopAll();
  }
}

main().catch((e) => {
  console.error(e);
  stopAll();
  process.exit(1);
});
