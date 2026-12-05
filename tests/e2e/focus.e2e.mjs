#!/usr/bin/env node
/**
 * Project Focus in a real browser, against the local mock Supabase: the
 * dock's right sector, a session run on Playwright's controlled clock
 * (so 25 minutes take a moment), pause and resume, minimize and reopen,
 * a refresh, a page change, the summary and its journal credit confirmed
 * by a fresh read of the (mock) cloud, history, insights, every theme,
 * phones and an account switch.
 *
 *     npx playwright install chromium        # once
 *     npm run test:e2e:focus                 # builds against the mock, then runs
 *     npm run test:e2e:focus -- --no-build   # reuse the last build
 *     npm run test:e2e:focus -- --screenshots   # also refresh docs/focus/evidence
 *     npm run test:e2e:focus -- --preview       # built as a Vercel Preview: Focus for the demo only
 *
 * Every account here is local and thrown away at the end.
 */
import { spawn, execFileSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium, firefox, webkit } from "playwright";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const APP = "http://localhost:3100";
const MOCK = "http://localhost:54321";
const PASSWORD = `Focus-${Date.now()}!`;
const RUN = Date.now().toString(36);
const SHOTS = process.argv.includes("--screenshots");
const EVIDENCE = join(root, "docs/focus/evidence");

const mockEnv = Object.fromEntries(
  execFileSync("node", ["scripts/mock-supabase.mjs", "--print-env"], { cwd: root, encoding: "utf8" })
    .trim()
    .split("\n")
    .map((line) => line.split(/=(.*)/s).slice(0, 2)),
);
// --preview builds as a Vercel Preview is built by default: Focus for the demo (and builds without accounts) only.
const PREVIEW = process.argv.includes("--preview");
const env = { ...process.env, ...mockEnv, NEXT_TELEMETRY_DISABLED: "1", MOCK_APP_URL: APP, NEXT_PUBLIC_FOCUS_MODE: PREVIEW ? "demo" : "on" };
const ANON = mockEnv.NEXT_PUBLIC_SUPABASE_ANON_KEY;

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

/** As the owner does in the Admin Center: Focus Mode on (supabase/migrations/20261227120000_echo_focus_release.sql). */
async function enableFocusControl() {
  const res = await fetch(`${MOCK}/__mock/sql`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ sql: "insert into public.platform_settings (key, value) values ('focus_enabled', 'true'::jsonb) on conflict (key) do update set value = excluded.value" }),
  });
  check(res.ok, `couldn't switch Focus on: ${await res.text()}`);
}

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

/**
 * The page's wall clock, moved on by the test: `Date` reads the real time
 * plus an offset kept in the tab's sessionStorage (so a reload keeps it),
 * while timers, animation frames and performance.now() keep real time. A
 * jump is exactly what a sleeping laptop or a frozen tab looks like to the
 * app: the wall clock moves on and no timer fired in between.
 */
async function newContext(browser, opts = {}) {
  const ctx = await browser.newContext(opts);
  await ctx.addInitScript(() => {
    try {
      localStorage.setItem("doordie:walkthrough:auto", "off");
    } catch {}
    const KEY = "__e2eClockOffset";
    const RealDate = Date;
    const real = RealDate.now.bind(RealDate);
    const offset = () => Number(sessionStorage.getItem(KEY) || 0);
    function E2EDate(...args) {
      if (!new.target) return new RealDate(real() + offset()).toString();
      return args.length ? new RealDate(...args) : new RealDate(real() + offset());
    }
    E2EDate.prototype = RealDate.prototype;
    E2EDate.now = () => real() + offset();
    E2EDate.parse = RealDate.parse;
    E2EDate.UTC = RealDate.UTC;
    window.Date = E2EDate;
    window.__e2eAdvance = (ms) => sessionStorage.setItem(KEY, String(offset() + ms));
  });
  return ctx;
}

/** Moves the page's wall clock on by `minutes`, as if the device slept, then waits for a tick to see it. */
async function advance(page, minutes) {
  await page.evaluate((ms) => window.__e2eAdvance(ms), minutes * 60_000);
  await sleep(1300);
}

const plus = (page) => page.getByTestId("quick-actions-plus");
const wheel = (page) => page.getByRole("menu", { name: /^Quick actions/ });
const focusItem = (page) => wheel(page).getByRole("menuitem", { name: /^Focus Mode/ });
const workspace = (page) => page.getByRole("dialog", { name: "Focus Mode" });
const pill = (page) => page.getByTestId("focus-minimized");
const digits = (page) => page.getByTestId("focus-digits");
const seconds = (text) => {
  const parts = text.trim().split(":").map(Number);
  return parts.reduce((a, n) => a * 60 + n, 0);
};
const wheelState = (page) =>
  page.evaluate(() => {
    const el = document.querySelector('[role="menu"][data-wheel]');
    if (!el) return { mounted: false };
    const style = getComputedStyle(el);
    return { mounted: true, state: el.getAttribute("data-state"), rest: el.getAttribute("data-rest"), visible: style.visibility !== "hidden" && Number(style.opacity) > 0.01 };
  });
const noSideScroll = (page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);

/** Evidence: the wheel cropped as PNG; whole pages as JPEG (quality 85), like Popup Studio's, to keep the repository light. */
async function shot(page, name, target) {
  if (!SHOTS) return;
  mkdirSync(EVIDENCE, { recursive: true });
  await sleep(350);
  if (target) await target.screenshot({ path: join(EVIDENCE, name) });
  else await page.screenshot({ path: join(EVIDENCE, name.replace(/\.png$/, ".jpg")), type: "jpeg", quality: 85 });
}

async function openWheel(page) {
  await plus(page).click();
  await focusItem(page).waitFor();
  try {
    await waitFor("the wheel to settle", async () => (await wheelState(page)).rest === "open");
  } catch (e) {
    mkdirSync(join(root, ".echo-cache/e2e"), { recursive: true });
    await page.screenshot({ path: join(root, ".echo-cache/e2e/focus-wheel-failure.png") });
    console.log(JSON.stringify(await wheelState(page)), await page.evaluate(() => [performance.now(), Date.now(), document.querySelector('[role="menu"][data-wheel]')?.getAttribute("style")]));
    throw e;
  }
}

async function openFocus(page) {
  await openWheel(page);
  await focusItem(page).click();
  await workspace(page).waitFor();
  await waitFor("the wheel to close", async () => {
    const s = await wheelState(page);
    return !s.mounted || s.state === "closed";
  });
}

async function pickTheme(page, name) {
  await page.goto(`${APP}/settings`);
  await page.getByRole("radiogroup", { name: "Theme" }).getByRole("radio", { name: new RegExp(`^${name}`) }).click();
  await sleep(600);
}

/* ── the scenarios ─────────────────────────────────────────────── */

async function scenarios(browser, { student, other }) {
  const desk = await newContext(browser, { viewport: { width: 1440, height: 900 } });
  const page = await desk.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await signInUi(page, student);

  await scenario("the wheel has Focus in its right sector, named Focus Mode, beside Add entry, My day and Help", async () => {
    await openWheel(page);
    const items = await wheel(page).getByRole("menuitem").evaluateAll((els) => els.map((e) => [e.getAttribute("data-wheel-position"), e.getAttribute("aria-label")]));
    const at = Object.fromEntries(items);
    check(JSON.stringify(Object.keys(at).sort()) === JSON.stringify(["bottom", "center", "right", "top"]), `positions: ${JSON.stringify(items)}`);
    check(at.right === "Focus Mode" && at.center === "Add entry" && at.top === "My day — Daily Journal" && at.bottom.startsWith("Help & feedback"), `the sectors: ${JSON.stringify(at)}`);
    check((await focusItem(page).innerText()).trim() === "Focus", "its label isn't Focus");
    // The whole quarter presses it: points near its corners of the ring, not just the icon.
    const w = await wheel(page).boundingBox();
    for (const [fx, fy] of [[0.86, 0.5], [0.72, 0.36], [0.72, 0.64]]) {
      const hit = await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.closest("[role=menuitem]")?.getAttribute("data-testid"), [w.x + w.width * fx, w.y + w.height * fy]);
      check(hit === "wheel-focus", `(${fx}, ${fy}) on the right sector is ${hit}`);
    }
    await focusItem(page).hover();
    await shot(page, "wheel-focus-hover-desktop.png", wheel(page));
    await page.keyboard.press("Escape");
    await waitFor("the wheel to close on Escape", async () => (await wheelState(page)).state === "closed");
  });

  await scenario("the keyboard reaches Focus with the Right arrow, and Enter opens it with the wheel gone", async () => {
    await plus(page).focus();
    await page.keyboard.press("Enter");
    await waitFor("focus on Add entry", () => page.evaluate(() => document.activeElement?.getAttribute("data-testid") === "wheel-log-entry"));
    await page.keyboard.press("ArrowRight");
    check(await page.evaluate(() => document.activeElement?.getAttribute("data-testid") === "wheel-focus"), "Right didn't reach Focus");
    check(await page.getByTestId("wheel-focus").evaluate((el) => el.matches(":focus-visible")), "Focus isn't focus-visible from the keyboard");
    await shot(page, "wheel-focus-keyboard-desktop.png", wheel(page));
    await page.keyboard.press("Enter");
    await workspace(page).waitFor();
    await waitFor("the wheel closed", async () => (await wheelState(page)).state === "closed");
    check((await page.getByRole("dialog").count()) === 1, "more than one dialog is open");
    await page.getByTestId("focus-setup").waitFor();
    // Choose first: four ways to study, named for what they're for, and Start in reach without scrolling.
    check((await page.getByRole("radiogroup", { name: "Session mode" }).getByRole("radio").count()) === 4, "not four ways to study");
    for (const name of ["Quick focus", "Deep concentration", "Set my own time", "Study freely"]) check((await page.getByTestId("focus-setup").innerText()).includes(name), `${name} isn't offered`);
    const startBox = await page.getByTestId("focus-start").boundingBox();
    check(startBox && startBox.y + startBox.height <= 900, `Start needs scrolling to: ${JSON.stringify(startBox)}`);
    check(!(await page.getByTestId("focus-objective").count()), "the advanced settings are open on the first screen");
    await shot(page, "focus-setup-desktop.png");
    // The lesson plays over it on synthetic data: no session starts, nothing is written.
    await workspace(page).getByRole("button", { name: /^Show me how/ }).click();
    const walk = page.getByRole("dialog", { name: "Focus Mode lesson" });
    await walk.waitFor();
    // Let me try runs a practice session on the Focus engine: still no real session.
    await walk.getByTestId("lumen-try").click();
    await walk.getByTestId("lumen-focus-start").click();
    await sleep(2500);
    await shot(page, "focus-walkthrough-desktop.png");
    await page.keyboard.press("Escape");
    await walk.waitFor({ state: "detached" });
    check(!(await pill(page).count()) && !(await page.getByTestId("focus-live").count()), "the lesson started a real session");
    await page.getByTestId("focus-setup").waitFor();
    // Escape with nothing running closes it, and focus goes back to the dock's button.
    await page.keyboard.press("Escape");
    await workspace(page).waitFor({ state: "detached" });
    await waitFor("focus back on the quick-actions button", () => page.evaluate(() => document.activeElement?.getAttribute("data-testid") === "quick-actions-plus"));
  });

  let subjectName = "";
  await scenario("a 30-minute countdown runs from the clock; ten minutes on, 20:00 is left; a pause counts for nothing", async () => {
    await openFocus(page);
    await page.getByTestId("focus-mode-countdown").click();
    await page.getByRole("button", { name: "30 min", exact: true }).click();
    const select = page.getByTestId("focus-subject");
    await select.selectOption({ index: 1 });
    subjectName = (await select.locator("option:checked").innerText()).trim();
    // The objective is under Customise session.
    await page.getByTestId("focus-customise").click();
    await page.getByTestId("focus-objective").fill("Revise Fundamental Rights");
    await page.getByTestId("focus-start").click();
    await digits(page).waitFor();
    check(seconds(await digits(page).innerText()) >= 29 * 60 + 55, `starts at ${await digits(page).innerText()}`);
    await advance(page, 10);
    await waitFor("about 20:00 left", async () => Math.abs(seconds(await digits(page).innerText()) - 20 * 60) <= 4);
    await shot(page, "focus-running-desktop.png");
    await page.getByTestId("focus-pause").click();
    const paused = seconds(await digits(page).innerText());
    await advance(page, 5);
    check(seconds(await digits(page).innerText()) === paused, "the countdown moved while paused");
    check((await page.getByTestId("focus-focused").innerText()).startsWith("10 min"), `focused: ${await page.getByTestId("focus-focused").innerText()}`);
    await shot(page, "focus-paused-desktop.png");
    await page.getByTestId("focus-resume").click();
    await waitFor("running again", async () => (await page.getByTestId("focus-live").getAttribute("data-state")) === "running");
  });

  await scenario("minimized, the session runs on in a pill beside the dock, across pages, and Focus reopens the same one", async () => {
    await page.getByTestId("focus-minimize").click();
    await workspace(page).waitFor({ state: "detached" });
    await pill(page).waitFor();
    check(await page.evaluate(() => document.activeElement?.getAttribute("data-testid") === "quick-actions-plus"), "focus didn't go back to the dock's button");
    const dockBox = await page.getByRole("navigation", { name: "Dock" }).locator("> div").last().boundingBox();
    const pillBox = await pill(page).boundingBox();
    check(pillBox.x >= dockBox.x + dockBox.width, `the pill overlaps the dock: ${JSON.stringify({ dockBox, pillBox })}`);
    await shot(page, "focus-minimized-desktop.png");
    await page.goto(`${APP}/journal`);
    await pill(page).waitFor();
    await advance(page, 2);
    check((await pill(page).getAttribute("data-state")) === "running", "the session stopped on another page");
    // The wheel's Focus sector shows the session as a dot, and reopens it rather than starting another.
    await openWheel(page);
    check((await page.locator('[data-testid="wheel-focus"] [data-wheel-indicator="on"]').count()) === 1, "no session dot on the Focus sector");
    check((await page.getByTestId("wheel-focus").getAttribute("aria-label")).includes("running"), "the sector's name doesn't say a session is running");
    await shot(page, "wheel-focus-active-desktop.png", wheel(page));
    await focusItem(page).click();
    await page.getByTestId("focus-live").waitFor();
    check((await page.getByTestId("focus-subject-line").innerText()).startsWith(subjectName), "it opened a different session");
  });

  await scenario("a refresh brings the same session back, still measured from the clock", async () => {
    const before = seconds(await digits(page).innerText());
    await page.reload();
    await pill(page).waitFor();
    await pill(page).click();
    await digits(page).waitFor();
    const after = seconds(await digits(page).innerText());
    check(Math.abs(before - after) <= 5, `before ${before}s, after the refresh ${after}s`);
  });

  await scenario("finishing opens the summary; the journal credit shows before and after, and is confirmed by the cloud's copy", async () => {
    await page.getByTestId("focus-finish").click();
    const summary = page.getByTestId("focus-summary");
    await summary.waitFor();
    const focused = await page.getByTestId("focus-summary-focused").innerText();
    check(/^1[0-9] minutes focused$/.test(focused), `focused: ${focused}`);
    check((await summary.innerText()).includes("Another step forward."), "a finished session isn't marked as a step forward");
    check((await summary.innerText()).includes("Add this study time to your Daily Journal?"), "the journal decision isn't asked");
    const days = await page.getByTestId("focus-credit-days").innerText();
    // (The labels are set in small capitals by the stylesheet, which innerText reflects.)
    check(days.includes(subjectName) && /Previous\s*0 min\s*After adding\s*1\d min\s*\+1\d min/i.test(days), `the credit preview: ${days}`);
    // Nothing was added by the timer finishing.
    check((await summary.getAttribute("data-credit")) === "none", "the session was credited before the person said so");
    await shot(page, "focus-summary-desktop.png");
    // The read-back asks for the days the credit touched (chronicle_records), not the whole account.
    const reads = [];
    const onRequest = (r) => reads.push(`${r.method()} ${r.url()}`);
    page.on("request", onRequest);
    await page.getByTestId("focus-credit-confirm").click();
    await waitFor("the credit confirmed in the cloud", async () => (await summary.getAttribute("data-credit")) === "verified", 30_000);
    page.off("request", onRequest);
    check(reads.some((r) => r.includes("/rest/v1/rpc/chronicle_records")), `the credit wasn't read back by its days: ${reads.filter((r) => r.includes("/rest/v1/")).join(", ")}`);
    check(!reads.some((r) => r.startsWith("GET ") && r.includes("/rest/v1/chronicle_state?") && /select=[^&]*data/.test(decodeURIComponent(r))), "the read-back downloaded the whole account");
    check((await page.getByTestId("focus-credit-status").innerText()).includes("verified in the cloud"), "the status doesn't say verified");
    check(!(await page.getByTestId("focus-credit-confirm").count()), "it can still be credited again");
    check(await page.evaluate(() => { const b = document.querySelector('[role="dialog"] [data-modal-scroll]'); return b && b.scrollLeft === 0 && b.scrollWidth <= b.clientWidth + 1; }), "the workspace scrolls sideways");
    await shot(page, "focus-credited-desktop.png");
  });

  await scenario("history lists the session as in the journal; insights count it, apart from journal study", async () => {
    await workspace(page).getByRole("button", { name: "History", exact: true }).click();
    const item = page.getByTestId("focus-history-item").first();
    await item.waitFor();
    check((await item.innerText()).includes("In journal · verified"), `history: ${await item.innerText()}`);
    await shot(page, "focus-history-desktop.png");
    await item.click();
    await page.getByTestId("focus-summary").waitFor();
    check(!(await page.getByTestId("focus-live").count()), "a finished session opened as a timer");
    await workspace(page).getByRole("button", { name: "Insights", exact: true }).click();
    await page.getByTestId("focus-insights").waitFor();
    const text = await page.getByTestId("focus-insights").innerText();
    check(/Journal study this week: 1\d min/.test(text), `insights: ${text.slice(0, 300)}`);
    await shot(page, "focus-insights-desktop.png");
    await page.getByTestId("focus-minimize").click();
    await workspace(page).waitFor({ state: "detached" });
  });

  await scenario("a stopwatch left unseen for 31 minutes stops where it was last seen and asks", async () => {
    await openFocus(page);
    await page.getByTestId("focus-mode-stopwatch").click();
    await page.getByTestId("focus-start").click();
    await digits(page).waitFor();
    await advance(page, 2);
    // Nothing runs for 31 minutes (a sleeping laptop), then the page wakes: the
    // wall clock has jumped without a single timer firing in between.
    await advance(page, 31);
    await page.getByTestId("focus-interrupted").waitFor({ timeout: 10_000 });
    // The recovery says what was measured and what couldn't be, and keeping the time is offered (a stopwatch left unattended).
    const recovery = await page.getByTestId("focus-interrupted").innerText();
    check(/Measured/i.test(recovery) && /Not measured/i.test(recovery), `the recovery doesn't say what was measured: ${recovery}`);
    check((await page.getByTestId("focus-interrupted-keep").count()) === 1, "keeping the unattended time isn't offered");
    check(!(await page.getByTestId("focus-pause").count()) && !(await page.getByTestId("focus-finish").count()), "ordinary controls are offered while interrupted");
    await shot(page, "focus-interrupted-desktop.png");
    await page.getByTestId("focus-interrupted-finish").click();
    await page.getByTestId("focus-summary").waitFor();
    const focused = await page.getByTestId("focus-summary-focused").innerText();
    check(/^[0-3] minutes? focused$/.test(focused), `the unattended time was counted: ${focused}`);
    await page.getByTestId("focus-credit-keep").click();
    await page.getByTestId("focus-minimize").click();
  });

  await scenario("Your day (Daily Capture), Help & feedback, Escape and Alt+N still work beside a session", async () => {
    await openWheel(page);
    await wheel(page).getByRole("menuitem", { name: "Add entry" }).click();
    const capture = page.getByRole("dialog", { name: "Your day", exact: true });
    await capture.waitFor();
    await page.keyboard.press("Escape");
    await capture.waitFor({ state: "detached" });
    await openWheel(page);
    await wheel(page).getByRole("menuitem", { name: /^Help & feedback/ }).click();
    const help = page.getByRole("dialog", { name: "Help & feedback" });
    await help.waitFor();
    await page.keyboard.press("Escape");
    await help.waitFor({ state: "detached" });
    await page.keyboard.press("Alt+n");
    await capture.waitFor();
    await page.keyboard.press("Escape");
    await capture.waitFor({ state: "detached" });
  });

  await scenario("every theme: the workspace, the timer and the wheel's Focus sector", async () => {
    for (const [theme, file] of [["Light", "light"], ["Dark", "dark"], ["Lavender", "lavender"], ["Crimson Liquid Glass", "crimson"]]) {
      await pickTheme(page, theme);
      await openFocus(page);
      await page.getByTestId("focus-mode-pomodoro").click();
      await page.getByTestId("focus-start").click();
      await digits(page).waitFor();
      const colors = await digits(page).evaluate((el) => {
        const c = getComputedStyle(el).color;
        const bg = getComputedStyle(el.closest('[role="dialog"]')).backgroundColor;
        return { c, bg };
      });
      check(colors.c !== colors.bg, `${theme}: the digits are the background's colour`);
      await shot(page, `focus-running-${file}-desktop.png`);
      await page.getByTestId("focus-cancel").click();
      await page.getByRole("button", { name: "Discard session" }).click();
      await page.getByTestId("focus-setup").waitFor();
      await page.getByTestId("focus-minimize").click();
      await workspace(page).waitFor({ state: "detached" });
      await openWheel(page);
      await shot(page, `wheel-focus-${file}-desktop.png`, wheel(page));
      await page.keyboard.press("Escape");
    }
    await pickTheme(page, "Lavender");
  });

  await scenario("another account on this browser sees no session and no history from the first", async () => {
    await page.goto(`${APP}/dashboard`);
    await openFocus(page);
    await page.getByTestId("focus-mode-countdown").click();
    await page.getByTestId("focus-start").click();
    await page.getByTestId("focus-minimize").click();
    await pill(page).waitFor();
    await page.getByRole("button", { name: /^Account:/ }).click();
    await page.getByRole("button", { name: "Sign out" }).click();
    await page.waitForURL((u) => !u.pathname.startsWith("/dashboard"), { timeout: 20_000 });
    await signInUi(page, other);
    check(!(await pill(page).count()), "the first account's session shows for the second");
    await openFocus(page);
    await page.getByTestId("focus-setup").waitFor();
    await workspace(page).getByRole("button", { name: "History", exact: true }).click();
    await page.getByTestId("focus-history").waitFor();
    check(!(await page.getByTestId("focus-history-item").count()), "the second account sees the first's history");
    await page.getByTestId("focus-minimize").click();
  });
  check(errors.length === 0, `page errors: ${errors.join(" | ")}`);
  await desk.close();

  for (const [w, h, name] of [[390, 844, "phone"], [320, 640, "phone-small"], [768, 1024, "tablet"], [844, 390, "phone-landscape"]]) {
    await scenario(`${name} (${w}×${h}): the wheel's Focus, the setup, a running session and the pill all fit`, async () => {
      const ctx = await newContext(browser, { viewport: { width: w, height: h }, isMobile: w < 1024 && name !== "tablet" ? true : undefined, hasTouch: true, deviceScaleFactor: 2 });
      const p = await ctx.newPage();
      await signInUi(p, student);
      await plus(p).tap();
      await focusItem(p).waitFor();
      await waitFor("the wheel settled", async () => (await wheelState(p)).rest === "open");
      await shot(p, `wheel-focus-${name}.png`);
      await focusItem(p).tap();
      await workspace(p).waitFor();
      await p.getByTestId("focus-setup").waitFor();
      check(await noSideScroll(p), "the setup scrolls sideways");
      await shot(p, `focus-setup-${name}.png`);
      await p.getByTestId("focus-mode-pomodoro").tap();
      const startButton = p.getByTestId("focus-start");
      await startButton.scrollIntoViewIfNeeded();
      await startButton.tap();
      await digits(p).waitFor();
      const box = await digits(p).boundingBox();
      check(box && box.x >= 0 && box.x + box.width <= w, `the timer is clipped: ${JSON.stringify(box)}`);
      const finish = p.getByTestId("focus-finish");
      await finish.scrollIntoViewIfNeeded();
      check(await finish.isVisible(), "Finish can't be reached");
      check(await noSideScroll(p), "the running session scrolls sideways");
      await advance(p, 7);
      await shot(p, `focus-running-${name}.png`);
      await p.getByTestId("focus-minimize").tap();
      await pill(p).waitFor();
      const pb = await pill(p).boundingBox();
      const db = await p.getByRole("navigation", { name: "Dock" }).locator("> div").last().boundingBox();
      check(pb.x >= db.x + db.width && pb.x + pb.width <= w, `the pill overlaps the dock or runs off: ${JSON.stringify({ pb, db, w })}`);
      // Nothing inside it spills past its edge or the screen's.
      const spill = await pill(p).evaluate((el) => ({ over: el.scrollWidth > el.clientWidth + 1, right: Math.max(...[...el.querySelectorAll("*")].filter((c) => c.getClientRects().length).map((c) => c.getBoundingClientRect().right)) }));
      check(!spill.over && spill.right <= w + 0.5, `the pill's content spills: ${JSON.stringify(spill)}`);
      check(pb.y + pb.height <= h, "the pill is below the screen");
      await shot(p, `focus-minimized-${name}.png`);
      await pill(p).tap();
      await p.getByTestId("focus-cancel").tap();
      await p.getByRole("button", { name: "Discard session" }).tap();
      await ctx.close();
    });
  }
}

/* ── a preview build: real accounts can't reach Focus, the demo can ─ */

async function previewScenarios(browser, { student }) {
  await scenario("preview build: a signed-in account gets no Focus, so nothing can write to a real student's records", async () => {
    const ctx = await newContext(browser, { viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    await signInUi(page, student);
    await plus(page).click();
    await wheel(page).getByRole("menuitem", { name: "Add entry" }).waitFor();
    check(!(await focusItem(page).count()), "Focus is offered to a cloud account on a preview");
    check((await wheel(page).getByRole("menuitem").count()) === 3, "the wheel isn't Add entry, My day and Help only");
    await shot(page, "preview-cloud-account-wheel.png", wheel(page));
    await ctx.close();
  });

  await scenario("preview build: the demo has Focus, and a credited session lives only in the demo's memory", async () => {
    const ctx = await newContext(browser, { viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    const posts = [];
    page.on("request", (r) => {
      if (r.method() !== "GET" && r.url().startsWith(MOCK)) posts.push(`${r.method()} ${r.url()}`);
    });
    await page.goto(`${APP}/demo`);
    await page.getByRole("button", { name: /Start the demo/ }).first().click();
    await plus(page).waitFor({ timeout: 30_000 });
    await openFocus(page);
    await page.getByTestId("focus-mode-countdown").click();
    await page.getByRole("button", { name: "15 min", exact: true }).click();
    const select = page.getByTestId("focus-subject");
    if (!(await select.inputValue())) await select.selectOption({ index: 1 });
    await page.getByTestId("focus-start").click();
    await digits(page).waitFor();
    await advance(page, 6);
    await shot(page, "preview-demo-running.png");
    await page.getByTestId("focus-finish").click();
    await page.getByTestId("focus-summary").waitFor();
    await page.getByTestId("focus-credit-confirm").click();
    await waitFor("the demo credit", async () => (await page.getByTestId("focus-summary").getAttribute("data-credit")) === "applied");
    check((await page.getByTestId("focus-credit-status").innerText()).includes("demo"), "the demo's credit doesn't say it's the demo's");
    // Nothing in the workspace is scrolled sideways, and its scroll area can't be (truncated text clips on purpose).
    const sideways = await page.evaluate(() => {
      const scrolled = [...document.querySelectorAll('[role="dialog"] *')].filter((el) => el.scrollLeft !== 0).map((el) => el.className.toString().slice(0, 60));
      const body = document.querySelector('[role="dialog"] [data-modal-scroll]');
      return { scrolled, body: body ? body.scrollWidth - body.clientWidth : 0 };
    });
    check(!sideways.scrolled.length && sideways.body <= 1, `the workspace scrolls sideways: ${JSON.stringify(sideways)}`);
    await shot(page, "preview-demo-credited.png");
    const keys = await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("upsc-chronicle-focus") || k.startsWith("upsc-chronicle-store")));
    check(keys.length === 0, `the demo wrote to this browser: ${keys.join(", ")}`);
    check(posts.length === 0, `the demo sent writes: ${posts.join(", ")}`);
    await ctx.close();
  });
}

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
    if (!PREVIEW) await enableFocusControl();
    const student = await signUpApi("Meera Nair", `focus-student-${RUN}@example.com`);
    const other = await signUpApi("Rahul Sen", `focus-other-${RUN}@example.com`);
    if (PREVIEW) await previewScenarios(browser, { student });
    else await scenarios(browser, { student, other });
    // Firefox and WebKit: reported when they can't start here (not installed, or the host lacks their libraries).
    for (const [name, engine] of [["Firefox", firefox], ["WebKit", webkit]]) {
      const other = await engine.launch().catch((e) => ({ error: String(e.message).includes("missing dependencies") ? "the host is missing its system libraries" : "it isn't installed" }));
      if ("error" in other) {
        console.log(`(${name} can't start here: ${other.error}. Not run.)`);
        continue;
      }
      await other.close();
      console.log(`(${name} starts here, but this suite runs its scenarios in Chromium only.)`);
    }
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
