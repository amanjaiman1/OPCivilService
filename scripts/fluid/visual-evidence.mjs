#!/usr/bin/env node
/**
 * Project FLUID's visual evidence, from real Chromium renders of a production
 * build against the local mock Supabase (test accounts, synthetic data):
 *
 *   • the start-up screen, as the server sends it and before any script has
 *     run, in the four themes, on a computer and a phone, at nine widths, a
 *     short laptop and a phone on its side, with the swell's full reach
 *     measured against the window and the name below it;
 *   • Reduce motion, Reduce transparency and lite graphics;
 *   • recordings of two full ripple cycles;
 *   • Three-Body at its four sizes in each theme, its timing read back from
 *     the browser, and in place: a slow page change on a computer and a
 *     phone, a page waiting for its code, an admin page change, the admin
 *     refresh, Popup Studio's list, a Data Guardian look-up, Daily Capture's
 *     Save, the sign-in button and an attachment being prepared.
 *
 *     node scripts/fluid/visual-evidence.mjs   # after npm run test:e2e:loaders built against the mock
 *
 * Writes docs/fluid/evidence/ (JPEG stills, WebM recordings, measurements.json).
 */
import { spawn, execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const out = join(root, "docs/fluid/evidence");
const recordings = join(out, "recordings");
mkdirSync(recordings, { recursive: true });
const APP = "http://localhost:3100";
const MOCK = "http://localhost:54321";
const PASSWORD = `Evidence-${Date.now()}!`;
const RUN = Date.now().toString(36);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const THEMES = { lavender: "Lavender", light: "Light", dark: "Dark", "crimson-liquid-glass": "Crimson Liquid Glass" };
const measurements = { startup: {}, widths: [], threeBody: {} };

const mockEnv = Object.fromEntries(
  execFileSync("node", ["scripts/mock-supabase.mjs", "--print-env"], { cwd: root, encoding: "utf8" }).trim().split("\n").map((l) => l.split(/=(.*)/s).slice(0, 2)),
);
const env = { ...process.env, ...mockEnv, NEXT_TELEMETRY_DISABLED: "1", MOCK_APP_URL: APP };
const ANON = mockEnv.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const children = [];
function start(args, ready) {
  return new Promise((resolve, reject) => {
    const child = spawn(args[0], args.slice(1), { cwd: root, env, stdio: ["ignore", "pipe", "pipe"] });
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

async function signUp(name, email) {
  const res = await fetch(`${MOCK}/auth/v1/signup`, {
    method: "POST",
    headers: { "content-type": "application/json", apikey: ANON },
    body: JSON.stringify({ email, password: PASSWORD, data: { name } }),
  });
  const j = await res.json();
  return { email, id: j.user.id };
}
async function sql(query) {
  await fetch(`${MOCK}/__mock/sql`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ sql: query }) });
}
function bootstrapSql(userId) {
  const guide = readFileSync(join(root, "docs/ADMIN_SETUP.md"), "utf8");
  const block = /<!-- bootstrap-sql:start -->\s*```sql\n([\s\S]*?)```\s*<!-- bootstrap-sql:end -->/.exec(guide)[1];
  return block.replaceAll("00000000-0000-0000-0000-000000000000", userId);
}
async function context(browser, opts = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, serviceWorkers: "block", ...opts });
  await ctx.addInitScript(() => {
    try {
      localStorage.setItem("doordie:walkthrough:auto", "off");
    } catch {}
  });
  return ctx;
}
async function signIn(page, email) {
  await page.goto(`${APP}/login`);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  const field = page.getByLabel("What should we call you?");
  if (await field.waitFor({ timeout: 8000 }).then(() => true, () => false)) {
    await page.getByRole("button", { name: "Continue" }).click();
    await page.getByText("Which attempt are you preparing for?").waitFor();
    await page.getByRole("button", { name: "Continue" }).click();
    await page.getByRole("button", { name: "Start my chronicle" }).click();
  }
  const prompt = page.getByTestId("sleep-prompt");
  if (await prompt.waitFor({ timeout: 4000 }).then(() => true, () => false)) await prompt.getByRole("button", { name: "Skip for today" }).click();
}
const shot = (page, name, opts = {}) => page.screenshot({ path: join(out, `${name}.jpg`), type: "jpeg", quality: 82, ...opts });
/** Every CSS animation on the page, paused at `ms`. */
const at = (page, ms) => page.evaluate((t) => document.getAnimations().forEach((a) => { a.pause(); a.currentTime = t; }), ms);

/* ── the start-up screen, before any script ────────────────────── */

async function frozenBoot(browser, userId, theme, viewport, extra = {}) {
  const ctx = await context(browser, { viewport, ...extra.context });
  await ctx.addInitScript(([id, t, tr, lite]) => {
    localStorage.setItem("upsc-chronicle-auth", JSON.stringify({ user: { id } }));
    localStorage.setItem(`upsc-chronicle-theme:${id}`, t);
    if (tr) localStorage.setItem(`upsc-chronicle-transparency:${id}`, "reduced");
    if (lite) Object.defineProperty(Navigator.prototype, "deviceMemory", { get: () => 2 });
  }, [userId, theme, Boolean(extra.transparency), Boolean(extra.lite)]);
  const page = await ctx.newPage();
  await page.route("**/_next/static/chunks/**", () => {}); // held: the page stays as the server sent it
  await page.goto(`${APP}/dashboard`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector(".fluid-ripple");
  await sleep(500);
  return { ctx, page };
}

/** The swell's reach at the outermost layer's peak (t=1800ms) against the window and the name. */
async function reach(page) {
  await at(page, 1800);
  await sleep(60);
  return page.evaluate(() => {
    const ripple = document.querySelector(".fluid-ripple").getBoundingClientRect();
    const outer = document.querySelector(".fluid-ripple__box:nth-child(5)").getBoundingClientRect();
    const name = document.querySelector(".fluid-boot p").getBoundingClientRect();
    const size = ripple.width;
    // The lifted shadow at the peak: 30px down and 20px of blur, both scaled 1.3 with the layer.
    const shadowBottom = outer.bottom + (30 + 20 * 0.5) * 1.3;
    const status = [...document.querySelectorAll(".fluid-boot p")].pop().getBoundingClientRect();
    return {
      size: Math.round(size),
      contentFits: status.bottom <= innerHeight,
      swell: { top: Math.round(outer.top), bottom: Math.round(outer.bottom), left: Math.round(outer.left), right: Math.round(outer.right), width: Math.round(outer.width) },
      shadowBottom: Math.round(shadowBottom),
      nameTop: Math.round(name.top),
      clearOfName: Math.round(name.top - shadowBottom),
      insideWindow: outer.left >= 0 && outer.right <= innerWidth && outer.top >= 0 && outer.bottom <= innerHeight,
      horizontalScroll: document.documentElement.scrollWidth > innerWidth,
    };
  });
}

async function startup(browser, userId) {
  for (const theme of Object.keys(THEMES)) {
    for (const [view, viewport] of [["desktop", { width: 1440, height: 900 }], ["phone", { width: 390, height: 844 }]]) {
      const { ctx, page } = await frozenBoot(browser, userId, theme, viewport, { context: view === "phone" ? { deviceScaleFactor: 2 } : {} });
      await at(page, 1000); // the innermost layer at its peak, the mark lit
      await shot(page, `ripple-${theme}-${view}`);
      measurements.startup[`${theme}-${view}`] = await reach(page);
      if (view === "desktop") await shot(page, `ripple-${theme}-desktop-outer-peak`);
      await ctx.close();
    }
  }
  const widths = [[320, 568], [375, 667], [390, 844], [430, 932], [768, 1024], [1024, 768], [1280, 800], [1440, 900], [1920, 1080], [1280, 600], [844, 390]];
  for (const [w, h] of widths) {
    const { ctx, page } = await frozenBoot(browser, userId, "lavender", { width: w, height: h });
    const m = await reach(page);
    measurements.widths.push({ viewport: `${w}x${h}`, ...m });
    await shot(page, `ripple-width-${w}x${h}`);
    await ctx.close();
  }
  for (const [name, theme, extra, viewport] of [
    ["reduced-motion-lavender", "lavender", { context: { reducedMotion: "reduce" } }, { width: 1440, height: 900 }],
    ["reduced-motion-dark", "dark", { context: { reducedMotion: "reduce" } }, { width: 390, height: 844 }],
    ["reduced-transparency-lavender", "lavender", { transparency: true }, { width: 1440, height: 900 }],
    ["reduced-transparency-dark", "dark", { transparency: true }, { width: 1440, height: 900 }],
    ["reduced-transparency-crimson", "crimson-liquid-glass", { transparency: true }, { width: 1440, height: 900 }],
    ["lite-graphics-light", "light", { lite: true }, { width: 390, height: 844 }],
  ]) {
    const { ctx, page } = await frozenBoot(browser, userId, theme, viewport, extra);
    if (!name.startsWith("reduced-motion")) await at(page, 1000);
    measurements.startup[name] = await page.evaluate(() => ({
      layers: document.querySelectorAll(".fluid-ripple__box").length,
      running: document.getAnimations().filter((a) => a.playState === "running" && a.animationName?.startsWith("fluid-ripple")).length,
      blur: getComputedStyle(document.querySelector(".fluid-ripple__box:nth-child(5)")).backdropFilter,
      graphics: document.documentElement.dataset.graphics ?? null,
      transparency: document.documentElement.dataset.transparency ?? null,
    }));
    await shot(page, name);
    await ctx.close();
  }
  // Two full cycles and a little more, as recorded video.
  for (const [theme, viewport] of [["lavender", { width: 720, height: 720 }], ["dark", { width: 390, height: 844 }], ["crimson-liquid-glass", { width: 720, height: 720 }]]) {
    const ctx = await context(browser, { viewport, recordVideo: { dir: recordings, size: viewport } });
    await ctx.addInitScript(([id, t]) => {
      localStorage.setItem("upsc-chronicle-auth", JSON.stringify({ user: { id } }));
      localStorage.setItem(`upsc-chronicle-theme:${id}`, t);
    }, [userId, theme]);
    const page = await ctx.newPage();
    await page.route("**/_next/static/chunks/**", () => {});
    await page.goto(`${APP}/dashboard`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector(".fluid-ripple");
    await sleep(4800);
    const video = page.video();
    await ctx.close();
    renameSync(await video.path(), join(recordings, `ripple-${theme}-two-cycles.webm`));
  }
}

/* ── Three-Body ─────────────────────────────────────────────────── */

async function sizes(browser, userId) {
  for (const theme of Object.keys(THEMES)) {
    const { ctx, page } = await frozenBoot(browser, userId, theme, { width: 560, height: 200 });
    // The four sizes, as ThreeBody renders them, on the theme's own page.
    await page.evaluate(() => {
      const dot = '<span class="fluid-three-body__dot"></span>'.repeat(3);
      document.body.innerHTML = `<div class="app-backdrop" style="position:fixed;inset:0;z-index:-1"></div><div style="display:flex;gap:44px;align-items:center;justify-content:center;height:100vh;font:600 12px var(--font-sans);color:rgb(var(--paper)/.6)">${["inline", "small", "standard", "large"]
        .map((s) => `<div style="display:grid;justify-items:center;gap:14px"><span aria-hidden="true" data-size="${s}" class="fluid-three-body">${dot}</span><span>${s}</span></div>`)
        .join("")}</div>`;
    });
    await sleep(300);
    await at(page, 300);
    await shot(page, `three-body-sizes-${theme}`);
    if (theme === "lavender") {
      measurements.threeBody.timing = await page.evaluate(() => {
        const o = document.querySelector('[data-size="standard"]');
        return o.getAnimations({ subtree: true }).map((a) => ({ name: a.animationName, duration: a.effect.getTiming().duration, delay: a.effect.getTiming().delay, easing: a.effect.getTiming().easing, iterations: a.effect.getTiming().iterations }));
      });
      measurements.threeBody.sizes = await page.evaluate(() => [...document.querySelectorAll(".fluid-three-body")].map((o) => getComputedStyle(o).width));
    }
    measurements.threeBody[`colour-${theme}`] = await page.evaluate(() => getComputedStyle(document.querySelector(".fluid-three-body")).getPropertyValue("--uib-color").trim() || getComputedStyle(document.querySelector(".fluid-three-body__dot"), "::after").backgroundColor);
    await ctx.close();
  }
  const ctx = await context(browser, { viewport: { width: 360, height: 200 }, recordVideo: { dir: recordings, size: { width: 360, height: 200 } } });
  await ctx.addInitScript((id) => localStorage.setItem("upsc-chronicle-auth", JSON.stringify({ user: { id } })), userId);
  const page = await ctx.newPage();
  await page.route("**/_next/static/chunks/**", () => {});
  await page.goto(`${APP}/dashboard`, { waitUntil: "domcontentloaded" });
  await page.evaluate(() => {
    const dot = '<span class="fluid-three-body__dot"></span>'.repeat(3);
    document.body.innerHTML = `<div class="app-backdrop" style="position:fixed;inset:0;z-index:-1"></div><div style="display:grid;place-items:center;height:100vh"><span aria-hidden="true" data-size="large" class="fluid-three-body">${dot}</span></div>`;
  });
  await sleep(4300);
  const video = page.video();
  await ctx.close();
  renameSync(await video.path(), join(recordings, "three-body-two-turns.webm"));
}

async function inPlace(browser, student, owner) {
  const slow = async (page, ms = 2500) => {
    await page.route(/[?&]_rsc=/, async (route) => {
      await sleep(route.request().headers()["next-router-prefetch"] ? ms + 5000 : ms);
      await route.continue().catch(() => {});
    });
    await page.reload();
  };
  const hold = async (page, name) => {
    let open;
    const gate = new Promise((r) => (open = r));
    await page.route(new RegExp(`chunks/app/.*${name}/page-[^/]*\\.js`), async (route) => {
      await gate;
      await sleep(2500);
      await route.continue().catch(() => {});
    });
    await page.reload();
    return () => open();
  };
  const heading = (page, name) => page.getByRole("heading", { level: 1, name, exact: true });

  // A computer: the top bar, then a page waiting for its code.
  let ctx = await context(browser, { recordVideo: { dir: recordings, size: { width: 1440, height: 900 } } });
  let page = await ctx.newPage();
  await signIn(page, student.email);
  await page.goto(`${APP}/goals`);
  await heading(page, "Short Term Goals").waitFor({ timeout: 30_000 });
  await slow(page);
  await heading(page, "Short Term Goals").waitFor();
  await sleep(600);
  await page.getByRole("link", { name: "Mock Analytics", exact: true }).first().click();
  await page.getByTestId("route-pending").locator(".fluid-three-body").waitFor();
  await sleep(500);
  await shot(page, "nav-desktop-top-bar");
  await shot(page, "nav-desktop-top-bar-close", { clip: { x: 260, y: 0, width: 1180, height: 110 } });
  await heading(page, "Mock Analytics").waitFor({ timeout: 20_000 });
  await page.unroute(/[?&]_rsc=/);
  const release = await hold(page, "mistakes");
  await heading(page, "Mock Analytics").waitFor({ timeout: 30_000 });
  await page.getByRole("link", { name: "Mistake Tracker", exact: true }).first().click();
  release();
  await page.locator('.fluid-wait[data-scope="page"] .fluid-three-body').waitFor({ timeout: 5000 });
  await sleep(400);
  await shot(page, "page-waiting-desktop");
  await heading(page, "Mistake Tracker").waitFor({ timeout: 20_000 });
  await sleep(600);
  const navVideo = page.video();
  await ctx.close();
  renameSync(await navVideo.path(), join(recordings, "nav-desktop-slow-change.webm"));

  // Daily Capture's Save, the attachment, the sign-in button.
  ctx = await context(browser);
  page = await ctx.newPage();
  page.on("dialog", (d) => d.accept().catch(() => {}));
  await page.route(/\/auth\/v1\/token/, async (route) => {
    await sleep(2500);
    await route.continue().catch(() => {});
  });
  await page.goto(`${APP}/login`);
  await page.getByLabel("Email").fill(student.email);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.getByRole("button", { name: "Signing in…" }).locator(".fluid-three-body").waitFor();
  await sleep(300);
  await shot(page, "button-signing-in", { clip: await pad(page.getByRole("button", { name: "Signing in…" }), 40) });
  await page.unroute(/\/auth\/v1\/token/);
  await page.getByRole("button", { name: /^Account:/ }).first().waitFor({ timeout: 30_000 });
  await page.goto(`${APP}/journal?new=1`);
  const workspace = page.getByRole("dialog", { name: "Daily Capture", exact: true });
  await workspace.waitFor({ timeout: 30_000 });
  await workspace.getByRole("button", { name: /Add a subject/ }).click();
  await workspace.getByLabel("Subject 1", { exact: true }).selectOption({ label: "Polity & Governance" });
  await workspace.locator('input[inputmode="decimal"], input[type="number"]').first().fill("2");
  await page.route(/rpc\/chronicle_save/, async (route) => {
    await sleep(3000);
    await route.continue().catch(() => {});
  });
  await workspace.getByRole("button", { name: "Save All Changes", exact: true }).click();
  await workspace.getByRole("button", { name: "Saving…" }).locator(".fluid-three-body").waitFor({ timeout: 3000 });
  await sleep(300);
  await shot(page, "capture-saving");
  await shot(page, "capture-saving-button", { clip: await pad(workspace.getByRole("button", { name: "Saving…" }), 60) });
  await page.unroute(/rpc\/chronicle_save/);
  await sleep(4000);
  await page.goto(`${APP}/journal?new=1`);
  await workspace.waitFor({ timeout: 30_000 });
  // A large picture, so preparing it (resizing, before upload) takes a moment.
  const big = await page.evaluate(() => {
    const c = document.createElement("canvas");
    c.width = 4000;
    c.height = 3000;
    const x = c.getContext("2d");
    const g = x.createLinearGradient(0, 0, 4000, 3000);
    g.addColorStop(0, "#6c5ce7");
    g.addColorStop(1, "#ff6b9d");
    x.fillStyle = g;
    x.fillRect(0, 0, 4000, 3000);
    return c.toDataURL("image/png").split(",")[1];
  });
  const cdp = await ctx.newCDPSession(page);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 6 });
  await page.route(/\/storage\/v1\/object\//, async (route) => {
    if (route.request().method() !== "GET") await sleep(2500);
    await route.continue().catch(() => {});
  });
  await workspace.locator('input[type="file"]').first().setInputFiles({ name: "answer-sheet.png", mimeType: "image/png", buffer: Buffer.from(big, "base64") });
  // The pending row: its name, Three-Body while it's prepared, then the real percentage.
  const row = workspace.locator(":is(li, div).rounded-xl.border.p-2\\.5").filter({ hasText: "answer-sheet.png" }).first();
  if (await row.locator(".fluid-three-body").waitFor({ timeout: 8000 }).then(() => true, () => false)) {
    await row.scrollIntoViewIfNeeded();
    await shot(page, "attachment-preparing", { clip: await pad(row, 16) });
  }
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 1 });
  if (await row.getByText(/^\d+%$/).waitFor({ timeout: 15_000 }).then(() => true, () => false)) {
    await row.scrollIntoViewIfNeeded();
    await shot(page, "attachment-uploading-real-percentage", { clip: await pad(row, 16) });
  }
  await page.unroute(/\/storage\/v1\/object\//);
  await ctx.close();

  // A phone: the top bar, then a page waiting for its code.
  ctx = await context(browser, { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  page = await ctx.newPage();
  await signIn(page, student.email);
  await page.getByRole("button", { name: "Open menu" }).waitFor({ timeout: 30_000 });
  await slow(page);
  await page.getByRole("button", { name: "Open menu" }).click();
  await page.getByRole("link", { name: "Mock Analytics", exact: true }).last().click();
  await page.getByTestId("route-pending").locator(".fluid-three-body").waitFor();
  await sleep(500);
  await shot(page, "nav-phone-top-bar");
  await heading(page, "Mock Analytics").waitFor({ timeout: 20_000 });
  await page.unroute(/[?&]_rsc=/);
  const releasePhone = await hold(page, "books");
  await page.getByRole("button", { name: "Open menu" }).click();
  await page.getByRole("link", { name: "Library", exact: true }).last().click();
  releasePhone();
  await page.locator('.fluid-wait[data-scope="page"] .fluid-three-body').waitFor({ timeout: 5000 });
  await sleep(400);
  await shot(page, "page-waiting-phone");
  await ctx.close();

  // The Admin Center.
  ctx = await context(browser);
  page = await ctx.newPage();
  await page.route(/\/api\/admin\/me/, async (route) => {
    await sleep(2500);
    await route.continue().catch(() => {});
  });
  await page.goto(`${APP}/login`);
  await page.getByLabel("Email").fill(owner.email);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.getByText("Checking your access…").waitFor({ timeout: 30_000 });
  await sleep(700);
  await shot(page, "admin-checking-access");
  await page.unroute(/\/api\/admin\/me/);
  await page.waitForSelector("[data-admin-center] header", { timeout: 30_000 });
  await sleep(1500);
  await slow(page);
  await page.waitForSelector("[data-admin-center] header", { timeout: 30_000 });
  await sleep(800);
  await page.getByRole("link", { name: "Audit log", exact: true }).first().click();
  await page.getByTestId("route-pending").locator(".fluid-three-body").waitFor();
  await sleep(400);
  await shot(page, "admin-nav-header", { clip: { x: 0, y: 0, width: 1440, height: 110 } });
  await page.waitForURL(/\/admin\/audit/);
  await page.unroute(/[?&]_rsc=/);
  await sleep(2500);
  await page.route(/\/api\/admin\//, async (route) => {
    await sleep(2500);
    await route.continue().catch(() => {});
  });
  await page.locator("[data-refresh-button]").click();
  await page.locator("[data-refresh-button] .fluid-three-body").waitFor();
  await sleep(300);
  await shot(page, "admin-refresh-button", { clip: await pad(page.locator("[data-refresh-button]"), 60) });
  await sleep(3000);
  await page.goto(`${APP}/admin/popups`);
  await page.locator('main .fluid-wait[data-scope="section"] .fluid-three-body').first().waitFor({ timeout: 30_000 });
  await sleep(500);
  await shot(page, "admin-popup-studio-loading");
  await page.unroute(/\/api\/admin\//);
  await page.goto(`${APP}/admin/data-guardian/account`);
  await page.getByLabel("Exact account UUID or email").fill(student.email);
  await page.route(/\/api\/admin\/data-guardian\/account/, async (route) => {
    await sleep(2500);
    await route.continue().catch(() => {});
  });
  await page.getByRole("button", { name: "Find", exact: true }).click();
  const busy = page.locator('button[aria-busy="true"]').filter({ hasText: "Find" });
  await busy.locator(".fluid-three-body").waitFor();
  await sleep(300);
  await shot(page, "admin-data-guardian-lookup", { clip: await pad(busy, 220, 60) });
  await ctx.close();
}

/** A clip around an element, padded and kept inside the page. */
async function pad(locator, x, y = x) {
  const b = await locator.boundingBox();
  return { x: Math.max(0, b.x - x), y: Math.max(0, b.y - y), width: b.width + 2 * x, height: b.height + 2 * y };
}

async function main() {
  await start(["node", "scripts/mock-supabase.mjs"], "Mock Supabase on");
  await start([process.execPath, "node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", "3100"], "Ready");
  const browser = await chromium.launch();
  try {
    const student = await signUp("Evidence Student", `evidence-${RUN}@example.com`);
    const owner = await signUp("Evidence Owner", `evidence-owner-${RUN}@example.com`);
    await sql(bootstrapSql(owner.id));
    // EVIDENCE_ONLY=inplace skips the stills already taken.
    if (process.env.EVIDENCE_ONLY !== "inplace") {
      await startup(browser, student.id);
      console.log("start-up screen done");
      await sizes(browser, student.id);
      console.log("Three-Body sizes done");
    }
    // EVIDENCE_ONLY=stills skips the in-place captures.
    if (process.env.EVIDENCE_ONLY !== "stills") {
      await inPlace(browser, student, owner);
      console.log("in place done");
    }
  } finally {
    if (process.env.EVIDENCE_ONLY !== "inplace") writeFileSync(join(out, "measurements.json"), JSON.stringify(measurements, null, 2) + "\n");
    await browser.close();
    children.forEach((c) => c.kill("SIGTERM"));
  }
}
main().catch((e) => {
  console.error(e);
  children.forEach((c) => c.kill("SIGTERM"));
  process.exit(1);
});
