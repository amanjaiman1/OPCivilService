#!/usr/bin/env node
/**
 * The home page (/) in a real browser, against a production build with the
 * real canonical origin and the mock Supabase:
 *
 *   - 200, indexable, self-canonical, in the sitemap, one H1, the sections in order;
 *   - every link the page had before the redesign is still on it;
 *   - the opening's order (the words, the two ways in, Watch how it works, the film),
 *     the creator in the first half of the page, the film's frame at every width;
 *   - nothing is asked of YouTube before play is pressed (no frame, script, picture or
 *     connection, not on hover either), and other clicks can't start it; pressed, the
 *     privacy-enhanced player takes the same frame with focus, and nothing moves;
 *     a film that fails, or a visitor who is offline, gets Watch on YouTube;
 *   - Echo and Focus Mode, as a production build with them on shows them;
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
 * YouTube itself is never reached: every request to its hosts is answered
 * here, by a stand-in player and IFrame API, so the scenarios hold offline and
 * can make the player fail on purpose. The build points at the mock, so run
 * `npm run build` again before using the app for real.
 */
import { spawn, execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const APP = "http://127.0.0.1:3140";
const SITE = "https://itsdoordie.site";
const SECTIONS = ["hero", "signature", "philosophy", "creator", "ecosystem", "explorer", "demo", "reviews", "trust", "evolution", "resources", "faq", "closing"];
const FILM_ID = "YB_iyd-I3nI";
const WATCH = `https://www.youtube.com/watch?v=${FILM_ID}`;
/** YouTube's hosts: the player, its API, its pictures and its video servers. */
const YOUTUBE = /^https:\/\/([a-z0-9-]+\.)*(youtube\.com|youtube-nocookie\.com|ytimg\.com|googlevideo\.com|ggpht\.com)\//;
const WIDTHS = [320, 360, 375, 390, 430, 768, 1024, 1280, 1440, 1920];
const AXE = join(root, "node_modules", "axe-core", "axe.min.js");

const mockEnv = Object.fromEntries(
  execFileSync("node", ["scripts/mock-supabase.mjs", "--print-env"], { cwd: root, encoding: "utf8" })
    .trim()
    .split("\n")
    .map((line) => line.split(/=(.*)/s).slice(0, 2)),
);
// Echo and Focus Mode built in, as production has them (the Admin Center's controls decide who gets them).
const env = { ...process.env, ...mockEnv, NEXT_PUBLIC_SITE_URL: SITE, VERCEL_ENV: "production", NEXT_TELEMETRY_DISABLED: "1", NEXT_PUBLIC_ECHO_MODE: "on", NEXT_PUBLIC_FOCUS_MODE: "on" };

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

/** The film's state, as the page shows it. */
const filmState = (page) =>
  page.evaluate(() => {
    const root = document.querySelector("[data-film-enhanced]");
    const frame = root?.querySelector("iframe");
    return { stage: root?.dataset.filmStage ?? null, frames: document.querySelectorAll("iframe").length, src: frame?.getAttribute("src") ?? null };
  });

/**
 * YouTube, answered here: the player is a dark stand-in page, and the IFrame
 * API a stand-in that reports what `behaviour` says, playing or an error code.
 * Every request to YouTube's hosts is counted.
 */
async function standInYouTube(ctx, behaviour = { play: true }) {
  const asked = [];
  const api = `(() => {
    const b = ${JSON.stringify(behaviour)};
    window.YT = {
      Player: function (el, opts) {
        const events = opts.events || {};
        this.pauseVideo = () => { window.__paused = (window.__paused || 0) + 1; };
        setTimeout(() => {
          if (events.onReady) events.onReady({ data: null });
          if (b.error) { if (events.onError) events.onError({ data: b.error }); }
          else if (b.play && events.onStateChange) events.onStateChange({ data: 1 });
        }, 150);
      },
    };
    if (window.onYouTubeIframeAPIReady) window.onYouTubeIframeAPIReady();
  })();`;
  await ctx.route(YOUTUBE, (route) => {
    const url = route.request().url();
    asked.push(url);
    if (url.startsWith("https://www.youtube.com/iframe_api")) return route.fulfill({ status: 200, contentType: "text/javascript", body: api });
    if (url.startsWith("https://www.youtube-nocookie.com/embed/")) {
      return route.fulfill({ status: 200, contentType: "text/html", body: "<!doctype html><title>Player</title><body style='margin:0;background:#000'></body>" });
    }
    return route.fulfill({ status: 204, body: "" });
  });
  return asked;
}

const playButton = (page) => page.getByRole("button", { name: /^Watch the film: DoOrDie 2\.0, 2 minutes 1 second\. It plays from YouTube\.$/ });

async function scenarios(browser) {
  let html = "";

  await scenario("answers 200 with indexable, self-canonical HTML: one H1, every section in order", async () => {
    const res = await get("/");
    check(res.status === 200, `status ${res.status}`);
    check(!/noindex/i.test(res.headers.get("x-robots-tag") ?? ""), "X-Robots-Tag noindex on production");
    html = await res.text();
    check(new RegExp(`<link rel="canonical" href="${SITE}/?"/>`).test(html), "canonical");
    check(/<meta name="robots" content="index, follow"\/>/.test(html), "robots meta");
    check(/<meta property="og:title" content="DoOrDie 2\.0: Your preparation\. Reimagined\."\/>/.test(html), "the shared link's title");
    check((html.match(/<h1[\s>]/g) ?? []).length === 1, "exactly one H1");
    check(/<h1 id="hero-title"[\s\S]*?DoOrDie[\s\S]*?2\.0[\s\S]*?Your preparation\.[\s\S]*?Reimagined\.[\s\S]*?<\/h1>/.test(html), "the H1");
    const order = [...html.matchAll(/data-section="([a-z]+)"/g)].map((m) => m[1]);
    check(JSON.stringify(order) === JSON.stringify(SECTIONS), `sections: ${order.join(", ")}`);
    for (const text of [
      "Less complexity. More clarity.",
      "New in DoOrDie 2.0",
      "Your voice. Your progress.",
      "Choose. Focus. Accomplish.",
      "switching Echo and Focus Mode on for accounts in stages",
      "One preparation.",
      "Aman Jaiman",
      "Everything you need to stay consistent.",
      "A closer look at your preparation.",
      "Make every study day count.",
    ]) {
      check(html.includes(text), `missing from the HTML: ${text}`);
    }
    check(!/<video[\s>]/.test(html) && !/<iframe[\s>]/.test(html), "a video or a frame in the HTML");
  });

  await scenario("in the sitemap; structured data parses; the film is YouTube's, its thumbnail ours; the old film is gone", async () => {
    const sitemap = await (await get("/sitemap.xml")).text();
    check(new RegExp(`<loc>${SITE}/?</loc>`).test(sitemap), "sitemap entry for /");
    const nodes = jsonLd(html);
    const types = nodes.map((n) => n["@type"]);
    for (const t of ["WebApplication", "VideoObject", "Organization", "WebSite"]) check(types.includes(t), `${t} in ${types.join(", ")}`);
    const film = nodes.find((n) => n["@type"] === "VideoObject");
    check(film.embedUrl === `https://www.youtube-nocookie.com/embed/${FILM_ID}` && !film.contentUrl && !film.caption, `VideoObject ${JSON.stringify(film)}`);
    check(film.name === "DOORDIE - FOCUS & ECHO EDITION" && film.duration === "PT2M1S" && film.uploadDate === "2026-12-04", "the film as YouTube has it");
    for (const url of [film.thumbnailUrl].flat()) {
      check(url.startsWith(SITE), `${url}: the thumbnail is served from elsewhere`);
      const r = await get(new URL(url).pathname);
      check(r.status === 200, `${url} → ${r.status}`);
    }
    const app = nodes.find((n) => n["@type"] === "WebApplication");
    check(app.softwareVersion === "2.0", "softwareVersion");
    check(app.featureList.some((f) => f.startsWith("Echo:")) && app.featureList.some((f) => f.startsWith("Focus Mode")), "Echo and Focus Mode in the feature list");
    for (const gone of ["/media/doordie-film.mp4", "/media/doordie-film-720.mp4", "/media/doordie-film-poster.jpg", "/media/doordie-film.vtt"]) {
      check((await get(gone)).status === 404, `${gone} is still served`);
    }
  });

  await scenario("every link the page had before the redesign is still on it", async () => {
    const before = JSON.parse(readFileSync(join(root, "docs", "first-impression", "data", "baseline-links.json"), "utf8"));
    const hrefs = new Set([...html.matchAll(/<a [^>]*href="([^"]+)"/g)].map((m) => m[1].replace(/&amp;/g, "&")));
    const missing = before.map((l) => l.href).filter((h) => !hrefs.has(h));
    check(missing.length === 0, `missing: ${missing.join(", ")}`);
    check(hrefs.has(WATCH), "Watch on YouTube");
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

  await scenario("the opening: the words, the two ways in, Watch how it works, then the film; the creator in the first half of the page", async () => {
    for (const [width, height] of [
      [1440, 900],
      [1280, 800],
      [390, 844],
    ]) {
      const ctx = await visitor(browser, { viewport: { width, height }, reducedMotion: "reduce" });
      const page = await ctx.newPage();
      await page.goto(`${APP}/`, { waitUntil: "load" });
      await page.waitForTimeout(600);
      const m = await page.evaluate(() => {
        const box = (sel) => {
          const r = document.querySelector(sel).getBoundingClientRect();
          return { top: Math.round(r.top + scrollY), bottom: Math.round(r.bottom + scrollY) };
        };
        return {
          h1Text: document.querySelector("h1").textContent.replace(/\s+/g, " ").trim(),
          h1: box("h1"),
          cta: box('[data-track="cta_hero"]'),
          demo: box('[data-track="cta_hero_demo"]'),
          watch: box('[data-track="hero_watch_film"]'),
          film: box("[data-film-frame]"),
          creator: box("#meet-the-creator"),
          height: document.documentElement.scrollHeight,
          name: document.querySelector("#home-creator-name").textContent,
        };
      });
      check(m.h1Text === "DoOrDie 2.0: Your preparation. Reimagined.", `the H1 reads "${m.h1Text}"`);
      check(m.h1.bottom < height && m.cta.bottom < height, `${width}px: the H1 or Start for free is below the first screen`);
      const order = m.h1.bottom <= m.cta.top && m.cta.top <= m.demo.bottom && Math.max(m.cta.bottom, m.demo.bottom) <= m.watch.top && m.watch.bottom <= m.film.top;
      check(order, `${width}px: the opening's order ${JSON.stringify(m)}`);
      check(m.film.top - m.watch.bottom < 80, `${width}px: the film is ${m.film.top - m.watch.bottom}px below Watch how it works`);
      check(m.creator.top / m.height < 0.5, `${width}px: the creator starts ${Math.round((m.creator.top / m.height) * 100)}% down the page`);
      check(m.name === "Aman Jaiman", "the creator's name");
      await ctx.close();
    }
    const intro = html.slice(html.indexOf('id="meet-the-creator"'));
    check(/href="\/creator"[^>]*>Meet the creator/.test(intro) && /href="https:\/\/in\.linkedin\.com\/in\/aman-jaiman"[^>]*>[\s\S]*?Connect on LinkedIn/.test(intro), "Meet the creator and Connect on LinkedIn");
  });

  await scenario("the film's frame: 960, 880, 800 and 680px, the full width on phones, whatever the height", async () => {
    const ctx = await visitor(browser, { reducedMotion: "reduce" });
    const page = await ctx.newPage();
    for (const [w, h, want] of [
      [1920, 1080, 960],
      [1920, 640, 960],
      [1440, 900, 880],
      [1280, 800, 880],
      [1024, 768, 800],
      [768, 1024, 680],
      [390, 844, 350],
      [320, 640, 280],
    ]) {
      await page.setViewportSize({ width: w, height: h });
      await page.goto(`${APP}/`, { waitUntil: "load" });
      const r = await page.locator("[data-film-frame]").evaluate((el) => el.getBoundingClientRect().toJSON());
      check(Math.abs(r.width - want) <= 1, `${w}×${h}: frame ${r.width}px, want ${want}`);
      check(Math.abs(r.width / r.height - 16 / 9) < 0.01, `${w}×${h}: frame is not 16:9`);
      const thumb = await page.locator("[data-film-frame] img").evaluate((img) => ({ ok: img.complete && img.naturalWidth > 0, w: img.naturalWidth, src: img.currentSrc }));
      check(thumb.ok, `${w}×${h}: the thumbnail didn't load`);
    }
    await ctx.close();
  });

  await scenario("nothing is asked of YouTube before play is pressed: not on load, scroll, hover, focus or other clicks; Watch how it works only scrolls to it", async () => {
    const ctx = await visitor(browser);
    const asked = await standInYouTube(ctx);
    const page = await ctx.newPage();
    await page.goto(`${APP}/`, { waitUntil: "load" });
    await playThrough(page);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(400);
    await page.click('[data-track="hero_watch_film"]');
    await page.waitForTimeout(1500);
    const inView = await page.locator("[data-film-frame]").evaluate((el) => {
      const r = el.getBoundingClientRect();
      return r.top >= 0 && r.bottom <= innerHeight;
    });
    check(new URL(page.url()).hash === "#film" && inView, "Watch how it works goes to the whole film");
    // Pointing at it and focusing it, then clicks and keys elsewhere.
    await page.hover("[data-film-frame] button");
    await page.focus("[data-film-frame] button");
    await page.waitForTimeout(800);
    await page.click("#hero-title");
    await page.mouse.click(10, 300);
    await page.keyboard.press("Space");
    await page.click("#explore-tab-journal");
    await page.waitForTimeout(1200);
    const s = await filmState(page);
    check(s.stage === "poster" && s.frames === 0, `film ${JSON.stringify(s)}`);
    check(asked.length === 0, `asked YouTube for ${asked.join(", ")}`);
    const hints = await page.evaluate(() =>
      [...document.querySelectorAll("link[rel=preconnect], link[rel=dns-prefetch], link[rel=preload], link[rel=prefetch], script[src], img")].map((l) => l.href || l.src || l.currentSrc).filter((u) => /youtube|ytimg|googlevideo/.test(u ?? "")),
    );
    check(hints.length === 0, `hints to YouTube: ${hints.join(", ")}`);
    await ctx.close();
  });

  await scenario("pressed, YouTube's privacy-enhanced player takes the same frame with focus and is asked to start; nothing on the page moves; a background tab pauses it", async () => {
    const ctx = await visitor(browser);
    const asked = await standInYouTube(ctx, { play: true });
    const page = await ctx.newPage();
    await page.goto(`${APP}/`, { waitUntil: "load" });
    await page.locator("#film").scrollIntoViewIfNeeded();
    await page.waitForTimeout(1600);
    const boxes = () => page.evaluate(() => ["[data-film-frame]", "#film p", "#hero-title", "#top dl"].map((sel) => JSON.stringify(document.querySelector(sel).getBoundingClientRect())));
    const before = await boxes();
    await page.evaluate(() => {
      window.__shift = 0;
      new PerformanceObserver((l) => l.getEntries().forEach((e) => (window.__shift += e.value))).observe({ type: "layout-shift" });
    });
    await playButton(page).click();
    await page.waitForFunction(() => document.querySelector("[data-film-enhanced]")?.dataset.filmStage === "playing", null, { timeout: 15000 });
    const s = await filmState(page);
    const src = new URL(s.src);
    check(src.origin === "https://www.youtube-nocookie.com" && src.pathname === `/embed/${FILM_ID}`, `player ${s.src}`);
    for (const [k, v] of [
      ["autoplay", "1"],
      ["enablejsapi", "1"],
      ["playsinline", "1"],
      ["rel", "0"],
      ["origin", APP],
    ]) {
      check(src.searchParams.get(k) === v, `${k}=${src.searchParams.get(k)} in ${s.src}`);
    }
    check(s.frames === 1, `${s.frames} frames`);
    const frame = await page.locator("[data-film-frame] iframe").evaluate((f) => {
      const r = f.getBoundingClientRect();
      const outer = f.closest("[data-film-frame]").getBoundingClientRect();
      return { title: f.title, focused: document.activeElement === f, w: r.width, h: r.height, fw: outer.width, fh: outer.height };
    });
    check(frame.title === "The DoOrDie 2.0 film, on YouTube" && frame.focused, `the player ${JSON.stringify(frame)}`);
    check(Math.abs(frame.w - frame.fw) < 1 && Math.abs(frame.h - frame.fh) < 1, `the player doesn't fill the frame: ${JSON.stringify(frame)}`);
    check(JSON.stringify(await boxes()) === JSON.stringify(before), "something on the page moved when the film started");
    check((await page.evaluate(() => window.__shift)) === 0, "layout shift when the film started");
    check(asked.some((u) => u.startsWith("https://www.youtube.com/iframe_api")), "the IFrame API wasn't asked for after the press");
    await page.evaluate(() => {
      Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "hidden" });
      document.dispatchEvent(new Event("visibilitychange"));
    });
    check((await page.evaluate(() => window.__paused)) === 1, "a background tab didn't pause it");
    await ctx.close();
  });

  await scenario("a film YouTube won't play here says why, with Watch on YouTube; offline, it says so and waits to be asked again", async () => {
    const ctx = await visitor(browser);
    await standInYouTube(ctx, { error: 150 });
    const page = await ctx.newPage();
    await page.goto(`${APP}/`, { waitUntil: "load" });
    await page.locator("#film").scrollIntoViewIfNeeded();
    await playButton(page).click();
    await page.getByRole("alert").filter({ hasText: "YouTube won't play this video here." }).waitFor({ timeout: 10000 });
    const link = page.locator("[data-film-enhanced] a", { hasText: "Watch on YouTube" });
    check((await link.getAttribute("href")) === WATCH && (await link.getAttribute("target")) === "_blank", "Watch on YouTube");
    check(await link.evaluate((a) => a === document.activeElement), "focus didn't go to Watch on YouTube");
    check((await filmState(page)).frames === 0, "the failed player is still there");
    await ctx.close();

    const off = await visitor(browser);
    const asked = await standInYouTube(off);
    const p = await off.newPage();
    await p.goto(`${APP}/`, { waitUntil: "load" });
    await p.locator("#film").scrollIntoViewIfNeeded();
    await off.setOffline(true);
    await playButton(p).click();
    await p.getByRole("alert").filter({ hasText: "You're offline." }).waitFor({ timeout: 5000 });
    check(asked.length === 0 && (await filmState(p)).frames === 0, "asked YouTube while offline");
    await off.setOffline(false);
    await p.getByRole("button", { name: "Try again" }).click();
    await p.waitForFunction(() => document.querySelector("[data-film-enhanced]")?.dataset.filmStage === "playing", null, { timeout: 15000 });
    await off.close();
  });

  await scenario("Echo and Focus Mode: both shown with their real screens and the demo; nothing of either runs on the page", async () => {
    const ctx = await visitor(browser);
    await ctx.addInitScript(() => {
      if (navigator.mediaDevices) {
        navigator.mediaDevices.getUserMedia = () => {
          window.__mic = (window.__mic ?? 0) + 1;
          return Promise.reject(new Error("no"));
        };
      }
    });
    const page = await ctx.newPage();
    const requests = [];
    page.on("request", (r) => requests.push(r.url()));
    await page.goto(`${APP}/`, { waitUntil: "load" });
    await page.locator("#new-in-2").scrollIntoViewIfNeeded();
    await page.locator("#focus-mode").scrollIntoViewIfNeeded();
    await page.waitForTimeout(1500);
    const m = await page.evaluate(() => ({
      titles: [...document.querySelectorAll("#new-in-2 h3")].map((h) => h.textContent.trim()),
      shots: [...document.querySelectorAll("#new-in-2 img")].map((i) => [decodeURIComponent(i.currentSrc), i.complete && i.naturalWidth > 0]),
      said: document.querySelector("#echo p[class*=echoWords]")?.textContent ?? "",
      demo: document.querySelector('#new-in-2 a[data-track="home_signature_demo"]')?.getAttribute("href"),
      chips: [...document.querySelectorAll('[data-stage="execute"] li')].map((li) => li.textContent.trim()),
      mic: window.__mic ?? 0,
    }));
    check(JSON.stringify(m.titles) === JSON.stringify(["Your voice. Your progress.", "Choose. Focus. Accomplish."]), `titles ${m.titles}`);
    check(m.shots.length === 2 && /echo-mobile/.test(m.shots[0][0]) && /focus-mobile/.test(m.shots[1][0]) && m.shots.every(([, ok]) => ok), `screens ${JSON.stringify(m.shots)}`);
    check(m.said.includes("Studied Polity for 2 hours, completed Fundamental Rights and revised Parliament."), `Echo's sentence: ${m.said}`);
    check(m.demo === "/demo", "Try them in the demo");
    check(m.chips.includes("Echo") && m.chips.includes("Focus Mode"), `Execute names ${m.chips.join(", ")}`);
    check(m.mic === 0, "the microphone was asked for");
    const runtime = requests.filter((u) => /echo-runtime|\.onnx|\.tflite|vosk|whisper|\/models\//i.test(u));
    check(runtime.length === 0, `Echo's runtime was fetched: ${runtime.join(", ")}`);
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

  await scenario("reduced motion and no JavaScript: everything visible at once, nothing animating; every screen, and the film as a link, without JavaScript", async () => {
    for (const [name, opts] of [
      ["reduced motion", { reducedMotion: "reduce" }],
      ["no JavaScript", { javaScriptEnabled: false }],
    ]) {
      const ctx = await visitor(browser, opts);
      const page = await ctx.newPage();
      await page.goto(`${APP}/`, { waitUntil: "load" });
      await page.waitForTimeout(600);
      const s = await page.evaluate((watch) => ({
        hidden: [...document.querySelectorAll("[data-reveal]")].filter((el) => getComputedStyle(el).opacity !== "1").length,
        running: document.getAnimations().filter((a) => a.playState === "running" && a.effect?.getComputedTiming?.().duration > 1).length,
        panels: [...document.querySelectorAll("[role=tabpanel]")].filter((p) => getComputedStyle(p).visibility === "visible").length,
        linkedFilm: [...document.querySelectorAll(`[data-film-frame] a[href="${watch}"]`)].filter((a) => a.getBoundingClientRect().width > 0).length,
        enhancedFilm: [...document.querySelectorAll("[data-film-enhanced]")].filter((el) => getComputedStyle(el).display !== "none").length,
      }), WATCH);
      check(s.hidden === 0, `${name}: ${s.hidden} parts hidden`);
      // Without JavaScript the opening's CSS entrance still plays once (no motion preference was set).
      if (name === "reduced motion") check(s.running === 0, `${name}: ${s.running} animations running`);
      if (name === "no JavaScript") {
        check(s.panels === 6, `no JavaScript: ${s.panels} of 6 screens shown`);
        check(s.linkedFilm === 1 && s.enhancedFilm === 0, `no JavaScript: the film's frame is a link to YouTube ${JSON.stringify(s)}`);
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
    await scenarios(browser);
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
