#!/usr/bin/env node
/**
 * Project INTENT in a real browser, in the interactive demo (the sample
 * account, synthetic data, held in the tab's memory only): intention-first
 * goal and habit creation, templates, one-question clarifications, custom
 * and completion-only goals, checklists, optional personal completion, the
 * "how often?" question, keyboard use, phone widths, reduced motion, that
 * the page takes clicks again after each save, and that nothing the demo
 * creates reaches this browser's storage.
 *
 *     npx playwright install chromium   # once
 *     npm run test:e2e:intent
 */
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { enterDemo, serve } from "../../scripts/intent/serve.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
let passed = 0;
const failed = [];
function check(ok, message) {
  if (!ok) throw new Error(message);
}
async function scenario(name, fn) {
  try {
    await fn();
    passed++;
    console.log(`  ✓ ${name}`);
  } catch (e) {
    failed.push(name);
    console.log(`  ✗ ${name}\n      ${String(e?.message ?? e).split("\n")[0]}`);
  }
}

const server = await serve(root, Number(process.env.INTENT_E2E_PORT ?? 3310));
const browser = await chromium.launch();
const APP = server.base;

async function demoPage(viewport = { width: 1280, height: 1000 }, opts = {}) {
  const context = await browser.newContext({ viewport, ...opts });
  const page = await context.newPage();
  await enterDemo(page, APP);
  return { context, page };
}
async function openGoalForm(page) {
  await page.goto(`${APP}/goals?new=1`, { waitUntil: "domcontentloaded" });
  const dialog = page.getByRole("dialog", { name: "Create a goal" });
  await dialog.waitFor({ timeout: 120_000 });
  return dialog;
}
async function openHabitForm(page) {
  await page.goto(`${APP}/habits?new=1`, { waitUntil: "domcontentloaded" });
  const dialog = page.getByRole("dialog", { name: "Build a habit" });
  await dialog.waitFor({ timeout: 120_000 });
  return dialog;
}
const understood = (dialog) => dialog.getByRole("list", { name: "What DoOrDie understood" });

try {
  const { context, page } = await demoPage();
  console.log("Short Term Goals");

  await scenario("a sentence becomes a study-hours goal for this week, and saves", async () => {
    const d = await openGoalForm(page);
    await d.getByLabel("What do you want to achieve?").fill("Study 40 hours this week");
    const list = understood(d);
    for (const label of ["Study hours", "40 hours", "This week"]) await list.getByText(label, { exact: true }).waitFor();
    check((await d.getByLabel("Number of hours").inputValue()) === "40", "the target wasn't filled in");
    check((await d.getByLabel("Time period").inputValue()) === "thisWeek", "the period wasn't this week");
    await d.getByText("Updates automatically").waitFor();
    await d.getByText(/Your goal updates whenever you record study hours in Daily Journal/).waitFor();
    check((await d.getByRole("button", { name: "Study more" }).count()) === 0, "templates still show while a sentence leads");
    await d.getByRole("button", { name: "Create goal", exact: true }).click();
    await d.waitFor({ state: "detached" });
    const card = page.getByTestId("goal-card").filter({ hasText: "Study 40 hours this week" });
    await card.waitFor();
    await card.getByText("Updates from Daily Journal").waitFor();
  });

  await scenario("after a save the page takes clicks again, goal after goal, typed key by key", async () => {
    // A dialog that faded out but stayed over the page took every click.
    await page.goto(`${APP}/goals`, { waitUntil: "domcontentloaded" });
    const add = page.getByRole("button", { name: "New goal" }).first();
    for (const text of ["Study 12 hours this week", "Watch 20 lectures this month"]) {
      await add.click({ timeout: 120_000 });
      const d = page.getByRole("dialog", { name: "Create a goal" });
      await d.getByLabel("What do you want to achieve?").pressSequentially(text, { delay: 20 });
      await d.getByRole("button", { name: "Create goal", exact: true }).click();
      await d.waitFor({ state: "detached", timeout: 3000 });
      // A trial click fails if anything, seen or not, is over the button.
      await add.click({ trial: true, timeout: 3000 });
    }
  });

  await scenario("a template fills in a named, editable goal; editing the target renames it", async () => {
    const d = await openGoalForm(page);
    await d.getByRole("button", { name: /^Take mock tests/ }).click();
    check((await d.getByRole("button", { name: /^Take mock tests/ }).getAttribute("aria-pressed")) === "true", "the template isn't shown as chosen");
    check((await d.getByLabel("Goal name").inputValue()) === "Attempt 4 mock tests this month", await d.getByLabel("Goal name").inputValue());
    await d.getByLabel("Number of mock tests").fill("6");
    check((await d.getByLabel("Goal name").inputValue()) === "Attempt 6 mock tests this month", "the name didn't follow the target");
    await d.getByLabel("Goal name").fill("Six mocks before the series");
    await d.getByLabel("Number of mock tests").fill("5");
    check((await d.getByLabel("Goal name").inputValue()) === "Six mocks before the series", "a name typed by hand was overwritten");
    await page.keyboard.press("Escape");
  });

  await scenario("an ambiguous intention asks one question, and the answer decides", async () => {
    const d = await openGoalForm(page);
    await d.getByLabel("What do you want to achieve?").fill("Improve my mock performance");
    await d.getByText("What would you like to improve?").waitFor();
    await d.getByRole("button", { name: "Improve my average mock score" }).click();
    await d.getByText("Average mock score").first().waitFor();
    await d.getByText(/average percentage across the mocks/i).waitFor();
    await page.keyboard.press("Escape");
  });

  await scenario("two things in one sentence are split, never saved as two goals", async () => {
    const d = await openGoalForm(page);
    const input = d.getByLabel("What do you want to achieve?");
    await input.fill("Study 6 hours and exercise for 30 minutes");
    await d.getByText(/This sounds like 2 separate goals/).waitFor();
    await d.getByRole("button", { name: "Study 6 hours", exact: true }).click();
    check((await input.inputValue()) === "Study 6 hours", "the chosen part didn't replace the sentence");
    await page.keyboard.press("Escape");
  });

  await scenario("a custom count with a relative deadline is a goal you update yourself", async () => {
    const d = await openGoalForm(page);
    await d.getByLabel("What do you want to achieve?").fill("Finish 130 lectures in 40 days");
    check((await d.getByLabel("What are you counting?").inputValue()) === "lectures", "the unit wasn't recognised");
    check((await d.getByLabel("Time period").inputValue()) === "byDate", "no deadline period");
    await d.getByText(/: 40 days\./).waitFor();
    await d.getByText("You'll update your progress").waitFor();
    await d.getByRole("button", { name: "Create goal", exact: true }).click();
    const card = page.getByTestId("goal-card").filter({ hasText: "Finish 130 lectures in 40 days" });
    await card.waitFor();
    await card.getByText("You update it").waitFor();
    await card.getByRole("button", { name: /Update progress/ }).waitFor();
  });

  await scenario("a completion-only goal saves with no number and offers Mark complete", async () => {
    const d = await openGoalForm(page);
    await d.getByLabel("What do you want to achieve?").fill("Register for a test series");
    await d.getByText("Mark it complete when it's done").first().waitFor();
    check((await d.getByLabel("Number of hours").count()) === 0, "a target was asked for");
    await d.getByRole("button", { name: "Create goal", exact: true }).click();
    const card = page.getByTestId("goal-card").filter({ hasText: "Register for a test series" });
    await card.waitFor();
    await card.getByText("Not done yet").waitFor();
    check(!(await card.innerText()).includes("%"), "a percentage was invented");
    await card.getByRole("button", { name: "Mark complete" }).click();
  });

  await scenario("a subject to finish offers steps, with the subject's own topics", async () => {
    const d = await openGoalForm(page);
    await d.getByLabel("What do you want to achieve?").fill("Complete Polity");
    await d.getByText("Break this into steps?").waitFor();
    await d.getByRole("button", { name: "Break into steps" }).click();
    await d.getByText(/Add from your Polity & Governance topics/).waitFor();
    await d.getByRole("textbox", { name: "Step 1", exact: true }).fill("Emergency provisions");
    await d.getByRole("textbox", { name: "Step 2", exact: true }).fill("Local government");
    await d.getByText("0 of 2 steps completed.").waitFor();
    await d.getByRole("button", { name: "Create goal", exact: true }).click();
    const card = page.getByTestId("goal-card").filter({ hasText: "Complete Polity" });
    await card.waitFor();
    await card.getByRole("checkbox", { name: "Emergency provisions" }).click();
    await card.getByText("1 of 2 steps done, 1 to go.").waitFor();
  });

  await scenario("editing never re-reads the title, and a change of measure needs a yes", async () => {
    await page.goto(`${APP}/goals`, { waitUntil: "domcontentloaded" });
    await page.getByRole("button", { name: /^Edit goal: Study 50 hours this week/ }).click();
    const d = page.getByRole("dialog", { name: "Edit goal" });
    await d.waitFor();
    check((await d.getByLabel("What do you want to achieve?").count()) === 0, "editing showed the creation box");
    await d.getByRole("button", { name: "Change", exact: true }).click();
    await d.getByRole("button", { name: /^Mock tests attempted/ }).click();
    await d.getByText("This changes how the goal is measured").waitFor();
    await d.getByRole("button", { name: "Save changes" }).click();
    await d.getByText("Confirm the change to how it's measured.").waitFor();
    check(await d.isVisible(), "it saved without the yes");
    await page.keyboard.press("Escape");
  });

  await scenario("templates and choices work from the keyboard", async () => {
    const d = await openGoalForm(page);
    await d.getByLabel("What do you want to achieve?").focus();
    await page.keyboard.press("Tab");
    const focused = await page.evaluate(() => document.activeElement?.textContent ?? "");
    check(/Study more/.test(focused), `Tab went to "${focused}"`);
    await page.keyboard.press("Enter");
    check((await d.getByRole("button", { name: /^Study more/ }).getAttribute("aria-pressed")) === "true", "Enter didn't choose the template");
    await page.keyboard.press("Escape");
  });

  console.log("My Habits");

  await scenario("a sentence becomes an automatic study habit; personal completion is allowManual", async () => {
    const d = await openHabitForm(page);
    await d.getByLabel("What would you like to do consistently?").fill("Study for 6 hours every day");
    await d.getByText("We'll check this automatically").waitFor();
    await d.getByText(/When you reach 6 hours, this habit is complete/).waitFor();
    check((await d.getByLabel("Every day").isChecked()), "every day wasn't chosen");
    check((await d.getByText(/Hybrid|Automatic|Manual/).count()) === 0, "technical tracking labels are still shown");
    await d.getByText("Let me also mark it done myself").click();
    await d.getByRole("button", { name: "Create habit", exact: true }).click();
    await d.waitFor({ state: "detached" });
    await page.getByRole("heading", { name: "Study for 6 hours every day" }).waitFor();
    await page.getByText("Updates from Daily Journal · or mark it done yourself").first().waitFor();
  });

  await scenario("after a save the page takes clicks again, habit after habit, typed key by key", async () => {
    await page.goto(`${APP}/habits`, { waitUntil: "domcontentloaded" });
    const add = page.getByRole("button", { name: "Create a habit" }).first();
    for (const text of ["Read 20 pages every day", "Meditate for 10 minutes every morning"]) {
      await add.click({ timeout: 120_000 });
      const d = page.getByRole("dialog", { name: "Build a habit" });
      await d.getByLabel("What would you like to do consistently?").pressSequentially(text, { delay: 20 });
      await d.getByRole("button", { name: "Create habit", exact: true }).click();
      await d.waitFor({ state: "detached", timeout: 3000 });
      await add.click({ trial: true, timeout: 3000 });
    }
  });

  await scenario("an activity with no natural rhythm asks how often before it saves", async () => {
    const d = await openHabitForm(page);
    await d.getByLabel("What would you like to do consistently?").fill("Exercise for 30 minutes");
    await d.getByText("Choose how often you'd like to do it.").waitFor();
    await d.getByRole("button", { name: "Create habit", exact: true }).click();
    await d.getByText("Choose how often.").waitFor();
    await d.getByLabel("A few days each week").check();
    await d.getByLabel("Days each week", { exact: true }).selectOption("3");
    await d.getByRole("button", { name: "Create habit", exact: true }).click();
    await page.getByRole("heading", { name: "Exercise for 30 minutes" }).waitFor();
  });

  await scenario("the newspaper is a check-off, never connected to current affairs", async () => {
    const d = await openHabitForm(page);
    await d.getByLabel("What would you like to do consistently?").fill("Read the newspaper every morning");
    await d.getByText("Simply check it off when you're done").waitFor();
    await d.getByText(/doesn't show the paper was read/).waitFor();
    await page.keyboard.press("Escape");
  });

  await scenario("a wake-up time reads as a time, in the chosen clock", async () => {
    const d = await openHabitForm(page);
    await d.getByLabel("What would you like to do consistently?").fill("Wake up before 6:30 AM");
    await understood(d).getByText("6:30 AM").waitFor();
    await d.getByText(/Any time up to 6:30 AM completes it/).waitFor();
    await page.keyboard.press("Escape");
  });

  console.log("Demo isolation");
  await scenario("nothing created in the demo reaches this browser's storage", async () => {
    const keys = await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("upsc-chronicle-store")));
    const written = await page.evaluate(() => Object.keys(localStorage).some((k) => (localStorage.getItem(k) ?? "").includes("Finish 130 lectures in 40 days")));
    check(!written, `the demo wrote a goal to storage (${keys.join(", ")})`);
  });
  await context.close();

  console.log("Phones and motion");
  await scenario("both forms fit a 320 px phone with nothing scrolling sideways", async () => {
    const { context: c, page: p } = await demoPage({ width: 320, height: 700 }, { hasTouch: true, isMobile: true });
    for (const [open, label, text] of [
      [openGoalForm, "What do you want to achieve?", "Study 15 hours of Polity this week"],
      [openHabitForm, "What would you like to do consistently?", "Keep screen time below 2 hours"],
    ]) {
      const d = await open(p);
      await d.getByLabel(label).fill(text);
      await p.waitForTimeout(300);
      const wide = await p.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
      check(!wide, `${text}: the page scrolls sideways`);
    }
    await c.close();
  });
  await scenario("with reduced motion the suggestion is there at once", async () => {
    const { context: c, page: p } = await demoPage({ width: 1280, height: 900 }, { reducedMotion: "reduce" });
    const d = await openGoalForm(p);
    await d.getByLabel("What do you want to achieve?").fill("Improve my mock performance");
    await d.getByText("What would you like to improve?").waitFor({ timeout: 1000 });
    await c.close();
  });
} finally {
  await browser.close();
  server.stop();
}

console.log(`\n${passed} passed, ${failed.length} failed`);
if (failed.length) process.exit(1);
