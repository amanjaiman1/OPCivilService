#!/usr/bin/env node
/*
 * The design gate's side-by-sides: each native screenshot beside the web
 * reference of the same name, and the gate references that have none yet.
 *
 * Put device or simulator screenshots in
 *   docs/mobile-revised/evidence/native/<ios|android>/<lavender|light|dark>/<name>.png
 * named as the web references are (`dashboard--01`, `capture-day--02`,
 * `overlay-drawer`, …; see evidence/web/README.md), then:
 *   node scripts/mobile-parity/compare-native.mjs [--platform ios | android | preview] [--strict]
 *
 * Writes evidence/compare/<platform>/<theme>/<name>.jpg, each the web on the
 * left and the app on the right at 390 points wide, and index.html listing
 * them. `--strict` fails while any gate reference lacks its native pair.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { dirname, extname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const EVIDENCE = join(root, "docs", "mobile-revised", "evidence");
const arg = (name) => {
  const i = process.argv.indexOf(name);
  return i > -1 ? process.argv[i + 1] : undefined;
};
const PLATFORM = arg("--platform") ?? "ios";
const STRICT = process.argv.includes("--strict");
// `--platform preview`: capture-device.mjs's walk through the browser preview, to check the links (not native evidence).
const NATIVE = PLATFORM === "preview" ? join(EVIDENCE, "native-web-preview", "gate") : join(EVIDENCE, "native", PLATFORM);
const OUT = join(EVIDENCE, "compare", PLATFORM);

// The gate's references are the ones git keeps (evidence/.gitignore).
const gate = execFileSync("git", ["ls-files", "docs/mobile-revised/evidence/web/phone"], { cwd: root, encoding: "utf8" })
  .trim().split("\n").filter((f) => f.endsWith(".jpg"))
  .map((f) => relative(join("docs", "mobile-revised", "evidence", "web", "phone"), f).replace(/\.jpg$/, ""));

const dataUri = (file) => `data:image/${extname(file) === ".png" ? "png" : "jpeg"};base64,${readFileSync(file).toString("base64")}`;
const nativeFor = (key) => [".png", ".jpg", ".jpeg"].map((e) => join(NATIVE, `${key}${e}`)).find(existsSync);

const pairs = [];
const missing = [];
for (const key of gate) {
  const shot = nativeFor(key);
  if (shot) pairs.push({ key, web: join(EVIDENCE, "web", "phone", `${key}.jpg`), app: shot });
  else missing.push(key);
}
// Native screenshots of states the gate doesn't list still get a pair when the web has one.
if (existsSync(NATIVE)) {
  for (const theme of readdirSync(NATIVE)) {
    for (const file of readdirSync(join(NATIVE, theme))) {
      const key = `${theme}/${file.replace(/\.(png|jpe?g)$/, "")}`;
      const web = join(EVIDENCE, "web", "phone", `${key}.jpg`);
      if (!pairs.some((p) => p.key === key) && existsSync(web)) pairs.push({ key, web, app: join(NATIVE, theme, file) });
    }
  }
}

if (pairs.length) {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 786, height: 852 }, deviceScaleFactor: 2 });
  for (const p of pairs) {
    const html = `<body style="margin:0;display:flex;gap:6px;background:#e11;align-items:flex-start">
      <img src="${dataUri(p.web)}" style="width:390px;display:block"><img src="${dataUri(p.app)}" style="width:390px;display:block"></body>`;
    await page.setContent(html);
    await page.waitForLoadState("load");
    const height = await page.evaluate(() => Math.max(...[...document.images].map((i) => i.getBoundingClientRect().height)));
    await page.setViewportSize({ width: 786, height: Math.ceil(height) });
    mkdirSync(dirname(join(OUT, `${p.key}.jpg`)), { recursive: true });
    await page.screenshot({ path: join(OUT, `${p.key}.jpg`), type: "jpeg", quality: 82 });
  }
  await browser.close();
  const rows = pairs.map((p) => `<h2>${p.key}</h2><img src="${p.key}.jpg" style="max-width:100%">`).join("\n");
  writeFileSync(join(OUT, "index.html"), `<!doctype html><meta charset="utf-8"><title>Gate: ${PLATFORM}</title><body style="font-family:system-ui">
    <h1>Web (left) and ${PLATFORM} (right)</h1><p>${pairs.length} pairs; ${missing.length} gate references without a native screenshot.</p>${rows}</body>`);
}

console.log(`${pairs.length} pairs written to ${relative(root, OUT)}${pairs.length ? "/index.html" : ""}.`);
if (missing.length) {
  console.log(`\n${missing.length} of the ${gate.length} gate references have no ${PLATFORM} screenshot yet:`);
  for (const key of missing) console.log(`  ${relative(root, join(NATIVE, key))}.png`);
}
if (STRICT && missing.length) process.exit(1);
