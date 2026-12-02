#!/usr/bin/env node
/**
 * The Creator page (/creator) in a real browser, against a production build
 * with the real canonical origin and the mock Supabase:
 *
 *   - 200, public, indexable, self-canonical, in the sitemap, one H1;
 *   - ProfilePage and Person JSON-LD that match what the page shows;
 *   - the verified profile links, the footer and About links, the home page's introduction;
 *   - the social card and every image resolve;
 *   - no horizontal overflow at 320–1920px; Dark and Reduce transparency;
 *   - reduced motion and no JavaScript show everything at once;
 *   - nothing private in the HTML.
 *
 *     npx playwright install chromium         # once
 *     npm run test:e2e:creator                 # builds, then runs
 *     npm run test:e2e:creator -- --no-build   # reuse the last build
 *     npm run test:e2e:creator -- --shots      # also saves docs/creator-page/evidence
 *
 * The build points at the mock, so run `npm run build` again before using
 * the app for real.
 */
import { spawn, execFileSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const APP = "http://127.0.0.1:3130";
const SITE = "https://itsdoordie.site";
const SHOTS = process.argv.includes("--shots") ? join(root, "docs", "creator-page", "evidence") : null;
const WIDTHS = [320, 375, 390, 430, 768, 1024, 1280, 1440, 1920];

const mockEnv = Object.fromEntries(
  execFileSync("node", ["scripts/mock-supabase.mjs", "--print-env"], { cwd: root, encoding: "utf8" })
    .trim()
    .split("\n")
    .map((line) => line.split(/=(.*)/s).slice(0, 2)),
);
const env = { ...process.env, ...mockEnv, NEXT_PUBLIC_SITE_URL: SITE, VERCEL_ENV: "production", NEXT_TELEMETRY_DISABLED: "1" };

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
const stopAll = () => children.forEach((c) => c.kill("SIGTERM"));

let passed = 0;
async function scenario(name, fn) {
  process.stdout.write(`• ${name} … `);
  await fn();
  passed++;
  console.log("✓");
}
function check(cond, message) {
  if (!cond) throw new Error(message);
}

const get = (path, init) => fetch(`${APP}${path}`, { redirect: "manual", ...init });
const jsonLd = (html) =>
  [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].flatMap((m) => {
    const d = JSON.parse(m[1]);
    return Array.isArray(d["@graph"]) ? d["@graph"] : [d];
  });

/** Scrolls the page through so every scroll reveal plays, then waits for it to settle. */
async function playThrough(page, settle = 3200) {
  const height = await page.evaluate(() => document.documentElement.scrollHeight);
  for (let y = 0; y < height; y += 400) {
    await page.evaluate((top) => window.scrollTo(0, top), y);
    await page.waitForTimeout(120);
  }
  await page.waitForTimeout(settle);
}

/** Answers the analytics banner ("No thanks"), so it doesn't cover the evidence. */
async function dismissConsent(page) {
  const no = page.getByRole("button", { name: "No thanks" });
  if (await no.isVisible().catch(() => false)) await no.click();
}

async function shoot(page, name, opts = {}) {
  if (!SHOTS) return;
  await dismissConsent(page);
  await page.screenshot({ path: join(SHOTS, `${name}.png`), ...opts });
}

async function scenarios(browser) {
  let html = "";

  await scenario("answers 200 with full, indexable, self-canonical HTML", async () => {
    const res = await get("/creator");
    check(res.status === 200, `status ${res.status}`);
    check(!/noindex/i.test(res.headers.get("x-robots-tag") ?? ""), "X-Robots-Tag noindex on production");
    html = await res.text();
    check(html.includes(`<link rel="canonical" href="${SITE}/creator"/>`), "canonical");
    check(/<meta name="robots" content="index, follow"\/>/.test(html), "robots meta");
    check((html.match(/<h1[\s>]/g) ?? []).length === 1, "exactly one H1");
    check(/<h1[^>]*>Aman Jaiman<\/h1>/.test(html), "H1 is the name");
    check(html.includes("Software Engineer <span") || html.includes("Software Engineer &amp; Creator of DoOrDie"), "designation in the HTML");
    // The whole biography is server-rendered, before any script runs.
    for (const text of ["Building technology with", "An engineer. A builder. A problem solver.", "Lovely Professional University", "Ambition deserves better tools.", "Designed thoughtfully. Engineered deliberately.", "What DoOrDie is built with", "A message to everyone using DoOrDie", "Thank you for making it a part of your journey."]) {
      check(html.includes(text), `missing from the HTML: ${text}`);
    }
    check(html.includes('<meta property="og:type" content="profile"/>'), "og:type profile");
    check(html.includes(`<meta property="og:image" content="${SITE}/creator/og-creator.png"/>`), "og:image");
  });

  await scenario("is in the sitemap, and robots.txt allows it", async () => {
    const sitemap = await (await get("/sitemap.xml")).text();
    check(sitemap.includes(`<loc>${SITE}/creator</loc>`), "sitemap entry");
    const robots = await (await get("/robots.txt")).text();
    check(/Allow: \//.test(robots) && !/Disallow: \/creator/.test(robots), "robots.txt");
  });

  await scenario("ProfilePage and Person match the page; DoOrDie names its creator", async () => {
    const nodes = jsonLd(html);
    const profile = nodes.find((n) => n["@type"] === "ProfilePage");
    const person = nodes.find((n) => n["@type"] === "Person");
    check(profile && person, "ProfilePage and Person present");
    check(profile.mainEntity["@id"] === person["@id"] && person["@id"] === `${SITE}/creator#person`, "mainEntity → Person");
    check(JSON.stringify(person.sameAs) === JSON.stringify(["https://in.linkedin.com/in/aman-jaiman", "https://github.com/amanjaiman1"]), "sameAs");
    for (const url of person.sameAs) check(html.includes(`href="${url}"`), `the page links ${url}`);
    check(html.includes(person.alumniOf.name), "alumniOf is on the page");
    for (const area of person.knowsAbout) check(html.includes(area), `knowsAbout "${area}" is on the page`);
    const home = jsonLd(await (await get("/")).text()).find((n) => n["@type"] === "WebApplication");
    check(home?.creator?.["@id"] === person["@id"], "the home page's WebApplication names the creator");
  });

  await scenario("the footer, About and the home page link here; every image and the social card resolve", async () => {
    for (const path of ["/", "/about", "/features", "/creator"]) {
      const body = await (await get(path)).text();
      check(/<a [^>]*href="\/creator"[^>]*>Meet the Creator<\/a>/.test(body), `footer link on ${path}`);
    }
    const about = await (await get("/about")).text();
    check(/href="\/creator"[^>]*>Meet <!-- -->Aman Jaiman|href="\/creator"[^>]*>Meet Aman Jaiman/.test(about), "About's Meet Aman Jaiman link");
    const home = await (await get("/")).text();
    check(/id="home-creator-name"[^>]*>Aman Jaiman<\/h2>/.test(home) && /<a [^>]*href="\/creator"[^>]*>Meet the creator/.test(home), "the home page's creator introduction");
    const og = await get("/creator/og-creator.png");
    check(og.status === 200 && og.headers.get("content-type") === "image/png", `og image ${og.status}`);
    for (const src of new Set([...html.matchAll(/src="(\/[^"]+)"/g)].map((m) => m[1].replace(/&amp;/g, "&")))) {
      const r = await get(src);
      check(r.status === 200, `${src} → ${r.status}`);
    }
  });

  await scenario("nothing private in the HTML", async () => {
    const visible = html.replace(/<script[\s\S]*?<\/script>/g, " ");
    for (const [pattern, what] of [
      [/[\w.+-]+@(gmail|yahoo|outlook|hotmail|icloud|proton)\.[a-z]+/i, "a personal email address"],
      [/\+91[\s-]?\d/, "a phone number"],
      [/\bC?GPA\b/, "marks"],
      [/\b(SSB|AFCAT)\b/, "defence examinations"],
      [/\bmy (UPSC|civil services|CSE) (preparation|attempt|journey)\b/i, "his own exam preparation"],
    ]) {
      check(!pattern.test(visible) && !pattern.test(html), `HTML contains ${what}`);
    }
  });

  await scenario(`no horizontal overflow at ${WIDTHS.join(", ")}px; hero identity in the first viewport`, async () => {
    const ctx = await browser.newContext({ reducedMotion: "reduce" });
    const page = await ctx.newPage();
    for (const width of WIDTHS) {
      const height = width < 700 ? (width === 320 ? 640 : 844) : width < 1100 ? 1000 : 900;
      await page.setViewportSize({ width, height });
      await page.goto(`${APP}/creator`, { waitUntil: "networkidle" });
      const m = await page.evaluate(() => {
        const h1 = document.querySelector("h1").getBoundingClientRect();
        const img = document.querySelector('img[alt^="Aman Jaiman"]').getBoundingClientRect();
        return { overflow: document.documentElement.scrollWidth - window.innerWidth, h1Top: h1.top, h1Lines: Math.round(h1.height / parseFloat(getComputedStyle(document.querySelector("h1")).lineHeight)), imgTop: img.top };
      });
      check(m.overflow <= 0, `${width}px scrolls sideways by ${m.overflow}px`);
      check(m.h1Top < height && m.imgTop < height, `${width}px: name or portrait below the first viewport`);
      check(m.h1Lines === 1, `${width}px: the name wraps onto ${m.h1Lines} lines`);
      await shoot(page, `hero-${width}`);
    }
    await ctx.close();
  });

  await scenario("every section, after the reveal has played (1440 and 390)", async () => {
    for (const [name, viewport] of [
      ["desktop", { width: 1440, height: 900 }],
      ["mobile", { width: 390, height: 844 }],
    ]) {
      const ctx = await browser.newContext({ viewport });
      const page = await ctx.newPage();
      await page.goto(`${APP}/creator`, { waitUntil: "networkidle" });
      check((await page.locator("#creator[data-reveal-ready]").count()) === 1, "the reveal switched on");
      await playThrough(page);
      const hidden = await page.evaluate(() => [...document.querySelectorAll("[data-reveal]")].filter((el) => getComputedStyle(el).opacity !== "1").length);
      check(hidden === 0, `${name}: ${hidden} parts still hidden after scrolling through`);
      if (SHOTS) {
        const sections = [
          ["engineer", "#engineer-title"],
          ["education", "#education-title"],
          ["story", "#story-title"],
          ["journey", "figure ol"],
          ["engineering", "#engineering-title"],
          ["bento", "article[aria-labelledby='eng-stack']"],
          ["technology", "#stack-title"],
          ["product", "#product-title"],
          ["philosophy", "#philosophy-title"],
          ["letter", "#letter-title"],
          ["connect", "#connect-title"],
        ];
        for (const [section, selector] of sections) {
          const box = await page.locator(selector).first().evaluate((el) => {
            const s = el.closest("section") ?? el;
            const r = s.getBoundingClientRect();
            return { y: r.top + window.scrollY, h: r.height };
          });
          await page.evaluate((y) => window.scrollTo(0, y), box.y);
          await page.waitForTimeout(150);
          await shoot(page, `${section}-${name}`, { clip: { x: 0, y: box.y, width: viewport.width, height: Math.min(box.h, 2400) }, fullPage: true });
        }
        const footer = await page.locator("footer nav[aria-label='DoOrDie']").evaluate((el) => {
          const r = el.closest("footer").getBoundingClientRect();
          return { y: r.top + window.scrollY, h: r.height };
        });
        await shoot(page, `footer-${name}`, { clip: { x: 0, y: footer.y, width: viewport.width, height: footer.h }, fullPage: true });
        await shoot(page, `full-${name}`, { fullPage: true });
      }
      await ctx.close();
    }
  });

  await scenario("the profile buttons: verified destinations, keyboard focus, hover", async () => {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const page = await ctx.newPage();
    await page.goto(`${APP}/creator`, { waitUntil: "networkidle" });
    const buttons = page.locator('ul[aria-label="Profiles"]').first().locator("a");
    check((await buttons.count()) === 3, "three profile buttons");
    const hrefs = await buttons.evaluateAll((as) => as.map((a) => [a.textContent.trim(), a.getAttribute("href"), a.getAttribute("rel")]));
    check(JSON.stringify(hrefs) === JSON.stringify([["Connect on LinkedIn", "https://in.linkedin.com/in/aman-jaiman", "me"], ["Explore GitHub", "https://github.com/amanjaiman1", "me"], ["Explore DoOrDie", "/", null]]), JSON.stringify(hrefs));
    await buttons.nth(0).focus();
    const outline = await buttons.nth(0).evaluate((a) => getComputedStyle(a).outlineStyle);
    check(outline === "solid", `focus outline ${outline}`);
    await buttons.nth(1).hover();
    await page.waitForTimeout(400);
    await shoot(page, "profile-buttons", { clip: await buttons.nth(0).evaluate((a) => { const r = a.closest("ul").getBoundingClientRect(); return { x: r.left - 24, y: r.top - 24, width: r.width + 48, height: r.height + 48 }; }) });
    await ctx.close();
  });

  await scenario("reduced motion and no JavaScript: everything visible at once, nothing animated", async () => {
    for (const [name, opts] of [
      ["reduced-motion", { reducedMotion: "reduce" }],
      ["no-javascript", { javaScriptEnabled: false }],
    ]) {
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, ...opts });
      const page = await ctx.newPage();
      await page.goto(`${APP}/creator`, { waitUntil: "load" });
      await page.waitForTimeout(150);
      const state = await page.evaluate(() => ({
        ready: document.getElementById("creator").hasAttribute("data-reveal-ready"),
        hidden: [...document.querySelectorAll("[data-reveal]")].filter((el) => getComputedStyle(el).opacity !== "1").length,
        h1: getComputedStyle(document.querySelector("h1")).opacity,
      }));
      check(!state.ready && state.hidden === 0, `${name}: reveal ${state.ready}, ${state.hidden} hidden`);
      if (name === "reduced-motion") {
        check(state.h1 === "1", `${name}: the name is at opacity ${state.h1}`);
        const still = await page.evaluate(() =>
          [...document.querySelectorAll("#creator *")].filter((el) => getComputedStyle(el).animationName !== "none" && !getComputedStyle(el).animationTimeline?.includes("view")).length,
        );
        check(still === 0, `${name}: ${still} elements still animate`);
      }
      await page.evaluate(() => window.scrollTo(0, document.querySelector("#story-title").getBoundingClientRect().top + window.scrollY - 40));
      await shoot(page, name);
      await ctx.close();
    }
  });

  await scenario("Dark and Reduce transparency keep the page legible", async () => {
    // As a visitor signed in on this browser sees it: the pre-paint theme
    // script (app/layout.tsx) reads the account's saved appearance.
    for (const [name, saved] of [
      ["theme-dark", { theme: "dark" }],
      ["reduce-transparency", { theme: "lavender", transparency: "reduced" }],
    ]) {
      const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" });
      await ctx.addInitScript((s) => {
        localStorage.setItem("upsc-chronicle-auth", JSON.stringify({ user: { id: "e2e-creator" } }));
        for (const [k, v] of Object.entries(s)) localStorage.setItem(`upsc-chronicle-${k}:e2e-creator`, v);
      }, saved);
      const page = await ctx.newPage();
      await page.goto(`${APP}/creator`, { waitUntil: "networkidle" });
      const colours = await page.evaluate(() => ({
        bg: getComputedStyle(document.getElementById("creator")).backgroundColor,
        h1: getComputedStyle(document.querySelector("h1")).color,
        tag: getComputedStyle(document.querySelector("[class*='portraitTag']")).backdropFilter,
      }));
      if (name === "theme-dark") check(colours.bg === "rgb(0, 0, 0)" && colours.h1 === "rgb(237, 237, 237)", JSON.stringify(colours));
      else check(colours.bg === "rgb(255, 255, 255)" && colours.tag === "none", JSON.stringify(colours));
      await shoot(page, name);
      await page.evaluate(() => window.scrollTo(0, document.querySelector("#engineering-title").getBoundingClientRect().top + window.scrollY - 40));
      await shoot(page, `${name}-engineering`);
      await ctx.close();
    }
  });
}

async function main() {
  if (SHOTS) mkdirSync(SHOTS, { recursive: true });
  console.log("Starting the mock Supabase…");
  await start("node", ["scripts/mock-supabase.mjs"], "Mock Supabase on");
  if (!process.argv.includes("--no-build")) {
    console.log("Building the app against it, as production on the real domain (a minute or two)…");
    execFileSync("npx", ["next", "build"], { cwd: root, env, stdio: "ignore" });
  }
  await start(process.execPath, ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", "3130"], "Ready");
  const browser = await chromium.launch();
  try {
    await scenarios(browser);
    console.log(`\nAll ${passed} scenarios passed.`);
  } catch (e) {
    console.log("✗");
    console.error(`\n${e.stack ?? e}`);
    process.exitCode = 1;
  } finally {
    await browser.close().catch(() => {});
    stopAll();
  }
}

main().catch((e) => {
  console.error(e);
  stopAll();
  process.exit(1);
});
