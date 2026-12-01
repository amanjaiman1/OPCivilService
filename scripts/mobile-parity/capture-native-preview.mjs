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
 *   node scripts/mobile-parity/capture-native-preview.mjs [--routes /design]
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
const ROUTES = (arg("--routes") ?? "/design").split(",");
const THEMES = ["Lavender", "Light", "Dark"];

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
  await browser.close();
} finally {
  server.close();
}
