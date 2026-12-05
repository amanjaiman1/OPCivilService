#!/usr/bin/env node
/**
 * Project FLUID in a real browser: the Liquid Ripple at start-up and the
 * Three-Body loader everywhere inside, against a production build and the
 * local mock Supabase (test accounts, synthetic data, nothing real).
 *
 * Slow networks are made with Playwright's request routing (a page's data
 * or code held back for a moment), never with delays in the app. A recorder
 * in every page notes, frame by frame, which loaders are visible, so the
 * checks can say "nothing showed", "this showed, alone" or "both at once".
 *
 *     npx playwright install chromium   # once
 *     npm run test:e2e:loaders
 *     npm run test:e2e:loaders -- --no-build   # reuse the last mock build
 */
import { spawn, execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const APP = "http://localhost:3100";
const MOCK = "http://localhost:54321";
const PASSWORD = `Fluid-${Date.now()}!`;
const RUN = Date.now().toString(36);

const mockEnv = Object.fromEntries(
  execFileSync("node", ["scripts/mock-supabase.mjs", "--print-env"], { cwd: root, encoding: "utf8" })
    .trim()
    .split("\n")
    .map((line) => line.split(/=(.*)/s).slice(0, 2)),
);
const env = { ...process.env, ...mockEnv, NEXT_TELEMETRY_DISABLED: "1", MOCK_APP_URL: APP };
const ANON = mockEnv.NEXT_PUBLIC_SUPABASE_ANON_KEY;

/* ── processes ─────────────────────────────────────────────────── */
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
    child.on("exit", (code) => reject(new Error(`${cmd} ${args.join(" ")} exited (${code}):\n${out.slice(-2000)}`)));
  });
}
const stopAll = () => children.forEach((c) => c.kill("SIGTERM"));

/* ── checks ────────────────────────────────────────────────────── */
let passed = 0;
const failed = [];
async function scenario(name, fn) {
  // FLUID_ONLY="slow one" runs just the scenarios whose names contain it.
  if (process.env.FLUID_ONLY && !process.env.FLUID_ONLY.split("|").some((part) => name.includes(part))) return;
  try {
    await fn();
    passed++;
    console.log(`  ✓ ${name}`);
  } catch (e) {
    failed.push(name);
    console.log(`  ✗ ${name}\n      ${String(e?.message ?? e).split("\n").slice(0, 3).join("\n      ")}`);
  }
}
function check(cond, message) {
  if (!cond) throw new Error(message);
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* ── accounts (the mock) ───────────────────────────────────────── */
async function signUpApi(name, email) {
  const res = await fetch(`${MOCK}/auth/v1/signup`, {
    method: "POST",
    headers: { "content-type": "application/json", apikey: ANON },
    body: JSON.stringify({ email, password: PASSWORD, data: { name } }),
  });
  const j = await res.json();
  check(res.ok && j.access_token, `couldn't sign up ${email}: ${JSON.stringify(j)}`);
  return { name, email, id: j.user.id, token: j.access_token };
}
async function sql(query) {
  const res = await fetch(`${MOCK}/__mock/sql`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ sql: query }) });
  return res.ok;
}
/** The Super Admin statement exactly as docs/ADMIN_SETUP.md gives it. */
function bootstrapSql(userId) {
  const guide = readFileSync(join(root, "docs/ADMIN_SETUP.md"), "utf8");
  const block = /<!-- bootstrap-sql:start -->\s*```sql\n([\s\S]*?)```\s*<!-- bootstrap-sql:end -->/.exec(guide)?.[1];
  check(block, "the setup guide's bootstrap SQL");
  return block.replaceAll("00000000-0000-0000-0000-000000000000", userId);
}

/* ── in the browser ────────────────────────────────────────────── */

/**
 * Frame by frame, which loaders are visible: each Three-Body by where it is
 * (the top bar, a stand-in page, a dialog, elsewhere), the ripple, and any
 * retired loader. Only changes are kept.
 */
function recordLoaders() {
  const log = [];
  window.__fluid = log;
  const visible = (el) => {
    if (!el.isConnected || !el.getClientRects().length) return false;
    let opacity = 1;
    for (let n = el; n && n !== document.documentElement; n = n.parentElement) {
      const s = getComputedStyle(n);
      if (s.display === "none" || s.visibility === "hidden") return false;
      opacity *= parseFloat(s.opacity);
      if (opacity < 0.05) return false;
    }
    return true;
  };
  let last = "";
  const tick = () => {
    const orbits = [...document.querySelectorAll(".fluid-three-body")].filter(visible).map((o) =>
      o.closest("[data-testid=route-pending]") ? "bar" : o.closest('.fluid-wait[data-scope="page"]') ? "page" : o.closest("[role=dialog]") ? "dialog" : o.closest("button") ? "button" : "other",
    );
    const state = JSON.stringify({
      orbits: orbits.sort(),
      ripple: [...document.querySelectorAll(".fluid-ripple")].some(visible),
      retired: Boolean(document.querySelector(".route-progress, .boot-ring, .loading-dots")),
    });
    if (state !== last) {
      last = state;
      log.push({ t: Math.round(performance.now()), path: location.pathname, ...JSON.parse(state) });
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}
const loaderLog = (page) => page.evaluate(() => window.__fluid ?? []);
const clearLog = (page) => page.evaluate(() => window.__fluid?.splice(0));
const shown = (log, where) => log.some((e) => e.orbits.includes(where));
const mostAtOnce = (log, pick = () => true) => Math.max(0, ...log.map((e) => e.orbits.filter(pick).length));

async function newContext(browser, opts = {}) {
  // No service worker: it would answer requests around the routing below.
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: "block", ...opts });
  await ctx.addInitScript(() => {
    try {
      localStorage.setItem("doordie:walkthrough:auto", "off");
    } catch {}
  });
  await ctx.addInitScript(recordLoaders);
  return ctx;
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
  await shellReady(page);
}
async function shellReady(page) {
  const prompt = page.getByTestId("sleep-prompt");
  if (await prompt.waitFor({ timeout: 4000 }).then(() => true, () => false)) {
    await prompt.getByRole("button", { name: "Skip for today" }).click();
    await prompt.waitFor({ state: "detached" });
  }
  await page.getByRole("button", { name: /^Account:/ }).first().waitFor({ timeout: 30_000 });
}

/**
 * A slow connection for the router's page data (`_rsc`): a tap's request
 * takes `ms`, and prefetches take longer still, so they haven't landed by
 * the time of the tap. (Failing them instead makes Next load the page as a
 * new document.) The page is reloaded, so nothing is in the router's cache.
 */
async function slowPageData(page, ms, ready = shellReady) {
  await page.route(/[?&]_rsc=/, async (route) => {
    await sleep(route.request().headers()["next-router-prefetch"] ? ms + 4000 : ms);
    await route.continue().catch(() => {});
  });
  await page.reload();
  await ready(page);
}
const adminReady = (page) => page.waitForSelector("[data-admin-center] header", { timeout: 30_000 });
/**
 * Hold a page's code until `release()`, then a moment longer: the change
 * commits and the page waits for its code, behind its stand-in.
 */
async function holdPageCode(page, name, ms = 1500) {
  let open;
  const gate = new Promise((r) => (open = r));
  const pattern = new RegExp(`chunks/app/.*${name}/page-[^/]*\\.js`);
  await page.route(pattern, async (route) => {
    await gate;
    await sleep(ms);
    await route.continue().catch(() => {});
  });
  await page.reload();
  await shellReady(page);
  return { release: () => open(), done: () => page.unroute(pattern) };
}
const fastAgain = (page) => page.unroute(/[?&]_rsc=/);
const heading = (page, name) => page.getByRole("heading", { level: 1, name, exact: true });
const navLink = (page, name) => page.getByRole("link", { name, exact: true }).first();

/* ── run ───────────────────────────────────────────────────────── */

async function scenarios(browser) {
  const student = await signUpApi("Fluid Student", `fluid-student-${RUN}@example.com`);
  const ctx = await newContext(browser);
  const page = await ctx.newPage();
  page.on("dialog", (d) => d.accept().catch(() => {})); // "leave with unsaved changes?" between scenarios
  if (process.env.FLUID_TRACE) {
    page.on("request", (r) => (r.url().includes("_rsc") || r.resourceType() === "document") && console.log(`      → ${r.resourceType()} ${r.url().replace(APP, "")} prefetch=${r.headers()["next-router-prefetch"] ?? "-"}`));
    page.on("requestfailed", (r) => console.log(`      ✗ ${r.url().replace(APP, "")} ${r.failure()?.errorText}`));
    page.on("console", (m) => console.log(`      console.${m.type()}: ${m.text().slice(0, 200)}`));
  }
  await signInUi(page, student);

  console.log("Start-up");

  await scenario("a cold start shows the Liquid Ripple before any script has run: five layers, the mark, the words, moving", async () => {
    const cold = await ctx.newPage();
    await cold.route("**/_next/static/chunks/**", () => {}); // held: the page stays as the server sent it
    await cold.goto(`${APP}/dashboard`, { waitUntil: "domcontentloaded" });
    await cold.waitForSelector(".fluid-ripple");
    await sleep(400);
    const got = await cold.evaluate(() => {
      const ripple = document.querySelector(".fluid-ripple");
      const boxes = ripple.querySelectorAll(":scope > .fluid-ripple__box");
      const swell = document.getAnimations().filter((a) => a.animationName === "fluid-ripple-swell");
      return {
        hydrated: Boolean(window.next?.router),
        boxes: boxes.length,
        mark: boxes[0].querySelectorAll("[data-brand-mark] img").length,
        light: boxes[0].querySelectorAll(".fluid-ripple__light").length,
        words: [...document.querySelectorAll(".fluid-boot p")].map((p) => p.innerText.trim()),
        running: swell.filter((a) => a.playState === "running").length,
        durations: [...new Set(swell.map((a) => a.effect.getTiming().duration))],
        delays: swell.map((a) => a.effect.getTiming().delay).sort((a, b) => a - b),
        status: document.querySelectorAll('[role="status"]').length,
        wide: document.documentElement.scrollWidth > innerWidth,
      };
    });
    check(got.boxes === 5, `${got.boxes} layers`);
    check(got.mark === 1 && got.light === 1, `the emblem and its orb's light: ${got.mark} emblems, ${got.light} lights`);
    check(got.words[0] === "DoOrDie" && got.words[1] === "MAKE EVERY DAY COUNT", JSON.stringify(got.words));
    check(got.running === 5 && got.durations.join() === "2000" && got.delays.join() === "0,200,400,600,800", JSON.stringify(got));
    check(got.status === 1 && !got.wide, JSON.stringify(got));
    await cold.close();
  });

  await scenario("the start-up screen wears the saved theme from the first paint, in all four themes", async () => {
    const rims = { lavender: "108 92 231", light: "14 107 196", dark: "255 255 255", "crimson-liquid-glass": "214 39 64" };
    const surfaces = { lavender: "lavender", light: "white", dark: "black", "crimson-liquid-glass": "crimson" };
    for (const [mode, rim] of Object.entries(rims)) {
      const cold = await ctx.newPage();
      await cold.addInitScript(([id, m]) => localStorage.setItem(`upsc-chronicle-theme:${id}`, m), [student.id, mode]);
      await cold.route("**/_next/static/chunks/**", () => {});
      await cold.goto(`${APP}/dashboard`, { waitUntil: "domcontentloaded" });
      await cold.waitForSelector(".fluid-ripple");
      const got = await cold.evaluate(() => ({
        surface: document.documentElement.dataset.surface,
        rim: getComputedStyle(document.querySelector(".fluid-ripple")).getPropertyValue("--fluid-ripple-rim").trim(),
      }));
      check(got.surface === surfaces[mode] && got.rim === rim, `${mode}: ${JSON.stringify(got)}`);
      await cold.close();
    }
    await page.evaluate((id) => localStorage.removeItem(`upsc-chronicle-theme:${id}`), student.id);
  });

  await scenario("the ripple goes the moment the workspace can render: nothing waits on it", async () => {
    await page.addInitScript(() => {
      window.__handover = {};
      new MutationObserver(() => {
        const h = window.__handover;
        const ripple = Boolean(document.querySelector(".fluid-ripple"));
        if (ripple) h.lastRipple = performance.now();
        if (!h.shell && document.querySelector('[data-testid="quick-actions-plus"]')) {
          h.shell = performance.now();
          h.rippleWithShell = ripple;
        }
      }).observe(document, { childList: true, subtree: true });
    });
    await page.reload();
    await shellReady(page);
    const h = await page.evaluate(() => window.__handover);
    check(h.lastRipple && h.shell, JSON.stringify(h));
    check(!h.rippleWithShell, "the ripple was still up when the workspace rendered");
    check(h.shell - h.lastRipple < 100, `the workspace came ${Math.round(h.shell - h.lastRipple)}ms after the ripple went`);
    const log = await loaderLog(page);
    check(!log.some((e) => e.ripple && e.orbits.length), `ripple and Three-Body together: ${JSON.stringify(log)}`);
  });

  await scenario("the public home page and the sign-in page render with no loader at all", async () => {
    const out = await newContext(browser);
    const visitor = await out.newPage();
    for (const path of ["/", "/login"]) {
      await visitor.goto(`${APP}${path}`, { waitUntil: "load" });
      await sleep(500);
      const log = await loaderLog(visitor);
      check(!log.some((e) => e.ripple || e.orbits.length || e.retired), `${path}: ${JSON.stringify(log)}`);
    }
    await out.close();
  });

  await scenario("the demo opens through the same start-up screen", async () => {
    const out = await newContext(browser);
    const visitor = await out.newPage();
    await visitor.goto(`${APP}/demo`, { waitUntil: "load" });
    // A slow device: the demo's code takes a moment, so its start-up screen is up long enough to show.
    await visitor.route("**/_next/static/chunks/**", async (route) => {
      await sleep(700);
      await route.continue().catch(() => {});
    });
    await visitor.locator('[data-track="demo_start"]').first().click();
    await visitor.waitForURL(/\/dashboard/);
    await visitor.getByText("Hide the guide").or(visitor.getByRole("button", { name: /^Account:|Open menu/ })).first().waitFor({ timeout: 30_000 });
    const log = await loaderLog(visitor);
    check(log.some((e) => e.ripple), `no ripple while the demo opened: ${JSON.stringify(log)}`);
    check(!log.some((e) => e.retired), "a retired loader showed");
    await out.close();
  });

  console.log("Page to page");

  await scenario("a quick page change shows nothing", async () => {
    await page.goto(`${APP}/dashboard`);
    await shellReady(page);
    await sleep(2500); // the sidebar's pages prefetched
    await clearLog(page);
    await navLink(page, "Short Term Goals").click();
    await heading(page, "Short Term Goals").waitFor();
    await sleep(300);
    const log = await loaderLog(page);
    check(!shown(log, "bar") && !shown(log, "page") && !log.some((e) => e.retired), JSON.stringify(log));
  });

  await scenario("a slow one shows Three-Body in the top bar, over the page that's still there, and only that", async () => {
    // Not one of the dock's pages: those are fetched ahead by the app itself.
    await page.goto(`${APP}/goals`);
    await heading(page, "Short Term Goals").waitFor({ timeout: 30_000 });
    await slowPageData(page, 1500);
    await clearLog(page);
    await navLink(page, "Mock Analytics").click();
    const bar = page.getByTestId("route-pending").locator(".fluid-three-body");
    await bar.waitFor({ timeout: 1000 });
    check(await heading(page, "Short Term Goals").isVisible(), "the old page went before the new one came");
    // Its own size: the box on screen grows and shrinks as it turns.
    check((await bar.evaluate((el) => getComputedStyle(el).width)) === "24px", "the top bar's loader is the small size");
    await heading(page, "Mock Analytics").waitFor();
    await page.getByTestId("route-pending").waitFor({ state: "detached", timeout: 1000 });
    const log = await loaderLog(page);
    check(mostAtOnce(log) === 1 && !log.some((e) => e.retired), JSON.stringify(log));
    check(await page.evaluate(() => !document.documentElement.hasAttribute("data-route-pending")), "data-route-pending was left on");
    await fastAgain(page);
  });

  await scenario("a page whose code is still on its way shows Three-Body in the content area, and the top bar's gives way", async () => {
    const code = await holdPageCode(page, "mistakes");
    await clearLog(page);
    await navLink(page, "Mistake Tracker").click();
    code.release();
    await page.locator('.fluid-wait[data-scope="page"] .fluid-three-body').waitFor({ timeout: 2500 });
    check((await page.getByTestId("route-pending").count()) === 0, "the top bar's loader stayed beside the page's");
    await heading(page, "Mistake Tracker").waitFor({ timeout: 15_000 });
    const log = await loaderLog(page);
    check(shown(log, "page"), JSON.stringify(log));
    check(mostAtOnce(log) === 1, `two loaders at once: ${JSON.stringify(log)}`);
    await code.done();
  });

  await scenario("a stand-in still up when the change gives up on it keeps its loader steady, with no blink", async () => {
    // Past the 20s hold limit (route-transition.tsx), the change ends with the stand-in still on screen.
    const code = await holdPageCode(page, "current-affairs", 22_000);
    await clearLog(page);
    await navLink(page, "Current Affairs").click();
    code.release();
    await page.locator('.fluid-wait[data-scope="page"] .fluid-three-body').waitFor({ timeout: 5000 });
    await heading(page, "Current Affairs").waitFor({ timeout: 40_000 });
    const log = await loaderLog(page);
    const frames = log.map((e, i) => (e.orbits.includes("page") ? i : -1)).filter((i) => i >= 0);
    check(frames.length, `no stand-in loader: ${JSON.stringify(log)}`);
    const blink = log.slice(frames[0], frames[frames.length - 1] + 1).some((e) => !e.orbits.includes("page"));
    check(!blink, `the stand-in's loader went and came back: ${JSON.stringify(log)}`);
    await code.done();
  });

  await scenario("rapid taps, back and forward, and the command palette leave nothing behind", async () => {
    await slowPageData(page, 700);
    await clearLog(page);
    await navLink(page, "Current Affairs").click();
    await sleep(150);
    await navLink(page, "Mock Analytics").click();
    await sleep(150);
    await navLink(page, "Revision").click();
    await heading(page, "Revision").waitFor();
    await page.getByTestId("route-pending").waitFor({ state: "detached", timeout: 1000 });
    // Back and forward come from the router's cache; whatever they show, nothing may be left behind.
    await page.goBack();
    await page.waitForURL((u) => !u.pathname.startsWith("/revision"));
    await page.getByTestId("route-pending").waitFor({ state: "detached", timeout: 3000 });
    await page.goForward();
    await heading(page, "Revision").waitFor();
    await page.getByTestId("route-pending").waitFor({ state: "detached", timeout: 3000 });
    await page.keyboard.press("Control+k");
    await page.getByLabel("Search pages", { exact: true }).fill("Library");
    await page.keyboard.press("Enter");
    await page.getByTestId("route-pending").locator(".fluid-three-body").waitFor({ timeout: 1500 });
    await heading(page, "Library").waitFor();
    await page.getByTestId("route-pending").waitFor({ state: "detached", timeout: 1000 });
    const log = await loaderLog(page);
    check(mostAtOnce(log) <= 1 && !log.some((e) => e.retired), JSON.stringify(log));
    await fastAgain(page);
  });

  await scenario("a page change the server refuses still ends on the page, with no loader left", async () => {
    await page.route(/[?&]_rsc=/, (route) => (route.request().headers()["next-router-prefetch"] ? route.abort() : route.fulfill({ status: 500, body: "" })));
    await page.reload(); // nothing in the router's cache: the tap has to ask
    await shellReady(page);
    await navLink(page, "Mistake Tracker").click();
    await heading(page, "Mistake Tracker").waitFor({ timeout: 20_000 });
    await page.unroute(/[?&]_rsc=/);
    await shellReady(page);
    await sleep(500);
    check((await page.getByTestId("route-pending").count()) === 0, "the loader outlived the change");
  });

  await scenario("on a phone, a slow change shows in the top bar and a waiting page shows its own", async () => {
    const phone = await newContext(browser, { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    const p = await phone.newPage();
    await signInUi(p, student);
    await slowPageData(p, 1500);
    await clearLog(p);
    await p.getByRole("button", { name: "Open menu" }).click();
    await p.getByRole("link", { name: "Mock Analytics", exact: true }).last().click();
    const bar = p.getByTestId("route-pending").locator(".fluid-three-body");
    await bar.waitFor({ timeout: 1000 });
    const box = await bar.boundingBox();
    check(box && box.y < 80 && Math.abs(box.x + box.width / 2 - 195) < 60, `not in the top bar's middle: ${JSON.stringify(box)}`);
    await heading(p, "Mock Analytics").waitFor();
    await fastAgain(p);
    const code = await holdPageCode(p, "books");
    await p.getByRole("button", { name: "Open menu" }).click();
    await p.getByRole("link", { name: "Library", exact: true }).last().click();
    code.release();
    await p.locator('.fluid-wait[data-scope="page"] .fluid-three-body').waitFor({ timeout: 2500 });
    await heading(p, "Library").waitFor({ timeout: 15_000 });
    const log = await loaderLog(p);
    check(mostAtOnce(log) === 1, JSON.stringify(log));
    await phone.close();
  });

  console.log("Operations");

  await scenario("signing in shows Three-Body in the button, and only there", async () => {
    const out = await newContext(browser);
    const p = await out.newPage();
    await p.route(/\/auth\/v1\/token/, async (route) => {
      await sleep(1200);
      await route.continue();
    });
    await p.goto(`${APP}/login`);
    await p.getByLabel("Email").fill(student.email);
    await p.getByLabel("Password", { exact: true }).fill(PASSWORD);
    await p.getByRole("button", { name: "Sign in" }).click();
    const busy = p.getByRole("button", { name: "Signing in…" });
    await busy.locator(".fluid-three-body").waitFor({ timeout: 1000 });
    check(await busy.isDisabled(), "the busy button can be pressed again");
    await shellReady(p);
    const log = await loaderLog(p);
    const signingIn = log.filter((e) => e.path === "/login");
    check(mostAtOnce(signingIn) === 1 && shown(signingIn, "button"), JSON.stringify(signingIn));
    await out.close();
  });

  await scenario("Your day's save shows one loader", async () => {
    await page.goto(`${APP}/journal?new=1`);
    const workspace = page.getByRole("dialog", { name: "Your day", exact: true });
    await workspace.waitFor({ timeout: 30_000 });
    await workspace.getByRole("button", { name: /Add a subject/ }).click();
    await workspace.getByLabel("Subject 1", { exact: true }).selectOption({ label: "Polity & Governance" });
    const hours = workspace.locator('input[inputmode="decimal"], input[type="number"]').first();
    await hours.fill("1.5");
    await page.route(/rpc\/chronicle_save/, async (route) => {
      await sleep(1500);
      await route.continue();
    });
    // Project ONE: Review & finish first; the save is Finish my entry.
    await workspace.getByTestId("day-review-button").click();
    await workspace.getByTestId("day-finish").waitFor();
    await clearLog(page);
    await workspace.getByTestId("day-finish").click();
    await sleep(2500);
    await page.unroute(/rpc\/chronicle_save/);
    const log = await loaderLog(page);
    check(log.some((e) => e.orbits.length), `no loader while saving: ${JSON.stringify(log)}`);
    check(mostAtOnce(log) === 1, `more than one loader for one save: ${JSON.stringify(log)}`);
    await workspace.getByTestId("day-done").waitFor({ timeout: 15_000 });
    await workspace.getByTestId("day-done-button").click().catch(() => {});
  });

  await scenario("an attachment shows Three-Body while it's prepared, then its real upload percentage", async () => {
    await page.goto(`${APP}/journal?new=1`);
    const workspace = page.getByRole("dialog", { name: "Your day", exact: true });
    await workspace.waitFor({ timeout: 30_000 });
    const seen = [];
    await page.route(/\/storage\/v1\/object\//, async (route) => {
      if (route.request().method() !== "GET") await sleep(1500);
      await route.continue().catch(() => {});
    });
    // Project ONE: files are with the day's other details, opened on request.
    if (!(await workspace.locator('input[type="file"]').count())) await workspace.getByRole("button", { name: /^Additional details/ }).click();
    await clearLog(page);
    await workspace.locator('input[type="file"]').first().setInputFiles({ name: "fluid-notes.txt", mimeType: "text/plain", buffer: Buffer.from("Project FLUID test notes\n") });
    const row = workspace.getByText("fluid-notes.txt").first();
    await row.waitFor({ timeout: 10_000 });
    for (let i = 0; i < 20; i++) {
      const label = await workspace.locator(".tabular.w-16").first().innerText().catch(() => null);
      if (label) seen.push(label);
      await sleep(100);
    }
    await page.unroute(/\/storage\/v1\/object\//);
    check(seen.every((s) => s === "Preparing" || /^\d+%$/.test(s)), `the row said ${JSON.stringify(seen)}`);
    const log = await loaderLog(page);
    check(mostAtOnce(log) <= 1 && !log.some((e) => e.retired), JSON.stringify(log));
  });

  await scenario("offline, nothing keeps turning: the sync state says it's waiting instead", async () => {
    await page.goto(`${APP}/goals`);
    await shellReady(page);
    await ctx.setOffline(true);
    await sleep(3000);
    await clearLog(page);
    await sleep(1500);
    const log = await loaderLog(page);
    await ctx.setOffline(false);
    check(!log.some((e) => e.orbits.length || e.ripple), `a loader ran while offline: ${JSON.stringify(log)}`);
  });

  const owner = await signUpApi("Fluid Owner", `fluid-owner-${RUN}@example.com`);
  check(await sql(bootstrapSql(owner.id)), "the Super Admin grant");
  const adminCtx = await newContext(browser);
  const admin = await adminCtx.newPage();
  if (process.env.FLUID_TRACE) {
    admin.on("request", (r) => (r.url().includes("_rsc") || r.resourceType() === "document") && console.log(`      → ${r.resourceType()} ${r.url().replace(APP, "")} prefetch=${r.headers()["next-router-prefetch"] ?? "-"}`));
    admin.on("console", (m) => m.type() === "error" && console.log(`      console.${m.type()}: ${m.text().slice(0, 200)}`));
  }

  await admin.goto(`${APP}/login`);
  await admin.getByLabel("Email").fill(owner.email);
  await admin.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await admin.getByRole("button", { name: "Sign in" }).click();
  await adminReady(admin);

  await scenario("the Admin Center's first check is the start-up screen, and its pages are Three-Body", async () => {
    await admin.route(/\/api\/admin\/me/, async (route) => {
      await sleep(1200);
      await route.continue();
    });
    await clearLog(admin);
    await admin.reload();
    await admin.getByText("Checking your access…").waitFor({ timeout: 30_000 });
    check(await admin.locator(".fluid-ripple").isVisible(), "no ripple while the Admin Center checks access");
    await admin.waitForSelector("[data-admin-center]", { timeout: 30_000 });
    await admin.unroute(/\/api\/admin\/me/);
    await sleep(1500);
    const log = await loaderLog(admin);
    check(!log.some((e) => e.retired), "a retired loader showed");
    check(!log.some((e) => e.ripple && e.orbits.length), `ripple and Three-Body together: ${JSON.stringify(log)}`);
  });

  await scenario("admin page changes use the same top-bar loader", async () => {
    await slowPageData(admin, 1500, adminReady);
    await clearLog(admin);
    await admin.getByRole("link", { name: "Audit log", exact: true }).first().click();
    await admin.getByTestId("route-pending").locator(".fluid-three-body").waitFor({ timeout: 1000 });
    await admin.waitForURL(/\/admin\/audit/);
    await admin.getByTestId("route-pending").waitFor({ state: "detached", timeout: 5000 });
    const log = await loaderLog(admin);
    check(!log.some((e) => e.retired), "a retired loader showed");
    await fastAgain(admin);
  });

  await scenario("an admin refresh shows its loader on the Refresh button only", async () => {
    await admin.route(/\/api\/admin\//, async (route) => {
      await sleep(1200);
      await route.continue();
    });
    await clearLog(admin);
    await admin.locator("[data-refresh-button]").click();
    await admin.locator("[data-refresh-button] .fluid-three-body").waitFor({ timeout: 1000 });
    check((await admin.locator(".fluid-admin-chip").count()) === 0, "the stage's chip repeated the refresh");
    await admin.locator("[data-refresh-button] .fluid-three-body").waitFor({ state: "detached", timeout: 15_000 });
    await admin.unroute(/\/api\/admin\//);
    const log = await loaderLog(admin);
    check(mostAtOnce(log, (w) => w !== "page") === 1, JSON.stringify(log));
  });

  await scenario("Popup Studio's list waits with one Three-Body, and the page chip gives way to it", async () => {
    await admin.route(/\/api\/admin\/popups/, async (route) => {
      await sleep(1500);
      await route.continue();
    });
    await admin.goto(`${APP}/admin/popups`);
    await admin.locator('main .fluid-wait[data-scope="section"] .fluid-three-body').first().waitFor({ timeout: 30_000 });
    const chips = await admin.locator(".fluid-admin-chip").evaluateAll((els) => els.filter((el) => getComputedStyle(el).display !== "none").length);
    check(chips === 0, "the Loading admin data chip showed beside the list's own loader");
    await admin.locator('main .fluid-wait[data-scope="section"]').first().waitFor({ state: "detached", timeout: 20_000 });
    await admin.unroute(/\/api\/admin\/popups/);
  });

  await scenario("a Data Guardian look-up (read only) shows Three-Body in its button while it runs", async () => {
    await admin.goto(`${APP}/admin/data-guardian/account`);
    await admin.getByLabel("Exact account UUID or email").fill(student.email);
    await admin.route(/\/api\/admin\/data-guardian\/account/, async (route) => {
      await sleep(1200);
      await route.continue();
    });
    await admin.getByRole("button", { name: "Find", exact: true }).click();
    const busy = admin.locator('button[aria-busy="true"]').filter({ hasText: "Find" });
    await busy.locator(".fluid-three-body").waitFor({ timeout: 1000 });
    check(await busy.isDisabled(), "the look-up can be started twice");
    await busy.waitFor({ state: "detached", timeout: 15_000 });
    await admin.unroute(/\/api\/admin\/data-guardian\/account/);
  });

  await scenario("an admin list that fails stops loading and says so", async () => {
    await admin.route(/\/api\/admin\/audit/, (route) => route.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ error: { message: "The audit log is unavailable (test)." } }) }));
    await admin.reload();
    await admin.getByRole("alert").first().waitFor({ timeout: 20_000 });
    await sleep(500);
    const loaders = await admin.locator('.fluid-wait[data-scope="section"]').count();
    check(loaders === 0, "the list kept loading after it failed");
    await admin.unroute(/\/api\/admin\/audit/);
  });

  await scenario("with reduced motion the loaders keep their geometry and stand still", async () => {
    const still = await newContext(browser, { reducedMotion: "reduce" });
    const p = await still.newPage();
    await p.route("**/_next/static/chunks/**", () => {});
    await p.goto(`${APP}/dashboard`, { waitUntil: "domcontentloaded" });
    await p.waitForSelector(".fluid-ripple");
    const got = await p.evaluate(() => {
      // A Three-Body beside it, as ThreeBody renders one.
      const orbit = document.createElement("span");
      orbit.className = "fluid-three-body";
      orbit.innerHTML = '<span class="fluid-three-body__dot"></span>'.repeat(3);
      document.body.append(orbit);
      return {
        layers: document.querySelectorAll(".fluid-ripple__box").length,
        particles: orbit.children.length,
        running: document.getAnimations().filter((a) => /^fluid-(ripple|three-body)/.test(a.animationName)).map((a) => a.animationName),
      };
    });
    check(got.layers === 5 && got.particles === 3 && got.running.length === 0, JSON.stringify(got));
    await still.close();
  });

  await adminCtx.close();
  await ctx.close();
}

async function main() {
  console.log("Starting the mock Supabase…");
  await start("node", ["scripts/mock-supabase.mjs"], "Mock Supabase on");
  if (!process.argv.includes("--no-build")) {
    console.log("Building the app against it (a minute or two)…");
    execFileSync("npx", ["next", "build"], { cwd: root, env, stdio: "ignore" });
  }
  await start(process.execPath, ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", "3100"], "Ready");
  const browser = await chromium.launch();
  try {
    await scenarios(browser);
  } finally {
    await browser.close().catch(() => {});
    stopAll();
  }
  console.log(`\n${passed} passed, ${failed.length} failed`);
  if (failed.length) process.exitCode = 1;
}

main().catch((e) => {
  console.error(e);
  stopAll();
  process.exit(1);
});
