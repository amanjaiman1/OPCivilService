#!/usr/bin/env node
/**
 * The home page (/) in a real browser, against a production build with the
 * real canonical origin and the mock Supabase:
 *
 *   - 200, indexable, self-canonical, in the sitemap, one H1, the sections in order;
 *   - every link the page had before the redesign is still on it;
 *   - the creator within the first few screens; the film's frame at every width;
 *   - the film fetches and plays nothing by itself, and other clicks can't start it or
 *     turn its sound on; pressed, it plays with sound and captions; broken, it says so;
 *   - the screen tabs: ARIA tabs by keyboard, one screenshot fetched per screen wanted;
 *   - the demo, the sign-up links and the auth redirects of a full load of /;
 *   - no horizontal overflow at 320–1920px; reduced motion; no JavaScript;
 *   - no WCAG A/AA violations (axe) in all four themes;
 *   - cookie consent: nothing from Google before a choice, Reject all and Accept all
 *     alike, Cookie settings from the footer, withdrawal that clears Google's cookies.
 *
 *     npx playwright install chromium        # once
 *     npm run test:e2e:home                   # builds, then runs
 *     npm run test:e2e:home -- --no-build     # reuse the last build
 *
 * Playback needs a browser that plays H.264; Playwright's headless shell
 * doesn't, so point CHROME_PATH at a full Chrome or Chromium build to run that
 * scenario (it is skipped, and says so, otherwise). The build points at the
 * mock, so run `npm run build` again before using the app for real.
 */
import { spawn, execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const APP = "http://127.0.0.1:3140";
const SITE = "https://itsdoordie.site";
const SECTIONS = ["hero", "philosophy", "creator", "film", "ecosystem", "explorer", "demo", "reviews", "trust", "evolution", "resources", "faq", "closing"];
const WIDTHS = [320, 360, 375, 390, 430, 768, 1024, 1280, 1440, 1920];
const AXE = join(root, "node_modules", "axe-core", "axe.min.js");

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
  const note = await fn();
  passed++;
  console.log(note ? `✓ (${note})` : "✓");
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

/** A context as a first visit: the analytics question answered, so its banner doesn't cover anything. */
async function visitor(browser, opts = {}, saved = null) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, ...opts });
  await ctx.addInitScript((s) => {
    try {
      localStorage.setItem("doordie-analytics-consent", "denied");
      if (s) {
        // A signed-out visitor with a saved look: the pre-paint script reads it per account id.
        localStorage.setItem("upsc-chronicle-auth", JSON.stringify({ user: { id: "e2e-home" } }));
        localStorage.setItem("upsc-chronicle-signing-out", "e2e-home");
        for (const [k, v] of Object.entries(s)) localStorage.setItem(`upsc-chronicle-${k}:e2e-home`, v);
      }
    } catch {}
  }, saved);
  return ctx;
}

/** Scrolls the page through so every lazy picture and scroll reveal has its turn. */
async function playThrough(page, settle = 1500) {
  const height = await page.evaluate(() => document.documentElement.scrollHeight);
  for (let y = 0; y < height; y += 450) {
    await page.evaluate((top) => window.scrollTo(0, top), y);
    await page.waitForTimeout(90);
  }
  await page.waitForTimeout(settle);
}

const filmState = (page) =>
  page.evaluate(() => {
    const v = document.querySelector("[data-film-enhanced] video");
    return { src: v.getAttribute("src"), paused: v.paused, muted: v.muted, time: v.currentTime, phase: v.closest("[data-phase]").dataset.phase };
  });

async function scenarios(browser, playback) {
  let html = "";

  await scenario("answers 200 with indexable, self-canonical HTML: one H1, every section in order", async () => {
    const res = await get("/");
    check(res.status === 200, `status ${res.status}`);
    check(!/noindex/i.test(res.headers.get("x-robots-tag") ?? ""), "X-Robots-Tag noindex on production");
    html = await res.text();
    check(new RegExp(`<link rel="canonical" href="${SITE}/?"/>`).test(html), "canonical");
    check(/<meta name="robots" content="index, follow"\/>/.test(html), "robots meta");
    check((html.match(/<h1[\s>]/g) ?? []).length === 1, "exactly one H1");
    check(/<h1 id="hero-title"[\s\S]*?DoOrDie\.[\s\S]*?Your UPSC preparation, connected\.[\s\S]*?<\/h1>/.test(html), "the H1");
    const order = [...html.matchAll(/data-section="([a-z]+)"/g)].map((m) => m[1]);
    check(JSON.stringify(order) === JSON.stringify(SECTIONS), `sections: ${order.join(", ")}`);
    for (const text of ["Great ambitions deserve", "One preparation.", "Aman Jaiman", "One minute.", "Everything you need to stay consistent.", "A closer look at your preparation.", "Make every study day count."]) {
      check(html.includes(text), `missing from the HTML: ${text}`);
    }
  });

  await scenario("in the sitemap; structured data parses; the film's captions and poster resolve", async () => {
    const sitemap = await (await get("/sitemap.xml")).text();
    check(new RegExp(`<loc>${SITE}/?</loc>`).test(sitemap), "sitemap entry for /");
    const types = jsonLd(html).map((n) => n["@type"]);
    for (const t of ["WebApplication", "VideoObject", "Organization", "WebSite"]) check(types.includes(t), `${t} in ${types.join(", ")}`);
    const film = jsonLd(html).find((n) => n["@type"] === "VideoObject");
    for (const url of [film.caption.contentUrl, film.thumbnailUrl].flat()) {
      const r = await get(new URL(url).pathname);
      check(r.status === 200, `${url} → ${r.status}`);
    }
  });

  await scenario("every link the page had before the redesign is still on it", async () => {
    const before = JSON.parse(readFileSync(join(root, "docs", "first-impression", "data", "baseline-links.json"), "utf8"));
    const hrefs = new Set([...html.matchAll(/<a [^>]*href="([^"]+)"/g)].map((m) => m[1].replace(/&amp;/g, "&")));
    const missing = before.map((l) => l.href).filter((h) => !hrefs.has(h));
    check(missing.length === 0, `missing: ${missing.join(", ")}`);
    return `${before.length} links`;
  });

  await scenario("links to a part of a page land on an element with that id", async () => {
    const targets = new Set([...html.matchAll(/<a [^>]*href="(\/[^"#]*)?#([^"]+)"/g)].map((m) => `${m[1] ?? "/"}#${m[2]}`));
    const pages = new Map();
    for (const t of targets) {
      const [path, id] = t.split("#");
      if (!pages.has(path)) pages.set(path, path === "/" ? html : await (await get(path)).text());
      check(pages.get(path).includes(`id="${id}"`), `${t}: no element with that id`);
    }
    return `${targets.size} anchors`;
  });

  await scenario("the opening is in the first screen; the creator follows within three to four screens", async () => {
    for (const [width, height, most] of [
      [1440, 900, 3.2],
      [1280, 800, 3.5],
      [390, 844, 4.2],
    ]) {
      const ctx = await visitor(browser, { viewport: { width, height } });
      const page = await ctx.newPage();
      await page.goto(`${APP}/`, { waitUntil: "load" });
      await page.waitForTimeout(900);
      const m = await page.evaluate(() => {
        const box = (sel) => {
          const r = document.querySelector(sel).getBoundingClientRect();
          return { top: r.top + scrollY, bottom: r.bottom + scrollY };
        };
        return { h1: box("h1"), cta: box('[data-track="cta_hero"]'), creator: box("#meet-the-creator"), name: document.querySelector("#home-creator-name").textContent };
      });
      check(m.h1.bottom < height && m.cta.bottom < height, `${width}px: the H1 or Start for free is below the first screen`);
      check(m.creator.top / height <= most, `${width}px: the creator starts ${(m.creator.top / height).toFixed(2)} screens down`);
      check(m.name === "Aman Jaiman", "the creator's name");
      await ctx.close();
    }
    const intro = html.slice(html.indexOf('id="meet-the-creator"'));
    check(/href="\/creator"[^>]*>Meet the creator/.test(intro) && /href="https:\/\/in\.linkedin\.com\/in\/aman-jaiman"[^>]*>[\s\S]*?Connect on LinkedIn/.test(intro), "Meet the creator and Connect on LinkedIn");
  });

  await scenario("the film's frame: 760, 720, 680, 640 and 600px, the full width on phones, whatever the height", async () => {
    const ctx = await visitor(browser, { reducedMotion: "reduce" });
    const page = await ctx.newPage();
    for (const [w, h, want] of [
      [1920, 1080, 760],
      [1920, 640, 760],
      [1440, 900, 720],
      [1280, 800, 680],
      [1024, 768, 640],
      [768, 1024, 600],
      [390, 844, 350],
      [320, 640, 280],
    ]) {
      await page.setViewportSize({ width: w, height: h });
      await page.goto(`${APP}/`, { waitUntil: "load" });
      const r = await page.locator("[data-film-frame]").evaluate((el) => el.getBoundingClientRect().toJSON());
      check(Math.abs(r.width - want) <= 1, `${w}×${h}: frame ${r.width}px, want ${want}`);
      check(Math.abs(r.width / r.height - 16 / 9) < 0.01, `${w}×${h}: frame is not 16:9`);
    }
    await ctx.close();
  });

  await scenario("nothing of the film is fetched or played by itself, and other clicks can't start it", async () => {
    const ctx = await visitor(browser);
    const page = await ctx.newPage();
    const media = [];
    page.on("request", (r) => /\.(mp4|vtt)(\?|$)/.test(r.url()) && media.push(r.url()));
    await page.goto(`${APP}/`, { waitUntil: "load" });
    await playThrough(page);
    await page.locator("#film").scrollIntoViewIfNeeded();
    await page.waitForTimeout(2500);
    // Clicks and keys elsewhere: a heading, the page, a tab, the film's own section around the frame.
    await page.click("#film-title");
    await page.mouse.click(10, 300);
    await page.keyboard.press("Space");
    await page.click("#explore-tab-journal");
    await page.click('[data-track="hero_watch_film"]');
    await page.waitForTimeout(1200);
    const s = await filmState(page);
    check(!s.src && s.paused && s.phase === "idle", `film ${JSON.stringify(s)}`);
    check(media.length === 0, `fetched ${media.join(", ")}`);
    check(new URL(page.url()).hash === "#film", "Watch how it works goes to the film");
    await ctx.close();
  });

  await scenario("pressed, the film plays the 720p file with sound; captions switch on and are remembered; it pauses out of view and stays paused", async () => {
    if (!playback) return "skipped: this Chromium can't play H.264; set CHROME_PATH to a full build";
    const ctx = await visitor(browser);
    const page = await ctx.newPage();
    await page.goto(`${APP}/`, { waitUntil: "load" });
    await page.locator("#film").scrollIntoViewIfNeeded();
    await page.getByRole("button", { name: /Watch the film, 58 seconds, with sound/ }).click();
    await page.waitForFunction(() => document.querySelector("[data-film-enhanced]").dataset.phase === "playing", null, { timeout: 15000 });
    let s = await filmState(page);
    check(s.src === "/media/doordie-film-720.mp4" && !s.muted, `film ${JSON.stringify(s)}`);
    const captions = page.getByRole("button", { name: "Captions" });
    await captions.click();
    check((await captions.getAttribute("aria-pressed")) === "true", "Captions pressed");
    await page.waitForFunction(() => (document.querySelector("[data-film-enhanced] p[class*=filmCaption]")?.textContent ?? "").trim().length > 0, null, { timeout: 15000 });
    check((await page.evaluate(() => localStorage.getItem("doordie-film-captions"))) === "on", "the captions choice is remembered");
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(800);
    s = await filmState(page);
    check(s.paused && s.phase === "paused", `out of view: ${JSON.stringify(s)}`);
    await page.locator("#film").scrollIntoViewIfNeeded();
    await page.waitForTimeout(1200);
    check((await filmState(page)).paused, "it started again by itself");
    // The end: what to do next.
    await page.evaluate(() => {
      const v = document.querySelector("[data-film-enhanced] video");
      v.currentTime = v.duration - 0.4;
      return v.play();
    });
    await page.waitForFunction(() => document.querySelector("[data-film-enhanced]").dataset.phase === "ended", null, { timeout: 10000 });
    const end = await page.evaluate(() => [...document.querySelectorAll("[data-film-enhanced] a, [data-film-enhanced] button")].map((e) => `${e.textContent.trim()}${e.getAttribute("href") ? " → " + e.getAttribute("href") : ""}`));
    for (const want of ["Start for free → /signup", "Explore DoOrDie → #features", "Watch again"]) check(end.includes(want), `end actions: ${end.join(" | ")}`);
    await ctx.close();
  });

  await scenario("a film that can't load says so, with a link to the file", async () => {
    const ctx = await visitor(browser);
    const page = await ctx.newPage();
    await page.route(/\.mp4(\?|$)/, (r) => r.fulfill({ status: 404, body: "" }));
    await page.goto(`${APP}/`, { waitUntil: "load" });
    await page.locator("#film").scrollIntoViewIfNeeded();
    await page.getByRole("button", { name: /Watch the film/ }).click();
    const status = page.getByRole("status").filter({ hasText: "The film couldn't play here." });
    await status.waitFor({ timeout: 10000 });
    check((await status.locator("a").getAttribute("href")) === "/media/doordie-film-720.mp4", "the link to the file");
    await ctx.close();
  });

  await scenario("the screen tabs: arrow keys, Home and End; one screenshot fetched until another is wanted; the height holds", async () => {
    const ctx = await visitor(browser, { serviceWorkers: "block" });
    const page = await ctx.newPage();
    const shots = new Set();
    page.on("request", (r) => {
      const m = decodeURIComponent(r.url()).match(/url=\/product\/([a-z-]+)\.webp/);
      if (m) shots.add(m[1]);
    });
    await page.goto(`${APP}/`, { waitUntil: "load" });
    await page.locator("#explore").scrollIntoViewIfNeeded();
    await page.waitForTimeout(1500);
    const height = () => page.locator("[data-explorer]").evaluate((el) => Math.round(el.getBoundingClientRect().height));
    const h0 = await height();
    // The Syllabus screen is the only one of the six that no other section shows on a computer.
    check(!shots.has("subjects"), "the Syllabus screenshot was fetched before its tab was wanted");
    const selected = () => page.evaluate(() => [document.activeElement.id, document.querySelector('[role=tab][aria-selected="true"]').id, document.querySelector("[role=tabpanel][data-active]").id]);
    await page.focus("#explore-tab-dashboard");
    await page.keyboard.press("ArrowRight");
    check(JSON.stringify(await selected()) === JSON.stringify(["explore-tab-journal", "explore-tab-journal", "explore-panel-journal"]), `ArrowRight: ${await selected()}`);
    await page.keyboard.press("End");
    check((await selected())[1] === "explore-tab-mocks", "End");
    await page.keyboard.press("ArrowRight");
    check((await selected())[1] === "explore-tab-dashboard", "ArrowRight wraps to the first");
    await page.keyboard.press("ArrowLeft");
    check((await selected())[1] === "explore-tab-mocks", "ArrowLeft wraps to the last");
    await page.keyboard.press("Home");
    check((await selected())[1] === "explore-tab-dashboard", "Home");
    const tabindex = await page.$$eval("[role=tab]", (ts) => ts.map((t) => t.tabIndex));
    check(tabindex.filter((t) => t === 0).length === 1, `roving tabindex ${tabindex}`);
    await page.waitForTimeout(1500);
    check(!shots.has("subjects"), "the Syllabus screenshot loaded though its tab was never wanted");
    await page.hover("#explore-tab-syllabus");
    await page.waitForTimeout(1200);
    check(shots.has("subjects"), "pointing at a tab starts its screenshot");
    check(Math.abs((await height()) - h0) <= 1, "the section's height changed with the tab");
    await ctx.close();
  });

  await scenario("Launch interactive demo opens the sample account; every sign-up link goes to /signup", async () => {
    const signups = [...html.matchAll(/<a [^>]*href="\/signup"[^>]*data-track="([a-z_]+)"|<a [^>]*data-track="([a-z_]+)"[^>]*href="\/signup"/g)].map((m) => m[1] ?? m[2]);
    for (const t of ["cta_header", "cta_hero", "cta_demo", "cta_footer"]) check(signups.includes(t), `sign-up links: ${signups.join(", ")}`);
    const ctx = await visitor(browser);
    const page = await ctx.newPage();
    await page.goto(`${APP}/`, { waitUntil: "load" });
    await page.locator("#demo").scrollIntoViewIfNeeded();
    await Promise.all([page.waitForURL(/\/dashboard/, { timeout: 20000 }), page.getByRole("button", { name: "Launch interactive demo" }).click()]);
    check((await page.evaluate(() => sessionStorage.getItem("doordie-demo"))) === "1", "demo mode is on for the tab");
    await page.getByText("Meera").first().waitFor({ timeout: 20000 });
    await ctx.close();
  });

  await scenario("a full load of / still hands email links on and sends a signed-in visitor to the dashboard", async () => {
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    const land = async (path) => {
      await page.goto(`${APP}${path}`, { waitUntil: "commit" });
      await page.waitForURL((u) => u.pathname !== "/" || u.hash === "", { timeout: 10000 }).catch(() => {});
      await page.waitForTimeout(500);
      return new URL(page.url());
    };
    let u = await land("/#access_token=t&refresh_token=r&type=recovery");
    check(u.pathname === "/reset-password" && u.hash.includes("type=recovery"), `recovery → ${u}`);
    u = await land("/#access_token=t&refresh_token=r&type=signup");
    check(u.pathname === "/auth/callback", `sign-up confirmation → ${u}`);
    u = await land("/#error_description=Email+link+is+invalid&error_code=otp_expired");
    check(u.pathname === "/auth/callback", `error → ${u}`);
    await page.evaluate(() => localStorage.setItem("upsc-chronicle-auth", JSON.stringify({ user: { id: "someone" } })));
    await page.goto(`${APP}/`, { waitUntil: "load" });
    await page.waitForURL(/\/dashboard/, { timeout: 10000 });
    await page.evaluate(() => localStorage.setItem("upsc-chronicle-signing-out", "someone"));
    await page.goto(`${APP}/`, { waitUntil: "load" });
    await page.waitForTimeout(800);
    check(new URL(page.url()).pathname === "/", "an account whose sign-out is finishing stays on the home page");
    await ctx.close();
  });

  await scenario(`no horizontal overflow at ${WIDTHS.join(", ")}px; the header's Creator link from 1280px and in the menu`, async () => {
    const ctx = await visitor(browser, { reducedMotion: "reduce" });
    const page = await ctx.newPage();
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: width < 700 ? 800 : 900 });
      await page.goto(`${APP}/`, { waitUntil: "load" });
      const m = await page.evaluate(() => ({
        overflow: document.documentElement.scrollWidth - window.innerWidth,
        wide: [...document.querySelectorAll("main *")].filter((el) => el.getBoundingClientRect().right > window.innerWidth + 1 && !el.closest("[class*=crop], [class*=heroBackdrop], [class*=Glow], [class*=glow], [role=tablist]")).length,
        creatorLink: [...document.querySelectorAll('header a[href="/creator"]')].some((a) => a.getBoundingClientRect().width > 0),
      }));
      check(m.overflow <= 0, `${width}px scrolls sideways by ${m.overflow}px`);
      if (width >= 1280) check(m.creatorLink, `${width}px: no Creator link in the header`);
    }
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`${APP}/`, { waitUntil: "load" });
    await page.locator('summary[aria-label="Menu"], button[aria-label="Menu"]').first().click();
    check((await page.locator('header a[href="/creator"]:visible').count()) >= 1, "the mobile menu has the Creator link");
    await ctx.close();
  });

  await scenario("reduced motion and no JavaScript: everything visible at once, nothing animating; every screen without JavaScript", async () => {
    for (const [name, opts] of [
      ["reduced motion", { reducedMotion: "reduce" }],
      ["no JavaScript", { javaScriptEnabled: false }],
    ]) {
      const ctx = await visitor(browser, opts);
      const page = await ctx.newPage();
      await page.goto(`${APP}/`, { waitUntil: "load" });
      await page.waitForTimeout(600);
      const s = await page.evaluate(() => ({
        hidden: [...document.querySelectorAll("[data-reveal]")].filter((el) => getComputedStyle(el).opacity !== "1").length,
        running: document.getAnimations().filter((a) => a.playState === "running" && a.effect?.getComputedTiming?.().duration > 1).length,
        panels: [...document.querySelectorAll("[role=tabpanel]")].filter((p) => getComputedStyle(p).visibility === "visible").length,
        nativeFilm: document.querySelectorAll("[data-film-frame] video[controls][preload=none] track[kind=captions]").length,
        enhancedFilm: [...document.querySelectorAll("[data-film-enhanced]")].filter((el) => getComputedStyle(el).display !== "none").length,
      }));
      check(s.hidden === 0, `${name}: ${s.hidden} parts hidden`);
      // Without JavaScript the opening's CSS entrance still plays once (no motion preference was set).
      if (name === "reduced motion") check(s.running === 0, `${name}: ${s.running} animations running`);
      if (name === "no JavaScript") {
        check(s.panels === 6, `no JavaScript: ${s.panels} of 6 screens shown`);
        check(s.nativeFilm === 1 && s.enhancedFilm === 0, `no JavaScript: the browser's own player ${JSON.stringify(s)}`);
      }
      await ctx.close();
    }
  });

  await scenario("axe: no WCAG A or AA violations in Lavender, Light, Dark and Crimson Liquid Glass, at 1440 and 390px", async () => {
    const found = [];
    for (const theme of ["lavender", "light", "dark", "crimson-liquid-glass"]) {
      for (const viewport of [
        { width: 1440, height: 900 },
        { width: 390, height: 844 },
      ]) {
        const ctx = await visitor(browser, { viewport, bypassCSP: true }, { theme });
        const page = await ctx.newPage();
        await page.goto(`${APP}/`, { waitUntil: "load" });
        await playThrough(page, 1200);
        await page.evaluate(() => window.scrollTo(0, 0));
        await page.addScriptTag({ path: AXE });
        const v = await page.evaluate(async () => {
          const r = await window.axe.run(document, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"] } });
          return r.violations.map((x) => `${x.id}: ${x.nodes.map((n) => n.target.join(" ")).slice(0, 3).join(", ")}`);
        });
        for (const x of v) found.push(`${theme} ${viewport.width}px ${x}`);
        await ctx.close();
      }
    }
    check(found.length === 0, `\n  ${found.join("\n  ")}`);
  });
}

/* ── Cookie consent ─────────────────────────────────────────────────── */

/** A first visit: nothing stored, and Google's servers answered here, counting what is asked of them. */
async function firstVisit(browser, opts = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, ...opts });
  const google = [];
  await ctx.route(/^https:\/\/(www\.googletagmanager\.com|www\.google-analytics\.com|[a-z0-9-]+\.google-analytics\.com)\//, (route) => {
    google.push(route.request().url());
    return route.fulfill({ status: 200, contentType: "application/javascript", body: "" });
  });
  return { ctx, google };
}

const stored = (page) => page.evaluate(() => localStorage.getItem("doordie-analytics-consent"));

async function consentScenarios(browser) {
  await scenario("Cookie consent: asked first, nothing from Google before a choice; Reject all ends it, and is announced", async () => {
    const { ctx, google } = await firstVisit(browser);
    const page = await ctx.newPage();
    await page.goto(`${APP}/`, { waitUntil: "load" });
    const banner = page.getByRole("region", { name: "Cookies on DoOrDie" });
    await banner.waitFor();
    await page.waitForTimeout(1500);
    check(google.length === 0, `Google asked before a choice: ${google.join(", ")}`);
    // First in the page's order: the first Tab lands in the banner.
    await page.keyboard.press("Tab");
    check(await page.evaluate(() => Boolean(document.activeElement?.closest("[data-cookie-banner]"))), "the first Tab isn't in the banner");
    // Reject all and Accept all: the same size and look.
    const looks = await banner.getByRole("button", { name: /^(Reject all|Accept all)$/ }).evaluateAll((bs) =>
      bs.map((b) => {
        const s = getComputedStyle(b);
        const r = b.getBoundingClientRect();
        return [s.backgroundColor, s.color, s.fontSize, s.fontWeight, Math.round(r.height)].join("|");
      }),
    );
    check(looks.length === 2 && looks[0] === looks[1], `the two choices look different: ${looks.join(" / ")}`);
    await banner.getByRole("button", { name: "Reject all" }).click();
    await banner.waitFor({ state: "detached" });
    check((await stored(page)) === "denied", "the choice is stored");
    check(/Analytics cookies rejected/.test(await page.getByRole("status").filter({ hasText: "Analytics cookies" }).textContent()), "announced");
    await page.reload({ waitUntil: "load" });
    await page.waitForTimeout(1200);
    check((await banner.count()) === 0 && google.length === 0, "asked again, or Google loaded, after Reject all");
    await ctx.close();
  });

  await scenario("Cookie consent: Cookie settings from the footer; switch on and save loads the tags; switch off clears Google's cookies and reloads without them", async () => {
    const { ctx, google } = await firstVisit(browser);
    const page = await ctx.newPage();
    await page.goto(`${APP}/`, { waitUntil: "load" });
    await page.getByRole("region", { name: "Cookies on DoOrDie" }).getByRole("button", { name: "Reject all" }).click();
    const link = page.locator("footer").getByRole("link", { name: "Cookie settings" });
    await link.click();
    const dialog = page.getByRole("dialog", { name: "Cookie settings" });
    await dialog.waitFor();
    const toggle = dialog.getByRole("switch", { name: "Analytics" });
    check((await toggle.getAttribute("aria-checked")) === "false", "the switch shows the choice made: off");
    check(await toggle.evaluate((el) => el === document.activeElement), "opening the settings focuses the switch");
    check(new URL(page.url()).hash === "", "the link navigated instead of opening the settings");
    // Escape closes it, without a change, back where the visitor was.
    await page.keyboard.press("Escape");
    await dialog.waitFor({ state: "hidden" });
    check(await link.evaluate((el) => el === document.activeElement), "focus didn't return to Cookie settings");
    check((await stored(page)) === "denied", "Escape changed the choice");
    // Switch analytics on and save: the tags load now.
    await link.click();
    await toggle.click();
    await dialog.getByRole("button", { name: "Save choices" }).click();
    await dialog.waitFor({ state: "hidden" });
    await page.waitForTimeout(800);
    check((await stored(page)) === "granted", "granted is stored");
    check(google.some((u) => u.includes("/gtm.js?id=GTM-")), `Tag Manager didn't load: ${google.join(", ")}`);
    // Withdraw: Google's cookies go, the page loads again, and no tag comes back.
    await ctx.addCookies([
      { name: "_ga", value: "GA1.1.1.1", url: APP },
      { name: "_ga_TEST123", value: "GS1.1.1", url: APP },
      { name: "keep_me", value: "1", url: APP },
    ]);
    await link.click();
    check((await toggle.getAttribute("aria-checked")) === "true", "the switch shows the choice made: on");
    await toggle.click();
    const before = google.length;
    await Promise.all([page.waitForEvent("load"), dialog.getByRole("button", { name: "Save choices" }).click()]);
    await page.waitForTimeout(1200);
    check((await stored(page)) === "denied", "denied is stored");
    const names = (await ctx.cookies(APP)).map((c) => c.name);
    check(!names.includes("_ga") && !names.includes("_ga_TEST123") && names.includes("keep_me"), `cookies after withdrawal: ${names.join(", ")}`);
    check(google.length === before, `Google asked again after withdrawal: ${google.slice(before).join(", ")}`);
    await ctx.close();
  });

  await scenario("Cookie consent: Accept all loads the tags; Manage preferences on a phone; the 404 page's Cookie settings lead to the policy", async () => {
    const { ctx, google } = await firstVisit(browser, { viewport: { width: 390, height: 844 } });
    const page = await ctx.newPage();
    await page.goto(`${APP}/`, { waitUntil: "load" });
    const banner = page.getByRole("region", { name: "Cookies on DoOrDie" });
    const box = await banner.evaluate((el) => el.getBoundingClientRect().toJSON());
    check(box.left >= 0 && box.right <= 390 && box.bottom <= 844, `the banner leaves the screen: ${JSON.stringify(box)}`);
    await banner.getByRole("button", { name: "Manage preferences" }).click();
    const dialog = page.getByRole("dialog", { name: "Cookie settings" });
    await dialog.waitFor();
    const d = await dialog.evaluate((el) => el.getBoundingClientRect().toJSON());
    check(d.left >= 0 && d.right <= 390 && d.top >= 0 && d.bottom <= 844, `the settings leave the screen: ${JSON.stringify(d)}`);
    await dialog.getByRole("button", { name: "Close cookie settings" }).click();
    await dialog.waitFor({ state: "hidden" });
    check((await stored(page)) === null && (await banner.count()) === 1, "closing the settings made a choice");
    await banner.getByRole("button", { name: "Accept all" }).click();
    await page.waitForTimeout(800);
    check((await stored(page)) === "granted" && google.some((u) => u.includes("/gtm.js?id=GTM-")), "Accept all");
    await page.goto(`${APP}/no-such-page`, { waitUntil: "load" });
    const href = await page.locator("footer").getByRole("link", { name: "Cookie settings" }).getAttribute("href");
    check(href === "/privacy-policy#analytics", `404 Cookie settings → ${href}`);
    await page.goto(`${APP}/privacy-policy#analytics`, { waitUntil: "load" });
    await page.getByRole("button", { name: "Change cookie settings" }).click();
    await page.getByRole("dialog", { name: "Cookie settings" }).waitFor();
    await ctx.close();
  });

  await scenario("Cookie consent: no WCAG A or AA violations in the banner or the settings, in Lavender, Dark, Light and Crimson", async () => {
    const found = [];
    for (const theme of ["lavender", "dark", "light", "crimson-liquid-glass"]) {
      for (const width of [1440, 390]) {
        const { ctx } = await firstVisit(browser, { viewport: { width, height: width > 500 ? 900 : 844 }, bypassCSP: true, reducedMotion: "reduce" });
        // A saved look, with no consent choice stored.
        await ctx.addInitScript((t) => {
          localStorage.setItem("upsc-chronicle-auth", JSON.stringify({ user: { id: "e2e-consent" } }));
          localStorage.setItem("upsc-chronicle-signing-out", "e2e-consent");
          localStorage.setItem("upsc-chronicle-theme:e2e-consent", t);
        }, theme);
        const page = await ctx.newPage();
        await page.goto(`${APP}/`, { waitUntil: "load" });
        await page.getByRole("region", { name: "Cookies on DoOrDie" }).waitFor();
        await page.addScriptTag({ path: AXE });
        const run = (include) =>
          page.evaluate(async (sel) => {
            const r = await window.axe.run({ include: [sel] }, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"] } });
            return r.violations.map((x) => `${x.id}: ${x.nodes.map((n) => n.target.join(" ")).slice(0, 3).join(", ")}`);
          }, include);
        for (const v of await run("[data-cookie-banner]")) found.push(`${theme} ${width}px banner ${v}`);
        await page.getByRole("button", { name: "Manage preferences" }).click();
        await page.getByRole("dialog", { name: "Cookie settings" }).waitFor();
        for (const v of await run("dialog[open]")) found.push(`${theme} ${width}px settings ${v}`);
        await ctx.close();
      }
    }
    check(found.length === 0, `\n  ${found.join("\n  ")}`);
  });
}

async function main() {
  console.log("Starting the mock Supabase…");
  await start("node", ["scripts/mock-supabase.mjs"], "Mock Supabase on");
  if (!process.argv.includes("--no-build")) {
    console.log("Building the app against it, as production on the real domain (a minute or two)…");
    execFileSync("npx", ["next", "build"], { cwd: root, env, stdio: "ignore" });
  }
  await start(process.execPath, ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", "3140"], "Ready");
  const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
  try {
    const probe = await browser.newPage();
    const playback = await probe.evaluate(() => document.createElement("video").canPlayType('video/mp4; codecs="avc1.42E01E"') !== "");
    await probe.close();
    await scenarios(browser, playback);
    await consentScenarios(browser);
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
