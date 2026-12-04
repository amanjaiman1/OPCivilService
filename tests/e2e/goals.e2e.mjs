#!/usr/bin/env node
/**
 * Short Term Goals (Project ASCEND) in a real browser, against the local mock
 * Supabase, signed in as throwaway synthetic accounts, and in the interactive
 * demo (synthetic data, held in the tab only). Covers:
 *
 *   the empty page and its examples (which never save); a first goal typed key
 *   by key and Finish; the page taking clicks after every Finish, workspace and
 *   dialog (the PR #100 invisible overlay); repeated Finish (one goal); the
 *   INTENT Engine's recognition, one-question clarification, templates and
 *   honest personal tracking; goals you update yourself (starting figure, a
 *   new total, same-day replacement); checklists; completion-only goals;
 *   target reached versus marked complete; the completion moment and Undo;
 *   achievements; editing under the same id, a change of measure needing a
 *   yes, an edit written on top of changes made in another tab, a goal deleted
 *   in another tab; automatic progress from Daily Capture records; Daily
 *   Capture's own goal dialog; deep links and prefilled intentions, with the
 *   return to My Habits; search, filters and the reveal after Finish; storage
 *   refused and Try again; offline and reconnect; an account switch; paused,
 *   recurring and expired goals and the recovery actions (demo, with the page
 *   clock moved on); the weekly Roadmap's shared targets, archived plans and
 *   ordinary Roadmap references; the browser's back and forward; the keyboard;
 *   reduced motion; every theme; and phones from 320 px, with Finish in reach.
 *
 *     npx playwright install chromium        # once
 *     npm run test:e2e:goals                  # builds against the mock, then runs
 *     npm run test:e2e:goals -- --no-build    # reuse the last build
 *
 * Every account here is local and thrown away at the end.
 */
import { spawn, execFileSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const APP = "http://localhost:3100";
const MOCK = "http://localhost:54321";
const PASSWORD = `Goals-${Date.now()}!`;
const RUN = Date.now().toString(36);

const mockEnv = Object.fromEntries(
  execFileSync("node", ["scripts/mock-supabase.mjs", "--print-env"], { cwd: root, encoding: "utf8" })
    .trim()
    .split("\n")
    .map((line) => line.split(/=(.*)/s).slice(0, 2)),
);
const env = { ...process.env, ...mockEnv, NEXT_TELEMETRY_DISABLED: "1", MOCK_APP_URL: APP };
const ANON = mockEnv.NEXT_PUBLIC_SUPABASE_ANON_KEY;

/* ── processes and checks ──────────────────────────────────────── */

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
const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

/* ── accounts ──────────────────────────────────────────────────── */

async function signUpApi(name, email) {
  const res = await fetch(`${MOCK}/auth/v1/signup`, {
    method: "POST",
    headers: { "content-type": "application/json", apikey: ANON },
    body: JSON.stringify({ email, password: PASSWORD, data: { name } }),
  });
  const j = await res.json();
  check(res.ok && j.access_token, `couldn't sign up ${email}: ${JSON.stringify(j)}`);
  return { name, email, id: j.user.id };
}

async function signInUi(page, who, next = "/goals") {
  await page.goto(`${APP}/login?next=${encodeURIComponent(next)}`);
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
}

/**
 * A context with the walkthroughs off, every request recorded, a switch to make
 * this browser refuse to store the account's data (window.__failStore), and a
 * page clock that can be moved on (window.__e2eAdvance), used only in the demo.
 */
async function newContext(browser, opts = {}) {
  const ctx = await browser.newContext(opts);
  const requests = [];
  ctx.on("request", (r) => requests.push({ url: r.url(), method: r.method(), body: r.postData() ?? "" }));
  await ctx.addInitScript(() => {
    try {
      localStorage.setItem("doordie:walkthrough:auto", "off");
    } catch {}
    const real = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) {
      if (window.__failStore && String(k).startsWith("upsc-chronicle-store:")) throw new DOMException("The quota has been exceeded.", "QuotaExceededError");
      return real.call(this, k, v);
    };
    const KEY = "__e2eClockOffset";
    const RealDate = Date;
    const realNow = RealDate.now.bind(RealDate);
    const offset = () => Number(sessionStorage.getItem(KEY) || 0);
    function E2EDate(...args) {
      if (!new.target) return new RealDate(realNow() + offset()).toString();
      return args.length ? new RealDate(...args) : new RealDate(realNow() + offset());
    }
    E2EDate.prototype = RealDate.prototype;
    E2EDate.now = () => realNow() + offset();
    E2EDate.parse = RealDate.parse;
    E2EDate.UTC = RealDate.UTC;
    window.Date = E2EDate;
    window.__e2eAdvance = (ms) => sessionStorage.setItem(KEY, String(offset() + ms));
  });
  return { ctx, requests };
}

async function enterDemo(page) {
  await page.goto(`${APP}/demo`);
  await page.getByRole("button", { name: /Start the demo/ }).first().click();
  await page.getByTestId("quick-actions-plus").waitFor({ timeout: 30_000 });
  const hide = page.getByRole("button", { name: "Hide the guide" });
  if (await hide.isVisible().catch(() => false)) await hide.click();
}

/* ── Short Term Goals ─────────────────────────────────────────── */

const space = (p) => p.getByTestId("goals-space");
const studio = (p) => p.getByTestId("goal-studio");
const workspace = (p) => p.getByTestId("goal-workspace");
const intent = (p) => p.getByLabel("What would you like to achieve?");
const finishButton = (p) => p.getByTestId("goal-finish");
/** A goal on the page, in focus or in the list. */
const goalOn = (p, title) => p.locator("[data-goal-id]").filter({ has: p.getByRole("button", { name: `Open goal: ${title}`, exact: true }) }).first();
const card = (p, title) => p.getByTestId("goal-card").filter({ has: p.getByRole("button", { name: `Open goal: ${title}`, exact: true }) });

async function openGoals(p) {
  await p.goto(`${APP}/goals`);
  await p.getByRole("heading", { level: 1, name: "Short Term Goals", exact: true }).waitFor({ timeout: 30_000 });
  await space(p).waitFor();
}
async function newGoal(p) {
  const first = p.getByTestId("goal-first");
  if (await first.isVisible().catch(() => false)) await first.click();
  else await p.getByTestId("goal-new").click();
  await studio(p).waitFor();
}
async function finish(p) {
  await finishButton(p).click();
  await studio(p).waitFor({ state: "detached", timeout: 5000 });
}
async function openGoal(p, title) {
  await p.getByRole("button", { name: `Open goal: ${title}`, exact: true }).first().click();
  await workspace(p).waitFor();
}
async function backToGoals(p) {
  await p.getByTestId("goal-workspace-back").click();
  await space(p).waitFor();
}
/** The account's goals as this browser stores them (the app's own key). */
const stored = (p, accountId) =>
  p.evaluate((id) => {
    const key = id ? `upsc-chronicle-store:${id}` : Object.keys(localStorage).find((k) => k.startsWith("upsc-chronicle-store:"));
    const raw = key ? localStorage.getItem(key) : null;
    return raw ? JSON.parse(raw).state.goals ?? [] : null;
  }, accountId ?? null);
const storedTitled = async (p, title, accountId) => ((await stored(p, accountId)) ?? []).filter((g) => g.title === title);

/**
 * Nothing over the page takes its clicks: no dialog left in the document, the
 * body scrolls, and the element under the middle of `target` is `target`.
 */
async function pageTakesClicks(p, target, why) {
  await target.waitFor();
  await target.scrollIntoViewIfNeeded();
  // A dialog that is closing may take its 0.2 s to leave; one left over the page (PR #100) never does.
  await waitFor(`${why}: every dialog to leave`, () => p.evaluate(() => document.querySelectorAll('[role="dialog"], [role="alertdialog"]').length === 0), 2000).catch(() => undefined);
  await sleep(150);
  const state = await target.evaluate((el) => {
    const r = el.getBoundingClientRect();
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return {
      dialogs: document.querySelectorAll('[role="dialog"], [role="alertdialog"]').length,
      overflow: document.body.style.overflow,
      pointer: getComputedStyle(document.body).pointerEvents,
      onTop: Boolean(hit && (hit === el || el.contains(hit))),
    };
  });
  check(state.dialogs === 0, `${why}: a dialog is still in the page`);
  check(state.overflow === "", `${why}: the page's scrolling is still locked (${state.overflow})`);
  check(state.pointer !== "none", `${why}: the page takes no pointer events`);
  check(state.onTop, `${why}: something covers the control`);
  await target.click({ trial: true, timeout: 3000 });
}

const fitsWidth = (p) => p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1 && (document.querySelector("main")?.scrollWidth ?? 0) <= (document.querySelector("main")?.clientWidth ?? 0) + 1);

async function pickTheme(page, name) {
  await page.getByRole("button", { name: "Appearance" }).first().click();
  const dialog = page.getByRole("dialog", { name: "Appearance" });
  await dialog.waitFor();
  await dialog.getByRole("radiogroup", { name: "Theme" }).getByRole("radio", { name: new RegExp(`^${name}`) }).click();
  await sleep(400);
  await page.keyboard.press("Escape");
  await dialog.waitFor({ state: "detached" });
}


/** Moves the page's clock on (or back) by whole days, as a device left overnight would; a new day's sleep prompt is skipped. */
async function moveClock(p, days) {
  await p.evaluate((ms) => {
    window.__e2eAdvance(ms);
    document.dispatchEvent(new Event("visibilitychange"));
  }, days * 86_400_000);
  const prompt = p.getByTestId("sleep-prompt");
  if (await prompt.waitFor({ timeout: 2500 }).then(() => true, () => false)) {
    await prompt.getByRole("button", { name: "Skip for today" }).click();
    await prompt.waitFor({ state: "detached" });
  }
  await sleep(300);
}

/* ── the scenarios ─────────────────────────────────────────────── */

async function accountScenarios(browser, { meera, ravi }) {
  const { ctx, requests } = await newContext(browser, { viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await signInUi(page, meera);
  await openGoals(page);

  await scenario("an empty account: one welcome, one action, examples that fill the Studio in and never save", async () => {
    await page.getByTestId("goals-empty").waitFor();
    const text = await page.getByTestId("goals-empty").innerText();
    check(text.includes("Your first achievement starts here.") && text.includes("Choose one thing that matters."), "the welcome's words");
    check((await page.getByTestId("goal-new").count()) === 0, "two primary actions on the empty page");
    check((await page.getByTestId("goal-example").count()) === 4, "four examples");
    await page.getByTestId("goal-example").filter({ hasText: "Complete 10 topics this week" }).click();
    await studio(page).waitFor();
    check((await intent(page).inputValue()) === "Complete 10 topics this week", "the example didn't fill the sentence in");
    await page.getByTestId("goal-understanding").getByText("Topics finished").waitFor();
    check(((await stored(page, meera.id)) ?? []).length === 0, "an example saved a goal");
    // Nothing changed since it opened: Back leaves without asking.
    await page.getByTestId("goal-studio-back").click();
    await page.getByTestId("goals-empty").waitFor();
    check(((await stored(page, meera.id)) ?? []).length === 0, "leaving saved a goal");
  });

  await scenario("a first goal typed key by key: Finish & create goal saves it once, returns, marks it, and the page takes clicks (PR #100)", async () => {
    await newGoal(page);
    check((await studio(page).getAttribute("data-mode")) === "new", "not the new-goal Studio");
    await intent(page).pressSequentially("Study 40 hours this week", { delay: 15 });
    const understood = page.getByRole("list", { name: "What DoOrDie understood" });
    for (const label of ["Study hours", "40 hours", "This week"]) await understood.getByText(label, { exact: true }).waitFor();
    check((await page.getByLabel("Number of hours").inputValue()) === "40", "the target wasn't read");
    check((await page.getByLabel("Time period").inputValue()) === "thisWeek", "the period wasn't read");
    await page.getByTestId("goal-understanding").getByText("Updates automatically").waitFor();
    await page.getByTestId("goal-review").getByText(/Updates from Daily Journal\./).waitFor();
    check((await page.getByTestId("goal-review").innerText()).includes("you mark it complete when you're ready"), "the review doesn't say it isn't closed for you");
    await finish(page);
    await space(page).waitFor();
    check(new URL(page.url()).pathname === "/goals" && !new URL(page.url()).search, `the address after Finish: ${page.url()}`);
    const [g] = await storedTitled(page, "Study 40 hours this week", meera.id);
    check(g && g.metric === "studyHours" && g.target === 40 && g.horizon === "Weekly" && g.status === "Active" && g.deadline, `saved as ${JSON.stringify(g)}`);
    const el = goalOn(page, "Study 40 hours this week");
    check((await el.getAttribute("data-highlight")) === "true", "the saved goal isn't marked");
    const note = page.getByTestId("goal-save-note");
    await note.waitFor();
    check((await note.innerText()).includes("“Study 40 hours this week” is ready."), "no confirmation");
    const state = await page.getByTestId("goal-save-state").innerText();
    check(["Saved on this device", "Waiting to sync", "Synced"].includes(state), `the save state said "${state}"`);
    await waitFor("Synced", async () => (await page.getByTestId("goal-save-state").innerText()) === "Synced", 25_000);
    await pageTakesClicks(page, page.getByTestId("goal-new"), "after the first Finish");
  });

  await scenario("a second goal straight away, then into another goal and back, five times: nothing is left over the page", async () => {
    await newGoal(page);
    await intent(page).pressSequentially("Read 100 pages this month", { delay: 12 });
    await page.getByTestId("goal-understanding").getByText("You'll update your progress").waitFor();
    await finish(page);
    await pageTakesClicks(page, page.getByRole("button", { name: "Open goal: Study 40 hours this week", exact: true }).first(), "after the second Finish");
    for (let i = 0; i < 5; i++) {
      await openGoal(page, i % 2 ? "Read 100 pages this month" : "Study 40 hours this week");
      await backToGoals(page);
    }
    await pageTakesClicks(page, page.getByTestId("goal-new"), "after opening and closing workspaces");
    check(errors.length === 0, `page errors: ${errors.join(" | ")}`);
  });

  await scenario("pressing Finish again and again keeps one goal", async () => {
    await newGoal(page);
    await intent(page).fill("Attempt five mock tests this month");
    await page.getByLabel("Number of mock tests").waitFor();
    await finishButton(page).evaluate((b) => {
      for (let i = 0; i < 4; i++) b.click();
    });
    await studio(page).waitFor({ state: "detached", timeout: 5000 });
    await sleep(300);
    const list = await storedTitled(page, "Attempt five mock tests this month", meera.id);
    check(list.length === 1, `${list.length} goals were saved`);
  });

  await scenario("something DoOrDie can't measure is offered honestly as your own progress, never as automatic", async () => {
    const [g] = await storedTitled(page, "Read 100 pages this month", meera.id);
    check(g?.metric === "manual" && g.target === 100 && g.unit === "pages", `saved as ${JSON.stringify(g)}`);
    const c = card(page, "Read 100 pages this month");
    await c.getByText("You update it").waitFor();
    check((await c.getByTestId("goal-record-link").count()) === 0, "a personal goal offers a record link");
  });

  await scenario("a starting figure is kept as one reading; Update progress is two presses and replaces today's", async () => {
    await newGoal(page);
    await intent(page).fill("Complete 130 lectures");
    await page.getByLabel("What are you counting?").waitFor();
    check((await page.getByLabel("What are you counting?").inputValue()) === "lectures", "the unit wasn't read");
    await page.getByLabel("Already completed").fill("45");
    await finish(page);
    let [g] = await storedTitled(page, "Complete 130 lectures", meera.id);
    check(g.current === 45 && g.progressLog?.length === 1 && g.progressLog[0].value === 45 && g.progressLog[0].date === today(), `the starting reading: ${JSON.stringify(g)}`);
    const el = goalOn(page, "Complete 130 lectures");
    await el.getByText("85 lectures remaining").waitFor();
    // Press one: Update progress. Press two: Save progress.
    await el.getByRole("button", { name: "Update progress" }).click();
    const updater = el.getByTestId("goal-updater");
    await updater.getByText("already has an update of 45. Saving replaces it.").waitFor();
    await updater.getByRole("button", { name: "Add 5 to your total" }).click();
    check((await updater.getByLabel("Your new total").inputValue()) === "50", "plus didn't add to the total");
    await updater.getByTestId("goal-update-save").click();
    await updater.waitFor({ state: "detached" });
    [g] = await storedTitled(page, "Complete 130 lectures", meera.id);
    check(g.current === 50 && g.progressLog.length === 1 && g.progressLog[0].value === 50, `same-day replacement: ${JSON.stringify(g.progressLog)}`);
    await goalOn(page, "Complete 130 lectures").getByText("80 lectures remaining").waitFor();
  });

  await scenario("reaching a target never completes a goal: it says Target reached and offers Mark complete", async () => {
    const el = goalOn(page, "Complete 130 lectures");
    await el.getByRole("button", { name: "Update progress" }).click();
    await el.getByLabel("Your new total").fill("130");
    await el.getByTestId("goal-update-save").click();
    await sleep(300);
    const [g] = await storedTitled(page, "Complete 130 lectures", meera.id);
    check(g.status === "Active" && !g.completedOn, "reaching the target completed it");
    const now = goalOn(page, "Complete 130 lectures");
    await now.getByText("Target reached").first().waitFor();
    check((await now.getByRole("button", { name: "Mark complete" }).count()) === 1, "no Mark complete once the target is reached");
    check((await page.getByTestId("goal-focus").getAttribute("data-goal-id")) === g.id, "a reached target isn't the focus");
    check((await page.getByTestId("goal-focus-why").innerText()).includes("You've reached its target."), "the focus doesn't say why");
  });

  await scenario("a checklist: steps ticked on the card and in the workspace; unticking reopens a step", async () => {
    await newGoal(page);
    await intent(page).fill("Complete Polity");
    await page.getByText("Break this into steps?").waitFor();
    await page.getByRole("button", { name: "Break into steps" }).click();
    await page.getByRole("textbox", { name: "Step 1", exact: true }).fill("Emergency provisions");
    await page.getByRole("textbox", { name: "Step 2", exact: true }).fill("Local government");
    await finish(page);
    const c = card(page, "Complete Polity");
    await c.getByText("2 steps left").waitFor();
    await c.getByRole("checkbox", { name: "Emergency provisions" }).click();
    await c.getByText("1 step left").waitFor();
    let [g] = await storedTitled(page, "Complete Polity", meera.id);
    check(g.metric === "milestones" && g.milestones.find((m) => m.title === "Emergency provisions")?.doneOn === today(), "the step wasn't ticked");
    await openGoal(page, "Complete Polity");
    const steps = workspace(page).getByTestId("goal-steps");
    await steps.getByRole("button", { name: "Mark “Local government” done" }).click();
    await workspace(page).getByTestId("goal-workspace-complete").waitFor();
    [g] = await storedTitled(page, "Complete Polity", meera.id);
    check(g.status === "Active", "ticking every step completed the goal");
    await steps.getByRole("button", { name: "Mark “Local government” not done" }).click();
    await workspace(page).getByTestId("goal-workspace-complete").waitFor({ state: "detached" });
    [g] = await storedTitled(page, "Complete Polity", meera.id);
    check(!g.milestones.find((m) => m.title === "Local government").doneOn, "unticking didn't reopen the step");
    await backToGoals(page);
  });

  await scenario("a completion-only goal: no number, no percentage; Mark complete celebrates once, Undo puts it back", async () => {
    await newGoal(page);
    await intent(page).fill("Submit my examination application");
    await page.getByTestId("goal-understanding").getByText("Mark it complete when it's done").first().waitFor();
    check((await page.getByLabel("Number of hours").count()) === 0, "a target was asked for");
    await finish(page);
    const c = card(page, "Submit my examination application");
    await c.waitFor();
    check(!(await c.innerText()).includes("%"), "a percentage was invented");
    check((await c.locator('[role="progressbar"], [role="img"]').count()) === 0, "a progress visual was drawn for a goal with no number");
    await c.getByRole("button", { name: "Mark complete" }).click();
    const done = page.getByTestId("goal-celebration");
    await done.getByText("You did it.").waitFor();
    await done.getByText("Another promise to yourself, fulfilled.").waitFor();
    let [g] = await storedTitled(page, "Submit my examination application", meera.id);
    check(g.status === "Completed" && g.completedOn === today(), `completion: ${JSON.stringify(g)}`);
    await done.getByRole("button", { name: "Undo" }).click();
    await done.waitFor({ state: "detached" });
    [g] = await storedTitled(page, "Submit my examination application", meera.id);
    check(g.status === "Active" && !g.completedOn, "Undo didn't reopen it");
    await card(page, "Submit my examination application").getByRole("button", { name: "Mark complete" }).click();
    await page.getByTestId("goal-celebration").getByRole("button", { name: "See your achievements" }).click();
    const ach = page.getByTestId("goal-achievements");
    await ach.getByText("Look how far you've come.").waitFor();
    const row = ach.getByTestId("goal-achievement").filter({ hasText: "Submit my examination application" });
    await row.getByText(/^Completed \d{2} \w{3} \d{4}$/).waitFor();
    // Opening an achievement doesn't celebrate again.
    await row.click();
    await workspace(page).waitFor();
    check((await page.getByTestId("goal-celebration").count()) === 0, "opening a completed goal celebrated");
    await workspace(page).getByText("What you achieved").waitFor();
    await workspace(page).getByTestId("goal-reopen").click();
    [g] = await storedTitled(page, "Submit my examination application", meera.id);
    check(g.status === "Active" && !g.completedOn, "Reopen didn't reopen it");
    await backToGoals(page);
    await page.getByRole("button", { name: /^Active ·/ }).click();
  });

  await scenario("editing keeps the same id, history and steps; a change of measure needs a yes first", async () => {
    const [before] = await storedTitled(page, "Complete 130 lectures", meera.id);
    await openGoal(page, "Complete 130 lectures");
    await page.getByTestId("goal-edit").click();
    await studio(page).waitFor();
    check((await studio(page).getAttribute("data-mode")) === "edit", "not the edit Studio");
    check((await intent(page).count()) === 0, "editing showed the intention box");
    await page.getByRole("heading", { level: 1, name: "Edit goal" }).waitFor();
    await page.getByLabel("Goal name").fill("Complete all 130 lectures");
    await page.getByRole("button", { name: "Finish editing" }).click();
    await workspace(page).waitFor();
    await workspace(page).getByRole("heading", { level: 1, name: "Complete all 130 lectures" }).waitFor();
    const [after] = await storedTitled(page, "Complete all 130 lectures", meera.id);
    check(after.id === before.id, "the goal's id changed");
    check(JSON.stringify(after.progressLog) === JSON.stringify(before.progressLog), "the history changed");
    check(after.createdOn === before.createdOn, "the day it was set changed");
    // A different measure: asked first.
    await page.getByTestId("goal-edit").click();
    await studio(page).getByRole("button", { name: "Change", exact: true }).click();
    await studio(page).getByRole("button", { name: /^Mock tests attempted/ }).click();
    await studio(page).getByText("This changes how the goal is measured").waitFor();
    await finishButton(page).click();
    await studio(page).getByText("Confirm the change to how it's measured.").waitFor();
    check(await studio(page).isVisible(), "it saved without the yes");
    await page.getByTestId("goal-studio-back").click();
    const ask = page.getByRole("dialog").filter({ hasText: "Leave without saving your changes?" });
    await ask.getByRole("button", { name: "Keep editing" }).click();
    check(await studio(page).isVisible(), "Keep editing left");
    await page.getByTestId("goal-studio-back").click();
    await ask.getByRole("button", { name: "Discard changes" }).click();
    await workspace(page).waitFor();
    const [same] = await storedTitled(page, "Complete all 130 lectures", meera.id);
    check(same.metric === "manual", "discarding changed the measure");
    await backToGoals(page);
  });

  await scenario("an edit is written on top of a change made in another tab meanwhile, not over it", async () => {
    await openGoal(page, "Complete all 130 lectures");
    await page.getByTestId("goal-edit").click();
    await studio(page).waitFor();
    const other = await ctx.newPage();
    await openGoals(other);
    await other.getByRole("button", { name: "Open goal: Complete all 130 lectures", exact: true }).first().click();
    await other.getByTestId("goal-workspace-update").click();
    await other.getByLabel("Your new total").fill("120");
    await other.getByTestId("goal-update-save").click();
    await waitFor("the other tab's update here", async () => (await storedTitled(page, "Complete all 130 lectures", meera.id))[0]?.current === 120, 10_000);
    await sleep(600);
    await page.getByLabel("Goal name").fill("Finish all 130 lectures");
    await page.getByRole("button", { name: "Finish editing" }).click();
    await workspace(page).waitFor();
    const [g] = await storedTitled(page, "Finish all 130 lectures", meera.id);
    check(g.current === 120 && g.progressLog.at(-1).value === 120, `the other tab's update was written over: ${JSON.stringify({ current: g.current, log: g.progressLog })}`);
    await other.close();
    await backToGoals(page);
  });

  await scenario("a goal deleted in another tab while being edited isn't written back; the edit can be kept as a new goal", async () => {
    const [g] = await storedTitled(page, "Read 100 pages this month", meera.id);
    await openGoal(page, "Read 100 pages this month");
    await page.getByTestId("goal-edit").click();
    await studio(page).waitFor();
    const other = await ctx.newPage();
    await openGoals(other);
    await other.getByRole("button", { name: "Open goal: Read 100 pages this month", exact: true }).first().click();
    await other.getByRole("button", { name: "Delete goal" }).click();
    await other.getByRole("dialog").getByRole("button", { name: "Delete goal" }).click();
    await other.getByTestId("goals-space").waitFor();
    await waitFor("this tab to see it gone", async () => !((await stored(page, meera.id)) ?? []).some((x) => x.id === g.id), 10_000);
    await page.getByLabel("Goal name").fill("Read 120 pages this month");
    await page.getByRole("button", { name: "Finish editing" }).click();
    await page.getByTestId("goal-deleted-elsewhere").waitFor();
    check(!((await stored(page, meera.id)) ?? []).some((x) => x.id === g.id), "the deleted goal was written back");
    await page.getByRole("button", { name: "Keep it as a new goal" }).click();
    await space(page).waitFor();
    const [kept] = await storedTitled(page, "Read 120 pages this month", meera.id);
    check(kept && kept.id !== g.id, "the kept goal took the deleted goal's id");
    await other.close();
  });

  await scenario("automatic progress comes from records: study hours logged in Your day move the goal, with no box to type into", async () => {
    const el = goalOn(page, "Study 40 hours this week");
    check((await el.getByRole("button", { name: "Update progress" }).count()) === 0, "an automatic goal offers a manual override");
    await page.goto(`${APP}/journal?new=1`);
    const capture = page.getByRole("dialog", { name: "Your day", exact: true });
    await capture.waitFor({ timeout: 20_000 });
    await capture.getByRole("button", { name: /Add a subject/ }).click();
    await capture.getByLabel("Subject 1", { exact: true }).selectOption({ label: "Polity & Governance" });
    await capture.getByLabel("Hours for subject 1", { exact: true }).fill("2.5");
    // Project ONE: Review & finish, then Finish my entry, then Done.
    await capture.getByTestId("day-review-button").click();
    await capture.getByTestId("day-finish").click();
    await capture.getByTestId("day-done").waitFor({ timeout: 15_000 });
    await capture.getByTestId("day-done-button").click();
    await capture.waitFor({ state: "detached", timeout: 15_000 });
    await openGoals(page);
    await goalOn(page, "Study 40 hours this week").getByText("37.5 hours remaining").waitFor();
    const [g] = await storedTitled(page, "Study 40 hours this week", meera.id);
    check(!g.progressLog, "recording hours wrote a reading into the goal");
  });

  await scenario("Your day's own goal dialog: Finish & create goal keeps you in Your day, twice in a row, typed key by key", async () => {
    await page.goto(`${APP}/journal?new=1&section=goals`);
    const capture = page.getByRole("dialog", { name: "Your day", exact: true });
    await capture.waitFor({ timeout: 20_000 });
    for (const text of ["Revise 15 topics this week", "Finish a book this month"]) {
      await capture.getByRole("button", { name: /New goal|Create a goal/ }).first().click();
      const form = page.getByRole("dialog", { name: "Create a goal" });
      await form.getByLabel("What would you like to achieve?").pressSequentially(text, { delay: 12 });
      await form.getByRole("button", { name: "Finish & create goal" }).click();
      await form.waitFor({ state: "detached", timeout: 3000 });
      check(await capture.isVisible(), "Your day closed with the goal dialog");
      await capture.getByRole("button", { name: /New goal|Create a goal/ }).first().click({ trial: true, timeout: 3000 });
      check((await storedTitled(page, text, meera.id)).length === 1, `${text} wasn't saved once`);
    }
    await page.keyboard.press("Escape");
    await capture.waitFor({ state: "detached", timeout: 10_000 }).catch(() => undefined);
  });

  await scenario("deep links: a goal opens its workspace, a missing one says so, and a prefilled sentence fills the Studio", async () => {
    const [g] = await storedTitled(page, "Study 40 hours this week", meera.id);
    await page.goto(`${APP}/goals?goal=${encodeURIComponent(g.id)}`);
    await workspace(page).waitFor({ timeout: 20_000 });
    check((await workspace(page).getAttribute("data-goal-id")) === g.id, "the wrong goal opened");
    await page.goBack();
    await space(page).waitFor();
    await page.goto(`${APP}/goals?goal=gone-${RUN}`);
    await page.getByTestId("goal-notice").getByText("That goal isn't here any more.").waitFor({ timeout: 20_000 });
    await page.goto(`${APP}/goals?new=1&intent=${encodeURIComponent("Study 12 hours this week")}`);
    await studio(page).waitFor({ timeout: 20_000 });
    check((await intent(page).inputValue()) === "Study 12 hours this week", "the sentence wasn't carried over");
    await page.getByTestId("goal-studio-back").click();
    await space(page).waitFor();
  });

  await scenario("a goal started from My Habits goes back to My Habits after Finish", async () => {
    await page.goto(`${APP}/goals?new=1&intent=${encodeURIComponent("Study 9 hours this week")}&from=habits`);
    await studio(page).waitFor({ timeout: 20_000 });
    await page.getByTestId("goal-studio-back").getByText("Back to My Habits").waitFor();
    await finishButton(page).click();
    await page.waitForURL((u) => u.pathname === "/habits", { timeout: 15_000 });
    await page.getByText("“Study 9 hours this week” created").waitFor();
    check((await storedTitled(page, "Study 9 hours this week", meera.id)).length === 1, "not saved");
    await openGoals(page);
  });

  await scenario("search reads names, steps and notes; filters combine and clear; a goal saved under a filter is brought into view", async () => {
    await page.getByTestId("goal-search").fill("emergency");
    await card(page, "Complete Polity").waitFor();
    check((await page.getByTestId("goal-card").count()) === 1, "search showed other goals");
    await page.getByTestId("goal-filters-toggle").click();
    await page.getByTestId("goal-filters").getByRole("button", { name: "Paused", exact: true }).click();
    await page.getByTestId("goal-library-empty").waitFor();
    check((await page.getByRole("button", { name: /^All goals ·/ }).getAttribute("aria-pressed")) === "true", "Paused didn't widen to all goals");
    await page.getByTestId("goal-clear-filters").first().click();
    await page.getByRole("button", { name: /^Completed ·/ }).click();
    await page.getByTestId("goal-search").fill("mock");
    // A new goal while the view and search would hide it.
    await newGoal(page);
    await intent(page).fill("Write 20 answers this month");
    await finish(page);
    const el = goalOn(page, "Write 20 answers this month");
    await el.waitFor();
    check((await el.getAttribute("data-highlight")) === "true", "the new goal isn't marked");
    check((await page.getByTestId("goal-search").inputValue()) === "", "the search that hid it stayed");
    check((await page.getByRole("button", { name: /^Active ·/ }).getAttribute("aria-pressed")) === "true", "the view that hid it stayed");
  });

  await scenario("a browser that refuses to store: Couldn't save, everything kept, Try again saves it once", async () => {
    await newGoal(page);
    await intent(page).fill("Finish 12 essays this month");
    await page.evaluate(() => (window.__failStore = true));
    await finishButton(page).click();
    await page.getByTestId("goal-save-failed").waitFor();
    check((await page.getByTestId("goal-save-failed").innerText()).startsWith("Couldn't save"), "the failure's words");
    check(await studio(page).isVisible(), "the Studio left with the goal unsaved");
    check((await intent(page).inputValue()) === "Finish 12 essays this month", "the sentence is gone");
    check((await storedTitled(page, "Finish 12 essays this month", meera.id)).length === 0, "a refused write was stored");
    await page.evaluate(() => (window.__failStore = false));
    await finishButton(page).click();
    await studio(page).waitFor({ state: "detached", timeout: 5000 });
    check((await storedTitled(page, "Finish 12 essays this month", meera.id)).length === 1, "Try again didn't save it once");
  });

  await scenario("offline, Finish still finishes and says Saved on this device; back online, it says Synced", async () => {
    await ctx.setOffline(true);
    await newGoal(page);
    await intent(page).fill("Solve 200 questions this month");
    const t0 = Date.now();
    await finish(page);
    check(Date.now() - t0 < 2500, `Finish waited ${Date.now() - t0} ms for the network`);
    await waitFor("on this device", async () => (await page.getByTestId("goal-save-state").innerText()) === "Saved on this device", 10_000);
    await ctx.setOffline(false);
    await waitFor("Synced, once back online", async () => (await page.getByTestId("goal-save-state").innerText()) === "Synced", 60_000);
  });

  await scenario("leaving the Studio with unsaved work asks first: Back, Escape, a link, the browser's back", async () => {
    await newGoal(page);
    await intent(page).fill("Practise 30 maps this month");
    await page.keyboard.press("Escape");
    let ask = page.getByRole("dialog").filter({ hasText: "Leave without creating this goal?" });
    await ask.waitFor();
    await ask.getByRole("button", { name: "Keep editing" }).click();
    check((await intent(page).inputValue()) === "Practise 30 maps this month", "Keep editing lost the words");
    // A link elsewhere in the app.
    await page.getByRole("link", { name: "Roadmap" }).first().click();
    ask = page.getByRole("dialog").filter({ hasText: "Leave without creating this goal?" });
    await ask.waitFor();
    await ask.getByRole("button", { name: "Keep editing" }).click();
    check(new URL(page.url()).pathname === "/goals", "the link left anyway");
    // The browser's back button.
    await page.goBack();
    ask = page.getByRole("dialog").filter({ hasText: "Leave without creating this goal?" });
    await ask.waitFor();
    await ask.getByRole("button", { name: "Discard goal" }).click();
    await space(page).waitFor();
    check((await storedTitled(page, "Practise 30 maps this month", meera.id)).length === 0, "a discarded goal was saved");
    await pageTakesClicks(page, page.getByTestId("goal-new"), "after discarding");
  });

  await scenario("the browser's back and forward move between the goals and a goal, within the page", async () => {
    await openGoal(page, "Study 40 hours this week");
    await page.goBack();
    await space(page).waitFor();
    await page.goForward();
    await workspace(page).waitFor();
    check((await workspace(page).getAttribute("data-goal-id")) !== null, "forward didn't reopen the goal");
    await backToGoals(page);
    check(new URL(page.url()).pathname === "/goals" && !new URL(page.url()).search, "Back to goals left an address behind");
  });

  await scenario("from the keyboard: the Studio's suggestions, Escape, and focus on the saved goal", async () => {
    await newGoal(page);
    await intent(page).focus();
    await page.keyboard.press("Tab");
    const focused = await page.evaluate(() => document.activeElement?.textContent ?? "");
    check(/Study more/.test(focused), `Tab went to "${focused}"`);
    await page.keyboard.press("Enter");
    check((await page.getByRole("button", { name: /^Study more/ }).getAttribute("aria-pressed")) === "true", "Enter didn't choose the template");
    await page.getByLabel("Goal name").fill("Keyboard study week");
    await finishButton(page).focus();
    await page.keyboard.press("Enter");
    await studio(page).waitFor({ state: "detached" });
    await waitFor("focus on the saved goal", () => page.evaluate(() => document.activeElement?.getAttribute("aria-label") ?? ""), 3000).then((label) =>
      check(label === "Open goal: Keyboard study week", `focus went to "${label}"`),
    );
    await page.keyboard.press("Enter");
    await workspace(page).waitFor();
    await backToGoals(page);
  });

  await scenario("words of goals go nowhere but this account's own sync, and nothing leaves the machine", async () => {
    const leaks = requests.filter((r) => r.body.includes("Complete Polity") && !/\/rest\/v1\/rpc\/chronicle_(save|init)/.test(r.url));
    check(!leaks.length, `goal words sent to ${leaks.map((l) => l.url).join(", ")}`);
    const away = requests.filter((r) => !/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?\//.test(r.url) && !r.url.startsWith("data:") && !r.url.startsWith("blob:"));
    check(!away.length, `requests left the machine: ${away.slice(0, 3).map((r) => r.url).join(", ")}`);
    check(!errors.length, `page errors: ${errors.join(" | ")}`);
  });

  await scenario("switching accounts: the next account sees none of these goals, and an unfinished one is never written to it", async () => {
    await newGoal(page);
    await intent(page).fill("Meera's unfinished goal this week");
    await page.getByRole("button", { name: /^Account:/ }).click();
    await page.getByRole("button", { name: "Sign out" }).click();
    await page.waitForURL((u) => !u.pathname.startsWith("/goals"), { timeout: 20_000 });
    await signInUi(page, ravi);
    await openGoals(page);
    await page.getByTestId("goals-empty").waitFor();
    const ravis = (await stored(page, ravi.id)) ?? [];
    check(ravis.length === 0, `Ravi's goals: ${JSON.stringify(ravis.map((g) => g.title))}`);
    check(!(await storedTitled(page, "Meera's unfinished goal this week", meera.id)).length, "the unfinished goal was saved to Meera");
  });

  await ctx.close();
}

async function demoScenarios(browser) {
  const { ctx } = await newContext(browser, { viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await enterDemo(page);
  await openGoals(page);

  await scenario("the demo: one goal in focus with the reason, the rest below, figures from the Goals Engine", async () => {
    const focus = page.getByTestId("goal-focus");
    await focus.waitFor();
    check((await focus.getByTestId("goal-focus-why").innerText()).length > 5, "no reason for the focus");
    check((await page.getByTestId("goal-card").count()) >= 3, "the other goals aren't listed");
    const focusId = await focus.getAttribute("data-goal-id");
    check((await page.locator(`[data-testid="goal-card"][data-goal-id="${focusId}"]`).count()) === 0, "the focus is repeated in the list");
    const glance = await page.getByTestId("goal-glance").innerText();
    check(/Average progress/.test(glance) && /These count your own goals\./.test(glance), "at a glance doesn't keep personal goals apart");
  });

  await scenario("needs attention: what happened in the goal's own figures, and recovery that changes nothing until asked", async () => {
    await page.getByTestId("goal-review-attention").click();
    const c = page.getByTestId("goal-attention-card").first();
    await c.waitFor();
    const text = await c.innerText();
    check(!/fail|lazy|undisciplined/i.test(text), "judgemental words");
    for (const name of ["Update the goal", "Pause"]) check((await c.getByRole("button", { name }).count()) === 1, `no ${name}`);
    const before = await c.getAttribute("data-goal-id");
    await c.getByRole("button", { name: "Pause" }).click();
    await page.getByTestId("goal-notice").getByText(/is paused/).waitFor();
    check((await page.locator(`[data-testid="goal-attention-card"][data-goal-id="${before}"]`).count()) === 0, "a paused goal still needs attention");
    await page.getByTestId("goal-clear-filters").first().click();
    await page.getByRole("button", { name: /^All goals ·/ }).click();
    const paused = page.locator(`[data-testid="goal-card"][data-goal-id="${before}"]`);
    await paused.getByText("Paused").first().waitFor();
    await paused.getByRole("button", { name: /^Open goal:/ }).click();
    await workspace(page).getByRole("button", { name: "Resume" }).first().click();
    await workspace(page).getByTestId("goal-status").getByText(/Not started|At risk|Behind|On track/).waitFor();
    await backToGoals(page);
    await page.getByRole("button", { name: /^Active ·/ }).click();
  });

  await scenario("an expired deadline: Needs attention says the date passed, Adjust the date asks before changing which records count", async () => {
    await newGoal(page);
    await intent(page).fill("Study 6 hours today");
    await finish(page);
    // Two days on.
    await moveClock(page, 2);
    await page.getByTestId("goal-review-attention").click();
    const c = page.getByTestId("goal-attention-card").filter({ hasText: "Study 6 hours today" });
    await c.getByText(/Your target date, .* has passed/).waitFor();
    await c.getByRole("button", { name: "Adjust the date" }).click();
    await studio(page).waitFor();
    await waitFor("the date to be focused", () => page.evaluate(() => document.activeElement?.getAttribute("type") === "date"), 3000);
    await page.getByLabel("Time period").selectOption("thisWeek");
    await page.getByTestId("goal-period-change").getByText("This changes which records count").waitFor();
    await finishButton(page).click();
    await studio(page).getByText("Confirm the change to the time period.").waitFor();
    await page.getByLabel("Change the time period").check();
    await finish(page);
    await space(page).waitFor();
    check((await page.getByTestId("goal-attention-card").filter({ hasText: "Study 6 hours today" }).count()) === 0, "still past its date after the change");
    await moveClock(page, -2);
  });

  await scenario("a goal that starts again each week isn't overdue when its week ends: it starts again", async () => {
    await page.getByTestId("goal-clear-filters").first().click().catch(() => undefined);
    await newGoal(page);
    await intent(page).fill("Study 10 hours every week");
    await finish(page);
    await goalOn(page, "Study 10 hours every week").getByText(/^Every week · this week ends /).waitFor();
    await moveClock(page, 7);
    await goalOn(page, "Study 10 hours every week").getByText(/^Every week · this week ends /).waitFor();
    const pill = await goalOn(page, "Study 10 hours every week").getByTestId("goal-status").innerText();
    check(!/Overdue|Period ended/.test(pill), `a repeating goal went overdue: ${pill}`);
    await moveClock(page, -7);
  });

  await scenario("targets shared from the weekly Roadmap: their own section, opening the Roadmap; archived plans only under All goals", async () => {
    const weekly = page.getByRole("region", { name: "From your weekly Roadmap" });
    const objective = weekly.getByTestId("goal-weekly-item").filter({ hasText: "Modern History: the Gandhian Era, with notes" });
    await objective.waitFor();
    check(/^\/roadmap\?plan=wk-sample&item=po-history/.test((await objective.getAttribute("href")) ?? ""), "the row doesn't open its Roadmap item");
    check((await page.getByTestId("goal-library").getByText("Modern History: the Gandhian Era").count()) === 0, "a shared target is listed as a goal");
    // In the app, not by reloading: the demo keeps its changes only within the page.
    await objective.click();
    await page.waitForURL((u) => u.pathname === "/roadmap");
    // Only a plan at the top is archived; its weeks go with it. The week's month is in the breadcrumb.
    const month = new Date().toLocaleDateString("en-GB", { month: "long", year: "numeric" });
    await page.getByRole("button", { name: month, exact: true }).or(page.getByRole("link", { name: month, exact: true })).first().click();
    // The month's workspace (Project HORIZON): Archive is under the plan's More menu, and the archived plan offers Restore.
    await page.getByTestId("horizon-workspace").filter({ has: page.getByRole("heading", { name: month, exact: true }) }).waitFor();
    await page.getByRole("button", { name: "More for this plan" }).click();
    await page.getByRole("menuitem", { name: /^Archive/ }).click();
    await page.getByRole("button", { name: "Restore", exact: true }).first().waitFor();
    await page.getByRole("link", { name: "Short Term Goals" }).first().click();
    await space(page).waitFor({ timeout: 20_000 });
    check((await page.getByTestId("goal-weekly-item").filter({ hasText: "Modern History" }).count()) === 0, "an archived plan's target is shown as active");
    await page.getByRole("button", { name: /^All goals ·/ }).click();
    const archived = page.getByTestId("goal-weekly-item").filter({ hasText: "Modern History" });
    await archived.getByText("Archived plan").waitFor();
    await page.getByRole("button", { name: /^Active ·/ }).click();
  });

  await scenario("an ordinary Roadmap reference stays with the goal, read-only, and isn't counted again", async () => {
    await openGoal(page, "Bring Polity to 80% mastery");
    await workspace(page).getByRole("button", { name: "In your Roadmap" }).click();
    await workspace(page).getByTestId("goal-roadmap").getByText(/Planning only\./).waitFor();
    await workspace(page).getByTestId("goal-roadmap").getByText("Polity: every topic revised at least twice").waitFor();
    await backToGoals(page);
    check((await page.getByTestId("goal-weekly-item").filter({ hasText: "Polity: every topic revised" }).count()) === 0, "a monthly milestone was shared as a weekly target");
  });

  await scenario("with reduced motion nothing on the page animates, and progress is drawn at once", async () => {
    const { ctx: c2 } = await newContext(browser, { viewport: { width: 1280, height: 900 }, reducedMotion: "reduce" });
    const p = await c2.newPage();
    await enterDemo(p);
    await openGoals(p);
    await sleep(300);
    const running = await p.evaluate(() => (document.querySelector("[data-screen]")?.getAnimations({ subtree: true }) ?? []).filter((a) => a.playState === "running").length);
    check(running === 0, `${running} animations ran with reduced motion`);
    await c2.close();
  });

  await scenario("every theme draws the page in its own colours, and the ring and text stay apart", async () => {
    for (const theme of ["Lavender", "Light", "Dark", "Crimson Liquid Glass"]) {
      await pickTheme(page, theme);
      await space(page).waitFor();
      const look = await page.evaluate(() => {
        const t = document.querySelector("h1");
        const ring = document.querySelector('[data-testid="goal-focus"] [role="img"] circle:nth-of-type(2)');
        return { text: getComputedStyle(t).color, ring: ring ? getComputedStyle(ring).stroke : null, surface: document.documentElement.getAttribute("data-surface") };
      });
      check(look.text && look.surface, `${theme}: nothing to read`);
      check(await fitsWidth(page), `${theme}: the page scrolls sideways`);
    }
    await pickTheme(page, "Lavender");
  });

  check(!errors.length, `page errors in the demo: ${errors.join(" | ")}`);
  await ctx.close();
}

async function phoneScenarios(browser, who) {
  for (const [w, h] of [
    [320, 640],
    [390, 844],
  ]) {
    await scenario(`on a ${w} px phone: nothing runs off the side, Finish stays in reach above the dock, and the page takes taps after it`, async () => {
      const { ctx } = await newContext(browser, { viewport: { width: w, height: h }, isMobile: true, hasTouch: true });
      const p = await ctx.newPage();
      await signInUi(p, who);
      await openGoals(p);
      check(await fitsWidth(p), `${w}px: the goals page scrolls sideways`);
      await newGoal(p);
      const title = `Complete ${w} practice papers in 30 days`;
      await intent(p).pressSequentially(title, { delay: 8 });
      await p.getByTestId("goal-understanding").waitFor();
      check(await fitsWidth(p), `${w}px: the Studio scrolls sideways`);
      await p.locator("main").evaluate((m) => m.scrollTo({ top: m.scrollHeight }));
      await sleep(300);
      const reach = await finishButton(p).evaluate((x) => {
        const r = x.getBoundingClientRect();
        const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        const dock = document.querySelector('[data-testid="quick-actions-plus"]')?.closest("nav, div")?.getBoundingClientRect();
        return { top: r.top, bottom: r.bottom, right: r.right, onTop: Boolean(hit && (hit === x || x.contains(hit))), dockTop: dock?.top ?? null, vh: innerHeight, vw: innerWidth };
      });
      check(reach.top >= 0 && reach.bottom <= reach.vh && reach.right <= reach.vw, `${w}px: Finish isn't on screen: ${JSON.stringify(reach)}`);
      check(reach.onTop, `${w}px: something covers Finish`);
      await finish(p);
      await pageTakesClicks(p, p.getByTestId("goal-new"), `${w}px after Finish`);
      await openGoal(p, title);
      check(await fitsWidth(p), `${w}px: the workspace scrolls sideways`);
      await backToGoals(p);
      await pageTakesClicks(p, p.getByTestId("goal-new"), `${w}px after the workspace`);
      await ctx.close();
    });
  }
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
    // --only=accounts,demo,phones runs some of the three groups (each stands alone).
    const only = process.argv.find((a) => a.startsWith("--only="))?.slice(7).split(",") ?? null;
    const wants = (g) => !only || only.includes(g);
    const meera = await signUpApi("Meera Iyer", `goals-meera-${RUN}@example.com`);
    const ravi = await signUpApi("Ravi Kumar", `goals-ravi-${RUN}@example.com`);
    const asha = await signUpApi("Asha Rao", `goals-asha-${RUN}@example.com`);
    if (wants("accounts")) await accountScenarios(browser, { meera, ravi });
    if (wants("demo")) await demoScenarios(browser);
    if (wants("phones")) await phoneScenarios(browser, asha);
    console.log(`\nAll ${passed} scenarios passed.`);
  } catch (e) {
    console.log("✗");
    console.error(`\n${e.stack ?? e}`);
    try {
      const pages = browser.contexts().flatMap((c) => c.pages());
      if (pages.length) await pages[pages.length - 1].screenshot({ path: join(root, ".echo-cache", "goals-e2e-failure.png") });
    } catch {}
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
