/* ════════════════════════════════════════════════════════════════
   ECHO CONTINUITY · PHASE 02 / PROJECT HORIZON in a real browser
   (the interactive demo). It builds nothing: build first, then run it:

       npx next build
       npm run test:e2e:horizon               # add -- --screenshots to refresh docs/continuity/evidence

   It starts `next start` on :3100 with that build, opens the demo (the
   sample account, in this tab's memory only) and checks, in Echo:

   · Plan my study (LUCID): what to plan first; the time asked next and
     nothing timed before it, then said in a line with Change; one
     estimate at a time, saying which work it's for; then a plan from
     the records, dated work kept on its day, the arithmetic a press away
   · "I have six hours available today", typed: time to plan with,
     never study recorded. The plan's change goes through Echo's own
     review as Roadmap changes (not a journal entry), is saved, read
     back from the records, and Focus is offered; the plan made again
     afterwards has nothing left to save
   · the rest of the week: time per day typed, a day marked
     unavailable leaves the plan, the choices chosen with the keyboard,
     a goal change approved on its own, "No change" saving nothing
   · "Can I reach my goal?": the answer first, said to change nothing;
     the slider with the keyboard; typed time and a missed day under
     "More options"; as things are beside a labelled hypothetical under
     "How this was worked out"; Reset; "Use this plan" opening a plan
   · the brief's what-if questions and planner requests, typed
   · coming back, asked in words: "Ready to continue?", the time
     choices, and the four ways for study that wasn't recorded
   · widths from 320 to 1920 px and four themes: nothing sideways or
     cut off; reduced motion: nothing animates

   A real gap (three days with nothing recorded) needs an account's own
   records: tests/e2e/horizon-accounts.e2e.mjs covers it.
   Screenshots go to docs/continuity/evidence (only with --screenshots).
   ════════════════════════════════════════════════════════════════ */

import { spawn } from "node:child_process";
import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const APP = "http://127.0.0.1:3100";
const EVIDENCE = join(root, "docs", "continuity", "evidence");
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
let current = null;
const pageErrors = [];
async function scenario(name, fn) {
  process.stdout.write(`• ${name} … `);
  const t = Date.now();
  try {
    await fn();
  } catch (e) {
    if (current) {
      const dir = join(root, ".echo-cache", "horizon");
      mkdirSync(dir, { recursive: true });
      await current.screenshot({ path: join(dir, "e2e-failure.png") }).catch(() => {});
      const seen = await current
        .evaluate(() => {
          const w = document.querySelector('[data-testid="echo-workspace"]');
          return w ? `[stage ${w.getAttribute("data-stage")}] ${w.innerText}` : document.body.innerText.slice(0, 1500);
        })
        .catch(() => "");
      console.error(`\n--- on screen ---\n${seen.slice(0, 3000)}\n---`);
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
/** The screen as the student sees it, scrolled to `el` first when given (Echo's column scrolls inside its dialog). */
async function shot(page, name, el) {
  if (!SHOTS) return;
  mkdirSync(EVIDENCE, { recursive: true });
  if (el) await el.first().scrollIntoViewIfNeeded().catch(() => {});
  await sleep(450);
  await page.screenshot({ path: join(EVIDENCE, `${name}.jpg`), type: "jpeg", quality: 70 });
}

const ws = (page) => page.getByTestId("echo-workspace");
const stageOf = (page) => ws(page).getAttribute("data-stage");
const plan = (page) => page.getByTestId("horizon-plan");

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
  page.on("pageerror", (e) => {
    pageErrors.push(e.message);
    console.error("\n[pageerror]", e.message);
  });
  current = page;
  return { ctx, page };
}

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
  else
    await page.evaluate((h) => {
      window.history.pushState({}, "", h);
      window.dispatchEvent(new PopStateEvent("popstate"));
    }, href);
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

async function openEcho(page, area = "subjects") {
  if (!page.url().endsWith(`/${area}`)) await go(page, `/${area}`);
  const button = page.locator(`[data-testid="ask-echo"][data-area="${area}"]`).first();
  await button.waitFor({ timeout: 20_000 });
  await button.click();
  await ws(page).waitFor({ timeout: 30_000 });
  await page.getByTestId("echo-home").waitFor({ timeout: 30_000 });
  await page.getByTestId("echo-briefing").waitFor({ timeout: 20_000 });
  await waitFor("the briefing to be worked out", async () => (await page.getByTestId("echo-briefing").getAttribute("data-phase")) === "ready");
}

async function closeEcho(page) {
  if (await page.getByTestId("echo-close").count()) await page.getByTestId("echo-close").click();
  await ws(page).waitFor({ state: "detached" });
}

/** Back to Echo's home from a panel or an outcome (LUCID: Back goes to the view a panel came from, so it may take a few). */
async function home(page) {
  for (let i = 0; i < 6 && !(await page.getByTestId("echo-home").count()); i++) {
    if (await page.getByTestId("horizon-back").count()) await page.getByTestId("horizon-back").first().click();
    else if (await page.getByTestId("learning-map-back").count()) await page.getByTestId("learning-map-back").click();
    else if (await page.getByTestId("echo-discover-back").count()) await page.getByTestId("echo-discover-back").click();
    else if (await page.getByTestId("echo-start-over").count()) await page.getByTestId("echo-start-over").click();
    else if (await page.getByTestId("echo-clear").count()) await page.getByTestId("echo-clear").click();
    await sleep(400);
  }
  await page.getByTestId("echo-home").waitFor({ timeout: 10_000 });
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

/** Nothing inside `root` is cut off at the side (measured against whatever clips it). */
async function nothingCutOff(page, rootSel, where) {
  const bad = await page.evaluate((sel) => {
    const rootEl = document.querySelector(sel);
    if (!rootEl) return [];
    const vw = document.documentElement.clientWidth;
    const out = [];
    for (const el of rootEl.querySelectorAll("*")) {
      const r = el.getBoundingClientRect();
      if (r.width <= 1 || r.height <= 1 || el.closest('[aria-hidden="true"]') || el.closest(".sr-only")) continue;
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
  }, rootSel);
  check(!bad.length, `${where}: cut off at the side: ${bad.join("; ")}`);
}

async function type(page, text) {
  const box = page.getByTestId("echo-transcript-text");
  await box.fill("");
  await box.fill(text);
  await page.getByTestId("echo-read").click();
}

async function ask(page, text) {
  await type(page, text);
  await page.getByTestId("echo-answer").waitFor({ timeout: 15_000 });
  return { kind: await page.getByTestId("echo-answer").getAttribute("data-kind"), headline: (await page.getByTestId("echo-answer-headline").innerText()).trim() };
}

/** Gives every estimate the plan asks for: revisions 30 min, topics 1 h, planned activities 45 min. */
async function giveEstimates(page) {
  for (const id of ["horizon-estimate-revision-30", "horizon-estimate-topic-60", "horizon-estimate-item-45"]) {
    if (await page.getByTestId(id).count()) {
      await page.getByTestId(id).click();
      await sleep(250);
    }
  }
}

const phaseOf = (page) => plan(page).getAttribute("data-phase");
/** LUCID: "Plan my study" asks what to plan first; then that plan. */
async function planShortcut(page, objective = "today") {
  await page.locator('[data-testid="echo-shortcut"][data-shortcut="plan"]').click();
  await plan(page).waitFor();
  check((await phaseOf(page)) === "choose", `what to plan, first (${await phaseOf(page)})`);
  await page.getByTestId(`horizon-objective-${objective}`).click();
  await waitFor("the plan", async () => (await phaseOf(page)) !== "choose");
}
/** LUCID: once the time is said, the plan shows it in a line ("2 h today · Change"); Change asks again. */
async function openTime(page) {
  if (await page.getByTestId("horizon-time-change").count()) await page.getByTestId("horizon-time-change").click();
  await page.getByTestId("horizon-time-card").waitFor();
}
/** LUCID: "Can I reach my goal?" is in "See my progress". */
async function openForesight(page) {
  if (!(await page.getByTestId("echo-progress").count())) {
    await page.locator('[data-testid="echo-shortcut"][data-shortcut="progress"]').click();
    await page.getByTestId("echo-progress").waitFor();
  }
  await page.getByTestId("echo-open-foresight").click();
  await page.getByTestId("horizon-foresight").waitFor();
}
/** LUCID: Foresight's other controls ("More options") and its arithmetic ("How this was worked out"), opened. */
async function disclose(page, testId) {
  const b = page.getByTestId(testId);
  if ((await b.getAttribute("aria-expanded")) !== "true") await b.click();
  await sleep(320);
}
/** Minutes as the app writes them: "45 min", "2 h", "7 h 20 min". */
const fmt = (m) => (m < 60 ? `${m} min` : m % 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m / 60} h`);

/** The plan on screen, ready: time and estimates given if it asks (a closed and reopened Echo starts its sitting again). */
async function readyPlan(page) {
  await plan(page).waitFor();
  if ((await phaseOf(page)) === "choose") await page.getByTestId("horizon-objective-today").click();
  await waitFor("the plan", async () => (await phaseOf(page)) !== "choose");
  if ((await phaseOf(page)) === "needsAvailability") {
    if (await page.getByTestId("horizon-time-change").count()) await openTime(page);
    if (await page.getByTestId("horizon-time-120").count()) await page.getByTestId("horizon-time-120").click();
    else await page.getByTestId("horizon-per-day-hours").fill("2");
  }
  await giveEstimates(page);
  await waitFor("the plan", async () => (await phaseOf(page)) === "ready");
}
const changeLabels = async (page) => (await page.getByTestId("horizon-changes").locator("li").allInnerTexts()).map((t) => t.trim());

async function main() {
  await start(process.execPath, ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", "3100"], "Ready");
  const browser = await chromium.launch();
  try {
    const { ctx, page } = await newPage(browser);
    await enterDemo(page);
    await openEcho(page);
    const todayBefore = (await page.getByTestId("continuity-today").count()) ? await page.getByTestId("continuity-today").innerText() : "";

    await scenario("Plan my day: the time is asked first and nothing is timed before it; then a plan from the records", async () => {
      await planShortcut(page, "today");
      check((await stageOf(page)) === "plan", "shown in the workspace");
      check((await phaseOf(page)) === "needsAvailability", `asks for the time first (${await phaseOf(page)})`);
      check(!(await page.getByTestId("horizon-proposal").count()), "no plan before the time is given");
      check((await page.locator('[aria-label="Steps"] [aria-current="step"]').innerText()).trim() === "Your time", "the steps say where it is");
      const choices = await page.getByTestId("horizon-time").getByRole("button").allInnerTexts();
      check(["1 hour", "2 hours", "3 hours", "Choose my time"].every((c) => choices.includes(c)), `the time choices: ${choices.join(" | ")}`);
      await shot(page, "horizon-plan-time-1440");
      await page.getByTestId("horizon-time-180").click();
      // LUCID: the question answered becomes one line of what was said, with Change; then one estimate at a time.
      await page.getByTestId("horizon-time-summary").waitFor();
      check(/3 h\s*today/.test(await page.getByTestId("horizon-time-summary").innerText()), `the time, as said: ${await page.getByTestId("horizon-time-summary").innerText()}`);
      if (await page.getByTestId("horizon-estimates").count()) {
        check((await page.locator('[data-testid="horizon-estimates"] [data-testid^="horizon-estimate-"][data-testid$="-15"]').count()) === 1, "one estimate asked at a time");
        check(/^It's for /.test(await page.getByTestId("horizon-estimate-covers").innerText()), "and which work it's for");
        await shot(page, "horizon-plan-estimate-1440");
      }
      await giveEstimates(page);
      await waitFor("the plan", async () => (await phaseOf(page)) === "ready");
      const proposal = page.getByTestId("horizon-proposal");
      await proposal.waitFor();
      check(/Your time\s*3 h/.test(await page.getByTestId("horizon-figures").innerText()), "3 h, as given");
      const today = page.locator('[data-testid="horizon-day"][data-today="true"]');
      check((await today.count()) === 1, "today's day");
      const slots = today.getByTestId("horizon-slot");
      check((await slots.count()) >= 1, "something planned today");
      for (const fixed of await today.locator('[data-testid="horizon-slot"][data-fixed="true"]').all()) check(/planned by you for this day/.test(await fixed.innerText()), "dated work stays on its day, said so");
      check((await page.getByTestId("horizon-verdict").getAttribute("role")) === "status", "the verdict is announced");
      await page.getByTestId("horizon-math").click();
      check((await page.getByTestId("horizon-math").getAttribute("aria-expanded")) === "true", "the arithmetic opens");
      const detail = page.getByTestId("horizon-math-detail");
      await detail.waitFor();
      check((await detail.locator("a").count()) >= 1, "the records behind it, each with a link");
      await shot(page, "horizon-plan-today-1440", page.getByTestId("horizon-proposal"));
      // Back from the plan is the question it came from; then Echo's home.
      await page.getByTestId("horizon-back").click();
      await waitFor("what to plan, again", async () => (await phaseOf(page)) === "choose");
      await home(page);
    });

    let firstVersions = "";
    await scenario("“I have six hours available today”, typed, is time to plan with: its change is reviewed by Echo as a Roadmap change, saved and read back", async () => {
      await type(page, "I have six hours available today");
      await plan(page).waitFor();
      check((await plan(page).getAttribute("data-purpose")) === "today", "today's plan");
      check(/Make the most of 6 h today/.test(await page.locator("#horizon-plan-title").innerText()), "with the 6 h said");
      check(/6 h\s*today/.test(await page.getByTestId("horizon-time-summary").innerText()), "the time said, in a line");
      await openTime(page);
      check((await page.getByTestId("horizon-time-custom").getAttribute("aria-pressed")) === "true", "shown as the student's own time");
      await page.getByTestId("horizon-time-done").click();
      await giveEstimates(page);
      await waitFor("the plan", async () => (await phaseOf(page)) === "ready");
      firstVersions = (await plan(page).getAttribute("data-versions")) ?? "";
      const labels = await changeLabels(page);
      check(labels.length >= 1, "something to save");
      check(labels.every((l) => /^(Add|Move|Plan) /.test(l)), `Roadmap and revision changes only: ${labels.join(" | ")}`);
      check(/A plan is not work done/.test(await page.getByTestId("horizon-changes").innerText()), "says a plan isn't study");
      await page.getByTestId("horizon-review").click();
      await waitFor("Echo's review", async () => (await stageOf(page)) === "review", 20_000);
      await page.getByTestId("echo-save").waitFor({ timeout: 20_000 });
      const review = await ws(page).innerText();
      check(/Roadmap|Revision/.test(review) && !/Daily Journal|Study time/.test(review), "reviewed as the plan's own changes, not a journal entry read from its words");
      check((await page.getByTestId("echo-proposal").count()) === labels.length, "one change in the review per change in the plan");
      await shot(page, "horizon-plan-review-1440");
      await page.getByTestId("echo-save").click();
      await page.getByTestId("echo-outcome").waitFor({ timeout: 20_000 });
      check((await page.getByTestId("echo-outcome").getAttribute("data-status")) === "applied", "saved");
      check((await page.getByTestId("echo-outcome-title").innerText()).trim() === "Your plan is saved.", "said to be a plan, not progress");
      const outcome = page.getByTestId("horizon-plan-outcome");
      await outcome.waitFor();
      await waitFor("every change read back", async () => (await outcome.getAttribute("data-verified")) === String(labels.length));
      check((await outcome.getAttribute("data-total")) === String(labels.length), "all of them");
      check(/Planned, not done/.test(await outcome.innerText()), "planned, not done");
      check((await page.getByTestId("horizon-outcome-focus").count()) === 1, "Focus offered for the first activity");
      await shot(page, "horizon-plan-saved-1440");
      await page.getByTestId("echo-start-over").click();
      await page.getByTestId("echo-home").waitFor();
      const todayAfter = (await page.getByTestId("continuity-today").count()) ? await page.getByTestId("continuity-today").innerText() : "";
      check(todayAfter === todayBefore, "nothing counted as studied today");
      // The same plan, made again from the records: already on the Roadmap, nothing left to save.
      await planShortcut(page, "today");
      await waitFor("the plan", async () => (await phaseOf(page)) === "ready");
      check((await plan(page).getAttribute("data-versions")) !== firstVersions, "made again from the changed records");
      check(/Nothing needs saving/.test(await page.getByTestId("horizon-changes").innerText()), "nothing is saved twice");
      await home(page);
    });

    await scenario("the rest of the week: time per day typed, a day marked unavailable leaves the plan, the choices with the keyboard", async () => {
      await type(page, "Make a plan for the rest of this week.");
      await plan(page).waitFor();
      check((await plan(page).getAttribute("data-purpose")) === "week", "the week's plan");
      if (await page.getByTestId("horizon-time-change").count()) await openTime(page);
      await page.getByTestId("horizon-per-day-hours").fill("0");
      await page.getByTestId("horizon-per-day-minutes").fill("30");
      await page.getByTestId("horizon-today-hours").fill("0");
      await page.getByTestId("horizon-today-minutes").fill("30");
      await giveEstimates(page);
      await waitFor("the plan", async () => (await phaseOf(page)) === "ready" || (await phaseOf(page)) === "needsAvailability");
      const dayChips = page.getByTestId("horizon-day-off");
      const n = await dayChips.count();
      check(n >= 1, "a chip per day");
      if (n > 1) {
        const last = dayChips.nth(n - 1);
        const date = await last.getAttribute("data-date");
        await last.click();
        check((await last.getAttribute("aria-pressed")) === "true", "marked unavailable");
        await waitFor("the day to leave the plan", async () => !(await page.locator(`[data-testid="horizon-day"][data-date="${date}"]`).count()));
        check(/left out: .*\(unavailable\)/.test(await plan(page).innerText()), "and said to be left out");
      }
      const alts = page.getByTestId("horizon-alternatives");
      if (await alts.count()) {
        const ids = await alts.getByTestId("horizon-alternative").evaluateAll((els) => els.map((e) => e.getAttribute("data-alt")));
        check(ids[0] === "keep" && ids[ids.length - 1] === "none", `A first, "No change" last: ${ids.join(", ")}`);
        check((await alts.locator("legend").innerText()).trim().toUpperCase() === "YOUR CHOICES", "a named group");
        const radios = alts.locator('input[type="radio"]');
        await radios.first().focus();
        check(await radios.first().isChecked(), "Keep my current goal (or what I've planned) is chosen first");
        check(/^(Keep my current goal|Keep what I've planned)/.test((await alts.getByTestId("horizon-alternative").first().innerText()).trim()), "named in the student's words");
        check(/Leave everything as it is/.test(await alts.locator('[data-alt="none"]').innerText()), "and nothing changing, said so");
        await page.keyboard.press("ArrowDown");
        check(await radios.nth(1).isChecked(), "the arrow keys choose the next");
        if (ids.includes("target")) {
          while (!(await alts.locator('[data-alt="target"] input').isChecked())) await page.keyboard.press("ArrowDown");
          const labels = await changeLabels(page);
          check(labels.length === 1 && /^Change “.+” from .+ to .+$/.test(labels[0]), `the goal change alone, old and new values: ${labels.join(" | ")}`);
          check((await page.getByTestId("horizon-review").innerText()).includes("Review this change"), "reviewed on its own");
          check(/approved on its own/.test(await alts.locator('[data-alt="target"]').innerText()), "said to be separate");
          await shot(page, "horizon-week-alternatives-1440", page.getByTestId("horizon-alternatives"));
        }
        while (!(await alts.locator('[data-alt="none"] input').isChecked())) await page.keyboard.press("ArrowDown");
        check(/Nothing changes/.test(await page.getByTestId("horizon-changes").innerText()), "Leave everything as it is: nothing to save");
        check(!(await page.getByTestId("horizon-review").count()), "and nothing to review");
      }
      await shot(page, "horizon-week-1440", page.getByTestId("horizon-proposal"));
      await page.setViewportSize({ width: 390, height: 844 });
      await noSideways(page, "the week's plan at 390");
      await shot(page, "horizon-week-390");
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.getByTestId("horizon-back").click();
      await page.getByTestId("echo-home").waitFor();
    });

    await scenario("Foresight: as things are beside a labelled hypothetical; the slider, typed time and a missed day; Use this plan saves nothing", async () => {
      const a = await ask(page, "Can I still complete my weekly study goal?");
      check(a.kind === "scenario" && a.headline.length > 10, `answered from the records: ${a.headline}`);
      await shot(page, "horizon-answer-goal-1440");
      await page.getByTestId("echo-answer-action").filter({ hasText: /Explore what-if|Give Echo your time/ }).first().click();
      const f = page.getByTestId("horizon-foresight");
      await f.waitFor();
      check((await stageOf(page)) === "foresight", "shown in the workspace");
      // LUCID: the answer first, said to change nothing; drawn as things are until something is tried.
      check(/Can I reach my goal\?/i.test(await f.innerText()) && /Exploring this does not change your actual goal\./.test(await page.getByTestId("horizon-foresight-safe").innerText()), "the question, and that exploring changes nothing");
      check((await page.getByTestId("horizon-foresight-headline").innerText()).trim().length > 10, `the result first: ${await page.getByTestId("horizon-foresight-headline").innerText()}`);
      check((await page.getByTestId("horizon-bar-what").getAttribute("data-hypothetical")) === "false", "as things are, before anything is tried");
      await disclose(page, "horizon-foresight-how");
      const what = page.getByTestId("horizon-foresight-what");
      check((await what.getAttribute("aria-label")) === "What if, hypothetical" && (await what.getAttribute("data-hypothetical")) === "true", "the hypothetical side is labelled");
      check((await page.getByTestId("horizon-bar-actual").getAttribute("data-hypothetical")) === "false", "as things are is not");
      check(await page.getByTestId("horizon-foresight-reset").isDisabled(), "nothing to reset yet");
      check(/Move the time/.test(await page.getByTestId("horizon-foresight-change").innerText()), "the two sides start the same");
      const slider = page.getByTestId("horizon-foresight-slider");
      check((await slider.getAttribute("aria-valuetext")) !== null, "the slider says its value in words");
      const from = Number(await slider.inputValue());
      const wordsBefore = await page.getByTestId("horizon-foresight-words").innerText();
      check((await page.getByTestId("horizon-foresight-words").getAttribute("aria-live")) === "polite", "the result is announced");
      await slider.focus();
      for (let i = 0; i < 4; i++) await page.keyboard.press("ArrowRight");
      await waitFor("the slider to move", async () => Number(await slider.inputValue()) === Math.min(960, from + 60));
      check((await slider.getAttribute("aria-valuetext")) === fmt(Math.min(960, from + 60)), `said as a time: ${await slider.getAttribute("aria-valuetext")}`);
      await waitFor("the hypothetical to follow", async () => (await page.getByTestId("horizon-foresight-words").innerText()) !== wordsBefore || from + 60 > 960);
      check(!(await page.getByTestId("horizon-foresight-reset").isDisabled()), "Reset is offered");
      check((await page.getByTestId("horizon-bar-what").getAttribute("data-hypothetical")) === "true", "now drawn as a hypothetical");
      // Typed exactly: 7 h 20 min, under "More options".
      await disclose(page, "horizon-foresight-more");
      await page.getByTestId("horizon-foresight-exact-hours").fill("7");
      await page.getByTestId("horizon-foresight-exact-minutes").fill("20");
      await waitFor("the slider to follow the typed time", async () => Number(await slider.inputValue()) === 440 || Number(await slider.inputValue()) === 435);
      check(/7 h 20 min/.test(await slider.getAttribute("aria-valuetext")), `typed time shown: ${await slider.getAttribute("aria-valuetext")}`);
      // A day already marked unavailable (the week's plan above) is shown so and can't be "missed" again.
      for (const off of await page.locator('[data-testid="horizon-foresight-miss"][data-off="true"]').all()) check((await off.isDisabled()) && /unavailable/.test(await off.innerText()), "an unavailable day is said to be one");
      const miss = page.locator('[data-testid="horizon-foresight-miss"][data-off="false"]').first();
      await miss.click();
      check((await miss.getAttribute("aria-pressed")) === "true", "a missed day");
      await shot(page, "horizon-foresight-1440", page.getByTestId("horizon-foresight-compare"));
      await page.getByTestId("horizon-foresight-reset").click();
      check(await page.getByTestId("horizon-foresight-reset").isDisabled(), "back to as things are");
      check((await miss.getAttribute("aria-pressed")) === "false", "the missed day too");
      await slider.focus();
      await page.keyboard.press("ArrowRight");
      await page.keyboard.press("ArrowRight");
      const perDay = Number(await slider.inputValue());
      await page.getByTestId("horizon-foresight-use").click();
      await plan(page).waitFor();
      check((await stageOf(page)) === "plan", "a plan to review");
      if (await page.getByTestId("horizon-time-summary").count()) {
        const said = await page.getByTestId("horizon-time-summary").innerText();
        check(new RegExp(`${fmt(perDay)}\\s*(a day|today)`).test(said), `the hypothetical time is the plan's time: ${said}, ${fmt(perDay)}`);
      } else if (await page.getByTestId("horizon-per-day-hours").count()) {
        const h = Number(await page.getByTestId("horizon-per-day-hours").inputValue());
        const m = Number(await page.getByTestId("horizon-per-day-minutes").inputValue());
        check(h * 60 + m === perDay, `the hypothetical time is the plan's time: ${h} h ${m} min, ${perDay}`);
      } else check(new RegExp(`Your time\\s*${fmt(perDay)}`).test(await page.getByTestId("horizon-figures").innerText()), `the hypothetical time is the plan's time: ${fmt(perDay)}`);
      check((await page.getByTestId("echo-outcome").count()) === 0 && (await stageOf(page)) === "plan", "nothing saved");
      await shot(page, "horizon-foresight-use-plan-1440", plan(page));
      await home(page);
    });

    await scenario("the brief's what-if questions, typed: each answered from the records, nothing proposed", async () => {
      for (const q of [
        "Can I complete 120 topics in 60 days?",
        "What if I study six hours daily?",
        "How many pages should I complete every day?",
        "What if I miss tomorrow?",
        "Can I revise all my pending topics this week?",
        "How much additional time would I need?",
        "Can I maintain my target if I change my availability?",
        "What happens if my availability changes?",
      ]) {
        const a = await ask(page, q);
        check(a.kind === "scenario" && a.headline.length > 10, `${q} → ${a.kind}: ${a.headline}`);
        check((await stageOf(page)) === "tell", `${q}: nothing to review`);
        if (/^What if I miss/.test(q)) {
          check(/^If you miss [A-Z][a-z]{2} \d+ [A-Z][a-z]{2}:/.test(a.headline), `the day named as a day: ${a.headline}`);
          await shot(page, "horizon-answer-miss-tomorrow-1440");
        }
        if (/^Can I complete 120/.test(q)) await shot(page, "horizon-answer-120-topics-1440");
      }
      await page.getByTestId("echo-transcript-text").fill("");
    });

    await scenario("the brief's planner requests, typed: each opens the planner for its days", async () => {
      for (const [q, purpose] of [
        ["Plan my preparation today.", "today"],
        ["Make a plan for the rest of this week.", "week"],
        ["I have three hours available today.", "today"],
        ["Help me finish my remaining Polity topics.", "subject"],
        ["I have an important revision tomorrow.", "revisionDay"],
        ["Adjust my remaining preparation plan.", "adjust"],
        ["What can I realistically accomplish?", "week"],
      ]) {
        await type(page, q);
        await plan(page).waitFor({ timeout: 15_000 });
        check((await plan(page).getAttribute("data-purpose")) === purpose, `${q} → ${await plan(page).getAttribute("data-purpose")}`);
        if (purpose === "revisionDay") await shot(page, "horizon-plan-revision-day-1440", plan(page));
        await page.getByTestId("horizon-back").click();
        await page.getByTestId("echo-home").waitFor();
      }
    });

    await scenario("coming back, asked in words: Ready to continue?, the time choices, and four ways for study that wasn't recorded", async () => {
      await type(page, "Help me get back on track");
      const panel = page.getByTestId("horizon-comeback-panel");
      await panel.waitFor();
      check((await stageOf(page)) === "comeback", "shown in the workspace");
      check((await page.locator("#horizon-comeback-title").innerText()).trim() === "Ready to continue?", "calm words");
      check(/Your last recorded study activity was /.test(await panel.innerText()), "the last activity named");
      const choices = await page.getByTestId("horizon-comeback-time").getByRole("button").allInnerTexts();
      check(["1 hour", "3 hours", "Choose my time"].every((c) => choices.includes(c)), `the time choices: ${choices.join(" | ")}`);
      check(!/streak|missed|behind|failed|lazy/i.test(await panel.innerText()), "no blame");
      await shot(page, "horizon-comeback-panel-1440", panel);
      await page.getByTestId("horizon-comeback-time-60").click();
      await plan(page).waitFor();
      check((await plan(page).getAttribute("data-purpose")) === "recovery", "the recovery plan");
      check(/1 h today/.test(await page.locator("#horizon-plan-title").innerText()), "with the hour chosen");
      await page.getByTestId("horizon-back").click();
      await page.getByTestId("echo-home").waitFor();
      await type(page, "I studied yesterday but didn't record it");
      const unrecorded = page.getByTestId("horizon-unrecorded");
      await unrecorded.waitFor();
      const ways = (await unrecorded.locator('button, a[data-testid="horizon-review-queue"]').allInnerTexts()).map((t) => t.trim());
      for (const w of ["Record what you studied", "Continue with my current commitments", "Review my revision queue", "Skip for now"]) check(ways.includes(w), `${w} in ${ways.join(" | ")}`);
      await shot(page, "horizon-unrecorded-1440", page.getByTestId("horizon-comeback-panel"));
      await page.getByTestId("horizon-record-missing").click();
      await page.getByTestId("echo-transcript-text").waitFor();
      const words = await page.getByTestId("echo-transcript-text").inputValue();
      check(/^(Yesterday|On .+) I studied $/.test(words), `the start of a sentence for the student to finish: "${words}"`);
      check((await page.getByTestId("echo-save").count()) === 0, "nothing proposed, nothing saved");
      await page.getByTestId("echo-transcript-text").fill("");
    });

    await scenario("widths from 320 to 1920: the plan, Foresight and the comeback panel, nothing sideways or cut off", async () => {
      const panels = [
        ["what to plan", async () => (await page.locator('[data-testid="echo-shortcut"][data-shortcut="plan"]').click(), await plan(page).waitFor())],
        ["the plan", async () => await planShortcut(page, "today")],
        ["your progress", async () => (await page.locator('[data-testid="echo-shortcut"][data-shortcut="progress"]').click(), await page.getByTestId("echo-progress").waitFor())],
        ["Foresight", async () => await openForesight(page)],
        ["the comeback", async () => (await type(page, "Help me get back on track"), await page.getByTestId("horizon-comeback-panel").waitFor())],
      ];
      for (const [name, open] of panels) {
        await open();
        for (const w of WIDTHS) {
          await page.setViewportSize({ width: w, height: heightOf(w) });
          await sleep(220);
          await noSideways(page, `${name} at ${w}`);
          if ([320, 768, 1920].includes(w)) await shot(page, `horizon-${name.replace(/^(the|your) /, "").replace(/ /g, "-").toLowerCase()}-${w}`);
        }
        await page.setViewportSize({ width: 1440, height: 900 });
        await home(page);
      }
    });

    await scenario("every theme paints the plan and Foresight: Lavender, Light, Dark and Crimson Liquid Glass", async () => {
      await closeEcho(page);
      for (const theme of THEMES) {
        await pickTheme(page, theme);
        await openEcho(page);
        const slug = theme.toLowerCase().replace(/ /g, "-");
        await page.locator('[data-testid="echo-shortcut"][data-shortcut="plan"]').click();
        await readyPlan(page);
        await shot(page, `horizon-plan-${slug}-1440`);
        await page.setViewportSize({ width: 390, height: 844 });
        await noSideways(page, `${theme}, the plan at 390`);
        await shot(page, `horizon-plan-${slug}-390`);
        await home(page);
        await openForesight(page);
        await noSideways(page, `${theme}, Foresight at 390`);
        await shot(page, `horizon-foresight-${slug}-390`);
        await page.setViewportSize({ width: 1440, height: 900 });
        await home(page);
        await closeEcho(page);
      }
      await pickTheme(page, "Lavender");
    });
    await ctx.close();

    await scenario("a phone: the time choices and Review are in reach at 320 px", async () => {
      const { ctx: c3, page: p3 } = await newPage(browser, { viewport: { width: 320, height: 640 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
      await enterDemo(p3);
      await openEcho(p3, "goals");
      await type(p3, "I have six hours available today");
      await plan(p3).waitFor();
      await giveEstimates(p3);
      await waitFor("the plan", async () => (await phaseOf(p3)) === "ready");
      await noSideways(p3, "phone 320, the plan");
      const review = p3.getByTestId("horizon-review");
      if (await review.count()) {
        await review.scrollIntoViewIfNeeded();
        const box = await review.boundingBox();
        check(box && box.y + box.height <= 640 && box.width >= 44 && box.height >= 36, `Review in reach: ${JSON.stringify(box)}`);
      }
      await shot(p3, "horizon-plan-phone-320");
      await c3.close();
    });

    await scenario("reduced motion: nothing in the plan or Foresight animates", async () => {
      const { ctx: c2, page: p2 } = await newPage(browser, { reducedMotion: "reduce" });
      await enterDemo(p2);
      await openEcho(p2);
      const running = (sel) => p2.evaluate((s) => document.getAnimations().filter((a) => a.playState === "running" && a.effect?.target instanceof Element && a.effect.target.closest(s)).length, sel);
      check((await running("[data-testid='echo-home']")) === 0, "the home");
      await planShortcut(p2, "today");
      await p2.getByTestId("horizon-time-120").click();
      await giveEstimates(p2);
      await sleep(300);
      check((await running("[data-testid='horizon-plan']")) === 0, "the plan");
      await home(p2);
      await openForesight(p2);
      await p2.getByTestId("horizon-foresight-slider").focus();
      await p2.keyboard.press("ArrowRight");
      await sleep(200);
      check((await running("[data-testid='horizon-foresight']")) === 0, "Foresight");
      await disclose(p2, "horizon-foresight-more");
      check((await running("[data-testid='horizon-foresight']")) === 0, "More options, opened without moving");
      await c2.close();
    });

    check(!pageErrors.length, `page errors: ${pageErrors.join(" | ")}`);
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
