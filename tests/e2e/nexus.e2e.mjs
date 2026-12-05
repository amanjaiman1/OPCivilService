/* ════════════════════════════════════════════════════════════════
   PROJECT NEXUS — the new Echo in a real browser (the interactive demo)
   It builds nothing: build first, with the concepts page included, then run it:

       NEXT_PUBLIC_NEXUS_CONCEPTS=1 npx next build
       npm run test:e2e:nexus                    # add -- --screenshots to refresh docs/nexus/evidence

   It starts `next start` on :3100 with that build, opens the demo (the
   sample account, in this tab's memory only: the demo writes nowhere) and
   checks:

   · Short Term Goals grouped by category, with quick category choices
   · Echo opened from Goals ("Set a goal with Echo"): the home, at nine
     widths from 320 to 1920 px, in all four themes, nothing sideways
     and nothing cut off at the side
   · a question answered from the records, writing nothing
   · "I want to run 30 km this week" reviewed and saved as a Health goal
   · the sample already has 5.4 km run today, so "I ran 4 km today" is
     asked about (add or total); added, the preview and then the verified
     outcome both show the running goal moving by exactly 4 km
   · "Add another two kilometres": read as a follow-up, shown as the whole
     sentence, +2 km; "Actually, I ran only 3 km today": the day set to 3
   · today's run cleared in My Health's own form: the goal card loses it
   · Discover Echo: an example fills the composer and saves nothing
   · reduced motion: nothing in the home animates
   · the three design concepts

   Screenshots go to docs/nexus/evidence (only with --screenshots).
   ════════════════════════════════════════════════════════════════ */

import { spawn } from "node:child_process";
import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const APP = "http://127.0.0.1:3100";
const EVIDENCE = join(root, "docs", "nexus", "evidence");
const SHOTS = process.argv.includes("--screenshots");
const WIDTHS = [320, 360, 375, 390, 430, 768, 1024, 1440, 1920];
const THEMES = ["Lavender", "Light", "Dark", "Crimson Liquid Glass"];
const heightOf = (w) => (w < 600 ? 844 : w < 1200 ? 1024 : w < 1600 ? 900 : 1080);
const env = { ...process.env, NEXT_TELEMETRY_DISABLED: "1" };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const children = [];
function start(cmd, args, ready) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { cwd: root, env, stdio: ["ignore", "pipe", "pipe"] });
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

let passed = 0;
const results = [];
/** The page a scenario is driving, so a failure can say what was on screen. */
let current = null;
async function scenario(name, fn) {
  process.stdout.write(`• ${name} … `);
  const t = Date.now();
  try {
    await fn();
  } catch (e) {
    if (current) {
      const dir = join(root, ".echo-cache", "nexus");
      mkdirSync(dir, { recursive: true });
      await current.screenshot({ path: join(dir, "e2e-failure.png") }).catch(() => {});
      const seen = await current
        .evaluate(() => {
          const w = document.querySelector('[data-testid="echo-workspace"]');
          return w ? `[stage ${w.getAttribute("data-stage")}] ${w.innerText}` : document.body.innerText.slice(0, 1500);
        })
        .catch(() => "");
      console.error(`\n--- on screen ---\n${seen.slice(0, 2500)}\n---`);
    }
    throw e;
  }
  passed++;
  results.push({ name, ms: Date.now() - t });
  console.log("✓");
}
function check(cond, message) {
  if (!cond) throw new Error(message);
}
async function waitFor(what, test, timeout = 20_000) {
  const until = Date.now() + timeout;
  for (;;) {
    const value = await test();
    if (value) return value;
    if (Date.now() > until) throw new Error(`timed out waiting for ${what}`);
    await sleep(100);
  }
}
async function shot(page, name) {
  if (!SHOTS) return;
  mkdirSync(EVIDENCE, { recursive: true });
  await sleep(450);
  await page.screenshot({ path: join(EVIDENCE, `${name}.jpg`), type: "jpeg", quality: 70 });
}

const ws = (page) => page.getByTestId("echo-workspace");
const stageOf = async (page) => (await ws(page).getAttribute("data-stage")) ?? "";

async function newPage(browser, opts = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, ...opts });
  await ctx.addInitScript(() => {
    try {
      localStorage.setItem("doordie:walkthrough:auto", "off");
    } catch {
      /* storage blocked */
    }
  });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => console.error("\n[pageerror]", e.message));
  current = page;
  return { ctx, page };
}

async function enterDemo(page) {
  await page.goto(`${APP}/demo`);
  await page.getByRole("button", { name: /Start the demo/ }).first().click();
  await page.getByTestId("quick-actions-plus").waitFor({ timeout: 40_000 });
  await sleep(900);
  // The demo's guided tour sits over the page's corner; hidden, so the pictures show the page.
  const hide = page.getByRole("button", { name: "Hide the guide" });
  if (await hide.count()) await hide.first().click();
}

/** Moves inside the app without a page load, so the demo's sample stays in memory. */
async function go(page, href) {
  const link = page.locator(`a[href="${href}"]`).first();
  if (await link.count()) {
    await link.click();
  } else {
    await page.evaluate((h) => {
      window.history.pushState({}, "", h);
      window.dispatchEvent(new PopStateEvent("popstate"));
    }, href);
  }
  await page.waitForURL(`**${href}`, { timeout: 20_000 });
  await sleep(700);
}

async function pickTheme(page, theme) {
  await page.getByRole("button", { name: "Appearance" }).first().click();
  const dialog = page.getByRole("dialog", { name: "Appearance" });
  await dialog.getByRole("radiogroup", { name: "Theme" }).getByRole("radio", { name: new RegExp(`^${theme}`) }).click();
  await sleep(550);
  await page.keyboard.press("Escape");
  await dialog.waitFor({ state: "detached" });
}

async function openEchoFrom(page, area) {
  const button = page.locator(`[data-testid="ask-echo"][data-area="${area}"]`).first();
  await button.waitFor({ timeout: 20_000 });
  await button.click();
  await ws(page).waitFor({ timeout: 30_000 });
  await page.getByTestId("echo-home").waitFor({ timeout: 30_000 });
}

async function closeEcho(page) {
  if (await page.getByTestId("echo-close").count()) await page.getByTestId("echo-close").click();
  await ws(page).waitFor({ state: "detached" });
}

async function typeAndReview(page, text) {
  const box = page.getByTestId("echo-transcript-text");
  await box.fill("");
  await box.fill(text);
  await page.getByTestId("echo-read").click();
}

/** Waits for the review, allowing health readings when Echo asks (as it should); says whether the changes or a question came first. */
async function reachReview(page) {
  await waitFor("the review", async () => (await stageOf(page)) === "review", 30_000);
  for (let i = 0; i < 80; i++) {
    if (await page.getByTestId("echo-review").count()) return "review";
    if (await page.getByTestId("echo-question").count()) return "question";
    const allow = page.locator('[data-testid^="echo-allow-"]');
    if (await allow.count()) await allow.first().click();
    await sleep(250);
  }
  throw new Error("neither the changes nor a question came");
}

async function save(page) {
  await page.getByTestId("echo-save").click();
  await page.getByTestId("echo-outcome").waitFor({ timeout: 30_000 });
}

async function startOver(page) {
  await page.getByTestId("echo-start-over").click();
  await page.getByTestId("echo-home").waitFor({ timeout: 20_000 });
}

async function noSideways(page, where) {
  const over = await page.evaluate(() => {
    const el = document.scrollingElement;
    const dialog = document.querySelector('[data-testid="echo-workspace"]');
    const d = dialog ? dialog.scrollWidth - dialog.clientWidth : 0;
    return { page: el ? el.scrollWidth - el.clientWidth : 0, dialog: d };
  });
  check(over.page <= 1 && over.dialog <= 1, `${where}: scrolls sideways (${JSON.stringify(over)})`);
  await nothingCutOff(page, '[data-testid="echo-workspace"]', where);
}

/**
 * Nothing inside `root` is cut off at the side. A column that grows wider
 * than the dialog is clipped by the stage's overflow, so it never scrolls
 * sideways and the check above can't see it; this one can. Each element is
 * measured against the nearest ancestor that clips it (or the window).
 * Rows meant to scroll sideways (a row of chips) and decoration hidden from
 * assistive technology (the orb's glow) are left out.
 */
async function nothingCutOff(page, root, where) {
  const bad = await page.evaluate((sel) => {
    const rootEl = document.querySelector(sel);
    if (!rootEl) return [];
    const vw = document.documentElement.clientWidth;
    const out = [];
    for (const el of rootEl.querySelectorAll("*")) {
      const r = el.getBoundingClientRect();
      if (r.width <= 1 || r.height <= 1 || el.closest('[aria-hidden="true"]')) continue;
      let p = el.parentElement;
      let clip = null;
      while (p) {
        const ox = getComputedStyle(p).overflowX;
        if (ox !== "visible") {
          clip = { el: p, ox };
          break;
        }
        p = p.parentElement;
      }
      if (clip && (clip.ox === "auto" || clip.ox === "scroll") && clip.el !== document.scrollingElement) continue;
      const box = clip && clip.el !== document.scrollingElement ? clip.el.getBoundingClientRect() : { left: 0, right: vw };
      if (r.right > box.right + 1 || r.left < box.left - 1) {
        const text = (el.textContent ?? "").trim().slice(0, 30);
        out.push(`<${el.tagName.toLowerCase()}> "${text}" at ${Math.round(r.left)}–${Math.round(r.right)}, its box ${Math.round(box.left)}–${Math.round(box.right)}`);
      }
    }
    return out.slice(0, 4);
  }, root);
  check(!bad.length, `${where}: cut off at the side: ${bad.join("; ")}`);
}

/** Scrolls whatever scrolls so the element sits `offset` px below the top (clear of the sticky header and the demo's banner). */
async function bringToTop(page, testId, offset) {
  await page.evaluate(
    ({ id, offset }) => {
      const el = document.querySelector(`[data-testid="${id}"]`);
      if (!el) return;
      el.scrollIntoView({ block: "start" });
      let p = el.parentElement;
      while (p && !(p.scrollHeight > p.clientHeight && /auto|scroll/.test(getComputedStyle(p).overflowY))) p = p.parentElement;
      (p ?? window).scrollBy(0, -offset);
    },
    { id: testId, offset },
  );
  await sleep(200);
}

/** "Run 30 km this week: 9.4 → 13.4 of 30 km" (or "now 7 of 30 km after the correction"), from a connected-progress list. */
async function goalMove(list, title) {
  const rows = await list.getByTestId("echo-connected-row").allInnerTexts();
  const row = rows.find((r) => r.startsWith(`${title}:`));
  check(row, `no row for “${title}” in: ${JSON.stringify(rows)}`);
  // The arrow is drawn, and read out as "to".
  const moved = /:\s*(\d+(?:\.\d+)?)\s*(?:→|to)\s*(\d+(?:\.\d+)?)\s*of\s*(\d+(?:\.\d+)?)/.exec(row);
  if (moved) return { from: Number(moved[1]), to: Number(moved[2]), of: Number(moved[3]), row };
  const now = /:\s*now\s*(\d+(?:\.\d+)?)\s*of\s*(\d+(?:\.\d+)?).*after the correction/.exec(row);
  check(now, `can't read the row: ${row}`);
  return { from: null, to: Number(now[1]), of: Number(now[2]), row };
}
const near = (a, b) => Math.abs(a - b) < 0.051;

/** The running goal's figure on Short Term Goals: its card, or the focus at the top when it's the goal due soonest. */
function goalPanel(page, title) {
  return page.locator('[data-testid="goal-focus"], [data-testid="goal-card"]').filter({ hasText: title });
}
async function goalFigure(page, title) {
  const card = goalPanel(page, title);
  await card.first().waitFor({ timeout: 20_000 });
  const text = await card.first().innerText();
  const m = /(\d+(?:\.\d+)?)\s*\/\s*30\s*km/.exec(text);
  check(m, `no figure on the card: ${text.slice(0, 200)}`);
  return Number(m[1]);
}

/** Answers the question on screen with the choice whose words start with `starts`. */
async function choose(page, starts) {
  const option = page.getByTestId("echo-options").getByRole("button").filter({ hasText: starts });
  await option.first().waitFor({ timeout: 15_000 });
  await option.first().click();
}

async function main() {
  await start(process.execPath, ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", "3100"], "Ready");
  const browser = await chromium.launch();
  try {
    const { ctx, page } = await newPage(browser);
    await enterDemo(page);

    await scenario("Short Term Goals: grouped by category, with quick category choices", async () => {
      await go(page, "/goals");
      await page.getByTestId("goal-library").waitFor({ timeout: 20_000 });
      const groups = await page.getByTestId("goal-category-group").count();
      const choices = await page.getByTestId("goal-category-choices").count();
      check(groups >= 2 || choices === 0, `expected category groups (found ${groups})`);
      if (choices) {
        const first = page.getByTestId("goal-category-choices").locator("button").nth(1);
        const name = (await first.innerText()).replace(/\s+\d+$/, "").trim();
        await first.click();
        await waitFor("one category", async () => (await page.getByTestId("goal-category-group").count()) === 0);
        await page.getByTestId("goal-category-choices").locator("button").first().click();
        check(name.length > 0, "a category name");
      }
      await page.setViewportSize({ width: 390, height: 844 });
      await bringToTop(page, "goal-category-choices", 150);
      await shot(page, "goals-categories-390");
      await noSideways(page, "goals at 390");
      await nothingCutOff(page, '[data-testid="goal-library"]', "goals at 390");
      await page.setViewportSize({ width: 1440, height: 900 });
      await bringToTop(page, "goal-category-choices", 190);
      await shot(page, "goals-categories-1440");
    });

    await scenario("Echo opens from Goals: a greeting, the orb, the composer, the page's own next steps and four starting actions", async () => {
      await page.evaluate(() => window.scrollTo(0, 0));
      await openEchoFrom(page, "goals");
      check(await page.getByTestId("echo-greeting").isVisible(), "the greeting");
      check(await page.getByTestId("echo-signature-orb").isVisible(), "the orb");
      check((await page.getByTestId("echo-shortcut").count()) === 4, "four shortcuts");
      check((await page.getByTestId("echo-home").getAttribute("data-area")) === "goals", "opened from Goals");
      // LUCID: opened from Goals, that page's own next steps, one press away ("Can I reach my goal?", "Create a goal").
      const context = page.getByTestId("echo-context");
      check((await context.getAttribute("data-area")) === "goals" && /From Short Term Goals/.test(await context.innerText()), `the page Echo came from: ${await context.innerText()}`);
      const actions = (await page.getByTestId("echo-context-action").allInnerTexts()).map((t) => t.trim());
      check(actions.join(" | ") === "Can I reach my goal? | Create a goal", `its next steps: ${actions.join(" | ")}`);
      await shot(page, "echo-home-from-goals-1440");
    });

    await scenario("the home fits every width from 320 to 1920 px, nothing sideways, the composer and its button in reach", async () => {
      for (const w of WIDTHS) {
        await page.setViewportSize({ width: w, height: heightOf(w) });
        await sleep(250);
        await noSideways(page, `home at ${w}`);
        const read = page.getByTestId("echo-read");
        const box = await read.boundingBox();
        check(box && box.height >= 40, `the Review button at ${w} is ${box?.height}px`);
        await shot(page, `echo-home-${w}`);
      }
      await page.setViewportSize({ width: 1440, height: 900 });
    });

    await scenario("a question is answered from the records, and nothing is written", async () => {
      const before = await page.evaluate(() => document.querySelectorAll("[data-testid='echo-outcome']").length);
      await typeAndReview(page, "How much have I studied this week?");
      await page.getByTestId("echo-answer").waitFor({ timeout: 15_000 });
      const headline = await page.getByTestId("echo-answer-headline").innerText();
      check(/studied|No study time/.test(headline), `answer: ${headline}`);
      check((await stageOf(page)) === "tell", "still on the home: no review, nothing proposed");
      check((await page.evaluate(() => document.querySelectorAll("[data-testid='echo-outcome']").length)) === before, "no save");
      await shot(page, "echo-answer-1440");
      await page.setViewportSize({ width: 390, height: 844 });
      await shot(page, "echo-answer-390");
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.getByTestId("echo-answer-close").click();
    });

    await scenario("'I want to run 30 km this week' is reviewed as a Health goal and saved", async () => {
      await typeAndReview(page, "I want to run 30 km this week");
      check((await reachReview(page)) === "review", "a whole goal: nothing to ask");
      const text = await page.getByTestId("echo-review").innerText();
      check(/Health/.test(text) && /My Health/.test(text), "the review says Health and My Health");
      check(/30 km/.test(text), "the target with its unit");
      check(!/Before|Adding/.test(text), "an aim isn't recorded as a run");
      await noSideways(page, "the goal review at 1440");
      await shot(page, "echo-goal-review-1440");
      await save(page);
      await shot(page, "echo-goal-outcome-1440");
      await startOver(page);
    });

    // The sample account already has 5.4 km run today and 4 km earlier this
    // week, and a weekly goal counts the whole week: so these check exact
    // differences (+4, +2, the day set to 3, the day's run removed). The same
    // journey from an empty account, 0 → 4 → 6 → 3 → 0 of 30 km, runs
    // through Echo's pipeline and the store in tests/nexus-health.test.ts.
    const GOAL = "Run 30 km this week";
    let start = 0;

    await scenario("'I ran 4 km today' with 5.4 km already there: Echo asks add or total; adding moves the goal by exactly 4 km, previewed and then verified", async () => {
      await typeAndReview(page, "I ran 4 km today");
      check((await reachReview(page)) === "question", "a second run the same day is asked about, never guessed");
      const q = await page.getByTestId("echo-question").innerText();
      check(/Add to what's there, or make it the total\?/.test(q) && /5\.4 km/.test(q), `the question: ${q.slice(0, 300)}`);
      await shot(page, "echo-run-question-1440");
      await page.setViewportSize({ width: 390, height: 844 });
      await noSideways(page, "the question at 390");
      await shot(page, "echo-run-question-390");
      await page.setViewportSize({ width: 1440, height: 900 });
      await choose(page, "Add 4 km");
      await page.getByTestId("echo-review").waitFor({ timeout: 20_000 });
      const preview = page.getByTestId("echo-connected-preview");
      await preview.waitFor({ timeout: 15_000 });
      const pv = await goalMove(preview, GOAL);
      check(pv.from !== null && near(pv.to - pv.from, 4) && pv.of === 30, `preview: ${pv.row}`);
      start = pv.from;
      await shot(page, "echo-run-review-1440");
      await page.setViewportSize({ width: 390, height: 844 });
      await noSideways(page, "the review at 390");
      await shot(page, "echo-run-review-390");
      await page.setViewportSize({ width: 1440, height: 900 });
      await save(page);
      const outcome = page.getByTestId("echo-connected-outcome");
      await outcome.waitFor({ timeout: 15_000 });
      const ov = await goalMove(outcome, GOAL);
      check(near(ov.from, start) && near(ov.to, start + 4), `outcome: ${ov.row}`);
      await shot(page, "echo-run-outcome-1440");
      await page.setViewportSize({ width: 390, height: 844 });
      await noSideways(page, "the outcome at 390");
      await shot(page, "echo-run-outcome-390");
      await page.setViewportSize({ width: 1440, height: 900 });
      await startOver(page);
    });

    await scenario("'Add another two kilometres' is read with what was said before, shown as the whole sentence: +2 km", async () => {
      await typeAndReview(page, "Add another two kilometres");
      check((await reachReview(page)) === "review", "added to the same day: nothing to ask");
      const read = await page.getByTestId("echo-followup-read").innerText();
      check(/I ran another 2 km today/.test(read), `read as: ${read}`);
      const text = await page.getByTestId("echo-review").innerText();
      check(/11\.4 km/.test(text), `the day's run after it: ${text.slice(0, 400)}`);
      const pv = await goalMove(page.getByTestId("echo-connected-preview"), GOAL);
      check(near(pv.from, start + 4) && near(pv.to, start + 6), `preview: ${pv.row}`);
      await shot(page, "echo-followup-review-1440");
      await save(page);
      const ov = await goalMove(page.getByTestId("echo-connected-outcome"), GOAL);
      check(near(ov.to, start + 6), `outcome: ${ov.row}`);
      await startOver(page);
    });

    await scenario("'Actually, I ran only 3 km today' makes the day 3 km, said as a correction", async () => {
      await typeAndReview(page, "Actually, I ran only 3 km today");
      check((await reachReview(page)) === "review", "a correction is clear: nothing to ask");
      const text = await page.getByTestId("echo-review").innerText();
      check(/11\.4 km/.test(text) && /\b3 km/.test(text), `before and after: ${text.slice(0, 400)}`);
      const pv = await goalMove(page.getByTestId("echo-connected-preview"), GOAL);
      check(near(pv.to, start - 5.4 + 3), `preview: ${pv.row}`);
      await shot(page, "echo-correction-review-1440");
      await save(page);
      const ov = await goalMove(page.getByTestId("echo-connected-outcome"), GOAL);
      check(near(ov.to, start - 5.4 + 3), `outcome: ${ov.row}`);
      await shot(page, "echo-correction-outcome-1440");
      await closeEcho(page);
    });

    await scenario("today's run cleared in My Health's own form: the goal loses exactly that day", async () => {
      await go(page, "/goals");
      check(near(await goalFigure(page, GOAL), start - 5.4 + 3), "the card agrees with Echo's outcome");
      await goalPanel(page, GOAL).first().scrollIntoViewIfNeeded();
      await shot(page, "goals-running-goal-after-echo-1440");
      await go(page, "/wellbeing");
      await page.getByRole("button", { name: /Edit today|Log today/ }).first().click();
      const ran = page.getByTestId("life-form").getByLabel("Ran (km)");
      await ran.waitFor({ timeout: 15_000 });
      check((await ran.inputValue()) === "3", `the form shows Echo's 3 km (${await ran.inputValue()})`);
      await ran.fill("");
      await page.getByRole("button", { name: /^Save$/ }).last().click();
      await page.getByTestId("life-form").waitFor({ state: "detached", timeout: 15_000 });
      await go(page, "/goals");
      check(near(await goalFigure(page, GOAL), start - 5.4), "the goal lost today's 3 km and kept the rest of the week");
      await goalPanel(page, GOAL).first().scrollIntoViewIfNeeded();
      await shot(page, "goals-running-goal-1440");
    });

    await scenario("More things Echo can do: a need, then an example that fills the composer; nothing is sent or saved", async () => {
      await openEchoFrom(page, "goals");
      const box = page.getByTestId("echo-transcript-text");
      if ((await box.inputValue()).trim()) await box.fill("");
      await page.getByTestId("echo-home").waitFor();
      await page.getByTestId("echo-discover-toggle").click();
      await page.getByTestId("echo-discover").waitFor();
      check((await page.getByTestId("echo-discover-intention").count()) === 8, "eight needs");
      await page.locator('[data-testid="echo-discover-intention"][data-category="goal"]').click();
      await waitFor("the goal need", async () => (await page.getByTestId("echo-discover").getAttribute("data-category")) === "goal");
      // A message left from the last scenario's save, out of the pictures.
      for (const x of await page.getByRole("button", { name: "Dismiss this message" }).all()) await x.click().catch(() => {});
      await page.getByTestId("echo-discover").scrollIntoViewIfNeeded();
      await shot(page, "echo-discover-1440");
      await page.setViewportSize({ width: 390, height: 844 });
      await page.getByTestId("echo-discover").scrollIntoViewIfNeeded();
      await noSideways(page, "Discover at 390");
      await shot(page, "echo-discover-390");
      await page.setViewportSize({ width: 1440, height: 900 });
      const example = page.getByTestId("echo-example").first();
      const words = (await example.locator("span").first().innerText()).trim();
      await example.click();
      await page.getByTestId("echo-home").waitFor();
      await waitFor("the composer to hold the example", async () => (await box.inputValue()) === words);
      check((await stageOf(page)) === "tell", "nothing was sent");
      await shot(page, "echo-discover-picked-1440");
      await box.fill("");
    });

    await scenario("every theme paints the home: Lavender, Light, Dark and Crimson Liquid Glass", async () => {
      await closeEcho(page);
      for (const theme of THEMES) {
        await pickTheme(page, theme);
        await openEchoFrom(page, "goals");
        const slug = theme.toLowerCase().replace(/ /g, "-");
        await shot(page, `echo-home-${slug}-1440`);
        await page.setViewportSize({ width: 390, height: 844 });
        await noSideways(page, `${theme} at 390`);
        await shot(page, `echo-home-${slug}-390`);
        await page.setViewportSize({ width: 1440, height: 900 });
        await closeEcho(page);
      }
      await pickTheme(page, "Lavender");
    });
    await ctx.close();

    await scenario("reduced motion: nothing in Echo's home animates", async () => {
      const { ctx: c2, page: p2 } = await newPage(browser, { reducedMotion: "reduce" });
      await enterDemo(p2);
      await go(p2, "/goals");
      await openEchoFrom(p2, "goals");
      const running = await p2.evaluate(() => document.getAnimations().filter((a) => a.playState === "running" && (a.effect?.target instanceof Element) && a.effect.target.closest("[data-testid='echo-home']")).length);
      check(running === 0, `${running} animations running in the home`);
      await c2.close();
    });

    await scenario("a phone: the composer and its button stay in reach at 320 px", async () => {
      const { ctx: c3, page: p3 } = await newPage(browser, { viewport: { width: 320, height: 640 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
      await enterDemo(p3);
      await go(p3, "/goals");
      await openEchoFrom(p3, "goals");
      const box = await p3.getByTestId("echo-transcript-text").boundingBox();
      const read = await p3.getByTestId("echo-read").boundingBox();
      check(box && read && read.y + read.height <= 640 && box.width >= 220, `composer ${JSON.stringify(box)} button ${JSON.stringify(read)}`);
      await noSideways(p3, "phone 320");
      await shot(p3, "echo-home-phone-320");
      await c3.close();
    });

    await scenario("the three design concepts render", async () => {
      const { ctx: c4, page: p4 } = await newPage(browser);
      for (const concept of ["thread", "studio", "command"]) {
        await p4.goto(`${APP}/nexus-concepts?concept=${concept}`);
        await p4.getByTestId(`concept-${concept}`).waitFor({ timeout: 20_000 });
        await shot(p4, `concept-${concept}-1440`);
        await p4.setViewportSize({ width: 390, height: 844 });
        await sleep(200);
        await noSideways(p4, `concept ${concept} at 390`);
        await shot(p4, `concept-${concept}-390`);
        await p4.setViewportSize({ width: 1440, height: 900 });
      }
      await c4.close();
    });
  } finally {
    await browser.close();
    stopAll();
  }
  console.log(`\n${passed} scenarios passed.`);
  console.log(JSON.stringify(results));
}

main().catch((e) => {
  console.error("\n✗", e?.message ?? e);
  stopAll();
  process.exit(1);
});
