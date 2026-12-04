#!/usr/bin/env node
/**
 * PROJECT GENESIS — Home's performance, measured the same way before and after.
 *
 * A production build against the mock Supabase, synthetic accounts (the demo's
 * five-month sample and a two-year heavy account, already on the device), and
 * Chrome DevTools throttling with the same two profiles as scripts/perf/measure.mjs:
 *   desktop  1440×900, no CPU slowdown, 40 ms RTT, 10 Mbps
 *   mobile   412×823, 4× CPU slowdown, 150 ms RTT, 1.6 Mbps down / 675 kbps up
 *
 * For each: cold loads of /dashboard (median of --runs): the heading, the
 * primary action usable, FCP, LCP, CLS, total blocking time, long tasks, JS
 * downloaded and DOM size; then, in a production build, React commits counted
 * through a stand-in DevTools hook (how many commits and components rendered,
 * not their duration, which only a profiling build reports) for a minute
 * untouched on Home, a habit check-in on Home, and returning Home from another
 * page; the check-in's interaction latency from the Event Timing API; and
 * Home opened again with the network off.
 *
 *     node --import tsx scripts/genesis/perf.mjs --label before [--runs 5] [--profiles desktop,mobile]
 *
 * Writes docs/genesis/perf/<label>.json.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { APP, PASSWORD, account, root, serve, sleep, stopAll } from "./lib.mjs";

const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : fallback;
};
const LABEL = arg("label", "run");
const RUNS = Number(arg("runs", "5"));
const PROFILE_NAMES = arg("profiles", "desktop,mobile").split(",");
const DATASETS = arg("datasets", "established,heavy").split(",");

const PROFILES = {
  desktop: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, isMobile: false, hasTouch: false, cpu: 1, net: { latency: 40, downloadThroughput: (10 * 1024 * 1024) / 8, uploadThroughput: (10 * 1024 * 1024) / 8 } },
  mobile: {
    viewport: { width: 412, height: 823 },
    deviceScaleFactor: 1.75,
    isMobile: true,
    hasTouch: true,
    userAgent: "Mozilla/5.0 (Linux; Android 11; moto g power (2022)) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36",
    cpu: 4,
    net: { latency: 150, downloadThroughput: (1.6 * 1024 * 1024) / 8, uploadThroughput: (675 * 1024) / 8 },
  },
};

/** Web Vitals, long tasks, interactions and React commits, observed from before the page's own scripts. */
const INIT = `(() => {
  const P = (window.__perf = { lcp: 0, cls: 0, fcp: 0, longtasks: [], events: [], commits: 0, components: 0, recording: false });
  const obs = (type, fn, extra) => { try { new PerformanceObserver((l) => l.getEntries().forEach(fn)).observe({ type, buffered: true, ...(extra || {}) }); } catch (e) {} };
  obs('largest-contentful-paint', (e) => { P.lcp = e.startTime; });
  let win = 0, first = 0, last = 0;
  obs('layout-shift', (e) => { if (e.hadRecentInput) return; if (win && e.startTime - last < 1000 && e.startTime - first < 5000) { win += e.value; last = e.startTime; } else { win = e.value; first = last = e.startTime; } P.cls = Math.max(P.cls, win); });
  obs('paint', (e) => { if (e.name === 'first-contentful-paint') P.fcp = e.startTime; });
  obs('longtask', (e) => P.longtasks.push([Math.round(e.startTime), Math.round(e.duration)]));
  obs('event', (e) => { if (e.interactionId) P.events.push([e.name, Math.round(e.startTime), Math.round(e.duration)]); }, { durationThreshold: 16 });
  const seen = (sel) => { for (const el of document.querySelectorAll(sel)) { const r = el.getBoundingClientRect(); if (r.height > 0 && r.width > 0 && !el.disabled) return true; } return false; };
  P.marks = {};
  P.when = (name, sel, timeout) => new Promise((resolve) => {
    const until = performance.now() + (timeout || 60000);
    const tick = () => { if (seen(sel)) { P.marks[name] = performance.now(); resolve(P.marks[name]); } else if (performance.now() > until) resolve(null); else requestAnimationFrame(tick); };
    tick();
  });
  // React reports each commit to the DevTools hook when one is there.
  let previous = new WeakSet();
  const NAMED = new Set([0, 1, 11, 14, 15]);
  const collect = (fiber, visit) => { const seenF = new WeakSet(); const stack = [fiber]; while (stack.length) { const f = stack.pop(); if (!f) continue; seenF.add(f); if (visit) visit(f); if (f.sibling) stack.push(f.sibling); if (f.child) stack.push(f.child); } return seenF; };
  window.__REACT_DEVTOOLS_GLOBAL_HOOK__ = {
    supportsFiber: true, renderers: new Map(),
    inject(r) { const id = this.renderers.size + 1; this.renderers.set(id, r); return id; },
    onScheduleFiberRoot() {}, onCommitFiberUnmount() {}, onPostCommitFiberRoot() {}, checkDCE() {},
    onCommitFiberRoot(_id, root) {
      if (!P.recording) { previous = collect(root.current, null); return; }
      let count = 0;
      const next = collect(root.current, (f) => { if (!previous.has(f) && (f.flags & 1) && NAMED.has(f.tag)) count++; });
      previous = next;
      P.commits++; P.components += count;
    },
  };
})();`;

async function newContext(browser, profile, extra = {}) {
  const p = PROFILES[profile];
  const ctx = await browser.newContext({
    viewport: p.viewport,
    deviceScaleFactor: p.deviceScaleFactor,
    isMobile: p.isMobile,
    hasTouch: p.hasTouch,
    ...(p.userAgent ? { userAgent: p.userAgent } : {}),
    serviceWorkers: "block",
    ...extra,
  });
  await ctx.addInitScript(() => {
    try {
      localStorage.setItem("doordie:walkthrough:auto", "off");
    } catch {}
  });
  await ctx.addInitScript(INIT);
  return ctx;
}

async function throttle(page, profile) {
  const p = PROFILES[profile];
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Network.enable");
  await cdp.send("Performance.enable");
  await cdp.send("Network.emulateNetworkConditions", { offline: false, ...p.net });
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: p.cpu });
  const requests = new Map();
  cdp.on("Network.requestWillBeSent", (e) => requests.set(e.requestId, { url: e.request.url, type: e.type ?? "Other", bytes: 0 }));
  cdp.on("Network.responseReceived", (e) => {
    const r = requests.get(e.requestId);
    if (r) r.type = e.type ?? r.type;
  });
  cdp.on("Network.loadingFinished", (e) => {
    const r = requests.get(e.requestId);
    if (r) r.bytes = e.encodedDataLength;
  });
  return { cdp, requests };
}

const median = (xs) => {
  const s = xs.filter((x) => typeof x === "number" && Number.isFinite(x)).sort((a, b) => a - b);
  if (!s.length) return null;
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : Math.round(((s[mid - 1] + s[mid]) / 2) * 10) / 10;
};

/** The primary action: GENESIS marks it; before, it was the welcome card's "Log today's study". */
const PRIMARY = "[data-genesis-primary], main button.bg-accent";

async function signedInState(browser, profile, kind) {
  const who = await account(kind);
  const ctx = await newContext(browser, profile);
  const page = await ctx.newPage();
  await page.goto(`${APP}/login`);
  await page.getByLabel("Email").fill(who.email);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL(/\/dashboard/, { timeout: 60_000 });
  await page.locator("main h1").first().waitFor({ timeout: 60_000 });
  await page.waitForTimeout(2500);
  const state = await ctx.storageState({ indexedDB: true });
  await ctx.close();
  return { who, state };
}

async function coldLoad(browser, profile, state) {
  const ctx = await newContext(browser, profile, { storageState: state });
  const page = await ctx.newPage();
  const { cdp, requests } = await throttle(page, profile);
  await page.goto(`${APP}/dashboard`, { waitUntil: "commit", timeout: 90_000 });
  await page.evaluate(() => window.__perf.when("heading", "main h1", 60000));
  await page.evaluate((sel) => window.__perf.when("primary", sel, 60000), PRIMARY);
  await page.waitForTimeout(profile === "mobile" ? 3000 : 2000);
  const v = await page.evaluate(() => {
    const P = window.__perf;
    const fcp = P.fcp || 0;
    return {
      heading: P.marks.heading ? Math.round(P.marks.heading) : null,
      primaryUsable: P.marks.primary ? Math.round(P.marks.primary) : null,
      fcp: Math.round(fcp),
      lcp: Math.round(P.lcp),
      cls: Math.round(P.cls * 1000) / 1000,
      tbt: Math.round(P.longtasks.filter(([s]) => s >= fcp).reduce((a, [, d]) => a + Math.max(0, d - 50), 0)),
      longTasks: P.longtasks.length,
      longestTask: P.longtasks.reduce((a, [, d]) => Math.max(a, d), 0),
      domNodes: document.getElementsByTagName("*").length,
      mainNodes: document.querySelector("main")?.getElementsByTagName("*").length ?? 0,
    };
  });
  const { metrics } = await cdp.send("Performance.getMetrics");
  const heap = metrics.find((m) => m.name === "JSHeapUsedSize")?.value ?? 0;
  const list = [...requests.values()];
  v.jsKb = Math.round(list.filter((r) => r.type === "Script").reduce((a, r) => a + r.bytes, 0) / 1024);
  v.requests = list.length;
  v.heapMb = Math.round((heap / 1048576) * 10) / 10;
  await ctx.close();
  return v;
}

async function record(page, act, settle = 1200) {
  await page.evaluate(() => {
    const P = window.__perf;
    P.commits = 0;
    P.components = 0;
    P.events.length = 0;
    P.recording = true;
  });
  const t0 = Date.now();
  await act();
  const elapsed = Date.now() - t0;
  await page.waitForTimeout(settle);
  return page.evaluate((elapsed) => {
    const P = window.__perf;
    P.recording = false;
    return { commits: P.commits, components: P.components, elapsedMs: elapsed, longestInteraction: P.events.reduce((a, [, , d]) => Math.max(a, d), 0) };
  }, elapsed);
}

async function behaviour(browser, profile, state) {
  const ctx = await newContext(browser, profile, { storageState: state });
  const page = await ctx.newPage();
  await throttle(page, profile);
  await page.goto(`${APP}/dashboard`);
  await page.locator("main h1").first().waitFor({ timeout: 60_000 });
  await page.waitForTimeout(2500);
  const out = {};
  out.minuteUntouched = await record(page, () => page.waitForTimeout(60_000), 200);
  const check = page.locator('main button[aria-label^="Mark "][aria-label$=" as done today"], main button[aria-label^="Untick "]').first();
  if (await check.count()) {
    await check.scrollIntoViewIfNeeded();
    await page.waitForTimeout(400);
    out.habitCheckIn = await record(page, () => check.click());
    // Put it back as it was.
    await page.locator('main button[aria-label^="Untick "], main button[aria-label^="Mark "][aria-label$=" as done today"]').first().click().catch(() => {});
    await page.waitForTimeout(600);
  }
  await page.goto(`${APP}/journal/history`);
  await page.locator("main h1").first().waitFor();
  await page.waitForTimeout(1200);
  out.returnHome = await record(page, async () => {
    await page.getByRole("navigation", { name: "Dock" }).getByRole("link", { name: "Home", exact: true }).click();
    await page.waitForURL(/\/dashboard/);
    await page.locator(PRIMARY).first().waitFor();
  });
  await ctx.close();
  return out;
}

/** Home with the network off: once online with the service worker, then reloaded offline. */
async function offline(browser, profile, state) {
  const p = PROFILES[profile];
  const ctx = await browser.newContext({ viewport: p.viewport, deviceScaleFactor: p.deviceScaleFactor, isMobile: p.isMobile, hasTouch: p.hasTouch, storageState: state, serviceWorkers: "allow" });
  await ctx.addInitScript(() => {
    try {
      localStorage.setItem("doordie:walkthrough:auto", "off");
    } catch {}
  });
  const page = await ctx.newPage();
  const dockHome = () => page.getByRole("navigation", { name: "Dock" }).getByRole("link", { name: "Home", exact: true });
  await page.goto(`${APP}/dashboard`);
  await page.locator("main h1").first().waitFor({ timeout: 60_000 });
  // Let the service worker install, then visit Home and one other page under it, as a student would.
  await page.waitForTimeout(4000);
  await page.reload();
  await page.locator("main h1").first().waitFor({ timeout: 60_000 });
  await page.waitForTimeout(2500);
  await page.goto(`${APP}/journal/history`);
  await page.locator("main h1").first().waitFor({ timeout: 60_000 });
  await page.waitForTimeout(1500);
  await dockHome().click();
  await page.waitForURL(/\/dashboard/);
  await page.locator(PRIMARY).first().waitFor({ timeout: 30_000 });
  await page.waitForTimeout(2500);
  await ctx.setOffline(true);
  const result = { reload: false, navigateAway: false, navigateBack: false };
  try {
    await page.reload({ timeout: 30_000 });
    await page.locator("main h1").first().waitFor({ timeout: 20_000 });
    result.reload = (await page.locator(PRIMARY).count()) > 0;
    await page.goto(`${APP}/journal/history`, { timeout: 30_000 });
    await page.locator("main h1").first().waitFor({ timeout: 15_000 });
    result.navigateAway = true;
    await dockHome().click();
    await page.waitForURL(/\/dashboard/, { timeout: 15_000 });
    await page.locator(PRIMARY).first().waitFor({ timeout: 15_000 });
    result.navigateBack = true;
  } catch (e) {
    result.error = String(e.message ?? e).split("\n")[0];
  }
  await ctx.close();
  return result;
}

async function main() {
  await serve();
  const browser = await chromium.launch();
  const out = { label: LABEL, at: new Date().toISOString(), runs: RUNS, profiles: {} };
  try {
    if (process.argv.includes("--offline-only")) {
      const { state } = await signedInState(browser, "desktop", "established");
      out.offline = await offline(browser, "desktop", state);
      console.log(JSON.stringify(out.offline));
      mkdirSync(join(root, "docs/genesis/perf"), { recursive: true });
      writeFileSync(join(root, "docs/genesis/perf", `${LABEL}-offline.json`), JSON.stringify(out, null, 2) + "\n");
      return;
    }
    for (const profile of PROFILE_NAMES) {
      out.profiles[profile] = {};
      for (const kind of DATASETS) {
        process.stdout.write(`• ${profile} ${kind} … `);
        const { state } = await signedInState(browser, profile, kind);
        const runs = [];
        for (let i = 0; i < RUNS; i++) runs.push(await coldLoad(browser, profile, state));
        const cold = {};
        for (const k of Object.keys(runs[0])) cold[k] = median(runs.map((r) => r[k]));
        const entry = { cold, runs };
        if (kind === "established") {
          entry.behaviour = await behaviour(browser, profile, state);
          if (profile === "desktop") entry.offline = await offline(browser, profile, state);
        }
        out.profiles[profile][kind] = entry;
        console.log(JSON.stringify({ cold, behaviour: entry.behaviour, offline: entry.offline }));
      }
    }
  } finally {
    await browser.close();
    stopAll();
  }
  mkdirSync(join(root, "docs/genesis/perf"), { recursive: true });
  writeFileSync(join(root, "docs/genesis/perf", `${LABEL}.json`), JSON.stringify(out, null, 2) + "\n");
}

main().catch((e) => {
  console.error(e);
  stopAll();
  process.exit(1);
});
