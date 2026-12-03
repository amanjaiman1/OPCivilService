#!/usr/bin/env node
/**
 * Project CROWN — the dock's central control, before and after: the evidence.
 * In a local build served against the mock Supabase (nothing leaves
 * localhost), with the interactive demo and throwaway local accounts, it
 * saves into docs/dock/evidence/diamond-crystal/<stage>:
 *
 *   dock-logged-<w>.png        the dock up close at 320–1920 px (the demo: today logged)
 *   dock-waiting-<w>.png       an account with nothing logged today, once still
 *   invite-<ms>.png            the invitation, frame by frame
 *   theme-<theme>-<w>.png      Lavender, Light, Dark and Crimson Liquid Glass
 *   wheel-open-<w>.png         the wheel open over the dock
 *   hover-*.png, press-*.png   under the pointer, and pressed
 *   at-home-*, at-diary-*      Home's and Personal note's pages showing
 *   unread-<w>.png             a Help & feedback answer waiting
 *   focus-pill-<w>.png         Focus's minimized capsule beside the dock
 *   reduced-<w>.png            reduced motion
 *   layout-*.png               (after) the layouts of accounts with fewer features
 *   transparency-*, forced-colors-*, lite-graphics-*, text-125-*, zoom-200-*
 *                              (after) what the device can ask for
 *   seq-*-<ms>.png             (after) the motion frame by frame, sharp: the reflection, a press, the
 *                              wheel opening and closing, today's entry saved
 *   *.webm                     (after, --video) the motion, recorded by Playwright
 *
 *     node scripts/dock/diamond-crystal-evidence.mjs --stage before [--build]
 *     node scripts/dock/diamond-crystal-evidence.mjs --stage after --video [--only a,b]
 */
import { chromium } from "playwright";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { APP, MOCK, enterDemo, mockEnv, newContext, openWheelItem, plus, root, serve, sleep, stopAll, waitFor } from "../flow/lib.mjs";

/** The theme, chosen where a student chooses it: Settings → Appearance. Checks it took. */
async function pickTheme(page, name) {
  await page.goto(`${APP}/settings`);
  await page.getByRole("radiogroup", { name: "Theme" }).getByRole("radio", { name: new RegExp(`^${name}`) }).click();
  const mode = { Lavender: "lavender", Light: "light", Dark: "dark", "Crimson Liquid Glass": "crimson-liquid-glass" }[name];
  await waitFor(`the ${name} theme`, () => page.evaluate((m) => document.documentElement.getAttribute("data-theme-mode") === m, mode));
  await sleep(600);
}

const argv = process.argv.slice(2);
const opt = (n, d) => (argv.includes(n) ? argv[argv.indexOf(n) + 1] : d);
const STAGE = opt("--stage", "after");
const ONLY = (opt("--only", "") || "").split(",").filter(Boolean);
const OUT = join(root, "docs/dock/evidence/diamond-crystal", STAGE);
mkdirSync(OUT, { recursive: true });
const log = [];
const note = (line) => {
  log.push(line);
  console.log(`  ${line}`);
};

const WIDTHS = [
  [320, 640, 3],
  [360, 780, 3],
  [390, 844, 3],
  [430, 932, 3],
  [768, 1024, 2],
  [1024, 768, 2],
  [1440, 900, 2],
  [1920, 1080, 1],
];

const dockNav = (page) => page.getByRole("navigation", { name: "Dock" });
const capsule = (page) => dockNav(page).locator("> div").last();

/** The dock and a margin round it, with room above for what rises out of it. */
async function crop(page, name, { pad = 28, above = 64, below = 18, extra = 0 } = {}) {
  const b = await capsule(page).boundingBox();
  const vw = page.viewportSize().width;
  const vh = page.viewportSize().height;
  const x = Math.max(0, b.x - pad - extra);
  const y = Math.max(0, b.y - above);
  await page.screenshot({ path: join(OUT, `${name}.png`), clip: { x, y, width: Math.min(vw - x, b.width + 2 * (pad + extra)), height: Math.min(vh - y, b.y - y + b.height + below) } });
}

/** Geometry of the dock as drawn: the capsule, each control, and (after) the crown's parts. */
const geometry = (page) =>
  page.evaluate(() => {
    const nav = document.querySelector('nav[aria-label="Dock"]');
    const cap = nav.querySelector(":scope > div:last-child");
    const box = (el) => {
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { x: Math.round(r.x * 10) / 10, y: Math.round(r.y * 10) / 10, w: Math.round(r.width * 10) / 10, h: Math.round(r.height * 10) / 10 };
    };
    const btn = document.querySelector('[data-testid="quick-actions-plus"]');
    return {
      viewport: [innerWidth, innerHeight],
      capsule: box(cap),
      home: box(cap.querySelector('a[aria-label="Home"]')),
      note: box(cap.querySelector('a[aria-label="Personal note"]')),
      button: box(btn),
      orb: box(btn?.querySelector('[data-dock-part="orb"]')),
      plate: box(btn?.querySelector('[data-dock-part="plate"]')),
      label: btn?.getAttribute("aria-label"),
      overflow: document.documentElement.scrollWidth - innerWidth,
    };
  });

/* ── local accounts on the mock ────────────────────────────────── */

const PASSWORD = `Crown-${Date.now()}!`;
const RUN = Date.now().toString(36);
const ANON = mockEnv.NEXT_PUBLIC_SUPABASE_ANON_KEY;

async function signUpApi(name, email) {
  const res = await fetch(`${MOCK}/auth/v1/signup`, { method: "POST", headers: { "content-type": "application/json", apikey: ANON }, body: JSON.stringify({ email, password: PASSWORD, data: { name } }) });
  const j = await res.json();
  if (!res.ok || !j.access_token) throw new Error(`couldn't sign up ${email}: ${JSON.stringify(j)}`);
  return { name, email, id: j.user.id, token: j.access_token };
}

async function sql(query) {
  const res = await fetch(`${MOCK}/__mock/sql`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ sql: query }) });
  if (!res.ok) throw new Error(`sql: ${await res.text()}`);
}

async function api(token, method, path, body) {
  const headers = { origin: APP, authorization: `Bearer ${token}` };
  if (body !== undefined) headers["content-type"] = "application/json";
  const res = await fetch(`${APP}${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  const json = await res.json().catch(() => null);
  if (!res.ok) throw new Error(`${method} ${path}: ${res.status} ${JSON.stringify(json)}`);
  return json?.data ?? json;
}

async function makeOwner(owner) {
  const guide = readFileSync(join(root, "docs", "ADMIN_SETUP.md"), "utf8");
  const block = /<!-- bootstrap-sql:start -->\s*```sql\n([\s\S]*?)```/.exec(guide)?.[1];
  await sql(block.replace("00000000-0000-0000-0000-000000000000", owner.id));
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

/** CSS animations running in the central button now. */
const runningIn = (page) => plus(page).evaluate((b) => b.getAnimations({ subtree: true }).filter((a) => a.playState === "running").length);
const settle = (page, what = "the button to be still") => waitFor(what, async () => (await runningIn(page)) === 0, 8000).then(() => sleep(250));

/* ── the captures ──────────────────────────────────────────────── */

async function closeUps(browser) {
  for (const [w, h, scale] of WIDTHS) {
    const ctx = await newContext(browser, { viewport: { width: w, height: h }, deviceScaleFactor: scale });
    const page = await ctx.newPage();
    await enterDemo(page);
    await page.goto(`${APP}/journal`);
    await page.locator("main h1").first().waitFor();
    await sleep(1800);
    await settle(page);
    await crop(page, `dock-logged-${w}`);
    note(`logged ${w}×${h}: ${JSON.stringify(await geometry(page))}`);
    await ctx.close();
  }
}

async function themes(browser) {
  for (const theme of ["Lavender", "Light", "Dark", "Crimson Liquid Glass"]) {
    for (const [w, h, scale] of [
      [1440, 900, 2],
      [390, 844, 3],
    ]) {
      const ctx = await newContext(browser, { viewport: { width: w, height: h }, deviceScaleFactor: scale });
      const page = await ctx.newPage();
      await enterDemo(page);
      // In the demo a reload starts the sample account afresh, theme and all: the dock is shot on Settings.
      await pickTheme(page, theme);
      await sleep(1800);
      await settle(page);
      await crop(page, `theme-${theme.toLowerCase().replace(/[^a-z]+/g, "-")}-${w}`, { pad: 40 });
      await ctx.close();
    }
  }
}

async function wheelOpen(browser) {
  for (const [w, h, scale] of [
    [390, 844, 3],
    [1440, 900, 2],
    [320, 640, 3],
  ]) {
    const ctx = await newContext(browser, { viewport: { width: w, height: h }, deviceScaleFactor: scale });
    const page = await ctx.newPage();
    await enterDemo(page);
    await page.goto(`${APP}/journal`);
    await page.locator("main h1").first().waitFor();
    await sleep(1500);
    await plus(page).click();
    await waitFor("the wheel to settle", () => page.evaluate(() => document.querySelector('[role="menu"][data-wheel]')?.getAttribute("data-rest") === "open"));
    await sleep(500);
    const wb = await page.getByRole("menu", { name: /^Quick actions/ }).boundingBox();
    const cb = await capsule(page).boundingBox();
    const x = Math.max(0, Math.min(wb.x, cb.x) - 24);
    const right = Math.min(w, Math.max(wb.x + wb.width, cb.x + cb.width) + 24);
    await page.screenshot({ path: join(OUT, `wheel-open-${w}.png`), clip: { x, y: Math.max(0, wb.y - 20), width: right - x, height: cb.y + cb.height + 16 - Math.max(0, wb.y - 20) } });
    note(`wheel open ${w}: wheel ${JSON.stringify(wb)} capsule ${JSON.stringify(cb)} ${JSON.stringify(await geometry(page))}`);
    await plus(page).click();
    await sleep(900);
    await crop(page, `wheel-closed-${w}`);
    await ctx.close();
  }
}

async function pointer(browser) {
  const ctx = await newContext(browser, { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  await enterDemo(page);
  await page.goto(`${APP}/journal`);
  await page.locator("main h1").first().waitFor();
  await sleep(1500);
  await settle(page);
  const b = await plus(page).boundingBox();
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  for (const ms of [120, 260, 700]) {
    await sleep(ms - (ms === 120 ? 0 : ms === 260 ? 120 : 260));
    await crop(page, `hover-${String(ms).padStart(4, "0")}ms`);
  }
  await page.mouse.down();
  await sleep(160);
  await crop(page, "press");
  await page.mouse.up();
  await page.mouse.move(10, 10);
  await sleep(900);
  // Keyboard focus, closed.
  await page.keyboard.press("Escape").catch(() => {});
  await sleep(600);
  await plus(page).focus();
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Tab");
  await sleep(300);
  await crop(page, "focus-ring");
  await ctx.close();
}

async function pages(browser) {
  for (const [w, h, scale] of [
    [1440, 900, 2],
    [390, 844, 3],
  ]) {
    const ctx = await newContext(browser, { viewport: { width: w, height: h }, deviceScaleFactor: scale });
    const page = await ctx.newPage();
    await enterDemo(page);
    await sleep(2400);
    await crop(page, `at-home-${w}`);
    await page.getByRole("link", { name: "Personal note", exact: true }).click();
    await page.waitForURL("**/diary");
    await sleep(2400);
    await crop(page, `at-diary-${w}`);
    await ctx.close();
  }
}

async function waitingAndUnread(browser) {
  // Focus for signed-in accounts needs its runtime switch (Admin Center → Platform settings).
  await sql("insert into public.platform_settings (key, value) values ('focus_enabled', 'true'::jsonb) on conflict (key) do update set value = excluded.value");
  const owner = await signUpApi("Crown Owner", `crown-owner-${RUN}@example.com`);
  await makeOwner(owner);
  const student = await signUpApi("Asha Rao", `crown-student-${RUN}@example.com`);
  const waiting = await signUpApi("Vikram Iyer", `crown-waiting-${RUN}@example.com`);
  // Nothing logged today: the invitation, then still.
  {
    const ctx = await newContext(browser, { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
    const page = await ctx.newPage();
    await signInUi(page, student);
    for (const [w, h] of [
      [1440, 900],
      [390, 844],
    ]) {
      await page.setViewportSize({ width: w, height: h });
      await page.goto(`${APP}/goals`);
      await page.locator("main h1").first().waitFor();
      const t0 = Date.now();
      if (w === 1440) {
        for (const ms of [300, 900, 1500, 2100, 2700, 3200, 3700]) {
          await sleep(Math.max(0, ms - (Date.now() - t0)));
          await crop(page, `invite-${String(ms).padStart(4, "0")}ms`);
        }
      }
      await settle(page, "the invitation to end");
      await crop(page, `dock-waiting-${w}`);
      note(`waiting ${w}: ${JSON.stringify(await geometry(page))}`);
    }
    await ctx.close();
  }
  // A Help & feedback answer waiting: the count on the button.
  const sent = await api(waiting.token, "POST", "/api/feedback", { category: "general", message: `CROWN-${RUN}: evidence`, includeDetails: false, context: {}, screenshot: null });
  await api(owner.token, "PUT", `/api/admin/feedback/${sent.id}/response`, { response: `Answered (${RUN}).` });
  for (const [w, h, scale] of [
    [390, 844, 3],
    [1440, 900, 2],
  ]) {
    const ctx = await newContext(browser, { viewport: { width: w, height: h }, deviceScaleFactor: scale });
    const page = await ctx.newPage();
    await signInUi(page, waiting);
    await page.getByRole("button", { name: /Help & feedback: the team answered a message$/ }).waitFor({ timeout: 20_000 });
    await page.goto(`${APP}/goals`);
    await page.locator("main h1").first().waitFor();
    await settle(page, "the invitation to end");
    await crop(page, `unread-${w}`);
    note(`unread ${w}: ${JSON.stringify(await geometry(page))}`);
    await ctx.close();
  }
}

/** Focus's capsule beside the dock: a Pomodoro started, then the workspace closed. */
async function focusPill(browser) {
  for (const [w, h] of [
    [320, 640],
    [360, 780],
    [390, 844],
    [430, 932],
    [768, 1024],
    [1440, 900],
  ]) {
    const ctx = await newContext(browser, { viewport: { width: w, height: h }, deviceScaleFactor: w >= 768 ? 2 : 3 });
    const page = await ctx.newPage();
    await enterDemo(page);
    await openWheelItem(page, "wheel-focus");
    await page.getByTestId("focus-start").click();
    await page.getByTestId("focus-live").waitFor();
    await page.getByTestId("focus-minimize").click();
    await page.getByTestId("focus-minimized").waitFor();
    await sleep(1400);
    const d = await capsule(page).boundingBox();
    const p = await page.getByTestId("focus-minimized").boundingBox();
    const g = await geometry(page);
    const crown = g.orb ? [g.orb.x, g.orb.x + g.orb.w] : null;
    note(`focus pill ${w}: dock ${Math.round(d.x)}–${Math.round(d.x + d.width)}, pill ${Math.round(p.x)}–${Math.round(p.x + p.width)} of ${w}${crown ? `, orb ${crown.map(Math.round).join("–")}` : ""}`);
    if (p.x < d.x + d.width || p.x + p.width > w) note(`!! the capsule overlaps the dock or runs off at ${w}px`);
    await page.screenshot({ path: join(OUT, `focus-pill-${w}.png`), clip: { x: 0, y: Math.max(0, d.y - 64), width: w, height: d.height + 82 } });
    await ctx.close();
  }
}

async function reduced(browser) {
  for (const [w, h, scale] of [
    [390, 844, 3],
    [1440, 900, 2],
  ]) {
    const ctx = await newContext(browser, { viewport: { width: w, height: h }, deviceScaleFactor: scale, reducedMotion: "reduce" });
    const page = await ctx.newPage();
    await enterDemo(page);
    await page.goto(`${APP}/journal`);
    await page.locator("main h1").first().waitFor();
    await sleep(1200);
    const moving = await runningIn(page);
    await crop(page, `reduced-${w}`);
    note(`reduced motion ${w}: ${moving} animations running in the button`);
    await ctx.close();
  }
}

/**
 * (after) The layouts an account with fewer features gets. Feature access
 * grants every account everything today (lib/features.ts has one provider),
 * so these are drawn by hiding the controls the account wouldn't have, as
 * the dock lays out what remains (dockLayout in lib/dock-today.ts decides
 * which controls there are; tests/dock-today.test.ts covers every case).
 * The wheel is opened and closed in each, to check it still rises from and
 * falls back into the orb's centre.
 */
async function layouts(browser) {
  const variants = [
    ["home-crown-note", []],
    ["home-crown", ["note"]],
    ["crown-note", ["home"]],
    ["crown", ["home", "note"]],
    ["home", ["crown", "note"]],
    ["note", ["home", "crown"]],
  ];
  for (const [w, h, scale] of [
    [390, 844, 3],
    [1440, 900, 2],
    [320, 640, 3],
  ]) {
    const ctx = await newContext(browser, { viewport: { width: w, height: h }, deviceScaleFactor: scale });
    const page = await ctx.newPage();
    await enterDemo(page);
    await page.goto(`${APP}/journal`);
    await page.locator("main h1").first().waitFor();
    await sleep(1800);
    for (const [name, hide] of variants) {
      await page.evaluate((hidden) => {
        const cap = document.querySelector('nav[aria-label="Dock"] > div:last-child');
        const parts = { home: cap.querySelector('a[aria-label="Home"]'), crown: cap.querySelector('[data-testid="quick-actions-plus"]'), note: cap.querySelector('a[aria-label="Personal note"]') };
        for (const [k, el] of Object.entries(parts)) el.style.display = hidden.includes(k) ? "none" : "";
        const left = Object.keys(parts).filter((k) => !hidden.includes(k));
        cap.dataset.layout = left.join(" ");
        // One control without the Crown: the round dock (.single).
        if (left.length === 1 && left[0] !== "crown") cap.style.setProperty("--slot", "var(--quick-actions-height)");
        else cap.style.removeProperty("--slot");
      }, hide);
      await page.mouse.move(1, 1);
      await sleep(450);
      await crop(page, `layout-${name}-${w}`, { pad: 34 });
      const g = await geometry(page);
      let fell = null;
      if (!hide.includes("crown")) {
        await plus(page).click();
        await waitFor("the wheel to settle", () => page.evaluate(() => document.querySelector('[role="menu"][data-wheel]')?.getAttribute("data-rest") === "open"));
        await plus(page).click();
        await waitFor("the wheel to rest", () => page.evaluate(() => document.querySelector('[role="menu"][data-wheel]')?.getAttribute("data-rest") === "closed"));
        // The orb where it rests, with nothing under the pointer to lift it.
        await page.mouse.move(1, 1);
        await sleep(350);
        fell = await page.evaluate(() => {
          const wheel = document.querySelector('[role="menu"][data-wheel]').getBoundingClientRect();
          const orb = document.querySelector('[data-dock-part="orb"]').getBoundingClientRect();
          return { dx: Math.round((wheel.x + wheel.width / 2 - (orb.x + orb.width / 2)) * 10) / 10, dy: Math.round((wheel.y + wheel.height / 2 - (orb.y + orb.height / 2)) * 10) / 10 };
        });
        if (Math.abs(fell.dx) > 1.5 || Math.abs(fell.dy) > 1.5) note(`!! ${name} at ${w}: the wheel rests off the orb's centre ${JSON.stringify(fell)}`);
      }
      note(`layout ${name} ${w}: capsule ${g.capsule.w}×${g.capsule.h} at ${g.capsule.x}, orb ${g.orb ? `${g.orb.w} at ${g.orb.x + g.orb.w / 2}` : "-"}, published width ${await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--quick-actions-w").trim())}${fell ? `, wheel rests at the orb ±${Math.max(Math.abs(fell.dx), Math.abs(fell.dy))}px` : ""}`);
    }
    await ctx.close();
  }
}

/** (after) What the device can ask for: reduced transparency, forced colours, lite graphics, zoom and larger text. */
async function accessibility(browser) {
  const variants = [
    ["transparency-reduced", async (page) => page.evaluate(() => document.documentElement.setAttribute("data-transparency", "reduced"))],
    ["forced-colors", async (page) => page.emulateMedia({ forcedColors: "active" })],
    ["lite-graphics", async (page) => page.evaluate(() => document.documentElement.setAttribute("data-graphics", "lite"))],
    ["text-125", async (page) => page.evaluate(() => (document.documentElement.style.fontSize = "125%"))],
  ];
  for (const [w, h, scale] of [
    [390, 844, 3],
    [1440, 900, 2],
  ]) {
    for (const [name, apply] of variants) {
      const ctx = await newContext(browser, { viewport: { width: w, height: h }, deviceScaleFactor: scale });
      const page = await ctx.newPage();
      await enterDemo(page);
      await page.goto(`${APP}/journal`);
      await page.locator("main h1").first().waitFor();
      await sleep(1600);
      await apply(page);
      await sleep(500);
      await crop(page, `${name}-${w}`, { above: name === "text-125" ? 84 : 64 });
      const g = await geometry(page);
      note(`${name} ${w}: ${JSON.stringify({ capsule: g.capsule, orb: g.orb, plate: g.plate, overflow: g.overflow })}`);
      if (name === "forced-colors") {
        await plus(page).focus();
        await page.keyboard.press("Shift+Tab");
        await page.keyboard.press("Tab");
        await sleep(300);
        await crop(page, `${name}-focus-${w}`);
      }
      await ctx.close();
    }
  }
  // Browser zoom at 200 %: a 1440 px window lays out as 720 px at twice the pixels.
  const ctx = await newContext(browser, { viewport: { width: 720, height: 450 }, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  await enterDemo(page);
  await page.goto(`${APP}/journal`);
  await page.locator("main h1").first().waitFor();
  await sleep(1600);
  await crop(page, "zoom-200-1440");
  const g = await geometry(page);
  note(`zoom 200% (1440 → 720): ${JSON.stringify({ capsule: g.capsule, orb: g.orb, overflow: g.overflow })}`);
  await ctx.close();
}

/* ── (after) the motion, frame by frame, sharp ──────────────────── */

/** Screenshots of a region as fast as they can be taken, for a while; each named by when it was taken. */
async function burst(page, name, region, ms, { jpeg = false } = {}) {
  const t0 = Date.now();
  const taken = [];
  while (Date.now() - t0 < ms) {
    const at = Date.now() - t0;
    const file = `${name}-${String(at).padStart(4, "0")}ms.${jpeg ? "jpg" : "png"}`;
    await page.screenshot({ path: join(OUT, file), clip: region, ...(jpeg ? { type: "jpeg", quality: 82 } : {}) });
    taken.push(at);
  }
  note(`${name}: ${taken.length} frames at ${taken.join(", ")} ms`);
}

/** The region round the Crown, with room above for the orb and what rises from it. */
async function crownRegion(page, { above = 40, below = 8, side = 30 } = {}) {
  const b = await plus(page).boundingBox();
  const orb = await page.locator('[data-dock-part="orb"]').boundingBox();
  return { x: b.x - side, y: orb.y - above, width: b.width + side * 2, height: b.y + b.height + below - (orb.y - above) };
}

async function sequences(browser) {
  // The reflection crossing the plate under the pointer (desktop, a mouse).
  {
    const ctx = await newContext(browser, { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 3 });
    const page = await ctx.newPage();
    await enterDemo(page);
    await page.goto(`${APP}/journal`);
    await page.locator("main h1").first().waitFor();
    await sleep(1800);
    await settle(page);
    const region = await crownRegion(page, { above: 14, side: 18 });
    const b = await plus(page).boundingBox();
    await page.mouse.move(b.x + b.width / 2, b.y + b.height - 4);
    await burst(page, "seq-reflection", region, 700);
    await page.mouse.move(1, 1);
    await sleep(600);
    // Pressed, and let go: the orb and the plate give together.
    await page.mouse.move(b.x + b.width / 2, b.y + b.height - 4);
    await sleep(700);
    await page.mouse.down();
    await burst(page, "seq-press", region, 260);
    await page.mouse.up();
    await burst(page, "seq-release", region, 300);
    await page.keyboard.press("Escape");
    await ctx.close();
  }
  // The wheel rising out of the orb and falling back into it (a phone).
  {
    const ctx = await newContext(browser, { viewport: { width: 390, height: 844 }, deviceScaleFactor: 1.5 });
    const page = await ctx.newPage();
    await enterDemo(page);
    await page.goto(`${APP}/journal`);
    await page.locator("main h1").first().waitFor();
    await sleep(1800);
    await settle(page);
    const d = await capsule(page).boundingBox();
    const region = { x: 0, y: d.y - 360, width: 390, height: 360 + d.height + 6 };
    await plus(page).click();
    await burst(page, "seq-wheel-open", region, 560, { jpeg: true });
    await sleep(500);
    await plus(page).click();
    await burst(page, "seq-wheel-close", region, 460, { jpeg: true });
    await ctx.close();
  }
  // Today's entry saved: the ring closes, the check settles, the reflection crosses the plate, the words become Logged.
  {
    const who = await signUpApi("Arjun Menon", `crown-seq-${RUN}@example.com`);
    const ctx = await newContext(browser, { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 3 });
    const page = await ctx.newPage();
    await signInUi(page, who);
    await page.goto(`${APP}/subjects`);
    await page.locator("main h1").first().waitFor();
    await settle(page, "the invitation to end");
    const region = await crownRegion(page, { above: 14, side: 18 });
    await plus(page).click();
    await page.getByTestId("wheel-log-entry").waitFor();
    await sleep(400);
    await page.getByTestId("wheel-log-entry").click();
    const capture = page.getByRole("dialog", { name: "Daily Capture", exact: true });
    await capture.waitFor();
    await capture.getByRole("button", { name: /Add a subject/ }).click();
    await capture.getByLabel("Subject 1", { exact: true }).selectOption({ label: "Polity & Governance" });
    await capture.getByLabel("Hours for subject 1", { exact: true }).fill("2");
    await capture.getByRole("button", { name: "Save All Changes", exact: true }).click();
    await waitFor("the ring to start closing", () => page.evaluate(() => Boolean(document.querySelector('[data-testid="quick-actions-plus"] [data-closing]'))), 10_000);
    await burst(page, "seq-logged", region, 1700);
    await ctx.close();
  }
}

/* ── (after, --video) the motion, recorded by Playwright ─────────── */

async function record(browser, name, opts, run) {
  const dir = join(root, ".echo-cache/crown-video");
  mkdirSync(dir, { recursive: true });
  const ctx = await newContext(browser, { ...opts, recordVideo: { dir, size: opts.viewport } });
  const page = await ctx.newPage();
  await run(page);
  const v = page.video();
  await ctx.close();
  await v.saveAs(join(OUT, `${name}.webm`));
  await v.delete();
  note(`video ${name}.webm`);
}

async function videos(browser) {
  // A local account with nothing logged today, signed in once and carried into each recording.
  const who = await signUpApi("Meera Shah", `crown-video-${RUN}@example.com`);
  const statePath = join(root, ".echo-cache/crown-video/state.json");
  {
    const ctx = await newContext(browser, { viewport: { width: 1024, height: 640 } });
    const page = await ctx.newPage();
    await signInUi(page, who);
    mkdirSync(join(root, ".echo-cache/crown-video"), { recursive: true });
    await ctx.storageState({ path: statePath });
    await ctx.close();
  }
  const phone = { viewport: { width: 430, height: 932 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true };
  const desk = { viewport: { width: 1024, height: 640 }, deviceScaleFactor: 1 };

  await record(browser, "1-invitation", { ...phone, storageState: statePath }, async (page) => {
    for (const path of ["/goals", "/revision"]) {
      await page.goto(`${APP}${path}`);
      await page.locator("main h1").first().waitFor();
      await sleep(4800);
    }
  });

  await record(browser, "2-nameplate-reflection", desk, async (page) => {
    await enterDemo(page);
    await page.goto(`${APP}/journal`);
    await page.locator("main h1").first().waitFor();
    await sleep(1500);
    const b = await plus(page).boundingBox();
    for (let i = 0; i < 3; i++) {
      await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 8 });
      await sleep(1100);
      await page.mouse.move(b.x + b.width / 2, b.y - 140, { steps: 8 });
      await sleep(700);
    }
  });

  await record(browser, "3-press", desk, async (page) => {
    await enterDemo(page);
    await page.goto(`${APP}/journal`);
    await page.locator("main h1").first().waitFor();
    await sleep(1500);
    const b = await plus(page).boundingBox();
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 6 });
    await sleep(600);
    for (let i = 0; i < 2; i++) {
      await page.mouse.down();
      await sleep(450);
      await page.mouse.up();
      await sleep(1200);
      await page.keyboard.press("Escape");
      await sleep(900);
    }
  });

  await record(browser, "4-wheel-open-close", phone, async (page) => {
    await enterDemo(page);
    await page.goto(`${APP}/journal`);
    await page.locator("main h1").first().waitFor();
    await sleep(1500);
    for (let i = 0; i < 2; i++) {
      await plus(page).tap();
      await sleep(1400);
      await plus(page).tap();
      await sleep(1200);
    }
  });

  await record(browser, "5-logged-transition", { ...desk, storageState: statePath }, async (page) => {
    await page.goto(`${APP}/subjects`);
    await page.locator("main h1").first().waitFor();
    await sleep(5000);
    await plus(page).click();
    await page.getByTestId("wheel-log-entry").waitFor();
    await sleep(500);
    await page.getByTestId("wheel-log-entry").click();
    const capture = page.getByRole("dialog", { name: "Daily Capture", exact: true });
    await capture.waitFor();
    await capture.getByRole("button", { name: /Add a subject/ }).click();
    await capture.getByLabel("Subject 1", { exact: true }).selectOption({ label: "Polity & Governance" });
    await capture.getByLabel("Hours for subject 1", { exact: true }).fill("2");
    await sleep(500);
    await capture.getByRole("button", { name: "Save All Changes", exact: true }).click();
    await sleep(3500);
  });

  await record(browser, "6-home-and-note", desk, async (page) => {
    await enterDemo(page);
    await page.goto(`${APP}/journal`);
    await page.locator("main h1").first().waitFor();
    await sleep(1500);
    const home = page.getByRole("link", { name: "Home", exact: true }).last();
    const noteLink = page.getByRole("link", { name: "Personal note", exact: true });
    await home.hover();
    await sleep(1000);
    await home.click();
    await page.waitForURL("**/dashboard");
    await sleep(2400);
    await noteLink.hover();
    await sleep(1000);
    await noteLink.click();
    await page.waitForURL("**/diary");
    await sleep(2600);
  });
}

const CAPTURES = { closeUps, themes, wheelOpen, pointer, pages, waitingAndUnread, focusPill, reduced, ...(STAGE === "after" ? { layouts, accessibility, sequences } : {}), ...(argv.includes("--video") ? { videos } : {}) };

async function main() {
  await serve();
  const browser = await chromium.launch();
  try {
    for (const [name, fn] of Object.entries(CAPTURES)) {
      if (ONLY.length && !ONLY.includes(name)) continue;
      process.stdout.write(`• ${name} …\n`);
      await fn(browser);
    }
  } finally {
    writeFileSync(join(OUT, "capture-log.txt"), `${STAGE} — ${new Date().toISOString()}\n${log.join("\n")}\n`);
    await browser.close();
    stopAll();
  }
}

main().catch((e) => {
  console.error(e);
  stopAll();
  process.exit(1);
});
