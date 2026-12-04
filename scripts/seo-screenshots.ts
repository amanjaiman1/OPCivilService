#!/usr/bin/env -S npx tsx
/**
 * Product screenshots for the public site, taken from the real app running a
 * sample account. Every name and number in them is made up here; no real
 * person's data is ever used.
 *
 *     npx tsx scripts/seo-screenshots.ts --build   # builds against the mock Supabase, then shoots
 *     npx tsx scripts/seo-screenshots.ts           # reuses the last build (it must have Echo on, as --build does)
 *
 * It writes public/product/*.webp and the install dialog's public/screenshots/*.jpg.
 *
 * The sample account is built from the same seed the app gives a new account,
 * then restored through Settings → Data, exactly as a user would restore a
 * backup. Dates are relative to the day the script runs, so the screenshots
 * always look current. Echo and Focus Mode are shown as an account sees them
 * once the team has switched them on: the build offers Echo to accounts
 * (NEXT_PUBLIC_ECHO_MODE=on, as production does) and the mock's Platform
 * settings turn on typed Echo and Focus. Both are shot on a phone, as the home
 * page shows them: Echo at its review, before anything is saved; Focus four
 * minutes into a session. Each of those runs in a tab of its own, so neither
 * leaves a draft or a running session in the other pictures. Re-run after any
 * visible change to these pages.
 */

import { spawn, execFileSync, type ChildProcess } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium, type Browser, type BrowserContext, type Locator, type Page } from "playwright";
import { buildSampleChronicle } from "../src/lib/demo/sample-chronicle";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = join(root, "public", "product");
/**
 * The pictures in the browser's install dialog (`screenshots` in
 * public/manifest.webmanifest). Browsers only take JPEG or PNG there, and
 * every picture of one shape must have the same proportions, so these are
 * JPEG copies at fixed sizes. Change a size here and in the manifest together.
 */
const INSTALL_OUT = join(root, "public", "screenshots");
const INSTALL_SHOTS: Record<string, { width: number; height: number }> = {
  dashboard: { width: 1280, height: 800 },
  journal: { width: 1280, height: 800 },
  revision: { width: 1280, height: 800 },
  goals: { width: 1280, height: 800 },
  "dashboard-mobile": { width: 585, height: 1266 },
  "journal-entry-mobile": { width: 585, height: 1266 },
};
const APP = "http://localhost:3100";
const MOCK = "http://localhost:54321";
const PASSWORD = "sampleAccount2027";
const DESKTOP = { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1.5 };
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 1.5 };

/** What Meera tells Echo: one day's study, in her own words. */
const ECHO_WORDS = "Studied Polity for 2 hours, completed Fundamental Rights and revised Parliament.";

/* ── the sample account ──────────────────────────────────────── */

// Shared with the interactive demo (/demo), so both show the same made-up aspirant.
const sampleData = () => buildSampleChronicle(new Date());

/* ── servers ─────────────────────────────────────────────────── */

const mockEnv = Object.fromEntries(
  execFileSync("node", ["scripts/mock-supabase.mjs", "--print-env"], { cwd: root, encoding: "utf8" })
    .trim()
    .split("\n")
    .map((line) => line.split(/=(.*)/s).slice(0, 2)),
);
// Echo offered to signed-in accounts, as on production; Focus too.
const env = { ...process.env, ...mockEnv, NEXT_TELEMETRY_DISABLED: "1", MOCK_APP_URL: APP, NEXT_PUBLIC_ECHO_MODE: "on", NEXT_PUBLIC_FOCUS_MODE: "on" };
const children: ChildProcess[] = [];
function start(cmd: string, args: string[], ready: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { cwd: root, env, stdio: ["ignore", "pipe", "pipe"] });
    children.push(child);
    let out = "";
    const onData = (d: Buffer) => {
      out += d;
      if (out.includes(ready)) resolve();
    };
    child.stdout?.on("data", onData);
    child.stderr?.on("data", onData);
    child.on("exit", (code) => reject(new Error(`${cmd} exited (${code}):\n${out.slice(-1500)}`)));
  });
}

/** SQL as the database owner, like the Supabase SQL Editor. */
async function sql(query: string) {
  const res = await fetch(`${MOCK}/__mock/sql`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ sql: query }) });
  if (!res.ok) throw new Error(`SQL failed: ${await res.text()}`);
}

/* ── capture ─────────────────────────────────────────────────── */

/** PNG → WebP, encoded by the browser itself (no image library needed). */
async function toWebp(browser: Browser, png: Buffer, quality = 0.84): Promise<Buffer> {
  const page = await browser.newPage();
  const dataUrl = await page.evaluate(
    async ({ b64, q }) => {
      const img = new Image();
      img.src = `data:image/png;base64,${b64}`;
      await img.decode();
      const canvas = document.createElement("canvas");
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      canvas.getContext("2d")!.drawImage(img, 0, 0);
      return canvas.toDataURL("image/webp", q);
    },
    { b64: png.toString("base64"), q: quality },
  );
  await page.close();
  return Buffer.from(dataUrl.split(",")[1], "base64");
}

/** A PNG, resized to exactly `width` × `height`, as a JPEG. */
async function toJpeg(browser: Browser, png: Buffer, width: number, height: number, quality = 0.86): Promise<Buffer> {
  const page = await browser.newPage();
  const dataUrl = await page.evaluate(
    async ({ b64, w, h, q }) => {
      const img = new Image();
      img.src = `data:image/png;base64,${b64}`;
      await img.decode();
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d")!;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(img, 0, 0, w, h);
      return canvas.toDataURL("image/jpeg", q);
    },
    { b64: png.toString("base64"), w: width, h: height, q: quality },
  );
  await page.close();
  return Buffer.from(dataUrl.split(",")[1], "base64");
}

/**
 * Every tab gets the app's automation switches, and a clock the script can
 * move on (window.__shotsAdvance), so a Focus session can be shown a few
 * minutes in without waiting for them.
 */
async function prepare(context: BrowserContext) {
  // Plain JavaScript, not a function: tsx would wrap a function's inner names in a helper the page doesn't have.
  await context.addInitScript({
    content: `(() => {
      localStorage.setItem("upsc-chronicle-install-dismissed", String(Date.now()));
      // The "How to fill" walkthroughs offer themselves on each page; this is their switch for automation.
      localStorage.setItem("doordie:walkthrough:auto", "off");
      const KEY = "__shotsClockOffset";
      const RealDate = Date;
      const real = RealDate.now.bind(RealDate);
      const offset = () => Number(sessionStorage.getItem(KEY) || 0);
      function ShotsDate(...args) {
        if (!new.target) return new RealDate(real() + offset()).toString();
        return args.length ? new RealDate(...args) : new RealDate(real() + offset());
      }
      ShotsDate.prototype = RealDate.prototype;
      ShotsDate.now = () => real() + offset();
      ShotsDate.parse = RealDate.parse;
      ShotsDate.UTC = RealDate.UTC;
      window.Date = ShotsDate;
      window.__shotsAdvance = (ms) => sessionStorage.setItem(KEY, String(offset() + ms));
    })();`,
  });
}

/** The morning check-in comes before the app; the sample account skips it. */
async function passSleepPromptIfShown(page: Page) {
  const prompt = page.getByTestId("sleep-prompt");
  try {
    await prompt.waitFor({ timeout: 5000 });
  } catch {
    return;
  }
  await prompt.getByRole("button", { name: "Skip for today" }).click();
  await prompt.waitFor({ state: "detached" });
}

async function settle(page: Page) {
  await page.waitForLoadState("networkidle").catch(() => {});
  await page.waitForTimeout(1600); // entry animations and charts
}

/** The cursor out of the picture, as once you've clicked anywhere. */
async function blur(page: Page) {
  await page.evaluate(() => (document.activeElement instanceof HTMLElement ? document.activeElement.blur() : undefined));
  await page.waitForTimeout(200);
}

/** `/journal?new=1` opens Your day (Daily Capture) on today; it loads on demand. */
async function dailyCaptureOpen(page: Page) {
  await page.getByRole("dialog", { name: "Your day", exact: true }).waitFor();
  await page.waitForTimeout(600); // its rise-in
  await blur(page);
}

const written: string[] = [];

async function save(browser: Browser, page: Page, name: string, png: Buffer) {
  const webp = await toWebp(browser, png);
  writeFileSync(join(OUT, `${name}.webp`), webp);
  const { width, height } = page.viewportSize()!;
  written.push(`${name}.webp  ${Math.round(webp.length / 1024)} KB  (${width}×${height} css px)`);
  const install = INSTALL_SHOTS[name];
  if (install) {
    const jpeg = await toJpeg(browser, png, install.width, install.height);
    writeFileSync(join(INSTALL_OUT, `${name}.jpg`), jpeg);
    written.push(`../screenshots/${name}.jpg  ${Math.round(jpeg.length / 1024)} KB  (${install.width}×${install.height} px)`);
  }
}

async function shoot(browser: Browser, page: Page, name: string, path: string, before?: (p: Page) => Promise<void>) {
  await page.goto(`${APP}${path}`);
  await settle(page);
  if (before) await before(page);
  await save(browser, page, name, await page.screenshot({ type: "png" }));
}

/** A phone's whole screen with a dialog open over it (Echo's review, a Focus session). */
async function shootDialog(browser: Browser, page: Page, name: string, dialog: Locator) {
  await dialog.waitFor();
  await page.waitForTimeout(500);
  await blur(page);
  await save(browser, page, name, await page.screenshot({ type: "png" }));
}

/** A tab of its own on the same signed-in account, so what it opens stays in it. */
async function sideTab(browser: Browser, main: BrowserContext, options: typeof DESKTOP) {
  const context = await browser.newContext({ ...options, storageState: await main.storageState() });
  await prepare(context);
  const page = await context.newPage();
  await page.goto(`${APP}/dashboard`);
  await settle(page);
  return { context, page };
}

/** Your day, with Echo in front: the words typed, read, and every question Echo asks answered, up to its review. */
async function echoReview(page: Page): Promise<Locator> {
  await page.getByTestId("dock-add-entry").click();
  const day = page.getByRole("dialog", { name: "Your day", exact: true });
  await day.waitFor();
  if (await page.getByTestId("day-echo-type").count()) await page.getByTestId("day-echo-type").click();
  await page.getByTestId("echo-workspace").waitFor({ timeout: 30_000 });
  for (const id of ["echo-choose-typed", "echo-switch-typed"]) {
    if (await page.getByTestId(id).count()) {
      await page.getByTestId(id).first().click();
      break;
    }
  }
  await page.getByTestId("echo-transcript-text").fill(ECHO_WORDS);
  await page.getByTestId("echo-read").click();
  for (let i = 0; i < 10 && !(await page.getByTestId("echo-review").count()); i++) {
    if (await page.getByTestId("echo-question").count()) {
      const options = page.getByTestId("echo-options").getByRole("button");
      if (await options.count()) await options.first().click();
      else await page.getByTestId("echo-skip-question").click();
    } else if (await page.locator('[data-testid^="echo-allow-"]').count()) {
      await page.locator('[data-testid^="echo-allow-"]').first().click();
    }
    await page.waitForTimeout(400);
  }
  await page.getByTestId("echo-review").waitFor({ timeout: 30_000 });
  // The review scrolled to its top, with the changes in view.
  await page.getByTestId("echo-review").evaluate((el) => el.scrollIntoView({ block: "start" }));
  await page.waitForTimeout(400);
  return day;
}

/** Focus Mode four minutes into a Pomodoro on Polity. */
async function focusRunning(page: Page): Promise<Locator> {
  await page.getByTestId("quick-actions-plus").click();
  await page.getByTestId("wheel-focus").waitFor();
  await page.waitForFunction(() => document.querySelector('[role="menu"][data-wheel]')?.getAttribute("data-rest") === "open");
  await page.getByTestId("wheel-focus").click();
  const focus = page.getByRole("dialog", { name: "Focus Mode", exact: true });
  await focus.waitFor();
  await page.getByTestId("focus-setup").waitFor();
  await page.getByTestId("focus-mode-pomodoro").click();
  const subject = page.getByTestId("focus-subject");
  if (await subject.count()) {
    const labels = await subject.locator("option").allInnerTexts();
    const polity = labels.findIndex((l) => /polity/i.test(l));
    await subject.selectOption({ index: polity > 0 ? polity : 1 });
  }
  await page.getByTestId("focus-start").click();
  await page.getByTestId("focus-live").waitFor();
  await page.evaluate(() => (window as unknown as { __shotsAdvance: (ms: number) => void }).__shotsAdvance(4 * 60_000 + 14_000));
  await page.waitForTimeout(1800);
  return focus;
}

async function main() {
  mkdirSync(OUT, { recursive: true });
  mkdirSync(INSTALL_OUT, { recursive: true });
  const backupFile = join(root, ".next", "sample-account.json");

  await start("node", ["scripts/mock-supabase.mjs"], "Mock Supabase on");
  if (process.argv.includes("--build")) {
    console.log("Building the app against the mock, with Echo and Focus offered to accounts…");
    execFileSync("npx", ["next", "build"], { cwd: root, env, stdio: "ignore" });
  }
  mkdirSync(dirname(backupFile), { recursive: true });
  writeFileSync(backupFile, JSON.stringify({ app: "the-upsc-chronicle", schemaVersion: 14, data: sampleData() }));
  await start("npx", ["next", "start", "-p", "3100"], "Ready");
  // Typed Echo and Focus for every account, as the Admin Center's Platform settings set them.
  await sql(
    `insert into public.platform_settings (key, value) values
       ('echo_audience', '"everyone"'::jsonb), ('echo_typed', 'true'::jsonb), ('echo_execution', 'true'::jsonb), ('focus_enabled', 'true'::jsonb)
     on conflict (key) do update set value = excluded.value`,
  );
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext(DESKTOP);
    await prepare(context);
    const page = await context.newPage();

    // A fresh sample account, set up with the template, then the sample data restored over it.
    await page.goto(`${APP}/signup`);
    await page.getByLabel("Your name").fill("Meera");
    await page.getByLabel("Email").fill("sample.account@example.com");
    await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
    await page.getByLabel("Confirm password").fill(PASSWORD);
    await page.getByRole("button", { name: "Create account" }).click();
    await page.getByText("Welcome. Let's make this yours.").waitFor();
    await page.getByRole("button", { name: "Continue" }).click();
    await page.getByText("Which attempt are you preparing for?").waitFor();
    await page.getByRole("button", { name: "Continue" }).click();
    await page.getByRole("button", { name: "Start my chronicle" }).click();
    await passSleepPromptIfShown(page);
    await page.goto(`${APP}/settings#data`);
    await passSleepPromptIfShown(page);
    await page.locator('input[type="file"]').setInputFiles(backupFile);
    await page.getByRole("dialog", { name: "Restore this backup?" }).getByRole("button", { name: "Restore backup" }).click();
    await page.getByText(/^Restored and confirmed in the cloud/).waitFor({ timeout: 30000 });
    await page.waitForTimeout(3000);

    await shoot(browser, page, "dashboard", "/dashboard");
    await shoot(browser, page, "roadmap", "/roadmap");
    await shoot(browser, page, "subjects", "/subjects");
    await shoot(browser, page, "journal", "/journal");
    await shoot(browser, page, "journal-entry", "/journal?new=1", dailyCaptureOpen);
    await shoot(browser, page, "revision", "/revision");
    await shoot(browser, page, "heatmap", "/heatmap");
    await shoot(browser, page, "mocks", "/mocks");
    await shoot(browser, page, "mistakes", "/mistakes");
    await shoot(browser, page, "goals", "/goals");
    await shoot(browser, page, "habits", "/habits");
    await shoot(browser, page, "diary", "/diary");
    await shoot(browser, page, "coach", "/coach");
    await shoot(browser, page, "reviews", "/performance-review");
    await shoot(browser, page, "wellbeing", "/wellbeing");

    // Echo and Focus Mode as the home page shows them: on a phone, each in a tab of its own.
    const echo = await sideTab(browser, context, PHONE);
    await shootDialog(browser, echo.page, "echo-mobile", await echoReview(echo.page));
    await echo.context.close();
    const focus = await sideTab(browser, context, PHONE);
    await shootDialog(browser, focus.page, "focus-mobile", await focusRunning(focus.page));
    await focus.context.close();

    // Phone-sized views.
    await page.setViewportSize(PHONE.viewport);
    await shoot(browser, page, "dashboard-mobile", "/dashboard");
    await shoot(browser, page, "roadmap-mobile", "/roadmap");
    await shoot(browser, page, "subjects-mobile", "/subjects");
    await shoot(browser, page, "journal-mobile", "/journal");
    await shoot(browser, page, "journal-entry-mobile", "/journal?new=1", dailyCaptureOpen);
    await shoot(browser, page, "revision-mobile", "/revision");
    await shoot(browser, page, "mocks-mobile", "/mocks");
    await shoot(browser, page, "goals-mobile", "/goals");
    await shoot(browser, page, "habits-mobile", "/habits");
    await shoot(browser, page, "diary-mobile", "/diary");
    await shoot(browser, page, "wellbeing-mobile", "/wellbeing");
  } finally {
    await browser.close();
    children.forEach((c) => c.kill("SIGTERM"));
  }
  console.log(`Wrote to public/product:\n  ${written.join("\n  ")}`);
}

main().catch((e) => {
  console.error(e);
  children.forEach((c) => c.kill("SIGTERM"));
  process.exit(1);
});
