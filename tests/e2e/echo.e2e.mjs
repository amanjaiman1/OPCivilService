/**
 * Project Echo in a real browser (Phase 05): the dock's left sector in the
 * interactive demo, typed entry of the mandatory sentence against the demo's
 * sample records, every change checked before one Save, the outcome as far as
 * it was verified, clarifications, personal words, the diary's permission,
 * approval expiry, Focus Mode side by side, and voice: the model offered with
 * its exact size, downloaded only on a press (here from the local model files,
 * standing in for the model host), the microphone through Chromium's fake
 * device playing a committed synthetic clip, recognition on this device, and
 * the microphone turned off on close, on another page, on hiding and on
 * pagehide. A signed-in account, last, gets no Echo at all.
 *
 *     npx playwright install chromium                     # once
 *     npm run echo:models -- --model whisper-base-int8    # once, for the voice scenarios
 *     npm run test:e2e:echo                               # builds against the mock, then runs
 *     npm run test:e2e:echo -- --no-build                 # reuse the last build
 *     npm run test:e2e:echo -- --screenshots              # also refresh docs/echo/evidence/phase05
 *     npm run test:e2e:echo -- --off                      # built with NEXT_PUBLIC_ECHO_MODE=off: no Echo anywhere
 *
 * Every request that would leave localhost is blocked and recorded; the model
 * host's addresses are answered from .echo-cache/models. Nothing here touches a
 * real account, a real cloud or the internet.
 */
import { spawn, execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium, firefox, webkit } from "playwright";
import { buildSampleChronicle } from "../../src/lib/demo/sample-chronicle.ts";
import { downloadSize, productModels } from "../../src/lib/echo/models/manifest.ts";
import { decodeWav, encodeWav } from "../../src/lib/echo/speech/audio.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const APP = "http://localhost:3100";
const MOCK = "http://localhost:54321";
const PASSWORD = `Echo-${Date.now()}!`;
const RUN = Date.now().toString(36);
const SHOTS = process.argv.includes("--screenshots");
const OFF = process.argv.includes("--off");
/** Built with NEXT_PUBLIC_ECHO_VOICE=off: Echo typed, no voice (Phase 06's separate switch). */
const VOICE_OFF = process.argv.includes("--voice-off");
const EVIDENCE = join(root, "docs/echo/evidence/phase05");
const WORK = join(root, ".echo-cache/e2e");
mkdirSync(WORK, { recursive: true });

const MANDATORY =
  "Today I studied two more hours of Polity, completed Fundamental Rights, revised Parliament, drank another litre of water, read thirty more pages of Spectrum and completed my weekly History objective.";

const MODEL = productModels()[0];
const MODEL_DIR = join(root, ".echo-cache/models", MODEL.id);
const HAVE_MODEL = MODEL.files.every((f) => existsSync(join(MODEL_DIR, f.path)));

const mockEnv = Object.fromEntries(
  execFileSync("node", ["scripts/mock-supabase.mjs", "--print-env"], { cwd: root, encoding: "utf8" })
    .trim()
    .split("\n")
    .map((line) => line.split(/=(.*)/s).slice(0, 2)),
);
// Unset, a local build offers Echo in the demo (scripts/echo-runtime.mjs resolveEchoMode); --off builds it as production would.
const env = { ...process.env, ...mockEnv, NEXT_TELEMETRY_DISABLED: "1", MOCK_APP_URL: APP, ...(OFF ? { NEXT_PUBLIC_ECHO_MODE: "off" } : {}), ...(VOICE_OFF ? { NEXT_PUBLIC_ECHO_VOICE: "off" } : {}) };
const ANON = mockEnv.NEXT_PUBLIC_SUPABASE_ANON_KEY;

/* ── processes and checks ──────────────────────────────────────── */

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
async function waitFor(what, test, timeout = 15_000) {
  const until = Date.now() + timeout;
  for (;;) {
    const value = await test();
    if (value) return value;
    if (Date.now() > until) throw new Error(`timed out waiting for ${what}`);
    await new Promise((r) => setTimeout(r, 100));
  }
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* ── the browser ───────────────────────────────────────────────── */

/** The fake microphone's input: half a second of quiet, the clip, then silence for the rest of the run. */
function fakeInput(name) {
  const { samples, sampleRate } = decodeWav(new Uint8Array(readFileSync(join(root, "tests/e2e/fixtures/echo-audio", `${name}.wav`))));
  const lead = Math.round(0.5 * sampleRate);
  const out = new Float32Array(lead + samples.length + 40 * sampleRate);
  out.set(samples, lead);
  const file = join(WORK, `${name}-phase05-mic.wav`);
  writeFileSync(file, encodeWav(out, sampleRate));
  return { file, seconds: samples.length / sampleRate + 0.5 };
}

/** The model host's files, answered from the local copy (or spoiled, to test the checks). */
function modelFile(url, spoil) {
  const path = new URL(url).pathname;
  const f = MODEL.files.find((x) => path.endsWith(`/${x.path}`));
  if (!f) return null;
  const bytes = readFileSync(join(MODEL_DIR, f.path));
  if (spoil && f.path === spoil) {
    // The same length, one byte different: only the SHA-256 can tell.
    const copy = Buffer.from(bytes);
    copy[copy.length - 2] = copy[copy.length - 2] ^ 0x01;
    return copy;
  }
  return bytes;
}

/**
 * A fresh context (its own storage and Cache Storage) with:
 *   - every request that would leave localhost blocked and recorded (`external`), except the
 *     model host, answered from the local files and recorded (`model`)
 *   - getUserMedia counted and its tracks kept, to see they end; optionally refused
 *   - Worker construction recorded
 *   - the page's wall clock, which the test can move on (the approval's expiry)
 */
async function newContext(browser, opts = {}, { denyMicrophone = false, spoil = null } = {}) {
  const ctx = await browser.newContext(opts);
  const net = { external: [], model: [], writes: [], all: [] };
  ctx.on("request", (r) => {
    net.all.push(`${r.method()} ${r.url()}`);
    if (r.method() !== "GET" && r.method() !== "HEAD") net.writes.push(`${r.method()} ${r.url()}`);
  });
  await ctx.route("**/*", async (route) => {
    const url = route.request().url();
    const u = new URL(url);
    if (u.hostname === "localhost" || u.hostname === "127.0.0.1") return route.continue();
    if (u.hostname === "huggingface.co" || u.hostname.endsWith(".hf.co")) {
      net.model.push(url);
      const body = modelFile(url, spoil);
      if (!body) return route.fulfill({ status: 404, body: "not found" });
      return route.fulfill({ status: 200, body, headers: { "content-type": "application/octet-stream", "access-control-allow-origin": "*" } });
    }
    net.external.push(url);
    return route.abort();
  });
  await ctx.addInitScript((deny) => {
    try {
      localStorage.setItem("doordie:walkthrough:auto", "off");
    } catch {}
    const KEY = "__e2eClockOffset";
    const RealDate = Date;
    const real = RealDate.now.bind(RealDate);
    const offset = () => Number(sessionStorage.getItem(KEY) || 0);
    function E2EDate(...args) {
      if (!new.target) return new RealDate(real() + offset()).toString();
      return args.length ? new RealDate(...args) : new RealDate(real() + offset());
    }
    E2EDate.prototype = RealDate.prototype;
    E2EDate.now = () => real() + offset();
    E2EDate.parse = RealDate.parse;
    E2EDate.UTC = RealDate.UTC;
    window.Date = E2EDate;
    window.__e2eAdvance = (ms) => sessionStorage.setItem(KEY, String(offset() + ms));
    window.__gum = 0;
    window.__tracks = [];
    window.__workers = [];
    const md = navigator.mediaDevices;
    if (md?.getUserMedia) {
      const original = md.getUserMedia.bind(md);
      md.getUserMedia = async (constraints) => {
        window.__gum++;
        if (deny) throw new DOMException("Permission denied", "NotAllowedError");
        const stream = await original(constraints);
        window.__tracks.push(...stream.getTracks());
        return stream;
      };
    }
    const W = window.Worker;
    window.Worker = class extends W {
      constructor(url, o) {
        super(url, o);
        window.__workers.push(String(url));
      }
    };
  }, denyMicrophone);
  return { ctx, net };
}

const plus = (page) => page.getByTestId("quick-actions-plus");
const wheel = (page) => page.getByRole("menu", { name: /^Quick actions/ });
const echoItem = (page) => page.getByTestId("wheel-echo");
/**
 * The dialog Echo is in. Project ONE: where Daily Capture is offered (the
 * demo, and accounts with the journal), the wheel's Echo opens Your day with
 * Echo inside it; elsewhere Echo has its own dialog. The workspace is the
 * same either way (echo-workspace).
 */
const workspace = (page) => page.getByRole("dialog", { name: /^(Echo|Your day)$/ });
const ws = (page) => page.getByTestId("echo-workspace");
const voiceState = (page) => ws(page).getAttribute("data-voice-state");
const wheelState = (page) =>
  page.evaluate(() => {
    const el = document.querySelector('[role="menu"][data-wheel]');
    return el ? { mounted: true, state: el.getAttribute("data-state"), rest: el.getAttribute("data-rest") } : { mounted: false };
  });
const focused = (page) => page.evaluate(() => document.activeElement?.getAttribute("data-testid") ?? null);
const liveTracks = (page) => page.evaluate(() => window.__tracks.filter((t) => t.readyState === "live").length);

async function shot(page, name, target) {
  if (!SHOTS) return;
  mkdirSync(EVIDENCE, { recursive: true });
  await sleep(350);
  if (target) await target.screenshot({ path: join(EVIDENCE, name) });
  else await page.screenshot({ path: join(EVIDENCE, name.replace(/\.png$/, ".jpg")), type: "jpeg", quality: 72 });
}

async function enterDemo(page) {
  await page.goto(`${APP}/demo`);
  await page.getByRole("button", { name: /Start the demo/ }).first().click();
  await plus(page).waitFor({ timeout: 30_000 });
  // The guide's first card can sit over the dock; it's the demo's, not Echo's.
  await sleep(800);
}

async function openWheel(page, item = echoItem) {
  await plus(page).click();
  await item(page).waitFor();
  await waitFor("the wheel to settle", async () => (await wheelState(page)).rest === "open");
}

async function openEcho(page) {
  await openWheel(page);
  await echoItem(page).click();
  await workspace(page).waitFor();
  // Inside Your day, Echo's stages load a moment after the dialog opens.
  await ws(page).waitFor({ timeout: 30_000 });
  await waitFor("the wheel to close", async () => {
    const s = await wheelState(page);
    return !s.mounted || s.state === "closed";
  });
}

async function closeEcho(page) {
  if (await page.getByTestId("echo-close").count()) await page.getByTestId("echo-close").click();
  else await page.getByRole("dialog", { name: "Your day", exact: true }).getByRole("button", { name: "Close", exact: true }).first().click();
  await workspace(page).waitFor({ state: "detached" });
}

/** Something of the review is on screen: a permission, a question, the changes, or a refusal. */
const reviewShown = async (page) =>
  (await page.getByTestId("echo-review").count()) ||
  (await page.getByTestId("echo-refused").count()) ||
  (await page.getByTestId("echo-question").count()) ||
  (await page.locator('[data-testid^="echo-permission-"]').count());

/** Typing (from the welcome, a voice screen or the words), the words in the box, and Review changes. */
async function typeAndRead(page, text) {
  for (const id of ["echo-choose-typed", "echo-switch-typed"]) {
    if (await page.getByTestId(id).count()) {
      await page.getByTestId(id).first().click();
      break;
    }
  }
  const box = page.getByTestId("echo-transcript-text");
  await box.fill(text);
  await page.getByTestId("echo-read").click();
  await waitFor("Echo's reading", () => reviewShown(page));
  await keepEchoDays(page);
}

/**
 * Project ONE: inside Your day, Echo's changes for a day other than the one
 * open there wait until the student says which day; these flows mean the day
 * in their words ("Yesterday…"), so they keep the days Echo found.
 */
async function keepEchoDays(page) {
  const keep = page.getByTestId("echo-date-keep");
  if (await keep.waitFor({ timeout: 800 }).then(() => true, () => false)) await keep.click();
}

/** Answers what Echo asks (the option matching `pick`, else the first) and allows what it needs, until the changes show. */
async function settle(page, pick = /^Add /) {
  for (let i = 0; i < 8 && !(await page.getByTestId("echo-review").count()); i++) {
    if (await page.getByTestId("echo-question").count()) {
      const options = page.getByTestId("echo-options").getByRole("button");
      const labels = await options.allInnerTexts();
      if (!labels.length) await page.getByTestId("echo-skip-question").click();
      else await options.nth(Math.max(0, labels.findIndex((l) => pick.test(l)))).click();
    } else if (await page.locator('[data-testid^="echo-permission-"]').count()) await page.locator('[data-testid^="echo-allow-"]').first().click();
    else if (await page.getByTestId("echo-refused").count()) return;
    await sleep(150);
    await waitFor("the next step", () => reviewShown(page));
  }
  await page.getByTestId("echo-review").waitFor();
  await keepEchoDays(page);
}

/** Leaves every question out, so the review shows (with what it left out among "Not included"). */
async function skipQuestions(page) {
  for (let i = 0; i < 12 && (await page.getByTestId("echo-question").count()); i++) {
    await page.getByTestId("echo-skip-question").click();
    await sleep(120);
  }
}

/** Clears the words, from the words screen or (by going back to them) from the review. */
async function clearEntry(page) {
  if (!(await page.getByTestId("echo-clear").count())) {
    await page.getByTestId("echo-edit-words-review").first().click();
    await page.getByTestId("echo-clear").waitFor();
  }
  await page.getByTestId("echo-clear").click();
  // Typing: the box is empty. Speaking: the words are gone and the orb is back, ready for new ones.
  await waitFor("the words cleared", async () =>
    (await page.getByTestId("echo-transcript-text").count())
      ? !(await page.getByTestId("echo-transcript-text").inputValue())
      : (await page.getByTestId("echo-orb").count()) > 0 && !(await page.getByTestId("echo-transcript").count()),
  );
}

const proposals = (page) =>
  page.getByTestId("echo-proposal").evaluateAll((els) =>
    els.map((e) => ({
      state: e.getAttribute("data-state"),
      module: e.getAttribute("data-module"),
      title: [e.querySelector("[data-testid=echo-proposal-title]")?.textContent?.trim(), e.querySelector("[data-testid=echo-proposal-record]")?.textContent?.trim()].filter(Boolean).join(" · "),
      after: e.querySelector("[data-testid=echo-proposal-after]")?.textContent?.trim() ?? null,
      text: e.textContent ?? "",
      ticked: e.querySelector("input[type=checkbox]")?.checked ?? null,
    })),
  );

/** "3 h 30 min" → 210. */
function minutesOf(text) {
  const h = /(\d+(?:\.\d+)?)\s*h\b/.exec(text);
  const m = /(\d+)\s*min/.exec(text);
  return Math.round((h ? Number(h[1]) * 60 : 0) + (m ? Number(m[1]) : 0));
}

/** What the demo's sample holds today: the same seeded build the app makes as the demo opens. */
function sampleToday() {
  const now = new Date();
  const data = buildSampleChronicle(now);
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  const day = data.journal.find((j) => j.date === today);
  const polity = (day?.blocks ?? []).filter((b) => b.subjectId === "polity").reduce((a, b) => a + b.hours, 0);
  const water = data.lifeLog.find((l) => l.date === today)?.waterLiters ?? null;
  const spectrum = data.books.find((b) => b.id === "book-spectrum");
  return { today, polityMinutes: Math.round(polity * 60), water, spectrum };
}

/* ── the demo: the wheel, typed entry, the confirmation ─────────── */

async function demoScenarios(browser) {
  const { ctx, net } = await newContext(browser, { viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  // Which of the app's scripts carry Echo's engine (the confirmation contract's protocol name is in it, and only there).
  const engineScripts = [];
  page.on("response", async (r) => {
    if (!/\/_next\/static\/.*\.js$/.test(r.url())) return;
    try {
      if ((await r.text()).includes("echo.confirmation/1")) engineScripts.push(r.url());
    } catch {}
  });
  await enterDemo(page);
  const sample = sampleToday();

  await scenario("an ordinary page loads none of Echo's engine and none of its speech runtime", async () => {
    await page.goto(`${APP}/journal`);
    await plus(page).waitFor({ timeout: 30_000 });
    await sleep(1500);
    check(engineScripts.length === 0, `Echo's engine loaded on an ordinary page: ${engineScripts.join(", ")}`);
    check(!net.all.some((r) => r.includes("/echo-runtime/")), "the speech runtime loaded on an ordinary page");
  });

  await scenario("the demo's wheel holds Echo in its left sector, named for what it does, beside Add entry, My day and Focus", async () => {
    await openWheel(page);
    const items = await wheel(page).getByRole("menuitem").evaluateAll((els) => els.map((e) => [e.getAttribute("data-wheel-position"), e.getAttribute("aria-label")]));
    const at = Object.fromEntries(items);
    check(at.left === "Echo — Voice data entry", `the left sector holds ${at.left}`);
    check(at.center === "Add entry" && at.right === "Focus Mode", `the sectors: ${JSON.stringify(at)}`);
    check(at.top === "My day — Daily Journal", `the top sector holds ${at.top}`);
    check((await echoItem(page).innerText()).trim() === "Echo", "its label isn't Echo");
    // The whole quarter presses it, not just the icon.
    const w = await wheel(page).boundingBox();
    for (const [fx, fy] of [[0.14, 0.5], [0.28, 0.36], [0.28, 0.64]]) {
      const hit = await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.closest("[role=menuitem]")?.getAttribute("data-testid"), [w.x + w.width * fx, w.y + w.height * fy]);
      check(hit === "wheel-echo", `(${fx}, ${fy}) on the left sector is ${hit}`);
    }
    await echoItem(page).hover();
    await shot(page, "wheel-echo-hover-desktop.png", wheel(page));
    await page.keyboard.press("Escape");
    await waitFor("the wheel to close on Escape", async () => (await wheelState(page)).state === "closed");
  });

  await scenario("the keyboard reaches Echo with Left; Enter opens it with nothing listening or downloading; Escape gives focus back", async () => {
    await plus(page).focus();
    await page.keyboard.press("Enter");
    await waitFor("focus on Add entry", async () => (await focused(page)) === "wheel-log-entry");
    await page.keyboard.press("ArrowLeft");
    check((await focused(page)) === "wheel-echo", "Left didn't reach Echo");
    check(await echoItem(page).evaluate((el) => el.matches(":focus-visible")), "Echo isn't focus-visible from the keyboard");
    await shot(page, "wheel-echo-keyboard-desktop.png", wheel(page));
    await page.keyboard.press("Enter");
    await workspace(page).waitFor();
    await waitFor("the wheel closed", async () => (await wheelState(page)).state === "closed");
    check((await page.getByRole("dialog").count()) === 1, "more than one dialog is open");
    await page.getByTestId("echo-first-use").waitFor();
    await sleep(500);
    const quiet = await page.evaluate(() => ({ gum: window.__gum, workers: window.__workers.length }));
    check(quiet.gum === 0 && quiet.workers === 0, `opening Echo asked for something: ${JSON.stringify(quiet)}`);
    check(net.model.length === 0, "opening Echo reached the model host");
    check((await page.getByTestId("echo-mic-indicator").getAttribute("data-on")) === "false", "the microphone indicator is on");
    await shot(page, "echo-first-use-desktop.png");
    await page.keyboard.press("Escape");
    await workspace(page).waitFor({ state: "detached" });
    await waitFor("focus back on the quick-actions button", async () => (await focused(page)) === "quick-actions-plus");
  });

  await scenario("Show me how Echo works plays its lesson over the workspace on example values; nothing listens, nothing is saved", async () => {
    await openEcho(page);
    await workspace(page).getByRole("button", { name: "Show me how Echo works" }).click();
    const walk = page.getByRole("dialog", { name: "Echo lesson" });
    await walk.waitFor();
    await walk.getByTestId("lumen-show").click();
    await sleep(2500);
    await shot(page, "echo-walkthrough-desktop.png");
    await page.keyboard.press("Escape");
    await walk.waitFor({ state: "detached" });
    await page.getByTestId("echo-first-use").waitFor();
    check((await page.evaluate(() => window.__gum)) === 0, "the lesson asked for the microphone");
    await closeEcho(page);
  });

  let saved = null;
  await scenario("typed, the mandatory sentence becomes six changes against the sample's records; health asks first, when it's needed", async () => {
    await openEcho(page);
    const writesBefore = net.writes.length;
    await typeAndRead(page, MANDATORY);
    // Asked when a change needs it, quoting the words it's for, before any change is shown.
    const ask = page.getByTestId("echo-permission-health");
    await ask.waitFor();
    check((await ask.innerText()).includes("water"), `the permission doesn't say what it's for: ${await ask.innerText()}`);
    check(!(await page.getByTestId("echo-save").count()), "Save is offered before the permission is answered");
    await shot(page, "echo-typed-health-asks-desktop.png");
    // Not now: the review goes on without the water, which can't be ticked.
    await page.getByTestId("echo-decline-health").click();
    await page.getByTestId("echo-review").waitFor();
    let list = await proposals(page);
    check(list.length === 6, `${list.length} proposals: ${JSON.stringify(list.map((p) => p.title))}`);
    const life = list.find((p) => p.module === "life");
    check(life && life.state === "invalid" && life.text.includes("Health readings need your permission"), `water before permission: ${JSON.stringify(life)}`);
    check(list.filter((p) => p.state === "valid").length === 5, "five ready before permission");
    // The proposal can't be ticked: only the explicit yes lets Echo read the readings.
    check(life.ticked === null, "the water change could be ticked without permission");
    await page.getByTestId("echo-allow-health").click();
    await waitFor("the water change worked out with permission", async () => (await proposals(page)).filter((p) => p.state === "valid").length === 6);
    list = await proposals(page);
    const by = (m, word) => list.find((p) => p.module === m && p.title.includes(word));
    const study = by("journal", "Study time");
    check(study && minutesOf(study.after) === sample.polityMinutes + 120, `Polity ${sample.polityMinutes} min + 2 h shows as ${study?.after}`);
    check(by("journal", "Topics completed")?.after === "Fundamental Rights", "Fundamental Rights isn't completed");
    check(by("journal", "Revision")?.after === "Parliament", "Parliament isn't revised");
    check(by("journal", "Revision")?.text.includes("Not on your revision queue"), "the revision's warning isn't shown");
    const water = by("life", "Water");
    check(water && water.after === `${(sample.water + 1).toFixed(1)} L`, `water ${sample.water} L + 1 L shows as ${water?.after}`);
    check(by("library", "Spectrum")?.after === `page ${sample.spectrum.currentPage + 30}`, `Spectrum shows ${by("library", "Spectrum")?.after}`);
    check(by("roadmap", "Gandhian Era")?.after === "done", "the weekly History objective isn't done");
    check(list.every((p) => p.ticked === true), "not every change starts ticked");
    check((await page.getByTestId("echo-save").innerText()).includes("Confirm and save 6 changes"), "the Confirm button doesn't count six");
    check(net.writes.length === writesBefore, `reading it sent something: ${net.writes.slice(writesBefore).join(", ")}`);
    await shot(page, "echo-typed-review-desktop.png");
    saved = list;
  });

  await scenario("unticking a change leaves it out of the count; one press of Save records all six in the demo, never claiming the cloud", async () => {
    const checks = page.getByTestId("echo-proposal-check");
    await checks.nth(1).uncheck();
    check((await page.getByTestId("echo-selected-count").innerText()).startsWith("5 of 6"), "unticking didn't take it out");
    await checks.nth(1).check();
    const storageBefore = await page.evaluate(() => Object.keys(localStorage).sort().join(","));
    // From the keyboard: Enter on the focused Save button.
    await page.getByTestId("echo-save").focus();
    await page.keyboard.press("Enter");
    await page.getByTestId("echo-outcome").waitFor();
    const status = await page.getByTestId("echo-outcome").getAttribute("data-status");
    const title = await page.getByTestId("echo-outcome-title").innerText();
    const summary = await page.getByTestId("echo-outcome-summary").innerText();
    const labels = await page.getByTestId("echo-outcome-label").allInnerTexts();
    check(status === "applied", `the save was ${status}: ${title}, ${labels.join(", ")}`);
    check(title === "Your progress is recorded.", `the headline: ${title}`);
    check(summary === "6 changes recorded in the demo", `the summary: ${summary}`);
    check((await page.getByTestId("echo-success-mark").count()) === 1, "a complete save has no success mark");
    check(labels.length === 6 && labels.every((l) => l === "Recorded in demo"), `the outcomes: ${labels.join(", ")}`);
    const words = await page.getByTestId("echo-outcome").innerText();
    check(!/Verified in your account|Synced|Waiting to sync|Saved on this device/.test(words), `the demo claims more than it did: ${words}`);
    const live = await page.getByTestId("echo-live").innerText();
    check(live.includes("6 changes recorded"), `the screen reader heard: ${live}`);
    // Nothing reached this browser's storage or any server.
    const storageAfter = await page.evaluate(() => Object.keys(localStorage).sort().join(","));
    check(storageAfter === storageBefore, `the demo wrote to this browser: ${storageBefore} → ${storageAfter}`);
    check(!net.writes.some((w) => !w.includes("/_next/")), `writes left the tab: ${net.writes.join(", ")}`);
    check(net.external.length === 0, `requests tried to leave localhost: ${net.external.join(", ")}`);
    check(!net.all.some((r) => r.includes(":54321/")), "the demo reached the (mock) cloud");
    check(net.model.length === 0, "typing reached the model host");
    check((await page.evaluate(() => window.__gum)) === 0, "typing asked for the microphone");
    // Typed Echo needs its engine, and nothing of speech: no worker, no WebAssembly, no model.
    check(engineScripts.length > 0, "the check for Echo's engine never saw it load (the marker moved?)");
    check(!net.all.some((r) => r.includes("/echo-runtime/")) && (await page.evaluate(() => window.__workers.length)) === 0, "typing loaded the speech runtime");
    await shot(page, "echo-typed-recorded-desktop.png");
    void saved;
  });

  await scenario("the pages show what was recorded: the Library's page count, and the journal's Polity time", async () => {
    await page.getByTestId("echo-outcome").getByRole("link", { name: "Library" }).click();
    await workspace(page).waitFor({ state: "detached" });
    await page.waitForURL("**/books");
    const card = page.getByText(`${sample.spectrum.currentPage + 30} / ${sample.spectrum.totalPages} pp`);
    await card.waitFor({ timeout: 10_000 });
    // Echo reads what's there now: the Polity time it added is the "before" of the same words said again.
    await openEcho(page);
    await page.getByTestId("echo-start-over").click();
    await typeAndRead(page, "Today I studied two more hours of Polity");
    await settle(page);
    const [study] = await proposals(page);
    check(minutesOf(study.after) === sample.polityMinutes + 240, `the second time reads ${study.after}, not +2 h on the saved +2 h`);
    await clearEntry(page);
    await closeEcho(page);
  });

  await scenario("the same words said again soon are flagged, and can't be saved until marked a separate change", async () => {
    await openEcho(page);
    await typeAndRead(page, MANDATORY);
    // (The permission ended when Echo closed: asked again, declined, and the rest reviewed.)
    if (await page.getByTestId("echo-permission-health").count()) await page.getByTestId("echo-decline-health").click();
    await skipQuestions(page);
    await page.getByTestId("echo-repeat").waitFor();
    check(await page.getByTestId("echo-save").isDisabled(), "Save is pressable on an unconfirmed repeat");
    await shot(page, "echo-repeat-desktop.png");
    await page.getByTestId("echo-repeat-confirm").click();
    await waitFor("Save once it's said to be separate", async () => !(await page.getByTestId("echo-save").isDisabled()));
    await clearEntry(page);
  });

  await scenario("an edit takes the proposals away until it's read again; nothing prepared from the old words can be saved", async () => {
    await typeAndRead(page, "Studied two hours of Polity today");
    await settle(page);
    check((await proposals(page)).length === 1, "one change");
    // Back to the words: the review still stands until they change.
    await page.getByTestId("echo-edit-words-review").first().click();
    await page.getByTestId("echo-back-to-review").waitFor();
    const box = page.getByTestId("echo-transcript-text");
    await box.click();
    await page.keyboard.press("End");
    await page.keyboard.type(" and revised Parliament");
    await waitFor("the review gone", async () => (await page.getByTestId("echo-review").count()) === 0 && (await page.getByTestId("echo-back-to-review").count()) === 0);
    check((await page.getByTestId("echo-save").count()) === 0, "Save stayed after an edit");
    await page.getByTestId("echo-read").click();
    await waitFor("Echo's reading", () => reviewShown(page));
    await settle(page);
    await waitFor("two changes", async () => (await proposals(page)).length === 2);
    await clearEntry(page);
  });

  await scenario("which record? asked on its own, one question at a time; then remembered as a personal word, listed, and removed", async () => {
    await typeAndRead(page, "Revised Fedralism");
    const question = page.getByTestId("echo-question");
    await question.waitFor();
    check((await question.getAttribute("data-state")) === "ambiguous", `"Fedralism" is ${await question.getAttribute("data-state")}`);
    check(!(await page.getByTestId("echo-save").count()), "Save is offered while a question is open");
    await shot(page, "echo-question-desktop.png");
    await page.getByTestId("echo-options").getByRole("button", { name: "Federalism" }).click();
    await page.getByTestId("echo-review").waitFor();
    await waitFor("the answer applied", async () => (await proposals(page))[0]?.state === "valid");
    await page.getByTestId("echo-alias").waitFor();
    await shot(page, "echo-clarified-desktop.png");
    await page.getByTestId("echo-alias-remember").click();
    await page.getByTestId("echo-alias-confirm").waitFor();
    await page.getByTestId("echo-alias-confirm").click();
    await waitFor("the personal word saved", async () => (await page.getByTestId("echo-alias").getAttribute("data-phase")) === "saved");
    await page.getByTestId("echo-alias-dismiss").click();
    await clearEntry(page);
    // Now Echo knows it: no question.
    await typeAndRead(page, "Revised Fedralism");
    check(!(await page.getByTestId("echo-question").count()), "Echo asked again despite the personal word");
    check((await proposals(page))[0]?.state === "valid", "the personal word wasn't used");
    await clearEntry(page);
    await page.getByTestId("echo-settings-button").click();
    const words = page.getByTestId("echo-personal-words");
    await words.getByText("“Fedralism”").waitFor();
    await shot(page, "echo-settings-desktop.png");
    await words.getByRole("button", { name: "Remove “Fedralism”" }).click();
    await words.getByText("None yet.").waitFor();
    await page.getByTestId("echo-settings").getByRole("button", { name: "Back" }).click();
  });

  await scenario("the diary needs its own yes, and shows the exact words before anything is saved", async () => {
    const words = "Today felt calm and focused.";
    await typeAndRead(page, `Write in my diary: ${words}`);
    await page.getByTestId("echo-permission-diary").waitFor();
    check(!(await page.getByTestId("echo-diary-text").count()), "the diary's words were shown before permission");
    check(!(await page.getByTestId("echo-permission-diary").innerText()).includes(words), "the permission quoted the diary's words");
    await shot(page, "echo-diary-asks-desktop.png");
    // Not now first: the entry stays out, and still shows nothing of its words.
    await page.getByTestId("echo-decline-diary").click();
    await page.getByTestId("echo-review").waitFor();
    const [entry] = await proposals(page);
    check(entry.module === "diary" && entry.state === "invalid", `the diary entry is ${entry.state} before permission`);
    check(!(await page.getByTestId("echo-diary-text").count()), "the diary's words were shown before permission");
    check(!(await page.getByTestId("echo-save").count()), "a review with nothing to save offers Save");
    await page.getByTestId("echo-allow-diary").click();
    await page.getByTestId("echo-diary-text").waitFor();
    check((await page.getByTestId("echo-diary-text").innerText()).trim() === words, `the diary text shown: ${await page.getByTestId("echo-diary-text").innerText()}`);
    await shot(page, "echo-diary-desktop.png");
    await page.getByTestId("echo-save").click();
    await page.getByTestId("echo-outcome").waitFor();
    check((await page.getByTestId("echo-outcome-label").allInnerTexts()).join() === "Recorded in demo", "the diary entry isn't recorded in the demo");
    await page.getByTestId("echo-start-over").click();
    // The permissions were for that sitting: closing Echo takes them back.
    await closeEcho(page);
    await openEcho(page);
    await page.getByTestId("echo-settings-button").click();
    const switches = await page.getByTestId("echo-settings").getByRole("switch").evaluateAll((els) => els.map((e) => e.getAttribute("aria-checked")));
    check(switches.every((s) => s === "false"), `permissions survived closing: ${switches}`);
    await page.getByTestId("echo-settings").getByRole("button", { name: "Back" }).click();
  });

  await scenario("typed Hinglish and Hindi are read too (voice is English only)", async () => {
    // Polity has the first save's two more hours today, on top of the sample's (none on some weekdays).
    // "Two hours" against exactly two recorded is already recorded (the reconciliation agent's rule);
    // against any other amount Echo asks: added to it, or the day's total? Asked on its own, answered Add.
    const existing = sample.polityMinutes + 120;
    const settleStudy = async (label) => {
      if (existing === 120) {
        await page.getByTestId("echo-review").waitFor();
        const [p] = await proposals(page);
        check(p?.title.includes("Study time · Polity") && p.state === "noop" && p.text.includes("That's already recorded."), `${label}: ${JSON.stringify(p)}`);
        return;
      }
      await page.getByTestId("echo-question").waitFor();
      check((await page.getByTestId("echo-question").innerText()).includes("Study time"), `${label}: the question isn't about study time`);
      await page.getByTestId("echo-options").getByRole("button", { name: /^Add 2 h/ }).click();
      await page.getByTestId("echo-review").waitFor();
      await waitFor(`${label} answered`, async () => (await proposals(page))[0]?.state === "valid");
      const [p] = await proposals(page);
      check(p.title.includes("Study time · Polity"), `${label}: ${JSON.stringify(p)}`);
      check(p.state === "valid" && minutesOf(p.after) === existing + 120, `${label}: ${JSON.stringify(p)}`);
    };
    await typeAndRead(page, "aaj maine do ghante polity padhi");
    await settleStudy("Hinglish");
    await clearEntry(page);
    await typeAndRead(page, "मैंने आज दो घंटे पॉलिटी पढ़ी");
    await settleStudy("Hindi");
    await shot(page, "echo-typed-hindi-desktop.png");
    await clearEntry(page);
  });

  await scenario("an approval lasts fifteen minutes: after that, Save gives way to Prepare again", async () => {
    // (Parliament was revised in the save above, so saying it again changes nothing: another topic.)
    await typeAndRead(page, "Revised Judiciary");
    check(!(await page.getByTestId("echo-save").isDisabled()), "Save isn't pressable");
    await page.evaluate(() => window.__e2eAdvance(16 * 60_000));
    // The page is shown again (the check also runs on visibility), as a tab coming back would be.
    await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
    await page.getByTestId("echo-prepare-again").waitFor();
    check(!(await page.getByTestId("echo-save").count()), "Save is still there after the approval expired");
    await shot(page, "echo-expired-desktop.png");
    check((await page.getByTestId("echo-expiry").innerText()).includes("Your review needs refreshing before it can be saved."), "the expiry isn't explained");
    await page.getByTestId("echo-prepare-again").click();
    await page.getByTestId("echo-save").waitFor();
    await clearEntry(page);
    await closeEcho(page);
  });

  check(!errors.length, `page errors: ${errors.join(" | ")}`);
  return { ctx, page, net };
}

/* ── Focus Mode and Echo, side by side ──────────────────────────── */

async function focusScenarios(page) {
  const focusItem = (p) => p.getByTestId("wheel-focus");
  const focusWorkspace = (p) => p.getByRole("dialog", { name: "Focus Mode" });
  let subject = "";
  await scenario("with a Focus session running, Echo says so, saves without touching it, and the session keeps running", async () => {
    await openWheel(page, focusItem);
    await focusItem(page).click();
    await focusWorkspace(page).waitFor();
    await page.getByTestId("focus-mode-countdown").click();
    await page.getByRole("button", { name: "15 min", exact: true }).click();
    const select = page.getByTestId("focus-subject");
    if (!(await select.inputValue())) await select.selectOption({ index: 1 });
    subject = (await select.evaluate((el) => el.selectedOptions[0]?.textContent ?? "")).trim();
    await page.getByTestId("focus-start").click();
    await page.getByTestId("focus-digits").waitFor();
    await page.getByTestId("focus-minimize").click();
    await focusWorkspace(page).waitFor({ state: "detached" });
    await page.getByTestId("focus-minimized").waitFor();
    await openEcho(page);
    await page.getByTestId("echo-focus-note").waitFor();
    await typeAndRead(page, "Revised DPSP");
    await settle(page);
    await page.getByTestId("echo-save").click();
    await page.getByTestId("echo-outcome").waitFor();
    await shot(page, "echo-with-focus-desktop.png");
    await page.getByTestId("echo-start-over").click();
    await closeEcho(page);
    // Still running, in its pill, and the same session when opened.
    await page.getByTestId("focus-minimized").waitFor();
    await openWheel(page, focusItem);
    await focusItem(page).click();
    await focusWorkspace(page).waitFor();
    await page.getByTestId("focus-digits").waitFor();
    check(!(await page.getByTestId("focus-setup").count()), "the Focus session ended");
  });

  await scenario("minutes Focus added to the journal are pointed out when Echo would add study to the same day and subject", async () => {
    await page.evaluate(() => window.__e2eAdvance(6 * 60_000));
    await sleep(1300);
    await page.getByTestId("focus-finish").click();
    await page.getByTestId("focus-summary").waitFor();
    await page.getByTestId("focus-credit-confirm").click();
    await waitFor("the demo credit", async () => (await page.getByTestId("focus-summary").getAttribute("data-credit")) === "applied");
    await page.keyboard.press("Escape");
    await focusWorkspace(page).waitFor({ state: "detached" });
    await openEcho(page);
    await typeAndRead(page, `Studied 30 minutes more of ${subject} today`);
    // The day already has time for the subject (Focus's): if Echo asks whether to add or replace, add.
    await settle(page, /^Add 30 min/);
    const overlap = page.getByTestId("echo-focus-overlap");
    await overlap.waitFor();
    const said = await overlap.innerText();
    // ONE ECHO: a question, not a note (Phase 03, docs/continuity/03-ux.md): additional study, or the same session.
    check(/Was this 30-minute session additional to your Focus session today, or the same session\?/.test(said) && /Focus already recorded \d+ min of this subject today\./.test(said), `the overlap question: ${said}`);
    // The question never removes the change by itself: it's still there to keep or leave out, and Confirm waits for the answer.
    check((await proposals(page))[0]?.state === "valid", "the overlapping change was dropped rather than left to the person");
    check(await page.getByTestId("echo-save").isDisabled(), "Confirm before the Focus question is answered");
    await shot(page, "echo-focus-overlap-desktop.png");
    await page.getByTestId("echo-overlap-additional").click();
    check(!(await page.getByTestId("echo-save").isDisabled()), "Confirm once it is additional study");
    await page.getByTestId("echo-overlap-same").click();
    check(!(await page.getByTestId("echo-proposal-check").first().isChecked()), "Already recorded leaves the change out");
    await clearEntry(page);
    await closeEcho(page);
  });
}

/* ── the whole journey, in one sitting (Phase 06 acceptance) ────── */

async function journeyScenario(browser) {
  await scenario("the journey: Focus runs, Echo records a corrected compound entry, Focus credits once, and repeating changes nothing twice", async () => {
    const { ctx, net } = await newContext(browser, { viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    await enterDemo(page);
    const focusItem = (p) => p.getByTestId("wheel-focus");
    const focusWs = (p) => p.getByRole("dialog", { name: "Focus Mode" });
    // 1–6: Focus, a 15-minute countdown on Polity, paused, resumed, minimized.
    await openWheel(page, focusItem);
    await focusItem(page).click();
    await focusWs(page).waitFor();
    await page.getByTestId("focus-mode-countdown").click();
    await page.getByRole("button", { name: "15 min", exact: true }).click();
    await page.getByTestId("focus-subject").selectOption("polity");
    await page.getByTestId("focus-start").click();
    await page.getByTestId("focus-digits").waitFor();
    await page.getByTestId("focus-pause").click();
    await page.getByTestId("focus-resume").click();
    await page.getByTestId("focus-minimize").click();
    await page.getByTestId("focus-minimized").waitFor();
    // 7–10: Echo, typed, then the words corrected (three hours → two) before reading.
    await openEcho(page);
    await typeAndRead(page, MANDATORY.replace("two more hours", "three more hours"));
    // Back to the words from the review, and corrected there.
    await page.getByTestId("echo-edit-words-review").first().click();
    const box = page.getByTestId("echo-transcript-text");
    await box.fill(MANDATORY);
    await waitFor("the review gone after the edit", async () => (await page.getByTestId("echo-review").count()) === 0 && !(await page.locator('[data-testid^="echo-permission-"]').count()));
    await page.getByTestId("echo-read").click();
    await waitFor("Echo's reading", () => reviewShown(page));
    // 11–14: resolved against the records; what's missing is asked (health readings), and answered.
    await page.getByTestId("echo-allow-health").click();
    await page.getByTestId("echo-review").waitFor();
    await waitFor("six ready", async () => (await proposals(page)).filter((p) => p.state === "valid").length === 6);
    await shot(page, "journey-review-desktop.png");
    // 15–18: all six selected, one Save, recorded in the demo.
    await page.getByTestId("echo-save").click();
    await page.getByTestId("echo-outcome").waitFor();
    check((await page.getByTestId("echo-outcome-label").allInnerTexts()).every((l) => l === "Recorded in demo"), "not every change was recorded in the demo");
    await shot(page, "journey-recorded-desktop.png");
    await page.getByTestId("echo-start-over").click();
    await closeEcho(page);
    // 19–22: back to the same Focus session; it ends at its deadline and is credited once.
    await page.getByTestId("focus-minimized").click();
    await focusWs(page).waitFor();
    await page.evaluate(() => window.__e2eAdvance(16 * 60_000));
    await sleep(1500);
    // The countdown stopped counting at its deadline; Finish closes it, if the summary isn't up already.
    if (!(await page.getByTestId("focus-summary").count()) && (await page.getByTestId("focus-finish").count())) await page.getByTestId("focus-finish").click();
    await page.getByTestId("focus-summary").waitFor({ timeout: 20_000 });
    const focused = await page.getByTestId("focus-summary-focused").innerText().catch(() => "");
    check(!/1[6-9] min|[2-9]\d min/.test(focused), `the countdown credited more than its 15 minutes: ${focused}`);
    await page.getByTestId("focus-credit-confirm").click();
    await waitFor("the credit", async () => (await page.getByTestId("focus-summary").getAttribute("data-credit")) === "applied");
    check(!(await page.getByTestId("focus-credit-confirm").count()), "the credit can be confirmed a second time");
    await shot(page, "journey-focus-credited-desktop.png");
    await page.keyboard.press("Escape");
    await focusWs(page).waitFor({ state: "detached" });
    // 25–26: the same words again: what's already there is "already recorded"; what would add again needs a separate yes.
    await openEcho(page);
    await typeAndRead(page, MANDATORY);
    if (await page.getByTestId("echo-allow-health").count()) await page.getByTestId("echo-allow-health").click();
    await waitFor("the review or a question", async () => (await page.getByTestId("echo-review").count()) || (await page.getByTestId("echo-question").count()));
    // What Echo can't settle alone is asked one at a time; left out here, so the review shows everything else.
    await skipQuestions(page);
    await page.getByTestId("echo-review").waitFor();
    // (The page's clock moved on 16 minutes for the countdown, past the ten in which the same words are
    // flagged as said twice: that flag is tested above. Here, what's already there can't be added again.)
    const again = await proposals(page);
    const noop = again.filter((p) => p.state === "noop");
    check(noop.length >= 3, `the repeat isn't 'already recorded' where it should be: ${JSON.stringify(again.map((p) => [p.title, p.state]))}`);
    // Only amounts said as more ("two more hours", "another litre", "thirty more pages") can be new again, and only with a press of Save.
    check(again.filter((p) => p.state === "valid").every((p) => ["journal", "life", "library"].includes(p.module) && !/Topics completed|Revision/.test(p.title)), `a completion or revision would apply twice: ${JSON.stringify(again.map((p) => [p.title, p.state]))}`);
    await shot(page, "journey-repeat-refused-desktop.png");
    await clearEntry(page);
    await closeEcho(page);
    // 24: a reload ends the demo's sitting: its records are the sample again, so nothing carries over to repeat.
    await page.reload();
    await plus(page).waitFor({ timeout: 30_000 });
    check(!(await page.getByTestId("focus-minimized").count()), "a demo Focus session survived the reload");
    check(net.external.length === 0 && !net.all.some((r) => r.includes(":54321/")), "the journey reached outside the tab");
    await ctx.close();
  });
}

/* ── screenshots: every theme, every width ─────────────────────── */

const THEMES = ["Lavender", "Light", "Dark", "Crimson Liquid Glass"];
const WIDTHS = [320, 375, 390, 430, 768, 1024, 1440, 1920];
const heightOf = (w) => (w < 600 ? 844 : w < 1200 ? 1024 : w < 1600 ? 900 : 1080);

async function themeShots(page) {
  await scenario("every theme at every width: the review fits, nothing scrolls sideways, the Save stays in reach", async () => {
    for (const theme of THEMES) {
      await page.setViewportSize({ width: 1440, height: 900 });
      // A fresh demo each time, so the sample's records are as the mandatory sentence first finds them.
      await enterDemo(page);
      await page.getByRole("button", { name: "Appearance" }).first().click();
      const dialog = page.getByRole("dialog", { name: "Appearance" });
      await dialog.waitFor();
      await dialog.getByRole("radiogroup", { name: "Theme" }).getByRole("radio", { name: new RegExp(`^${theme}`) }).click();
      await sleep(500);
      await page.keyboard.press("Escape");
      await dialog.waitFor({ state: "detached" });
      await openEcho(page);
      if (!(await page.getByTestId("echo-review").count())) {
        await typeAndRead(page, MANDATORY);
        await settle(page);
        await waitFor("six ready", async () => (await proposals(page)).filter((p) => p.state === "valid").length === 6);
      }
      for (const width of WIDTHS) {
        await page.setViewportSize({ width, height: heightOf(width) });
        await sleep(250);
        const fit = await page.evaluate(() => {
          const dialog = document.querySelector('[role="dialog"]');
          const r = dialog.getBoundingClientRect();
          // A box that scrolls sideways (text cut short with an ellipsis on purpose doesn't count).
          const sideways = [...dialog.querySelectorAll("*")].some((el) => {
            const s = getComputedStyle(el);
            // (Screen-reader-only text is clipped to a pixel on purpose.)
            return el.clientWidth > 1 && el.scrollWidth > el.clientWidth + 1 && s.overflowX !== "visible" && s.textOverflow !== "ellipsis" && !el.matches("textarea");
          });
          const save = document.querySelector("[data-testid=echo-save]")?.getBoundingClientRect();
          return { left: r.left, right: r.right, vw: window.innerWidth, sideways, save: save ? { w: save.width, h: save.height } : null, doc: document.documentElement.scrollWidth };
        });
        check(fit.left >= -0.5 && fit.right <= fit.vw + 0.5 && fit.doc <= fit.vw + 1, `${theme} ${width}: the workspace overflows ${JSON.stringify(fit)}`);
        check(!fit.sideways, `${theme} ${width}: something in the workspace scrolls sideways`);
        check(fit.save && fit.save.h >= 40, `${theme} ${width}: the Save button is ${JSON.stringify(fit.save)}`);
        await shot(page, `echo-review-${theme.toLowerCase().replace(/ /g, "-")}-${width}.jpg`);
      }
      await page.setViewportSize({ width: 1440, height: 900 });
      await closeEcho(page);
    }
  });
}

/* ── voice: the model, the microphone, recognition ──────────────── */

async function voiceScenarios() {
  const clip = fakeInput("dev-001");
  const browser = await chromium.launch({ args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", `--use-file-for-fake-audio-capture=${clip.file}`] });
  try {
    const { ctx, net } = await newContext(browser, { viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await enterDemo(page);

    await scenario("voice: the model's exact size comes first, and nothing downloads until Download is pressed", async () => {
      await openEcho(page);
      await page.getByTestId("echo-choose-voice").click();
      await page.getByTestId("echo-model-offer").waitFor({ timeout: 20_000 });
      // The size at a glance, then every fact under More information.
      check((await page.getByTestId("echo-model-offer").innerText()).includes(`${(downloadSize(MODEL) / 1e6).toFixed(1)} MB`), "the download size isn't shown at a glance");
      await shot(page, "echo-voice-offer-desktop.png");
      await page.getByTestId("echo-model-offer").getByRole("button", { name: "More information" }).click();
      await page.getByTestId("echo-model-size").waitFor();
      const size = await page.getByTestId("echo-model-size").innerText();
      const bytes = downloadSize(MODEL);
      check(size.includes(`${(bytes / 1e6).toFixed(1)} MB`) && size.includes(bytes.toLocaleString("en-IN")), `the size shown: ${size}`);
      check((await page.getByTestId("echo-model-name").innerText()).includes("Apache-2.0"), "the licence isn't named");
      await sleep(800);
      check(net.model.length === 0, `the model host was reached before Download: ${net.model.join(", ")}`);
      check((await page.evaluate(() => window.__gum)) === 0, "choosing voice asked for the microphone");
      await shot(page, "echo-voice-offer-details-desktop.png");
    });

    await scenario("Download fetches the five files from the model host in the download worker, checks each, then starts the model", async () => {
      await page.getByTestId("echo-install").click();
      await page.getByTestId("echo-installing").waitFor();
      await shot(page, "echo-voice-downloading-desktop.png");
      await waitFor("voice ready", async () => (await ws(page).getAttribute("data-engine")) === "ready", 300_000);
      const files = [...new Set(net.model.map((u) => u.split("/").pop()))].sort();
      check(files.length === 5 && MODEL.files.every((f) => files.includes(f.path.split("/").pop())), `downloaded: ${files.join(", ")}`);
      const workers = await page.evaluate(() => window.__workers);
      check(workers.some((w) => /\/echo-runtime\/[0-9a-f]{12}\/install\.js$/.test(w)) && workers.some((w) => /\/transcribe-(wasm|webgpu)\.js$/.test(w)), `workers: ${workers.join(", ")}`);
      check((await page.getByTestId("echo-voice-status").innerText()) === "Ready", "voice isn't ready");
      // Ready after a download in this sitting: it says so, and waits for the press.
      check((await page.locator("[data-stage-heading]").innerText()) === "Voice is ready", "the ready screen doesn't say voice is ready");
      check((await page.getByTestId("echo-orb-label").innerText()) === "Start recording", "the orb doesn't offer to start recording");
      check((await page.evaluate(() => window.__gum)) === 0, "the download asked for the microphone");
      await shot(page, "echo-voice-ready-desktop.png");
    });

    await scenario("recording: the orb follows the real level, the indicator says the microphone is on, and Stop transcribes on this device", async () => {
      await page.getByTestId("echo-orb").click();
      await waitFor("recording", async () => (await voiceState(page)) === "recording");
      await waitFor("the microphone on", async () => (await page.getByTestId("echo-mic-indicator").getAttribute("data-on")) === "true");
      const levels = [];
      const until = Date.now() + (clip.seconds + 1) * 1000;
      while (Date.now() < until) {
        levels.push(Number(await page.getByTestId("echo-orb").evaluate((el) => el.style.getPropertyValue("--level") || "0")));
        if (levels.length === 8) await shot(page, "echo-voice-recording-desktop.png");
        await sleep(200);
      }
      check(Math.max(...levels) > 0.3, `the orb never moved with the voice: ${levels.map((x) => x.toFixed(2)).join(" ")}`);
      check(levels[levels.length - 1] < 0.2, "the orb kept moving in the silence after the clip");
      check((await liveTracks(page)) === 1, "no live microphone track while recording");
      await page.getByTestId("echo-stop").click();
      await waitFor("the transcript", async () => (await voiceState(page)) === "review", 120_000);
      check((await liveTracks(page)) === 0, "the microphone stayed on after Stop");
      const text = await page.getByTestId("echo-transcript-text").inputValue();
      check(/two more hours of polity/i.test(text), `heard: ${text}`);
      check(net.external.length === 0, `requests tried to leave localhost: ${net.external.join(", ")}`);
      check((await page.locator("[data-stage-heading]").innerText()) === "Did I get that right?", "the transcript isn't asked about");
      await shot(page, "echo-voice-transcript-desktop.png");
      await page.getByTestId("echo-read").click();
      await waitFor("Echo's reading", () => reviewShown(page));
      await settle(page);
      const [p] = await proposals(page);
      check(p?.state === "valid" && p.title.includes("Study time") && p.text.includes("Yesterday"), `the change from speech: ${JSON.stringify(p)}`);
      await shot(page, "echo-voice-review-desktop.png");
      await clearEntry(page);
    });

    const recording = async () => {
      await page.getByTestId("echo-orb").click();
      await waitFor("recording", async () => (await voiceState(page)) === "recording" && (await liveTracks(page)) === 1);
    };

    await scenario("pause releases the microphone and resume asks again; cancel keeps nothing", async () => {
      await recording();
      await page.getByTestId("echo-pause").click();
      await waitFor("paused", async () => (await voiceState(page)) === "paused");
      check((await liveTracks(page)) === 0, "the microphone stayed on while paused");
      await page.getByTestId("echo-resume").click();
      await waitFor("recording again", async () => (await voiceState(page)) === "recording" && (await liveTracks(page)) === 1);
      await page.getByTestId("echo-cancel-recording").click();
      await waitFor("cancelled", async () => (await voiceState(page)) === "idle");
      check((await liveTracks(page)) === 0, "the microphone stayed on after Cancel");
      check(!(await page.getByTestId("echo-transcript").count()), "a cancelled recording left a transcript");
    });

    await scenario("closing Echo, another page, a hidden page and pagehide each turn the microphone off", async () => {
      // Closing.
      await recording();
      await page.keyboard.press("Escape");
      await workspace(page).waitFor({ state: "detached" });
      check((await liveTracks(page)) === 0, "the microphone stayed on after closing Echo");
      await openEcho(page);
      check((await voiceState(page)) === "idle", "the recording survived closing");
      // Another page.
      await recording();
      await page.evaluate(() => document.querySelector('a[href="/journal"]')?.click());
      await workspace(page).waitFor({ state: "detached" });
      await page.waitForURL("**/journal");
      check((await liveTracks(page)) === 0, "the microphone stayed on after another page opened");
      // Hidden: paused, and it says why.
      await openEcho(page);
      await recording();
      await page.evaluate(() => {
        Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "hidden" });
        document.dispatchEvent(new Event("visibilitychange"));
      });
      await waitFor("paused by hiding", async () => (await voiceState(page)) === "paused");
      check((await liveTracks(page)) === 0, "the microphone stayed on in a hidden page");
      check((await page.getByTestId("echo-voice").innerText()).includes("The page was hidden"), "the pause doesn't say why");
      await page.evaluate(() => {
        delete document.visibilityState;
        document.dispatchEvent(new Event("visibilitychange"));
      });
      await page.getByTestId("echo-cancel-recording").click();
      // Pagehide: gone.
      await recording();
      await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent("pagehide", { persisted: true })));
      await waitFor("cancelled by pagehide", async () => (await voiceState(page)) === "idle");
      check((await liveTracks(page)) === 0, "the microphone stayed on after pagehide");
      check(net.external.length === 0, `requests tried to leave localhost: ${net.external.join(", ")}`);
    });

    await scenario("settings: the stored model is checked file by file, and removed on request", async () => {
      await page.getByTestId("echo-settings-button").click();
      await page.getByTestId("echo-model-check").click();
      await waitFor("the check", async () => (await page.getByTestId("echo-live").innerText()).includes("Every stored file matches"), 60_000);
      await page.getByTestId("echo-model-remove").click();
      await waitFor("removed", async () => (await page.getByTestId("echo-live").innerText()).includes("removed from this browser"), 30_000);
      await page.getByTestId("echo-settings").getByRole("button", { name: "Back" }).click();
      await page.getByTestId("echo-model-offer").waitFor();
      const caches = await page.evaluate(async () => {
        const out = [];
        for (const name of await caches.keys()) out.push(`${name}:${(await (await caches.open(name)).keys()).length}`);
        return out;
      });
      // Echo's own cache only (the others are the app's offline shell).
      const echo = caches.filter((c) => c.startsWith("echo-"));
      check(echo.length > 0 && echo.every((c) => c.endsWith(":0")), `model files left in Cache Storage: ${caches.join(", ")}`);
    });
    check(!errors.length, `page errors: ${errors.join(" | ")}`);
    await ctx.close();

    await scenario("a refused microphone says so, and typing still works", async () => {
      const { ctx: denied } = await newContext(browser, { viewport: { width: 1440, height: 900 } }, { denyMicrophone: true });
      const p = await denied.newPage();
      await enterDemo(p);
      await openEcho(p);
      await p.getByTestId("echo-choose-voice").click();
      await p.getByTestId("echo-install").click();
      await waitFor("voice ready", async () => (await ws(p).getAttribute("data-engine")) === "ready", 300_000);
      await p.getByTestId("echo-orb").click();
      const err = p.getByTestId("echo-voice").getByTestId("echo-error");
      await err.waitFor();
      check((await err.getAttribute("data-code")) === "permission_denied", `the error: ${await err.getAttribute("data-code")}`);
      check((await err.innerText()).includes("wasn't allowed"), "it doesn't say the microphone wasn't allowed");
      await shot(p, "echo-voice-refused-desktop.png");
      await err.getByRole("button", { name: "Type instead" }).click();
      await typeAndRead(p, "Revised Parliament");
      check((await proposals(p)).length === 1, "typing didn't work after a refusal");
      await denied.close();
    });

    await scenario("a file that fails its SHA-256 is thrown away, and the download says so", async () => {
      const { ctx: spoilt } = await newContext(browser, { viewport: { width: 1440, height: 900 } }, { spoil: "config.json" });
      const p = await spoilt.newPage();
      await enterDemo(p);
      await openEcho(p);
      await p.getByTestId("echo-choose-voice").click();
      await p.getByTestId("echo-install").click();
      const err = p.getByTestId("echo-install-error");
      await err.waitFor({ timeout: 120_000 });
      check((await err.getAttribute("data-code")) === "integrity_mismatch", `the error: ${await err.getAttribute("data-code")}`);
      check((await ws(p).getAttribute("data-engine")) === "install_failed", "it went on after a bad file");
      await shot(p, "echo-voice-integrity-desktop.png");
      await spoilt.close();
    });

    if (SHOTS) {
      await scenario("phones: the orb, recording, and the review fit a 390-pixel screen", async () => {
        const { ctx: phone } = await newContext(browser, { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
        const p = await phone.newPage();
        await enterDemo(p);
        await openEcho(p);
        await shot(p, "echo-first-use-phone.png");
        await p.getByTestId("echo-choose-voice").click();
        await p.getByTestId("echo-model-offer").waitFor({ timeout: 20_000 });
        await shot(p, "echo-voice-offer-phone.png");
        await p.getByTestId("echo-install").click();
        await waitFor("voice ready", async () => (await ws(p).getAttribute("data-engine")) === "ready", 300_000);
        await shot(p, "echo-voice-ready-phone.png");
        await p.getByTestId("echo-orb").tap();
        await waitFor("recording", async () => (await voiceState(p)) === "recording");
        await sleep(1500);
        await shot(p, "echo-voice-recording-phone.png");
        await p.getByTestId("echo-stop").tap();
        await waitFor("the transcript", async () => (await voiceState(p)) === "review", 120_000);
        await p.getByTestId("echo-read").tap();
        await waitFor("Echo's reading", () => reviewShown(p));
        await settle(p);
        await shot(p, "echo-voice-review-phone.png");
        await phone.close();
      });
    }
  } finally {
    await browser.close();
  }
}

/* ── a signed-in account: no Echo ───────────────────────────────── */

async function signUpApi(name, email) {
  const res = await fetch(`${MOCK}/auth/v1/signup`, {
    method: "POST",
    headers: { "content-type": "application/json", apikey: ANON },
    body: JSON.stringify({ email, password: PASSWORD, data: { name } }),
  });
  const j = await res.json();
  check(res.ok && j.access_token, `couldn't sign up ${email}: ${JSON.stringify(j)}`);
  return { name, email };
}

async function signInUi(page, who) {
  await page.goto(`${APP}/login?next=%2Fdashboard`);
  await page.getByLabel("Email").fill(who.email);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  const field = page.getByLabel("What should we call you?");
  if (await field.waitFor({ timeout: 10_000 }).then(() => true, () => false)) {
    if (!(await field.inputValue())) await field.fill(who.name);
    await page.getByRole("button", { name: "Continue" }).click();
    await page.getByText("Which attempt are you preparing for?").waitFor();
    await page.getByRole("button", { name: "Continue" }).click();
    await page.getByRole("button", { name: "Start my chronicle" }).click();
  }
  const prompt = page.getByTestId("sleep-prompt");
  if (await prompt.waitFor({ timeout: 4000 }).then(() => true, () => false)) {
    await prompt.getByRole("button", { name: "Skip for today" }).click();
    await prompt.waitFor({ state: "detached" });
  }
  await page.getByRole("button", { name: /^Account:/ }).waitFor({ timeout: 30_000 });
  await plus(page).waitFor();
}

async function accountScenarios(browser) {
  await scenario("a signed-in account gets no Echo: the left sector is empty, and no speech runtime, worker or microphone is touched", async () => {
    const student = await signUpApi("Meera Nair", `echo-student-${RUN}@example.com`);
    const { ctx, net } = await newContext(browser, { viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    await signInUi(page, student);
    await openWheel(page, (p) => p.getByTestId("wheel-log-entry"));
    check(!(await echoItem(page).count()), "Echo is offered to a signed-in account");
    const positions = await wheel(page).getByRole("menuitem").evaluateAll((els) => els.map((e) => e.getAttribute("data-wheel-position")));
    check(!positions.includes("left"), `the left sector holds a control: ${positions}`);
    await shot(page, "account-wheel-no-echo.png", wheel(page));
    await page.keyboard.press("Escape");
    check(!net.all.some((r) => r.includes("/echo-runtime/")), "the speech runtime loaded for an account");
    check((await page.evaluate(() => window.__gum + window.__workers.filter((w) => w.includes("echo")).length)) === 0, "Echo asked for something");
    await ctx.close();
  });
}

/* ── a build with Echo off ─────────────────────────────────────── */

async function offScenarios(browser) {
  await scenario("built with Echo off: the demo's left sector is empty, no runtime was built, and the microphone is allowed nowhere", async () => {
    const { ctx } = await newContext(browser, { viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    const res = await page.goto(`${APP}/demo`);
    const policy = res.headers()["permissions-policy"] ?? "";
    check(policy.includes("microphone=()"), `Permissions-Policy: ${policy}`);
    await page.getByRole("button", { name: /Start the demo/ }).first().click();
    await plus(page).waitFor({ timeout: 30_000 });
    await openWheel(page, (p) => p.getByTestId("wheel-log-entry"));
    check(!(await echoItem(page).count()), "Echo is in the wheel of a build with Echo off");
    check(!existsSync(join(root, "public/echo-runtime")) || !execFileSync("ls", [join(root, "public/echo-runtime")], { encoding: "utf8" }).trim(), "a runtime was built with Echo off");
    await ctx.close();
  });
}

async function voiceOffScenarios(browser) {
  await scenario("built with voice off: Echo still opens and types, offers no voice, ships no runtime, and allows the microphone nowhere", async () => {
    const { ctx, net } = await newContext(browser, { viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    const res = await page.goto(`${APP}/demo`);
    const policy = res.headers()["permissions-policy"] ?? "";
    check(policy.includes("microphone=()"), `Permissions-Policy: ${policy}`);
    await page.getByRole("button", { name: /Start the demo/ }).first().click();
    await plus(page).waitFor({ timeout: 30_000 });
    await sleep(800);
    await openEcho(page);
    await page.getByTestId("echo-voice-off").waitFor();
    check(!(await page.getByTestId("echo-choose-voice").count()), "voice is offered in a build with voice off");
    await typeAndRead(page, "Revised Parliament");
    check((await proposals(page)).length === 1, "typed Echo doesn't work with voice off");
    check(!(await page.getByRole("group", { name: "How to tell Echo" }).getByRole("button", { name: "Speak" }).count()), "the Speak switch is there with voice off");
    check(!existsSync(join(root, "public/echo-runtime")) || !execFileSync("ls", [join(root, "public/echo-runtime")], { encoding: "utf8" }).trim(), "a runtime was built with voice off");
    check(!net.all.some((r) => r.includes("/echo-runtime/")) && (await page.evaluate(() => window.__gum)) === 0, "voice parts loaded with voice off");
    await shot(page, "echo-voice-off-desktop.png");
    await ctx.close();
  });
}

async function main() {
  if (!OFF && !VOICE_OFF && !HAVE_MODEL) {
    console.error(`Missing ${MODEL.id}. Run: npm run echo:models -- --model ${MODEL.id}`);
    process.exit(1);
  }
  console.log("Starting the mock Supabase…");
  await start("node", ["scripts/mock-supabase.mjs"], "Mock Supabase on");
  if (!process.argv.includes("--no-build")) {
    console.log(`Building the app against it${OFF ? " with Echo off" : ""} (a minute or two)…`);
    if (OFF || VOICE_OFF) execFileSync("rm", ["-rf", join(root, "public/echo-runtime")]);
    execFileSync("npx", ["next", "build"], { cwd: root, env, stdio: "ignore" });
  }
  await start(process.execPath, ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", "3100"], "Ready");
  const browser = await chromium.launch();
  try {
    if (OFF) await offScenarios(browser);
    else if (VOICE_OFF) await voiceOffScenarios(browser);
    else {
      const { ctx, page } = await demoScenarios(browser);
      await focusScenarios(page);
      await journeyScenario(browser);
      if (SHOTS) await themeShots(page);
      await ctx.close();
      await voiceScenarios();
      await accountScenarios(browser);
    }
    for (const [name, engine] of [["Firefox", firefox], ["WebKit", webkit]]) {
      const other = await engine.launch().catch((e) => ({ error: String(e.message).includes("missing dependencies") ? "the host is missing its system libraries" : "it isn't installed" }));
      if ("error" in other) {
        console.log(`(${name} can't start here: ${other.error}. Not run.)`);
        continue;
      }
      await other.close();
      console.log(`(${name} starts here, but this suite runs its scenarios in Chromium only.)`);
    }
    console.log(`\nAll ${passed} scenarios passed.`);
  } catch (e) {
    console.log("✗");
    console.error(`\n${e.stack ?? e}`);
    try {
      const pages = browser.contexts().flatMap((c) => c.pages());
      if (pages[0]) await pages[pages.length - 1].screenshot({ path: join(WORK, "echo-e2e-failure.png") });
    } catch {}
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
