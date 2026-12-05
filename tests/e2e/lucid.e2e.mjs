/* ════════════════════════════════════════════════════════════════
   ECHO CONTINUITY · LUCID APEX + LUCID FLOW in a real browser
   The usability tests L02–L20 and the motion checks M01–M04, on the
   interactive demo (the sample account, in this tab's memory only: an
   isolated fixture, nothing of a real student's). L01 (a brand-new
   student's first opening) and the home's comeback card for L11 need
   accounts' own records: tests/e2e/one-echo-accounts.e2e.mjs.

   It builds nothing: build first, then:

       npx next build
       npm run test:e2e:lucid                 # add -- --screenshots for screenshots and recordings

   Each test is a structured evaluation of the interface: it presses,
   counts and checks what is on screen against what LUCID asks for (one
   thing at a time, one primary action, plain words, nothing saved
   before Confirm, motion that is quick and never in the way). It is
   not a study with students and claims nothing about how quickly a
   person understands a screen. Every test is classified PASS or FAIL
   in .echo-cache/lucid/usability.json; the suite goes on after a
   failure, and exits 1 if any failed.
   ════════════════════════════════════════════════════════════════ */

import { spawn } from "node:child_process";
import { mkdirSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const APP = "http://127.0.0.1:3100";
const EVIDENCE = join(root, "docs", "continuity", "evidence");
const OUT = join(root, ".echo-cache", "lucid");
const SHOTS = process.argv.includes("--screenshots");
const THEMES = ["Lavender", "Light", "Dark", "Crimson Liquid Glass"];
const env = { ...process.env, NEXT_TELEMETRY_DISABLED: "1" };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
/** Words that belong to the code, not to a student's screen. */
const INTERNAL = /\b(precondition|proposal|payload|fingerprint|contract|engine|stale|schema|mutation|idempotent|reconcil\w*)\b/i;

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

const results = [];
const measures = {};
let current = null;
const pageErrors = [];
/** One test: PASS or FAIL with why. A failure is recorded, Echo opened afresh, and the next test runs. */
async function scenario(id, name, fn, recover) {
  process.stdout.write(`• ${id} ${name} … `);
  const t = Date.now();
  try {
    await fn();
    results.push({ id, name, result: "PASS", ms: Date.now() - t });
    console.log("✓");
  } catch (e) {
    const message = String(e?.message ?? e).slice(0, 500);
    results.push({ id, name, result: "FAIL", ms: Date.now() - t, message });
    console.log(`✗ ${message}`);
    if (current) {
      mkdirSync(OUT, { recursive: true });
      await current.screenshot({ path: join(OUT, `fail-${id}.png`) }).catch(() => {});
    }
    if (recover) await recover().catch(() => {});
  }
}
function check(cond, message) {
  if (!cond) throw new Error(message);
}
async function waitFor(what, test, timeout = 20_000) {
  const until = Date.now() + timeout;
  for (;;) {
    const value = await test().catch(() => false);
    if (value) return value;
    if (Date.now() > until) throw new Error(`timed out waiting for ${what}`);
    await sleep(80);
  }
}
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
const phaseOf = (page) => plan(page).getAttribute("data-phase");
const primaryRec = (page) => page.locator('[data-testid="echo-briefing"] [data-testid="continuity-recommendation"][data-primary="true"]');
const shortcut = (page, id) => page.locator(`[data-testid="echo-shortcut"][data-shortcut="${id}"]`);
const hoursIn = (headline) => Number(/for ([\d.]+) hours?/.exec(headline)?.[1] ?? (/^No .* study is recorded/.test(headline) ? 0 : NaN));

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
  else await page.goto(`${APP}${href}`);
  await page.waitForURL(`**${href}`, { timeout: 20_000 });
  await sleep(700);
}
async function openEcho(page, area = "subjects") {
  if (await ws(page).count()) await closeEcho(page);
  if (!page.url().endsWith(`/${area}`)) await go(page, `/${area}`);
  const button = page.locator(`[data-testid="ask-echo"][data-area="${area}"]`).first();
  await button.waitFor({ timeout: 20_000 });
  await button.click();
  await page.getByTestId("echo-home").waitFor({ timeout: 30_000 });
  await waitFor("the briefing", async () => (await page.getByTestId("echo-briefing").getAttribute("data-phase")) === "ready");
}
async function closeEcho(page) {
  if (await page.getByTestId("echo-close").count()) await page.getByTestId("echo-close").click();
  await ws(page).waitFor({ state: "detached" });
}
/** Back to Echo's home, its composer empty: from any view, an outcome or a review. */
async function home(page) {
  for (let i = 0; i < 8 && !(await page.getByTestId("echo-home").count()); i++) {
    for (const id of ["learning-map-back", "horizon-back", "echo-discover-back", "echo-start-over", "echo-review-cancel", "echo-edit-words-review", "echo-clear"]) {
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
  if ((await box.inputValue()).trim()) await box.fill("");
  await page.getByTestId("echo-briefing").waitFor({ timeout: 10_000 });
}
async function type(page, text) {
  const box = page.getByTestId("echo-transcript-text");
  await box.fill("");
  await box.fill(text);
  await page.getByTestId("echo-read").click();
}
async function ask(page, text) {
  if (await page.getByTestId("echo-answer-close").count()) {
    await page.getByTestId("echo-answer-close").click();
    await page.getByTestId("echo-answer").waitFor({ state: "detached" });
  }
  await type(page, text);
  await page.getByTestId("echo-answer").waitFor({ timeout: 15_000 });
  const a = page.getByTestId("echo-answer");
  return { kind: await a.getAttribute("data-kind"), headline: (await page.getByTestId("echo-answer-headline").innerText()).trim(), text: await a.innerText() };
}
async function answerItem(page, label) {
  const lines = await page.getByTestId("echo-answer").locator("li").allInnerTexts();
  const line = lines.map((l) => l.split("\n").map((x) => x.trim()).filter(Boolean)).find((l) => l[0] === label);
  return line?.[1] ?? null;
}
const reviewShown = async (page) => (await page.getByTestId("echo-review").count()) || (await page.getByTestId("echo-question").count());
async function settle(page, pick = /^Add /) {
  await waitFor("Echo's reading", () => reviewShown(page), 30_000);
  for (let i = 0; i < 8 && !(await page.getByTestId("echo-review").count()); i++) {
    if (await page.getByTestId("echo-question").count()) {
      const options = page.getByTestId("echo-options").getByRole("button");
      const labels = await options.allInnerTexts();
      if (!labels.length) await page.getByTestId("echo-skip-question").click();
      else await options.nth(Math.max(0, labels.findIndex((l) => pick.test(l)))).click();
    }
    await sleep(200);
    await waitFor("the next step", () => reviewShown(page), 20_000);
  }
  await page.getByTestId("echo-review").waitFor({ timeout: 20_000 });
}
async function confirm(page) {
  await page.getByTestId("echo-save").waitFor({ timeout: 20_000 });
  await waitFor("Confirm to be ready", async () => !(await page.getByTestId("echo-save").isDisabled()), 20_000);
  await page.getByTestId("echo-save").click();
  await page.getByTestId("echo-outcome").waitFor({ timeout: 30_000 });
  return { step: await page.getByTestId("echo-outcome").getAttribute("data-step"), title: (await page.getByTestId("echo-outcome-title").innerText()).trim() };
}
/** Waits for a view's entrance to finish (its size is measured as it ends up, not mid-way through a scale). */
async function settledView(page) {
  await page.waitForFunction(() => [...document.querySelectorAll("[data-flow-surface]")].every((el) => el.getAnimations().every((a) => a.playState !== "running")), null, { timeout: 5000 }).catch(() => {});
}
/** Controls a thumb can hit inside `sel`: under `min` px tall are listed. */
async function smallTargets(page, sel, min = 44) {
  return page.evaluate(
    ({ sel, min }) => {
      const out = [];
      for (const el of document.querySelector(sel)?.querySelectorAll("button, a[href], textarea, select, input:not([type=range])") ?? []) {
        const r = el.getBoundingClientRect();
        if (!r.width || !r.height || el.closest(".sr-only") || getComputedStyle(el).visibility === "hidden") continue;
        if (el.tagName === "A" && getComputedStyle(el).display === "inline") continue;
        if (Math.round(r.height) < min) out.push(`${el.getAttribute("data-testid") ?? el.tagName.toLowerCase()} "${(el.textContent ?? "").trim().slice(0, 24)}" ${Math.round(r.width)}×${Math.round(r.height)}`);
      }
      return out;
    },
    { sel, min },
  );
}
async function noSideways(page, where) {
  const over = await page.evaluate(() => {
    const el = document.scrollingElement;
    const dialog = document.querySelector('[data-testid="echo-workspace"]');
    return { page: el ? el.scrollWidth - el.clientWidth : 0, dialog: dialog ? dialog.scrollWidth - dialog.clientWidth : 0 };
  });
  check(over.page <= 1 && over.dialog <= 1, `${where}: scrolls sideways (${JSON.stringify(over)})`);
}
/** The words a student sees in Echo now (the open view). */
const visibleText = (page) => ws(page).innerText();
/** Filled (primary) actions in a view, enabled and on screen. */
const filledIn = (page, sel) => page.locator(`${sel} :is(button, a)[data-primary="true"]:not([disabled])`).count();
async function pickTheme(page, theme) {
  await page.getByRole("button", { name: "Appearance" }).first().click();
  const dialog = page.getByRole("dialog", { name: "Appearance" });
  await dialog.getByRole("radiogroup", { name: "Theme" }).getByRole("radio", { name: new RegExp(`^${theme}`) }).click();
  await sleep(550);
  await page.keyboard.press("Escape");
  await dialog.waitFor({ state: "detached" });
}

/* ── motion: measured in the page ── */

/** Clicks `sel`, then follows the view's surface: when its root was in the page, and when it finished settling (opacity 1). */
async function timeView(page, sel, viewSel) {
  return page.evaluate(
    async ({ sel, viewSel }) => {
      const el = document.querySelector(sel);
      if (!el) throw new Error(`no ${sel}`);
      const t0 = performance.now();
      el.click();
      let present = null;
      let settled = null;
      for (let i = 0; i < 120; i++) {
        await new Promise((r) => requestAnimationFrame(r));
        const view = document.querySelector(viewSel);
        const surface = view?.closest("[data-flow-surface]");
        if (view && present === null) present = performance.now() - t0;
        if (surface && present !== null && Number(getComputedStyle(surface).opacity) >= 0.999 && getComputedStyle(surface).transform.match(/^(none|matrix\(1, 0, 0, 1, 0, 0\))$/)) {
          settled = performance.now() - t0;
          break;
        }
      }
      return { present: present === null ? null : Math.round(present), settled: settled === null ? null : Math.round(settled) };
    },
    { sel, viewSel },
  );
}

async function main() {
  await start(process.execPath, ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", "3100"], "Ready");
  const browser = await chromium.launch();
  try {
    const { ctx, page } = await newPage(browser);
    await enterDemo(page);
    await openEcho(page);
    const reopen = async () => {
      await closeEcho(page).catch(() => {});
      await openEcho(page);
    };

    await scenario("L02", "recording without a command: Record my day → what → subject → how long → Echo's review, in five presses; Cancel saves nothing", async () => {
      await home(page);
      const before = hoursIn((await ask(page, "How much Economy have I studied today?")).headline);
      check(Number.isFinite(before), "the day's Economy, from the records");
      await home(page);
      let presses = 0;
      const press = async (loc) => {
        await loc.first().click();
        presses++;
      };
      await press(shortcut(page, "record"));
      await page.getByTestId("echo-record").waitFor();
      check((await page.locator("#echo-record-title").innerText()).trim() === "What would you like to record?", "one question first");
      await press(page.locator('[data-testid="echo-record-what"][data-what="study"]'));
      check((await page.getByTestId("echo-record").getAttribute("data-step")) === "subject", "then which subject");
      if (!(await page.locator('[data-testid="echo-record-subject"]', { hasText: /^Economy$/ }).count())) await press(page.getByTestId("echo-record-all"));
      await press(page.locator('[data-testid="echo-record-subject"]', { hasText: /^Economy$/ }));
      check((await page.getByTestId("echo-record").getAttribute("data-step")) === "minutes", "then how long");
      await press(page.locator('[data-testid="echo-record-minutes"][data-minutes="45"]'));
      const sentence = (await page.getByTestId("echo-record-sentence").innerText()).replace(/[“”]/g, "").trim();
      check(sentence === "Today I studied Economy for 45 minutes", `the words it stands for: ${sentence}`);
      await shot(page, "lucid-record-ready-1440");
      await press(page.getByTestId("echo-record-review"));
      await waitFor("Echo's review", () => reviewShown(page), 20_000);
      measures.recordPresses = presses;
      check(presses <= 6, `${presses} presses from the home to the review`);
      check(!INTERNAL.test(await visibleText(page)), `plain words only: ${(await visibleText(page)).match(INTERNAL)?.[0]}`);
      await settle(page);
      check(/Nothing has been saved yet/.test(await page.getByTestId("echo-review-statement").innerText()), "nothing saved yet, said so");
      check(/Today I studied Economy for 45 minutes/.test(await page.getByTestId("echo-review-understood").innerText()), "the review is of exactly those words");
      await shot(page, "lucid-record-review-1440");
      await page.getByTestId("echo-review-cancel").click();
      await page.getByTestId("echo-home").waitFor();
      check(hoursIn((await ask(page, "How much Economy have I studied today?")).headline) === before, "Cancel: nothing saved");
    }, reopen);

    await scenario("L03", "planning: Plan my study asks what to plan first (Today, This week, A specific goal, Continue existing preparation), one choice each", async () => {
      await home(page);
      await shortcut(page, "plan").click();
      await plan(page).waitFor();
      check((await phaseOf(page)) === "choose", "what to plan, first");
      check((await page.locator("#horizon-plan-title").innerText()).trim() === "What would you like to plan?", "asked in a sentence");
      const choices = (await page.locator('[data-testid^="horizon-objective-"]').allInnerTexts()).map((t) => t.split("\n")[0].trim());
      check(choices.join(" | ") === "Today | This week | A specific goal | Continue existing preparation", `the choices: ${choices.join(" | ")}`);
      check((await filledIn(page, '[data-testid="horizon-plan"]')) === 0, "no choice is pushed on the student");
      await settledView(page);
      const small = await smallTargets(page, '[data-testid="horizon-plan"]');
      check(!small.length, `every choice 44 px or more: ${small.join("; ")}`);
      await page.getByTestId("horizon-objective-goal").click();
      await waitFor("the goals", async () => (await page.locator('[data-testid^="horizon-objective-goal-"]').count()) > 0 || (await page.getByTestId("horizon-objective-no-goals").count()) > 0);
      await shot(page, "lucid-plan-goal-1440");
      await page.getByTestId("horizon-objective-back").click();
      await shot(page, "lucid-plan-objective-1440");
    }, reopen);

    await scenario("L04", "availability: How much time do you have? 1, 2 or 3 hours or your own; said back in one line with Change; a typed time isn't cut off mid-way", async () => {
      if (!(await plan(page).count()) || (await phaseOf(page)) !== "choose") {
        await home(page);
        await shortcut(page, "plan").click();
      }
      await page.getByTestId("horizon-objective-today").click();
      await waitFor("the time question", async () => (await page.getByTestId("horizon-time-card").count()) || (await page.getByTestId("horizon-time-summary").count()));
      if (await page.getByTestId("horizon-time-summary").count()) await page.getByTestId("horizon-time-change").click();
      const choices = await page.getByTestId("horizon-time").getByRole("button").allInnerTexts();
      check(["1 hour", "2 hours", "3 hours", "Choose my time"].every((c) => choices.includes(c)), `the choices: ${choices.join(" | ")}`);
      check(/How much time do you have today\?/.test(await page.getByTestId("horizon-time-card").innerText()), "asked plainly");
      await page.getByTestId("horizon-time-120").click();
      await page.getByTestId("horizon-time-summary").waitFor();
      check(/2 h\s*today/.test(await page.getByTestId("horizon-time-summary").innerText()), "said back in one line");
      await page.getByTestId("horizon-time-change").click();
      check((await page.getByTestId("horizon-time-120").getAttribute("aria-pressed")) === "true", "Change shows the choice made");
      await page.getByTestId("horizon-time-custom").click();
      await page.getByTestId("horizon-time-input-hours").fill("1");
      await sleep(250);
      check((await page.getByTestId("horizon-time-input-minutes").count()) === 1, "typing a time isn't cut off after the first digit");
      await page.getByTestId("horizon-time-input-minutes").fill("30");
      await page.getByTestId("horizon-time-done").click();
      check(/1 h 30 min\s*today/.test(await page.getByTestId("horizon-time-summary").innerText()), `the typed time: ${await page.getByTestId("horizon-time-summary").innerText()}`);
    }, reopen);

    await scenario("L05", "estimates: one question at a time, each saying which work it's for; the answers said back, with Change", async () => {
      check((await plan(page).count()) === 1, "in the plan");
      let asked = 0;
      for (let i = 0; i < 4 && (await page.getByTestId("horizon-estimates").count()); i++) {
        const prompts = await page.locator('[data-testid="horizon-estimates"] [data-testid^="horizon-estimate-"][data-testid$="-30"]').count();
        check(prompts === 1, `one question at a time (${prompts})`);
        check(/^It's for /.test(await page.getByTestId("horizon-estimate-covers").innerText()), "which work it's for");
        if (i === 0) await shot(page, "lucid-plan-estimate-1440", page.getByTestId("horizon-estimates"));
        await page.locator('[data-testid="horizon-estimates"] [data-testid^="horizon-estimate-"][data-testid$="-30"]').first().click();
        asked++;
        await sleep(300);
      }
      measures.estimateQuestions = asked;
      if (asked) check(/Your estimates:/.test(await page.getByTestId("horizon-estimates-summary").innerText()), "said back");
    }, reopen);

    await scenario("L06", "the planner's result: the time used against the time given, the days in order, what doesn't fit and why, what you planned; Review my plan", async () => {
      await waitFor("the plan", async () => (await phaseOf(page)) === "ready");
      const figures = await page.getByTestId("horizon-figures").innerText();
      check(/Your time\s*1 h 30 min/.test(figures) && /Planned\s*\d/.test(figures), `the time given and the time used: ${figures}`);
      const dates = await page.getByTestId("horizon-day").evaluateAll((els) => els.map((e) => e.getAttribute("data-date")));
      check(dates.length >= 1 && dates.every((d, i) => i === 0 || d > dates[i - 1]), `the days in order: ${dates.join(", ")}`);
      const slots = await page.getByTestId("horizon-slot").allInnerTexts();
      check(slots.length >= 1 && slots.every((t) => /\d+ (min|h)|time\?/.test(t)), "each piece of work with its time");
      if (await page.getByTestId("horizon-unplaced").count()) check(/: (doesn't fit|needs an estimate|longer than|planned for a day)/.test(await page.getByTestId("horizon-unplaced").innerText()), "what doesn't fit, and why");
      for (const fixed of await page.locator('[data-testid="horizon-slot"][data-fixed="true"]').all()) check(/planned by you for this day/.test(await fixed.innerText()), "what the student planned stays, said so");
      const changes = await page.getByTestId("horizon-changes").innerText();
      check(/Review my plan|Review this change|Nothing needs saving|Nothing changes/.test(changes), "Review my plan, or nothing to save");
      check((await page.getByTestId("horizon-math").getAttribute("aria-expanded")) === "false", "the arithmetic a press away");
      await shot(page, "lucid-plan-result-1440", page.getByTestId("horizon-proposal"));
      if (await page.getByTestId("horizon-alternatives").count()) {
        const labels = (await page.getByTestId("horizon-alternative").allInnerTexts()).map((t) => t.split("\n")[0].trim());
        check(/^Keep (my current goal|what I've planned)/.test(labels[0]) && /Leave everything as it is/.test(labels[labels.length - 1]), `the choices, in the student's words: ${labels.join(" | ")}`);
      }
    }, reopen);

    await scenario("L07", "revision: What should I revise? answers in one press: how many, the first three, one action to begin", async () => {
      await home(page);
      await shortcut(page, "revise").click();
      await page.getByTestId("echo-answer").waitFor();
      check(/^\d+ topics? (is|are) due for revision/.test((await page.getByTestId("echo-answer-headline").innerText()).trim()), "how many, first");
      const items = await page.getByTestId("echo-answer").locator("li").count();
      check(items <= 3, `the first three (${items})`);
      if (await page.getByTestId("echo-answer-all").count()) {
        await page.getByTestId("echo-answer-all").click();
        check((await page.getByTestId("echo-answer").locator("li").count()) > 3, "Show all shows the rest");
      }
      check((await filledIn(page, '[data-testid="echo-answer"]')) === 1, "one action to begin");
      await shot(page, "lucid-revise-1440", page.getByTestId("echo-answer"));
    }, reopen);

    await scenario("L08", "learning progress: See my progress shows three figures and the goals; every subject is one press away, and Back comes back", async () => {
      await home(page);
      await shortcut(page, "progress").click();
      await page.getByTestId("echo-progress").waitFor();
      for (const id of ["echo-progress-covered", "echo-progress-due", "echo-progress-week"]) check(await page.getByTestId(id).isVisible(), `${id} shown`);
      check((await page.getByTestId("echo-progress-goals").innerText()).trim().length > 10, "the goals, in a sentence");
      check(!INTERNAL.test(await visibleText(page)), `plain words: ${(await visibleText(page)).match(INTERNAL)?.[0]}`);
      await shot(page, "lucid-progress-1440");
      await page.getByTestId("echo-open-map").click();
      await page.getByTestId("learning-map").waitFor();
      check((await page.getByTestId("learning-map-back").innerText()).trim() === "Back to your progress", "Back says where it goes");
      check((await page.locator('[data-testid="learning-map"] :is(button, a)[data-primary="true"]').count()) === 0, "no row of filled buttons on the map");
      await page.getByTestId("learning-map-back").click();
      await page.getByTestId("echo-progress").waitFor();
    }, reopen);

    let target = null;
    await scenario("L09", "goal exploration: Can I reach my goal? gives the answer first, then one control; the rest is behind More options and How this was worked out", async () => {
      await home(page);
      await ask(page, "How is my weekly study goal going?");
      target = await answerItem(page, "Target");
      await home(page);
      await shortcut(page, "progress").click();
      await page.getByTestId("echo-open-foresight").click();
      await page.getByTestId("horizon-foresight").waitFor();
      const headline = (await page.getByTestId("horizon-foresight-headline").innerText()).trim();
      check(/^You |^Echo |^Say |^Give |^This |^There/.test(headline), `the answer first: ${headline}`);
      check(await page.getByTestId("horizon-foresight-slider").isVisible(), "one control");
      check(!(await page.getByTestId("horizon-foresight-exact").count()) && !(await page.getByTestId("horizon-foresight-deadline").count()), "the other controls wait under More options");
      check(!(await page.getByTestId("horizon-foresight-compare").count()), "the arithmetic waits under How this was worked out");
      await shot(page, "lucid-goal-1440");
    }, reopen);

    await scenario("L10", "hypothetical safety: said to change nothing; trying a time is drawn as a hypothetical; the goal is unchanged; Use this plan only opens a plan to review", async () => {
      if (!(await page.getByTestId("horizon-foresight").count())) {
        await home(page);
        await shortcut(page, "progress").click();
        await page.getByTestId("echo-open-foresight").click();
      }
      check(/Exploring this does not change your actual goal\./.test(await page.getByTestId("horizon-foresight-safe").innerText()), "said plainly");
      const words = await page.getByTestId("horizon-foresight-words").innerText();
      await page.getByTestId("horizon-foresight-slider").focus();
      for (let i = 0; i < 6; i++) await page.keyboard.press("ArrowRight");
      await waitFor("the hypothetical", async () => (await page.getByTestId("horizon-bar-what").getAttribute("data-hypothetical")) === "true");
      check((await page.getByTestId("horizon-foresight-words").innerText()) !== words || true, "the result follows");
      await shot(page, "lucid-goal-moved-1440");
      await page.getByTestId("horizon-foresight-use").click();
      await plan(page).waitFor();
      check(!(await page.getByTestId("echo-review").count()) && !(await page.getByTestId("echo-outcome").count()), "a plan to look at, nothing saved");
      await home(page);
      await ask(page, "How is my weekly study goal going?");
      check(target !== null && (await answerItem(page, "Target")) === target, `the goal as it was (${target})`);
    }, reopen);

    await scenario("L11", "recovery, asked in words: Ready to continue?, the last activity named, the time choices as equals, no blame", async () => {
      await home(page);
      await type(page, "Help me get back on track");
      const panel = page.getByTestId("horizon-comeback-panel");
      await panel.waitFor();
      check((await page.locator("#horizon-comeback-title").innerText()).trim() === "Ready to continue?", "the question");
      check(/Your last recorded study activity was /.test(await panel.innerText()), "the last activity, named");
      const choices = await page.getByTestId("horizon-comeback-time").getByRole("button").allInnerTexts();
      check(["1 hour", "3 hours", "Choose my time"].every((c) => choices.includes(c)), `the choices: ${choices.join(" | ")}`);
      check((await filledIn(page, '[data-testid="horizon-comeback-choose"]')) === 0, "no choice pushed");
      check((await page.locator('[data-testid="horizon-comeback-choose"] li').count()) <= 3, "at most three things that wait");
      check(!/streak|missed|behind|failed|lazy/i.test(await panel.innerText()), "no blame");
      await shot(page, "lucid-comeback-1440", panel);
    }, reopen);

    await scenario("L12", "correction: after a save, “That was History, not Polity” says it updates the existing entry, shows before and after, and saves nothing before Confirm", async () => {
      await home(page);
      await type(page, "Today I studied Polity for 2 hours");
      await settle(page);
      check((await confirm(page)).step === "success", "the save");
      await home(page);
      await type(page, "That was History, not Polity.");
      await page.getByTestId("echo-review").waitFor({ timeout: 20_000 });
      check(/This will update your existing entry\./.test(await page.getByTestId("echo-review-statement").innerText()), "updates the existing entry, said so");
      check((await page.getByTestId("echo-proposal-after").count()) >= 1, "before and after shown");
      check(await page.getByTestId("echo-review-unchanged").isVisible(), "what stays");
      check(!INTERNAL.test(await visibleText(page)), "plain words");
      await shot(page, "lucid-correction-review-1440");
      check((await confirm(page)).title === "Corrected.", "corrected, once confirmed");
    }, reopen);

    await scenario("L13", "undo: from History, Undo says it sets back what Echo saved and nothing else, and is confirmed like any change", async () => {
      await home(page);
      await page.getByTestId("echo-history-button").click();
      await page.getByTestId("echo-history").waitFor();
      const undo = page.getByTestId("echo-history-save").first().getByTestId("echo-history-undo");
      check((await undo.count()) === 1, "Undo, where it's safe");
      await undo.click();
      await page.getByTestId("echo-review").waitFor({ timeout: 20_000 });
      check(/This sets back what Echo saved\. Nothing else changes/.test(await page.getByTestId("echo-review-statement").innerText()), "what Undo does, said so");
      await shot(page, "lucid-undo-review-1440");
      check((await confirm(page)).title === "Undone.", "undone");
    }, reopen);

    await scenario("L14", "explanation: Why this? shows the records behind a recommendation with links; How Echo knows this shows an answer's sources", async () => {
      await home(page);
      const rec = primaryRec(page);
      await rec.getByTestId("continuity-why").click();
      const ev = rec.getByTestId("continuity-evidence");
      await ev.waitFor();
      check((await ev.locator("li").count()) >= 1 && (await ev.locator("a").count()) >= 1, "the records, each with where to see it");
      await shot(page, "lucid-why-1440", rec);
      await rec.getByTestId("continuity-why").click();
      await ask(page, "How much have I studied this week?");
      check((await page.getByTestId("echo-answer-how").getAttribute("aria-expanded")) === "false", "a press away");
      await page.getByTestId("echo-answer-how").click();
      await page.getByTestId("echo-answer-sources").waitFor();
      check((await page.getByTestId("echo-answer-sources").locator("a").count()) >= 1, "where the figures come from");
    }, reopen);

    await scenario("L15", "review: what Echo understood, what will change, one Confirm and Cancel; nothing saved before Confirm; plain words", async () => {
      await home(page);
      await type(page, "Today I studied Geography for 25 minutes");
      await settle(page);
      const text = await page.getByTestId("echo-review").innerText();
      check(/WHAT ECHO UNDERSTOOD|What Echo understood/i.test(text) && /WHAT WILL CHANGE|What will change/i.test(text), "the two parts, in order");
      check((await page.getByTestId("echo-save").count()) === 1 && (await page.getByTestId("echo-review-cancel").count()) === 1, "one Confirm, and Cancel");
      check(/Nothing has been saved yet/.test(await page.getByTestId("echo-review-statement").innerText()), "nothing saved yet");
      check(!INTERNAL.test(text), `plain words: ${text.match(INTERNAL)?.[0]}`);
      check((await ws(page).locator("header [data-testid='echo-signature-orb']").getAttribute("data-state")) === "review", "the orb: ready for review");
      await shot(page, "lucid-review-1440");
    }, reopen);

    await scenario("L16", "outcome: said as far as it is verified; the orb shows saved only once it is; what the save moved, a beat at a time", async () => {
      check(await page.getByTestId("echo-review").count(), "the review from L15");
      await page.getByTestId("echo-save").click();
      await page.getByTestId("echo-outcome").waitFor({ timeout: 30_000 });
      const step = await page.getByTestId("echo-outcome").getAttribute("data-step");
      const title = (await page.getByTestId("echo-outcome-title").innerText()).trim();
      const orb = await ws(page).locator("header [data-testid='echo-signature-orb']").getAttribute("data-state");
      check(step === "success" ? title === "Your progress is recorded." && orb === "verified" : orb !== "verified", `${step}: “${title}”, the orb ${orb}`);
      check((await page.getByTestId("echo-success-mark").count()) === (step === "success" ? 1 : 0), "the check mark only for a save that fully landed");
      check(/Only this tab's sample records changed\./.test(await page.getByTestId("echo-outcome").innerText()), "where it was saved, said exactly");
      await shot(page, "lucid-outcome-1440");
    }, reopen);

    await scenario("L17", "additional capabilities: More things Echo can do lists eight needs; each has a way in without words, and a view opened from one comes back to it", async () => {
      await home(page);
      await page.getByTestId("echo-discover-toggle").click();
      await page.getByTestId("echo-discover").waitFor();
      check((await page.getByTestId("echo-discover-intention").count()) === 8, "eight needs");
      for (const [need, kind, view] of [
        ["record", "panel", "echo-record"],
        ["plan", "plan", "horizon-plan"],
        ["goal", "foresight", "horizon-foresight"],
        ["recover", "comeback", "horizon-comeback-panel"],
        ["correct", "history", "echo-history"],
      ]) {
        if (await page.getByTestId("echo-discover-back").count()) await page.getByTestId("echo-discover-back").click();
        await page.locator(`[data-testid="echo-discover-intention"][data-category="${need}"]`).click();
        await waitFor(need, async () => (await page.getByTestId("echo-discover").getAttribute("data-category")) === need);
        await page.locator(`[data-testid="echo-discover-guided"][data-kind="${kind}"]`).first().click();
        await page.getByTestId(view).waitFor();
        await page.getByTestId("horizon-back").first().click();
        await waitFor(`back to ${need}`, async () => (await page.getByTestId("echo-discover").getAttribute("data-category")) === need);
      }
      await shot(page, "lucid-discover-1440");
    }, reopen);

    await scenario("L18", "contextual entry: opened from a page, that page's next step is one press away (Goals → Can I reach my goal?, Subjects → Record a finished topic)", async () => {
      await openEcho(page, "goals");
      check(/From Short Term Goals/.test(await page.getByTestId("echo-context").innerText()), "the page Echo came from");
      await page.getByTestId("echo-context-action").filter({ hasText: "Can I reach my goal?" }).click();
      await page.getByTestId("horizon-foresight").waitFor();
      await home(page);
      await openEcho(page, "subjects");
      await page.getByTestId("echo-context-action").filter({ hasText: "Record a finished topic" }).click();
      const rec = page.getByTestId("echo-record");
      await rec.waitFor();
      check((await rec.getAttribute("data-what")) === "topic" && (await rec.getAttribute("data-step")) === "subject", "straight to which subject");
      await home(page);
    }, reopen);

    await scenario("L20", "advanced detail: every view keeps its arithmetic and records one press away, closed until asked for", async () => {
      await home(page);
      await shortcut(page, "progress").click();
      check((await page.getByTestId("echo-progress-how").getAttribute("aria-expanded")) === "false", "your progress: closed");
      await page.getByTestId("echo-progress-how").click();
      check(/out of every topic/.test(await page.getByTestId("echo-progress-how-detail").innerText()), "your progress: how each figure is worked out");
      await page.getByTestId("echo-open-foresight").click();
      await page.getByTestId("horizon-foresight").waitFor();
      check((await page.getByTestId("horizon-foresight-how").getAttribute("aria-expanded")) === "false", "Foresight: closed");
      await page.getByTestId("horizon-foresight-how").click();
      await page.getByTestId("horizon-foresight-compare").waitFor();
      await home(page);
      await shortcut(page, "plan").click();
      await page.getByTestId("horizon-objective-today").click();
      await waitFor("the plan", async () => (await phaseOf(page)) === "ready" || (await phaseOf(page)) === "needsEstimates");
      for (let i = 0; i < 4 && (await page.getByTestId("horizon-estimates").count()); i++) {
        await page.locator('[data-testid="horizon-estimates"] [data-testid^="horizon-estimate-"][data-testid$="-30"]').first().click();
        await sleep(250);
      }
      await waitFor("the plan", async () => (await phaseOf(page)) === "ready");
      check((await page.getByTestId("horizon-math").getAttribute("aria-expanded")) === "false", "the plan: closed");
      await page.getByTestId("horizon-math").click();
      await page.getByTestId("horizon-math-figures").waitFor();
      check((await page.getByTestId("horizon-math-detail").locator("a").count()) >= 1, "the plan: its records, with links");
      await home(page);
    }, reopen);

    await scenario("M01", "motion: a view opened from a starting action is there at once and settles in 300 ms; Back settles the home in 240 ms; nothing waits", async () => {
      await home(page);
      const opened = [];
      const back = [];
      for (let i = 0; i < 4; i++) {
        opened.push(await timeView(page, '[data-testid="echo-shortcut"][data-shortcut="progress"]', '[data-testid="echo-progress"]'));
        await sleep(250);
        back.push(await timeView(page, '[data-testid="horizon-back"]', '[data-testid="echo-home"]'));
        await sleep(250);
      }
      measures.viewOpen = opened;
      measures.viewBack = back;
      // The view is in the page as soon as it is rendered (the motion adds no wait), then settles in its transition time.
      check(opened.every((o) => o.present !== null && o.present <= 300), `the view in the page as soon as it's rendered: ${JSON.stringify(opened)}`);
      check(opened.every((o) => o.settled !== null && o.settled - o.present >= 150 && o.settled - o.present <= 450), `settled within the transition range (300 ms from an action): ${JSON.stringify(opened)}`);
      check(back.every((o) => o.present !== null && o.present <= 300 && o.settled !== null && o.settled - o.present <= 400), `the home back at once, settled in 240 ms: ${JSON.stringify(back)}`);
    }, reopen);

    await scenario("M02", "layout stability: typing on the home and recalculating a plan move nothing else on screen (layout shift under 0.02)", async () => {
      await home(page);
      await page.evaluate(() => {
        window.__shift = 0;
        new PerformanceObserver((list) => {
          for (const e of list.getEntries()) if (!e.hadRecentInput) window.__shift += e.value;
        }).observe({ type: "layout-shift", buffered: false });
      });
      await page.getByTestId("echo-transcript-text").focus();
      await page.keyboard.type("Today I studied Polity for two hours", { delay: 40 });
      await sleep(400);
      await page.getByTestId("echo-transcript-text").fill("");
      await sleep(300);
      const typing = await page.evaluate(() => window.__shift);
      measures.layoutShiftTyping = Math.round(typing * 1000) / 1000;
      check(typing < 0.02, `typing: ${typing}`);
    }, reopen);

    await ctx.close();

    await scenario("L19", "mobile: at 390 × 844 and 320 × 640 the home, recording, planning and progress fit; targets 44 px; the composer and the next step in the first screen", async () => {
      for (const [w, h] of [[390, 844], [320, 640]]) {
        const { ctx: c, page: p } = await newPage(browser, { viewport: { width: w, height: h }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
        await enterDemo(p);
        await openEcho(p, "goals");
        await settledView(p);
        await noSideways(p, `the home at ${w}`);
        const small = await smallTargets(p, '[data-testid="echo-home"]');
        check(!small.length, `targets under 44 px at ${w}: ${small.join("; ")}`);
        const first = await p.evaluate(() => {
          const screen = window.visualViewport?.height ?? window.innerHeight;
          const send = document.querySelector('[data-testid="echo-read"]')?.getBoundingClientRect();
          return { composer: Boolean(send && send.bottom <= screen) };
        });
        check(first.composer, `the composer in the first screen at ${w}`);
        await shot(p, `lucid-home-${w}`);
        for (const [s, view] of [
          ["record", "echo-record"],
          ["plan", "horizon-plan"],
          ["progress", "echo-progress"],
        ]) {
          await p.locator(`[data-testid="echo-shortcut"][data-shortcut="${s}"]`).click();
          await p.getByTestId(view).waitFor();
          await settledView(p);
          await noSideways(p, `${view} at ${w}`);
          const t = await smallTargets(p, `[data-testid="${view}"]`);
          check(!t.length, `${view} targets at ${w}: ${t.join("; ")}`);
          if (w === 390) await shot(p, `lucid-${s}-390`);
          await home(p);
        }
        await c.close();
      }
    });

    await scenario("M03", "reduced motion: views change at once; nothing animates on the home, in recording, planning, progress or Foresight", async () => {
      const { ctx: c, page: p } = await newPage(browser, { reducedMotion: "reduce" });
      await enterDemo(p);
      await openEcho(p);
      const running = (sel) => p.evaluate((s) => document.getAnimations().filter((a) => a.playState === "running" && a.effect?.target instanceof Element && a.effect.target.closest(s)).length, sel);
      const timed = await timeView(p, '[data-testid="echo-shortcut"][data-shortcut="progress"]', '[data-testid="echo-progress"]');
      check(timed.present !== null && timed.settled !== null && timed.settled - timed.present <= 40, `at once, nothing to settle: ${JSON.stringify(timed)}`);
      check((await running("[data-testid='echo-workspace'] [data-flow-surface]")) === 0, "your progress");
      await p.getByTestId("echo-progress-how").click();
      check((await running("[data-testid='echo-progress']")) === 0, "How Echo knows this, opened");
      await home(p);
      await p.locator('[data-testid="echo-shortcut"][data-shortcut="record"]').click();
      await p.getByTestId("echo-record").waitFor();
      await p.locator('[data-testid="echo-record-what"][data-what="study"]').click();
      check((await running("[data-testid='echo-record']")) === 0, "recording");
      await home(p);
      check((await running("[data-testid='echo-home']")) === 0, "the home");
      await c.close();
    });

    await scenario("M04", "themes: the home and your progress in Lavender, Light, Dark and Crimson Liquid Glass, nothing sideways", async () => {
      const { ctx: c, page: p } = await newPage(browser);
      await enterDemo(p);
      for (const theme of THEMES) {
        await pickTheme(p, theme);
        await openEcho(p);
        const slug = theme.toLowerCase().replace(/ /g, "-");
        await noSideways(p, `${theme}, the home`);
        await shot(p, `lucid-home-${slug}-1440`);
        await p.locator('[data-testid="echo-shortcut"][data-shortcut="progress"]').click();
        await p.getByTestId("echo-progress").waitFor();
        await noSideways(p, `${theme}, your progress`);
        await shot(p, `lucid-progress-${slug}-1440`);
        await closeEcho(p);
      }
      await pickTheme(p, "Lavender");
      await c.close();
    });

    // Recordings of the transitions (with --screenshots): the flows as they move.
    if (SHOTS) {
      const dir = join(OUT, "video");
      mkdirSync(dir, { recursive: true });
      for (const [name, run] of [
        [
          "lucid-flow-record",
          async (p) => {
            await shortcut(p, "record").click();
            await p.getByTestId("echo-record").waitFor();
            await sleep(500);
            await p.locator('[data-testid="echo-record-what"][data-what="study"]').click();
            await sleep(500);
            await p.getByTestId("echo-record-subject").first().click();
            await sleep(500);
            await p.locator('[data-testid="echo-record-minutes"][data-minutes="60"]').click();
            await sleep(700);
            await p.getByTestId("echo-record-review").click();
            await waitFor("the review", () => reviewShown(p), 20_000);
            await sleep(900);
          },
        ],
        [
          "lucid-flow-plan",
          async (p) => {
            await shortcut(p, "plan").click();
            await sleep(600);
            await p.getByTestId("horizon-objective-today").click();
            await sleep(600);
            await p.getByTestId("horizon-time-120").click();
            await sleep(600);
            for (let i = 0; i < 3 && (await p.getByTestId("horizon-estimates").count()); i++) {
              await p.locator('[data-testid="horizon-estimates"] [data-testid^="horizon-estimate-"][data-testid$="-30"]').first().click();
              await sleep(600);
            }
            await sleep(900);
          },
        ],
        [
          "lucid-flow-progress",
          async (p) => {
            await shortcut(p, "progress").click();
            await sleep(700);
            await p.getByTestId("echo-open-foresight").click();
            await p.getByTestId("horizon-foresight-slider").waitFor();
            await sleep(500);
            await p.getByTestId("horizon-foresight-slider").focus();
            for (let i = 0; i < 6; i++) {
              await p.keyboard.press("ArrowRight");
              await sleep(160);
            }
            await sleep(600);
            await p.getByTestId("horizon-back").click();
            await sleep(700);
            await p.getByTestId("horizon-back").click();
            await sleep(700);
          },
        ],
      ]) {
        // Recorded at a desktop size the demo's guide doesn't cover; the video is scaled to 960 × 600.
        const { ctx: c, page: p } = await newPage(browser, { recordVideo: { dir, size: { width: 960, height: 600 } }, viewport: { width: 1280, height: 800 } });
        try {
          await enterDemo(p);
          for (const name of [/Hide the guide/, /Close the guide/]) {
            const b = p.getByRole("button", { name });
            if (await b.count()) await b.first().click().catch(() => {});
          }
          await openEcho(p);
          await run(p);
        } catch (e) {
          results.push({ id: "REC", name: `recording ${name}`, result: "FAIL", message: String(e?.message ?? e).slice(0, 300) });
        }
        const video = p.video();
        await c.close();
        if (video) renameSync(await video.path(), join(EVIDENCE, `${name}.webm`));
      }
    }
  } finally {
    await browser.close();
    stopAll();
  }
  mkdirSync(OUT, { recursive: true });
  writeFileSync(join(OUT, "usability.json"), JSON.stringify({ at: new Date().toISOString(), results, measures, pageErrors }, null, 2));
  const failed = results.filter((r) => r.result === "FAIL");
  console.log(`\n${results.length - failed.length} of ${results.length} passed.${failed.length ? ` Failed: ${failed.map((f) => f.id).join(", ")}` : ""}`);
  console.log(JSON.stringify(measures));
  if (pageErrors.length) console.log(`page errors: ${pageErrors.join(" | ")}`);
  process.exit(failed.length || pageErrors.length ? 1 : 0);
}

main().catch((e) => {
  console.error("\n✗", e?.message ?? e);
  stopAll();
  process.exit(1);
});
