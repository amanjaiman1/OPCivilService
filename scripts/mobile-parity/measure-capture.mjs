#!/usr/bin/env node
/*
 * Daily Capture, measured: where each labelled line sits in the web's sheet
 * and in the native app's browser preview, and the difference, in CSS px
 * from the top of the sheet's scrolling body. The screenshots show whether
 * the two look alike; this says by how much they differ, line by line.
 *
 * NOT NATIVE EVIDENCE: the native side is React Native Web in Chromium.
 *
 * Needs the mock-backed web build (see capture-web-references.mjs) and the
 * preview export (see capture-native-preview.mjs). Then:
 *   node scripts/mobile-parity/measure-capture.mjs [--section day|life|goals|habit] [--theme lavender]
 */
import { spawn, execFileSync } from "node:child_process";
import { createServer } from "node:http";
import { existsSync, readFileSync, statSync } from "node:fs";
import { dirname, extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const DIST = join(root, "apps", "mobile", "dist", "web");
const APP = "http://localhost:3100";
const PREVIEW = "http://localhost:3202";
const arg = (name) => {
  const i = process.argv.indexOf(name);
  return i > -1 ? process.argv[i + 1] : undefined;
};
const SECTION = arg("--section") ?? "day";
const THEME = arg("--theme") ?? "lavender";
const SURFACE = { lavender: "lavender", light: "white", dark: "black" }[THEME];
const TAB = { day: "Study", life: "Life", goals: "Goals", habit: "Habits" }[SECTION];

/** The lines to find in each tab, by their exact text. */
const LINES = {
  common: ["Everything's saved", "Entry guide", "Study", "Example entry and what saving does"],
  day: [
    "What you studied today, and for how long.", "3h 30m", "Add a subject", "Topics completed", "Topic subject",
    "Your weekly targets", "Check off the work you finished on this day.", "Revision", "Advent of Europeans", "Polity & Governance", "Due today", "R2", "Federalism", "Welfare Schemes", "Ethics & Human Interface",
    "Anything else revised", "How the day felt", "Mood", "Energy", "Motivation", "Focus", "Reflection", "Files",
    "Morning check-in", "Wake-up and bedtime are recorded in the Life tab.", "More details",
  ],
  life: [
    "Life readings", "Leave a field empty when you have no reading.", "My Health", "Tracked fields", "Movement", "Exercise (min)", "Activity",
    "Walked (km)", "Ran (km)", "Habits and body", "Water (L)", "Meditation (min)", "Screen time (min)", "Weight (kg)", "Focus",
    "Deep work (h)", "Sleep", "Went to bed", "Woke up", "Time asleep, if different (h)", "Leave empty to count bedtime to wake-up.",
    "How well you slept", "1 poor · 5 great. Tap again to clear.", "Notes and files",
  ],
  goals: ["Goals you’re working on", "Manage goals", "New goal", "Study 50 hours this week", "Bring Polity to 80% mastery", "Finish three standard books", "Sixty revision passes this month", "Take four Prelims mocks this month"],
  habit: ["Check these off", "Read the newspaper", "Answer writing", "Filled in from your records", "Revise every day", "My Habits"],
};
const WANT = [...LINES.common, ...LINES[SECTION]];

/** In the page: each wanted text's first visible element, its top and height from the body's content top. */
function measureIn([bodySelector, wanted]) {
  const body = typeof bodySelector === "string" ? document.querySelector(bodySelector) : null;
  const scrollers = [...document.querySelectorAll("*")].filter((el) => /(auto|scroll)/.test(getComputedStyle(el).overflowY) && el.scrollHeight > el.clientHeight + 8);
  const sheet = body ?? scrollers.sort((a, b) => b.getBoundingClientRect().top - a.getBoundingClientRect().top)[0];
  const top = sheet.getBoundingClientRect().top - sheet.scrollTop;
  const out = {};
  for (const text of wanted) {
    // Only the sheet's body: the page behind it has lines with the same words.
    const walker = document.createTreeWalker(sheet, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) {
      if (node.textContent.trim() !== text) continue;
      const el = node.parentElement;
      const r = el.getBoundingClientRect();
      if (!r.height || getComputedStyle(el).visibility === "hidden") continue;
      const range = document.createRange();
      range.selectNodeContents(node);
      const g = range.getBoundingClientRect();
      const hit = { y: Math.round((g.top - top) * 10) / 10, h: Math.round(g.height * 10) / 10, x: Math.round(g.left * 10) / 10, w: Math.round(g.width * 10) / 10, size: parseFloat(getComputedStyle(el).fontSize) };
      if (!out[text]) out[text] = hit;
      (out.__all ??= {})[text] = [...((out.__all ?? {})[text] ?? []), hit];
    }
  }
  return { out, scrollHeight: sheet.scrollHeight, clientHeight: sheet.clientHeight };
}

const kids = [];
const mockEnv = Object.fromEntries(
  execFileSync("node", ["scripts/mock-supabase.mjs", "--print-env"], { cwd: root, encoding: "utf8" })
    .trim().split("\n").map((l) => l.split(/=(.*)/s).slice(0, 2)),
);
const env = { ...process.env, ...mockEnv, NEXT_TELEMETRY_DISABLED: "1", MOCK_APP_URL: APP };
function start(cmd, args, ready) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { cwd: root, env, stdio: ["ignore", "pipe", "pipe"] });
    kids.push(child);
    let buffer = "";
    const onData = (d) => { buffer += d; if (buffer.includes(ready)) resolve(child); };
    child.stdout.on("data", onData);
    child.stderr.on("data", onData);
    child.on("exit", (code) => reject(new Error(`${cmd} exited ${code}`)));
  });
}
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".png": "image/png", ".ttf": "font/ttf" };
const preview = createServer((req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url, "http://x").pathname)).replace(/^(\.\.[/\\])+/, "");
  let file = join(DIST, path);
  if (!file.startsWith(DIST) || !existsSync(file) || statSync(file).isDirectory()) file = join(DIST, "index.html");
  res.writeHead(200, { "Content-Type": TYPES[extname(file)] ?? "application/octet-stream" });
  res.end(readFileSync(file));
}).listen(3202);

try {
  await start("node", ["scripts/mock-supabase.mjs"], "Mock Supabase on");
  await start(process.execPath, ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", "3100"], "Ready");
  const browser = await chromium.launch();
  const device = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };

  // The web, as its references are taken.
  const webContext = await browser.newContext({ ...device, timezoneId: "Asia/Kolkata", locale: "en-IN", reducedMotion: "reduce", colorScheme: "light" });
  await webContext.addInitScript(() => { try { sessionStorage.setItem("doordie-demo", "1"); } catch {} });
  const web = await webContext.newPage();
  await web.clock.setFixedTime(new Date("2026-12-01T10:00:00+05:30"));
  await web.goto(`${APP}/journal?section=${SECTION}`);
  const dialog = web.getByRole("dialog", { name: "Daily Capture", exact: true });
  await dialog.waitFor({ timeout: 20_000 });
  const hide = web.getByRole("button", { name: "Hide the guide" });
  if (await hide.count()) await hide.first().click({ timeout: 3_000 }).catch(() => {});
  await web.evaluate((surface) => document.documentElement.setAttribute("data-surface", surface), SURFACE);
  await web.waitForTimeout(800);
  const w = await web.evaluate(measureIn, ["[data-modal-scroll]", WANT]);

  // The native preview, opened from the dock on Home.
  const nativeContext = await browser.newContext(device);
  const nat = await nativeContext.newPage();
  await nat.goto(`${PREVIEW}/design`);
  await nat.waitForTimeout(1500);
  await nat.getByRole("button", { name: THEME[0].toUpperCase() + THEME.slice(1), exact: true }).first().click();
  await nat.waitForTimeout(500);
  await nat.getByRole("link", { name: "Home", exact: true }).last().click();
  await nat.waitForTimeout(1500);
  await nat.getByRole("button", { name: "Log entry", exact: true }).first().click();
  await nat.waitForTimeout(1200);
  await nat.getByRole("tab", { name: new RegExp(`^${TAB},`) }).first().click();
  await nat.waitForTimeout(800);
  const n = await nat.evaluate(measureIn, [null, WANT]);

  console.log(`Daily Capture, ${TAB}, ${THEME}: body ${w.clientHeight}/${w.scrollHeight} on the web, ${n.clientHeight}/${n.scrollHeight} in the preview\n`);
  console.log("line".padEnd(46), "web y".padStart(8), "native y".padStart(9), "Δ".padStart(7), "  step", "  h web/native", "  size web/native", "  w web/native", "  x web/native");
  let previous = null;
  for (const text of WANT) {
    const a = w.out[text];
    const b = n.out[text];
    const delta = a && b ? Math.round((b.y - a.y) * 10) / 10 : null;
    const step = delta != null && previous != null ? Math.round((delta - previous) * 10) / 10 : null;
    if (delta != null) previous = delta;
    console.log(
      text.slice(0, 45).padEnd(46),
      String(a?.y ?? "-").padStart(8),
      String(b?.y ?? "-").padStart(9),
      String(delta ?? "-").padStart(7),
      String(step ?? "").padStart(6),
      `  ${a?.h ?? "-"}/${b?.h ?? "-"}`.padEnd(16),
      `  ${a?.size ?? "-"}/${b?.size ?? "-"}`.padEnd(18),
      `  ${a?.w ?? "-"}/${b?.w ?? "-"}`.padEnd(16),
      `  ${a?.x ?? "-"}/${b?.x ?? "-"}`,
    );
  }
  if (process.argv.includes("--all")) {
    for (const text of WANT) console.log(text, "\n  web:", JSON.stringify(w.out.__all?.[text] ?? []), "\n  native:", JSON.stringify(n.out.__all?.[text] ?? []));
  }
  await browser.close();
} finally {
  for (const child of kids) child.kill();
  preview.close();
}
