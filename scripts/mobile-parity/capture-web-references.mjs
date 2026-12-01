#!/usr/bin/env node
/*
 * Web reference screenshots for the native app's parity work.
 *
 * Captures the approved web app, signed in to the demo's sample account,
 * with the clock fixed, so every run shows the same dates and numbers:
 *   phone   390 x 844 at 2x, Light, Dark and Lavender: every app page, the
 *           pages scrolled, Daily Capture's four sections, the drawer and the
 *           overlays; reduced transparency for the shell, Home and Capture;
 *           the signed-out welcome and sign-in screens, in Lavender
 *   tablet  820 x 1180 and desktop 1440 x 900, Lavender: every app page
 *
 * The demo's own bar and guide are hidden, so pages look as they do in a
 * real account. Nothing is saved: the demo never writes.
 *
 * Needs a production build made against the mock backend (the e2e build):
 *   env $(node scripts/mock-supabase.mjs --print-env | xargs) MOCK_APP_URL=http://localhost:3100 npx next build
 * Then:
 *   node scripts/mobile-parity/capture-web-references.mjs [--clean] [--only phone|tablet|desktop|auth]
 *        [--theme lavender,light,dark] [--routes /dashboard,/goals]
 *
 * Writes JPEGs and manifest.json to docs/mobile-revised/evidence/web/. Each run
 * adds to the library and replaces the images it takes again; --clean removes
 * the images first (README.md stays). Which images git keeps is decided by
 * docs/mobile-revised/evidence/.gitignore.
 */
import { spawn, execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync, rmSync, statSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const OUT = join(root, "docs", "mobile-revised", "evidence", "web");
const APP = "http://localhost:3100";
const TIME = "2026-12-01T10:00:00+05:30"; // a Tuesday, mid-morning in India
const TIMEZONE = "Asia/Kolkata";
const QUALITY = 78;

const arg = (name) => {
  const i = process.argv.indexOf(name);
  return i > -1 ? process.argv[i + 1] : undefined;
};
const ONLY = arg("--only");
const ROUTE_FILTER = arg("--routes")?.split(",");
const THEME_FILTER = arg("--theme")?.split(",");

const THEMES = [
  { id: "lavender", surface: "lavender" },
  { id: "light", surface: "white" },
  { id: "dark", surface: "black" },
];
const PHONE_THEMES = THEMES.filter((t) => !THEME_FILTER || THEME_FILTER.includes(t.id));

const ROUTES = [
  "/dashboard", "/roadmap", "/goals", "/habits", "/wellbeing", "/wellbeing/sleep", "/wellbeing/running",
  "/wellbeing/weight", "/wellbeing/screen", "/journal", "/journal/history", "/mocks", "/mistakes",
  "/current-affairs", "/coach", "/revision", "/subjects", "/books", "/knowledge-graph", "/diary", "/heatmap",
  "/performance-review", "/announcements", "/settings",
].filter((r) => !ROUTE_FILTER || ROUTE_FILTER.includes(r));

const DEVICES = {
  phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  tablet: { viewport: { width: 820, height: 1180 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true },
  desktop: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 },
};

// Pages long enough to need more than one screen on a phone, captured screen by screen.
const SCROLLED = new Set(["/dashboard", "/wellbeing", "/goals", "/habits", "/roadmap", "/mocks", "/revision", "/subjects"]);

const HIDE_DEMO = `
  [role="region"][aria-label="Demo"], aside[aria-label="Demo guide"] { display: none !important; }
`;

const manifest = [];
const failures = [];
const kids = [];

function slug(route) {
  return route === "/" ? "root" : route.slice(1).replaceAll("/", "__");
}

const mockEnv = Object.fromEntries(
  execFileSync("node", ["scripts/mock-supabase.mjs", "--print-env"], { cwd: root, encoding: "utf8" })
    .trim().split("\n").map((l) => l.split(/=(.*)/s).slice(0, 2)),
);
const env = { ...process.env, ...mockEnv, NEXT_TELEMETRY_DISABLED: "1", MOCK_APP_URL: APP };

function start(cmd, args, ready) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { cwd: root, env, stdio: ["ignore", "pipe", "pipe"] });
    kids.push(child);
    let buffer = "";
    const onData = (d) => { buffer += d; if (buffer.includes(ready)) resolve(child); };
    child.stdout.on("data", onData);
    child.stderr.on("data", onData);
    child.on("exit", (code) => reject(new Error(`${cmd} exited ${code}`)));
  });
}

async function settle(page) {
  await page.getByRole("heading", { level: 1 }).first().waitFor({ timeout: 20_000 }).catch(() => {});
  const hide = page.getByRole("button", { name: "Hide the guide" });
  if (await hide.count()) await hide.first().click({ timeout: 3_000 }).catch(() => {});
  // The pointer would rest where that button was and hover whatever lands
  // under it (a card's lift, a chart's tooltip), which a phone never shows.
  await page.mouse.move(0, 0);
  await page.addStyleTag({ content: HIDE_DEMO });
  await page.waitForTimeout(700);
}

async function applyTheme(page, theme, reduced) {
  await page.evaluate(({ surface, id, reduced }) => {
    const d = document.documentElement;
    d.setAttribute("data-surface", surface);
    d.setAttribute("data-theme-mode", id);
    if (reduced) d.setAttribute("data-transparency", "reduced");
    else d.removeAttribute("data-transparency");
  }, { surface: theme.surface, id: theme.id, reduced });
  await page.waitForTimeout(450);
}

async function shot(page, { device, theme, name, route, state, reduced = false }) {
  const dir = join(OUT, device, reduced ? `${theme.id}-reduced` : theme.id);
  mkdirSync(dir, { recursive: true });
  const file = join(dir, `${name}.jpg`);
  await page.screenshot({ path: file, type: "jpeg", quality: QUALITY });
  manifest.push({
    file: relative(OUT, file), device, theme: theme.id, reducedTransparency: reduced, route, state,
    bytes: statSync(file).size,
  });
}

/** Screens through a scrolling element: the page's stage, or a dialog's body. */
async function scrollShots(page, scroller, meta) {
  const { scrollHeight, clientHeight } = await scroller.evaluate((el) => ({ scrollHeight: el.scrollHeight, clientHeight: el.clientHeight }));
  const step = Math.max(200, clientHeight - 140);
  const count = Math.min(8, Math.ceil((scrollHeight - clientHeight) / step) + 1);
  for (let i = 0; i < count; i += 1) {
    await scroller.evaluate((el, top) => el.scrollTo({ top, behavior: "instant" }), i * step);
    await page.waitForTimeout(350);
    await shot(page, { ...meta, name: `${meta.name}--${String(i + 1).padStart(2, "0")}`, state: `${meta.state}, screen ${i + 1} of ${count}` });
  }
  await scroller.evaluate((el) => el.scrollTo({ top: 0, behavior: "instant" }));
}

async function scrollableIn(locator) {
  const handle = await locator.evaluateHandle((rootEl) => {
    const all = [rootEl, ...rootEl.querySelectorAll("*")];
    return all.find((el) => {
      const s = getComputedStyle(el);
      return /(auto|scroll)/.test(s.overflowY) && el.scrollHeight > el.clientHeight + 8;
    }) ?? rootEl;
  });
  return handle.asElement();
}

async function attempt(label, fn) {
  try {
    await fn();
  } catch (error) {
    failures.push({ label, error: String(error?.message ?? error).split("\n")[0] });
    console.log(`  ! ${label}: ${String(error?.message ?? error).split("\n")[0]}`);
  }
}

async function newPage(browser, device) {
  const context = await browser.newContext({
    ...DEVICES[device], timezoneId: TIMEZONE, locale: "en-IN", reducedMotion: "reduce", colorScheme: "light",
  });
  await context.addInitScript(() => { try { sessionStorage.setItem("doordie-demo", "1"); } catch {} });
  const page = await context.newPage();
  await page.clock.setFixedTime(new Date(TIME));
  return { context, page };
}

async function phonePass(browser, theme) {
  const { context, page } = await newPage(browser, "phone");
  for (const route of ROUTES) {
    await attempt(`phone ${theme.id} ${route}`, async () => {
      await page.goto(`${APP}${route}`);
      await settle(page);
      await applyTheme(page, theme, false);
      const meta = { device: "phone", theme, route, name: slug(route), state: "page" };
      if (SCROLLED.has(route)) await scrollShots(page, page.locator("main.app-stage"), meta);
      else await shot(page, meta);
    });
  }

  // The drawer, in a fresh browser context on Home (see the overlays below).
  {
    const fresh = await newPage(browser, "phone");
    await attempt(`phone ${theme.id} drawer`, async () => {
      const pg = fresh.page;
      await pg.goto(`${APP}/dashboard`);
      await settle(pg);
      await applyTheme(pg, theme, false);
      await pg.getByRole("button", { name: "Open menu" }).click();
      await pg.locator("#app-sidebar").waitFor();
      await pg.waitForTimeout(700);
      await shot(pg, { device: "phone", theme, route: "/dashboard", name: "overlay-drawer", state: "drawer open" });
      const nav = pg.locator("#app-sidebar nav[aria-label='Main']");
      await nav.evaluate((el) => el.scrollTo({ top: el.scrollHeight, behavior: "instant" }));
      await pg.waitForTimeout(300);
      await shot(pg, { device: "phone", theme, route: "/dashboard", name: "overlay-drawer-end", state: "drawer open, scrolled to the end" });
    });
    await fresh.context.close();
  }

  // The overlays, each in a fresh browser context on Home, as Capture's
  // sections are. Taken after the page pass, in the same tab, the first runs
  // of 1 December 2026 filed Home itself under Appearance, search and the
  // account menu, and drew the drawer without its scrim. Each one now fails
  // unless its dialog is on screen.
  const overlays = [
    {
      name: "overlay-appearance", state: "Appearance", dialog: { name: "Appearance" },
      open: async (pg) => {
        await pg.getByRole("button", { name: "Open menu" }).click();
        await pg.locator("#app-sidebar").waitFor();
        await pg.getByRole("button", { name: "Appearance" }).click();
      },
    },
    // The palette is a panel with a search box, not a dialog.
    { name: "overlay-search", state: "command palette", find: (pg) => pg.getByLabel("Search pages"), open: (pg) => pg.getByRole("button", { name: "Search", exact: true }).click() },
    { name: "overlay-account-menu", state: "account menu", dialog: { name: "Account" }, open: (pg) => pg.getByRole("button", { name: /^Account: / }).click() },
    {
      name: "overlay-notifications", state: "notification centre", dialog: { name: /notification/i },
      open: (pg) => pg.locator("header").getByRole("button", { name: /notification/i }).first().click(),
    },
  ];
  for (const o of overlays) {
    const fresh = await newPage(browser, "phone");
    await attempt(`phone ${theme.id} ${o.state}`, async () => {
      const pg = fresh.page;
      await pg.goto(`${APP}/dashboard`);
      await settle(pg);
      await applyTheme(pg, theme, false);
      await o.open(pg);
      const dialog = o.find ? o.find(pg) : pg.getByRole("dialog", o.dialog).last();
      await dialog.waitFor({ timeout: 10_000 });
      await pg.waitForTimeout(700);
      const box = await dialog.boundingBox();
      if (!box || box.height < 20 || !(await dialog.isVisible())) throw new Error(`${o.state} isn't on screen`);
      await shot(pg, { device: "phone", theme, route: "/dashboard", name: o.name, state: o.state });
    });
    await fresh.context.close();
  }

  // Daily Capture, section by section, opened the way a deep link opens it,
  // each in a fresh browser context: after the overlays above, the sheet
  // didn't stay open for every section.
  for (const [section, label] of [["day", "Study"], ["life", "Life"], ["goals", "Goals"], ["habit", "Habits"]]) {
    const fresh = await newPage(browser, "phone");
    await attempt(`phone ${theme.id} capture ${section}`, async () => {
      const page = fresh.page;
      await page.goto(`${APP}/journal?section=${section}`);
      const dialog = page.getByRole("dialog", { name: "Daily Capture", exact: true });
      await dialog.waitFor({ timeout: 20_000 });
      await settle(page);
      await applyTheme(page, theme, false);
      await page.getByRole("tab", { name: label }).waitFor();
      // A run on 1 December 2026 photographed the Journal page behind a sheet
      // that had closed: fail loudly instead of filing the wrong picture.
      if (!(await dialog.isVisible())) throw new Error("Daily Capture closed before its screenshots were taken");
      const scroller = await scrollableIn(dialog);
      await scrollShots(page, scroller, { device: "phone", theme, route: `/journal?section=${section}`, name: `capture-${section}`, state: `Daily Capture, ${label}` });
    });
    await fresh.context.close();
  }

  // Reduced transparency: the shell on Home, the drawer and Capture.
  await attempt(`phone ${theme.id} reduced`, async () => {
    await page.goto(`${APP}/dashboard`);
    await settle(page);
    await applyTheme(page, theme, true);
    await shot(page, { device: "phone", theme, route: "/dashboard", name: "dashboard", state: "page", reduced: true });
    await page.getByRole("button", { name: "Open menu" }).click();
    await page.waitForTimeout(700);
    await shot(page, { device: "phone", theme, route: "/dashboard", name: "overlay-drawer", state: "drawer open", reduced: true });
    await page.goto(`${APP}/journal?section=day`);
    await page.getByRole("dialog", { name: "Daily Capture", exact: true }).waitFor({ timeout: 20_000 });
    await settle(page);
    await applyTheme(page, theme, true);
    await shot(page, { device: "phone", theme, route: "/journal?section=day", name: "capture-day", state: "Daily Capture, Study", reduced: true });
  });
  await context.close();
}

/** The signed-out screens the native app copies: welcome and sign-in, in Lavender (signed out, the default look). */
async function authPass(browser) {
  const theme = THEMES[0];
  const context = await browser.newContext({ ...DEVICES.phone, timezoneId: TIMEZONE, locale: "en-IN", reducedMotion: "reduce", colorScheme: "light" });
  const page = await context.newPage();
  await page.clock.setFixedTime(new Date(TIME));
  for (const [route, name, text] of [["/welcome", "welcome", "A personal operating system"], ["/login", "login", "Welcome back"]]) {
    await attempt(`phone ${theme.id} ${route}`, async () => {
      await page.goto(`${APP}${route}`);
      await page.getByText(text).first().waitFor({ timeout: 20_000 });
      await page.mouse.move(0, 0);
      await page.waitForTimeout(700);
      await shot(page, { device: "phone", theme, route, name, state: "signed out" });
    });
  }
  await context.close();
}

async function widePass(browser, device) {
  const theme = THEMES[0];
  const { context, page } = await newPage(browser, device);
  for (const route of ROUTES) {
    await attempt(`${device} ${route}`, async () => {
      await page.goto(`${APP}${route}`);
      await settle(page);
      await applyTheme(page, theme, false);
      await shot(page, { device, theme, route, name: slug(route), state: "page" });
    });
  }
  await attempt(`${device} capture`, async () => {
    await page.goto(`${APP}/journal?section=day`);
    await page.getByRole("dialog", { name: "Daily Capture", exact: true }).waitFor({ timeout: 20_000 });
    await settle(page);
    await applyTheme(page, theme, false);
    await shot(page, { device, theme, route: "/journal?section=day", name: "capture-day", state: "Daily Capture, Study" });
  });
  await context.close();
}

try {
  // Runs add to the library; --clean starts it again. Only the image folders
  // go: README.md and manifest.json beside them are kept.
  // (The manifest drops entries whose images are gone when it is rewritten.)
  if (process.argv.includes("--clean")) {
    for (const device of Object.keys(DEVICES)) rmSync(join(OUT, device), { recursive: true, force: true });
  }
  mkdirSync(OUT, { recursive: true });
  await start("node", ["scripts/mock-supabase.mjs"], "Mock Supabase on");
  await start(process.execPath, ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", "3100"], "Ready");
  const browser = await chromium.launch();
  if (!ONLY || ONLY === "phone") for (const theme of PHONE_THEMES) { console.log(`phone, ${theme.id}`); await phonePass(browser, theme); }
  if (!ONLY || ONLY === "phone" || ONLY === "auth") { console.log("phone, signed out"); await authPass(browser); }
  if (!ONLY || ONLY === "tablet") { console.log("tablet"); await widePass(browser, "tablet"); }
  if (!ONLY || ONLY === "desktop") { console.log("desktop"); await widePass(browser, "desktop"); }
  await browser.close();
} finally {
  for (const child of kids) child.kill();
}

// Merge with what earlier runs captured: this run's images replace theirs.
const manifestFile = join(OUT, "manifest.json");
let earlier = [];
try { earlier = JSON.parse(readFileSync(manifestFile, "utf8")).images ?? []; } catch {}
const fresh = new Set(manifest.map((m) => m.file));
const images = [...earlier.filter((m) => !fresh.has(m.file) && existsSync(join(OUT, m.file))), ...manifest]
  .sort((a, b) => a.file.localeCompare(b.file));
const commit = execFileSync("git", ["rev-parse", "HEAD"], { cwd: root, encoding: "utf8" }).trim();
writeFileSync(manifestFile, `${JSON.stringify({
  baseline: commit, clock: TIME, timezone: TIMEZONE, account: "demo sample account (made-up data)",
  devices: DEVICES, images,
}, null, 2)}\n`);
const total = images.reduce((sum, m) => sum + m.bytes, 0);
console.log(`\nThis run: ${manifest.length} images, ${failures.length} failures. Library: ${images.length} images, ${(total / 1048576).toFixed(1)} MB`);
for (const f of failures) console.log(`  ${f.label}: ${f.error}`);
process.exit(failures.length ? 1 : 0);
