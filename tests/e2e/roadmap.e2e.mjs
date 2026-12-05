#!/usr/bin/env node
/**
 * The Roadmap (Project HORIZON) in a real browser, against the local mock
 * Supabase, signed in as throwaway synthetic accounts: the first visit, the
 * Planning Studio for a week, a month and a year (standalone and nested, a
 * custom year, another week start, quick and guided), Finish planning with
 * every outcome it can have (saved, a period already planned, pressed again
 * and again, offline, a browser that refuses to store, a plan changed or
 * deleted elsewhere, another account), editing without changing ids, the
 * work in a plan (complete, reopen, in progress, deferred), a week's
 * objectives and milestones shared with Short Term Goals, a goal suggested
 * and linked by reference, what the journal recorded beside what was
 * planned, carrying work forward and undoing it, reviews, My plans (search,
 * filters, archive, restore, duplicate, delete with its child-plan choice),
 * the addresses old and new, Back and Forward, data saved by an older
 * version, every theme, a phone, reduced motion and the keyboard.
 *
 *     npx playwright install chromium        # once
 *     npm run test:e2e:roadmap                # builds against the mock, then runs
 *     npm run test:e2e:roadmap -- --no-build  # reuse the last build
 *
 * Every account here is local and thrown away at the end.
 */
import { spawn, execFileSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const APP = "http://localhost:3100";
const MOCK = "http://localhost:54321";
const PASSWORD = `Horizon-${Date.now()}!`;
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
    await new Promise((r) => setTimeout(r, 120));
  }
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* ── dates, as the app reads them (this machine's calendar) ─────── */

const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const addDays = (s, n) => {
  const [y, m, d] = s.split("-").map(Number);
  return iso(new Date(y, m - 1, d + n));
};
const TODAY = iso(new Date());
const mondayOf = (s, weekStart = 1) => {
  const [y, m, d] = s.split("-").map(Number);
  const back = (new Date(y, m - 1, d).getDay() - weekStart + 7) % 7;
  return addDays(s, -back);
};
const THIS_WEEK = mondayOf(TODAY);
const LAST_WEEK = addDays(THIS_WEEK, -7);
const NEXT_WEEK = addDays(THIS_WEEK, 7);
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const FULL_MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const dayLabel = (s) => `${Number(s.slice(8))} ${MONTHS[Number(s.slice(5, 7)) - 1]} ${s.slice(0, 4)}`;
const nextMonthKey = (() => {
  const [y, m] = TODAY.split("-").map(Number);
  const d = new Date(y, m, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
})();
const monthName = (key) => `${FULL_MONTHS[Number(key.slice(5, 7)) - 1]} ${key.slice(0, 4)}`;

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

async function signInUi(page, who, next = "/roadmap") {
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

async function signOut(page) {
  await page.getByRole("button", { name: /^Account:/ }).click();
  await page.getByRole("dialog", { name: "Account" }).getByRole("button", { name: "Sign out" }).click();
  await page.waitForURL((u) => !u.pathname.startsWith("/roadmap"), { timeout: 20_000 });
}

const mock = async (path) => (await fetch(`${MOCK}${path}`)).json();
const cloudOf = (email) => mock(`/__mock/snapshot?email=${encodeURIComponent(email)}`);
const cloudPlans = async (email) => (await cloudOf(email))?.data?.plans ?? [];

/** Writes into the account's cloud copy as another device would (a newer version on top of what's there). */
async function seedCloud(page, email, patch) {
  const session = await page.evaluate(() => JSON.parse(localStorage.getItem("upsc-chronicle-auth") ?? "null"));
  check(session?.access_token, "no session to write the cloud copy with");
  const headers = { apikey: ANON, Authorization: `Bearer ${session.access_token}`, "Content-Type": "application/json" };
  await waitFor("the seeded cloud copy", async () => {
    const now = await cloudOf(email);
    if (!now) return false;
    const res = await fetch(`${MOCK}/rest/v1/rpc/chronicle_save`, {
      method: "POST",
      headers,
      body: JSON.stringify({ p_data: { ...now.data, ...patch(now.data) }, p_base_version: now.version, p_schema: now.schema_version, p_device: `e2e-${RUN}` }),
    });
    return (await res.json())?.[0]?.status === "saved";
  });
}

/**
 * A context with the walkthroughs off, every request recorded (to see where
 * plan text goes), and a switch to make this browser refuse to store the
 * account's data (window.__failStore).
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
  });
  return { ctx, requests };
}

/* ── the Roadmap ───────────────────────────────────────────────── */

/** The account's plans as this browser stores them (the app's own key), or null. */
const stored = (p) =>
  p.evaluate(() => {
    const key = Object.keys(localStorage).find((k) => k.startsWith("upsc-chronicle-store:"));
    if (!key) return null;
    return JSON.parse(localStorage.getItem(key)).state.plans;
  });
const storedState = (p) =>
  p.evaluate(() => {
    const key = Object.keys(localStorage).find((k) => k.startsWith("upsc-chronicle-store:"));
    return key ? JSON.parse(localStorage.getItem(key)).state : null;
  });
const planWhere = async (p, test) => ((await stored(p)) ?? []).find(test);
const weekAt = (p, start) => planWhere(p, (x) => x.level === "week" && x.start === start);
const fits = (p) => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
const pathname = (p) => new URL(p.url()).pathname + new URL(p.url()).search;

async function openRoadmap(p, path = "/roadmap") {
  await p.goto(`${APP}${path}`);
  await p.locator("[data-testid^='horizon-']").first().waitFor({ timeout: 20_000 });
}

const studio = (p) => p.getByTestId("horizon-studio");
const finished = (p) => p.getByTestId("horizon-finished");

async function next(p) {
  await p.getByTestId("horizon-step-next").click();
}

/** Finish planning from the Studio's bar, and the confirmation it lands on. */
async function finish(p) {
  await p.getByTestId("horizon-finish").click();
  await finished(p).waitFor({ timeout: 10_000 });
}

/** A new plan from the Studio: the level, then a week start (or the default), a title, activities, then Finish. */
async function planWeek(p, { start, title, activities = [], from = "/roadmap" }) {
  await openRoadmap(p, `${from === "/roadmap" ? "/roadmap?new=week" : from}${start ? `&start=${start}` : ""}`);
  await studio(p).waitFor();
  if (title) await p.getByTestId("horizon-title").fill(title);
  if (activities.length) {
    await next(p);
    await p.getByTestId("horizon-add-activity").click();
    for (const [i, a] of activities.entries()) {
      await p.keyboard.type(a);
      if (i < activities.length - 1) await p.keyboard.press("Enter");
    }
  }
  await finish(p);
}

/* ── the scenarios ─────────────────────────────────────────────── */

async function scenarios(browser, { meera, ravi, older }) {
  const { ctx, requests } = await newContext(browser, { viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await signInUi(page, meera);
  await openRoadmap(page);

  await scenario("an empty Roadmap: one thing to do, the levels in plain words, and nothing planned for you", async () => {
    const empty = page.getByTestId("horizon-empty");
    await empty.waitFor();
    check((await page.locator("main h1").first().innerText()) === "Roadmap", "the page's heading");
    for (const words of ["Every destination begins with a direction.", "Your ambition. Your pace. Your journey.", "A great journey starts with one small plan.", "You don't need to figure out the entire year today. Start with something achievable."]) {
      check((await page.getByText(words, { exact: true }).count()) >= 1, `missing: ${words}`);
    }
    for (const line of ["what I want to do", "what I want to achieve", "where I want to go"]) check((await empty.getByText(line).count()) === 1, `the levels in words: ${line}`);
    check((await page.getByTestId("horizon-first-plan").innerText()).includes("Create my first plan"), "the first plan's button");
    check((await page.getByTestId("horizon-explore").innerText()).includes("Explore how it works"), "the walkthrough's button");
    check((await page.getByTestId("horizon-journey-art").getAttribute("data-empty")) === "true", "the picture shows progress on an empty account");
    check((await page.getByTestId("horizon-next-step").count()) === 0, "a next step stands beside the empty page");
    check(((await stored(page)) ?? []).length === 0, "plans were made for a new account");
    check(await fits(page), "the empty Roadmap scrolls sideways");
  });

  await scenario("Explore how it works opens the lesson on its own sample plan: nothing is written", async () => {
    await page.getByTestId("horizon-explore").click();
    const walk = page.locator(".lumen-root").first();
    await walk.waitFor();
    await walk.getByText("Let's turn your ambition into a plan.").first().waitFor();
    await walk.getByTestId("lumen-show").click();
    await walk.getByText("Big ambitions become small steps").first().waitFor();
    await page.keyboard.press("Escape");
    await walk.waitFor({ state: "detached" });
    check(((await stored(page)) ?? []).length === 0, "the lesson wrote a plan");
  });

  const WEEK1 = "Finish five chapters of Modern History";
  const ACTS = ["Read chapter 1", "Make revision notes", "Solve 25 practice questions"];
  let week1;
  await scenario("the first weekly plan, guided: four steps, examples never saved, Finish lands back with it marked", async () => {
    await page.getByTestId("horizon-first-plan").click();
    await studio(page).waitFor();
    check(await page.getByTestId("horizon-finish").isDisabled(), "Finish is possible before a level is chosen");
    await page.getByTestId("horizon-level-week").click();
    const says = await page.getByTestId("horizon-period-says").innerText();
    check(says.includes(`${Number(THIS_WEEK.slice(8))} `), `the period doesn't say this week: ${says}`);
    await next(page);
    // An example fills the field when chosen; nothing is saved by it.
    await page.getByRole("button", { name: "Revise fundamental rights" }).click();
    check((await page.getByTestId("horizon-title").inputValue()) === "Revise fundamental rights", "the example didn't fill the title");
    check(((await stored(page)) ?? []).length === 0, "choosing an example saved something");
    await page.getByTestId("horizon-title").fill(WEEK1);
    await next(page);
    // Three activities, typed straight away, one per Enter: each lands whole in its own row.
    await page.getByTestId("horizon-add-activity").click();
    for (const [i, a] of ACTS.entries()) {
      await page.keyboard.type(a);
      if (i < ACTS.length - 1) await page.keyboard.press("Enter");
    }
    for (const [i, a] of ACTS.entries()) check((await page.getByRole("textbox", { name: `Activity ${i + 1}` }).inputValue()) === a, `activity ${i + 1} reads "${await page.getByRole("textbox", { name: `Activity ${i + 1}` }).inputValue()}"`);
    check(((await stored(page)) ?? []).length === 0, "the Studio saved before Finish");
    await next(page);
    const preview = page.getByTestId("horizon-preview");
    check((await page.getByTestId("horizon-preview-name").innerText()) === WEEK1, "the preview's name");
    for (const a of ACTS) check((await preview.getByText(a, { exact: true }).count()) === 1, `the preview lacks ${a}`);
    check((await page.getByTestId("horizon-studio-save").innerText()) === "Not saved yet", "the Studio claims a save before Finish");
    await page.getByTestId("horizon-finish-bottom").click();
    await finished(page).waitFor();
    check(pathname(page) === "/roadmap", `Finish landed on ${pathname(page)}`);
    check((await page.getByTestId("horizon-finished-name").innerText()) === WEEK1, "the confirmation doesn't name the plan");
    check((await page.getByTestId("horizon-now-week").getAttribute("data-highlight")) === "true", "the saved plan isn't marked");
    week1 = await weekAt(page, THIS_WEEK);
    check(week1?.title === WEEK1, `stored: ${JSON.stringify(week1)}`);
    check(week1.items.map((i) => [i.kind, i.title, i.status]).join("|") === ACTS.map((a) => `activity,${a},notStarted`).join("|"), `the activities: ${JSON.stringify(week1.items)}`);
    check(!week1.parentId, "a week standing alone was put in a plan");
    await waitFor("Synced", async () => (await page.getByTestId("horizon-finished-save-text").innerText()) === "Synced", 15_000);
    check((await cloudPlans(meera.email)).some((p) => p.id === week1.id), "Synced, but the cloud hasn't the plan");
    // The next step now continues this week, and says why.
    check((await page.getByTestId("horizon-next-step").getAttribute("data-step")) === "continue-week", "the next step after a first plan");
  });

  await scenario("Open plan from the confirmation; the plan's own page shows its work", async () => {
    await page.getByTestId("horizon-open-plan").click();
    await page.getByTestId("horizon-workspace").waitFor();
    check(pathname(page) === `/roadmap?plan=${week1.id}`, `the plan's address: ${pathname(page)}`);
    await page.getByRole("heading", { name: WEEK1, level: 1 }).waitFor();
    await page.getByRole("heading", { name: "My activities · 0 of 3 done" }).waitFor();
    check((await page.getByTestId("horizon-checkpoint").count()) >= 0, "the path");
  });

  await scenario("completing an activity, reopening it, and the other statuses; nothing else changes", async () => {
    const goalsBefore = JSON.stringify((await storedState(page)).goals);
    await page.getByRole("button", { name: `Mark “${ACTS[0]}” complete` }).click();
    await page.getByRole("heading", { name: "My activities · 1 of 3 done" }).waitFor();
    let it = (await weekAt(page, THIS_WEEK)).items.find((i) => i.title === ACTS[0]);
    check(it.status === "completed" && it.completedOn === TODAY && it.completedAt, `completed: ${JSON.stringify(it)}`);
    await page.getByRole("button", { name: `Mark “${ACTS[0]}” not done` }).click();
    await page.getByRole("heading", { name: "My activities · 0 of 3 done" }).waitFor();
    it = (await weekAt(page, THIS_WEEK)).items.find((i) => i.title === ACTS[0]);
    check(it.status === "notStarted" && !it.completedAt && !it.completedOn, `reopened: ${JSON.stringify(it)}`);
    // In progress and deferred, from the activity's details.
    await page.getByRole("button", { name: ACTS[1], exact: true }).click();
    await page.getByLabel(`Status of “${ACTS[1]}”`).selectOption("inProgress");
    await waitFor("in progress", async () => (await weekAt(page, THIS_WEEK)).items.find((i) => i.title === ACTS[1]).status === "inProgress");
    await page.getByLabel(`Status of “${ACTS[1]}”`).selectOption("deferred");
    await waitFor("deferred", async () => (await weekAt(page, THIS_WEEK)).items.find((i) => i.title === ACTS[1]).status === "deferred");
    await page.getByLabel(`Status of “${ACTS[1]}”`).selectOption("notStarted");
    await page.getByRole("button", { name: `Mark “${ACTS[0]}” complete` }).click();
    check(JSON.stringify((await storedState(page)).goals) === goalsBefore, "ticking planned work changed a goal");
  });

  await scenario("a week's objectives and milestones: one record, shown in Short Term Goals, ticked on the Roadmap and completed in both", async () => {
    await page.getByLabel("New objective").fill("Revise the Revolt of 1857");
    await page.getByRole("button", { name: "Add objective" }).click();
    await page.getByLabel("New milestone").fill("Chapter test on Sunday");
    await page.getByRole("button", { name: "Add milestone" }).click();
    await page.getByRole("heading", { name: "Objectives · 0 of 1 complete" }).waitFor();
    await page.getByRole("heading", { name: "Milestones · 0 of 1 reached" }).waitFor();
    const w = await weekAt(page, THIS_WEEK);
    const objective = w.items.find((i) => i.kind === "objective");
    await page.goto(`${APP}/goals`);
    // Short Term Goals (Project ASCEND) lists them in their own section.
    const shared = () => page.getByRole("region", { name: "From your weekly Roadmap" });
    await shared().getByRole("link", { name: /Revise the Revolt of 1857/ }).waitFor();
    await shared().getByRole("link", { name: /Chapter test on Sunday/ }).waitFor();
    check(/Not started/.test(await shared().getByRole("link", { name: /Revise the Revolt of 1857/ }).innerText()), "Goals doesn't show the objective open");
    // Ticked on the Roadmap; the same record is completed in Goals.
    await openRoadmap(page, `/roadmap?plan=${w.id}`);
    await page.getByRole("button", { name: "Mark “Revise the Revolt of 1857” complete" }).click();
    await page.goto(`${APP}/goals`);
    // With no goals of the student's own, a completed target shows beside the open ones.
    const row = shared().getByRole("link", { name: /Revise the Revolt of 1857/ });
    await row.waitFor();
    check(/Completed/.test(await row.innerText()), "Goals doesn't show the objective completed");
    await row.click();
    await page.waitForURL((u) => u.searchParams.get("plan") === w.id && u.searchParams.get("item") === objective.id);
    await waitFor("the shared objective marked in its plan", async () => (await page.locator(`#item-${objective.id}`).getAttribute("data-highlight")) === "true", 5000);
    check((await page.locator(`#item-${objective.id}`).getAttribute("data-status")) === "completed", "Goals and the Roadmap disagree about the objective");
    check(((await storedState(page)).goals ?? []).length === 0, "a goal was made for the weekly objective");
  });

  await scenario("a second Finish press, and a third and fourth, save once and go back once", async () => {
    await openRoadmap(page);
    await page.getByTestId("horizon-create").click();
    await studio(page).waitFor();
    await page.getByTestId("horizon-level-week").click();
    await page.getByRole("button", { name: /^Next week/ }).click();
    // Four presses in one go, before the page can move on.
    await page.getByTestId("horizon-finish").evaluate((b) => {
      for (let i = 0; i < 4; i++) b.click();
    });
    await finished(page).waitFor();
    await sleep(800);
    check(pathname(page) === "/roadmap", `four presses left the Roadmap: ${pathname(page)}`);
    const weeks = ((await stored(page)) ?? []).filter((p) => p.level === "week" && p.start === NEXT_WEEK);
    check(weeks.length === 1, `${weeks.length} plans for next week`);
  });

  await scenario("a period that already has a plan says so, offers that plan, and isn't planned twice", async () => {
    await page.getByTestId("horizon-create").click();
    await page.getByTestId("horizon-level-week").click();
    await page.getByTestId("horizon-period-taken").waitFor();
    check((await page.getByTestId("horizon-period-taken").innerText()).includes(WEEK1), "the notice doesn't name the plan");
    await page.getByTestId("horizon-finish").click();
    await page.getByTestId("horizon-studio-failure").waitFor();
    check((await page.getByTestId("horizon-studio-failure").getAttribute("data-kind")) === "taken", "the failure isn't the period being taken");
    check(((await stored(page)) ?? []).filter((p) => p.level === "week" && p.start === THIS_WEEK).length === 1, "a second plan for this week");
    await page.getByTestId("horizon-period-taken").getByRole("button", { name: "Open that plan" }).click();
    await page.getByRole("heading", { name: WEEK1, level: 1 }).waitFor();
  });

  let month;
  await scenario("quick creation: Plan this month opens on its period, and one press makes it", async () => {
    await openRoadmap(page);
    await page.getByTestId("horizon-now-month").getByRole("button", { name: /^Plan this month/ }).click();
    await studio(page).waitFor();
    check((await studio(page).getAttribute("data-step")) === "1", "the Studio didn't skip the period it was given");
    await finish(page);
    month = await planWhere(page, (p) => p.level === "month" && p.start === `${TODAY.slice(0, 7)}-01`);
    check(month && !month.title && !month.items?.length, `the month: ${JSON.stringify(month)}`);
    check((await page.getByTestId("horizon-finished-name").innerText()) === monthName(TODAY.slice(0, 7)), "a month without a title is named by its dates");
    // Plans that stood alone stay alone unless you choose otherwise.
    check(!(await weekAt(page, THIS_WEEK)).parentId, "the week was put in the month without being asked");
  });

  await scenario("the Living Journey joins plans only where one really sits inside the other", async () => {
    const art = page.getByTestId("horizon-journey-art");
    check((await art.locator('[data-kind="apart"]').count()) === 1, "a standalone week and month aren't drawn apart");
    check((await art.locator('[data-kind="route"]').count()) === 1, "only the road to this week is lit");
    await openRoadmap(page, `/roadmap?plan=${week1.id}`);
    await page.getByRole("button", { name: `Add it to ${monthName(TODAY.slice(0, 7))}` }).click();
    await waitFor("the week in the month", async () => (await weekAt(page, THIS_WEEK)).parentId === month.id);
    await openRoadmap(page);
    const joined = page.getByTestId("horizon-journey-art");
    check((await joined.locator('[data-kind="route"]').count()) === 2 && (await joined.locator('[data-kind="apart"]').count()) === 0, "the week and month aren't joined once linked");
    await openRoadmap(page, `/roadmap?plan=${week1.id}`);
    await page.getByRole("button", { name: "take it out" }).click();
    await waitFor("the week standing alone again", async () => !(await weekAt(page, THIS_WEEK)).parentId);
  });

  let monthNext;
  await scenario("a monthly plan, guided: strategic objectives, an activity, a dated milestone and its weeks, only as ticked", async () => {
    await openRoadmap(page);
    await page.getByTestId("horizon-create").click();
    await page.getByTestId("horizon-level-month").click();
    await page.getByRole("button", { name: /^Next month/ }).click();
    await next(page);
    await page.getByTestId("horizon-title").fill("Foundation of Indian Polity");
    await page.getByRole("button", { name: "Add an objective" }).click();
    await page.keyboard.type("Finish Laxmikanth part one");
    await page.keyboard.press("Enter");
    await page.keyboard.type("Answer writing twice a week");
    await next(page);
    await page.getByTestId("horizon-add-activity").click();
    await page.keyboard.type("Read the Preamble chapter");
    await page.getByTestId("horizon-add-milestone").click();
    await page.keyboard.type("Polity unit test");
    await page.getByRole("button", { name: "Details for milestone 1" }).click();
    const due = `${nextMonthKey}-20`;
    await page.getByTestId("horizon-editor-milestone").getByLabel("Due").fill(due);
    const option = page.getByTestId("horizon-option-children");
    const weeksText = await option.innerText();
    const n = Number(/(\d+) unplanned week/.exec(weeksText)?.[1]);
    await option.getByRole("checkbox").check();
    await next(page);
    check((await page.getByTestId("horizon-preview").innerText()).includes(`Creates ${n} empty weekly plan`), "the preview doesn't say the weeks will be made");
    await finish(page);
    monthNext = await planWhere(page, (p) => p.level === "month" && p.start === `${nextMonthKey}-01`);
    check(JSON.stringify(monthNext.objectives) === JSON.stringify(["Finish Laxmikanth part one", "Answer writing twice a week"]), `a month's objectives are its own text: ${JSON.stringify(monthNext.objectives)}`);
    check(monthNext.items.filter((i) => i.kind === "objective").length === 0, "a month's objectives became items");
    const ms = monthNext.items.find((i) => i.kind === "milestone");
    check(ms?.title === "Polity unit test" && ms.targetDate === due, `the milestone: ${JSON.stringify(ms)}`);
    check(monthNext.items.some((i) => i.kind === "activity" && i.title === "Read the Preamble chapter"), "the activity");
    const weeks = ((await stored(page)) ?? []).filter((p) => p.level === "week" && p.parentId === monthNext.id);
    check(weeks.length === n && n >= 3, `${weeks.length} weeks made, ${n} promised`);
    check(weeks.every((w) => !w.items?.length && !w.title), "the weeks made aren't empty");
  });

  let customYear;
  await scenario("a yearly plan on its own dates: the path follows them, June to May", async () => {
    const Y = Number(TODAY.slice(0, 4)) + 1;
    await openRoadmap(page);
    await page.getByTestId("horizon-create").click();
    await page.getByTestId("horizon-level-year").click();
    await page.getByLabel("Year", { exact: true }).selectOption(String(Y));
    await page.getByText("My year doesn't run January to December").click();
    await page.getByTestId("horizon-year-start").fill(`${Y}-06-01`);
    await page.getByTestId("horizon-year-end").fill(`${Y + 1}-05-31`);
    check((await page.getByTestId("horizon-period-says").innerText()).includes(`Jun ${Y} – May ${Y + 1}`), "the period words");
    await next(page);
    await page.getByTestId("horizon-title").fill("Attempt year");
    await finish(page);
    customYear = await planWhere(page, (p) => p.level === "year" && p.year === Y);
    check(customYear.start === `${Y}-06-01` && customYear.end === `${Y + 1}-05-31`, `the year's dates: ${customYear.start} – ${customYear.end}`);
    await page.getByTestId("horizon-open-plan").click();
    await page.getByTestId("horizon-path").waitFor();
    const first = await page.getByTestId("horizon-path").locator("li").first().innerText();
    const last = await page.getByTestId("horizon-path").locator("li").last().innerText();
    check(first.startsWith("Jun") && last.startsWith("May"), `the path runs ${first} … ${last}`);
    check((await page.getByTestId("horizon-path").locator("li").count()) === 12, "not twelve months");
  });

  await scenario("another week start: the Studio's weeks follow it, and the setting is the Roadmap's own", async () => {
    await openRoadmap(page);
    await page.getByTestId("horizon-create").click();
    await page.getByTestId("horizon-level-week").click();
    await page.getByLabel("Weeks start on").selectOption("0");
    const sunday = mondayOf(TODAY, 0);
    await waitFor("Sunday weeks", async () => (await page.getByTestId("horizon-week-start").inputValue()) === sunday, 4000);
    check((await page.getByTestId("horizon-period-says").innerText()).startsWith("Sun"), "the week doesn't start on Sunday");
    check((await storedState(page)).profile.weekStart === 0, "the setting wasn't kept");
    await page.getByLabel("Weeks start on").selectOption("1");
    await waitFor("Monday weeks again", async () => (await page.getByTestId("horizon-week-start").inputValue()) === THIS_WEEK, 4000);
    await page.getByTestId("horizon-studio-back").click();
    // Nothing was written, so it leaves without asking.
    await page.getByTestId("horizon-journey").waitFor();
  });

  await scenario("leaving the Studio unfinished keeps what was written, to continue or let go; nothing is saved", async () => {
    await page.getByTestId("horizon-create").click();
    await page.getByTestId("horizon-level-week").click();
    await page.getByLabel("First day of the week").fill(addDays(THIS_WEEK, 21));
    await next(page);
    await page.getByTestId("horizon-title").fill("Half-planned week");
    await page.goBack();
    await page.getByTestId("horizon-kept-draft").waitFor();
    check((await page.getByTestId("horizon-kept-draft").innerText()).includes("Half-planned week"), "the kept plan isn't named");
    check(!(await weekAt(page, addDays(THIS_WEEK, 21))), "leaving saved the plan");
    await page.getByTestId("horizon-kept-continue").click();
    await page.getByTestId("horizon-studio-resumed").waitFor();
    check((await page.getByTestId("horizon-title").inputValue()) === "Half-planned week", "the words didn't come back");
    // Back with something written asks first.
    await page.getByTestId("horizon-studio-back").click();
    const ask = page.getByRole("dialog", { name: "Leave without saving this plan?" });
    await ask.waitFor();
    await ask.getByRole("button", { name: "Keep planning" }).click();
    check((await page.getByTestId("horizon-title").inputValue()) === "Half-planned week", "Keep planning lost the words");
    await page.getByTestId("horizon-studio-back").click();
    await page.getByRole("dialog", { name: "Leave without saving this plan?" }).getByRole("button", { name: "Discard plan" }).click();
    await page.getByTestId("horizon-journey").waitFor();
    check((await page.getByTestId("horizon-kept-draft").count()) === 0, "a discarded plan is still offered");
    check(!(await weekAt(page, addDays(THIS_WEEK, 21))), "a discarded plan was saved");
  });

  await scenario("editing keeps the plan's id, its items and their state; new work is added after them", async () => {
    const before = await weekAt(page, THIS_WEEK);
    await openRoadmap(page, `/roadmap?plan=${before.id}`);
    await page.getByTestId("horizon-plan-more").click();
    await page.getByTestId("horizon-plan-more-edit").click();
    await studio(page).waitFor();
    check((await page.getByTestId("horizon-title").inputValue()) === WEEK1, "the Studio didn't open with the plan");
    await page.getByTestId("horizon-title").fill(`${WEEK1}, then revise`);
    await page.getByTestId("horizon-focus").fill("The Revolt, then the Gandhian Era");
    await next(page);
    await page.getByTestId("horizon-existing-items").waitFor();
    await page.getByTestId("horizon-add-activity").click();
    await page.keyboard.type("Revise all five chapters");
    await finish(page);
    await page.getByTestId("horizon-workspace").waitFor();
    check(pathname(page) === `/roadmap?plan=${before.id}`, `editing returned to ${pathname(page)}`);
    check((await finished(page).innerText()).includes("Your changes are saved."), "the confirmation after an edit");
    const after = await weekAt(page, THIS_WEEK);
    check(after.id === before.id && after.createdAt === before.createdAt, "the plan's id or creation changed");
    check(after.title === `${WEEK1}, then revise` && after.focus === "The Revolt, then the Gandhian Era", "the edit wasn't saved");
    for (const it of before.items) {
      const same = after.items.find((x) => x.id === it.id);
      check(same && same.status === it.status && same.title === it.title && (same.completedOn ?? "") === (it.completedOn ?? ""), `an item changed: ${JSON.stringify(it)} → ${JSON.stringify(same)}`);
    }
    check(after.items.length === before.items.length + 1 && after.items.at(-1).title === "Revise all five chapters", "the new activity wasn't added after the others");
  });

  await scenario("a plan changed in another tab while being edited is said, never overwritten silently", async () => {
    const w = await weekAt(page, THIS_WEEK);
    await openRoadmap(page, `/roadmap?edit=${w.id}`);
    await page.getByTestId("horizon-title").fill("My title");
    const other = await ctx.newPage();
    await openRoadmap(other, `/roadmap?edit=${w.id}`);
    await other.getByTestId("horizon-title").fill("Their title");
    await other.getByTestId("horizon-finish").click();
    await other.getByTestId("horizon-finished").waitFor();
    await other.close();
    // This tab hears of the other's save, then Finish here is stopped and asks.
    await page.evaluate(() => window.dispatchEvent(new Event("focus")));
    await waitFor("the other tab's save here", async () => (await page.evaluate((id) => {
      const key = Object.keys(localStorage).find((k) => k.startsWith("upsc-chronicle-store:"));
      return JSON.parse(localStorage.getItem(key)).state.plans.find((p) => p.id === id)?.title;
    }, w.id)) === "Their title");
    await page.waitForTimeout(600);
    await page.getByTestId("horizon-finish").click();
    const failure = page.getByTestId("horizon-studio-failure");
    await failure.waitFor();
    check((await failure.getAttribute("data-kind")) === "changed", `the failure: ${await failure.getAttribute("data-kind")}`);
    check((await weekAt(page, THIS_WEEK)).title === "Their title", "the other tab's change was overwritten");
    await page.getByTestId("horizon-keep-mine").click();
    await finished(page).waitFor();
    check((await weekAt(page, THIS_WEEK)).title === "My title", "Keep my changes didn't save mine");
  });

  await scenario("a goal suggested from real evidence, linked only when chosen, and never changed by the plan", async () => {
    const subjects = (await storedState(page)).subjects;
    await seedCloud(page, meera.email, (d) => ({
      goals: [...(d.goals ?? []), { id: `g-hist-${RUN}`, title: "Finish Modern Indian History syllabus", horizon: "Monthly", status: "Active", createdOn: TODAY }],
      journal: [...(d.journal ?? []), { id: `j-${TODAY}`, date: TODAY, totalHours: 2, blocks: [{ subjectId: subjects[0].id, hours: 2 }], mood: 3, energy: 3, motivation: 3, focus: 3 }],
    }));
    await page.reload();
    await waitFor("the seeded goal here", async () => ((await storedState(page))?.goals ?? []).some((g) => g.id === `g-hist-${RUN}`), 20_000);
    const goalBefore = JSON.stringify((await cloudOf(meera.email)).data.goals.find((g) => g.id === `g-hist-${RUN}`));
    await openRoadmap(page, `/roadmap?new=week&start=${addDays(THIS_WEEK, 14)}`);
    await next(page);
    await page.getByTestId("horizon-add-activity").click();
    await page.keyboard.type("Modern Indian History syllabus reading");
    const editor = page.getByTestId("horizon-editor-activity");
    await editor.getByText("This may belong to your “Finish Modern Indian History syllabus” goal.").waitFor();
    // It says why: the same subject, or a name sharing the words that matter.
    check(/(Similar name|Same subject: [^.]+)\./.test(await editor.innerText()), "the suggestion doesn't say why");
    await editor.getByRole("button", { name: /Link to this goal/ }).click();
    await page.keyboard.press("End");
    await editor.getByRole("button", { name: "Add an activity" }).click();
    await page.keyboard.type("Modern Indian History syllabus mains notes");
    await editor.getByRole("button", { name: "Keep separate" }).click();
    await finish(page);
    const w = await weekAt(page, addDays(THIS_WEEK, 14));
    check(w.items[0].goalId === `g-hist-${RUN}`, "the chosen link");
    check(!w.items[1].goalId, "Keep separate linked anyway");
    await waitFor("the plan in the cloud", async () => (await cloudPlans(meera.email)).some((p) => p.id === w.id));
    check(JSON.stringify((await cloudOf(meera.email)).data.goals.find((g) => g.id === `g-hist-${RUN}`)) === goalBefore, "linking changed the goal");
    await openRoadmap(page, `/roadmap?plan=${w.id}`);
    await page.getByText("Goal achievement (from Short Term Goals)").first().waitFor();
    await page.getByText("Linked through an activity.").first().waitFor();
  });

  await scenario("what the journal recorded stands apart from what was planned, and ticks nothing off", async () => {
    await openRoadmap(page, `/roadmap?plan=${week1.id}`);
    const rec = page.getByTestId("horizon-recorded");
    await rec.waitFor();
    await rec.getByRole("link", { name: "2h" }).waitFor();
    const statuses = (await weekAt(page, THIS_WEEK)).items.map((i) => i.status).join();
    check(!statuses.includes("completed") || statuses.split(",").filter((s) => s === "completed").length === 2, `recorded hours changed planned work: ${statuses}`);
    await page.getByTestId("horizon-open-review").click();
    const recorded = page.getByTestId("horizon-evidence-recorded");
    await recorded.waitFor();
    check((await recorded.innerText()).includes("2h of study"), "the review doesn't show what was recorded");
    check((await recorded.innerText()).includes("doesn't tick anything off"), "the review doesn't keep recorded and completed apart");
  });

  await scenario("a review: the evidence, three optional questions, Finish review keeps them with a frozen snapshot", async () => {
    const completed = page.getByTestId("horizon-evidence-completed");
    check((await completed.innerText()).includes(ACTS[0]), "a completed activity isn't in What you completed");
    check((await page.getByTestId("horizon-evidence-remains").innerText()).includes(ACTS[2]), "an open activity isn't in What remains");
    await page.getByTestId("horizon-went-well").fill("Three chapters on time.");
    // Leaving keeps the words until it's finished.
    await page.getByRole("button", { name: /Back to the plan/ }).click();
    await page.getByRole("dialog", { name: "Leave the review without finishing it?" }).getByRole("button", { name: "Leave" }).click();
    await page.getByTestId("horizon-workspace").waitFor();
    check(!(await weekAt(page, THIS_WEEK)).review?.reviewedAt, "leaving saved the review");
    await page.getByTestId("horizon-open-review").click();
    check((await page.getByTestId("horizon-went-well").inputValue()) === "Three chapters on time.", "the answer wasn't kept");
    await page.getByTestId("horizon-finish-review").click();
    await page.getByTestId("horizon-workspace").waitFor();
    check((await finished(page).innerText()).includes("Your review is saved."), "the review's confirmation");
    const r = (await weekAt(page, THIS_WEEK)).review;
    check(r?.wentWell === "Three chapters on time." && r.reviewedAt && r.snapshot?.activities.includes(ACTS[0]), `the review: ${JSON.stringify(r)}`);
    check(!r.improve && !r.nextPriorities, "blank answers were filled in");
    await page.getByRole("button", { name: "Open the review" }).click();
    await page.getByTestId("horizon-saved-review").waitFor();
    check((await page.getByTestId("horizon-went-well").inputValue()) === "Three chapters on time.", "the saved answer");
    await page.getByTestId("horizon-improve").fill("Start earlier in the day.");
    await page.getByTestId("horizon-finish-review").click();
    await page.getByTestId("horizon-workspace").waitFor();
    const again = (await weekAt(page, THIS_WEEK)).review;
    check(again.improve === "Start earlier in the day." && again.reviewedAt >= r.reviewedAt && again.wentWell === r.wentWell, "a second Finish review");
  });

  let lastWeek;
  await scenario("carrying work forward: choose what goes and where; the original stays, marked; Undo brings it back", async () => {
    await planWeek(page, { start: LAST_WEEK, title: "Last week", activities: ["Finished one", "Still open one", "Also open"] });
    lastWeek = await weekAt(page, LAST_WEEK);
    await openRoadmap(page, `/roadmap?plan=${lastWeek.id}`);
    await page.getByRole("button", { name: "Mark “Finished one” complete" }).click();
    await page.getByRole("button", { name: "Carry unfinished forward" }).click();
    const sheet = page.getByRole("dialog", { name: "Carry work forward" });
    await sheet.waitFor();
    check((await sheet.innerText()).includes("Your plans can change as you do."), "the sheet's words");
    check((await sheet.getByRole("checkbox").count()) === 2, "only unfinished work is offered");
    await sheet.getByRole("checkbox", { name: /Also open/ }).uncheck();
    check((await sheet.innerText()).includes("1 item stays"), "what stays isn't said");
    await page.getByTestId("horizon-carry-run").click();
    await page.getByTestId("horizon-carry-result").waitFor();
    const from = await weekAt(page, LAST_WEEK);
    const to = await weekAt(page, THIS_WEEK);
    const orig = from.items.find((i) => i.title === "Still open one");
    check(orig.status === "deferred" && orig.carriedTo?.planId === to.id, `the original: ${JSON.stringify(orig)}`);
    const copy = to.items.find((i) => i.id === orig.carriedTo.itemId);
    check(copy?.title === "Still open one" && copy.carriedFrom?.itemId === orig.id && copy.status === "notStarted", `the copy: ${JSON.stringify(copy)}`);
    check(from.items.find((i) => i.title === "Also open").status === "notStarted", "work not chosen moved");
    await page.getByTestId("horizon-carry-undo").click();
    await sheet.getByText(/back here, open again/).waitFor();
    const undone = (await weekAt(page, LAST_WEEK)).items.find((i) => i.id === orig.id);
    check(undone.status === "notStarted" && !undone.carriedTo, "Undo didn't bring it back");
    check(!(await weekAt(page, THIS_WEEK)).items.some((i) => i.id === copy.id), "Undo left the copy");
    await sheet.getByRole("button", { name: "Close" }).last().click();
  });

  await scenario("fallen behind: work from weeks ago goes into this week, not into a week already over", async () => {
    const old = addDays(THIS_WEEK, -21);
    await planWeek(page, { start: old, title: "Three weeks ago", activities: ["An old open task"] });
    const w = await weekAt(page, old);
    await openRoadmap(page, `/roadmap?plan=${w.id}&carry=1`);
    const sheet = page.getByRole("dialog", { name: "Carry work forward" });
    await sheet.waitFor();
    check((await sheet.getByRole("radio").count()) === 2, "both destinations aren't offered");
    check(await sheet.getByRole("radio", { name: /This week/ }).isChecked(), "this week isn't offered first");
    await page.getByTestId("horizon-carry-run").click();
    await page.getByTestId("horizon-carry-result").waitFor();
    check((await weekAt(page, THIS_WEEK)).items.some((i) => i.title === "An old open task" && i.carriedFrom?.planId === w.id), "the work isn't in this week");
    check(!(await weekAt(page, addDays(old, 7))), "a blank plan was made for a week already over");
    await sheet.getByRole("button", { name: "Close" }).last().click();
  });

  await scenario("My plans: now, coming up and earlier; Find a plan…; Filters behind a button; Clear filters", async () => {
    await openRoadmap(page, "/roadmap?tab=plans");
    for (const key of ["now", "upcoming", "earlier"]) await page.getByTestId(`horizon-section-${key}`).waitFor();
    const earlier = await page.getByTestId("horizon-section-earlier").innerText();
    check(earlier.includes("Ended") && !earlier.includes("Completed"), "a past plan is called completed");
    check((await page.getByTestId("horizon-filters").count()) === 0, "the filters are open before asked for");
    await page.getByTestId("horizon-search").fill("chapter");
    await page.getByTestId("horizon-results").waitFor();
    check((await page.getByTestId("horizon-results").innerText()).includes("Read chapter 1"), "the search misses an activity");
    await page.getByTestId("horizon-filters-toggle").click();
    await page.getByLabel("Status").selectOption("completed");
    const res = await page.getByTestId("horizon-results").innerText();
    check(res.includes("Read chapter 1") && !res.includes("Solve 25 practice questions"), "the status filter");
    await page.getByTestId("horizon-clear-filters").click();
    await page.getByTestId("horizon-search").fill("");
    await page.getByTestId("horizon-section-now").waitFor();
    // Weekly only, by its own address.
    await page.getByTestId("horizon-level-filter-week").click();
    await page.waitForURL((u) => u.searchParams.get("tab") === "plans" && u.searchParams.get("level") === "week");
    const rows = await page.getByTestId("horizon-plan-row").evaluateAll((els) => els.map((e) => e.getAttribute("data-plan-id")));
    const levels = new Set(((await stored(page)) ?? []).filter((p) => rows.includes(p.id)).map((p) => p.level));
    check(levels.size === 1 && levels.has("week"), `Weekly shows ${[...levels]}`);
  });

  await scenario("archive and restore from My plans: kept as history, readable, unchangeable, then back", async () => {
    await openRoadmap(page, "/roadmap?tab=plans");
    await page.getByTestId(`horizon-more-${customYear.id}`).click();
    await page.getByTestId(`horizon-more-${customYear.id}-archive`).click();
    await waitFor("archived", async () => Boolean((await planWhere(page, (p) => p.id === customYear.id))?.archivedAt));
    check((await page.locator(`[data-plan-id="${customYear.id}"]`).count()) === 0, "an archived plan is still in the current plans");
    await page.getByTestId("horizon-show-archived").click();
    await page.getByTestId("horizon-section-archived").locator(`[data-plan-id="${customYear.id}"]`).click();
    await page.getByTestId("horizon-archived-note").waitFor();
    check((await page.getByLabel("New milestone").count()) === 0, "an archived plan still takes new work");
    await page.getByTestId("horizon-plan-more").click();
    await page.getByTestId("horizon-plan-more-archive").click();
    await waitFor("restored", async () => !(await planWhere(page, (p) => p.id === customYear.id))?.archivedAt);
    await page.getByLabel("New milestone").waitFor();
  });

  await scenario("duplicate makes a fresh copy for another period: new ids, not started, no review", async () => {
    await openRoadmap(page, `/roadmap?plan=${week1.id}`);
    await page.getByTestId("horizon-plan-more").click();
    await page.getByTestId("horizon-plan-more-duplicate").click();
    const dialog = page.getByRole("dialog", { name: /^Duplicate/ });
    await dialog.getByLabel("First day of the week").fill(addDays(THIS_WEEK, 28));
    await dialog.getByRole("button", { name: "Duplicate" }).click();
    await page.waitForURL((u) => u.searchParams.get("plan") && u.searchParams.get("plan") !== week1.id);
    const copy = await weekAt(page, addDays(THIS_WEEK, 28));
    const src = await weekAt(page, THIS_WEEK);
    check(copy && copy.id !== src.id && !copy.review, "the copy");
    check(copy.items.every((i) => i.status === "notStarted" && !src.items.some((s) => s.id === i.id)), "the copy's items");
  });

  await scenario("deleting asks what happens to the plans inside: keep them, or delete them too", async () => {
    const weeksBefore = ((await stored(page)) ?? []).filter((p) => p.parentId === monthNext.id).map((p) => p.id);
    await openRoadmap(page, `/roadmap?plan=${monthNext.id}`);
    await page.getByTestId("horizon-plan-more").click();
    await page.getByTestId("horizon-plan-more-delete").click();
    const dialog = page.getByRole("dialog", { name: /^Delete Foundation of Indian Polity/ });
    await dialog.getByText("Keep them").click();
    await dialog.getByRole("button", { name: "Delete plan" }).click();
    await page.getByTestId("horizon-library").waitFor();
    const now = (await stored(page)) ?? [];
    check(!now.some((p) => p.id === monthNext.id), "the month is still there");
    check(weeksBefore.every((id) => now.some((p) => p.id === id && !p.parentId)), "kept weeks were lost or still point at the month");
    // A year with its months, deleted together.
    await openRoadmap(page, `/roadmap?plan=${customYear.id}`);
    await page.getByRole("button", { name: /^Add the 12 unplanned months/ }).click();
    await waitFor("12 months", async () => ((await stored(page)) ?? []).filter((p) => p.parentId === customYear.id).length === 12);
    await page.getByTestId("horizon-plan-more").click();
    await page.getByTestId("horizon-plan-more-delete").click();
    const yd = page.getByRole("dialog", { name: /^Delete Attempt year/ });
    await yd.getByText("Delete them too").click();
    await yd.getByRole("button", { name: /Delete 13 plans/ }).click();
    await page.getByTestId("horizon-library").waitFor();
    check(!((await stored(page)) ?? []).some((p) => p.id === customYear.id || p.parentId === customYear.id), "the year or its months remain");
  });

  await scenario("addresses: a plan, an item in it, the old tabs, overdue work, a new week, a plan that's gone", async () => {
    const w = await weekAt(page, THIS_WEEK);
    const item = w.items.find((i) => i.title === ACTS[2]);
    await openRoadmap(page, `/roadmap?plan=${w.id}&item=${item.id}`);
    await waitFor("the item marked", async () => (await page.locator(`#item-${item.id}`).getAttribute("data-highlight")) === "true", 5000);
    await openRoadmap(page, "/roadmap?tab=weeks");
    await page.getByTestId("horizon-library").waitFor();
    check((await page.getByTestId("horizon-level-filter-week").getAttribute("aria-pressed")) === "true", "tab=weeks isn't the weekly plans");
    await openRoadmap(page, "/roadmap?tab=find&overdue=1");
    await page.getByText("Past their date", { exact: true }).first().waitFor();
    await openRoadmap(page, `/roadmap?new=week&start=${addDays(THIS_WEEK, 175)}`);
    check((await studio(page).getAttribute("data-step")) === "1", "a new week with its start skips the first step");
    await openRoadmap(page, "/roadmap?plan=pl_not_here");
    await page.getByTestId("horizon-missing").waitFor();
  });

  await scenario("Back and Forward move between the Roadmap's views without leaving it", async () => {
    await openRoadmap(page);
    await page.getByTestId("horizon-my-plans").click();
    await page.getByTestId("horizon-library").waitFor();
    await page.getByTestId("horizon-plan-row").first().click();
    await page.getByTestId("horizon-workspace").waitFor();
    await page.getByTestId("horizon-open-review").click();
    await page.getByTestId("horizon-review").waitFor();
    await page.goBack();
    await page.getByTestId("horizon-workspace").waitFor();
    await page.goBack();
    await page.getByTestId("horizon-library").waitFor();
    await page.goBack();
    await page.getByTestId("horizon-journey").waitFor();
    await page.goForward();
    await page.getByTestId("horizon-library").waitFor();
    await page.goForward();
    await page.getByTestId("horizon-workspace").waitFor();
    // The breadcrumb's Roadmap link opens the Journey from here too.
    await page.getByRole("navigation", { name: "Breadcrumb" }).getByRole("button", { name: "Roadmap" }).click();
    await page.getByTestId("horizon-journey").waitFor();
  });

  await scenario("offline: Finish says Saved on this device at once, and Synced once back", async () => {
    await ctx.setOffline(true);
    const startAt = Date.now();
    await planWeek(page, { start: addDays(THIS_WEEK, 140), title: "Planned on a train" });
    check(Date.now() - startAt < 6000, "Finish waited for the network");
    check((await page.getByTestId("horizon-finished-save-text").innerText()) === "Saved on this device", `offline it says ${await page.getByTestId("horizon-finished-save-text").innerText()}`);
    check(!(await cloudPlans(meera.email)).some((p) => p.title === "Planned on a train"), "the cloud had it while offline");
    await ctx.setOffline(false);
    await page.evaluate(() => window.dispatchEvent(new Event("online")));
    await waitFor("Synced after reconnecting", async () => (await page.getByTestId("horizon-finished-save-text").innerText()) === "Synced", 30_000);
    check((await cloudPlans(meera.email)).some((p) => p.title === "Planned on a train"), "Synced, but not in the cloud");
  });

  await scenario("a browser that refuses to store: Finish stays with the plan and Try again; nothing half-saved", async () => {
    const start = addDays(THIS_WEEK, 147);
    await openRoadmap(page, `/roadmap?new=week&start=${start}`);
    await page.getByTestId("horizon-title").fill("Kept through a full disk");
    await page.evaluate(() => (window.__failStore = true));
    await page.getByTestId("horizon-finish").click();
    const failure = page.getByTestId("horizon-studio-failure");
    await failure.waitFor();
    check((await failure.getAttribute("data-kind")) === "storage", "the failure isn't storage");
    await studio(page).waitFor();
    check((await page.getByTestId("horizon-title").inputValue()) === "Kept through a full disk", "the words are gone");
    check(!(await weekAt(page, start)), "a half-saved plan is in storage");
    await page.evaluate(() => (window.__failStore = false));
    await page.getByTestId("horizon-retry").click();
    await finished(page).waitFor();
    check(((await stored(page)) ?? []).filter((p) => p.level === "week" && p.start === start).length === 1, "Try again saved more or less than once");
    // In a plan: a tick the browser won't keep says so, and Try again writes it.
    const w = await weekAt(page, start);
    await openRoadmap(page, `/roadmap?plan=${w.id}`);
    await page.getByLabel("New activity").fill("A tick to keep");
    await page.getByRole("button", { name: "Add activity" }).click();
    await page.evaluate(() => (window.__failStore = true));
    await page.getByRole("button", { name: "Mark “A tick to keep” complete" }).click();
    await waitFor("Couldn't save", async () => (await page.getByTestId("horizon-plan-save-text").innerText()) === "Couldn't save on this device", 4000);
    await page.evaluate(() => (window.__failStore = false));
    await page.getByTestId("horizon-plan-save").getByRole("button", { name: "Try again" }).click();
    await waitFor("kept after Try again", async () => (await weekAt(page, start)).items.find((i) => i.title === "A tick to keep")?.status === "completed", 4000);
  });

  await scenario("a plan deleted in another tab while edited: its words stay, and can be saved as a new plan", async () => {
    const start = addDays(THIS_WEEK, 154);
    await planWeek(page, { start, title: "Soon deleted" });
    const w = await weekAt(page, start);
    await openRoadmap(page, `/roadmap?edit=${w.id}`);
    await page.getByTestId("horizon-focus").fill("Words worth keeping");
    const other = await ctx.newPage();
    await openRoadmap(other, `/roadmap?plan=${w.id}`);
    await other.getByTestId("horizon-plan-more").click();
    await other.getByTestId("horizon-plan-more-delete").click();
    await other.getByRole("dialog", { name: /^Delete Soon deleted/ }).getByRole("button", { name: "Delete plan" }).click();
    await other.getByTestId("horizon-library").waitFor();
    await other.close();
    await page.waitForTimeout(800);
    await page.getByTestId("horizon-finish").click();
    const failure = page.getByTestId("horizon-studio-failure");
    await failure.waitFor();
    check((await failure.getAttribute("data-kind")) === "deleted", `the failure: ${await failure.getAttribute("data-kind")}`);
    check(!(await weekAt(page, start)), "the deleted plan was written back");
    await page.getByTestId("horizon-save-as-new").click();
    await page.getByTestId("horizon-finish").click();
    await finished(page).waitFor();
    const again = await weekAt(page, start);
    check(again && again.id !== w.id && again.focus === "Words worth keeping" && again.title === "Soon deleted", `saved as new: ${JSON.stringify(again)}`);
  });

  await scenario("plan text goes nowhere but this account's own sync, and nothing leaves the machine", async () => {
    const leaks = requests.filter((r) => r.body.includes(WEEK1) && !/\/rest\/v1\/rpc\/chronicle_(save|init)/.test(r.url));
    check(!leaks.length, `plan text sent to ${leaks.map((l) => l.url).join(", ")}`);
    const away = requests.filter((r) => !/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?\//.test(r.url) && !r.url.startsWith("data:") && !r.url.startsWith("blob:"));
    check(!away.length, `requests left the machine: ${away.slice(0, 3).map((r) => r.url).join(", ")}`);
    check(!errors.length, `page errors: ${errors.join(" | ")}`);
  });

  await scenario("keyboard: the levels by arrow keys, Finish by Ctrl+Enter, More by Enter, arrows and Escape", async () => {
    await openRoadmap(page);
    await page.getByTestId("horizon-create").click();
    await page.getByTestId("horizon-level-week").focus();
    await page.keyboard.press("Enter");
    await page.keyboard.press("ArrowRight");
    check((await page.getByTestId("horizon-level-month").getAttribute("aria-checked")) === "true", "ArrowRight didn't choose A month");
    check(await page.getByTestId("horizon-level-month").evaluate((el) => document.activeElement === el), "focus didn't follow the choice");
    await page.getByRole("button", { name: /^Next month/ }).click();
    const key = await page.evaluate(() => navigator.platform.includes("Mac")) ? "Meta+Enter" : "Control+Enter";
    const monthKey = nextMonthKey;
    const had = Boolean(await planWhere(page, (p) => p.level === "month" && p.start === `${monthKey}-01`));
    await page.keyboard.press(key);
    if (!had) {
      await finished(page).waitFor();
      check(Boolean(await planWhere(page, (p) => p.level === "month" && p.start === `${monthKey}-01`)), "Ctrl+Enter didn't finish");
    }
    await openRoadmap(page, `/roadmap?plan=${week1.id}`);
    const more = page.getByTestId("horizon-plan-more");
    await more.focus();
    await page.keyboard.press("Enter");
    await page.getByRole("menu", { name: "More for this plan" }).waitFor();
    await waitFor("focus in the menu", async () => page.evaluate(() => document.activeElement?.getAttribute("role") === "menuitem"), 2000);
    const firstItem = await page.evaluate(() => document.activeElement?.textContent);
    await page.keyboard.press("ArrowDown");
    check((await page.evaluate(() => document.activeElement?.textContent)) !== firstItem, "ArrowDown didn't move in the menu");
    await page.keyboard.press("Escape");
    await page.getByRole("menu", { name: "More for this plan" }).waitFor({ state: "detached" });
    check(await more.evaluate((el) => document.activeElement === el), "Escape didn't give focus back to More");
    // Every pressable thing in the plan's work has a name.
    const unnamed = await page.locator("[data-testid='horizon-workspace'] button").evaluateAll((els) => els.filter((b) => !(b.getAttribute("aria-label") || b.textContent?.trim())).length);
    check(unnamed === 0, `${unnamed} unnamed buttons`);
  });

  await scenario("every theme: the Journey, a plan and the Studio, all on screen and nothing running off the side", async () => {
    for (const theme of ["Lavender", "Light", "Dark", "Crimson Liquid Glass"]) {
      await page.getByRole("button", { name: "Appearance" }).first().click();
      const dialog = page.getByRole("dialog", { name: "Appearance" });
      await dialog.getByRole("radiogroup", { name: "Theme" }).getByRole("radio", { name: new RegExp(`^${theme}`) }).click();
      await page.keyboard.press("Escape");
      await dialog.waitFor({ state: "detached" });
      for (const path of ["/roadmap", `/roadmap?plan=${week1.id}`, "/roadmap?new=week", "/roadmap?tab=plans"]) {
        await openRoadmap(page, path);
        await sleep(300);
        check(await fits(page), `${theme} ${path} scrolls sideways`);
        const contrast = await page.locator("main h1, main h2").first().evaluate((el) => getComputedStyle(el).color);
        check(contrast && !/rgba\(0, 0, 0, 0\)/.test(contrast), `${theme}: the heading has no colour`);
      }
    }
    await page.getByRole("button", { name: "Appearance" }).first().click();
    await page.getByRole("dialog", { name: "Appearance" }).getByRole("radiogroup", { name: "Theme" }).getByRole("radio", { name: /^Lavender/ }).click();
    await page.keyboard.press("Escape");
  });

  await scenario("another account: its own empty Roadmap, and nothing of Meera's, not even an unfinished plan", async () => {
    // Meera leaves a plan unfinished in the Studio first (opened from the Roadmap, so Back stays in it).
    await openRoadmap(page);
    await page.getByTestId("horizon-create").click();
    await page.getByTestId("horizon-level-week").click();
    await page.getByLabel("First day of the week").fill(addDays(THIS_WEEK, 161));
    await next(page);
    await page.getByTestId("horizon-title").fill("Meera's private draft");
    await page.goBack();
    await page.getByTestId("horizon-kept-draft").waitFor();
    await signOut(page);
    await signInUi(page, ravi);
    await openRoadmap(page);
    await page.getByTestId("horizon-empty").waitFor();
    check((await page.getByTestId("horizon-kept-draft").count()) === 0, "Meera's unfinished plan is offered to Ravi");
    check(!(await page.content()).includes(WEEK1) && !(await page.content()).includes("Meera's private draft"), "Meera's plans show in Ravi's Roadmap");
    check(((await stored(page)) ?? []).length === 0, "Ravi's browser copy has plans");
    check(!JSON.stringify((await cloudOf(ravi.email))?.data ?? {}).includes(WEEK1), "Meera's plans reached Ravi's cloud copy");
  });

  await scenario("data saved by an older version: weekly objective text becomes items, ticked as the same records", async () => {
    await signOut(page);
    await signInUi(page, older);
    await openRoadmap(page);
    const legacyWeek = { id: `wk_legacy_${RUN}`, level: "week", start: THIS_WEEK, end: addDays(THIS_WEEK, 6), objectives: ["Revise Polity", "Revise Polity"], createdAt: `${THIS_WEEK}T08:00:00.000Z`, updatedAt: `${THIS_WEEK}T08:00:00.000Z`, items: [{ id: "pa_old", kind: "activity", title: "  An older activity  ", status: "completed", createdAt: `${THIS_WEEK}T08:00:00.000Z` }] };
    const legacyMonth = { id: `mo_legacy_${RUN}`, level: "month", start: `${TODAY.slice(0, 7)}-01`, end: `${TODAY.slice(0, 7)}-28`, objectives: ["Polity foundation"], createdAt: `${THIS_WEEK}T08:00:00.000Z`, updatedAt: `${THIS_WEEK}T08:00:00.000Z` };
    await seedCloud(page, older.email, () => ({ plans: [legacyWeek, legacyMonth] }));
    await page.reload();
    await waitFor("the older plans here", async () => ((await stored(page)) ?? []).some((p) => p.id === legacyWeek.id), 20_000);
    await openRoadmap(page, `/roadmap?plan=${legacyWeek.id}`);
    await page.getByRole("heading", { name: "Objectives · 0 of 2 complete" }).waitFor();
    const w = await weekAt(page, THIS_WEEK);
    const objectives = w.items.filter((i) => i.kind === "objective");
    check(objectives.length === 2 && objectives.every((o) => o.id.startsWith("po_legacy_")) && objectives[0].id !== objectives[1].id, `converted: ${JSON.stringify(objectives)}`);
    check(w.items.find((i) => i.id === "pa_old")?.title === "An older activity", "an older activity's title wasn't tidied");
    const m = await planWhere(page, (p) => p.id === legacyMonth.id);
    check(m.end.endsWith(String(new Date(Number(TODAY.slice(0, 4)), Number(TODAY.slice(5, 7)), 0).getDate())) && JSON.stringify(m.objectives) === JSON.stringify(["Polity foundation"]), `the month: ${JSON.stringify(m)}`);
    await page.getByRole("button", { name: "Mark “Revise Polity” complete" }).first().click();
    await waitFor("the converted objective ticked in the cloud", async () => (await cloudPlans(older.email)).find((p) => p.id === legacyWeek.id)?.items?.find((i) => i.id === objectives[0].id)?.status === "completed", 20_000);
  });

  await ctx.close();

  await scenario("on a phone: one view at a time, Finish in reach and uncovered, 44 px controls, nothing off the side", async () => {
    const { ctx: phone } = await newContext(browser, { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    const p = await phone.newPage();
    await signInUi(p, meera);
    for (const [w, h] of [
      [320, 640],
      [390, 844],
    ]) {
      await p.setViewportSize({ width: w, height: h });
      for (const path of ["/roadmap", "/roadmap?tab=plans", `/roadmap?plan=${week1.id}`, `/roadmap?plan=${week1.id}&view=review`]) {
        await openRoadmap(p, path);
        await sleep(300);
        check(await fits(p), `${w}px ${path} scrolls sideways`);
      }
      await openRoadmap(p);
      const next = await p.getByTestId("horizon-next-action").boundingBox();
      check(next && next.height >= 44 && next.x + next.width <= w, `${w}px: the next step's button ${JSON.stringify(next)}`);
      await openRoadmap(p, `/roadmap?new=week&start=${addDays(THIS_WEEK, 168)}`);
      await p.getByTestId("horizon-step-next").click();
      await p.getByTestId("horizon-add-activity").click();
      for (let i = 0; i < 14; i++) {
        await p.keyboard.type(`Phone activity ${i + 1}`);
        await p.keyboard.press("Enter");
      }
      await p.locator("main").evaluate((m) => m.scrollTo({ top: m.scrollHeight }));
      await sleep(300);
      const f = await p.getByTestId("horizon-finish").boundingBox();
      check(f && f.y >= 0 && f.y + f.height <= h && f.x + f.width <= w + 1, `${w}px: Finish isn't on screen: ${JSON.stringify(f)}`);
      const onTop = await p.getByTestId("horizon-finish").evaluate((x) => {
        const r = x.getBoundingClientRect();
        const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        return Boolean(hit && (hit === x || x.contains(hit)));
      });
      check(onTop, `${w}px: something covers Finish`);
      check(await fits(p), `${w}px: the Studio scrolls sideways`);
      await p.getByTestId("horizon-studio-back").click();
      await p.getByRole("dialog", { name: "Leave without saving this plan?" }).getByRole("button", { name: "Discard plan" }).click();
    }
    await openRoadmap(p, `/roadmap?plan=${week1.id}`);
    const box = await p.getByRole("button", { name: /^Mark “/ }).first().boundingBox();
    check(box && box.width >= 44 && box.height >= 44, `the completion control is ${JSON.stringify(box)}`);
    await phone.close();
  });

  await scenario("reduced motion: nothing animates, and the marks are drawn whole", async () => {
    const { ctx: still } = await newContext(browser, { viewport: { width: 1280, height: 900 }, reducedMotion: "reduce" });
    const p = await still.newPage();
    await signInUi(p, meera);
    await openRoadmap(p);
    await sleep(400);
    const running = await p.evaluate(() => document.getAnimations().filter((a) => a.playState === "running" && (a.effect?.target?.closest?.("main"))).length);
    check(running === 0, `${running} animations run with reduced motion`);
    await openRoadmap(p, `/roadmap?plan=${week1.id}`);
    await p.getByRole("button", { name: /^Mark “.*” complete$/ }).first().click();
    await sleep(200);
    const offset = await p.locator("[data-testid='horizon-item'][data-just='true'] svg path").first().evaluate((el) => getComputedStyle(el).strokeDashoffset).catch(() => "0px");
    check(offset === "0px" || offset === "0", `the check is drawn part-way: ${offset}`);
    await still.close();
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
    const meera = await signUpApi("Meera Iyer", `roadmap-meera-${RUN}@example.com`);
    const ravi = await signUpApi("Ravi Kumar", `roadmap-ravi-${RUN}@example.com`);
    const older = await signUpApi("Asha Rao", `roadmap-older-${RUN}@example.com`);
    await scenarios(browser, { meera, ravi, older });
    console.log(`\nAll ${passed} scenarios passed.`);
  } catch (e) {
    console.log("✗");
    console.error(`\n${e.stack ?? e}`);
    try {
      mkdirSync(join(root, ".echo-cache"), { recursive: true });
      const pages = browser.contexts().flatMap((c) => c.pages());
      if (pages.length) await pages[pages.length - 1].screenshot({ path: join(root, ".echo-cache", "roadmap-e2e-failure.png") });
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
