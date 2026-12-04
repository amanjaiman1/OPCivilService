#!/usr/bin/env node
/**
 * Technical SEO audit, in three modes. Read-only in every mode: GET and
 * HEAD requests only, no forms, no sign-ups, no writes to Supabase.
 *
 *   Local production build (mode A, the default; what CI runs on every PR)
 *     npm run seo:audit:local
 *     npm run seo:audit:local -- --no-build
 *   Builds with a placeholder production domain (https://doordie.example)
 *   and the mock Supabase, serves it, and audits the source's SEO output.
 *
 *   Preview deployment (mode B): it must not be indexable
 *     npm run seo:audit:preview -- --url https://<deployment>.vercel.app
 *   Passes when the preview is behind Vercel Authentication, or answers
 *   noindex everywhere with a robots.txt that blocks crawling and canonical
 *   links on the production domain. Set VERCEL_AUTOMATION_BYPASS_SECRET to
 *   audit the pages behind the protection.
 *
 *   Real production (mode C)
 *     npm run seo:audit:production
 *     npm run seo:audit:production -- --url https://itsdoordie.site --lighthouse
 *   DNS and TLS (by fetching over https), the www and http variants and
 *   their redirects, robots.txt, the sitemap and every page in it, as served.
 *
 * Common options:
 *   --out <file.md>     human-readable report
 *   --json <file.json>  machine-readable report (every finding and page)
 *   --links <file.md>   internal linking report: incoming, outgoing, depth
 *   --delay <ms>        pause between requests (production/preview; default 150)
 *
 * Exits 1 when any check fails, 0 otherwise (warnings don't fail).
 */

import { spawn, execFileSync } from "node:child_process";
import { request as httpRequest } from "node:http";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import { Findings, analyseHtml, checkStructuredData, internalTarget, jsonLdNodes, linkGraph, linkSpellingProblems, parseRobots, parseSitemap, robotsAllows } from "./seo/lib.mjs";
import { ALL_PAGES } from "../src/lib/seo/pages.ts";
import { POSTS, postPath } from "../src/content/blog/index.ts";
import { PRODUCTION_ORIGIN } from "../src/lib/seo/site-origin.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const argv = process.argv.slice(2);
const opt = (name, fallback = null) => (argv.includes(name) ? argv[argv.indexOf(name) + 1] : fallback);
const flag = (name) => argv.includes(name);

const MODE = opt("--mode", "local");
if (!["local", "preview", "production"].includes(MODE)) {
  console.error(`Unknown --mode ${MODE}: use local, preview or production.`);
  process.exit(2);
}
const PORT = 3400;
const LOCAL_SITE = "https://doordie.example";
const SITE = MODE === "local" ? LOCAL_SITE : (opt("--site") ?? (MODE === "production" ? opt("--url") : null) ?? PRODUCTION_ORIGIN).replace(/\/$/, "");
const TARGET = MODE === "local" ? `http://localhost:${PORT}` : (opt("--url") ?? SITE).replace(/\/$/, "");
const DELAY = MODE === "local" ? 0 : Number(opt("--delay", "150"));
const UA = "DoOrDie-SEO-Audit/2.0 (+https://itsdoordie.site/trust; read-only)";
const GOOGLEBOT_UA = "Mozilla/5.0 (Linux; Android 6.0.1; Nexus 5X Build/MMB29P) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)";
const BYPASS = process.env.VERCEL_AUTOMATION_BYPASS_SECRET?.trim() || null;

/** Budgets. Measured on 1 December 2026: home 135 KB of JS (gzip), other public pages 113-137 KB, 6 font preloads before this change. */
const BUDGET = {
  jsGzipKbWarn: 150,
  jsGzipKbFail: 185,
  fontPreloadsWarn: 5,
  fontPreloadsFail: 7,
  imagePreloadsWarn: 2,
  htmlKbWarn: 400,
  thinWords: 300,
  titleMax: 65,
  descriptionMin: 70,
  descriptionMax: 175,
  clickDepthWarn: 3,
};

const PRIVATE = ["/dashboard", "/journal", "/journal/history", "/diary", "/subjects", "/revision", "/mocks", "/mistakes", "/goals", "/habits", "/wellbeing", "/current-affairs", "/books", "/heatmap", "/knowledge-graph", "/coach", "/roadmap", "/settings", "/announcements", "/performance-review", "/discover", "/welcome", "/login", "/signup", "/forgot-password", "/reset-password", "/auth/callback", "/auth/verify", "/admin", "/admin/users", "/admin/audit"];

const f = new Findings();
const children = [];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* ── Fetching ─────────────────────────────────────────────────── */

const toTarget = (url) => (url.startsWith(SITE) ? `${TARGET}${url.slice(SITE.length)}` : url);
const cache = new Map();
let requests = 0;

/** One GET (or HEAD), redirects not followed, with timing. Never throws. */
async function get(url, { method = "GET", ua = UA, headers = {}, cacheable = true, range = null } = {}) {
  const key = `${method} ${ua === UA ? "" : "ua:"}${url}${range ? ` ${range}` : ""}`;
  if (cacheable && cache.has(key)) return cache.get(key);
  if (DELAY && requests++) await sleep(DELAY);
  const started = Date.now();
  let result;
  try {
    const h = { "user-agent": ua, accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8", ...headers };
    if (range) h.range = range;
    if (BYPASS && url.startsWith(TARGET)) h["x-vercel-protection-bypass"] = BYPASS;
    const res = await fetch(url, { method, redirect: "manual", headers: h, signal: AbortSignal.timeout(30_000) });
    const body = method === "HEAD" ? "" : range ? "" : await res.text();
    if (range) await res.body?.cancel();
    result = { ok: true, url, status: res.status, headers: res.headers, body, ms: Date.now() - started };
  } catch (e) {
    result = { ok: false, url, status: 0, headers: new Headers(), body: "", ms: Date.now() - started, error: e instanceof Error ? e.message : String(e) };
  }
  if (cacheable) cache.set(key, result);
  return result;
}

/** Follows redirects by hand, up to `max`, returning every hop. */
async function chain(url, max = 6) {
  const hops = [];
  let at = url;
  for (let i = 0; i <= max; i++) {
    const r = await get(at, { cacheable: false });
    hops.push({ url: at, status: r.status, location: r.headers.get("location"), error: r.error });
    if (r.status >= 300 && r.status < 400 && r.headers.get("location")) at = new URL(r.headers.get("location"), at).toString();
    else break;
  }
  return hops;
}

/** A request with a Host header of our choosing, for the local server (fetch can't set Host). */
function rawLocal(path, host) {
  return new Promise((resolve) => {
    const req = httpRequest({ host: "localhost", port: PORT, path, method: "GET", headers: { host, "user-agent": UA } }, (res) => {
      res.resume();
      res.on("end", () => resolve({ status: res.statusCode ?? 0, headers: res.headers }));
    });
    req.on("error", (e) => resolve({ status: 0, headers: {}, error: e.message }));
    req.end();
  });
}

/* ── Local server ─────────────────────────────────────────────── */

function start(cmd, args, env, ready) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { cwd: root, env, stdio: ["ignore", "pipe", "pipe"] });
    children.push(child);
    let out = "";
    child.stdout.on("data", (d) => {
      out += d;
      if (out.includes(ready)) resolve();
    });
    child.stderr.on("data", (d) => (out += d));
    child.on("exit", (code) => reject(new Error(`${cmd} exited (${code}):\n${out.slice(-1500)}`)));
  });
}

let localEnv = null;
async function startLocal() {
  const mockEnv = Object.fromEntries(
    execFileSync("node", ["scripts/mock-supabase.mjs", "--print-env"], { cwd: root, encoding: "utf8" })
      .trim()
      .split("\n")
      .map((line) => line.split(/=(.*)/s).slice(0, 2)),
  );
  localEnv = { ...process.env, ...mockEnv, NEXT_PUBLIC_SITE_URL: LOCAL_SITE, VERCEL_ENV: "production", NEXT_TELEMETRY_DISABLED: "1" };
  console.log("Starting the mock Supabase…");
  await start("node", ["scripts/mock-supabase.mjs"], localEnv, "Mock Supabase on");
  // The mock's database starts empty, so answers Next kept from an earlier run
  // would describe pages that don't exist here. Cleared before the build.
  rmSync(join(root, ".next", "cache", "fetch-cache"), { recursive: true, force: true });
  if (!flag("--no-build")) {
    console.log("Building as production (a minute or two)…");
    execFileSync("npx", ["next", "build"], { cwd: root, env: localEnv, stdio: "ignore" });
  }
  await start("npx", ["next", "start", "-p", String(PORT)], localEnv, "Ready");
}

/* ── Checks ───────────────────────────────────────────────────── */

const xRobots = (r) => (r.headers.get?.("x-robots-tag") ?? "").toLowerCase();
const isNoindex = (s) => /\b(noindex|none)\b/i.test(s ?? "");

async function checkHosts() {
  // Mode C: every spelling of the domain ends at the canonical origin, in as few hops as possible.
  const s = new URL(SITE);
  const bare = s.host.replace(/^www\./, "");
  const www = `www.${bare}`;
  const canonicalHome = `${SITE}/`;
  const variants = [
    { from: `http://${s.host}/`, maxHops: 1 },
    { from: `https://${s.host === bare ? www : bare}/`, maxHops: 1 },
    { from: `http://${s.host === bare ? www : bare}/`, maxHops: 2 },
    { from: `https://${s.host === bare ? www : bare}/features?utm_source=audit`, maxHops: 1, to: `${SITE}/features?utm_source=audit` },
    { from: `${SITE}/features/`, maxHops: 1, to: `${SITE}/features` },
  ];
  for (const v of variants) {
    const hops = await chain(v.from);
    const last = hops.at(-1);
    const expected = v.to ?? canonicalHome;
    const redirects = hops.length - 1;
    const path = hops.map((h) => `${h.status} ${h.url}`).join(" → ");
    if (last.error) f.fail("hosts", `${v.from} could not be fetched (${last.error})`, v.from);
    else if (last.url !== expected || last.status !== 200) f.fail("hosts", `${v.from} ends at ${last.status} ${last.url}, expected 200 ${expected} (${path})`, v.from);
    else if (redirects > v.maxHops) f.warn("hosts", `${v.from} takes ${redirects} redirects (${path})`, v.from);
    else f.ranCheck("hosts");
    for (const h of hops.slice(0, -1)) {
      if (![301, 308].includes(h.status)) f.warn("hosts", `${h.url} redirects with ${h.status}; a permanent 301 or 308 is expected`, h.url);
    }
  }
  const home = await get(canonicalHome);
  if (!home.ok) f.fail("hosts", `the canonical home page could not be fetched over https (${home.error}); check DNS and the TLS certificate`, canonicalHome);
  else if (!home.headers.get("strict-transport-security")) f.warn("hosts", "no Strict-Transport-Security header", canonicalHome);
}

async function checkLocalHosts() {
  // Mode A: the www twin of the canonical host answers a permanent redirect, and vercel.app hosts say noindex.
  const www = `www.${new URL(SITE).host}`;
  const r = await rawLocal("/features?x=1", www);
  const loc = String(r.headers.location ?? "");
  if (r.status !== 308 || loc !== `${SITE}/features?x=1`) f.fail("hosts", `Host ${www} answered ${r.status} → ${loc || "(no Location)"}, expected 308 → ${SITE}/features?x=1`);
  else f.ranCheck("hosts");
  const v = await rawLocal("/", "some-deployment.vercel.app");
  if (!/noindex/i.test(String(v.headers["x-robots-tag"] ?? ""))) f.fail("hosts", "a *.vercel.app host does not get X-Robots-Tag: noindex");
  else f.ranCheck("hosts");
}

async function checkRobots() {
  const r = await get(toTarget(`${SITE}/robots.txt`));
  if (r.status !== 200) return f.fail("robots", `robots.txt returned ${r.status}`, `${SITE}/robots.txt`);
  if (!/^text\/plain/i.test(r.headers.get("content-type") ?? "")) f.warn("robots", `robots.txt content-type is ${r.headers.get("content-type")}`);
  const robots = parseRobots(r.body);
  for (const line of robots.unknown) f.warn("robots", `robots.txt has a line crawlers ignore: "${line.trim()}"`);
  if (!robots.groups.some((g) => g.agents.includes("*"))) f.warn("robots", "robots.txt has no group for User-agent: *");
  if (!robotsAllows(robots, "/")) f.fail("robots", "robots.txt blocks the home page");
  for (const p of ["/_next/static/chunks/main.js", "/_next/image", "/product/dashboard.webp", "/og/doordie.png", "/icons/icon-512.png", "/media/doordie-film-poster.jpg"]) {
    if (!robotsAllows(robots, p)) f.fail("robots", `robots.txt blocks ${p}, which pages need to render`);
  }
  if (!robots.sitemaps.includes(`${SITE}/sitemap.xml`)) f.fail("robots", `robots.txt does not point to ${SITE}/sitemap.xml (has: ${robots.sitemaps.join(", ") || "none"})`);
  f.ranCheck("robots");
  return robots;
}

async function readSitemap() {
  const r = await get(toTarget(`${SITE}/sitemap.xml`));
  if (r.status !== 200) {
    f.fail("sitemap", `sitemap.xml returned ${r.status}`, `${SITE}/sitemap.xml`);
    return [];
  }
  if (!/xml/i.test(r.headers.get("content-type") ?? "")) f.fail("sitemap", `sitemap.xml content-type is ${r.headers.get("content-type")}`);
  const { entries, problems } = parseSitemap(r.body);
  for (const p of problems) f.fail("sitemap", `sitemap.xml ${p}`);
  if (!entries.length) f.fail("sitemap", "sitemap.xml lists no URLs");
  for (const e of entries) {
    if (!(e.loc === `${SITE}/` || e.loc.startsWith(`${SITE}/`))) f.fail("sitemap", `sitemap URL is not on the canonical origin: ${e.loc}`);
    if (!e.lastmod) f.warn("sitemap", `no lastmod for ${e.loc}`);
    const path = new URL(e.loc).pathname;
    if (PRIVATE.some((p) => path === p || path.startsWith(`${p}/`)) || path.startsWith("/api/")) f.fail("sitemap", `private route in the sitemap: ${path}`);
    if (new URL(e.loc).search) f.warn("sitemap", `sitemap URL has a query string: ${e.loc}`);
  }
  f.ranCheck("sitemap");
  return entries;
}

/** What each public path is, from the page registry and the guides. */
function expectedKinds() {
  const kinds = new Map(ALL_PAGES.map((p) => [p.path, p.kind]));
  for (const post of POSTS) kinds.set(postPath(post.slug), "post");
  return kinds;
}

const jsCache = new Map();
async function pageJavaScript(srcs, base) {
  let raw = 0;
  let gz = 0;
  let appCode = false;
  const thirdParty = [];
  for (const src of srcs) {
    const u = new URL(src, base);
    if (u.origin !== new URL(base).origin) {
      thirdParty.push(u.origin);
      continue;
    }
    if (!jsCache.has(u.href)) jsCache.set(u.href, (await get(u.href)).body);
    const code = jsCache.get(u.href);
    raw += Buffer.byteLength(code);
    gz += gzipSync(code).length;
    if (/supabase|persist\.rehydrate|upsc-chronicle-store/.test(code)) appCode = true;
  }
  return { rawKb: Math.round(raw / 1024), gzipKb: Math.round(gz / 1024), appCode, thirdParty };
}

async function auditPage(loc, kind, pages) {
  const res = await get(toTarget(loc));
  const path = new URL(loc).pathname;
  const page = { url: loc, path, kind, status: res.status, ms: res.ms };
  pages.push(page);
  if (res.status !== 200) {
    f.fail("status", `${path} returned ${res.status}${res.headers.get("location") ? ` → ${res.headers.get("location")}` : ""}`, loc);
    return page;
  }
  f.ranCheck("status");
  const ct = res.headers.get("content-type") ?? "";
  if (!/^text\/html/i.test(ct)) f.fail("status", `${path} content-type is ${ct}`, loc);
  if (isNoindex(xRobots(res))) f.fail("indexing", `${path} sends X-Robots-Tag: ${xRobots(res)}`, loc);
  const a = analyseHtml(res.body);
  Object.assign(page, {
    title: a.title,
    description: a.description,
    canonical: a.canonical,
    robots: a.robots,
    h1: a.h1.map((h) => h.text),
    words: a.mainWords,
    htmlKb: Math.round(Buffer.byteLength(res.body) / 1024),
    lang: a.lang,
    anchors: a.anchors,
  });

  // Indexing
  if (isNoindex(a.robots)) f.fail("indexing", `${path} is noindex (${a.robots}) but listed in the sitemap`, loc);
  if (a.robots && !/\bindex\b/.test(a.robots)) f.warn("indexing", `${path} robots meta is "${a.robots}"`, loc);
  f.ranCheck("indexing");

  // Canonical
  const expectedCanonical = [loc, loc.replace(/\/$/, "")];
  if (a.canonicalCount !== 1) f.fail("canonical", `${path} has ${a.canonicalCount} canonical links`, loc);
  if (!expectedCanonical.includes(a.canonical ?? "")) f.fail("canonical", `${path} canonical is ${a.canonical}, expected ${loc}`, loc);
  f.ranCheck("canonical");

  // Title, description, language
  if (!a.title) f.fail("metadata", `${path} has no title`, loc);
  else if (a.title.length > BUDGET.titleMax) f.warn("metadata", `${path} title is ${a.title.length} characters: "${a.title}"`, loc);
  if (a.titleCount > 1) f.fail("metadata", `${path} has ${a.titleCount} <title> elements`, loc);
  if (a.title && (a.title.match(/DoOrDie/g) ?? []).length > 1) f.warn("metadata", `${path} title names DoOrDie twice: "${a.title}"`, loc);
  if (!a.description) f.fail("metadata", `${path} has no meta description`, loc);
  else if (a.description.length < BUDGET.descriptionMin || a.description.length > BUDGET.descriptionMax) {
    f.warn("metadata", `${path} description is ${a.description.length} characters`, loc);
  }
  if (a.lang !== "en-IN") f.warn("metadata", `${path} <html lang> is ${a.lang}; the site is written in Indian English (en-IN)`, loc);
  f.ranCheck("metadata");

  // Social cards
  if (!a.og.title || !a.og.description) f.fail("social", `${path} lacks og:title or og:description`, loc);
  if (!expectedCanonical.includes(a.og.url ?? "")) f.fail("social", `${path} og:url is ${a.og.url}, expected the canonical`, loc);
  if (!a.og.image?.startsWith(`${SITE}/`)) f.fail("social", `${path} og:image is missing or off-site (${a.og.image})`, loc);
  if (!a.og.imageWidth || !a.og.imageHeight || !a.og.imageAlt) f.warn("social", `${path} og:image lacks width, height or alt`, loc);
  if (a.twitter.card !== "summary_large_image") f.fail("social", `${path} twitter:card is ${a.twitter.card}`, loc);
  if (a.og.siteName !== "DoOrDie") f.warn("social", `${path} og:site_name is ${a.og.siteName}`, loc);
  f.ranCheck("social");
  page.ogImage = a.og.image;

  // Headings and content
  if (a.h1.length !== 1) f.fail("headings", `${path} has ${a.h1.length} H1 elements`, loc);
  if (!a.hasMain) f.fail("headings", `${path} has no <main> landmark`, loc);
  for (const h of a.headings) if (!h.text) f.fail("headings", `${path} has an empty <h${h.level}>`, loc);
  for (let i = 1; i < a.headings.length; i++) {
    if (a.headings[i].level > a.headings[i - 1].level + 1) {
      f.warn("headings", `${path} jumps from h${a.headings[i - 1].level} to h${a.headings[i].level} at "${a.headings[i].text.slice(0, 50)}"`, loc);
    }
  }
  if (["home", "feature", "resource", "post", "overview"].includes(kind) && a.mainWords < BUDGET.thinWords) {
    f.warn("content", `${path} has ${a.mainWords} words in <main>`, loc);
  }
  if (/\b(page not found|doesn't exist|404)\b/i.test(`${a.title} ${a.h1[0]?.text ?? ""}`)) f.fail("content", `${path} looks like an error page but answered 200 (soft 404)`, loc);
  f.ranCheck("headings");
  f.ranCheck("content");

  // Links
  for (const link of a.anchors) {
    const t = internalTarget(link.href, loc, SITE);
    if (!link.text) f.fail("links", `${path} has a link with no accessible text (${link.href})`, loc);
    else if (["click here", "here", "read more", "learn more", "more", "link"].includes(link.text.toLowerCase())) {
      f.warn("links", `${path} has a link with generic text "${link.text}" (${link.href})`, loc);
    }
    if (!t) continue;
    for (const p of linkSpellingProblems(link.href, loc, SITE)) f.warn("links", `${path} links to ${link.href}, which ${p}; link the canonical address`, loc);
    if (t.path !== "/" && t.path.endsWith("/")) f.warn("links", `${path} links to ${t.path} with a trailing slash (redirects)`, loc);
    if (/\bnofollow\b/i.test(link.rel)) f.warn("links", `${path} marks an internal link nofollow (${link.href})`, loc);
  }
  f.ranCheck("links");

  // Images
  for (const img of a.images) {
    if (img.alt === null || img.alt === undefined) f.fail("images", `${path} has an image without alt (${img.src.slice(0, 80)})`, loc);
    else if (!img.alt.trim() && !img.decorativeContext) f.warn("images", `${path} has an image with empty alt outside an aria-hidden container (${img.src.slice(0, 80)})`, loc);
  }
  f.ranCheck("images");
  page.images = a.images.map((i) => i.src).filter(Boolean);

  // Structured data
  const nodes = jsonLdNodes(a.jsonLd, f, loc);
  checkStructuredData({ nodes, page: a, expected: { url: loc, kind: kind === "entry" ? "inner" : kind }, site: SITE, findings: f });
  page.schema = [...new Set(nodes.flatMap((n) => (Array.isArray(n["@type"]) ? n["@type"] : [n["@type"]])))];

  // Performance budgets
  const js = await pageJavaScript(a.scriptSrcs, toTarget(loc));
  Object.assign(page, { jsGzipKb: js.gzipKb, jsRawKb: js.rawKb });
  if (js.appCode) f.fail("performance", `${path} loads the app's account or store code`, loc);
  for (const origin of new Set(js.thirdParty)) f.fail("performance", `${path} loads a third-party script from ${origin} before consent`, loc);
  if (js.gzipKb > BUDGET.jsGzipKbFail) f.fail("performance", `${path} loads ${js.gzipKb} KB of JavaScript (gzip); the budget is ${BUDGET.jsGzipKbFail} KB`, loc);
  else if (js.gzipKb > BUDGET.jsGzipKbWarn) f.warn("performance", `${path} loads ${js.gzipKb} KB of JavaScript (gzip); aim for under ${BUDGET.jsGzipKbWarn} KB`, loc);
  const fonts = a.preloads.filter((p) => p.as === "font").length;
  const images = a.preloads.filter((p) => p.as === "image").length;
  page.fontPreloads = fonts;
  page.imagePreloads = images;
  if (fonts > BUDGET.fontPreloadsFail) f.fail("performance", `${path} preloads ${fonts} font files`, loc);
  else if (fonts > BUDGET.fontPreloadsWarn) f.warn("performance", `${path} preloads ${fonts} font files`, loc);
  if (images > BUDGET.imagePreloadsWarn) f.warn("performance", `${path} preloads ${images} images; only the largest one above the fold should be`, loc);
  if (page.htmlKb > BUDGET.htmlKbWarn) f.warn("performance", `${path} HTML is ${page.htmlKb} KB`, loc);
  f.ranCheck("performance");

  // Privacy: nothing secret in public HTML.
  for (const pattern of [/service_role/i, /VAPID_PRIVATE_KEY/, /CRON_SECRET/, /-----BEGIN [A-Z ]*PRIVATE KEY-----/, /sb_secret_/]) {
    if (pattern.test(res.body)) f.fail("privacy", `${path} HTML contains ${pattern}`, loc);
  }
  if (MODE === "local" && localEnv?.SUPABASE_SERVICE_ROLE_KEY && res.body.includes(localEnv.SUPABASE_SERVICE_ROLE_KEY)) {
    f.fail("privacy", `${path} HTML contains the service-role key`, loc);
  }
  f.ranCheck("privacy");
  return page;
}

async function checkLinksAndGraph(pages) {
  // Every internal link target, once: does it resolve, does it redirect?
  const status = new Map();
  const edges = new Map();
  const contentEdges = new Map();
  for (const p of pages) {
    const out = new Set();
    const inContent = new Set();
    for (const link of p.anchors ?? []) {
      const t = internalTarget(link.href, p.url, SITE);
      if (!t) continue;
      out.add(t.path);
      if (link.inContent && t.path !== p.path && !PRIVATE.some((x) => t.path === x || t.path.startsWith(`${x}/`))) inContent.add(t.path);
      if (!status.has(t.path)) {
        const r = await get(toTarget(`${SITE}${t.path}`));
        status.set(t.path, { status: r.status, location: r.headers.get("location") });
      }
      const s = status.get(t.path);
      if (s.status >= 400 || s.status === 0) f.fail("links", `broken link on ${p.path}: ${t.path} (${s.status})`, p.url);
      else if (s.status >= 300 && !PRIVATE.some((x) => t.path === x || t.path.startsWith(`${x}/`))) {
        f.warn("links", `${p.path} links to ${t.path}, which redirects to ${s.location}`, p.url);
      }
    }
    edges.set(p.path, out);
    contentEdges.set(p.path, inContent);
  }
  f.ranCheck("links");
  const { depth, incoming } = linkGraph(edges, "/");
  const fromContent = linkGraph(contentEdges, "/").incoming;
  for (const p of pages) {
    p.incoming = incoming.get(p.path) ?? 0;
    p.outgoing = edges.get(p.path)?.size ?? 0;
    p.incomingFromContent = fromContent.get(p.path) ?? 0;
    p.outgoingFromContent = contentEdges.get(p.path)?.size ?? 0;
    p.depth = depth.get(p.path) ?? null;
    if (["feature", "resource", "post"].includes(p.kind) && !p.incomingFromContent) {
      f.warn("link-graph", `${p.path} is linked only from navigation (header, footer, breadcrumbs), never from another page's content`, p.url);
    }
    if (p.path !== "/" && !p.incoming) f.fail("link-graph", `orphan page: nothing in the site's HTML links to ${p.path}`, p.url);
    else if (p.depth === null) f.fail("link-graph", `${p.path} can't be reached by following links from the home page`, p.url);
    else if (p.depth > BUDGET.clickDepthWarn) f.warn("link-graph", `${p.path} is ${p.depth} clicks from the home page`, p.url);
  }
  f.ranCheck("link-graph");
  return { status, edges, contentEdges };
}

function checkDuplicates(pages) {
  for (const key of ["title", "description"]) {
    const seen = new Map();
    for (const p of pages) {
      if (!p[key]) continue;
      if (seen.has(p[key])) f.fail("metadata", `duplicate ${key}: ${p.path} and ${seen.get(p[key])}`, p.url);
      seen.set(p[key], p.path);
    }
  }
  f.ranCheck("metadata");
}

async function checkCompleteness(entries, kinds) {
  // Every registered page and guide is in the sitemap; nothing unknown is.
  const listed = new Set(entries.map((e) => new URL(e.loc).pathname));
  const strict = MODE === "local";
  for (const [path] of kinds) {
    if (listed.has(path)) continue;
    // The changelog index is left out, on purpose, while it has no entries, and must say noindex while it is.
    if (path === "/changelog") {
      const r = await get(toTarget(`${SITE}${path}`));
      const robots = r.status === 200 ? analyseHtml(r.body).robots : null;
      if (r.status === 200 && !isNoindex(robots) && !isNoindex(xRobots(r))) {
        f.fail("completeness", "/changelog is left out of the sitemap but is indexable; while it has no entries it must say noindex");
      } else {
        f.info("completeness", `/changelog is not in the sitemap and says ${robots ?? r.status} (expected while it has no published entries)`);
      }
      continue;
    }
    // What's new (Project DISCOVER) is listed only while a release is published for the public. Until
    // then it is a 404 (Discover off, as in production until it is set to live) or a noindex page.
    if (path === "/whats-new") {
      const r = await get(toTarget(`${SITE}${path}`));
      const robots = r.status === 200 ? analyseHtml(r.body).robots : null;
      if (r.status === 200 && !isNoindex(robots) && !isNoindex(xRobots(r))) {
        f.fail("completeness", "/whats-new is left out of the sitemap but is indexable; with nothing published it must say noindex");
      } else {
        f.info("completeness", `/whats-new is not in the sitemap and answers ${robots ?? r.status} (expected while no release is published)`);
      }
      continue;
    }
    (strict ? f.fail.bind(f) : f.warn.bind(f))("completeness", `${path} is a public page but is not in the sitemap${strict ? "" : " (not deployed yet?)"}`);
  }
  for (const path of listed) {
    if (!kinds.has(path) && !/^\/(changelog|reviews|whats-new)\/[a-z0-9-]+$/.test(path)) f.warn("completeness", `${path} is in the sitemap but not in the page registry`);
  }
  f.ranCheck("completeness");
}

async function checkPrivateRoutes(entries) {
  const listed = new Set(entries.map((e) => new URL(e.loc).pathname));
  for (const path of PRIVATE) {
    const r = await get(toTarget(`${SITE}${path}`));
    if (listed.has(path)) f.fail("private", `${path} is in the sitemap`);
    if (r.status === 200) {
      const a = analyseHtml(r.body);
      if (!isNoindex(a.robots) && !isNoindex(xRobots(r))) f.fail("private", `${path} answers 200 without noindex`);
    } else if (r.status >= 500 || r.status === 0) f.warn("private", `${path} returned ${r.status}`);
  }
  f.ranCheck("private");
}

async function checkErrors() {
  const missing = await get(toTarget(`${SITE}/this-page-does-not-exist-${Date.now().toString(36)}`), { cacheable: false });
  if (missing.status !== 404) f.fail("errors", `an unknown URL returned ${missing.status}, expected 404`);
  else if (!isNoindex(analyseHtml(missing.body).robots)) f.fail("errors", "the 404 page is not noindex");
  for (const path of ["/blog/no-such-guide", "/changelog/no-such-entry", "/reviews/no-such-review"]) {
    const r = await get(toTarget(`${SITE}${path}`));
    if (r.status !== 404) f.fail("errors", `${path} returned ${r.status}, expected 404`);
  }
  const api = await get(toTarget(`${SITE}/api/reviews`));
  if (!isNoindex(xRobots(api))) f.fail("errors", "API responses lack X-Robots-Tag: noindex");
  const admin = await get(toTarget(`${SITE}/api/admin/me`));
  if (admin.status !== 401) f.fail("errors", `/api/admin/me without a session returned ${admin.status}, expected 401`);
  f.ranCheck("errors");
}

async function checkCrawlerParity() {
  // The same page for a crawler and a visitor (no cloaking), as far as this vantage point can tell.
  const home = `${SITE}/`;
  const visitor = await get(toTarget(home));
  const bot = await get(toTarget(home), { ua: GOOGLEBOT_UA });
  if (visitor.status !== bot.status) return f.fail("parity", `the home page answers ${visitor.status} to a browser and ${bot.status} to a Googlebot user agent`);
  const a = analyseHtml(visitor.body);
  const b = analyseHtml(bot.body);
  for (const key of ["title", "canonical", "robots", "description"]) {
    if (a[key] !== b[key]) f.fail("parity", `the home page's ${key} differs for a Googlebot user agent`);
  }
  if (a.h1[0]?.text !== b.h1[0]?.text) f.fail("parity", "the home page's H1 differs for a Googlebot user agent");
  if (Math.abs(a.mainWords - b.mainWords) > Math.max(20, a.mainWords * 0.05)) f.warn("parity", `the home page has ${a.mainWords} words for a browser and ${b.mainWords} for a Googlebot user agent`);
  f.ranCheck("parity");
}

async function checkAssets(pages) {
  // Social images and first-party images resolve.
  const og = new Set(pages.map((p) => p.ogImage).filter(Boolean));
  for (const url of og) {
    const r = await get(toTarget(url), { method: "HEAD" });
    if (r.status !== 200 || !/^image\//.test(r.headers.get("content-type") ?? "")) f.fail("assets", `social image ${url} returned ${r.status} ${r.headers.get("content-type") ?? ""}`);
  }
  const imgs = new Set();
  for (const p of pages) for (const src of p.images ?? []) if (src.startsWith("/")) imgs.add(src);
  for (const src of imgs) {
    // A ranged GET: the image optimiser may not answer HEAD, and the body isn't needed.
    const r = await get(`${TARGET}${src}`, { range: "bytes=0-1023" });
    if (r.status !== 200 && r.status !== 206) f.fail("assets", `image ${src} returned ${r.status}`);
  }
  f.ranCheck("assets");
}

async function checkPreview() {
  // Mode B: a preview must never be indexable or compete with the real domain.
  const home = await get(`${TARGET}/`);
  const protectedBySso = (home.status === 401 || (home.status >= 300 && home.status < 400 && /vercel\.com\/sso-api|_vercel_sso/.test(home.headers.get("location") ?? "")));
  if (protectedBySso) {
    f.info("preview", `${TARGET} is behind Vercel Authentication (${home.status}); crawlers can't reach it`);
    if (!isNoindex(xRobots(home))) f.warn("preview", "the protection response has no X-Robots-Tag: noindex");
    f.ranCheck("preview");
    return;
  }
  if (home.status !== 200) return f.fail("preview", `${TARGET}/ returned ${home.status}`);
  const a = analyseHtml(home.body);
  if (!isNoindex(a.robots)) f.fail("preview", `the preview home page is not noindex (robots: ${a.robots})`);
  if (!isNoindex(xRobots(home))) f.fail("preview", "the preview does not send X-Robots-Tag: noindex");
  if (a.canonical && !a.canonical.startsWith(SITE)) f.fail("preview", `the preview's canonical points at ${a.canonical}, not the production domain ${SITE}`);
  const robots = await get(`${TARGET}/robots.txt`);
  if (robots.status === 200 && robotsAllows(parseRobots(robots.body), "/")) f.fail("preview", "the preview's robots.txt allows crawling");
  for (const path of ["/features", "/upsc-syllabus-tracker", "/blog"]) {
    const r = await get(`${TARGET}${path}`);
    if (r.status === 200 && !isNoindex(analyseHtml(r.body).robots)) f.fail("preview", `${path} on the preview is not noindex`);
  }
  f.ranCheck("preview");
}

/* ── Reports ──────────────────────────────────────────────────── */

function markdownReport(pages, started) {
  const fails = f.items.filter((x) => x.level === "fail");
  const warns = f.items.filter((x) => x.level === "warn");
  const infos = f.items.filter((x) => x.level === "info");
  const lines = [
    `# SEO audit (${MODE}) — ${new Date().toISOString().slice(0, 10)}`,
    "",
    `Target \`${TARGET}\`, canonical origin \`${SITE}\`. ${pages.length} sitemap URLs audited in ${Math.round((Date.now() - started) / 1000)} s.`,
    "",
    `**${fails.length} failures, ${warns.length} warnings.** Checks run: ${[...f.ran.keys()].sort().join(", ")}.`,
    "",
  ];
  if (pages.length) {
    lines.push("| Page | Status | Title | Description | H1 | Words in main | JSON-LD | JS (gzip) | Links in (content) | Depth |");
    lines.push("| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |");
    for (const p of pages) {
      lines.push(
        `| \`${p.path}\` | ${p.status} | ${p.title?.length ?? "-"} | ${p.description?.length ?? "-"} | ${p.h1?.length ?? "-"} | ${p.words ?? "-"} | ${(p.schema ?? []).join(", ")} | ${p.jsGzipKb ?? "-"} KB | ${p.incoming ?? "-"} (${p.incomingFromContent ?? "-"}) | ${p.depth ?? "-"} |`,
      );
    }
    lines.push("");
  }
  lines.push(fails.length ? `## Failures (${fails.length})` : "## Failures: none", "");
  for (const x of fails) lines.push(`- **${x.check}**: ${x.message}`);
  lines.push("", warns.length ? `## Warnings (${warns.length})` : "## Warnings: none", "");
  for (const x of warns) lines.push(`- **${x.check}**: ${x.message}`);
  if (infos.length) {
    lines.push("", "## Notes", "");
    for (const x of infos) lines.push(`- **${x.check}**: ${x.message}`);
  }
  return lines.join("\n") + "\n";
}

function linksReport(pages, contentEdges) {
  const lines = [
    `# Internal linking report (${MODE}) — ${new Date().toISOString().slice(0, 10)}`,
    "",
    "Counted from the server-rendered HTML of every sitemap page, which is what a crawler reads before running any JavaScript. " +
      "\"All\" includes the header and footer, which link most pages from everywhere. \"From content\" counts only links inside " +
      "<main> (not the breadcrumb trail): the in-text and related links that tell a reader and a search engine how pages relate. " +
      "Depth is the fewest clicks from the home page.",
    "",
    "| Page | Pages linking here (all) | Pages linking here from content | Pages it links to from content | Click depth |",
    "| --- | --- | --- | --- | --- |",
  ];
  for (const p of [...pages].sort((a, b) => (a.depth ?? 99) - (b.depth ?? 99) || a.path.localeCompare(b.path))) {
    lines.push(`| \`${p.path}\` | ${p.incoming ?? 0} | ${p.incomingFromContent ?? 0} | ${p.outgoingFromContent ?? 0} | ${p.depth ?? "unreachable"} |`);
  }
  lines.push("", "## Content links, page by page", "");
  for (const p of pages) {
    const to = [...(contentEdges.get(p.path) ?? [])].filter((x) => !PRIVATE.some((q) => x === q || x.startsWith(`${q}/`))).sort();
    lines.push(`- \`${p.path}\` → ${to.length ? to.map((x) => `\`${x}\``).join(", ") : "none"}`);
  }
  return lines.join("\n") + "\n";
}

function write(file, text) {
  if (!file) return;
  const out = join(process.cwd(), file);
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, text);
  console.log(`Wrote ${file}`);
}

/* ── Run ──────────────────────────────────────────────────────── */

async function main() {
  const started = Date.now();
  console.log(`SEO audit, ${MODE} mode: ${TARGET} (canonical ${SITE})`);
  if (MODE === "local") await startLocal();
  if (MODE === "preview") {
    await checkPreview();
    if (!BYPASS) {
      const report = markdownReport([], started);
      console.log(report);
      write(opt("--out"), report);
      write(opt("--json"), JSON.stringify({ mode: MODE, target: TARGET, site: SITE, findings: f.items }, null, 2));
      return f.count("fail");
    }
  }
  if (MODE === "production") await checkHosts();
  if (MODE === "local") await checkLocalHosts();

  const pages = [];
  if (MODE !== "preview") {
    await checkRobots();
    const entries = await readSitemap();
    const kinds = expectedKinds();
    for (const e of entries) {
      const path = new URL(e.loc).pathname;
      await auditPage(e.loc, kinds.get(path) ?? "entry", pages);
    }
    checkDuplicates(pages);
    const { contentEdges } = await checkLinksAndGraph(pages);
    await checkCompleteness(entries, kinds);
    await checkPrivateRoutes(entries);
    await checkErrors();
    await checkCrawlerParity();
    await checkAssets(pages);
    write(opt("--links"), linksReport(pages, contentEdges));
  }

  const report = markdownReport(pages, started);
  console.log(report);
  write(opt("--out"), report);
  write(
    opt("--json"),
    JSON.stringify(
      {
        mode: MODE,
        target: TARGET,
        site: SITE,
        generatedAt: new Date().toISOString(),
        summary: { failures: f.count("fail"), warnings: f.count("warn"), pages: pages.length, checks: Object.fromEntries(f.ran) },
        findings: f.items,
        pages: pages.map(({ anchors, ...p }) => ({ ...p, links: anchors?.length ?? 0 })),
      },
      null,
      2,
    ),
  );
  return f.count("fail");
}

main()
  .then((failures) => {
    children.forEach((c) => c.kill("SIGTERM"));
    process.exit(failures ? 1 : 0);
  })
  .catch((e) => {
    console.error(e);
    children.forEach((c) => c.kill("SIGTERM"));
    process.exit(1);
  });
