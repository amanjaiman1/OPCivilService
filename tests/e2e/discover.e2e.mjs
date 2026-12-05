#!/usr/bin/env node
/**
 * Project DISCOVER, Phase 02, in a real browser: the "Discover — What's New
 * in DoOrDie" workspace for The Next Chapter, against the local mock
 * Supabase, on throwaway synthetic accounts and the interactive demo, in
 * the owner's preview (the code catalog's draft). Release Studio, the
 * published releases and the entry points of Phase 03 have their own run,
 * tests/e2e/release-studio.e2e.mjs.
 *
 * The welcome (its scenes, Skip, reduced motion), the gallery and its
 * exhibits, the chapters' four steps, progress kept with the account and
 * only on an explicit click, resume, refresh, Back, direct links and 404s,
 * every sample (Echo's on its own copy of the sample account, Focus,
 * INTENT's goal and habit, the diary, the dock and its wheel, the themes,
 * FLUID's loaders, the connected outcome, the phone evidence), before and
 * after, "Use it yourself" opening the real thing only on a click, All
 * changes, the closing, History, account isolation, the demo's memory,
 * keyboard use, the widths from 320 to 1920 and short screens, and no
 * page error anywhere.
 *
 *     npx playwright install chromium        # once
 *     npm run test:e2e:discover               # builds against the mock, then runs
 *     npm run test:e2e:discover -- --no-build # reuse the last build
 *
 * Every account here is local and thrown away at the end.
 */
import { chromium } from "playwright";
import { APP, MOCK, enterDemo, newContext, serve, sleep, stopAll, waitFor } from "../../scripts/flow/lib.mjs";
import { hideDemoGuide, signInUi, signUpApi } from "../../scripts/solace/lib.mjs";

const RUN = Date.now().toString(36);
const R = "the-next-chapter";
const CHAPTERS = ["intelligent-preparation", "a-more-personal-space", "effortless-navigation", "beauty-in-every-detail", "learn-as-you-explore", "a-stronger-foundation", "a-growing-doordie"];
const SENTENCE = "Today I studied two more hours of Polity, revised Parliament and drank another litre of water.";

let passed = 0;
const errors = [];
async function scenario(name, fn) {
  process.stdout.write(`• ${name} … `);
  await fn();
  passed++;
  console.log("✓");
}
function check(cond, message) {
  if (!cond) throw new Error(message);
}

/* ── pages and the account's records ───────────────────────────── */

function watch(page, label) {
  page.on("pageerror", (e) => errors.push(`${label}: ${e.message}`));
  page.on("console", (m) => {
    if (m.type() === "error" && !/Failed to load resource|net::ERR|status of 4\d\d/.test(m.text())) errors.push(`${label} console: ${m.text()}`);
  });
}

/** Every request that changes something on a server: none may come from a sample. */
function recordWrites(ctx) {
  const writes = [];
  ctx.on("request", (r) => {
    const u = r.url();
    if (r.method() !== "GET" && r.method() !== "HEAD" && !u.includes("/_next/")) writes.push(`${r.method()} ${u.replace(MOCK, "mock").replace(APP, "app")}`);
  });
  return writes;
}

async function open(page, path = "", { settle = true } = {}) {
  await page.goto(`${APP}/discover${path}`);
  await page.getByTestId("discover").waitFor({ timeout: 30_000 });
  if (settle) {
    // Settled through the DOM: the demo's bar and guide can stand over the welcome on a small screen.
    const skip = page.getByTestId("discover-skip-intro");
    if (await skip.count()) await skip.evaluate((el) => el.click()).catch(() => undefined);
  }
  await sleep(300);
}

/** The account's records as this browser keeps them (the app's own key). */
const stored = (page) =>
  page.evaluate(() => {
    const key = Object.keys(localStorage).find((k) => k.startsWith("upsc-chronicle-store:"));
    return key ? JSON.parse(localStorage.getItem(key)).state : null;
  });
const discoverRecord = async (page) => (await stored(page))?.profile?.discover?.["the-next-chapter"] ?? null;

/** Each sample's own content, once its code has loaded and its session has started. */
const SAMPLE_ROOT = {
  "echo-instruction-to-proposal": "discover-echo",
  "focus-session-preview": "discover-focus",
  "intent-goal": "discover-intent-goal",
  "intent-habit": "discover-intent-habit",
  "solace-diary-writing": "discover-diary-library",
  "personal-note-navigation": "discover-dock",
  "dock-interaction": "discover-dock",
  "appearance-preview": "discover-appearance",
  "fluid-loaders": "discover-fluid",
  "daily-capture-connected": "discover-connected",
  "responsive-walkthrough": "discover-phone-evidence",
};

async function startSample(page, id) {
  const card = page.locator(`[data-sample="${id}"]`);
  await card.scrollIntoViewIfNeeded();
  await page.getByTestId(`discover-demo-start-${id}`).click();
  await waitFor(`${id} to open`, async () => (await card.getAttribute("data-open")) === "true");
  await card.getByTestId(SAMPLE_ROOT[id]).first().waitFor({ timeout: 15_000 });
  return card;
}
async function endSample(page, id) {
  const end = page.getByTestId(`discover-demo-end-${id}`);
  if (await end.count()) await end.click();
  await waitFor(`${id} to end`, async () => (await page.locator(`[data-sample="${id}"]`).getAttribute("data-open")) === "false");
}

/** Nothing scrolls sideways: the page, the app's stage, or anything in Discover. */
const fits = (page) =>
  page.evaluate(() => {
    const stage = document.querySelector("main.app-stage");
    const root = document.querySelector("[data-testid=discover]");
    const wide = [...(root?.querySelectorAll("*") ?? [])].filter((el) => {
      const s = getComputedStyle(el);
      return el.clientWidth > 1 && el.scrollWidth > el.clientWidth + 1 && !["visible", "hidden", "clip"].includes(s.overflowX) && !el.matches("textarea, input");
    });
    return document.documentElement.scrollWidth <= innerWidth + 1 && (!stage || stage.scrollWidth <= stage.clientWidth + 1) && wide.length === 0;
  });

/* ── the scenarios ─────────────────────────────────────────────── */

async function student(browser, asha) {
  const ctx = await newContext(browser, { viewport: { width: 1440, height: 900 } });
  const writes = recordWrites(ctx);
  const page = await ctx.newPage();
  watch(page, "asha");
  await signInUi(page, asha, "/dashboard");

  await scenario("the welcome: who it's from, what's possible, the reveal and two ways in, played once in under three seconds", async () => {
    await open(page, "", { settle: false });
    const welcome = page.getByTestId("discover-welcome");
    check((await welcome.getAttribute("data-settled")) === "false", "the welcome didn't play on a first visit");
    check((await page.getByTestId("discover-skip-intro").count()) === 1, "no Skip intro while it plays");
    check((await page.getByRole("heading", { level: 1 }).innerText()).replace(/\s+/g, " ") === "Discover what's possible.", "the reveal's words");
    check((await page.getByTestId("discover-campaign").innerText()).toLowerCase() === "the next chapter", "the campaign's name");
    check((await welcome.innerText()).includes("Less managing. More preparing."), "the supporting line");
    check((await page.getByTestId("discover-explore").innerText()).includes("Explore what's new"), "Explore what's new");
    check((await page.getByTestId("discover-browse").innerText()).includes("Browse all changes"), "Browse all changes");
    // Every scene is CSS that plays once and ends within three seconds (WCAG 2.2.2 allows five).
    const longest = await welcome.evaluate((el) =>
      Math.max(0, ...el.getAnimations({ subtree: true }).map((a) => {
        const t = a.effect.getComputedTiming();
        return t.iterations === Infinity ? Infinity : Number(t.delay) + Number(t.activeDuration);
      })),
    );
    check(longest <= 3000, `the welcome moves for ${longest} ms`);
    check((await page.title()) === "The Next Chapter · Discover · DoOrDie", `the tab's title: ${await page.title()}`);
    check((await page.getByTestId("discover-preview-badge").innerText()).toLowerCase().includes("preview"), "the preview isn't marked as one");
    await waitFor("the welcome to rest", async () => (await welcome.getAttribute("data-settled")) === "true", 5000);
    check((await page.getByTestId("discover-skip-intro").count()) === 0, "Skip intro stays after the intro");
  });

  await scenario("Skip intro, a key or focus settles it at once; nothing in it is hidden from a keyboard", async () => {
    const welcome = page.getByTestId("discover-welcome");
    const settled = async () => (await welcome.getAttribute("data-settled")) === "true";
    // Skip is the welcome's first control. Reaching it leaves the intro playing; pressing it settles
    // everything and carries focus on to the way in, since Skip goes with the intro.
    await page.reload();
    await welcome.waitFor();
    await page.getByTestId("discover-skip-intro").focus();
    check(!(await settled()), "reaching Skip settled the intro");
    await page.keyboard.press("Enter");
    check(await settled(), "Skip intro didn't settle it");
    await waitFor("focus on Explore", () => page.evaluate(() => document.activeElement?.getAttribute("data-testid") === "discover-explore"), 2000);
    const opacity = await page.getByTestId("discover-explore").evaluate((el) => getComputedStyle(el.parentElement).opacity);
    check(opacity === "1", `the invitation is at opacity ${opacity} after Skip`);
    // Tabbing past Skip: the next control settles it, so nothing is ever focused while invisible.
    await page.reload();
    await welcome.waitFor();
    await page.getByTestId("discover-skip-intro").focus();
    await page.keyboard.press("Tab");
    check(await settled(), "focus on the invitation left it playing");
    check(await page.evaluate(() => document.activeElement?.getAttribute("data-testid") === "discover-explore"), "Tab from Skip doesn't reach Explore");
    // A click anywhere in it settles it too.
    await page.reload();
    await welcome.waitFor();
    await page.locator("#discover-title").click();
    check(await settled(), "a click didn't settle it");
  });

  await scenario("Browse all changes: the gallery, every exhibit in its own art, each opening its chapter at its feature", async () => {
    await page.getByTestId("discover-browse").click();
    await waitFor("the gallery's heading to have focus", () => page.evaluate(() => document.activeElement?.id === "gallery-title"), 3000);
    const exhibits = await page.locator("[data-exhibit]").evaluateAll((els) => els.map((e) => ({ id: e.getAttribute("data-exhibit"), art: e.querySelector("[data-art]")?.getAttribute("data-art"), headline: e.querySelector("h3")?.textContent?.trim() })));
    const want = {
      echo: "Your words become progress.",
      focus: "Make time for what matters.",
      intent: "Think it. Create it. Achieve it.",
      solace: "A little space for yourself.",
      flow: "Everything feels simpler.",
      dock: "Everything within reach.",
      crimson: "A new expression of preparation.",
      fluid: "Even the smallest moments matter.",
      guidance: "Never wonder where to begin.",
      trust: "Built with care, beyond what you see.",
    };
    check(exhibits.length === 10, `${exhibits.length} exhibits`);
    for (const x of exhibits) {
      check(want[x.id] === x.headline, `${x.id}: "${x.headline}"`);
      check(Boolean(x.art), `${x.id} has no art`);
    }
    // The Crimson exhibit wears Crimson's own tokens, the page its own theme.
    const surfaces = await page.evaluate(() => ({ page: document.documentElement.dataset.surface, art: document.querySelector('[data-art="crimson-glass"] [data-surface]')?.getAttribute("data-surface") }));
    check(surfaces.art === "crimson" && surfaces.page !== "crimson", `the Crimson exhibit: ${JSON.stringify(surfaces)}`);
    await page.getByTestId("discover-exhibit-focus").click();
    await page.waitForURL(`${APP}/discover/${R}/intelligent-preparation#focus-mode`);
    await waitFor("the Focus feature to be lit and focused", () => page.evaluate(() => document.activeElement?.id === "focus-mode" && /featureTarget/.test(document.getElementById("focus-mode")?.className ?? "")), 5000);
    // A supporting feature: its details open where it lands.
    await open(page);
    await page.getByTestId("discover-exhibit-flow").click();
    await page.waitForURL(/#flow-guided-paths$/);
    await waitFor("its details open", () => page.evaluate(() => document.getElementById("flow-guided-paths")?.hasAttribute("open")), 5000);
  });

  await scenario("a chapter tells its four steps, marks nothing by itself, and moves with the arrow keys", async () => {
    await open(page, `/${R}/intelligent-preparation`);
    const steps = await page.locator("[data-testid=discover-chapter] h2").allInnerTexts();
    for (const s of ["What changed", "Why it matters", "Experience it", "Use it yourself"]) check(steps.includes(s), `no "${s}" step: ${steps.join(", ")}`);
    check((await page.getByRole("heading", { level: 1 }).innerText()) === "Intelligent Preparation", "the chapter's heading");
    check((await page.getByTestId("discover-rail-intelligent-preparation").getAttribute("aria-current")) === "step", "the rail doesn't mark this chapter");
    check(await page.evaluate(() => document.activeElement?.id === "chapter-title"), "the heading doesn't have focus on arrival");
    check((await page.title()) === "Intelligent Preparation · Discover · DoOrDie", `the tab's title: ${await page.title()}`);
    // Reading it all the way down marks nothing.
    await page.locator("main.app-stage").evaluate((m) => m.scrollTo({ top: m.scrollHeight }));
    await sleep(800);
    check(!((await discoverRecord(page))?.chapters ?? []).length, "scrolling marked the chapter explored");
    // The heading has focus: the arrows move between chapters from anywhere that isn't a field or a sample.
    await page.locator("#chapter-title").focus();
    await page.keyboard.press("ArrowRight");
    await page.waitForURL(`${APP}/discover/${R}/a-more-personal-space`);
    await page.getByRole("heading", { level: 1, name: "A More Personal Space" }).waitFor();
    await page.keyboard.press("ArrowLeft");
    await page.waitForURL(`${APP}/discover/${R}/intelligent-preparation`);
    check(!((await discoverRecord(page))?.chapters ?? []).length, "moving between chapters marked one explored");
    // Where to pick up is kept: this chapter, now.
    await waitFor("the resume point", async () => (await discoverRecord(page))?.resume === "intelligent-preparation", 5000);
    check((await discoverRecord(page)).status === "started", "the record isn't started");
  });

  await scenario("Mark explored and continue: explored, kept with the account, and the next chapter opens", async () => {
    await page.getByTestId("discover-forward").click();
    await page.waitForURL(`${APP}/discover/${R}/a-more-personal-space`);
    await waitFor("the chapter in the account's records", async () => ((await discoverRecord(page))?.chapters ?? []).includes("intelligent-preparation"), 5000);
    const rec = await discoverRecord(page);
    check(rec.resume === "a-more-personal-space" && rec.v === 1 && rec.chapters.length === 1, `the record: ${JSON.stringify(rec)}`);
    check(!Object.keys(rec).some((k) => !["v", "status", "at", "chapters", "resume", "seen"].includes(k)), `the record holds more than progress: ${Object.keys(rec)}`);
    check(/railDone/.test(await page.getByTestId("discover-rail-intelligent-preparation").getAttribute("class")), "the rail doesn't show it explored");
    // And it reaches the account's cloud copy with the ordinary sync, no request of its own.
    const cloud = await waitFor(
      "the record in the cloud copy",
      async () => {
        const snap = await (await fetch(`${MOCK}/__mock/snapshot?email=${encodeURIComponent(asha.email)}`)).json();
        const r = snap?.data?.profile?.discover?.["the-next-chapter"];
        return r?.chapters?.includes("intelligent-preparation") ? r : null;
      },
      20_000,
    );
    check(cloud.resume === "a-more-personal-space", `the cloud copy: ${JSON.stringify(cloud)}`);
    check(!writes.some((w) => /discover/i.test(w)), `Discover made a request of its own: ${writes.filter((w) => /discover/i.test(w))}`);
  });

  await scenario("refresh, Back, Forward and a bookmark land where they were; the overview offers to continue", async () => {
    await page.reload();
    await page.getByRole("heading", { level: 1, name: "A More Personal Space" }).waitFor();
    await page.goBack();
    await page.waitForURL(`${APP}/discover/${R}/intelligent-preparation`);
    await page.getByRole("heading", { level: 1, name: "Intelligent Preparation" }).waitFor();
    await page.goForward();
    await page.waitForURL(`${APP}/discover/${R}/a-more-personal-space`);
    await open(page, "", { settle: false });
    // A returning student: the welcome is already at rest.
    check((await page.getByTestId("discover-welcome").getAttribute("data-settled")) === "true", "the welcome replays for a returning student");
    check((await page.getByTestId("discover-explore").innerText()).includes("Continue where you left off"), "no Continue");
    check((await page.getByTestId("discover-explore").getAttribute("href")) === `/discover/${R}/a-more-personal-space`, "Continue doesn't go to the next chapter");
    const note = await page.getByTestId("discover-progress-note").innerText();
    check(note.includes("1 of 7") && note.includes("A More Personal Space"), `the progress note: ${note}`);
    check(/Explored/.test(await page.getByTestId(`discover-chapter-link-intelligent-preparation`).innerText()), "the chapter list doesn't show it explored");
  });

  await scenario("every address is a page, with noindex; anything else is the not-found page", async () => {
    for (const p of ["", "/history", `/${R}`, `/${R}/all-changes`, `/${R}/complete`, ...CHAPTERS.map((c) => `/${R}/${c}`)]) {
      const res = await fetch(`${APP}/discover${p}`);
      check(res.status === 200, `/discover${p} answered ${res.status}`);
      const html = await res.text();
      check(/<meta name="robots" content="noindex, nofollow"/.test(html), `/discover${p} lacks noindex`);
      check(!/googletagmanager/.test(html), `/discover${p} carries the public site's Tag Manager`);
    }
    // Since Phase 03 an address is resolved when it is first opened (a release published in Release
    // Studio needs no new build), inside the app's loading boundary: Next has answered 200 by then,
    // so an unknown one is its not-found page with that status, like /journal/<not-a-date>.
    for (const p of ["/discover/no-such-release", `/discover/${R}/no-such-chapter`, `/discover/${R}/intelligent-preparation/more`, "/discover/history/more"]) {
      const res = await fetch(`${APP}${p}`);
      const html = await res.text();
      check(html.includes("NEXT_HTTP_ERROR_FALLBACK;404"), `${p} isn't the not-found page (${res.status})`);
      check(!html.includes('data-testid="discover"'), `${p} draws the workspace`);
      check(/<meta name="robots" content="noindex/.test(html), `${p} lacks noindex`);
    }
    // The public page is the preview's too, kept out of search; an unknown release is a 404.
    for (const p of ["/whats-new", `/whats-new/${R}`]) {
      const res = await fetch(`${APP}${p}`);
      check(res.status === 200, `${p} answered ${res.status}`);
      const html = await res.text();
      check(/<meta name="robots" content="noindex/.test(html), `${p} lacks noindex in the preview`);
      check(html.includes("Preview"), `${p} isn't marked as a preview`);
    }
    check((await fetch(`${APP}/whats-new/no-such-release`)).status === 404, "/whats-new/no-such-release isn't a 404");
  });

  await scenario("Echo's sample: the real workspace on its own copy of the sample account, typed only, nothing of yours read or saved", async () => {
    await open(page, `/${R}/intelligent-preparation`);
    const before = await stored(page);
    const writesBefore = writes.length;
    await startSample(page, "echo-instruction-to-proposal");
    const ws = page.getByTestId("echo-workspace");
    await ws.waitFor({ timeout: 20_000 });
    const text = await ws.innerText();
    check(text.includes("Interactive demo · sample records"), "the workspace doesn't say it's the sample");
    check((await page.getByTestId("echo-mic-indicator").getAttribute("data-on")) === "false", "the microphone is on");
    check(!(await ws.getByRole("button", { name: "Show me how Echo works" }).count()), "the sample offers the lesson, which records progress");
    check((await page.getByTestId("echo-transcript-text").inputValue()) === SENTENCE, "the sentence isn't typed in");
    check((await page.getByTestId("echo-voice-off").innerText()).includes("typed only"), "the sample doesn't say it's typed only");
    await page.getByTestId("echo-read").click();
    for (let i = 0; i < 8 && !(await page.getByTestId("echo-review").count()); i++) {
      if (await page.locator('[data-testid^="echo-allow-"]').count()) await page.locator('[data-testid^="echo-allow-"]').first().click();
      else if (await page.getByTestId("echo-skip-question").count()) await page.getByTestId("echo-skip-question").click();
      await sleep(300);
    }
    await page.getByTestId("echo-review").waitFor({ timeout: 15_000 });
    const review = await page.getByTestId("echo-review").innerText();
    for (const w of ["Polity", "Parliament", "Water"]) check(review.includes(w), `the review has no ${w}: ${review.slice(0, 300)}`);
    await page.getByTestId("echo-save").click();
    await page.getByTestId("echo-outcome").waitFor();
    check((await page.getByTestId("echo-outcome").getAttribute("data-status")) === "applied", "the sample's save didn't apply");
    check((await page.getByTestId("echo-outcome-sample").innerText()).includes("Nothing of yours was read or saved"), "the outcome doesn't say where it went");
    check(!(await page.getByTestId("echo-outcome").getByRole("link").count()), "the outcome links to the account's own pages");
    await page.getByTestId("echo-done").click();
    await ws.waitFor({ state: "detached" });
    await waitFor("focus back on the sample", () => page.evaluate(() => document.activeElement?.getAttribute("data-testid") === "discover-echo-open"), 3000);
    const after = await stored(page);
    for (const k of ["journal", "lifeLog", "subjects", "books", "revisions"]) check(JSON.stringify(after?.[k] ?? null) === JSON.stringify(before?.[k] ?? null), `the account's ${k} changed`);
    check(writes.length === writesBefore || writes.slice(writesBefore).every((w) => !/rpc\/echo|echo_commit/.test(w)), `the sample reached the server: ${writes.slice(writesBefore)}`);
    await endSample(page, "echo-instruction-to-proposal");
  });

  await scenario("Focus's sample: four modes, a length, pause and resume, a break, the capsule, the summary's journal line and history", async () => {
    const card = await startSample(page, "focus-session-preview");
    for (const m of ["pomodoro", "deep", "countdown", "stopwatch"]) check(await page.getByTestId(`discover-focus-mode-${m}`).count(), `no ${m} mode`);
    await page.getByTestId("discover-focus-mode-deep").click();
    check((await page.getByTestId("discover-focus-length").innerText()) === "60 min", "Deep Work isn't an hour");
    await card.getByRole("button", { name: "Five minutes longer" }).click();
    check((await page.getByTestId("discover-focus-length").innerText()) === "65 min", "customising the length");
    await page.getByTestId("discover-focus-mode-pomodoro").click();
    await page.getByTestId("discover-focus-start").click();
    const focus = page.getByTestId("discover-focus");
    await waitFor("the session to run", async () => (await focus.getAttribute("data-state")) === "running");
    const t1 = await card.locator("svg text").first().textContent();
    await sleep(1500);
    const t2 = await card.locator("svg text").first().textContent();
    check(t1 !== t2, `the sample clock didn't move: ${t1}`);
    await page.getByTestId("discover-focus-pause").click();
    const p1 = await card.locator("svg text").first().textContent();
    await sleep(1200);
    check((await card.locator("svg text").first().textContent()) === p1, "the clock moved while paused");
    await page.getByTestId("discover-focus-resume").click();
    await page.getByTestId("discover-focus-minimise").click();
    await page.getByTestId("discover-focus-capsule").waitFor();
    await card.getByRole("button", { name: "Open the sample session again" }).click();
    // To the end of the first round, then a break, skipped.
    for (let i = 0; i < 8 && (await focus.getAttribute("data-state")) === "running"; i++) {
      await page.getByTestId("discover-focus-skip-ahead").click();
      await sleep(150);
    }
    await waitFor("the break to be offered", async () => (await focus.getAttribute("data-state")) === "awaiting_break", 5000);
    await page.getByTestId("discover-focus-break").click();
    await waitFor("the break", async () => (await focus.getAttribute("data-state")) === "break_running");
    await page.getByTestId("discover-focus-skip-break").click();
    await waitFor("the next round", async () => ["awaiting_next_cycle", "running"].includes(await focus.getAttribute("data-state")));
    if ((await focus.getAttribute("data-state")) === "awaiting_next_cycle") await page.getByTestId("discover-focus-continue").click();
    await page.getByTestId("discover-focus-finish").click();
    const summary = await page.getByTestId("discover-focus-summary").innerText();
    check(/\d+ minutes of focus/.test(summary) && summary.includes("Polity in the journal"), `the summary: ${summary}`);
    await page.getByTestId("discover-focus-credit").click();
    check((await page.getByTestId("discover-focus-decided").innerText()).includes("Your own journal is untouched"), "the credit claims the real journal");
    check((await page.getByTestId("discover-focus-history").innerText()).includes("Just now"), "the session isn't in the sample's history");
    // The sample's session is never Focus's: nothing of it is in the account's records.
    check(!JSON.stringify((await stored(page)) ?? {}).includes("discover-focus-preview"), "the sample's session reached the account");
    await endSample(page, "focus-session-preview");
  });

  await scenario("INTENT's samples: a goal and a habit understood from a sentence, with the record that keeps each, saved nowhere", async () => {
    const goalsBefore = ((await stored(page))?.goals ?? []).length;
    await startSample(page, "intent-goal");
    await page.getByTestId("discover-intent-example-0").click();
    await waitFor("the goal to be understood", async () => (await page.getByTestId("discover-intent-title").innerText()).includes("Study 40 hours"));
    check((await page.getByTestId("discover-intent-goal").innerText()).includes("Updates automatically"), "the goal's record isn't said");
    await page.getByTestId("discover-intent-save").click();
    check((await page.getByTestId("discover-intent-saved").innerText()).includes("Nothing was added to your goals"), "the save claims too much");
    check(((await stored(page))?.goals ?? []).length === goalsBefore, "a goal reached the account");
    // Opening another sample ends this one.
    await startSample(page, "intent-habit");
    check((await page.locator('[data-sample-stage][data-open="true"]').count()) === 1, "two samples run at once");
    await page.getByTestId("discover-intent-example-0").click();
    await waitFor("the habit to be understood", async () => (await page.getByTestId("discover-intent-title").innerText()).toLowerCase().includes("wake up"));
    await page.getByTestId("discover-intent-example-2").click();
    await waitFor("the newspaper habit", async () => (await page.getByTestId("discover-intent-habit").innerText()).includes("Simply check it off when you're done"));
    await endSample(page, "intent-habit");
  });

  await scenario("before and after: the repository's own screenshots, a slider a keyboard can move", async () => {
    const imgs = await page.locator("[data-evidence] img").evaluateAll((els) => els.map((i) => ({ src: i.getAttribute("src"), alt: i.alt })));
    check(imgs.length >= 6 && imgs.every((i) => i.src.startsWith("/discover/evidence/") && i.alt.length > 10), `the evidence: ${JSON.stringify(imgs)}`);
    const slider = page.getByTestId("discover-compare-flow-echo-review");
    await slider.scrollIntoViewIfNeeded();
    await waitFor("its images", () => page.locator('[data-evidence="flow-echo-review"] img').evaluateAll((els) => els.every((i) => i.complete && i.naturalWidth > 0)), 10_000);
    await slider.focus();
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowRight");
    check((await slider.inputValue()) === "52", `the slider is at ${await slider.inputValue()}`);
    const split = await page.locator('[data-evidence="flow-echo-review"] > div').first().evaluate((el) => el.style.getPropertyValue("--split"));
    check(split === "52%", `the picture's split is ${split}`);
  });

  await scenario("Use it yourself: the real thing, only on a click, and only what this account has", async () => {
    await page.locator("#use-it").scrollIntoViewIfNeeded();
    // Write a goal: a link to the real form.
    check((await page.getByTestId("discover-action-0").getAttribute("href")) === "/goals?new=1", "Write a goal doesn't go to the goal form");
    // Echo isn't offered to signed-in accounts in this build: said, not offered.
    const echo = page.locator('[data-action="surface"]').filter({ hasText: "Open Echo" });
    check((await echo.getAttribute("data-offered")) === "false" && (await echo.innerText()).includes("Coming later"), `Open Echo: ${await echo.innerText()}`);
    // Focus: offered exactly when the account has it on, and then it opens Focus.
    const focus = page.locator('[data-action="surface"]').filter({ hasText: "Open Focus" });
    if ((await focus.getAttribute("data-offered")) === "true") {
      check(!(await page.getByRole("dialog").count()), "something opened by itself");
      await focus.getByRole("button").click();
      await page.getByRole("dialog").first().waitFor();
      await page.keyboard.press("Escape");
      await page.getByRole("dialog").waitFor({ state: "detached" });
    } else check(/Not on for your account yet|Checking|Rolling out/.test(await focus.innerText()), `Open Focus: ${await focus.innerText()}`);
    // The dock's chapter: its Log today (the release's own words) opens Daily Capture, Your day since Project ONE.
    await open(page, `/${R}/effortless-navigation`);
    check(!(await page.getByRole("dialog", { name: "Your day" }).count()), "Daily Capture opened by itself");
    await page.locator('[data-action="surface"]').filter({ hasText: "Log today" }).getByRole("button").click();
    await page.getByRole("dialog", { name: "Your day" }).waitFor();
    await page.keyboard.press("Escape");
    await page.getByRole("dialog", { name: "Your day" }).waitFor({ state: "detached" });
    // The diary's chapter: its walkthrough plays only when asked.
    await open(page, `/${R}/a-more-personal-space`);
    check(!(await page.locator(".lumen-root").count()), "a lesson opened by itself");
    check((await page.locator('[data-action="open"]').first().getByRole("link").getAttribute("href")) === "/diary?new=1", "Write a new entry doesn't go to the diary");
    await page.locator('[data-action="walkthrough"]').getByRole("button").click();
    await page.locator(".lumen-root").first().waitFor({ timeout: 15_000 });
    await page.keyboard.press("Escape");
    await page.locator(".lumen-root").first().waitFor({ state: "detached", timeout: 15_000 });
  });

  await scenario("the diary's sample: a made-up library, reading, writing that saves 1.2 s after a pause, and Finish; your diary untouched", async () => {
    const diaryBefore = JSON.stringify((await stored(page))?.reflections ?? []);
    await startSample(page, "solace-diary-writing");
    await page.getByTestId("discover-diary-library").waitFor();
    check((await page.getByTestId("discover-diary").innerText()).includes("A slow Sunday, on purpose"), "no sample entries");
    await page.getByTestId("discover-diary-search").fill("mock");
    await waitFor("search", async () => (await page.locator('[data-testid^="discover-diary-entry-"]').count()) === 1);
    await page.getByTestId("discover-diary-search").fill("");
    await page.getByTestId("discover-diary-entry-sample-d1").click();
    await page.getByTestId("discover-diary-reading").waitFor();
    await page.getByRole("button", { name: "Your entries" }).click();
    await page.getByTestId("discover-diary-new").click();
    await page.getByTestId("discover-diary-body").fill("A sample entry nobody keeps.");
    const typed = Date.now();
    check((await page.getByTestId("discover-diary-save").getAttribute("data-save")) === "saving", "no Saving after typing");
    await waitFor("the sample's save", async () => (await page.getByTestId("discover-diary-save").getAttribute("data-save")) === "saved", 4000);
    check(Date.now() - typed >= 1100, `it said Saved after ${Date.now() - typed} ms`);
    check((await page.getByTestId("discover-diary-save").innerText()).includes("Saved in the sample"), "the save claims the device");
    await page.getByTestId("discover-diary-finish").click();
    await page.getByTestId("discover-diary-finished").waitFor();
    check(JSON.stringify((await stored(page))?.reflections ?? []) === diaryBefore, "the sample reached the diary");
    await endSample(page, "solace-diary-writing");
  });

  await scenario("the dock's sample: Home, the Crown and Personal note, the wheel laid out as the real one, Log today turning to Logged", async () => {
    await open(page, `/${R}/effortless-navigation`);
    const realToday = await page.getByTestId("dock-add-entry").getAttribute("data-today");
    await startSample(page, "dock-interaction");
    const crown = page.getByTestId("discover-dock-crown");
    check((await crown.getAttribute("aria-label")).startsWith("Log today"), `the Crown: ${await crown.getAttribute("aria-label")}`);
    check((await page.locator("[data-dock-replica] [style*=background], [data-dock-replica]").count()) > 0, "no dock");
    const ink = await page.locator("[data-dock-replica] > div").first().evaluate((el) => getComputedStyle(el).backgroundColor);
    check(ink === "rgb(5, 5, 5)", `the dock isn't the dock's black: ${ink}`);
    await crown.click();
    const wheel = page.getByTestId("discover-wheel");
    await wheel.waitFor();
    for (const id of ["capture", "focus", "help", "echo"]) check(await page.getByTestId(`discover-wheel-${id}`).count(), `the wheel has no ${id}`);
    const spots = await wheel.locator("button").evaluateAll((els) => els.map((e) => e.getAttribute("data-spot")));
    check(spots.join(",") === "center,right,bottom,left", `the wheel's layout: ${spots}`);
    // Escape closes the wheel first; the sample stays.
    await page.getByTestId("discover-wheel-focus").focus();
    await page.keyboard.press("Escape");
    await wheel.waitFor({ state: "detached" });
    check((await page.locator('[data-sample="dock-interaction"]').getAttribute("data-open")) === "true", "Escape on the wheel ended the sample");
    await crown.click();
    await page.getByTestId("discover-wheel-focus").click();
    check((await page.getByTestId("discover-dock-message").innerText()).includes("In the app, this opens Focus Mode"), "choosing Focus in the copy");
    check(!(await page.getByRole("dialog").count()), "the copy opened something real");
    await crown.click();
    await page.getByTestId("discover-wheel-capture").click();
    await waitFor("Logged", async () => (await page.getByTestId("discover-dock").getAttribute("data-today")) === "done");
    check((await crown.getAttribute("aria-label")).startsWith("Logged"), "the Crown doesn't read Logged");
    await page.getByTestId("discover-dock-note").click();
    check((await page.getByTestId("discover-dock-place").innerText()).includes("Personal Diary"), "Personal note didn't arrive");
    await page.getByTestId("discover-dock-home").click();
    check((await page.getByTestId("discover-dock-place").innerText()).includes("Home"), "Home didn't arrive");
    check((await page.getByTestId("dock-add-entry").getAttribute("data-today")) === realToday, "the real dock changed");
    // The copy is The Next Chapter's dock, as it shipped; the real one says what it says now.
    check((await page.getByTestId("dock-add-entry").getAttribute("aria-label")).startsWith("Add entry") || (await page.getByTestId("dock-add-entry").getAttribute("aria-label")).startsWith("Update today"), "the real Crown took the copy's words");
    await endSample(page, "dock-interaction");
  });

  await scenario("the themes' sample wears each theme on one element; your theme, the page's and the account's stay as they were", async () => {
    await open(page, `/${R}/beauty-in-every-detail`);
    const before = await page.evaluate(() => ({ surface: document.documentElement.dataset.surface, mode: document.documentElement.dataset.themeMode }));
    const themeBefore = (await stored(page))?.themeMode ?? null;
    await startSample(page, "appearance-preview");
    for (const [mode, surface] of [["crimson-liquid-glass", "crimson"], ["dark", "black"], ["light", "white"], ["lavender", "lavender"]]) {
      await page.getByTestId(`discover-theme-${mode}`).click();
      check((await page.getByTestId("discover-theme-stage").getAttribute("data-surface")) === surface, `the preview isn't ${surface}`);
    }
    await page.getByTestId("discover-theme-transparency").check();
    check((await page.getByTestId("discover-theme-stage").getAttribute("data-transparency")) === "reduced", "Reduce transparency isn't previewed");
    const after = await page.evaluate(() => ({ surface: document.documentElement.dataset.surface, mode: document.documentElement.dataset.themeMode, transparency: document.documentElement.dataset.transparency ?? null }));
    check(after.surface === before.surface && after.mode === before.mode && after.transparency !== "reduced", `the page's theme changed: ${JSON.stringify(after)}`);
    check(((await stored(page))?.themeMode ?? null) === themeBefore, "the account's theme changed");
    await endSample(page, "appearance-preview");
  });

  await scenario("FLUID's sample: the real loaders, still on request, with Reduce transparency previewed on its own element", async () => {
    await startSample(page, "fluid-loaders");
    const stage = page.getByTestId("discover-fluid-stage");
    check((await stage.locator(".fluid-ripple").count()) === 1, "no Liquid Ripple");
    check((await stage.evaluate((el) => el.getAnimations({ subtree: true }).length)) > 0, "the ripple doesn't move");
    await page.getByTestId("discover-fluid-still").check();
    await waitFor("stillness", () => stage.evaluate((el) => el.getAnimations({ subtree: true }).length === 0), 2000);
    await page.getByTestId("discover-fluid-three-body").click();
    check((await stage.locator(".fluid-three-body").count()) === 1, "no Three-Body");
    check((await page.evaluate(() => document.documentElement.dataset.transparency ?? null)) !== "reduced", "the page's transparency changed");
    await endSample(page, "fluid-loaders");
  });

  await scenario("the walkthroughs' chapter: one entry connected to every module it changes, and How to fill on a real phone", async () => {
    await open(page, `/${R}/learn-as-you-explore`);
    await startSample(page, "daily-capture-connected");
    await page.getByTestId("discover-connected-record").click();
    check((await page.getByTestId("discover-connected").getAttribute("data-recorded")) === "true", "the entry isn't recorded");
    const links = await page.getByTestId("discover-connected").locator("[data-kind]").count();
    // Project LUMEN: the Daily Capture lesson's core entry (study and a finished topic) reaches five
    // modules; Revision, Goals, Habits and Life have their own deeper chapters.
    check(links >= 5, `${links} connected modules`);
    await startSample(page, "responsive-walkthrough");
    await waitFor("the phone screenshots", () => page.getByTestId("discover-phone-evidence").locator("img").evaluateAll((els) => els.length === 2 && els.every((i) => i.complete && i.naturalWidth === 780)), 10_000);
    await endSample(page, "responsive-walkthrough");
  });

  await scenario("a quiet chapter says there's nothing to try, rather than inventing a sample", async () => {
    await open(page, `/${R}/a-stronger-foundation`);
    check(!(await page.locator("[data-sample]").count()), "the quiet chapter has a sample");
    check((await page.locator("#experience-it").innerText()).includes("no sample for this chapter"), "it doesn't say so");
  });

  await scenario("All changes: every chapter, the smaller fixes, the pull requests under Technical details, and a search", async () => {
    await open(page, `/${R}/all-changes`);
    const groups = await page.locator("[data-testid=discover-all-changes] h2").allInnerTexts();
    check(groups.length >= 9 && groups.some((g) => g.includes("Smaller fixes")), `the groups: ${groups.join(" | ")}`);
    const details = page.locator("[data-change=focus-mode] details");
    await details.locator("summary").click();
    check(/#\d+/.test(await details.innerText()), "no pull requests under Technical details");
    await page.getByTestId("discover-search").fill("backup");
    await waitFor("search", async () => (await page.locator("[data-change]").count()) > 0 && (await page.locator("[data-change]").count()) < 10);
    check(await page.locator("[data-change=independent-backups]").count(), "the backups aren't found");
    await page.getByTestId("discover-search").fill("zzzzqq");
    await page.getByTestId("discover-search-empty").waitFor();
  });

  await scenario("the closing: finishing is the student's own act, with no badge or score, then the release can be explored again", async () => {
    await open(page, `/${R}/a-growing-doordie`);
    check((await page.getByTestId("discover-forward").innerText()).includes("Finish exploring"), "the last chapter doesn't offer Finish");
    await page.getByTestId("discover-forward").click();
    await page.waitForURL(`${APP}/discover/${R}/complete`);
    const closing = await page.getByTestId("discover-complete").innerText();
    check(closing.includes("Everything we build begins with your journey.") && closing.includes("Now make it yours."), "the closing's words");
    check(!/badge|points|streak|level up|achievement|unlocked/i.test(closing), `the closing awards something: ${closing}`);
    await waitFor("completed in the account's records", async () => (await discoverRecord(page))?.status === "completed", 5000);
    check((await page.getByTestId("discover-complete").getAttribute("data-status")) === "completed", "the page doesn't say completed");
    await open(page, "", { settle: false });
    check((await page.getByTestId("discover-explore").innerText()).includes("Explore again"), "no Explore again");
    await page.getByTestId("discover-explore").click();
    await page.waitForURL(`${APP}/discover/${R}/intelligent-preparation`);
    await waitFor("the replay's resume point", async () => (await discoverRecord(page))?.resume === "intelligent-preparation", 5000);
    check((await discoverRecord(page)).status === "completed", "replaying undid the finish");
  });

  await scenario("History lists the release as not published, a preview", async () => {
    await open(page, "/history");
    check((await page.getByTestId(`discover-history-status-${R}`).innerText()) === "Not published yet (preview)", "the release's status");
  });

  await scenario("Home links to it from its card alone: no menu entry, no dock change", async () => {
    await page.goto(`${APP}/dashboard`);
    await page.locator("main").waitFor();
    await sleep(800);
    const links = await page.locator('a[href^="/discover"]').evaluateAll((els) => els.map((el) => Boolean(el.closest("[data-testid=discover-home-card]"))));
    check(links.length >= 1 && links.every(Boolean), `links to Discover outside Home's card: ${links}`);
    check((await page.getByTestId("discover-home-card").getAttribute("data-state")) === "completed", "Home's card doesn't know the release is explored");
    check((await page.getByTestId("discover-home-card-action").innerText()).includes("Revisit the update"), "the explored card doesn't offer Revisit the update");
    // Home, Personal note, the Crown and the quick-actions button: Discover adds nothing to the dock.
    check((await page.locator("[data-quick-actions] [data-dock-button], [data-quick-actions] [data-testid=dock-add-entry], [data-quick-actions] [data-testid=quick-actions-plus]").count()) === 4, "the dock changed");
  });

  await ctx.close();
}

async function otherAccount(browser, ravi) {
  await scenario("another account starts fresh: none of the first account's progress, and the welcome plays for it", async () => {
    const ctx = await newContext(browser, { viewport: { width: 1280, height: 860 } });
    const page = await ctx.newPage();
    watch(page, "ravi");
    await signInUi(page, ravi, "/dashboard");
    await open(page, "", { settle: false });
    check((await page.getByTestId("discover-welcome").getAttribute("data-settled")) === "false", "the welcome didn't play for a new account");
    check(!(await page.getByTestId("discover-progress-note").count()), "the new account sees progress");
    check((await page.getByTestId("discover-explore").innerText()).includes("Explore what's new"), "no Explore what's new");
    check((await discoverRecord(page)) === null, "a record exists before anything was explored");
    await ctx.close();
  });
}

async function demo(browser) {
  await scenario("the demo: Discover on the sample account, progress in memory only, Echo's sample beside the demo's own Echo", async () => {
    const ctx = await newContext(browser, { viewport: { width: 1280, height: 860 } });
    const page = await ctx.newPage();
    watch(page, "demo");
    await enterDemo(page);
    await hideDemoGuide(page);
    await open(page, `/${R}/intelligent-preparation`);
    // The demo's own Echo is offered (the demo has it); Discover's sample is separate.
    const echo = page.locator('[data-action="surface"]').filter({ hasText: "Open Echo" });
    check((await echo.getAttribute("data-offered")) === "true", "Open Echo isn't offered in the demo");
    check((await page.locator('[data-exhibit], [data-availability="demo"]').count()) > 0, "nothing says Try it in the demo");
    await page.getByTestId("discover-forward").click();
    await page.waitForURL(`${APP}/discover/${R}/a-more-personal-space`);
    check(/railDone/.test(await page.getByTestId("discover-rail-intelligent-preparation").getAttribute("class")), "the demo's progress isn't shown");
    const keys = await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("upsc-chronicle-store:")));
    check(keys.length === 0, `the demo stored records: ${keys}`);
    // A fresh load: the memory is gone, as everything in the demo is.
    await page.reload();
    await page.getByTestId("discover").waitFor();
    check(!/railDone/.test(await page.getByTestId("discover-rail-intelligent-preparation").getAttribute("class")), "the demo's progress outlived a reload");
    await ctx.close();
  });
}

async function comfort(browser, ravi) {
  await scenario("with reduced motion the welcome is still from the first frame, and nothing in Discover animates", async () => {
    const ctx = await newContext(browser, { viewport: { width: 1280, height: 860 }, reducedMotion: "reduce" });
    const page = await ctx.newPage();
    watch(page, "reduced-motion");
    await enterDemo(page);
    await open(page, "", { settle: false });
    check((await page.getByTestId("discover-welcome").getAttribute("data-settled")) === "true", "the welcome plays with reduced motion");
    check(!(await page.getByTestId("discover-skip-intro").count()), "Skip intro is offered with nothing to skip");
    const moving = await page.getByTestId("discover").evaluate((el) => el.getAnimations({ subtree: true }).filter((a) => a.playState === "running").length);
    check(moving === 0, `${moving} animations run with reduced motion`);
    await open(page, `/${R}/intelligent-preparation`);
    const moving2 = await page.getByTestId("discover").evaluate((el) => el.getAnimations({ subtree: true }).filter((a) => a.playState === "running").length);
    check(moving2 === 0, `${moving2} animations run in a chapter with reduced motion`);
    await ctx.close();
  });

  await scenario("the keyboard alone: Enter starts a sample and picks a theme, Escape ends it and returns to Try it; every control is named and big enough", async () => {
    const ctx = await newContext(browser, { viewport: { width: 1280, height: 860 } });
    const page = await ctx.newPage();
    watch(page, "keyboard");
    await enterDemo(page);
    await hideDemoGuide(page);
    await open(page, `/${R}/beauty-in-every-detail`);
    const start = page.getByTestId("discover-demo-start-appearance-preview");
    await start.focus();
    await page.keyboard.press("Enter");
    await waitFor("the sample to open", async () => (await page.locator('[data-sample="appearance-preview"]').getAttribute("data-open")) === "true");
    await page.getByTestId("discover-theme-dark").focus();
    await page.keyboard.press("Enter");
    check((await page.getByTestId("discover-theme-stage").getAttribute("data-surface")) === "black", "Enter on a theme");
    await page.keyboard.press("Escape");
    await waitFor("the sample to end", async () => (await page.locator('[data-sample="appearance-preview"]').getAttribute("data-open")) === "false");
    await waitFor("focus on Try it", () => page.evaluate(() => document.activeElement?.getAttribute("data-testid") === "discover-demo-start-appearance-preview"), 2000);
    // Every control in Discover is reachable and named, and big enough to touch.
    const small = await page.getByTestId("discover").evaluate((root) =>
      [...root.querySelectorAll("a[href], button, input, summary")]
        .filter((el) => el.offsetParent !== null)
        .map((el) => ({ el, r: el.getBoundingClientRect(), name: (el.getAttribute("aria-label") || el.textContent || "").trim() }))
        .filter(({ el, r, name }) => !name || (r.height < 32 && !el.closest("[data-testid=discover-chapter] p, details") && el.tagName !== "SUMMARY"))
        .map(({ el, r, name }) => `${el.tagName.toLowerCase()} "${name.slice(0, 30)}" ${Math.round(r.height)}px`),
    );
    check(small.length === 0, `controls without a name or too small: ${small.join("; ")}`);
    await ctx.close();
  });

  await scenario("from 320 to 1920 px wide, and on short screens, nothing scrolls sideways and the way in is on the first screen", async () => {
    // A signed-in student, as most will see it: no demo bar or guide over the page.
    const ctx = await newContext(browser, { viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    watch(page, "widths");
    await signInUi(page, ravi, "/dashboard");
    const sizes = [
      [320, 640],
      [360, 740],
      [390, 844],
      [430, 932],
      [768, 1024],
      [1024, 768],
      [1440, 900],
      [1920, 1080],
      [740, 360],
      [1280, 600],
    ];
    for (const [w, h] of sizes) {
      await page.setViewportSize({ width: w, height: h });
      await open(page);
      check(await fits(page), `${w}×${h}: the overview scrolls sideways`);
      const explore = await page.getByTestId("discover-explore").boundingBox();
      check(explore && explore.height >= 44, `${w}×${h}: Explore is ${explore?.height}px tall`);
      // On a screen 700 px tall or more the way in is on the first screen, clear of the dock;
      // on a shorter one it is a short scroll away, and nothing covers it there.
      const dockTop = await page.locator("[data-quick-actions]").evaluate((el) => el.getBoundingClientRect().top - 32);
      if (h >= 700) check(explore.y + explore.height <= dockTop, `${w}×${h}: Explore is at ${Math.round(explore.y)}–${Math.round(explore.y + explore.height)}, under the dock at ${Math.round(dockTop)}`);
      else {
        const clear = await page.getByTestId("discover-explore").evaluate((el) => {
          el.scrollIntoView({ block: "center" });
          const r = el.getBoundingClientRect();
          const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
          return Boolean(hit && (hit === el || el.contains(hit)));
        });
        check(clear, `${w}×${h}: Explore is covered once scrolled to`);
      }
      await open(page, `/${R}/intelligent-preparation`);
      check(await fits(page), `${w}×${h}: the chapter scrolls sideways`);
      await startSample(page, "focus-session-preview");
      check(await fits(page), `${w}×${h}: the chapter with Focus's sample scrolls sideways`);
      await endSample(page, "focus-session-preview");
      await startSample(page, "intent-goal");
      check(await fits(page), `${w}×${h}: the chapter with INTENT's sample scrolls sideways`);
      await endSample(page, "intent-goal");
      await open(page, `/${R}/effortless-navigation`);
      await startSample(page, "dock-interaction");
      await page.getByTestId("discover-dock-crown").click();
      check(await fits(page), `${w}×${h}: the dock's sample scrolls sideways`);
      await endSample(page, "dock-interaction");
      await open(page, `/${R}/all-changes`);
      check(await fits(page), `${w}×${h}: All changes scrolls sideways`);
    }
    await ctx.close();
  });
}

async function main() {
  console.log("Starting the mock Supabase and the app…");
  await serve({ build: !process.argv.includes("--no-build") });
  const browser = await chromium.launch();
  try {
    const asha = await signUpApi("Asha Verma", `discover-asha-${RUN}@example.com`);
    const ravi = await signUpApi("Ravi Kumar", `discover-ravi-${RUN}@example.com`);
    await student(browser, asha);
    await otherAccount(browser, ravi);
    await demo(browser);
    await comfort(browser, ravi);
    await scenario("no page error or console error anywhere in the run", async () => {
      check(errors.length === 0, errors.join("\n"));
    });
    console.log(`\nAll ${passed} scenarios passed.`);
  } catch (e) {
    console.log("✗");
    console.error(`\n${e.stack ?? e}`);
    if (errors.length) console.error(`\nPage errors:\n${errors.join("\n")}`);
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
