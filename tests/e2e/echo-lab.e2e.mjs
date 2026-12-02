#!/usr/bin/env node
/**
 * The Echo developer lab in a real browser: Chromium, with its fake
 * microphone playing committed synthetic clips (tests/e2e/fixtures/echo-audio),
 * real local recognition (onnxruntime-web, WebAssembly) and the nine agents on
 * synthetic accounts. Every request leaving localhost is blocked and recorded.
 *
 *     npx playwright install chromium                      # once
 *     npm run echo:models -- --model whisper-base-int8     # once (and whisper-small-int8, whisper-tiny-int8)
 *     npm run test:e2e:echo-lab                            # add -- --screenshots to refresh docs/echo/evidence
 *
 * Nothing here touches a real account, a real cloud or the internet.
 */
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { decodeWav, encodeWav } from "../../src/lib/echo/speech/audio.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const PORT = 4173;
const LAB = `http://localhost:${PORT}`;
const SHOTS = process.argv.includes("--screenshots");
const EVIDENCE = join(root, "docs/echo/evidence");
const WORK = join(root, ".echo-cache/e2e");
mkdirSync(WORK, { recursive: true });

for (const m of ["whisper-base-int8", "whisper-small-int8", "whisper-tiny-int8"]) {
  if (!existsSync(join(root, ".echo-cache/models", m, "onnx"))) {
    console.error(`Missing ${m}. Run: npm run echo:models -- --model ${m}`);
    process.exit(1);
  }
}

/* ── fake microphone input: the clip once, then silence ─────────── */

function fakeInput(name) {
  const { samples, sampleRate } = decodeWav(new Uint8Array(readFileSync(join(root, "tests/e2e/fixtures/echo-audio", `${name}.wav`))));
  const lead = Math.round(0.5 * sampleRate);
  const out = new Float32Array(lead + samples.length + 25 * sampleRate);
  out.set(samples, lead);
  const file = join(WORK, `${name}-fake-mic.wav`);
  writeFileSync(file, encodeWav(out, sampleRate));
  return { file, seconds: samples.length / sampleRate + 1.6 };
}

/* ── the lab server ────────────────────────────────────────────── */

const server = spawn("node", ["scripts/echo-lab.mjs", "--port", String(PORT)], { cwd: root, stdio: ["ignore", "pipe", "pipe"] });
await new Promise((resolve, reject) => {
  let out = "";
  server.stdout.on("data", (d) => {
    out += d;
    if (out.includes("Echo lab:")) resolve();
  });
  server.stderr.on("data", (d) => (out += d));
  server.on("exit", (code) => reject(new Error(`lab server exited (${code}): ${out}`)));
});

const profile = mkdtempSync(join(tmpdir(), "echo-lab-profile-"));
const requests = [];
let context = null;

async function open(clip, { denyMicrophone = false } = {}) {
  await context?.close();
  const input = clip ? fakeInput(clip) : null;
  context = await chromium.launchPersistentContext(profile, {
    headless: true,
    viewport: { width: 1280, height: 900 },
    args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", ...(input ? [`--use-file-for-fake-audio-capture=${input.file}`] : [])],
  });
  context.on("request", (r) => requests.push({ method: r.method(), url: r.url(), body: r.postDataBuffer()?.length ?? 0 }));
  await context.route("**/*", (route) => {
    const u = new URL(route.request().url());
    return u.hostname === "localhost" || u.hostname === "127.0.0.1" ? route.continue() : route.abort();
  });
  await context.addInitScript((deny) => {
    window.__gum = 0;
    const md = navigator.mediaDevices;
    if (!md?.getUserMedia) return;
    const original = md.getUserMedia.bind(md);
    md.getUserMedia = (constraints) => {
      window.__gum++;
      window.__gumConstraints = JSON.stringify(constraints);
      if (deny) return Promise.reject(new DOMException("Permission denied", "NotAllowedError"));
      return original(constraints);
    };
  }, denyMicrophone);
  const page = context.pages()[0] ?? (await context.newPage());
  page.on("pageerror", (e) => console.error(`  page error: ${e.message}`));
  await page.goto(LAB);
  await page.waitForSelector("[data-testid=plan]", { timeout: 30_000 });
  await page.waitForFunction(() => window.__echoLab?.scope()?.accountId, null, { timeout: 30_000 });
  return { page, seconds: input?.seconds ?? 0 };
}

const lab = (page) => page.evaluate(() => ({ view: window.__echoLab.view(), tracks: window.__echoLab.liveTracks(), client: window.__echoLab.client(), scope: window.__echoLab.scope(), gum: window.__gum, constraints: window.__gumConstraints ?? null }));

async function ensureModel(page, modelId) {
  await page.selectOption("[data-testid=model-select]", modelId);
  await page.waitForFunction(() => document.querySelector("[data-testid=model-status]")?.textContent !== "…");
  if ((await page.textContent("[data-testid=model-status]")) !== "Installed") {
    await page.click("[data-testid=install]");
    await page.waitForFunction(() => document.querySelector("[data-testid=model-status]")?.textContent === "Installed", null, { timeout: 300_000 });
  }
  await page.click("[data-testid=load]");
  await page.waitForFunction((id) => window.__echoLab.client().modelId === id && window.__echoLab.client().worker !== "starting", modelId, { timeout: 300_000 });
}

async function say(page, seconds, during) {
  await page.click("[data-testid=record]");
  await page.waitForFunction(() => window.__echoLab.liveTracks() === 1, null, { timeout: 20_000 });
  await page.waitForTimeout(seconds * 1000);
  if (during) await during();
  await page.click("[data-testid=stop]");
  await page.waitForFunction(() => ["review", "error"].includes(window.__echoLab.view().state), null, { timeout: 300_000 });
  return lab(page);
}

async function propose(page) {
  await page.click("[data-testid=run-agents]");
  await page.waitForFunction(() => window.__echoLab.view().state === "proposed", null, { timeout: 60_000 });
  return page.$$eval("[data-testid=proposal]", (els) =>
    els.map((e) => ({ field: e.dataset.field, state: e.dataset.state, value: e.querySelector("[data-testid=proposed-value]")?.textContent ?? "", warnings: [...e.querySelectorAll("[data-testid=warning]")].map((w) => w.textContent) })),
  );
}

async function fresh(page, key = "a") {
  // Switching away and back re-creates the synthetic account from its fixture.
  await page.selectOption("[data-testid=account-select]", key === "a" ? "b" : "a");
  await page.selectOption("[data-testid=account-select]", key);
  await page.waitForFunction(() => window.__echoLab.view().state === "idle");
}

async function shot(page, name) {
  if (!SHOTS) return;
  mkdirSync(EVIDENCE, { recursive: true });
  await page.screenshot({ path: join(EVIDENCE, name), fullPage: true });
}

let passed = 0;
const failures = [];
async function scenario(name, fn) {
  process.stdout.write(`• ${name} … `);
  const t0 = Date.now();
  try {
    await fn();
    passed++;
    console.log(`ok (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
  } catch (e) {
    failures.push(name);
    console.log(`FAILED\n    ${e.stack ?? e}`);
  }
}
function check(cond, message) {
  if (!cond) throw new Error(message);
}

/* ── scenarios ─────────────────────────────────────────────────── */

try {
  let page;

  let firstSeconds = 0;
  await scenario("opening the lab asks for nothing: no microphone, no download", async () => {
    ({ page, seconds: firstSeconds } = await open("dev-001"));
    await page.waitForTimeout(1500);
    const s = await lab(page);
    check(s.gum === 0, `getUserMedia was called ${s.gum} time(s) on load`);
    check(s.tracks === 0 && !s.view.microphoneOn, "a microphone track is live on load");
    check(!requests.some((r) => r.url.includes("/mirror/")), "a model file was requested on load");
    check(await page.evaluate(() => crossOriginIsolated), "the lab isn't cross-origin isolated");
    await shot(page, "lab-loaded.png");
  });

  await scenario("installing Whisper base from the local mirror verifies every file", async () => {
    await ensureModel(page, "whisper-base-int8");
    const fetched = requests.filter((r) => r.url.includes("/mirror/onnx-community/whisper-base/"));
    check(fetched.length >= 5, `expected 5 model files, saw ${fetched.length}`);
    check(fetched.every((r) => r.method === "GET" && r.body === 0), "a model request wasn't a plain GET");
  });

  await scenario("demo 1, by voice: 180 min of Polity + “two more hours” → 300, applied and verified", async () => {
    await fresh(page);
    check((await page.textContent("[data-testid=polity-yesterday]")) === "180 min", "account A should start at 180 min");
    let duringTracks = 0;
    const s = await say(page, firstSeconds, async () => {
      duringTracks = (await lab(page)).tracks;
      await shot(page, "lab-recording.png");
    });
    check(duringTracks === 1, "the microphone wasn't on while recording");
    check(s.tracks === 0 && !s.view.microphoneOn, "a track is still live after stop");
    check(!s.view.holdingAudio, "audio is still held after transcription");
    check(s.gum === 1 && JSON.parse(s.constraints).video === false, `getUserMedia: ${s.gum} call(s), ${s.constraints}`);
    check(/polity/i.test(s.view.utterance?.heard ?? ""), `heard: ${s.view.utterance?.heard}`);
    const proposals = await propose(page);
    const study = proposals.find((p) => p.field === "journal.study.minutes");
    check(study?.state === "valid" && study.value.startsWith("300"), `proposals: ${JSON.stringify(proposals)}`);
    await page.click("[data-testid=proposal-select]");
    await page.click("[data-testid=apply]");
    await page.waitForFunction(() => document.querySelector("[data-testid=report]")?.textContent?.includes("content_verified"), null, { timeout: 30_000 });
    const report = JSON.parse(await page.textContent("[data-testid=report]"));
    check(report.status === "applied" && report.actions.every((a) => a.state === "content_verified" && a.local === "verified" && a.remote === "verified"), JSON.stringify(report.actions));
    check((await page.textContent("[data-testid=polity-yesterday]")) === "300 min", "the store doesn't show 300 min");
    check((await lab(page)).view.utterance.applied, "the utterance isn't locked after applying");
    await shot(page, "lab-demo1-applied.png");
  });

  await scenario("an applied utterance is locked: it can't be edited or proposed again", async () => {
    check(await page.isDisabled("[data-testid=run-agents]"), "an applied utterance can be proposed again");
    check(await page.isDisabled("[data-testid=transcript]"), "an applied transcript can be edited");
  });

  await scenario("demo 2, by voice: “change my total Polity to two hours” → 120, flagged as a reduction", async () => {
    let seconds;
    ({ page, seconds } = await open("dev-002"));
    await ensureModel(page, "whisper-base-int8");
    await fresh(page);
    const s = await say(page, seconds);
    check(/two hours|2 hours/i.test(s.view.utterance?.heard ?? ""), `heard: ${s.view.utterance?.heard}`);
    const proposals = await propose(page);
    const study = proposals.find((p) => p.field === "journal.study.minutes");
    check(study?.state === "valid" && study.value.startsWith("120"), `proposals: ${JSON.stringify(proposals)}`);
    check(study.warnings.includes("reduces_existing_value"), `warnings: ${study.warnings}`);
    await shot(page, "lab-demo2-reduction.png");
  });

  await scenario("demo 4, by voice: an objective already completed is not completed twice", async () => {
    let seconds;
    ({ page, seconds } = await open("dev-004"));
    await ensureModel(page, "whisper-base-int8");
    await fresh(page);
    await page.click("[data-testid=setup-objective]");
    check((await page.textContent("[data-testid=objective-status]")).endsWith("completed"), "setup didn't complete the objective");
    const s = await say(page, seconds);
    check(/objective/i.test(s.view.utterance?.heard ?? ""), `heard: ${s.view.utterance?.heard}`);
    const proposals = await propose(page);
    check(proposals.length > 0 && proposals.every((p) => p.state !== "valid"), `proposals: ${JSON.stringify(proposals)}`);
    await shot(page, "lab-demo4-no-duplicate.png");
  });

  await scenario("cancel, pause, an account switch and pagehide each release the microphone and drop the audio", async () => {
    await fresh(page);
    // Cancel.
    await page.click("[data-testid=record]");
    await page.waitForFunction(() => window.__echoLab.liveTracks() === 1);
    await page.click("[data-testid=cancel]");
    let s = await lab(page);
    check(s.tracks === 0 && s.view.state === "idle" && !s.view.holdingAudio && !s.view.utterance, `after cancel: ${JSON.stringify({ t: s.tracks, st: s.view.state, a: s.view.holdingAudio })}`);
    // Pause and resume.
    await page.click("[data-testid=record]");
    await page.waitForFunction(() => window.__echoLab.liveTracks() === 1);
    const before = (await lab(page)).gum;
    await page.click("[data-testid=pause]");
    s = await lab(page);
    check(s.tracks === 0 && s.view.state === "paused" && s.view.holdingAudio, "pause kept the microphone or dropped the audio");
    await page.click("[data-testid=resume]");
    await page.waitForFunction(() => window.__echoLab.liveTracks() === 1);
    check((await lab(page)).gum === before + 1, "resume didn't ask for the microphone again");
    await page.click("[data-testid=cancel]");
    // An account switch mid-recording.
    await page.click("[data-testid=record]");
    await page.waitForFunction(() => window.__echoLab.liveTracks() === 1);
    await page.selectOption("[data-testid=account-select]", "b");
    await page.waitForFunction(() => window.__echoLab.view().state === "idle");
    s = await lab(page);
    check(s.tracks === 0 && !s.view.holdingAudio && !s.view.utterance && s.scope.accountId.endsWith("lab-b"), "the switch left something behind");
    // Signing out mid-recording.
    await page.click("[data-testid=record]");
    await page.waitForFunction(() => window.__echoLab.liveTracks() === 1);
    await page.selectOption("[data-testid=account-select]", "");
    s = await lab(page);
    check(s.tracks === 0 && s.scope === null && !s.view.holdingAudio, "sign-out left the microphone on");
    await page.selectOption("[data-testid=account-select]", "a");
    // Leaving the page mid-recording.
    await page.click("[data-testid=record]");
    await page.waitForFunction(() => window.__echoLab.liveTracks() === 1);
    await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent("pagehide", { persisted: false })));
    s = await lab(page);
    check(s.tracks === 0 && !s.view.holdingAudio, "pagehide left the microphone on");
  });

  await scenario("after installing, recognition needs no network: model files come from Cache Storage", async () => {
    let seconds;
    ({ page, seconds } = await open("dev-001"));
    await context.route("**/mirror/**", (route) => route.abort());
    const mark = requests.length;
    await ensureModel(page, "whisper-base-int8");
    const s = await say(page, seconds);
    check(/polity/i.test(s.view.utterance?.heard ?? ""), `heard offline: ${s.view.utterance?.heard}`);
    check(!requests.slice(mark).some((r) => r.url.includes("/mirror/")), "a model file was fetched again");
  });

  await scenario("demo 3, by voice in Hindi (Whisper small): 1.5 L + “ek litre aur paani” → 2.5 L", async () => {
    let seconds;
    ({ page, seconds } = await open("dev-003"));
    await ensureModel(page, "whisper-small-int8");
    await fresh(page);
    await page.click("[data-testid=setup-water]");
    check((await page.textContent("[data-testid=water-today]")) === "1.5 L", "setup didn't set 1.5 L");
    const s = await say(page, seconds);
    const proposals = await propose(page);
    const water = proposals.find((p) => p.field === "life.waterLiters");
    check(water?.state === "valid" && water.value.startsWith("2.5"), `heard ${s.view.utterance?.heard}; proposals ${JSON.stringify(proposals)}`);
    await shot(page, "lab-demo3-hindi.png");
  });

  await scenario("a model file that doesn't match its SHA-256 is refused and nothing of it is stored", async () => {
    const real = readFileSync(join(root, ".echo-cache/models/whisper-tiny-int8/config.json"));
    const bad = Buffer.from(real);
    bad[10] = bad[10] === 32 ? 33 : 32;
    await context.route("**/mirror/onnx-community/whisper-tiny/**/config.json", (route) => route.fulfill({ status: 200, body: bad, headers: { "content-type": "application/octet-stream", "cross-origin-resource-policy": "same-origin" } }));
    await page.selectOption("[data-testid=model-select]", "whisper-tiny-int8");
    await page.waitForFunction(() => document.querySelector("[data-testid=model-status]")?.textContent !== "…");
    await page.click("[data-testid=install]");
    await page.waitForFunction(() => /Install stopped/.test(document.querySelector("[data-testid=model-pane]")?.textContent ?? ""), null, { timeout: 60_000 });
    const text = await page.textContent("[data-testid=model-pane]");
    check(text.includes("integrity_mismatch"), text);
    check((await page.textContent("[data-testid=model-status]")).startsWith("Not installed (0.0 MB"), "part of a refused model was stored");
  });

  await scenario("a denied microphone is reported, and nothing is recorded", async () => {
    ({ page } = await open(null, { denyMicrophone: true }));
    await ensureModel(page, "whisper-base-int8");
    await page.click("[data-testid=record]");
    await page.waitForFunction(() => window.__echoLab.view().state === "error");
    const s = await lab(page);
    check(s.view.error === "permission_denied" && s.tracks === 0 && !s.view.holdingAudio, JSON.stringify(s.view.error));
    await shot(page, "lab-permission-denied.png");
  });

  await scenario("no request left localhost, and none carried a body (no audio, no transcript uploads)", async () => {
    const off = requests.filter((r) => !/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?\//.test(r.url) && !r.url.startsWith("data:") && !r.url.startsWith("blob:"));
    check(off.length === 0, `left localhost: ${off.map((r) => r.url).join(", ")}`);
    const withBody = requests.filter((r) => r.body > 0 || !["GET", "HEAD"].includes(r.method));
    check(withBody.length === 0, `requests with a body: ${withBody.map((r) => `${r.method} ${r.url}`).join(", ")}`);
    console.log(`(${requests.length} requests, all GET to localhost) `);
  });
} finally {
  await context?.close();
  server.kill("SIGTERM");
  rmSync(profile, { recursive: true, force: true });
}

console.log(`\n${passed} passed, ${failures.length} failed${failures.length ? `: ${failures.join("; ")}` : ""}`);
process.exit(failures.length ? 1 : 0);
