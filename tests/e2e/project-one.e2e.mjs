#!/usr/bin/env node
/**
 * Project ONE and REVEL in a real browser, against the local mock Supabase.
 *
 * Project ONE: the dock's Crown opens Your day (Daily Capture) in one press
 * and says Add entry, Update today or Continue entry; the quick-actions
 * button beside the dock opens the command wheel (Add entry at the centre,
 * My day, Echo, Focus, Help & feedback); Your day asks "What did you do
 * today?", with Echo at its centre, the four categories, Quick log, Review &
 * finish and a true account of what was saved; Echo's saves and the
 * student's own entry are combined, or asked about, never counted twice.
 * REVEL: a newer build waits in the top bar, never interrupts, keeps what
 * can be kept, waits for what can't, reloads once and says so.
 *
 *     npx playwright install chromium                  # once
 *     npm run test:e2e:project-one                     # builds against the mock, then runs
 *     npm run test:e2e:project-one -- --no-build       # reuse the last build
 *     npm run test:e2e:project-one -- --screenshots    # also refresh docs/project-one/evidence
 *     npm run test:e2e:project-one -- --only=K,L,M     # just those scenarios
 *
 * Built with NEXT_PUBLIC_ECHO_MODE=on, so signed-in accounts can have Echo
 * once the Admin Center's controls allow it (set here through the database
 * function the Admin Center calls). The update scenarios change
 * public/sw.js on disk while the server runs, so a newer worker really
 * installs and waits; the file is put back as it was, whatever happens.
 * Every account here is local and thrown away at the end.
 */
import { spawn, execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const APP = "http://localhost:3100";
const MOCK = "http://localhost:54321";
const PASSWORD = `One-${Date.now()}!`;
const RUN = Date.now().toString(36);
const SHOTS = process.argv.includes("--screenshots");
const EVIDENCE = join(root, "docs/project-one/evidence");
const SW = join(root, "public/sw.js");
const SW_ORIGINAL = readFileSync(SW, "utf8");

const mockEnv = Object.fromEntries(
  execFileSync("node", ["scripts/mock-supabase.mjs", "--print-env"], { cwd: root, encoding: "utf8" })
    .trim()
    .split("\n")
    .map((line) => line.split(/=(.*)/s).slice(0, 2)),
);
const env = { ...process.env, ...mockEnv, NEXT_TELEMETRY_DISABLED: "1", MOCK_APP_URL: APP, NEXT_PUBLIC_ECHO_MODE: "on" };
const ANON = mockEnv.NEXT_PUBLIC_SUPABASE_ANON_KEY;

/* ── the service worker on disk ────────────────────────────────── */

let swVersion = 0;
/** Serves a newer public/sw.js: the same worker, or (`stuck`) one that never takes over when asked. */
function newerWorker({ stuck = false } = {}) {
  swVersion += 1;
  let body = `${SW_ORIGINAL}\n// project-one e2e: version ${RUN}.${swVersion}\n`;
  if (stuck) body = body.replace("self.skipWaiting();", "/* project-one e2e: this version never takes over */");
  writeFileSync(SW, body);
}
const restoreWorker = () => {
  try {
    writeFileSync(SW, SW_ORIGINAL);
  } catch {}
};
process.on("exit", restoreWorker);
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => process.exit(1));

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
/** `--only=A,K`: just those scenarios, by their letter (each one makes its own accounts and state). */
const ONLY = (process.argv.find((a) => a.startsWith("--only="))?.slice(7) ?? "").split(",").filter(Boolean);
async function scenario(name, fn) {
  if (ONLY.length && !ONLY.includes(name.split(" ")[0])) return;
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
    await new Promise((r) => setTimeout(r, 150));
  }
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Evidence: crops of the dock as PNG; whole screens as JPEG, to keep the repository light. */
async function shot(page, name, target) {
  if (!SHOTS) return;
  mkdirSync(EVIDENCE, { recursive: true });
  await sleep(400);
  const file = join(EVIDENCE, name);
  const type = name.endsWith(".jpg") ? { type: "jpeg", quality: 82 } : {};
  if (target?.clip) await page.screenshot({ path: file, clip: target.clip, ...type });
  else if (target) await target.screenshot({ path: file, ...type });
  else await page.screenshot({ path: file, ...type });
}
/** The bottom of the screen, where the dock is. */
const dockClip = async (page, height = 150) => {
  const v = page.viewportSize();
  return { clip: { x: 0, y: v.height - height, width: v.width, height } };
};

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
  return res.json().catch(() => null);
}

/** The setup guide's own statement makes the owner a Super Admin. */
async function makeOwner(owner) {
  const guide = readFileSync(join(root, "docs", "ADMIN_SETUP.md"), "utf8");
  const block = /<!-- bootstrap-sql:start -->\s*```sql\n([\s\S]*?)```/.exec(guide)?.[1];
  check(block, "the setup guide has the bootstrap SQL");
  await sql(block.replace("00000000-0000-0000-0000-000000000000", owner.id));
}

async function cloudOf(email) {
  const res = await fetch(`${MOCK}/__mock/snapshot?email=${encodeURIComponent(email)}`);
  return res.json();
}

const isoDay = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const today = () => isoDay(new Date());
const yesterday = () => {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return isoDay(d);
};
const journalOf = (snapshot, date) => (snapshot?.data?.journal ?? []).find((j) => j.date === date) ?? null;
/** A subject's minutes on a day, in a snapshot. */
const minutesOf = (snapshot, subjectId, date = today()) =>
  Math.round((journalOf(snapshot, date)?.blocks ?? []).filter((b) => b.subjectId === subjectId).reduce((a, b) => a + b.hours * 60, 0));
const lifeOf = (snapshot, date = today()) => (snapshot?.data?.lifeLog ?? []).find((l) => l.date === date) ?? null;

/* ── in the browser ────────────────────────────────────────────── */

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
  await crown(page).waitFor();
}

const crown = (page) => page.getByTestId("dock-add-entry");
const quick = (page) => page.getByTestId("quick-actions-plus");
const wheel = (page) => page.getByRole("menu", { name: /^Quick actions/ });
const day = (page) => page.getByRole("dialog", { name: "Your day", exact: true });
const view = (page) => page.getByTestId("your-day").getAttribute("data-view");
const status = (page, id) => page.getByTestId(`day-category-${id}-status`).innerText();
const noSideScroll = (page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
const wheelState = (page) =>
  page.evaluate(() => {
    const el = document.querySelector('[role="menu"][data-wheel]');
    return el ? { mounted: true, state: el.getAttribute("data-state"), rest: el.getAttribute("data-rest") } : { mounted: false };
  });

async function openDay(page) {
  await crown(page).click();
  await day(page).waitFor();
  await page.getByTestId("day-overview").waitFor();
}

async function openWheel(page) {
  await quick(page).click();
  await wheel(page).getByRole("menuitem", { name: "Add entry" }).waitFor();
  await waitFor("the wheel to settle", async () => (await wheelState(page)).rest === "open");
}

async function closeDay(page) {
  await day(page).getByRole("button", { name: "Close", exact: true }).first().click();
  const ask = page.getByRole("dialog", { name: "Close without saving?" });
  if (await ask.waitFor({ timeout: 1500 }).then(() => true, () => false)) await ask.getByRole("button", { name: "Close", exact: true }).click();
  await day(page).waitFor({ state: "detached" });
}

/** From the overview: the Daily Journal, Polity & Governance at `hours`. */
async function typeStudy(page, hours, subject = "Polity & Governance") {
  await page.getByTestId("day-category-day").click();
  await page.getByTestId("day-section-day").waitFor();
  const d = day(page);
  const row = d.getByLabel("Subject 1", { exact: true });
  if (!(await row.count())) await d.getByRole("button", { name: /Add a subject/ }).click();
  await d.getByLabel("Subject 1", { exact: true }).selectOption({ label: subject });
  await d.getByLabel("Hours for subject 1", { exact: true }).fill(String(hours));
  await page.getByTestId("day-back").click();
  await page.getByTestId("day-overview").waitFor();
}

/** Review & finish, then Finish my entry; returns the Done view's words. */
async function finish(page) {
  await page.getByTestId("day-review-button").click();
  await page.getByTestId("day-review").waitFor();
  await page.getByTestId("day-finish").click();
  await page.getByTestId("day-done").waitFor({ timeout: 20_000 });
  return { title: await page.getByTestId("day-done-title").innerText(), cloud: await page.getByTestId("day-done").getAttribute("data-cloud"), tone: await page.getByTestId("day-done").getAttribute("data-tone") };
}

/** Echo inside Your day, typed: the words, Review changes, and whatever Echo asks allowed. */
async function tellEcho(page, words) {
  if (await page.getByTestId("day-echo-type").count()) await page.getByTestId("day-echo-type").click();
  const ws = page.getByTestId("echo-workspace");
  await ws.waitFor({ timeout: 30_000 });
  check((await ws.getAttribute("data-embedded")) === "true", "Echo isn't inside Your day");
  for (const id of ["echo-choose-typed", "echo-switch-typed"]) {
    if (await page.getByTestId(id).count()) {
      await page.getByTestId(id).first().click();
      break;
    }
  }
  await page.getByTestId("echo-transcript-text").fill(words);
  await page.getByTestId("echo-read").click();
  await waitFor("Echo's review", async () => (await ws.getAttribute("data-stage")) === "review", 30_000);
  for (let i = 0; i < 6 && !(await page.getByTestId("echo-review").count()); i++) {
    const allow = page.locator('[data-testid^="echo-allow-"]');
    if (await allow.count()) await allow.first().click();
    await sleep(400);
  }
  await page.getByTestId("echo-review").waitFor();
}

/** Echo's one yes, and its outcome. */
async function saveWithEcho(page) {
  await page.getByTestId("echo-save").click();
  await page.getByTestId("echo-outcome").waitFor({ timeout: 30_000 });
  return { status: await page.getByTestId("echo-outcome").getAttribute("data-status"), title: await page.getByTestId("echo-outcome-title").innerText().catch(() => "") };
}

async function backToDay(page) {
  await page.getByTestId("echo-back-to-day").click();
  await page.getByTestId("day-overview").waitFor();
}

async function pickTheme(page, name) {
  await page.goto(`${APP}/settings`);
  await page.getByRole("radiogroup", { name: "Theme" }).getByRole("radio", { name: new RegExp(`^${name}`) }).click();
  await sleep(600);
}

/** The update as the page shows it. */
const updatePhase = (page) => page.getByTestId("update-slot").getAttribute("data-phase").catch(() => null);

/** A newer worker installed and waiting, offered by the page. */
async function newerWaits(page, opts) {
  await waitFor("a worker in control", () => page.evaluate(() => Boolean(navigator.serviceWorker.controller)), 30_000);
  newerWorker(opts);
  await page.evaluate(() => navigator.serviceWorker.getRegistration().then((r) => r?.update()));
  await waitFor("the update offered", async () => ["available", "elsewhere"].includes(await updatePhase(page)), 30_000);
}

/** Update now, from the capsule, or from its panel when the update is quiet (after Later, or while work is open). */
async function pressUpdateNow(page, testId = "update-now") {
  const chip = page.getByTestId("update-chip");
  if (await chip.count()) {
    if (!(await page.getByTestId("update-panel").count())) await chip.click();
    await page.getByTestId("update-panel").getByTestId(testId).click();
  } else await page.getByTestId("update-slot").getByTestId(testId).first().click();
}

/* ── the scenarios ─────────────────────────────────────────────── */

async function scenarios(browser, { asha, ravi, meera, kiran, divya, arjun, nisha, tara }) {
  // A. A new day.
  await scenario("A · a new day: the Crown says Add entry, and one press opens Your day on its question, Echo, the four categories and Quick log", async () => {
    const ctx = await newContext(browser, { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
    const page = await ctx.newPage();
    await signInUi(page, asha);
    check((await crown(page).getAttribute("aria-label")) === "Add entry. Nothing recorded in today's journal yet", `the Crown: ${await crown(page).getAttribute("aria-label")}`);
    await shot(page, "a-dock-add-entry-390.png", await dockClip(page));
    await openDay(page);
    const d = day(page);
    check((await d.locator("h2").first().innerText()) === "Your day", "the form isn't called Your day");
    check(/daily capture/i.test(await d.innerText()), "Daily Capture isn't said with it");
    check((await page.getByTestId("day-ask").innerText()) === "What did you do today?", "the question");
    check((await d.innerText()).includes("Speak, type or enter your progress manually."), "the lede");
    const hero = page.getByTestId("day-echo");
    check((await hero.innerText()).includes("Tell Echo, or ask it."), "Echo's line");
    check((await hero.innerText()).includes("Record your study, topics, revision and health, set a goal, or ask how your preparation is going. You review every change first."), "Echo's second line");
    // Real states: typing is on for this account, voice isn't, so only Type is offered, and it says which languages work.
    check(await page.getByTestId("day-echo-type").isVisible(), "no Type");
    check(!(await page.getByTestId("day-echo-speak").count()), "Speak is offered where voice isn't on for the account");
    check((await hero.innerText()).includes("Type in English, Hindi or Hinglish"), "the languages");
    // Nothing of Echo has loaded or listened yet.
    check(!(await page.getByTestId("echo-workspace").count()), "Echo's workspace opened by itself");
    check((await d.innerText()).includes("Prefer to enter it yourself?"), "the manual heading");
    const names = await page.locator('[data-testid^="day-category-"]:not([data-testid$="-status"])').evaluateAll((els) => els.map((e) => e.getAttribute("data-testid")));
    check(names.join(",") === "day-category-day,day-category-life,day-category-goals,day-category-habit", `the categories: ${names}`);
    check((await status(page, "day")) === "Nothing recorded yet" && (await status(page, "life")) === "Nothing recorded yet", "the statuses for an empty day");
    check((await status(page, "goals")) === "No active goals", `Goals: ${await status(page, "goals")}`);
    check(/^(No habits yet|0 of \d+ checked in|Nothing due on this day)$/.test(await status(page, "habit")), `Habits: ${await status(page, "habit")}`);
    check(await page.getByTestId("quick-study").isVisible(), "no Quick log");
    check((await page.getByTestId("day-date").innerText()).includes("Today"), "the date says Today");
    check(await noSideScroll(page), "Your day scrolls sideways at 390");
    await shot(page, "a-your-day-390.jpg");
    await d.evaluate((el) => el.querySelector("[data-modal-scroll]")?.scrollTo({ top: 520 }));
    await shot(page, "a-your-day-categories-390.jpg");
    await closeDay(page);
    check(await page.evaluate(() => document.activeElement?.getAttribute("data-testid")) === "dock-add-entry", "focus didn't come back to the Crown");
    await page.setViewportSize({ width: 1440, height: 900 });
    await openDay(page);
    await shot(page, "a-your-day-1440.jpg");
    await closeDay(page);
    await ctx.close();
  });

  // B. Entering it yourself.
  await scenario("B · entering it yourself: Daily Journal, Review & finish, Finish my entry, then Your day is recorded with where it's saved", async () => {
    const ctx = await newContext(browser, { viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    await signInUi(page, asha);
    await openDay(page);
    await typeStudy(page, 2);
    check((await status(page, "day")) === "Not saved yet · 2h recorded", `Daily Journal: ${await status(page, "day")}`);
    await page.getByTestId("day-review-button").click();
    await page.getByTestId("day-review").waitFor();
    const lines = await page.getByTestId("review-group-day").innerText();
    check(lines.includes("Polity & Governance: 2h"), `the review: ${lines}`);
    check(!(await page.getByTestId("review-group-life").count()), "the review lists Life with nothing in it");
    await shot(page, "b-review-1440.jpg");
    await page.getByTestId("day-finish").click();
    await page.getByTestId("day-done").waitFor({ timeout: 20_000 });
    check((await page.getByTestId("day-done-title").innerText()) === "Your day is recorded.", "the headline");
    // True to where it is: synced only once the account says so.
    await waitFor("synced", async () => (await page.getByTestId("day-done").getAttribute("data-cloud")) === "synced", 20_000);
    check((await page.getByTestId("day-done-cloud").innerText()).includes("Saved and synced to your account."), "where it's saved");
    check((await minutesOf(await cloudOf(asha.email), "polity")) === 120, "the cloud doesn't hold 2 hours of Polity");
    for (const id of ["day-done-button", "day-view", "day-continue"]) check(await page.getByTestId(id).isVisible(), `no ${id}`);
    await shot(page, "b-done-1440.jpg");
    await page.getByTestId("day-continue").click();
    await page.getByTestId("day-overview").waitFor();
    check((await status(page, "day")) === "2h recorded", `after saving: ${await status(page, "day")}`);
    await closeDay(page);
    await waitFor("Update today", async () => (await crown(page).getAttribute("aria-label")) === "Update today. Today's journal has an entry; open your day to add to it");
    // View my day goes to the day's own page.
    await openDay(page);
    await typeStudy(page, 2.5);
    await finish(page);
    await page.getByTestId("day-view").click();
    await page.waitForURL(`${APP}/journal/${today()}`);
    await day(page).waitFor({ state: "detached" });
    await ctx.close();
  });

  // C. Quick log.
  await scenario("C · Quick log adds to the open entry in one tap, with Undo, and nothing is saved until finishing", async () => {
    const ctx = await newContext(browser, { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    const page = await ctx.newPage();
    await signInUi(page, ravi);
    await openDay(page);
    const before = minutesOf(await cloudOf(ravi.email), "polity");
    await page.getByTestId("quick-study-subject").selectOption({ label: "Polity & Governance" });
    await page.getByTestId("quick-study").tap();
    await page.getByTestId("quick-result").waitFor();
    check((await page.getByTestId("quick-result").innerText()).includes("Polity & Governance: 30m in your entry"), `the result: ${await page.getByTestId("quick-result").innerText()}`);
    await shot(page, "c-quick-log-390.jpg");
    await page.getByTestId("quick-undo").tap();
    await waitFor("undone", async () => (await status(page, "day")) === "Nothing recorded yet");
    // A second press within half a second is a double tap, counted once; apart, each counts, and water adds a glass.
    await sleep(650);
    await page.getByTestId("quick-study").tap();
    await page.getByTestId("quick-study").tap();
    await sleep(300);
    check((await status(page, "day")) === "Not saved yet · 30m recorded", `a double tap counted twice: ${await status(page, "day")}`);
    await sleep(400);
    await page.getByTestId("quick-study").tap();
    await page.getByTestId("quick-water").tap();
    await waitFor("two presses and a glass", async () => (await status(page, "day")) === "Not saved yet · 1h recorded" && (await status(page, "life")).startsWith("Not saved yet"));
    check(minutesOf(await cloudOf(ravi.email), "polity") === before, "Quick log saved something");
    const done = await finish(page);
    check(done.title === "Your day is recorded.", done.title);
    await waitFor("in the cloud", async () => {
      const c = await cloudOf(ravi.email);
      return minutesOf(c, "polity") === 60 && lifeOf(c)?.waterLiters === 0.25;
    }, 20_000);
    await page.getByTestId("day-done-button").tap();
    await day(page).waitFor({ state: "detached" });
    await ctx.close();
  });

  // D. Continue entry.
  await scenario("D · an unfinished entry survives closing and a reload: the Crown says Continue entry and brings it back, and Discard lets it go", async () => {
    const ctx = await newContext(browser, { viewport: { width: 390, height: 844 } });
    const page = await ctx.newPage();
    await signInUi(page, meera);
    await openDay(page);
    await page.getByTestId("quick-study").click();
    await page.getByTestId("quick-result").waitFor();
    await closeDay(page);
    const name = "Continue entry. Your unfinished entry for today is kept on this device";
    await waitFor("Continue entry", async () => (await crown(page).getAttribute("aria-label")) === name);
    await page.reload();
    await crown(page).waitFor();
    await waitFor("Continue entry after a reload", async () => (await crown(page).getAttribute("aria-label")) === name);
    await shot(page, "d-dock-continue-entry-390.png", await dockClip(page));
    await openDay(page);
    await page.getByTestId("day-continue-notice").waitFor();
    check((await page.getByTestId("day-continue-notice").innerText()).includes("Continue your entry."), "the notice");
    check((await status(page, "day")).startsWith("Not saved yet"), "the draft didn't come back");
    await shot(page, "d-continue-390.jpg");
    await page.getByTestId("day-continue-notice").getByRole("button", { name: "Discard it" }).click();
    await page.getByRole("dialog", { name: /^Discard unsaved changes/ }).getByRole("button", { name: "Discard", exact: true }).click();
    await waitFor("discarded", async () => (await status(page, "day")) === "Nothing recorded yet");
    await closeDay(page);
    await waitFor("Add entry again", async () => (await crown(page).getAttribute("aria-label")) === "Add entry. Nothing recorded in today's journal yet");
    await ctx.close();
  });

  // E. Echo inside Your day.
  await scenario("E · Echo inside Your day: Type, review and one yes save to the account; Your day then shows what Echo saved", async () => {
    const ctx = await newContext(browser, { viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    await signInUi(page, kiran);
    await openDay(page);
    await tellEcho(page, "Today I studied Economy for 1 hour");
    check((await page.getByRole("dialog").count()) === 1, "Echo opened a second dialog");
    check((await page.getByTestId("echo-save").innerText()).includes("1 change"), `the save: ${await page.getByTestId("echo-save").innerText()}`);
    await shot(page, "e-echo-review-1440.jpg");
    const o = await saveWithEcho(page);
    check(o.status === "applied" && o.title === "Your progress is recorded.", `Echo's outcome: ${JSON.stringify(o)}`);
    await waitFor("Echo's save in the cloud", async () => minutesOf(await cloudOf(kiran.email), "economy") === 60, 20_000);
    await shot(page, "e-echo-done-1440.jpg");
    await backToDay(page);
    await page.getByTestId("day-echo-saved").waitFor();
    check((await page.getByTestId("day-echo-saved").innerText()).includes("Study time · Economy"), `what Echo saved: ${await page.getByTestId("day-echo-saved").innerText()}`);
    await waitFor("the journal's line", async () => (await status(page, "day")) === "1h recorded");
    check((await page.getByTestId("day-echo-state").innerText()) === "Echo saved your changes", "the orb's state");
    await shot(page, "e-your-day-after-echo-1440.jpg");
    // Nothing to finish: Echo's change is in the records already.
    check(await page.getByTestId("day-review-button").isDisabled(), "Review & finish offers to save Echo's change again");
    await closeDay(page);
    await waitFor("Update today", async () => (await crown(page).getAttribute("aria-label")).startsWith("Update today"));
    await ctx.close();
  });

  // F. Combined.
  await scenario("F · two hours typed, then Echo told 'another hour': three hours, combined in words, no question, saved once", async () => {
    const ctx = await newContext(browser, { viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    await signInUi(page, divya);
    await openDay(page);
    await typeStudy(page, 2);
    await tellEcho(page, "Today I studied Polity for another hour");
    await saveWithEcho(page);
    await waitFor("Echo's hour in the cloud", async () => minutesOf(await cloudOf(divya.email), "polity") === 60, 20_000);
    await backToDay(page);
    check(!(await page.getByTestId("day-questions").count()), "a question where the two simply add up");
    await waitFor("three hours", async () => (await status(page, "day")) === "Not saved yet · 3h recorded");
    await page.getByTestId("day-review-button").click();
    await page.getByTestId("day-review").waitFor();
    const connected = await page.getByTestId("review-connected").innerText();
    check(connected.includes("Polity & Governance: 2h you entered + 1h from Echo = 3h"), `combined: ${connected}`);
    check((await page.getByTestId("review-echo").innerText()).includes("Already saved by Echo"), "Echo's save isn't listed apart");
    await shot(page, "f-combined-review-1440.jpg");
    await page.getByTestId("day-finish").click();
    await page.getByTestId("day-done").waitFor({ timeout: 20_000 });
    await waitFor("three hours in the cloud", async () => minutesOf(await cloudOf(divya.email), "polity") === 180, 20_000);
    await page.getByTestId("day-done-button").click();
    await ctx.close();
  });

  // G. A choice.
  await scenario("G · two hours typed, then Echo saved three without saying more: a choice, holding the student's own two, and Finish waits for it", async () => {
    const ctx = await newContext(browser, { viewport: { width: 390, height: 844 } });
    const page = await ctx.newPage();
    await signInUi(page, arjun);
    await openDay(page);
    await typeStudy(page, 2);
    await tellEcho(page, "Today I studied Polity for 3 hours");
    await saveWithEcho(page);
    await waitFor("Echo's three hours in the cloud", async () => minutesOf(await cloudOf(arjun.email), "polity") === 180, 20_000);
    await backToDay(page);
    const q = page.getByTestId("day-question");
    await q.waitFor();
    check((await q.innerText()).includes("You entered 2h here, and Echo saved 3h. Which is right?"), `the question: ${await q.innerText()}`);
    const options = await q.getByRole("button").allInnerTexts();
    check(options.join(" | ") === "Both: 5h in total | Echo's: 3h | Mine: 2h", `the choices: ${options.join(" | ")}`);
    check((await status(page, "day")).startsWith("1 choice to make"), `Daily Journal: ${await status(page, "day")}`);
    await shot(page, "g-question-390.jpg");
    await page.getByTestId("day-review-button").click();
    await page.getByTestId("day-review").waitFor();
    check(await page.getByTestId("day-finish").isDisabled(), "Finish doesn't wait for the choice");
    await page.getByTestId("day-question-mine").click();
    await waitFor("the choice made", async () => !(await page.getByTestId("day-question").count()));
    check(!(await page.getByTestId("day-finish").isDisabled()), "Finish still waits");
    await page.getByTestId("day-finish").click();
    await page.getByTestId("day-done").waitFor({ timeout: 20_000 });
    await waitFor("the student's two hours in the cloud", async () => minutesOf(await cloudOf(arjun.email), "polity") === 120, 20_000);
    await page.getByTestId("day-done-button").click();
    await ctx.close();
  });

  // H. Another day.
  await scenario("H · Your day on yesterday: Echo's changes for today wait until the day is in the words, then save to yesterday", async () => {
    const ctx = await newContext(browser, { viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    await signInUi(page, nisha);
    await openDay(page);
    await page.getByTestId("day-date").click();
    await page.getByTestId("day-week").getByRole("button", { name: "Previous day" }).click();
    await waitFor("yesterday open", async () => (await page.getByTestId("your-day").getAttribute("data-day")) === yesterday());
    check((await page.getByTestId("day-date").innerText()).includes("Yesterday"), "the date doesn't say Yesterday");
    await tellEcho(page, "I studied Polity for one hour");
    await page.getByTestId("echo-date-gate").waitFor();
    check(await page.getByTestId("echo-save").isDisabled(), "Echo can save to another day than the one open");
    check((await page.getByTestId("echo-save-gated").innerText()).startsWith("Choose the day above first"), "the save doesn't say why it waits");
    await shot(page, "h-date-gate-1440.jpg");
    await page.getByTestId("echo-date-use-day").click();
    await waitFor("read again for yesterday", async () => (await page.getByTestId("echo-review").count()) > 0 && !(await page.getByTestId("echo-date-gate").count()), 30_000);
    check((await page.getByTestId("echo-transcript-text").count()) === 0 || (await page.getByTestId("echo-transcript-text").inputValue()).startsWith("On "), "the day isn't in the words");
    await saveWithEcho(page);
    await waitFor("yesterday's hour in the cloud", async () => minutesOf(await cloudOf(nisha.email), "polity", yesterday()) === 60, 20_000);
    check(minutesOf(await cloudOf(nisha.email), "polity", today()) === 0, "Echo saved to today too");
    await backToDay(page);
    await closeDay(page);
    await ctx.close();
  });

  // I. The wheel.
  await scenario("I · the wheel: Add entry at the centre, My day at the top, Echo opening Your day with Echo in front, Focus and Help", async () => {
    const ctx = await newContext(browser, { viewport: { width: 390, height: 844 } });
    const page = await ctx.newPage();
    await signInUi(page, kiran);
    await openWheel(page);
    const at = Object.fromEntries(await wheel(page).getByRole("menuitem").evaluateAll((els) => els.map((e) => [e.getAttribute("data-wheel-position"), e.getAttribute("aria-label")])));
    check(at.center === "Add entry" && at.top === "My day — Daily Journal" && at.left === "Echo — Voice data entry" && at.right === "Focus Mode" && at.bottom.startsWith("Help & feedback"), `the wheel: ${JSON.stringify(at)}`);
    await shot(page, "i-wheel-390.jpg");
    await wheel(page).getByRole("menuitem", { name: /^Echo/ }).click();
    await day(page).waitFor();
    await page.getByTestId("echo-workspace").waitFor({ timeout: 30_000 });
    check((await view(page)) === "echo", "Your day didn't open with Echo in front");
    check((await page.evaluate(() => window.__gum ?? 0)) === 0, "opening Echo asked for the microphone");
    await shot(page, "i-echo-in-your-day-390.jpg");
    await backToDay(page);
    await closeDay(page);
    await openWheel(page);
    await wheel(page).getByRole("menuitem", { name: /^My day/ }).click();
    await page.waitForURL(`${APP}/journal`);
    await page.getByRole("heading", { name: "Daily Journal", exact: true }).waitFor();
    await ctx.close();
  });

  // J. 320 px with Focus.
  await scenario("J · at 320 px the quick-actions button, the dock and Focus's minimized capsule all fit, with nothing touching", async () => {
    const ctx = await newContext(browser, { viewport: { width: 320, height: 640 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
    const page = await ctx.newPage();
    await signInUi(page, ravi);
    await openWheel(page);
    await wheel(page).getByRole("menuitem", { name: /^Focus Mode/ }).tap();
    await page.getByRole("dialog", { name: "Focus Mode" }).waitFor();
    await page.getByTestId("focus-mode-pomodoro").tap();
    const startButton = page.getByTestId("focus-start");
    await startButton.scrollIntoViewIfNeeded();
    await startButton.tap();
    await page.getByTestId("focus-digits").waitFor();
    await page.getByTestId("focus-minimize").tap();
    const pill = page.getByTestId("focus-minimized");
    await pill.waitFor();
    await sleep(500);
    const box = (l) => l.boundingBox();
    const [bead, capsule, focus, crownBox] = await Promise.all([box(quick(page)), box(page.getByRole("navigation", { name: "Dock" }).locator("[data-layout]")), box(pill), box(crown(page))]);
    check(bead.x >= 8 && bead.x + bead.width <= capsule.x - 4, `the quick-actions button: ${JSON.stringify({ bead, capsule })}`);
    check(focus.x >= capsule.x + capsule.width + 4 && focus.x + focus.width <= 320 - 8, `Focus's capsule: ${JSON.stringify({ focus, capsule })}`);
    check(crownBox.x >= capsule.x && crownBox.x + crownBox.width <= capsule.x + capsule.width, "the Crown spills out of the dock");
    check(await noSideScroll(page), "the page scrolls sideways at 320");
    await shot(page, "j-dock-focus-320.png", await dockClip(page, 120));
    await shot(page, "j-dock-focus-320-page.jpg");
    await pill.tap();
    await page.getByTestId("focus-cancel").tap();
    await page.getByRole("button", { name: "Discard session" }).tap();
    await ctx.close();
  });

  // K, L, M. REVEL.
  const ctx = await newContext(browser, { viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  await signInUi(page, tara);
  await page.goto(`${APP}/dashboard`);
  await crown(page).waitFor();

  await scenario("K · a newer build waits in the top bar: A better DoOrDie is ready; Later quiets it; Update now reloads once and says You're up to date", async () => {
    const returnTo = "/dashboard?revel-check=private-query#private-fragment";
    await page.goto(APP + returnTo);
    await crown(page).waitFor();
    await newerWaits(page);
    const slot = page.getByTestId("update-slot");
    await page.getByTestId("update-available").waitFor();
    check((await slot.innerText()).includes("A better DoOrDie is ready."), `the words: ${await slot.innerText()}`);
    check((await slot.getAttribute("data-prominence")) === "full", "the update is quiet with nothing open");
    // In the top bar, not over the dock or the page.
    const bar = await page.locator("header").first().boundingBox();
    const b = await slot.boundingBox();
    check(b.y >= bar.y && b.y + b.height <= bar.y + bar.height + 1, `the capsule isn't in the top bar: ${JSON.stringify({ b, bar })}`);
    await shot(page, "k-update-ready-1440.jpg");
    // A phone: a glyph in the bar, the words in a banner under it, in the page's flow.
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByTestId("update-banner").waitFor();
    check((await page.getByTestId("update-banner").innerText()).includes("Update when you're ready."), "the banner's words");
    await shot(page, "k-update-banner-390.jpg");
    await page.getByTestId("update-banner").getByTestId("update-later").click();
    await page.getByTestId("update-banner").waitFor({ state: "detached" });
    check((await updatePhase(page)) === "available", "Later threw the update away");
    await shot(page, "k-update-later-390.jpg");
    await page.setViewportSize({ width: 1440, height: 900 });
    await waitFor("the quiet chip", async () => (await slot.getAttribute("data-prominence")) === "quiet");
    await page.getByTestId("update-chip").click();
    await page.getByTestId("update-panel").waitFor();
    await shot(page, "k-update-panel-1440.jpg");
    const visited = [];
    page.on("framenavigated", (f) => f === page.mainFrame() && visited.push(new URL(f.url()).pathname));
    const handoverRequest = page.waitForRequest((r) => new URL(r.url()).pathname === "/updating.html");
    await page.getByTestId("update-panel").getByTestId("update-now").click();
    const request = await handoverRequest;
    check(!new URL(request.url()).search, "the handover request carried query parameters");
    check(!(await request.headerValue("referer")), "the handover request carried a referrer");
    await page.getByTestId("update-done").waitFor({ timeout: 30_000 });
    check((await page.getByTestId("update-done").innerText()).includes("You're up to date."), "after the reload");
    // By way of the quiet handover page, and back to the same page.
    check(visited.includes("/updating.html") && visited.at(-1) === "/dashboard", `the way it went: ${visited.join(" → ")}`);
    check(page.url() === APP + returnTo, "the validated return location was lost");
    check(await page.evaluate(() => sessionStorage.getItem("doordie-update-handover")) === null, "the handover ticket survived consumption");
    await shot(page, "k-up-to-date-1440.jpg");
    await page.getByTestId("update-done").getByRole("button", { name: "OK" }).click();
    await waitFor("gone", async () => !(await page.getByTestId("update-slot").count()));
  });

  await scenario("L · the update waits for a goal being set up, keeps a diary entry and Your day's draft, then brings them back after it", async () => {
    // Unsaved work with no way to keep it: the update waits, and says what for.
    await page.goto(`${APP}/goals?new=1`);
    await page.getByTestId("goal-studio").waitFor({ timeout: 20_000 });
    await page.getByLabel("What would you like to achieve?").pressSequentially("Study 12 hours this week", { delay: 10 });
    await page.getByTestId("goal-understanding").waitFor({ timeout: 20_000 });
    await newerWaits(page);
    await pressUpdateNow(page);
    await page.getByTestId("update-blocked").waitFor();
    check((await page.getByTestId("update-blocked").innerText()).includes("The goal you're setting up"), `blocked: ${await page.getByTestId("update-blocked").innerText()}`);
    await shot(page, "l-update-waits-1440.jpg");
    await page.getByTestId("update-blocked").getByRole("button", { name: "OK" }).click();
    // Your day's draft, kept in this tab, comes back after the update.
    await page.goto(`${APP}/dashboard`);
    await openDay(page);
    await page.getByTestId("quick-study").click();
    await page.getByTestId("quick-result").waitFor();
    check((await page.getByTestId("update-slot").getAttribute("data-prominence")) === "quiet", "the update speaks over Your day");
    await closeDay(page);
    // The diary: its entry is saved to this device before the reload.
    await page.goto(`${APP}/diary`);
    const first = page.getByTestId("diary-write-first");
    await first.or(page.getByTestId("diary-write-new")).first().waitFor({ timeout: 20_000 });
    if (await first.count()) await first.click();
    else await page.getByTestId("diary-write-new").click();
    const body = page.getByTestId("diary-body");
    await body.waitFor({ timeout: 20_000 });
    await body.fill(`REVEL ${RUN}: written just before an update.`);
    await pressUpdateNow(page);
    await page.getByTestId("update-confirm").waitFor();
    check((await page.getByTestId("update-confirm").innerText()).includes("Your diary entry"), `confirm: ${await page.getByTestId("update-confirm").innerText()}`);
    await shot(page, "l-update-keeps-1440.jpg");
    await page.getByTestId("update-confirm-now").click();
    await page.getByTestId("update-done").waitFor({ timeout: 30_000 });
    // Both are there.
    await page.goto(`${APP}/diary`);
    await page.getByText(`REVEL ${RUN}: written just before an update.`).first().waitFor({ timeout: 20_000 });
    await page.goto(`${APP}/dashboard`);
    await waitFor("Continue entry", async () => (await crown(page).getAttribute("aria-label")).startsWith("Continue entry"));
    await openDay(page);
    await page.getByTestId("day-continue-notice").waitFor();
    await closeDay(page);
  });

  await scenario("M · a version that never takes over is reported after ten seconds with nothing lost; Try again works; another tab is told it was updated there", async () => {
    await page.goto(`${APP}/dashboard`);
    await crown(page).waitFor();
    await newerWaits(page, { stuck: true });
    const visited = [];
    page.on("framenavigated", (f) => f === page.mainFrame() && visited.push(new URL(f.url()).pathname));
    await pressUpdateNow(page);
    // The handover page asks, waits ten seconds for a version that never takes over, and comes back.
    await page.getByTestId("update-failed").waitFor({ timeout: 30_000 });
    check(visited.includes("/updating.html") && visited.at(-1) === "/dashboard", `the way it went: ${visited.join(" → ")}`);
    check((await page.getByTestId("update-failed").innerText()).includes("Nothing was lost"), `failed: ${await page.getByTestId("update-failed").innerText()}`);
    await shot(page, "m-update-failed-1440.jpg");
    // A good version replaces the stuck one; Try again takes it.
    newerWorker();
    await page.evaluate(() => navigator.serviceWorker.getRegistration().then((r) => r?.update()));
    await sleep(2500);
    await pressUpdateNow(page, (await page.getByTestId("update-retry").count()) ? "update-retry" : "update-now");
    await page.getByTestId("update-done").waitFor({ timeout: 30_000 });
    // Two tabs: one updates, the other is told.
    const other = await ctx.newPage();
    await other.goto(`${APP}/dashboard`);
    await crown(other).waitFor();
    await newerWaits(page);
    await waitFor("the other tab offered it too", async () => ["available", "elsewhere"].includes(await updatePhase(other)), 30_000);
    await pressUpdateNow(page);
    await waitFor("the other tab told", async () => (await updatePhase(other)) === "elsewhere", 30_000);
    check((await other.getByTestId("update-slot").innerText()).includes("DoOrDie was updated in another tab."), `the other tab: ${await other.getByTestId("update-slot").innerText()}`);
    await shot(other, "m-updated-elsewhere-1440.jpg");
    await pressUpdateNow(other);
    await other.getByTestId("update-done").waitFor({ timeout: 30_000 });
    await other.close();
    restoreWorker();
  });
  await ctx.close();

  // N. The keyboard and names.
  await scenario("N · the keyboard: Enter on the Crown opens Your day and Escape closes it, focus back on the Crown; Alt+N opens it and 1 to 4 open the categories", async () => {
    const c = await newContext(browser, { viewport: { width: 1440, height: 900 } });
    const p = await c.newPage();
    await signInUi(p, ravi);
    await p.goto(`${APP}/subjects`);
    await p.getByRole("heading", { level: 1 }).first().waitFor();
    await crown(p).focus();
    await p.keyboard.press("Enter");
    await day(p).waitFor();
    await waitFor("focus in Your day", () => day(p).evaluate((el) => el.contains(document.activeElement)));
    await p.keyboard.press("Escape");
    await day(p).waitFor({ state: "detached" });
    check((await p.evaluate(() => document.activeElement?.getAttribute("data-testid"))) === "dock-add-entry", "focus didn't come back to the Crown");
    await p.keyboard.press("Alt+n");
    await day(p).waitFor();
    for (const [key, id] of [["2", "life"], ["1", "day"], ["4", "habit"], ["3", "goals"]]) {
      await day(p).focus();
      await p.keyboard.press(key);
      await waitFor(`${key} opens ${id}`, async () => (await view(p)) === id);
      // The categories' switcher crossfades with the view: the new one is selected once it's in.
      await waitFor(`${key}: ${id}'s tab selected`, async () => (await day(p).getByRole("tab", { selected: true }).getAttribute("id").catch(() => null)) === `capture-tab-${id}`, 3000);
    }
    await shot(p, "n-keyboard-goals-1440.jpg");
    await p.getByTestId("day-back").click();
    await p.getByTestId("day-overview").waitFor();
    await p.keyboard.press("Escape");
    await day(p).waitFor({ state: "detached" });
    // Every control says what it does.
    check((await quick(p).getAttribute("aria-label")) === "Quick actions" && (await quick(p).getAttribute("aria-haspopup")) === "menu", "the quick-actions button's name");
    check((await crown(p).getAttribute("aria-haspopup")) === "dialog" && (await crown(p).getAttribute("aria-keyshortcuts")) === "Alt+N", "the Crown's popup and shortcut");
    await c.close();
  });

  // O. Themes and widths.
  await scenario("O · every theme at every width: Your day reads in Lavender, Light, Dark and Crimson Liquid Glass, and nothing scrolls sideways", async () => {
    const c = await newContext(browser, { viewport: { width: 1440, height: 900 } });
    const p = await c.newPage();
    await signInUi(p, kiran);
    for (const [theme, file] of [["Lavender", "lavender"], ["Light", "light"], ["Dark", "dark"], ["Crimson Liquid Glass", "crimson"]]) {
      await p.setViewportSize({ width: 1440, height: 900 });
      await pickTheme(p, theme);
      for (const [w, h] of [[320, 640], [390, 844], [768, 1024], [1440, 900]]) {
        await p.setViewportSize({ width: w, height: h });
        await p.goto(`${APP}/dashboard`);
        await crown(p).waitFor();
        await openDay(p);
        // The sheet rises into place: measured once it has.
        await waitFor(`${theme} ${w}: the sheet settled`, async () => {
          const a = await day(p).boundingBox();
          await sleep(120);
          const b = await day(p).boundingBox();
          return a && b && Math.abs(a.y - b.y) < 0.5;
        }, 5000);
        const d = await day(p).boundingBox();
        check(d.x >= -0.5 && d.x + d.width <= w + 0.5 && d.y + d.height <= h + 0.5, `${theme} ${w}: Your day runs off the screen: ${JSON.stringify(d)}`);
        check(await day(p).evaluate((el) => el.scrollWidth <= el.clientWidth + 1), `${theme} ${w}: Your day scrolls sideways`);
        check(await noSideScroll(p), `${theme} ${w}: the page scrolls sideways`);
        const title = await p.getByTestId("day-ask").evaluate((el) => ({ color: getComputedStyle(el).color, lines: Math.round(el.getBoundingClientRect().height / parseFloat(getComputedStyle(el).lineHeight)) }));
        check(title.color !== "rgba(0, 0, 0, 0)", `${theme} ${w}: the question has no colour`);
        if (w === 390) await shot(p, `o-${file}-390.jpg`);
        if (w === 1440) await shot(p, `o-${file}-1440.jpg`);
        await closeDay(p);
      }
    }
    await pickTheme(p, "Lavender");
    await c.close();
  });
  await scenario("P · a direct or expired handover leaves the waiting worker untouched and returns to the dashboard", async () => {
    const c = await newContext(browser);
    const p = await c.newPage();
    await signInUi(p, tara);
    await newerWaits(p);
    try {
      const token = "a".repeat(64);
      const expired = JSON.stringify({ token, to: "/journal?test=private", at: Date.now() - 60_000 });
      for (const [suffix, ticket] of [["", null], ["?to=%2Fjournal", null], [`#${token}`, expired], [`#${token}`, null]]) {
        if (ticket) await p.evaluate((value) => sessionStorage.setItem("doordie-update-handover", value), ticket);
        const response = await p.goto(`${APP}/updating.html${suffix}`, { waitUntil: "commit" });
        const headers = response?.headers() ?? {};
        check(headers["referrer-policy"] === "no-referrer", "missing handover referrer policy");
        check(headers["x-frame-options"] === "DENY", "handover can be framed");
        check(headers["content-security-policy"]?.includes("default-src 'none'") &&
          !headers["content-security-policy"]?.includes("'unsafe-inline'"), "handover CSP is too broad");
        await p.waitForURL(`${APP}/dashboard`);
        check(await p.evaluate(() => sessionStorage.getItem("doordie-update-handover")) === null, "the invalid ticket was retained");
        check(await p.evaluate(async () => Boolean((await navigator.serviceWorker.getRegistration())?.waiting)), "a direct handover took the update");
      }
    } finally {
      await c.close();
      restoreWorker();
    }
  });

  await scenario("Q · signing out explains draft retention, another account cannot see the draft, and the owner can recover it", async () => {
    const c = await newContext(browser, { viewport: { width: 1440, height: 900 } });
    const p = await c.newPage();
    const signOut = async ({ draft }) => {
      await p.getByRole("button", { name: /^Account:/ }).click();
      await p.getByRole("dialog", { name: "Account" }).getByRole("button", { name: "Sign out" }).click();
      if (draft) {
        const warning = p.getByRole("dialog", { name: "Sign out?" });
        await warning.getByText(/unfinished entries stay in this tab/).waitFor();
        await warning.getByRole("button", { name: "Sign out" }).click();
      }
      await p.waitForURL(/\/welcome/);
    };
    try {
      await signInUi(p, tara);
      await openDay(p);
      await p.getByTestId("quick-study").click();
      await p.getByTestId("quick-result").waitFor();
      await closeDay(p);
      await waitFor("the owner can continue the draft", async () => (await crown(p).getAttribute("aria-label")).startsWith("Continue entry"));
      await signOut({ draft: true });
      await signInUi(p, meera);
      check(!(await crown(p).getAttribute("aria-label")).startsWith("Continue entry"), "the second account saw the owner's draft");
      await openDay(p);
      check(!(await p.getByTestId("day-continue-notice").count()), "the second account restored the owner's draft");
      await closeDay(p);
      await signOut({ draft: false });
      await signInUi(p, tara);
      await openDay(p);
      await p.getByTestId("day-continue-notice").waitFor();
    } finally {
      await c.close();
    }
  });

}

/* ── run ───────────────────────────────────────────────────────── */

async function main() {
  console.log("Starting the mock Supabase…");
  await start("node", ["scripts/mock-supabase.mjs"], "Mock Supabase on");
  if (!process.argv.includes("--no-build")) {
    console.log("Building the app against it, with Echo on for accounts (a minute or two)…");
    execFileSync("npx", ["next", "build"], { cwd: root, env, stdio: "ignore" });
  }
  await start(process.execPath, ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", "3100"], "Ready");
  const browser = await chromium.launch();
  try {
    await sql("insert into public.platform_settings (key, value) values ('focus_enabled', 'true'::jsonb) on conflict (key) do update set value = excluded.value");
    const owner = await signUpApi("One Owner", `one-owner-${RUN}@example.com`);
    await makeOwner(owner);
    // Echo for every signed-in account, typed and saving, through the function the Admin Center calls (voice stays off).
    await sql(`select public.platform_admin_update_settings('${owner.id}', '{"echo_audience":"everyone","echo_typed":true,"echo_execution":true}'::jsonb)`);
    const people = {};
    for (const [key, name] of [["asha", "Asha Rao"], ["ravi", "Ravi Kumar"], ["meera", "Meera Nair"], ["kiran", "Kiran Shah"], ["divya", "Divya Menon"], ["arjun", "Arjun Das"], ["nisha", "Nisha Gupta"], ["tara", "Tara Iyer"]]) {
      people[key] = await signUpApi(name, `one-${key}-${RUN}@example.com`);
    }
    await scenarios(browser, people);
    console.log(`\nAll ${passed} scenarios passed.`);
  } catch (e) {
    console.log("✗");
    console.error(`\n${e.stack ?? e}`);
    process.exitCode = 1;
  } finally {
    restoreWorker();
    await browser.close().catch(() => {});
    stopAll();
  }
}

main().catch((e) => {
  console.error(e);
  restoreWorker();
  stopAll();
  process.exit(1);
});
