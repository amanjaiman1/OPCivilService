#!/usr/bin/env node
/**
 * PROJECT ASCEND — the "after" evidence.
 *
 * The regenerated Short Term Goals in a local build, served against the mock
 * Supabase (nothing leaves this machine): the interactive demo's sample goals
 * for the populated pages, and throwaway synthetic accounts for the empty
 * page, each kind of goal, completion, achievements and a refused save.
 * Saves into docs/ascend/evidence/after:
 *
 *   *.jpg            every state, at 1440×900 and 390×844
 *   finish-*.png     the Finish transition, frame by frame
 *   themes/*.jpg     the space, the Studio and a workspace in all four themes, computer and phone
 *   widths/*.jpg     the space and the Studio from 320 to 1920 px, and short screens
 *   video/*.webm     the beginner's journey: open, describe, Finish, find, progress, achieve
 *   measurements.json  what each state asks of the student (scripts/ascend/lib.mjs measure)
 *   checks.json      fit (nothing scrolls sideways) and reach (Finish and New goal in view, uncovered)
 *
 *     node scripts/ascend/evidence.mjs                 # against the last build
 *     node scripts/ascend/evidence.mjs --only=states,themes,widths,video
 */
import { chromium } from "playwright";
import { mkdirSync, readdirSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { enterDemo, newContext as flowContext, pickTheme, root, serve, shooter, stopAll, waitFor } from "../flow/lib.mjs";
import { APP, fits, hideDemoGuide, measure, openGoals, signInUi, signUpApi, sleep } from "./lib.mjs";

const ONLY = process.argv.find((a) => a.startsWith("--only="))?.slice(7).split(",") ?? null;
const wants = (p) => !ONLY || ONLY.includes(p);
const OUT = join(root, "docs/ascend/evidence/after");
const shot = shooter("../../ascend/evidence/after");
const themeShot = shooter("../../ascend/evidence/after/themes");
const widthShot = shooter("../../ascend/evidence/after/widths");
const RUN = Date.now().toString(36);

const DESKTOP = { viewport: { width: 1440, height: 900 } };
const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 };
const THEMES = ["Lavender", "Light", "Dark", "Crimson Liquid Glass"];
const WIDTHS = [320, 375, 390, 430, 768, 1024, 1280, 1440, 1920];
const heightOf = (w) => (w < 600 ? 844 : w < 1200 ? 1024 : w < 1600 ? 900 : 1080);
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-");
const checks = { generated: new Date().toISOString(), fit: [], reach: [], errors: [] };
const measurements = { generated: new Date().toISOString(), states: {} };

/** The flow helpers' context, plus a switch to make this browser refuse to store the account's data. */
async function newContext(browser, opts) {
  const ctx = await flowContext(browser, opts);
  await ctx.addInitScript(() => {
    const real = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) {
      if (window.__failStore && String(k).startsWith("upsc-chronicle-store:")) throw new DOMException("The quota has been exceeded.", "QuotaExceededError");
      return real.call(this, k, v);
    };
  });
  return ctx;
}

function watch(page, label) {
  page.on("pageerror", (e) => checks.errors.push(`${label}: ${e.message}`));
}
async function fit(page, label) {
  const f = await fits(page);
  checks.fit.push(f.ok ? { label, ok: true } : { label, ...f });
}
async function reach(page, label, testId) {
  const el = page.getByTestId(testId).first();
  const ok =
    (await el.count()) > 0 &&
    (await el.evaluate((x) => {
      const r = x.getBoundingClientRect();
      if (!(r.width > 0 && r.top >= 0 && r.bottom <= window.innerHeight && r.left >= 0 && r.right <= window.innerWidth)) return false;
      const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return Boolean(hit && (hit === x || x.contains(hit)));
    }));
  checks.reach.push({ label, ok });
}
async function record(page, name, scope = "main") {
  await shot(page, name);
  measurements.states[name] = await measure(page, scope);
}
const scrollMain = (page, top) => page.locator("main").evaluate((m, t) => m.scrollTo({ top: t === "end" ? m.scrollHeight : t }), top);
async function scrollTo(page, locator, block = "start") {
  await locator.first().evaluate((el, b) => el.scrollIntoView({ block: b }), block);
  await sleep(350);
}

async function demoPage(browser, opts) {
  const ctx = await newContext(browser, opts);
  const page = await ctx.newPage();
  await enterDemo(page);
  await hideDemoGuide(page);
  await openGoals(page);
  await hideDemoGuide(page);
  return { ctx, page };
}
async function accountPage(browser, opts, name) {
  const who = await signUpApi(name, `ascend-${slug(name)}-${RUN}-${Math.random().toString(36).slice(2, 7)}@example.com`);
  const ctx = await newContext(browser, opts);
  const page = await ctx.newPage();
  await signInUi(page, who, "/goals");
  await openGoals(page);
  return { ctx, page, who };
}
const studio = (p) => p.getByTestId("goal-studio");
const intent = (p) => p.getByLabel("What would you like to achieve?");
async function openStudio(page) {
  const first = page.getByTestId("goal-first");
  if (await first.isVisible().catch(() => false)) await first.click();
  else await page.getByTestId("goal-new").click();
  await studio(page).waitFor();
  await sleep(450);
}
async function finish(page) {
  await page.getByTestId("goal-finish").click();
  await studio(page).waitFor({ state: "detached" });
  await sleep(500);
}

/* ── every state ────────────────────────────────────────────── */

async function states(browser, suffix, opts) {
  // A synthetic account: the empty page, one goal of each kind, a progress update,
  // completion and the achievements, and a refused save.
  {
    const { ctx, page } = await accountPage(browser, opts, `Meera ${suffix}`);
    watch(page, `account ${suffix}`);
    await page.getByTestId("goals-empty").waitFor();
    await sleep(1400);
    await record(page, `01-empty-${suffix}`);
    await fit(page, `empty ${suffix}`);
    await reach(page, `Set my first goal in view (${suffix})`, "goal-first");

    await openStudio(page);
    await intent(page).fill("Complete 130 lectures");
    await page.getByLabel("Already completed").fill("45");
    await sleep(500);
    await scrollTo(page, page.getByTestId("goal-understanding"));
    await record(page, `09-studio-manual-${suffix}`);
    await finish(page);

    await openStudio(page);
    await intent(page).fill("Complete Polity");
    await page.getByRole("button", { name: "Break into steps" }).click();
    await page.getByRole("textbox", { name: "Step 1", exact: true }).fill("Emergency provisions");
    await page.getByRole("textbox", { name: "Step 2", exact: true }).fill("Local government");
    await page.getByRole("button", { name: "Add a step" }).click();
    await page.getByRole("textbox", { name: "Step 3", exact: true }).fill("Constitutional bodies");
    await sleep(400);
    await scrollTo(page, page.getByTestId("goal-understanding"));
    await record(page, `10-studio-checklist-${suffix}`);
    await finish(page);

    await openStudio(page);
    await intent(page).fill("Submit my examination application");
    await sleep(500);
    await scrollTo(page, page.getByTestId("goal-understanding"));
    await record(page, `11-studio-completion-only-${suffix}`);
    await finish(page);

    await openStudio(page);
    await intent(page).pressSequentially("Study 40 hours this week", { delay: 14 });
    await sleep(400);
    await page.evaluate(() => (window.__failStore = true));
    await page.getByTestId("goal-finish").click();
    await page.getByTestId("goal-save-failed").waitFor();
    await scrollMain(page, "end");
    await sleep(300);
    await record(page, `22-save-failure-${suffix}`);
    await page.evaluate(() => (window.__failStore = false));
    // The Finish transition, frame by frame (computer only).
    if (suffix === "desktop") {
      await page.getByTestId("goal-finish").click();
      let at = 0;
      for (const ms of [0, 150, 400, 900]) {
        await sleep(ms - at);
        at = ms;
        await page.screenshot({ path: join(OUT, `13-finish-${ms}ms.png`) });
      }
    } else {
      await page.getByTestId("goal-finish").click();
    }
    await studio(page).waitFor({ state: "detached" });
    await sleep(500);
    await record(page, `14-saved-highlight-${suffix}`);
    await fit(page, `saved ${suffix}`);
    await waitFor("synced", async () => (await page.getByTestId("goal-save-state").innerText()) === "Synced", 25_000).catch(() => undefined);
    await shot(page, `14b-saved-synced-${suffix}`);

    // The cards, each kind as it is.
    await scrollTo(page, page.getByTestId("goal-library"));
    await record(page, `04b-cards-of-each-kind-${suffix}`);
    // A progress update from the card or the focus: two presses.
    const lectures = page.locator("[data-goal-id]").filter({ has: page.getByRole("button", { name: "Open goal: Complete 130 lectures", exact: true }) }).first();
    await lectures.getByRole("button", { name: "Update progress" }).click();
    await lectures.getByRole("button", { name: "Add 5 to your total" }).click();
    await scrollTo(page, lectures.getByTestId("goal-updater"), "center");
    await record(page, `16-progress-update-${suffix}`);
    await lectures.getByTestId("goal-update-save").click();
    await sleep(600);

    // Completing a goal, and the achievements.
    const app = page.getByTestId("goal-card").filter({ has: page.getByRole("button", { name: "Open goal: Submit my examination application", exact: true }) });
    await app.getByRole("button", { name: "Mark complete" }).click();
    await sleep(900);
    await scrollTo(page, page.getByTestId("goal-celebration"), "center");
    await record(page, `17-achievement-completion-${suffix}`);
    await page.getByTestId("goal-celebration").getByRole("button", { name: "See your achievements" }).click();
    await sleep(700);
    await record(page, `18-achievements-${suffix}`);
    await fit(page, `achievements ${suffix}`);

    // A checklist goal's workspace: the steps as a sequence.
    await page.getByRole("button", { name: /^Active ·/ }).click();
    await page.getByRole("button", { name: "Open goal: Complete Polity", exact: true }).first().click();
    await page.getByTestId("goal-workspace").waitFor();
    await page.getByRole("button", { name: "Mark “Emergency provisions” done" }).click();
    await sleep(600);
    await scrollTo(page, page.getByTestId("goal-steps"), "center");
    await record(page, `15b-workspace-checklist-${suffix}`);
    await page.getByTestId("goal-workspace-back").click();
    await ctx.close();
  }

  // The demo's sample goals: the space, the focus, the library, the Studio, a workspace.
  const { ctx, page } = await demoPage(browser, opts);
  watch(page, `demo ${suffix}`);
  await sleep(1500);
  await record(page, `02-space-${suffix}`);
  await fit(page, `space ${suffix}`);
  await reach(page, `New goal in view (${suffix})`, "goal-new");
  await scrollTo(page, page.getByTestId("goal-focus"));
  await record(page, `03-focus-${suffix}`);
  await scrollTo(page, page.getByTestId("goal-library"));
  await record(page, `04-library-${suffix}`);
  await scrollTo(page, page.getByTestId("goal-weekly"));
  await record(page, `20-shared-roadmap-${suffix}`);
  await scrollTo(page, page.getByTestId("goal-glance"), "end");
  await shot(page, `20b-at-a-glance-${suffix}`);

  // Search and filters.
  await scrollTo(page, page.getByTestId("goal-library"));
  await page.getByTestId("goal-search").fill("mock");
  await page.getByTestId("goal-filters-toggle").click();
  await page.getByTestId("goal-filters").getByRole("button", { name: "Needs attention", exact: true }).click();
  await sleep(400);
  await scrollTo(page, page.getByTestId("goal-library"));
  await record(page, `21-search-filters-${suffix}`);
  await fit(page, `filters ${suffix}`);
  await page.getByTestId("goal-clear-filters").first().click();
  await page.getByTestId("goal-filters-toggle").click();

  // Needs attention.
  await scrollMain(page, 0);
  await page.getByTestId("goal-review-attention").click();
  await sleep(500);
  await scrollTo(page, page.getByTestId("goal-library"));
  await record(page, `19-needs-attention-${suffix}`);
  await page.getByTestId("goal-clear-filters").first().click();

  // The Goal Studio, as it opens and as it reads.
  await scrollMain(page, 0);
  await openStudio(page);
  await record(page, `05-studio-default-${suffix}`);
  await fit(page, `studio default ${suffix}`);
  await intent(page).pressSequentially("Study 40 hours this week", { delay: 14 });
  await sleep(600);
  await record(page, `06-studio-recognised-${suffix}`);
  await scrollTo(page, page.getByTestId("goal-understanding"));
  await record(page, `08-studio-automatic-${suffix}`);
  await reach(page, `Finish in view, the Studio scrolled to its card (${suffix})`, "goal-finish");
  await page.getByRole("button", { name: /^More options/ }).click();
  await sleep(450);
  await scrollTo(page, page.getByRole("button", { name: /^More options/ }));
  await record(page, `12-studio-more-options-${suffix}`);
  await scrollMain(page, "end");
  await sleep(300);
  await shot(page, `12b-studio-review-and-finish-${suffix}`);
  await reach(page, `Finish in view at the end of the Studio (${suffix})`, "goal-finish");
  await fit(page, `studio filled ${suffix}`);
  await intent(page).fill("Improve my mock performance");
  await sleep(600);
  await scrollMain(page, 0);
  await record(page, `07-studio-ambiguous-${suffix}`);
  await page.getByTestId("goal-studio-back").click();
  const leave = page.getByRole("dialog").filter({ hasText: "Leave without creating this goal?" });
  await leave.waitFor();
  await sleep(250);
  await shot(page, `07b-studio-leave-asks-${suffix}`);
  await leave.getByRole("button", { name: "Discard goal" }).click();
  await page.getByTestId("goals-space").waitFor();

  // A workspace.
  await page.getByRole("button", { name: /^Open goal: Study 50 hours this week/ }).first().click();
  await page.getByTestId("goal-workspace").waitFor();
  await sleep(900);
  await record(page, `15-workspace-${suffix}`);
  await fit(page, `workspace ${suffix}`);
  await scrollTo(page, page.getByTestId("goal-remaining"));
  await shot(page, `15c-workspace-what-remains-${suffix}`);
  await page.getByRole("button", { name: "Progress history" }).click();
  await sleep(500);
  await scrollTo(page, page.getByTestId("goal-history"));
  await shot(page, `15d-workspace-history-${suffix}`);
  await page.getByTestId("goal-workspace-back").click();
  await ctx.close();
}

/* ── themes ─────────────────────────────────────────────────── */

async function themes(browser, suffix, opts) {
  const { ctx, page } = await demoPage(browser, opts);
  watch(page, `themes ${suffix}`);
  for (const theme of THEMES) {
    // Appearance is in the computer's top bar; on a phone it sits in a menu. Chosen wide, then back to size.
    const size = page.viewportSize();
    if (size.width < 1024) await page.setViewportSize({ width: 1440, height: 900 });
    await pickTheme(page, theme);
    if (size.width < 1024) await page.setViewportSize(size);
    await scrollMain(page, 0);
    await sleep(700);
    await themeShot(page, `space-${slug(theme)}-${suffix}`);
    await fit(page, `space ${theme} ${suffix}`);
    await page.getByTestId("goal-new").click();
    await studio(page).waitFor();
    await intent(page).fill("Study 40 hours this week");
    await sleep(500);
    await scrollTo(page, page.getByTestId("goal-understanding"));
    await themeShot(page, `studio-${slug(theme)}-${suffix}`);
    await page.getByTestId("goal-studio-back").click();
    await page.getByRole("dialog").getByRole("button", { name: "Discard goal" }).click();
    await page.getByTestId("goals-space").waitFor();
    await page.getByRole("button", { name: /^Open goal: Study 50 hours this week/ }).first().click();
    await page.getByTestId("goal-workspace").waitFor();
    await sleep(700);
    await themeShot(page, `workspace-${slug(theme)}-${suffix}`);
    await fit(page, `workspace ${theme} ${suffix}`);
    await page.getByTestId("goal-workspace-back").click();
    await page.getByTestId("goals-space").waitFor();
  }
  // Crimson with reduced transparency: the glass goes solid.
  await page.evaluate(() => document.documentElement.setAttribute("data-transparency", "reduced"));
  await page.getByTestId("goal-new").click();
  await studio(page).waitFor();
  await intent(page).fill("Study 40 hours this week");
  await sleep(500);
  await themeShot(page, `studio-crimson-reduced-transparency-${suffix}`);
  await page.getByTestId("goal-studio-back").click();
  await page.getByRole("dialog").getByRole("button", { name: "Discard goal" }).click();
  await page.evaluate(() => document.documentElement.removeAttribute("data-transparency"));
  await ctx.close();
}

/* ── widths ─────────────────────────────────────────────────── */

async function widths(browser) {
  const ctx = await newContext(browser, { viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  watch(page, "widths");
  await enterDemo(page);
  await hideDemoGuide(page);
  await openGoals(page);
  for (const w of WIDTHS) {
    await page.setViewportSize({ width: w, height: heightOf(w) });
    await sleep(500);
    await hideDemoGuide(page);
    await scrollMain(page, 0);
    await widthShot(page, `space-${w}`);
    await fit(page, `space at ${w}px`);
    await page.getByTestId("goal-new").click();
    await studio(page).waitFor();
    await intent(page).fill("Complete 130 lectures in 40 days");
    await sleep(400);
    await scrollMain(page, "end");
    await sleep(300);
    await widthShot(page, `studio-${w}`);
    await fit(page, `studio at ${w}px`);
    await reach(page, `Finish at ${w}px, scrolled to the end`, "goal-finish");
    await page.getByTestId("goal-studio-back").click();
    await page.getByRole("dialog").getByRole("button", { name: "Discard goal" }).click();
    await page.getByTestId("goals-space").waitFor();
    await page.getByRole("button", { name: /^Open goal: Study 50 hours this week/ }).first().click();
    await page.getByTestId("goal-workspace").waitFor();
    await sleep(400);
    await widthShot(page, `workspace-${w}`);
    await fit(page, `workspace at ${w}px`);
    await page.getByTestId("goal-workspace-back").click();
    await page.getByTestId("goals-space").waitFor();
  }
  for (const [w, h] of [
    [375, 667],
    [1280, 720],
  ]) {
    await page.setViewportSize({ width: w, height: h });
    await sleep(400);
    await scrollMain(page, 0);
    await widthShot(page, `short-space-${w}x${h}`);
    await page.getByTestId("goal-new").click();
    await studio(page).waitFor();
    await intent(page).fill("Study 40 hours this week");
    await sleep(400);
    await widthShot(page, `short-studio-${w}x${h}`);
    await reach(page, `Finish on a ${w}×${h} screen`, "goal-finish");
    await page.getByTestId("goal-studio-back").click();
    await page.getByRole("dialog").getByRole("button", { name: "Discard goal" }).click();
    await page.getByTestId("goals-space").waitFor();
  }
  await ctx.close();
}

/* ── the walkthrough, and reduced motion ───────────────────── */

async function walkthrough(browser) {
  const { ctx, page } = await accountPage(browser, DESKTOP, "Walk Through");
  await page.getByRole("button", { name: /^How to fill/ }).click();
  const player = page.getByRole("dialog", { name: "Short Term Goals walkthrough" });
  await player.waitFor({ timeout: 20_000 });
  await sleep(4500);
  await shot(page, "23-walkthrough");
  await sleep(6000);
  await shot(page, "23b-walkthrough-later");
  await page.keyboard.press("Escape");
  await ctx.close();
  const rm = await newContext(browser, { ...DESKTOP, reducedMotion: "reduce" });
  const p = await rm.newPage();
  await enterDemo(p);
  await hideDemoGuide(p);
  await openGoals(p);
  await shot(p, "24-reduced-motion");
  await rm.close();
}

/* ── the beginner's journey, recorded ─────────────────────── */

async function video(browser, suffix, opts) {
  const dir = join(OUT, "video", `tmp-${suffix}`);
  mkdirSync(dir, { recursive: true });
  const who = await signUpApi(`Journey ${suffix}`, `ascend-journey-${suffix}-${RUN}@example.com`);
  const ctx = await newContext(browser, { ...opts, recordVideo: { dir, size: opts.viewport } });
  const page = await ctx.newPage();
  await signInUi(page, who, "/goals");
  await openGoals(page);
  await sleep(1200);
  // Open → describe → Finish.
  await page.getByTestId("goal-first").click();
  await studio(page).waitFor();
  await sleep(500);
  await intent(page).pressSequentially("Complete 10 chapters this week", { delay: 70 });
  await sleep(1200);
  await scrollTo(page, page.getByTestId("goal-understanding"));
  await sleep(1500);
  await scrollMain(page, "end");
  await sleep(1200);
  await page.getByTestId("goal-finish").click();
  // Find it.
  await studio(page).waitFor({ state: "detached" });
  await sleep(2200);
  // Progress: two presses.
  await page.getByRole("button", { name: "Update progress" }).first().click();
  await sleep(600);
  await page.getByRole("button", { name: "Add 1 to your total" }).first().click();
  await sleep(400);
  await page.getByRole("button", { name: "Add 1 to your total" }).first().click();
  await sleep(500);
  await page.getByTestId("goal-update-save").first().click();
  await sleep(1500);
  // Achieve: up to the target, then Mark complete.
  await page.getByRole("button", { name: "Update progress" }).first().click();
  await page.getByLabel("Your new total").first().fill("10");
  await sleep(500);
  await page.getByTestId("goal-update-save").first().click();
  await sleep(1400);
  await page.getByTestId("goal-focus-complete").click();
  await sleep(2600);
  await page.getByTestId("goal-celebration").getByRole("button", { name: "See your achievements" }).click();
  await sleep(2400);
  await ctx.close();
  const files = readdirSync(dir).filter((f) => f.endsWith(".webm"));
  mkdirSync(join(OUT, "video"), { recursive: true });
  if (files[0]) renameSync(join(dir, files[0]), join(OUT, "video", `beginner-journey-${suffix}.webm`));
}

async function main() {
  await serve();
  const browser = await chromium.launch();
  try {
    if (wants("states"))
      for (const [suffix, opts] of [
        ["desktop", DESKTOP],
        ["phone", PHONE],
      ]) {
        process.stdout.write(`• states ${suffix} … `);
        await states(browser, suffix, opts);
        console.log("done");
      }
    if (wants("themes"))
      for (const [suffix, opts] of [
        ["desktop", DESKTOP],
        ["phone", PHONE],
      ]) {
        process.stdout.write(`• themes ${suffix} … `);
        await themes(browser, suffix, opts);
        console.log("done");
      }
    if (wants("widths")) {
      process.stdout.write("• widths … ");
      await widths(browser);
      console.log("done");
    }
    if (wants("walkthrough")) {
      process.stdout.write("• walkthrough and reduced motion … ");
      await walkthrough(browser);
      console.log("done");
    }
    if (wants("video"))
      for (const [suffix, opts] of [
        ["desktop", DESKTOP],
        ["phone", { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }],
      ]) {
        process.stdout.write(`• video ${suffix} … `);
        await video(browser, suffix, opts);
        console.log("done");
      }
  } finally {
    mkdirSync(OUT, { recursive: true });
    if (Object.keys(measurements.states).length) writeFileSync(join(OUT, "measurements.json"), JSON.stringify(measurements, null, 2));
    writeFileSync(join(OUT, `checks${ONLY ? `-${ONLY.join("-")}` : ""}.json`), JSON.stringify(checks, null, 2));
    const bad = [...checks.fit.filter((c) => !c.ok), ...checks.reach.filter((c) => !c.ok)];
    console.log(`fit ${checks.fit.filter((c) => c.ok).length}/${checks.fit.length}, reach ${checks.reach.filter((c) => c.ok).length}/${checks.reach.length}, page errors ${checks.errors.length}`);
    if (bad.length) console.log(JSON.stringify(bad, null, 1));
    if (checks.errors.length) console.log(checks.errors.slice(0, 10).join("\n"));
    await browser.close();
    stopAll();
  }
}

main().catch((e) => {
  console.error(e);
  stopAll();
  process.exit(1);
});
