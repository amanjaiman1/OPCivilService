/* ════════════════════════════════════════════════════════════════
   ECHO CONTINUITY · LUCID APEX — the usability and performance audit
   Measures Echo in a real browser (the interactive demo: the sample
   account, in this tab's memory only), the same way before and after
   a change, so the two can be compared:

       npx next build
       node scripts/lucid-audit.mjs --label before   # or --label after
       node scripts/lucid-audit.mjs --label after --shots   # also screenshots to docs/continuity/evidence

   · density: on Echo's home at 390 × 844 and 1440 × 900, the visible
     controls, the enabled accent-filled buttons (the ones that compete
     to be "the" action), the visible words, the headings and the
     recommendation cards, in the first screen and in all
   · journeys: the clicks and the typed characters each common task
     takes from the home, followed for real until it reaches its goal
     (a review, a plan, an answer, a panel)
   · timings: Echo opening, a panel opening, a composer keystroke, the
     planner and a what-if, the Learning Map, a review; p50 and p95 over
     repeated runs, measured inside the page (performance.now)
   · bundle: the JavaScript chunks that carry Echo's workspace

   Results go to .echo-cache/lucid/<label>.json. This is a structured
   evaluation of the interface, not a study with students: it counts and
   times, it doesn't judge understanding.
   ════════════════════════════════════════════════════════════════ */

import { spawn } from "node:child_process";
import { mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const APP = "http://127.0.0.1:3100";
const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : fallback;
};
const LABEL = arg("label", "now");
const SHOTS = process.argv.includes("--shots");
const OUT = join(root, ".echo-cache", "lucid");
const EVIDENCE = join(root, "docs", "continuity", "evidence");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
mkdirSync(OUT, { recursive: true });

const children = [];
function start(cmd, args, ready) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { cwd: root, env: { ...process.env, NEXT_TELEMETRY_DISABLED: "1" }, stdio: ["ignore", "pipe", "pipe"] });
    children.push(child);
    let out = "";
    const onData = (d) => {
      out += d;
      if (out.includes(ready)) resolve(child);
    };
    child.stdout.on("data", onData);
    child.stderr.on("data", onData);
    child.on("exit", (code) => reject(new Error(`${cmd} exited (${code}):\n${out.slice(-2000)}`)));
  });
}
const stopAll = () => children.forEach((c) => c.kill("SIGTERM"));

async function waitFor(what, test, timeout = 20_000) {
  const until = Date.now() + timeout;
  for (;;) {
    const v = await test();
    if (v) return v;
    if (Date.now() > until) throw new Error(`timed out waiting for ${what}`);
    await sleep(80);
  }
}
async function shot(page, name) {
  if (!SHOTS) return;
  mkdirSync(EVIDENCE, { recursive: true });
  await sleep(450);
  await page.screenshot({ path: join(EVIDENCE, `lucid-${LABEL}-${name}.jpg`), type: "jpeg", quality: 70 });
}
const pct = (xs, p) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length ? Math.round(s[Math.min(s.length - 1, Math.ceil((p / 100) * s.length) - 1)] * 10) / 10 : null;
};
const stats = (xs) => ({ n: xs.length, p50: pct(xs, 50), p95: pct(xs, 95), max: xs.length ? Math.round(Math.max(...xs) * 10) / 10 : null });

async function enterDemo(page) {
  await page.goto(`${APP}/demo`);
  await page.getByRole("button", { name: /Start the demo/ }).first().click();
  await page.getByTestId("quick-actions-plus").waitFor({ timeout: 40_000 });
  await sleep(900);
  const hide = page.getByRole("button", { name: "Hide the guide" });
  if (await hide.count()) await hide.first().click();
}
async function go(page, href) {
  const link = page.locator(`a[href="${href}"]`).first();
  if (await link.count()) await link.click();
  else await page.goto(`${APP}${href}`);
  await page.waitForURL(`**${href}`, { timeout: 20_000 });
  await sleep(700);
}
const ws = (page) => page.getByTestId("echo-workspace");
async function openEcho(page, area = "subjects") {
  if (!page.url().endsWith(`/${area}`)) await go(page, `/${area}`);
  await page.locator(`[data-testid="ask-echo"][data-area="${area}"]`).first().click();
  await page.getByTestId("echo-home").waitFor({ timeout: 30_000 });
  await waitFor("the briefing", async () => (await page.getByTestId("echo-briefing").getAttribute("data-phase").catch(() => null)) === "ready" || (await page.getByTestId("echo-home").getAttribute("data-phase").catch(() => null)) === "ready");
}
async function closeEcho(page) {
  if (await page.getByTestId("echo-close").count()) await page.getByTestId("echo-close").click();
  await ws(page).waitFor({ state: "detached" });
}
/** Back to the home with an empty composer, whatever is on screen. */
async function home(page) {
  for (let i = 0; i < 8 && !(await page.getByTestId("echo-home").count()); i++) {
    // A review or a question: cancel it, or go back to the words and clear them.
    for (const id of ["echo-review-cancel", "echo-clear", "echo-edit-words-review", "learning-map-back", "horizon-back", "echo-discover-back", "echo-start-over", "echo-back-home"]) {
      if (await page.getByTestId(id).count()) {
        await page.getByTestId(id).first().click();
        break;
      }
    }
    await sleep(350);
  }
  await page.getByTestId("echo-home").waitFor({ timeout: 10_000 });
  if (await page.getByTestId("echo-answer-close").count()) await page.getByTestId("echo-answer-close").click();
  const box = page.getByTestId("echo-transcript-text");
  if ((await box.count()) && (await box.inputValue()).trim()) await box.fill("");
  await sleep(250);
}

/** What the home shows, in the first screen and in all. */
async function density(page) {
  return page.evaluate(() => {
    const w = document.querySelector('[data-testid="echo-workspace"]');
    for (let p = document.getElementById("echo-composer")?.parentElement; p; p = p.parentElement) if (p.scrollTop) p.scrollTop = 0;
    const scroller = w.querySelector("[data-flow-scroll]") ?? w;
    const cut = Math.min(window.innerHeight, scroller.getBoundingClientRect().bottom);
    const accent = getComputedStyle(document.documentElement).getPropertyValue("--accent").trim().split(/\s+/).join(", ");
    const shown = (el) => {
      const r = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      return r.width > 1 && r.height > 1 && cs.visibility !== "hidden" && cs.display !== "none" && Number(cs.opacity) > 0.05 && !el.closest(".sr-only") && !el.closest('[aria-hidden="true"]');
    };
    const first = (el) => {
      const r = el.getBoundingClientRect();
      return r.top < cut && r.bottom > 0;
    };
    const controls = [...w.querySelectorAll("button, a[href], textarea, input, select")].filter(shown);
    const filled = controls.filter((el) => !el.disabled && getComputedStyle(el).backgroundColor.replace(/\s/g, "") === `rgb(${accent})`.replace(/\s/g, ""));
    let words = 0;
    let firstWords = 0;
    const tw = document.createTreeWalker(w, NodeFilter.SHOW_TEXT);
    for (let n = tw.nextNode(); n; n = tw.nextNode()) {
      const p = n.parentElement;
      if (!p || !shown(p)) continue;
      const k = (n.textContent ?? "").trim().split(/\s+/).filter(Boolean).length;
      words += k;
      if (first(p)) firstWords += k;
    }
    const recs = [...w.querySelectorAll('[data-testid="continuity-recommendation"]')].filter(shown);
    return {
      controls: controls.length,
      controlsFirstScreen: controls.filter(first).length,
      filledActions: filled.length,
      filledActionsFirstScreen: filled.filter(first).length,
      filledLabels: filled.map((el) => (el.textContent ?? "").trim().slice(0, 40)),
      words,
      wordsFirstScreen: firstWords,
      headings: [...w.querySelectorAll("h2, h3, h4")].filter(shown).length,
      recommendationCards: recs.length,
      recommendationCardsFirstScreen: recs.filter(first).length,
      scrollHeight: Math.round(scroller.scrollHeight),
      screen: Math.round(cut),
    };
  });
}

/* ── journeys: each step is [kind, target, extra]; clicks and typed characters are counted ── */

const JOURNEYS = {
  before: {
    "record a study entry (to the review)": [["click", '[data-testid="echo-shortcut"][data-shortcut="record"]'], ["type", "Polity for 45 minutes"], ["click", '[data-testid="echo-read"]'], ["see", '[data-testid="echo-review"], [data-testid="echo-question"]']],
    "start today's plan (to the time question)": [["click", '[data-testid="echo-shortcut"][data-shortcut="plan"]'], ["see", '[data-testid="horizon-plan"]']],
    "see what to revise": [["click", '[data-testid="echo-shortcut"][data-shortcut="revise"]'], ["see", '[data-testid="echo-answer"]']],
    "see syllabus coverage": [["click", '[data-testid="echo-open-map"]'], ["see", '[data-testid="learning-totals"]']],
    "see whether a goal fits (Foresight)": [["click", '[data-testid="echo-open-foresight"]'], ["see", '[data-testid="horizon-foresight-compare"]']],
    "create a goal (to the review)": [["click", '[data-testid="echo-shortcut"][data-shortcut="goal"]'], ["type", "study 20 hours this week"], ["click", '[data-testid="echo-read"]'], ["see", '[data-testid="echo-review"], [data-testid="echo-question"]']],
    "record a mock test, found without typing a command (to the review)": [["click", '[data-testid="echo-discover-toggle"]', { ifMissing: '[data-testid="echo-discover"]' }], ["click", '[data-testid="echo-discover-intention"][data-category="record"]'], ["click", '[data-testid="echo-example"]', { hasText: "mock" }], ["click", '[data-testid="echo-read"]'], ["see", '[data-testid="echo-review"], [data-testid="echo-question"]']],
    "undo the last save (to its review)": [["setup", "save"], ["click", '[data-testid="echo-history-button"]'], ["click", '[data-testid="echo-history-undo"]'], ["see", '[data-testid="echo-review"]']],
  },
  // LUCID: the same tasks on the new home. Typing still works everywhere; the guided ways need no typing.
  after: {
    "record a study entry (to the review), guided": [["click", '[data-testid="echo-shortcut"][data-shortcut="record"]'], ["click", '[data-testid="echo-record-what"][data-what="study"]'], ["click", '[data-testid="echo-record-subject"]', { hasText: "Polity" }], ["click", '[data-testid="echo-record-minutes"][data-minutes="45"]'], ["click", '[data-testid="echo-record-review"]'], ["see", '[data-testid="echo-review"], [data-testid="echo-question"]']],
    "record a study entry (to the review), typed": [["click", '[data-testid="echo-transcript-text"]', { free: true }], ["type", "Today I studied Polity for 45 minutes"], ["click", '[data-testid="echo-read"]'], ["see", '[data-testid="echo-review"], [data-testid="echo-question"]']],
    "start today's plan (to the time question)": [["click", '[data-testid="echo-shortcut"][data-shortcut="plan"]'], ["click", '[data-testid="horizon-objective-today"]'], ["see", '[data-testid="horizon-time-card"], [data-testid="horizon-time-summary"]']],
    "see what to revise": [["click", '[data-testid="echo-shortcut"][data-shortcut="revise"]'], ["see", '[data-testid="echo-answer"]']],
    "see syllabus coverage": [["click", '[data-testid="echo-shortcut"][data-shortcut="progress"]'], ["see", '[data-testid="echo-progress-covered"]']],
    "see every subject (the Learning Map)": [["click", '[data-testid="echo-shortcut"][data-shortcut="progress"]'], ["click", '[data-testid="echo-open-map"]'], ["see", '[data-testid="learning-totals"]']],
    "see whether a goal fits (Foresight)": [["click", '[data-testid="echo-shortcut"][data-shortcut="progress"]'], ["click", '[data-testid="echo-open-foresight"]'], ["see", '[data-testid="horizon-foresight-result"]']],
    "create a goal (to the review)": [["click", '[data-testid="echo-discover-toggle"]'], ["click", '[data-testid="echo-discover-intention"][data-category="goal"]'], ["click", '[data-testid="echo-discover-guided"][data-kind="compose"]'], ["type", "study 20 hours this week"], ["click", '[data-testid="echo-read"]'], ["see", '[data-testid="echo-review"], [data-testid="echo-question"]']],
    "record a mock test, found without typing a command (to the review)": [["click", '[data-testid="echo-discover-toggle"]'], ["click", '[data-testid="echo-discover-intention"][data-category="record"]'], ["click", '[data-testid="echo-example"]', { hasText: "mock" }], ["click", '[data-testid="echo-read"]'], ["see", '[data-testid="echo-review"], [data-testid="echo-question"]']],
    "undo the last save (to its review)": [["setup", "save"], ["click", '[data-testid="echo-history-button"]'], ["click", '[data-testid="echo-history-undo"]'], ["see", '[data-testid="echo-review"]']],
  },
};

/** Not counted: a study entry saved through Echo's review, so there is a save to undo or correct. */
async function setupSave(page) {
  await page.getByTestId("echo-transcript-text").fill("Today I studied Geography for 25 minutes");
  await page.getByTestId("echo-read").click();
  await page.getByTestId("echo-save").waitFor({ timeout: 20_000 });
  await waitFor("Confirm", async () => !(await page.getByTestId("echo-save").isDisabled()));
  await page.getByTestId("echo-save").click();
  await page.getByTestId("echo-outcome").waitFor({ timeout: 20_000 });
  await home(page);
}

async function runJourney(page, steps) {
  let clicks = 0;
  let typed = 0;
  let t0 = Date.now();
  if (steps[0]?.[0] === "setup") {
    if (steps[0][1] === "save") await setupSave(page);
    steps = steps.slice(1);
    t0 = Date.now();
  }
  for (const [kind, target, extra] of steps) {
    if (kind === "setup") {
      if (target === "save") await setupSave(page);
      continue;
    }
    if (kind === "click") {
      if (extra?.ifMissing && (await page.locator(extra.ifMissing).count())) continue;
      const loc = extra?.hasText ? page.locator(target, { hasText: extra.hasText }).first() : page.locator(target).first();
      await loc.waitFor({ timeout: 15_000 });
      await loc.scrollIntoViewIfNeeded();
      await loc.click();
      if (!extra?.free) clicks++;
      await sleep(250);
    } else if (kind === "type") {
      await page.keyboard.type(target);
      typed += target.length;
    } else if (kind === "see") {
      await page.locator(target).first().waitFor({ timeout: 20_000 });
    }
  }
  return { clicks, typedCharacters: typed, ms: Date.now() - t0 };
}

/* ── timings, inside the page ── */

/** Clicks `sel` and resolves with the ms until `until` is in the page and painted (two frames). */
async function timeClick(page, sel, until) {
  return page.evaluate(
    async ({ sel, until }) => {
      const el = document.querySelector(sel);
      if (!el) throw new Error(`no ${sel}`);
      const t0 = performance.now();
      el.click();
      for (;;) {
        await new Promise((r) => requestAnimationFrame(r));
        if (document.querySelector(until)) break;
        if (performance.now() - t0 > 15000) throw new Error(`no ${until}`);
      }
      await new Promise((r) => requestAnimationFrame(r));
      return performance.now() - t0;
    },
    { sel, until },
  );
}
/**
 * Keystrokes typed for real in the composer, measured by the browser's Event Timing API (as INP is):
 * `processing` is the time the page's own handlers took; `toPaint` runs to the next frame painted.
 */
async function timeTyping(page, text) {
  await page.evaluate(() => {
    window.__lucidEvents = [];
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) if (e.name === "keydown" || e.name === "input" || e.name === "keypress") window.__lucidEvents.push({ name: e.name, duration: e.duration, processing: e.processingEnd - e.processingStart });
    }).observe({ type: "event", durationThreshold: 16, buffered: false });
  });
  await page.getByTestId("echo-transcript-text").focus();
  for (const ch of text) {
    await page.keyboard.type(ch);
    await sleep(90);
  }
  await sleep(400);
  return page.evaluate(() => window.__lucidEvents);
}
/** A what-if slider step: the input to the words being worked out again and painted. */
async function timeSlider(page) {
  return page.evaluate(async () => {
    const el = document.querySelector('[data-testid="horizon-foresight-slider"]');
    const words = document.querySelector('[data-testid="horizon-foresight-words"]');
    const before = words?.textContent;
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
    const next = Number(el.value) >= 900 ? 60 : Number(el.value) + 15;
    const t0 = performance.now();
    set.call(el, String(next));
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
    for (let i = 0; i < 60; i++) {
      await new Promise((r) => requestAnimationFrame(r));
      if (words?.textContent !== before) break;
    }
    return performance.now() - t0;
  });
}

function bundle() {
  const dir = join(root, ".next", "static", "chunks");
  const files = [];
  const walk = (d) => {
    for (const f of readdirSync(d)) {
      const p = join(d, f);
      if (statSync(p).isDirectory()) walk(p);
      else if (f.endsWith(".js")) files.push(p);
    }
  };
  walk(dir);
  let total = 0;
  let totalGz = 0;
  const echo = [];
  for (const f of files) {
    const buf = readFileSync(f);
    total += buf.length;
    const gz = gzipSync(buf).length;
    totalGz += gz;
    const s = buf.toString("utf8");
    if (s.includes("echo-workspace") || s.includes("echo-home") || s.includes("horizon-plan") || s.includes("learning-map")) echo.push({ file: f.slice(dir.length + 1), bytes: buf.length, gzip: gz });
  }
  return { allChunksBytes: total, allChunksGzip: totalGz, echoChunks: echo, echoBytes: echo.reduce((a, c) => a + c.bytes, 0), echoGzip: echo.reduce((a, c) => a + c.gzip, 0) };
}

async function main() {
  const result = { label: LABEL, at: new Date().toISOString(), commit: null, density: {}, journeys: {}, timings: {}, bundle: bundle() };
  try {
    result.commit = (await import("node:child_process")).execSync("git rev-parse --short HEAD", { cwd: root }).toString().trim();
  } catch {}
  await start(process.execPath, ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", "3100"], "Ready");
  const browser = await chromium.launch();
  try {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    await ctx.addInitScript(() => localStorage.setItem("doordie:walkthrough:auto", "off"));
    const page = await ctx.newPage();
    await enterDemo(page);
    await openEcho(page);

    // Density, on the home as it opens (Discover closed).
    if (await page.getByTestId("echo-discover").count()) await page.getByTestId("echo-discover-toggle").click();
    for (const [w, h] of [[1440, 900], [390, 844]]) {
      await page.setViewportSize({ width: w, height: h });
      await sleep(500);
      result.density[`${w}x${h}`] = await density(page);
      await shot(page, `home-${w}`);
    }
    await page.setViewportSize({ width: 1440, height: 900 });

    // Journeys, each from the home.
    for (const [name, steps] of Object.entries(JOURNEYS[LABEL] ?? JOURNEYS.before)) {
      try {
        await home(page);
        result.journeys[name] = await runJourney(page, steps);
      } catch (e) {
        result.journeys[name] = { error: String(e.message ?? e).slice(0, 200) };
        console.error(`journey "${name}": ${result.journeys[name].error}`);
        // Start again from a fresh Echo.
        await closeEcho(page).catch(() => {});
        await openEcho(page).catch(() => {});
      }
      if (name.startsWith("record a study entry") && !name.endsWith("typed")) await shot(page, "record-review");
      if (name.startsWith("start today's plan")) await shot(page, "plan-start");
      if (name.startsWith("see what to revise")) await shot(page, "revise");
      if (name.startsWith("see syllabus")) await shot(page, "progress");
      if (name.startsWith("see whether a goal")) await shot(page, "goal-fits");
    }

    // Timings.
    await home(page);
    await closeEcho(page);
    const opens = [];
    for (let i = 0; i < 8; i++) {
      opens.push(await timeClick(page, '[data-testid="ask-echo"][data-area="subjects"]', '[data-testid="echo-home"]'));
      await page.getByTestId("echo-home").waitFor();
      await sleep(400);
      await closeEcho(page);
      await sleep(300);
    }
    result.timings["Echo opens (Ask Echo → the home painted)"] = stats(opens);
    await openEcho(page);
    await page.getByTestId("echo-transcript-text").fill("");
    const events = await timeTyping(page, "Today I studied Polity for two hours");
    // Event Timing reports only events of 16 ms or more; shorter ones are counted as under 16.
    const typedKeys = "Today I studied Polity for two hours".length;
    const slow = events.filter((e) => e.name === "keydown");
    result.timings["a composer keystroke, the page's own handlers (Event Timing)"] = { ...stats(events.map((e) => e.processing)), reported: events.length, keystrokes: typedKeys, note: "events under 16 ms aren't reported by the browser" };
    result.timings["a composer keystroke, to the next paint (Event Timing)"] = { ...stats(slow.map((e) => e.duration)), keystrokesOver16ms: slow.length, keystrokes: typedKeys };
    await page.getByTestId("echo-transcript-text").fill("");
    await sleep(300);
    const plans = [];
    const planSel = LABEL === "before" ? '[data-testid="echo-shortcut"][data-shortcut="plan"]' : '[data-testid="echo-shortcut"][data-shortcut="plan"]';
    for (let i = 0; i < 6; i++) {
      await home(page);
      plans.push(await timeClick(page, planSel, '[data-testid="horizon-plan"]'));
    }
    result.timings["the planner opens (shortcut → panel painted)"] = stats(plans);
    // The plan worked out once the time is given.
    await home(page);
    await page.locator(planSel).click();
    await page.getByTestId("horizon-plan").waitFor();
    if (await page.getByTestId("horizon-objective-today").count()) await page.getByTestId("horizon-objective-today").click();
    const planReady = [];
    for (const m of [60, 120, 180, 60, 120, 180]) {
      // LUCID: once answered, the time is a line with Change; reopened first (not timed), then the choice is.
      if (await page.getByTestId("horizon-time-change").count()) {
        await page.getByTestId("horizon-time-change").click();
        await sleep(150);
      }
      if (!(await page.getByTestId(`horizon-time-${m}`).count())) break;
      planReady.push(await timeClick(page, `[data-testid="horizon-time-${m}"]`, '[data-testid="horizon-plan"][data-phase="ready"], [data-testid="horizon-plan"][data-phase="needsEstimates"], [data-testid^="horizon-estimate-"]'));
      await sleep(200);
    }
    result.timings["a plan worked out again on a new time (choice → painted)"] = stats(planReady);
    // Learning Map.
    const maps = [];
    for (let i = 0; i < 6; i++) {
      await home(page);
      const mapSel = (await page.getByTestId("echo-open-map").count()) ? '[data-testid="echo-open-map"]' : '[data-testid="echo-shortcut"][data-shortcut="progress"]';
      maps.push(await timeClick(page, mapSel, '[data-testid="learning-map"], [data-testid="echo-progress"]'));
    }
    result.timings["your progress / the Learning Map opens (press → painted)"] = stats(maps);
    // A what-if slider step.
    await home(page);
    const fsel = (await page.getByTestId("echo-open-foresight").count()) ? '[data-testid="echo-open-foresight"]' : null;
    if (fsel) await page.locator(fsel).click();
    else {
      await page.locator('[data-testid="echo-shortcut"][data-shortcut="progress"]').click();
      await page.getByTestId("echo-open-foresight").click();
    }
    await page.getByTestId("horizon-foresight-slider").waitFor();
    const slides = [];
    for (let i = 0; i < 20; i++) slides.push(await timeSlider(page));
    result.timings["a what-if slider step (input → words painted)"] = stats(slides);
    // A review, from typed words.
    const reviews = [];
    for (let i = 0; i < 5; i++) {
      await home(page);
      await page.getByTestId("echo-transcript-text").fill(`Today I studied Geography for ${20 + i} minutes`);
      reviews.push(await timeClick(page, '[data-testid="echo-read"]', '[data-testid="echo-review"], [data-testid="echo-question"]'));
      await home(page);
    }
    result.timings["a review from typed words (Review → painted)"] = stats(reviews);
  } finally {
    await browser.close();
    stopAll();
  }
  writeFileSync(join(OUT, `${LABEL}.json`), JSON.stringify(result, null, 2));
  console.log(JSON.stringify({ density: result.density, journeys: result.journeys, timings: result.timings, bundle: { echoBytes: result.bundle.echoBytes, echoGzip: result.bundle.echoGzip, allChunksGzip: result.bundle.allChunksGzip } }, null, 2));
}

main().catch((e) => {
  console.error("✗", e?.message ?? e);
  stopAll();
  process.exit(1);
});
