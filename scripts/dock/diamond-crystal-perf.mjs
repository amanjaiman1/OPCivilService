#!/usr/bin/env node
/**
 * Project CROWN — what the dock costs the browser, before and after.
 * Against the last local build, served with the mock Supabase (nothing
 * leaves localhost), on a phone-sized page with the CPU slowed 4× (a
 * mid-range phone), it measures five moments, three times each:
 *
 *   idle        3 s with nothing happening: what runs, and what moves in the button
 *   scroll      the page scrolled under the dock for 2.5 s
 *   wheel       the wheel opened and closed four times
 *   invitation  the button's invitation, arriving at a page with nothing logged today
 *   hover       (1440 px, a mouse) the pointer onto the button and off it, five times
 *
 * For each: frame intervals seen by requestAnimationFrame, and the time a
 * Chromium trace spends in style, layout, paint, raster and compositing.
 * The medians of the three runs go to --out as JSON.
 *
 *     node scripts/dock/diamond-crystal-perf.mjs --label before --out /tmp/perf-before.json [--build]
 */
import { chromium } from "playwright";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { APP, MOCK, enterDemo, mockEnv, newContext, plus, serve, sleep, stopAll, waitFor } from "../flow/lib.mjs";

const argv = process.argv.slice(2);
const opt = (n, d) => (argv.includes(n) ? argv[argv.indexOf(n) + 1] : d);
const LABEL = opt("--label", "run");
const OUT = opt("--out", `/tmp/dock-perf-${LABEL}.json`);
const RUNS = Number(opt("--runs", "3"));
const THROTTLE = Number(opt("--throttle", "4"));

const TRACE_CATEGORIES = ["devtools.timeline", "disabled-by-default-devtools.timeline", "blink", "cc"];
/** Trace events grouped into what they cost: main-thread style and layout, painting, rasterising, compositing. */
const BUCKETS = {
  style: ["UpdateLayoutTree", "RecalculateStyles", "ParseAuthorStyleSheet"],
  layout: ["Layout", "UpdateLayerTree", "PrePaint"],
  paint: ["Paint", "PaintImage"],
  raster: ["RasterTask", "Rasterize"],
  composite: ["CompositeLayers", "Layerize", "Commit", "ActivateLayerTree"],
  script: ["FunctionCall", "EvaluateScript", "TimerFire", "FireAnimationFrame", "EventDispatch"],
};

function summariseTrace(buf) {
  const { traceEvents = [] } = JSON.parse(buf.toString());
  const sums = Object.fromEntries(Object.keys(BUCKETS).map((k) => [k, 0]));
  const counts = Object.fromEntries(Object.keys(BUCKETS).map((k) => [k, 0]));
  for (const e of traceEvents) {
    if (e.ph !== "X" || typeof e.dur !== "number") continue;
    for (const [bucket, names] of Object.entries(BUCKETS)) {
      if (names.includes(e.name)) {
        sums[bucket] += e.dur / 1000;
        counts[bucket]++;
      }
    }
  }
  return { ms: Object.fromEntries(Object.entries(sums).map(([k, v]) => [k, Math.round(v * 10) / 10])), events: counts };
}

/** Starts counting frames in the page; the returned function stops and summarises them. */
async function frames(page) {
  await page.evaluate(() => {
    window.__frames = [];
    window.__framing = true;
    let last = performance.now();
    const tick = (t) => {
      window.__frames.push(t - last);
      last = t;
      if (window.__framing) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  return async () => {
    const list = await page.evaluate(() => {
      window.__framing = false;
      return window.__frames.slice(1);
    });
    const sorted = [...list].sort((a, b) => a - b);
    const pct = (p) => (sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))] : 0);
    const r = (n) => Math.round(n * 10) / 10;
    return { frames: list.length, meanMs: r(list.reduce((a, b) => a + b, 0) / Math.max(1, list.length)), p95Ms: r(pct(0.95)), maxMs: r(sorted.at(-1) ?? 0), over33ms: list.filter((d) => d > 33.4).length };
  };
}

/** Runs one moment with a trace and the frame counter round it. */
async function measure(browser, page, fn) {
  await sleep(300);
  await browser.startTracing(page, { categories: TRACE_CATEGORIES });
  const stop = await frames(page);
  const t0 = Date.now();
  const extra = (await fn()) ?? {};
  const wall = Date.now() - t0;
  const f = await stop();
  const trace = summariseTrace(await browser.stopTracing());
  return { wallMs: wall, ...f, trace: trace.ms, traceEvents: trace.events, ...extra };
}

const runningInButton = (page) => plus(page).evaluate((b) => b.getAnimations({ subtree: true }).filter((a) => a.playState === "running").length);

async function throttled(ctx, page) {
  const cdp = await ctx.newCDPSession(page);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: THROTTLE });
  await cdp.send("Performance.enable");
  return cdp;
}

const metric = async (cdp) => Object.fromEntries((await cdp.send("Performance.getMetrics")).metrics.map((m) => [m.name, m.value]));

/* ── a local account with nothing logged today, for the invitation ── */

const PASSWORD = `Perf-${Date.now()}!`;
async function signUpApi(name, email) {
  const res = await fetch(`${MOCK}/auth/v1/signup`, { method: "POST", headers: { "content-type": "application/json", apikey: mockEnv.NEXT_PUBLIC_SUPABASE_ANON_KEY }, body: JSON.stringify({ email, password: PASSWORD, data: { name } }) });
  const j = await res.json();
  if (!res.ok || !j.access_token) throw new Error(`couldn't sign up ${email}`);
  return { name, email };
}

async function signInUi(page, who) {
  await page.goto(`${APP}/login?next=%2Fdashboard`);
  await page.getByLabel("Email").fill(who.email);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  const field = page.getByLabel("What should we call you?");
  if (await field.waitFor({ timeout: 10_000 }).then(() => true, () => false)) {
    if (!(await field.inputValue())) await field.fill(who.name);
    await page.getByRole("button", { name: "Continue" }).click();
    await page.getByText("Which attempt are you preparing for?").waitFor();
    await page.getByRole("button", { name: "Continue" }).click();
    await page.getByRole("button", { name: "Start my chronicle" }).click();
  }
  const prompt = page.getByTestId("sleep-prompt");
  if (await prompt.waitFor({ timeout: 4000 }).then(() => true, () => false)) {
    await prompt.getByRole("button", { name: "Skip for today" }).click();
    await prompt.waitFor({ state: "detached" });
  }
  await page.getByRole("button", { name: /^Account:/ }).waitFor({ timeout: 30_000 });
  await plus(page).waitFor();
}

/* ── the moments ───────────────────────────────────────────────── */

async function phone(browser) {
  const ctx = await newContext(browser, { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  await enterDemo(page);
  await page.goto(`${APP}/journal`);
  await page.locator("main h1").first().waitFor();
  await sleep(2500);
  const cdp = await throttled(ctx, page);
  const out = { idle: [], scroll: [], wheel: [] };
  for (let run = 0; run < RUNS; run++) {
    const before = await metric(cdp);
    out.idle.push(
      await measure(browser, page, async () => {
        await sleep(3000);
        return { animationsInButton: await runningInButton(page) };
      }),
    );
    const after = await metric(cdp);
    out.idle.at(-1).metrics = { taskMs: Math.round((after.TaskDuration - before.TaskDuration) * 1000), layouts: after.LayoutCount - before.LayoutCount, styleRecalcs: after.RecalcStyleCount - before.RecalcStyleCount };

    out.scroll.push(
      await measure(browser, page, () =>
        page.evaluate(
          () =>
            new Promise((resolve) => {
              const el = document.querySelector("main.app-stage") ?? document.scrollingElement;
              el.scrollTop = 0;
              const t0 = performance.now();
              let dir = 1;
              const step = () => {
                if (el.scrollTop + el.clientHeight >= el.scrollHeight - 2) dir = -1;
                if (el.scrollTop <= 0) dir = 1;
                el.scrollTop += 9 * dir;
                if (performance.now() - t0 < 2500) requestAnimationFrame(step);
                else resolve();
              };
              requestAnimationFrame(step);
            }),
        ),
      ),
    );

    out.wheel.push(
      await measure(browser, page, async () => {
        for (let i = 0; i < 4; i++) {
          await plus(page).click();
          await waitFor("the wheel to open", () => page.evaluate(() => document.querySelector('[role="menu"][data-wheel]')?.getAttribute("data-rest") === "open"), 15_000);
          await plus(page).click();
          await waitFor("the wheel to close", () => page.evaluate(() => document.querySelector('[role="menu"][data-wheel]')?.getAttribute("data-rest") === "closed"), 15_000);
        }
      }),
    );
  }
  out.dockElements = await page.evaluate(() => document.querySelector('nav[aria-label="Dock"]').querySelectorAll("*").length);
  await ctx.close();
  return out;
}

async function invitation(browser, who) {
  const ctx = await newContext(browser, { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  await signInUi(page, who);
  await throttled(ctx, page);
  const out = [];
  const pages = ["/goals", "/revision", "/subjects", "/journal"];
  for (let run = 0; run < RUNS; run++) {
    // Another page each time, so the invitation plays (it plays once per page).
    await page.goto(`${APP}${pages[run % pages.length]}`);
    await page.locator("main h1").first().waitFor();
    out.push(
      await measure(browser, page, async () => {
        await waitFor("the invitation", async () => (await runningInButton(page)) > 0, 6000).catch(() => {});
        await waitFor("the invitation to end", async () => (await runningInButton(page)) === 0, 12_000);
        return {};
      }),
    );
  }
  await ctx.close();
  return out;
}

async function hover(browser) {
  const ctx = await newContext(browser, { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  await enterDemo(page);
  await page.goto(`${APP}/journal`);
  await page.locator("main h1").first().waitFor();
  await sleep(2500);
  await throttled(ctx, page);
  const out = [];
  for (let run = 0; run < RUNS; run++) {
    out.push(
      await measure(browser, page, async () => {
        const b = await plus(page).boundingBox();
        for (let i = 0; i < 5; i++) {
          await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 4 });
          await sleep(700);
          await page.mouse.move(b.x + b.width / 2, b.y - 160, { steps: 4 });
          await sleep(400);
        }
      }),
    );
  }
  await ctx.close();
  return out;
}

function median(list) {
  if (!list.length) return null;
  const pick = (get) => {
    const v = list.map(get).filter((x) => typeof x === "number").sort((a, b) => a - b);
    return v.length ? v[Math.floor(v.length / 2)] : null;
  };
  const first = list[0];
  const out = {};
  for (const [k, v] of Object.entries(first)) {
    if (typeof v === "number") out[k] = pick((x) => x[k]);
    else if (v && typeof v === "object") out[k] = Object.fromEntries(Object.keys(v).map((kk) => [kk, pick((x) => x[k]?.[kk])]));
  }
  return out;
}

async function main() {
  await serve();
  const browser = await chromium.launch();
  const result = { label: LABEL, at: new Date().toISOString(), browser: browser.version(), cpuThrottle: THROTTLE, runs: RUNS };
  try {
    const who = await signUpApi("Perf Student", `perf-${Date.now().toString(36)}@example.com`);
    process.stdout.write("• phone (idle, scroll, wheel) … ");
    const p = await phone(browser);
    console.log("done");
    process.stdout.write("• invitation … ");
    const inv = await invitation(browser, who);
    console.log("done");
    process.stdout.write("• hover … ");
    const hv = await hover(browser);
    console.log("done");
    result.dockElements = p.dockElements;
    result.median = { idle: median(p.idle), scroll: median(p.scroll), wheel: median(p.wheel), invitation: median(inv), hover: median(hv) };
    result.raw = { idle: p.idle, scroll: p.scroll, wheel: p.wheel, invitation: inv, hover: hv };
    mkdirSync(dirname(OUT), { recursive: true });
    writeFileSync(OUT, JSON.stringify(result, null, 2) + "\n");
    console.log(JSON.stringify(result.median, null, 1));
  } finally {
    await browser.close();
    stopAll();
  }
}

main().catch((e) => {
  console.error(e);
  stopAll();
  process.exit(1);
});
