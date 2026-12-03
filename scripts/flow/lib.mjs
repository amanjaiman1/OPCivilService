/* ════════════════════════════════════════════════════════════════
   PROJECT FLOW — shared helpers for the evidence scripts
   Starts the mock Supabase and the built app (the same way the e2e
   suites do), opens the interactive demo or a throwaway local account,
   and saves screenshots and videos under docs/flow/evidence. Nothing
   here touches a real account or the internet: every request that
   would leave localhost is blocked, except the model host, which is
   answered from .echo-cache/models when the files are there.
   ════════════════════════════════════════════════════════════════ */

import { spawn, execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
export const APP = "http://localhost:3100";
export const MOCK = "http://localhost:54321";

export const mockEnv = Object.fromEntries(
  execFileSync("node", ["scripts/mock-supabase.mjs", "--print-env"], { cwd: root, encoding: "utf8" })
    .trim()
    .split("\n")
    .map((line) => line.split(/=(.*)/s).slice(0, 2)),
);
export const env = { ...process.env, ...mockEnv, NEXT_TELEMETRY_DISABLED: "1", MOCK_APP_URL: APP, NEXT_PUBLIC_FOCUS_MODE: "on" };

const children = [];
export function start(cmd, args, ready) {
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
export const stopAll = () => children.forEach((c) => c.kill("SIGTERM"));

/** The mock cloud, then the last build (or a fresh one with --build). */
export async function serve({ build = process.argv.includes("--build") } = {}) {
  await start("node", ["scripts/mock-supabase.mjs"], "Mock Supabase on");
  if (build) execFileSync("npx", ["next", "build"], { cwd: root, env, stdio: "ignore" });
  await start(process.execPath, ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", "3100"], "Ready");
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function waitFor(what, test, timeout = 15_000) {
  const until = Date.now() + timeout;
  for (;;) {
    const value = await test();
    if (value) return value;
    if (Date.now() > until) throw new Error(`timed out waiting for ${what}`);
    await sleep(100);
  }
}

const MODEL_ID = "whisper-base-int8";

/**
 * A fresh context: its own storage, the walkthrough's auto-play off, a page
 * clock the script can move on (window.__e2eAdvance), and the network kept to
 * localhost (the model host answered from the local copy).
 */
export async function newContext(browser, opts = {}, { modelDelayMs = 0 } = {}) {
  const ctx = await browser.newContext(opts);
  await ctx.route("**/*", async (route) => {
    const u = new URL(route.request().url());
    if (u.hostname === "localhost" || u.hostname === "127.0.0.1") return route.continue();
    if (u.hostname === "huggingface.co" || u.hostname.endsWith(".hf.co")) {
      // ".../resolve/<revision>/onnx/encoder_model_quantized.onnx" → onnx/encoder_model_quantized.onnx
      const parts = u.pathname.split("/");
      const name = parts.pop();
      const dir = join(root, ".echo-cache/models", MODEL_ID);
      const file = [join(dir, parts.pop() ?? "", name), join(dir, name)].find((f) => existsSync(f));
      if (!file) return route.fulfill({ status: 404, body: "not found" });
      // The local copy answers at once; a pause per file lets the download's progress be seen.
      if (modelDelayMs) await sleep(modelDelayMs);
      return route.fulfill({ status: 200, body: readFileSync(file), headers: { "content-type": "application/octet-stream", "access-control-allow-origin": "*" } });
    }
    return route.abort();
  });
  await ctx.addInitScript(() => {
    try {
      localStorage.setItem("doordie:walkthrough:auto", "off");
    } catch {}
    const KEY = "__e2eClockOffset";
    const RealDate = Date;
    const real = RealDate.now.bind(RealDate);
    const offset = () => Number(sessionStorage.getItem(KEY) || 0);
    function E2EDate(...args) {
      if (!new.target) return new RealDate(real() + offset()).toString();
      return args.length ? new RealDate(...args) : new RealDate(real() + offset());
    }
    E2EDate.prototype = RealDate.prototype;
    E2EDate.now = () => real() + offset();
    E2EDate.parse = RealDate.parse;
    E2EDate.UTC = RealDate.UTC;
    window.Date = E2EDate;
    window.__e2eAdvance = (ms) => sessionStorage.setItem(KEY, String(offset() + ms));
  });
  return ctx;
}

export const plus = (page) => page.getByTestId("quick-actions-plus");

export async function enterDemo(page) {
  await page.goto(`${APP}/demo`);
  await page.getByRole("button", { name: /Start the demo/ }).first().click();
  await plus(page).waitFor({ timeout: 30_000 });
  await sleep(900);
}

export async function openWheelItem(page, testId) {
  await plus(page).click();
  await page.getByTestId(testId).waitFor();
  await waitFor("the wheel to settle", () => page.evaluate(() => document.querySelector('[role="menu"][data-wheel]')?.getAttribute("data-rest") === "open"));
  await page.getByTestId(testId).click();
}

export async function pickTheme(page, name) {
  await page.getByRole("button", { name: "Appearance" }).first().click();
  const dialog = page.getByRole("dialog", { name: "Appearance" });
  await dialog.waitFor();
  await dialog.getByRole("radiogroup", { name: "Theme" }).getByRole("radio", { name: new RegExp(`^${name}`) }).click();
  await sleep(500);
  await page.keyboard.press("Escape");
  await dialog.waitFor({ state: "detached" });
}

/** Saves a JPEG of the page (or a PNG of one element) into docs/flow/evidence/<dir>. */
export function shooter(dir) {
  const out = join(root, "docs/flow/evidence", dir);
  mkdirSync(out, { recursive: true });
  return async (page, name, target) => {
    await sleep(380);
    if (target) await target.screenshot({ path: join(out, `${name}.png`) });
    else await page.screenshot({ path: join(out, `${name}.jpg`), type: "jpeg", quality: 78 });
  };
}
