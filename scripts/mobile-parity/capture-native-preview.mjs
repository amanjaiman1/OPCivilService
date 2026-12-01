#!/usr/bin/env node
/*
 * Browser preview of the native app's screens (React Native Web).
 *
 * NOT NATIVE EVIDENCE. It draws the native component tree in Chromium, so
 * layout, typography and colour mistakes show up early on a machine that
 * can't run iOS or Android. Blur, shadows and text rendering differ from
 * the real platforms; visual acceptance needs simulator or device
 * screenshots (docs/mobile-revised/DEVICE_VERIFICATION.md). Every image is
 * written under evidence/native-web-preview/ and named as a preview.
 *
 * Needs a preview web export of the app (the preview pages exist only in
 * development and preview builds):
 *   (cd apps/mobile && EXPO_PUBLIC_PREVIEW=1 npx expo export --platform web --output-dir dist/web)
 * Then:
 *   node scripts/mobile-parity/capture-native-preview.mjs [--routes /design] [--themes Lavender,Light,Dark]
 *     [--capture day,life,goals,habit] [--overlays appearance,search,notifications,account-menu]
 * `--capture` opens Daily Capture from the dock on Home and screens through
 * each tab as the web references (capture-web-references.mjs) do.
 * `--overlays` opens each of the shell's overlays on a fresh Home, as the
 * web references do, and fails unless it is on screen.
 */
import { createServer } from "node:http";
import { existsSync, mkdirSync, readFileSync, statSync } from "node:fs";
import { dirname, extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const DIST = join(root, "apps", "mobile", "dist", "web");
const OUT = join(root, "docs", "mobile-revised", "evidence", "native-web-preview");
const PORT = 3200;
const arg = (name) => {
  const i = process.argv.indexOf(name);
  return i > -1 ? process.argv[i + 1] : undefined;
};
/** Daily Capture's tabs to screen through, opened from the dock on Home: `--capture day,life,goals,habit`. */
const CAPTURE = (arg("--capture") ?? "").split(",").filter(Boolean);
/** The shell's overlays, each opened on Home: `--overlays appearance,search,notifications,account-menu`. */
const OVERLAYS = (arg("--overlays") ?? "").split(",").filter(Boolean);
const ROUTES = (arg("--routes") ?? (CAPTURE.length || OVERLAYS.length ? "" : "/design")).split(",").filter(Boolean);
/** How each overlay opens, and what is on screen once it has. */
const OVERLAY = {
  appearance: {
    open: async (page) => {
      await page.getByRole("button", { name: "Open menu" }).first().click();
      await page.waitForTimeout(900);
      await page.getByRole("button", { name: "Appearance", exact: true }).first().click();
    },
    shown: (page) => page.getByText("Reduce transparency", { exact: true }).first(),
  },
  search: { open: (page) => page.getByRole("button", { name: "Search", exact: true }).first().click(), shown: (page) => page.getByLabel("Search pages").first() },
  notifications: { open: (page) => page.getByRole("button", { name: /^Notifications/ }).first().click(), shown: (page) => page.getByText("Needs attention", { exact: true }).first() },
  "account-menu": { open: (page) => page.getByRole("button", { name: /^Account/ }).first().click(), shown: (page) => page.getByText("Profile & exam", { exact: true }).first() },
};
const THEMES = (arg("--themes") ?? "Lavender,Light,Dark").split(",");
const TAB_LABEL = { day: "Study", life: "Life", goals: "Goals", habit: "Habits" };

const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".png": "image/png", ".ttf": "font/ttf", ".ico": "image/x-icon" };

if (!existsSync(join(DIST, "index.html"))) {
  console.error("No web export found. Run: (cd apps/mobile && EXPO_PUBLIC_PREVIEW=1 npx expo export --platform web --output-dir dist/web)");
  process.exit(1);
}

// A static server with a single-page fallback, as the export expects.
const server = createServer((req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url, "http://x").pathname)).replace(/^(\.\.[/\\])+/, "");
  let file = join(DIST, path);
  if (!file.startsWith(DIST) || !existsSync(file) || statSync(file).isDirectory()) file = join(DIST, "index.html");
  res.writeHead(200, { "Content-Type": TYPES[extname(file)] ?? "application/octet-stream" });
  res.end(readFileSync(file));
}).listen(PORT);

try {
  mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const page = await context.newPage();
  // iOS and Android kern text as the web app's `text-rendering:
  // optimizeLegibility` does; Chromium leaves small text unkerned.
  await context.addInitScript(() => {
    const hide = () => {
      if (document.getElementById("preview-text-rendering")) return;
      const style = document.createElement("style");
      style.id = "preview-text-rendering";
      style.textContent = "html { text-rendering: optimizeLegibility; }";
      document.head.appendChild(style);
    };
    if (document.head) hide();
    else document.addEventListener("DOMContentLoaded", hide);
  });
  for (const route of ROUTES) {
    await page.goto(`http://localhost:${PORT}${route}`);
    await page.waitForTimeout(1500);
    for (const theme of THEMES) {
      // The theme buttons are on /design. Other pages are reached from there
      // inside the app, so the sample account and the theme stay in memory.
      if (route !== "/design") {
        await page.goto(`http://localhost:${PORT}/design`);
        await page.waitForTimeout(1500);
      }
      const button = page.getByRole("button", { name: theme, exact: true });
      if (await button.count()) {
        await button.first().click();
        await page.waitForTimeout(600);
      }
      if (route === "/dashboard") {
        await page.getByRole("link", { name: "Home", exact: true }).last().click();
        // The board rolls for 1.5s after its 240ms stagger.
        await page.waitForTimeout(2500);
      }
      // The screen scrolls inside a ScrollView, so capture it screen by screen.
      const scroller = await page.evaluateHandle(() => {
        const candidates = [...document.querySelectorAll("*")].filter(
          (el) => /(auto|scroll)/.test(getComputedStyle(el).overflowY) && el.scrollHeight > el.clientHeight + 8,
        );
        // The screen's own scroller is the one with the most to scroll.
        candidates.sort((a, b) => b.scrollHeight - b.clientHeight - (a.scrollHeight - a.clientHeight));
        return candidates[0] ?? document.scrollingElement;
      });
      const { scrollHeight, clientHeight } = await scroller.evaluate((el) => ({ scrollHeight: el.scrollHeight, clientHeight: el.clientHeight }));
      const step = Math.max(200, clientHeight - 140);
      const count = Math.min(10, Math.ceil((scrollHeight - clientHeight) / step) + 1);
      for (let i = 0; i < count; i += 1) {
        // Scroll as a person would, with the wheel over the screen: the
        // scroller React Native Web draws doesn't always take scrollTo().
        if (i > 0) {
          await page.mouse.move(195, 600);
          await page.mouse.wheel(0, step);
        }
        await page.waitForTimeout(400);
        const name = `${route.slice(1).replaceAll("/", "__") || "root"}--${theme.toLowerCase()}--${String(i + 1).padStart(2, "0")}--preview.jpg`;
        await page.screenshot({ path: join(OUT, name), type: "jpeg", quality: 80 });
        console.log(`wrote ${name}`);
      }
      await page.mouse.wheel(0, -100000);
      await page.waitForTimeout(300);

      // The drawer, over the page, then closed from its scrim.
      const menu = page.getByRole("button", { name: "Open menu" });
      if (await menu.count()) {
        await menu.first().click();
        await page.waitForTimeout(900);
        const name = `${route.slice(1).replaceAll("/", "__") || "root"}--${theme.toLowerCase()}--drawer--preview.jpg`;
        await page.screenshot({ path: join(OUT, name), type: "jpeg", quality: 80 });
        console.log(`wrote ${name}`);
        await page.mouse.click(360, 420);
        await page.waitForTimeout(700);
      }
    }
  }

  // Daily Capture from the dock, tab by tab, screened as the web references are:
  // the sheet's body scrolled by its height less 140px each time.
  for (const theme of CAPTURE.length ? THEMES : []) {
    await page.goto(`http://localhost:${PORT}/design`);
    await page.waitForTimeout(1500);
    await page.getByRole("button", { name: theme, exact: true }).first().click();
    await page.waitForTimeout(600);
    await page.getByRole("link", { name: "Home", exact: true }).last().click();
    await page.waitForTimeout(1500);
    await page.getByRole("button", { name: "Log entry", exact: true }).first().click();
    await page.waitForTimeout(1200);
    for (const section of CAPTURE) {
      await page.getByRole("tab", { name: new RegExp(`^${TAB_LABEL[section]},`) }).first().click();
      await page.waitForTimeout(700);
      const scroller = await page.evaluateHandle(() => {
        const candidates = [...document.querySelectorAll("*")].filter(
          (el) => /(auto|scroll)/.test(getComputedStyle(el).overflowY) && el.scrollHeight > el.clientHeight + 8 && el.getBoundingClientRect().top > 60,
        );
        // The sheet's body: the scroller that starts lowest on the screen, below the sheet's header.
        candidates.sort((a, b) => b.getBoundingClientRect().top - a.getBoundingClientRect().top || b.scrollHeight - a.scrollHeight);
        return candidates[0] ?? null;
      });
      const box = await scroller.evaluate((el) => (el ? { scrollHeight: el.scrollHeight, clientHeight: el.clientHeight } : null));
      if (!box) throw new Error(`No scrolling body in Daily Capture's ${section} tab`);
      const step = Math.max(200, box.clientHeight - 140);
      const count = Math.min(8, Math.ceil((box.scrollHeight - box.clientHeight) / step) + 1);
      for (let i = 0; i < count; i += 1) {
        // React Native Web's scroller ignores scrollTo() here; setting the offset works.
        await scroller.evaluate((el, top) => { el.scrollTop = top; }, i * step);
        await page.waitForTimeout(450);
        const name = `capture-${section}--${theme.toLowerCase()}--${String(i + 1).padStart(2, "0")}--preview.jpg`;
        await page.screenshot({ path: join(OUT, name), type: "jpeg", quality: 80 });
        console.log(`wrote ${name}`);
      }
      await scroller.evaluate((el) => { el.scrollTop = 0; });
    }
    await page.getByRole("button", { name: "Close", exact: true }).last().click();
    await page.waitForTimeout(600);
  }
  // The shell's overlays, each on a fresh Home.
  for (const theme of OVERLAYS.length ? THEMES : []) {
    for (const name of OVERLAYS) {
      const overlay = OVERLAY[name];
      if (!overlay) throw new Error(`No overlay called ${name}`);
      await page.goto(`http://localhost:${PORT}/design`);
      await page.waitForTimeout(1500);
      await page.getByRole("button", { name: theme, exact: true }).first().click();
      await page.waitForTimeout(600);
      await page.getByRole("link", { name: "Home", exact: true }).last().click();
      await page.waitForTimeout(2500);
      await overlay.open(page);
      await overlay.shown(page).waitFor({ timeout: 10_000 });
      await page.waitForTimeout(900);
      const file = `overlay-${name}--${theme.toLowerCase()}--preview.jpg`;
      await page.screenshot({ path: join(OUT, file), type: "jpeg", quality: 80 });
      console.log(`wrote ${file}`);
    }
  }
  await browser.close();
} finally {
  server.close();
}
