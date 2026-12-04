#!/usr/bin/env node
/**
 * PROJECT GENESIS — the "before" evidence.
 *
 * Home (/dashboard) as it was before the regeneration, in throwaway synthetic
 * accounts against the mock Supabase (a fresh account, a few days recorded,
 * the demo's five-month sample) and in the interactive demo, at 1440×900 and
 * 390×844, in every theme, with reduced transparency, across widths from 320
 * to 1920 px and with the sidebar docked and collapsed. It drives the old
 * Home's own controls ("Log today's study", the revision panel's "Queue"), so
 * it only works against a build of that tree; it is kept to show how
 * docs/genesis/UX_AUDIT.md's baseline was made.
 *
 * Saves screenshots and docs/genesis/evidence/before/measurements.json.
 *
 *     node --import tsx scripts/genesis/baseline.mjs          # against the last build
 */
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import {
  APP,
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
} from "./lib.mjs";

const shot = shooter("before");
const out = { generated: new Date().toISOString(), commit: process.env.GENESIS_BASE ?? null, states: {}, interactions: {}, widths: {}, themes: {}, axe: {} };

async function record(page, name, { full = false } = {}) {
  await shot(page, name);
  if (full) await shot(page, `${name}-full`, { full: true });
  out.states[name] = { ...(await homeMetrics(page)), fit: await fits(page) };
}

async function interactions(page, key) {
  const log = page.getByRole("button", { name: "Log today's study" }).first();
  const update = page.getByRole("button", { name: "Update today's entry" }).first();
  const capture = (await log.count()) ? log : update;
  const revision = page.locator('main a[href="/revision"]').first();
  const entry = { captureControlScreens: await screensDown(page, capture), captureMs: [] };
  for (let i = 0; i < 3; i++) entry.captureMs.push(await timeToCapture(page, capture));
  entry.revisionLinkScreens = await screensDown(page, revision);
  await revision.scrollIntoViewIfNeeded();
  const t0 = Date.now();
  await revision.click();
  await page.getByRole("heading", { level: 1, name: "Revision" }).waitFor({ timeout: 20_000 });
  entry.revisionMs = Date.now() - t0;
  // One press reaches each, after scrolling to it when it isn't on the first screen.
  entry.pressesToRecord = 1;
  entry.pressesToRevision = 1;
  entry.scrollToRevision = entry.revisionLinkScreens >= 1;
  out.interactions[key] = entry;
  await openHome(page);
}

async function kind(browser, kindName, suffix, opts) {
  const who = await account(kindName);
  const ctx = await newContext(browser, opts);
  const page = await ctx.newPage();
  await signIn(page, who);
  await openHome(page);
  await record(page, `${{ fresh: "01-new", partial: "02-partial", established: "03-established" }[kindName]}-${suffix}`, { full: true });
  if (kindName !== "fresh") out.axe[`${kindName}-${suffix}`] = await axe(page);
  if (kindName === "established") {
    await interactions(page, `established-${suffix}`);
    // Daily Capture opened from Home.
    await page.getByRole("button", { name: /^(Log today's study|Update today's entry)$/ }).first().click();
    await page.getByRole("dialog", { name: "Daily Capture", exact: true }).waitFor();
    await sleep(900);
    await shot(page, `05-capture-from-home-${suffix}`);
    await page.keyboard.press("Escape");
    await sleep(600);
    if (suffix === "desktop") {
      for (const [id, name] of THEMES) {
        await pickTheme(page, name);
        await openHome(page);
        await shot(page, `themes/${id}-${suffix}`);
        out.themes[`${id}-${suffix}`] = { fit: await fits(page) };
      }
      await setTransparency(page, true);
      await openHome(page);
      await shot(page, `themes/crimson-reduced-transparency-${suffix}`);
      await setTransparency(page, false);
      await pickTheme(page, "Lavender");
      // The sidebar collapsed: more width for Home.
      await page.evaluate(() => localStorage.setItem("upsc-chronicle-sidebar", "1"));
      await page.reload();
      await openHome(page);
      await shot(page, `06-sidebar-collapsed-${suffix}`);
      out.states[`06-sidebar-collapsed-${suffix}`] = { ...(await homeMetrics(page)), fit: await fits(page) };
      await page.evaluate(() => localStorage.removeItem("upsc-chronicle-sidebar"));
      for (const width of WIDTHS) {
        await page.setViewportSize({ width, height: width < 768 ? 800 : 900 });
        await page.reload();
        await openHome(page);
        await shot(page, `widths/${width}`);
        out.widths[width] = { fit: await fits(page), screens: (await homeMetrics(page)).screens };
      }
      // A short screen: a phone on its side.
      await page.setViewportSize({ width: 844, height: 390 });
      await page.reload();
      await openHome(page);
      await shot(page, "widths/844x390");
      out.widths["844x390"] = { fit: await fits(page) };
    }
  }
  await ctx.close();
}

async function demo(browser, suffix, opts) {
  const ctx = await newContext(browser, opts);
  const page = await ctx.newPage();
  await enterDemo(page);
  await hideDemoGuide(page);
  await openHome(page);
  await record(page, `04-demo-${suffix}`);
  await ctx.close();
}

async function main() {
  await serve();
  const browser = await chromium.launch();
  try {
    for (const [suffix, opts] of [
      ["desktop", DESKTOP],
      ["phone", PHONE],
    ]) {
      for (const k of ["fresh", "partial", "established"]) {
        process.stdout.write(`• ${k} ${suffix} … `);
        await kind(browser, k, suffix, opts);
        console.log("done");
      }
      process.stdout.write(`• demo ${suffix} … `);
      await demo(browser, suffix, opts);
      console.log("done");
    }
    writeFileSync(join(root, "docs/genesis/evidence/before/measurements.json"), JSON.stringify(out, null, 2) + "\n");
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
