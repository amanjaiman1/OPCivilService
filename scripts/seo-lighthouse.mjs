#!/usr/bin/env node
/**
 * Mobile Lighthouse on a few representative public pages, with regression
 * thresholds. Lab numbers on a simulated mid-range phone and slow 4G: useful
 * for catching regressions, not a substitute for real visitors' Core Web
 * Vitals (Search Console → Core Web Vitals, or the CrUX report).
 *
 *     npm run seo:lighthouse -- --url https://itsdoordie.site
 *     npm run seo:lighthouse -- --url http://localhost:3400 --runs 1 --port 9222
 *
 * Options:
 *   --url <origin>        site to test (default https://itsdoordie.site)
 *   --paths a,b,c         pages (default: home, a feature page, a tool, a guide)
 *   --runs <n>            runs per page; the median by performance is kept (default 3)
 *   --port <n>            use a Chrome already listening for DevTools on this port
 *   --json <file>         machine-readable results
 *   --out <file>          Markdown summary
 *
 * Runs `npx lighthouse@12` unless LIGHTHOUSE points at a binary. Chrome comes
 * from CHROME_PATH, or the system's. Exits 1 if a threshold is missed.
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

const argv = process.argv.slice(2);
const opt = (name, fallback = null) => (argv.includes(name) ? argv[argv.indexOf(name) + 1] : fallback);
const base = (opt("--url") ?? "https://itsdoordie.site").replace(/\/$/, "");
const paths = (opt("--paths") ?? "/,/upsc-syllabus-tracker,/resources/spaced-revision-calculator,/blog/how-to-track-upsc-preparation").split(",");
const runs = Math.max(1, Number(opt("--runs", "3")));
const port = opt("--port");

/** Below `fail` fails the run; below `warn` is reported. Scores are 0–1; times in ms. */
const THRESHOLDS = {
  performance: { fail: 0.8, warn: 0.9 },
  accessibility: { fail: 0.95, warn: 1 },
  "best-practices": { fail: 0.9, warn: 0.95 },
  seo: { fail: 0.95, warn: 1 },
  cls: { fail: 0.1, warn: 0.05 },
  lcp: { fail: 4000, warn: 2500 },
  tbt: { fail: 600, warn: 200 },
};

const bin = process.env.LIGHTHOUSE ? [process.env.LIGHTHOUSE] : ["npx", "--yes", "lighthouse@12"];
const work = mkdtempSync(join(tmpdir(), "seo-lh-"));
const results = [];
const problems = [];

function runOnce(url, i) {
  const out = join(work, `run-${results.length}-${i}.json`);
  const args = [
    ...bin.slice(1),
    url,
    "--quiet",
    "--form-factor=mobile",
    "--output=json",
    `--output-path=${out}`,
    "--only-categories=performance,accessibility,best-practices,seo",
    ...(port ? [`--port=${port}`] : ["--chrome-flags=--headless=new --no-sandbox --disable-gpu"]),
  ];
  execFileSync(bin[0], args, { stdio: ["ignore", "ignore", "pipe"], timeout: 180_000 });
  const lhr = JSON.parse(readFileSync(out, "utf8"));
  if (lhr.runtimeError) throw new Error(`${lhr.runtimeError.code}: ${lhr.runtimeError.message}`);
  const a = lhr.audits;
  return {
    scores: Object.fromEntries(Object.entries(lhr.categories).map(([k, v]) => [k, v.score])),
    lcp: a["largest-contentful-paint"]?.numericValue ?? null,
    fcp: a["first-contentful-paint"]?.numericValue ?? null,
    tbt: a["total-blocking-time"]?.numericValue ?? null,
    cls: a["cumulative-layout-shift"]?.numericValue ?? null,
    si: a["speed-index"]?.numericValue ?? null,
    ttfb: a["server-response-time"]?.numericValue ?? null,
    bytes: a["total-byte-weight"]?.numericValue ?? null,
    lcpElement: a["largest-contentful-paint-element"]?.details?.items?.[0]?.items?.[0]?.node?.selector ?? null,
    lighthouseVersion: lhr.lighthouseVersion,
  };
}

for (const path of paths) {
  const url = `${base}${path}`;
  const attempts = [];
  for (let i = 0; i < runs; i++) {
    try {
      attempts.push(runOnce(url, i));
    } catch (e) {
      problems.push({ level: "fail", url, message: `Lighthouse could not run: ${e instanceof Error ? e.message.split("\n")[0] : e}` });
      break;
    }
  }
  if (!attempts.length) continue;
  attempts.sort((x, y) => (x.scores.performance ?? 0) - (y.scores.performance ?? 0));
  const median = attempts[Math.floor(attempts.length / 2)];
  results.push({ url, runs: attempts.length, ...median });
  for (const cat of ["performance", "accessibility", "best-practices", "seo"]) {
    const s = median.scores[cat];
    if (s == null) continue;
    if (s < THRESHOLDS[cat].fail) problems.push({ level: "fail", url, message: `${cat} ${Math.round(s * 100)} is below ${THRESHOLDS[cat].fail * 100}` });
    else if (s < THRESHOLDS[cat].warn) problems.push({ level: "warn", url, message: `${cat} ${Math.round(s * 100)}` });
  }
  for (const [key, label] of [["cls", "CLS"], ["lcp", "LCP"], ["tbt", "TBT"]]) {
    const v = median[key];
    if (v == null) continue;
    const show = key === "cls" ? v.toFixed(3) : `${Math.round(v)} ms`;
    if (v > THRESHOLDS[key].fail) problems.push({ level: "fail", url, message: `${label} ${show} (lab) is over ${THRESHOLDS[key].fail}` });
    else if (v > THRESHOLDS[key].warn) problems.push({ level: "warn", url, message: `${label} ${show} (lab)` });
  }
}
rmSync(work, { recursive: true, force: true });

const md = [
  `# Lighthouse (mobile, lab) — ${new Date().toISOString().slice(0, 10)}`,
  "",
  `${base}, median of ${runs} run${runs === 1 ? "" : "s"} per page. Lab results on a simulated phone; real-visitor Core Web Vitals come from Search Console.`,
  "",
  "| Page | Perf | A11y | Best pr. | SEO | LCP | FCP | TBT | CLS | Bytes |",
  "| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |",
  ...results.map(
    (r) =>
      `| \`${new URL(r.url).pathname}\` | ${Math.round((r.scores.performance ?? 0) * 100)} | ${Math.round((r.scores.accessibility ?? 0) * 100)} | ${Math.round((r.scores["best-practices"] ?? 0) * 100)} | ${Math.round((r.scores.seo ?? 0) * 100)} | ${Math.round(r.lcp ?? 0)} ms | ${Math.round(r.fcp ?? 0)} ms | ${Math.round(r.tbt ?? 0)} ms | ${(r.cls ?? 0).toFixed(3)} | ${Math.round((r.bytes ?? 0) / 1024)} KB |`,
  ),
  "",
  ...(problems.length ? problems.map((p) => `- **${p.level}** ${new URL(p.url).pathname}: ${p.message}`) : ["No thresholds missed."]),
  "",
].join("\n");
console.log(md);
for (const [file, text] of [
  [opt("--out"), md],
  [opt("--json"), JSON.stringify({ base, runs, thresholds: THRESHOLDS, results, problems }, null, 2)],
]) {
  if (!file) continue;
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, text);
}
process.exit(problems.some((p) => p.level === "fail") ? 1 : 0);
