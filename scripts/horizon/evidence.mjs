#!/usr/bin/env node
/**
 * PROJECT HORIZON — the "after" evidence.
 *
 * The regenerated Roadmap in a local build, served against the mock
 * Supabase (nothing leaves this machine): a throwaway synthetic account for
 * the first visit, the Planning Studio, Finish, the three workspaces, carry
 * forward, the review, save failure and My plans; the interactive demo's
 * month and week for a populated Roadmap. Saves into
 * docs/horizon/evidence/after:
 *
 *   *.jpg / *.png        every state, at 1440×900 and 390×844
 *   themes/*.jpg         the Journey, My plans, a week and the Studio in all four themes, computer and phone
 *   widths/*.jpg         the Journey, a week and the Studio from 320 to 1920 px wide, and short screens
 *   finish-*ms-*.png     the Finish transition, frame by frame
 *   video/*.webm         the beginner's journey (open, plan a week, add work, Finish, find it, tick it, review)
 *   checks.json          fit (nothing scrolls sideways) and reach (the main action in view and uncovered)
 *   metrics.json         controls on screen and page lengths, per view (as the "before" metrics)
 *
 *     node scripts/horizon/evidence.mjs            # against the last build
 *     node scripts/horizon/evidence.mjs --only=states,themes
 */
import { chromium } from "playwright";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { enterDemo, pickTheme, root, serve, shooter, stopAll, waitFor } from "../flow/lib.mjs";
import { APP, DESKTOP, PHONE, hideDemoGuide, newContext, signInUi, signUpApi, sleep } from "./lib.mjs";

const ONLY = process.argv.find((a) => a.startsWith("--only="))?.slice(7).split(",") ?? null;
const wants = (p) => !ONLY || ONLY.includes(p);
const OUT = join(root, "docs/horizon/evidence/after");
const shot = shooter("../../horizon/evidence/after");
const themeShot = shooter("../../horizon/evidence/after/themes");
const widthShot = shooter("../../horizon/evidence/after/widths");
const RUN = Date.now().toString(36);
const THEMES = ["Lavender", "Light", "Dark", "Crimson Liquid Glass"];
const WIDTHS = [320, 375, 390, 430, 768, 1024, 1280, 1440, 1920];
const heightOf = (w) => (w < 600 ? 844 : w < 1200 ? 1024 : w < 1600 ? 900 : 1080);
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-");
const checks = { generated: new Date().toISOString(), fit: [], reach: [], errors: [] };
const metrics = { generated: new Date().toISOString(), views: {} };

const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const addDays = (s, n) => {
  const [y, m, d] = s.split("-").map(Number);
  return iso(new Date(y, m - 1, d + n));
};
const TODAY = iso(new Date());
const THIS_WEEK = (() => {
  const [y, m, d] = TODAY.split("-").map(Number);
  return addDays(TODAY, -((new Date(y, m - 1, d).getDay() + 6) % 7));
})();
const LAST_WEEK = addDays(THIS_WEEK, -7);

function watch(page, label) {
  page.on("pageerror", (e) => checks.errors.push(`${label}: ${e.message}`));
}

async function fit(page, label) {
  const f = await page.evaluate(() => {
    const main = document.querySelector("main");
    // With a dialog open, the dialog is what's on screen; the page behind it is held still.
    const scope = document.querySelector('[role="dialog"]') ?? main;
    const sideways = [...(scope?.querySelectorAll("*") ?? [])]
      .filter((el) => {
        const s = getComputedStyle(el);
        return el.clientWidth > 1 && el.scrollWidth > el.clientWidth + 1 && s.overflowX !== "visible" && s.textOverflow !== "ellipsis" && !el.matches("textarea, input, select") && !el.closest(".sr-only") && !el.closest('.progress-track, [role="progressbar"]') && s.webkitLineClamp === "none";
      })
      .map((el) => `${el.tagName.toLowerCase()}.${String(el.className).split(" ")[0]}`);
    return { doc: document.documentElement.scrollWidth, vw: window.innerWidth, main: main ? main.scrollWidth - main.clientWidth : 0, sideways };
  });
  const ok = f.doc <= f.vw + 1 && f.main <= 1 && !f.sideways.length;
  checks.fit.push(ok ? { label, ok } : { label, ok, ...f });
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

/** Controls on screen, and how many screens the view runs to (the same reading as the "before" metrics). */
async function measure(page, name) {
  metrics.views[name] = await page.evaluate(() => {
    const main = document.querySelector("main");
    const visible = (el) => {
      const r = el.getBoundingClientRect();
      const s = getComputedStyle(el);
      return r.width > 0 && r.height > 0 && s.visibility !== "hidden" && s.display !== "none";
    };
    const all = [...(main?.querySelectorAll("button, a[href], input, select, textarea, [role=radio], [role=checkbox]") ?? [])].filter(visible);
    return { controls: all.length, scrollHeight: main?.scrollHeight ?? 0, viewport: innerHeight, screens: Math.round(((main?.scrollHeight ?? 0) / innerHeight) * 10) / 10 };
  });
}

/** The whole view in one picture: the page made as tall as its content, then put back. */
async function fullShot(page, name, out = shot) {
  const size = page.viewportSize();
  const h = await page.evaluate(() => (document.querySelector("main")?.scrollHeight ?? innerHeight) + (innerHeight - (document.querySelector("main")?.clientHeight ?? innerHeight)));
  await page.setViewportSize({ width: size.width, height: Math.min(Math.max(h, size.height), 9000) });
  await sleep(500);
  await out(page, name);
  await page.setViewportSize(size);
  await sleep(250);
}

const top = (page) => page.locator("main").evaluate((m) => m.scrollTo({ top: 0 }));

async function account(browser, opts, name) {
  const who = await signUpApi(name, `horizon-${slug(name)}-${RUN}-${Math.random().toString(36).slice(2, 7)}@example.com`);
  const ctx = await newContext(browser, opts);
  const page = await ctx.newPage();
  await signInUi(page, who, "/roadmap");
  await page.getByTestId("horizon-journey").waitFor({ timeout: 20_000 });
  return { ctx, page, who };
}

async function demo(browser, opts, path = "/roadmap") {
  const ctx = await newContext(browser, opts);
  const page = await ctx.newPage();
  await enterDemo(page);
  await hideDemoGuide(page);
  await page.goto(`${APP}${path}`);
  await page.locator("[data-testid^='horizon-']").first().waitFor({ timeout: 20_000 });
  await hideDemoGuide(page);
  return { ctx, page };
}

/* ── every state ────────────────────────────────────────────── */

async function states(browser, suffix, opts) {
  const { ctx, page } = await account(browser, opts, `Meera ${suffix}`);
  watch(page, `account ${suffix}`);
  // 01 The first visit.
  await page.getByTestId("horizon-empty").waitFor();
  await sleep(1600);
  await shot(page, `01-empty-${suffix}`);
  await fit(page, `empty ${suffix}`);
  await measure(page, `empty-${suffix}`);
  await reach(page, `Create my first plan in view (${suffix})`, "horizon-first-plan");
  await fullShot(page, `01-empty-full-${suffix}`);

  // 02–06 The Planning Studio, step by step.
  await page.getByTestId("horizon-first-plan").click();
  await page.getByTestId("horizon-studio").waitFor();
  await sleep(500);
  await shot(page, `02-studio-direction-${suffix}`);
  await measure(page, `studio-direction-${suffix}`);
  await page.getByTestId("horizon-level-week").click();
  await sleep(500);
  await shot(page, `03-period-selection-${suffix}`);
  await fit(page, `period selection ${suffix}`);
  await reach(page, `Finish planning in view at step 1 (${suffix})`, "horizon-finish");
  await fullShot(page, `03-period-selection-full-${suffix}`);
  await page.getByTestId("horizon-step-next").click();
  await page.getByTestId("horizon-step-1").waitFor();
  await sleep(400);
  await shot(page, `04-intention-${suffix}`);
  await page.getByTestId("horizon-title").fill("Finish five chapters of Modern History");
  await page.getByTestId("horizon-focus").fill("The Revolt of 1857 to the Gandhian Era, with notes as I go.");
  await page.getByTestId("horizon-step-next").click();
  await page.getByTestId("horizon-step-2").waitFor();
  await page.getByTestId("horizon-add-activity").click();
  for (const [i, a] of ["Read chapter 1: the Revolt of 1857", "Make revision notes", "Solve 25 practice questions"].entries()) {
    await page.keyboard.type(a);
    if (i < 2) await page.keyboard.press("Enter");
  }
  await page.getByTestId("horizon-add-milestone").click();
  await page.keyboard.type("Chapter test on Sunday");
  await sleep(400);
  await shot(page, `05-activities-${suffix}`);
  await fit(page, `activities ${suffix}`);
  await fullShot(page, `05-activities-full-${suffix}`);
  await page.getByTestId("horizon-step-next").click();
  await page.getByTestId("horizon-step-3").waitFor();
  await sleep(450);
  await shot(page, `06-review-step-${suffix}`);
  await fit(page, `review step ${suffix}`);
  await fullShot(page, `06-review-step-full-${suffix}`);

  // 07 Finish: the transition, frame by frame, and where it lands.
  await page.getByTestId("horizon-finish").click();
  const t0 = Date.now();
  for (const ms of [80, 300, 700, 1300]) {
    await sleep(Math.max(0, ms - (Date.now() - t0)));
    await page.screenshot({ path: join(OUT, `07-finish-${String(ms).padStart(4, "0")}ms-${suffix}.png`) });
  }
  await waitFor("Synced", async () => (await page.getByTestId("horizon-finished-save-text").innerText()) === "Synced", 20_000).catch(() => undefined);
  await sleep(300);
  await shot(page, `08-returned-journey-${suffix}`);
  await fit(page, `returned journey ${suffix}`);
  await fullShot(page, `08-returned-journey-full-${suffix}`);

  // 09–10 The week to work through, and a tick.
  await page.getByTestId("horizon-open-plan").click();
  await page.getByTestId("horizon-workspace").waitFor();
  await sleep(900);
  await shot(page, `09-week-workspace-${suffix}`);
  await fit(page, `week workspace ${suffix}`);
  await measure(page, `week-created-${suffix}`);
  await fullShot(page, `09-week-workspace-full-${suffix}`);
  const tick = page.getByRole("button", { name: "Mark “Read chapter 1: the Revolt of 1857” complete" });
  await tick.scrollIntoViewIfNeeded();
  await tick.click();
  await sleep(160);
  await shot(page, `10-activity-completing-${suffix}`);
  await sleep(900);
  await shot(page, `10-activity-completed-${suffix}`);
  await page.getByRole("button", { name: "Make revision notes", exact: true }).click();
  await sleep(350);
  await shot(page, `10-activity-details-${suffix}`);

  // 11–12 A year with its months, and this month inside it.
  await page.goto(`${APP}/roadmap?new=year&year=${TODAY.slice(0, 4)}`);
  await page.getByTestId("horizon-studio").waitFor();
  await page.getByTestId("horizon-title").fill("My preparation year");
  await page.getByTestId("horizon-focus").fill("Foundation first, then Prelims practice, then answer writing.");
  await page.getByRole("button", { name: "Add an objective" }).click();
  await page.keyboard.type("Complete the preparation foundation");
  await page.keyboard.press("Enter");
  await page.keyboard.type("Finish the optional subject syllabus");
  await page.getByTestId("horizon-step-next").click();
  await page.getByTestId("horizon-add-milestone").click();
  await page.keyboard.type("First full-length mock");
  const kids = page.getByTestId("horizon-option-children");
  if (await kids.count()) await kids.getByRole("checkbox").check();
  await page.getByTestId("horizon-step-next").click();
  await page.getByTestId("horizon-finish-bottom").click();
  await page.getByTestId("horizon-finished").waitFor();
  await page.getByTestId("horizon-open-plan").click();
  await page.getByTestId("horizon-workspace").waitFor();
  await sleep(1000);
  await shot(page, `11-year-workspace-${suffix}`);
  await fit(page, `year workspace ${suffix}`);
  await measure(page, `year-view-${suffix}`);
  await fullShot(page, `11-year-workspace-full-${suffix}`);
  const thisMonth = page.getByTestId("horizon-path").locator('[data-when="current"] [data-testid="horizon-checkpoint"]').first();
  if (await thisMonth.count()) {
    await thisMonth.click();
    await page.getByTestId("horizon-workspace").waitFor();
    // The week planned first stands alone: put it in this month, so the Journey can draw the road through.
    await sleep(700);
    await shot(page, `12-month-workspace-${suffix}`);
    await fit(page, `month workspace ${suffix}`);
    await fullShot(page, `12-month-workspace-full-${suffix}`);
  }
  await page.goto(`${APP}/roadmap`);
  await page.getByTestId("horizon-now-week").click();
  await page.getByTestId("horizon-workspace").waitFor();
  const add = page.getByRole("button", { name: /^Add it to / });
  if (await add.count()) await add.click();
  await page.goto(`${APP}/roadmap`);
  await page.getByTestId("horizon-journey").waitFor();
  await sleep(1500);
  await shot(page, `13-journey-nested-${suffix}`);
  await page.getByTestId("horizon-journey-art").screenshot({ path: join(OUT, `13-living-journey-${suffix}.png`) });
  await fullShot(page, `13-journey-nested-full-${suffix}`);

  // 14–15 Carrying unfinished work forward.
  await page.goto(`${APP}/roadmap?new=week&start=${LAST_WEEK}`);
  await page.getByTestId("horizon-studio").waitFor();
  await page.getByTestId("horizon-title").fill("Ancient History, part one");
  await page.getByTestId("horizon-step-next").click();
  await page.getByTestId("horizon-add-activity").click();
  for (const [i, a] of ["Read the Harappan chapter", "Notes on the Mauryas", "Map work: Ashoka's edicts"].entries()) {
    await page.keyboard.type(a);
    if (i < 2) await page.keyboard.press("Enter");
  }
  await page.getByTestId("horizon-finish").click();
  await page.getByTestId("horizon-finished").waitFor();
  await page.getByTestId("horizon-open-plan").click();
  await page.getByTestId("horizon-workspace").waitFor();
  await page.getByRole("button", { name: "Mark “Read the Harappan chapter” complete" }).click();
  await top(page);
  await sleep(300);
  await shot(page, `14-ended-week-${suffix}`);
  await page.getByRole("button", { name: "Carry unfinished forward" }).click();
  await page.getByRole("dialog", { name: "Carry work forward" }).waitFor();
  await sleep(450);
  await shot(page, `14-carry-${suffix}`);
  await fit(page, `carry ${suffix}`);
  await page.getByRole("dialog", { name: "Carry work forward" }).getByRole("checkbox", { name: /Map work/ }).uncheck();
  await page.getByTestId("horizon-carry-run").click();
  await page.getByTestId("horizon-carry-result").waitFor();
  await sleep(350);
  await shot(page, `15-carry-done-${suffix}`);
  await page.getByRole("dialog", { name: "Carry work forward" }).getByRole("button", { name: "Close" }).last().click();

  // 16–17 The review.
  await page.getByTestId("horizon-open-review").click();
  await page.getByTestId("horizon-review").waitFor();
  await page.getByTestId("horizon-went-well").fill("Read the Harappan chapter on the first day.");
  await page.getByTestId("horizon-improve").fill("Start the map work earlier.");
  await page.getByTestId("horizon-next-priorities").fill("The Mauryas, then the Guptas.");
  await sleep(400);
  await shot(page, `16-review-${suffix}`);
  await fit(page, `review ${suffix}`);
  await measure(page, `review-${suffix}`);
  await fullShot(page, `16-review-full-${suffix}`);
  await page.getByTestId("horizon-finish-review").click();
  await page.getByTestId("horizon-workspace").waitFor();
  await sleep(700);
  await shot(page, `17-review-finished-${suffix}`);

  // 18–19 A browser that refuses to store, and the way back.
  await page.goto(`${APP}/roadmap?new=week&start=${addDays(THIS_WEEK, 7)}`);
  await page.getByTestId("horizon-studio").waitFor();
  await page.getByTestId("horizon-title").fill("Polity: Parliament and the courts");
  await page.evaluate(() => (window.__failStore = true));
  await page.getByTestId("horizon-finish").click();
  await page.getByTestId("horizon-studio-failure").waitFor();
  await sleep(350);
  await shot(page, `18-save-failure-${suffix}`);
  await fit(page, `save failure ${suffix}`);
  await page.evaluate(() => (window.__failStore = false));
  await page.getByTestId("horizon-retry").click();
  await page.getByTestId("horizon-finished").waitFor();
  await sleep(500);
  await shot(page, `19-save-recovered-${suffix}`);

  // 20–22 My plans: the library, search and filters, archived.
  await page.getByTestId("horizon-my-plans").click();
  await page.getByTestId("horizon-library").waitFor();
  await sleep(700);
  await shot(page, `20-library-${suffix}`);
  await fit(page, `library ${suffix}`);
  await fullShot(page, `20-library-full-${suffix}`);
  await page.getByTestId("horizon-search").fill("chapter");
  await page.getByTestId("horizon-filters-toggle").click();
  await page.getByLabel("Status").selectOption("completed");
  await sleep(500);
  await shot(page, `21-search-filters-${suffix}`);
  await fit(page, `search and filters ${suffix}`);
  await measure(page, `find-${suffix}`);
  await page.getByTestId("horizon-clear-filters").click();
  await page.getByTestId("horizon-search").fill("");
  await page.getByTestId("horizon-filters-toggle").click();
  // The year itself (its months mention it too).
  const year = page.locator('[data-testid="horizon-plan-row"][data-plan-id^="yr"]').filter({ hasText: "My preparation year" }).first();
  const id = await year.getAttribute("data-plan-id");
  await page.getByTestId(`horizon-more-${id}`).click();
  await sleep(300);
  await shot(page, `22-plan-more-${suffix}`);
  await page.getByTestId(`horizon-more-${id}-archive`).click();
  await page.getByTestId("horizon-show-archived").click();
  await page.getByTestId("horizon-section-archived").scrollIntoViewIfNeeded();
  await sleep(500);
  await shot(page, `22-archived-${suffix}`);

  // 23 The walkthrough, on its own sample plan.
  await page.goto(`${APP}/roadmap`);
  await page.getByTestId("horizon-journey").waitFor();
  await page.locator("main").getByRole("button", { name: /^How to fill/ }).click();
  const walk = page.locator(".walk-root").first();
  await walk.waitFor();
  await sleep(4200);
  await shot(page, `23-walkthrough-${suffix}`);
  await sleep(5200);
  await shot(page, `23-walkthrough-later-${suffix}`);
  await page.keyboard.press("Escape");
  await ctx.close();

  // 24–29 A populated Roadmap: the demo's month and week.
  const d = await demo(browser, opts);
  watch(d.page, `demo ${suffix}`);
  await sleep(1600);
  await shot(d.page, `24-journey-demo-${suffix}`);
  await fit(d.page, `demo journey ${suffix}`);
  await measure(d.page, `overview-demo-${suffix}`);
  await reach(d.page, `Your next step's action in view (${suffix})`, "horizon-next-action");
  await fullShot(d.page, `24-journey-demo-full-${suffix}`);
  await d.page.getByTestId("horizon-journey-art").screenshot({ path: join(OUT, `25-living-journey-demo-${suffix}.png`) });
  await d.page.goto(`${APP}/roadmap?tab=plans`);
  await d.page.getByTestId("horizon-library").waitFor();
  await hideDemoGuide(d.page);
  await sleep(500);
  await shot(d.page, `26-library-demo-${suffix}`);
  await d.page.goto(`${APP}/roadmap?plan=wk-sample`);
  await d.page.getByTestId("horizon-workspace").waitFor();
  await hideDemoGuide(d.page);
  await sleep(900);
  await shot(d.page, `27-week-demo-${suffix}`);
  await fit(d.page, `demo week ${suffix}`);
  await measure(d.page, `week-view-${suffix}`);
  await fullShot(d.page, `27-week-demo-full-${suffix}`);
  await d.page.getByTestId("horizon-path-card").screenshot({ path: join(OUT, `27-horizon-path-week-${suffix}.png`) });
  await d.page.goto(`${APP}/roadmap?plan=mo-sample`);
  await d.page.getByTestId("horizon-workspace").waitFor();
  await hideDemoGuide(d.page);
  await sleep(900);
  await shot(d.page, `28-month-demo-${suffix}`);
  await fit(d.page, `demo month ${suffix}`);
  await measure(d.page, `month-view-${suffix}`);
  await fullShot(d.page, `28-month-demo-full-${suffix}`);
  await d.page.getByTestId("horizon-path-card").screenshot({ path: join(OUT, `28-horizon-path-month-${suffix}.png`) });
  await d.page.goto(`${APP}/roadmap?plan=wk-sample&view=review`);
  await d.page.getByTestId("horizon-review").waitFor();
  await hideDemoGuide(d.page);
  await sleep(600);
  await shot(d.page, `29-review-demo-${suffix}`);
  await fit(d.page, `demo review ${suffix}`);
  await d.ctx.close();
}

/* ── themes and widths ──────────────────────────────────────── */

async function themes(browser) {
  for (const [suffix, size] of [
    ["desktop", { width: 1440, height: 900 }],
    ["phone", { width: 390, height: 844 }],
  ]) {
    for (const theme of THEMES) {
      const { ctx, page } = await demo(browser, DESKTOP);
      watch(page, `theme ${theme}`);
      // The demo keeps its theme in the page, not on disk: chosen here, after the Roadmap has loaded.
      await pickTheme(page, theme);
      await page.mouse.move(2, 2);
      if (suffix === "phone") await page.setViewportSize(size);
      const name = slug(theme);
      const go = async (path, testId) => {
        // As the Roadmap itself moves on: a fresh entry (without Next's own state, so its router follows the address).
        await page.evaluate((href) => {
          window.history.pushState({ horizon: (window.history.state?.horizon ?? 0) + 1 }, "", href);
        }, path);
        await page.getByTestId(testId).waitFor();
        await sleep(1100);
      };
      await sleep(1500);
      await themeShot(page, `journey-${name}-${suffix}`);
      await fit(page, `theme ${theme}: journey ${suffix}`);
      await go("/roadmap?tab=plans", "horizon-library");
      await themeShot(page, `library-${name}-${suffix}`);
      await fit(page, `theme ${theme}: library ${suffix}`);
      await go("/roadmap?plan=wk-sample", "horizon-workspace");
      await themeShot(page, `week-${name}-${suffix}`);
      await fit(page, `theme ${theme}: week ${suffix}`);
      await go("/roadmap?plan=mo-sample", "horizon-workspace");
      await themeShot(page, `month-${name}-${suffix}`);
      await go("/roadmap?new=any", "horizon-studio");
      await page.getByTestId("horizon-level-month").click();
      await sleep(500);
      await themeShot(page, `studio-${name}-${suffix}`);
      await fit(page, `theme ${theme}: studio ${suffix}`);
      await go("/roadmap?plan=wk-sample&view=review", "horizon-review");
      await themeShot(page, `review-${name}-${suffix}`);
      await ctx.close();
    }
  }
}

async function widths(browser) {
  const { ctx, page } = await demo(browser, DESKTOP);
  watch(page, "widths");
  for (const w of WIDTHS) {
    await page.setViewportSize({ width: w, height: heightOf(w) });
    await sleep(450);
    await widthShot(page, `journey-${w}`);
    await fit(page, `journey at ${w}`);
  }
  await page.goto(`${APP}/roadmap?plan=wk-sample`);
  await page.getByTestId("horizon-workspace").waitFor();
  await hideDemoGuide(page);
  for (const w of WIDTHS) {
    await page.setViewportSize({ width: w, height: heightOf(w) });
    await sleep(450);
    await widthShot(page, `week-${w}`);
    await fit(page, `week at ${w}`);
  }
  await page.goto(`${APP}/roadmap?new=week&start=${addDays(THIS_WEEK, 14)}`);
  await page.getByTestId("horizon-studio").waitFor();
  await hideDemoGuide(page);
  await page.getByTestId("horizon-step-next").click();
  await page.getByTestId("horizon-add-activity").click();
  for (let i = 0; i < 12; i++) {
    await page.keyboard.type(`Activity ${i + 1}: a chapter, its notes, then questions`);
    if (i < 11) await page.keyboard.press("Enter");
  }
  for (const [w, h] of [...WIDTHS.map((x) => [x, heightOf(x)]), [375, 667], [1280, 720], [844, 390]]) {
    await page.setViewportSize({ width: w, height: h });
    await sleep(400);
    await page.locator("main").evaluate((m) => m.scrollTo({ top: m.scrollHeight }));
    await sleep(300);
    await widthShot(page, `studio-${w}x${h}`);
    await fit(page, `studio at ${w}×${h}`);
    await reach(page, `Finish planning in view, scrolled to the end, at ${w}×${h}`, "horizon-finish");
  }
  await ctx.close();
}

/* ── the beginner's journey, on video ───────────────────────── */

async function journey(browser, name, opts) {
  const dir = join(root, ".echo-cache/horizon-video");
  mkdirSync(dir, { recursive: true });
  // Signed in first, off camera; the recording starts on the Roadmap.
  const { ctx: setup, page: first, who } = await account(browser, opts, `Asha ${name}`);
  void who;
  const state = await setup.storageState();
  await first.close();
  await setup.close();
  const size = { width: Math.round((opts.viewport.width * 0.75) / 2) * 2, height: Math.round((opts.viewport.height * 0.75) / 2) * 2 };
  const ctx = await newContext(browser, { ...opts, storageState: state, recordVideo: { dir, size } });
  const page = await ctx.newPage();
  watch(page, `video ${name}`);
  // 1–2 Open the Roadmap, and see the journey.
  await page.goto(`${APP}/roadmap`);
  await page.getByTestId("horizon-journey").waitFor({ timeout: 30_000 });
  await sleep(2600);
  // 3 Plan a week.
  await page.getByTestId("horizon-first-plan").click();
  await page.getByTestId("horizon-studio").waitFor();
  await sleep(900);
  await page.getByTestId("horizon-level-week").click();
  await sleep(1100);
  await page.getByTestId("horizon-step-next").click();
  await sleep(500);
  await page.getByTestId("horizon-title").pressSequentially("Finish five chapters of Modern History", { delay: 26 });
  await sleep(500);
  await page.getByTestId("horizon-step-next").click();
  await sleep(500);
  // 4 Add a basic activity.
  await page.getByTestId("horizon-add-activity").click();
  await page.keyboard.type("Read chapter 1", { delay: 40 });
  await page.keyboard.press("Enter");
  await page.keyboard.type("Make revision notes", { delay: 40 });
  await sleep(700);
  await page.getByTestId("horizon-step-next").click();
  await sleep(1600);
  // 5 Finish.
  await page.getByTestId("horizon-finish-bottom").click();
  await page.getByTestId("horizon-finished").waitFor();
  await sleep(2600);
  // 6 Find it again in My plans.
  await page.getByTestId("horizon-my-plans").click();
  await page.getByTestId("horizon-library").waitFor();
  await sleep(1600);
  await page.getByTestId("horizon-plan-row").first().click();
  await page.getByTestId("horizon-workspace").waitFor();
  await sleep(1400);
  // 7–8 Tick an activity, and see the progress.
  const tick = page.getByRole("button", { name: "Mark “Read chapter 1” complete" });
  await tick.scrollIntoViewIfNeeded();
  await sleep(500);
  await tick.click();
  await sleep(1400);
  await page.locator("main").evaluate((m) => m.scrollTo({ top: 0, behavior: "smooth" }));
  await sleep(1400);
  // 9 Review the week.
  await page.getByTestId("horizon-open-review").click();
  await page.getByTestId("horizon-review").waitFor();
  await sleep(1600);
  await page.getByTestId("horizon-went-well").pressSequentially("Started on the first day.", { delay: 30 });
  await sleep(500);
  await page.getByTestId("horizon-finish-review").click();
  await page.getByTestId("horizon-workspace").waitFor();
  await sleep(2600);
  const video = page.video();
  await ctx.close();
  mkdirSync(join(OUT, "video"), { recursive: true });
  await video.saveAs(join(OUT, "video", `${name}.webm`));
  await video.delete();
}

async function part(name, fn) {
  if (!wants(name)) return;
  process.stdout.write(`• ${name} … `);
  const t = Date.now();
  try {
    await fn();
    console.log(`done (${Math.round((Date.now() - t) / 1000)} s)`);
  } catch (e) {
    console.log("✗");
    console.error(e.stack ?? e);
    checks.errors.push(`${name}: ${String(e.message).split("\n")[0]}`);
    process.exitCode = 1;
  }
}

async function main() {
  mkdirSync(OUT, { recursive: true });
  await serve();
  const browser = await chromium.launch();
  try {
    await part("states", async () => {
      await states(browser, "desktop", DESKTOP);
      await states(browser, "phone", PHONE);
    });
    await part("themes", () => themes(browser));
    await part("widths", () => widths(browser));
    await part("video", async () => {
      await journey(browser, "beginner-journey-desktop", { viewport: { width: 1280, height: 800 } });
      await journey(browser, "beginner-journey-phone", { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    });
  } finally {
    await browser.close();
    stopAll();
  }
  const keep = (a, b) => [...(a ?? []).filter((x) => !b.some((y) => y.label === x.label)), ...b];
  const file = join(OUT, "checks.json");
  const last = ONLY && existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : null;
  writeFileSync(file, `${JSON.stringify(last ? { ...checks, fit: keep(last.fit, checks.fit), reach: keep(last.reach, checks.reach) } : checks, null, 2)}\n`);
  const mfile = join(OUT, "metrics.json");
  const lastM = ONLY && existsSync(mfile) ? JSON.parse(readFileSync(mfile, "utf8")) : null;
  writeFileSync(mfile, `${JSON.stringify({ ...metrics, views: { ...(lastM?.views ?? {}), ...metrics.views } }, null, 2)}\n`);
  const bad = [...checks.fit.filter((f) => !f.ok), ...checks.reach.filter((r) => !r.ok)];
  console.log(`\nfit ${checks.fit.filter((f) => f.ok).length}/${checks.fit.length}, reach ${checks.reach.filter((r) => r.ok).length}/${checks.reach.length}, page errors ${checks.errors.length}`);
  for (const b of bad) console.log(`  ✗ ${JSON.stringify(b)}`);
  for (const e of checks.errors) console.log(`  ✗ ${e}`);
}

main().catch((e) => {
  console.error(e);
  stopAll();
  process.exit(1);
});
