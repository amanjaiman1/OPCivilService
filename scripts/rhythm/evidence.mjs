#!/usr/bin/env node
/**
 * PROJECT RHYTHM — the "after" evidence.
 *
 * The regenerated My Habits in a local build, served against the mock
 * Supabase (nothing leaves this machine): the interactive demo's four sample
 * habits over 100 days for the populated pages, and throwaway synthetic
 * accounts for the empty page and each kind of habit. Saves into
 * docs/rhythm/evidence/after:
 *
 *   *.jpg              every state, at 1440×900 and 390×844
 *   check-*.png        a check-in, frame by frame (computer only)
 *   themes/*.jpg       Today's Rhythm, the Studio and a journey in all four themes, computer and phone
 *   widths/*.jpg       the same from 320 to 1920 px, and short screens
 *   video/*.webm       a beginner's journey: open, describe, Finish, find it, check it off, see it kept
 *   measurements.json  what each state asks of the student, and how long a check-in takes to show
 *   checks.json        fit (nothing scrolls sideways) and reach (Finish and New habit in view, uncovered)
 *
 *     node scripts/rhythm/evidence.mjs                 # against the last build
 *     node scripts/rhythm/evidence.mjs --only=states,themes,widths,video
 */
import { mkdirSync, readdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { enterDemo, newContext, pickTheme, root, serve, stopAll } from "../flow/lib.mjs";
import { fits, hideDemoGuide, measure, openHabits, signInUi, signUpApi, sleep } from "./lib.mjs";

const ONLY = process.argv.find((a) => a.startsWith("--only="))?.slice(7).split(",") ?? null;
const wants = (p) => !ONLY || ONLY.includes(p);
const OUT = join(root, "docs/rhythm/evidence/after");
const RUN = Date.now().toString(36);
const THEMES = ["Lavender", "Light", "Dark", "Crimson Liquid Glass"];
const out = { generated: new Date().toISOString(), states: {}, checkIn: {} };
const checks = { fit: [], reach: [], errors: [] };
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-");

async function shot(page, name, dir = "") {
  const d = join(OUT, dir);
  mkdirSync(d, { recursive: true });
  await page.screenshot({ path: join(d, `${name}.jpg`), type: "jpeg", quality: 82 });
}
async function record(page, name) {
  await shot(page, name);
  out.states[name] = { ...(await measure(page, "main")), fit: await fits(page) };
}
async function fit(page, what) {
  const f = await fits(page);
  checks.fit.push({ what, ...f });
}
async function reach(page, testId, what) {
  const r = await page.getByTestId(testId).evaluate((x) => {
    const b = x.getBoundingClientRect();
    const hit = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
    return { onScreen: b.top >= 0 && b.bottom <= innerHeight && b.left >= 0 && b.right <= innerWidth, uncovered: Boolean(hit && (hit === x || x.contains(hit))) };
  });
  checks.reach.push({ what, ok: r.onScreen && r.uncovered, ...r });
}
const watch = (page, what) => page.on("pageerror", (e) => checks.errors.push(`${what}: ${e.message}`));
const scrollMain = (page, top) => page.locator("main").evaluate((m, t) => m.scrollTo({ top: t, behavior: "instant" }), top);
const scrollTo = (page, loc) => loc.first().scrollIntoViewIfNeeded().then(() => sleep(250));
const intent = (p) => p.getByLabel("What would you like to do consistently?");

async function demoPage(browser, opts) {
  const ctx = await newContext(browser, opts);
  const page = await ctx.newPage();
  await enterDemo(page);
  await hideDemoGuide(page);
  await openHabits(page);
  await hideDemoGuide(page);
  await sleep(700);
  return { ctx, page };
}

/**
 * From the press to the habit showing its new state, in the page's own clock.
 * A kept habit moves to Done today, so the new state is looked for anywhere on
 * the page, not on the button that was pressed.
 */
async function checkInTimes(page, name, presses = 6) {
  const times = [];
  for (let i = 0; i < presses; i++) {
    const t = await page.evaluate(
      (n) =>
        new Promise((resolve) => {
          const mark = `Mark ${n} as done today`;
          const untick = `Untick ${n} for today`;
          const button = document.querySelector(`[aria-label="${mark}"]`) ?? document.querySelector(`[aria-label="${untick}"]`);
          if (!button) return resolve(-1);
          const want = button.getAttribute("aria-label") === mark ? untick : mark;
          const t0 = performance.now();
          const shown = () => {
            const b = document.querySelector(`[aria-label="${want}"]`);
            return Boolean(b && b.getAttribute("aria-pressed") === String(want === untick));
          };
          const mo = new MutationObserver(() => {
            if (!shown()) return;
            mo.disconnect();
            requestAnimationFrame(() => resolve(performance.now() - t0));
          });
          mo.observe(document.body, { subtree: true, attributes: true, childList: true });
          window.setTimeout(() => resolve(-1), 3000);
          button.click();
        }),
      name,
    );
    times.push(Math.round(t * 10) / 10);
    await sleep(1700);
  }
  return times;
}

/* ── states ─────────────────────────────────────────────────── */

async function states(browser, suffix, opts) {
  // The empty page, in an account of its own.
  {
    const who = await signUpApi("Meera Iyer", `rhythm-after-${suffix}-${RUN}@example.com`);
    const ctx = await newContext(browser, opts);
    const page = await ctx.newPage();
    watch(page, `empty ${suffix}`);
    await signInUi(page, who, { habits: "none" });
    await openHabits(page);
    await sleep(900);
    await record(page, `01-empty-${suffix}`);
    await fit(page, `empty ${suffix}`);
    // Building a first habit, from the Studio's question.
    await page.getByTestId("habit-first").click();
    await page.getByTestId("habit-studio").waitFor();
    await sleep(500);
    await record(page, `05-studio-default-${suffix}`);
    await intent(page).pressSequentially("Study for 6 hours every day", { delay: 10 });
    await sleep(600);
    await record(page, `06-studio-recognised-${suffix}`);
    await scrollTo(page, page.getByTestId("habit-preview"));
    await shot(page, `06b-studio-tracked-and-preview-${suffix}`);
    await reach(page, "habit-finish", `Finish ${suffix}`);
    await page.getByTestId("habit-finish").click();
    await page.getByTestId("habit-studio").waitFor({ state: "detached" });
    await sleep(500);
    await record(page, `12-saved-highlight-${suffix}`);
    await sleep(2500);
    await shot(page, `12b-saved-synced-${suffix}`);
    // A manual habit, then its check-in.
    await page.getByTestId("habit-new").click();
    await intent(page).fill("Read the newspaper every morning");
    await sleep(400);
    await record(page, `09-studio-manual-${suffix}`);
    await page.getByTestId("habit-finish").click();
    await page.getByTestId("habit-studio").waitFor({ state: "detached" });
    await sleep(600);
    await shot(page, `13-ready-for-check-in-${suffix}`);
    out.checkIn[`account-${suffix}`] = await checkInTimes(page, "Read the newspaper every morning", 4);
    await page.getByRole("button", { name: "Mark Read the newspaper every morning as done today" }).click();
    await sleep(2000);
    await record(page, `14-after-check-in-${suffix}`);
    // One question, when it's needed.
    await page.getByTestId("habit-new").click();
    await intent(page).fill("Exercise for 30 minutes");
    await sleep(500);
    await record(page, `07-studio-how-often-${suffix}`);
    await page.getByRole("button", { name: /^More options/ }).click();
    await sleep(400);
    await record(page, `08-studio-more-options-${suffix}`);
    await page.getByTestId("habit-studio-back").click();
    await page.getByRole("dialog").getByRole("button", { name: "Discard habit" }).click();
    await page.getByTestId("habits-space").waitFor();
    await ctx.close();
  }
  // The populated page and a journey, in the demo.
  {
    const { ctx, page } = await demoPage(browser, opts);
    watch(page, `demo ${suffix}`);
    await record(page, `02-today-${suffix}`);
    await fit(page, `today ${suffix}`);
    await reach(page, "habit-new", `New habit ${suffix}`);
    out.checkIn[`demo-${suffix}`] = await checkInTimes(page, "Read the newspaper");
    await scrollTo(page, page.getByTestId("rhythm-done"));
    await shot(page, `03-done-and-not-today-${suffix}`);
    await scrollTo(page, page.getByTestId("rhythm-collection"));
    await record(page, `04-your-habits-${suffix}`);
    await page.getByTestId("rhythm-compare-toggle").click();
    await sleep(300);
    await scrollTo(page, page.getByTestId("rhythm-compare"));
    await record(page, `04b-compare-consistency-${suffix}`);
    await fit(page, `compare ${suffix}`);
    await scrollMain(page, 0);
    await page.getByRole("button", { name: "Open habit: Revise every day", exact: true }).first().click();
    await page.getByTestId("habit-journey").waitFor();
    await sleep(700);
    await record(page, `15-journey-${suffix}`);
    await fit(page, `journey ${suffix}`);
    await scrollTo(page, page.getByTestId("rhythm-month"));
    await shot(page, `15b-journey-calendar-${suffix}`);
    await page.getByRole("button", { name: "Previous month" }).click();
    await page.getByTestId("rhythm-month").locator('button[aria-label$=": Kept"]').first().click();
    await sleep(400);
    await scrollTo(page, page.getByTestId("habit-day"));
    await record(page, `16-journey-day-and-corrections-${suffix}`);
    await scrollTo(page, page.getByTestId("habit-trend"));
    await shot(page, `17-journey-eight-weeks-${suffix}`);
    await page.getByTestId("habit-settings").getByRole("button", { name: "Settings" }).click();
    await sleep(300);
    await scrollTo(page, page.getByTestId("habit-settings"));
    await shot(page, `18-journey-settings-${suffix}`);
    await page.getByTestId("habit-settings").getByRole("button", { name: "Pause" }).click();
    await sleep(500);
    await page.getByTestId("habit-journey-back").click();
    await page.getByTestId("habits-space").waitFor();
    await scrollTo(page, page.getByTestId("rhythm-not-today"));
    await record(page, `19-paused-is-not-today-${suffix}`);
    await ctx.close();
  }
}

/* ── a check-in, frame by frame (computer only) ─────────────── */

async function checkFrames(browser) {
  const { ctx, page } = await demoPage(browser, { viewport: { width: 1440, height: 900 } });
  const r = page.getByTestId("rhythm-row").filter({ has: page.getByRole("button", { name: "Open habit: Read the newspaper", exact: true }) }).first();
  const done = page.getByRole("button", { name: "Untick Read the newspaper for today" });
  if (await done.isVisible().catch(() => false)) {
    await done.click();
    await sleep(2000);
  }
  await r.scrollIntoViewIfNeeded();
  const box = await page.getByTestId("rhythm-today").boundingBox();
  const clip = box ? { x: box.x, y: Math.max(0, box.y), width: box.width, height: Math.min(box.height, 900 - Math.max(0, box.y)) } : undefined;
  await r.getByRole("button", { name: "Mark Read the newspaper as done today" }).click();
  const t0 = Date.now();
  // The check draws itself; the row joins Done today a moment later.
  for (const ms of [0, 160, 420, 1700]) {
    const wait = ms - (Date.now() - t0);
    if (wait > 0) await sleep(wait);
    await page.screenshot({ path: join(OUT, `check-${String(ms).padStart(4, "0")}ms.png`), clip });
  }
  await ctx.close();
}

/* ── themes ─────────────────────────────────────────────────── */

async function themes(browser, suffix, opts) {
  const { ctx, page } = await demoPage(browser, opts);
  watch(page, `themes ${suffix}`);
  for (const theme of THEMES) {
    const size = page.viewportSize();
    if (size.width < 1024) await page.setViewportSize({ width: 1440, height: 900 });
    await pickTheme(page, theme);
    if (size.width < 1024) await page.setViewportSize(size);
    await scrollMain(page, 0);
    await sleep(600);
    await shot(page, `today-${slug(theme)}-${suffix}`, "themes");
    await fit(page, `today ${theme} ${suffix}`);
    await page.getByTestId("habit-new").click();
    await page.getByTestId("habit-studio").waitFor();
    await intent(page).fill("Study for 6 hours every day");
    await sleep(500);
    await scrollTo(page, page.getByTestId("habit-understanding"));
    await shot(page, `studio-${slug(theme)}-${suffix}`, "themes");
    await page.getByTestId("habit-studio-back").click();
    await page.getByRole("dialog").getByRole("button", { name: "Discard habit" }).click();
    await page.getByTestId("habits-space").waitFor();
    await page.getByRole("button", { name: "Open habit: Revise every day", exact: true }).first().click();
    await page.getByTestId("habit-journey").waitFor();
    await sleep(600);
    await shot(page, `journey-${slug(theme)}-${suffix}`, "themes");
    await fit(page, `journey ${theme} ${suffix}`);
    await page.getByTestId("habit-journey-back").click();
    await page.getByTestId("habits-space").waitFor();
  }
  // Reduced transparency: the Finish bar's glass goes solid.
  await page.evaluate(() => document.documentElement.setAttribute("data-transparency", "reduced"));
  await page.getByTestId("habit-new").click();
  await intent(page).fill("Study for 6 hours every day");
  await sleep(400);
  await shot(page, `studio-crimson-reduced-transparency-${suffix}`, "themes");
  await page.getByTestId("habit-studio-back").click();
  await page.getByRole("dialog").getByRole("button", { name: "Discard habit" }).click();
  await ctx.close();
}

/* ── widths ─────────────────────────────────────────────────── */

async function widths(browser) {
  const { ctx, page } = await demoPage(browser, { viewport: { width: 1440, height: 900 } });
  watch(page, "widths");
  for (const [w, h, tag] of [
    [320, 640, "320"],
    [375, 812, "375"],
    [390, 844, "390"],
    [430, 932, "430"],
    [768, 1024, "768"],
    [1024, 768, "1024"],
    [1280, 800, "1280"],
    [1440, 900, "1440"],
    [1920, 1080, "1920"],
    [375, 667, "short-375x667"],
    [1280, 720, "short-1280x720"],
  ]) {
    await page.setViewportSize({ width: w, height: h });
    await scrollMain(page, 0);
    await sleep(500);
    await shot(page, `today-${tag}`, "widths");
    await fit(page, `today ${tag}`);
    await page.getByTestId("habit-new").click();
    await intent(page).fill("Study for 6 hours every day");
    await sleep(400);
    await scrollMain(page, 400);
    await sleep(200);
    await shot(page, `studio-${tag}`, "widths");
    await fit(page, `studio ${tag}`);
    await reach(page, "habit-finish", `Finish ${tag}`);
    await page.getByTestId("habit-studio-back").click();
    await page.getByRole("dialog").getByRole("button", { name: "Discard habit" }).click();
    await page.getByRole("button", { name: "Open habit: Revise every day", exact: true }).first().click();
    await page.getByTestId("habit-journey").waitFor();
    await sleep(400);
    await shot(page, `journey-${tag}`, "widths");
    await fit(page, `journey ${tag}`);
    await page.getByTestId("habit-journey-back").click();
    await page.getByTestId("habits-space").waitFor();
  }
  await ctx.close();
}

/* ── the beginner's journey, recorded ───────────────────────── */

async function video(browser, suffix, opts) {
  const dir = join(OUT, "video", `tmp-${suffix}`);
  mkdirSync(dir, { recursive: true });
  const who = await signUpApi("Meera Iyer", `rhythm-video-${suffix}-${RUN}@example.com`);
  const ctx = await newContext(browser, { ...opts, recordVideo: { dir, size: opts.viewport } });
  const page = await ctx.newPage();
  await signInUi(page, who, { habits: "none" });
  await openHabits(page);
  await sleep(1200);
  await page.getByTestId("habit-first").click();
  await sleep(700);
  await intent(page).pressSequentially("Read the newspaper every morning", { delay: 45 });
  await sleep(1200);
  await page.getByTestId("habit-finish").click();
  await sleep(1800);
  await page.getByRole("button", { name: "Mark Read the newspaper every morning as done today" }).click();
  await sleep(2200);
  await page.getByRole("button", { name: "Open habit: Read the newspaper every morning", exact: true }).first().click();
  await sleep(1800);
  await scrollTo(page, page.getByTestId("rhythm-month"));
  await sleep(1500);
  await page.getByTestId("habit-journey-back").click();
  await sleep(1200);
  await ctx.close();
  const file = readdirSync(dir).find((f) => f.endsWith(".webm"));
  if (file) renameSync(join(dir, file), join(OUT, "video", `beginner-journey-${suffix}.webm`));
  rmSync(dir, { recursive: true, force: true });
}

async function main() {
  mkdirSync(OUT, { recursive: true });
  await serve();
  const browser = await chromium.launch();
  const desktop = { viewport: { width: 1440, height: 900 } };
  const phone = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 };
  try {
    if (wants("states")) {
      for (const [s, o] of [["desktop", desktop], ["phone", phone]]) {
        process.stdout.write(`• states ${s} … `);
        await states(browser, s, o);
        console.log("done");
      }
      process.stdout.write("• a check-in, frame by frame … ");
      await checkFrames(browser);
      console.log("done");
      writeFileSync(join(OUT, "measurements.json"), JSON.stringify(out, null, 2));
    }
    if (wants("themes")) {
      for (const [s, o] of [["desktop", desktop], ["phone", phone]]) {
        process.stdout.write(`• themes ${s} … `);
        await themes(browser, s, o);
        console.log("done");
      }
    }
    if (wants("widths")) {
      process.stdout.write("• widths … ");
      await widths(browser);
      console.log("done");
    }
    if (wants("video")) {
      for (const [s, o] of [["desktop", desktop], ["phone", phone]]) {
        process.stdout.write(`• video ${s} … `);
        await video(browser, s, o);
        console.log("done");
      }
    }
    const ok = (l) => `${l.filter((x) => x.ok).length}/${l.length}`;
    console.log(`fit ${ok(checks.fit)}, reach ${ok(checks.reach)}, page errors ${checks.errors.length}`);
    writeFileSync(join(OUT, `checks${ONLY ? `-${ONLY.join("-")}` : ""}.json`), JSON.stringify(checks, null, 2));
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
