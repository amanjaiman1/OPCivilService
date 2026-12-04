#!/usr/bin/env node
/**
 * PROJECT DISCOVER — Phase 02's evidence.
 *
 * The Discover workspace in a local build, served against the mock Supabase
 * (nothing leaves this machine), on the interactive demo's sample account and
 * on a throwaway synthetic account. Saves into docs/discover/evidence/phase02:
 *
 *   source/*.png        How to fill and its walkthrough on a 390 px phone, from
 *                       the real app: the "walkthrough on a phone" sample shows
 *                       them (scripts/discover/evidence-assets.mjs makes the WebP)
 *   desktop/*.jpg       every view and every sample at 1440×900
 *   phone/*.jpg         the same at 390×844
 *   themes/*.jpg        the welcome, the gallery and a chapter in all four themes
 *   widths/*.jpg        the overview and a chapter from 320 to 1920 px, and short screens
 *   motion/*.jpg        the welcome's scenes as they play, and with reduced motion
 *   checks.json         fit (nothing scrolls sideways) at every width
 *
 *     node scripts/discover/evidence.mjs                       # against the last build
 *     node scripts/discover/evidence.mjs --only=phone-sources  # one part
 */
import { chromium } from "playwright";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { APP, enterDemo, newContext, pickTheme, root, serve, shooter, sleep, stopAll, waitFor } from "../flow/lib.mjs";
import { hideDemoGuide, signInUi, signUpApi } from "../solace/lib.mjs";

const ONLY = process.argv.find((a) => a.startsWith("--only="))?.slice(7).split(",") ?? null;
const wants = (p) => !ONLY || ONLY.includes(p);
// --out=phase04 writes into docs/discover/evidence/phase04 instead (the phone sources always go to phase02: the app's WebP is made from them).
const PHASE = (process.argv.find((a) => a.startsWith("--out="))?.slice(6) ?? "phase02").replace(/[^a-z0-9-]/gi, "");
const OUT = join(root, `docs/discover/evidence/${PHASE}`);
const shots = {
  desktop: shooter(`../../discover/evidence/${PHASE}/desktop`),
  phone: shooter(`../../discover/evidence/${PHASE}/phone`),
  themes: shooter(`../../discover/evidence/${PHASE}/themes`),
  widths: shooter(`../../discover/evidence/${PHASE}/widths`),
  motion: shooter(`../../discover/evidence/${PHASE}/motion`),
};
const RELEASE = "the-next-chapter";
const DESKTOP = { viewport: { width: 1440, height: 900 } };
const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 };
const THEMES = ["Lavender", "Light", "Dark", "Crimson Liquid Glass"];
const WIDTHS = [320, 360, 390, 430, 768, 1024, 1440, 1920];
const SHORT = [
  { name: "landscape-phone-740x360", width: 740, height: 360 },
  { name: "short-laptop-1280x600", width: 1280, height: 600 },
];
const heightOf = (w) => (w < 600 ? 844 : w < 1200 ? 1024 : w < 1600 ? 900 : 1080);
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-");
const checks = { generated: new Date().toISOString(), fit: [], errors: [] };

function watch(page, label) {
  page.on("pageerror", (e) => checks.errors.push(`${label}: ${e.message}`));
}

/** Nothing scrolls sideways: the page, the app's stage, or anything inside Discover. */
async function fit(page, label) {
  const f = await page.evaluate(() => {
    const stage = document.querySelector("main.app-stage");
    const root = document.querySelector("[data-testid=discover]");
    const sideways = [...(root?.querySelectorAll("*") ?? [])]
      .filter((el) => {
        const s = getComputedStyle(el);
        return el.clientWidth > 1 && el.scrollWidth > el.clientWidth + 1 && s.overflowX !== "visible" && s.overflowX !== "hidden" && s.overflowX !== "clip" && !el.matches("textarea, input");
      })
      .map((el) => `${el.tagName.toLowerCase()}.${String(el.className).split(" ")[0]}`);
    return { doc: document.documentElement.scrollWidth, vw: window.innerWidth, stage: stage ? stage.scrollWidth - stage.clientWidth : 0, sideways };
  });
  const ok = f.doc <= f.vw + 1 && f.stage <= 1 && !f.sideways.length;
  checks.fit.push(ok ? { label, ok } : { label, ok, ...f });
  return ok;
}

async function go(page, path = "") {
  await page.goto(`${APP}/discover${path}`);
  await page.getByTestId("discover").waitFor({ timeout: 30_000 });
  const skip = page.getByTestId("discover-skip-intro");
  // Through the DOM: on a small screen the demo's bar and guide can stand over the welcome.
  if (await skip.count()) await skip.evaluate((el) => el.click()).catch(() => undefined);
  await hideDemoGuide(page);
  await sleep(500);
}

const chapter = (id) => `/${RELEASE}/${id}`;
const scrollTo = async (page, selector) => {
  await page.locator(selector).first().evaluate((el) => el.scrollIntoView({ block: "start" }));
  await sleep(400);
};

/** Each sample's own content, once its code has loaded and its session has started. */
const SAMPLE_ROOT = {
  "echo-instruction-to-proposal": "discover-echo",
  "focus-session-preview": "discover-focus",
  "intent-goal": "discover-intent-goal",
  "intent-habit": "discover-intent-habit",
  "solace-diary-writing": "discover-diary-library",
  "personal-note-navigation": "discover-dock",
  "dock-interaction": "discover-dock",
  "appearance-preview": "discover-appearance",
  "fluid-loaders": "discover-fluid",
  "daily-capture-connected": "discover-connected",
  "responsive-walkthrough": "discover-phone-evidence",
};

async function startSample(page, id) {
  const card = page.locator(`[data-sample="${id}"]`);
  await card.evaluate((el) => el.scrollIntoView({ block: "start" }));
  await page.getByTestId(`discover-demo-start-${id}`).click();
  await waitFor(`${id} to open`, async () => (await card.getAttribute("data-open")) === "true");
  await card.getByTestId(SAMPLE_ROOT[id]).first().waitFor({ timeout: 15_000 });
  await sleep(500);
  return card;
}

async function endSample(page, id) {
  const end = page.getByTestId(`discover-demo-end-${id}`);
  if (await end.count()) await end.click();
  await sleep(200);
}

/* ── the phone sources for "A walkthrough on a phone" ────────── */

async function phoneSources(browser) {
  const ctx = await newContext(browser, PHONE);
  const page = await ctx.newPage();
  watch(page, "phone-sources");
  await enterDemo(page);
  await page.goto(`${APP}/habits`);
  await page.waitForSelector(".app-root");
  await hideDemoGuide(page);
  // Beside the page title (in its header before #112 regenerated My Habits, in its own head since).
  const btn = page.locator("main [data-walkthrough-button]").first();
  await btn.waitFor({ state: "visible", timeout: 15_000 });
  await sleep(900);
  const dir = join(root, "docs/discover/evidence/phase02/source");
  mkdirSync(dir, { recursive: true });
  await page.screenshot({ path: join(dir, "how-to-fill-phone.png") });
  await btn.click();
  await page.locator(".walk-root").first().waitFor({ timeout: 15_000 });
  // A scene with the form and its caption both on screen.
  await sleep(4200);
  await page.screenshot({ path: join(dir, "walkthrough-phone.png") });
  await ctx.close();
}

/* ── every view and every sample ─────────────────────────────── */

async function states(browser, device) {
  const shot = shots[device];
  const ctx = await newContext(browser, device === "phone" ? PHONE : DESKTOP);
  const page = await ctx.newPage();
  watch(page, `states-${device}`);
  await enterDemo(page);

  await go(page);
  await shot(page, "01-overview-welcome");
  await scrollTo(page, "#gallery");
  await shot(page, "02-overview-gallery");
  await scrollTo(page, "[data-testid=discover-chapters]");
  await shot(page, "03-overview-chapters");

  await go(page, chapter("intelligent-preparation"));
  await shot(page, "10-chapter-01-top");
  await scrollTo(page, "[data-evidence]");
  await shot(page, "11-chapter-01-before-after");
  await scrollTo(page, "#why-it-matters");
  await shot(page, "12-chapter-01-why");
  await scrollTo(page, "#experience-it");
  await shot(page, "13-chapter-01-experience");

  // Echo's sample: Tell with the sentence typed in, Review, Done.
  await startSample(page, "echo-instruction-to-proposal");
  const ws = page.getByTestId("echo-workspace");
  await ws.waitFor({ timeout: 20_000 });
  await sleep(800);
  await shot(page, "14-echo-sample-tell");
  await page.getByTestId("echo-read").click();
  for (let i = 0; i < 8 && !(await page.getByTestId("echo-review").count()); i++) {
    if (await page.locator('[data-testid^="echo-allow-"]').count()) await page.locator('[data-testid^="echo-allow-"]').first().click();
    else if (await page.getByTestId("echo-skip-question").count()) await page.getByTestId("echo-skip-question").click();
    await sleep(400);
  }
  await page.getByTestId("echo-review").waitFor({ timeout: 15_000 });
  await sleep(600);
  await shot(page, "15-echo-sample-review");
  await page.getByTestId("echo-save").click();
  await page.getByTestId("echo-outcome").waitFor();
  await sleep(900);
  await shot(page, "16-echo-sample-done");
  await page.getByTestId("echo-done").click();
  await endSample(page, "echo-instruction-to-proposal");

  // Focus's sample, running, minimised, and its summary.
  const focus = await startSample(page, "focus-session-preview");
  await page.getByTestId("discover-focus-start").click();
  await sleep(2600);
  await focus.evaluate((el) => el.scrollIntoView({ block: "start" }));
  await shot(page, "17-focus-sample-running");
  await page.getByTestId("discover-focus-minimise").click();
  await shot(page, "18-focus-sample-minimised");
  await page.getByRole("button", { name: "Open the sample session again" }).click();
  await page.getByTestId("discover-focus-finish").click();
  await page.getByTestId("discover-focus-summary").waitFor();
  await page.getByTestId("discover-focus-credit").click();
  await focus.evaluate((el) => el.scrollIntoView({ block: "start" }));
  await shot(page, "19-focus-sample-summary");
  await endSample(page, "focus-session-preview");

  const goal = await startSample(page, "intent-goal");
  await page.getByTestId("discover-intent-example-0").click();
  await sleep(500);
  await goal.evaluate((el) => el.scrollIntoView({ block: "start" }));
  await shot(page, "20-intent-goal-sample");
  await endSample(page, "intent-goal");
  const habit = await startSample(page, "intent-habit");
  await page.getByTestId("discover-intent-example-2").click();
  await sleep(500);
  await habit.evaluate((el) => el.scrollIntoView({ block: "start" }));
  await shot(page, "21-intent-habit-sample");
  await endSample(page, "intent-habit");
  await scrollTo(page, "#use-it");
  await shot(page, "22-chapter-01-use-it");

  await go(page, chapter("a-more-personal-space"));
  await shot(page, "30-chapter-02-top");
  await scrollTo(page, "[data-evidence]");
  await shot(page, "31-chapter-02-before-after");
  const diary = await startSample(page, "solace-diary-writing");
  await diary.evaluate((el) => el.scrollIntoView({ block: "start" }));
  await shot(page, "32-diary-sample-library");
  await page.getByTestId("discover-diary-new").click();
  await page.getByTestId("discover-diary-title").fill("After the mock");
  await page.getByTestId("discover-diary-body").fill("Slower today, and that was fine. Wrote down what to revise tomorrow.");
  await waitFor("the sample's save", async () => (await page.getByTestId("discover-diary-save").getAttribute("data-save")) === "saved", 5000);
  await diary.evaluate((el) => el.scrollIntoView({ block: "start" }));
  await shot(page, "33-diary-sample-writing");
  await page.getByTestId("discover-diary-finish").click();
  await diary.evaluate((el) => el.scrollIntoView({ block: "start" }));
  await shot(page, "34-diary-sample-finished");
  await endSample(page, "solace-diary-writing");
  const note = await startSample(page, "personal-note-navigation");
  await page.getByTestId("discover-dock-note").click();
  await sleep(700);
  await note.evaluate((el) => el.scrollIntoView({ block: "start" }));
  await shot(page, "35-personal-note-sample");
  await endSample(page, "personal-note-navigation");

  await go(page, chapter("effortless-navigation"));
  await shot(page, "40-chapter-03-top");
  await scrollTo(page, "[data-evidence]");
  await shot(page, "41-chapter-03-before-after");
  const dock = await startSample(page, "dock-interaction");
  await page.getByTestId("discover-dock-crown").click();
  await page.getByTestId("discover-wheel").waitFor();
  await sleep(600);
  await dock.evaluate((el) => el.scrollIntoView({ block: "start" }));
  await shot(page, "42-dock-sample-wheel");
  await page.getByTestId("discover-wheel-capture").click();
  await sleep(1600);
  await dock.evaluate((el) => el.scrollIntoView({ block: "start" }));
  await shot(page, "43-dock-sample-logged");
  await endSample(page, "dock-interaction");

  await go(page, chapter("beauty-in-every-detail"));
  await shot(page, "50-chapter-04-top");
  const look = await startSample(page, "appearance-preview");
  await page.getByTestId("discover-theme-crimson-liquid-glass").click();
  await sleep(500);
  await look.evaluate((el) => el.scrollIntoView({ block: "start" }));
  await shot(page, "51-appearance-sample-crimson");
  await endSample(page, "appearance-preview");
  const fluid = await startSample(page, "fluid-loaders");
  await fluid.evaluate((el) => el.scrollIntoView({ block: "start" }));
  await shot(page, "52-fluid-sample");
  await endSample(page, "fluid-loaders");

  await go(page, chapter("learn-as-you-explore"));
  await shot(page, "60-chapter-05-top");
  const connected = await startSample(page, "daily-capture-connected");
  await page.getByTestId("discover-connected-record").click();
  await sleep(900);
  await connected.evaluate((el) => el.scrollIntoView({ block: "start" }));
  await shot(page, "61-connected-sample");
  await endSample(page, "daily-capture-connected");
  const phone = await startSample(page, "responsive-walkthrough");
  await page.getByTestId("discover-phone-evidence").locator("img").last().evaluate((img) => (img.complete ? null : new Promise((r) => img.addEventListener("load", r, { once: true }))));
  await phone.evaluate((el) => el.scrollIntoView({ block: "start" }));
  await shot(page, "62-phone-evidence-sample");
  await endSample(page, "responsive-walkthrough");

  await go(page, chapter("a-stronger-foundation"));
  await shot(page, "70-chapter-06-top");
  await scrollTo(page, "#experience-it");
  await shot(page, "71-chapter-06-quiet");
  await go(page, chapter("a-growing-doordie"));
  await shot(page, "72-chapter-07-top");
  await scrollTo(page, "[data-testid=discover-forward]");
  await shot(page, "73-chapter-07-finish");

  await go(page, `/${RELEASE}/all-changes`);
  await shot(page, "80-all-changes");
  await page.getByTestId("discover-search").fill("backup");
  await sleep(300);
  await shot(page, "81-all-changes-search");
  // The guided path, start to finish, as a student walks it: each chapter marked explored, then the closing.
  await go(page, chapter("intelligent-preparation"));
  for (let i = 0; i < 7; i++) {
    const at = page.url();
    await page.getByTestId("discover-forward").click();
    await waitFor("the next page", () => page.url() !== at, 15_000);
    await page.getByTestId("discover").waitFor();
  }
  await page.getByTestId("discover-complete").waitFor();
  await sleep(1000);
  await shot(page, "82-complete");
  await page.getByRole("link", { name: "Overview" }).click();
  await page.getByTestId("discover-welcome").waitFor();
  await sleep(600);
  await shot(page, "84-overview-after-finishing");
  await go(page, "/history");
  await shot(page, "83-history");
  await ctx.close();
}

/* ── the four themes ─────────────────────────────────────────── */

/** Appearance, from wherever this width keeps it: the rail on a computer, the menu on a phone. */
async function chooseTheme(page, name) {
  const direct = page.getByRole("button", { name: "Appearance" }).first();
  if (!(await direct.isVisible().catch(() => false))) {
    await page.getByRole("button", { name: "Open menu" }).click();
    await page.getByRole("button", { name: "Appearance" }).first().waitFor();
  }
  await pickTheme(page, name);
  // Appearance's button keeps focus, and with it a tooltip, which isn't part of the page.
  await page.evaluate(() => (document.activeElement instanceof HTMLElement ? document.activeElement.blur() : undefined));
  await page.mouse.move(1, 1);
}

async function themes(browser) {
  const who = await signUpApi("Kavya Rao", `discover-themes-${Date.now().toString(36)}@example.com`);
  for (const device of ["desktop", "phone"]) {
    const ctx = await newContext(browser, device === "phone" ? PHONE : DESKTOP);
    const page = await ctx.newPage();
    watch(page, `themes-${device}`);
    await signInUi(page, who, "/discover");
    for (const theme of THEMES) {
      await go(page);
      await chooseTheme(page, theme);
      await sleep(500);
      await shots.themes(page, `${slug(theme)}-${device}-welcome`);
      await scrollTo(page, "#gallery");
      await shots.themes(page, `${slug(theme)}-${device}-gallery`);
      await go(page, chapter("intelligent-preparation"));
      await shots.themes(page, `${slug(theme)}-${device}-chapter`);
    }
    await go(page);
    await chooseTheme(page, "Lavender");
    await ctx.close();
  }
}

/* ── every width, and short screens ──────────────────────────── */

async function widths(browser) {
  const ctx = await newContext(browser, DESKTOP);
  const page = await ctx.newPage();
  watch(page, "widths");
  await enterDemo(page);
  const sizes = [...WIDTHS.map((w) => ({ name: `${w}`, width: w, height: heightOf(w) })), ...SHORT];
  for (const s of sizes) {
    await page.setViewportSize({ width: s.width, height: s.height });
    await go(page);
    await fit(page, `overview ${s.name}`);
    await shots.widths(page, `overview-${s.name}`);
    await go(page, chapter("intelligent-preparation"));
    await fit(page, `chapter ${s.name}`);
    await shots.widths(page, `chapter-${s.name}`);
    await startSample(page, "focus-session-preview");
    await fit(page, `chapter with a sample ${s.name}`);
    await endSample(page, "focus-session-preview");
    await go(page, `/${RELEASE}/all-changes`);
    await fit(page, `all changes ${s.name}`);
  }
  await ctx.close();
}

/* ── the welcome as it plays ─────────────────────────────────── */

async function motion(browser) {
  // A new account, signed in: the welcome plays for it, with no demo guide over the page.
  const who = await signUpApi("Neha Joshi", `discover-motion-${Date.now().toString(36)}@example.com`);
  const ctx = await newContext(browser, DESKTOP);
  const page = await ctx.newPage();
  watch(page, "motion");
  await signInUi(page, who, "/dashboard");
  // A fresh load: the welcome hasn't played in this sitting yet.
  await page.goto(`${APP}/discover`);
  await page.getByTestId("discover-welcome").waitFor({ timeout: 30_000 });
  const started = Date.now();
  for (const [i, at] of [150, 700, 1300, 1900, 3200].entries()) {
    await sleep(Math.max(0, at - (Date.now() - started)));
    await page.screenshot({ path: join(OUT, "motion", `welcome-${i + 1}-${at}ms.jpg`), type: "jpeg", quality: 78 });
  }
  await ctx.close();
  const still = await newContext(browser, { ...DESKTOP, reducedMotion: "reduce" });
  const p2 = await still.newPage();
  watch(p2, "motion-reduced");
  await signInUi(p2, who, "/dashboard");
  await p2.goto(`${APP}/discover`);
  await p2.getByTestId("discover-welcome").waitFor({ timeout: 30_000 });
  await sleep(150);
  await p2.screenshot({ path: join(OUT, "motion", "welcome-reduced-motion-150ms.jpg"), type: "jpeg", quality: 78 });
  await still.close();
}

async function main() {
  mkdirSync(join(OUT, "motion"), { recursive: true });
  await serve();
  const browser = await chromium.launch();
  try {
    if (wants("phone-sources")) await phoneSources(browser);
    if (wants("states")) {
      await states(browser, "desktop");
      await states(browser, "phone");
    }
    if (wants("themes")) await themes(browser);
    if (wants("widths")) await widths(browser);
    if (wants("motion")) await motion(browser);
    if (wants("widths")) writeFileSync(join(OUT, "checks.json"), `${JSON.stringify(checks, null, 2)}\n`);
    const bad = checks.fit.filter((c) => !c.ok);
    console.log(`Done. Fit: ${checks.fit.length - bad.length}/${checks.fit.length} ok. Page errors: ${checks.errors.length}.`);
    for (const b of bad) console.log("  does not fit:", JSON.stringify(b));
    for (const e of checks.errors) console.log("  error:", e);
    if (bad.length || checks.errors.length) process.exitCode = 1;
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
