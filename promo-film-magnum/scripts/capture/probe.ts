/**
 * Rehearsal of the interactive takes at 1x (no filming): Daily Capture,
 * Focus, a revision recalled, a mistake revealed, a diary entry written.
 * Each step is screenshotted to .work/probe/ so the takes can be timed.
 *
 *     npx tsx promo-film-magnum/scripts/capture/probe.ts
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Page } from "playwright";
import { APP, FILM_ROOT, createDemoAccount, enableRuntime, launch, newContext, passSleepPromptIfShown, settle, startServers, stopServers } from "./session";

const OUT = join(FILM_ROOT, ".work", "probe");
mkdirSync(OUT, { recursive: true });
const log: string[] = [];
let n = 0;
async function snap(page: Page, name: string) {
  await page.screenshot({ path: join(OUT, `${String(++n).padStart(2, "0")}-${name}.png`) });
  const info = await page.evaluate(`(() => {
    const d = document.querySelector("[role='dialog']");
    const root = d || document.body;
    const vis = (e) => e.offsetParent !== null;
    const lab = (e) => (e.getAttribute("aria-label") || e.innerText || e.placeholder || e.name || "").trim().replace(/\\s+/g, " ").slice(0, 70);
    return {
      dialog: d ? d.getAttribute("aria-label") : null,
      buttons: [...root.querySelectorAll("button")].filter(vis).map(lab).filter(Boolean).slice(0, 50),
      fields: [...root.querySelectorAll("input, select, textarea, [role='checkbox'], [role='switch']")].filter(vis).map((e) => e.tagName + ":" + (e.type || e.getAttribute("role") || "") + ":" + lab(e)).slice(0, 40),
      toasts: [...document.querySelectorAll("[role='status'], [role='alert'], [data-sonner-toast], .toast")].map((e) => e.innerText.trim().replace(/\\s+/g, " ").slice(0, 200)).filter(Boolean),
    };
  })()`);
  log.push(`== ${name}\n${JSON.stringify(info, null, 1)}`);
  writeFileSync(join(OUT, "log.txt"), log.join("\n"));
}

async function go(page: Page, path: string) {
  await page.goto(`${APP}${path}`);
  await passSleepPromptIfShown(page);
  await settle(page, 1500);
}

async function main() {
  await startServers();
  await enableRuntime();
  const browser = await launch();
  const ctx = await newContext(browser, { width: 1600, height: 900, scale: 1, timezoneId: "Etc/GMT-2" });
  const page = await ctx.newPage();
  try {
    await createDemoAccount(page, "crimson-liquid-glass", "probe.one@example.com", { today: "empty" });
    // Daily Capture.
    await go(page, "/dashboard");
    await snap(page, "dash-morning");
    await page.getByTestId("quick-actions-plus").first().click();
    await page.waitForTimeout(900);
    await page.getByTestId("wheel-log-entry").click();
    await page.waitForTimeout(1800);
    await snap(page, "capture-open");
    const dlg = page.getByRole("dialog", { name: "Daily Capture", exact: true });
    await dlg.getByLabel("Subject 1", { exact: true }).selectOption({ label: "Economy" });
    await page.waitForTimeout(300);
    const hours = dlg.getByLabel("Hours for subject 1");
    await hours.click();
    await hours.press("Control+A");
    await page.keyboard.type("2.5");
    await page.waitForTimeout(300);
    await snap(page, "capture-hours");
    const search = dlg.getByLabel("Search or enter a topic");
    await search.click();
    await page.keyboard.type("Industry", { delay: 30 });
    await page.waitForTimeout(700);
    await snap(page, "capture-search");
    await dlg.getByText("Industry & Infra", { exact: true }).first().click();
    await page.waitForTimeout(700);
    await snap(page, "capture-topic");
    await dlg.getByRole("button", { name: /Save All Changes/ }).click();
    for (const ms of [400, 900, 1600, 3000]) {
      await page.waitForTimeout(ms === 400 ? 400 : ms - 400);
      await snap(page, `capture-saved-${ms}`);
    }
    await page.keyboard.press("Escape");
    await page.waitForTimeout(800);
    // Focus.
    await go(page, "/dashboard");
    await page.getByTestId("quick-actions-plus").first().click();
    await page.waitForTimeout(900);
    await page.getByTestId("wheel-focus").click();
    await page.waitForTimeout(1800);
    await page.getByRole("button", { name: /^Start focusing/ }).click();
    await page.waitForTimeout(2500);
    await snap(page, "focus-running");
    await page.keyboard.press("Escape");
    await page.waitForTimeout(600);
    // Revision: the first Recalled.
    await go(page, "/revision");
    await page.getByRole("button", { name: "Recalled" }).first().scrollIntoViewIfNeeded();
    await snap(page, "revision-before");
    await page.getByRole("button", { name: "Recalled" }).first().click();
    await page.waitForTimeout(1200);
    await snap(page, "revision-after");
    // Mistakes: reveal the answer.
    await go(page, "/mistakes");
    await page.getByRole("button", { name: "Reveal answer" }).first().click();
    await page.waitForTimeout(1000);
    await snap(page, "mistake-revealed");
    // Diary: a new entry.
    await go(page, "/diary");
    await page.getByRole("button", { name: /Write a new entry/ }).first().click();
    await page.waitForTimeout(1500);
    await page.getByPlaceholder("Give this moment a title...").fill("Tired, but proud");
    await page.getByPlaceholder("Whatever is on your mind, this space is yours.").click();
    await page.keyboard.type("Long day. One more page than yesterday, and I slept on time. That counts.", { delay: 10 });
    await page.waitForTimeout(2500);
    await snap(page, "diary-written");
  } catch (e) {
    console.error("probe failed:", (e as Error).message.split("\n")[0]);
    await snap(page, "failure").catch(() => {});
  } finally {
    await browser.close();
    stopServers();
  }
}

main().catch((e) => {
  console.error(e);
  stopServers();
  process.exit(1);
});
