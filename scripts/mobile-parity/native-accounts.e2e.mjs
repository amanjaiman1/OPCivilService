#!/usr/bin/env node
/*
 * The native app's accounts and sync, end to end, against the local mock
 * Supabase the web's own e2e suite uses (scripts/mock-supabase.mjs: the real
 * schema, migrations and row-level security in PGlite).
 *
 * The native app runs as its browser preview (React Native Web), so the
 * sign-in, the shared session and sync engine, Daily Capture and the
 * account menu are the app's own code; only its storage is the browser's
 * (the encrypted database is checked in Jest and on devices). The web app
 * runs beside it as the account's other device.
 *
 * Needs the mock-backed web build (`npm run test:e2e` makes it) and the
 * preview export pointed at the mock:
 *   cd apps/mobile && env $(node ../../scripts/mock-supabase.mjs --print-env | sed 's/^NEXT_PUBLIC_/EXPO_PUBLIC_/' | grep EXPO_PUBLIC_SUPABASE | xargs) \
 *     EXPO_PUBLIC_WEB_ORIGIN=http://localhost:3100 npx expo export --platform web --output-dir dist/web-cloud
 * Then: node scripts/mobile-parity/native-accounts.e2e.mjs [--shots]
 */
import { spawn, execFileSync } from "node:child_process";
import { createServer } from "node:http";
import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, statSync } from "node:fs";
import { dirname, extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const DIST = join(root, "apps", "mobile", "dist", "web-cloud");
const SHOTS = join(root, "docs", "mobile-revised", "evidence", "native-web-preview", "accounts");
const WEB = "http://localhost:3100";
const NATIVE = "http://localhost:3203";
const MOCK = "http://localhost:54321";
const PASSWORD = randomUUID();
const shots = process.argv.includes("--shots");

if (!existsSync(join(DIST, "index.html"))) {
  console.error(`No preview export at ${DIST}. See the header of this file.`);
  process.exit(1);
}

const mockEnv = Object.fromEntries(
  execFileSync("node", ["scripts/mock-supabase.mjs", "--print-env"], { cwd: root, encoding: "utf8" })
    .trim()
    .split("\n")
    .map((line) => line.split(/=(.*)/s).slice(0, 2)),
);
const env = { ...process.env, ...mockEnv, NEXT_TELEMETRY_DISABLED: "1", MOCK_APP_URL: WEB };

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

const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".png": "image/png", ".ttf": "font/ttf", ".ico": "image/x-icon" };
const preview = createServer((req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url, "http://x").pathname)).replace(/^(\.\.[/\\])+/, "");
  let file = join(DIST, path);
  if (!file.startsWith(DIST) || !existsSync(file) || statSync(file).isDirectory()) file = join(DIST, "index.html");
  res.writeHead(200, { "Content-Type": TYPES[extname(file)] ?? "application/octet-stream" });
  res.end(readFileSync(file));
}).listen(3203);

let passed = 0;
/** The app's page, its console errors, for a picture and a report when a step fails. */
let failurePage = null;
const appErrors = [];
async function scenario(name, fn) {
  process.stdout.write(`• ${name} … `);
  await fn();
  passed++;
  console.log("✓");
}
function check(cond, message) {
  if (!cond) throw new Error(message);
}
const cloudOf = async (email) => (await fetch(`${MOCK}/__mock/snapshot?email=${encodeURIComponent(email)}`)).json();
async function waitFor(what, test, timeout = 20_000) {
  const until = Date.now() + timeout;
  for (;;) {
    const value = await test();
    if (value) return value;
    if (Date.now() > until) throw new Error(`timed out waiting for ${what}`);
    await new Promise((r) => setTimeout(r, 300));
  }
}
const storageOf = (page) => page.evaluate(() => Object.fromEntries(Object.keys(localStorage).map((k) => [k, localStorage.getItem(k)])));
const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
let shot = 0;
async function snap(page, name) {
  if (!shots) return;
  mkdirSync(SHOTS, { recursive: true });
  await page.screenshot({ path: join(SHOTS, `${String(++shot).padStart(2, "0")}-${name}--preview.jpg`), type: "jpeg", quality: 80 });
}

/* ── the web app, as the account's other device ───────────────── */

async function webSignUp(page, name, email) {
  await page.goto(`${WEB}/signup`);
  await page.getByLabel("Your name").fill(name);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByLabel("Confirm password").fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
  await page.getByText("Welcome. Let's make this yours.").waitFor();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByText("Which attempt are you preparing for?").waitFor();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: "Start my chronicle" }).click();
  await page.waitForURL(/\/dashboard/);
}

/** The web's morning check-in and feature tour, skipped as someone in a hurry would. */
async function webPassPrompts(page) {
  const prompt = page.getByTestId("sleep-prompt");
  if (await prompt.waitFor({ timeout: 4000 }).then(() => true, () => false)) {
    await prompt.getByRole("button", { name: "Skip for today" }).click();
    await prompt.waitFor({ state: "detached" });
  }
  const tour = page.getByRole("dialog", { name: "DoOrDie feature tour" });
  if (await tour.waitFor({ timeout: 6000 }).then(() => true, () => false)) {
    await tour.getByRole("button", { name: "Skip tour", exact: true }).click();
    await tour.waitFor({ state: "detached" });
  }
}

/* ── the native app ───────────────────────────────────────────── */

async function nativeSignIn(page, email) {
  await page.goto(`${NATIVE}/`);
  await page.getByText("A personal operating system for the UPSC journey.").waitFor({ timeout: 20_000 });
  await snap(page, "welcome");
  await page.getByRole("button", { name: "I already have an account" }).click();
  await page.getByText("Welcome back").waitFor();
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await snap(page, "sign-in");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
}

try {
  console.log("starting the mock…");
  await start("node", ["scripts/mock-supabase.mjs"], "Mock Supabase on");
  console.log("starting the web app…");
  await start(process.execPath, ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", "3100"], "Ready");
  const browser = await chromium.launch();
  const phone = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
  const webContext = await browser.newContext(phone);
  const nativeContext = await browser.newContext(phone);
  const web = await webContext.newPage();
  const app = await nativeContext.newPage();
  failurePage = app;
  app.on("pageerror", (e) => appErrors.push(String(e)));
  app.on("console", (m) => {
    if (m.type() === "error" || m.type() === "warning") appErrors.push(`${m.type()}: ${m.text()}`);
  });

  const email = `native-${randomUUID().slice(0, 8)}@example.com`;
  const name = "Asha";
  let userId = null;

  await scenario("1. An account made on the web signs in on the phone, its data opens, and its Home reads as the web's", async () => {
    console.log("\n  web sign-up…");
    await webSignUp(web, name, email);
    console.log("  web prompts…");
    await webPassPrompts(web);
    await waitFor("the web's first snapshot", async () => (await cloudOf(email))?.data?.profile?.name === name);
    console.log("  native sign-in…");
    await nativeSignIn(app, email);
    console.log("  waiting for Home…");
    await app.getByText(new RegExp(`, ${name}\\.`)).first().waitFor({ timeout: 30_000 });
    await snap(app, "home");
    // A new account's Home, empty states and all, reads as the web's, line for line. Words only
    // screen readers hear (the web's sr-only text, the app's labels and hints) are left out of both.
    await web.goto(`${WEB}/dashboard`);
    await web.getByRole("heading", { level: 1 }).first().waitFor();
    await web.waitForTimeout(2500);
    const lines = (text) => text.split("\n").map((l) => l.replace(/\s+/g, " ").trim()).filter(Boolean);
    const webHome = lines(await web.evaluate(() => {
      const hidden = [...document.querySelectorAll("main .sr-only")];
      hidden.forEach((el) => { el.style.display = "none"; });
      const text = document.querySelector("main")?.innerText ?? "";
      hidden.forEach((el) => { el.style.display = ""; });
      return text;
    }));
    const appHome = lines(await app.evaluate(() => {
      const scrollers = [...document.querySelectorAll("*")].filter((el) => /(auto|scroll)/.test(getComputedStyle(el).overflowY) && el.scrollHeight > el.clientHeight + 8);
      scrollers.sort((a, b) => b.scrollHeight - a.scrollHeight);
      return scrollers[0]?.innerText ?? "";
    }));
    const missing = webHome.filter((l) => !appHome.includes(l));
    const extra = appHome.filter((l) => !webHome.includes(l));
    check(webHome.length > 40 && !missing.length && !extra.length, `the new account's Home should read as the web's: missing ${JSON.stringify(missing)}, extra ${JSON.stringify(extra)}`);
    check(JSON.stringify(webHome) === JSON.stringify(appHome), "and in the web's order");
    userId = JSON.parse((await storageOf(app))["upsc-chronicle-auth"] ?? "null")?.user?.id;
    check(userId, "the session should be saved on the device");
    const local = JSON.parse((await storageOf(app))[`upsc-chronicle-store:${userId}`] ?? "null");
    check(local?.state?.profile?.name === name, "the account's copy should be kept on the device, under its own id");
    check(local?.state?._sync?.accountId === userId && local.state._sync.version > 0, "the copy should carry its sync stamp");
  });

  const day = today();
  const entryOn = (store) => store?.state?.journal?.find((j) => j.date === day);
  const localStore = async (page) => JSON.parse((await storageOf(page))[`upsc-chronicle-store:${userId}`] ?? "null");

  await scenario("2. A day saved in the phone's Daily Capture reaches the cloud and the web", async () => {
    await app.getByRole("button", { name: "Log entry", exact: true }).click();
    await app.getByText("Daily Capture", { exact: true }).waitFor();
    await app.getByRole("combobox", { name: "Subject 1" }).click();
    await app.getByRole("button", { name: "Polity & Governance", exact: true }).click();
    await app.getByRole("button", { name: "Half an hour more for subject 1" }).click();
    await snap(app, "capture");
    await app.getByRole("button", { name: "Save All Changes" }).click();
    await app.getByText("Daily Capture", { exact: true }).waitFor({ state: "detached" });
    const cloudDay = await waitFor("the phone's day in the cloud", async () => (await cloudOf(email))?.data?.journal?.find((j) => j.date === day));
    check(cloudDay.totalHours === 2.5, `the cloud should have 2.5 hours, not ${cloudDay.totalHours}`);
    check(cloudDay.blocks?.[0]?.hours === 2.5, "the cloud should have the subject's hours");
    // The web, as the other device, picks it up when it next looks.
    await web.reload();
    await waitFor("the phone's day on the web", async () => entryOn(JSON.parse((await storageOf(web))[`upsc-chronicle-store:${userId}`] ?? "null"))?.totalHours === 2.5);
  });

  await scenario("3. A change made on the web arrives on the phone while it's open", async () => {
    const highlight = `Read the Constitution's Part III ${randomUUID().slice(0, 4)}`;
    await web.goto(`${WEB}/journal/history?new=1`);
    const composer = web.getByRole("dialog", { name: /^(New|Edit) entry$/ });
    await composer.waitFor();
    await composer.getByPlaceholder("One line that captures the day").fill(highlight);
    await composer.getByRole("button", { name: /^Save (entry|changes)$/ }).click();
    await composer.waitFor({ state: "detached" });
    await waitFor("the web's change in the cloud", async () => (await cloudOf(email))?.data?.journal?.find((j) => j.date === day)?.highlights === highlight);
    const arrived = await waitFor("the web's change on the phone", async () => entryOn(await localStore(app))?.highlights === highlight, 45_000);
    check(arrived, "the phone should have the web's highlight");
    check(entryOn(await localStore(app))?.totalHours === 2.5, "the phone's own hours should be kept");
  });

  await scenario("4. Signing out ends the session and removes the account from the phone", async () => {
    await app.getByRole("button", { name: /^Account:/ }).click();
    await app.getByText(email).waitFor();
    await snap(app, "account-menu");
    await app.getByRole("button", { name: "Sign out", exact: true }).click();
    await app.getByText("A personal operating system for the UPSC journey.").waitFor({ timeout: 20_000 });
    const kept = await storageOf(app);
    check(!kept[`upsc-chronicle-store:${userId}`], "the account's copy should be gone from the phone once synced");
    const session = JSON.parse(kept["upsc-chronicle-auth"] ?? "null");
    check(!session?.refresh_token, "no session should be left on the phone");
  });

  await scenario("5. Signed in again, the account opens from the phone's copy with no network", async () => {
    await nativeSignIn(app, email);
    await app.getByText(new RegExp(`, ${name}\\.`)).first().waitFor({ timeout: 30_000 });
    await waitFor("the account's copy on the phone", async () => entryOn(await localStore(app))?.totalHours === 2.5);
    // The app's own code is on the phone; only the cloud can't be reached.
    const cloudDown = (route) => route.abort("internetdisconnected");
    await nativeContext.route(/localhost:54321/, cloudDown);
    await app.reload();
    await app.getByText(new RegExp(`, ${name}\\.`)).first().waitFor({ timeout: 30_000 });
    await app.getByRole("button", { name: /^Account: .*\. Offline\.$/ }).waitFor({ timeout: 30_000 });
    await snap(app, "offline-home");
    check(entryOn(await localStore(app))?.highlights, "the day's entry should be there, from the phone's copy");
    await nativeContext.unroute(/localhost:54321/, cloudDown);
  });

  await browser.close();
  if (appErrors.length) console.log(`\nThe app reported:\n  ${appErrors.slice(0, 8).join("\n  ")}`);
  console.log(`\nAll ${passed} scenarios passed.`);
} catch (error) {
  console.log("✗");
  console.error(error);
  if (appErrors.length) console.log(`\nThe app reported:\n  ${appErrors.slice(0, 12).join("\n  ")}`);
  if (failurePage) {
    mkdirSync(SHOTS, { recursive: true });
    await failurePage.screenshot({ path: join(SHOTS, "failure--preview.png") }).catch(() => {});
    console.log(`Screenshot: ${join(SHOTS, "failure--preview.png")}`);
  }
  process.exitCode = 1;
} finally {
  children.forEach((c) => c.kill("SIGTERM"));
  preview.close();
}
