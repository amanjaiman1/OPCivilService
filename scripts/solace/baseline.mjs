#!/usr/bin/env node
/**
 * PROJECT SOLACE — the "before" evidence.
 *
 * The Personal Diary as it was before the redesign (main at 37556ea, the
 * same tree as a497fa3), in the interactive demo (its five sample entries)
 * and in a throwaway synthetic account against the mock Supabase (empty,
 * then with an attachment), at 1440×900 and 390×844. It drives the old
 * interface's own controls, so it only works against a build of that tree;
 * it's kept to show how docs/solace/UX_AUDIT.md's baseline was made.
 *
 *     node scripts/solace/baseline.mjs          # against the last build
 */
import { chromium } from "playwright";
import { enterDemo, newContext, serve, shooter, stopAll } from "../flow/lib.mjs";
import { APP, hideDemoGuide, openDiary, signInUi, signUpApi, sleep, textFile } from "./lib.mjs";

const shot = shooter("../../solace/evidence/before");
const RUN = Date.now().toString(36);

async function demo(browser, suffix, opts) {
  const ctx = await newContext(browser, opts);
  const page = await ctx.newPage();
  await enterDemo(page);
  await hideDemoGuide(page);
  await page.goto(`${APP}/diary`);
  await openDiary(page);
  await hideDemoGuide(page);
  await shot(page, `library-${suffix}`);
  // An entry: the old screen opens the editor straight away.
  await page.getByRole("button", { name: /^A good week|^The mock result|^Felt behind/ }).first().click();
  await sleep(600);
  await shot(page, `existing-entry-${suffix}`);
  // Pin it, then back to the list (the phone's Entries button).
  await page.getByRole("button", { name: "Pin to the top" }).click();
  await sleep(1600);
  await shot(page, `existing-entry-saved-${suffix}`);
  if (await page.getByRole("button", { name: "Back to entries" }).isVisible()) await page.getByRole("button", { name: "Back to entries" }).click();
  await sleep(400);
  await shot(page, `pinned-${suffix}`);
  // Search and a filter.
  await page.getByPlaceholder("Search your entries").fill("mock");
  await page.getByRole("button", { name: "Important", exact: true }).click().catch(() => undefined);
  await page.getByRole("button", { name: "Important", exact: true }).click().catch(() => undefined);
  await sleep(400);
  await shot(page, `search-${suffix}`);
  await page.getByPlaceholder("Search your entries").fill("");
  // The calendar.
  await page.getByRole("radio", { name: "Calendar" }).or(page.getByRole("button", { name: "Calendar", exact: true })).first().click();
  await sleep(400);
  await shot(page, `calendar-${suffix}`);
  await page.getByRole("radio", { name: "List" }).or(page.getByRole("button", { name: "List", exact: true })).first().click();
  // A new entry: typing, the autosave, saved.
  await page.getByRole("button", { name: "New entry" }).first().click();
  await sleep(500);
  await shot(page, `new-entry-${suffix}`);
  await page.getByPlaceholder("Write whatever is on your mind. Only you can read this.").fill("A quiet evening. The revision plan finally feels possible.");
  await sleep(250);
  await shot(page, `autosaving-${suffix}`);
  await sleep(1800);
  await shot(page, `saved-${suffix}`);
  // Focus mode, where it's offered (computers only).
  const focus = page.getByRole("button", { name: "Focus mode" });
  if (await focus.isVisible().catch(() => false)) {
    await focus.click();
    await sleep(500);
    await shot(page, `focus-mode-${suffix}`);
    await page.keyboard.press("Escape");
  }
  await ctx.close();
}

async function account(browser, suffix, opts) {
  const who = await signUpApi("Meera Iyer", `solace-before-${suffix}-${RUN}@example.com`);
  const ctx = await newContext(browser, opts);
  const page = await ctx.newPage();
  await signInUi(page, who, "/diary");
  await openDiary(page);
  await shot(page, `empty-${suffix}`);
  await page.getByRole("button", { name: "Write the first entry" }).click();
  await page.getByPlaceholder("Write whatever is on your mind. Only you can read this.").fill("First page. Nervous about the prelims, but writing it down helps.");
  await page.getByRole("button", { name: /^Attachments/ }).click();
  await page.getByTestId("attachment-input").setInputFiles([textFile("plan.txt", "Polity: chapters 4 to 6\n")]);
  await page.getByRole("button", { name: "Preview plan.txt" }).waitFor({ timeout: 20_000 });
  await sleep(1800);
  await shot(page, `attachments-${suffix}`);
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
