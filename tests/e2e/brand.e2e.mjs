#!/usr/bin/env node
/**
 * The DoOrDie emblem (components/brand) where people see it, in a real
 * browser against the local mock Supabase: the public site's header, hero,
 * closing section and footer; sign-in; the app's rail, sidebar and phone
 * top bar and menu; the start-up screen; the offline and updating pages; the
 * Admin Center. In each theme it
 * applies to, at desktop and phone widths, with screenshots in
 * docs/brand/evidence. It checks the emblem is the brand's own image
 * (loaded, sharp enough for its size, not stretched, never recoloured), the
 * old drawn mark is gone, and the page's icons, manifest and logo resolve.
 *
 *     npm run test:e2e:brand                   # builds against the mock, then runs
 *     npm run test:e2e:brand -- --no-build     # reuse the last build
 */
import { spawn, execFileSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const APP = "http://localhost:3100";
const MOCK = "http://localhost:54321";
const PASSWORD = `Brand-${Date.now()}!`;
const RUN = Date.now().toString(36);
const SHOTS = join(root, "docs", "brand", "evidence");
mkdirSync(SHOTS, { recursive: true });
const REUSE = process.argv.includes("--no-build");

const mockEnv = Object.fromEntries(
  execFileSync("node", ["scripts/mock-supabase.mjs", "--print-env"], { cwd: root, encoding: "utf8" })
    .trim()
    .split("\n")
    .map((line) => line.split(/=(.*)/s).slice(0, 2)),
);
const env = { ...process.env, ...mockEnv, NEXT_TELEMETRY_DISABLED: "1", MOCK_APP_URL: APP };
const ANON = mockEnv.NEXT_PUBLIC_SUPABASE_ANON_KEY;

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

let passed = 0;
async function scenario(name, fn) {
  process.stdout.write(`• ${name} … `);
  await fn();
  passed++;
  console.log("✓");
}
function check(cond, message) {
  if (!cond) throw new Error(message);
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function signUp(name, email) {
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
  const j = await res.json().catch(() => null);
  check(res.ok, `sql: ${JSON.stringify(j)}`);
  return j;
}
async function seed(who) {
  const day = (n) => new Date(Date.now() - n * 86_400_000).toISOString().slice(0, 10);
  const data = {
    profile: { name: who.name, examDate: "2028-05-28", startDate: "2026-10-01", targetExam: "UPSC CSE 2028", attemptNumber: 1, optionalSubject: "", dailyHourTarget: 8, onboardedAt: "2026-10-01", timezone: "Asia/Kolkata" },
    journal: [2, 1].map((n) => ({ id: `j${n}`, date: day(n), blocks: [{ subjectId: "polity", hours: 2 }], totalHours: 2, mood: 3, energy: 3, motivation: 3, focus: 3 })),
  };
  const res = await fetch(`${MOCK}/rest/v1/rpc/save_chronicle_state`, {
    method: "POST",
    headers: { "content-type": "application/json", apikey: ANON, authorization: `Bearer ${who.token}` },
    body: JSON.stringify({ p_data: data, p_base_version: 0 }),
  });
  check(res.ok, `seeding ${who.email}: ${res.status} ${await res.text()}`);
}
async function makeOwner(owner) {
  const guide = (await import("node:fs")).readFileSync(join(root, "docs", "ADMIN_SETUP.md"), "utf8");
  const block = /<!-- bootstrap-sql:start -->\s*```sql\n([\s\S]*?)```/.exec(guide)?.[1];
  check(block, "the setup guide has the bootstrap SQL");
  await sql(block.replace("00000000-0000-0000-0000-000000000000", owner.id));
}

async function newContext(browser, who, opts = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce", storageState: who?.state, ...opts });
  await ctx.addInitScript(() => {
    try {
      localStorage.setItem("doordie:walkthrough:auto", "off");
    } catch {}
  });
  return ctx;
}
async function skipSleepPrompt(page, wait = 3000) {
  const prompt = page.getByTestId("sleep-prompt");
  if (await prompt.waitFor({ timeout: wait }).then(() => true, () => false)) {
    await prompt.getByRole("button", { name: "Skip for today" }).click();
    await prompt.waitFor({ state: "detached" });
  }
}
async function enrol(browser, who) {
  const ctx = await newContext(browser, null);
  const page = await ctx.newPage();
  await page.goto(`${APP}/login?next=%2Fdashboard`);
  await page.getByLabel("Email").fill(who.email);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await skipSleepPrompt(page, 10_000);
  try {
    // A student lands in the app; the owner, a Super Admin, in the Admin Center.
    await page.getByRole("button", { name: /^Account:/ }).or(page.getByText("Admin Center")).first().waitFor({ timeout: 30_000 });
  } catch (e) {
    mkdirSync(join(root, ".debug"), { recursive: true });
    await page.screenshot({ path: join(root, ".debug", `brand-enrol-${who.name.replace(/\W+/g, "-")}.png`) });
    throw new Error(`${who.email} didn't reach the app (${page.url()}): ${e.message}`);
  }
  who.state = await ctx.storageState();
  await ctx.close();
}
const themeRadio = (page, name) => page.getByRole("radiogroup", { name: "Theme" }).getByRole("radio", { name: new RegExp(`^${name}`) });
async function chooseTheme(page, label, mode) {
  await page.goto(`${APP}/settings`);
  await skipSleepPrompt(page, 1500);
  await themeRadio(page, label).click();
  for (let i = 0; i < 40 && (await page.evaluate(() => document.documentElement.dataset.themeMode)) !== mode; i++) await sleep(150);
  await sleep(500);
}

const THEMES = [
  ["Lavender", "lavender"],
  ["Light", "light"],
  ["Dark", "dark"],
  ["Crimson Liquid Glass", "crimson-liquid-glass"],
];

/**
 * Every emblem on the page: the brand's own image, loaded, not stretched, with
 * enough pixels for its size on this screen, and no colour filter of its own.
 */
async function emblems(page) {
  return page.evaluate(() =>
    [...document.querySelectorAll("[data-brand-mark] img")]
      .filter((img) => {
        const r = img.getBoundingClientRect();
        return r.bottom > 0 && r.top < innerHeight;
      })
      .map((img) => {
        const box = img.getBoundingClientRect();
        const cs = getComputedStyle(img);
        return {
          src: img.currentSrc,
          complete: img.complete && img.naturalWidth > 0,
          w: box.width,
          h: box.height,
          natural: img.naturalWidth,
          dpr: window.devicePixelRatio,
          visible: box.width > 0 && box.height > 0 && cs.visibility !== "hidden",
          filter: cs.filter,
        };
      })
      .filter((e) => e.visible),
  );
}
async function checkEmblems(page, where, { min = 1 } = {}) {
  // On screen: those further down are lazy, and load as they come near.
  const onScreen = () =>
    [...document.querySelectorAll("[data-brand-mark] img")].filter((i) => {
      const r = i.getBoundingClientRect();
      return r.width > 0 && r.bottom > 0 && r.top < innerHeight && getComputedStyle(i).visibility !== "hidden";
    });
  await page.waitForFunction(`(${onScreen.toString()})().every((i) => i.complete && i.naturalWidth > 0)`, null, { timeout: 15_000 });
  const list = await emblems(page);
  check(list.length >= min, `${where}: ${list.length} emblems on screen`);
  for (const e of list) {
    check(e.complete, `${where}: an emblem didn't load (${e.src})`);
    check(/\/brand\/doordie-mark-(64|128|256)\.webp\?v=/.test(e.src), `${where}: not the brand's image: ${e.src}`);
    check(Math.abs(e.w - e.h) < 0.6, `${where}: stretched ${e.w}×${e.h}`);
    // naturalWidth is in CSS pixels for a srcset image: the file chosen says how many there really are.
    const px = Number(/doordie-mark-(\d+)\.webp/.exec(e.src)?.[1]);
    check(px >= Math.min(256, Math.ceil(e.w * e.dpr) - 1), `${where}: the ${px}px image for ${e.w}px at ${e.dpr}x`);
    check(!/hue-rotate|invert|grayscale|sepia|saturate|brightness/.test(e.filter), `${where}: the emblem is recoloured (${e.filter})`);
  }
  const oldMarks = await page.evaluate(() => document.querySelectorAll('svg circle[r="12.5"]').length);
  check(oldMarks === 0, `${where}: ${oldMarks} old drawn marks still on the page`);
  return list;
}
const shot = (page, name, opts = {}) => page.screenshot({ path: join(SHOTS, `${name}.jpg`), type: "jpeg", quality: 80, ...opts });

async function scenarios(browser, { owner, student }) {
  await scenario("the page's icons, manifest and logo are the new set, and every one resolves", async () => {
    const html = await (await fetch(`${APP}/`)).text();
    const links = [...html.matchAll(/<link[^>]+rel="(icon|apple-touch-icon|manifest)"[^>]*>/g)].map((m) => m[0]);
    const hrefs = links.map((l) => /href="([^"]+)"/.exec(l)[1].replace(/&amp;/g, "&"));
    for (const size of ["16x16", "32x32", "48x48", "192x192", "512x512"]) check(links.some((l) => l.includes(`sizes="${size}"`) && l.includes('rel="icon"')), `an icon link at ${size}`);
    check(hrefs.some((h) => h.startsWith("/favicon.ico")), "favicon.ico is linked");
    check(links.some((l) => l.includes('rel="apple-touch-icon"') && l.includes("180x180")), "the Apple touch icon");
    check(!hrefs.some((h) => /\?v=2$/.test(h)), `a previous version is still linked: ${hrefs.join(" ")}`);
    const manifest = await (await fetch(`${APP}/manifest.webmanifest`)).json();
    const logo = /"logo":\{"@type":"ImageObject","url":"([^"]+)"/.exec(html)?.[1];
    check(logo && /\/brand\/doordie-logo-512\.png\?v=/.test(logo), `the organisation logo: ${logo}`);
    const all = new Set([...hrefs, ...manifest.icons.map((i) => i.src), ...manifest.shortcuts.flatMap((s) => s.icons.map((i) => i.src)), new URL(logo).pathname + new URL(logo).search]);
    for (const href of all) {
      const res = await fetch(`${APP}${href}`);
      const type = res.headers.get("content-type") ?? "";
      check(res.ok && /image|manifest/.test(type), `${href}: ${res.status} ${type}`);
      if (href.startsWith("/icons/") || href.startsWith("/brand/")) check(/immutable/.test(res.headers.get("cache-control") ?? ""), `${href} isn't cached for good: ${res.headers.get("cache-control")}`);
    }
    for (const m of manifest.icons) check(/\?v=[a-z0-9]{10}$/.test(m.src), `manifest icon without the version: ${m.src}`);
    // The stable addresses, without a version, for links from elsewhere: served, and not kept for good.
    for (const href of ["/brand/doordie-logo-512.png", "/brand/doordie-mark-512.png"]) {
      const res = await fetch(`${APP}${href}`);
      check(res.ok && res.headers.get("content-type") === "image/png", `${href}: ${res.status} ${res.headers.get("content-type")}`);
      check(!/immutable/.test(res.headers.get("cache-control") ?? ""), `${href} without a version is cached for good: ${res.headers.get("cache-control")}`);
    }
    console.log(`\n   (${all.size} icon and logo URLs, all 200; the stable logo addresses revalidate)`);
  });

  await scenario("the public site: header, hero, the ring, the closing section and the footer, at 1440 and 390", async () => {
    for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
      const ctx = await newContext(browser, null, { viewport, ...(viewport.width < 768 ? { deviceScaleFactor: 3, isMobile: true, hasTouch: true } : { deviceScaleFactor: 2 }) });
      const page = await ctx.newPage();
      await page.goto(`${APP}/`);
      await page.locator("header [data-brand-mark]").first().waitFor();
      await checkEmblems(page, `home at ${viewport.width}`, { min: 2 });
      await sleep(600);
      await shot(page, `home-${viewport.width}`);
      await page.locator("header a[aria-label='DoOrDie home']").first().screenshot({ path: join(SHOTS, `header-logo-${viewport.width}.png`) });
      for (const sel of ["#start", "footer"]) {
        await page.locator(sel).first().scrollIntoViewIfNeeded();
        await sleep(900);
        await checkEmblems(page, `${sel} at ${viewport.width}`);
      }
      await page.locator("footer").first().screenshot({ path: join(SHOTS, `footer-${viewport.width}.jpg`), type: "jpeg", quality: 80 });
      await ctx.close();
    }
  });

  await scenario("hovering the header's emblem lights its orb, and leaves it as it was", async () => {
    const ctx = await newContext(browser, null, { deviceScaleFactor: 2, reducedMotion: "no-preference" });
    const page = await ctx.newPage();
    await page.goto(`${APP}/`);
    const link = page.locator("header a[aria-label='DoOrDie home']").first();
    await link.waitFor();
    const glow = link.locator(".brand-mark__glow");
    check((await glow.evaluate((e) => getComputedStyle(e).opacity)) === "0", "the light is off at rest");
    await link.hover();
    await sleep(700);
    check(Number(await glow.evaluate((e) => getComputedStyle(e).opacity)) > 0.9, "the orb lights on hover");
    await link.screenshot({ path: join(SHOTS, "header-logo-hover.png") });
    const img = await link.locator("img").evaluate((e) => getComputedStyle(e).filter);
    check(!/hue-rotate|invert|saturate/.test(img), `hover recolours the emblem: ${img}`);
    await page.mouse.move(700, 600);
    await sleep(700);
    check((await glow.evaluate((e) => getComputedStyle(e).opacity)) === "0", "the light goes out again");
    await ctx.close();
  });

  await scenario("sign-in, at 1440 and 390", async () => {
    for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
      const ctx = await newContext(browser, null, { viewport, deviceScaleFactor: viewport.width < 768 ? 3 : 2 });
      const page = await ctx.newPage();
      await page.goto(`${APP}/login`);
      await page.getByLabel("Email").waitFor();
      await checkEmblems(page, `sign-in at ${viewport.width}`);
      await sleep(400);
      await shot(page, `sign-in-${viewport.width}`);
      await ctx.close();
    }
  });

  await scenario("the app in every theme: the menu's emblem at 390, and the desktop sidebar's wordmark as before", async () => {
    const ctx = await newContext(browser, student, { deviceScaleFactor: 2 });
    const page = await ctx.newPage();
    // Signed in on a desktop, the rail shows the account and the sidebar the wordmark alone, as it always has.
    await page.goto(`${APP}/dashboard`);
    await page.getByRole("button", { name: /^Account:/ }).first().waitFor({ timeout: 30_000 });
    await skipSleepPrompt(page, 1500);
    await checkEmblems(page, "dashboard 1440", { min: 0 });
    await sleep(700);
    await shot(page, "app-lavender-1440");
    for (const [label, mode] of THEMES) {
      await page.setViewportSize({ width: 1440, height: 900 });
      await chooseTheme(page, label, mode);
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto(`${APP}/dashboard`);
      await page.getByRole("button", { name: "Open menu" }).first().waitFor({ timeout: 30_000 });
      await skipSleepPrompt(page, 1500);
      await page.getByRole("button", { name: "Open menu" }).first().click();
      const brand = page.locator("#app-sidebar a[href='/dashboard']").first();
      await brand.locator("[data-brand-mark]").waitFor();
      await sleep(700);
      await checkEmblems(page, `menu ${mode} 390`);
      await shot(page, `app-${mode}-390-menu`);
      await brand.screenshot({ path: join(SHOTS, `menu-brand-${mode}.png`) });
      await page.keyboard.press("Escape");
    }
    await page.setViewportSize({ width: 1440, height: 900 });
    await chooseTheme(page, "Lavender", "lavender");
    await ctx.close();
  });

  await scenario("the start-up screen shows the emblem in the ripple, while the account loads", async () => {
    // Signed in, on a device without the account's records yet (only the
    // session is carried over): the app waits for the cloud copy on the
    // start-up screen ("Loading your chronicle…"). Holding that request keeps
    // the screen up long enough to look at.
    const sessionOnly = {
      cookies: student.state.cookies,
      origins: student.state.origins.map((o) => ({ ...o, localStorage: o.localStorage.filter((e) => e.name === "upsc-chronicle-auth") })),
    };
    const ctx = await newContext(browser, { state: sessionOnly }, { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
    const page = await ctx.newPage();
    let release;
    const held = new Promise((r) => (release = r));
    await page.route(/\/rest\/v1\/(chronicle_state|rpc\/chronicle_)/, async (route) => {
      await held;
      await route.continue().catch(() => {});
    });
    await page.goto(`${APP}/dashboard`, { waitUntil: "domcontentloaded" });
    await page.getByText("Loading your chronicle…").waitFor({ timeout: 20_000 });
    const inRipple = () => [...document.querySelectorAll(".fluid-ripple [data-brand-mark] img")];
    await page.waitForFunction(`(${inRipple.toString()})().length > 0 && (${inRipple.toString()})().every((i) => i.complete && i.naturalWidth > 0)`, null, { timeout: 10_000 });
    await sleep(400);
    await checkEmblems(page, "start-up 390");
    check((await page.locator(".fluid-ripple [data-brand-mark] img").count()) === 1, "one emblem, in the ripple");
    await shot(page, "start-up-390");
    release();
    // Released, the workspace opens as usual.
    await page.getByRole("button", { name: "Open menu" }).first().waitFor({ timeout: 30_000 });
    await ctx.close();
  });

  await scenario("the offline and updating pages, in Lavender and Dark", async () => {
    const ctx = await newContext(browser, null, { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3 });
    const page = await ctx.newPage();
    // The updating page's handover module leaves at once when no update is under way: held, so the page stays.
    await page.route("**/revel-handover.mjs", (route) => route.abort());
    for (const path of ["offline", "updating"]) {
      for (const [surface, edge] of [["lavender", true], ["black", false]]) {
        await page.goto(`${APP}/${path}.html`);
        await page.evaluate((s) => (document.documentElement.dataset.surface = s), surface);
        const img = page.locator(".mark img");
        await img.evaluate((i) => i.decode());
        const got = await img.evaluate((i) => ({ src: i.currentSrc, natural: i.naturalWidth, w: i.getBoundingClientRect().width, filter: getComputedStyle(i).filter }));
        check(/\/brand\/doordie-mark-64\.webp\?v=/.test(got.src) && got.natural === 64 && got.w === 30, `${path} ${surface}: ${JSON.stringify(got)}`);
        check(edge ? /^drop-shadow/.test(got.filter) : got.filter === "none", `${path} ${surface}: the edge is ${got.filter}`);
        check((await page.locator('svg circle[r="12.5"]').count()) === 0, `${path}: the old drawn mark is still there`);
        await page.locator(".card").screenshot({ path: join(SHOTS, `${path}-${surface}.png`) });
      }
    }
    await ctx.close();
  });

  await scenario("the Admin Center, in Lavender and Dark", async () => {
    const ctx = await newContext(browser, owner, { deviceScaleFactor: 2 });
    const page = await ctx.newPage();
    await page.goto(`${APP}/admin`);
    await page.getByText("Admin Center").first().waitFor({ timeout: 30_000 });
    // A Super Admin has no Settings page (the app sends them here), so the theme is set as tests/e2e/admin.e2e.mjs does.
    for (const [mode, surface] of [["lavender", "lavender"], ["dark", "black"]]) {
      await page.evaluate(([id, m]) => localStorage.setItem(`upsc-chronicle-theme:${id}`, m), [owner.id, mode]);
      await page.goto(`${APP}/admin`);
      await page.getByRole("heading", { name: "Overview", level: 1 }).waitFor({ timeout: 30_000 });
      check((await page.evaluate(() => document.documentElement.dataset.surface)) === surface, `the ${mode} theme applies`);
      await sleep(900);
      // On a desktop the sidebar shows it; the top bar's is for phones (lg:hidden), as before.
      const list = await checkEmblems(page, `admin ${mode} 1440`);
      check(list.length === 1, `admin ${mode} 1440: ${list.length} emblems, expected the sidebar's alone`);
      await shot(page, `admin-${mode}-1440`);
      await page.setViewportSize({ width: 390, height: 844 });
      await sleep(600);
      await checkEmblems(page, `admin ${mode} 390`);
      await shot(page, `admin-${mode}-390`);
      await page.setViewportSize({ width: 1440, height: 900 });
    }
    await page.evaluate((id) => localStorage.setItem(`upsc-chronicle-theme:${id}`, "lavender"), owner.id);
    await ctx.close();
  });
}

async function main() {
  console.log("Starting the mock Supabase…");
  await start("node", ["scripts/mock-supabase.mjs"], "Mock Supabase on");
  if (!REUSE) {
    console.log("Building the app against it (a few minutes)…");
    execFileSync("npx", ["next", "build"], { cwd: root, env, stdio: "ignore" });
  }
  await start(process.execPath, ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", "3100"], "Ready");
  const browser = await chromium.launch();
  try {
    const owner = await signUp("Brand Owner", `brand-owner-${RUN}@example.com`);
    await makeOwner(owner);
    const student = await signUp("Kavya Reddy", `brand-student-${RUN}@example.com`);
    await seed(owner);
    await seed(student);
    for (const who of [owner, student]) await enrol(browser, who);
    await scenarios(browser, { owner, student });
    console.log(`\nAll ${passed} scenarios passed.`);
  } catch (e) {
    console.log("✗");
    console.error(`\n${e.stack ?? e}`);
    process.exitCode = 1;
  } finally {
    await browser.close().catch(() => {});
    stopAll();
  }
}

main().catch((e) => {
  console.error(e);
  stopAll();
  process.exit(1);
});
