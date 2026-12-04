/**
 * PROJECT REVELATION — the capture stage: accounts, restores, themes and the
 * small helpers every take uses. Built on the first film's session and
 * recorder (../session.ts, ../recorder.ts), which are imported, not changed.
 *
 * What differs from the first film's session:
 *   - the restore follows today's Settings → Data flow (a confirmation, then
 *     "Restored and confirmed in the cloud"), where the first film waited for
 *     a message the app no longer shows;
 *   - Crimson Liquid Glass is a theme the Appearance control can choose;
 *   - every walkthrough is marked watched in the restored data and the
 *     automatic launch is off (`doordie:walkthrough:auto`), so no guide opens
 *     over a shot unless a take asks for one;
 *   - a pointer drawn into the page (cursor.js) shows where each click lands.
 *     It is an overlay with pointer-events: none: Playwright's real mouse
 *     does the clicking.
 */

import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Browser, BrowserContext, Locator, Page } from "playwright";
import { APP, FILM_ROOT, newContext } from "../session";
import { Recorder, type SequenceMeta } from "../recorder";
import { FILM_NOW, revelationData, type Variant } from "./data";
import type { ThemeMode } from "../../../../src/lib/types";

export const PASSWORD = "revelationDemo2026";
export const CHOREO = join(FILM_ROOT, "scripts", "capture", "choreo.js");
export const CURSOR = join(FILM_ROOT, "scripts", "capture", "revelation", "cursor.js");
/** The app's snapshot schema (src/lib/store.ts STORE_VERSION). */
const SCHEMA = 20;

export type Theme = ThemeMode;
export const THEME_LABEL: Record<Theme, string> = {
  light: "Light",
  dark: "Dark",
  lavender: "Lavender",
  "crimson-liquid-glass": "Crimson Liquid Glass",
};

/** Desktop and phone stages. */
export const DESKTOP = { width: 1600, height: 1000 };
export const PHONE = { width: 390, height: 844 };

/**
 * Every browser starts at the film's moment (data.ts FILM_NOW: Thursday
 * 3 December 2026, 18:54 in India) and runs on from there, so a take filmed
 * hours after another still shows the same day, the same countdown and the
 * same figures. `consent: false` leaves the cookie choice unmade, for the one
 * take that films the public site's cookie banner.
 */
export async function stageContext(browser: Browser, opts: { phone?: boolean; scale: number; consent?: boolean }): Promise<BrowserContext> {
  const ctx = await newContext(browser, {
    ...(opts.phone ? PHONE : DESKTOP),
    scale: opts.scale,
    mobile: opts.phone,
    timezoneId: "Asia/Kolkata",
  });
  await ctx.addInitScript((consent) => {
    localStorage.setItem("doordie:walkthrough:auto", "off");
    if (consent) localStorage.setItem("doordie-analytics-consent", "denied");
  }, opts.consent !== false);
  await ctx.clock.install({ time: FILM_NOW });
  return ctx;
}

/** SQL run as the database owner on the local mock (its test-only endpoint). Never a hosted database. */
export async function mockSql(sql: string) {
  const res = await fetch("http://localhost:54321/__mock/sql", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ sql }) });
  if (!res.ok) throw new Error(`mock SQL failed (${res.status}): ${await res.text()}`);
  return res.json();
}

/**
 * The Admin Center's runtime controls for Focus Mode and Echo, switched on in
 * the local mock as an owner switches them on in production (all start off):
 * Focus Mode on; Echo for everyone, typed, saving to accounts. English voice
 * stays off, so the film shows typed Echo only.
 */
export async function switchOnFocusAndEcho() {
  await mockSql(`insert into public.platform_settings (key, value) values
    ('focus_enabled', 'true'::jsonb), ('echo_audience', '"everyone"'::jsonb), ('echo_typed', 'true'::jsonb),
    ('echo_voice', 'false'::jsonb), ('echo_execution', 'true'::jsonb)
    on conflict (key) do update set value = excluded.value`);
}

export async function settle(page: Page, ms = 1400) {
  await page.waitForLoadState("networkidle").catch(() => {});
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(ms);
}

/** The morning check-in: skip it if it is up (the restored data has today's night, so it rarely is). */
export async function skipSleepPrompt(page: Page, wait = 1500) {
  const prompt = page.getByTestId("sleep-prompt");
  if (!(await prompt.isVisible().catch(() => false))) {
    try {
      await prompt.waitFor({ timeout: wait });
    } catch {
      return;
    }
  }
  await prompt.getByRole("button", { name: "Skip for today" }).click();
  await prompt.waitFor({ state: "detached" }).catch(() => {});
}

export async function go(page: Page, path: string, wait = 1400) {
  await page.goto(`${APP}${path}`);
  await skipSleepPrompt(page, 600);
  await settle(page, wait);
}

/** Sign in to an account made earlier in this run (its records are in the mock's database). */
export async function login(page: Page, email: string) {
  await page.goto(`${APP}/login?next=%2Fdashboard`);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await skipSleepPrompt(page, 1500);
  await page.getByRole("button", { name: /^Account:/ }).waitFor({ timeout: 30_000 });
  await settle(page, 1200);
}

/** Sign up, pass first-run setup, then restore Meera's year over the new account. */
export async function createAccount(page: Page, theme: Theme, variant: Variant, email: string) {
  const work = join(FILM_ROOT, ".work", "revelation");
  mkdirSync(work, { recursive: true });
  const file = join(work, `account-${email.replace(/[^a-z0-9.]/gi, "_")}.json`);
  writeFileSync(file, JSON.stringify({ app: "the-upsc-chronicle", schemaVersion: SCHEMA, data: revelationData(theme, variant) }));

  await page.goto(`${APP}/signup`);
  await page.getByLabel("Your name").fill("Meera");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByLabel("Confirm password").fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
  // First-run setup: a few steps of "Continue", then "Start my chronicle".
  const account = page.getByRole("button", { name: /^Account:/ });
  for (let i = 0; i < 12; i++) {
    if (await account.isVisible().catch(() => false)) break;
    const start = page.getByRole("button", { name: "Start my chronicle" });
    const next = page.getByRole("button", { name: "Continue", exact: true });
    if (await start.isVisible().catch(() => false)) await start.click();
    else if (await next.isVisible().catch(() => false)) await next.click();
    await skipSleepPrompt(page, 300);
    await page.waitForTimeout(700);
  }
  await account.waitFor({ timeout: 30_000 });
  await restore(page, file);
  await dismissAnnouncement(page);
}

/** The film's one announcement is read once, as a person would, so its banner leaves the other shots. */
export async function dismissAnnouncement(page: Page) {
  await page.goto(`${APP}/dashboard`);
  await settle(page, 900);
  const banner = page.getByRole("region", { name: "Announcement from the team" });
  if (await banner.isVisible().catch(() => false)) {
    await banner.getByRole("button", { name: /^Dismiss/ }).first().click();
    await banner.waitFor({ state: "detached", timeout: 5000 }).catch(() => {});
  }
}

/** Settings → Data → Restore from file, as a person restores a backup. */
export async function restore(page: Page, file: string) {
  await page.goto(`${APP}/settings#data`);
  await skipSleepPrompt(page, 800);
  await page.locator('input[type="file"]').first().setInputFiles(file);
  await page.getByRole("button", { name: "Restore backup" }).click();
  await page.getByText(/Restored and confirmed in the cloud|Restored on this device/).first().waitFor({ timeout: 60_000 });
  const text = await page.getByText(/Restored and confirmed in the cloud|Restored on this device/).first().innerText();
  if (!/confirmed in the cloud/.test(text)) throw new Error(`Restore didn't confirm: ${text}`);
  await page.waitForTimeout(1500);
}

/** Switch theme the way a person does: Appearance, then the theme. */
export async function setTheme(page: Page, theme: Theme) {
  const current = await page.evaluate(() => document.documentElement.getAttribute("data-theme-mode"));
  if (current === theme) return;
  await page.getByRole("button", { name: "Appearance" }).first().click();
  const dialog = page.getByRole("dialog", { name: "Appearance" });
  await dialog.waitFor();
  await dialog.getByRole("radiogroup", { name: "Theme" }).getByRole("radio", { name: new RegExp(`^${THEME_LABEL[theme]}`) }).click();
  await page.waitForFunction((t) => document.documentElement.getAttribute("data-theme-mode") === t, theme);
  await page.waitForTimeout(700);
  await page.keyboard.press("Escape");
  await dialog.waitFor({ state: "detached" }).catch(() => {});
  await page.waitForTimeout(300);
}

/* ── takes ────────────────────────────────────────────────────── */

export class Take {
  rec: Recorder;
  constructor(public page: Page, root: string, public name: string, theme: string) {
    this.rec = new Recorder(page, root, name, { theme });
  }

  /** Freeze the clock, adopt every animation, load the helpers. */
  async begin(opts: { cursor?: boolean } = {}) {
    await this.rec.begin();
    await this.page.addScriptTag({ path: CHOREO });
    if (opts.cursor !== false) await this.page.addScriptTag({ path: CURSOR });
    await this.page.evaluate("__film.sync()");
  }

  frames(n: number) {
    return this.rec.frames(n);
  }

  skip(n: number) {
    return this.rec.skip(n);
  }

  /**
   * A time-lapse: each frame moves the page's clock on by `ms` (the app's
   * timers and clocks see that much time pass) while animations advance one
   * ordinary frame. Used once, for a 45-minute Focus session.
   */
  async lapse(n: number, ms: number) {
    const rec = this.rec as unknown as { shoot(): Promise<void> };
    for (let i = 0; i < n; i++) {
      await this.page.clock.runFor(ms);
      await this.page.evaluate(() => (window as unknown as { __film: { advance(d: number): void } }).__film.advance(33));
      await rec.shoot();
    }
  }

  /** The page's cards rise in, the way the first film's shots open. */
  async build(opts: { start?: number; stagger?: number; header?: boolean } = {}) {
    await this.page.evaluate(`__choreo.build({ start: ${opts.start ?? 100}, stagger: ${opts.stagger ?? 80}, header: ${opts.header ?? true} })`);
    await this.page.evaluate("__film.sync()");
  }

  /** Film until `test` passes (the clock is paused, so waiting means filming). */
  async until(test: () => Promise<boolean>, max = 90, after = 0) {
    for (let i = 0; i < max; i++) {
      if (await test()) break;
      await this.frames(1);
    }
    if (after) await this.frames(after);
  }

  async untilVisible(locator: Locator, max = 90, after = 0) {
    await this.until(() => locator.isVisible().catch(() => false), max, after);
    if (!(await locator.isVisible().catch(() => false))) throw new Error(`${this.name}: never appeared: ${locator}`);
  }

  /**
   * If the element sits under the dock (bottom ~170 px) or the top bar, scroll
   * its scroller on camera until it is clear, so the click lands on it.
   */
  async clear(locator: Locator, frames = 20) {
    const handle = await locator.elementHandle();
    if (!handle) return;
    const need = await handle.evaluate((el) => {
      const r = el.getBoundingClientRect();
      // Only when something else (the dock, the top bar) is drawn over its centre.
      const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      const covered = !hit || !(hit === el || el.contains(hit) || hit.contains(el));
      if (!covered && r.top >= 0 && r.bottom <= window.innerHeight) return null;
      let s = el.parentElement;
      while (s && !(s.scrollHeight > s.clientHeight + 4 && /(auto|scroll)/.test(getComputedStyle(s).overflowY))) s = s.parentElement;
      if (!s) return null;
      (window as unknown as { __clearScroller: Element }).__clearScroller = s;
      return Math.round(r.top + r.height / 2 - window.innerHeight * 0.48);
    });
    if (need === null || need === undefined || Math.abs(need) < 4) return;
    await this.page.evaluate(`(() => { const s = window.__clearScroller; const from = s.scrollTop; const to = from + ${need};
      __film.custom(0, ${Math.round((frames / 30) * 1000)}, (e) => { s.scrollTop = from + (to - from) * e; }, "inOutCubic"); })()`);
    await this.frames(frames + 2);
  }

  /** Move the drawn pointer to the element over `frames`, then click it for real. */
  async click(locator: Locator, opts: { travel?: number; hold?: number; after?: number; position?: { x: number; y: number } } = {}) {
    await this.clear(locator);
    await locator.scrollIntoViewIfNeeded().catch(() => {});
    const box = await locator.boundingBox();
    if (!box) throw new Error(`${this.name}: nothing to click: ${locator}`);
    const x = box.x + (opts.position?.x ?? box.width / 2);
    const y = box.y + (opts.position?.y ?? box.height / 2);
    const travel = opts.travel ?? 16;
    await this.page.evaluate(`__cursor.move(${x}, ${y}, ${Math.round((travel / 30) * 1000)})`);
    await this.frames(travel);
    await this.page.mouse.move(x, y);
    await this.frames(opts.hold ?? 4);
    await this.page.evaluate("__cursor.press()");
    await this.page.mouse.down();
    await this.frames(2);
    await this.page.mouse.up();
    await this.frames(opts.after ?? 6);
  }

  /**
   * Choose an option in a native select. The pointer glides there and presses;
   * the choice is made with selectOption (the browser's own dropdown is never
   * drawn in a screenshot, and opening it headless can stall).
   */
  async select(locator: Locator, label: string, opts: { travel?: number; after?: number } = {}) {
    await this.clear(locator);
    const box = await locator.boundingBox();
    if (!box) throw new Error(`${this.name}: no select: ${locator}`);
    const x = box.x + Math.min(box.width - 18, box.width * 0.4);
    const y = box.y + box.height / 2;
    const travel = opts.travel ?? 12;
    await this.page.evaluate(`__cursor.move(${x}, ${y}, ${Math.round((travel / 30) * 1000)})`);
    await this.frames(travel);
    await this.page.evaluate("__cursor.press()");
    await this.frames(4);
    await locator.selectOption({ label });
    await this.frames(opts.after ?? 8);
  }

  /** Move the drawn pointer without clicking (hover). */
  async hover(locator: Locator, travel = 14, after = 4) {
    const box = await locator.boundingBox();
    if (!box) throw new Error(`${this.name}: nothing to hover: ${locator}`);
    const x = box.x + box.width / 2;
    const y = box.y + box.height / 2;
    await this.page.evaluate(`__cursor.move(${x}, ${y}, ${Math.round((travel / 30) * 1000)})`);
    await this.frames(travel);
    await this.page.mouse.move(x, y);
    await this.frames(after);
  }

  async hideCursor(frames = 8) {
    await this.page.evaluate("__cursor.hide()");
    await this.frames(frames);
  }

  /** Type a character at a time, `perChar` frames each. */
  async type(text: string, perChar = 2) {
    for (const ch of text) {
      await this.page.keyboard.type(ch);
      await this.frames(perChar);
    }
  }

  /** Scroll an element's box smoothly (a tween on the paused clock). */
  async scrollEl(selector: string, to: number | "end", ms: number) {
    await this.page.evaluate(
      `(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return;
        const from = el.scrollTop; const target = ${to === "end" ? "el.scrollHeight - el.clientHeight" : to};
        __film.custom(0, ${ms}, (e) => { el.scrollTop = from + (target - from) * e; }, "inOutCubic"); })()`,
    );
  }

  async finish(notes?: string): Promise<SequenceMeta> {
    const boxes = (await this.page.evaluate("__choreo.layoutBoxes()")) as SequenceMeta["boxes"];
    return this.rec.finish(boxes, notes);
  }
}
