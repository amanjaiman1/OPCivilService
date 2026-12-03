#!/usr/bin/env node
/**
 * PROJECT FLOW — the "before" evidence.
 *
 * Captures Echo and Focus as they were before the redesign (commit
 * 524f37670015d4c8bbe336da6453f52d5f49a54f), in the interactive demo, at
 * 1440×900 and 390×844, into docs/flow/evidence/before. It drives the old
 * interface's own controls, so it only works against a build of that
 * commit; it is kept to show how the baseline in docs/flow/UX_AUDIT.md was
 * produced, and to count the presses each task took.
 *
 *     git worktree add /tmp/flow-before 524f376 && cd /tmp/flow-before && npm ci
 *     node scripts/flow/baseline.mjs --build
 */
import { chromium } from "playwright";
import { enterDemo, newContext, openWheelItem, serve, shooter, sleep, stopAll, waitFor } from "./lib.mjs";

const MANDATORY =
  "Today I studied two more hours of Polity, completed Fundamental Rights, revised Parliament, drank another litre of water, read thirty more pages of Spectrum and completed my weekly History objective.";

const shot = shooter("before");
const presses = {};
const count = (task) => {
  presses[task] = (presses[task] ?? 0) + 1;
};

async function echoDesktop(browser, suffix, viewport) {
  const ctx = await newContext(browser, { viewport, ...(viewport.width < 600 ? { isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : {}) });
  const page = await ctx.newPage();
  await enterDemo(page);
  const track = suffix === "desktop";

  await openWheelItem(page, "wheel-echo");
  await page.getByTestId("echo-first-use").waitFor();
  await shot(page, `echo-first-use-${suffix}`);

  if (track) count("echo-typed: press Type");
  await page.getByTestId("echo-choose-typed").click();
  await page.getByTestId("echo-transcript-text").waitFor();
  await shot(page, `echo-typed-empty-${suffix}`);

  await page.getByTestId("echo-transcript-text").fill(MANDATORY);
  if (track) count("echo-typed: press Read it");
  await page.getByTestId("echo-read").click();
  await page.getByTestId("echo-review").waitFor();
  await shot(page, `echo-review-health-asks-${suffix}`);

  if (track) count("echo-typed: allow health readings");
  await page.getByTestId("echo-allow-health").click();
  await waitFor("six ready", async () => (await page.getByTestId("echo-proposal").evaluateAll((els) => els.filter((e) => e.getAttribute("data-state") === "valid").length)) === 6);
  await shot(page, `echo-review-${suffix}`);

  if (track) count("echo-typed: press Save");
  await page.getByTestId("echo-save").click();
  await page.getByTestId("echo-outcome").waitFor();
  await shot(page, `echo-outcome-${suffix}`);

  await page.getByTestId("echo-start-over").click();
  await page.getByTestId("echo-transcript-text").fill("Revised Fedralism");
  await page.getByTestId("echo-read").click();
  await page.getByTestId("echo-options").waitFor();
  await shot(page, `echo-clarification-${suffix}`);
  await page.getByTestId("echo-clear").click();

  await page.getByTestId("echo-transcript-text").fill("Write in my diary: Today felt calm and focused.");
  await page.getByTestId("echo-read").click();
  await page.getByTestId("echo-permission-diary").waitFor();
  await shot(page, `echo-diary-permission-${suffix}`);
  await page.getByTestId("echo-clear").click();

  await page.getByTestId("echo-settings-button").click();
  await page.getByTestId("echo-settings").waitFor();
  await shot(page, `echo-settings-${suffix}`);
  await page.getByTestId("echo-settings").getByRole("button", { name: "Back" }).click();

  // Voice: what the old screen showed before a download.
  await page.getByRole("group", { name: "How to tell Echo" }).getByRole("button", { name: "Speak" }).click();
  await page.getByTestId("echo-model-offer").waitFor({ timeout: 20_000 });
  await shot(page, `echo-voice-offer-${suffix}`);
  await ctx.close();
}

async function focusFlow(browser, suffix, viewport) {
  const ctx = await newContext(browser, { viewport, ...(viewport.width < 600 ? { isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : {}) });
  const page = await ctx.newPage();
  await enterDemo(page);
  const track = suffix === "desktop";

  await openWheelItem(page, "wheel-focus");
  await page.getByTestId("focus-setup").waitFor();
  await shot(page, `focus-setup-${suffix}`);
  const start = page.getByTestId("focus-start");
  const box = await start.boundingBox();
  const inView = box && box.y + box.height <= viewport.height;
  if (track) presses["focus-quick-start: Start visible without scrolling at 1440×900"] = inView ? "yes" : "no";
  if (!track) presses["focus-quick-start: Start visible without scrolling at 390×844"] = inView ? "yes" : "no";

  await page.getByTestId("focus-mode-countdown").click();
  await page.getByRole("button", { name: "15 min", exact: true }).click();
  const select = page.getByTestId("focus-subject");
  if (!(await select.inputValue())) await select.selectOption({ index: 1 });
  await shot(page, `focus-setup-countdown-${suffix}`);
  await start.scrollIntoViewIfNeeded();
  if (track) count("focus-session: press Start focusing");
  await start.click();
  await page.getByTestId("focus-digits").waitFor();
  await page.evaluate(() => window.__e2eAdvance(4 * 60_000));
  await sleep(1300);
  await shot(page, `focus-running-${suffix}`);

  await page.getByTestId("focus-pause").click();
  await shot(page, `focus-paused-${suffix}`);
  await page.getByTestId("focus-resume").click();

  await page.getByTestId("focus-minimize").click();
  await page.getByTestId("focus-minimized").waitFor();
  await shot(page, `focus-minimized-${suffix}`);
  await page.getByTestId("focus-minimized").click();
  await page.getByTestId("focus-digits").waitFor();

  await page.evaluate(() => window.__e2eAdvance(12 * 60_000));
  await sleep(1500);
  if (!(await page.getByTestId("focus-summary").count()) && (await page.getByTestId("focus-finish").count())) {
    if (track) count("focus-session: press Finish");
    await page.getByTestId("focus-finish").click();
  }
  await page.getByTestId("focus-summary").waitFor({ timeout: 20_000 });
  await shot(page, `focus-summary-${suffix}`);
  if (track) count("focus-session: press Add to the journal");
  await page.getByTestId("focus-credit-confirm").click();
  await waitFor("credited", async () => (await page.getByTestId("focus-summary").getAttribute("data-credit")) === "applied");
  await shot(page, `focus-credited-${suffix}`);

  const ws = page.getByRole("dialog", { name: "Focus Mode" });
  await ws.getByRole("button", { name: "History", exact: true }).click();
  await page.getByTestId("focus-history").waitFor();
  await shot(page, `focus-history-${suffix}`);
  await ws.getByRole("button", { name: "Insights", exact: true }).click();
  await page.getByTestId("focus-insights").waitFor();
  await shot(page, `focus-insights-${suffix}`);
  await ws.getByRole("button", { name: "Settings", exact: true }).click();
  await page.getByTestId("focus-settings").waitFor();
  await shot(page, `focus-settings-${suffix}`);

  // A stopwatch left unseen: the interruption.
  await ws.getByRole("button", { name: "Session", exact: true }).click();
  if (await page.getByTestId("focus-another").count()) await page.getByTestId("focus-another").click();
  await page.getByTestId("focus-mode-stopwatch").click();
  await page.getByTestId("focus-start").scrollIntoViewIfNeeded();
  await page.getByTestId("focus-start").click();
  await page.getByTestId("focus-digits").waitFor();
  await page.evaluate(() => window.__e2eAdvance(2 * 60_000));
  await sleep(1300);
  await page.evaluate(() => window.__e2eAdvance(31 * 60_000));
  await page.getByTestId("focus-interrupted").waitFor({ timeout: 10_000 });
  await shot(page, `focus-interrupted-${suffix}`);
  await ctx.close();
}

async function main() {
  await serve();
  const browser = await chromium.launch();
  try {
    await echoDesktop(browser, "desktop", { width: 1440, height: 900 });
    await echoDesktop(browser, "phone", { width: 390, height: 844 });
    await focusFlow(browser, "desktop", { width: 1440, height: 900 });
    await focusFlow(browser, "phone", { width: 390, height: 844 });
    console.log(JSON.stringify(presses, null, 2));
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
