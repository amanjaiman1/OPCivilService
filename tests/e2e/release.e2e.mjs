#!/usr/bin/env node
/**
 * Echo & Focus, public release: the whole path in a real browser against the
 * local mock Supabase (an in-memory Postgres running the real migrations,
 * with Row Level Security and the real database functions: echo_commit,
 * chronicle_records, platform_my_features). Built as the owner would build
 * it for the release (NEXT_PUBLIC_ECHO_MODE=on, NEXT_PUBLIC_FOCUS_MODE=on),
 * with every runtime control off until a scenario turns it on.
 *
 *     npx playwright install chromium          # once
 *     npm run test:e2e:release                 # builds against the mock, then runs
 *     npm run test:e2e:release -- --no-build   # reuse the last build (it must be this one's)
 *     npm run test:e2e:release -- --screenshots   # also refresh docs/echo-focus-release/evidence
 *
 * What it proves, each against the server's own records:
 *   - off by default; the Admin Center's Echo and Focus card turns each on, audited
 *   - a staff account's typed Echo save is verified in its account; a student
 *     outside the cohort gets none of it
 *   - a second press, a lost answer and a second tab never save twice
 *   - two devices: 180 + 30 + 45 = 255 minutes, the second worked out again
 *   - switched off mid-review: Save waits, and nothing is saved
 *   - a restore between review and Save: confirmed again, never replayed
 *   - FLOW's Done screen says each real outcome as the server left it:
 *     verified, saved but not read back, saved while a record changed
 *     elsewhere, already recorded, not confirmed (then Check again),
 *     expired, refused as out of scope, and paused by the server
 *   - the server called directly with the account's own token: a made-up
 *     recovery count, an old approval, malformed operations and a copy
 *     reaching beyond its operations are all refused, nothing written
 *   - on a phone: the account's review, its verified outcome and a refusal fit
 *   - the demo: Echo on the sample, the help panel, nothing sent anywhere
 *   - Tag Manager never shares a page with the app
 *   - Focus: offered only when switched on (its credit's narrow read-back: tests/e2e/focus.e2e.mjs)
 *
 * Every account here is local and thrown away at the end.
 */
import { spawn, execFileSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const APP = "http://localhost:3100";
const MOCK = "http://localhost:54321";
const PASSWORD = `Release-${Date.now()}!`;
const RUN = Date.now().toString(36);
const SHOTS = process.argv.includes("--screenshots");
const EVIDENCE = join(root, "docs/echo-focus-release/evidence");

const mockEnv = Object.fromEntries(
  execFileSync("node", ["scripts/mock-supabase.mjs", "--print-env"], { cwd: root, encoding: "utf8" })
    .trim()
    .split("\n")
    .map((line) => line.split(/=(.*)/s).slice(0, 2)),
);
const env = { ...process.env, ...mockEnv, NEXT_TELEMETRY_DISABLED: "1", MOCK_APP_URL: APP, NEXT_PUBLIC_ECHO_MODE: "on", NEXT_PUBLIC_FOCUS_MODE: "on" };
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
/** Every page open, so a failure can show what each one looked like. */
const openPages = new Set();
async function scenario(name, fn) {
  process.stdout.write(`• ${name} … `);
  try {
    await fn();
  } catch (e) {
    let i = 0;
    for (const p of openPages) {
      if (p.isClosed()) continue;
      const file = `/tmp/release-fail-${++i}.png`;
      await p.screenshot({ path: file }).catch(() => {});
      console.log(`\n  page ${i}: ${p.url()} → ${file}\n  ${(await p.locator("body").innerText().catch(() => "")).slice(0, 600).replace(/\n+/g, " | ")}`);
    }
    throw e;
  }
  passed++;
  console.log("✓");
}
function check(cond, message) {
  if (!cond) throw new Error(message);
}
async function waitFor(what, test, timeout = 20_000) {
  const until = Date.now() + timeout;
  for (;;) {
    const value = await test();
    if (value) return value;
    if (Date.now() > until) throw new Error(`timed out waiting for ${what}`);
    await new Promise((r) => setTimeout(r, 100));
  }
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function sql(query) {
  const res = await fetch(`${MOCK}/__mock/sql`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ sql: query }) });
  const j = await res.json().catch(() => null);
  check(res.ok, `sql: ${JSON.stringify(j)}`);
  return j;
}

/** The owner's Admin Center call, as the API route makes it: checked, saved and audited by the database. */
async function setControls(owner, values) {
  await sql(`select public.platform_admin_update_settings('${owner.id}', '${JSON.stringify(values)}'::jsonb)`);
}

async function cloudOf(email) {
  const res = await fetch(`${MOCK}/__mock/snapshot?email=${encodeURIComponent(email)}`);
  return res.json();
}

const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
/** Polity's minutes on a day, in a snapshot. */
function polityMinutes(snapshot, date = today()) {
  const day = (snapshot?.data?.journal ?? snapshot?.journal ?? []).find((j) => j.date === date);
  return Math.round((day?.blocks ?? []).filter((b) => b.subjectId === "polity").reduce((a, b) => a + b.hours * 60, 0));
}

async function signUpApi(name, email) {
  const res = await fetch(`${MOCK}/auth/v1/signup`, {
    method: "POST",
    headers: { "content-type": "application/json", apikey: ANON },
    body: JSON.stringify({ email, password: PASSWORD, data: { name } }),
  });
  const j = await res.json();
  check(res.ok && j.access_token, `couldn't sign up ${email}: ${JSON.stringify(j)}`);
  return { name, email, id: j.user.id, token: j.access_token };
}

/* ── the browser ───────────────────────────────────────────────── */

/**
 * A fresh context: requests that would leave localhost are blocked and
 * recorded, except Google's tag hosts, which a scenario can answer; every
 * request is kept with its response size, for the egress figures.
 */
async function newContext(browser, opts = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, ...opts });
  const net = { all: [], external: [], bytes: new Map(), google: [], errors: [] };
  ctx.on("page", (p) => {
    openPages.add(p);
    p.on("pageerror", (e) => net.errors.push(String(e)));
    p.on("console", (m) => m.type() === "error" && net.errors.push(m.text()));
  });
  ctx.on("request", (r) => net.all.push(`${r.method()} ${r.url()}`));
  ctx.on("response", async (r) => {
    const u = new URL(r.url());
    if (!u.pathname.includes("/rest/v1/")) return;
    const key = u.pathname.replace(/^\/rest\/v1\//, "");
    const len = Number(r.headers()["content-length"] ?? 0) || (await r.body().then((b) => b.length).catch(() => 0));
    const was = net.bytes.get(key) ?? { calls: 0, bytes: 0 };
    net.bytes.set(key, { calls: was.calls + 1, bytes: was.bytes + len });
  });
  await ctx.route("**/*", async (route) => {
    const url = route.request().url();
    const u = new URL(url);
    if (u.hostname === "localhost" || u.hostname === "127.0.0.1") return route.continue();
    if (u.hostname.endsWith("googletagmanager.com") || u.hostname.endsWith("google-analytics.com")) {
      net.google.push(url);
      if (ctx.__gtm) return ctx.__gtm(route);
      return route.abort();
    }
    net.external.push(url);
    return route.abort();
  });
  await ctx.addInitScript(() => {
    try {
      localStorage.setItem("doordie:walkthrough:auto", "off");
    } catch {}
  });
  return { ctx, net };
}

const plus = (page) => page.getByTestId("quick-actions-plus");
const wheelState = (page) =>
  page.evaluate(() => {
    const el = document.querySelector('[role="menu"][data-wheel]');
    return el ? { mounted: true, state: el.getAttribute("data-state"), rest: el.getAttribute("data-rest") } : { mounted: false };
  });

async function signInUi(page, who) {
  await page.goto(`${APP}/login?next=%2Fdashboard`);
  await page.getByLabel("Email").fill(who.email);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 30_000 });
  // A Super Admin lands in the Admin Center: the app is where these scenarios happen.
  if (!page.url().includes("/dashboard")) await page.goto(`${APP}/dashboard`);
  const field = page.getByLabel("What should we call you?");
  if (await field.waitFor({ timeout: 10_000 }).then(() => true, () => false)) {
    if (!(await field.inputValue())) await field.fill(who.name);
    await page.getByRole("button", { name: "Continue" }).click();
    await page.getByText("Which attempt are you preparing for?").waitFor();
    await page.getByRole("button", { name: "Continue" }).click();
    await page.getByRole("button", { name: "Start my chronicle" }).click();
  }
  await settle(page);
}

/** The app open and quiet: no sleep prompt, the account loaded, the dock there. */
async function settle(page) {
  const prompt = page.getByTestId("sleep-prompt");
  if (await prompt.waitFor({ timeout: 4000 }).then(() => true, () => false)) {
    await prompt.getByRole("button", { name: "Skip for today" }).click();
    await prompt.waitFor({ state: "detached" });
  }
  await page.getByRole("button", { name: /^Account:/ }).waitFor({ timeout: 30_000 });
  await plus(page).waitFor();
}

/** What the wheel offers now, by test id. */
async function wheelOffers(page) {
  await plus(page).click();
  await waitFor("the wheel to settle", async () => (await wheelState(page)).rest === "open");
  const ids = await page.locator('[role="menu"][data-wheel] [data-testid]').evaluateAll((els) => els.map((e) => e.getAttribute("data-testid")));
  await page.keyboard.press("Escape");
  await waitFor("the wheel to close", async () => {
    const s = await wheelState(page);
    return !s.mounted || s.state === "closed";
  });
  return new Set(ids);
}

/** Waits until the wheel offers (or stops offering) an item, re-reading the controls by bringing the app back on screen. */
async function waitForOffer(page, testId, on) {
  await waitFor(`${testId} ${on ? "offered" : "gone"}`, async () => {
    const offers = await wheelOffers(page);
    if (offers.has(testId) === on) return true;
    // As a student returning to the app does: the controls are asked again.
    await page.evaluate(() => {
      Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "hidden" });
      document.dispatchEvent(new Event("visibilitychange"));
      Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "visible" });
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await sleep(500);
    return false;
  }, 30_000);
}

async function openEcho(page) {
  await plus(page).click();
  await page.getByTestId("wheel-echo").waitFor();
  await waitFor("the wheel to settle", async () => (await wheelState(page)).rest === "open");
  await page.getByTestId("wheel-echo").click();
  // Project ONE: with Daily Capture, the wheel's Echo opens Your day with Echo inside it; otherwise Echo's own dialog.
  await echoDialog(page).waitFor();
  await page.getByTestId("echo-workspace").waitFor();
}

/** The dialog Echo is in: Your day (with Daily Capture) or Echo's own. */
const echoDialog = (page) => page.getByRole("dialog", { name: /^(Echo|Your day)$/ });

/** After a save, the workspace keeps its outcome: a new entry starts clean. */
async function startOver(page) {
  if (await page.getByTestId("echo-start-over").count()) await page.getByTestId("echo-start-over").click();
}

async function closeEcho(page) {
  if (await page.getByTestId("echo-close").count()) await page.getByTestId("echo-close").click();
  else await page.getByRole("dialog", { name: "Your day", exact: true }).getByRole("button", { name: "Close", exact: true }).first().click();
  await echoDialog(page).waitFor({ state: "detached" });
}

/** FLOW's Tell: typing (from the welcome or a voice screen when there's a choice), the words, then Review changes. */
async function typeAndRead(page, text) {
  for (const id of ["echo-choose-typed", "echo-switch-typed"]) {
    if (await page.getByTestId(id).count()) {
      await page.getByTestId(id).first().click();
      break;
    }
  }
  await page.getByTestId("echo-transcript-text").fill(text);
  await page.getByTestId("echo-read").click();
  await waitFor("Echo's reading", async () => (await page.getByTestId("echo-review").count()) || (await page.getByTestId("echo-refused").count()));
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

/** FLOW's Done: the step, the server's status, the headline and summary, and each change's label. */
async function outcome(page) {
  await page.getByTestId("echo-outcome").waitFor({ timeout: 30_000 });
  return {
    status: await page.getByTestId("echo-outcome").getAttribute("data-status"),
    step: await page.getByTestId("echo-outcome").getAttribute("data-step"),
    title: await page.getByTestId("echo-outcome-title").innerText().catch(() => ""),
    summary: await page.getByTestId("echo-outcome-summary").innerText().catch(() => ""),
    labels: await page.getByTestId("echo-outcome-label").allInnerTexts(),
    text: await page.getByTestId("echo-outcome").innerText(),
  };
}

/** The account's receipts, as the server keeps them. */
const receiptCount = async (who) => (await sql(`select count(*)::int as n from public.echo_receipts where user_id = '${who.id}'`))[0].n;

/** Sends the next echo_commit requests with `change` applied to their body, as a faulty or misled app would. */
async function alterCommits(page, change) {
  await page.route("**/rest/v1/rpc/echo_commit", async (route) => {
    const body = JSON.parse(route.request().postData() ?? "{}");
    await route.continue({ postData: JSON.stringify(change(body)) });
  });
}

/** No horizontal scrolling at this width: the stage fits the phone. */
async function fitsWidth(page, width) {
  const w = await page.evaluate(() => document.documentElement.scrollWidth);
  check(w <= width, `the page is ${w}px wide on a ${width}px screen`);
}

async function shot(page, name) {
  if (!SHOTS) return;
  mkdirSync(EVIDENCE, { recursive: true });
  await sleep(400);
  await page.screenshot({ path: join(EVIDENCE, name) });
}

/** An operation in Echo's own forms, made up: what a client could send without Echo's say-so. */
const FORGED_OP = { id: "0123456789abcdef012345", batch: "eb_0123456789abcdef012345", key: `journal:${today()}`, fingerprint: "absent" };

const rpcCalls = (net, name) => net.all.filter((r) => r.includes(`/rest/v1/rpc/${name}`)).length;
/** Egress, by call: what the scenarios moved, for docs/echo-focus-release/FREE_TIER.md. */
function egress(net) {
  return Object.fromEntries([...net.bytes].sort().map(([k, v]) => [k, v]));
}

/* ── the scenarios ─────────────────────────────────────────────── */

async function scenarios(browser, { owner, staffer, student }) {
  const A = await newContext(browser);
  const page = await A.ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));

  await scenario("built with Echo on, every runtime control is off: a signed-in account is offered neither Echo nor Focus", async () => {
    await signInUi(page, staffer);
    const offers = await wheelOffers(page);
    check(!offers.has("wheel-echo"), "Echo is offered with every control off");
    check(!offers.has("wheel-focus"), "Focus is offered with its control off");
    check(offers.has("wheel-log-entry") && offers.has("help-feedback-button"), `the wheel lost its other actions: ${[...offers]}`);
    check(rpcCalls(A.net, "platform_my_features") >= 1, "the app never asked for its controls");
    await shot(page, "controls-off-wheel.png");
  });

  await scenario("the Admin Center's Echo and Focus card switches them on for staff: saved, audited, and open apps follow", async () => {
    // The owner, a Super Admin, in the Admin Center on another device.
    const O = await newContext(browser);
    const admin = await O.ctx.newPage();
    await admin.goto(`${APP}/login?next=%2Fadmin%2Fsettings`);
    await admin.getByLabel("Email").fill(owner.email);
    await admin.getByLabel("Password", { exact: true }).fill(PASSWORD);
    await admin.getByRole("button", { name: "Sign in" }).click();
    await admin.waitForURL(/\/admin/, { timeout: 30_000 });
    if (!admin.url().includes("/admin/settings")) await admin.goto(`${APP}/admin/settings`);
    const card = admin.locator("div").filter({ has: admin.getByRole("heading", { name: "Echo and Focus" }) }).last();
    await card.getByRole("heading", { name: "Echo and Focus" }).waitFor({ timeout: 30_000 });
    await card.getByLabel("Who sees Echo").selectOption("staff");
    for (const label of ["Typed entry", "Saving to accounts", "Focus Mode"]) await card.getByRole("switch", { name: label }).click();
    check((await card.getByRole("switch", { name: "English voice" }).getAttribute("aria-checked")) === "false", "voice should stay off");
    await card.getByRole("button", { name: "Save changes" }).click();
    await card.getByRole("button", { name: "Saved" }).waitFor();
    await shot(admin, "admin-echo-focus-card.png");
    const audit = await sql(`select target_id from public.platform_admin_audit_log where action = 'setting.updated' and target_id in ('echo_audience','echo_typed','echo_execution','focus_enabled') order by id`);
    check(audit.length === 4, `each change should be audited: ${JSON.stringify(audit)}`);
    await O.ctx.close();
    // The app in the other tab hears of it (a live update, or on coming back to it).
    await waitForOffer(page, "wheel-echo", true);
    await waitForOffer(page, "wheel-focus", true);
  });

  await scenario("typed Echo saves to the staff account through the server, and only says verified once the cloud holds it", async () => {
    const commitsBefore = rpcCalls(A.net, "echo_commit");
    await openEcho(page);
    await typeAndRead(page, "Today I studied Polity for 3 hours");
    await shot(page, "account-review.png");
    check(/save 1 change/i.test(await page.getByTestId("echo-save").innerText()), "one change should be ready");
    await page.getByTestId("echo-save").click();
    const o = await outcome(page);
    check(o.status === "applied" && o.step === "success", `the save was ${o.status} (${o.step}): ${o.text}`);
    check(o.title === "Your progress is recorded.", `the headline: ${o.title}`);
    check(o.summary === "1 change verified in your account", `the summary: ${o.summary}`);
    check(o.labels.join() === "Verified in your account", `the outcome: ${o.labels}`);
    check(await page.getByTestId("echo-success-mark").isVisible(), "no check mark for a verified save");
    await shot(page, "account-verified.png");
    const cloud = await cloudOf(staffer.email);
    check(polityMinutes(cloud) === 180, `the cloud holds ${polityMinutes(cloud)} minutes`);
    const receipts = await sql(`select operation_id, source, state_version::int as v from public.echo_receipts where user_id = '${staffer.id}'`);
    check(receipts.length === 1 && receipts[0].source === "typed" && receipts[0].v === cloud.version, `receipts: ${JSON.stringify(receipts)}`);
    check(rpcCalls(A.net, "echo_commit") === commitsBefore + 1, "the save should be one commit");
    check(rpcCalls(A.net, "chronicle_records") >= 1, "the read-back didn't ask for the record");
    await closeEcho(page);
  });

  await scenario("a double press of Save sends one commit, and applies once", async () => {
    const before = polityMinutes(await cloudOf(staffer.email));
    const commits = rpcCalls(A.net, "echo_commit");
    await openEcho(page);
    await startOver(page);
    // (Each scenario says a different amount: the same words again within minutes are asked about first, by design.)
    await typeAndRead(page, "Today I studied 25 more minutes of Polity");
    await page.getByTestId("echo-save").dblclick();
    const o = await outcome(page);
    check(o.status === "applied", `the save was ${o.status}: ${o.text}`);
    check(rpcCalls(A.net, "echo_commit") === commits + 1, `${rpcCalls(A.net, "echo_commit") - commits} commits for one double press`);
    check(polityMinutes(await cloudOf(staffer.email)) === before + 25, "the double press applied more than once");
    await closeEcho(page);
  });

  await scenario("the commit's answer lost on the way back: the retry is told it was saved, and nothing applies twice", async () => {
    const before = polityMinutes(await cloudOf(staffer.email));
    const receiptsBefore = (await sql(`select count(*)::int as n from public.echo_receipts where user_id = '${staffer.id}'`))[0].n;
    let lost = 0;
    await page.route("**/rest/v1/rpc/echo_commit", async (route) => {
      if (lost++ === 0) {
        // The server saves; the answer never arrives.
        await route.fetch();
        return route.abort("failed");
      }
      return route.continue();
    });
    await openEcho(page);
    await startOver(page);
    await typeAndRead(page, "Today I studied 15 more minutes of Polity");
    await page.getByTestId("echo-save").click();
    const o = await outcome(page);
    await page.unroute("**/rest/v1/rpc/echo_commit");
    check(lost === 2, `the commit was sent ${lost} times`);
    check(o.labels.every((l) => l === "Already recorded"), `the retry should find it saved: ${o.labels} (${o.text})`);
    check(o.step === "nothing" && o.title === "Already recorded" && o.summary === "Already in your account: nothing was saved twice", `the replayed save: ${o.step} ${o.title} ${o.summary}`);
    await shot(page, "account-already-recorded.png");
    check(polityMinutes(await cloudOf(staffer.email)) === before + 15, "a lost answer applied the change twice");
    const receipts = (await sql(`select count(*)::int as n from public.echo_receipts where user_id = '${staffer.id}'`))[0].n;
    check(receipts === receiptsBefore + 1, `receipts went from ${receiptsBefore} to ${receipts}`);
    await closeEcho(page);
  });

  await scenario("two devices: 180 + 30 + 45 is 255 minutes; the second save is worked out again on the first", async () => {
    // Yesterday, untouched so far: 180 minutes of Polity, saved from device A.
    const d = new Date();
    d.setDate(d.getDate() - 1);
    const yesterday = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    await openEcho(page);
    await startOver(page);
    await typeAndRead(page, "Yesterday I studied Polity for 3 hours");
    await page.getByTestId("echo-save").click();
    check((await outcome(page)).status === "applied", "yesterday's 3 hours didn't save");
    check(polityMinutes(await cloudOf(staffer.email), yesterday) === 180, "yesterday doesn't start at 180");
    const B = await newContext(browser);
    const pageB = await B.ctx.newPage();
    await signInUi(pageB, staffer);
    await waitForOffer(pageB, "wheel-echo", true);
    // B reads its words against the records it has: 180, plus 45.
    await openEcho(pageB);
    await typeAndRead(pageB, "Yesterday I studied 45 more minutes of Polity");
    // A saves its 30 minutes first.
    await startOver(page);
    await typeAndRead(page, "Yesterday I studied 30 more minutes of Polity");
    await page.getByTestId("echo-save").click();
    check((await outcome(page)).status === "applied", "device A's save didn't apply");
    check(polityMinutes(await cloudOf(staffer.email), yesterday) === 210, "device A's 30 minutes aren't in the cloud");
    // B presses Save on what it saw before A's save.
    const commitsB = rpcCalls(B.net, "echo_commit");
    await pageB.getByTestId("echo-save").click();
    const o = await outcome(pageB);
    check(o.status === "applied", `device B's save was ${o.status}: ${o.text}`);
    check(o.labels.join() === "Verified in your account", `device B: ${o.labels}`);
    check(await pageB.getByTestId("echo-outcome-moved").isVisible(), "B's outcome doesn't say the records had moved on");
    check(/4 h 15 min|255/.test(o.text), `B's outcome doesn't show the new total: ${o.text}`);
    await shot(pageB, "two-devices-moved-on.png");
    const total = polityMinutes(await cloudOf(staffer.email), yesterday);
    check(total === 255, `the cloud holds ${total} minutes for yesterday, not 180 + 30 + 45 = 255`);
    check(rpcCalls(B.net, "echo_commit") - commitsB === 1, "B's save took more than one commit");
    console.log(`(180 + 30 + 45 = ${total})`);
    await B.ctx.close();
    await closeEcho(page);
  });

  await scenario("in a second tab of the same browser, Echo says to save from the tab that syncs, and saves nothing", async () => {
    const second = await A.ctx.newPage();
    await second.goto(`${APP}/dashboard`);
    await settle(second);
    await waitForOffer(second, "wheel-echo", true);
    const before = polityMinutes(await cloudOf(staffer.email));
    await openEcho(second);
    await typeAndRead(second, "Today I studied 10 more minutes of Polity");
    await second.getByTestId("echo-save").click();
    const o = await outcome(second);
    check(o.status === "failed" || /another DoOrDie tab/.test(o.text), `the follower tab: ${o.status} ${o.text}`);
    check(/another DoOrDie tab/.test(o.text), `the follower tab doesn't say why: ${o.text}`);
    check(polityMinutes(await cloudOf(staffer.email)) === before, "the follower tab saved");
    await second.close();
  });

  await scenario("saving switched off mid-review: Save waits, says why, and nothing is sent", async () => {
    await openEcho(page);
    await startOver(page);
    await typeAndRead(page, "Today I studied 20 more minutes of Polity");
    const commits = rpcCalls(A.net, "echo_commit");
    await setControls(owner, { echo_execution: false });
    // The open app hears of it (a live update): Save waits and says why; the words stay.
    await page.getByTestId("echo-save-paused").waitFor({ timeout: 30_000 });
    check(await page.getByTestId("echo-save").isDisabled(), "Save is still enabled with saving off");
    check((await page.getByTestId("echo-proposal").count()) === 1, "the review was lost");
    await shot(page, "paused-mid-review.png");
    check(rpcCalls(A.net, "echo_commit") === commits, "a commit was sent while saving was off");
    await setControls(owner, { echo_execution: true });
    await waitFor("Save to be back", async () => !(await page.getByTestId("echo-save").isDisabled()), 30_000);
    // The words are still there, to save later.
    await page.getByTestId("echo-edit-words-review").first().click();
    check((await page.getByTestId("echo-transcript-text").inputValue()).includes("20 more minutes"), "the words were lost");
    await page.getByTestId("echo-clear").click();
    await closeEcho(page);
  });

  await scenario("a restore between review and Save: refused, shown again under the restored records, then saved once", async () => {
    await openEcho(page);
    await startOver(page);
    await typeAndRead(page, "Today I studied 5 more minutes of Polity");
    const before = polityMinutes(await cloudOf(staffer.email));
    // Data Guardian's recovery logs a restore; the account's recovery count goes up.
    await sql(`select public.chronicle_log('${staffer.id}', 'restored', 'Data Guardian recovery', null, '{"source":"data_guardian"}'::jsonb)`);
    await page.getByTestId("echo-save").click();
    await page.getByTestId("echo-save-notice").waitFor({ timeout: 30_000 });
    check((await page.getByTestId("echo-save-notice").getAttribute("data-notice")) === "restored", "the notice isn't about the restore");
    check(polityMinutes(await cloudOf(staffer.email)) === before, "the approval from before the restore was applied");
    await shot(page, "restored-confirm-again.png");
    await page.getByTestId("echo-save").click();
    const o = await outcome(page);
    check(o.status === "applied", `the fresh confirmation was ${o.status}: ${o.text}`);
    check(polityMinutes(await cloudOf(staffer.email)) === before + 5, "the fresh confirmation didn't apply once");
    await closeEcho(page);
  });

  await scenario("no answer at all: 'Not confirmed yet', never 'nothing was saved'; Check again reads the account, then it saves once", async () => {
    const before = polityMinutes(await cloudOf(staffer.email));
    const receiptsBefore = await receiptCount(staffer);
    let tries = 0;
    // Every try dropped on the way out: the server never sees it, and no answer comes.
    await page.route("**/rest/v1/rpc/echo_commit", (route) => {
      tries++;
      return route.abort("failed");
    });
    await openEcho(page);
    await startOver(page);
    await typeAndRead(page, "Today I studied 35 more minutes of Polity");
    await page.getByTestId("echo-save").click();
    const o = await outcome(page);
    await page.unroute("**/rest/v1/rpc/echo_commit");
    check(tries === 3, `the commit was tried ${tries} times`);
    check(o.step === "unconfirmed" && o.title === "Not confirmed yet", `the unanswered save: ${o.step} ${o.title} (${o.text})`);
    check(o.labels.join() === "Not confirmed", `its label: ${o.labels}`);
    check(!/Nothing was saved/.test(o.text), `an unanswered save was called unsaved: ${o.text}`);
    check(/isn.t known whether this saved/.test(o.text), `it doesn't say it isn't known: ${o.text}`);
    check((await page.getByTestId("echo-retry-rest").innerText()).includes("Check again"), "no Check again");
    await shot(page, "account-not-confirmed.png");
    // Nothing reached the server, so after reading the account the change is still there to save.
    await page.getByTestId("echo-retry-rest").click();
    await page.getByTestId("echo-review").waitFor({ timeout: 30_000 });
    await page.getByTestId("echo-save").click();
    const again = await outcome(page);
    check(again.step === "success", `after Check again: ${again.step} ${again.text}`);
    check(polityMinutes(await cloudOf(staffer.email)) === before + 35, "the change didn't apply exactly once");
    check((await receiptCount(staffer)) === receiptsBefore + 1, "more than one receipt for one change");
    await closeEcho(page);
  });

  await scenario("the server's own refusals, as FLOW says them: an approval two days old, a copy reaching beyond its change, voice saving off", async () => {
    const before = polityMinutes(await cloudOf(staffer.email));
    const versionBefore = (await cloudOf(staffer.email)).version;
    const receiptsBefore = await receiptCount(staffer);
    const cases = [
      // The approving device's clock two days behind the server's.
      { words: "Today I studied 6 more minutes of Polity", change: (b) => ({ ...b, p_approved_at: new Date(Date.now() - 2 * 86_400_000).toISOString() }), label: "Expired", why: /date and time/, shot: "account-expired.png" },
      // A faulty app whose copy also switches notifications off.
      { words: "Today I studied 7 more minutes of Polity", change: (b) => ({ ...b, p_data: { ...b.p_data, notify: { ...(b.p_data.notify ?? {}), enabled: !b.p_data.notify?.enabled } } }), label: "Refused", why: /more than Echo was asked to/, shot: "account-out-of-scope.png" },
      // Sent as voice, which is off: the server's own switch.
      { words: "Today I studied 8 more minutes of Polity", change: (b) => ({ ...b, p_source: "voice" }), label: "Paused", why: /paused for your account/, shot: "account-paused-by-server.png" },
    ];
    await openEcho(page);
    for (const c of cases) {
      await startOver(page);
      await typeAndRead(page, c.words);
      await alterCommits(page, c.change);
      await page.getByTestId("echo-save").click();
      const o = await outcome(page);
      await page.unroute("**/rest/v1/rpc/echo_commit");
      check(o.step === "failed" && o.title === "Nothing was saved", `${c.label}: ${o.step} ${o.title} (${o.text})`);
      check(o.labels.join() === c.label, `${c.label}: the label is ${o.labels}`);
      check(c.why.test(o.text), `${c.label}: the reason isn't given: ${o.text}`);
      check(!(await page.getByTestId("echo-success-mark").count()), `${c.label}: a refusal was celebrated`);
      await shot(page, c.shot);
    }
    const cloud = await cloudOf(staffer.email);
    check(polityMinutes(cloud) === before && cloud.version === versionBefore, "a refused save changed the account");
    check((await receiptCount(staffer)) === receiptsBefore, "a refused save left a receipt");
    await startOver(page);
    await closeEcho(page);
  });

  await scenario("saved, and read back: as it is when another change met it, and when the read-back doesn't come", async () => {
    let before = polityMinutes(await cloudOf(staffer.email));
    await openEcho(page);
    await startOver(page);
    // Saved; the cloud's copy of the record, read back, differs (another device's change landed in between).
    await typeAndRead(page, "Today I studied 9 more minutes of Polity");
    await page.route("**/rest/v1/rpc/chronicle_records", async (route) => {
      const res = await route.fetch();
      const body = await res.json();
      for (const [key, rec] of Object.entries(body.records ?? {})) {
        if (key.startsWith("journal:") && rec) body.records[key] = { ...rec, blocks: [...(rec.blocks ?? []), { subjectId: "economy", hours: 1 }] };
      }
      await route.fulfill({ response: res, json: body });
    });
    await page.getByTestId("echo-save").click();
    let o = await outcome(page);
    await page.unroute("**/rest/v1/rpc/chronicle_records");
    check(o.step === "attention" && o.title === "Saved, but a record changed at the same time", `met elsewhere: ${o.step} ${o.title} (${o.text})`);
    check(o.labels.join() === "Saved · needs a look", `its label: ${o.labels}`);
    check(polityMinutes(await cloudOf(staffer.email)) === before + 9, "the save isn't in the account");
    await shot(page, "account-saved-changed-elsewhere.png");
    before += 9;
    // Saved; the read-back never comes.
    await startOver(page);
    await typeAndRead(page, "Today I studied 11 more minutes of Polity");
    await page.route("**/rest/v1/rpc/chronicle_records", (route) => route.abort("failed"));
    await page.getByTestId("echo-save").click();
    o = await outcome(page);
    await page.unroute("**/rest/v1/rpc/chronicle_records");
    check(o.step === "pending" && o.title === "Saved to your account", `not read back: ${o.step} ${o.title} (${o.text})`);
    check(o.labels.join() === "Saved to your account", `its label: ${o.labels}`);
    check(!/on this device/.test(o.text), `a save the server took was called "on this device": ${o.text}`);
    check(polityMinutes(await cloudOf(staffer.email)) === before + 11, "the save isn't in the account");
    await shot(page, "account-saved-not-read-back.png");
    await startOver(page);
    await closeEcho(page);
  });

  await scenario("the server called directly with the account's own token: made-up counts, old approvals, malformed or out-of-scope saves change nothing", async () => {
    const call = (name, args) =>
      fetch(`${MOCK}/rest/v1/rpc/${name}`, {
        method: "POST",
        headers: { "content-type": "application/json", apikey: ANON, authorization: `Bearer ${staffer.token}` },
        body: JSON.stringify(args),
      }).then(async (r) => ({ http: r.status, body: await r.json().catch(() => null) }));
    const cloud = await cloudOf(staffer.email);
    const recovery = (await call("platform_my_features", {})).body?.recovery;
    check(Number.isInteger(recovery), `the account's features: ${recovery}`);
    const receiptsBefore = await receiptCount(staffer);
    const base = { p_data: cloud.data, p_base_version: cloud.version, p_operations: [FORGED_OP], p_source: "typed", p_recovery: recovery, p_approved_at: new Date().toISOString(), p_schema: cloud.schema_version ?? 20, p_device: "curl" };
    const answers = {
      futureCount: (await call("echo_commit", { ...base, p_recovery: recovery + 1000 })).body?.[0]?.status,
      oldApproval: (await call("echo_commit", { ...base, p_approved_at: new Date(Date.now() - 3 * 86_400_000).toISOString() })).body?.[0]?.status,
      outOfScope: (await call("echo_commit", { ...base, p_data: { ...cloud.data, profile: { ...cloud.data.profile, name: "Someone else" } } })).body?.[0]?.status,
      wordsInOperation: (await call("echo_commit", { ...base, p_operations: [{ ...FORGED_OP, words: "three hours" }] })).http,
      shortId: (await call("echo_commit", { ...base, p_operations: [{ ...FORGED_OP, id: "forged" }] })).http,
    };
    check(
      answers.futureCount === "recovered" && answers.oldApproval === "expired" && answers.outOfScope === "out_of_scope" && answers.wordsInOperation === 400 && answers.shortId === 400,
      `the server's answers: ${JSON.stringify(answers)}`,
    );
    const after = await cloudOf(staffer.email);
    check(after.version === cloud.version && (await receiptCount(staffer)) === receiptsBefore, "a refused direct call changed the account");
    console.log(`(${JSON.stringify(answers)})`);
  });

  await scenario("on a phone: the account's review, its verified outcome and a refusal fit the screen", async () => {
    const P = await newContext(browser, { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    const phone = await P.ctx.newPage();
    await signInUi(phone, staffer);
    await waitForOffer(phone, "wheel-echo", true);
    await openEcho(phone);
    await startOver(phone);
    await typeAndRead(phone, "Today I studied 12 more minutes of Polity");
    await fitsWidth(phone, 390);
    await shot(phone, "account-review-phone.png");
    const before = polityMinutes(await cloudOf(staffer.email));
    await phone.getByTestId("echo-save").tap();
    const o = await outcome(phone);
    check(o.step === "success" && o.summary === "1 change verified in your account", `on the phone: ${o.step} ${o.summary}`);
    await fitsWidth(phone, 390);
    await shot(phone, "account-verified-phone.png");
    check(polityMinutes(await cloudOf(staffer.email)) === before + 12, "the phone's save didn't apply once");
    await startOver(phone);
    await typeAndRead(phone, "Today I studied 13 more minutes of Polity");
    await alterCommits(phone, (b) => ({ ...b, p_approved_at: new Date(Date.now() - 2 * 86_400_000).toISOString() }));
    await phone.getByTestId("echo-save").tap();
    const refused = await outcome(phone);
    check(refused.step === "failed" && refused.labels.join() === "Expired", `the phone's refusal: ${refused.step} ${refused.labels}`);
    await fitsWidth(phone, 390);
    await shot(phone, "account-expired-phone.png");
    await P.ctx.close();
  });

  await scenario("a student outside the staff cohort gets Focus but not Echo, until the audience is everyone", async () => {
    const S = await newContext(browser);
    const sp = await S.ctx.newPage();
    await signInUi(sp, student);
    await waitForOffer(sp, "wheel-focus", true);
    check(!(await wheelOffers(sp)).has("wheel-echo"), "a student outside the cohort is offered Echo");
    // The server refuses the student's save too, whatever a client sends.
    const r = await fetch(`${MOCK}/rest/v1/rpc/echo_commit`, {
      method: "POST",
      headers: { "content-type": "application/json", apikey: ANON, authorization: `Bearer ${student.token}` },
      body: JSON.stringify({ p_data: {}, p_base_version: 1, p_operations: [FORGED_OP], p_source: "typed", p_recovery: 0, p_approved_at: new Date().toISOString(), p_schema: 20, p_device: "curl" }),
    });
    const row = (await r.json())[0];
    check(row?.status === "disabled", `the server's answer to the student: ${JSON.stringify(row)}`);
    await setControls(owner, { echo_audience: "everyone" });
    await waitForOffer(sp, "wheel-echo", true);
    await setControls(owner, { echo_audience: "staff" });
    await S.ctx.close();
  });

  await scenario("Focus switched off: the dock stops offering a new session", async () => {
    await setControls(owner, { focus_enabled: false });
    await waitForOffer(page, "wheel-focus", false);
    await setControls(owner, { focus_enabled: true });
    await waitForOffer(page, "wheel-focus", true);
  });

  check(errors.length === 0, `the page threw: ${errors.join(" | ")}`);
  console.log(`\nWhat device A's scenarios moved through the database API (calls, response bytes): ${JSON.stringify(egress(A.net))}`);
  await A.ctx.close();
}

async function demoScenarios(browser) {
  const D = await newContext(browser);
  const page = await D.ctx.newPage();

  await scenario("the demo with Echo on: Echo records on the sample only, and nothing reaches any server", async () => {
    await page.goto(`${APP}/demo`);
    await page.getByRole("button", { name: /Start the demo/ }).first().click();
    await plus(page).waitFor({ timeout: 30_000 });
    await sleep(800);
    const before = D.net.all.length;
    await openEcho(page);
    await typeAndRead(page, "Today I studied 30 more minutes of Polity");
    await page.getByTestId("echo-save").click();
    const o = await outcome(page);
    check(o.labels.every((l) => l === "Recorded in demo"), `the demo: ${o.labels}`);
    const sent = D.net.all.slice(before).filter((r) => r.includes(":54321/"));
    check(sent.length === 0, `the demo reached the (mock) cloud: ${sent.join(", ")}`);
    await closeEcho(page);
  });

  await scenario("the demo's help: walkthroughs, how it works and an invitation, with no feedback and no request", async () => {
    const before = D.net.all.length;
    await plus(page).click();
    await page.getByTestId("help-feedback-button").waitFor();
    await waitFor("the wheel to settle", async () => (await wheelState(page)).rest === "open");
    await page.getByTestId("help-feedback-button").click();
    await page.getByTestId("demo-help").waitFor();
    await shot(page, "demo-help-desktop.png");
    for (const id of ["daily-capture", "echo", "focus"]) check(await page.getByTestId(`demo-help-walk-${id}`).isVisible(), `no ${id} walkthrough`);
    check(await page.getByTestId("demo-help-signup").isVisible(), "no invitation to create an account");
    check(!(await page.getByRole("textbox").count()), "the demo's help has a text field");
    check(!(await page.getByText(/Your messages|New message/).count()), "the demo's help shows messages");
    // A walkthrough opens over the page.
    await page.getByTestId("demo-help-walk-echo").click();
    await page.getByRole("dialog", { name: "Echo walkthrough" }).waitFor({ timeout: 15_000 });
    await page.keyboard.press("Escape");
    const sent = D.net.all.slice(before).filter((r) => r.includes(":54321/") || r.includes("/api/feedback"));
    check(sent.length === 0, `the demo's help sent: ${sent.join(", ")}`);
  });

  await scenario("on a phone, the demo's help keeps the wheel's geometry and the panel fits", async () => {
    const P = await newContext(browser, { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    const phone = await P.ctx.newPage();
    await phone.goto(`${APP}/demo`);
    await phone.getByRole("button", { name: /Start the demo/ }).first().click();
    await plus(phone).waitFor({ timeout: 30_000 });
    await sleep(800);
    await plus(phone).click();
    await waitFor("the wheel to settle", async () => (await wheelState(phone)).rest === "open");
    const box = await phone.getByTestId("help-feedback-button").boundingBox();
    const plusBox = await plus(phone).boundingBox();
    check(box && plusBox && box.y > plusBox.y - 400 && box.x >= 0 && box.x + box.width <= 390, `the bottom sector sits at ${JSON.stringify(box)}`);
    await phone.getByTestId("help-feedback-button").click();
    await phone.getByTestId("demo-help").waitFor();
    await shot(phone, "demo-help-phone.png");
    const panel = await phone.getByTestId("demo-help").boundingBox();
    check(panel && panel.x >= 0 && panel.x + panel.width <= 390, `the panel overflows: ${JSON.stringify(panel)}`);
    await P.ctx.close();
  });
  await D.ctx.close();
}

async function analyticsScenarios(browser) {
  await scenario("Tag Manager never shares a page with the app: a link from the public site opens the app as a new page", async () => {
    const G = await newContext(browser);
    // A stand-in container: it records every history change it sees, as a real one's triggers would.
    G.ctx.__gtm = (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/javascript",
        body: `window.google_tag_manager = { "GTM-WMRWPLMS": {} };
          window.__gtmSaw = [location.pathname];
          for (const k of ["pushState", "replaceState"]) { const o = history[k].bind(history); history[k] = function (s, t, u) { const r = o(s, t, u); window.__gtmSaw.push(location.pathname); navigator.sendBeacon("https://www.google-analytics.com/g/collect?dl=" + encodeURIComponent(location.href)); return r; }; }`,
      });
    await G.ctx.addInitScript(() => {
      try {
        localStorage.setItem("doordie-analytics-consent", "granted");
      } catch {}
    });
    const page = await G.ctx.newPage();
    // A link that moves client-side, as next/link does (its own click handler, preventDefault, router.push).
    const clientLink = () =>
      page.evaluate(() => {
        const a = document.createElement("a");
        a.href = "/login";
        a.textContent = "Sign in (client-side)";
        a.id = "e2e-client-link";
        a.addEventListener("click", (e) => {
          e.preventDefault();
          window.next.router.push("/login");
        });
        document.body.prepend(a);
        window.__samePage = true;
      });
    // Without consent there's no container: the link moves within the page, as any app link does.
    const plain = await G.ctx.newPage();
    await plain.addInitScript(() => localStorage.setItem("doordie-analytics-consent", "denied"));
    await plain.goto(`${APP}/features`);
    await plain.evaluate(() => {
      const a = document.createElement("a");
      a.href = "/login";
      a.id = "e2e-client-link";
      a.textContent = "Sign in (client-side)";
      a.addEventListener("click", (e) => {
        e.preventDefault();
        window.next.router.push("/login");
      });
      document.body.prepend(a);
      window.__samePage = true;
    });
    await plain.locator("#e2e-client-link").click();
    await plain.getByLabel("Email").waitFor({ timeout: 30_000 });
    check(await plain.evaluate(() => window.__samePage === true), "without Tag Manager the move should stay in the page (the check below means something)");
    await plain.close();
    // With consent the container loads; the same link into the app is a full page load, so it's gone.
    await page.goto(`${APP}/features`);
    await waitFor("the container to load", () => page.evaluate(() => Boolean(window.google_tag_manager)));
    await clientLink();
    await page.locator("#e2e-client-link").click();
    await page.waitForURL(/\/login/);
    await page.getByLabel("Email").waitFor({ timeout: 30_000 });
    check(!(await page.evaluate(() => window.__samePage === true)), "the app opened in the page Tag Manager was in");
    check(!(await page.evaluate(() => Boolean(window.google_tag_manager))), "Tag Manager is in the app's page");
    const leaked = G.net.google.filter((u) => /collect/.test(u) && /(signup|login|dashboard)/.test(decodeURIComponent(u)));
    check(leaked.length === 0, `an app address reached Google: ${leaked.join(", ")}`);
    // And arriving in a page that has a container anyway (a client-side move): the app reloads without it.
    await page.goto(`${APP}/features`);
    await waitFor("the container to load", () => page.evaluate(() => Boolean(window.google_tag_manager)));
    await page.evaluate(() => (window.__samePage = true));
    await page.evaluate(() => window.next?.router?.push("/login"));
    await page.getByLabel("Email").waitFor({ timeout: 30_000 });
    await waitFor("a fresh page", async () => !(await page.evaluate(() => window.__samePage === true)).valueOf());
    check(!(await page.evaluate(() => Boolean(window.google_tag_manager))), "Tag Manager survived into the app's page");
    await G.ctx.close();
  });
}

async function main() {
  console.log("Starting the mock Supabase…");
  await start("node", ["scripts/mock-supabase.mjs"], "Mock Supabase on");
  if (!process.argv.includes("--no-build")) {
    console.log("Building the app against it, with Echo on (a minute or two)…");
    execFileSync("npx", ["next", "build"], { cwd: root, env, stdio: "ignore" });
  }
  await start(process.execPath, ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", "3100"], "Ready");
  const browser = await chromium.launch();
  try {
    const owner = await signUpApi("Asha Rao", `release-owner-${RUN}@example.com`);
    const staffer = await signUpApi("Dev Mehta", `release-staff-${RUN}@example.com`);
    const student = await signUpApi("Kiran Das", `release-student-${RUN}@example.com`);
    // The owner's bootstrap, as docs/ADMIN_SETUP.md gives it. A Super Admin opens the Admin Center, not the app,
    // so Echo's staff cohort is tried by the team's Moderator (or Admin) accounts.
    await sql(`insert into public.platform_admin_memberships (user_id, role) values ('${owner.id}', 'super_admin') on conflict (user_id) do update set role = 'super_admin'`);
    await sql(`insert into public.platform_admin_memberships (user_id, role, granted_by) values ('${staffer.id}', 'moderator', '${owner.id}')`);
    await scenarios(browser, { owner, staffer, student });
    await demoScenarios(browser);
    await analyticsScenarios(browser);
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
