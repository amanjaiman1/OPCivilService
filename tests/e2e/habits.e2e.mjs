#!/usr/bin/env node
/**
 * My Habits (Project RHYTHM) in a real browser, against the local mock
 * Supabase, signed in as throwaway synthetic accounts, and in the interactive
 * demo (synthetic data, held in the tab only). Covers:
 *
 *   the empty page and its examples (which never save); a first habit typed
 *   key by key and Finish; the page taking clicks after every Finish, journey
 *   and dialog (the PR #100 invisible overlay); repeated Finish (one habit);
 *   the INTENT Engine's reading and its one question ("how often?"); manual,
 *   automatic and hybrid habits; chosen days and rest days; days per week
 *   versus a weekly total; a changed week start; Daily Capture's records and
 *   check-ins, a record changed and cleared; corrections (done, missed, an
 *   amount) and handing a day back; streaks and consistency; pause, archive,
 *   restore and delete; edits under the same id that write only what changed,
 *   on top of a check-in made in another tab, and a habit deleted elsewhere;
 *   storage refused and Try again; offline and reconnect; an account switch;
 *   deep links; the browser's back and forward; the keyboard; a revision
 *   counted once; the walkthrough, which saves nothing; reduced motion; every
 *   theme; and phones from 320 px, with Finish in reach.
 *
 *     npx playwright install chromium        # once
 *     npm run test:e2e:habits                 # builds against the mock, then runs
 *     npm run test:e2e:habits -- --no-build   # reuse the last build
 *     npm run test:e2e:habits -- --no-build --only=accounts,demo,phones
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
const PASSWORD = `Habits-${Date.now()}!`;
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
const isoOf = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const today = () => isoOf(new Date());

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

/** Through the real screens. Onboarding's three starting habits are turned off, for an empty My Habits. */
async function signInUi(page, who, next = "/habits") {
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
    await page.getByText("Habits to track").waitFor();
    const chosen = page.locator("fieldset").filter({ hasText: "Habits to track" }).locator('button[aria-pressed="true"]');
    while (await chosen.count()) await chosen.first().click();
    await page.getByRole("button", { name: "Start my chronicle" }).click();
  }
  const prompt = page.getByTestId("sleep-prompt");
  if (await prompt.waitFor({ timeout: 4000 }).then(() => true, () => false)) {
    await prompt.getByRole("button", { name: "Skip for today" }).click();
    await prompt.waitFor({ state: "detached" });
  }
  await page.getByRole("button", { name: /^Account:/ }).waitFor({ timeout: 30_000 });
}

/** A context with the walkthroughs off, every request recorded, and a switch that makes this browser refuse to store the account's data. */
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

/* ── My Habits ─────────────────────────────────────────────────── */

const space = (p) => p.getByTestId("habits-space");
const studio = (p) => p.getByTestId("habit-studio");
const journey = (p) => p.getByTestId("habit-journey");
const intent = (p) => p.getByLabel("What would you like to do consistently?");
const finishButton = (p) => p.getByTestId("habit-finish");
const openButton = (p, name) => p.getByRole("button", { name: `Open habit: ${name}`, exact: true });
/** One of today's rows. */
const row = (p, name) => p.getByTestId("rhythm-row").filter({ has: openButton(p, name) });
const cardOf = (p, name) => p.getByTestId("rhythm-card").filter({ has: openButton(p, name) });
const restOf = (p, name) => p.getByTestId("rhythm-rest").filter({ has: openButton(p, name) });

async function openHabits(p) {
  await p.goto(`${APP}/habits`);
  await p.getByRole("heading", { level: 1, name: "My Habits", exact: true }).waitFor({ timeout: 30_000 });
  await space(p).waitFor();
}
async function newHabit(p) {
  const first = p.getByTestId("habit-first");
  if (await first.isVisible().catch(() => false)) await first.click();
  else await p.getByTestId("habit-new").click();
  await studio(p).waitFor();
}
async function finish(p) {
  await finishButton(p).click();
  await studio(p).waitFor({ state: "detached", timeout: 5000 });
}
async function openHabit(p, name) {
  await openButton(p, name).first().click();
  await journey(p).waitFor();
}
async function backToHabits(p) {
  await p.getByTestId("habit-journey-back").click();
  await space(p).waitFor();
}
/** The account's habits as this browser stores them (the app's own key). */
const stored = (p, accountId) =>
  p.evaluate((id) => {
    const key = id ? `upsc-chronicle-store:${id}` : Object.keys(localStorage).find((k) => k.startsWith("upsc-chronicle-store:"));
    const raw = key ? localStorage.getItem(key) : null;
    return raw ? JSON.parse(raw).state : null;
  }, accountId ?? null);
const storedHabits = async (p, id) => (await stored(p, id))?.habits ?? [];
const storedNamed = async (p, name, id) => (await storedHabits(p, id)).filter((h) => h.name === name);

/** Nothing over the page takes its clicks: no dialog left, the body scrolls, and the control is on top. */
async function pageTakesClicks(p, target, why) {
  await target.waitFor();
  await target.scrollIntoViewIfNeeded();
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

/** Your day's Review & finish, then Finish my entry and Done (Project ONE); with nothing changed, it just closes. */
async function finishDay(capture) {
  const review = capture.getByTestId("day-review-button");
  if (await review.isDisabled()) {
    await capture.getByRole("button", { name: "Close", exact: true }).first().click();
  } else {
    await review.click();
    await capture.getByTestId("day-finish").click();
    await capture.getByTestId("day-done").waitFor({ timeout: 15_000 });
    await capture.getByTestId("day-done-button").click();
  }
  await capture.waitFor({ state: "detached", timeout: 15_000 });
}

/** Study hours for today through Your day (Daily Capture), as a student records them. */
async function recordStudy(p, hours) {
  await p.goto(`${APP}/journal?new=1`);
  const capture = p.getByRole("dialog", { name: "Your day", exact: true });
  await capture.waitFor({ timeout: 20_000 });
  const field = capture.getByLabel("Hours for subject 1", { exact: true });
  if (!(await field.isVisible().catch(() => false))) await capture.getByRole("button", { name: /Add a subject/ }).click();
  // The first row starts with no subject chosen: hours without one aren't recorded.
  const subject = capture.getByLabel("Subject 1", { exact: true });
  if (!(await subject.inputValue())) await subject.selectOption({ label: "Polity & Governance" });
  await field.fill(String(hours));
  await finishDay(capture);
}

/* ── the scenarios ─────────────────────────────────────────────── */

async function accountScenarios(browser, { meera, ravi }) {
  const { ctx, requests } = await newContext(browser, { viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await signInUi(page, meera);
  await openHabits(page);

  await scenario("an empty account: one welcome, one action, examples that fill the Studio in and never save", async () => {
    const empty = page.getByTestId("rhythm-empty");
    await empty.waitFor();
    const text = await empty.innerText();
    check(text.includes("Consistency begins with one small action."), "the welcome's words");
    check((await page.getByTestId("habit-new").count()) === 0, "two primary actions on the empty page");
    await page.getByRole("button", { name: "Build my first habit" }).waitFor();
    check((await page.getByTestId("habit-example").count()) === 5, "five examples");
    await page.getByTestId("habit-example").filter({ hasText: "Read the newspaper every morning" }).click();
    await studio(page).waitFor();
    check((await intent(page).inputValue()) === "Read the newspaper every morning", "the example didn't fill the sentence in");
    await page.getByTestId("habit-understanding").getByText("You check it off").waitFor();
    check((await storedHabits(page, meera.id)).length === 0, "an example saved a habit");
    // Nothing changed since it opened: Back leaves without asking.
    await page.getByTestId("habit-studio-back").click();
    await page.getByTestId("rhythm-empty").waitFor();
    check((await storedHabits(page, meera.id)).length === 0, "leaving saved a habit");
  });

  await scenario("a first habit typed key by key: Finish & build habit saves it once, returns, marks it, and the page takes clicks (PR #100)", async () => {
    await newHabit(page);
    check((await studio(page).getAttribute("data-mode")) === "new", "not the new-habit Studio");
    await intent(page).pressSequentially("Study for 6 hours every day", { delay: 15 });
    const understood = page.getByRole("list", { name: "What DoOrDie understood" });
    for (const label of ["Study", "6 hours", "Every day"]) await understood.getByText(label, { exact: true }).waitFor();
    const reading = await page.getByTestId("habit-understanding").innerText();
    check(/Study at least 6 hours\./.test(reading) && /Every day\./.test(reading) && /Updates from Daily Journal\./.test(reading), `the Studio read it as: ${reading}`);
    await page.getByText(/When you reach 6 hours, this habit is complete/).waitFor();
    await finish(page);
    await space(page).waitFor();
    check(new URL(page.url()).pathname === "/habits" && !new URL(page.url()).search, `the address after Finish: ${page.url()}`);
    const [h] = await storedNamed(page, "Study for 6 hours every day", meera.id);
    check(h && h.source === "journal" && h.metric === "studyHours" && h.target === 6 && h.schedule?.kind === "daily", `saved as ${JSON.stringify(h)}`);
    check(!Object.keys(h.log ?? {}).length, "building the habit checked it off");
    const r = row(page, "Study for 6 hours every day");
    check((await r.getAttribute("data-state")) === "notRecorded", `the new habit says ${await r.getAttribute("data-state")}`);
    check((await r.getAttribute("data-highlight")) === "true", "the saved habit isn't marked");
    check((await r.getByTestId("habit-check").count()) === 0, "an automatic habit has a check button");
    await r.getByTestId("habit-source-link").waitFor();
    const note = page.getByTestId("habit-save-note");
    check((await note.innerText()).includes("“Study for 6 hours every day” is ready."), "no confirmation");
    const state = await page.getByTestId("habit-save-state").innerText();
    check(["Saved on this device", "Waiting to sync", "Synced"].includes(state), `the save state said "${state}"`);
    await waitFor("Synced", async () => (await page.getByTestId("habit-save-state").innerText()) === "Synced", 25_000);
    await pageTakesClicks(page, page.getByTestId("habit-new"), "after the first Finish");
  });

  await scenario("a second habit straight away, then into a journey and back, five times: nothing is left over the page", async () => {
    await newHabit(page);
    await intent(page).pressSequentially("Read the newspaper every morning", { delay: 12 });
    await page.getByText("Simply check it off when you're done").waitFor();
    await finish(page);
    await pageTakesClicks(page, openButton(page, "Study for 6 hours every day").first(), "after the second Finish");
    check((await row(page, "Read the newspaper every morning").getAttribute("data-state")) === "checkIn", "the manual habit isn't ready for a check-in");
    for (let i = 0; i < 5; i++) {
      await openHabit(page, i % 2 ? "Read the newspaper every morning" : "Study for 6 hours every day");
      await backToHabits(page);
    }
    await pageTakesClicks(page, page.getByTestId("habit-new"), "after opening and closing journeys");
    check(errors.length === 0, `page errors: ${errors.join(" | ")}`);
  });

  await scenario("pressing Finish again and again keeps one habit", async () => {
    await newHabit(page);
    await intent(page).fill("Meditate for 10 minutes every morning");
    await page.getByTestId("habit-understanding").waitFor();
    await finishButton(page).evaluate((b) => {
      for (let i = 0; i < 4; i++) b.click();
    });
    await studio(page).waitFor({ state: "detached", timeout: 5000 });
    await sleep(300);
    const list = await storedNamed(page, "Meditate for 10 minutes every morning", meera.id);
    check(list.length === 1, `${list.length} habits were saved`);
  });

  await scenario("one question when it's needed: how often? Days per week is not a weekly total", async () => {
    await newHabit(page);
    await intent(page).fill("Exercise for 30 minutes");
    await page.getByText("Choose how often you'd like to do it.").waitFor();
    check((await page.getByTestId("habit-understanding").innerText()).includes("Not chosen yet"), "the reading claims a schedule");
    await finishButton(page).click();
    await page.getByText("Choose how often.").waitFor();
    check(await studio(page).isVisible(), "it saved without a schedule");
    await page.getByLabel("A few days each week").check();
    await page.getByLabel("Days each week", { exact: true }).selectOption("3");
    await page.getByTestId("habit-understanding").getByText("3 days a week.").waitFor();
    await finish(page);
    const [ex] = await storedNamed(page, "Exercise for 30 minutes", meera.id);
    check(ex.schedule?.kind === "weekly" && ex.schedule.timesPerWeek === 3, `schedule ${JSON.stringify(ex.schedule)}`);
    check((await row(page, "Exercise for 30 minutes").getAttribute("data-state")) === "weekly", "a weekly habit isn't said as this week so far");
    await row(page, "Exercise for 30 minutes").getByText(/0 of 3 days this week/).waitFor();
    // A total each week: the hours add up, on any days, and there's nothing to tick.
    await newHabit(page);
    await intent(page).fill("Study 40 hours a week");
    await page.getByTestId("habit-understanding").getByText("Each week, in total.").waitFor();
    await page.getByText(/A total each week adds up what you record on any days/).waitFor();
    await finish(page);
    const [total] = await storedNamed(page, "Study 40 hours a week", meera.id);
    check(total.schedule?.kind === "weeklyTotal" && total.target === 40, `saved as ${JSON.stringify(total)}`);
    const tr = row(page, "Study 40 hours a week");
    await tr.getByText(/of 40 h this week/).waitFor();
    check((await tr.getByTestId("habit-check").count()) === 0, "a weekly total has a check button");
  });

  await scenario("chosen days: a day it isn't due is a rest day, said as such, with the next day it's due", async () => {
    const todayDow = new Date().getDay();
    await newHabit(page);
    await intent(page).fill("Write one answer every day");
    await page.getByTestId("habit-understanding").waitFor();
    await page.getByLabel("Selected days").check();
    const names = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
    // Due on every day but today.
    for (let d = 0; d < 7; d++) {
      const pick = page.getByRole("button", { name: names[d], exact: true });
      const on = (await pick.getAttribute("aria-pressed")) === "true";
      if (on !== (d !== todayDow)) await pick.click();
    }
    await page.getByLabel("Habit name").fill("Answer writing");
    await finish(page);
    const rest = restOf(page, "Answer writing");
    await rest.waitFor();
    check((await rest.getAttribute("data-reason")) === "rest", "not a rest day");
    await rest.getByText(/Rest day · next /).waitFor();
    check((await row(page, "Answer writing").count()) === 0, "a rest day is in today's list");
  });

  await scenario("a manual check-in: one press, a check drawn, Done today, and a press to take it back", async () => {
    const name = "Read the newspaper every morning";
    const r = row(page, name);
    await r.getByRole("button", { name: `Mark ${name} as done today` }).click();
    await waitFor("the check-in stored", async () => (await storedNamed(page, name, meera.id))[0]?.log?.[today()] === true);
    await page.getByTestId("rhythm-done").getByRole("button", { name: `Open habit: ${name}`, exact: true }).waitFor({ timeout: 5000 });
    check((await page.getByTestId("rhythm-done").locator(`[data-habit-id]`).filter({ has: openButton(page, name) }).getAttribute("data-state")) === "doneChecked", "not said as checked off");
    const ring = page.getByTestId("rhythm-ring");
    check(Number(await ring.getAttribute("data-done")) >= 1, "the Rhythm Ring didn't count it");
    await page.getByRole("button", { name: `Untick ${name} for today` }).click();
    await waitFor("the check-in taken back", async () => !(await storedNamed(page, name, meera.id))[0]?.log?.[today()]);
    await row(page, name).getByRole("button", { name: `Mark ${name} as done today` }).waitFor();
  });

  await scenario("a hybrid habit: it reads Daily Journal, and can also be marked done yourself, said in words", async () => {
    await openHabit(page, "Study for 6 hours every day");
    await page.getByTestId("habit-edit").click();
    await studio(page).waitFor();
    check((await studio(page).getAttribute("data-mode")) === "edit", "not the edit Studio");
    check((await intent(page).count()) === 0, "editing showed the creation question");
    await page.getByText("Let me also mark it done myself").click();
    await page.getByRole("button", { name: "Finish editing" }).click();
    await journey(page).waitFor();
    const [h] = await storedNamed(page, "Study for 6 hours every day", meera.id);
    check(h.allowManual === true, "not hybrid");
    await backToHabits(page);
    const r = row(page, "Study for 6 hours every day");
    await r.getByRole("button", { name: "Mark Study for 6 hours every day done myself today" }).click();
    await waitFor("marked done", async () => (await storedNamed(page, "Study for 6 hours every day", meera.id))[0]?.log?.[today()] === true);
    await page.getByRole("button", { name: "Untick Study for 6 hours every day for today" }).click();
    await waitFor("unticked", async () => !(await storedNamed(page, "Study for 6 hours every day", meera.id))[0]?.log?.[today()]);
  });

  await scenario("records do the work: hours in Daily Capture complete the habit; changing and clearing them moves it back", async () => {
    await recordStudy(page, 6.5);
    await openHabits(page);
    await waitFor("done from the journal", async () => (await page.getByTestId("rhythm-done").locator("[data-habit-id]").filter({ has: openButton(page, "Study for 6 hours every day") }).getAttribute("data-state").catch(() => null)) === "doneAuto");
    await page.getByTestId("rhythm-done").getByText("6.5 h of 6 h").waitFor().catch(async () => page.getByTestId("rhythm-done").getByText(/6\.5 h/).waitFor());
    await row(page, "Study 40 hours a week").getByText(/6\.5 h of 40 h this week/).waitFor();
    const [h] = await storedNamed(page, "Study for 6 hours every day", meera.id);
    check(!h.log?.[today()], "a record wrote a check-in into the habit");
    await recordStudy(page, 2);
    await openHabits(page);
    const r = row(page, "Study for 6 hours every day");
    await waitFor("partly done after the change", async () => (await r.getAttribute("data-state").catch(() => null)) === "partial");
    await r.getByText("2 h of 6 h").waitFor();
    await recordStudy(page, 0);
    await openHabits(page);
    await waitFor("not recorded once cleared", async () => (await row(page, "Study for 6 hours every day").getAttribute("data-state").catch(() => null)) === "notRecorded");
  });

  await scenario("corrections: mark done, mark missed, a corrected amount, and clearing hands the day back; the record never changes", async () => {
    await recordStudy(page, 3);
    await openHabits(page);
    const journalBefore = JSON.stringify((await stored(page, meera.id)).journal.find((e) => e.date === today()));
    await openHabit(page, "Study for 6 hours every day");
    const dayPanel = page.getByTestId("habit-day");
    await dayPanel.getByText("Your Daily Journal record stays exactly as it is.").waitFor();
    await dayPanel.getByRole("button", { name: "Mark done", exact: true }).click();
    await dayPanel.getByTestId("habit-override").waitFor();
    await page.getByTestId("habit-journey-state").getByText(/Marked done/).waitFor();
    await dayPanel.getByRole("button", { name: "Clear correction" }).click();
    await waitFor("handed back", async () => !(await storedNamed(page, "Study for 6 hours every day", meera.id))[0]?.overrides);
    await dayPanel.getByRole("button", { name: "Mark missed" }).click();
    await waitFor("marked missed", async () => (await storedNamed(page, "Study for 6 hours every day", meera.id))[0]?.overrides?.[today()]?.kind === "missed");
    await dayPanel.getByRole("button", { name: "Clear correction" }).click();
    await dayPanel.getByRole("button", { name: "Correct the amount" }).click();
    await dayPanel.getByLabel(/Amount for this day/).fill("5");
    await dayPanel.getByRole("button", { name: "Save amount" }).click();
    await waitFor("the amount corrected", async () => (await storedNamed(page, "Study for 6 hours every day", meera.id))[0]?.overrides?.[today()]?.value === 5);
    await page.getByTestId("habit-journey-state").getByText(/5 h of 6 h/).waitFor();
    await dayPanel.getByRole("button", { name: "Clear correction" }).click();
    await page.getByTestId("habit-journey-state").getByText(/3 h of 6 h/).waitFor();
    const journalAfter = JSON.stringify((await stored(page, meera.id)).journal.find((e) => e.date === today()));
    check(journalAfter === journalBefore, "a correction changed the journal day");
    await backToHabits(page);
  });

  await scenario("streaks and consistency come from the days as kept: today counts once it's kept, and not before", async () => {
    const name = "Read the newspaper every morning";
    await openHabit(page, name);
    const figures = () => page.locator("main dl").first().innerText();
    let f = await figures();
    check(/Current streak\s*0\s*days/.test(f) && /Last 30 days\s*–\s*nothing due yet/.test(f), `before the check-in: ${f}`);
    await page.getByTestId("habit-journey-check").click();
    await waitFor("today kept", async () => (await storedNamed(page, name, meera.id))[0]?.log?.[today()] === true);
    await waitFor("the figures to follow", async () => /Current streak\s*1\s*day/.test(await figures()));
    f = await figures();
    check(/Best streak\s*1\s*day/.test(f) && /100%\s*1 of 1 days/.test(f), `after the check-in: ${f}`);
    // Today's mark in the month says so, in words.
    await page.getByTestId("rhythm-month").locator('button[aria-label$=": Kept"]').first().waitFor();
    await backToHabits(page);
    await cardOf(page, name).getByText("1 of 1 day kept").waitFor();
  });

  await scenario("pause, resume, archive, restore and delete, each said plainly; deleting asks first and leaves records alone", async () => {
    await openHabit(page, "Meditate for 10 minutes every morning");
    await page.getByTestId("habit-settings").getByRole("button", { name: "Settings" }).click();
    await page.getByTestId("habit-settings").getByRole("button", { name: "Pause" }).click();
    await page.getByTestId("habit-journey-state").getByText(/Paused\./).waitFor();
    await backToHabits(page);
    await restOf(page, "Meditate for 10 minutes every morning").getByText("Paused").waitFor();
    await openHabit(page, "Meditate for 10 minutes every morning");
    await page.getByTestId("habit-journey-today").getByRole("button", { name: "Resume" }).click();
    await backToHabits(page);
    await row(page, "Meditate for 10 minutes every morning").waitFor();
    await openHabit(page, "Meditate for 10 minutes every morning");
    await page.getByTestId("habit-settings").getByRole("button", { name: "Settings" }).click();
    await page.getByTestId("habit-settings").getByRole("button", { name: "Archive" }).click();
    await space(page).waitFor();
    await page.getByTestId("habit-notice").getByText(/archived/).waitFor();
    check((await row(page, "Meditate for 10 minutes every morning").count()) === 0, "an archived habit is in today's list");
    await page.getByTestId("rhythm-archived-toggle").click();
    await page.getByTestId("rhythm-archived").getByRole("button", { name: "Restore" }).click();
    await row(page, "Meditate for 10 minutes every morning").waitFor();
    const journalBefore = JSON.stringify((await stored(page, meera.id)).journal);
    await openHabit(page, "Meditate for 10 minutes every morning");
    await page.getByTestId("habit-settings").getByRole("button", { name: "Settings" }).click();
    await page.getByTestId("habit-settings").getByRole("button", { name: "Delete" }).click();
    const ask = page.getByRole("dialog").filter({ hasText: "Delete “Meditate for 10 minutes every morning”?" });
    await ask.getByRole("button", { name: "Delete habit" }).click();
    await space(page).waitFor();
    check(!(await storedNamed(page, "Meditate for 10 minutes every morning", meera.id)).length, "not deleted");
    check(JSON.stringify((await stored(page, meera.id)).journal) === journalBefore, "deleting a habit changed the journal");
    await pageTakesClicks(page, page.getByTestId("habit-new"), "after deleting");
  });

  await scenario("an edit keeps the id and history, and writes only what changed: everything else stays exactly as stored", async () => {
    const [before] = await storedNamed(page, "Exercise for 30 minutes", meera.id);
    await openHabit(page, "Exercise for 30 minutes");
    await page.getByTestId("habit-edit").click();
    await studio(page).waitFor();
    await page.getByLabel("Habit name").fill("Exercise, 30 minutes");
    await page.getByRole("button", { name: "Finish editing" }).click();
    await journey(page).waitFor();
    const [after] = await storedNamed(page, "Exercise, 30 minutes", meera.id);
    check(after.id === before.id, "the id changed");
    const { name: _a, ...restBefore } = before;
    const { name: _b, ...restAfter } = after;
    check(JSON.stringify(restAfter) === JSON.stringify(restBefore), `other fields changed:\n${JSON.stringify(restBefore)}\n${JSON.stringify(restAfter)}`);
    // Finish with nothing changed: nothing is written.
    await page.getByTestId("habit-edit").click();
    await studio(page).waitFor();
    await page.getByRole("button", { name: "Finish editing" }).click();
    await journey(page).waitFor();
    check(JSON.stringify((await storedNamed(page, "Exercise, 30 minutes", meera.id))[0]) === JSON.stringify(after), "an unchanged edit wrote the habit");
    await backToHabits(page);
  });

  await scenario("an edit is written on top of a check-in made in another tab meanwhile, not over it", async () => {
    const name = "Read the newspaper every morning";
    await openHabit(page, name);
    await page.getByTestId("habit-edit").click();
    await studio(page).waitFor();
    const other = await ctx.newPage();
    await openHabits(other);
    // Today is kept (the streak scenario): untick it there.
    await other.getByRole("button", { name: `Untick ${name} for today` }).click();
    await waitFor("the other tab's untick here", async () => !(await storedNamed(page, name, meera.id))[0]?.log?.[today()], 10_000);
    await sleep(500);
    await page.getByLabel("Habit name").fill("Read the paper every morning");
    await page.getByRole("button", { name: "Finish editing" }).click();
    await journey(page).waitFor();
    const [h] = await storedNamed(page, "Read the paper every morning", meera.id);
    check(h && !h.log?.[today()], `the other tab's change was written over: ${JSON.stringify(h?.log)}`);
    await other.close();
    await backToHabits(page);
  });

  await scenario("a habit deleted in another tab while being edited isn't written back; the edit can be kept as a new habit", async () => {
    const [h] = await storedNamed(page, "Answer writing", meera.id);
    await openHabit(page, "Answer writing");
    await page.getByTestId("habit-edit").click();
    await studio(page).waitFor();
    const other = await ctx.newPage();
    await openHabits(other);
    await other.getByRole("button", { name: "Open habit: Answer writing", exact: true }).first().click();
    await other.getByTestId("habit-settings").getByRole("button", { name: "Settings" }).click();
    await other.getByTestId("habit-settings").getByRole("button", { name: "Delete" }).click();
    await other.getByRole("dialog").getByRole("button", { name: "Delete habit" }).click();
    await waitFor("this tab to see it gone", async () => !(await storedHabits(page, meera.id)).some((x) => x.id === h.id), 10_000);
    await page.getByLabel("Habit name").fill("Answer writing practice");
    await page.getByRole("button", { name: "Finish editing" }).click();
    await page.getByTestId("habit-deleted-elsewhere").waitFor();
    check(!(await storedHabits(page, meera.id)).some((x) => x.id === h.id), "the deleted habit was written back");
    await page.getByRole("button", { name: "Keep it as a new habit" }).click();
    await space(page).waitFor();
    const [kept] = await storedNamed(page, "Answer writing practice", meera.id);
    check(kept && kept.id !== h.id, "the kept habit took the deleted one's id");
    await other.close();
  });

  await scenario("Your day's check-off is the same check-in: ticked there, it's done here, with nothing entered twice", async () => {
    const name = "Read the paper every morning";
    await page.goto(`${APP}/journal?new=1`);
    const capture = page.getByRole("dialog", { name: "Your day", exact: true });
    await capture.waitFor({ timeout: 20_000 });
    await capture.getByRole("tab", { name: /^Habits/ }).click();
    await capture.getByRole("checkbox", { name: `Mark ${name} done` }).click();
    await finishDay(capture);
    await openHabits(page);
    await page.getByTestId("rhythm-done").getByRole("button", { name: `Open habit: ${name}`, exact: true }).waitFor();
    const [h] = await storedNamed(page, name, meera.id);
    check(h.log?.[today()] === true && Object.keys(h.log).length === 1, `log ${JSON.stringify(h.log)}`);
  });

  await scenario("a changed week start moves every week: the calendars and this week's count follow it", async () => {
    const firstMark = () => cardOf(page, "Exercise, 30 minutes").locator('[data-testid="rhythm-calendar"] [title]').first().getAttribute("title");
    const startOn = async (dow) => {
      await page.goto(`${APP}/roadmap?tab=weeks`);
      await page.getByLabel("Weeks start on").selectOption(String(dow));
      await sleep(300);
      await openHabits(page);
      const title = await firstMark();
      const date = title.split(":")[0];
      return new Date(`${date} 12:00`).getDay();
    };
    check((await startOn(0)) === 0, "with Sunday as the week start, a week doesn't start on Sunday");
    check((await startOn(1)) === 1, "with Monday as the week start, a week doesn't start on Monday");
  });

  await scenario("deep links: a habit opens its journey, a missing one says so, a sentence fills the Studio, and ?edit opens it", async () => {
    const [h] = await storedNamed(page, "Study for 6 hours every day", meera.id);
    await page.goto(`${APP}/habits?habit=${encodeURIComponent(h.id)}`);
    await journey(page).waitFor({ timeout: 20_000 });
    check((await journey(page).getAttribute("data-habit-id")) === h.id, "the wrong habit opened");
    await page.goBack();
    await space(page).waitFor();
    await page.goto(`${APP}/habits?habit=gone-${RUN}`);
    await page.getByTestId("habit-notice").getByText("That habit isn't here any more.").waitFor({ timeout: 20_000 });
    await page.goto(`${APP}/habits?new=1&intent=${encodeURIComponent("Sleep at least 7 hours")}`);
    await studio(page).waitFor({ timeout: 20_000 });
    check((await intent(page).inputValue()) === "Sleep at least 7 hours", "the sentence wasn't carried over");
    await page.getByTestId("habit-studio-back").click();
    await space(page).waitFor();
    await page.goto(`${APP}/habits?edit=${encodeURIComponent(h.id)}`);
    await studio(page).waitFor({ timeout: 20_000 });
    check((await studio(page).getAttribute("data-mode")) === "edit", "?edit didn't open the habit to edit");
    await page.getByTestId("habit-studio-back").click();
    await journey(page).waitFor();
    await backToHabits(page);
  });

  await scenario("a browser that refuses to store: Couldn't save, everything kept, Try again saves it once", async () => {
    await newHabit(page);
    await intent(page).fill("Drink 2.5 litres of water every day");
    await page.getByTestId("habit-understanding").waitFor();
    await page.evaluate(() => (window.__failStore = true));
    await finishButton(page).click();
    await page.getByTestId("habit-save-failed").waitFor();
    check((await page.getByTestId("habit-save-failed").innerText()).startsWith("Couldn't save"), "the failure's words");
    check(await studio(page).isVisible(), "the Studio left with the habit unsaved");
    check((await intent(page).inputValue()) === "Drink 2.5 litres of water every day", "the sentence is gone");
    check((await storedNamed(page, "Drink 2.5 litres of water every day", meera.id)).length === 0, "a refused write was stored");
    await page.evaluate(() => (window.__failStore = false));
    await finishButton(page).click();
    await studio(page).waitFor({ state: "detached", timeout: 5000 });
    check((await storedNamed(page, "Drink 2.5 litres of water every day", meera.id)).length === 1, "Try again didn't save it once");
  });

  await scenario("offline, Finish still finishes and says Saved on this device; back online, it says Synced", async () => {
    await ctx.setOffline(true);
    await newHabit(page);
    await intent(page).fill("Walk 3 km every day");
    await page.getByTestId("habit-understanding").waitFor();
    const t0 = Date.now();
    await finish(page);
    check(Date.now() - t0 < 2500, `Finish waited ${Date.now() - t0} ms for the network`);
    await waitFor("on this device", async () => (await page.getByTestId("habit-save-state").innerText()) === "Saved on this device", 10_000);
    await ctx.setOffline(false);
    await waitFor("Synced, once back online", async () => (await page.getByTestId("habit-save-state").innerText()) === "Synced", 60_000);
  });

  await scenario("leaving the Studio with unsaved work asks first: Back, Escape, a link, the browser's back", async () => {
    await newHabit(page);
    await intent(page).fill("Practise maps every day");
    await page.keyboard.press("Escape");
    let ask = page.getByRole("dialog").filter({ hasText: "Leave without building this habit?" });
    await ask.waitFor();
    await ask.getByRole("button", { name: "Keep editing" }).click();
    check((await intent(page).inputValue()) === "Practise maps every day", "Keep editing lost the words");
    await page.getByRole("link", { name: "Roadmap" }).first().click();
    ask = page.getByRole("dialog").filter({ hasText: "Leave without building this habit?" });
    await ask.waitFor();
    await ask.getByRole("button", { name: "Keep editing" }).click();
    check(new URL(page.url()).pathname === "/habits", "the link left anyway");
    await page.goBack();
    ask = page.getByRole("dialog").filter({ hasText: "Leave without building this habit?" });
    await ask.waitFor();
    await ask.getByRole("button", { name: "Discard habit" }).click();
    await space(page).waitFor();
    check((await storedNamed(page, "Practise maps every day", meera.id)).length === 0, "a discarded habit was saved");
    await pageTakesClicks(page, page.getByTestId("habit-new"), "after discarding");
  });

  await scenario("the browser's back and forward move between the habits and a journey, within the page", async () => {
    await openHabit(page, "Study for 6 hours every day");
    await page.goBack();
    await space(page).waitFor();
    await page.goForward();
    await journey(page).waitFor();
    await backToHabits(page);
    check(new URL(page.url()).pathname === "/habits" && !new URL(page.url()).search, "Back left an address behind");
  });

  await scenario("from the keyboard: the Studio's suggestions, Finish with Enter, and focus on the saved habit", async () => {
    await newHabit(page);
    await intent(page).focus();
    await page.keyboard.press("Tab");
    const focused = await page.evaluate(() => document.activeElement?.textContent ?? "");
    check(focused.trim().length > 0 && (await page.evaluate(() => document.activeElement?.getAttribute("aria-pressed"))) !== null, `Tab went to "${focused}"`);
    await page.keyboard.press("Enter");
    await page.getByTestId("habit-understanding").waitFor();
    await page.getByLabel("Habit name").fill("Keyboard habit");
    await finishButton(page).focus();
    await page.keyboard.press("Enter");
    await studio(page).waitFor({ state: "detached" });
    const label = await waitFor("focus on the saved habit", () => page.evaluate(() => document.activeElement?.getAttribute("aria-label") ?? ""), 3000);
    check(label === "Open habit: Keyboard habit", `focus went to "${label}"`);
    await page.keyboard.press("Enter");
    await journey(page).waitFor();
    await backToHabits(page);
  });

  await scenario("words of habits go nowhere but this account's own sync, and nothing leaves the machine", async () => {
    const leaks = requests.filter((r) => r.body.includes("Read the paper every morning") && !/\/rest\/v1\/rpc\/chronicle_(save|init)/.test(r.url));
    check(!leaks.length, `habit words sent to ${leaks.map((l) => l.url).join(", ")}`);
    const away = requests.filter((r) => !/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?\//.test(r.url) && !r.url.startsWith("data:") && !r.url.startsWith("blob:"));
    check(!away.length, `requests left the machine: ${away.slice(0, 3).map((r) => r.url).join(", ")}`);
    check(!errors.length, `page errors: ${errors.join(" | ")}`);
  });

  await scenario("the lesson, and a practice habit built in it, save nothing", async () => {
    const before = JSON.stringify(await storedHabits(page, meera.id));
    await page.locator("main").getByRole("button", { name: /^Show me how this page works/ }).click();
    const walk = page.locator(".lumen-root").first();
    await walk.waitFor();
    // Let me try: a habit typed into the practice is read by the real engine and never saved.
    await walk.getByTestId("lumen-try").click();
    await walk.getByText("What would you like to do consistently?").first().waitFor();
    await walk.locator('[data-demo="habit.intent"]').fill("Read the newspaper every day");
    await walk.getByTestId("lumen-next").click();
    await walk.getByTestId("lumen-next").click();
    await walk.getByRole("button", { name: /^Finish & build habit/ }).click();
    await walk.getByText("You've built your first practice habit.").first().waitFor();
    await page.keyboard.press("Escape");
    await walk.waitFor({ state: "detached" });
    check(JSON.stringify(await storedHabits(page, meera.id)) === before, "the lesson changed the account's habits");
    await pageTakesClicks(page, page.getByTestId("habit-new"), "after the lesson");
  });

  await scenario("switching accounts: the next account sees none of these habits, and an unfinished one is never written to it", async () => {
    await newHabit(page);
    await intent(page).fill("Meera's unfinished habit every day");
    await page.getByRole("button", { name: /^Account:/ }).click();
    await page.getByRole("button", { name: "Sign out" }).click();
    await page.waitForURL((u) => !u.pathname.startsWith("/habits"), { timeout: 20_000 });
    await signInUi(page, ravi);
    await openHabits(page);
    await page.getByTestId("rhythm-empty").waitFor();
    const ravis = await storedHabits(page, ravi.id);
    check(ravis.length === 0, `Ravi's habits: ${JSON.stringify(ravis.map((h) => h.name))}`);
    check(!(await storedNamed(page, "Meera's unfinished habit every day", meera.id)).length, "the unfinished habit was saved to Meera");
  });

  await ctx.close();
}

async function demoScenarios(browser) {
  const { ctx } = await newContext(browser, { viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await enterDemo(page);
  await openHabits(page);

  await scenario("the demo: the Rhythm Ring counts today's habits as the list does, rows say their state, rest is apart", async () => {
    const ring = page.getByTestId("rhythm-ring");
    const due = Number(await ring.getAttribute("data-due"));
    const done = Number(await ring.getAttribute("data-done"));
    const rows = await page.getByTestId("rhythm-today").getByTestId("rhythm-row").count();
    check(rows === due, `the ring says ${due} due, the list shows ${rows}`);
    check((await page.getByTestId("rhythm-done").locator("[data-habit-id]").count().catch(() => 0)) === done, "the ring's done count isn't the Done list");
    await page.getByTestId("rhythm-today").getByText(new RegExp(`^${done} of ${due} done$`)).waitFor();
    for (const r of await page.getByTestId("rhythm-today").getByTestId("rhythm-row").all()) {
      const state = await r.getAttribute("data-state");
      check(["checkIn", "notRecorded", "partial", "weekly", "doneAuto", "doneChecked", "doneMarked", "doneWeek"].includes(state), `a row says ${state}`);
      if (state === "notRecorded" || state === "partial") check((await r.getByTestId("habit-check").count()) === 0 || (await r.getByText("Mark done myself").count()) > 0, "an automatic row has a plain check");
    }
    check((await page.getByTestId("rhythm-card").count()) >= 4, "the collection is missing habits");
    const summary = await page.getByTestId("rhythm-card").first().getByTestId("rhythm-calendar").locator(".sr-only").innerText();
    check(/^The last five weeks: /.test(summary), `the calendar's sentence: ${summary}`);
  });

  await scenario("a streak is the engine's: today open doesn't break it, and today's check-in adds one", async () => {
    const name = "Read the newspaper";
    const streakOnCard = async () => Number((await cardOf(page, name).locator("dl > div").first().innerText()).match(/(\d+)/)?.[1]);
    const done = page.getByTestId("rhythm-done").getByRole("button", { name: `Untick ${name} for today` });
    if (await done.isVisible().catch(() => false)) {
      await done.click();
      await row(page, name).getByRole("button", { name: `Mark ${name} as done today` }).waitFor();
    }
    const open = await streakOnCard();
    await row(page, name).getByRole("button", { name: `Mark ${name} as done today` }).click();
    await waitFor("the streak to count today", async () => (await streakOnCard()) === open + 1, 5000);
    await openHabit(page, name);
    check(new RegExp(`Current streak\\s*${open + 1}\\s*days?`).test(await page.locator("main dl").first().innerText()), "the journey's streak isn't the card's");
    await backToHabits(page);
  });

  await scenario("a revision recorded in Revision counts once towards the revision habit, with nothing to tick", async () => {
    const name = "Revise every day";
    const figure = async () => (await page.locator("[data-habit-id]").filter({ has: openButton(page, name) }).first().innerText()).match(/(\d+) topics? revised/)?.[1];
    const before = Number((await figure()) ?? 0);
    await page.getByRole("link", { name: "Revision" }).first().click();
    await page.getByRole("button", { name: "Recalled", exact: true }).first().click();
    await page.getByText(/recalled/).first().waitFor();
    await page.getByRole("link", { name: "My Habits" }).first().click();
    await space(page).waitFor();
    await waitFor("one more topic", async () => Number((await figure()) ?? 0) === before + 1, 10_000);
  });

  await scenario("a journey: what counts, today's state and next action, the month, the records behind a day, and the note on corrections", async () => {
    await openHabit(page, "Revise every day");
    await page.getByRole("heading", { level: 1, name: "Revise every day" }).waitFor();
    await page.getByTestId("habit-journey-today").waitFor();
    await page.getByTestId("rhythm-month").waitFor();
    await page.getByRole("button", { name: "Previous month" }).click();
    const kept = page.getByTestId("rhythm-month").locator('button[aria-label$=": Kept"]').first();
    await kept.click();
    const dayPanel = page.getByTestId("habit-day");
    await dayPanel.getByText("From your records").waitFor();
    await dayPanel.getByRole("link", { name: "Open" }).first().waitFor();
    await dayPanel.getByText("Your Revision record stays exactly as it is.").waitFor();
    await page.getByTestId("habit-trend").waitFor();
    check((await page.getByTestId("habit-trend").locator("li").count()) === 8, "not eight weeks");
    await backToHabits(page);
    await pageTakesClicks(page, page.getByTestId("habit-new"), "after a journey");
  });

  await scenario("consistency side by side, on request, with no table to scroll sideways", async () => {
    await page.getByTestId("rhythm-compare-toggle").click();
    const compare = page.getByTestId("rhythm-compare");
    await compare.waitFor();
    check((await compare.locator("li").count()) >= 4, "not every habit");
    check(await fitsWidth(page), "the comparison scrolls sideways");
    await page.getByTestId("rhythm-compare-toggle").click();
  });

  await scenario("with reduced motion nothing on the page animates", async () => {
    const { ctx: c2 } = await newContext(browser, { viewport: { width: 1280, height: 900 }, reducedMotion: "reduce" });
    const p = await c2.newPage();
    await enterDemo(p);
    await openHabits(p);
    await sleep(300);
    const running = await p.evaluate(() => (document.querySelector("[data-screen]")?.getAnimations({ subtree: true }) ?? []).filter((a) => a.playState === "running").length);
    check(running === 0, `${running} animations ran with reduced motion`);
    await c2.close();
  });

  await scenario("every theme draws the page in its own colours, with nothing running off the side", async () => {
    for (const theme of ["Lavender", "Light", "Dark", "Crimson Liquid Glass"]) {
      await pickTheme(page, theme);
      await space(page).waitFor();
      const look = await page.evaluate(() => ({ text: getComputedStyle(document.querySelector("main h1")).color, surface: document.documentElement.getAttribute("data-surface") }));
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
      await openHabits(p);
      check(await fitsWidth(p), `${w}px: My Habits scrolls sideways`);
      await newHabit(p);
      const name = `Study for ${w === 320 ? 3 : 4} hours every day`;
      await intent(p).pressSequentially(name, { delay: 8 });
      await p.getByTestId("habit-understanding").waitFor();
      check(await fitsWidth(p), `${w}px: the Studio scrolls sideways`);
      await p.locator("main").evaluate((m) => m.scrollTo({ top: m.scrollHeight }));
      await sleep(300);
      const reach = await finishButton(p).evaluate((x) => {
        const r = x.getBoundingClientRect();
        const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        return { top: r.top, bottom: r.bottom, right: r.right, onTop: Boolean(hit && (hit === x || x.contains(hit))), vh: innerHeight, vw: innerWidth };
      });
      check(reach.top >= 0 && reach.bottom <= reach.vh && reach.right <= reach.vw, `${w}px: Finish isn't on screen: ${JSON.stringify(reach)}`);
      check(reach.onTop, `${w}px: something covers Finish`);
      await finish(p);
      await pageTakesClicks(p, p.getByTestId("habit-new"), `${w}px after Finish`);
      await openHabit(p, name);
      check(await fitsWidth(p), `${w}px: the journey scrolls sideways`);
      await backToHabits(p);
      await pageTakesClicks(p, p.getByTestId("habit-new"), `${w}px after the journey`);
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
    const meera = await signUpApi("Meera Iyer", `habits-meera-${RUN}@example.com`);
    const ravi = await signUpApi("Ravi Kumar", `habits-ravi-${RUN}@example.com`);
    const asha = await signUpApi("Asha Rao", `habits-asha-${RUN}@example.com`);
    if (wants("accounts")) await accountScenarios(browser, { meera, ravi });
    if (wants("demo")) await demoScenarios(browser);
    if (wants("phones")) await phoneScenarios(browser, asha);
    console.log(`\nAll ${passed} scenarios passed.`);
  } catch (e) {
    console.log("✗");
    console.error(`\n${e.stack ?? e}`);
    try {
      const pages = browser.contexts().flatMap((c) => c.pages());
      if (pages.length) await pages[pages.length - 1].screenshot({ path: join(root, ".echo-cache", "habits-e2e-failure.png") });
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
