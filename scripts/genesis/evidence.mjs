#!/usr/bin/env node
/**
 * PROJECT GENESIS — the "after" evidence.
 *
 * The regenerated Home in throwaway synthetic accounts against the mock
 * Supabase and in the interactive demo: every state and stage, each time of
 * day, the exam's states, every theme with and without reduced transparency,
 * widths from 320 to 1920 px (and a phone on its side, and both sidebar
 * states), long names, Daily Capture opened from Home, Not now, More
 * insights, a Moment of Progress as it lights, the walkthrough, offline, and
 * three recorded workflows. Saves docs/genesis/evidence/after/ (screenshots,
 * measurements.json with the same counts as the baseline) and
 * docs/genesis/evidence/recordings/ (webm).
 *
 *     node --import tsx scripts/genesis/evidence.mjs [--only=states,phases,exam,themes,widths,flows,video] [--build]
 */
import { mkdirSync, renameSync, writeFileSync, readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import {
  APP,
  MOCK,
  DESKTOP,
  PHONE,
  THEMES,
  WIDTHS,
  account,
  axe,
  enterDemo,
  fits,
  hideDemoGuide,
  homeMetrics,
  newContext,
  openHome,
  pickTheme,
  root,
  screensDown,
  serve,
  setTransparency,
  shooter,
  signIn,
  sleep,
  stopAll,
  timeToCapture,
  waitFor,
  zoneFor,
} from "./lib.mjs";
import { toISODate } from "../../src/lib/utils";

const ONLY = new Set((process.argv.find((a) => a.startsWith("--only="))?.split("=")[1] ?? "states,phases,exam,themes,widths,flows,walkthrough,video").split(","));
const shot = shooter("after");
const OUT = join(root, "docs/genesis/evidence/after/measurements.json");
const out = existsSync(OUT) ? JSON.parse(readFileSync(OUT, "utf8")) : {};
Object.assign(out, { generated: new Date().toISOString() });
for (const k of ["states", "interactions", "widths", "themes", "axe", "checks"]) out[k] ??= {};

const HOURS = { dawn: 6, morning: 9, afternoon: 14, evening: 19, night: 22 };
const at = (hour, minute = 20) => {
  const t = new Date();
  t.setHours(hour, minute, 0, 0);
  return t;
};
const hero = (page) => page.locator("section[aria-labelledby='genesis-world-title']");
const primary = (page) => page.locator("main [data-genesis-primary]").first();

async function record(page, name, { full = false } = {}) {
  await shot(page, name);
  if (full) await shot(page, `${name}-full`, { full: true });
  out.states[name] = { ...(await homeMetrics(page)), fit: await fits(page) };
}

async function home(browser, opts, kind, extra = {}) {
  const ctx = await newContext(browser, opts);
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e.message ?? e)));
  if (kind === "demo") {
    if (extra.time) await page.clock.install({ time: extra.time });
    await enterDemo(page);
    await hideDemoGuide(page);
  } else {
    const who = await account(kind, extra.account ?? {});
    await signIn(page, who);
    page.who = who;
  }
  await openHome(page);
  await sleep(1600);
  page.errors = errors;
  return { ctx, page };
}

/* ── states ──────────────────────────────────────────────────── */

async function states(browser) {
  for (const [suffix, opts] of [
    ["desktop", DESKTOP],
    ["phone", PHONE],
  ]) {
    for (const [kind, name] of [
      ["fresh", "01-new"],
      ["partial", "02-partial"],
      ["established", "03-established"],
    ]) {
      process.stdout.write(`• ${name} ${suffix} … `);
      const { ctx, page } = await home(browser, opts, kind);
      await record(page, `${name}-${suffix}`, { full: true });
      out.axe[`${kind}-${suffix}`] = await axe(page);
      out.checks[`${name}-${suffix}`] = { primaryScreens: await screensDown(page, primary(page)), pageErrors: page.errors };
      if (kind === "established") {
        // Recording study: one press from Home's Study line.
        const record = page.getByRole("button", { name: /^(Record study|Add to today)$/ }).first();
        const entry = { captureControlScreens: await screensDown(page, record), captureMs: [] };
        for (let i = 0; i < 3; i++) entry.captureMs.push(await timeToCapture(page, record));
        // Reaching revision: the Revision line's own link.
        const revise = page.locator('main [data-genesis-row="revision"] a[href="/revision"]').first();
        entry.revisionLinkScreens = await screensDown(page, revise);
        await revise.scrollIntoViewIfNeeded();
        const t0 = Date.now();
        await revise.click();
        await page.getByRole("heading", { level: 1, name: "Revision" }).waitFor({ timeout: 20_000 });
        entry.revisionMs = Date.now() - t0;
        entry.pressesToRecord = 1;
        entry.pressesToRevision = 1;
        out.interactions[`established-${suffix}`] = entry;
        await openHome(page);

        // Daily Capture opened from Home.
        await record.click();
        await page.getByRole("dialog", { name: "Daily Capture", exact: true }).waitFor();
        await sleep(900);
        await shot(page, `05-capture-from-home-${suffix}`);
        await page.keyboard.press("Escape");
        await page.getByRole("dialog", { name: "Daily Capture", exact: true }).waitFor({ state: "detached" });
        await sleep(400);
        // Clickable and scrollable again after the dialog: the invisible-dialog regression.
        out.checks[`after-capture-${suffix}`] = await page.evaluate(() => {
          const main = document.querySelector("main");
          const b = document.querySelector("main [data-genesis-primary]")?.getBoundingClientRect();
          const hit = b ? document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2) : null;
          return { primaryHit: Boolean(hit?.closest("[data-genesis-primary]")), scrollable: main.scrollHeight > main.clientHeight, inert: Boolean(document.querySelector("main[inert], [inert] main")) };
        });

        // The parts, one by one.
        await shot(page, `06-next-step-${suffix}`, { target: page.locator("[data-genesis-next]").first() });
        const others = page.getByRole("button", { name: /^(Other suggestions|Suggestions)/ });
        if (await others.count()) {
          await others.first().click();
          await sleep(400);
          await shot(page, `06b-other-suggestions-${suffix}`, { target: page.locator("[data-genesis-next]").first() });
          await others.first().click();
        }
        const before = await page.locator("[data-genesis-next]").getAttribute("data-genesis-next");
        await page.getByRole("button", { name: "Not now" }).click();
        await waitFor("the next step to change", async () => (await page.locator("[data-genesis-next]").getAttribute("data-genesis-next")) !== before, 5000);
        await sleep(500);
        await shot(page, `06c-not-now-${suffix}`, { target: page.locator("[data-genesis-next]").first() });
        out.checks[`not-now-${suffix}`] = { from: before, to: await page.locator("[data-genesis-next]").getAttribute("data-genesis-next") };

        await page.locator("#genesis-today").scrollIntoViewIfNeeded();
        await sleep(400);
        await shot(page, `07-today-${suffix}`, { target: page.locator("#genesis-today") });
        await page.locator("#genesis-growth").scrollIntoViewIfNeeded();
        await sleep(600);
        await shot(page, `08-growth-${suffix}`, { target: page.locator("#genesis-growth") });
        await page.getByRole("button", { name: "More insights" }).click();
        await page.locator("[data-genesis-insights]").waitFor({ timeout: 15_000 });
        await sleep(1500);
        await shot(page, `09-insights-${suffix}`, { full: true });
      }
      await ctx.close();
      console.log("done");
    }
    process.stdout.write(`• 04-demo ${suffix} … `);
    const { ctx, page } = await home(browser, opts, "demo");
    await record(page, `04-demo-${suffix}`);
    await ctx.close();
    console.log("done");
  }
  // The sidebar collapsed, and the narrower docked width.
  for (const [w, name] of [
    [1440, "10-sidebar-collapsed-1440"],
    [1280, "10-sidebar-docked-1280"],
  ]) {
    const { ctx, page } = await home(browser, { viewport: { width: w, height: 900 } }, "established");
    if (name.includes("collapsed")) {
      await page.evaluate(() => localStorage.setItem("upsc-chronicle-sidebar", "1"));
      await page.reload();
      await openHome(page);
      await sleep(900);
    }
    await record(page, name);
    await ctx.close();
  }
  // A long name and a long exam title.
  for (const [suffix, opts] of [
    ["desktop", DESKTOP],
    ["phone", { ...PHONE, viewport: { width: 320, height: 640 } }],
  ]) {
    const { ctx, page } = await home(browser, opts, "established", {
      account: { name: "Venkatanarasimharajuvaripeta Subrahmanyam", profile: { targetExam: "UPSC Civil Services Examination 2027 (Preliminary and Main)", mission: "To serve in the district where I grew up, and to make its schools the reason children stay." } },
    });
    await record(page, `11-long-name-${suffix}`);
    await ctx.close();
  }
}

/* ── the time of day ─────────────────────────────────────────── */

async function phases(browser) {
  for (const [suffix, opts] of [
    ["desktop", DESKTOP],
    ["phone", PHONE],
  ]) {
    for (const [phase, hour] of Object.entries(HOURS)) {
      const { ctx, page } = await home(browser, opts, "demo", { time: at(hour) });
      await shot(page, `phases/${phase}-${suffix}`);
      if (suffix === "desktop") await shot(page, `phases/${phase}-hero`, { target: hero(page) });
      out.checks[`phase-${phase}-${suffix}`] = { phase: await page.locator("[data-genesis]").getAttribute("data-phase"), next: await page.locator("[data-genesis-next]").getAttribute("data-genesis-next").catch(() => null) };
      await ctx.close();
    }
  }
}

/* ── the exam ────────────────────────────────────────────────── */

async function exam(browser) {
  const today = new Date();
  const shift = (n) => {
    const d = new Date(today);
    d.setDate(d.getDate() + n);
    return toISODate(d);
  };
  for (const [name, examDate] of [
    ["approaching", shift(9)],
    ["day", shift(0)],
    ["passed", shift(-12)],
    ["missing", ""],
  ]) {
    for (const [suffix, opts] of [
      ["desktop", DESKTOP],
      ["phone", PHONE],
    ]) {
      const { ctx, page } = await home(browser, opts, "established", { account: { profile: { examDate } } });
      await shot(page, `exam/${name}-${suffix}`, { target: hero(page) });
      await ctx.close();
    }
  }
}

/* ── themes ──────────────────────────────────────────────────── */

const MODE = { lavender: "lavender", light: "light", dark: "dark", crimson: "crimson-liquid-glass" };

async function themes(browser) {
  for (const [id] of THEMES) {
    for (const [suffix, opts] of [
      ["desktop", DESKTOP],
      ["phone", PHONE],
    ]) {
      for (const reduced of [false, true]) {
        if (reduced && suffix === "phone" && id !== "crimson") continue;
        const { ctx, page } = await home(browser, opts, "established", { account: { themeMode: MODE[id], reduceTransparency: reduced } });
        const name = `themes/${id}${reduced ? "-reduced-transparency" : ""}-${suffix}`;
        await shot(page, name);
        if (!reduced && suffix === "desktop") await shot(page, `${name}-full`, { full: true });
        out.themes[name] = { fit: await fits(page), surface: await page.evaluate(() => document.documentElement.dataset.surface) };
        await ctx.close();
      }
    }
  }
  // Dark at night and Crimson at dawn, in the demo (the clock set for it).
  for (const [theme, phase] of [
    ["Dark", "night"],
    ["Crimson Liquid Glass", "dawn"],
    ["Light", "evening"],
  ]) {
    const { ctx, page } = await home(browser, DESKTOP, "demo", { time: at(HOURS[phase]) });
    await pickTheme(page, theme);
    await openHome(page);
    await sleep(1600);
    await shot(page, `themes/${theme.split(" ")[0].toLowerCase()}-${phase}-hero`, { target: hero(page) });
    await ctx.close();
  }
}

/* ── widths ──────────────────────────────────────────────────── */

async function widths(browser) {
  const { ctx, page } = await home(browser, DESKTOP, "established");
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: width < 768 ? 800 : 900 });
    await page.reload();
    await openHome(page);
    await sleep(900);
    await shot(page, `widths/${width}`);
    const m = await homeMetrics(page);
    out.widths[width] = { fit: await fits(page), screens: m.screens, primaryScreens: await screensDown(page, primary(page)) };
  }
  for (const [w, h] of [
    [844, 390],
    [320, 568],
  ]) {
    await page.setViewportSize({ width: w, height: h });
    await page.reload();
    await openHome(page);
    await sleep(900);
    await shot(page, `widths/${w}x${h}`);
    out.widths[`${w}x${h}`] = { fit: await fits(page), primaryScreens: await screensDown(page, primary(page)) };
  }
  await ctx.close();
}

/* ── flows: a moment lighting, the walkthrough, offline, the calm states ── */

async function fillCapture(page, hours = "2.5", { keepSubject = false } = {}) {
  const capture = page.getByRole("dialog", { name: "Daily Capture", exact: true });
  await capture.waitFor();
  const first = capture.getByLabel("Subject 1", { exact: true });
  if (!(await first.count())) await capture.getByRole("button", { name: /Add a subject/ }).first().click();
  const h = capture.getByLabel("Hours for subject 1", { exact: true });
  if (keepSubject) {
    // An entry already there: more hours on its first subject, nothing else changed.
    await h.fill(String((Number(await h.inputValue()) || 0) + Number(hours)));
  } else {
    await first.selectOption({ label: "Polity & Governance" });
    await h.fill(hours);
  }
  await capture.getByRole("button", { name: "Save All Changes", exact: true }).click();
  await capture.waitFor({ state: "detached", timeout: 15_000 });
  const party = page.getByRole("dialog", { name: "Day accomplished" });
  if (await party.waitFor({ timeout: 2500 }).then(() => true, () => false)) {
    await party.getByRole("button", { name: "Keep going" }).click();
    await party.waitFor({ state: "detached" });
  }
}

async function flows(browser) {
  // A first study session recorded from a new Home: the first Moment of Progress lights once.
  for (const [suffix, opts] of [
    ["desktop", DESKTOP],
    ["phone", PHONE],
  ]) {
    const { ctx, page } = await home(browser, { ...opts, reducedMotion: "no-preference" }, "fresh");
    await primary(page).click();
    await fillCapture(page);
    await page.locator("[data-kind='first-entry'][data-fresh]").waitFor({ timeout: 10_000 });
    const item = page.locator("[data-kind='first-entry']");
    await item.scrollIntoViewIfNeeded();
    await page.locator("[data-kind='first-entry'][data-lit]").waitFor({ timeout: 8000 });
    // The checkpoint lighting, frame by frame, from the moment it's seen.
    let last = 0;
    for (const ms of [80, 400, 900, 1700]) {
      await sleep(ms - last);
      last = ms;
      await item.screenshot({ path: join(root, "docs/genesis/evidence/after", `12-moment-${String(ms).padStart(4, "0")}ms-${suffix}.png`) });
    }
    await page.locator("main").evaluate((m) => m.scrollTo({ top: 0 }));
    await sleep(500);
    await shot(page, `12-after-first-entry-${suffix}`);
    out.checks[`first-entry-${suffix}`] = {
      stage: await page.locator("[data-genesis]").getAttribute("data-stage"),
      next: await page.locator("[data-genesis-next]").getAttribute("data-genesis-next").catch(() => null),
    };
    // Back on Home again: no replay.
    await page.goto(`${APP}/journal/history`);
    await page.locator("main h1").first().waitFor();
    await openHome(page);
    out.checks[`moment-replayed-${suffix}`] = await page.locator("[data-fresh]").count();
    await ctx.close();
  }

  // Offline: Home from the service worker, and More insights from what was fetched while idle.
  try {
    const ctx = await newContext(browser, { ...DESKTOP, serviceWorkers: "allow" });
    const page = await ctx.newPage();
    const who = await account("established");
    await signIn(page, who);
    await openHome(page);
    await sleep(6500);
    await page.reload();
    await openHome(page);
    await sleep(3000);
    await ctx.setOffline(true);
    await page.reload();
    await openHome(page);
    await page.getByRole("button", { name: "More insights" }).click();
    const opened = await page.locator("[data-genesis-insights]").waitFor({ timeout: 10_000 }).then(() => true, () => false);
    await sleep(800);
    await shot(page, "14-offline-desktop");
    out.checks.offline = { home: (await primary(page).count()) > 0, insights: opened };
    await ctx.close();
  } catch (e) {
    out.checks.offline = { error: String(e.message ?? e).split("\n")[0] };
  }

  // The calm states: nothing to do in the afternoon, and the day done at night (a time zone where it is that hour).
  for (const [range, name] of [
    [[13, 17], "15-clear"],
    [[21, 24], "15-night-rest"],
  ]) {
    const z = zoneFor(...range);
    const ctx = await newContext(browser, { ...DESKTOP, timezoneId: z.zone });
    const page = await ctx.newPage();
    const who = await account("calm", { now: z.now });
    await signIn(page, who);
    await openHome(page);
    await sleep(1200);
    await shot(page, `${name}-desktop`, { target: hero(page) });
    out.checks[name] = await page.locator("[data-genesis-next]").getAttribute("data-genesis-next");
    await ctx.close();
  }
}

/* ── the walkthrough on Home, and what it leaves behind ─────────── */

async function walkthrough(browser) {
  // The walkthrough, on a phone and a computer.
  for (const [suffix, opts] of [
    ["desktop", DESKTOP],
    ["phone", PHONE],
  ]) {
    const { ctx, page } = await home(browser, opts, "established");
    const before = await page.evaluate((id) => localStorage.getItem(`upsc-chronicle-store:${id}`), page.who.id);
    await page.locator("main").getByRole("button", { name: /^How to fill the form on this page/ }).click();
    const walk = page.locator(".walk-root").first();
    await walk.waitFor();
    await walk.getByRole("button", { name: "Pause" }).click();
    for (let step = 1; step <= 9; step++) {
      await sleep(900);
      if ([1, 2, 3, 4, 5, 6].includes(step)) await shot(page, `13-walkthrough-${step}-${suffix}`);
      const next = walk.getByRole("button", { name: /^Next/ });
      if (!(await next.isVisible())) break;
      await next.click();
    }
    await page.keyboard.press("Escape");
    await walk.waitFor({ state: "detached" });
    const after = await page.evaluate((id) => localStorage.getItem(`upsc-chronicle-store:${id}`), page.who.id);
    // The walkthrough's own progress record and the sync bookkeeping it moves are expected to change; nothing else may.
    const strip = (raw) => {
      const s = JSON.parse(raw).state;
      delete s.profile.walkthroughs;
      delete s._sync;
      return JSON.stringify({ ...s, profile: s.profile });
    };
    out.checks[`walkthrough-isolated-${suffix}`] = strip(before) === strip(after);
    await ctx.close();
  }

}

/* ── recordings ──────────────────────────────────────────────── */

async function video(browser) {
  const dir = join(root, "docs/genesis/evidence/recordings");
  mkdirSync(dir, { recursive: true });
  const film = async (name, opts, run) => {
    const ctx = await newContext(browser, { ...opts, reducedMotion: "no-preference", recordVideo: { dir, size: opts.viewport } });
    const page = await ctx.newPage();
    await run(page);
    const v = page.video();
    await ctx.close();
    renameSync(await v.path(), join(dir, `${name}.webm`));
  };
  // A: first-time user. Home, the step, the first session, back on Home, the progress.
  for (const [suffix, opts] of [
    ["desktop", DESKTOP],
    ["phone", PHONE],
  ]) {
    await film(`workflow-a-first-time-${suffix}`, opts, async (page) => {
      const who = await account("fresh");
      await signIn(page, who);
      await openHome(page);
      await sleep(2500);
      await primary(page).click();
      await sleep(800);
      await fillCapture(page);
      await sleep(1500);
      await page.locator("#genesis-growth").scrollIntoViewIfNeeded();
      await sleep(2500);
      await page.locator("main").evaluate((m) => m.scrollTo({ top: 0, behavior: "smooth" }));
      await sleep(2000);
    });
  }
  // B: established user. Today's priorities, the recommended work, recorded, back on Home updated.
  await film("workflow-b-established-desktop", DESKTOP, async (page) => {
    const who = await account("established");
    await signIn(page, who);
    await openHome(page);
    await sleep(2000);
    await page.locator("#genesis-today").scrollIntoViewIfNeeded();
    await sleep(1500);
    const check = page.locator('main button[aria-label^="Mark "][aria-label$=" as done today"]').first();
    if (await check.count()) {
      await check.click();
      await sleep(1500);
    }
    await page.locator("main").evaluate((m) => m.scrollTo({ top: 0, behavior: "smooth" }));
    await sleep(1200);
    await page.getByRole("button", { name: /^(Record study|Add to today)$/ }).first().click();
    await fillCapture(page, "1.5", { keepSubject: true });
    await sleep(2500);
    await page.locator("#genesis-growth").scrollIntoViewIfNeeded();
    await sleep(2000);
  });
  // C: the living Home. The hours of a day in the demo, then the themes.
  await film("workflow-c-living-desktop", DESKTOP, async (page) => {
    await page.clock.install({ time: at(5, 58) });
    await enterDemo(page);
    await hideDemoGuide(page);
    await openHome(page);
    await sleep(2200);
    for (const hour of [7, 12, 17, 21]) {
      await page.clock.setSystemTime(at(hour, 0, 5));
      await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
      await sleep(3000);
    }
    for (const theme of ["Light", "Dark", "Crimson Liquid Glass", "Lavender"]) {
      await pickTheme(page, theme);
      await sleep(1800);
    }
  });
}

/** Focus Mode on for signed-in accounts, as the owner switches it on (tests/e2e/focus.e2e.mjs does the same). */
async function enableFocusControl() {
  await fetch(`${MOCK}/__mock/sql`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ sql: "insert into public.platform_settings (key, value) values ('focus_enabled', 'true'::jsonb) on conflict (key) do update set value = excluded.value" }),
  });
}

async function main() {
  mkdirSync(join(root, "docs/genesis/evidence/after"), { recursive: true });
  await serve();
  await enableFocusControl();
  const browser = await chromium.launch();
  try {
    out.errors = {};
    for (const [name, run] of Object.entries({ states, phases, exam, themes, widths, flows, walkthrough, video })) {
      if (!ONLY.has(name)) continue;
      process.stdout.write(`== ${name}\n`);
      try {
        await run(browser);
      } catch (e) {
        // One part failing is recorded and the rest still runs.
        out.errors[name] = String(e.message ?? e).split("\n")[0];
        console.log(`   ${name} failed: ${out.errors[name]}`);
      }
    }
  } finally {
    writeFileSync(OUT, JSON.stringify(out, null, 2) + "\n");
    await browser.close();
    stopAll();
  }
}

main().catch((e) => {
  console.error(e);
  stopAll();
  process.exit(1);
});
