#!/usr/bin/env node
/**
 * PROJECT RHYTHM — the "before" evidence.
 *
 * My Habits as it was before the regeneration (the page and its dialogs as
 * on main), in the interactive demo (its four sample habits over 100 days)
 * and in throwaway synthetic accounts against the mock Supabase (empty,
 * then a habit of each kind), at 1440×900 and 390×844. It drives the old
 * interface's own controls, so it only works against a build of that tree;
 * it's kept to show how docs/rhythm/UX_AUDIT.md's baseline was made.
 *
 * Saves screenshots and docs/rhythm/evidence/before/measurements.json: for
 * each state, the fields, choices and buttons in view, the content height,
 * the percentages shown and the words on screen; and how long a check-in
 * takes to show, pressed in the browser.
 *
 *     node scripts/rhythm/baseline.mjs          # against the last build
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { enterDemo, newContext, root, serve, shooter, stopAll } from "../flow/lib.mjs";
import { fits, hideDemoGuide, measure, openHabits, signInUi, signUpApi, sleep } from "./lib.mjs";

const shot = shooter("../../rhythm/evidence/before");
const RUN = Date.now().toString(36);
const out = { generated: new Date().toISOString(), states: {}, checkIn: {} };

async function record(page, name, scope = "main") {
  await shot(page, name);
  out.states[name] = { ...(await measure(page, scope)), fit: await fits(page) };
}

/** From the press to the button showing the new state, in the page's own clock: ms per press. */
async function checkInTimes(page, name, presses = 6) {
  const button = page.getByRole("button", { name: new RegExp(`^(Mark|Untick) ${name}`) }).first();
  const times = [];
  for (let i = 0; i < presses; i++) {
    const t = await button.evaluate(
      (b) =>
        new Promise((resolve) => {
          const was = b.getAttribute("aria-pressed");
          const t0 = performance.now();
          const mo = new MutationObserver(() => {
            if (b.getAttribute("aria-pressed") === was) return;
            mo.disconnect();
            // To the next frame: the change on screen, not only in the DOM.
            requestAnimationFrame(() => resolve(performance.now() - t0));
          });
          mo.observe(b, { attributes: true });
          window.setTimeout(() => resolve(-1), 3000);
          b.click();
        }),
    );
    times.push(Math.round(t * 10) / 10);
    await sleep(350);
  }
  return times;
}

async function demo(browser, suffix, opts) {
  const ctx = await newContext(browser, opts);
  const page = await ctx.newPage();
  await enterDemo(page);
  await hideDemoGuide(page);
  await openHabits(page);
  await hideDemoGuide(page);
  await sleep(900);
  await record(page, `02-landing-populated-${suffix}`);
  await page.getByRole("heading", { name: "Your habits" }).scrollIntoViewIfNeeded();
  await sleep(400);
  await shot(page, `03-habit-cards-${suffix}`);
  await page.getByText("How often each habit was kept").scrollIntoViewIfNeeded();
  await sleep(400);
  await shot(page, `04-consistency-table-${suffix}`);
  await page.locator("main").evaluate((m) => m.scrollTo({ top: 0 }));

  // A check-in, pressed and unpressed.
  out.checkIn[`demo-${suffix}`] = await checkInTimes(page, "Read the newspaper");

  // Building a habit: the dialog as it opens, a recognised sentence, one with no rhythm, More options.
  await page.getByRole("button", { name: "Create a habit" }).first().click();
  const form = page.getByRole("dialog", { name: "Build a habit" });
  await form.waitFor();
  await sleep(500);
  await record(page, `05-create-default-${suffix}`, '[role="dialog"]');
  await form.getByLabel("What would you like to do consistently?").fill("Study for 6 hours every day");
  await sleep(600);
  await record(page, `06-create-recognised-${suffix}`, '[role="dialog"]');
  await form.locator("[data-modal-scroll]").evaluate((m) => m.scrollTo({ top: m.scrollHeight }));
  await sleep(300);
  await shot(page, `06b-create-recognised-scrolled-${suffix}`);
  await form.getByLabel("What would you like to do consistently?").fill("Exercise for 30 minutes");
  await sleep(600);
  await form.locator("[data-modal-scroll]").evaluate((m) => m.scrollTo({ top: 0 }));
  await record(page, `07-create-how-often-${suffix}`, '[role="dialog"]');
  await form.getByRole("button", { name: /^More options/ }).click();
  await sleep(400);
  await record(page, `08-create-more-options-${suffix}`, '[role="dialog"]');
  await page.keyboard.press("Escape");
  await form.waitFor({ state: "detached" });

  // One habit in full, a past day opened, and its edit dialog.
  await page.getByRole("button", { name: "Details for Revise every day" }).click();
  const detail = page.getByRole("dialog", { name: "Revise every day" });
  await detail.waitFor();
  await sleep(700);
  await record(page, `09-detail-${suffix}`, '[role="dialog"]');
  await detail.locator("button[aria-pressed]:not([disabled])").first().click();
  await sleep(400);
  await detail.getByRole("region").last().scrollIntoViewIfNeeded().catch(() => undefined);
  await record(page, `10-detail-past-day-${suffix}`, '[role="dialog"]');
  await detail.getByRole("button", { name: "Edit", exact: true }).click();
  const edit = page.getByRole("dialog", { name: /^Edit “Revise every day”/ });
  await edit.waitFor();
  await sleep(500);
  await record(page, `11-edit-${suffix}`, '[role="dialog"]');
  await page.keyboard.press("Escape");
  await sleep(500);
  await ctx.close();
}

async function account(browser, suffix, opts) {
  const who = await signUpApi("Meera Iyer", `rhythm-before-${suffix}-${RUN}@example.com`);
  const ctx = await newContext(browser, opts);
  const page = await ctx.newPage();
  await signInUi(page, who, { habits: "none" });
  await openHabits(page);
  await record(page, `01-empty-${suffix}`);

  const create = async (text, then) => {
    await page.getByRole("button", { name: /Create a habit|Create your own/ }).first().click();
    const d = page.getByRole("dialog", { name: "Build a habit" });
    await d.waitFor();
    await d.getByLabel("What would you like to do consistently?").fill(text);
    await sleep(300);
    if (then) await then(d);
    await d.getByRole("button", { name: "Create habit", exact: true }).click();
    await d.waitFor({ state: "detached" });
  };
  await create("Study for 6 hours every day");
  await create("Read the newspaper every morning");
  await create("Exercise for 30 minutes", async (d) => {
    await d.getByLabel("A few days each week").check();
    await d.getByLabel("Days each week", { exact: true }).selectOption("3");
  });
  await sleep(700);
  await record(page, `12-three-habits-${suffix}`);
  out.checkIn[`account-${suffix}`] = await checkInTimes(page, "Read the newspaper every morning", 4);
  await page.getByRole("button", { name: /^Mark Read the newspaper every morning/ }).click();
  await sleep(600);
  await record(page, `13-after-check-in-${suffix}`);
  await ctx.close();
}

async function main() {
  mkdirSync(join(root, "docs/rhythm/evidence/before"), { recursive: true });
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
    writeFileSync(join(root, "docs/rhythm/evidence/before/measurements.json"), JSON.stringify(out, null, 2));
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
