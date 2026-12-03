#!/usr/bin/env node
/**
 * Project FLUID's measurements, in Chromium, against production builds and
 * the local mock Supabase:
 *
 *   1. what each start-up loader costs while it runs, before any script has
 *      run, at 1x, 4x and 6x CPU throttling: the retired ring (main), the
 *      Liquid Ripple as shipped, and the Uiverse source's own technique
 *      (five live blurs, animated shadows) on the same markup;
 *   2. how far the shipped ripple looks from the source technique, pixel by
 *      pixel, at seven moments of the cycle;
 *   3. a signed-in cold start, main against this branch: the first loader
 *      frame, the workspace, layout shift;
 *   4. a slow page change: how soon the page-change loader shows, and shift.
 *
 *     node scripts/fluid/perf.mjs --base /path/to/main-worktree
 *
 * Both checkouts must have been built against the mock (`npm run
 * test:e2e:loaders` builds this one). Results: docs/fluid/evidence/perf.json.
 * Headless Chromium draws in software here (no GPU), so the costs of blur
 * and compositing are higher than on a phone's GPU; the comparison between
 * the variants is what matters.
 */
import { spawn, execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const baseDir = process.argv[process.argv.indexOf("--base") + 1];
if (!process.argv.includes("--base") || !baseDir) throw new Error("--base <path to a main worktree, built against the mock>");
const out = join(root, "docs/fluid/evidence");
mkdirSync(out, { recursive: true });
const NEW = "http://localhost:3100";
const OLD = "http://localhost:3200";
const MOCK = "http://localhost:54321";
const PASSWORD = `Perf-${Date.now()}!`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const median = (xs) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];
const r1 = (x) => Math.round(x * 10) / 10;

const mockEnv = Object.fromEntries(
  execFileSync("node", ["scripts/mock-supabase.mjs", "--print-env"], { cwd: root, encoding: "utf8" }).trim().split("\n").map((l) => l.split(/=(.*)/s).slice(0, 2)),
);
const env = { ...process.env, ...mockEnv, NEXT_TELEMETRY_DISABLED: "1", MOCK_APP_URL: NEW };
const children = [];
function start(cwd, args, ready) {
  return new Promise((resolve, reject) => {
    const child = spawn(args[0], args.slice(1), { cwd, env, stdio: ["ignore", "pipe", "pipe"] });
    children.push(child);
    let log = "";
    const on = (d) => {
      log += d;
      if (log.includes(ready)) resolve(child);
    };
    child.stdout.on("data", on);
    child.stderr.on("data", on);
    child.on("exit", (code) => reject(new Error(`${args.join(" ")} exited (${code}): ${log.slice(-1500)}`)));
  });
}

/** The Uiverse source's technique on FLUID's markup: every layer blurred live, shadows and the mark's colour animated. */
const SOURCE_CSS = `
.fluid-ripple__box { -webkit-backdrop-filter: blur(5px) !important; backdrop-filter: blur(5px) !important; box-shadow: var(--fluid-ripple-shadow) 0px 10px 10px; animation-name: zz-source-ripple !important; }
.fluid-ripple__box::before, .fluid-ripple__box::after { display: none !important; }
.fluid-ripple__logo > svg + svg { display: none !important; }
.fluid-ripple__logo > svg:first-child circle:nth-of-type(1) { animation: zz-source-glow 2s infinite ease-in-out; }
@keyframes zz-source-ripple { 0% { transform: scale(1); box-shadow: var(--fluid-ripple-shadow) 0px 10px 10px; } 50% { transform: scale(1.3); box-shadow: var(--fluid-ripple-shadow) 0px 30px 20px; } 100% { transform: scale(1); box-shadow: var(--fluid-ripple-shadow) 0px 10px 10px; } }
@keyframes zz-source-glow { 0%, 100% { stroke: var(--fluid-ripple-ring); } 50% { stroke: rgb(var(--accent)); } }`;
/** FLUID's shipped ripple with the source's five live blurs: what the one-blur decision changes, alone. */
const FIVE_BLURS_CSS = `.fluid-ripple__box { -webkit-backdrop-filter: blur(5px) !important; backdrop-filter: blur(5px) !important; }`;

/** No walkthrough starting by itself over the pages being measured. */
const quiet = (ctx) => ctx.addInitScript(() => {
  try {
    localStorage.setItem("doordie:walkthrough:auto", "off");
  } catch {}
});

async function signUp(email) {
  const res = await fetch(`${MOCK}/auth/v1/signup`, {
    method: "POST",
    headers: { "content-type": "application/json", apikey: mockEnv.NEXT_PUBLIC_SUPABASE_ANON_KEY },
    body: JSON.stringify({ email, password: PASSWORD, data: { name: "Perf Student" } }),
  });
  const j = await res.json();
  return j.user.id;
}
async function signIn(page, app, email) {
  await page.goto(`${app}/login`);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  const field = page.getByLabel("What should we call you?");
  if (await field.waitFor({ timeout: 10_000 }).then(() => true, () => false)) {
    await page.getByRole("button", { name: "Continue" }).click();
    await page.getByText("Which attempt are you preparing for?").waitFor();
    await page.getByRole("button", { name: "Continue" }).click();
    await page.getByRole("button", { name: "Start my chronicle" }).click();
  }
  const prompt = page.getByTestId("sleep-prompt");
  if (await prompt.waitFor({ timeout: 4000 }).then(() => true, () => false)) await prompt.getByRole("button", { name: "Skip for today" }).click();
  await page.getByRole("button", { name: /^Account:/ }).first().waitFor({ timeout: 30_000 });
}

/** Per-thread busy time (top-level tasks) and main-thread paints over a trace. */
function summarise(trace, seconds) {
  const events = JSON.parse(trace).traceEvents;
  const names = new Map();
  for (const e of events) if (e.ph === "M" && e.name === "thread_name") names.set(`${e.pid}:${e.tid}`, e.args.name);
  const busy = {};
  let paints = 0;
  let paintMs = 0;
  for (const e of events) {
    if (e.ph !== "X" || !e.dur) continue;
    const thread = names.get(`${e.pid}:${e.tid}`) ?? "?";
    if (e.name === "ThreadControllerImpl::RunTask" || e.name === "RunTask") {
      const key = /CompositorTileWorker/.test(thread) ? "raster" : thread === "CrRendererMain" ? "main" : thread === "Compositor" ? "compositor" : /VizCompositor/.test(thread) ? "viz" : thread === "CrGpuMain" ? "gpu" : null;
      if (key) busy[key] = (busy[key] ?? 0) + e.dur / 1000;
    }
    if (e.name === "Paint" && thread === "CrRendererMain") {
      paints++;
      paintMs += e.dur / 1000;
    }
  }
  const perSecond = Object.fromEntries(Object.entries(busy).map(([k, v]) => [k, r1(v / seconds)]));
  return { busyMsPerSecond: perSecond, mainThreadPaintsPerSecond: r1(paints / seconds), mainThreadPaintMsPerSecond: r1(paintMs / seconds) };
}

/** Frames as the page's own clock sees them, for `ms`. */
const frames = (page, ms) =>
  page.evaluate(
    (ms) =>
      new Promise((resolve) => {
        const gaps = [];
        let last = performance.now();
        const end = last + ms;
        const tick = (now) => {
          gaps.push(now - last);
          last = now;
          if (now < end) requestAnimationFrame(tick);
          else {
            gaps.sort((a, b) => a - b);
            resolve({ fps: Math.round((gaps.length / ms) * 1000), p95FrameMs: Math.round(gaps[Math.floor(gaps.length * 0.95)] * 10) / 10, over34ms: gaps.filter((g) => g > 34).length });
          }
        };
        requestAnimationFrame(tick);
      }),
    ms,
  );

async function loaderCost(browser, app, userId, variant, rate) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, serviceWorkers: "block" });
  await quiet(ctx);
  await ctx.addInitScript((id) => localStorage.setItem("upsc-chronicle-auth", JSON.stringify({ user: { id } })), userId);
  const page = await ctx.newPage();
  await page.route("**/_next/static/chunks/**", () => {}); // the page as the server sent it
  await page.goto(`${app}/dashboard`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector(".fluid-ripple, .boot-ring");
  if (variant === "source") await page.addStyleTag({ content: SOURCE_CSS });
  if (variant === "fiveBlurs") await page.addStyleTag({ content: FIVE_BLURS_CSS });
  const cdp = await ctx.newCDPSession(page);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate });
  await sleep(1500);
  // The page left alone, as a start-up screen is: nothing of ours runs on its main thread.
  await browser.startTracing(page, { categories: ["toplevel", "devtools.timeline", "disabled-by-default-devtools.timeline", "disabled-by-default-devtools.timeline.frame"] });
  await sleep(5000);
  const trace = (await browser.stopTracing()).toString("utf8");
  // Then frames, counted by the page's own clock (which itself asks for a frame each time).
  const f = await frames(page, 3000);
  await ctx.close();
  const label = { source: "Uiverse source technique (5 live blurs, animated shadows)", fiveBlurs: "Liquid Ripple with 5 live blurs" }[variant] ?? variant;
  return { variant: label, cpuThrottle: rate, ...f, ...summarise(trace, 5) };
}

/** Pixel difference between two screenshots, inside a box, computed in the browser. */
async function pixelDiff(page, a, b, box) {
  return page.evaluate(
    async ({ a, b, box }) => {
      const load = (src) => new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.src = src; });
      const [ia, ib] = await Promise.all([load(a), load(b)]);
      const c = document.createElement("canvas");
      c.width = box.width;
      c.height = box.height;
      const x = c.getContext("2d");
      x.drawImage(ia, -box.x, -box.y);
      const da = x.getImageData(0, 0, box.width, box.height).data;
      x.clearRect(0, 0, box.width, box.height);
      x.drawImage(ib, -box.x, -box.y);
      const db = x.getImageData(0, 0, box.width, box.height).data;
      let max = 0, sum = 0, over8 = 0, over16 = 0;
      const n = da.length / 4;
      for (let i = 0; i < da.length; i += 4) {
        const d = Math.max(Math.abs(da[i] - db[i]), Math.abs(da[i + 1] - db[i + 1]), Math.abs(da[i + 2] - db[i + 2]));
        max = Math.max(max, d);
        sum += d;
        if (d > 8) over8++;
        if (d > 16) over16++;
      }
      return { maxChannelDiff: max, meanChannelDiff: Math.round((sum / n) * 100) / 100, pixelsOver8Pct: Math.round((over8 / n) * 10000) / 100, pixelsOver16Pct: Math.round((over16 / n) * 10000) / 100 };
    },
    { a, b, box },
  );
}

async function lookAlike(browser, userId) {
  const results = [];
  for (const theme of ["lavender", "light", "dark", "crimson-liquid-glass"]) {
    const ctx = await browser.newContext({ viewport: { width: 600, height: 700 }, deviceScaleFactor: 1, serviceWorkers: "block" });
  await quiet(ctx);
    await ctx.addInitScript(([id, t]) => {
      localStorage.setItem("upsc-chronicle-auth", JSON.stringify({ user: { id } }));
      localStorage.setItem(`upsc-chronicle-theme:${id}`, t);
    }, [userId, theme]);
    const page = await ctx.newPage();
    await page.route("**/_next/static/chunks/**", () => {});
    const shots = {};
    for (const variant of ["fluid", "fiveBlurs", "source"]) {
      await page.goto(`${NEW}/dashboard`, { waitUntil: "domcontentloaded" });
      await page.waitForSelector(".fluid-ripple");
      if (variant === "source") await page.addStyleTag({ content: SOURCE_CSS });
      if (variant === "fiveBlurs") await page.addStyleTag({ content: FIVE_BLURS_CSS });
      await sleep(400);
      const r = await page.locator(".fluid-ripple").boundingBox();
      const s = r.width * 0.2;
      var box = { x: Math.round(r.x - s), y: Math.round(r.y - s), width: Math.round(r.width + 2 * s), height: Math.round(r.height + 3 * s) };
      shots[variant] = {};
      for (const t of [0, 300, 600, 900, 1200, 1500, 1800]) {
        await page.evaluate((ms) => document.getAnimations().forEach((a) => { a.pause(); a.currentTime = ms; }), t);
        await sleep(60);
        shots[variant][t] = `data:image/png;base64,${(await page.screenshot()).toString("base64")}`;
        if (t === 1800 && theme === "lavender") await page.screenshot({ path: join(out, `compare-${variant}-1800.png`), clip: box });
      }
    }
    const scratch = await ctx.newPage();
    for (const [a, b, what] of [["fluid", "source", "shipped vs source technique"], ["fluid", "fiveBlurs", "one live blur vs five"], ["fiveBlurs", "source", "shadow cross-fade vs animated shadow"]]) {
      const per = [];
      for (const t of Object.keys(shots.fluid)) per.push(await pixelDiff(scratch, shots[a][t], shots[b][t], box));
      results.push({
        theme,
        compared: what,
        maxChannelDiff: Math.max(...per.map((p) => p.maxChannelDiff)),
        meanChannelDiff: r1(per.reduce((s, p) => s + p.meanChannelDiff, 0) / per.length),
        worstPixelsOver16Pct: Math.max(...per.map((p) => p.pixelsOver16Pct)),
        worstPixelsOver8Pct: Math.max(...per.map((p) => p.pixelsOver8Pct)),
      });
    }
    await ctx.close();
  }
  return results;
}

async function coldStart(browser, app, email, runs = 5) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, serviceWorkers: "block" });
  await quiet(ctx);
  const page = await ctx.newPage();
  await signIn(page, app, email);
  const cdp = await ctx.newCDPSession(page);
  const samples = [];
  for (let i = 0; i < runs; i++) {
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
    await page.addInitScript(() => {
      window.__start = { cls: 0 };
      new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__start.cls += e.value; }).observe({ type: "layout-shift", buffered: true });
      const look = () => {
        const s = window.__start;
        const loader = document.querySelector(".fluid-ripple, .boot-ring");
        if (loader && !s.loader) {
          const o = getComputedStyle(loader.closest(".fluid-boot") ?? loader).opacity;
          if (Number(o) > 0.05) s.loader = performance.now();
        }
        if (!s.shell && document.querySelector('[data-testid="quick-actions-plus"]')) s.shell = performance.now();
        if (!s.shell) requestAnimationFrame(look);
      };
      requestAnimationFrame(look);
    });
    await page.goto(`${app}/dashboard`);
    await page.getByTestId("quick-actions-plus").waitFor({ timeout: 60_000 });
    await sleep(800);
    const paint = await page.evaluate(() => performance.getEntriesByName("first-contentful-paint")[0]?.startTime ?? null);
    const s = await page.evaluate(() => window.__start);
    samples.push({ fcp: paint, loaderShown: s.loader ?? null, workspace: s.shell, cls: s.cls });
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: 1 });
  }
  await ctx.close();
  const pick = (k) => samples.map((s) => s[k]).filter((v) => v !== null);
  return {
    runs,
    medianFcpMs: Math.round(median(pick("fcp"))),
    medianWorkspaceMs: Math.round(median(pick("workspace"))),
    loaderShownInRuns: pick("loaderShown").length,
    medianLoaderShownMs: pick("loaderShown").length ? Math.round(median(pick("loaderShown"))) : null,
    maxCls: Math.max(...samples.map((s) => s.cls)),
  };
}

async function slowChange(browser, app, email) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: "block" });
  await quiet(ctx);
  const page = await ctx.newPage();
  await signIn(page, app, email);
  await page.goto(`${app}/goals`);
  await page.getByRole("heading", { level: 1, name: "Short Term Goals" }).waitFor();
  await page.route(/[?&]_rsc=/, async (route) => {
    await sleep(route.request().headers()["next-router-prefetch"] ? 5000 : 1000);
    await route.continue().catch(() => {});
  });
  await page.reload();
  await page.getByRole("heading", { level: 1, name: "Short Term Goals" }).waitFor();
  await page.evaluate(() => {
    window.__nav = { cls: 0 };
    new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__nav.cls += e.value; }).observe({ type: "layout-shift" });
    const look = () => {
      const n = window.__nav;
      if (n.tap && !n.loader && document.querySelector('[data-testid="route-pending"] .fluid-three-body, .route-progress[data-state="loading"]')) n.loader = performance.now();
      if (n.tap && !n.page && [...document.querySelectorAll("main h1")].some((h) => h.textContent.includes("Mock Analytics"))) n.page = performance.now();
      if (!n.page) requestAnimationFrame(look);
    };
    requestAnimationFrame(look);
    document.addEventListener("click", () => (window.__nav.tap = performance.now()), { capture: true, once: true });
  });
  await page.getByRole("link", { name: "Mock Analytics", exact: true }).first().click();
  await page.getByRole("heading", { level: 1, name: "Mock Analytics" }).waitFor({ timeout: 20_000 });
  await sleep(500);
  const n = await page.evaluate(() => window.__nav);
  await ctx.close();
  return { loaderAfterTapMs: n.loader ? Math.round(n.loader - n.tap) : null, pageAfterTapMs: Math.round(n.page - n.tap), cls: r1(n.cls * 1000) / 1000 };
}

async function main() {
  await start(root, ["node", "scripts/mock-supabase.mjs"], "Mock Supabase on");
  await start(root, [process.execPath, "node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", "3100"], "Ready");
  await start(baseDir, [process.execPath, "node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", "3200"], "Ready");
  const browser = await chromium.launch();
  const result = { environment: `Headless Chromium ${browser.version()}, software rendering, ${new Date().toISOString().slice(0, 10)}` };
  try {
    const email = `perf-${Date.now().toString(36)}@example.com`;
    const userId = await signUp(email);
    result.loaderCost = [];
    for (const rate of [1, 4, 6]) {
      result.loaderCost.push(await loaderCost(browser, OLD, userId, "retired ring (main)", rate));
      result.loaderCost.push(await loaderCost(browser, NEW, userId, "Liquid Ripple (shipped)", rate));
      result.loaderCost.push(await loaderCost(browser, NEW, userId, "fiveBlurs", rate));
      result.loaderCost.push(await loaderCost(browser, NEW, userId, "source", rate));
      console.log(JSON.stringify(result.loaderCost.slice(-4)));
    }
    result.lookAlike = await lookAlike(browser, userId);
    console.log(JSON.stringify(result.lookAlike));
    result.coldStart = { main: await coldStart(browser, OLD, email), fluid: await coldStart(browser, NEW, email) };
    console.log(JSON.stringify(result.coldStart));
    result.slowPageChange = { main: await slowChange(browser, OLD, email), fluid: await slowChange(browser, NEW, email) };
    console.log(JSON.stringify(result.slowPageChange));
  } finally {
    writeFileSync(join(out, "perf.json"), JSON.stringify(result, null, 2) + "\n");
    await browser.close();
    children.forEach((c) => c.kill("SIGTERM"));
  }
}
main().catch((e) => {
  console.error(e);
  children.forEach((c) => c.kill("SIGTERM"));
  process.exit(1);
});
