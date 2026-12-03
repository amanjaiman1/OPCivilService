#!/usr/bin/env node
/**
 * PROJECT HORIZON — the "before" evidence.
 *
 * The Roadmap as it was before the redesign (main at a94ed0a), in a
 * throwaway synthetic account against the mock Supabase (empty, then a
 * first weekly plan and a year made through the old form) and in the
 * interactive demo (its month and week), at 1440×900 and 390×844. It
 * drives the old interface's own controls, so it only works against a
 * build of that tree; it's kept to show how docs/horizon/UX_AUDIT.md's
 * baseline was made. Writes docs/horizon/evidence/before/*.jpg and
 * metrics.json (controls on screen and page lengths, per view).
 *
 *     node scripts/horizon/baseline.mjs          # against the last build
 */
import { chromium } from "playwright";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { enterDemo, root, serve, shooter, stopAll } from "../flow/lib.mjs";
import { APP, DESKTOP, PHONE, hideDemoGuide, newContext, signInUi, signUpApi, sleep } from "./lib.mjs";

const shot = shooter("../../horizon/evidence/before");
const RUN = Date.now().toString(36);
const metrics = { generated: new Date().toISOString(), tree: "a94ed0a", views: {} };

/** What a view asks of the eye: controls on screen, and how far it runs. */
async function measure(page, name) {
  metrics.views[name] = await page.evaluate(() => {
    const main = document.querySelector("main");
    const visible = (el) => {
      const r = el.getBoundingClientRect();
      const s = getComputedStyle(el);
      return r.width > 0 && r.height > 0 && s.visibility !== "hidden" && s.display !== "none";
    };
    const all = [...(main?.querySelectorAll("button, a[href], input, select, textarea, [role=radio], [role=checkbox]") ?? [])].filter(visible);
    const dialog = document.querySelector('[role="dialog"]');
    const inDialog = dialog ? [...dialog.querySelectorAll("button, a[href], input, select, textarea")].filter(visible).length : 0;
    return {
      controls: all.length,
      dialogControls: inDialog,
      scrollHeight: main?.scrollHeight ?? 0,
      viewport: innerHeight,
      screens: Math.round(((main?.scrollHeight ?? 0) / innerHeight) * 10) / 10,
    };
  });
}

/** The whole view in one picture: the page is made as tall as its content, then put back. */
async function fullShot(page, name) {
  const size = page.viewportSize();
  const h = await page.evaluate(() => (document.querySelector("main")?.scrollHeight ?? innerHeight) + (innerHeight - (document.querySelector("main")?.clientHeight ?? innerHeight)));
  await page.setViewportSize({ width: size.width, height: Math.min(Math.max(h, size.height), 9000) });
  await sleep(400);
  await shot(page, name);
  await page.setViewportSize(size);
  await sleep(200);
}

async function account(browser, suffix, opts) {
  const who = await signUpApi("Meera Iyer", `horizon-before-${suffix}-${RUN}@example.com`);
  const ctx = await newContext(browser, opts);
  const page = await ctx.newPage();
  await signInUi(page, who, "/roadmap");
  await page.getByText("Your roadmap starts empty.").waitFor({ timeout: 20_000 });
  await sleep(500);
  await shot(page, `01-empty-${suffix}`);
  await measure(page, `empty-${suffix}`);

  // The old form: Create a plan, a week, a title, an objective and a milestone, Create plan.
  await page.getByRole("button", { name: "Create a plan" }).first().click();
  const form = page.getByRole("dialog", { name: "Create a plan" });
  await form.waitFor();
  await sleep(400);
  await shot(page, `02-create-dialog-${suffix}`);
  await measure(page, `create-dialog-${suffix}`);
  await form.getByLabel("Title", { exact: true }).fill("Finish five chapters of Modern History");
  await form.getByRole("button", { name: "Add an objective" }).click();
  await form.getByRole("textbox", { name: "Objective 1" }).fill("Revise the Revolt of 1857");
  await form.getByRole("button", { name: "Add a milestone" }).click();
  await form.getByRole("textbox", { name: "Milestone 1" }).fill("Chapter test on Sunday");
  await shot(page, `03-create-dialog-filled-${suffix}`);
  await form.getByRole("button", { name: "Create plan" }).click();
  await page.getByRole("heading", { name: "Finish five chapters of Modern History" }).waitFor();
  await sleep(500);
  await shot(page, `04-week-created-${suffix}`);
  await measure(page, `week-created-${suffix}`);
  await fullShot(page, `04-week-created-full-${suffix}`);

  // An activity, added on the plan, then ticked.
  await page.getByLabel("New activity").fill("Read chapter 1: the Revolt of 1857");
  await page.getByRole("button", { name: "Add activity" }).click();
  await page.getByRole("button", { name: "Edit “Read chapter 1: the Revolt of 1857”" }).waitFor();
  await page.getByRole("button", { name: "Mark “Read chapter 1: the Revolt of 1857” complete" }).click();
  await sleep(400);
  await page.getByRole("heading", { name: /^Activities/ }).scrollIntoViewIfNeeded();
  await shot(page, `05-activity-ticked-${suffix}`);
  await page.getByRole("button", { name: "Edit “Read chapter 1: the Revolt of 1857”" }).click();
  await page.getByRole("dialog", { name: "Activity" }).waitFor();
  await sleep(400);
  await shot(page, `06-activity-form-${suffix}`);
  await measure(page, `activity-form-${suffix}`);
  await page.getByRole("dialog", { name: "Activity" }).getByRole("button", { name: "Cancel" }).click();
  await page.getByRole("heading", { name: "Weekly review" }).scrollIntoViewIfNeeded();
  await sleep(300);
  await shot(page, `07-review-${suffix}`);

  // A year from the same form, then archived.
  await page.goto(`${APP}/roadmap`);
  await page.getByRole("button", { name: "Create a plan" }).first().click();
  await form.getByRole("radio", { name: /^A year/ }).click();
  await form.getByLabel("Title", { exact: true }).fill("Attempt year");
  await form.getByRole("button", { name: "Create plan" }).click();
  await page.getByRole("heading", { name: "Attempt year", exact: true }).waitFor();
  await sleep(500);
  await shot(page, `08-year-view-${suffix}`);
  await measure(page, `year-view-${suffix}`);
  await fullShot(page, `08-year-view-full-${suffix}`);
  await page.getByRole("button", { name: "Archive", exact: true }).click();
  await page.getByText("Archived", { exact: true }).first().waitFor();
  await page.goto(`${APP}/roadmap?tab=years`);
  await page.getByRole("button", { name: /^Show archived/ }).click();
  await sleep(400);
  await shot(page, `09-years-archived-${suffix}`);

  // Find, with its ten filters always on screen.
  await page.goto(`${APP}/roadmap?tab=find`);
  await page.getByLabel("Search plans and activities").fill("chapter");
  await sleep(400);
  await shot(page, `10-find-${suffix}`);
  await measure(page, `find-${suffix}`);
  await page.goto(`${APP}/roadmap`);
  await page.getByRole("heading", { name: "Now" }).waitFor();
  await sleep(400);
  await shot(page, `11-overview-own-${suffix}`);
  await ctx.close();
}

async function demo(browser, suffix, opts) {
  const ctx = await newContext(browser, opts);
  const page = await ctx.newPage();
  await enterDemo(page);
  await hideDemoGuide(page);
  await page.goto(`${APP}/roadmap`);
  await page.getByRole("heading", { name: "Now" }).waitFor({ timeout: 20_000 });
  await hideDemoGuide(page);
  await sleep(500);
  await shot(page, `12-overview-demo-${suffix}`);
  await measure(page, `overview-demo-${suffix}`);
  await fullShot(page, `12-overview-demo-full-${suffix}`);
  for (const [tab, name] of [
    ["Weekly", "13-weeks-list"],
    ["Monthly", "14-months-list"],
  ]) {
    await page.getByRole("radio", { name: tab }).or(page.getByRole("button", { name: tab, exact: true })).first().click();
    await sleep(500);
    await shot(page, `${name}-${suffix}`);
  }
  await page.goto(`${APP}/roadmap?plan=mo-sample`);
  await page.getByRole("heading", { name: "Week by week" }).waitFor();
  await sleep(500);
  await shot(page, `15-month-view-${suffix}`);
  await measure(page, `month-view-${suffix}`);
  await fullShot(page, `15-month-view-full-${suffix}`);
  await page.goto(`${APP}/roadmap?plan=wk-sample`);
  await page.getByRole("heading", { name: /^Activities/ }).waitFor();
  await sleep(500);
  await shot(page, `16-week-view-${suffix}`);
  await measure(page, `week-view-${suffix}`);
  await fullShot(page, `16-week-view-full-${suffix}`);
  await page.getByRole("button", { name: "Carry unfinished forward" }).first().click();
  await page.getByRole("dialog", { name: "Carry forward" }).waitFor();
  await sleep(400);
  await shot(page, `17-carry-${suffix}`);
  await ctx.close();
}

async function main() {
  await serve();
  const browser = await chromium.launch();
  try {
    for (const [suffix, opts] of [
      ["desktop", DESKTOP],
      ["phone", PHONE],
    ]) {
      process.stdout.write(`• account ${suffix} … `);
      await account(browser, suffix, opts);
      console.log("done");
      process.stdout.write(`• demo ${suffix} … `);
      await demo(browser, suffix, opts);
      console.log("done");
    }
    writeFileSync(join(root, "docs/horizon/evidence/before/metrics.json"), `${JSON.stringify(metrics, null, 2)}\n`);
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
