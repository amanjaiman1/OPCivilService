/**
 * The capture session for PROJECT MAGNUM: the app running against the local
 * mock Supabase (an in-memory database, thrown away when the capture ends),
 * fresh made-up demonstration accounts, and the demo data restored into each
 * one the way a person restores a backup (Settings → Data → Restore from file).
 *
 * Needs a build made against the mock first, with Echo and Focus built in as
 * they are in production (NEXT_PUBLIC_ECHO_MODE=on, NEXT_PUBLIC_FOCUS_MODE=on):
 *
 *     node scripts/mock-supabase.mjs --print-env > .work/mock.env
 *     set -a; . .work/mock.env; set +a
 *     MOCK_APP_URL=http://localhost:3100 NEXT_PUBLIC_ECHO_MODE=on NEXT_PUBLIC_ECHO_VOICE=en \
 *       NEXT_PUBLIC_FOCUS_MODE=on NEXT_PUBLIC_DISCOVER_MODE=off npx next build
 *
 * In production the server decides who gets Echo and Focus (Admin Center →
 * Platform settings). The mock starts with them off, as production's database
 * does; enableRuntime() switches them on in the mock only, the way the owner
 * would in the Admin Center. Run `npm run build` again before using the app
 * for real. Based on promo-film/scripts/capture/session.ts.
 */

import { spawn, execFileSync, type ChildProcess } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium, type Browser, type BrowserContext, type Page } from "playwright";
import { demoData, type DayPlan } from "./demo-data";
import type { ThemeMode } from "../../../src/lib/types";

export const FILM_ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
export const APP_ROOT = join(FILM_ROOT, "..");
export const APP = "http://localhost:3100";
export const MOCK = "http://localhost:54321";
const PASSWORD = "demoAccount2027";

const children: ChildProcess[] = [];

function start(cmd: string, args: string[], ready: string, env: NodeJS.ProcessEnv): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { cwd: APP_ROOT, env, stdio: ["ignore", "pipe", "pipe"] });
    children.push(child);
    let out = "";
    const onData = (d: Buffer) => {
      out += d;
      if (out.includes(ready)) resolve();
    };
    child.stdout?.on("data", onData);
    child.stderr?.on("data", onData);
    child.on("exit", (code) => reject(new Error(`${cmd} exited (${code}):\n${out.slice(-1500)}`)));
  });
}

export function stopServers() {
  children.forEach((c) => c.kill("SIGTERM"));
}

export async function startServers() {
  const mockEnv = Object.fromEntries(
    execFileSync("node", ["scripts/mock-supabase.mjs", "--print-env"], { cwd: APP_ROOT, encoding: "utf8" })
      .trim()
      .split("\n")
      .map((line) => line.split(/=(.*)/s).slice(0, 2)),
  );
  const env = { ...process.env, ...mockEnv, NEXT_TELEMETRY_DISABLED: "1", MOCK_APP_URL: APP };
  await start("node", ["scripts/mock-supabase.mjs"], "Mock Supabase on", env);
  await start("npx", ["next", "start", "-p", "3100"], "Ready", env);
}

/** Run SQL in the mock as its owner (the mock's own test hook; the mock only). */
export async function mockSql(sql: string) {
  const res = await fetch(`${MOCK}/__mock/sql`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ sql }) });
  if (!res.ok) throw new Error(`mock sql failed: ${res.status} ${await res.text()}`);
  return res.json();
}

/** Echo (typed and voice, saving on) and Focus switched on for every account, in the mock. */
export async function enableRuntime() {
  const set = (key: string, value: string) =>
    mockSql(`insert into public.platform_settings (key, value) values ('${key}', '${value}'::jsonb) on conflict (key) do update set value = excluded.value`);
  await set("echo_audience", '"everyone"');
  await set("echo_typed", "true");
  await set("echo_voice", "true");
  await set("echo_execution", "true");
  await set("focus_enabled", "true");
}

export async function launch(): Promise<Browser> {
  return chromium.launch({
    args: ["--font-render-hinting=none", "--disable-lcd-text", "--force-color-profile=srgb"],
  });
}

export async function newContext(
  browser: Browser,
  opts: { width: number; height: number; scale: number; sidebarCollapsed?: boolean; mobile?: boolean; timezoneId?: string },
): Promise<BrowserContext> {
  const context = await browser.newContext({
    viewport: { width: opts.width, height: opts.height },
    deviceScaleFactor: opts.scale,
    isMobile: opts.mobile ?? false,
    hasTouch: opts.mobile ?? false,
    reducedMotion: "no-preference",
    colorScheme: "light",
    timezoneId: opts.timezoneId ?? "Asia/Kolkata",
    locale: "en-IN",
  });
  const collapsed = opts.sidebarCollapsed ? "1" : "0";
  await context.addInitScript((c) => {
    localStorage.setItem("upsc-chronicle-install-dismissed", String(Date.now()));
    localStorage.setItem("upsc-chronicle-sidebar", c);
  }, collapsed);
  return context;
}

/** The morning check-in comes before the app; the demo account skips it. */
export async function passSleepPromptIfShown(page: Page) {
  const prompt = page.getByTestId("sleep-prompt");
  try {
    await prompt.waitFor({ timeout: 3000 });
  } catch {
    return;
  }
  await prompt.getByRole("button", { name: "Skip for today" }).click();
  await prompt.waitFor({ state: "detached" });
}

/** Close popups the app may show on arrival (notices, walkthrough offers), as a person would. */
export async function dismissOffers(page: Page) {
  for (const name of [/^Not now$/i, /^Maybe later$/i, /^Skip$/i, /^Close$/i, /^Got it$/i]) {
    const b = page.getByRole("button", { name });
    if (await b.first().isVisible().catch(() => false)) await b.first().click().catch(() => {});
  }
}

/** Sign up, finish first-run setup, then restore the demo data over it. */
export async function createDemoAccount(page: Page, theme: ThemeMode, email: string, plan: DayPlan) {
  const work = join(FILM_ROOT, ".work");
  mkdirSync(work, { recursive: true });
  const backupFile = join(work, `demo-account-${email.replace(/[^a-z0-9.]/gi, "_")}.json`);
  writeFileSync(backupFile, JSON.stringify({ app: "the-upsc-chronicle", schemaVersion: 14, data: demoData(theme, plan) }));

  await page.goto(`${APP}/signup`);
  await page.getByLabel("Your name").fill("Meera");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByLabel("Confirm password").fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
  await page.getByText("Welcome. Let's make this yours.").waitFor({ timeout: 60000 });
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByText("Which attempt are you preparing for?").waitFor();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: /Start my chronicle/ }).click();
  await passSleepPromptIfShown(page);
  await restore(page, backupFile);
}

export async function restore(page: Page, backupFile: string) {
  await page.goto(`${APP}/settings#data`);
  await passSleepPromptIfShown(page);
  await page.locator('input[type="file"]').first().setInputFiles(backupFile);
  await page.getByRole("button", { name: "Restore backup" }).click();
  await page.getByText(/Restored and confirmed in the cloud/).waitFor({ timeout: 60000 });
  await page.waitForTimeout(1500);
}

const THEME_LABEL: Record<string, string> = { dark: "Dark", lavender: "Lavender", light: "Light", "crimson-liquid-glass": "Crimson Liquid Glass" };

/** Switch theme the way a person does: Appearance, then the theme. */
export async function setTheme(page: Page, theme: string) {
  const current = await page.evaluate(() => document.documentElement.getAttribute("data-theme-mode"));
  if (current === theme) return;
  await page.getByRole("button", { name: /appearance/i }).first().click();
  await page.getByRole("radio", { name: new RegExp(`^${THEME_LABEL[theme] ?? theme}`) }).click();
  await page.waitForTimeout(700);
  await page.keyboard.press("Escape");
  await page.waitForTimeout(400);
}

export async function settle(page: Page, ms = 1600) {
  await page.waitForLoadState("networkidle").catch(() => {});
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(ms);
}

/** Sign in to an account made earlier in this run (its records come down from the mock's cloud). */
export async function signIn(page: Page, email: string) {
  await page.goto(`${APP}/login`);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL(/\/dashboard/, { timeout: 60000 });
  await passSleepPromptIfShown(page);
  await settle(page, 2500);
}
