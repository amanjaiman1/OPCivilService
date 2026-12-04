#!/usr/bin/env node
/**
 * Crimson Liquid Glass, the fourth theme, in a real browser against the
 * local mock Supabase: that a first visit, a new account, an old account and
 * a bad value still open in the default, Lavender; that choosing Crimson
 * Liquid Glass paints it at once and persists, switching both ways without a
 * flash; that each theme keeps to itself; its liquid glass, with no grey;
 * Reduce transparency and reduced motion; the form, button, overlay and
 * navigation states; a phone; and that the dock and its wheel compute
 * exactly as they do under Lavender.
 *
 *     npx playwright install chromium      # once
 *     npm run test:e2e:theme                # builds against the mock, then runs
 *     npm run test:e2e:theme -- --no-build  # reuse the last build
 *
 * Every account here is local and thrown away at the end. The build points
 * at the mock, so run `npm run build` again before using the app for real.
 */
import { spawn, execFileSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const APP = "http://localhost:3100";
const MOCK = "http://localhost:54321";
const PASSWORD = `Theme-${Date.now()}!`;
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
async function scenario(name, fn) {
  process.stdout.write(`• ${name} … `);
  await fn();
  passed++;
  console.log("✓");
}
function check(cond, message) {
  if (!cond) throw new Error(message);
}
async function waitFor(what, test, timeout = 15_000) {
  const until = Date.now() + timeout;
  for (;;) {
    const value = await test();
    if (value) return value;
    if (Date.now() > until) throw new Error(`timed out waiting for ${what}`);
    await new Promise((r) => setTimeout(r, 100));
  }
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* ── the mock ──────────────────────────────────────────────────── */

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

/** An account whose cloud copy was saved by an older version, with `themeMode` as given. */
async function savedBefore(who, themeMode) {
  const profile = { name: who.name, examDate: "2027-05-23", startDate: "2026-07-05", targetExam: "UPSC CSE 2027", setupComplete: true };
  const res = await fetch(`${MOCK}/rest/v1/rpc/save_chronicle_state`, {
    method: "POST",
    headers: { "content-type": "application/json", apikey: ANON, authorization: `Bearer ${who.token}` },
    body: JSON.stringify({ p_data: { profile, themeMode, journal: [] }, p_base_version: 0 }),
  });
  check(res.ok, `seeding ${who.email}: ${res.status} ${await res.text()}`);
}

const cloudOf = async (email) => (await fetch(`${MOCK}/__mock/snapshot?email=${encodeURIComponent(email)}`)).json();

/* ── in the browser ────────────────────────────────────────────── */

/** Records the theme the moment <body> appears, before the app's scripts run. */
function recordFirstPaint() {
  new MutationObserver((_, obs) => {
    if (!document.body) return;
    const d = document.documentElement;
    window.__firstPaint = { surface: d.dataset.surface ?? null, mode: d.dataset.themeMode ?? null, transparency: d.dataset.transparency ?? null };
    obs.disconnect();
  }).observe(document, { childList: true, subtree: true });
}

async function newContext(browser, opts = {}) {
  const ctx = await browser.newContext(opts);
  await ctx.addInitScript(() => {
    try {
      localStorage.setItem("doordie:walkthrough:auto", "off");
    } catch {}
  });
  await ctx.addInitScript(recordFirstPaint);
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
  const prompt = page.getByTestId("sleep-prompt");
  if (await prompt.waitFor({ timeout: 4000 }).then(() => true, () => false)) {
    await prompt.getByRole("button", { name: "Skip for today" }).click();
    await prompt.waitFor({ state: "detached" });
  }
  await page.getByRole("button", { name: /^Account:/ }).waitFor({ timeout: 30_000 });
  await page.getByTestId("quick-actions-plus").waitFor();
}

const html = (page) =>
  page.evaluate(() => {
    const d = document.documentElement;
    return { surface: d.dataset.surface ?? null, mode: d.dataset.themeMode ?? null, transparency: d.dataset.transparency ?? null, optics: d.dataset.optics ?? null };
  });
const firstPaint = (page) => page.evaluate(() => window.__firstPaint ?? null);
const themeRadio = (page, name) => page.getByRole("radiogroup", { name: "Theme" }).getByRole("radio", { name: new RegExp(`^${name}`) });

/** Picks a theme in Settings, the way a person does. */
async function choose(page, name, surface) {
  if (!new URL(page.url()).pathname.startsWith("/settings")) await page.goto(`${APP}/settings`);
  await themeRadio(page, name).click();
  await waitFor(`${name} on screen`, async () => (await html(page)).surface === surface);
  await sleep(500); // the 0.45 s ease between themes
}

/** A computed style, read off an element. */
const styleOf = (locator, prop, pseudo = null) => locator.evaluate((el, [p, ps]) => getComputedStyle(el, ps).getPropertyValue(p), [prop, pseudo]);

/**
 * Everything the browser computed for the dock and its wheel: every element
 * and pseudo-element, every standard property, and the tokens they read.
 */
const DOCK_TOKENS = ["--scrim", "--paper", "--line", "--accent", "--selection", "--quick-actions-height", "--quick-actions-bottom", "--dock-ink", "--wheel-d", "--wheel-gap", "--dock-w", "--crown-orb", "--crown-rise", "--dock-rise", "--quick-actions-w"];
const dockStyles = (page) =>
  page.evaluate((tokens) => {
    // The Crown's invitation may still be playing: read every animation at
    // its end, so two readings compare what's drawn, not when they were taken.
    for (const a of document.querySelector("[data-quick-actions]").getAnimations({ subtree: true })) {
      try {
        a.finish();
      } catch {
        // An endless animation can't finish; the dock has none.
      }
    }
    const out = {};
    const walk = (el, path) => {
      for (const pseudo of [null, "::before", "::after"]) {
        const cs = getComputedStyle(el, pseudo);
        if (pseudo && (cs.content === "none" || cs.content === "normal")) continue;
        const props = {};
        for (let i = 0; i < cs.length; i++) if (!cs[i].startsWith("--")) props[cs[i]] = cs.getPropertyValue(cs[i]);
        for (const t of tokens) props[t] = cs.getPropertyValue(t).trim();
        out[path + (pseudo ?? "")] = props;
      }
      [...el.children].forEach((c, i) => walk(c, `${path} > ${c.tagName.toLowerCase()}[${i}]`));
    };
    walk(document.querySelector("[data-quick-actions]"), "nav");
    return out;
  }, DOCK_TOKENS);

function differences(a, b) {
  const out = [];
  for (const node of new Set([...Object.keys(a), ...Object.keys(b)])) {
    if (!a[node] || !b[node]) {
      out.push(`${node}: only under one theme`);
      continue;
    }
    for (const p of new Set([...Object.keys(a[node]), ...Object.keys(b[node])])) if (a[node][p] !== b[node][p]) out.push(`${node} ${p}: ${a[node][p]} → ${b[node][p]}`);
  }
  return out;
}

/** The dock closed and the wheel open, settled, with nothing under the pointer. */
async function dockBothWays(page) {
  await page.goto(`${APP}/dashboard`);
  const plus = page.getByTestId("quick-actions-plus");
  await plus.waitFor();
  await page.mouse.move(4, 4);
  await sleep(1200);
  const closed = await dockStyles(page);
  await plus.click();
  await page.getByRole("menu", { name: /^Quick actions/ }).getByRole("menuitem", { name: "Add entry" }).waitFor();
  await page.mouse.move(4, 4);
  await sleep(1200);
  const open = await dockStyles(page);
  await plus.click();
  await sleep(600);
  return { closed, open };
}

const CRIMSON = "rgb(230, 50, 73)";

/* ── the scenarios ─────────────────────────────────────────────── */

async function scenarios(browser) {
  const fresh = await newContext(browser, { viewport: { width: 1440, height: 900 } });
  const visitor = await fresh.newPage();

  await scenario("a first visit is still Lavender, the default, from the first paint, on the public site and the sign-in screen", async () => {
    for (const path of ["/", "/features", "/login"]) {
      await visitor.goto(`${APP}${path}`);
      const first = await firstPaint(visitor);
      check(first?.surface === "lavender" && first.mode === "lavender", `${path} painted ${JSON.stringify(first)} first`);
      check((await html(visitor)).surface === "lavender", `${path} isn't in Lavender`);
    }
    check((await visitor.locator('meta[name="theme-color"]').getAttribute("content")) === "#f7f6fc", "the browser chrome isn't Lavender's canvas");
    const canvas = await visitor.evaluate(() => getComputedStyle(document.body).backgroundColor);
    check(canvas === "rgb(247, 246, 252)", `the canvas is ${canvas}, not Lavender's`);
    // Nothing of Crimson Liquid Glass reaches the default.
    const clg = await visitor.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--clg-crimson").trim());
    check(clg === "", "Crimson Liquid Glass's values reached Lavender");
  });

  const a = await signUpApi("Asha Rao", `theme-a-${RUN}@example.com`);
  const page = await (await newContext(browser, { viewport: { width: 1440, height: 900 } })).newPage();

  await scenario("a new account starts in Lavender; Appearance offers Crimson Liquid Glass, and choosing it paints it at once", async () => {
    await signInUi(page, a);
    const now = await html(page);
    check(now.surface === "lavender" && now.mode === "lavender", `a new account opened in ${JSON.stringify(now)}`);
    await page.goto(`${APP}/settings`);
    await themeRadio(page, "Lavender").and(page.locator('[aria-checked="true"]')).waitFor();
    check((await page.getByRole("radiogroup", { name: "Theme" }).getByRole("radio").count()) === 4, "the picker doesn't offer four themes");
    const hint = page.getByText("Porcelain purity. Crimson intensity. Optical precision.");
    check(await hint.isVisible(), "the preview doesn't describe it");
    await choose(page, "Crimson Liquid Glass", "crimson");
    check((await html(page)).mode === "crimson-liquid-glass", "the mode isn't Crimson Liquid Glass");
    await themeRadio(page, "Crimson Liquid Glass").and(page.locator('[aria-checked="true"]')).waitFor();
    await waitFor("the choice in the account's cloud copy", async () => (await cloudOf(a.email))?.data?.themeMode === "crimson-liquid-glass");
  });

  await scenario("liquid glass: the glows show through the navigation, the cards stay clear white, nothing is grey", async () => {
    await page.goto(`${APP}/dashboard`);
    await page.locator("main .bg-card").first().waitFor();
    await sleep(800);
    const backdrop = await styleOf(page.locator(".app-backdrop").first(), "background-image");
    check((backdrop.match(/radial-gradient/g) ?? []).length === 5 && backdrop.includes("rgba(255, 150, 172, 0.42)"), `the canvas isn't lit by the rose glows: ${backdrop.slice(0, 120)}`);
    // The rail, the sidebar and the top bar are translucent, blurred and saturated, with a bright rim.
    for (const bar of await page.locator(".chrome-glass").all()) {
      if (!(await bar.isVisible())) continue;
      const [bg, filter] = [await styleOf(bar, "background-color"), await styleOf(bar, "backdrop-filter")];
      if (bg === "rgba(0, 0, 0, 0)") continue;
      check(bg === "rgba(255, 255, 255, 0.5)" && /blur\(24px\) saturate\(1\.8\)/.test(filter), `a bar isn't liquid glass: ${bg} ${filter}`);
    }
    // Cards are clear white over the glow; tiles inside them a blush white.
    check((await styleOf(page.locator("main .bg-card").first(), "background-color")) === "rgba(255, 255, 255, 0.84)", "cards aren't clear white");
    const greys = await page.evaluate(() => {
      // Anything drawn in a neutral light grey, as the first version's frost, tiles and edges were.
      const neutral = (c) => {
        const m = /rgba?\((\d+), (\d+), (\d+)(?:, ([\d.]+))?\)/.exec(c);
        if (!m) return false;
        const [r, g, b, a = 1] = m.slice(1).map(Number);
        return a > 0.3 && Math.max(r, g, b) - Math.min(r, g, b) <= 2 && r >= 225 && r < 255;
      };
      const found = [];
      for (const el of document.querySelectorAll("main *, header *, aside *")) {
        const cs = getComputedStyle(el);
        for (const p of ["background-color", "border-top-color"]) if (neutral(cs[p]) && (p !== "border-top-color" || parseFloat(cs.borderTopWidth) > 0)) found.push(`${el.tagName.toLowerCase()}.${[...el.classList].slice(0, 3).join(".")} ${p} ${cs[p]}`);
      }
      return found;
    });
    check(greys.length === 0, `grey surfaces under Crimson Liquid Glass:\n  ${greys.slice(0, 8).join("\n  ")}`);
  });

  await scenario("it persists: a reload paints it before the app loads, from the account's own key", async () => {
    await page.reload();
    const first = await firstPaint(page);
    check(first?.surface === "crimson", `the reload painted ${JSON.stringify(first)} first`);
    const key = await page.evaluate((id) => localStorage.getItem(`upsc-chronicle-theme:${id}`), a.id);
    check(key === "crimson-liquid-glass", `the pre-paint key is ${key}`);
  });

  await scenario("switching works both ways, without a flash, and each theme keeps to itself", async () => {
    for (const [name, surface, mode] of [["Lavender", "lavender", "lavender"], ["Light", "white", "light"], ["Dark", "black", "dark"], ["Crimson Liquid Glass", "crimson", "crimson-liquid-glass"]]) {
      await choose(page, name, surface);
      await waitFor(`${name} in the cloud copy`, async () => (await cloudOf(a.email))?.data?.themeMode === mode);
      await page.reload();
      const first = await firstPaint(page);
      check(first?.surface === surface, `${name} wasn't painted first: ${JSON.stringify(first)}`);
      await themeRadio(page, name).and(page.locator('[aria-checked="true"]')).waitFor();
      // Crimson's own materials appear only under it.
      const field = page.getByLabel("Name", { exact: true });
      await field.focus();
      await sleep(800);
      const border = await styleOf(field, "border-top-color");
      const clg = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--clg-crimson").trim());
      // Signature Crimson while it's empty, the deeper crimson once it holds text.
      const edges = [CRIMSON, "rgb(214, 39, 64)"];
      if (surface === "crimson") {
        check(edges.includes(border), `a focused field's edge is ${border} under Crimson Liquid Glass`);
        check(clg === "230 50 73", "Crimson's own values are missing");
      } else {
        check(!edges.includes(border), `Crimson's field edge reached ${name}`);
        check(clg === "", `Crimson's values reached ${name}`);
      }
      await field.blur();
    }
  });

  await scenario("forms: a field rises under the pointer, draws a crimson ring when filled in, and settles", async () => {
    const field = page.getByLabel("Name", { exact: true });
    const label = page.locator("label", { hasText: /^Name$/ });
    await page.mouse.move(4, 4);
    await field.blur();
    await sleep(700);
    const rest = { border: await styleOf(field, "border-top-color"), translate: await styleOf(field, "translate") };
    check(rest.translate === "none", `a field at rest is moved: ${rest.translate}`);
    await field.hover();
    await sleep(450);
    check((await styleOf(field, "translate")) === "0px -1px", "a field doesn't rise under the pointer");
    await field.click();
    check((await styleOf(field, "animation-name")) === "clg-field-focus", "no ring draws out on focus");
    await sleep(800);
    const ring = await styleOf(field, "box-shadow");
    check(ring.includes("rgba(230, 50, 73, 0.14)"), `the settled ring isn't crimson: ${ring}`);
    check((await styleOf(field, "border-top-color")) === "rgb(214, 39, 64)", "the edge doesn't deepen while it holds text");
    check((await styleOf(field, "background-color")) === "rgb(255, 255, 255)", "a field being filled in isn't white");
    check((await styleOf(label, "color")) === "rgb(189, 23, 50)", "its label doesn't turn Deep Crimson");
    await page.mouse.move(4, 4);
    await field.blur();
    await sleep(500);
    check((await styleOf(field, "border-top-color")) === rest.border, "the field doesn't settle back");
    // An invalid field takes danger's brick red, never the crimson.
    await field.evaluate((el) => el.setAttribute("aria-invalid", "true"));
    await sleep(300);
    check((await styleOf(field, "border-top-color")) === "rgb(180, 35, 24)", "an invalid field isn't brick red");
    await field.evaluate((el) => el.removeAttribute("aria-invalid"));
  });

  await scenario("buttons: crimson glass lifts without brightening, presses to Deep Crimson, and rings in crimson for the keyboard", async () => {
    const save = page.getByRole("button", { name: "Save profile" });
    await save.scrollIntoViewIfNeeded();
    const label = await styleOf(save, "color");
    check(label === "rgb(255, 255, 255)", `the label is ${label}`);
    check((await styleOf(save, "background-color")) === "rgb(214, 39, 64)", "the crimson glass isn't on the text-safe fill");
    const sheen = await styleOf(save, "background-image");
    check(sheen.includes("rgba(255, 102, 125") && sheen.includes("rgba(189, 23, 50"), `the glass isn't lit and pooled: ${sheen}`);
    await save.hover();
    await sleep(400);
    check(!(await styleOf(save, "filter")).includes("brightness(1.0"), "hover brightens the crimson under its label");
    await page.mouse.down();
    await sleep(350);
    check((await styleOf(save, "background-color")) === "rgb(189, 23, 50)", "pressed isn't Deep Crimson");
    await page.mouse.up();
    await page.mouse.move(4, 4);
    // The keyboard's ring.
    await save.focus();
    await page.keyboard.press("Shift+Tab");
    await page.keyboard.press("Tab");
    await sleep(300);
    const focus = await styleOf(save, "box-shadow");
    check(focus.includes("rgba(230, 50, 73, 0.85)"), `the focus ring isn't crimson: ${focus}`);
    // Busy and disabled.
    await save.evaluate((el) => el.setAttribute("aria-busy", "true"));
    check((await styleOf(save, "animation-name")) === "clg-busy", "a busy button doesn't show its wait");
    await save.evaluate((el) => el.removeAttribute("aria-busy"));
  });

  await scenario("navigation: the current page is Crimson Wash with a crimson mark; the rest stays black and graphite", async () => {
    await page.goto(`${APP}/mocks`);
    const current = page.locator('#app-sidebar nav a[aria-current="page"]');
    await current.waitFor();
    check((await styleOf(current, "background-color")) === "rgb(255, 240, 242)", "the current page isn't Crimson Wash");
    check((await styleOf(current, "color")) === "rgb(189, 23, 50)", "its label isn't Deep Crimson");
    check((await styleOf(current, "content", "::before")) === '""', "it has no crimson mark");
    check((await styleOf(current, "background-image", "::before")).includes("rgb(230, 50, 73)"), "the mark isn't crimson");
    const other = page.locator('#app-sidebar nav a:not([aria-current="page"])').first();
    const color = await styleOf(other, "color");
    check(/^rgba?\(17, 17, 17/.test(color), `another page's link is ${color}`);
  });

  await scenario("overlays are crystal glass, refracting in Chromium; tooltips are obsidian", async () => {
    // The account menu, a popover over the page.
    await page.getByRole("button", { name: /^Account:/ }).click();
    const menu = page.getByRole("dialog", { name: "Account" });
    await menu.waitFor();
    await sleep(400);
    const optics = (await html(page)).optics;
    check(optics === "refract", `Chromium isn't marked for optics: ${optics}`);
    const filter = await styleOf(menu, "backdrop-filter");
    check(filter.includes("url(") && filter.includes("blur("), `the menu doesn't refract: ${filter}`);
    check((await styleOf(menu, "background-color")) === "rgba(255, 255, 255, 0.76)", "the menu isn't clear glass");
    await page.keyboard.press("Escape");
    // Appearance, a dialog over a blurred scrim: crystal, with one blur, the scrim's.
    await page.getByRole("button", { name: "Appearance" }).first().click();
    const dialog = page.getByRole("dialog", { name: "Appearance" });
    await dialog.waitFor();
    await sleep(500);
    check((await styleOf(dialog, "backdrop-filter")) === "none", "a dialog on its scrim blurs twice");
    check((await styleOf(dialog, "background-color")) === "rgba(255, 255, 255, 0.95)", "the dialog isn't nearly solid white");
    await page.keyboard.press("Escape");
    await dialog.waitFor({ state: "detached" });
    // A tooltip, on hover.
    await page.getByRole("button", { name: "Search (Ctrl K)" }).hover();
    // The bubble is hidden from assistive tech (the button's name says it), so found by its markup.
    const tip = page.locator('[role="tooltip"].glass-overlay');
    await tip.waitFor();
    await sleep(300);
    check((await styleOf(tip, "background-color")) === "rgba(17, 17, 17, 0.94)", "the tooltip isn't obsidian");
    check((await styleOf(tip, "color")) === "rgb(255, 255, 255)", "the tooltip's text isn't white");
    await page.mouse.move(4, 4);
  });

  await scenario("Reduce transparency keeps the theme and makes its glass solid, with the optics off", async () => {
    await page.goto(`${APP}/settings`);
    await page.getByRole("switch", { name: "Reduce transparency" }).click();
    await waitFor("reduced transparency", async () => (await html(page)).transparency === "reduced");
    check((await html(page)).surface === "crimson", "turning it on changed the theme");
    await page.goto(`${APP}/dashboard`);
    await page.locator("main .bg-card").first().waitFor();
    await sleep(600);
    check((await styleOf(page.locator("main .bg-card").first(), "background-color")) === "rgb(255, 255, 255)", "cards aren't solid");
    await page.getByRole("button", { name: /^Account:/ }).click();
    const menu = page.getByRole("dialog", { name: "Account" });
    await menu.waitFor();
    await sleep(400);
    check(!(await styleOf(menu, "backdrop-filter")).includes("url("), "the optics run with Reduce transparency on");
    await page.keyboard.press("Escape");
    await page.reload();
    check((await firstPaint(page))?.transparency === "reduced", "it isn't painted before the app loads");
    await page.goto(`${APP}/settings`);
    await page.getByRole("switch", { name: "Reduce transparency" }).click();
    await waitFor("glass again", async () => (await html(page)).transparency === null);
  });

  await scenario("the dock and its wheel compute exactly as they did under Lavender, on a computer and a phone", async () => {
    for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
      await page.setViewportSize(viewport);
      await choose(page, "Lavender", "lavender");
      const lavender = await dockBothWays(page);
      await choose(page, "Crimson Liquid Glass", "crimson");
      const crimson = await dockBothWays(page);
      const nodes = Object.keys(crimson.open).length;
      check(nodes > 50, `the open wheel wasn't read (${nodes} nodes)`);
      const diff = [...differences(lavender.closed, crimson.closed), ...differences(lavender.open, crimson.open)];
      check(diff.length === 0, `the dock changed at ${viewport.width}px:\n  ${diff.slice(0, 12).join("\n  ")}`);
    }
    await page.setViewportSize({ width: 1440, height: 900 });
  });

  await scenario("every saved theme is kept, Crimson Liquid Glass included; a retired or unknown one opens as Lavender", async () => {
    for (const [saved, surface, mode] of [["crimson-liquid-glass", "crimson", "crimson-liquid-glass"], ["lavender", "lavender", "lavender"], ["light", "white", "light"], ["dreamscape", "lavender", "lavender"], ["ocean", "lavender", "lavender"]]) {
      const who = await signUpApi(`Old ${saved}`, `theme-${saved}-${RUN}@example.com`);
      await savedBefore(who, saved);
      const ctx = await newContext(browser, { viewport: { width: 1440, height: 900 } });
      const p = await ctx.newPage();
      await signInUi(p, who);
      await waitFor(`${saved} opened as ${surface}`, async () => (await html(p)).surface === surface);
      check((await html(p)).mode === mode, `${saved} was read as ${(await html(p)).mode}`);
      await p.goto(`${APP}/settings`);
      await themeRadio(p, { lavender: "Lavender", light: "Light", "crimson-liquid-glass": "Crimson Liquid Glass" }[mode]).and(p.locator('[aria-checked="true"]')).waitFor();
      await ctx.close();
    }
  });

  await scenario("a pre-paint key no version wrote, or a retired one, paints the default, Lavender; Crimson's own key paints Crimson", async () => {
    for (const [key, surface] of [["not-a-theme", "lavender"], ["aurora-jade", "lavender"], ["", "lavender"], ["crimson-liquid-glass", "crimson"]]) {
      await page.evaluate(([id, k]) => localStorage.setItem(`upsc-chronicle-theme:${id}`, k), [a.id, key]);
      await page.reload();
      const first = await firstPaint(page);
      check(first?.surface === surface, `the key "${key}" painted ${JSON.stringify(first)} first`);
      await waitFor("the account's own theme back", async () => (await html(page)).surface === "crimson");
    }
  });

  await scenario("reduced motion: every state keeps its colour and drops its movement", async () => {
    const ctx = await newContext(browser, { viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" });
    const p = await ctx.newPage();
    await signInUi(p, a);
    await p.goto(`${APP}/settings`);
    const field = p.getByLabel("Name", { exact: true });
    await field.hover();
    await sleep(300);
    check((await styleOf(field, "translate")) === "none", "a field still rises");
    await field.click();
    await sleep(300);
    check((await styleOf(field, "animation-name")) === "none", "the ring still draws out");
    check((await styleOf(field, "border-top-color")) === "rgb(214, 39, 64)", "the focused field lost its crimson edge");
    await ctx.close();
  });

  await scenario("on a phone the menu marks the current page in crimson, and nothing spills sideways", async () => {
    const ctx = await newContext(browser, { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    const p = await ctx.newPage();
    await signInUi(p, a);
    await p.goto(`${APP}/mocks`);
    await p.getByRole("button", { name: "Open menu", exact: true }).click();
    const current = p.locator('#app-sidebar nav a[aria-current="page"]');
    await current.waitFor();
    await sleep(500);
    check((await styleOf(current, "content", "::before")) === '""', "the phone's menu has no crimson mark");
    check((await styleOf(current, "background-color")) === "rgb(255, 240, 242)", "the phone's menu isn't Crimson Wash");
    check(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), "the page spills sideways");
    await ctx.close();
  });

  await scenario("mobile Settings keeps common controls responsive and opens recovery only when needed", async () => {
    const ctx = await newContext(browser, { viewport: { width: 320, height: 568 }, hasTouch: true, isMobile: true });
    try {
      const p = await ctx.newPage();
      await signInUi(p, a);
      await p.goto(`${APP}/settings`);
      const nav = p.getByRole("navigation", { name: "Settings sections" });
      await nav.waitFor();
      await p.getByRole("heading", { name: "Interactive walkthroughs" }).waitFor();
      check(await p.locator("main.app-stage").evaluate((el) => el.scrollWidth <= el.clientWidth + 1), "mobile Settings spills sideways on load");
      const data = p.locator('[data-settings-deferred="data"]');
      const review = p.locator('[data-settings-deferred="review"]');
      check(await data.getAttribute("data-opened") === "false", "recovery mounted on the initial mobile Settings screen");
      check(await review.getAttribute("data-opened") === "false", "review mounted on the initial mobile Settings screen");
      check(await nav.evaluate((el) => el.scrollWidth <= el.clientWidth + 1), "Settings navigation scrolls sideways");

      // Switching section must not erase an unfinished profile form.
      const name = p.getByLabel("Name", { exact: true });
      const original = await name.inputValue();
      await name.fill("Mobile settings draft");
      await name.blur();
      await nav.getByRole("link", { name: "Appearance", exact: true }).tap();
      const reduce = p.getByRole("switch", { name: "Reduce transparency" });
      const oldReduce = await reduce.getAttribute("aria-checked");
      await reduce.evaluate((el) => el.scrollIntoView({ block: "center" }));
      await reduce.tap();
      await waitFor("mobile appearance responds", async () => (await reduce.getAttribute("aria-checked")) !== oldReduce);
      await reduce.tap();
      await waitFor("mobile appearance restored", async () => (await reduce.getAttribute("aria-checked")) === oldReduce);
      check(await name.inputValue() === "Mobile settings draft", "changing sections discarded the profile draft");
      await name.fill(original);

      await nav.getByRole("link", { name: "Data", exact: true }).tap();
      await p.getByTestId("recovery-panel").waitFor();
      check(await data.getAttribute("data-opened") === "true", "Data & privacy did not open");
      await nav.getByRole("link", { name: "Profile & exam", exact: true }).tap();
      check(await data.getAttribute("data-opened") === "true", "scrolling away unmounted a live settings section");
      check(await name.isVisible(), "profile did not remain available");

      // A cold hash link still works when hydration happens after navigation.
      await p.goto(`${APP}/settings#data`);
      await p.reload();
      await p.getByTestId("recovery-panel").waitFor();
      check(await p.locator('[data-settings-deferred="data"]').getAttribute("data-opened") === "true", "cold data deep link failed");
      check(await p.locator("main.app-stage").evaluate((el) => el.scrollWidth <= el.clientWidth + 1), "mobile Settings spills sideways");
    } finally {
      await ctx.close();
    }
  });

  await scenario("narrow mobile navigation, search and health reports stay inside the visible viewport", async () => {
    const ctx = await newContext(browser, { viewport: { width: 320, height: 568 }, hasTouch: true, isMobile: true });
    try {
      const p = await ctx.newPage();
      await signInUi(p, a);
      const openMenu = p.getByRole("button", { name: "Open menu" });
      const menu = p.getByRole("complementary", { name: "Navigation" });
      await openMenu.tap();
      await menu.getByRole("button", { name: "Close menu" }).tap();
      await menu.waitFor({ state: "detached" });

      await p.getByRole("button", { name: "Search", exact: true }).tap();
      const search = p.getByRole("dialog", { name: "Search" });
      const query = search.getByRole("textbox", { name: "Search pages" });
      await query.fill("health");
      check(await query.evaluate((el) => parseFloat(getComputedStyle(el).fontSize) >= 16), "mobile search can trigger input zoom");
      await query.focus();
      // Headless browsers have no soft keyboard. Reproduce its visual viewport
      // offset and height while keeping the layout viewport at phone size.
      await p.evaluate(() => {
        const viewport = window.visualViewport;
        Object.defineProperties(viewport, {
          height: { configurable: true, value: 240 },
          offsetTop: { configurable: true, value: 24 },
        });
        viewport.dispatchEvent(new Event("resize"));
      });
      await waitFor("search fits above the keyboard", () => search.evaluate((el) => {
        const { top, bottom } = el.getBoundingClientRect();
        return top >= 24 && bottom <= 265;
      }));
      await search.getByRole("button", { name: /^My Health/ }).tap();
      await p.waitForURL("**/wellbeing");
      await search.waitFor({ state: "detached" });
      await p.evaluate(() => {
        const viewport = window.visualViewport;
        delete viewport.height;
        delete viewport.offsetTop;
        viewport.dispatchEvent(new Event("resize"));
      });

      await p.getByRole("heading", { name: "My Health", exact: true }).waitFor();
      const allDays = p.getByRole("button", { name: "Show every day" });
      await allDays.scrollIntoViewIfNeeded();
      // Leave the dock clear of the Playwright tap location.
      await allDays.evaluate((el) => el.scrollIntoView({ block: "center" }));
      await allDays.tap();
      const table = p.getByRole("region", { name: "Daily health details" });
      check(await table.evaluate((el) => {
        el.scrollLeft = el.scrollWidth;
        return el.scrollLeft > 0;
      }), "wide table lost its own horizontal scrolling");
      check(await p.locator("main.app-stage").evaluate((el) => el.scrollWidth <= el.clientWidth + 1), "health table makes the entire stage scroll sideways");
    } finally {
      await ctx.close();
    }
  });

  await scenario("signing out goes back to the default, whatever the account wore", async () => {
    await choose(page, "Dark", "black");
    await page.getByRole("button", { name: /^Account:/ }).click();
    await page.getByRole("dialog", { name: "Account" }).getByRole("button", { name: "Sign out" }).click();
    await page.waitForURL(/\/welcome/);
    const now = await html(page);
    check(now.surface === "lavender" && now.mode === "lavender", `the signed-out screen is ${JSON.stringify(now)}`);
    await page.reload();
    check((await firstPaint(page))?.surface === "lavender", "the signed-out screen paints the account's theme first");
  });
}

/* ── run ───────────────────────────────────────────────────────── */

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
