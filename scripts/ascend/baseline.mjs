#!/usr/bin/env node
/**
 * PROJECT ASCEND — the "before" evidence.
 *
 * Short Term Goals as it was before the regeneration (main at a94ed0a), in
 * the interactive demo (its five sample goals and the weekly Roadmap) and in
 * throwaway synthetic accounts against the mock Supabase (empty, then a
 * goal of each kind), at 1440×900 and 390×844. It drives the old
 * interface's own controls, so it only works against a build of that tree;
 * it's kept to show how docs/ascend/UX_AUDIT.md's baseline was made.
 *
 * Saves screenshots and docs/ascend/evidence/before/measurements.json: for
 * each state, the fields, choices and buttons in view, the content height,
 * the percentages shown and the words on screen (scripts/ascend/lib.mjs).
 *
 *     node scripts/ascend/baseline.mjs          # against the last build
 */
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { enterDemo, newContext, root, serve, shooter, stopAll } from "../flow/lib.mjs";
import { APP, fits, hideDemoGuide, measure, openGoals, signInUi, signUpApi, sleep } from "./lib.mjs";

const shot = shooter("../../ascend/evidence/before");
const RUN = Date.now().toString(36);
const out = { baseline: "a94ed0a", generated: new Date().toISOString(), states: {} };

async function record(page, name, scope = "main") {
  await shot(page, name);
  out.states[name] = { ...(await measure(page, scope)), fit: await fits(page) };
}

async function demo(browser, suffix, opts) {
  const ctx = await newContext(browser, opts);
  const page = await ctx.newPage();
  await enterDemo(page);
  await hideDemoGuide(page);
  await openGoals(page);
  await hideDemoGuide(page);
  await sleep(900);
  await record(page, `01-landing-populated-${suffix}`);
  // The goal library, below the tiles.
  await page.getByTestId("goal-card").first().scrollIntoViewIfNeeded();
  await sleep(400);
  await shot(page, `02-goal-library-${suffix}`);
  // The shared Roadmap targets, folded into Study.
  const weekly = page.getByText("From your weekly roadmap").first();
  if (await weekly.count()) {
    await weekly.scrollIntoViewIfNeeded();
    await sleep(300);
    await shot(page, `03-weekly-roadmap-${suffix}`);
  }
  await page.locator("main").evaluate((m) => m.scrollTo({ top: 0 }));

  // Search and filters.
  await page.getByPlaceholder("Search goals, milestones and notes…").fill("mock");
  await page.getByRole("button", { name: "Needs attention" }).click();
  await sleep(400);
  await record(page, `04-search-filters-${suffix}`);
  await page.getByRole("button", { name: "Needs attention" }).click();
  await page.getByPlaceholder("Search goals, milestones and notes…").fill("");

  // Creating a goal: the form as it opens, a recognised sentence, an ambiguous one.
  await page.getByRole("button", { name: "New goal" }).first().click();
  const form = page.getByRole("dialog", { name: "Create a goal" });
  await form.waitFor();
  await sleep(500);
  await record(page, `05-create-default-${suffix}`, '[role="dialog"]');
  await form.getByLabel("What do you want to achieve?").fill("Study 40 hours this week");
  await sleep(600);
  await record(page, `06-create-recognised-${suffix}`, '[role="dialog"]');
  await form.locator("[data-modal-scroll]").evaluate((m) => m.scrollTo({ top: m.scrollHeight }));
  await sleep(300);
  await shot(page, `06b-create-recognised-scrolled-${suffix}`);
  await form.getByRole("button", { name: /^More options/ }).click();
  await sleep(400);
  await record(page, `07-create-more-options-${suffix}`, '[role="dialog"]');
  await form.getByLabel("What do you want to achieve?").fill("Improve my mock performance");
  await sleep(600);
  await form.locator("[data-modal-scroll]").evaluate((m) => m.scrollTo({ top: 0 }));
  await record(page, `08-create-ambiguous-${suffix}`, '[role="dialog"]');
  await page.keyboard.press("Escape");
  await form.waitFor({ state: "detached" });

  // One goal's detail, tab by tab.
  await page.getByRole("button", { name: /^Open goal: Study 50 hours this week/ }).click();
  const detail = page.getByRole("dialog", { name: "Study 50 hours this week" });
  await detail.waitFor();
  await sleep(700);
  await record(page, `09-detail-overview-${suffix}`, '[role="dialog"]');
  for (const [tab, name] of [
    ["Progress", "10-detail-progress"],
    [/^Journal & files/, "11-detail-links"],
    [/^Notes/, "12-detail-notes"],
  ]) {
    await detail.getByRole("button", { name: tab }).first().click();
    await sleep(500);
    await record(page, `${name}-${suffix}`, '[role="dialog"]');
  }
  await detail.getByRole("button", { name: "Edit", exact: true }).click();
  const edit = page.getByRole("dialog", { name: "Edit goal" });
  await edit.waitFor();
  await sleep(500);
  await record(page, `13-edit-goal-${suffix}`, '[role="dialog"]');
  await page.keyboard.press("Escape");
  await sleep(500);
  await ctx.close();
}

async function account(browser, suffix, opts) {
  const who = await signUpApi("Meera Iyer", `ascend-before-${suffix}-${RUN}@example.com`);
  const ctx = await newContext(browser, opts);
  const page = await ctx.newPage();
  await signInUi(page, who, "/goals");
  await openGoals(page);
  await record(page, `14-empty-${suffix}`);

  // One goal of each kind, through the old form.
  const create = async (text, then) => {
    await page.getByRole("button", { name: /New goal|Set your first goal/ }).first().click();
    const d = page.getByRole("dialog", { name: "Create a goal" });
    await d.waitFor();
    await d.getByLabel("What do you want to achieve?").fill(text);
    await sleep(300);
    if (then) await then(d);
    await d.getByRole("button", { name: "Create goal", exact: true }).click();
    await d.waitFor({ state: "detached" });
  };
  await create("Study 40 hours this week");
  await create("Complete 130 lectures in 40 days");
  await create("Complete Polity", async (d) => {
    await d.getByRole("button", { name: "Break into steps" }).click();
    await d.getByRole("textbox", { name: "Step 1", exact: true }).fill("Emergency provisions");
    await d.getByRole("textbox", { name: "Step 2", exact: true }).fill("Local government");
  });
  await create("Submit my examination application");
  await sleep(600);
  await record(page, `15-cards-of-each-kind-${suffix}`);

  // A manual update from the card.
  const lectures = page.getByTestId("goal-card").filter({ hasText: "Complete 130 lectures" });
  await lectures.getByRole("button", { name: /Update progress/ }).click();
  await sleep(300);
  await shot(page, `16-card-update-progress-${suffix}`);
  await lectures.getByLabel(/New total for/).fill("45");
  await lectures.getByRole("button", { name: "Save", exact: true }).click();
  await sleep(400);
  // Completing a goal: no ceremony, a status change.
  const app = page.getByTestId("goal-card").filter({ hasText: "Submit my examination application" });
  await app.getByRole("button", { name: "Mark complete" }).click();
  await sleep(800);
  await record(page, `17-after-mark-complete-${suffix}`);
  await page.getByRole("button", { name: /^Completed ·/ }).click();
  await sleep(500);
  await record(page, `18-completed-view-${suffix}`);
  await ctx.close();
}

async function main() {
  await serve();
  const browser = await chromium.launch();
  try {
    for (const [suffix, opts] of [
      ["desktop", { viewport: { width: 1440, height: 900 } }],
      ["phone", { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }],
    ]) {
      process.stdout.write(`• demo ${suffix} … `);
      await demo(browser, suffix, opts);
      console.log("done");
      process.stdout.write(`• account ${suffix} … `);
      await account(browser, suffix, opts);
      console.log("done");
    }
    writeFileSync(join(root, "docs/ascend/evidence/before/measurements.json"), JSON.stringify(out, null, 2));
  } finally {
    await browser.close();
    stopAll();
  }
}

main().catch((e) => {
  console.error(e);
  stopAll();
  process.exit(1);
});
