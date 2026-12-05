/* ════════════════════════════════════════════════════════════════
   ECHO CONTINUITY · PHASE 03 / PROJECT ONE ECHO in a real browser
   (the interactive demo: the sample account, in this tab's memory
   only, an isolated fixture). It builds nothing: build first, then:

       npx next build
       npm run test:e2e:one-echo               # add -- --screenshots to refresh docs/continuity/evidence

   It starts `next start` on :3100 with that build and checks, in Echo:

   · the home (LUCID): one orb, in the header, showing the real state;
     the greeting; the composer; the page Echo came from; one
     recommendation; four starting actions, each into its own flow;
     "More things Echo can do", eight needs in everyday words
   · the design measured: the composer first (A, shipped) against the
     recommendation first (B), at 320×640, 390×844 and with the
     keyboard open (the numbers go to docs/continuity/03-ux.md)
   · journeys B (returning), D (future planning), E (a correction
     before Confirm), F (a correction of a save), G (Safe Undo), H (what
     Echo can't undo or answer, said so) and I (which goal?)
   · widths from 320 to 1920 px, targets of 44 px, reduced motion

   A new student (A), a gap (C), a save corrected and undone in the
   cloud, and two devices at once (J) need accounts' own records:
   tests/e2e/one-echo-accounts.e2e.mjs.
   ════════════════════════════════════════════════════════════════ */

import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const APP = "http://127.0.0.1:3100";
const EVIDENCE = join(root, "docs", "continuity", "evidence");
const SHOTS = process.argv.includes("--screenshots");
const WIDTHS = [320, 360, 375, 390, 430, 768, 1024, 1440, 1920];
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
      const dir = join(root, ".echo-cache", "one-echo");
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
async function shot(page, name, el) {
  if (!SHOTS) return;
  mkdirSync(EVIDENCE, { recursive: true });
  if (el) await el.first().scrollIntoViewIfNeeded().catch(() => {});
  await sleep(450);
  await page.screenshot({ path: join(EVIDENCE, `${name}.jpg`), type: "jpeg", quality: 70 });
}

const ws = (page) => page.getByTestId("echo-workspace");
const stageOf = (page) => ws(page).getAttribute("data-stage");
const orbOf = (page) => ws(page).locator("header [data-testid='echo-signature-orb']");
const plan = (page) => page.getByTestId("horizon-plan");
const primaryRec = (page) => page.locator('[data-testid="echo-briefing"] [data-testid="continuity-recommendation"][data-primary="true"]');
const shortcut = (page, id) => page.locator(`[data-testid="echo-shortcut"][data-shortcut="${id}"]`);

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
  if (!page.url().endsWith(`/${area}`)) await go(page, `/${area}`);
  const button = page.locator(`[data-testid="ask-echo"][data-area="${area}"]`).first();
  await button.waitFor({ timeout: 20_000 });
  await button.click();
  await ws(page).waitFor({ timeout: 30_000 });
  await page.getByTestId("echo-home").waitFor({ timeout: 30_000 });
  await waitFor("the briefing to be worked out", async () => (await page.getByTestId("echo-briefing").getAttribute("data-phase")) === "ready");
}

/** Back to Echo's home, its composer empty: from a panel, an outcome or a review. */
async function home(page) {
  for (let i = 0; i < 8 && !(await page.getByTestId("echo-home").count()); i++) {
    if (await page.getByTestId("horizon-back").count()) await page.getByTestId("horizon-back").first().click();
    else if (await page.getByTestId("learning-map-back").count()) await page.getByTestId("learning-map-back").click();
    else if (await page.getByTestId("echo-discover-back").count()) await page.getByTestId("echo-discover-back").click();
    else if (await page.getByTestId("echo-start-over").count()) await page.getByTestId("echo-start-over").click();
    else if (await page.getByTestId("echo-clear").count()) await page.getByTestId("echo-clear").click();
    else if (await page.getByTestId("echo-review-cancel").count()) await page.getByTestId("echo-review-cancel").click();
    else if (await page.getByTestId("echo-edit-words-review").count()) await page.getByTestId("echo-edit-words-review").first().click();
    await sleep(400);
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

/** A question, answered from the records: the old answer gone first, so the one read is the new one. */
async function ask(page, text) {
  if (await page.getByTestId("echo-answer-close").count()) {
    await page.getByTestId("echo-answer-close").click();
    await page.getByTestId("echo-answer").waitFor({ state: "detached" });
  }
  await type(page, text);
  await page.getByTestId("echo-answer").waitFor({ timeout: 15_000 });
  return answerNow(page);
}
async function answerNow(page) {
  const a = page.getByTestId("echo-answer");
  return { kind: await a.getAttribute("data-kind"), headline: (await page.getByTestId("echo-answer-headline").innerText()).trim(), text: await a.innerText() };
}
/** "Target" → "50 h": a line of the answer. */
async function answerItem(page, label) {
  const lines = await page.getByTestId("echo-answer").locator("li").allInnerTexts();
  const line = lines.map((l) => l.split("\n").map((x) => x.trim()).filter(Boolean)).find((l) => l[0] === label);
  return line?.[1] ?? null;
}
const hoursIn = (headline) => Number(/for ([\d.]+) hours?/.exec(headline)?.[1] ?? NaN);

const reviewShown = async (page) =>
  (await page.getByTestId("echo-review").count()) || (await page.getByTestId("echo-refused").count()) || (await page.getByTestId("echo-question").count()) || (await page.locator('[data-testid^="echo-permission-"]').count());

/** Answers Echo's questions (the first option that fits `pick`), until the review shows. */
async function settle(page, pick = /^Add /) {
  await waitFor("Echo's reading", () => reviewShown(page), 30_000);
  for (let i = 0; i < 8 && !(await page.getByTestId("echo-review").count()); i++) {
    if (await page.getByTestId("echo-question").count()) {
      const options = page.getByTestId("echo-options").getByRole("button");
      const labels = await options.allInnerTexts();
      if (!labels.length) await page.getByTestId("echo-skip-question").click();
      else await options.nth(Math.max(0, labels.findIndex((l) => pick.test(l)))).click();
    } else if (await page.locator('[data-testid^="echo-permission-"]').count()) await page.locator('[data-testid^="echo-allow-"]').first().click();
    await sleep(200);
    await waitFor("the next step", () => reviewShown(page), 20_000);
  }
  await page.getByTestId("echo-review").waitFor({ timeout: 20_000 });
}

/** Confirm, and the outcome as saved. */
async function confirm(page) {
  await page.getByTestId("echo-save").waitFor({ timeout: 20_000 });
  await waitFor("Confirm to be ready", async () => !(await page.getByTestId("echo-save").isDisabled()), 20_000);
  await page.getByTestId("echo-save").click();
  await page.getByTestId("echo-outcome").waitFor({ timeout: 30_000 });
  return { step: await page.getByTestId("echo-outcome").getAttribute("data-step"), title: (await page.getByTestId("echo-outcome-title").innerText()).trim() };
}

const proposals = (page) =>
  page.getByTestId("echo-proposal").evaluateAll((els) =>
    els.map((e) => ({ state: e.getAttribute("data-state"), module: e.getAttribute("data-module"), text: (e.textContent ?? "").replace(/\s+/g, " ").trim() })),
  );

async function openHistory(page) {
  await page.getByTestId("echo-history-button").click();
  await page.getByTestId("echo-history").waitFor();
  await sleep(300);
}

async function noSideways(page, where) {
  const over = await page.evaluate(() => {
    const el = document.scrollingElement;
    const dialog = document.querySelector('[data-testid="echo-workspace"]');
    return { page: el ? el.scrollWidth - el.clientWidth : 0, dialog: dialog ? dialog.scrollWidth - dialog.clientWidth : 0 };
  });
  check(over.page <= 1 && over.dialog <= 1, `${where}: scrolls sideways (${JSON.stringify(over)})`);
  await nothingCutOff(page, '[data-testid="echo-workspace"]', where);
}

async function nothingCutOff(page, rootSel, where) {
  const bad = await page.evaluate((sel) => {
    const rootEl = document.querySelector(sel);
    if (!rootEl) return [];
    const vw = document.documentElement.clientWidth;
    const out = [];
    for (const el of rootEl.querySelectorAll("*")) {
      const r = el.getBoundingClientRect();
      if (r.width <= 1 || r.height <= 1 || el.closest('[aria-hidden="true"]') || el.closest(".sr-only")) continue;
      // Visually hidden on purpose (the clip pattern): not on screen at all.
      const cs = getComputedStyle(el);
      if (cs.clip === "rect(0px, 0px, 0px, 0px)" || (r.width <= 1 && r.height <= 1)) continue;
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

/** Every control on the home a thumb can hit: 44 px tall at least (WCAG 2.2 AA asks 24; the brief asks about 44). */
async function smallTargets(page, rootSel, min = 44) {
  return page.evaluate(
    ({ sel, min }) => {
      const out = [];
      for (const el of document.querySelector(sel)?.querySelectorAll("button, a[href], textarea, select, input") ?? []) {
        const r = el.getBoundingClientRect();
        if (!r.width || !r.height || el.closest(".sr-only") || getComputedStyle(el).visibility === "hidden") continue;
        // A link inside a sentence is exempt (WCAG 2.5.8, inline).
        if (el.tagName === "A" && getComputedStyle(el).display === "inline") continue;
        if (Math.round(r.height) < min) out.push(`${el.getAttribute("data-testid") ?? el.tagName.toLowerCase()} "${(el.textContent ?? el.getAttribute("aria-label") ?? "").trim().slice(0, 24)}" ${Math.round(r.width)}×${Math.round(r.height)}`);
      }
      return out;
    },
    { sel: rootSel, min },
  );
}

/* ── the design: A (composer first, shipped) against B (the recommendation first) ── */

const DIRECTION_B = `
  [data-testid="echo-home"] > * { order: 2; }
  [data-testid="echo-home"] > header { order: 0; }
  [data-testid="echo-home"] > [data-testid="echo-briefing"] { order: 1; }
`;

/** Where the composer and the one recommendation sit in the first screen, with Echo's column at its top. */
async function layoutOf(page) {
  return page.evaluate(() => {
    const field = document.getElementById("echo-composer");
    for (let p = field?.parentElement; p; p = p.parentElement) if (p.scrollTop) p.scrollTop = 0;
    const screen = window.visualViewport?.height ?? window.innerHeight;
    const rect = (el) => (el ? el.getBoundingClientRect() : null);
    const primary = document.querySelector('[data-testid="echo-briefing"] [data-testid="continuity-recommendation"][data-primary="true"]');
    const action = primary?.querySelector('[data-testid="continuity-action"]');
    const send = document.querySelector('[data-testid="echo-read"]');
    const briefing = document.querySelector('[data-testid="echo-briefing"]');
    const focusables = (el) => (el ? el.querySelectorAll("button, a[href], textarea, select, input").length : 0);
    return {
      screen: Math.round(screen),
      composerTop: Math.round(rect(field)?.top ?? -1),
      sendBottom: Math.round(rect(send)?.bottom ?? -1),
      primaryTop: Math.round(rect(primary)?.top ?? -1),
      primaryActionBottom: Math.round(rect(action)?.bottom ?? -1),
      composerInFirstScreen: (rect(send)?.bottom ?? Infinity) <= screen,
      primaryInFirstScreen: (rect(action)?.bottom ?? Infinity) <= screen,
      briefingFocusables: focusables(briefing),
    };
  });
}

/** How far the composer moves within the home on the first key typed (the briefing goes once there are words); scrolling doesn't count. */
async function typingShift(page) {
  const box = page.getByTestId("echo-transcript-text");
  const at = () => box.evaluate((el) => el.getBoundingClientRect().top - document.querySelector('[data-testid="echo-home"]').getBoundingClientRect().top);
  const before = await at();
  await box.focus();
  await page.keyboard.type("T");
  await sleep(350);
  const after = await at();
  await box.fill("");
  await sleep(250);
  return Math.round(before - after);
}

async function main() {
  await start(process.execPath, ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", "3100"], "Ready");
  const browser = await chromium.launch();
  try {
    const { page } = await newPage(browser);
    await enterDemo(page);
    await openEcho(page);

    await scenario("the home (LUCID): one orb in the header; the greeting, the composer, the page Echo came from, one recommendation, four starting actions and one entry to everything else", async () => {
      check((await ws(page).getByTestId("echo-signature-orb").count()) === 1 && (await orbOf(page).count()) === 1, "one orb, and it's the header's");
      check((await orbOf(page).getAttribute("data-state")) === "idle" && (await orbOf(page).getAttribute("aria-label")) === "Echo is ready", "the orb says Echo is ready");
      check((await page.evaluate(() => document.activeElement?.id)) === "echo-composer", "the composer has the focus on opening");
      const order = await page.evaluate(() => {
        const at = (sel) => document.querySelector(sel);
        const before = (a, b) => Boolean(a && b && a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
        return { greeting: before(at('[data-testid="echo-greeting"]'), at("#echo-composer")), composer: before(at("#echo-composer"), at('[data-testid="echo-briefing"]')), shortcuts: before(at('[data-testid="echo-briefing"]'), at('[data-testid="echo-shortcut"]')) };
      });
      check(order.greeting && order.composer && order.shortcuts, `greeting, composer, briefing, shortcuts: ${JSON.stringify(order)}`);
      check((await primaryRec(page).count()) === 1, "one recommendation to do next");
      // Do this, here is why, here is how to begin: one way to begin on the card; the others are with the reasons.
      check((await primaryRec(page).getByTestId("continuity-action").count()) === 1, "one way to begin on the card");
      check((await primaryRec(page).getByTestId("continuity-why").count()) === 1 && (await primaryRec(page).getByTestId("continuity-not-now").count()) === 1, "Why this? and Not now");
      check(!(await page.getByTestId("echo-briefing-others").count()), "the other suggestions wait behind a press");
      const filled = await page.locator('[data-testid="echo-home"] :is(button, a)[data-primary="true"]').count();
      check(filled === 1, `one filled action on the home (${filled})`);
      const ids = await page.getByTestId("echo-shortcut").evaluateAll((els) => els.map((e) => e.getAttribute("data-shortcut")));
      check(ids.join(",") === "record,plan,revise,progress", `the four starting actions: ${ids}`);
      const labels = await page.getByTestId("echo-shortcut").evaluateAll((els) => els.map((e) => e.querySelector("span")?.textContent?.trim()));
      check(labels.join(" | ") === "Record my day | Plan my study | What should I revise? | See my progress", `their names: ${labels.join(" | ")}`);
      // Voice is offered in the demo: the languages are said as they are.
      const hint = (await page.getByTestId("echo-composer-hint").innerText()).trim();
      check(hint.startsWith("Type in English, Hindi or Hinglish · speak in English"), `the languages: ${hint}`);
      check((await page.getByTestId("echo-transcript-text").getAttribute("placeholder")) === "Ask, plan or record your preparation…", "the composer's placeholder");
      // Opened from Subject Progress: that page's own next steps, one press away, without a catalogue in the way.
      const context = page.getByTestId("echo-context");
      check((await context.getAttribute("data-area")) === "subjects" && /From Subject Progress/.test(await context.innerText()), `the page Echo came from: ${await context.innerText()}`);
      const ctxActions = (await page.getByTestId("echo-context-action").allInnerTexts()).map((t) => t.trim());
      check(ctxActions.join(" | ") === "Record a finished topic | See my progress", `its next steps: ${ctxActions.join(" | ")}`);
      check(!(await page.getByTestId("echo-discover").count()), "no catalogue on the home");
      check(/More things Echo can do/.test(await page.getByTestId("echo-discover-toggle").innerText()), "one entry to everything else");
      await shot(page, "one-echo-home-1440");
      for (const [w, h] of [[390, 844], [320, 640]]) {
        await page.setViewportSize({ width: w, height: h });
        await sleep(350);
        await noSideways(page, `the home at ${w}`);
        await shot(page, `one-echo-home-${w}`);
      }
      await page.setViewportSize({ width: 1440, height: 900 });
    });

    await scenario("the four starting actions each start their own flow: recording without a command, what to plan first, the revision answer, your progress; nothing is saved", async () => {
      const box = page.getByTestId("echo-transcript-text");
      // Record my day: what, which subject, how long; then the words it stands for, to Echo's own review.
      await shortcut(page, "record").click();
      const rec = page.getByTestId("echo-record");
      await rec.waitFor();
      check((await rec.getAttribute("data-step")) === "what" && (await stageOf(page)) === "record", "it asks what first, inside Echo");
      await page.locator('[data-testid="echo-record-what"][data-what="study"]').click();
      await page.getByTestId("echo-record-subject").first().click();
      await page.locator('[data-testid="echo-record-minutes"][data-minutes="45"]').click();
      const sentence = (await page.getByTestId("echo-record-sentence").innerText()).replace(/[“”]/g, "").trim();
      check(/^Today I studied .+ for 45 minutes$/.test(sentence), `the words it stands for: ${sentence}`);
      check(!(await page.getByTestId("echo-review").count()) && !(await box.count()), "nothing read or saved yet");
      await shot(page, "one-echo-record-ready-1440");
      await page.getByTestId("echo-record-review").click();
      await page.locator('[data-testid="echo-review"], [data-testid="echo-question"]').first().waitFor({ timeout: 20_000 });
      check(new RegExp(sentence.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).test(await ws(page).innerText()), "Echo's own review of exactly those words");
      await home(page);
      // Plan my study: what to plan first; Back from the plan returns to that question.
      await shortcut(page, "plan").click();
      await plan(page).waitFor();
      check((await plan(page).getAttribute("data-phase")) === "choose", "what to plan, first");
      const objectives = (await page.locator('[data-testid^="horizon-objective-"]').allInnerTexts()).map((t) => t.split("\n")[0].trim());
      check(["Today", "This week", "A specific goal", "Continue existing preparation"].every((o) => objectives.includes(o)), `the choices: ${objectives.join(" | ")}`);
      await page.getByTestId("horizon-objective-today").click();
      await waitFor("today's plan", async () => (await plan(page).getAttribute("data-purpose")) === "today");
      check((await stageOf(page)) === "plan", "inside Echo");
      await page.getByTestId("horizon-back").click();
      await waitFor("the question again", async () => (await plan(page).getAttribute("data-phase")) === "choose");
      await home(page);
      // What should I revise? One question, answered at once.
      await shortcut(page, "revise").click();
      await page.getByTestId("echo-answer").waitFor();
      const a = await answerNow(page);
      check(a.kind === "revisionDue" && /due for revision/.test(a.headline), `answered from the records: ${a.kind} ${a.headline}`);
      check(!(await box.inputValue()), "a question, answered: the composer stays empty");
      await shot(page, "one-echo-shortcut-revise-1440", page.getByTestId("echo-answer"));
      await page.getByTestId("echo-answer-close").click();
      // See my progress: three figures, the goals, and every subject one press away.
      await shortcut(page, "progress").click();
      await page.getByTestId("echo-progress").waitFor();
      check(/\d+ of \d+|None yet/.test(await page.getByTestId("echo-progress-covered").innerText()), "the syllabus completed");
      check(/topic|Nothing/.test(await page.getByTestId("echo-progress-due").innerText()), "what's due for revision");
      check(/hour|Nothing yet/.test(await page.getByTestId("echo-progress-week").innerText()), "this week");
      check((await page.getByTestId("echo-open-map").count()) === 1, "every subject, one press away");
      await shot(page, "one-echo-progress-1440");
      await home(page);
    });

    await scenario("More things Echo can do: eight needs in everyday words, each with a way in without words and words to try that go into the composer; nothing is sent", async () => {
      const box = page.getByTestId("echo-transcript-text");
      const ids = ["record", "plan", "revise", "progress", "goal", "recover", "correct", "more"];
      for (const id of ids) {
        await home(page);
        await page.getByTestId("echo-discover-toggle").click();
        const d = page.getByTestId("echo-discover");
        await d.waitFor();
        if (id === "record") {
          const titles = (await page.getByTestId("echo-discover-intention").evaluateAll((els) => els.map((e) => e.querySelector("span")?.textContent?.trim())));
          check(titles.join(" | ") === "Record something | Plan my preparation | Know what to revise | Understand my progress | Reach a goal | Get back on track | Correct something | Explore other things", `the eight: ${titles.join(" | ")}`);
          await shot(page, "one-echo-discover-1440");
        }
        await page.locator(`[data-testid="echo-discover-intention"][data-category="${id}"]`).click();
        await waitFor(`${id} shown`, async () => (await d.getAttribute("data-category")) === id);
        check((await page.getByTestId("echo-discover-guided").count()) >= 1, `${id}: a way in without words`);
        const example = page.getByTestId("echo-example").first();
        const words = (await example.locator("span").first().innerText()).trim();
        const kind = await example.getAttribute("data-kind");
        const said = await example.innerText();
        check(kind === "ask" ? /answers only/.test(said) : kind === "plan" ? /shows a plan, saves nothing/.test(said) : /you review it first/.test(said), `${id}: what sending it does (${kind}): ${said}`);
        if (id === "correct") await shot(page, "one-echo-discover-correct-1440", d);
        // A view opened from here comes back here.
        if (id === "progress") {
          await page.locator('[data-testid="echo-discover-guided"][data-kind="panel"]').first().click();
          await page.getByTestId("echo-progress").waitFor();
          await page.getByTestId("horizon-back").click();
          await waitFor("back to the same need", async () => (await page.getByTestId("echo-discover").getAttribute("data-category").catch(() => null)) === "progress");
        }
        await page.getByTestId("echo-example").first().click();
        await page.getByTestId("echo-home").waitFor();
        await waitFor(`${id}: the composer to hold the example`, async () => (await box.inputValue()) === words);
        check((await stageOf(page)) === "tell" && !(await page.getByTestId("echo-review").count()) && !(await page.getByTestId("echo-answer").count()), `${id}: nothing sent`);
        await box.fill("");
      }
    });

    const design = {};
    await scenario("the design: the composer first (A, shipped) against the recommendation first (B), at 320×640, 390×844, 1440×900 and with the keyboard open", async () => {
      // Discover closed, as the home opens from the dock: the comparison is of what's always there.
      if (await page.getByTestId("echo-discover").count()) await page.getByTestId("echo-discover-toggle").click();
      await page.getByTestId("echo-discover").waitFor({ state: "detached" });
      const sizes = [
        ["320×640", 320, 640],
        ["390×844", 390, 844],
        ["1440×900", 1440, 900],
        ["320, keyboard open", 320, 340],
        ["390, keyboard open", 390, 470],
      ];
      for (const direction of ["A", "B"]) {
        const style = direction === "B" ? await page.addStyleTag({ content: DIRECTION_B }) : null;
        for (const [label, w, h] of sizes) {
          await page.setViewportSize({ width: w, height: h });
          await sleep(400);
          const m = await layoutOf(page);
          // The first screen as it opens (the column at its top), before anything is typed.
          if (SHOTS && !label.includes("1440") && !label.includes("keyboard")) await shot(page, `one-echo-design-${direction.toLowerCase()}-${w}x${h}`);
          m.typingShift = await typingShift(page);
          if (label.includes("keyboard")) {
            // With the keyboard up, the composer focused: is the box and its button on screen?
            await page.getByTestId("echo-transcript-text").evaluate((el) => el.blur());
            await page.getByTestId("echo-transcript-text").focus();
            await sleep(600);
            const k = await page.evaluate(() => {
              const s = window.visualViewport?.height ?? window.innerHeight;
              const f = document.getElementById("echo-composer").getBoundingClientRect();
              const b = document.querySelector('[data-testid="echo-read"]').getBoundingClientRect();
              return { composerVisible: f.top >= 0 && b.bottom <= s };
            });
            Object.assign(m, k);
          }
          design[`${direction} · ${label}`] = m;
          // With the keyboard up: the composer focused, as the student would see it.
          if (SHOTS && label.includes("keyboard")) await shot(page, `one-echo-design-${direction.toLowerCase()}-${w}x${h}`);
        }
        if (style) await style.evaluate((el) => el.remove());
      }
      await page.setViewportSize({ width: 1440, height: 900 });
      console.log("");
      console.table(Object.fromEntries(Object.entries(design).map(([k, v]) => [k, { composer: v.composerInFirstScreen ? "yes" : "no", recommendation: v.primaryInFirstScreen ? "yes" : "no", "composer top": v.composerTop, "action bottom": v.primaryActionBottom, screen: v.screen, "moves on typing": v.typingShift, ...(v.composerVisible !== undefined ? { "keyboard: box visible": v.composerVisible ? "yes" : "no" } : {}) }])));
      mkdirSync(join(root, ".echo-cache", "one-echo"), { recursive: true });
      writeFileSync(join(root, ".echo-cache", "one-echo", "design.json"), JSON.stringify(design, null, 2));
      // What A is chosen for: the composer is in the first screen everywhere and never moves under the fingers.
      for (const label of ["320×640", "390×844", "1440×900"]) check(design[`A · ${label}`].composerInFirstScreen, `A: the composer in the first screen at ${label}`);
      for (const [k, v] of Object.entries(design)) if (k.startsWith("A")) check(Math.abs(v.typingShift) <= 1, `A: the composer stays put on typing (${k}: ${v.typingShift}px)`);
      check(design["A · 390×844"].primaryInFirstScreen, "A: the recommendation's action in the first screen at 390×844");
      check(design["A · 320, keyboard open"].composerVisible && design["A · 390, keyboard open"].composerVisible, "A: the composer on screen with the keyboard open");
    });

    // Measured before each journey: the sample day as it is.
    let politySample = NaN;
    let historySample = NaN;

    await scenario("B · returning: the greeting says what was recorded; the one recommendation says why; Not now puts it away until its records change", async () => {
      await home(page);
      const line = await page.getByTestId("echo-greeting-line").innerText();
      check(/yesterday/i.test(line), `yesterday's study, said: ${line}`);
      const rec = primaryRec(page);
      const first = await rec.getAttribute("data-rec");
      await rec.getByTestId("continuity-why").click();
      check((await rec.getByTestId("continuity-why").getAttribute("aria-expanded")) === "true", "Why? opens");
      check((await rec.innerText()).length > 80, "the evidence is shown");
      await shot(page, "one-echo-b-returning-why-1440", rec);
      await rec.getByTestId("continuity-not-now").click();
      await waitFor("the next recommendation", async () => (await primaryRec(page).getAttribute("data-rec")) !== first);
      check((await page.getByTestId("echo-briefing-hidden").count()) === 1, "one set aside, said so");
      politySample = hoursIn((await ask(page, "How much Polity have I studied today?")).headline);
      historySample = hoursIn((await ask(page, "How much Modern History have I studied today?")).headline);
      check(Number.isFinite(politySample) && Number.isFinite(historySample), `the sample day: Polity ${politySample} h, Modern History ${historySample} h`);
    });

    await scenario("D · future planning: a what-if; “Actually, use five” changes the what-if, not the goal; “Use that” opens a plan to review; nothing is saved", async () => {
      await home(page);
      let a = await ask(page, "How is my weekly study goal going?");
      check(a.kind === "goal", `the goal's state (${a.kind}: ${a.headline})`);
      const target = await answerItem(page, "Target");
      check(target === "50 h", `its target: ${target}`);
      a = await ask(page, "What if I only study four hours daily?");
      check(a.kind === "scenario" && /^If you study 4 h on each day/.test(a.headline), `a what-if: ${a.headline}`);
      check(/A what-if/.test(a.text), "said to be a what-if");
      a = await ask(page, "Actually, use five.");
      check(a.kind === "scenario" && /^If you study 5 h on each day/.test(a.headline), `the same what-if with five: ${a.headline}`);
      await shot(page, "one-echo-d-use-five-1440", page.getByTestId("echo-answer"));
      await page.getByTestId("echo-answer-close").click();
      await type(page, "Use that");
      await plan(page).waitFor();
      check((await plan(page).getAttribute("data-purpose")) === "goal", `a plan for the goal (${await plan(page).getAttribute("data-purpose")})`);
      check(!(await page.getByTestId("echo-review").count()), "nothing to confirm until the plan is chosen");
      await shot(page, "one-echo-d-use-that-plan-1440");
      await home(page);
      a = await ask(page, "How is my weekly study goal going?");
      check((await answerItem(page, "Target")) === target, "the goal's target is as it was");
    });

    await scenario("E · before Confirm (Path A): “Actually, it was History” changes the entry under review, and Cancel saves nothing", async () => {
      await home(page);
      // 45 minutes: the sample's day already has 1 h 30 min of Polity, which Echo would call already recorded.
      await type(page, "Today I studied Polity for 45 minutes");
      await settle(page);
      check((await proposals(page)).some((p) => p.state === "valid" && /Polity/.test(p.text)), `Polity under review: ${(await proposals(page)).map((p) => `${p.state} ${p.text}`).join(" | ")}`);
      check((await orbOf(page).getAttribute("data-state")) === "review", `the orb: ready for review (${await orbOf(page).getAttribute("data-state")})`);
      await page.getByTestId("echo-edit-words-review").first().click();
      const box = page.getByTestId("echo-transcript-text");
      await box.waitFor();
      await box.fill("Actually, it was History");
      await page.getByTestId("echo-read").click();
      await settle(page);
      const shown = await proposals(page);
      check(shown.some((p) => p.state === "valid" && /Modern History/.test(p.text)) && !shown.some((p) => /Polity/.test(p.text)), `Modern History instead: ${shown.map((p) => p.text).join(" | ")}`);
      check(/Today I studied Modern History for 45 minutes/.test(await page.getByTestId("echo-review-understood").innerText()), "the entry as it now reads");
      check(/Nothing was saved yet/.test(await page.getByTestId("echo-review").innerText()), "said: nothing saved yet");
      check(await page.getByTestId("echo-review-cancel").isVisible(), "Cancel beside Confirm");
      await shot(page, "one-echo-e-pending-correction-1440");
      await page.getByTestId("echo-review-cancel").click();
      await page.getByTestId("echo-home").waitFor();
      await waitFor("Cancel said", async () => /Cancelled\. Nothing was saved\./.test(await page.getByTestId("echo-live").innerText()));
      check(hoursIn((await ask(page, "How much Modern History have I studied today?")).headline) === historySample, "Modern History as it was");
      check(hoursIn((await ask(page, "How much Polity have I studied today?")).headline) === politySample, "Polity as it was");
    });

    await scenario("F · after Confirm (Path B): “That was History, not Polity” shows the old and new values and what stays, needs a fresh Confirm, and moves the entry (never adds one)", async () => {
      await home(page);
      await type(page, "Today I studied Polity for 2 hours");
      await settle(page);
      const saved = await confirm(page);
      check(saved.step === "success", `saved (${saved.step})`);
      check((await orbOf(page).getAttribute("data-state")) === "verified", `the orb: saved (${await orbOf(page).getAttribute("data-state")})`);
      await home(page);
      const polity = await ask(page, "How much Polity have I studied today?");
      check(hoursIn(polity.headline) === politySample + 2, `Polity + 2 h: ${polity.headline}`);
      await page.getByTestId("echo-answer-close").click();
      await type(page, "That was History, not Polity.");
      await page.getByTestId("echo-review").waitFor({ timeout: 20_000 });
      const understood = await page.getByTestId("echo-review-understood").innerText();
      check(/The 2 h Echo saved on .* was Modern History, not Polity & Governance/.test(understood), `what Echo understood: ${understood}`);
      check(await page.getByTestId("echo-review-will-change").isVisible(), "What will change");
      const changes = await proposals(page);
      check(changes.length === 2 && changes.some((p) => /Polity/.test(p.text)) && changes.some((p) => /Modern History/.test(p.text)), `both days' entries, old and new: ${changes.map((p) => p.text).join(" | ")}`);
      check(await page.getByTestId("echo-review-unchanged").isVisible(), "What remains unchanged");
      check(await page.getByTestId("echo-review-cancel").isVisible() && !(await page.getByTestId("echo-save").isDisabled()), "Cancel, and a fresh Confirm");
      await shot(page, "one-echo-f-correction-review-1440");
      await page.setViewportSize({ width: 320, height: 640 });
      await sleep(300);
      await noSideways(page, "the correction's review at 320");
      const save = await page.getByTestId("echo-save").boundingBox();
      const cancel = await page.getByTestId("echo-review-cancel").boundingBox();
      check(save && cancel && save.height >= 44 && cancel.height >= 44 && save.y + save.height <= 640 && cancel.y + cancel.height <= 640, `Confirm and Cancel in reach at 320: ${JSON.stringify({ save, cancel })}`);
      await shot(page, "one-echo-f-correction-review-320");
      await page.setViewportSize({ width: 1440, height: 900 });
      const fixed = await confirm(page);
      check(fixed.title === "Corrected.", `the outcome: ${fixed.title}`);
      const outcome = page.getByTestId("horizon-plan-outcome");
      await waitFor("read back from the records", async () => (await outcome.getAttribute("data-verified")) === (await outcome.getAttribute("data-total")));
      await shot(page, "one-echo-f-corrected-1440");
      await home(page);
      check(hoursIn((await ask(page, "How much Polity have I studied today?")).headline) === politySample, "Polity as it was before the entry");
      check(hoursIn((await ask(page, "How much Modern History have I studied today?")).headline) === historySample + 2, "the 2 h on Modern History");
    });

    await scenario("G · Safe Undo from History: the correction undone, then the save itself; the day as it was; an undo isn't undone", async () => {
      await home(page);
      await openHistory(page);
      const cards = page.getByTestId("echo-history-save");
      check((await cards.count()) >= 2, "the correction and the save");
      await shot(page, "one-echo-g-history-1440");
      check(!(await cards.nth(1).getByTestId("echo-history-undo").count()), "the save the correction changed can't be set back while it stands");
      await cards.first().getByTestId("echo-history-undo").click();
      await page.getByTestId("echo-review").waitFor({ timeout: 20_000 });
      check(/^Undo what Echo saved at \d\d:\d\d on /.test((await page.getByTestId("echo-review-understood").innerText()).replace(/^What Echo understood\s*/i, "").trim()), "the undo, said");
      check((await page.getByTestId("echo-edit-words-review").first().innerText()).trim() === "Back to History", "the way back is History, not words to edit");
      await shot(page, "one-echo-g-undo-review-1440");
      check((await confirm(page)).title === "Undone.", "undone");
      await home(page);
      await openHistory(page);
      check((await cards.first().innerText()).startsWith("An undo") && !(await cards.first().getByTestId("echo-history-undo").count()), "the undo is a save of its own, and isn't undone");
      check((await cards.nth(1).getAttribute("data-undone")) === "true", "the correction, marked undone");
      await cards.nth(2).getByTestId("echo-history-undo").click();
      await page.getByTestId("echo-review").waitFor({ timeout: 20_000 });
      check((await confirm(page)).title === "Undone.", "the save undone too");
      await home(page);
      check(hoursIn((await ask(page, "How much Polity have I studied today?")).headline) === politySample, "Polity as the sample had it");
      check(hoursIn((await ask(page, "How much Modern History have I studied today?")).headline) === historySample, "Modern History as the sample had it");
    });

    await scenario("H · what Echo can't do is said, not failed: a created goal is removed where it lives; a question outside the records says what Echo can answer", async () => {
      await home(page);
      await type(page, "Set a goal to study 20 hours this week");
      await settle(page);
      check((await confirm(page)).step === "success", "the goal saved");
      await home(page);
      await openHistory(page);
      const top = page.getByTestId("echo-history-save").first();
      check(/Echo never deletes/.test(await top.innerText()) && !(await top.getByTestId("echo-history-undo").count()), `no Undo for a record Echo created: ${await top.innerText()}`);
      await shot(page, "one-echo-h-history-created-1440", top);
      await home(page);
      let a = await ask(page, "Undo my last save");
      check(a.kind === "clarify" && a.headline === "Nothing in that save can be set back by Echo now.", `said, with why: ${a.headline}`);
      check(/Echo never deletes/.test(a.text) && !/failed|error/i.test(a.text), "unsupported, not a failure");
      await shot(page, "one-echo-h-unsupported-undo-1440", page.getByTestId("echo-answer"));
      a = await ask(page, "What's the weather in Delhi?");
      check(a.kind === "unsupported" && a.headline === "Echo can't answer that from your records yet.", `a question outside the records: ${a.headline}`);
    });

    await scenario("I · which goal? Two monthly goals fit: Echo asks; the choice answers; a target change chosen the same way is reviewed, then cancelled", async () => {
      await home(page);
      let a = await ask(page, "How is my monthly goal going?");
      check(a.kind === "clarify" && a.headline === "Which goal did you mean?", `asked: ${a.headline}`);
      const choices = await page.locator('[data-testid="echo-answer-action"][data-kind="resolve"]').allInnerTexts();
      check(choices.includes("Take four Prelims mocks this month · monthly") && choices.includes("Sixty revision passes this month · monthly"), `the choices: ${choices.join(" | ")}`);
      await shot(page, "one-echo-i-which-goal-1440", page.getByTestId("echo-answer"));
      await page.locator('[data-testid="echo-answer-action"][data-kind="resolve"]', { hasText: "Take four Prelims mocks" }).click();
      await waitFor("the chosen goal's answer", async () => (await page.getByTestId("echo-answer").getAttribute("data-kind")) === "goal");
      a = await answerNow(page);
      check(/mock/.test(a.text), `the mocks goal: ${a.headline}`);
      await page.getByTestId("echo-answer-close").click();
      await type(page, "Make it 5");
      await page.getByTestId("echo-review").waitFor({ timeout: 20_000 });
      const understood = await page.getByTestId("echo-review-understood").innerText();
      check(/A new target for “Take four Prelims mocks this month”: 5 mocks instead of 4 mocks\./.test(understood), `the change: ${understood}`);
      check(/Its period, monthly, and everything recorded towards it/.test(await page.getByTestId("echo-review-unchanged").innerText()), "what stays");
      check((await page.getByTestId("echo-edit-words-review").first().innerText()).trim() === "Back to Echo", "the way back is Echo's home");
      check(/Take four Prelims mocks this month/.test((await proposals(page))[0]?.text ?? ""), `the card names the goal: ${(await proposals(page))[0]?.text}`);
      await page.getByTestId("echo-review-cancel").click();
      await page.getByTestId("echo-home").waitFor();
      a = await ask(page, "How is my monthly goal going?");
      await page.locator('[data-testid="echo-answer-action"][data-kind="resolve"]', { hasText: "Take four Prelims mocks" }).click();
      await waitFor("the goal's answer", async () => (await page.getByTestId("echo-answer").getAttribute("data-kind")) === "goal");
      check((await answerItem(page, "Target")) === "4 mocks", `the target as it was: ${await answerItem(page, "Target")}`);
    });

    await scenario("widths from 320 to 1920 px: the home and History, nothing sideways or cut off; the home's targets 44 px", async () => {
      await home(page);
      for (const w of WIDTHS) {
        await page.setViewportSize({ width: w, height: heightOf(w) });
        await sleep(300);
        await noSideways(page, `the home at ${w}`);
        const small = await smallTargets(page, '[data-testid="echo-home"]');
        check(!small.length, `targets under 44 px at ${w}: ${small.join("; ")}`);
        const head = await smallTargets(page, '[data-testid="echo-workspace"] header', w <= 380 ? 41 : 44);
        check(!head.length, `the header's buttons at ${w}: ${head.join("; ")}`);
        await openHistory(page);
        await noSideways(page, `History at ${w}`);
        if (w === 320 || w === 390) await shot(page, `one-echo-history-${w}`);
        await home(page);
      }
      await page.setViewportSize({ width: 1440, height: 900 });
    });

    await scenario("reduced motion: the orb is still while Echo reads; nothing on the home animates", async () => {
      const { ctx: c2, page: p2 } = await newPage(browser, { reducedMotion: "reduce" });
      await enterDemo(p2);
      await openEcho(p2);
      const running = (sel) => p2.evaluate((s) => document.getAnimations().filter((a) => a.playState === "running" && a.effect?.target instanceof Element && a.effect.target.closest(s)).length, sel);
      check((await running("[data-testid='echo-home']")) === 0, "the home");
      await p2.getByTestId("echo-transcript-text").fill("What should I revise today?");
      await p2.getByTestId("echo-read").click();
      await sleep(60);
      check((await running("[data-testid='echo-signature-orb']")) === 0, "the orb");
      await p2.getByTestId("echo-answer").waitFor();
      await c2.close();
      current = page;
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
