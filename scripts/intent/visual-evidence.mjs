#!/usr/bin/env node
/**
 * Project INTENT: real-browser evidence for the redesigned goal and habit
 * experience, in the interactive demo (the sample account, synthetic data
 * only; nothing is written to any real account or to this browser's storage).
 *
 *     npx playwright install chromium        # once
 *     node scripts/intent/visual-evidence.mjs [--base /path/to/main-checkout]
 *
 * Writes screenshots to docs/intent/evidence/ and measurements to
 * docs/intent/evidence/measurements.json. With --base, the same tasks are
 * also run against an older checkout for the before-and-after comparison.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { enterDemo, serve } from "./serve.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const OUT = join(root, "docs", "intent", "evidence");
mkdirSync(OUT, { recursive: true });
const args = process.argv.slice(2);
const baseRoot = args.includes("--base") ? args[args.indexOf("--base") + 1] : null;

const DESKTOP = { width: 1280, height: 900 };
const TALL = { width: 1280, height: 1500 };
const PHONE = { width: 390, height: 844 };
const WIDTHS = [320, 375, 390, 430, 768, 1024, 1280, 1440, 1920];
const THEMES = { light: "white", dark: "black", lavender: "lavender", "crimson-liquid-glass": "crimson" };

const results = { generatedAt: new Date().toISOString(), failures: [], overflow: [], before: {}, after: {} };
const shot = async (target, name) => {
  await target.screenshot({ path: join(OUT, `${name}.jpg`), type: "jpeg", quality: 82 });
  console.log("  ✓", name);
};
async function step(name, fn) {
  try {
    await fn();
  } catch (e) {
    results.failures.push({ name, error: String(e?.message ?? e).split("\n")[0] });
    console.log("  ✗", name, String(e?.message ?? e).split("\n")[0]);
  }
}
const settle = (page, ms = 450) => page.waitForTimeout(ms);

async function setTheme(page, mode, { reducedTransparency = false } = {}) {
  await page.evaluate(
    ([m, surface, reduced]) => {
      const r = document.documentElement;
      r.setAttribute("data-theme-mode", m);
      r.setAttribute("data-surface", surface);
      if (reduced) r.setAttribute("data-transparency", "reduced");
      else r.removeAttribute("data-transparency");
    },
    [mode, THEMES[mode], reducedTransparency],
  );
  await settle(page, 300);
}

/** Visible form controls in a dialog, for "how many things to decide". */
async function countControls(dialog) {
  return dialog.evaluate((el) => {
    const visible = (n) => {
      const r = n.getBoundingClientRect();
      const s = getComputedStyle(n);
      return r.width > 0 && r.height > 0 && s.visibility !== "hidden" && s.display !== "none";
    };
    const fields = [...el.querySelectorAll("input:not([type=hidden]):not([type=radio]):not([type=checkbox]), select, textarea")].filter(visible).length;
    const choices = [...el.querySelectorAll("input[type=radio], input[type=checkbox], [role=radio], [aria-pressed]")].filter(visible).length;
    const scroller = el.querySelector("[data-modal-scroll]") ?? el;
    return { fields, choices, contentHeight: Math.round(scroller.scrollHeight) };
  });
}

async function newPage(browser, viewport, { reducedMotion = "no-preference" } = {}) {
  const context = await browser.newContext({ viewport, reducedMotion, deviceScaleFactor: 1 });
  // The demo's own guide floats over the corner of every page; keep it out of the evidence.
  await context.addInitScript(() => {
    const add = () => {
      const style = document.createElement("style");
      style.textContent = 'aside[aria-label="Demo guide"]{display:none!important}';
      document.head.appendChild(style);
    };
    if (document.head) add();
    else document.addEventListener("DOMContentLoaded", add);
  });
  const page = await context.newPage();
  page.on("pageerror", (e) => results.failures.push({ name: "pageerror", error: e.message.split("\n")[0] }));
  return { context, page };
}

/* ── after: this branch ─────────────────────────────────────── */

async function runAfter(browser, base) {
  console.log("After (this branch)");
  const { context, page } = await newPage(browser, DESKTOP);
  await enterDemo(page, base);

  const openGoal = async () => {
    await page.goto(`${base}/goals?new=1`, { waitUntil: "domcontentloaded" });
    const d = page.getByRole("dialog", { name: "Create a goal" });
    await d.waitFor({ timeout: 120_000 });
    await settle(page, 700);
    return d;
  };
  const typeGoal = async (d, text) => {
    await d.getByLabel("What do you want to achieve?").fill(text);
    await settle(page);
  };

  await step("dashboard", async () => {
    await page.goto(`${base}/dashboard`, { waitUntil: "domcontentloaded" });
    const panel = page.locator("main").getByText("Short Term Goals").first();
    await panel.waitFor({ timeout: 120_000 });
    await panel.scrollIntoViewIfNeeded();
    await page.mouse.wheel(0, -120);
    await settle(page, 1200);
    await shot(page, "26-dashboard-cards");
    await page.goto(`${base}/goals`, { waitUntil: "domcontentloaded" });
    await page.getByTestId("goal-card").first().waitFor({ timeout: 120_000 });
    await settle(page, 900);
    await page.getByTestId("goal-card").first().scrollIntoViewIfNeeded();
    await shot(page, "26b-goal-cards");
    await page.goto(`${base}/habits`, { waitUntil: "domcontentloaded" });
    await page.getByRole("button", { name: "Create a habit" }).waitFor({ timeout: 120_000 });
    await settle(page, 900);
    await shot(page, "26c-habit-cards");
  });

  await step("goal default", async () => {
    const d = await openGoal();
    results.after.goalDefault = await countControls(d);
    await shot(page, "01-goal-create-default");
  });
  await step("goal suggestion", async () => {
    const d = await openGoal();
    const t0 = Date.now();
    await typeGoal(d, "Study 40 hours this week");
    results.after.goalCommon = { ...(await countControls(d)), interactions: 2, scriptedMs: Date.now() - t0 };
    await shot(page, "02-goal-natural-language-suggestion");
    await page.setViewportSize(TALL);
    await settle(page);
    await shot(page, "03-goal-study-hours");
    await page.setViewportSize(DESKTOP);
  });
  const goalCases = [
    ["04-goal-subject-specific", "Study 15 hours of Polity this week"],
    ["05-goal-mock-count", "Attempt 5 mocks this month"],
    ["06-goal-average-mock-score", "Average 65% in mocks this month"],
    ["07-goal-custom-numeric", "Finish 130 lectures in 40 days"],
    ["09-goal-completion-only", "Register for a test series"],
    ["goal-clarify-mock-performance", "Improve my mock performance"],
    ["goal-clarify-compound", "Study 6 hours and exercise for 30 minutes"],
    ["goal-routine-points-to-habits", "Sleep at least 7 hours"],
  ];
  for (const [name, text] of goalCases) {
    await step(name, async () => {
      await page.setViewportSize(TALL);
      const d = await openGoal();
      await typeGoal(d, text);
      await shot(page, name);
      await page.setViewportSize(DESKTOP);
    });
  }
  await step("goal checklist", async () => {
    await page.setViewportSize(TALL);
    const d = await openGoal();
    await typeGoal(d, "Complete Polity");
    await d.getByRole("button", { name: "Break into steps" }).click();
    await settle(page);
    const chips = d.getByRole("button", { name: /^Fundamental|^Parliament|^Judiciary|^Preamble/ });
    for (let i = 0; i < Math.min(2, await chips.count()); i++) await chips.first().click();
    const steps = d.getByRole("textbox", { name: /^Step \d+$/ });
    const empty = await steps.count();
    for (let i = 0; i < empty; i++) {
      const box = steps.nth(i);
      if (!(await box.inputValue())) await box.fill(["Emergency provisions", "Local government"][i % 2]);
    }
    await settle(page);
    await shot(page, "08-goal-checklist");
    await page.setViewportSize(DESKTOP);
  });
  await step("goal more options", async () => {
    await page.setViewportSize(TALL);
    const d = await openGoal();
    await typeGoal(d, "Study 40 hours this week");
    await d.getByRole("button", { name: /^More options/ }).click();
    await settle(page, 600);
    await d.getByRole("button", { name: "Change how progress is updated" }).click();
    await settle(page);
    await shot(page, "10-goal-more-options");
    await page.setViewportSize(DESKTOP);
  });
  await step("goal edit", async () => {
    await page.setViewportSize(TALL);
    await page.goto(`${base}/goals`, { waitUntil: "domcontentloaded" });
    const edit = page.getByRole("button", { name: /^Edit goal: Study 50 hours this week/ });
    await edit.waitFor({ timeout: 60_000 });
    await edit.click();
    const d = page.getByRole("dialog", { name: "Edit goal" });
    await d.waitFor();
    await settle(page, 700);
    await shot(page, "11-goal-edit-existing");
    await d.getByRole("button", { name: "Change", exact: true }).click();
    await d.getByRole("button", { name: /^Mock tests attempted/ }).click();
    await settle(page);
    await d.getByText("This changes how the goal is measured").scrollIntoViewIfNeeded();
    await shot(page, "11b-goal-edit-measurement-change");
    await page.setViewportSize(DESKTOP);
  });

  const openHabit = async () => {
    await page.goto(`${base}/habits?new=1`, { waitUntil: "domcontentloaded" });
    const d = page.getByRole("dialog", { name: "Build a habit" });
    await d.waitFor({ timeout: 120_000 });
    await settle(page, 700);
    return d;
  };
  const typeHabit = async (d, text) => {
    await d.getByLabel("What would you like to do consistently?").fill(text);
    await settle(page);
  };
  await step("habit default", async () => {
    const d = await openHabit();
    results.after.habitDefault = await countControls(d);
    await shot(page, "12-habit-create-default");
  });
  await step("habit study", async () => {
    await page.setViewportSize(TALL);
    const d = await openHabit();
    await typeHabit(d, "Study for 6 hours every day");
    results.after.habitCommon = { ...(await countControls(d)), interactions: 2 };
    await shot(page, "13-habit-automatic-study");
    await d.getByText("Let me also mark it done myself").click();
    await settle(page);
    await shot(page, "18-habit-optional-personal-completion");
    await page.setViewportSize(DESKTOP);
  });
  const habitCases = [
    ["14-habit-sleep", "Sleep at least 7 hours"],
    ["15-habit-wake-time", "Wake up before 6 AM"],
    ["16-habit-exercise-asks-how-often", "Exercise for 30 minutes"],
    ["17-habit-personal-check-off", "Read the newspaper daily"],
    ["habit-weekly-total", "Study for a total of 40 hours each week"],
    ["habit-clarify-one-time", "Study 40 hours this week"],
  ];
  for (const [name, text] of habitCases) {
    await step(name, async () => {
      await page.setViewportSize(TALL);
      const d = await openHabit();
      await typeHabit(d, text);
      await shot(page, name);
      await page.setViewportSize(DESKTOP);
    });
  }
  await step("habit schedule", async () => {
    await page.setViewportSize(TALL);
    const d = await openHabit();
    await typeHabit(d, "Run 4 km");
    await d.getByLabel("Selected days").check();
    await settle(page);
    await shot(page, "19-habit-schedule-selected-days");
    await d.getByRole("button", { name: /^More options/ }).click();
    await settle(page, 600);
    await d.getByRole("button", { name: "Change how it's tracked" }).click();
    await settle(page);
    await shot(page, "20-habit-more-options");
    await page.setViewportSize(DESKTOP);
  });

  await step("roadmap related goal", async () => {
    await page.setViewportSize(TALL);
    await page.goto(`${base}/roadmap?plan=wk-sample`, { waitUntil: "domcontentloaded" });
    const item = page.getByRole("button", { name: "Edit “Revise Fundamental Rights and DPSP”" });
    await item.waitFor({ timeout: 120_000 });
    await item.click();
    await page.getByText(/This may belong to your/).waitFor({ timeout: 20_000 });
    await settle(page);
    await shot(page, "21-roadmap-related-goal-suggestion");
    await page.keyboard.press("Escape");
    await settle(page);
    const objective = page.getByRole("textbox", { name: "New objective" });
    await objective.fill("Finish the Polity revision list");
    await page.getByRole("button", { name: "Add objective" }).click();
    await settle(page);
    await page.getByRole("button", { name: "Edit “Finish the Polity revision list”" }).click();
    await page.getByText(/also appears in Short Term Goals/).waitFor({ timeout: 20_000 });
    await shot(page, "22-roadmap-shared-weekly-objective");
    await page.setViewportSize(DESKTOP);
  });

  await step("capture goals tab", async () => {
    await page.setViewportSize(TALL);
    await page.goto(`${base}/journal?new=1&section=goals`, { waitUntil: "domcontentloaded" });
    await page.getByText("Goals you’re working on").or(page.getByText("Goals you're working on")).first().waitFor({ timeout: 120_000 });
    await settle(page, 900);
    const update = page.getByRole("button", { name: /^Update progress/ });
    if (await update.count()) await update.first().click();
    await settle(page);
    await shot(page, "23-capture-goals-tab");
  });
  await step("capture habits tab", async () => {
    await page.goto(`${base}/journal?new=1&section=habit`, { waitUntil: "domcontentloaded" });
    await page.getByRole("heading", { name: /Updating from your records|Ready to check off|Completed/ }).first().waitFor({ timeout: 120_000 });
    await settle(page, 900);
    await shot(page, "24-capture-habits-tab");
  });
  await step("connected feedback", async () => {
    await page.goto(`${base}/journal?new=1&section=day`, { waitUntil: "domcontentloaded" });
    const hours = page.getByLabel("Hours for subject 1", { exact: true });
    await hours.waitFor({ timeout: 120_000 });
    const subject = page.getByLabel("Subject 1", { exact: true });
    const options = await subject.locator("option").allTextContents();
    const polity = options.find((o) => /Polity/.test(o));
    if (polity) await subject.selectOption({ label: polity });
    await hours.fill("3");
    await settle(page);
    await page.getByRole("button", { name: "Save All Changes" }).click();
    const toast = page.getByText("Your progress").first();
    await toast.waitFor({ timeout: 30_000 });
    await settle(page, 600);
    await shot(page, "25-connected-progress-feedback");
    results.after.feedback = await page.locator("[role=status]").filter({ hasText: "Your progress" }).first().innerText();
  });
  await page.setViewportSize(DESKTOP);

  await step("goal walkthrough", async () => {
    await page.goto(`${base}/goals`, { waitUntil: "domcontentloaded" });
    const tour = page.getByRole("button", { name: /^How to fill the form on this page/ }).first();
    await tour.waitFor({ timeout: 120_000 });
    await tour.click();
    const walk = page.locator(".walk-root").first();
    await walk.waitFor();
    await walk.getByText("Study hours").first().waitFor({ timeout: 30_000 });
    await settle(page, 2500);
    await shot(page, "27-goal-walkthrough");
    await page.keyboard.press("Escape");
  });
  await step("habit walkthrough", async () => {
    await page.goto(`${base}/habits`, { waitUntil: "domcontentloaded" });
    const tour = page.getByRole("button", { name: /^How to fill the form on this page/ }).first();
    await tour.waitFor({ timeout: 120_000 });
    await tour.click();
    const walk = page.locator(".walk-root").first();
    await walk.waitFor();
    await walk.getByText("6 hours").first().waitFor({ timeout: 30_000 });
    await settle(page, 2500);
    await shot(page, "28-habit-walkthrough");
    await page.keyboard.press("Escape");
  });

  // Themes and reduced transparency, on the same suggestion.
  for (const mode of Object.keys(THEMES)) {
    await step(`theme ${mode}`, async () => {
      const d = await openGoal();
      await typeGoal(d, "Study 40 hours this week");
      await setTheme(page, mode);
      await shot(page, `32-theme-${mode}`);
    });
  }
  await step("reduced transparency", async () => {
    const d = await openHabit();
    await typeHabit(d, "Wake up before 6 AM");
    await setTheme(page, "crimson-liquid-glass", { reducedTransparency: true });
    await shot(page, "32-theme-crimson-reduced-transparency");
  });
  await context.close();

  // Phone.
  const phone = await newPage(browser, PHONE);
  await enterDemo(phone.page, base);
  await step("phone goal", async () => {
    await phone.page.goto(`${base}/goals?new=1`, { waitUntil: "domcontentloaded" });
    const d = phone.page.getByRole("dialog", { name: "Create a goal" });
    await d.waitFor({ timeout: 120_000 });
    await settle(phone.page, 700);
    await shot(phone.page, "29-mobile-goal-form-default");
    await d.getByLabel("What do you want to achieve?").fill("Study 40 hours this week");
    await settle(phone.page);
    await shot(phone.page, "29b-mobile-goal-form-suggestion");
    await d.getByText("Your current progress").scrollIntoViewIfNeeded();
    await settle(phone.page);
    await shot(phone.page, "29c-mobile-goal-form-scrolled");
  });
  await step("phone habit", async () => {
    await phone.page.goto(`${base}/habits?new=1`, { waitUntil: "domcontentloaded" });
    const d = phone.page.getByRole("dialog", { name: "Build a habit" });
    await d.waitFor({ timeout: 120_000 });
    await settle(phone.page, 700);
    await d.getByLabel("What would you like to do consistently?").fill("Exercise 3 times a week");
    await settle(phone.page);
    await shot(phone.page, "30-mobile-habit-form");
    await d.getByText("How often?").scrollIntoViewIfNeeded();
    await settle(phone.page);
    await shot(phone.page, "30b-mobile-habit-form-schedule");
  });

  // Every width: nothing may scroll sideways, in either form.
  for (const width of WIDTHS) {
    await step(`width ${width}`, async () => {
      await phone.page.setViewportSize({ width, height: 900 });
      for (const [path, name, text, label] of [
        ["/goals?new=1", "Create a goal", "Study 15 hours of Polity this week", "What do you want to achieve?"],
        ["/habits?new=1", "Build a habit", "Study for 6 hours every day", "What would you like to do consistently?"],
      ]) {
        await phone.page.goto(`${base}${path}`, { waitUntil: "domcontentloaded" });
        const d = phone.page.getByRole("dialog", { name });
        await d.waitFor({ timeout: 120_000 });
        await d.getByLabel(label).fill(text);
        await settle(phone.page, 400);
        const o = await phone.page.evaluate(() => {
          const dialog = document.querySelector("[role=dialog]");
          const scroller = dialog?.querySelector("[data-modal-scroll]") ?? dialog;
          return {
            page: document.documentElement.scrollWidth > window.innerWidth + 1,
            dialog: scroller ? scroller.scrollWidth > scroller.clientWidth + 1 : false,
          };
        });
        results.overflow.push({ width, form: name, ...o });
        if (width === 320 || width === 768 || width === 1920) await shot(phone.page, `width-${width}-${name === "Create a goal" ? "goal" : "habit"}`);
      }
    });
  }
  await phone.context.close();

  // Reduced motion.
  const calm = await newPage(browser, DESKTOP, { reducedMotion: "reduce" });
  await enterDemo(calm.page, base);
  await step("reduced motion", async () => {
    await calm.page.goto(`${base}/goals?new=1`, { waitUntil: "domcontentloaded" });
    const d = calm.page.getByRole("dialog", { name: "Create a goal" });
    await d.waitFor({ timeout: 120_000 });
    await d.getByLabel("What do you want to achieve?").fill("Improve my mock performance");
    await calm.page.waitForTimeout(60);
    await shot(calm.page, "31-reduced-motion");
  });
  await calm.context.close();
}

/* ── before: the base commit ────────────────────────────────── */

async function runBefore(browser, base) {
  console.log("Before (base commit)");
  const { context, page } = await newPage(browser, DESKTOP);
  await enterDemo(page, base);
  await step("before goal default", async () => {
    await page.setViewportSize(TALL);
    await page.goto(`${base}/goals?new=1`, { waitUntil: "domcontentloaded" });
    const d = page.getByRole("dialog", { name: "New goal" });
    await d.waitFor({ timeout: 120_000 });
    await settle(page, 700);
    results.before.goalDefault = await countControls(d);
    await shot(page, "before-goal-create-default");
    await d.getByLabel("Name", { exact: true }).fill("Study 40 hours this week");
    await d.getByLabel("Target", { exact: true }).fill("40");
    await settle(page);
    results.before.goalCommon = { ...(await countControls(d)), interactions: 3 };
    await shot(page, "before-goal-study-hours");
  });
  await step("before habit default", async () => {
    await page.goto(`${base}/habits?new=1`, { waitUntil: "domcontentloaded" });
    const d = page.getByRole("dialog", { name: "Create a habit" });
    await d.waitFor({ timeout: 120_000 });
    await settle(page, 700);
    results.before.habitDefault = await countControls(d);
    await shot(page, "before-habit-create-default");
    await d.getByLabel("Habit name").fill("Study for 6 hours every day");
    await d.getByRole("radio", { name: /Automatic/ }).click().catch(async () => d.getByRole("button", { name: /^Automatic/ }).click());
    await settle(page);
    results.before.habitCommon = { ...(await countControls(d)), interactions: 3 };
    await shot(page, "before-habit-automatic-study");
  });
  await page.setViewportSize(PHONE);
  await step("before phone goal", async () => {
    await page.goto(`${base}/goals?new=1`, { waitUntil: "domcontentloaded" });
    await page.getByRole("dialog", { name: "New goal" }).waitFor({ timeout: 120_000 });
    await settle(page, 700);
    await shot(page, "before-mobile-goal-form");
  });
  await context.close();
}

const browser = await chromium.launch();
try {
  const after = await serve(root, 3300);
  try {
    await runAfter(browser, after.base);
  } finally {
    after.stop();
  }
  if (baseRoot) {
    const before = await serve(baseRoot, 3301);
    try {
      await runBefore(browser, before.base);
    } finally {
      before.stop();
    }
  }
} finally {
  await browser.close();
  writeFileSync(join(OUT, "measurements.json"), `${JSON.stringify(results, null, 2)}\n`);
  console.log(`\n${results.failures.length} failure(s). Measurements in docs/intent/evidence/measurements.json`);
}
