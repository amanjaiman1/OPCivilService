#!/usr/bin/env node
/**
 * PROJECT SOLACE — the "after" evidence.
 *
 * The redesigned Personal Diary in a local build, served against the mock
 * Supabase (nothing leaves this machine): the interactive demo's sample
 * entries for the library, reading and writing, and throwaway synthetic
 * accounts for the empty diary, attachments and the sync states. Saves into
 * docs/solace/evidence/after:
 *
 *   *.jpg               every state, at 1440×900 and 390×844
 *   themes/*.jpg        library, reading and writing in all four themes, computer and phone
 *   widths/*.jpg        library and writing from 320 to 1920 px wide, and short screens
 *   finish-*.png        the Finish transition, frame by frame
 *   video/*.webm        the beginner's journey (open, write, autosave, Finish, reopen, edit)
 *   checks.json         fit (nothing scrolls sideways) and reach (Finish and Write in view)
 *
 *     node scripts/solace/evidence.mjs            # against the last build
 *     node scripts/solace/evidence.mjs --only=states,themes
 */
import { chromium } from "playwright";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { enterDemo, newContext as flowContext, pickTheme, root, serve, shooter, stopAll, waitFor } from "../flow/lib.mjs";
import { APP, hideDemoGuide, openDiary, signInUi, signUpApi, sleep, textFile } from "./lib.mjs";

const ONLY = process.argv.find((a) => a.startsWith("--only="))?.slice(7).split(",") ?? null;
const wants = (p) => !ONLY || ONLY.includes(p);
const OUT = join(root, "docs/solace/evidence/after");
const shot = shooter("../../solace/evidence/after");
const themeShot = shooter("../../solace/evidence/after/themes");
const widthShot = shooter("../../solace/evidence/after/widths");
const RUN = Date.now().toString(36);

const DESKTOP = { viewport: { width: 1440, height: 900 } };
const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 };
const THEMES = ["Lavender", "Light", "Dark", "Crimson Liquid Glass"];
const WIDTHS = [320, 375, 390, 430, 768, 1024, 1280, 1440, 1920];
const heightOf = (w) => (w < 600 ? 844 : w < 1200 ? 1024 : w < 1600 ? 900 : 1080);
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-");
const checks = { generated: new Date().toISOString(), fit: [], reach: [], errors: [] };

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
  const f = await page.evaluate(() => {
    const main = document.querySelector("main");
    const sideways = [...(main?.querySelectorAll("*") ?? [])]
      .filter((el) => {
        const s = getComputedStyle(el);
        return el.clientWidth > 1 && el.scrollWidth > el.clientWidth + 1 && s.overflowX !== "visible" && s.textOverflow !== "ellipsis" && !el.matches("textarea, input") && !el.closest(".sr-only") && s.webkitLineClamp === "none";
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
      // On top, not under something else (a sticky bar, the dock).
      const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return Boolean(hit && (hit === x || x.contains(hit)));
    }));
  checks.reach.push({ label, ok });
}

const writing = (p) => p.getByTestId("diary-writing");
const library = (p) => p.getByTestId("diary-library");

async function demoDiary(browser, opts) {
  const ctx = await newContext(browser, opts);
  const page = await ctx.newPage();
  await enterDemo(page);
  await hideDemoGuide(page);
  await page.goto(`${APP}/diary`);
  await openDiary(page);
  await hideDemoGuide(page);
  return { ctx, page };
}

async function accountDiary(browser, opts, name) {
  const who = await signUpApi(name, `solace-${slug(name)}-${RUN}-${Math.random().toString(36).slice(2, 7)}@example.com`);
  const ctx = await newContext(browser, opts);
  const page = await ctx.newPage();
  await signInUi(page, who, "/diary");
  await openDiary(page);
  return { ctx, page, who };
}

/* ── every state ────────────────────────────────────────────── */

async function states(browser, suffix, opts) {
  // The empty diary, and attachments, in a fresh account.
  {
    const { ctx, page } = await accountDiary(browser, opts, `Meera ${suffix}`);
    watch(page, `account ${suffix}`);
    await page.getByTestId("diary-empty").waitFor();
    await sleep(1300);
    await shot(page, `01-empty-${suffix}`);
    await fit(page, `empty ${suffix}`);
    await reach(page, `Write your first entry in view (${suffix})`, "diary-write-first");
    await page.getByTestId("diary-write-first").click();
    await writing(page).waitFor();
    await page.getByTestId("diary-body").fill("First page. Nervous about the prelims, but writing it down helps.");
    await page.getByTestId("diary-extra-files").click();
    await page.getByTestId("attachment-input").setInputFiles([textFile("plan.txt", `Polity: chapters 4 to 6 ${RUN}\n`)]);
    await page.getByRole("button", { name: "Preview plan.txt" }).waitFor({ timeout: 20_000 });
    await sleep(2200);
    await shot(page, `11-attachments-${suffix}`);
    await fit(page, `attachments ${suffix}`);
    await waitFor("synced", async () => (await page.getByTestId("diary-save-text").innerText()) === "Synced", 25_000).catch(() => undefined);
    await shot(page, `09-synced-${suffix}`);
    // A browser that refuses to store: Couldn't save, the words kept, Try again.
    await page.evaluate(() => (window.__failStore = true));
    await page.getByTestId("diary-body").fill("First page. Nervous about the prelims, but writing it down helps. And this line won't store.");
    await page.getByTestId("diary-save-failed").waitFor({ timeout: 6000 });
    await sleep(300);
    await shot(page, `15-save-failure-${suffix}`);
    await fit(page, `save failure ${suffix}`);
    await page.evaluate(() => (window.__failStore = false));
    await page.getByTestId("diary-retry").click();
    await page.getByTestId("diary-save-failed").waitFor({ state: "detached" });
    await sleep(400);
    await shot(page, `16-save-recovered-${suffix}`);
    await page.getByTestId("diary-finish").click();
    await library(page).waitFor();
    await ctx.close();
  }

  // The demo's sample entries: the library, reading, writing.
  const { ctx, page } = await demoDiary(browser, opts);
  watch(page, `demo ${suffix}`);
  await sleep(1400);
  await shot(page, `02-library-${suffix}`);
  await fit(page, `library ${suffix}`);
  await reach(page, `Write a new entry in view (${suffix})`, "diary-write-new");
  await page.locator("main").evaluate((m) => m.scrollTo({ top: 520 }));
  await sleep(300);
  await shot(page, `03-entries-${suffix}`);

  // Reading, then pinning it from there.
  await page.locator("main").evaluate((m) => m.scrollTo({ top: 0 }));
  await page.getByTestId("diary-entry").nth(1).click();
  await page.getByTestId("diary-reading").waitFor();
  await sleep(500);
  await shot(page, `06-reading-${suffix}`);
  await fit(page, `reading ${suffix}`);
  await page.getByTestId("diary-more").click();
  await sleep(250);
  await shot(page, `07-reading-more-${suffix}`);
  await page.getByRole("button", { name: "Pin to the top" }).click();
  await page.getByTestId("diary-reading-back").click();
  await library(page).waitFor();
  await page.getByRole("heading", { name: "Your entries" }).scrollIntoViewIfNeeded();
  await sleep(400);
  await shot(page, `04-pinned-${suffix}`);

  // Search and filters.
  await page.getByTestId("diary-search").fill("week");
  await page.getByTestId("diary-filters-toggle").click();
  await page.getByTestId("diary-filters").getByRole("button", { name: "Pinned", exact: true }).click();
  await sleep(450);
  await page.getByTestId("diary-filters-toggle").scrollIntoViewIfNeeded();
  await shot(page, `05-search-filters-${suffix}`);
  await fit(page, `filters ${suffix}`);
  await page.getByTestId("diary-clear-filters").click();
  await page.getByTestId("diary-filters-toggle").click();

  // The calendar.
  await page.getByRole("radio", { name: "Calendar" }).or(page.getByRole("button", { name: "Calendar", exact: true })).first().click();
  await page.getByTestId("diary-calendar").waitFor();
  await page.getByTestId("diary-calendar").scrollIntoViewIfNeeded();
  await sleep(350);
  await shot(page, `05-calendar-${suffix}`);
  await fit(page, `calendar ${suffix}`);
  await page.getByRole("radio", { name: "Timeline" }).or(page.getByRole("button", { name: "Timeline", exact: true })).first().click();
  await sleep(350);
  await shot(page, `05-timeline-${suffix}`);
  await page.getByRole("radio", { name: "List" }).or(page.getByRole("button", { name: "List", exact: true })).first().click();

  // An existing entry, opened to edit.
  await page.locator("main").evaluate((m) => m.scrollTo({ top: 0 }));
  await page.getByTestId("diary-entry").nth(0).click();
  await page.getByTestId("diary-edit").click();
  await writing(page).waitFor();
  await sleep(450);
  await shot(page, `08-existing-entry-editor-${suffix}`);
  await fit(page, `existing editor ${suffix}`);
  await reach(page, `Finish in view, editing (${suffix})`, "diary-finish");
  await page.getByTestId("diary-back").click();
  await library(page).waitFor();

  // A new entry: blank, typing (Saving…), saved, distraction-free, the details.
  await page.getByTestId("diary-write-new").click();
  await writing(page).waitFor();
  await sleep(450);
  await shot(page, `08-new-entry-${suffix}`);
  await page.getByTestId("diary-title").fill("A quiet evening");
  await page.getByTestId("diary-body").fill("The revision plan finally feels possible.\n\nTomorrow: **Polity** in the morning, then a walk.");
  await sleep(200);
  await shot(page, `09-autosaving-${suffix}`);
  await sleep(1700);
  await shot(page, `10-saved-${suffix}`);
  await page.getByTestId("diary-extra-details").click();
  await sleep(300);
  await shot(page, `10-entry-details-${suffix}`);
  await page.getByTestId("diary-extra-prompts").click();
  await sleep(300);
  await shot(page, `10-inspiration-${suffix}`);
  await page.getByTestId("diary-extra-prompts").click();
  await page.getByTestId("diary-focus-toggle").click();
  await sleep(450);
  await shot(page, `12-distraction-free-${suffix}`);
  await fit(page, `distraction-free ${suffix}`);
  await reach(page, `Finish in view, distraction-free (${suffix})`, "diary-finish");
  await page.keyboard.press("Escape");

  // Finish: the transition, frame by frame, and the library it returns to.
  await page.getByTestId("diary-finish").click();
  const t0 = Date.now();
  for (const ms of [60, 260, 600, 1100]) {
    await sleep(Math.max(0, ms - (Date.now() - t0)));
    await page.screenshot({ path: join(OUT, `13-finish-${String(ms).padStart(4, "0")}ms-${suffix}.png`) });
  }
  await sleep(500);
  await shot(page, `14-returned-library-${suffix}`);
  await fit(page, `returned ${suffix}`);
  await ctx.close();
}

/* ── themes and widths ──────────────────────────────────────── */

async function themes(browser) {
  for (const [suffix, size] of [
    ["desktop", { width: 1440, height: 900 }],
    ["phone", { width: 390, height: 844 }],
  ]) {
    for (const theme of THEMES) {
      const ctx = await newContext(browser, DESKTOP);
      const page = await ctx.newPage();
      watch(page, `theme ${theme}`);
      await enterDemo(page);
      await hideDemoGuide(page);
      // The demo keeps its theme in the page, not on disk: chosen here, after the diary has loaded.
      await page.goto(`${APP}/diary`);
      await openDiary(page);
      await hideDemoGuide(page);
      await pickTheme(page, theme);
      await page.mouse.move(2, 2);
      if (suffix === "phone") await page.setViewportSize(size);
      await sleep(1400);
      const name = slug(theme);
      await themeShot(page, `library-${name}-${suffix}`);
      await fit(page, `theme ${theme}: library ${suffix}`);
      await page.getByTestId("diary-entry").first().click();
      await page.getByTestId("diary-reading").waitFor();
      await sleep(450);
      await themeShot(page, `reading-${name}-${suffix}`);
      await fit(page, `theme ${theme}: reading ${suffix}`);
      await page.getByTestId("diary-edit").click();
      await writing(page).waitFor();
      await page.getByTestId("diary-body").click();
      await page.keyboard.press("End");
      await page.keyboard.type(" Written again tonight.");
      await sleep(1900);
      await themeShot(page, `writing-${name}-${suffix}`);
      await fit(page, `theme ${theme}: writing ${suffix}`);
      await ctx.close();
    }
  }
}

async function widths(browser) {
  const { ctx, page } = await demoDiary(browser, DESKTOP);
  watch(page, "widths");
  for (const w of WIDTHS) {
    await page.setViewportSize({ width: w, height: heightOf(w) });
    await sleep(350);
    await widthShot(page, `library-${w}`);
    await fit(page, `library at ${w}`);
    await reach(page, `Write a new entry in view at ${w}×${heightOf(w)}`, "diary-write-new");
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.getByTestId("diary-write-new").click();
  await writing(page).waitFor();
  await page.getByTestId("diary-body").fill(Array.from({ length: 24 }, (_, i) => `Line ${i + 1}: the words keep going, and the page grows with them.`).join("\n"));
  for (const [w, h] of [...WIDTHS.map((x) => [x, heightOf(x)]), [375, 667], [1280, 720]]) {
    await page.setViewportSize({ width: w, height: h });
    await sleep(350);
    await page.locator("main").evaluate((m) => m.scrollTo({ top: m.scrollHeight }));
    await sleep(250);
    await widthShot(page, `writing-${w}x${h}`);
    await fit(page, `writing at ${w}×${h}`);
    await reach(page, `Finish in view, scrolled to the end, at ${w}×${h}`, "diary-finish");
  }
  await ctx.close();
}

/* ── the journey, on video ──────────────────────────────────── */

async function journey(browser, name, opts) {
  const dir = join(root, ".echo-cache/solace-video");
  mkdirSync(dir, { recursive: true });
  const size = { width: Math.round((opts.viewport.width * 0.75) / 2) * 2, height: Math.round((opts.viewport.height * 0.75) / 2) * 2 };
  const ctx = await newContext(browser, { ...opts, recordVideo: { dir, size } });
  const page = await ctx.newPage();
  watch(page, `video ${name}`);
  await enterDemo(page);
  await hideDemoGuide(page);
  // Open Diary.
  await page.goto(`${APP}/diary`);
  await openDiary(page);
  await hideDemoGuide(page);
  await sleep(1800);
  // Write.
  await page.getByTestId("diary-write-new").click();
  await writing(page).waitFor();
  await sleep(600);
  await page.getByTestId("diary-body").pressSequentially("The mock went better than I feared. Writing it down helps.", { delay: 28 });
  // Autosave.
  await sleep(2200);
  // Finish, and the saved entry.
  await page.getByTestId("diary-finish").click();
  await library(page).waitFor();
  await sleep(2600);
  // Reopen, Edit.
  await page.getByTestId("diary-entry").filter({ hasText: "The mock went better" }).first().click();
  await page.getByTestId("diary-reading").waitFor();
  await sleep(1600);
  await page.getByTestId("diary-edit").click();
  await writing(page).waitFor();
  await sleep(500);
  await page.getByTestId("diary-body").click();
  await page.keyboard.press("End");
  await page.keyboard.type(" Tomorrow, GS3.", { delay: 40 });
  await sleep(2000);
  await page.getByTestId("diary-finish").click();
  await library(page).waitFor();
  await sleep(2400);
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
  const file = join(OUT, "checks.json");
  const last = ONLY && existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : null;
  const keep = (a, b) => [...(a ?? []).filter((x) => !b.some((y) => y.label === x.label)), ...b];
  writeFileSync(file, `${JSON.stringify(last ? { ...checks, fit: keep(last.fit, checks.fit), reach: keep(last.reach, checks.reach) } : checks, null, 2)}\n`);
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
