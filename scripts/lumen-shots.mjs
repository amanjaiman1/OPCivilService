// Visual verification for Project Lumen (the "Show me how" lessons). Boots a
// browser in the public demo (no account, nothing written anywhere), opens
// lessons the way a student would, plays and practises them, checks that each
// view fits the screen, and captures frames into docs/lumen/evidence.
//
// Run against a production server on $BASE (default http://localhost:3100),
// built without Supabase keys so the first-use block gets a local account:
//   npm run build && npx next start -p 3100 &
//   node scripts/lumen-shots.mjs            # every block
//   ONLY=goals,echo node scripts/lumen-shots.mjs
//   ONLY=all LESSONS=home,coach node scripts/lumen-shots.mjs   # with every frame
//
// Blocks: button, goals, goals-phone, echo, echo-phone, focus, focus-show,
// capture, capture-phone, roadmap, diary, all, help, reduced, centre, guide,
// first-use, guide-goals. A long run in a small container can lose its
// browser after several minutes; split it with ONLY and LESSONS if so.
//
// It prints PASS/FAIL lines for what it checks and exits non-zero on a FAIL.
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";

const BASE = process.env.BASE || "http://localhost:3100";
const OUT = process.env.OUT || "docs/lumen/evidence";
mkdirSync(OUT, { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
/** A practice's completion draws the student's own work in over about three seconds. */
const ARRIVE_MS = 3400;

/** [data-surface, data-theme-mode] for each theme, as src/lib/theme.ts paints them. */
const THEMES = {
  lavender: ["lavender", "lavender"],
  light: ["white", "light"],
  dark: ["black", "dark"],
  crimson: ["crimson", "crimson-liquid-glass"],
};

const results = [];
function check(ok, what) {
  results.push({ ok: Boolean(ok), what });
  console.log(ok ? "PASS" : "FAIL", what);
}

/**
 * A browser context. By default the public demo, with lessons never offered by
 * themselves; `demo: false` is this browser's own local account instead (a
 * build without Supabase keeps everything on the device), where first use is real.
 */
async function newPage(browser, { width, height, reduce = false, scale = 1, demo = true }) {
  const context = await browser.newContext({
    viewport: { width, height },
    // 1x, like the rest of docs/**/evidence: legible, and a fraction of the size.
    deviceScaleFactor: scale,
    reducedMotion: reduce ? "reduce" : "no-preference",
  });
  await context.addInitScript((demo) => {
    try {
      if (demo) {
        sessionStorage.setItem("doordie-demo", "1");
        localStorage.setItem("doordie:walkthrough:auto", "off");
      }
    } catch {}
    document.addEventListener("DOMContentLoaded", () => {
      const style = document.createElement("style");
      style.textContent = "nextjs-portal { display: none !important; }";
      document.head.appendChild(style);
    });
  }, demo);
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(`console: ${m.text()}`);
  });
  return { context, page, errors, size: `${width}x${height}` };
}

async function clearOverlays(page) {
  // The demo's own guide card sits over the bottom of a phone screen: it isn't part of the lessons.
  const hide = page.getByRole("complementary", { name: "Demo guide" }).getByRole("button", { name: "Hide the guide" });
  if (await hide.isVisible().catch(() => false)) {
    await hide.click().catch(() => {});
    await sleep(300);
  }
  // Close any Modal standing over the page (the demo's own intro, a sleep prompt…).
  for (let i = 0; i < 5; i++) {
    const skip = page
      .locator(".fixed.inset-0.z-50")
      .getByRole("button", { name: /Skip for today|Got it|Maybe later|No thanks|^Close$|Hide the guide|Not now/ })
      .first();
    if (await skip.isVisible().catch(() => false)) {
      await skip.click().catch(() => {});
      await sleep(350);
      continue;
    }
    if (await page.locator(".fixed.inset-0.z-50").first().isVisible().catch(() => false)) {
      await page.keyboard.press("Escape").catch(() => {});
      await sleep(350);
      continue;
    }
    break;
  }
}

async function go(page, path) {
  await page.goto(`${BASE}${path}`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector(".app-root", { timeout: 60000 });
  await sleep(1400);
  await clearOverlays(page);
}

/** The demo pins its own theme on every load, so a theme is set after the last navigation. */
async function theme(page, name) {
  const [surface, mode] = THEMES[name];
  await page.evaluate(
    ({ surface, mode }) => {
      document.documentElement.setAttribute("data-surface", surface);
      document.documentElement.setAttribute("data-theme-mode", mode);
    },
    { surface, mode },
  );
  await sleep(350);
}

async function shoot(page, name) {
  await page.screenshot({ path: `${OUT}/${name}.png` });
  console.log("shot", name);
}

/**
 * Does the lesson fit the screen? The panel inside the viewport, nothing
 * wider than its column, and the action that matters now on screen and
 * not covered.
 */
async function fits(page, label) {
  const r = await page.evaluate(() => {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    // A lesson, an introduction beside the page, or the guide's note on the real page.
    const root = document.querySelector(".lumen-root") ?? document.querySelector('[data-lumen="guide"]');
    if (!root) return { missing: true };
    const panel = root.matches(".lumen-panel") ? root : (root.querySelector(".lumen-panel") ?? root);
    const p = panel.getBoundingClientRect();
    const wide = [];
    for (const el of panel.querySelectorAll(".lumen-stage, .lumen-rail, header, aside")) {
      if (el.scrollWidth > el.clientWidth + 1) wide.push(`${el.className.split(" ")[0] || el.tagName} ${el.scrollWidth}>${el.clientWidth}`);
    }
    const actions = [];
    const sel = [
      "lumen-continue",
      "lumen-cta",
      "lumen-next",
      "lumen-show",
      "lumen-try",
      "lumen-echo-review",
      "lumen-echo-confirm",
      "lumen-focus-start",
      "lumen-focus-primary",
      "lumen-focus-add",
      "lumen-guide-next",
    ];
    for (const id of sel) {
      for (const el of document.querySelectorAll(`[data-testid="${id}"]`)) {
        const b = el.getBoundingClientRect();
        if (!b.width) continue;
        const x = Math.min(vw - 1, Math.max(0, b.left + b.width / 2));
        const y = Math.min(vh - 1, Math.max(0, b.top + b.height / 2));
        const hit = document.elementFromPoint(x, y);
        actions.push({ id, inView: b.top >= -1 && b.bottom <= vh + 1 && b.left >= -1 && b.right <= vw + 1, reachable: Boolean(hit && (hit === el || el.contains(hit))), h: Math.round(b.height) });
      }
    }
    return {
      vw,
      vh,
      panel: { l: Math.round(p.left), t: Math.round(p.top), r: Math.round(p.right), b: Math.round(p.bottom) },
      inside: p.left >= -1 && p.top >= -1 && p.right <= vw + 1 && p.bottom <= vh + 1,
      pageWide: document.documentElement.scrollWidth > vw + 1,
      wide,
      actions,
    };
  });
  if (r.missing) return check(false, `${label}: no lesson on screen`);
  const bad = r.actions.filter((a) => !a.inView || !a.reachable);
  check(r.inside && !r.pageWide && r.wide.length === 0 && bad.length === 0, `${label}: fits ${r.vw}x${r.vh}${r.inside ? "" : ` (panel ${JSON.stringify(r.panel)})`}${r.wide.length ? ` (too wide: ${r.wide.join(", ")})` : ""}${bad.length ? ` (action off screen or covered: ${JSON.stringify(bad)})` : ""}`);
  return r;
}

/** Opens the page's own Show me how, beside its title. */
async function openPageLesson(page) {
  const btn = page.locator("[data-walkthrough-button]").first();
  await btn.waitFor({ state: "visible", timeout: 20000 });
  await btn.click();
  await page.getByTestId("lumen-intro").waitFor({ timeout: 20000 });
  await sleep(700);
}

/** The lesson's state, read from what's on screen. */
function lessonState(page) {
  return page.evaluate(() => {
    const root = document.querySelector('.lumen-root[data-lumen=""]');
    if (!root) return null;
    const bar = root.querySelector('[role="progressbar"]');
    const cont = root.querySelector('[data-testid="lumen-continue"]');
    return {
      step: Number(bar?.getAttribute("aria-valuenow") ?? 0),
      of: Number(bar?.getAttribute("aria-valuemax") ?? 0),
      phase: cont?.getAttribute("data-phase") ?? null,
      finale: Boolean(root.querySelector('[data-testid="lumen-cta"]')),
      title: root.querySelector("aside h2")?.textContent ?? "",
    };
  });
}

/**
 * Plays Show me as a student who reads and presses Continue whenever it's
 * asked for. Each step is shot once its actions have played (the form filled
 * in, the picture drawn). Returns how long it took and what it showed.
 */
async function playShow(page, prefix, { label = prefix, maxMs = 300000, shots = true } = {}) {
  const shot = new Set();
  const titles = [];
  const started = Date.now();
  let presses = 0;
  let waits = 0;
  while (Date.now() - started < maxMs) {
    const s = await lessonState(page);
    if (!s) throw new Error(`${label}: the lesson closed by itself`);
    if (s.finale) {
      const took = (Date.now() - started) / 1000;
      // The picture arrives, then any signature line under it (completion.tsx).
      await sleep(1800);
      if (!titles.includes(s.title)) titles.push(s.title);
      if (shots) await shoot(page, `${prefix}-${String(s.step).padStart(2, "0")}-end`);
      await fits(page, `${label} end`);
      return { took, steps: s.of, presses, waits, titles };
    }
    if ((s.phase === "reading" || s.phase === "waiting") && !shot.has(s.step)) {
      await sleep(s.phase === "waiting" ? 500 : 150);
      shot.add(s.step);
      if (!titles.includes(s.title)) titles.push(s.title);
      if (shots) await shoot(page, `${prefix}-${String(s.step).padStart(2, "0")}`);
      if (shots) await fits(page, `${label} step ${s.step}`);
    }
    if (s.phase === "waiting") {
      waits += 1;
      await page.getByTestId("lumen-continue").click();
      presses += 1;
      await sleep(250);
      continue;
    }
    await sleep(100);
  }
  throw new Error(`${label}: didn't reach its end in ${maxMs / 1000}s`);
}

/** Works through a generic Let me try: takes each step's example (or presses the lit control) and moves on. */
async function practise(page, prefix, { label = prefix, shots = true } = {}) {
  await page.getByTestId("lumen-practice-notice").waitFor({ timeout: 15000 });
  await sleep(600); // the panel settles in
  const notice = (await page.getByTestId("lumen-practice-notice").innerText()).trim();
  check(notice === "Practice mode — Nothing is saved to your account.", `${label}: practice notice reads "${notice}"`);
  for (let i = 0; i < 24; i++) {
    if (await page.getByText("Practice complete").isVisible().catch(() => false)) break;
    const stepText = await page.locator(".lumen-rail p").filter({ hasText: /^Step \d+ of \d+/ }).first().innerText().catch(() => `step ${i}`);
    const example = page.locator(".lumen-rail button", { hasText: "Use an example" }).first();
    if (await example.isVisible().catch(() => false)) {
      await example.click();
      await sleep(250);
    }
    if (shots && i < 8) await shoot(page, `${prefix}-${String(i + 1).padStart(2, "0")}`);
    if (shots && i < 8) await fits(page, `${label} ${stepText}`);
    if (process.env.VERBOSE) {
      const title = await page.locator(".lumen-rail h2").first().innerText().catch(() => "?");
      const problem = await page.locator('.lumen-root [role="alert"], .lumen-rail .border-warning\\/30').first().innerText().catch(() => "");
      console.log(`  ${label} ${stepText}: ${title}${problem ? ` — problem: ${problem}` : ""}`);
    }
    const next = page.getByTestId("lumen-next");
    if (await next.isVisible().catch(() => false)) {
      await next.click();
      await sleep(300);
      // A choice with no example (Recalled or Forgot, a switch, a topic): the student picks the first.
      const asked = await page.locator('.lumen-root [role="alert"], .lumen-rail .border-warning\\/30').first().isVisible().catch(() => false);
      if (asked) {
        const pickable = ':is(button, [role="switch"], [role="radio"], [role="checkbox"]):not([aria-checked="true"]):not([aria-pressed="true"])';
        const choice = page.locator(`.lumen-stage .lumen-live${pickable}, .lumen-stage .lumen-live ${pickable}`).first();
        if (await choice.isVisible().catch(() => false)) {
          await choice.click();
          await sleep(300);
          if (await next.isVisible().catch(() => false)) await next.click();
        }
      }
    } else {
      const press = page.locator(".lumen-stage button.lumen-spot, .lumen-stage .lumen-spot button, .lumen-stage .lumen-live button").first();
      await press.click({ timeout: 5000 });
    }
    await sleep(450);
  }
  await page.getByText("Practice complete").waitFor({ timeout: 10000 });
  await sleep(ARRIVE_MS);
  if (shots) await shoot(page, `${prefix}-done`);
  await fits(page, `${label} done`);
}

async function closeLesson(page, label) {
  await page.getByRole("button", { name: "Close lesson" }).first().click();
  await page.locator(".lumen-root").first().waitFor({ state: "detached", timeout: 8000 }).catch(() => {});
  check((await page.locator(".lumen-root").count()) === 0, `${label}: closes when asked`);
}

/** Opens a lesson from the Learning Centre in Settings. */
async function fromCentre(page, title, how) {
  await go(page, "/settings#walkthroughs");
  const centre = page.getByTestId("learning-centre");
  await centre.waitFor({ timeout: 20000 });
  const name = how === "show" ? new RegExp(`^(Show me|Continue): ${title}$`) : how === "try" ? new RegExp(`^Let me try: ${title}$`) : new RegExp(`^Guide me on the ${title} page$`);
  const btn = centre.getByRole("button", { name }).first();
  // In the middle of the screen, clear of the bottom navigation on a phone.
  await btn.evaluate((el) => el.scrollIntoView({ block: "center" }));
  await sleep(300);
  await btn.click();
  await sleep(900);
}

function noErrors(errors, label) {
  // React's dev warnings don't reach a production build; anything here is real.
  const real = errors.filter((e) => !/favicon|Failed to load resource: the server responded with a status of 404/.test(e));
  check(real.length === 0, `${label}: no errors in the console${real.length ? `: ${real.slice(0, 3).join(" | ")}` : ""}`);
}

// ONLY=goals,capture runs just those blocks.
const safe = async (name, fn) => {
  if (process.env.ONLY && !process.env.ONLY.split(",").includes(name)) return;
  console.log(`\n── ${name}`);
  try {
    await fn();
  } catch (e) {
    check(false, `${name}: ${e.message.split("\n")[0]}`);
    if (process.env.VERBOSE) console.log(e.message.split("\n").slice(0, 14).join("\n"));
  }
};

const run = async () => {
  // Small containers give Chromium little shared memory; long runs are steadier without it.
  const browser = await chromium.launch({ args: ["--disable-dev-shm-usage"] });
  const timings = [];
  try {
    // The Show me how button, beside the page title, and the introduction it opens.
    await safe("button", async () => {
      for (const [w, h, t] of [[1440, 900, "lavender"], [390, 844, "lavender"], [1440, 900, "crimson"]]) {
        const { context, page, errors } = await newPage(browser, { width: w, height: h });
        await go(page, "/goals");
        await theme(page, t);
        const btn = page.getByRole("button", { name: /^Show me how this page works/ }).first();
        await btn.waitFor({ timeout: 20000 });
        check(await btn.isVisible(), `goals ${w}x${h}: "Show me how" is beside the title`);
        const box = await btn.boundingBox();
        await page.screenshot({ path: `${OUT}/button-${t}-${w}.png`, clip: { x: 0, y: 0, width: w, height: Math.min(h, Math.round((box?.y ?? 0) + (box?.height ?? 0) + 120)) } });
        console.log("shot", `button-${t}-${w}`);
        await btn.click();
        const dlg = page.getByRole("dialog", { name: "Short Term Goals lesson" });
        await dlg.waitFor({ timeout: 15000 });
        await sleep(900);
        for (const n of ["Show me", "Let me try", "Maybe later"]) check(await dlg.getByRole("button", { name: n, exact: true }).isVisible(), `intro ${w}x${h}: offers "${n}"`);
        check(await dlg.getByText("On example records. Nothing is saved.").isVisible(), `intro ${w}x${h}: says nothing is saved`);
        await shoot(page, `intro-goals-${t}-${w}`);
        await fits(page, `intro ${t} ${w}x${h}`);
        await dlg.getByRole("button", { name: "Maybe later" }).click();
        await sleep(600);
        check((await page.locator(".lumen-root").count()) === 0, `intro ${w}x${h}: Maybe later closes it`);
        const focused = await page.evaluate(() => document.activeElement?.hasAttribute("data-walkthrough-button") ?? false);
        check(focused, `intro ${w}x${h}: focus goes back to Show me how`);
        noErrors(errors, `button ${t} ${w}x${h}`);
        await context.close();
      }
    });

    // Goals: Show me end to end on a desktop, Lavender; nothing closes by itself.
    await safe("goals", async () => {
      const { context, page, errors } = await newPage(browser, { width: 1440, height: 900 });
      await go(page, "/goals");
      await openPageLesson(page);
      await page.getByTestId("lumen-show").click();
      const r = await playShow(page, "goals-show-desktop", { label: "goals show" });
      timings.push({ lesson: "goals", ...r });
      await sleep(10000);
      check((await lessonState(page))?.finale === true, "goals show: still open 10s after its end (no countdown)");
      const cta = (await page.getByTestId("lumen-cta").innerText()).trim();
      check(cta.startsWith("Create my goal"), `goals show: ends on "${cta}"`);
      check(await page.getByRole("button", { name: "Guide me on the real page" }).isVisible(), "goals show: offers Guide me on the real page at the end");
      // Straight into practice from the end.
      await page.getByRole("button", { name: "Let me try" }).first().click();
      await practise(page, "goals-try-desktop", { label: "goals try" });
      await closeLesson(page, "goals try");
      noErrors(errors, "goals desktop");
      await context.close();
    });

    // Goals practice on a phone, Dark.
    await safe("goals-phone", async () => {
      const { context, page, errors } = await newPage(browser, { width: 390, height: 844 });
      await go(page, "/goals");
      await theme(page, "dark");
      await openPageLesson(page);
      await page.getByTestId("lumen-try").click();
      // Changing view keeps the scrim: the page behind never flashes through.
      const scrim = await page.evaluate(() => {
        const el = document.querySelector(".lumen-scrim");
        return el ? Number(getComputedStyle(el).opacity) : -1;
      });
      check(scrim > 0.95, `goals try phone: the scrim stays when the introduction becomes the practice (opacity ${scrim})`);
      await practise(page, "goals-try-phone-dark", { label: "goals try phone" });
      // Start over throws the example away.
      await page.getByRole("button", { name: "Start over" }).first().click();
      await sleep(500);
      check(await page.getByText(/^Step 1 of \d+/).first().isVisible(), "goals try phone: Start over returns to step 1");
      await closeLesson(page, "goals try phone");
      noErrors(errors, "goals phone");
      await context.close();
    });

    // Echo: Show me, then the practice with both example sentences. Desktop, Dark.
    await safe("echo", async () => {
      const { context, page, errors } = await newPage(browser, { width: 1440, height: 900 });
      await fromCentre(page, "Echo", "show");
      await theme(page, "dark");
      await page.getByRole("dialog", { name: "Echo lesson" }).waitFor({ timeout: 15000 });
      const r = await playShow(page, "echo-show-dark", { label: "echo show" });
      timings.push({ lesson: "echo", ...r });
      check(await page.getByTestId("lumen-stage").getByText("Tell. Review. Done.", { exact: true }).isVisible(), `echo show: ends on "Tell. Review. Done."`);
      check(r.titles[0]?.includes("You already did the work."), `echo show: opens on "${r.titles[0]}"`);
      check(r.titles.some((t) => t.includes("Echo needs one more detail")), "echo show: has 'Echo needs one more detail.'");
      const cta = (await page.getByTestId("lumen-cta").innerText()).trim();
      check(cta.startsWith("Try Echo myself"), `echo show: primary action is "${cta}"`);
      await page.getByRole("button", { name: "Let me try" }).first().click();
      await page.getByTestId("lumen-practice-notice").waitFor();
      await shoot(page, "echo-try-01-tell");
      await fits(page, "echo try tell");
      // Nothing is read until it's reviewed; a sentence the practice doesn't know is explained.
      await page.getByTestId("lumen-echo-review").click();
      check(await page.getByText("Tell Echo what you did, or tap one of the examples.").isVisible(), "echo try: an empty review asks for words");
      await page.locator(".lumen-stage button", { hasText: "I studied Polity for two hours and revised Parliament." }).first().click();
      await page.getByTestId("lumen-echo-review").click();
      await sleep(500);
      check(await page.getByText("Add to what's there, or make it the total?").isVisible(), "echo try: asks Echo's real question");
      await shoot(page, "echo-try-02-question");
      await fits(page, "echo try question");
      await page.getByRole("button", { name: /^Add 2 h to the 1 h 30 min already recorded/ }).click();
      await sleep(500);
      check(await page.getByText("Before: 1 h 30 min").isVisible() && (await page.getByText("After: 3 h 30 min").isVisible()), "echo try: shows before 1 h 30 min, after 3 h 30 min");
      await shoot(page, "echo-try-03-changes");
      await fits(page, "echo try changes");
      await page.getByTestId("lumen-echo-confirm").click();
      await page.getByText("Practice complete").waitFor();
      await sleep(ARRIVE_MS);
      check(await page.getByRole("heading", { name: "Tell. Review. Done." }).isVisible(), "echo try: completes on 'Tell. Review. Done.'");
      await shoot(page, "echo-try-04-done");
      await fits(page, "echo try done");
      // The second sentence: health readings ask first.
      await page.getByRole("button", { name: "Start over" }).first().click();
      await page.locator(".lumen-stage button", { hasText: /water/i }).first().click();
      await page.getByTestId("lumen-echo-review").click();
      await sleep(500);
      check(await page.getByText("Private readings, asked first").isVisible(), "echo try: water asks for health permission first");
      await shoot(page, "echo-try-05-permission");
      await fits(page, "echo try permission");
      await closeLesson(page, "echo try");
      noErrors(errors, "echo");
      await context.close();
    });

    // Echo practice on a small phone, Lavender.
    await safe("echo-phone", async () => {
      const { context, page, errors } = await newPage(browser, { width: 320, height: 568 });
      await fromCentre(page, "Echo", "try");
      await page.getByTestId("lumen-practice-notice").waitFor({ timeout: 15000 });
      await shoot(page, "echo-try-phone320-01");
      await fits(page, "echo try 320 tell");
      await page.locator(".lumen-stage button", { hasText: "I studied Polity for two hours and revised Parliament." }).first().click();
      await page.getByTestId("lumen-echo-review").click();
      await sleep(500);
      await page.getByRole("button", { name: /^Make it 2 h in total/ }).click();
      await sleep(500);
      await shoot(page, "echo-try-phone320-02");
      await fits(page, "echo try 320 changes");
      noErrors(errors, "echo phone");
      await context.close();
    });

    // Focus Mode: the practice on its own engine, on a phone, Crimson.
    await safe("focus", async () => {
      const { context, page, errors } = await newPage(browser, { width: 390, height: 844 });
      await fromCentre(page, "Focus Mode", "try");
      await theme(page, "crimson");
      await page.getByTestId("lumen-practice-notice").waitFor({ timeout: 15000 });
      await sleep(600);
      await shoot(page, "focus-try-01-choose");
      await fits(page, "focus try choose");
      await page.locator(".lumen-stage select").first().selectOption("demo-polity");
      await page.getByTestId("lumen-focus-start").click();
      await sleep(3200);
      await shoot(page, "focus-try-02-running");
      await fits(page, "focus try running");
      const before = await page.getByRole("timer").getAttribute("aria-label");
      await page.getByTestId("lumen-focus-primary").click(); // Pause
      await sleep(1500);
      const p1 = await page.getByRole("timer").getAttribute("aria-label");
      await sleep(1500);
      const p2 = await page.getByRole("timer").getAttribute("aria-label");
      check(p1 === p2 && p1.startsWith("Paused"), `focus try: paused time doesn't count (${before} → ${p1} → ${p2})`);
      await shoot(page, "focus-try-03-paused");
      await page.getByTestId("lumen-focus-primary").click(); // Resume
      await sleep(2500);
      await page.getByRole("button", { name: "Finish", exact: true }).click();
      await sleep(600);
      await shoot(page, "focus-try-04-summary");
      await fits(page, "focus try summary");
      const add = (await page.getByTestId("lumen-focus-add").innerText()).trim();
      await page.getByTestId("lumen-focus-add").click();
      await page.getByText("Practice complete").waitFor();
      await sleep(ARRIVE_MS);
      await shoot(page, "focus-try-05-done");
      await fits(page, "focus try done");
      check(/^Add \d+ min to Journal$/.test(add), `focus try: offers "${add}"`);
      noErrors(errors, "focus");
      await context.close();
    });

    // Focus Mode: Show me on a desktop, Light.
    await safe("focus-show", async () => {
      const { context, page, errors } = await newPage(browser, { width: 1440, height: 900 });
      await fromCentre(page, "Focus Mode", "show");
      await theme(page, "light");
      const r = await playShow(page, "focus-show-light", { label: "focus show" });
      timings.push({ lesson: "focus", ...r });
      check(await page.getByTestId("lumen-stage").getByText("Choose. Focus. Accomplish.", { exact: true }).isVisible(), `focus show: ends on "Choose. Focus. Accomplish."`);
      check(r.titles[0]?.includes("Make time for what matters."), `focus show: opens on "${r.titles[0]}"`);
      const cta = (await page.getByTestId("lumen-cta").innerText()).trim();
      check(cta.startsWith("Start focusing"), `focus show: primary action is "${cta}"`);
      const text = await page.locator(".lumen-root").innerText();
      check(!/block(s|ing)? (distraction|notification|app|site)/i.test(text), "focus show: claims no distraction blocking");
      noErrors(errors, "focus show");
      await context.close();
    });

    // Daily Capture (the "Your day" workspace): its own Show me how, then Show me, on a desktop, Light.
    await safe("capture", async () => {
      const { context, page, errors } = await newPage(browser, { width: 1440, height: 900 });
      await go(page, "/dashboard");
      // The deep link opens the workspace; nothing is cleared after it, since it is the dialog wanted.
      await page.goto(`${BASE}/journal?new=1`, { waitUntil: "domcontentloaded" });
      await page.waitForSelector(".app-root", { timeout: 60000 });
      const dlg = page.getByRole("dialog", { name: "Your day" });
      await dlg.waitFor({ timeout: 20000 });
      await theme(page, "light");
      await sleep(1200);
      await shoot(page, "capture-real-light");
      const learn = dlg.getByRole("button", { name: /^Show me how Daily Capture works/ });
      check(await learn.isVisible(), "capture: Show me how is in the Daily Capture header");
      await learn.click();
      const intro = page.getByRole("dialog", { name: "Daily Capture lesson" });
      await intro.waitFor({ timeout: 15000 });
      await sleep(800);
      check(await intro.getByText("Let's record what you accomplished today.").isVisible(), "capture intro: headline");
      await shoot(page, "capture-intro-light");
      await intro.getByTestId("lumen-show").click();
      const r = await playShow(page, "capture-show-light", { label: "capture show" });
      timings.push({ lesson: "daily-capture", ...r });
      await closeLesson(page, "capture show");
      check(await dlg.isVisible(), "capture: the real Daily Capture is still open, untouched, after the lesson");
      noErrors(errors, "capture");
      await context.close();
    });

    // Daily Capture practice on a phone, Lavender.
    await safe("capture-phone", async () => {
      const { context, page, errors } = await newPage(browser, { width: 390, height: 844 });
      await fromCentre(page, "Daily Capture", "try");
      await practise(page, "capture-try-phone", { label: "capture try phone" });
      noErrors(errors, "capture phone");
      await context.close();
    });

    // Roadmap: Show me with its direction picture, desktop and phone landscape.
    await safe("roadmap", async () => {
      for (const [w, h, t] of [[1440, 900, "lavender"], [844, 390, "dark"]]) {
        const { context, page, errors } = await newPage(browser, { width: w, height: h });
        await go(page, "/roadmap");
        await theme(page, t);
        await openPageLesson(page);
        await page.getByTestId("lumen-show").click();
        const r = await playShow(page, `roadmap-show-${t}-${w}`, { label: `roadmap show ${w}x${h}` });
        if (w === 1440) timings.push({ lesson: "roadmap", ...r });
        noErrors(errors, `roadmap ${w}x${h}`);
        await context.close();
      }
    });

    // Personal Diary: Show me on a phone, Dark.
    await safe("diary", async () => {
      const { context, page, errors } = await newPage(browser, { width: 390, height: 844 });
      await go(page, "/diary");
      await theme(page, "dark");
      await openPageLesson(page);
      await page.getByTestId("lumen-show").click();
      const r = await playShow(page, "diary-show-dark-phone", { label: "diary show phone" });
      timings.push({ lesson: "diary", ...r });
      noErrors(errors, "diary");
      await context.close();
    });

    // Every other lesson: Show me played through (no frames), timed, and its end shot.
    await safe("all", async () => {
      const every = [
        ["/dashboard", "home"],
        ["/journal", "journal"],
        ["/habits", "habits"],
        ["/subjects", "subjects"],
        ["/revision", "revision"],
        ["/wellbeing", "life"],
        ["/wellbeing/sleep", "sleep"],
        ["/mocks", "mocks"],
        ["/current-affairs", "current-affairs"],
        ["/books", "library"],
        ["/mistakes", "mistakes"],
        ["/performance-review", "performance-review"],
        ["/coach", "coach"],
        ["/knowledge-graph", "knowledge-graph"],
      ];
      // LESSONS=home,coach plays just those.
      const rest = process.env.LESSONS ? every.filter(([, id]) => process.env.LESSONS.split(",").includes(id)) : every;
      const frames = Boolean(process.env.LESSONS);
      for (const [path, id] of rest) {
        // A fresh browser context per lesson, like a new visit.
        const { context, page, errors } = await newPage(browser, { width: 1280, height: 800 });
        try {
          await go(page, path);
          await openPageLesson(page);
          await page.getByTestId("lumen-show").click();
          const r = await playShow(page, `all-${id}`, { label: `${id} show`, shots: false });
          timings.push({ lesson: id, ...r });
          await shoot(page, `end-${id}`);
          await closeLesson(page, `${id} show`);
          await openPageLesson(page);
          await page.getByTestId("lumen-try").click();
          await practise(page, `try-${id}`, { label: `${id} try`, shots: frames });
          await shoot(page, `try-${id}-done`);
          await closeLesson(page, `${id} try`);
        } catch (e) {
          check(false, `${id}: ${e.message.split("\n")[0]}`);
        }
        noErrors(errors, `${id} lesson`);
        await context.close().catch(() => {});
      }
    });

    // Help & feedback and Review DoOrDie are opened from the Learning Centre (no page of their own).
    await safe("help", async () => {
      const { context, page, errors } = await newPage(browser, { width: 1280, height: 800 });
      for (const title of ["Help & feedback", "Review DoOrDie"]) {
        try {
          await go(page, "/settings#walkthroughs");
          const centre = page.getByTestId("learning-centre");
          await centre.waitFor({ timeout: 20000 });
          const btn = centre.getByRole("button", { name: new RegExp(`^(Show me|Continue|Watch again): ${title.replace(/[&]/g, "\\$&")}$`) }).first();
          if (!(await btn.count())) {
            console.log(`note: ${title} isn't listed for this account (as designed when the feature isn't available)`);
            continue;
          }
          await btn.evaluate((el) => el.scrollIntoView({ block: "center" }));
          await btn.click();
          await page.getByRole("dialog", { name: `${title} lesson` }).waitFor({ timeout: 15000 });
          const r = await playShow(page, `all-${title}`, { label: `${title} show`, shots: false });
          timings.push({ lesson: title, ...r });
          await shoot(page, `end-${title.toLowerCase().replace(/\W+/g, "-")}`);
        } catch (e) {
          check(false, `${title}: ${e.message.split("\n")[0]}`);
        }
      }
      noErrors(errors, "help lessons");
      await context.close();
    });

    // Reduced motion: nothing moves on by itself, every step waits.
    await safe("reduced", async () => {
      const { context, page, errors } = await newPage(browser, { width: 1280, height: 800, reduce: true });
      await go(page, "/wellbeing");
      await openPageLesson(page);
      await page.getByTestId("lumen-show").click();
      await sleep(1500);
      const a = await lessonState(page);
      await shoot(page, "reduced-life-1");
      await sleep(6000);
      const b = await lessonState(page);
      check(a && b && a.step === b.step && b.phase === "waiting", `reduced motion: step ${a?.step} waits (${b?.phase}) instead of moving on`);
      check(!(await page.getByRole("button", { name: "Pause" }).count()), "reduced motion: no play/pause, since nothing plays");
      await page.getByTestId("lumen-continue").click();
      await sleep(800);
      await shoot(page, "reduced-life-2");
      await fits(page, "reduced life step 2");
      noErrors(errors, "reduced");
      await context.close();
    });

    // The Learning Centre, desktop Lavender and phone Crimson.
    await safe("centre", async () => {
      for (const [w, h, t] of [[1440, 900, "lavender"], [390, 844, "crimson"]]) {
        const { context, page, errors } = await newPage(browser, { width: w, height: h });
        await go(page, "/settings#walkthroughs");
        await theme(page, t);
        const centre = page.getByTestId("learning-centre");
        await centre.waitFor({ timeout: 20000 });
        await centre.scrollIntoViewIfNeeded();
        const section = page.locator("#walkthroughs");
        await section.scrollIntoViewIfNeeded();
        await sleep(600);
        check(await section.getByRole("heading", { name: "Learning Centre" }).first().isVisible(), `centre ${w}: titled Learning Centre`);
        check(await section.getByText("Discover DoOrDie at your own pace.").isVisible(), `centre ${w}: subtitle`);
        const groups = await centre.locator("h3").allInnerTexts();
        console.log("groups", JSON.stringify(groups));
        const lessons = await centre.locator("article").count();
        console.log("lessons listed", lessons);
        const wide = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
        check(!wide, `centre ${w}: nothing wider than the screen`);
        await page.evaluate(() => document.querySelector("#walkthroughs")?.scrollIntoView({ block: "start" }));
        await sleep(500);
        await shoot(page, `centre-${t}-${w}`);
        await page.mouse.wheel(0, h * 0.8);
        await sleep(500);
        await shoot(page, `centre-${t}-${w}-more`);
        // Search narrows the list.
        await centre.getByPlaceholder("Find a lesson").fill("sleep");
        await sleep(300);
        const found = await centre.locator("article").count();
        check(found >= 1 && found < lessons, `centre ${w}: search for "sleep" shows ${found} of ${lessons}`);
        noErrors(errors, `centre ${w}`);
        await context.close();
      }
    });

    // Guide me: from the Learning Centre to the real page, a ring and a note; nothing pressed for the student.
    await safe("guide", async () => {
      for (const [w, h, t, title, path] of [[1440, 900, "lavender", "Revision", "/revision"], [390, 844, "dark", "My Habits", "/habits"]]) {
        const { context, page, errors } = await newPage(browser, { width: w, height: h });
        await fromCentre(page, title, "guide");
        await page.waitForURL(`**${path}`, { timeout: 20000 });
        const coach = page.locator('[data-lumen="guide"]');
        await coach.waitFor({ timeout: 20000 });
        await theme(page, t);
        await sleep(900);
        check(await coach.getByText("This guide only points. It doesn't change anything.").isVisible(), `guide ${title}: says it changes nothing`);
        check((await page.locator(".lumen-coach-ring").count()) === 1, `guide ${title}: a ring marks the control`);
        const inert = await page.evaluate(() => Array.from(document.body.children).some((el) => el.hasAttribute("inert")));
        check(!inert, `guide ${title}: the page stays usable (nothing inert)`);
        await shoot(page, `guide-${t}-${w}-1`);
        await fits(page, `guide ${title} ${w}x${h}`);
        let n = 1;
        while (n < 8 && (await page.getByTestId("lumen-guide-next").innerText()).trim() !== "Done") {
          await page.getByTestId("lumen-guide-next").click();
          await sleep(900);
          n += 1;
          await shoot(page, `guide-${t}-${w}-${n}`);
        }
        await page.getByTestId("lumen-guide-next").click();
        await sleep(600);
        check((await coach.count()) === 0, `guide ${title}: Done ends it`);
        noErrors(errors, `guide ${title}`);
        await context.close();
      }
    });

    // First use, for real: a new local account (no demo), finishing setup, then meeting a page and a form.
    const setUp = async (page) => {
      await page.goto(`${BASE}/dashboard`, { waitUntil: "domcontentloaded" });
      const name = page.getByLabel("What should we call you?");
      await name.waitFor({ timeout: 30000 });
      await name.fill("Asha");
      await page.getByRole("button", { name: "Continue" }).click();
      await page.getByText("Which attempt are you preparing for?").waitFor();
      await page.getByRole("button", { name: "Continue" }).click();
      await page.getByRole("button", { name: "Start my chronicle" }).click();
      await page.waitForURL(/\/dashboard/, { timeout: 30000 });
      // The morning check-in comes first on a new day; it can be skipped.
      const sleepPrompt = page.getByTestId("sleep-prompt");
      if (await sleepPrompt.waitFor({ timeout: 6000 }).then(() => true, () => false)) {
        await sleepPrompt.getByRole("button", { name: "Skip for today" }).click();
        await sleepPrompt.waitFor({ state: "detached" });
      }
      await page.waitForSelector(".app-root", { timeout: 30000 });
      await sleep(1500);
      await clearOverlays(page);
    };
    await safe("first-use", async () => {
      for (const [w, h] of [[1440, 900], [390, 844]]) {
        const { context, page, errors } = await newPage(browser, { width: w, height: h, demo: false });
        await setUp(page);
        await sleep(2000);
        check(!(await page.locator('[data-lumen="offer"], [data-testid="lumen-offer"]').count()), `first use ${w}: Home offers nothing by itself`);
        await go(page, "/goals");
        const offer = page.locator('[data-lumen="offer"]');
        await offer.waitFor({ timeout: 15000 });
        await sleep(800);
        for (const n of ["Show me", "Let me try", "Maybe later"]) check(await offer.getByRole("button", { name: n, exact: true }).isVisible(), `first use ${w}: the introduction offers "${n}"`);
        const free = await page.evaluate(() => ({
          inert: Array.from(document.body.children).some((el) => el.hasAttribute("inert")),
          focusInside: Boolean(document.activeElement?.closest('[data-lumen="offer"]')),
        }));
        check(!free.inert && !free.focusInside, `first use ${w}: the introduction sits beside the page, taking no focus and blocking nothing`);
        await shoot(page, `first-use-offer-${w}`);
        await fits(page, `first use offer ${w}x${h}`);
        await offer.getByRole("button", { name: "Maybe later" }).click();
        await sleep(600);
        check(!(await offer.count()), `first use ${w}: Maybe later dismisses it in one tap`);
        await go(page, "/habits");
        await sleep(2600);
        check(!(await page.locator('[data-lumen="offer"], [data-testid="lumen-offer"]').count()), `first use ${w}: after Maybe later, nothing else is offered for a while`);
        noErrors(errors, `first use ${w}`);
        await context.close();
      }
      // A form offers its lesson inside itself: Daily Capture, the first time.
      const { context, page, errors } = await newPage(browser, { width: 1440, height: 900, demo: false });
      await setUp(page);
      // As a student does: the dock's Add entry opens Your day on its overview.
      await page.getByTestId("dock-add-entry").click();
      const dlg = page.getByRole("dialog", { name: "Your day" });
      await dlg.waitFor({ timeout: 20000 });
      await dlg.getByTestId("day-overview").waitFor({ timeout: 15000 });
      const formOffer = dlg.getByTestId("lumen-form-offer");
      await formOffer.waitFor({ timeout: 15000 });
      await sleep(600);
      check(await formOffer.getByText("New here? Let's record your first day together.").isVisible(), "first use: Daily Capture offers its lesson inside itself");
      check((await page.locator('[data-lumen="offer"], [data-testid="lumen-offer"]').count()) === 0, "first use: nothing is stacked over the form");
      await shoot(page, "first-use-form-offer");
      await formOffer.getByRole("button", { name: "Show me how" }).click();
      await page.getByRole("dialog", { name: "Daily Capture lesson" }).waitFor({ timeout: 15000 });
      await sleep(800);
      await shoot(page, "first-use-form-offer-intro");
      await page.getByRole("dialog", { name: "Daily Capture lesson" }).getByRole("button", { name: "Maybe later" }).click();
      await sleep(600);
      check(await dlg.isVisible(), "first use: closing the lesson leaves Daily Capture open, as it was");
      noErrors(errors, "first use form");
      await context.close();
    });

    // Guide me through a real flow: the student presses the real controls, the guide follows.
    // In the demo nothing is kept, and Finish is never pressed here.
    await safe("guide-goals", async () => {
      const { context, page, errors } = await newPage(browser, { width: 1440, height: 900 });
      await fromCentre(page, "Short Term Goals", "guide");
      await page.waitForURL("**/goals", { timeout: 20000 });
      const coach = page.locator('[data-lumen="guide"]');
      await coach.waitFor({ timeout: 20000 });
      await sleep(900);
      check(await coach.getByText("Start a goal").isVisible(), "guide goals: step 1 points at New goal");
      await shoot(page, "guide-goals-1");
      // The student presses the real button the ring is on.
      await page.locator('[data-testid="goal-new"], [data-testid="goal-first"]').first().click();
      await sleep(1400);
      check(await coach.getByText("Say it in one sentence").isVisible(), "guide goals: pressing New goal moves the guide on with the student");
      await shoot(page, "guide-goals-2");
      await fits(page, "guide goals step 2");
      const input = page.locator('[data-testid="goal-studio"] input').first();
      await input.fill("Study 40 hours this week");
      await sleep(600);
      await page.getByTestId("lumen-guide-next").click();
      await sleep(1000);
      await shoot(page, "guide-goals-3");
      check((await input.inputValue()) === "Study 40 hours this week", "guide goals: the student's words are untouched by the guide");
      await page.getByTestId("lumen-guide-next").click();
      await sleep(1000);
      await shoot(page, "guide-goals-4");
      await page.getByTestId("lumen-guide-next").click();
      await sleep(600);
      check((await coach.count()) === 0, "guide goals: Done ends the guide");
      check(await page.locator('[data-testid="goal-studio"]').isVisible(), "guide goals: the Goal Studio is still open, as the student left it");
      noErrors(errors, "guide goals");
      await context.close();
    });
  } finally {
    await browser.close();
  }
  if (timings.length) {
    console.log("\nShow me, pressing Continue whenever asked:");
    for (const t of timings) console.log(`  ${t.lesson.padEnd(20)} ${t.took.toFixed(1).padStart(6)}s  ${String(t.steps).padStart(2)} steps  ${t.presses} presses`);
  }
  const failed = results.filter((r) => !r.ok);
  console.log(`\n${results.length - failed.length} passed, ${failed.length} failed`);
  for (const f of failed) console.log("  FAIL", f.what);
  if (failed.length) process.exitCode = 1;
};

run().catch((e) => {
  console.error(e);
  process.exit(1);
});
