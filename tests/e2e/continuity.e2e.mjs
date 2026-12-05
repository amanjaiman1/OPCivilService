/* ════════════════════════════════════════════════════════════════
   ECHO CONTINUITY — Phase 01 in a real browser (the interactive demo)
   It builds nothing: build first, then run it:

       npx next build
       npm run test:e2e:continuity             # add -- --screenshots to refresh docs/continuity/evidence

   It starts `next start` on :3100 with that build, opens the demo (the
   sample account, in this tab's memory only: the demo writes nowhere)
   and checks, in Echo:

   · the briefing: the last day recorded named as it was; one
     recommendation (one way to begin, the others under "Why this?"),
     at most two more a press away; what remains in "See my progress"
   · "Why?" opens the records behind it, each with a link
   · "Not now" puts it away; it stays away when Echo opens again, and the
     Study Coach's history lists the decision (one log for both)
   · "View revision" opens the Revision Tracker; "Prepare Focus" prepares
     a Focus session (Focus Mode opens, nothing starts by itself)
   · the Learning Map: a row per subject (completed of eligible,
     coverage, revision due, next action), the arrow keys between
     subjects, a topic's evidence, Back to "See my progress"
   · the revision questions typed into the composer, answered from the
     records, and "Show my Geography preparation" opening the map on it
   · four themes, widths from 320 to 1920 px: nothing sideways, nothing
     cut off at the side; the composer in reach on a 320 px phone
   · reduced motion: nothing in the briefing or the map animates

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
      const dir = join(root, ".echo-cache", "continuity");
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

/** Moves inside the app without a page load, so the demo's sample stays in memory. */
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
  // Already open (a scenario ended inside Echo): closed first, so the page's own controls can be used.
  if (await ws(page).count()) await closeEcho(page);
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
  }, rootSel);
  check(!bad.length, `${where}: cut off at the side: ${bad.join("; ")}`);
}

const primary = (page) => page.locator('[data-testid="echo-briefing"] [data-testid="continuity-recommendation"][data-primary="true"]');
/** LUCID: the Learning Map is in "See my progress" ("See every subject"). */
async function openMap(page) {
  if (!(await page.getByTestId("echo-progress").count())) {
    await page.locator('[data-testid="echo-shortcut"][data-shortcut="progress"]').click();
    await page.getByTestId("echo-progress").waitFor();
  }
  await page.getByTestId("echo-open-map").click();
  await page.getByTestId("learning-map").waitFor();
}
/** From the map (or any view) back to Echo's home: Back goes to the view it came from first. */
async function backHome(page) {
  for (let i = 0; i < 5 && !(await page.getByTestId("echo-home").count()); i++) {
    if (await page.getByTestId("learning-map-back").count()) await page.getByTestId("learning-map-back").click();
    else if (await page.getByTestId("horizon-back").count()) await page.getByTestId("horizon-back").first().click();
    await sleep(350);
  }
  await page.getByTestId("echo-home").waitFor();
}

async function ask(page, text) {
  const box = page.getByTestId("echo-transcript-text");
  await box.fill("");
  await box.fill(text);
  await page.getByTestId("echo-read").click();
  await page.getByTestId("echo-answer").waitFor({ timeout: 15_000 });
  return { kind: await page.getByTestId("echo-answer").getAttribute("data-kind"), headline: (await page.getByTestId("echo-answer-headline").innerText()).trim() };
}

async function main() {
  await start(process.execPath, ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", "3100"], "Ready");
  const browser = await chromium.launch();
  try {
    const { ctx, page } = await newPage(browser);
    await enterDemo(page);

    let firstRec = "";
    await scenario("the briefing: the last day as it was, one recommendation (do this, why, how to begin), at most two more a press away; what remains in your progress", async () => {
      await openEcho(page);
      const last = page.getByTestId("continuity-last");
      await last.waitFor();
      const relation = await last.getAttribute("data-relation");
      const when = (await last.innerText()).toLowerCase();
      check(relation === "yesterday" ? when.startsWith("yesterday") : !when.includes("yesterday"), `the last day is named as it was (${relation}: ${when})`);
      // LUCID: no counts on the home; what remains is in "See my progress".
      check((await page.getByTestId("continuity-important").count()) === 0, "no counts on the home");
      check((await primary(page).count()) === 1, "one recommendation first");
      check((await page.locator('[data-testid="echo-briefing"] [data-testid="continuity-recommendation"]').count()) === 1, "the others wait behind a press");
      const toggle = page.getByTestId("echo-more-suggestions-toggle");
      if (await toggle.count()) {
        await toggle.click();
        await page.getByTestId("echo-briefing-others").waitFor();
        const all = await page.locator('[data-testid="echo-briefing"] [data-testid="continuity-recommendation"]').count();
        check(all >= 2 && all <= 3, `at most three suggestions (${all})`);
        await toggle.click();
        await page.getByTestId("echo-briefing-others").waitFor({ state: "detached" });
      }
      firstRec = (await primary(page).getAttribute("data-rec")) ?? "";
      const labels = await primary(page).getByTestId("continuity-action").allInnerTexts();
      check(labels.length === 1 && /^Prepare Focus/.test(labels[0]), `one way to begin: ${labels.join(" | ")}`);
      // The other ways are with the reasons, under Why this?
      await primary(page).getByTestId("continuity-why").click();
      const other = await primary(page).getByTestId("continuity-other-actions").innerText();
      check(/View revision/.test(other), `the other ways, with the reasons: ${other}`);
      await primary(page).getByTestId("continuity-why").click();
      check(/Sample records in this tab/.test(await page.getByTestId("continuity-freshness").first().innerText()), "how current the records are");
      await shot(page, "echo-briefing-1440");
      // What remains, as counts, where the student looks for progress.
      await page.locator('[data-testid="echo-shortcut"][data-shortcut="progress"]').click();
      await page.getByTestId("echo-progress").waitFor();
      check((await page.getByTestId("continuity-important").count()) === 1, "what remains, in your progress");
      check((await page.getByTestId("continuity-today").count()) === 1, "today so far, in your progress");
      await backHome(page);
    });

    await scenario("Why? opens the records behind the recommendation, each with where to see it", async () => {
      const why = primary(page).getByTestId("continuity-why");
      check((await why.getAttribute("aria-expanded")) === "false", "closed at first");
      await why.click();
      check((await why.getAttribute("aria-expanded")) === "true", "opened");
      const ev = primary(page).getByTestId("continuity-evidence");
      await ev.waitFor();
      const items = await ev.locator("li").count();
      check(items >= 1, "at least one record");
      const links = await ev.locator("a").count();
      check(links >= 1, "a link to the record");
      check(/Revision Tracker|Roadmap|Daily Journal|Short Term Goals/.test(await ev.innerText()), "named by its page");
      await primary(page).scrollIntoViewIfNeeded();
      await shot(page, "echo-briefing-why-1440");
      await why.click();
    });

    await scenario("Not now puts it away until its records change; it stays away, and the Study Coach's history shows it", async () => {
      const title = (await primary(page).locator("h4").innerText()).trim();
      await primary(page).getByTestId("continuity-not-now").click();
      await waitFor("the next recommendation", async () => (await primary(page).getAttribute("data-rec")) !== firstRec);
      check((await page.getByTestId("echo-briefing-hidden").count()) === 1, "says one is set aside");
      check(/Put away until its records change/.test(await page.getByTestId("echo-briefing-said").innerText()), "said to screen readers");
      await shot(page, "echo-briefing-not-now-1440");
      await closeEcho(page);
      await openEcho(page);
      check((await primary(page).getAttribute("data-rec")) !== firstRec, "still away when Echo opens again");
      await closeEcho(page);
      await go(page, "/coach");
      const history = page.locator('button, [role="radio"], [role="tab"]').filter({ hasText: /^History/ }).first();
      await history.click();
      await page.getByText("What you decided").waitFor({ timeout: 15_000 });
      await waitFor("the decision in the Coach's history", async () => (await page.locator("main").innerText()).includes(title));
      await shot(page, "coach-history-shared-decision-1440");
    });

    await scenario("View revision opens the Revision Tracker; Prepare Focus prepares Focus Mode and starts nothing", async () => {
      await openEcho(page);
      await primary(page).getByTestId("continuity-why").click();
      const view = page.locator('[data-testid="echo-briefing"] [data-testid="continuity-action"]').filter({ hasText: /View revision|Open on the Roadmap|Open “/ }).first();
      const label = await view.innerText();
      await view.click();
      await ws(page).waitFor({ state: "detached" });
      await waitFor("the page", async () => /\/(revision|roadmap|goals)/.test(page.url()));
      check(true, label);
      await openEcho(page, "revision");
      // LUCID: the other suggestions are a press away; Focus may be on one of them.
      if (!(await primary(page).locator('[data-testid="continuity-action"][data-kind="focus"]').count()) && (await page.getByTestId("echo-more-suggestions-toggle").count())) await page.getByTestId("echo-more-suggestions-toggle").click();
      const focus = page.locator('[data-testid="echo-briefing"] [data-testid="continuity-action"][data-kind="focus"]').first();
      if (await focus.count()) {
        await focus.click();
        await ws(page).waitFor({ state: "detached" });
        const dialog = page.getByRole("dialog", { name: "Focus Mode" });
        await dialog.waitFor({ timeout: 15_000 });
        check(!(await page.getByTestId("focus-phase-message").count()), "no session started by itself");
        await shot(page, "focus-prepared-from-echo-1440");
        await page.keyboard.press("Escape");
        await dialog.waitFor({ state: "detached", timeout: 10_000 }).catch(() => {});
      }
    });

    await scenario("the Learning Map: a row per subject, the arrow keys between subjects, a topic's evidence, and back", async () => {
      await openEcho(page);
      await openMap(page);
      const map = page.getByTestId("learning-map");
      check((await ws(page).getAttribute("data-stage")) === "learning", "shown in the workspace");
      const rows = map.getByTestId("learning-subject");
      const n = await rows.count();
      check(n >= 5, `a row per subject (${n})`);
      const firstRow = await rows.first().innerText();
      check(/\d+ of \d+ completed/.test(firstRow) && /Coverage: /.test(firstRow) && /(due for revision|No revision due)/.test(firstRow), `the row's figures: ${firstRow.slice(0, 200)}`);
      check((await rows.first().getByTestId("learning-action").count()) >= 1, "its next action");
      check(!/\b0%/.test(await map.innerText()), "no empty 0% figures");
      await shot(page, "learning-map-1440");
      // Keyboard: focus the first subject, move down, open it.
      const toggles = map.locator("[data-subject-toggle]");
      await toggles.first().focus();
      await page.keyboard.press("ArrowDown");
      check(await toggles.nth(1).evaluate((el) => el === document.activeElement), "ArrowDown moves to the next subject");
      await page.keyboard.press("End");
      check(await toggles.nth(n - 1).evaluate((el) => el === document.activeElement), "End moves to the last");
      await page.keyboard.press("Home");
      await page.keyboard.press("Enter");
      check((await toggles.first().getAttribute("aria-expanded")) === "true", "Enter opens it");
      const topic = rows.first().getByTestId("learning-topic").first();
      await topic.waitFor();
      check(["notStarted", "inProgress", "completed", "revisionDue"].includes((await topic.getAttribute("data-state")) ?? ""), "a state per topic");
      await topic.locator("button").first().click();
      await topic.getByTestId("continuity-evidence").waitFor();
      check(/Subject Progress/.test(await topic.innerText()), "its Subject Progress status, as evidence");
      await shot(page, "learning-map-subject-open-1440");
      await page.setViewportSize({ width: 390, height: 844 });
      await noSideways(page, "the map at 390");
      await shot(page, "learning-map-390");
      await page.setViewportSize({ width: 1440, height: 900 });
      // Back returns to "See my progress", where the map was opened; then Echo's home.
      await page.getByTestId("learning-map-back").click();
      await page.getByTestId("echo-progress").waitFor();
      await backHome(page);
    });

    await scenario("the revision questions, typed: answered from the records, and the map opened on Geography", async () => {
      const expect = [
        ["What should I revise today?", "revisionDue"],
        ["Which topics are overdue?", "revisionDue"],
        ["Where did I leave Polity?", "leftOff"],
        ["How much Modern History have I completed?", "subject"],
        ["What have I actually completed?", "completed"],
        ["What is pending?", "pending"],
        ["Why is this relevant?", "why"],
        ["Show my Geography preparation", "subject"],
      ];
      for (const [q, kind] of expect) {
        const a = await ask(page, q);
        check(a.kind === kind && a.headline.length > 8, `${q} → ${a.kind}: ${a.headline}`);
        if (q.startsWith("What have I")) await shot(page, "echo-answer-completed-1440");
        if (q.startsWith("Where did")) await shot(page, "echo-answer-left-off-1440");
      }
      await shot(page, "echo-answer-geography-1440");
      await page.getByTestId("echo-answer-action").filter({ hasText: /Learning Map/ }).first().click();
      const geo = page.locator('[data-testid="learning-subject"][data-open="true"]');
      await geo.waitFor();
      check(/Geography/.test(await geo.innerText()), "opened on Geography");
      await shot(page, "learning-map-geography-1440");
      await page.getByTestId("learning-map-back").click();
      await page.getByTestId("echo-transcript-text").fill("");
    });

    await scenario("widths from 320 to 1920: the briefing and the map, nothing sideways or cut off", async () => {
      for (const w of WIDTHS) {
        await page.setViewportSize({ width: w, height: heightOf(w) });
        await sleep(250);
        await noSideways(page, `the briefing at ${w}`);
        if ([320, 390, 768, 1920].includes(w)) await shot(page, `echo-briefing-${w}`);
      }
      await openMap(page);
      for (const w of WIDTHS) {
        await page.setViewportSize({ width: w, height: heightOf(w) });
        await sleep(250);
        await noSideways(page, `the map at ${w}`);
      }
      await backHome(page);
      await page.setViewportSize({ width: 1440, height: 900 });
    });

    await scenario("every theme paints the briefing and the map: Lavender, Light, Dark and Crimson Liquid Glass", async () => {
      await closeEcho(page);
      for (const theme of THEMES) {
        await pickTheme(page, theme);
        await openEcho(page);
        const slug = theme.toLowerCase().replace(/ /g, "-");
        await shot(page, `echo-briefing-${slug}-1440`);
        await page.setViewportSize({ width: 390, height: 844 });
        await noSideways(page, `${theme} at 390`);
        await shot(page, `echo-briefing-${slug}-390`);
        await openMap(page);
        await noSideways(page, `${theme}, the map at 390`);
        await shot(page, `learning-map-${slug}-390`);
        await backHome(page);
        await page.setViewportSize({ width: 1440, height: 900 });
        await closeEcho(page);
      }
      await pickTheme(page, "Lavender");
    });
    await ctx.close();

    await scenario("a phone: the composer stays in reach at 320 px with the briefing", async () => {
      const { ctx: c3, page: p3 } = await newPage(browser, { viewport: { width: 320, height: 640 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
      await enterDemo(p3);
      // Subject Progress keeps its Echo button for wider screens; Goals has one on a phone too.
      await openEcho(p3, "goals");
      const read = await p3.getByTestId("echo-read").boundingBox();
      check(read && read.y + read.height <= 640, `the Review button at ${JSON.stringify(read)}`);
      await noSideways(p3, "phone 320");
      await shot(p3, "echo-briefing-phone-320");
      await c3.close();
    });

    await scenario("reduced motion: nothing in the briefing or the Learning Map animates", async () => {
      const { ctx: c2, page: p2 } = await newPage(browser, { reducedMotion: "reduce" });
      await enterDemo(p2);
      await openEcho(p2);
      const running = (sel) => p2.evaluate((s) => document.getAnimations().filter((a) => a.playState === "running" && a.effect?.target instanceof Element && a.effect.target.closest(s)).length, sel);
      check((await running("[data-testid='echo-briefing']")) === 0, "the briefing");
      await openMap(p2);
      await p2.locator("[data-subject-toggle]").first().click();
      check((await running("[data-testid='learning-map']")) === 0, "the map");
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
