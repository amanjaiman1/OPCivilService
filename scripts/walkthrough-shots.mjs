// Visual verification for the interactive walkthroughs. Boots a browser in the
// public demo (no account, no writes), opens walkthroughs and captures frames.
// Run against a dev server on $BASE (default http://localhost:3100).
import { chromium } from "playwright";
import { mkdirSync, writeFileSync } from "node:fs";

const BASE = process.env.BASE || "http://localhost:3100";
const OUT = "docs/walkthroughs/evidence";
mkdirSync(OUT, { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function newPage(browser, { width, height, dark, reduce, scale = 1 }) {
  const context = await browser.newContext({
    viewport: { width, height },
    // 1x, like the rest of docs/**/evidence: legible, and a fraction of the size.
    // Close-ups of a single control use more, since they're tiny.
    deviceScaleFactor: scale,
    reducedMotion: reduce ? "reduce" : "no-preference",
  });
  await context.addInitScript(() => {
    try {
      sessionStorage.setItem("doordie-demo", "1");
      localStorage.setItem("doordie:walkthrough:auto", "off");
    } catch {}
    // The dev server's Next.js badge isn't part of the app; keep it out of frames.
    document.addEventListener("DOMContentLoaded", () => {
      const style = document.createElement("style");
      style.textContent = "nextjs-portal { display: none !important; }";
      document.head.appendChild(style);
    });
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

async function onPageWithButton(page, path) {
  await page.goto(`${BASE}${path}`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector(".app-root");
  await sleep(1500);
  await clearOverlays(page);
  await page.locator("header [data-walkthrough-button]").first().waitFor({ state: "visible", timeout: 15000 });
}

// Holds the How to fill mark's loop at `ms` into its cycle (Web Animations API), so a
// frame shows an exact moment rather than wherever the clock happened to be.
// It targets the mark inside `scope` as it is now, then checks that all three
// strokes are held there, retrying if the button re-rendered in between.
async function htfAt(page, scope, ms) {
  const marks = `${scope} .htf-glyph .htf-fill`;
  for (let attempt = 0; attempt < 10; attempt++) {
    await page.evaluate(({ marks, t }) => {
      for (const el of document.querySelectorAll(marks))
        for (const a of el.getAnimations()) {
          a.pause();
          a.currentTime = t;
        }
    }, { marks, t: ms });
    await sleep(150);
    const held = await page.evaluate(({ marks, t }) => {
      const all = [...document.querySelectorAll(marks)].flatMap((el) => el.getAnimations());
      return all.length === 3 && all.every((a) => a.playState === "paused" && Math.abs(Number(a.currentTime) - t) < 1);
    }, { marks, t: ms });
    if (held) return;
    await sleep(300);
  }
  throw new Error(`could not hold the How to fill mark at ${ms}ms in ${scope}`);
}

async function closeUp(page, locator, name) {
  const box = await locator.boundingBox();
  if (!box) throw new Error(`no box for ${name}`);
  const pad = 10;
  await page.screenshot({
    path: `${OUT}/${name}.png`,
    clip: { x: Math.max(0, box.x - pad), y: Math.max(0, box.y - pad), width: box.width + pad * 2, height: box.height + pad * 2 },
  });
  console.log("shot", name);
}

// Every step moves on by itself at the player's own speed, so the walkthrough
// plays untouched and each step is shot at its last moment: the form filled in,
// the reveal with every connection arrived. The closing step closes the
// walkthrough by itself, so it's shot once it has risen in, and then the
// close is waited for. Frames are named by step: `${prefix}-${step}`.
async function playThrough(page, prefix) {
  // The step on screen, from the player's own announcement ("Step 2 of 4: …";
  // nothing is announced on opening, which is step 1), or null once closed.
  const where = () =>
    page.evaluate(() => {
      const root = document.querySelector(".walk-root");
      if (!root) return null;
      const said = root.querySelector("p.sr-only[aria-live]")?.textContent ?? "";
      const m = /^Step (\d+) of (\d+)/.exec(said);
      return m ? { step: Number(m[1]), of: Number(m[2]) } : { step: 1, of: 0 };
    });
  const started = Date.now();
  let at = await where();
  let frame = null;
  while (at) {
    if (at.of && at.step === at.of) {
      // Past the confetti (about 2.2s), with the countdown running.
      await sleep(3000);
      await shoot(page, `${prefix}-${at.step}`);
      await page.locator(".walk-root").first().waitFor({ state: "detached", timeout: 120000 });
      console.log(`${prefix}: played all ${at.of} steps and closed by itself after ${((Date.now() - started) / 1000).toFixed(1)}s`);
      return;
    }
    const before = await where();
    const shot = await page.screenshot();
    const after = await where();
    if (after?.step !== at.step) {
      // It moved on: keep the last frame taken wholly on the step before.
      if (frame) {
        writeFileSync(`${OUT}/${prefix}-${at.step}.png`, frame);
        console.log("shot", `${prefix}-${at.step}`);
      }
      frame = null;
      at = after;
      continue;
    }
    if (before?.step === at.step) frame = shot;
    await sleep(200);
  }
  throw new Error(`${prefix}: the walkthrough closed before its closing step`);
}

// ONLY=goals,capture runs just those blocks.
const safe = async (name, fn) => {
  if (process.env.ONLY && !process.env.ONLY.split(",").includes(name)) return;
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
      await playThrough(page, "goals-desktop");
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
      // The How to fill control inside the Daily Capture dialog, not the page's.
      const btn = dlg.locator("[data-walkthrough-button]").first();
      await btn.waitFor({ state: "visible", timeout: 15000 });
      await btn.click();
      await page.locator(".walk-root").first().waitFor({ timeout: 15000 });
      await sleep(900);
      await playThrough(page, "capture-desktop");
      await context.close();
    });
    // 3. Revision, mobile, Lavender.
    await safe("revision", async () => {
      const { context, page } = await newPage(browser, { width: 390, height: 844 });
      await boot(page);
      await openOnPage(page, "/revision");
      await playThrough(page, "revision-mobile");
      await context.close();
    });
    // 4. Subjects, desktop, Dark.
    await safe("subjects", async () => {
      const { context, page } = await newPage(browser, { width: 1440, height: 900, dark: true });
      await boot(page);
      await openOnPage(page, "/subjects", { dark: true });
      await playThrough(page, "subjects-dark");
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
    // 6. The How to fill button (beside the page title), close up: its form at four moments
    //    of the loop (empty, the first line, the second, the tick), at rest
    //    under reduced motion, in Dark, on a phone, and in Daily Capture.
    //    The loop is held at each moment, so the frames are exact.
    await safe("htf", async () => {
      const TOP = "header [data-walkthrough-button]";
      const desk = await newPage(browser, { width: 1440, height: 900, scale: 3 });
      await boot(desk.page);
      await onPageWithButton(desk.page, "/goals");
      for (const [i, ms] of [[1, 0], [2, 600], [3, 1350], [4, 2500]]) {
        await htfAt(desk.page, TOP, ms);
        await closeUp(desk.page, desk.page.locator(TOP).first(), `htf-desktop-${i}`);
      }
      await forceDark(desk.page);
      await htfAt(desk.page, TOP, 2500);
      await closeUp(desk.page, desk.page.locator(TOP).first(), "htf-dark");
      await desk.context.close();

      const form = await newPage(browser, { width: 1440, height: 900, scale: 3 });
      await boot(form.page);
      await form.page.goto(`${BASE}/journal?new=1`, { waitUntil: "domcontentloaded" });
      const dlg = form.page.getByRole("dialog", { name: "Daily Capture" });
      await dlg.waitFor({ timeout: 15000 });
      await sleep(1200);
      await htfAt(form.page, '[role="dialog"] [data-walkthrough-button]', 2500);
      await closeUp(form.page, dlg.locator("[data-walkthrough-button]").first(), "htf-capture");
      await form.context.close();

      const still = await newPage(browser, { width: 1440, height: 900, scale: 3, reduce: true });
      await boot(still.page);
      await onPageWithButton(still.page, "/goals");
      await closeUp(still.page, still.page.locator(TOP).first(), "htf-reduced");
      await still.context.close();

      const phone = await newPage(browser, { width: 390, height: 844, scale: 3 });
      await boot(phone.page);
      await onPageWithButton(phone.page, "/goals");
      await htfAt(phone.page, TOP, 2500);
      await closeUp(phone.page, phone.page.locator(TOP).first(), "htf-phone");
      await phone.context.close();
    });
  } finally {
    await browser.close();
  }
};

run().then(() => console.log("done")).catch((e) => { console.error(e); process.exit(1); });
