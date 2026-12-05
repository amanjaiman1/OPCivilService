#!/usr/bin/env node
/**
 * Multi-account checks in a real browser, against the local mock Supabase.
 *
 *     npx playwright install chromium     # once
 *     npm run test:e2e                     # builds against the mock, then runs
 *     npm run test:e2e -- --no-build       # reuse the last build
 *
 * Every account, browser profile ("device") and database used here is local
 * and thrown away at the end. The build it makes points at the mock, so run
 * `npm run build` again before using the app for real.
 */

import { spawn, execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const APP = "http://localhost:3100";
const MOCK = "http://localhost:54321";
// Each run creates its own accounts in the local mock Supabase.
const PASSWORD = randomUUID();

const mockEnv = Object.fromEntries(
  execFileSync("node", ["scripts/mock-supabase.mjs", "--print-env"], { cwd: root, encoding: "utf8" })
    .trim()
    .split("\n")
    .map((line) => line.split(/=(.*)/s).slice(0, 2)),
);
const env = { ...process.env, ...mockEnv, NEXT_TELEMETRY_DISABLED: "1", MOCK_APP_URL: APP };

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
const mock = async (path) => (await fetch(`${MOCK}${path}`)).json();
async function cloudOf(email) {
  return mock(`/__mock/snapshot?email=${encodeURIComponent(email)}`);
}
async function waitFor(what, test, timeout = 20_000) {
  const until = Date.now() + timeout;
  for (;;) {
    const value = await test();
    if (value) return value;
    if (Date.now() > until) throw new Error(`timed out waiting for ${what}`);
    await new Promise((r) => setTimeout(r, 300));
  }
}
const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const storageOf = (page) =>
  page.evaluate(() => Object.fromEntries(Object.keys(localStorage).map((k) => [k, localStorage.getItem(k)])));
const sessionOf = async (page) => JSON.parse((await storageOf(page))["upsc-chronicle-auth"] ?? "null");

/* ── flows ─────────────────────────────────────────────────────── */

async function signUp(page, name, email) {
  await page.goto(`${APP}/signup`);
  await page.getByLabel("Your name").fill(name);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByLabel("Confirm password").fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
  await page.getByText("Welcome. Let's make this yours.").waitFor();
}

async function onboard(page, expectedName) {
  const nameField = page.getByLabel("What should we call you?");
  check((await nameField.inputValue()) === expectedName, "setup should start with the name given at sign-up");
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByText("Which attempt are you preparing for?").waitFor();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: "Start my chronicle" }).click();
}

/** The morning check-in can be skipped; scenario 9 records sleep properly. */
async function passSleepPromptIfShown(page) {
  const prompt = page.getByTestId("sleep-prompt");
  try {
    await prompt.waitFor({ timeout: 4000 });
  } catch {
    return;
  }
  await prompt.getByRole("button", { name: "Skip for today" }).click();
  await prompt.waitFor({ state: "detached" });
}

/**
 * The lessons (Project LUMEN) are never offered by themselves in the run (the
 * auto-off flag set on every context keeps them away), so there's normally
 * nothing to pass. As a belt-and-braces guard this still closes a lesson or
 * its offer card if one is somehow on screen, then returns quickly.
 */
async function passTourIfShown(page) {
  try {
    await page.waitForURL(/\/dashboard(?:[?#]|$)/, { timeout: 8000 });
  } catch {
    // Not the dashboard; the guard below still runs.
  }
  const player = page.locator(".lumen-root").first();
  if (await player.isVisible().catch(() => false)) {
    await player.getByRole("button", { name: /^(Close lesson|Close|Maybe later)$/ }).first().click().catch(() => {});
    await player.waitFor({ state: "detached", timeout: 4000 }).catch(() => {});
    return;
  }
  const offer = page.getByRole("button", { name: /^(Not now|Maybe later)$/ }).first();
  if (await offer.isVisible().catch(() => false)) await offer.click().catch(() => {});
}

/** Picks a time in the sleep card's picker, by typing or by tapping hour and minute. */
async function pickTime(page, field, { type, hour, minute }) {
  await field.click();
  const sheet = page.getByTestId("time-sheet");
  await sheet.waitFor();
  if (type) {
    await sheet.getByLabel("Or type it").fill(type);
    await sheet.getByRole("button", { name: "Set", exact: true }).click();
  } else {
    await sheet.getByRole("button", { name: hour, exact: true }).click();
    await sheet.getByRole("button", { name: minute, exact: true }).click();
  }
  await sheet.waitFor({ state: "detached" });
}
const lifeDayOf = async (email, date) => (await cloudOf(email))?.data?.lifeLog?.find((l) => l.date === date);
const htmlAttr = (pg, name) => pg.evaluate((n) => document.documentElement.getAttribute(n), name);

async function signIn(page, email, password = PASSWORD) {
  await page.goto(`${APP}/login`);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
}

async function signOut(page) {
  await page.getByRole("button", { name: /^Account:/ }).click();
  await page.getByRole("dialog", { name: "Account" }).getByRole("button", { name: "Sign out" }).click();
  await page.waitForURL(/\/welcome/);
}

/**
 * Today's entry in the composer (new or existing). /journal is Daily Capture
 * now; the entry dialog it shares its form with opens from History.
 */
async function openComposer(page) {
  await page.goto(`${APP}/journal/history?new=1`);
  const composer = page.getByRole("dialog", { name: /^(New|Edit) entry$/ });
  await composer.waitFor();
  return composer;
}

/** Picks files in the composer and waits until each is uploaded and attached. */
async function attachFiles(composer, files) {
  await composer.getByTestId("attachment-input").setInputFiles(files);
  for (const f of files) await composer.getByRole("button", { name: `Preview ${f.name}` }).waitFor({ timeout: 20_000 });
}

async function saveComposer(page, composer) {
  await composer.getByRole("button", { name: /^Save (entry|changes)$/ }).click();
  await composer.waitFor({ state: "detached" });
  // The day's first real entry is celebrated (the morning check-in no longer
  // pre-creates it). Close the celebration so the run can carry on.
  const party = page.getByRole("dialog", { name: "Day accomplished" });
  try {
    await party.waitFor({ timeout: 2500 });
  } catch {
    return;
  }
  await party.getByRole("button", { name: "Keep going" }).click();
  await party.waitFor({ state: "detached" });
}

/** Your day's Review & finish, then Finish my entry; waits for "Your day is recorded." and closes it with Done. */
async function finishDay(page) {
  const day = page.getByRole("dialog", { name: "Your day", exact: true });
  await day.getByTestId("day-review-button").click();
  await day.getByTestId("day-finish").click();
  await day.getByTestId("day-done").waitFor({ timeout: 20_000 });
  check((await day.getByTestId("day-done").getAttribute("data-tone")) !== "problem", `Your day didn't save: ${await day.getByTestId("day-done").innerText()}`);
  await day.getByTestId("day-done-button").click();
  await day.waitFor({ state: "detached" });
}

async function writeJournal(page, highlight, { files } = {}) {
  const composer = await openComposer(page);
  if ((await composer.getByLabel("Subject 1", { exact: true }).count()) === 0) {
    await composer.getByRole("button", { name: "Add a subject" }).click();
  }
  await composer.getByLabel("Subject 1", { exact: true }).selectOption({ label: "Polity & Governance" });
  await composer.getByLabel("Hours for subject 1", { exact: true }).fill("5");
  await composer.getByPlaceholder("One line that captures the day").fill(highlight);
  if (files) await attachFiles(composer, files);
  await saveComposer(page, composer); // no confirmation step any more
}

/** A 1×1 PNG and a short text file, as Playwright file payloads. */
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);
const textFile = (name, text) => ({ name, mimeType: "text/plain", buffer: Buffer.from(text) });
const storedFor = (userId) => mock(`/__mock/storage?user=${userId}`);

async function addHabit(page, name, { navigate = true } = {}) {
  if (navigate) await page.goto(`${APP}/habits`);
  // Project RHYTHM: New habit opens the Habit Studio (Build my first habit on an empty page).
  await page.getByTestId("habit-new").or(page.getByTestId("habit-first")).first().click();
  // Project INTENT: the habit starts from a sentence, and its name comes from it.
  await page.getByLabel("What would you like to do consistently?").fill(name);
  await page.getByLabel("Habit name").waitFor();
  await page.getByRole("button", { name: "Finish & build habit", exact: true }).click();
  await page.getByRole("heading", { name }).waitFor();
}

/** How see-through the first card in <main> is: 1 is solid, lower is glass. */
async function cardAlpha(page) {
  return page.evaluate(() => {
    const c = getComputedStyle(document.querySelector("main .bg-card")).backgroundColor;
    const m = /rgba?\(([^)]+)\)/.exec(c);
    const parts = m ? m[1].split(/[ ,/]+/).filter(Boolean) : [];
    return parts.length === 4 ? Number(parts[3]) : 1;
  });
}

async function dashboardGreets(page, firstName) {
  await page.getByText(new RegExp(`, ${firstName}\\.`)).first().waitFor();
}

async function phaseOne(page, phone, student) {
  await signUp(page, student.name, student.email);
  await onboard(page, student.name);
  await passSleepPromptIfShown(page);
  await passTourIfShown(page);
  // Project HORIZON: the Planning Studio, from the empty Roadmap's one action.
  await page.goto(`${APP}/roadmap`);
  await page.getByRole("button", { name: /^Create my first plan/ }).click();
  const form = page.getByTestId("horizon-studio");
  await form.getByRole("radio", { name: /^The next 7 days/ }).click();
  await form.getByRole("button", { name: /^Next: Intention/ }).click();
  await form.getByLabel("Title", { exact: true }).fill("Independent Polity week");
  await form.getByRole("button", { name: /^Next: Actions/ }).click();
  for (const [index, title] of ["Complete Federal practice drill", "Write a weekly answer"].entries()) {
    await form.getByRole("button", { name: "Add an objective" }).click();
    await form.getByRole("textbox", { name: `Objective ${index + 1}` }).fill(title);
  }
  await form.getByRole("button", { name: "Add a milestone" }).click();
  await form.getByRole("textbox", { name: "Milestone 1" }).fill("Finish the first practice set");
  await form.getByRole("button", { name: "Finish planning" }).first().click();
  await page.getByTestId("horizon-finished").getByText("Independent Polity week").waitFor();
  await page.getByRole("button", { name: /^Open plan/ }).click();
  await page.getByRole("heading", { name: "Independent Polity week" }).waitFor();

  const first = await waitFor("standalone plan in the cloud", async () => {
    const snapshot = await cloudOf(student.email);
    return snapshot?.data?.plans?.find((plan) => plan.title === "Independent Polity week");
  });
  check(first.items.filter((item) => item.kind === "objective").length === 2, "weekly objectives were not saved as items");
  await page.getByRole("button", { name: "Mark “Write a weekly answer” complete" }).click();
  await page.getByRole("button", { name: "Mark “Write a weekly answer” not done" }).click();

  await page.goto(`${APP}/journal?new=1`);
  const targets = page.getByRole("region", { name: "Your weekly targets" });
  await targets.getByRole("checkbox", { name: /^Complete Federal practice drill/ }).check();
  await targets.getByRole("checkbox", { name: /^Finish the first practice set/ }).check();
  await page.getByLabel("Topic subject").selectOption({ label: "Polity & Governance" });
  await page.getByRole("combobox", { name: "Search or enter a topic" }).fill("Federal practice drill");
  await page.getByRole("option", { name: /Add .Federal practice drill/ }).click();
  await targets.getByText(/Matches a topic you logged/).waitFor();
  await page.waitForFunction(() => Object.keys(sessionStorage).some((key) => key.startsWith("upsc-capture-draft:") && sessionStorage.getItem(key)?.includes("weeklyTargets")));
  await page.reload();
  await targets.getByRole("checkbox", { name: /^Complete Federal practice drill/, checked: true }).waitFor();
  if (process.env.OPC_PHASE_EVIDENCE) {
    await targets.screenshot({ path: join(process.env.OPC_PHASE_EVIDENCE, "weekly-targets-desktop.png") });
  }
  await finishDay(page);
  const synced = await waitFor("topic, journal, revision and plan saved together", async () => {
    const snapshot = await cloudOf(student.email);
    const data = snapshot?.data;
    const item = data?.plans?.find((plan) => plan.id === first.id)?.items?.find((record) => record.kind === "objective" && record.status === "completed");
    const topic = data?.subjects?.flatMap((subject) => subject.topics).find((record) => record.name === "Federal practice drill");
    return item && topic && data?.revisions?.some((revision) => revision.topicId === topic.id) ? { data, item, topic } : null;
  });
  check(synced.topic.status === "learning", "Subject Progress did not receive study credit");
  check(synced.item.journalDates.includes(today()), "weekly objective did not link to today's journal");
  check(synced.data.goals.length === 0, "the workflow made a goal");

  await page.goto(`${APP}/roadmap?plan=${first.id}`);
  await page.getByRole("heading", { name: "Objectives · 1 of 2 complete" }).waitFor();
  await page.getByRole("heading", { name: "Milestones · 1 of 1 reached" }).waitFor();
  // The review: the evidence, then Finish review, back on the plan; the snapshot is kept with it.
  await page.getByRole("button", { name: /^Review this week/ }).first().click();
  await page.getByTestId("horizon-evidence-completed").getByText("Finish the first practice set").waitFor();
  await page.getByRole("button", { name: "Finish review", exact: true }).click();
  await page.getByTestId("horizon-finished").getByText("Your review is saved.").waitFor();
  await page.getByRole("button", { name: "Open the review", exact: true }).click();
  await page.getByText(/Saved activity snapshot/).waitFor();

  const mobile = await phone.newPage();
  await mobile.setViewportSize({ width: 390, height: 844 });
  await signIn(mobile, student.email);
  await dashboardGreets(mobile, student.name.split(" ")[0]);
  await mobile.goto(`${APP}/roadmap?plan=${first.id}`);
  await mobile.getByRole("heading", { name: "Objectives · 1 of 2 complete" }).waitFor();
  const complete = mobile.getByRole("button", { name: "Mark “Complete Federal practice drill” not done" });
  const box = await complete.boundingBox();
  check(box?.height >= 44 && box?.width >= 44, "objective check control is too small to use on a phone");
  check(await mobile.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), "Roadmap overflows horizontally on a phone");
  if (process.env.OPC_PHASE_EVIDENCE) {
    await mobile.locator("section").filter({ has: mobile.getByRole("heading", { name: "Objectives · 1 of 2 complete" }) }).first()
      .screenshot({ path: join(process.env.OPC_PHASE_EVIDENCE, "weekly-objectives-mobile.png") });
  }
  await complete.click();
  await waitFor("phone completion change synced", async () => {
    const snapshot = await cloudOf(student.email);
    return snapshot?.data?.plans?.find((plan) => plan.id === first.id)?.items?.find((item) => item.id === synced.item.id)?.status === "notStarted";
  });

  await page.goto(`${APP}/habits`);
  await page.getByTestId("habit-new").or(page.getByTestId("habit-first")).first().click();
  await page.getByLabel("What would you like to do consistently?").fill("Recall each day");
  await page.getByRole("button", { name: /^More options/ }).click();
  await page.getByLabel("Category").selectOption("Revision");
  await page.getByText("One revision completes this habit automatically on a scheduled day.").waitFor();
  await page.getByRole("button", { name: "Finish & build habit", exact: true }).click();
  await page.getByRole("heading", { name: "Recall each day" }).waitFor();
  await page.goto(`${APP}/revision`);
  await page.getByRole("button", { name: "Edit Federal practice drill" }).click();
  await page.getByLabel("Next due").fill(today());
  await page.getByRole("button", { name: "Save changes", exact: true }).click();
  await page.getByRole("button", { name: "Recalled", exact: true }).click();
  await page.getByText(/“Federal practice drill” recalled/).waitFor();
  const pass = await waitFor("revision pass in the cloud", async () => {
    const snapshot = await cloudOf(student.email);
    return snapshot?.data?.revisions?.find((item) => item.topicId === synced.topic.id && item.passes?.includes(today()));
  });
  check(pass.passes.length === 1, "Revision wrote more than one pass on the day");
  await page.goto(`${APP}/habits`);
  await page.getByRole("heading", { name: "Recall each day" }).waitFor();
  await page.getByText(/Updates from Revision/, { exact: false }).first().waitFor();

  await page.goto(`${APP}/goals`);
  // Targets shared from the weekly Roadmap have their own section (Project ASCEND).
  // With no goals of the student's own yet, the completed one shows beside the open one.
  const shared = page.getByRole("region", { name: "From your weekly Roadmap" });
  await shared.getByRole("link", { name: /Complete Federal practice drill/ }).waitFor();
  const milestone = shared.getByRole("link", { name: /Finish the first practice set/ });
  await milestone.waitFor();
  await milestone.click();
  await page.waitForURL((url) => url.pathname === "/roadmap" && url.searchParams.get("plan") === first.id && url.searchParams.has("item"));
  await page.goto(`${APP}/goals`);
  await page.getByRole("button", { name: "Set my first goal", exact: true }).click();
  const goal = page.getByTestId("goal-studio");
  // Project INTENT: one sentence; the engine suggests study hours for this week.
  await goal.getByLabel("What would you like to achieve?").fill("Study five hours this week");
  await goal.getByText("Updates automatically").waitFor();
  await goal.getByRole("button", { name: "Finish & create goal", exact: true }).click();
  await goal.waitFor({ state: "detached" });
  await page.locator("[data-goal-id]").filter({ has: page.getByRole("button", { name: "Open goal: Study five hours this week", exact: true }) }).first().waitFor();
  // Now there is a list: the completed target waits under Completed.
  check((await shared.getByRole("link", { name: /Finish the first practice set/ }).count()) === 0, "a completed Roadmap target shows with the open ones");
  await page.getByRole("button", { name: /^Completed ·/ }).click();
  await shared.getByRole("link", { name: /Finish the first practice set/ }).waitFor();
}

async function phaseTwo(page, student) {
  await signUp(page, student.name, student.email);
  await onboard(page, student.name);
  await passSleepPromptIfShown(page);
  await passTourIfShown(page);
  await page.getByRole("heading", { name: "Home", exact: true }).waitFor();
  // Project ONE: the dock's Crown opens Your day (Daily Capture) in one
  // press, and the command wheel's centre, Add entry, opens it too. Focus
  // comes back to the button that opened it.
  const trigger = page.getByTestId("dock-add-entry");
  const entry = page.getByRole("menuitem", { name: "Add entry", exact: true });
  const openCapture = async () => {
    await trigger.click();
  };
  const workspace = page.getByRole("dialog", { name: "Your day", exact: true });
  const evidence = process.env.OPC_PHASE_EVIDENCE;
  await page.setViewportSize({ width: 1440, height: 960 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  const home = page.url();
  const dock = page.getByRole("navigation", { name: "Dock" });
  await dock.getByTestId("quick-actions-plus").click();
  const desktopEntry = await entry.boundingBox();
  await dock.getByTestId("quick-actions-plus").click();
  const crownBox = await trigger.boundingBox();
  const rail = page.getByRole("navigation", { name: "Global actions" });
  check(desktopEntry && Math.abs(desktopEntry.x + desktopEntry.width / 2 - 720) <= 1, "desktop Capture is centered");
  check(crownBox && Math.abs(crownBox.x + crownBox.width / 2 - 720) <= 1, "the Crown isn't in the dock's middle");
  check(!(await rail.getByRole("link", { name: "Home", exact: true }).count()), "Home is still in the desktop rail");
  check(!(await rail.getByRole("button", { name: /Log entry|Log today|Add entry|Quick actions/ }).count()), "Capture is still in the desktop rail");
  check(!(await rail.getByRole("link", { name: "DoOrDie — Home" }).count()), "signed-in desktop rail still shows the brand shortcut");
  await openCapture();
  await workspace.waitFor();
  check(page.url() === home, "opening from Home changed the address");
  await workspace.getByRole("button", { name: "Close", exact: true }).first().click();
  await workspace.waitFor({ state: "detached" });
  check(await trigger.evaluate((element) => document.activeElement === element), "closing did not restore focus");
  if (evidence) await page.screenshot({ path: join(evidence, "after-desktop.png") });

  await page.goto(`${APP}/journal`);
  await page.getByRole("heading", { name: "Daily Journal", exact: true }).waitFor();
  check(await workspace.count() === 0, "the ordinary journal opened Capture");
  await page.goto(`${APP}/subjects`);
  await trigger.waitFor();
  const subjects = page.url();
  const timings = [];
  for (let run = 0; run < 3; run++) {
    const start = Date.now();
    await openCapture();
    await workspace.waitFor();
    timings.push(Date.now() - start);
    await workspace.getByRole("button", { name: "Close", exact: true }).first().click();
    await workspace.waitFor({ state: "detached" });
  }
  console.log(`
Capture button to visible dialog (ms, first/next/next): ${timings.join(", ")}`);
  await page.keyboard.press("Alt+n");
  await workspace.waitFor();
  await page.keyboard.press("Alt+n");
  check(await workspace.count() === 1 && page.url() === subjects, "keyboard opening duplicated Capture or changed pages");
  await workspace.getByTestId("day-category-day").click();
  await workspace.getByRole("button", { name: /Add a subject/ }).click();
  const subject = workspace.getByLabel("Subject 1", { exact: true });
  const polity = await subject.selectOption({ label: "Polity & Governance" });
  const topicSubject = workspace.getByLabel("Topic subject");
  check(await topicSubject.inputValue() === polity[0], "Topics should default to the first subject entered");
  await page.waitForFunction(() => {
    const study = document.querySelector('[aria-label="Subject 1"]')?.closest("section");
    return study && getComputedStyle(study, "::after").content !== "none";
  });
  await workspace.getByRole("button", { name: /Add a subject/ }).click();
  const second = workspace.getByLabel("Subject 2", { exact: true });
  const [other, third] = await second.evaluate((element, first) =>
    Array.from(element.options).map((option) => option.value).filter((value) => value && value !== first), polity[0],
  );
  await second.selectOption(other);
  check(await topicSubject.inputValue() === other, "Topics should follow the latest Study subject");
  await topicSubject.selectOption(polity[0]);
  check(await topicSubject.inputValue() === polity[0], "the topic subject can still be chosen manually");
  await subject.selectOption(third);
  check(await topicSubject.inputValue() === third, "editing an earlier Study row updates the default");
  await subject.selectOption(polity[0]);
  await workspace.getByRole("button", { name: "Remove subject 2" }).click();
  await workspace.getByLabel("Hours for subject 1", { exact: true }).fill("2");
  const hours = workspace.getByLabel("Hours for subject 1", { exact: true });
  await hours.fill("25");
  await workspace.getByTestId("day-review-button").click();
  await workspace.getByTestId("day-finish").click();
  await workspace.getByTestId("day-done-failed").getByText(/A day cannot exceed|Study time cannot|24 hours/i).first().waitFor();
  check(await workspace.isVisible(), "validation closed the form");
  check((await workspace.getByTestId("day-done-title").innerText()) === "Your day isn't saved yet.", "a failed save says the day is recorded");
  // Back to the Daily Journal, the hours still there to fix.
  await workspace.getByTestId("day-retry-day").click();
  await hours.waitFor();
  await hours.fill("2");
  const mood = workspace.getByRole("slider", { name: "Mood", exact: true });
  await mood.press("End");
  check(await mood.inputValue() === "5" && await mood.getAttribute("aria-valuetext") === "5 of 5, In flow", "the Mood slider selects and describes level five");
  await mood.press("ArrowLeft");
  check(await mood.inputValue() === "4", "the Mood slider steps by one");
  const study = workspace.getByRole("tab", { name: "Daily Journal", exact: true });
  await study.focus();
  await study.press("ArrowRight");
  const life = workspace.getByRole("tab", { name: /^Life/ });
  check(await life.getAttribute("aria-selected") === "true", "arrow key did not select Life");
  await workspace.getByTestId("life-form").waitFor();
  if (evidence) await workspace.screenshot({ path: join(evidence, "after-life.png") });
  await page.goBack();
  await workspace.waitFor({ state: "detached" });
  check(page.url() === subjects, "Back left the underlying page instead of closing Capture");
  await openCapture();
  await workspace.getByTestId("day-continue-notice").waitFor();
  await workspace.getByTestId("day-category-day").click();
  await workspace.getByLabel("Hours for subject 1", { exact: true }).waitFor();
  check(await workspace.getByLabel("Hours for subject 1", { exact: true }).inputValue() === "2", "draft was lost on Back");
  check(await mood.inputValue() === "4", "the Mood choice was lost on Back");
  await workspace.getByRole("button", { name: "Close", exact: true }).first().click();
  await page.getByRole("dialog", { name: "Close without saving?" }).getByRole("button", { name: "Close", exact: true }).last().click();
  await workspace.waitFor({ state: "detached" });

  const date = new Date();
  date.setDate(date.getDate() - 1);
  const yesterday = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
  await page.goto(`${APP}/journal?section=life&date=${yesterday}`);
  await workspace.getByTestId("life-form").waitFor();
  check((await page.getByTestId("your-day").getAttribute("data-day")) === yesterday, "the historical date was lost");
  await workspace.getByTestId("day-date").click();
  check(await workspace.getByLabel("Date", { exact: true }).inputValue() === yesterday, "the date field doesn't show the historical date");
  await workspace.getByTestId("day-date").click();
  await workspace.getByRole("button", { name: "Choose fields" }).click();
  const fields = page.getByRole("dialog", { name: "What you track" });
  for (const field of ["Walking", "Running", "Meditation", "Weight", "Deep work"]) {
    const option = fields.getByRole("button", { name: new RegExp(`^${field}`) });
    if ((await option.getAttribute("aria-pressed")) === "false") await option.click();
  }
  await fields.getByRole("button", { name: "Save", exact: true }).click();
  for (const name of ["Exercise (min)", "Walked (km)", "Ran (km)", "Water (L)", "Meditation (min)", "Screen time (min)", "Weight (kg)", "Deep work (h)", "Time asleep, if different (h)"]) {
    check(await workspace.getByLabel(name, { exact: true }).isVisible(), `missing Life field: ${name}`);
  }
  await workspace.getByLabel("Water (L)", { exact: true }).fill("0");
  if (evidence) await workspace.screenshot({ path: join(evidence, "after-life.png") });
  await workspace.getByTestId("day-review-button").click();
  await workspace.getByTestId("day-finish").click();
  await workspace.getByTestId("day-done").waitFor({ timeout: 20_000 });
  await waitFor("zero water and no unrelated reading in the cloud", async () => {
    const saved = await lifeDayOf(student.email, yesterday);
    return saved?.waterLiters === 0 && saved?.weightKg === undefined;
  });
  await workspace.getByTestId("day-done-button").click();
  await workspace.waitFor({ state: "detached" });
  await page.reload();
  await page.getByRole("heading", { name: "Daily Journal", exact: true }).waitFor();
  check(await workspace.count() === 0, "the dismissed explicit link reopened Capture");

  await page.goto(`${APP}/revision`);
  await waitFor("saved profile from Life fields", async () => (await cloudOf(student.email))?.data?.profile?.lifeFields?.length === 9);
  // Everything except the walkthroughs progress field, which the walkthrough
  // itself legitimately writes; nothing else about the account may change.
  const withoutWalkthroughs = (data) => {
    const clone = JSON.parse(JSON.stringify(data ?? null));
    if (clone?.profile) delete clone.profile.walkthroughs;
    return JSON.stringify(clone);
  };
  const before = withoutWalkthroughs((await cloudOf(student.email))?.data);
  // The page's "Show me how" button opens this page's lesson (Project LUMEN).
  // It runs entirely on synthetic data and must change no real record.
  const tourButton = page.getByRole("button", { name: /^Show me how this page works/ }).first();
  await tourButton.click();
  const walk = page.locator(".lumen-root").first();
  await walk.waitFor();
  // The introduction writes nothing; Show me starts the lesson.
  await walk.getByTestId("lumen-show").click();
  // Two steps on are the connected outcomes, each saying how it happens.
  await walk.getByTestId("lumen-continue").click();
  await walk.getByTestId("lumen-continue").click();
  await walk.getByText("Happens automatically").first().waitFor({ timeout: 8000 });
  if (evidence) await walk.screenshot({ path: join(evidence, "after-walkthrough.png") });
  await walk.getByRole("button", { name: "Close lesson" }).click();
  await walk.waitFor({ state: "detached" });
  check(await tourButton.evaluate((element) => document.activeElement === element), "the lesson did not restore focus to its button");
  // Its own progress is recorded (and synced); no other record changes.
  await waitFor("lesson progress recorded", async () => Boolean((await cloudOf(student.email))?.data?.profile?.walkthroughs?.revision));
  check(before === withoutWalkthroughs((await cloudOf(student.email))?.data), "the lesson changed account data beyond its own progress");

  await page.goto(`${APP}/settings#appearance`);
  await page.getByRole("radio", { name: /^Dark/ }).click();
  await waitFor("dark theme", async () => (await htmlAttr(page, "data-surface")) === "black");
  await page.goto(`${APP}/revision`);
  for (const [width, height] of [[320, 720], [390, 844], [768, 1024], [1024, 768], [1720, 1000]]) {
    await page.setViewportSize({ width, height });
    check(!(await page.getByRole("link", { name: "DoOrDie — Home" }).count()), `signed-in chrome still shows the brand shortcut at ${width}px`);
    await openCapture();
    await workspace.getByTestId("day-category-life").click();
    await workspace.getByTestId("life-form").waitFor();
    // The sheet rises into place: measured once it has.
    await waitFor("the sheet settled", async () => {
      const a = await workspace.boundingBox();
      await new Promise((r) => setTimeout(r, 120));
      const b = await workspace.boundingBox();
      return a && b && Math.abs(a.y - b.y) < 0.5 && Math.abs(a.height - b.height) < 0.5;
    });
    const box = await workspace.boundingBox();
    check(box && box.x >= 0 && box.x + box.width <= width + 1 && box.y + box.height <= height + 1, `Capture exceeds ${width}×${height}`);
    const overflow = await workspace.evaluate((element) => element.scrollWidth > element.clientWidth + 1);
    check(!overflow, `Capture has horizontal overflow at ${width}px`);
    if (evidence && width === 390) await workspace.screenshot({ path: join(evidence, "after-mobile.png") });
    await workspace.getByRole("button", { name: "Close", exact: true }).first().click();
    const close = page.getByRole("dialog", { name: "Close without saving?" });
    if (await close.isVisible()) await close.getByRole("button", { name: "Close", exact: true }).last().click();
    else {
      await Promise.race([close.waitFor(), workspace.waitFor({ state: "detached" })]);
      if (await close.isVisible()) await close.getByRole("button", { name: "Close", exact: true }).last().click();
    }
    await workspace.waitFor({ state: "detached" });
  }

  const bedtime = new Date();
  bedtime.setHours(22, 25, 0, 0);
  const night = new Date(bedtime);
  night.setDate(night.getDate() + 1);
  const nightDate = night.toLocaleDateString("en-CA");
  await page.clock.setFixedTime(bedtime);
  await page.goto(`${APP}/revision`);
  const bedAction = page.getByRole("button", { name: "Going to bed now" });
  const confirmBedtime = page.getByRole("dialog", { name: "Record bedtime?" });
  await bedAction.click();
  await confirmBedtime.getByRole("button", { name: "Cancel", exact: true }).click();
  await confirmBedtime.waitFor({ state: "detached" });
  check(!(await lifeDayOf(student.email, nightDate))?.bedtime, "cancelling bedtime wrote a sleep record");
  await bedAction.click();
  await confirmBedtime.getByRole("button", { name: "Record bedtime", exact: true }).click();
  await waitFor("confirmed bedtime in the cloud", async () => (await lifeDayOf(student.email, nightDate))?.bedtime === "22:25");
}

async function phaseThree(page, student) {
  await page.setViewportSize({ width: 1440, height: 960 });
  // Keep the simulated morning before the real clock so the overnight jump
  // does not also expire the mock auth token against the browser clock.
  const evening = new Date(Date.now() - 7 * 60 * 60 * 1000);
  evening.setDate(evening.getDate() - 1);
  evening.setHours(23, 30, 0, 0);
  await page.clock.setFixedTime(evening);
  await signUp(page, student.name, student.email);
  await onboard(page, student.name);
  await passSleepPromptIfShown(page);
  await passTourIfShown(page);
  await page.goto(`${APP}/wellbeing?sleep=reminder`);
  await page.getByText("Bedtime reminder", { exact: true }).waitFor();
  await page.getByTestId("sleep-card").getByRole("button", { name: /Going to bed now/ }).click();

  const morning = new Date(evening);
  morning.setDate(morning.getDate() + 1);
  morning.setHours(7, 0, 0, 0);
  const night = morning.toLocaleDateString("en-CA");
  await waitFor("bedtime without wake-up", async () => {
    const row = await lifeDayOf(student.email, night);
    return row?.bedtime === "23:30" && !row.wakeTime && row.sleepHours === undefined;
  });
  await page.clock.setFixedTime(morning);
  await page.reload();
  const checkIn = page.getByTestId("sleep-prompt");
  await checkIn.getByRole("button", { name: /Last night · Went to bed: 11:30 PM|Last night · Went to bed: 23:30/i }).waitFor();
  await checkIn.getByRole("button", { name: /Today morning · Woke up: 7:00 AM|Today morning · Woke up: 07:00/i }).waitFor();
  check(!(await lifeDayOf(student.email, night))?.wakeTime, "opening check-in persisted the suggested wake-up");
  await checkIn.getByRole("button", { name: "30 min awake", exact: true }).click();
  await checkIn.getByText("30m awake · 7h asleep").waitFor();
  const evidence = process.env.OPC_PHASE_EVIDENCE;
  await page.setViewportSize({ width: 390, height: 844 });
  if (evidence) await checkIn.screenshot({ path: join(evidence, "morning-check-in.png") });
  await checkIn.getByTestId("sleep-save").click();
  await checkIn.waitFor({ state: "detached" });
  await waitFor("corrected actual sleep", async () => {
    const row = await lifeDayOf(student.email, night);
    return row?.sleepHours === 7 && row.bedtime === "23:30" && row.wakeTime === "07:00";
  });
  await page.goto(`${APP}/wellbeing`);
  const rhythm = page.locator("section").filter({ has: page.getByRole("heading", { name: "Sleep rhythm" }) }).first();
  await rhythm.getByText(/7h 30m in bed · 7h reported asleep/).waitFor();
  check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), "Life Dashboard overflows on mobile");
  if (evidence) {
    await page.getByRole("heading", { name: "Sleep rhythm" }).locator("../..").locator("..").screenshot({ path: join(evidence, "rhythm-mobile.png") });
    await page.evaluate(() => document.querySelector("main")?.scrollTo({ top: 0, behavior: "instant" }));
    await page.screenshot({ path: join(evidence, "life-mobile.png") });
    await page.setViewportSize({ width: 1440, height: 960 });
    await page.evaluate(() => document.querySelector("main")?.scrollTo({ top: 0, behavior: "instant" }));
    await page.screenshot({ path: join(evidence, "life-desktop.png") });
    await page.goto(`${APP}/wellbeing/sleep`);
    await page.getByTestId("sleep-history").waitFor();
    check(await page.getByText("Days on target", { exact: true }).count() === 0, "a missing personal sleep target displayed target adherence");
    await page.screenshot({ path: join(evidence, "sleep-details.png") });
  }
}

async function webRouteSmoke(page, student) {
  await page.setViewportSize({ width: 390, height: 844 });
  await signUp(page, student.name, student.email);
  await onboard(page, student.name);
  await passSleepPromptIfShown(page);
  await passTourIfShown(page);

  const routes = ["/dashboard", "/journal", "/journal/history", "/journal/2026-11-30", "/subjects", "/revision", "/goals", "/roadmap", "/habits",
    "/wellbeing", "/wellbeing/sleep", "/wellbeing/running", "/coach", "/performance-review", "/books", "/current-affairs",
    "/mistakes", "/mocks", "/knowledge-graph", "/diary", "/heatmap", "/settings", "/announcements"];
  // Pages with nothing to learn, so no lesson and no button.
  const noWalkthrough = new Set(["/heatmap", "/settings", "/announcements"]);
  const elapsed = [];
  for (const [width, height] of [[390, 844], [1280, 900]]) {
    await page.setViewportSize({ width, height });
    for (const path of routes) {
      const start = Date.now();
      await page.goto(`${APP}${path}`);
      await page.locator("main h1").first().waitFor();
      check(new URL(page.url()).pathname === path, `${path} redirected unexpectedly`);
      check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${path} overflows at ${width}px`);
      await checkHowToFill(page, path, width, !noWalkthrough.has(path));
      if (width === 390) elapsed.push(`${path}=${Date.now() - start}ms`);
    }
  }
  console.log(`\nLocal mobile viewport route checks: ${elapsed.join(", ")}`);

  // The lesson a Show me how button opens, on a small phone, a common one
  // and a phone on its side.
  for (const [width, height] of [[320, 568], [390, 844], [844, 390]]) {
    await page.setViewportSize({ width, height });
    for (const path of ["/dashboard", "/goals", "/wellbeing/sleep"]) await checkPlayerFits(page, path, width, height);
  }
  await page.setViewportSize({ width: 390, height: 844 });
}

/**
 * A lesson on a phone: its introduction and every step of Show me. Every
 * control in its header and beside the stage a touch size (44px tall),
 * nothing past the edges, the stage keeping at least a third of the height,
 * and the replica's section names whole. Checked on each step, paused.
 */
async function checkPlayerFits(page, path, width, height) {
  await page.goto(`${APP}${path}`);
  await page.locator("main h1").first().waitFor();
  await page.locator("main").getByRole("button", { name: /^Show me how this page works/ }).click();
  const walk = page.locator(".lumen-root").first();
  await walk.waitFor();
  const measure = () =>
    page.evaluate(() => {
      const root = document.querySelector(".lumen-root");
      const W = innerWidth, H = innerHeight;
      const shown = (el) => el.getClientRects().length > 0 && getComputedStyle(el).visibility !== "hidden";
      const name = (el) => (el.getAttribute("aria-label") || el.textContent || "").trim().slice(0, 30);
      const out = [];
      for (const el of root.querySelectorAll("header button, aside button, [data-testid='lumen-intro'] button")) {
        if (!shown(el)) continue;
        const r = el.getBoundingClientRect();
        if (r.height < 40 - 0.5) out.push(`"${name(el)}" is ${Math.round(r.width)}×${Math.round(r.height)}`);
        if (r.left < -1 || r.right > W + 1) out.push(`"${name(el)}" runs off the screen`);
      }
      const stage = root.querySelector("[data-testid='lumen-stage']")?.getBoundingClientRect();
      if (stage && stage.height < H / 3) out.push(`the stage is ${Math.round(stage.height)}px of ${H}px`);
      for (const tab of root.querySelectorAll('[role="tab"] span')) {
        if (shown(tab) && tab.scrollWidth > tab.clientWidth + 1) out.push(`the section name "${tab.textContent}" is cut`);
      }
      if (document.documentElement.scrollWidth > W + 1) out.push("the page scrolls sideways");
      return out;
    });
  let problems = await measure();
  check(!problems.length, `${path} lesson introduction at ${width}×${height}: ${problems.join("; ")}`);
  await walk.getByTestId("lumen-show").click();
  const pause = walk.getByRole("button", { name: "Pause" });
  if (await pause.isVisible().catch(() => false)) await pause.click();
  for (let step = 1; step <= 14; step++) {
    await page.waitForTimeout(600);
    problems = await measure();
    check(!problems.length, `${path} lesson at ${width}×${height}, step ${step}: ${problems.join("; ")}`);
    const next = walk.getByTestId("lumen-continue");
    if (!(await next.isVisible().catch(() => false))) break;
    await next.click();
  }
  await page.keyboard.press("Escape");
  await walk.waitFor({ state: "detached" });
}

/**
 * The "Show me how" button belongs to the page: spelled out, visible
 * without opening anything, beside the page's title, and never in the
 * shared top bar.
 */
async function checkHowToFill(page, path, width, expected) {
  const main = page.locator("main");
  const button = main.getByRole("button", { name: /^Show me how this page works/ });
  if (!expected) {
    await page.waitForLoadState("networkidle");
    check((await button.count()) === 0, `${path} shows Show me how without a lesson (${width}px)`);
  } else {
    await button.first().waitFor({ timeout: 10_000 });
    check((await button.count()) === 1, `${path} has ${await button.count()} Show me how buttons (${width}px)`);
    const label = button.getByText("Show me how", { exact: true });
    check(await label.isVisible(), `${path}: the words "Show me how" aren't visible (${width}px)`);
    const box = await label.boundingBox();
    check(box && box.width >= 60, `${path}: the "Show me how" label is cut short (${width}px)`);
    // Beside the title: the nearest element holding both the page's heading
    // and the button is at most three levels above the heading.
    const near = await page.evaluate(() => {
      const h1 = document.querySelector("main h1");
      const b = document.querySelector("main [data-walkthrough-button]");
      let el = h1;
      for (let up = 0; el && up <= 3; up++, el = el.parentElement) if (el.contains(b)) return true;
      return false;
    });
    check(near, `${path}: Show me how isn't beside the page's title (${width}px)`);
  }
  const outside = await page.evaluate(() => [...document.querySelectorAll("[data-walkthrough-button]")].filter((b) => !b.closest("main")).length);
  check(outside === 0, `${path}: a Show me how button is outside the page, in the shared chrome (${width}px)`);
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
  // Keep the first-use interactive walkthroughs from opening by themselves
  // during the run: they're a deliberate onboarding step for real people, but
  // here they'd stand over the forms the test drives. The flag is a test-only
  // seam read by the walkthrough provider; real users never set it.
  const openContext = browser.newContext.bind(browser);
  browser.newContext = async (...args) => {
    const ctx = await openContext(...args);
    await ctx.addInitScript(() => {
      try {
        localStorage.setItem("doordie:walkthrough:auto", "off");
      } catch {
        // Storage blocked; the test harness then relies on passTourIfShown.
      }
    });
    return ctx;
  };
  const laptop = await browser.newContext(); // one browser profile, shared by A and B
  const phone = await browser.newContext(); // a second device for A
  const page = await laptop.newPage();
  const A = { name: "Student One", email: "student.one@example.com" };
  const B = { name: "Student Two", email: "student.two@example.com" };
  const C = { name: "Student Three", email: "student.three@example.com" };
  const ids = {};

  try {
    if (process.argv.includes("--web-route-smoke")) {
      await scenario("Authenticated routes render on a phone", () => webRouteSmoke(page, A));
      await browser.close();
      return;
    }
    if (process.argv.includes("--phase-03")) {
      await scenario("Phase 03 sleep and wellbeing", () => phaseThree(page, A));
      await browser.close();
      return;
    }

    if (process.argv.includes("--phase-02")) {
      await scenario("Phase 02 Capture and contextual guidance", () => phaseTwo(page, A));
      await browser.close();
      return;
    }

    if (process.argv.includes("--phase-01")) {
      await scenario("Phase 01 works on desktop and mobile", () => phaseOne(page, phone, A));
      await browser.close();
      return;
    }

    await scenario("1. Registration gives each account its own clean chronicle", async () => {
      // "/" is the public site; the app itself sends a signed-out visitor to welcome.
      await page.goto(`${APP}/dashboard`);
      await page.waitForURL(/\/welcome/);
      await signUp(page, A.name, A.email);
      await onboard(page, A.name);
      await passSleepPromptIfShown(page);
      await passTourIfShown(page);
      await dashboardGreets(page, "Student");
      ids.A = (await sessionOf(page)).user.id;
      const cloud = await waitFor("A's setup in the cloud", async () => {
        const c = await cloudOf(A.email);
        return c?.data?.profile?.onboardedAt ? c : null;
      });
      check(cloud.data.profile.name === A.name, "A's profile reached the cloud");
      check(cloud.data.journal.every((e) => !e.highlights), "A starts with no journal content");
    });

    await scenario("2. A's journal, settings and look stay with A", async () => {
      await writeJournal(page, "A-only highlight");
      await page.goto(`${APP}/settings#appearance`);
      await page.getByRole("radio", { name: /^Dark/ }).click();
      await page.getByRole("switch", { name: "Reduce transparency" }).click();
      await page.getByRole("switch", { name: "Daily digest" }).click();
      await waitFor("A's edits in the cloud", async () => {
        const c = await cloudOf(A.email);
        return (
          c &&
          JSON.stringify(c.data).includes("A-only highlight") &&
          c.data.themeMode === "dark" &&
          c.data.reduceTransparency === true &&
          c.data.notify?.digest === false
        );
      });
      check((await htmlAttr(page, "data-surface")) === "black", "A's dark theme applied");
      check((await htmlAttr(page, "data-transparency")) === "reduced", "A's reduced transparency applied");
      // Record the theme the moment <body> appears, before the app's scripts run.
      await page.addInitScript(() => {
        new MutationObserver((_, obs) => {
          if (!document.body) return;
          window.__firstPaintSurface = document.documentElement.dataset.surface ?? null;
          obs.disconnect();
        }).observe(document, { childList: true, subtree: true });
      });
      await page.reload();
      check(
        (await page.evaluate(() => window.__firstPaintSurface)) === "black",
        "the dark theme isn't painted before the app loads (a light flash)",
      );
      await signOut(page);
      const keys = Object.keys(await storageOf(page));
      check(!keys.some((k) => k.includes(ids.A)), `A's data left in the browser after sign-out: ${keys.filter((k) => k.includes(ids.A))}`);
      check(!keys.includes("upsc-chronicle-auth"), "the session was removed");
      check((await htmlAttr(page, "data-surface")) === "lavender", "the signed-out screen isn't in the default theme, Lavender");
      check((await htmlAttr(page, "data-transparency")) === null, "the signed-out screen kept A's reduced transparency");
    });

    await scenario("3. B, on the same browser, sees none of A's data", async () => {
      await signUp(page, B.name, B.email);
      await onboard(page, B.name);
      await passSleepPromptIfShown(page);
      await passTourIfShown(page);
      ids.B = (await sessionOf(page)).user.id;
      await page.goto(`${APP}/journal`);
      await page.getByText("Daily Journal").first().waitFor();
      check(!(await page.content()).includes("A-only highlight"), "B can see A's journal");
      check((await htmlAttr(page, "data-surface")) === "lavender", "B inherited A's theme instead of starting in Lavender");
      check((await htmlAttr(page, "data-transparency")) === null, "B inherited A's reduced transparency");
      await writeJournal(page, "B-only highlight");
      await waitFor("B's entry in the cloud", async () => JSON.stringify((await cloudOf(B.email))?.data ?? "").includes("B-only highlight"));
      const b = await cloudOf(B.email);
      check(b.data.notify?.digest !== false, "A's notification change leaked into B");
      check(!JSON.stringify(b.data).includes("A-only highlight"), "A's entry is in B's cloud copy");
      await signOut(page);
    });

    await scenario("4. Switching back: A sees only A's data, with A's look", async () => {
      await signIn(page, A.email);
      await passSleepPromptIfShown(page);
      await passTourIfShown(page);
      await dashboardGreets(page, "Student");
      await page.goto(`${APP}/journal/${today()}`);
      await page.getByText("A-only highlight").waitFor();
      check(!(await page.content()).includes("B-only highlight"), "A can see B's journal");
      check(
        (await htmlAttr(page, "data-surface")) === "black" && (await htmlAttr(page, "data-transparency")) === "reduced",
        "A's look wasn't restored",
      );
      const keys = Object.keys(await storageOf(page));
      check(!keys.some((k) => k.includes(ids.B)), "B's data is still in the browser");
    });

    const phonePage = await phone.newPage();
    await scenario("5. A second device gets A's data from the cloud", async () => {
      await signIn(phonePage, A.email);
      await passSleepPromptIfShown(phonePage);
      await passTourIfShown(phonePage);
      await phonePage.goto(`${APP}/journal/${today()}`);
      await phonePage.getByText("A-only highlight").waitFor();
      check((await htmlAttr(phonePage, "data-surface")) === "black", "the theme didn't follow A to the phone");
      check((await htmlAttr(phonePage, "data-transparency")) === "reduced", "reduced transparency didn't follow A to the phone");
    });

    await scenario("6. Edits made on both devices at once are all kept", async () => {
      await phonePage.goto(`${APP}/habits`); // load the page, then lose the connection
      await phone.setOffline(true);
      await addHabit(phonePage, "Phone habit", { navigate: false });
      await addHabit(page, "Laptop habit");
      await waitFor("the laptop's habit in the cloud", async () => JSON.stringify((await cloudOf(A.email)).data.habits).includes("Laptop habit"));
      await phone.setOffline(false); // the app syncs when the connection returns
      await waitFor("both habits in the cloud", async () => {
        const h = JSON.stringify((await cloudOf(A.email)).data.habits);
        return h.includes("Laptop habit") && h.includes("Phone habit");
      });
      await page.evaluate(() => window.dispatchEvent(new Event("focus"))); // laptop looks for changes
      await page.getByRole("heading", { name: "Phone habit" }).waitFor({ timeout: 15_000 });
      await phonePage.goto(`${APP}/habits`);
      await phonePage.getByRole("heading", { name: "Laptop habit" }).waitFor();
    });

    await scenario("7. The database refuses A's session access to B's row", async () => {
      const { access_token } = await sessionOf(phonePage);
      const headers = { apikey: mockEnv.NEXT_PUBLIC_SUPABASE_ANON_KEY, Authorization: `Bearer ${access_token}`, "Content-Type": "application/json" };
      const rows = await (await fetch(`${MOCK}/rest/v1/chronicle_state?select=data&user_id=eq.${ids.B}`, { headers })).json();
      check(Array.isArray(rows) && rows.length === 0, "A could read B's snapshot");
      const all = await (await fetch(`${MOCK}/rest/v1/chronicle_state?select=user_id`, { headers })).json();
      check(all.length === 1 && all[0].user_id === ids.A, "A can see more than its own row");
      for (const [method, init] of [
        ["PATCH", { body: JSON.stringify({ data: {} }) }],
        ["DELETE", {}],
        ["POST", { body: JSON.stringify({ user_id: ids.B, data: {} }) }],
      ]) {
        const target = method === "POST" ? "" : `?user_id=eq.${ids.B}`;
        const res = await fetch(`${MOCK}/rest/v1/chronicle_state${target}`, { method, headers, ...init });
        check(res.status === 403, `${method} on B's row returned ${res.status}, expected 403`);
      }
      check(JSON.stringify((await cloudOf(B.email)).data).includes("B-only highlight"), "B's data changed");
    });

    await scenario("8. Attached files are stored once, linked without copies, and private", async () => {
      const p = phonePage;
      let composer = await openComposer(p);
      await attachFiles(composer, [
        { name: "map.png", mimeType: "image/png", buffer: PNG },
        textFile("plan.txt", "Polity: chapters 4 to 6\n"),
      ]);
      await saveComposer(p, composer);
      const cloud = await waitFor("both files in A's cloud copy", async () => {
        const c = await cloudOf(A.email);
        return c?.data?.files?.length === 2 ? c : null;
      });
      check(cloud.data.files.every((f) => f.path.startsWith(`${ids.A}/`)), "a file was stored outside A's folder");
      check(!JSON.stringify(cloud.data).includes("base64"), "file contents went into the synced data");
      const day = cloud.data.journal.find((e) => e.date === today());
      check(day?.fileIds?.length === 2, "today's entry doesn't hold both files");
      check((await storedFor(ids.A)).length === 2, "Storage doesn't hold exactly two objects for A");

      // The same bytes under another name: linked to the stored copy, not uploaded again.
      composer = await openComposer(p);
      await composer.getByTestId("attachment-input").setInputFiles([textFile("plan-copy.txt", "Polity: chapters 4 to 6\n")]);
      await composer.getByText("“plan.txt” is already attached to this day.").waitFor();
      await composer.getByRole("button", { name: "Cancel" }).click();
      await composer.waitFor({ state: "detached" });
      check((await storedFor(ids.A)).length === 2, "a duplicate upload was stored");

      // Link the photo to a goal: a reference, not a copy.
      await p.goto(`${APP}/goals`);
      await p.getByTestId("goal-new").or(p.getByTestId("goal-first")).first().click();
      const form = p.getByTestId("goal-studio");
      await form.getByLabel("What would you like to achieve?").fill("Finish Polity notes");
      await form.getByRole("button", { name: "Finish & create goal" }).click();
      await form.waitFor({ state: "detached" });
      await p.getByRole("button", { name: "Open goal: Finish Polity notes" }).first().click();
      // The goal's workspace (Project ASCEND), where its links are kept.
      const detail = p.getByTestId("goal-workspace");
      await detail.getByRole("heading", { name: "Finish Polity notes" }).waitFor();
      await detail.getByRole("button", { name: /^Journal days and files/ }).click();
      await detail.getByRole("button", { name: "Link a file from the journal" }).click();
      const picker = p.getByRole("dialog", { name: "Link files from your journal" });
      await picker.getByRole("button", { name: /map\.png/ }).click();
      await picker.getByRole("button", { name: /^Link 1 file/ }).click();
      await detail.getByRole("button", { name: "Preview map.png" }).waitFor();
      const linked = await waitFor("the goal's link in the cloud", async () => {
        const c = await cloudOf(A.email);
        const g = c?.data?.goals?.find((x) => x.title === "Finish Polity notes");
        return g?.fileIds?.length === 1 ? c : null;
      });
      check(linked.data.files.length === 2 && (await storedFor(ids.A)).length === 2, "linking made a copy");

      // Unlinking keeps the file with its journal day.
      await detail.getByRole("button", { name: "Unlink map.png" }).click();
      await waitFor("the goal's link removed", async () => {
        const g = (await cloudOf(A.email)).data.goals.find((x) => x.title === "Finish Polity notes");
        return g && !g.fileIds;
      });
      check((await cloudOf(A.email)).data.files.length === 2, "unlinking deleted the file");

      // Another account can't read, list, overwrite or delete A's files.
      const { access_token: aToken } = await sessionOf(p);
      const bLogin = await (
        await fetch(`${MOCK}/auth/v1/token?grant_type=password`, {
          method: "POST",
          headers: { apikey: mockEnv.NEXT_PUBLIC_SUPABASE_ANON_KEY, "Content-Type": "application/json" },
          body: JSON.stringify({ email: B.email, password: PASSWORD }),
        })
      ).json();
      const as = (token, extra = {}) => ({ apikey: mockEnv.NEXT_PUBLIC_SUPABASE_ANON_KEY, Authorization: `Bearer ${token}`, ...extra });
      const aPath = cloud.data.files[0].path;
      const signAs = (token) =>
        fetch(`${MOCK}/storage/v1/object/sign/chronicle-attachments/${aPath}`, {
          method: "POST",
          headers: as(token, { "Content-Type": "application/json" }),
          body: JSON.stringify({ expiresIn: 60 }),
        });
      check((await signAs(aToken)).status === 200, "A can't open A's own file");
      check((await signAs(bLogin.access_token)).status !== 200, "B got a link to A's file");
      const listed = await (
        await fetch(`${MOCK}/storage/v1/object/list/chronicle-attachments`, {
          method: "POST",
          headers: as(bLogin.access_token, { "Content-Type": "application/json" }),
          body: JSON.stringify({ prefix: ids.A }),
        })
      ).json();
      check(Array.isArray(listed) && listed.length === 0, "B can list A's folder");
      const put = await fetch(`${MOCK}/storage/v1/object/chronicle-attachments/${ids.A}/intruder`, {
        method: "POST",
        headers: as(bLogin.access_token, { "Content-Type": "text/plain" }),
        body: "not yours",
      });
      check(put.status === 403, `B writing into A's folder returned ${put.status}, expected 403`);
      await fetch(`${MOCK}/storage/v1/object/chronicle-attachments`, {
        method: "DELETE",
        headers: as(bLogin.access_token, { "Content-Type": "application/json" }),
        body: JSON.stringify({ prefixes: [aPath] }),
      });
      check((await storedFor(ids.A)).length === 2, "B deleted A's file");

      // Removing a file from the only day that holds it deletes it from Storage too.
      composer = await openComposer(p);
      await composer.getByRole("button", { name: "Remove plan.txt" }).click();
      await saveComposer(p, composer);
      await waitFor("plan.txt removed from the cloud and from Storage", async () => {
        const c = await cloudOf(A.email);
        return c.data.files.length === 1 && (await storedFor(ids.A)).length === 1;
      });
    });

    await scenario("9. Sleep is recorded in a few taps, edited, and deleted without touching the rest of the day", async () => {
      const p = phonePage;
      // Another reading on the same day, from the Life Dashboard form.
      await p.goto(`${APP}/wellbeing?log=1`);
      const form = p.getByRole("dialog", { name: /the day$/ });
      await form.waitFor();
      await form.getByLabel("Water (L)").fill("2.5");
      await form.getByRole("button", { name: "Save", exact: true }).click();
      await form.waitFor({ state: "detached" });
      await waitFor("the water reading in the cloud", async () => (await lifeDayOf(A.email, today()))?.waterLiters === 2.5);

      await p.goto(`${APP}/wellbeing`);
      const card = p.getByTestId("sleep-card");
      await card.waitFor();
      // Bedtime typed, the keyboard way; wake-up tapped, hour then minute.
      await pickTime(p, card.getByRole("button", { name: /^Went to bed: not set/ }), { type: "2330" });
      await pickTime(p, card.getByRole("button", { name: /^Woke up: not set/ }), { hour: "7 AM", minute: "0 minutes" });
      await card.getByTestId("sleep-duration").getByText("7h 30m").waitFor();
      await card.getByTestId("sleep-save").click();
      const saved = await waitFor("the night in the cloud", async () => {
        const day = await lifeDayOf(A.email, today());
        return day?.sleepHours === 7.5 ? day : null;
      });
      check(saved.bedtime === "23:30" && saved.wakeTime === "07:00", `stored ${saved.bedtime}–${saved.wakeTime}`);
      check(saved.waterLiters === 2.5, "recording sleep lost the day's water reading");

      // Edit the wake-up: only the minute changes.
      await pickTime(p, card.getByRole("button", { name: /^Woke up: 7:00 AM/ }), { hour: "7 AM", minute: "15 minutes" });
      await card.getByTestId("sleep-duration").getByText("7h 45m").waitFor();
      await card.getByTestId("sleep-save").click();
      await waitFor("the edit in the cloud", async () => (await lifeDayOf(A.email, today()))?.sleepHours === 7.75);

      // Impossible times aren't saved.
      await pickTime(p, card.getByRole("button", { name: /^Went to bed: 11:30 PM/ }), { type: "7:15am" });
      await card.getByText("Bedtime and wake-up can't be the same time.").waitFor();
      await pickTime(p, card.getByRole("button", { name: /^Went to bed: 7:15 AM/ }), { type: "11:30 pm" });

      // The history lists it, and deleting it keeps the day's other reading.
      await p.goto(`${APP}/wellbeing/sleep`);
      const history = p.getByTestId("sleep-history");
      await history.getByTestId("sleep-night").first().getByText("7h 45m").waitFor();
      await history.getByRole("button", { name: /^Delete the night of/ }).first().click();
      await p.getByRole("dialog", { name: "Delete this night's sleep?" }).getByRole("button", { name: "Delete night" }).click();
      await waitFor("the night deleted, the water kept", async () => {
        const day = await lifeDayOf(A.email, today());
        return Boolean(day && day.waterLiters === 2.5 && !day.bedtime && !day.wakeTime && day.sleepHours === undefined);
      });
      check(!JSON.stringify((await cloudOf(B.email))?.data?.lifeLog ?? []).includes("23:30"), "A's sleep reached B");
    });

    await scenario("10. Reduce transparency follows the account, on either theme, without a flash", async () => {
      await page.goto(`${APP}/settings#appearance`);
      await passSleepPromptIfShown(page);
      check((await htmlAttr(page, "data-surface")) === "black", "A's dark theme from scenario 2 isn't showing");
      check((await htmlAttr(page, "data-transparency")) === "reduced", "A's reduced transparency from scenario 2 isn't showing");
      await waitFor("nearly solid cards", async () => (await cardAlpha(page)) > 0.9, 5000);

      // Painted before the app loads, so a reload never flashes see-through panels.
      await page.addInitScript(() => {
        new MutationObserver((_, obs) => {
          if (!document.body) return;
          window.__firstPaintTransparency = document.documentElement.getAttribute("data-transparency");
          obs.disconnect();
        }).observe(document, { childList: true, subtree: true });
      });
      await page.reload();
      check((await page.evaluate(() => window.__firstPaintTransparency)) === "reduced", "reduced transparency isn't painted before the app loads");

      // It holds on either theme, and changing the theme leaves it alone.
      await page.getByRole("radio", { name: /^Light/ }).click();
      check(
        (await htmlAttr(page, "data-surface")) === "white" && (await htmlAttr(page, "data-transparency")) === "reduced",
        "Light with reduced transparency",
      );
      await waitFor("nearly solid cards on Light", async () => (await cardAlpha(page)) > 0.9, 5000);
      await page.getByRole("radio", { name: /^Dark/ }).click();

      // Off again: glass, in the same theme. Surfaces ease across for under half a second.
      await page.getByRole("switch", { name: "Reduce transparency" }).click();
      check((await htmlAttr(page, "data-transparency")) === null, "reduce transparency didn't turn off");
      check((await htmlAttr(page, "data-surface")) === "black", "turning it off changed the theme");
      await waitFor("translucent cards", async () => (await cardAlpha(page)) < 0.8, 5000);
      await waitFor("the change in A's cloud copy", async () => (await cloudOf(A.email))?.data?.reduceTransparency === false);
      check((await cloudOf(A.email)).data.themeMode === "dark", "the synced theme changed with transparency");

      // And it reaches A's other device.
      await phonePage.reload();
      await waitFor("glass on the phone", async () => (await htmlAttr(phonePage, "data-transparency")) === null);
      check((await htmlAttr(phonePage, "data-surface")) === "black", "the phone lost the dark theme");
    });

    await scenario("11. The themes follow the account: Light and Dark frosted, Lavender crisp; an older device's Blue Glass opens as Light", async () => {
      // Light and Dark alike: see-through cards and a frosted bar.
      for (const [radio, surface] of [[/^Light/, "white"], [/^Dark/, "black"]]) {
        await page.getByRole("radio", { name: radio }).click();
        check((await htmlAttr(page, "data-surface")) === surface, `the ${surface} surface wasn't applied`);
        await waitFor(`frosted cards on ${surface}`, async () => {
          const a = await cardAlpha(page);
          return a >= 0.45 && a < 0.8;
        }, 5000);
        const bar = await page.evaluate(() => getComputedStyle(document.querySelector(".chrome-glass")).backdropFilter);
        check(/blur/.test(bar), `the bars aren't frosted on ${surface} (${bar})`);
      }

      // Lavender: crisp white panels rather than see-through ones, synced,
      // painted before the app loads, and on A's other device.
      await page.getByRole("radio", { name: /^Lavender/ }).click();
      check((await htmlAttr(page, "data-surface")) === "lavender", "Lavender wasn't applied");
      await waitFor("crisp panels on Lavender", async () => (await cardAlpha(page)) >= 0.85, 5000);
      await waitFor("Lavender in A's cloud copy", async () => (await cloudOf(A.email))?.data?.themeMode === "lavender");
      await page.reload();
      check((await page.evaluate(() => window.__firstPaintSurface)) === "lavender", "Lavender isn't painted before the app loads");
      await phonePage.reload();
      await waitFor("Lavender on the phone", async () => (await htmlAttr(phonePage, "data-surface")) === "lavender");

      await page.getByRole("radio", { name: /^Dark/ }).click();
      await waitFor("Dark in A's cloud copy", async () => (await cloudOf(A.email))?.data?.themeMode === "dark");

      // A device still on an older version can no longer save over data this
      // version wrote: the server refuses, and that device is asked to reload.
      const { access_token } = await sessionOf(page);
      const headers = { apikey: mockEnv.NEXT_PUBLIC_SUPABASE_ANON_KEY, Authorization: `Bearer ${access_token}`, "Content-Type": "application/json" };
      const stale = await cloudOf(A.email);
      const refused = await fetch(`${MOCK}/rest/v1/rpc/save_chronicle_state`, {
        method: "POST",
        headers,
        body: JSON.stringify({ p_data: { ...stale.data, themeMode: "blue" }, p_base_version: stale.version }),
      });
      const refusal = await refused.json();
      check(refused.status === 400 && refusal.code === "23514" && /newer version/.test(refusal.message), "an older app version saved over newer data");
      check((await cloudOf(A.email)).version === stale.version, "the refused save changed the cloud");

      // But a snapshot written before the upgrade can still carry Blue Glass,
      // a colour palette and Liquid Glass. Retried if this device saved in between.
      await waitFor("the snapshot with retired choices", async () => {
        const now = await cloudOf(A.email);
        const res = await fetch(`${MOCK}/rest/v1/rpc/chronicle_save`, {
          method: "POST",
          headers,
          body: JSON.stringify({
            p_data: { ...now.data, themeMode: "blue", palette: "lagoon", material: "glass" },
            p_base_version: now.version,
            p_schema: now.schema_version,
            p_device: "e2e-older-snapshot",
          }),
        });
        return (await res.json())?.[0]?.status === "saved";
      });

      // Here it opens as Light, and the retired choices never reach the page.
      await page.reload();
      await waitFor("Blue Glass opened as Light", async () => (await htmlAttr(page, "data-surface")) === "white");
      check((await htmlAttr(page, "data-theme-mode")) === "light", "the saved Blue Glass wasn't read as Light");
      check(
        (await htmlAttr(page, "data-palette")) === null && (await htmlAttr(page, "data-material")) === null,
        "a retired palette or material reached the page",
      );
      await page.getByRole("radio", { name: /^Light/, checked: true }).waitFor();

      // A theme retired on 1 December 2026, saved by a device still on the
      // version before, opens as the default, Lavender, and the picker says so.
      await waitFor("the snapshot with a retired theme", async () => {
        const now = await cloudOf(A.email);
        const res = await fetch(`${MOCK}/rest/v1/rpc/chronicle_save`, {
          method: "POST",
          headers,
          body: JSON.stringify({
            p_data: { ...now.data, themeMode: "dreamscape" },
            p_base_version: now.version,
            p_schema: now.schema_version,
            p_device: "e2e-retired-theme",
          }),
        });
        return (await res.json())?.[0]?.status === "saved";
      });
      await page.reload();
      await waitFor("Dreamscape opened as Lavender", async () => (await htmlAttr(page, "data-surface")) === "lavender");
      check((await htmlAttr(page, "data-theme-mode")) === "lavender", "the retired theme wasn't read as Lavender");
      await page.getByRole("radio", { name: /^Lavender/, checked: true }).waitFor();
      check(
        (await page.getByRole("radiogroup", { name: "Theme" }).getByRole("radio").count()) === 4,
        "the theme picker doesn't offer exactly four themes",
      );

      // Choosing again works as normal; A goes back to Dark for the rest of the run.
      await page.getByRole("radio", { name: /^Dark/ }).click();
      await waitFor("Dark back in A's cloud copy", async () => (await cloudOf(A.email))?.data?.themeMode === "dark");
      check((await htmlAttr(page, "data-surface")) === "black", "Dark no longer applies");
    });

    // The Roadmap, planned for next year so the dates never run into today.
    const Y = new Date().getFullYear() + 1;
    const week = (() => {
      const d = new Date(Date.UTC(Y, 0, 8)); // the Monday on or after 8 January: a week wholly in January
      while (d.getUTCDay() !== 1) d.setUTCDate(d.getUTCDate() + 1);
      return d.toISOString().slice(0, 10);
    })();
    const plansOf = async (email) => (await cloudOf(email))?.data?.plans ?? [];
    const weekOf = async (email) => (await plansOf(email)).find((p) => p.level === "week" && p.start === week);
    const itemOf = (plan, title) => plan?.items?.find((i) => i.title === title);
    const crumbs = (pg) => pg.getByRole("navigation", { name: "Breadcrumb" });
    const roadmap = {};

    await scenario("12. The Roadmap starts empty; a year, its months and a week are planned by hand", async () => {
      check((await plansOf(A.email)).length === 0, "A's roadmap didn't start empty");
      await page.goto(`${APP}/roadmap`);
      await passSleepPromptIfShown(page);
      await page.getByRole("heading", { name: "Roadmap", exact: true, level: 1 }).waitFor();
      await page.getByText("A great journey starts with one small plan.").waitFor();
      const html = await page.content();
      for (const old of ["Foundation & Notes", "Prelims Grind", "Mains Intensive"]) check(!html.includes(old), `the retired plan shows: ${old}`);

      // A year, through the Planning Studio…
      await page.getByRole("button", { name: /^Create my first plan/ }).click();
      const form = page.getByTestId("horizon-studio");
      await form.getByRole("radio", { name: /^A year/ }).click();
      await form.getByLabel("Year", { exact: true }).selectOption(String(Y));
      await form.getByRole("button", { name: /^Next: Intention/ }).click();
      await form.getByLabel("Title", { exact: true }).fill("Attempt year");
      await form.getByRole("button", { name: "Finish planning" }).first().click();
      await page.getByTestId("horizon-finished").getByText("Attempt year").waitFor();
      await page.getByRole("button", { name: /^Open plan/ }).click();
      await page.getByRole("heading", { name: "Attempt year", exact: true }).waitFor();

      // …three months, from the year's own path of months…
      for (const m of ["January", "February", "March"]) {
        await page.getByRole("button", { name: `Plan ${m} ${Y}` }).click();
        await page.getByTestId("horizon-studio").getByRole("button", { name: "Finish planning" }).first().click();
        await page.getByTestId("horizon-finished").getByText(`${m} ${Y}`).first().waitFor();
        await page.getByTestId("horizon-finished").getByRole("button", { name: /^Open plan/ }).click();
        await page.getByRole("heading", { name: `${m} ${Y}`, exact: true }).waitFor();
        await crumbs(page).getByRole("button", { name: "Attempt year" }).click();
        await page.getByRole("heading", { name: "Attempt year", exact: true }).waitFor();
      }
      const four = await waitFor("the year and its months in A's cloud", async () => {
        const p = await plansOf(A.email);
        return p.length === 4 ? p : null;
      });
      const year = four.find((p) => p.level === "year");
      roadmap.year = year.id;
      check(year.year === Y && year.title === "Attempt year", "the year isn't what was entered");
      check(four.filter((p) => p.level === "month").every((p) => p.parentId === year.id), "a month isn't in the year");

      // …and deleting February leaves the year, January and March exactly as they were.
      const before = Object.fromEntries(four.map((p) => [p.id, JSON.stringify(p)]));
      await page.getByRole("button", { name: new RegExp(`^February ${Y}`) }).click();
      await page.getByRole("heading", { name: `February ${Y}`, exact: true }).waitFor();
      await page.getByRole("button", { name: "More for this plan" }).click();
      await page.getByRole("menuitem", { name: /^Delete/ }).click();
      await page.getByRole("dialog", { name: `Delete February ${Y}?` }).getByRole("button", { name: "Delete plan" }).click();
      await page.getByRole("heading", { name: "Attempt year", exact: true }).waitFor();
      const three = await waitFor("February gone from A's cloud", async () => {
        const p = await plansOf(A.email);
        return p.length === 3 ? p : null;
      });
      check(!three.some((p) => p.level === "month" && p.start === `${Y}-02-01`), "February is still there");
      for (const p of three) check(JSON.stringify(p) === before[p.id], `deleting February changed ${p.title ?? p.start}`);

      // A week inside January, planned activity by activity.
      await page.getByRole("button", { name: new RegExp(`^January ${Y}`) }).click();
      await page.getByRole("heading", { name: `January ${Y}`, exact: true }).waitFor();
      const [y, mo, d] = week.split("-").map(Number);
      const label = `${d} ${["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][mo - 1]} ${y}`;
      await page.getByRole("button", { name: `Plan the week of ${label}` }).click();
      const weekForm = page.getByTestId("horizon-studio");
      await weekForm.getByLabel("Title", { exact: true }).fill("First full week");
      await weekForm.getByRole("button", { name: "Finish planning" }).first().click();
      await page.getByTestId("horizon-finished").getByRole("button", { name: /^Open plan/ }).click();
      await page.getByRole("heading", { name: "First full week", exact: true }).waitFor();
      for (const t of ["Revise Polity notes", "Two Prelims mocks", "One full essay"]) {
        await page.getByLabel("New activity").fill(t);
        await page.getByRole("button", { name: "Add activity" }).click();
        await page.getByRole("button", { name: `Edit “${t}”` }).waitFor();
      }
      const w = await waitFor("the week and its activities in A's cloud", async () => {
        const p = await weekOf(A.email);
        return p?.items?.length === 3 ? p : null;
      });
      roadmap.week = w.id;
      const january = three.find((p) => p.level === "month" && p.start === `${Y}-01-01`);
      check(w.parentId === january.id, "the week isn't in January");
      check(w.items.every((i) => i.status === "notStarted"), "new activities didn't start as not started");
      await page.getByRole("heading", { name: "My activities · 0 of 3 done" }).waitFor();
    });

    await scenario("13. Roadmap work points at a goal and a journal day without changing either, and follows A to the phone", async () => {
      // A goal, made in Goals.
      await page.goto(`${APP}/goals?new=1`);
      const goalForm = page.getByTestId("goal-studio");
      await goalForm.getByLabel("What would you like to achieve?").fill("Four Prelims mocks");
      // Mocks are counted over a period: say which.
      await goalForm.getByLabel("Time period").selectOption("thisMonth");
      await goalForm.getByLabel("Goal name").fill("Four Prelims mocks");
      await goalForm.getByRole("button", { name: "Finish & create goal" }).click();
      await goalForm.waitFor({ state: "detached" });
      const goalBefore = await waitFor("A's goal in the cloud", async () =>
        (await cloudOf(A.email))?.data?.goals?.find((g) => g.title === "Four Prelims mocks"),
      );
      const goalCount = (await cloudOf(A.email)).data.goals.length;
      const entryBefore = JSON.stringify((await cloudOf(A.email)).data.journal.find((e) => e.date === today()));
      check(entryBefore?.includes("A-only highlight"), "A's journal entry for today is missing");

      // The activity serves the goal, by reference.
      await page.goto(`${APP}/roadmap?plan=${roadmap.week}`);
      await page.getByRole("heading", { name: "First full week", exact: true }).waitFor();
      await page.getByRole("button", { name: "Edit “Two Prelims mocks”" }).click();
      let item = page.getByRole("dialog", { name: "Activity" });
      await item.getByRole("radio", { name: "Link goal “Four Prelims mocks”" }).check();
      await item.getByRole("button", { name: "Save", exact: true }).click();
      await item.waitFor({ state: "detached" });
      await waitFor("the goal link in A's cloud", async () => itemOf(await weekOf(A.email), "Two Prelims mocks")?.goalId === goalBefore.id);

      // Finishing planned work moves roadmap progress only.
      await page.getByRole("button", { name: "Mark “Revise Polity notes” complete" }).click();
      await page.getByRole("button", { name: "Mark “Two Prelims mocks” complete" }).click();
      await page.getByRole("heading", { name: "My activities · 2 of 3 done" }).waitFor();
      await page.getByText("Goal achievement (from Short Term Goals)").first().waitFor();
      await waitFor("two activities completed in A's cloud", async () => {
        const w = await weekOf(A.email);
        return w?.items?.filter((i) => i.status === "completed").length === 2;
      });
      const after = await cloudOf(A.email);
      check(after.data.goals.length === goalCount, "the roadmap added or removed a goal");
      check(
        JSON.stringify(after.data.goals.find((g) => g.id === goalBefore.id)) === JSON.stringify(goalBefore),
        "completing roadmap activities changed the goal",
      );

      // A journal day linked on purpose: the activity stays open, the entry stays as it was.
      await page.getByRole("button", { name: "Edit “One full essay”" }).click();
      item = page.getByRole("dialog", { name: "Activity" });
      await item.getByLabel("Journal day to link").selectOption(today());
      await item.getByRole("button", { name: "Link", exact: true }).click();
      await item.getByRole("button", { name: "Save", exact: true }).click();
      await item.waitFor({ state: "detached" });
      const linked = await waitFor("the journal link in A's cloud", async () => {
        const it = itemOf(await weekOf(A.email), "One full essay");
        return it?.journalDates?.includes(today()) ? it : null;
      });
      check(linked.status === "notStarted", "linking a journal day marked the activity done");
      await page.goto(`${APP}/journal/${today()}`);
      await page.getByText("Planned work done this day").waitFor();
      await page.getByRole("link", { name: /One full essay/ }).waitFor();
      check(JSON.stringify((await cloudOf(A.email)).data.journal.find((e) => e.date === today())) === entryBefore, "linking changed the journal entry");

      // Unlinking deletes nothing.
      await page.goto(`${APP}/roadmap?plan=${roadmap.week}`);
      await page.getByRole("button", { name: "Edit “One full essay”" }).click();
      item = page.getByRole("dialog", { name: "Activity" });
      await item.getByRole("button", { name: /^Unlink / }).click();
      await item.getByRole("button", { name: "Save", exact: true }).click();
      await item.waitFor({ state: "detached" });
      await waitFor("the journal link gone from A's cloud", async () => {
        const it = itemOf(await weekOf(A.email), "One full essay");
        return it && !it.journalDates;
      });
      check(JSON.stringify((await cloudOf(A.email)).data.journal.find((e) => e.date === today())) === entryBefore, "unlinking changed the journal entry");

      // The phone has it all, and activities added on both devices at once are both kept.
      await phonePage.goto(`${APP}/roadmap?plan=${roadmap.week}`);
      await passSleepPromptIfShown(phonePage);
      await phonePage.getByRole("heading", { name: "First full week", exact: true }).waitFor();
      await phonePage.getByRole("heading", { name: "My activities · 2 of 3 done" }).waitFor();
      await phone.setOffline(true);
      await phonePage.getByLabel("New activity").fill("Phone activity");
      await phonePage.getByRole("button", { name: "Add activity" }).click();
      await phonePage.getByRole("button", { name: "Edit “Phone activity”" }).waitFor();
      await page.getByLabel("New activity").fill("Laptop activity");
      await page.getByRole("button", { name: "Add activity" }).click();
      await waitFor("the laptop's activity in A's cloud", async () => Boolean(itemOf(await weekOf(A.email), "Laptop activity")));
      await phone.setOffline(false);
      const merged = await waitFor("both new activities in A's cloud", async () => {
        const w = await weekOf(A.email);
        return itemOf(w, "Laptop activity") && itemOf(w, "Phone activity") ? w : null;
      });
      check(merged.items.length === 5, `the week has ${merged.items.length} items, not 5`);
      check(merged.items.filter((i) => i.status === "completed").length === 2, "the merge lost a completion");
      await page.evaluate(() => window.dispatchEvent(new Event("focus")));
      await page.getByRole("button", { name: "Edit “Phone activity”" }).waitFor({ timeout: 15_000 });

      // Archiving the year keeps everything in it, readable.
      await page.goto(`${APP}/roadmap?plan=${roadmap.year}`);
      await page.getByRole("button", { name: "More for this plan" }).click();
      await page.getByRole("menuitem", { name: /^Archive/ }).click();
      await page.getByTestId("horizon-archived-note").waitFor();
      await page.getByText("Archived", { exact: true }).first().waitFor();
      const archived = await waitFor("the archived year in A's cloud", async () => {
        const p = await plansOf(A.email);
        return p.find((x) => x.id === roadmap.year)?.archivedAt ? p : null;
      });
      check(archived.length === 4 && archived.find((p) => p.id === roadmap.week).items.length === 5, "archiving lost plans or activities");
      await page.goto(`${APP}/roadmap?plan=${roadmap.week}`);
      await page.getByText("Part of an archived plan (Attempt year)").waitFor();
      await page.getByRole("heading", { name: "My activities · 2 of 5 done" }).waitFor();
      await page.getByRole("button", { name: "View “Laptop activity”" }).click();
      const readOnly = page.getByRole("dialog", { name: "Activity" });
      check(await readOnly.getByRole("textbox").first().isDisabled(), "an archived activity can still be edited");
      await readOnly.getByRole("button", { name: "Close", exact: true }).last().click();
      check((await page.getByLabel("New activity").count()) === 0, "an archived week still takes new activities");
      await page.goto(`${APP}/roadmap?tab=years`);
      await page.getByRole("button", { name: /^Show archived/ }).waitFor();
      check(!(await page.getByText("Attempt year").count()), "an archived year is still in the current list");

      // B, signed in elsewhere, has an empty roadmap of B's own.
      const bCtx = await browser.newContext();
      const bPage = await bCtx.newPage();
      await signIn(bPage, B.email);
      await passSleepPromptIfShown(bPage);
      await passTourIfShown(bPage);
      await dashboardGreets(bPage, "Student");
      await bPage.goto(`${APP}/roadmap`);
      await bPage.getByText("A great journey starts with one small plan.").waitFor();
      check(!(await bPage.content()).includes("Attempt year"), "B can see A's roadmap");
      const b = await cloudOf(B.email);
      check((b.data.plans ?? []).length === 0 && !JSON.stringify(b.data).includes("First full week"), "A's plans reached B's cloud copy");
      await bCtx.close();
    });

    await scenario("14. After sign-out nothing private is reachable", async () => {
      await signOut(page);
      check((await htmlAttr(page, "data-surface")) === "lavender", "the signed-out screen kept A's dark theme");
      check((await htmlAttr(page, "data-theme-mode")) === "lavender", "the signed-out screen isn't in the default theme");
      await page.goto(`${APP}/journal/${today()}`);
      await page.waitForURL(/\/login/);
      check(!(await page.content()).includes("A-only highlight"), "A's journal is still rendered");
      const keys = Object.keys(await storageOf(page));
      check(!keys.some((k) => k.startsWith("upsc-chronicle-store")), `stores left behind: ${keys}`);
    });

    await scenario("15. Notification preferences are per account", async () => {
      const a = await cloudOf(A.email);
      const b = await cloudOf(B.email);
      check(a.data.notify.digest === false && b.data.notify?.digest !== false, "digest settings crossed accounts");
    });

    await scenario("16. Pre-account data on the owner's browser moves into the owner's account only", async () => {
      const owner = await (await fetch(`${MOCK}/auth/v1/signup`, {
        method: "POST",
        headers: { apikey: mockEnv.NEXT_PUBLIC_SUPABASE_ANON_KEY, "Content-Type": "application/json" },
        body: JSON.stringify({ email: "owner@example.com", password: PASSWORD, data: { full_name: "Owner" } }),
      })).json();
      const entry = (date, highlights) => ({ id: `j-${date}`, date, blocks: [{ subjectId: "polity", hours: 4 }], totalHours: 4, mood: 4, energy: 3, motivation: 4, focus: 4, highlights });
      const profile = { name: "Owner", targetExam: "UPSC CSE 2027", examDate: "2027-05-24", attemptNumber: 2, optionalSubject: "Sociology", startDate: "2026-06-15", dailyHourTarget: 9 };
      // What the cloud held before this upgrade…
      await fetch(`${MOCK}/rest/v1/rpc/save_chronicle_state`, {
        method: "POST",
        headers: { apikey: mockEnv.NEXT_PUBLIC_SUPABASE_ANON_KEY, Authorization: `Bearer ${owner.access_token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ p_data: { profile, journal: [entry("2026-11-01", "Owner cloud entry")], lastSleepPrompt: today() }, p_base_version: 0 }),
      });
      // …and the old browser copy, with one entry that never synced.
      const ownerCtx = await browser.newContext();
      const op = await ownerCtx.newPage();
      await op.goto(`${APP}/welcome`);
      await op.evaluate(
        ({ id, state }) => {
          localStorage.setItem("upsc-chronicle-store", JSON.stringify({ state, version: 9 }));
          localStorage.setItem(`upsc-chronicle-cloud-synced:${id}`, new Date(Date.now() + 60_000).toISOString());
        },
        { id: owner.user.id, state: { profile, journal: [entry("2026-11-01", "Owner cloud entry"), entry("2026-11-02", "Owner offline entry")], lastSleepPrompt: today() } },
      );
      await signIn(op, "owner@example.com");
      await passSleepPromptIfShown(op);
      await passTourIfShown(op);
      await dashboardGreets(op, "Owner"); // straight in: no setup for an existing profile
      await waitFor("both owner entries in the cloud", async () => {
        const d = JSON.stringify((await cloudOf("owner@example.com")).data.journal);
        return d.includes("Owner cloud entry") && d.includes("Owner offline entry");
      });
      const keys = Object.keys(await storageOf(op));
      check(!keys.includes("upsc-chronicle-store"), "the pre-account copy wasn't cleaned up");
      check(keys.includes(`upsc-chronicle-store:${owner.user.id}`), "the owner's data isn't in the owner's namespace");
      await signOut(op);
      await signUp(op, C.name, C.email);
      check(!(await op.content()).includes("Owner"), "a new account on the owner's browser saw owner data");
      await ownerCtx.close().catch(() => {});
    });

    const cPage = await (await browser.newContext()).newPage();
    await scenario("17. A fresh account starts clean, with only reference content", async () => {
      await signIn(cPage, C.email);
      await onboard(cPage, C.name);
      await passSleepPromptIfShown(cPage);
      await passTourIfShown(cPage);
      const c = await waitFor("C's setup in the cloud", async () => {
        const s = await cloudOf(C.email);
        return s?.data?.profile?.onboardedAt ? s : null;
      });
      const text = JSON.stringify(c.data);
      for (const leak of ["A-only highlight", "B-only highlight", "Owner", "Aman", "Laptop habit", "Attempt year", "Four Prelims mocks"]) {
        check(!text.includes(leak), `C's data contains "${leak}"`);
      }
      check((c.data.plans ?? []).length === 0, "C starts with a roadmap plan");
      check(!("useRoadmap" in c.data.profile), "C's profile has the retired roadmap switch");
      check(c.data.subjects.every((s) => s.topics.every((t) => t.status === "untouched")), "C starts with progress");
      check(c.data.subjects.length > 10 && c.data.books.length > 0, "C is missing the reference syllabus");
      ids.C = (await sessionOf(cPage)).user.id;
      await writeJournal(cPage, "C entry", { files: [textFile("c-notes.txt", "C's private notes\n")] });
      await waitFor("C's file in Storage", async () => (await storedFor(ids.C)).length === 1);
    });

    await scenario("18. Deleting an account removes only that account", async () => {
      await cPage.goto(`${APP}/settings#danger`);
      await cPage.getByRole("button", { name: "Delete my account" }).click();
      const dialog = cPage.getByRole("dialog", { name: "Delete your account?" });
      await dialog.getByLabel("Type DELETE to confirm").fill("DELETE");
      await dialog.getByLabel("Your password").fill(PASSWORD);
      await dialog.getByRole("button", { name: "Delete forever" }).click();
      await cPage.waitForURL(/\/welcome\?deleted=1/);
      await cPage.getByText("Your account and its data have been deleted.").waitFor();
      const emails = (await mock("/__mock/rows")).map((r) => r.email);
      check(!emails.includes(C.email), "C's row survived");
      check(emails.includes(A.email) && emails.includes(B.email), "deleting C touched other accounts");
      check((await storedFor(ids.C)).length === 0, "C's files survived the account deletion");
      check((await storedFor(ids.A)).length === 1, "deleting C touched A's files");
      const keys = Object.keys(await storageOf(cPage));
      check(!keys.some((k) => k.startsWith("upsc-chronicle-store:")), "C's data stayed in the browser");
      await signIn(cPage, C.email);
      await cPage.getByText("That email and password don't match an account.").waitFor();
    });

    await scenario("Password reset by email link", async () => {
      const p = await (await browser.newContext()).newPage();
      await p.goto(`${APP}/forgot-password`);
      await p.getByLabel("Email").fill(B.email);
      await p.getByRole("button", { name: "Send reset link" }).click();
      await p.getByText(/a reset link\s+is on its way/).waitFor();
      const mail = await mock("/__mock/last-email");
      check(mail?.to === B.email, "no reset email was sent");
      await p.goto(mail.link);
      await p.getByText("Choose a new password").waitFor();
      await p.getByLabel("New password", { exact: true }).fill("brandNew2028");
      await p.getByLabel("Confirm new password").fill("brandNew2028");
      await p.getByRole("button", { name: "Save new password" }).click();
      await passSleepPromptIfShown(p);
      await passTourIfShown(p);
      await dashboardGreets(p, "Student");
      await signOut(p);
      await signIn(p, B.email, PASSWORD);
      await p.getByText("That email and password don't match an account.").waitFor();
      await signIn(p, B.email, "brandNew2028");
      await passSleepPromptIfShown(p);
      await passTourIfShown(p);
      await dashboardGreets(p, "Student");
      check((await htmlAttr(p, "data-surface")) === "lavender", "B got A's dark theme");
      check((await htmlAttr(p, "data-transparency")) === null, "B got a reduced transparency B never chose");
    });

    await scenario("An expired reset link explains itself", async () => {
      const p = await (await browser.newContext()).newPage();
      await p.goto(`${APP}/reset-password#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired`);
      await p.getByText("This link has expired or was already used. Request a new one.").waitFor();
    });

    /* ── sync safety: the incident, and the protections around it ── */
    const D = { name: "Student Four", email: "student.four@example.com" };
    const eventsOf = (email) => mock(`/__mock/events?email=${encodeURIComponent(email)}`);
    const settle = () => new Promise((r) => setTimeout(r, 4_000)); // past the 2 s save debounce

    await scenario("19. The incident: a browser whose storage was wiped gets the account back, and writes nothing over it", async () => {
      const ctx = await browser.newContext();
      const p = await ctx.newPage();
      await signUp(p, D.name, D.email);
      await onboard(p, D.name);
      await passSleepPromptIfShown(p);
      await passTourIfShown(p);
      await dashboardGreets(p, "Student");
      await writeJournal(p, "D-month highlight");
      await p.goto(`${APP}/settings#appearance`);
      await p.getByRole("radio", { name: /^Dark/ }).click();
      const before = await waitFor("D's data in the cloud", async () => {
        const c = await cloudOf(D.email);
        return c && JSON.stringify(c.data).includes("D-month highlight") && c.data.themeMode === "dark" ? c : null;
      });
      await settle();
      const v0 = (await cloudOf(D.email)).version;
      check(v0 >= before.version, "the cloud version moved backwards");

      // "Remove stored data" took localStorage (the store, its stamp, the session),
      // but the IndexedDB copy of the last sync survived.
      await p.evaluate(() => localStorage.clear());
      const synced = await p.evaluate(
        () =>
          new Promise((resolve) => {
            const req = indexedDB.open("upsc-chronicle-sync");
            req.onsuccess = () => {
              const tx = req.result.transaction("bases", "readonly");
              const all = tx.objectStore("bases").getAllKeys();
              all.onsuccess = () => resolve(all.result.length);
            };
            req.onerror = () => resolve(0);
          }),
      );
      check(synced === 1, "the synced copy should still be in IndexedDB for this replay");
      await p.goto(`${APP}/dashboard`);
      await signIn(p, D.email);
      await passSleepPromptIfShown(p);
      await passTourIfShown(p);
      await dashboardGreets(p, "Student"); // not first-run setup: the account came back
      check((await htmlAttr(p, "data-surface")) === "black", "the student's theme came back, not the default");
      await settle();
      const after = await cloudOf(D.email);
      check(after.version === v0, `the wiped browser wrote to the cloud (v${v0} → v${after.version})`);
      check(JSON.stringify(after.data).includes("D-month highlight"), "the cloud lost D's journal");
      const events = await waitFor("the mismatch in D's trail", async () => {
        const e = await eventsOf(D.email);
        return e.some((x) => x.event === "client:stamp_mismatch") ? e : null;
      });
      check(!events.some((x) => x.event === "save_held"), "nothing even tried to replace the data");
      await ctx.close();
    });

    await scenario("20. A new browser with the cloud unreachable creates nothing, keeps editing closed, and loads on retry", async () => {
      const ctx = await browser.newContext();
      const p = await ctx.newPage();
      const v0 = (await cloudOf(D.email)).version;
      const inits = async () => (await eventsOf(D.email)).filter((x) => x.event.startsWith("init")).length;
      const initsBefore = await inits(); // D's genuine first snapshot, from sign-up
      await ctx.route("**/rest/v1/chronicle_state*", (route) => route.abort());
      await signIn(p, D.email);
      await p.getByText("We couldn't verify your cloud data").waitFor();
      await p.getByText("Your account has not been reset.").waitFor();
      check((await p.getByText("What should we call you?").count()) === 0, "first-run setup must not open");
      await settle();
      check((await cloudOf(D.email)).version === v0, "a failed download led to a write");
      check((await inits()) === initsBefore, "a failed download was taken for a new account");

      await ctx.unroute("**/rest/v1/chronicle_state*");
      await p.getByRole("button", { name: "Try again" }).click();
      await passSleepPromptIfShown(p);
      await passTourIfShown(p);
      await dashboardGreets(p, "Student");
      await settle();
      const c = await cloudOf(D.email);
      check(c.version === v0 && JSON.stringify(c.data).includes("D-month highlight"), "the original snapshot loaded untouched");
      await ctx.close();
    });

    await scenario("21. Restoring an empty backup is held; the cloud is untouched and the data comes back", async () => {
      const ctx = await browser.newContext();
      const p = await ctx.newPage();
      await signIn(p, D.email);
      await passSleepPromptIfShown(p);
      await passTourIfShown(p);
      await dashboardGreets(p, "Student");
      const v0 = (await cloudOf(D.email)).version;
      await p.goto(`${APP}/settings#data`);
      await p.getByTestId("recovery-panel").waitFor();
      await p.locator('input[type="file"][accept*="json"]').setInputFiles({
        name: "empty.json",
        mimeType: "application/json",
        buffer: Buffer.from(JSON.stringify({ data: { profile: { name: "" }, journal: [], lifeLog: [], goals: [] } })),
      });
      await p.getByRole("button", { name: "Restore backup" }).click();
      const held = p.getByRole("dialog", { name: "Your cloud data is protected" });
      await held.waitFor({ timeout: 20_000 });
      check((await cloudOf(D.email)).version === v0, "the held save changed the cloud");
      check((await eventsOf(D.email)).some((x) => x.event === "save_held"), "the held save isn't in D's trail");

      await held.getByRole("button", { name: "Bring my data back" }).click();
      await held.waitFor({ state: "detached", timeout: 20_000 });
      await p.goto(`${APP}/dashboard`);
      await dashboardGreets(p, "Student");
      await settle();
      const c = await cloudOf(D.email);
      check(JSON.stringify(c.data).includes("D-month highlight"), "D's journal didn't survive");
      check(Boolean(c.data.profile.onboardedAt), "D's setup was undone");
      await ctx.close();
    });

    await scenario("22. Mocks, mistakes, books, current affairs and topic links are saved, change as they're used, and reach the cloud", async () => {
      const ctx = await browser.newContext();
      const p = await ctx.newPage();
      const D = { name: "Student Five", email: "student.five@example.com" };
      await signUp(p, D.name, D.email);
      await onboard(p, D.name);
      await passSleepPromptIfShown(p);
      await passTourIfShown(p);
      const cloud = async () => (await cloudOf(D.email))?.data ?? {};
      const inDays = (n) => {
        const d = new Date();
        d.setDate(d.getDate() + n);
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      };

      // Mock Analytics: the attempt, with its score, dated today.
      await p.goto(`${APP}/mocks`);
      await p.getByRole("button", { name: "Log mock" }).first().click();
      const mock = p.getByRole("dialog", { name: "Log a mock test" });
      await mock.getByLabel("Test name").fill("E2E Prelims Mock 12");
      await mock.getByLabel("Score", { exact: true }).fill("104");
      await mock.getByLabel("Max marks", { exact: true }).fill("200");
      await mock.getByRole("button", { name: "Save mock" }).click();
      await mock.waitFor({ state: "detached" });
      await waitFor("the mock in the cloud", async () =>
        (await cloud()).mocks?.some((m) => m.name === "E2E Prelims Mock 12" && m.score === 104 && m.max === 200 && m.date === today()),
      );

      // Mistake Tracker: due at once; recalling it moves the next review three days out.
      await p.goto(`${APP}/mistakes`);
      await p.getByRole("button", { name: "Log mistake" }).first().click();
      const mistake = p.getByRole("dialog", { name: "Log a mistake" });
      await mistake.getByLabel("Topic", { exact: true }).fill("E2E writ jurisdiction");
      await mistake.getByLabel("Correct answer").fill("High Courts, under Article 226");
      await mistake.getByRole("button", { name: "Save mistake" }).click();
      await mistake.waitFor({ state: "detached" });
      await waitFor("the mistake in the cloud", async () =>
        (await cloud()).mistakes?.some((m) => m.topic === "E2E writ jurisdiction" && m.nextReview === today() && m.reviewCount === 0),
      );
      // The review queue is a flashcard: the saved correction shows once revealed.
      await p.getByRole("button", { name: "Reveal answer" }).click();
      await p.getByText("High Courts, under Article 226").waitFor();
      await p.getByRole("button", { name: "Recalled it" }).click();
      await waitFor("the review in the cloud", async () =>
        (await cloud()).mistakes?.some((m) => m.topic === "E2E writ jurisdiction" && m.reviewCount === 1 && m.lastReviewed === today() && m.nextReview === inDays(3)),
      );

      // Library: a new book, then read to its last page, which finishes it.
      await p.goto(`${APP}/books`);
      await p.getByRole("button", { name: "Add book" }).first().click();
      const book = p.getByRole("dialog", { name: "Add a book" });
      await book.getByLabel("Title", { exact: true }).fill("E2E Polity Notes");
      await book.getByLabel("Total pages").fill("400");
      await book.getByLabel("Current page").fill("0");
      await book.getByRole("button", { name: "Save", exact: true }).click();
      await book.waitFor({ state: "detached" });
      await waitFor("the book in the cloud", async () =>
        (await cloud()).books?.some((b) => b.title === "E2E Polity Notes" && b.totalPages === 400 && b.currentPage === 0),
      );
      await p.getByLabel("Pages read in E2E Polity Notes").fill("400");
      await waitFor("the finished book in the cloud", async () =>
        (await cloud()).books?.some((b) => b.title === "E2E Polity Notes" && b.currentPage === 400 && b.status === "Completed" && b.finishedOn === today()),
      );

      // Current Affairs: a note with its tags, then bookmarked.
      await p.goto(`${APP}/current-affairs`);
      await p.getByRole("button", { name: "Add note" }).first().click();
      const note = p.getByRole("dialog", { name: "Add a current affairs note" });
      await note.getByLabel("Headline").fill("E2E RBI holds the repo rate");
      await note.getByLabel("Tags").fill("monetary policy, inflation");
      await note.getByRole("button", { name: "Save", exact: true }).click();
      await note.waitFor({ state: "detached" });
      const savedNote = (c) => c.title === "E2E RBI holds the repo rate" && JSON.stringify(c.tags) === JSON.stringify(["monetary policy", "inflation"]);
      await waitFor("the note in the cloud", async () => (await cloud()).currentAffairs?.some((c) => savedNote(c) && c.bookmarked === false));
      await p.getByRole("button", { name: "Bookmark this" }).first().click();
      await waitFor("the bookmark in the cloud", async () => (await cloud()).currentAffairs?.some((c) => savedNote(c) && c.bookmarked === true));

      // Knowledge Graph: a link between two syllabus topics, and nothing else changed.
      const before = await cloud();
      const polity = before.subjects.find((s) => s.id === "polity");
      const topicId = (name) => polity.topics.find((t) => t.name === name).id;
      const from = topicId("Local Government");
      const to = topicId("Fundamental Rights");
      const linked = (links) => (links ?? []).some((l) => [l.source, l.target].sort().join() === [from, to].sort().join());
      check(!linked(before.topicLinks), "the two topics start already linked");
      await p.goto(`${APP}/knowledge-graph`);
      const search = p.getByPlaceholder("Search topics & subjects…");
      await search.fill("Local Government");
      await search.locator("xpath=..").locator("ul button", { hasText: "Local Government" }).first().click();
      const linkSearch = p.getByPlaceholder("Search topics to link…");
      await linkSearch.fill("Fundamental Rights");
      await linkSearch.locator("xpath=../..").locator("ul button", { hasText: "Fundamental Rights" }).first().click();
      const after = await waitFor("the link in the cloud", async () => {
        const c = await cloud();
        return linked(c.topicLinks) && c.topicLinks.length === (before.topicLinks ?? []).length + 1 ? c : null;
      });
      check(JSON.stringify(after.subjects) === JSON.stringify(before.subjects), "linking two topics changed the syllabus");
      await ctx.close();
    });

    console.log(`\nAll ${passed} scenarios passed.`);
    await browser.close();
  } catch (e) {
    console.log("✗");
    const shot = join(root, "..", "e2e-failure.png");
    await page.screenshot({ path: shot, fullPage: true }).catch(() => {});
    console.error(`\n${e.stack ?? e}\n(screenshot of the shared browser: ${shot})`);
    process.exitCode = 1;
    await browser.close().catch(() => {});
  } finally {
    stopAll();
  }
}

main().catch((e) => {
  console.error(e);
  stopAll();
  process.exit(1);
});
