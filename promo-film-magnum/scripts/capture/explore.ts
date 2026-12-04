/**
 * Planning pass before filming: the real app on the mock, one demonstration
 * account, each page and dialog the film uses, screenshotted at 1x with the
 * names of its controls, so the takes use the app's real labels.
 *
 *     npx tsx promo-film-magnum/scripts/capture/explore.ts [--only=echo,focus]
 *
 * Writes promo-film-magnum/.work/explore/<step>.png and controls.json.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Page } from "playwright";
import { APP, FILM_ROOT, createDemoAccount, dismissOffers, enableRuntime, launch, newContext, passSleepPromptIfShown, setTheme, settle, startServers, stopServers } from "./session";

const OUT = join(FILM_ROOT, ".work", "explore");
mkdirSync(OUT, { recursive: true });
const only = (process.argv.find((a) => a.startsWith("--only=")) ?? "").slice(7).split(",").filter(Boolean);
const want = (k: string) => !only.length || only.includes(k);
const controls: Record<string, unknown> = {};
export const SENTENCE = "Today I studied Polity for three hours, revised Fundamental Rights, walked two kilometres and slept for seven hours.";

async function snap(page: Page, name: string) {
  await page.screenshot({ path: join(OUT, `${name}.png`) });
  // A string, not a function: tsx would wrap a function's helpers in __name().
  controls[name] = await page.evaluate(`(() => {
    const root = document.querySelector("[role='dialog']") || document.body;
    const pick = (sel) => [...root.querySelectorAll(sel)]
      .filter((e) => e.offsetParent !== null)
      .map((e) => (e.getAttribute("aria-label") || e.innerText || e.placeholder || "").trim().replace(/\\s+/g, " ").slice(0, 80))
      .filter(Boolean);
    const d = document.querySelector("[role='dialog']");
    return {
      dialog: d ? d.getAttribute("aria-label") : null,
      buttons: pick("button").slice(0, 60),
      inputs: pick("input, textarea, select").slice(0, 40),
      tabs: pick("[role='tab']"),
      headings: pick("h1, h2, h3").slice(0, 30),
    };
  })()`);
  writeFileSync(join(OUT, "controls.json"), JSON.stringify(controls, null, 1));
  console.log("snap", name);
}

async function go(page: Page, path: string) {
  await page.goto(`${APP}${path}`);
  await passSleepPromptIfShown(page);
  await settle(page, 1800);
  await dismissOffers(page);
}

async function openWheel(page: Page) {
  await page.getByTestId("quick-actions-plus").first().click();
  await page.waitForTimeout(1200);
}

async function main() {
  await startServers();
  await enableRuntime();
  const browser = await launch();
  const ctx = await newContext(browser, { width: 1600, height: 900, scale: 1, timezoneId: "Etc/GMT-10" });
  const page = await ctx.newPage();
  try {
    await createDemoAccount(page, "crimson-liquid-glass", "explore.one@example.com", { today: "captured" });
    await go(page, "/dashboard");
    await go(page, "/dashboard");
    await snap(page, "01-dashboard");
    if (want("wheel")) {
      await openWheel(page);
      await snap(page, "02-wheel");
      await page.keyboard.press("Escape");
    }
    if (want("capture")) {
      await go(page, "/dashboard");
      await openWheel(page);
      await page.getByTestId("wheel-log-entry").click();
      await page.waitForTimeout(2000);
      await snap(page, "03-capture");
      await page.keyboard.press("Escape");
      await page.waitForTimeout(800);
    }
    if (want("echo")) {
      await go(page, "/dashboard");
      await openWheel(page);
      await page.getByTestId("wheel-echo").click();
      await page.waitForTimeout(2500);
      await snap(page, "04-echo-tell");
      await page.getByRole("button", { name: /Start typing|I'd rather type/ }).first().click();
      await page.waitForTimeout(800);
      await snap(page, "05-echo-typing");
      await page.keyboard.type(SENTENCE, { delay: 5 });
      await page.waitForTimeout(500);
      await snap(page, "06-echo-typed");
      await page.getByRole("button", { name: /Review changes|Read it/ }).first().click();
      await page.waitForTimeout(3500);
      await snap(page, "07-echo-review");
      const allow = page.getByRole("button", { name: /Allow health readings/ });
      if (await allow.count()) {
        await allow.first().click();
        await page.waitForTimeout(1500);
        await snap(page, "08-echo-review-allowed");
      }
      const confirm = page.getByRole("button", { name: /Confirm and save/ });
      if (await confirm.count()) {
        await confirm.first().click();
        await page.waitForTimeout(6000);
        await snap(page, "09-echo-done");
      }
      await page.keyboard.press("Escape");
      await page.waitForTimeout(800);
    }
    if (want("focus")) {
      await go(page, "/dashboard");
      await openWheel(page);
      await page.getByTestId("wheel-focus").click();
      await page.waitForTimeout(2500);
      await snap(page, "10-focus");
      await page.keyboard.press("Escape");
    }
    if (want("pages")) {
      for (const [i, p] of ["/roadmap", "/goals", "/subjects", "/revision", "/current-affairs", "/mocks", "/mistakes", "/coach", "/habits", "/wellbeing", "/wellbeing/sleep", "/diary", "/journal", "/performance-review", "/knowledge-graph", "/heatmap"].entries()) {
        await go(page, p);
        await snap(page, `p${String(i).padStart(2, "0")}-${p.slice(1).replace(/\//g, "-")}`);
      }
    }
    if (want("diary")) {
      await go(page, "/diary");
      const write = page.getByRole("button", { name: /^Write/ }).or(page.getByRole("link", { name: /^Write/ }));
      if (await write.count()) {
        await write.first().click();
        await page.waitForTimeout(2000);
        await snap(page, "20-diary-write");
      }
    }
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
