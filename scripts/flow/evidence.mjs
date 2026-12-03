#!/usr/bin/env node
/**
 * PROJECT FLOW — the "after" evidence.
 *
 * Drives the redesigned Echo and Focus in the interactive demo of a local
 * build (served against the mock Supabase; nothing leaves localhost, the
 * voice model is answered from .echo-cache/models) and saves:
 *
 *   docs/flow/evidence/after/*.jpg          every stage, at 1440×900 and 390×844
 *   docs/flow/evidence/after/themes/*.jpg   key screens in all four themes
 *   docs/flow/evidence/after/widths/*.jpg   key screens from 320 to 1920 wide
 *   docs/flow/evidence/after/video/*.webm   the journeys, recorded by Playwright
 *   docs/flow/evidence/after/checks.json    what was checked on each: fit and reach
 *
 *     npm run echo:models -- --model whisper-base-int8     # once, for the voice states
 *     node --import tsx scripts/flow/evidence.mjs          # against the last build
 *     node --import tsx scripts/flow/evidence.mjs --build  # build first
 *     node --import tsx scripts/flow/evidence.mjs --only=focus,themes
 *
 * Parts: echo, outcomes, voice, focus, themes, widths, video. The partial and
 * failed saves are real ones, not mock-ups: the device's day turning over
 * between the review and Save (changes the device dates are held back, the
 * rest save), and Echo's save lock held, as a save running in another tab
 * holds it (the save is refused before anything changes).
 */
import { chromium } from "playwright";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { decodeWav, encodeWav } from "../../src/lib/echo/speech/audio.ts";
import { APP, enterDemo, newContext, openWheelItem, pickTheme, root, serve, shooter, sleep, stopAll, waitFor } from "./lib.mjs";

const MANDATORY =
  "Today I studied two more hours of Polity, completed Fundamental Rights, revised Parliament, drank another litre of water, read thirty more pages of Spectrum and completed my weekly History objective.";

const ONLY = process.argv.find((a) => a.startsWith("--only="))?.slice("--only=".length).split(",") ?? null;
const wants = (part) => !ONLY || ONLY.includes(part);

const OUT = join(root, "docs/flow/evidence/after");
const shot = shooter("after");
const themeShot = shooter("after/themes");
const widthShot = shooter("after/widths");

const DESKTOP = { viewport: { width: 1440, height: 900 } };
const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 };
const THEMES = ["Lavender", "Light", "Dark", "Crimson Liquid Glass"];
const WIDTHS = [320, 375, 390, 430, 768, 1024, 1280, 1440, 1920];
const heightOf = (w) => (w < 600 ? 844 : w < 1200 ? 1024 : w < 1600 ? 900 : 1080);
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-");

const checksFile = join(OUT, "checks.json");
const checks = { generated: new Date().toISOString(), reach: [], fit: [], outcomes: {}, errors: [] };

function watch(page, label) {
  page.on("pageerror", (e) => checks.errors.push(`${label}: ${e.message}`));
}

/* ── what a screen shows, checked ──────────────────────────────── */

/** Whether an element is wholly on screen, without scrolling. */
async function inView(page, testId) {
  const el = page.getByTestId(testId).first();
  if (!(await el.count())) return false;
  return el.evaluate((x) => {
    const r = x.getBoundingClientRect();
    return r.width > 0 && r.top >= 0 && r.bottom <= window.innerHeight && r.left >= 0 && r.right <= window.innerWidth;
  });
}

async function reach(page, label, testId) {
  const ok = await inView(page, testId);
  checks.reach.push({ label, ok });
  return ok;
}

/** The dialog inside the window, and nothing in it scrolling sideways (the check the Echo e2e makes of the review). */
async function fit(page, label) {
  const f = await page.evaluate(() => {
    const dialog = [...document.querySelectorAll('[role="dialog"]')].pop();
    const r = dialog?.getBoundingClientRect();
    const sideways = dialog
      ? [...dialog.querySelectorAll("*")]
          .filter((el) => {
            const s = getComputedStyle(el);
            return el.clientWidth > 1 && el.scrollWidth > el.clientWidth + 1 && s.overflowX !== "visible" && s.textOverflow !== "ellipsis" && !el.matches("textarea") && !el.closest(".sr-only");
          })
          .map((el) => `${el.tagName.toLowerCase()}.${String(el.className).split(" ")[0]}`)
      : [];
    return { left: r?.left ?? 0, right: r?.right ?? 0, vw: window.innerWidth, doc: document.documentElement.scrollWidth, sideways };
  });
  const ok = f.left >= -0.5 && f.right <= f.vw + 0.5 && f.doc <= f.vw + 1 && f.sideways.length === 0;
  checks.fit.push(ok ? { label, ok } : { label, ok, ...f });
  return ok;
}

const valid = (page) => page.getByTestId("echo-proposal").evaluateAll((els) => els.filter((e) => e.getAttribute("data-state") === "valid").length);
const voiceState = (page) => page.getByTestId("echo-workspace").getAttribute("data-voice-state");
const liveState = (page) => page.getByTestId("focus-live").getAttribute("data-state");

async function advance(page, ms, settle = 1300) {
  await page.evaluate((x) => window.__e2eAdvance(x), ms);
  await sleep(settle);
}

/** Answers what Echo asks (the option matching `pick`, else the first) and allows what it needs, until the changes show. */
async function settle(page, pick = /^Add /) {
  for (let i = 0; i < 8 && !(await page.getByTestId("echo-review").count()); i++) {
    if (await page.getByTestId("echo-question").count()) {
      const options = page.getByTestId("echo-options").getByRole("button");
      const labels = await options.allInnerTexts();
      if (!labels.length) await page.getByTestId("echo-skip-question").click();
      else await options.nth(Math.max(0, labels.findIndex((l) => pick.test(l)))).click();
    } else if (await page.locator('[data-testid^="echo-permission-"]').count()) await page.locator('[data-testid^="echo-allow-"]').first().click();
    await sleep(250);
  }
  await page.getByTestId("echo-review").waitFor();
}

async function openEcho(page) {
  await openWheelItem(page, "wheel-echo");
  await page.getByTestId("echo-workspace").waitFor();
  await sleep(400);
}

async function openFocus(page) {
  await openWheelItem(page, "wheel-focus");
  await page.getByTestId("focus-workspace").waitFor();
  await sleep(400);
}

/** From the review back to the words, and cleared. */
async function clearWords(page) {
  if (!(await page.getByTestId("echo-clear").count())) await page.getByTestId("echo-edit-words-review").first().click();
  await page.getByTestId("echo-clear").click();
  await sleep(300);
}

async function typeAndReview(page, text) {
  for (const id of ["echo-choose-typed", "echo-switch-typed"]) {
    if (await page.getByTestId(id).count()) {
      await page.getByTestId(id).first().click();
      break;
    }
  }
  await page.getByTestId("echo-transcript-text").fill(text);
  await page.getByTestId("echo-read").click();
  await waitFor("Echo's reading", async () => (await page.locator('[data-testid="echo-review"], [data-testid="echo-question"], [data-testid^="echo-permission-"], [data-testid="echo-refused"]').count()) > 0);
}

/* ── Echo, typed: every stage of Tell → Review → Done ──────────── */

async function echoTyped(browser, suffix, opts) {
  const ctx = await newContext(browser, opts);
  const page = await ctx.newPage();
  watch(page, `echo ${suffix}`);
  await enterDemo(page);
  await openEcho(page);
  await page.getByTestId("echo-first-use").waitFor();
  await shot(page, `echo-01-landing-${suffix}`);
  await fit(page, `echo landing ${suffix}`);

  await page.getByTestId("echo-choose-typed").click();
  const box = page.getByTestId("echo-transcript-text");
  await box.waitFor();
  await shot(page, `echo-02-typing-empty-${suffix}`);
  await box.fill(MANDATORY);
  await shot(page, `echo-03-typing-${suffix}`);
  await fit(page, `echo typing ${suffix}`);
  await reach(page, `echo: Review changes in view with the words typed (${suffix})`, "echo-read");

  await page.getByTestId("echo-read").click();
  await page.getByTestId("echo-permission-health").waitFor();
  await shot(page, `echo-04-permission-${suffix}`);
  await fit(page, `echo permission ${suffix}`);
  await page.getByTestId("echo-allow-health").click();
  await page.getByTestId("echo-review").waitFor();
  await waitFor("six ready", async () => (await valid(page)) === 6);
  await shot(page, `echo-05-review-${suffix}`);
  await fit(page, `echo review ${suffix}`);
  await reach(page, `echo: Confirm and save in view on the review (${suffix})`, "echo-save");

  // Several selected, one left out: the count and the button follow.
  await page.getByTestId("echo-proposal-check").nth(2).click();
  await sleep(300);
  await shot(page, `echo-06-review-five-of-six-${suffix}`);
  await page.getByTestId("echo-proposal-check").nth(2).click();

  await page.getByTestId("echo-save").click();
  await page.getByTestId("echo-outcome").waitFor();
  await sleep(400);
  await shot(page, `echo-07-success-${suffix}`);
  await fit(page, `echo success ${suffix}`);

  // A question, asked on its own.
  await page.getByTestId("echo-start-over").click();
  await typeAndReview(page, "Revised Fedralism");
  await page.getByTestId("echo-question").waitFor();
  await shot(page, `echo-08-clarification-${suffix}`);
  await fit(page, `echo clarification ${suffix}`);
  await page.getByTestId("echo-options").getByRole("button", { name: "Federalism" }).click();
  await page.getByTestId("echo-review").waitFor();
  await page.getByTestId("echo-alias").waitFor();
  await shot(page, `echo-09-clarified-personal-word-${suffix}`);
  await clearWords(page);

  // The diary's own permission: its words aren't shown until it's given.
  await typeAndReview(page, "Write in my diary: Today felt calm and focused.");
  await page.getByTestId("echo-permission-diary").waitFor();
  await shot(page, `echo-10-diary-permission-${suffix}`);
  await page.getByTestId("echo-allow-diary").click();
  await page.getByTestId("echo-diary-text").waitFor();
  await shot(page, `echo-11-diary-review-${suffix}`);
  await clearWords(page);

  // An approval past its fifteen minutes.
  await typeAndReview(page, "Revised Judiciary");
  await settle(page);
  await advance(page, 16 * 60_000, 200);
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await page.getByTestId("echo-prepare-again").waitFor();
  await shot(page, `echo-12-review-expired-${suffix}`);
  await page.getByTestId("echo-prepare-again").click();
  await page.getByTestId("echo-save").waitFor();
  await clearWords(page);

  // Settings.
  await page.getByTestId("echo-settings-button").click();
  await page.getByTestId("echo-settings").waitFor();
  await shot(page, `echo-13-settings-${suffix}`);
  await fit(page, `echo settings ${suffix}`);
  await page.getByTestId("echo-settings-back").click();

  // Voice, offered: what it needs, before anything downloads. (From the words, choosing voice checks the device at once.)
  if (await page.getByTestId("echo-switch-voice").count()) await page.getByTestId("echo-switch-voice").click();
  else await page.getByTestId("echo-choose-voice").click();
  await page.getByTestId("echo-model-offer").waitFor({ timeout: 20_000 });
  await shot(page, `echo-14-voice-setup-${suffix}`);
  await fit(page, `echo voice setup ${suffix}`);
  await ctx.close();
}

/* ── Echo, the saves that don't go all the way ─────────────────── */

async function echoOutcomes(browser, suffix, opts) {
  // Partial: reviewed at 23:52, saved at 00:02. What the device dates (a finished topic, the
  // weekly objective) is held back for the new day; the rest is saved.
  {
    const ctx = await newContext(browser, opts);
    const page = await ctx.newPage();
    watch(page, `echo partial ${suffix}`);
    await page.goto(`${APP}/`);
    await page.evaluate(() => {
      const now = Date.now();
      const d = new Date(now);
      const midnight = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime();
      sessionStorage.setItem("__e2eClockOffset", String(midnight - 8 * 60_000 - now));
    });
    await enterDemo(page);
    await openEcho(page);
    await typeAndReview(page, MANDATORY);
    await settle(page);
    await waitFor("six ready", async () => (await valid(page)) === 6);
    await advance(page, 10 * 60_000, 300);
    await page.getByTestId("echo-save").click();
    await page.getByTestId("echo-outcome").waitFor();
    checks.outcomes[`saved across midnight (${suffix})`] = await page.getByTestId("echo-outcome").getAttribute("data-status");
    await shot(page, `echo-15-partial-${suffix}`);
    await fit(page, `echo partial ${suffix}`);
    await ctx.close();
  }
  // Failed: the save lock is held, as a save running in another tab holds it.
  {
    const ctx = await newContext(browser, opts);
    const page = await ctx.newPage();
    watch(page, `echo failed ${suffix}`);
    await enterDemo(page);
    await openEcho(page);
    await typeAndReview(page, "Revised Judiciary");
    await settle(page);
    await page.evaluate(() => {
      navigator.locks.request("echo-execution:echo-synthetic:demo", () => new Promise((release) => (window.__releaseEchoLock = release)));
    });
    await sleep(200);
    await page.getByTestId("echo-save").click();
    await page.getByTestId("echo-outcome").waitFor();
    checks.outcomes[`save lock held elsewhere (${suffix})`] = await page.getByTestId("echo-outcome").getAttribute("data-status");
    await shot(page, `echo-16-failed-${suffix}`);
    await fit(page, `echo failed ${suffix}`);
    await page.evaluate(() => window.__releaseEchoLock?.());
    await ctx.close();
  }
}

/* ── Echo, by voice: the model, the microphone, the words ──────── */

function fakeMicrophone(name) {
  const { samples, sampleRate } = decodeWav(new Uint8Array(readFileSync(join(root, "tests/e2e/fixtures/echo-audio", `${name}.wav`))));
  const lead = Math.round(0.6 * sampleRate);
  const out = new Float32Array(lead + samples.length + 60 * sampleRate);
  out.set(samples, lead);
  const dir = join(root, ".echo-cache/flow");
  mkdirSync(dir, { recursive: true });
  const file = join(dir, `${name}-evidence-mic.wav`);
  writeFileSync(file, encodeWav(out, sampleRate));
  return { file, seconds: samples.length / sampleRate + 0.6 };
}

async function voiceBrowser() {
  const clip = fakeMicrophone("dev-001");
  const browser = await chromium.launch({ args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", `--use-file-for-fake-audio-capture=${clip.file}`] });
  return { browser, clip };
}

async function echoVoice(suffix, opts) {
  const { browser, clip } = await voiceBrowser();
  try {
    const ctx = await newContext(browser, opts, { modelDelayMs: 1400 });
    const page = await ctx.newPage();
    watch(page, `voice ${suffix}`);
    await enterDemo(page);
    await openEcho(page);
    await page.getByTestId("echo-choose-voice").click();
    await page.getByTestId("echo-model-offer").waitFor({ timeout: 20_000 });
    await shot(page, `voice-01-setup-${suffix}`);
    await page.getByTestId("echo-model-offer").getByRole("button", { name: "More information" }).click();
    await sleep(400);
    await shot(page, `voice-02-setup-details-${suffix}`);
    await page.getByTestId("echo-install").click();
    await page.getByTestId("echo-installing").waitFor();
    await sleep(2600);
    await shot(page, `voice-03-downloading-${suffix}`);
    await fit(page, `voice downloading ${suffix}`);
    await waitFor("voice ready", async () => (await page.getByTestId("echo-workspace").getAttribute("data-engine")) === "ready", 300_000);
    await sleep(600);
    await shot(page, `voice-04-ready-${suffix}`);
    await fit(page, `voice ready ${suffix}`);
    await page.getByTestId("echo-orb").click();
    await waitFor("recording", async () => (await voiceState(page)) === "recording");
    await sleep(2200);
    await shot(page, `voice-05-recording-${suffix}`);
    await fit(page, `voice recording ${suffix}`);
    await sleep(Math.max(0, clip.seconds * 1000 - 1600));
    await page.getByTestId("echo-stop").click();
    await waitFor("the transcript", async () => (await voiceState(page)) === "review", 120_000);
    await sleep(500);
    await shot(page, `voice-07-transcript-${suffix}`);
    await fit(page, `voice transcript ${suffix}`);
    await page.getByTestId("echo-read").click();
    await settle(page);
    await shot(page, `voice-08-review-${suffix}`);
    await clearWords(page);
    // Paused: the microphone is off until Resume.
    await page.getByTestId("echo-orb").click();
    await waitFor("recording", async () => (await voiceState(page)) === "recording");
    await sleep(900);
    await page.getByTestId("echo-pause").click();
    await waitFor("paused", async () => (await voiceState(page)) === "paused");
    await sleep(400);
    await shot(page, `voice-06-paused-${suffix}`);
    await page.getByTestId("echo-cancel-recording").click();
    await ctx.close();
  } finally {
    await browser.close();
  }
}

/* ── Focus: Choose → Focus → Accomplish, every mode ────────────── */

async function chooseSubject(page) {
  const select = page.getByTestId("focus-subject");
  if ((await select.count()) && !(await select.inputValue())) await select.selectOption({ index: 1 });
}

async function startMode(page, mode) {
  await page.getByTestId(`focus-mode-${mode}`).click();
  await chooseSubject(page);
  await page.getByTestId("focus-start").click();
  await page.getByTestId("focus-live").waitFor();
}

async function toSummary(page) {
  if (!(await page.getByTestId("focus-summary").count())) await page.getByTestId("focus-finish").first().click();
  await page.getByTestId("focus-summary").waitFor({ timeout: 20_000 });
  await sleep(400);
}

async function nextSession(page) {
  if (!(await page.getByTestId("focus-another").count()) && (await page.getByTestId("focus-credit-keep").count())) await page.getByTestId("focus-credit-keep").click();
  await page.getByTestId("focus-another").click();
  await page.getByTestId("focus-setup").waitFor();
}

async function focusStates(browser, suffix, opts) {
  const ctx = await newContext(browser, opts);
  const page = await ctx.newPage();
  watch(page, `focus ${suffix}`);
  await enterDemo(page);
  await openFocus(page);
  await page.getByTestId("focus-setup").waitFor();
  await shot(page, `focus-01-choose-${suffix}`);
  await fit(page, `focus choose ${suffix}`);
  await reach(page, `focus: Start focusing in view on opening (${suffix})`, "focus-start");

  // Customise: here, breaks that wait to be started, so the end of an interval can be seen.
  await page.getByTestId("focus-customise").click();
  await sleep(600);
  await shot(page, `focus-02-customise-${suffix}`);
  await fit(page, `focus customise ${suffix}`);
  await page.getByRole("switch", { name: "Start breaks automatically" }).click();
  await page.getByTestId("focus-customise").click();
  await sleep(400);
  await chooseSubject(page);

  await page.getByTestId("focus-start").click();
  await page.getByTestId("focus-live").waitFor();
  await advance(page, 4 * 60_000);
  await shot(page, `focus-03-pomodoro-${suffix}`);
  await fit(page, `focus pomodoro ${suffix}`);

  await page.getByTestId("focus-pause").click();
  await sleep(400);
  await shot(page, `focus-04-paused-${suffix}`);
  await page.getByTestId("focus-resume").click();

  await page.getByTestId("focus-distraction").click();
  await page.getByTestId("focus-distraction-panel").waitFor();
  await shot(page, `focus-05-distraction-${suffix}`);
  await page.getByTestId("focus-distraction-panel").getByRole("button", { name: "Phone" }).click();

  await page.getByTestId("focus-minimize").click();
  await page.getByTestId("focus-minimized").waitFor();
  await sleep(500);
  await shot(page, `focus-06-minimized-${suffix}`);
  await page.getByTestId("focus-minimized").click();
  await page.getByTestId("focus-live").waitFor();

  await advance(page, 22 * 60_000);
  await waitFor("the interval done", async () => (await liveState(page)) === "awaiting_break");
  await shot(page, `focus-07-interval-complete-${suffix}`);
  await fit(page, `focus interval complete ${suffix}`);
  await page.getByTestId("focus-break").first().click();
  await advance(page, 2 * 60_000);
  await shot(page, `focus-08-break-${suffix}`);
  await advance(page, 4 * 60_000);
  await waitFor("the next round", async () => (await liveState(page)) === "awaiting_next_cycle");
  await shot(page, `focus-09-next-round-${suffix}`);

  await toSummary(page);
  await shot(page, `focus-10-summary-${suffix}`);
  await fit(page, `focus summary ${suffix}`);
  await reach(page, `focus: the journal decision in view on the summary (${suffix})`, "focus-credit-confirm");
  await page.getByTestId("focus-credit-confirm").click();
  await waitFor("credited", async () => ["applied", "verified"].includes((await page.getByTestId("focus-summary").getAttribute("data-credit")) ?? ""));
  await sleep(400);
  await shot(page, `focus-11-credited-${suffix}`);

  const ws = page.getByRole("dialog", { name: "Focus Mode" });
  await ws.getByRole("button", { name: "History", exact: true }).click();
  await page.getByTestId("focus-history").waitFor();
  await shot(page, `focus-12-history-${suffix}`);
  await fit(page, `focus history ${suffix}`);
  await ws.getByRole("button", { name: "Insights", exact: true }).click();
  await page.getByTestId("focus-insights").waitFor();
  await shot(page, `focus-13-insights-${suffix}`);
  await fit(page, `focus insights ${suffix}`);
  await ws.getByRole("button", { name: "Settings", exact: true }).click();
  await page.getByTestId("focus-settings").waitFor();
  await shot(page, `focus-14-settings-${suffix}`);
  await fit(page, `focus settings ${suffix}`);
  await page.getByTestId("focus-back").click();
  await nextSession(page);

  // Deep concentration, kept in Focus history only.
  await startMode(page, "deep");
  await advance(page, 18 * 60_000);
  await shot(page, `focus-15-deep-${suffix}`);
  await toSummary(page);
  await page.getByTestId("focus-credit-keep").click();
  await sleep(500);
  await shot(page, `focus-16-kept-in-history-${suffix}`);
  await nextSession(page);

  // Set my own time, to its end: the session waits for Finish.
  await page.getByTestId("focus-mode-countdown").click();
  await page.getByTestId("focus-minutes").fill("20");
  await chooseSubject(page);
  await shot(page, `focus-17-countdown-setup-${suffix}`);
  await page.getByTestId("focus-start").click();
  await page.getByTestId("focus-live").waitFor();
  await advance(page, 6 * 60_000);
  await shot(page, `focus-18-countdown-${suffix}`);
  await advance(page, 15 * 60_000);
  await waitFor("time's up", async () => (await liveState(page)) === "awaiting_break");
  await shot(page, `focus-19-countdown-complete-${suffix}`);
  await toSummary(page);
  await nextSession(page);

  // Study freely, then left unseen for half an hour: it stops where it was last seen and asks.
  await startMode(page, "stopwatch");
  await advance(page, 7 * 60_000);
  await shot(page, `focus-20-stopwatch-${suffix}`);
  await advance(page, 31 * 60_000, 200);
  await page.getByTestId("focus-interrupted").waitFor({ timeout: 10_000 });
  await sleep(400);
  await shot(page, `focus-21-interrupted-${suffix}`);
  await fit(page, `focus interrupted ${suffix}`);
  await ctx.close();
}

/* ── every theme ───────────────────────────────────────────────── */

async function themes(browser) {
  for (const [suffix, opts] of [
    ["desktop", DESKTOP],
    ["phone", { viewport: { width: 390, height: 844 } }],
  ]) {
    for (const theme of THEMES) {
      // Appearance is picked from the desktop layout (on a phone it sits in the menu), then the window narrows.
      const ctx = await newContext(browser, DESKTOP);
      const page = await ctx.newPage();
      watch(page, `theme ${theme} ${suffix}`);
      const name = slug(theme);
      await enterDemo(page);
      await pickTheme(page, theme);
      if (suffix === "phone") {
        await page.setViewportSize(opts.viewport);
        await sleep(400);
      }
      await openEcho(page);
      await page.getByTestId("echo-first-use").waitFor();
      await themeShot(page, `echo-landing-${name}-${suffix}`);
      await fit(page, `theme ${theme}: echo landing ${suffix}`);
      await typeAndReview(page, MANDATORY);
      await settle(page);
      await waitFor("six ready", async () => (await valid(page)) === 6);
      await themeShot(page, `echo-review-${name}-${suffix}`);
      await fit(page, `theme ${theme}: echo review ${suffix}`);
      await page.getByTestId("echo-save").click();
      await page.getByTestId("echo-outcome").waitFor();
      await sleep(400);
      await themeShot(page, `echo-success-${name}-${suffix}`);
      await page.getByTestId("echo-close").click();
      await page.getByTestId("echo-workspace").waitFor({ state: "detached" });

      await openFocus(page);
      await page.getByTestId("focus-setup").waitFor();
      await themeShot(page, `focus-choose-${name}-${suffix}`);
      await fit(page, `theme ${theme}: focus choose ${suffix}`);
      await chooseSubject(page);
      await page.getByTestId("focus-start").click();
      await page.getByTestId("focus-live").waitFor();
      await advance(page, 9 * 60_000);
      await themeShot(page, `focus-running-${name}-${suffix}`);
      await fit(page, `theme ${theme}: focus running ${suffix}`);
      await toSummary(page);
      await themeShot(page, `focus-summary-${name}-${suffix}`);
      await fit(page, `theme ${theme}: focus summary ${suffix}`);
      await ctx.close();
    }
  }
}

/* ── every width ───────────────────────────────────────────────── */

async function widths(browser) {
  const ctx = await newContext(browser, { viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  watch(page, "widths");
  await enterDemo(page);
  const each = async (name, testId, what) => {
    for (const w of WIDTHS) {
      await page.setViewportSize({ width: w, height: heightOf(w) });
      await sleep(350);
      await widthShot(page, `${name}-${w}`);
      await fit(page, `${name} at ${w}`);
      await reach(page, `${what} in view at ${w}×${heightOf(w)}`, testId);
    }
    await page.setViewportSize({ width: 1440, height: 900 });
    await sleep(250);
  };
  await openEcho(page);
  await page.getByTestId("echo-first-use").waitFor();
  await each("echo-landing", "echo-choose-typed", "echo: Start typing");
  await typeAndReview(page, MANDATORY);
  await settle(page);
  await waitFor("six ready", async () => (await valid(page)) === 6);
  await each("echo-review", "echo-save", "echo: Confirm and save");
  await page.getByTestId("echo-close").click();
  await page.getByTestId("echo-workspace").waitFor({ state: "detached" });

  await openFocus(page);
  await page.getByTestId("focus-setup").waitFor();
  await each("focus-choose", "focus-start", "focus: Start focusing");
  // Short screens: an SE-sized phone and a small laptop.
  for (const [w, h] of [
    [375, 667],
    [1280, 720],
  ]) {
    await page.setViewportSize({ width: w, height: h });
    await sleep(350);
    await widthShot(page, `focus-choose-${w}x${h}`);
    await fit(page, `focus-choose at ${w}×${h}`);
    await reach(page, `focus: Start focusing in view at ${w}×${h}`, "focus-start");
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await chooseSubject(page);
  await page.getByTestId("focus-start").click();
  await page.getByTestId("focus-live").waitFor();
  await advance(page, 6 * 60_000);
  await each("focus-running", "focus-pause", "focus: Pause");
  await ctx.close();
}

/* ── the journeys, on video ────────────────────────────────────── */

async function recorded(browser, name, opts, run, contextOptions = {}) {
  const dir = join(root, ".echo-cache/flow/video");
  mkdirSync(dir, { recursive: true });
  // Frames scaled to three quarters of the window: legible, and a few megabytes a journey.
  const size = { width: Math.round((opts.viewport.width * 0.75) / 2) * 2, height: Math.round((opts.viewport.height * 0.75) / 2) * 2 };
  const ctx = await newContext(browser, { ...opts, recordVideo: { dir, size } }, contextOptions);
  const page = await ctx.newPage();
  watch(page, `video ${name}`);
  try {
    await run(page);
  } finally {
    const video = page.video();
    await ctx.close();
    const out = join(OUT, "video");
    mkdirSync(out, { recursive: true });
    await video.saveAs(join(out, `${name}.webm`));
    await video.delete();
  }
}

const VIDEO_DESKTOP = { viewport: { width: 1280, height: 800 } };
const VIDEO_PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };

async function echoTypedJourney(page) {
  await enterDemo(page);
  await openEcho(page);
  await sleep(900);
  await page.getByTestId("echo-choose-typed").click();
  await sleep(500);
  await page.getByTestId("echo-transcript-text").pressSequentially(MANDATORY, { delay: 14 });
  await sleep(700);
  await page.getByTestId("echo-read").click();
  await page.getByTestId("echo-permission-health").waitFor();
  await sleep(1800);
  await page.getByTestId("echo-allow-health").click();
  await page.getByTestId("echo-review").waitFor();
  await sleep(1500);
  await page.getByTestId("echo-proposal").last().scrollIntoViewIfNeeded();
  await sleep(1300);
  await page.getByTestId("echo-proposal").first().scrollIntoViewIfNeeded();
  await sleep(700);
  await page.getByTestId("echo-save").click();
  await page.getByTestId("echo-outcome").waitFor();
  await sleep(2600);
}

async function focusJourney(page) {
  await enterDemo(page);
  await openFocus(page);
  await sleep(1000);
  await page.getByTestId("focus-mode-deep").click();
  await sleep(600);
  await page.getByTestId("focus-mode-pomodoro").click();
  await sleep(500);
  await chooseSubject(page);
  await sleep(500);
  await page.getByTestId("focus-start").click();
  await page.getByTestId("focus-live").waitFor();
  await sleep(1500);
  await advance(page, 10 * 60_000, 1600);
  await page.getByTestId("focus-pause").click();
  await sleep(1300);
  await page.getByTestId("focus-resume").click();
  await sleep(900);
  // The interval ends at 25 minutes and the break starts by itself (the default).
  await advance(page, 16 * 60_000, 2000);
  await waitFor("the break", async () => (await liveState(page)) === "break_running");
  await advance(page, 6 * 60_000, 2000);
  await waitFor("the next round", async () => (await liveState(page)) === "awaiting_next_cycle");
  await page.getByTestId("focus-finish").first().click();
  await page.getByTestId("focus-summary").waitFor();
  await sleep(2200);
  await page.getByTestId("focus-credit-confirm").click();
  await sleep(2600);
}

async function echoVoiceJourney(page, clip) {
  await enterDemo(page);
  await openEcho(page);
  await sleep(900);
  await page.getByTestId("echo-choose-voice").click();
  await page.getByTestId("echo-model-offer").waitFor({ timeout: 20_000 });
  await sleep(1600);
  await page.getByTestId("echo-install").click();
  await waitFor("voice ready", async () => (await page.getByTestId("echo-workspace").getAttribute("data-engine")) === "ready", 300_000);
  await sleep(1300);
  await page.getByTestId("echo-orb").click();
  await waitFor("recording", async () => (await voiceState(page)) === "recording");
  await sleep(clip.seconds * 1000 + 600);
  await page.getByTestId("echo-stop").click();
  await waitFor("the transcript", async () => (await voiceState(page)) === "review", 120_000);
  await sleep(2000);
  await page.getByTestId("echo-read").click();
  await settle(page);
  await sleep(1600);
  await page.getByTestId("echo-save").click();
  await page.getByTestId("echo-outcome").waitFor();
  await sleep(2600);
}

async function videos(browser) {
  await recorded(browser, "echo-typed-journey-desktop", VIDEO_DESKTOP, echoTypedJourney);
  await recorded(browser, "echo-typed-journey-phone", VIDEO_PHONE, echoTypedJourney);
  await recorded(browser, "focus-journey-desktop", VIDEO_DESKTOP, focusJourney);
  await recorded(browser, "focus-journey-phone", VIDEO_PHONE, focusJourney);
  const { browser: voice, clip } = await voiceBrowser();
  try {
    await recorded(voice, "echo-voice-journey-desktop", VIDEO_DESKTOP, (page) => echoVoiceJourney(page, clip), { modelDelayMs: 700 });
  } finally {
    await voice.close();
  }
}

/* ── run ───────────────────────────────────────────────────────── */

async function part(name, fn) {
  if (!wants(name)) return;
  const started = Date.now();
  process.stdout.write(`• ${name} … `);
  try {
    await fn();
    console.log(`done (${Math.round((Date.now() - started) / 1000)} s)`);
  } catch (e) {
    console.log("✗");
    console.error(e.stack ?? e);
    checks.errors.push(`${name}: ${e.message.split("\n")[0]}`);
    process.exitCode = 1;
  }
}

async function main() {
  mkdirSync(OUT, { recursive: true });
  await serve();
  const browser = await chromium.launch();
  try {
    await part("echo", async () => {
      await echoTyped(browser, "desktop", DESKTOP);
      await echoTyped(browser, "phone", PHONE);
    });
    await part("outcomes", async () => {
      await echoOutcomes(browser, "desktop", DESKTOP);
      await echoOutcomes(browser, "phone", PHONE);
    });
    await part("voice", async () => {
      await echoVoice("desktop", DESKTOP);
      await echoVoice("phone", PHONE);
    });
    await part("focus", async () => {
      await focusStates(browser, "desktop", DESKTOP);
      await focusStates(browser, "phone", PHONE);
    });
    await part("themes", () => themes(browser));
    await part("widths", () => widths(browser));
    await part("video", () => videos(browser));
  } finally {
    await browser.close();
    stopAll();
  }
  // A run of some parts keeps what the others measured last time.
  const last = ONLY && existsSync(checksFile) ? JSON.parse(readFileSync(checksFile, "utf8")) : null;
  const keep = (list, mine) => [...(list ?? []).filter((r) => !mine.some((x) => x.label === r.label)), ...mine];
  const merged = last ? { ...checks, reach: keep(last.reach, checks.reach), fit: keep(last.fit, checks.fit), outcomes: { ...last.outcomes, ...checks.outcomes }, errors: checks.errors } : checks;
  writeFileSync(checksFile, `${JSON.stringify(merged, null, 2)}\n`);
  const badFit = checks.fit.filter((f) => !f.ok);
  const badReach = checks.reach.filter((r) => !r.ok);
  console.log(`\nfit: ${checks.fit.length - badFit.length}/${checks.fit.length} ok; reach: ${checks.reach.length - badReach.length}/${checks.reach.length} in view; outcomes: ${JSON.stringify(checks.outcomes)}; page errors: ${checks.errors.length}`);
  for (const f of badFit) console.log(`  ✗ fit ${f.label}: ${JSON.stringify(f)}`);
  for (const r of badReach) console.log(`  ✗ reach ${r.label}`);
  for (const e of checks.errors) console.log(`  ✗ ${e}`);
}

main().catch((e) => {
  console.error(e);
  stopAll();
  process.exit(1);
});
