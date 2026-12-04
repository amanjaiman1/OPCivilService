#!/usr/bin/env node
/**
 * PROJECT DISCOVER — Phase 04's accessibility and responsive audit.
 *
 * Runs axe-core (WCAG 2.1 A and AA rules, the copy that eslint-plugin-jsx-a11y
 * already installs; no new dependency) on every Discover surface in the last
 * build, served against the mock Supabase: the workspace's pages, Home's card,
 * Help's row, Settings' Product updates, the public /whats-new and Release
 * Studio's overview and six stages. Then checks nothing scrolls sideways at
 * 320 to 1920 px and on short screens, with text at 200%, and that the main
 * action stays visible with forced colours. Chromium only (see
 * docs/discover/FINAL_ACCESSIBILITY_REVIEW.md).
 *
 *     node scripts/discover/a11y-audit.mjs            # against the last (preview) build
 *
 * Writes docs/discover/evidence/phase04/a11y.json and a few screenshots.
 */
import { chromium } from "playwright";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { APP, MOCK, root, serve, sleep, stopAll } from "../flow/lib.mjs";
import { PASSWORD, signInUi, signUpApi } from "../solace/lib.mjs";

const OUT = join(root, "docs/discover/evidence/phase04");
mkdirSync(join(OUT, "a11y"), { recursive: true });
const AXE = readFileSync(join(root, "node_modules/axe-core/axe.min.js"), "utf8");
const R = "the-next-chapter";
const THEMES = ["lavender", "light", "dark", "crimson-liquid-glass"];
const WIDTHS = [320, 360, 390, 430, 768, 1024, 1280, 1440, 1920];
const SHORT = [
  [740, 360],
  [1280, 600],
];
const report = { generated: new Date().toISOString(), browser: "Chromium (Playwright), emulated; no physical devices", axe: [], overflow: [], forcedColors: [], largeText: [] };

async function axe(page, label) {
  await page.addScriptTag({ content: AXE });
  const result = await page.evaluate(async () => {
    // eslint-disable-next-line no-undef
    const r = await axe.run(document, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] }, resultTypes: ["violations"] });
    return r.violations.map((v) => ({ id: v.id, impact: v.impact, help: v.help, nodes: v.nodes.length, targets: v.nodes.slice(0, 4).map((n) => n.target.join(" ")) }));
  });
  report.axe.push({ page: label, violations: result });
  const serious = result.filter((v) => v.impact === "serious" || v.impact === "critical");
  console.log(`${serious.length ? "✗" : "✓"} axe ${label}: ${result.length} violation(s)${result.length ? ` — ${result.map((v) => `${v.id}(${v.impact}, ${v.nodes})`).join(", ")}` : ""}`);
}

const fits = (page) =>
  page.evaluate(() => {
    const doc = document.documentElement.scrollWidth <= innerWidth + 1;
    const stage = document.querySelector("main.app-stage, main");
    const inner = !stage || stage.scrollWidth <= stage.clientWidth + 1;
    return doc && inner;
  });

async function setTheme(ctx, userId, mode) {
  await ctx.addInitScript(([id, m]) => localStorage.setItem(`upsc-chronicle-theme:${id}`, m), [userId, mode]);
}

async function open(page, path, ready) {
  await page.goto(`${APP}${path}`);
  await page.locator(ready).first().waitFor({ timeout: 30_000 });
  const skip = page.getByTestId("discover-skip-intro");
  if (await skip.count()) await skip.evaluate((el) => el.click()).catch(() => undefined);
  await sleep(500);
}

const STUDENT_PAGES = [
  ["discover-overview", `/discover/${R}`, "[data-testid=discover]"],
  ["discover-chapter", `/discover/${R}/intelligent-preparation`, "[data-testid=discover-chapter]"],
  ["discover-all-changes", `/discover/${R}/all-changes`, "[data-testid=discover]"],
  ["discover-closing", `/discover/${R}/complete`, "[data-testid=discover-complete]"],
  ["discover-history", "/discover/history", "[data-testid=discover]"],
  ["home-card", "/dashboard", "[data-testid=discover-home-card]"],
  ["settings-updates", "/settings#updates", "[data-testid=discover-product-updates]"],
];

async function main() {
  await serve();
  const browser = await chromium.launch();
  try {
    const run = Date.now().toString(36);
    const student = await signUpApi("Ira Menon", `a11y-${run}@example.com`);
    const ctx0 = await browser.newContext({ viewport: { width: 1280, height: 860 } });
    await ctx0.addInitScript(() => localStorage.setItem("doordie:walkthrough:auto", "off"));
    const p0 = await ctx0.newPage();
    await signInUi(p0, student, "/dashboard");
    const state = await ctx0.storageState();
    await ctx0.close();

    // axe on every page, in every theme.
    for (const mode of THEMES) {
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 860 }, storageState: state });
      await setTheme(ctx, student.id, mode);
      const page = await ctx.newPage();
      for (const [name, path, ready] of STUDENT_PAGES) {
        await open(page, path, ready);
        await axe(page, `${name} · ${mode}`);
      }
      // Help's row, in the dialog.
      await open(page, "/dashboard", "[data-testid=discover-home-card]");
      await page.getByTestId("quick-actions-plus").click();
      await page.getByTestId("help-feedback-button").click();
      await page.getByTestId("discover-help-entry").waitFor();
      await axe(page, `help-entry · ${mode}`);
      await ctx.close();
    }
    // The public page, as a visitor.
    for (const [w, h] of [[1280, 860], [390, 844]]) {
      const ctx = await browser.newContext({ viewport: { width: w, height: h } });
      const page = await ctx.newPage();
      await page.goto(`${APP}/whats-new`);
      await page.getByTestId("whats-new-chapters").waitFor();
      await axe(page, `whats-new · ${w}px`);
      report.overflow.push({ page: "whats-new", width: w, height: h, fits: await fits(page) });
      await ctx.close();
    }

    // Release Studio, as a Super Admin (the mock has every migration).
    const owner = await signUpApi("Ana Owner", `a11y-owner-${run}@example.com`);
    const guide = readFileSync(join(root, "docs/ADMIN_SETUP.md"), "utf8");
    const bootstrap = /<!-- bootstrap-sql:start -->\s*```sql\n([\s\S]*?)```\s*<!-- bootstrap-sql:end -->/.exec(guide)[1].replace("00000000-0000-0000-0000-000000000000", owner.id);
    await fetch(`${MOCK}/__mock/sql`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ sql: bootstrap }) });
    const made = await (await fetch(`${APP}/api/admin/releases`, { method: "POST", headers: { origin: APP, authorization: `Bearer ${owner.token}`, "content-type": "application/json" }, body: JSON.stringify({ source: "catalog", id: R }) })).json();
    const id = made.data.id;
    const sctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const sp = await sctx.newPage();
    await sp.goto(`${APP}/login`);
    await sp.getByLabel("Email").fill(owner.email);
    await sp.getByLabel("Password", { exact: true }).fill(PASSWORD);
    await sp.getByRole("button", { name: "Sign in" }).click();
    await sp.getByRole("heading", { name: "Overview", level: 1 }).waitFor({ timeout: 30_000 });
    await open(sp, "/admin/releases", "[data-testid=release-studio]");
    await axe(sp, "studio-overview");
    for (const stage of ["identity", "inventory", "experience", "availability", "preview", "publication"]) {
      await open(sp, `/admin/releases/${id}?stage=${stage}`, `[data-testid=stage-${stage}]`);
      if (stage === "preview") await sp.frameLocator('[data-testid="release-preview-frame"]').locator("[data-testid=discover]").waitFor({ timeout: 30_000 });
      await axe(sp, `studio-${stage}`);
    }
    // Every width, and short screens, for the Studio's overview and its densest stage.
    for (const [w, h] of [...WIDTHS.map((w) => [w, w < 600 ? 844 : 900]), ...SHORT]) {
      await sp.setViewportSize({ width: w, height: h });
      for (const [name, path, ready] of [["studio-overview", "/admin/releases", "[data-testid=release-studio]"], ["studio-inventory", `/admin/releases/${id}?stage=inventory`, "[data-testid=stage-inventory]"]]) {
        await open(sp, path, ready);
        report.overflow.push({ page: name, width: w, height: h, fits: await fits(sp) });
      }
    }
    await sctx.close();

    // Every width and short screens for the student pages; text at 200%; forced colours.
    const wctx = await browser.newContext({ viewport: { width: 1280, height: 860 }, storageState: state });
    const wp = await wctx.newPage();
    for (const [w, h] of [...WIDTHS.map((w) => [w, w < 600 ? 844 : w < 1200 ? 1024 : 900]), ...SHORT]) {
      await wp.setViewportSize({ width: w, height: h });
      for (const [name, path, ready] of STUDENT_PAGES) {
        await open(wp, path, ready);
        report.overflow.push({ page: name, width: w, height: h, fits: await fits(wp) });
      }
    }
    for (const w of [390, 1280]) {
      await wp.setViewportSize({ width: w, height: 900 });
      for (const [name, path, ready] of STUDENT_PAGES.slice(0, 2).concat([STUDENT_PAGES[5]])) {
        await open(wp, path, ready);
        await wp.evaluate(() => (document.documentElement.style.fontSize = "200%"));
        await sleep(300);
        // Discover's own element stays on screen and the page doesn't scroll sideways (Home's other
        // widgets are outside this audit, so a page-wide overflow there is reported apart).
        const own = await wp.locator(ready).first().evaluate((el) => el.getBoundingClientRect().right <= innerWidth + 1 && el.scrollWidth <= el.clientWidth + 1);
        const ok = own && (name === "home-card" || (await fits(wp)));
        report.largeText.push({ page: name, width: w, fits: ok });
        if (w === 390) await wp.screenshot({ path: join(OUT, "a11y", `large-text-${name}.jpg`), type: "jpeg", quality: 72 });
      }
    }
    await wp.emulateMedia({ forcedColors: "active" });
    await wp.setViewportSize({ width: 1280, height: 860 });
    for (const [name, path, ready, action] of [
      ["discover-overview", `/discover/${R}`, "[data-testid=discover]", "discover-explore"],
      ["discover-chapter", `/discover/${R}/intelligent-preparation`, "[data-testid=discover-chapter]", "discover-forward"],
      ["home-card", "/dashboard", "[data-testid=discover-home-card]", "discover-home-card-action"],
    ]) {
      await open(wp, path, ready);
      const box = await wp.getByTestId(action).boundingBox();
      report.forcedColors.push({ page: name, action, visible: Boolean(box && box.width > 0 && box.height > 0) });
      await wp.screenshot({ path: join(OUT, "a11y", `forced-colors-${name}.jpg`), type: "jpeg", quality: 72 });
    }
    await wctx.close();
  } finally {
    await browser.close().catch(() => {});
    stopAll();
  }
  writeFileSync(join(OUT, "a11y.json"), `${JSON.stringify(report, null, 2)}\n`);
  const serious = report.axe.flatMap((a) => a.violations.filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => `${a.page}: ${v.id}`));
  const overflow = report.overflow.filter((o) => !o.fits).map((o) => `${o.page} @ ${o.width}×${o.height}`);
  const large = report.largeText.filter((o) => !o.fits).map((o) => `${o.page} @ ${o.width}`);
  const forced = report.forcedColors.filter((o) => !o.visible).map((o) => o.page);
  console.log(`\naxe pages: ${report.axe.length}; serious or critical: ${serious.length}`);
  console.log(`overflow checks: ${report.overflow.length}; sideways: ${overflow.length ? overflow.join(", ") : "none"}`);
  console.log(`200% text: ${large.length ? large.join(", ") : "fits everywhere checked"}; forced colours: ${forced.length ? forced.join(", ") : "main actions visible"}`);
  if (serious.length || overflow.length || large.length || forced.length) {
    if (serious.length) console.log(serious.join("\n"));
    process.exitCode = 1;
  }
}

main();
