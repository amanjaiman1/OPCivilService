// Visual verification for the interactive walkthroughs. Boots a browser in the
// public demo (no account, no writes), opens walkthroughs and captures frames.
// Run against a dev server on $BASE (default http://localhost:3100).
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";

const BASE = process.env.BASE || "http://localhost:3100";
const OUT = "docs/walkthroughs/evidence";
mkdirSync(OUT, { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function newPage(browser, { width, height, dark, reduce }) {
  const context = await browser.newContext({
    viewport: { width, height },
    // 1x, like the rest of docs/**/evidence: legible, and a fraction of the size.
    deviceScaleFactor: 1,
    reducedMotion: reduce ? "reduce" : "no-preference",
  });
  await context.addInitScript(() => {
    try {
      sessionStorage.setItem("doordie-demo", "1");
      localStorage.setItem("doordie:walkthrough:auto", "off");
    } catch {}
  });
  const page = await context.newPage();
  return { context, page, dark };
}

async function clearOverlays(page) {
  // Close any Modal/scrim standing over the page (demo intro, sleep prompt…).
  for (let i = 0; i < 4; i++) {
    const skip = page.getByRole("button", { name: /Skip for today|Got it|Maybe later|No thanks|Close|Hide the guide/ }).first();
    if (await skip.isVisible().catch(() => false)) {
      await skip.click().catch(() => {});
      await sleep(300);
      continue;
    }
    const scrim = page.locator(".fixed.inset-0.z-50 .bg-scrim\\/45").first();
    if (await scrim.isVisible().catch(() => false)) {
      await page.keyboard.press("Escape").catch(() => {});
      await sleep(300);
      continue;
    }
    break;
  }
}

async function boot(page) {
  await page.goto(`${BASE}/dashboard`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector(".app-root", { timeout: 30000 });
  await sleep(800);
  await clearOverlays(page);
  await sleep(400);
}

// The demo pins its own theme and every full navigation reloads it, so Dark is
// set on the page after the walkthrough opens (nothing reloads after that, and
// the theme sync only reapplies on a change, so it stays). Dark is a valid
// surface (`data-surface="black"`); the walkthrough's CSS keys off it.
async function forceDark(page) {
  await page.evaluate(() => {
    document.documentElement.setAttribute("data-surface", "black");
    document.documentElement.setAttribute("data-theme-mode", "dark");
  });
  await sleep(300);
}

async function openOnPage(page, path, { capture, dark } = {}) {
  await page.goto(`${BASE}${path}`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector(".app-root");
  await sleep(capture ? 1800 : 1000);
  await clearOverlays(page);
  const overlays = await page.locator(".fixed.inset-0.z-50").count();
  if (overlays) {
    const heads = await page.locator('.fixed.inset-0.z-50 h2').allInnerTexts().catch(() => []);
    console.log("PRE-CLICK overlay on", path, "count", overlays, "heads", JSON.stringify(heads));
    await page.screenshot({ path: `${OUT}/preclick-${path.replace(/\W+/g, "-")}.png` });
  }
  const btn = page.locator("[data-walkthrough-button]").first();
  await btn.waitFor({ state: "visible", timeout: 15000 });
  await btn.click({ timeout: 8000 }).catch(async () => {
    await clearOverlays(page);
    await btn.click({ force: true });
  });
  await page.locator(".walk-root").first().waitFor({ timeout: 15000 });
  if (dark) await forceDark(page);
  await sleep(900);
}

async function shoot(page, name) {
  await page.screenshot({ path: `${OUT}/${name}.png` });
  console.log("shot", name);
}

async function stepThrough(page, prefix, steps) {
  for (let i = 0; i < steps; i++) {
    await sleep(4200);
    // A reveal's connections arrive one by one; let them all land first.
    if (await page.locator(".walk-root ul.space-y-2\\.5 > li").count()) await sleep(2200);
    await shoot(page, `${prefix}-${i + 1}`);
    const next = page.getByRole("button", { name: /^Next$/ });
    const done = page.getByRole("button", { name: /^Done$/ });
    if (await next.isVisible().catch(() => false)) await next.click().catch(() => {});
    else if (await done.isVisible().catch(() => false)) { await done.click().catch(() => {}); break; }
    else break;
  }
}

const safe = async (name, fn) => {
  if (process.env.ONLY && process.env.ONLY !== name) return;
  try {
    await fn();
  } catch (e) {
    console.error("BLOCK FAILED", name, e.message);
  }
};

const run = async () => {
  const browser = await chromium.launch();
  try {
    // 1. Goals, desktop, Lavender — full arc.
    await safe("goals", async () => {
      const { context, page } = await newPage(browser, { width: 1440, height: 900 });
      await boot(page);
      await openOnPage(page, "/goals");
      await stepThrough(page, "goals-desktop", 6);
      await context.close();
    });
    // 2. Daily Capture, desktop — the flagship, via the deep link that opens it.
    await safe("capture", async () => {
      const { context, page } = await newPage(browser, { width: 1440, height: 900 });
      await boot(page);
      await page.goto(`${BASE}/journal?new=1`, { waitUntil: "domcontentloaded" });
      await page.waitForSelector(".app-root");
      const dlg = page.getByRole("dialog", { name: "Daily Capture" });
      await dlg.waitFor({ timeout: 15000 });
      await sleep(1200);
      // The Tour control inside the Daily Capture dialog, not the top bar's.
      const btn = dlg.locator("[data-walkthrough-button]").first();
      await btn.waitFor({ state: "visible", timeout: 15000 });
      await btn.click();
      await page.locator(".walk-root").first().waitFor({ timeout: 15000 });
      await sleep(900);
      await stepThrough(page, "capture-desktop", 10);
      await context.close();
    });
    // 3. Revision, mobile, Lavender.
    await safe("revision", async () => {
      const { context, page } = await newPage(browser, { width: 390, height: 844 });
      await boot(page);
      await openOnPage(page, "/revision");
      await stepThrough(page, "revision-mobile", 4);
      await context.close();
    });
    // 4. Subjects, desktop, Dark.
    await safe("subjects", async () => {
      const { context, page } = await newPage(browser, { width: 1440, height: 900, dark: true });
      await boot(page);
      await openOnPage(page, "/subjects", { dark: true });
      await stepThrough(page, "subjects-dark", 4);
      await context.close();
    });
    // 5. Life, desktop, reduced motion (static instructional state).
    await safe("life-reduced", async () => {
      const { context, page } = await newPage(browser, { width: 1280, height: 800, reduce: true });
      await boot(page);
      await openOnPage(page, "/wellbeing");
      await sleep(1200);
      await shoot(page, "life-reduced-1");
      const next = page.getByRole("button", { name: /^Next$/ });
      if (await next.isVisible().catch(() => false)) { await next.click(); await sleep(1200); await shoot(page, "life-reduced-2"); }
      await context.close();
    });
  } finally {
    await browser.close();
  }
};

run().then(() => console.log("done")).catch((e) => { console.error(e); process.exit(1); });
