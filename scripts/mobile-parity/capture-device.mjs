#!/usr/bin/env node
/*
 * The design gate's native screenshots, one per web reference the gate is
 * judged against (the references git keeps), taken by opening the app's
 * gate links (apps/mobile/app/gate.tsx) on a booted simulator or emulator:
 *
 *   node scripts/mobile-parity/capture-device.mjs --platform ios
 *   node scripts/mobile-parity/capture-device.mjs --platform android
 *     [--scheme doordie-dev | doordie-preview] [--only dark/dashboard--01,lavender/overlay-search] [--wait 3500]
 *
 * Needs a development or preview build installed and running with the demo
 * (no Supabase configured): `npx expo run:ios`, or for release-like timing
 * `APP_VARIANT=preview EXPO_PUBLIC_PREVIEW=1 npx expo run:ios --configuration Release`
 * with `--scheme doordie-preview`. iPhone 16e is 390 × 844 points, the
 * references' size. Writes evidence/native/<platform>/<theme>/<name>.png;
 * then `node scripts/mobile-parity/compare-native.mjs --platform ios` puts
 * each beside its web reference.
 *
 * `--platform preview` walks the same links in the browser preview
 * (apps/mobile/dist/web, EXPO_PUBLIC_PREVIEW=1) into
 * evidence/native-web-preview/gate/. That checks the links and the scrolling;
 * it is not native evidence.
 */
import { execFileSync } from "node:child_process";
import { createServer } from "node:http";
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, extname, join, normalize, relative } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const EVIDENCE = join(root, "docs", "mobile-revised", "evidence");
const arg = (name) => {
  const i = process.argv.indexOf(name);
  return i > -1 ? process.argv[i + 1] : undefined;
};
const PLATFORM = arg("--platform");
if (!["ios", "android", "preview"].includes(PLATFORM)) {
  console.error("Say which: --platform ios | android | preview");
  process.exit(1);
}
const SCHEME = arg("--scheme") ?? "doordie-dev";
const WAIT = Number(arg("--wait") ?? 3500);
const ONLY = arg("--only")?.split(",");
const OUT = PLATFORM === "preview" ? join(EVIDENCE, "native-web-preview", "gate") : join(EVIDENCE, "native", PLATFORM);

/*
 * How far down the web references are, as their script scrolled them at 390 × 844:
 * a page by its stage's height less 140px (764 − 140), Capture by its body's (667 − 140).
 */
const PAGE_STEP = 624;
const CAPTURE_STEP = 527;

/** The gate link for a reference, by its path under evidence/web/phone: "dark-reduced/capture-day", "lavender/dashboard--03". */
function linkFor(key) {
  const [folder, name] = key.split("/");
  const reduced = folder.endsWith("-reduced");
  const q = new URLSearchParams({ theme: folder.replace(/-reduced$/, "") });
  if (reduced) q.set("reduced", "1");
  const screen = Number(name.match(/--(\d+)$/)?.[1] ?? 1) - 1;
  const base = name.replace(/--\d+$/, "");
  if (base === "dashboard") {
    q.set("open", "home");
    if (screen) q.set("scroll", String(screen * PAGE_STEP));
  } else if (base.startsWith("capture-")) {
    q.set("open", "capture");
    q.set("section", base.slice("capture-".length));
    if (screen) q.set("scroll", String(screen * CAPTURE_STEP));
  } else if (base.startsWith("overlay-")) {
    q.set("open", base.slice("overlay-".length));
  } else if (base === "welcome" || base === "login") {
    q.set("open", base);
  } else {
    throw new Error(`No gate link for ${key}`);
  }
  return `gate?${q}`;
}

const keys = execFileSync("git", ["ls-files", "docs/mobile-revised/evidence/web/phone"], { cwd: root, encoding: "utf8" })
  .trim().split("\n").filter((f) => f.endsWith(".jpg"))
  .map((f) => relative(join("docs", "mobile-revised", "evidence", "web", "phone"), f).replace(/\.jpg$/, ""))
  .filter((k) => !ONLY || ONLY.includes(k));

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const run = (cmd, args) => execFileSync(cmd, args, { stdio: ["ignore", "pipe", "inherit"] });

async function device() {
  if (PLATFORM === "ios") {
    // A clean status bar: the references' 10:00, full battery.
    try {
      run("xcrun", ["simctl", "status_bar", "booted", "override", "--time", "10:00", "--batteryState", "charged", "--batteryLevel", "100", "--wifiBars", "3", "--cellularBars", "4"]);
    } catch {
      console.log("(couldn't set the status bar; carrying on)");
    }
  } else {
    try {
      run("adb", ["shell", "settings", "put", "global", "sysui_demo_allowed", "1"]);
      run("adb", ["shell", "am", "broadcast", "-a", "com.android.systemui.demo", "-e", "command", "clock", "-e", "hhmm", "1000"]);
      run("adb", ["shell", "am", "broadcast", "-a", "com.android.systemui.demo", "-e", "command", "battery", "-e", "level", "100", "-e", "plugged", "false"]);
    } catch {
      console.log("(couldn't set the demo status bar; carrying on)");
    }
  }
  for (const key of keys) {
    const url = `${SCHEME}://${linkFor(key)}`;
    const file = join(OUT, `${key}.png`);
    mkdirSync(dirname(file), { recursive: true });
    if (PLATFORM === "ios") run("xcrun", ["simctl", "openurl", "booted", url]);
    else run("adb", ["shell", "am", "start", "-W", "-a", "android.intent.action.VIEW", "-d", url]);
    await sleep(WAIT);
    if (PLATFORM === "ios") run("xcrun", ["simctl", "io", "booted", "screenshot", "--type=png", file]);
    else writeFileSync(file, execFileSync("adb", ["exec-out", "screencap", "-p"], { maxBuffer: 64 * 1024 * 1024 }));
    console.log(`${relative(root, file)}  ←  ${url}`);
  }
}

async function preview() {
  const { chromium } = await import("playwright");
  const DIST = join(root, "apps", "mobile", "dist", "web");
  if (!existsSync(join(DIST, "index.html"))) {
    console.error("No preview export. Run: (cd apps/mobile && EXPO_PUBLIC_PREVIEW=1 npx expo export --platform web --output-dir dist/web)");
    process.exit(1);
  }
  const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".png": "image/png", ".ttf": "font/ttf", ".ico": "image/x-icon" };
  const server = createServer((req, res) => {
    const path = normalize(decodeURIComponent(new URL(req.url, "http://x").pathname)).replace(/^(\.\.[/\\])+/, "");
    let file = join(DIST, path);
    if (!file.startsWith(DIST) || !existsSync(file) || statSync(file).isDirectory()) file = join(DIST, "index.html");
    res.writeHead(200, { "Content-Type": TYPES[extname(file)] ?? "application/octet-stream" });
    res.end(readFileSync(file));
  }).listen(3204);
  try {
    const browser = await chromium.launch();
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    for (const key of keys) {
      const link = linkFor(key);
      await page.goto(`http://localhost:3204/${link}`);
      await page.waitForTimeout(WAIT);
      const file = join(OUT, `${key}.png`);
      mkdirSync(dirname(file), { recursive: true });
      await page.screenshot({ path: file });
      console.log(`${relative(root, file)}  ←  /${link}`);
    }
    await browser.close();
  } finally {
    server.close();
  }
}

await (PLATFORM === "preview" ? preview() : device());
console.log(`\n${keys.length} screens. Next: node scripts/mobile-parity/compare-native.mjs --platform ${PLATFORM}`);
