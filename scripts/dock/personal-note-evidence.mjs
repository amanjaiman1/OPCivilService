#!/usr/bin/env node
/**
 * The dock's Personal note button, and Home and Personal note animated:
 * the evidence. In the interactive demo of a local build (served against
 * the mock Supabase; nothing leaves localhost), it saves into
 * docs/dock/evidence/personal-note:
 *
 *   dock-*.png          the dock up close: away from both pages, at Home, at the diary,
 *                       at 1440, 390 and 320 px wide, and in all four themes
 *   home-arrival-*.png  Home's arrival frame by frame; note-arrival-*.png the note's
 *   focus-pill-*.png    Focus's minimized capsule beside the wider dock, at 320 and 390 px
 *   arrivals.webm       both arrivals, recorded by Playwright
 *
 *     node scripts/dock/personal-note-evidence.mjs           # against the last build
 *     node scripts/dock/personal-note-evidence.mjs --build   # build first
 */
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { APP, enterDemo, newContext, openWheelItem, pickTheme, root, serve, sleep, stopAll } from "../flow/lib.mjs";

const OUT = join(root, "docs/dock/evidence/personal-note");
mkdirSync(OUT, { recursive: true });

const dockBox = (page) => page.getByRole("navigation", { name: "Dock" }).locator("> div").last();

/** The dock and a margin round it, at the device's own scale. */
async function crop(page, name, { pad = 26, wide = 0 } = {}) {
  const b = await dockBox(page).boundingBox();
  const vw = page.viewportSize().width;
  const x = Math.max(0, b.x - pad);
  await page.screenshot({ path: join(OUT, `${name}.png`), clip: { x, y: Math.max(0, b.y - pad), width: Math.min(vw - x, b.width + pad * 2 + wide), height: b.height + pad * 2 } });
}

/** Goes to a page within the app (the dock stays the same one) by its link in the dock or the menu. */
async function go(page, link, url) {
  await link.click();
  await page.waitForURL(`**${url}`);
}

const home = (page) => page.getByRole("link", { name: "Home", exact: true }).last();
const note = (page) => page.getByRole("link", { name: "Personal note", exact: true });

async function closeUps(browser) {
  for (const [w, h, scale, suffix] of [
    [1440, 900, 2, "desktop"],
    [390, 844, 3, "phone"],
    [320, 640, 3, "phone-320"],
  ]) {
    const ctx = await newContext(browser, { viewport: { width: w, height: h }, deviceScaleFactor: scale });
    const page = await ctx.newPage();
    await enterDemo(page);
    await sleep(2400);
    await crop(page, `dock-at-home-${suffix}`);
    await go(page, note(page), "/diary");
    await sleep(2200);
    await crop(page, `dock-at-diary-${suffix}`);
    await page.goto(`${APP}/journal`);
    await page.locator("main h1").first().waitFor();
    await sleep(2400);
    await crop(page, `dock-elsewhere-${suffix}`);
    await ctx.close();
  }
}

/** Frames of each arrival, a few hundred milliseconds apart. */
async function frames(browser) {
  const ctx = await newContext(browser, { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 3 });
  const page = await ctx.newPage();
  await enterDemo(page);
  await page.goto(`${APP}/journal`);
  await page.locator("main h1").first().waitFor();
  await sleep(2400);
  const film = async (link, url, name, at) => {
    await link.click();
    await page.waitForURL(`**${url}`);
    const t0 = Date.now();
    for (const ms of at) {
      await sleep(Math.max(0, ms - (Date.now() - t0)));
      const b = await link.boundingBox();
      await page.screenshot({ path: join(OUT, `${name}-${String(ms).padStart(4, "0")}ms.png`), clip: { x: b.x - 4, y: b.y - 10, width: b.width + 8, height: b.height + 14 } });
    }
  };
  await film(home(page), "/dashboard", "home-arrival", [0, 150, 350, 550, 800, 1100, 1900]);
  await film(note(page), "/diary", "note-arrival", [0, 200, 400, 650, 900, 1200, 1900]);
  await ctx.close();
}

async function themes(browser) {
  for (const theme of ["Lavender", "Light", "Dark", "Crimson Liquid Glass"]) {
    const ctx = await newContext(browser, { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
    const page = await ctx.newPage();
    await enterDemo(page);
    await pickTheme(page, theme);
    await sleep(2400);
    await crop(page, `dock-${theme.toLowerCase().replace(/[^a-z]+/g, "-")}`, { pad: 40 });
    await ctx.close();
  }
}

/** Focus's capsule beside the dock: a Pomodoro started, then the workspace closed. */
async function focusPill(browser) {
  for (const [w, h] of [
    [320, 640],
    [390, 844],
  ]) {
    const ctx = await newContext(browser, { viewport: { width: w, height: h }, deviceScaleFactor: 3 });
    const page = await ctx.newPage();
    await enterDemo(page);
    await openWheelItem(page, "wheel-focus");
    await page.getByTestId("focus-start").click();
    await page.getByTestId("focus-live").waitFor();
    await page.getByTestId("focus-minimize").click();
    await page.getByTestId("focus-minimized").waitFor();
    await sleep(1200);
    const d = await dockBox(page).boundingBox();
    const p = await page.getByTestId("focus-minimized").boundingBox();
    console.log(`  focus pill at ${w}: dock ${Math.round(d.x)}–${Math.round(d.x + d.width)}, pill ${Math.round(p.x)}–${Math.round(p.x + p.width)} of ${w}`);
    if (p.x < d.x + d.width || p.x + p.width > w) throw new Error(`the capsule overlaps the dock or runs off at ${w}px`);
    await page.screenshot({ path: join(OUT, `focus-pill-${w}.png`), clip: { x: 0, y: d.y - 20, width: w, height: d.height + 40 } });
    await ctx.close();
  }
}

async function video(browser) {
  const dir = join(root, ".echo-cache/dock-video");
  mkdirSync(dir, { recursive: true });
  const ctx = await newContext(browser, { viewport: { width: 900, height: 600 }, deviceScaleFactor: 1, recordVideo: { dir, size: { width: 900, height: 600 } } });
  const page = await ctx.newPage();
  await enterDemo(page);
  await page.goto(`${APP}/journal`);
  await page.locator("main h1").first().waitFor();
  await sleep(1800);
  await home(page).hover();
  await sleep(1200);
  await go(page, home(page), "/dashboard");
  await sleep(2400);
  await note(page).hover();
  await sleep(1200);
  await go(page, note(page), "/diary");
  await sleep(2600);
  const v = page.video();
  await ctx.close();
  await v.saveAs(join(OUT, "arrivals.webm"));
  await v.delete();
}

async function main() {
  await serve();
  const browser = await chromium.launch();
  try {
    for (const [name, fn] of [
      ["close-ups", closeUps],
      ["frames", frames],
      ["themes", themes],
      ["focus pill", focusPill],
      ["video", video],
    ]) {
      process.stdout.write(`• ${name} … `);
      await fn(browser);
      console.log("done");
    }
  } finally {
    await browser.close();
    stopAll();
  }
}

main().catch((e) => {
  console.error(e);
  stopAll();
  process.exit(1);
});
