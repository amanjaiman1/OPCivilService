#!/usr/bin/env node
/**
 * Project DISCOVER, Phase 03, in a real browser: Release Studio and the
 * publication lifecycle, in a build where Discover is live
 * (NEXT_PUBLIC_DISCOVER_MODE=live: students get only what Release Studio
 * publishes), against the local mock Supabase with every migration applied,
 * Release Studio's included. Nothing here reaches a real project.
 *
 * Who may do what (the API, the Admin Center and the database), creating The
 * Next Chapter from the catalog, the six stages, saving and conflicts, review,
 * the preview, publishing by typing the title, the entry points (Home's card,
 * Help & feedback, Settings, /discover) and /whats-new without a new build, a
 * content correction, a new experience revision, a rollback, the announcement
 * as a Popup Studio draft and who it reaches, the figures, the demo, archiving,
 * and the "not set up" state.
 *
 *     npx playwright install chromium            # once
 *     npm run test:e2e:releases                   # builds (live) against the mock, then runs
 *     npm run test:e2e:releases -- --no-build     # reuse the last build, if it was a live one
 *     npm run test:e2e:releases -- --evidence     # also saves docs/discover/evidence/phase03
 *     npm run test:e2e:releases -- --evidence=phase04
 *
 * Every account here is local and thrown away at the end. The build points at
 * the mock, so build again before using the app for real.
 */
import { spawn, execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const APP = "http://localhost:3100";
const MOCK = "http://localhost:54321";
const PASSWORD = `Releases-${randomUUID()}`;
const RUN = Date.now().toString(36);
const R = "the-next-chapter";
const TITLE = "The Next Chapter";
// --evidence saves screenshots into docs/discover/evidence/phase03; --evidence=<folder> into that folder there.
const EVIDENCE_ARG = process.argv.find((a) => a === "--evidence" || a.startsWith("--evidence="));
const EVIDENCE = Boolean(EVIDENCE_ARG);
const SHOTS = join(root, "docs/discover/evidence", EVIDENCE_ARG?.includes("=") ? EVIDENCE_ARG.split("=")[1].replace(/[^a-z0-9-]/gi, "") : "phase03");
const DESKTOP = { viewport: { width: 1440, height: 900 } };
const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 };
const THEMES = [
  ["lavender", "lavender"],
  ["light", "white"],
  ["dark", "black"],
  ["crimson-liquid-glass", "crimson"],
];
// Features in The Next Chapter that are not public-safe (lib/discover/inventory.ts): never on /whats-new.
const NOT_PUBLIC = [
  "Echo: tell your study day in your own words",
  "Review before anything is saved",
  "Focus Mode: Pomodoro, Deep Work, Countdown and Stopwatch",
  "Add focused time to your Daily Journal",
  "Data Guardian in the Admin Center",
  "Runtime controls for Echo and Focus",
];
// The first chapter's headline, corrected in revision 2.
const CORRECTED = "momentum, corrected.";
// An app page's server answer carries its words in the page's data (the account gate draws the page
// itself in the browser): a published overview names its chapters; a missing one is the not-found page.
const NOT_FOUND = "NEXT_HTTP_ERROR_FALLBACK;404";

const mockEnv = Object.fromEntries(
  execFileSync("node", ["scripts/mock-supabase.mjs", "--print-env"], { cwd: root, encoding: "utf8" })
    .trim()
    .split("\n")
    .map((line) => line.split(/=(.*)/s).slice(0, 2)),
);
const env = { ...process.env, ...mockEnv, NEXT_TELEMETRY_DISABLED: "1", MOCK_APP_URL: APP, NEXT_PUBLIC_FOCUS_MODE: "on", NEXT_PUBLIC_DISCOVER_MODE: "live" };
delete env.VERCEL_ENV;
const ANON = mockEnv.NEXT_PUBLIC_SUPABASE_ANON_KEY;

/* ── processes ─────────────────────────────────────────────────── */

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

/* ── checks ────────────────────────────────────────────────────── */

let passed = 0;
const errors = [];
/** Messages a scenario expects (going offline on purpose), ignored whenever they arrive: they can come after the scenario ends. */
const expectedErrors = [];
const unexpectedErrors = () => errors.filter((e) => !expectedErrors.some((prefix) => e.startsWith(prefix)));
async function scenario(name, fn) {
  process.stdout.write(`• ${name} … `);
  await fn();
  passed++;
  console.log("✓");
}
function check(cond, message) {
  if (!cond) throw new Error(message);
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function waitFor(what, test, timeout = 20_000) {
  const until = Date.now() + timeout;
  for (;;) {
    const value = await test();
    if (value) return value;
    if (Date.now() > until) throw new Error(`timed out waiting for ${what}`);
    await sleep(300);
  }
}

/* ── the mock, the API ─────────────────────────────────────────── */

/** SQL as the database owner, like the Supabase SQL Editor. */
async function sql(query) {
  const res = await fetch(`${MOCK}/__mock/sql`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ sql: query }) });
  const body = await res.json();
  if (!res.ok) throw new Error(`SQL failed: ${JSON.stringify(body)}\n${query}`);
  return body;
}

async function signUp(name, email) {
  const res = await fetch(`${MOCK}/auth/v1/signup`, {
    method: "POST",
    headers: { "content-type": "application/json", apikey: ANON },
    body: JSON.stringify({ email, password: PASSWORD, data: { name } }),
  });
  const j = await res.json();
  check(res.ok && j.access_token, `couldn't sign up ${email}: ${JSON.stringify(j)}`);
  return { name, email, id: j.user.id, token: j.access_token };
}

/** The app's own routes, as its pages call them (same origin, bearer token). */
async function api(token, method, path, body, { origin = APP } = {}) {
  const headers = { origin };
  if (token) headers.authorization = `Bearer ${token}`;
  if (body !== undefined) headers["content-type"] = "application/json";
  const res = await fetch(`${APP}${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    /* not JSON */
  }
  return { status: res.status, body: json };
}
const data = (r) => r.body?.data;

/** A database function called straight through the Data API, as a browser could. */
async function rpcAs(token, fn, args = {}) {
  const res = await fetch(`${MOCK}/rest/v1/rpc/${fn}`, {
    method: "POST",
    headers: { "content-type": "application/json", apikey: ANON, authorization: `Bearer ${token ?? ANON}` },
    body: JSON.stringify(args),
  });
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null };
}

/** The bootstrap statement exactly as docs/ADMIN_SETUP.md gives it to the owner. */
function bootstrapSql(userId) {
  const guide = readFileSync(join(root, "docs", "ADMIN_SETUP.md"), "utf8");
  const block = /<!-- bootstrap-sql:start -->\s*```sql\n([\s\S]*?)```\s*<!-- bootstrap-sql:end -->/.exec(guide)?.[1];
  const placeholder = "00000000-0000-0000-0000-000000000000";
  check(block?.includes(placeholder), "the setup guide has the bootstrap SQL, with a placeholder for the user id");
  return block.replace(placeholder, userId);
}

const releaseRow = async () =>
  (await sql(`select id, status, working_state, version, current_revision, announce_revision, popup_campaign_id from public.platform_discover_releases where release_key = '${R}'`))[0] ?? null;
const revisions = async (id) =>
  sql(`select revision, kind, announce_revision, restored_from, fingerprint, reason, (snapshot -> 'release' ->> 'revision')::int as frozen from public.platform_discover_revisions where release_id = '${id}' order by revision`);
const audited = async (action) => (await sql(`select count(*)::int as n from public.platform_admin_audit_log where action = '${action}'`))[0].n;

/** A page as anyone gets it. */
const page = async (path) => {
  const res = await fetch(`${APP}${path}`);
  return { status: res.status, html: (await res.text()).replace(/<!-- -->/g, "") };
};

/* ── in the browser ────────────────────────────────────────────── */

function watch(p, label) {
  p.on("pageerror", (e) => errors.push(`${label}: ${e.message}`));
  p.on("console", (m) => {
    if (m.type() === "error" && !/Failed to load resource|net::ERR|status of 4\d\d|status of 503/.test(m.text())) errors.push(`${label} console: ${m.text()}`);
  });
}

async function newContext(browser, opts = {}) {
  const ctx = await browser.newContext({ ...DESKTOP, ...opts });
  await ctx.addInitScript(() => {
    try {
      localStorage.setItem("doordie:walkthrough:auto", "off");
    } catch {}
  });
  return ctx;
}

async function skipSleepPrompt(p, wait = 4000) {
  const prompt = p.getByTestId("sleep-prompt");
  if (await prompt.waitFor({ timeout: wait }).then(() => true, () => false)) {
    await prompt.getByRole("button", { name: "Skip for today" }).click();
    await prompt.waitFor({ state: "detached" });
  }
}

/** A student signs in once through the real screens (setup, the sleep check-in); the session is kept for later openings. */
async function enrol(browser, who) {
  const ctx = await newContext(browser);
  const p = await ctx.newPage();
  watch(p, who.name);
  await p.goto(`${APP}/login?next=%2Fdashboard`);
  await p.getByLabel("Email").fill(who.email);
  await p.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await p.getByRole("button", { name: "Sign in" }).click();
  const field = p.getByLabel("What should we call you?");
  if (await field.waitFor({ timeout: 10_000 }).then(() => true, () => false)) {
    if (!(await field.inputValue())) await field.fill(who.name);
    await p.getByRole("button", { name: "Continue" }).click();
    await p.getByText("Which attempt are you preparing for?").waitFor();
    await p.getByRole("button", { name: "Continue" }).click();
    await p.getByRole("button", { name: "Start my chronicle" }).click();
  }
  await skipSleepPrompt(p, 10_000);
  await p.getByRole("button", { name: /^Account:/ }).waitFor({ timeout: 30_000 });
  who.state = await ctx.storageState();
  await ctx.close();
}

/** A new opening of the app for a student already signed in: a new browser, the same session. */
async function opening(browser, who, opts = {}, path = "/dashboard") {
  const ctx = await newContext(browser, { storageState: who.state, ...opts });
  const p = await ctx.newPage();
  watch(p, who.name);
  await p.goto(`${APP}${path}`);
  await skipSleepPrompt(p, 2500);
  await p.getByRole("button", { name: /^Account:/ }).waitFor({ timeout: 30_000 });
  return { ctx, page: p };
}

/** Staff sign in on the ordinary page and land in the Admin Center. */
async function staff(browser, who, opts = {}) {
  const ctx = await newContext(browser, opts);
  const p = await ctx.newPage();
  watch(p, who.name);
  await p.goto(`${APP}/login`);
  await p.getByLabel("Email").fill(who.email);
  await p.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await p.getByRole("button", { name: "Sign in" }).click();
  try {
    const overview = p.getByRole("heading", { name: "Overview", level: 1 });
    const setup = p.getByLabel("What should we call you?");
    const account = p.getByRole("button", { name: /^Account:/ });
    const sleepPrompt = p.getByTestId("sleep-prompt");
    // A Super Admin lands in the Admin Center. An Admin or a Moderator lands in the app (a student
    // too): setup the first time, the sleep check-in once a day, then the Admin Center from there.
    const where = await Promise.race(
      [
        [overview, "admin"],
        [setup, "setup"],
        [account, "app"],
        [sleepPrompt, "sleep"],
      ].map(([l, w]) => l.waitFor({ timeout: 45_000 }).then(() => w, () => null)),
    );
    if (where === null) throw new Error("nothing appeared after signing in");
    if (where === "setup") {
      if (!(await setup.inputValue())) await setup.fill(who.name);
      await p.getByRole("button", { name: "Continue" }).click();
      await p.getByText("Which attempt are you preparing for?").waitFor();
      await p.getByRole("button", { name: "Continue" }).click();
      await p.getByRole("button", { name: "Start my chronicle" }).click();
    }
    if (where !== "admin") {
      await skipSleepPrompt(p, where === "app" ? 1500 : 10_000);
      await account.waitFor({ timeout: 30_000 });
      await p.goto(`${APP}/admin`);
      await overview.waitFor({ timeout: 30_000 });
    }
  } catch (e) {
    mkdirSync(join(root, ".debug"), { recursive: true });
    await p.screenshot({ path: join(root, ".debug", `staff-${who.name.replace(/\W+/g, "-")}.png`) });
    throw new Error(`${who.email} didn't reach the Admin Center (${p.url()}): ${e.message}`);
  }
  who.state = await ctx.storageState();
  return { ctx, page: p };
}

async function shot(p, name, { full = false } = {}) {
  if (!EVIDENCE) return;
  await sleep(450);
  await p.screenshot({ path: join(SHOTS, `${name}.jpg`), type: "jpeg", quality: 80, fullPage: full });
}

const studioNav = (p) => p.getByRole("navigation", { name: "Admin Center" }).getByRole("link", { name: "Release Studio", exact: true });

async function openEditor(p, id, stage = "identity") {
  await p.goto(`${APP}/admin/releases/${id}?stage=${stage}`);
  await p.getByTestId("release-editor").waitFor({ timeout: 30_000 });
  await p.getByTestId(`stage-${stage}`).waitFor();
}

/** The working copy as the server has it now. */
const working = async (token, id) => data(await api(token, "GET", `/api/admin/releases/${id}`));

/** Open the Preview stage and wait for the real pages in its frame: publishing names this preview. */
async function preview(p) {
  await p.getByTestId("stage-tab-preview").click();
  await p.getByTestId("stage-preview").waitFor();
  const frame = p.frameLocator('[data-testid="release-preview-frame"]');
  await frame.locator('[data-testid="discover"]').waitFor({ timeout: 30_000 });
  return frame;
}

/** Submit, preview, then publish as `kind`, typing the title: the owner's whole publication. */
async function publishFromStudio(p, { kind, note, shots = null }) {
  await p.getByTestId("stage-tab-publication").click();
  await p.getByTestId("release-submit").click();
  await waitFor("the release in review", async () => (await p.getByTestId("release-editor").getAttribute("data-working")) === "review");
  await preview(p);
  if (shots) await shot(p, shots.preview);
  await p.getByTestId("stage-tab-publication").click();
  const open = p.getByTestId("release-publish-open");
  await waitFor("Publish… to be offered", () => open.isEnabled());
  await open.click();
  const dialog = p.getByTestId("release-publish-dialog");
  await dialog.waitFor();
  const offered = await dialog.locator('input[name="kind"]').evaluateAll((els) => els.map((el) => el.value));
  if (kind) await dialog.locator(`input[name="kind"][value="${kind}"]`).check();
  if (note) await p.getByRole("dialog").getByLabel("Note for the history (optional)").fill(note);
  const confirm = p.getByTestId("release-publish-confirm");
  await p.getByTestId("release-publish-title").fill("The Next");
  check(await confirm.isDisabled(), "Publish now is offered before the whole title is typed");
  await p.getByTestId("release-publish-title").fill(TITLE);
  if (shots) await shot(p, shots.confirm);
  await confirm.click();
  await dialog.waitFor({ state: "detached", timeout: 20_000 });
  await waitFor("the editor to show the publication", async () => (await p.getByTestId("release-editor").getAttribute("data-status")) === "published" && (await p.getByTestId("release-editor").getAttribute("data-working")) === "draft");
  return offered;
}

/** Home's card, as a student sees it now. */
async function homeCard(p) {
  const card = p.getByTestId("discover-home-card");
  if (!(await card.count())) return null;
  return { state: await card.getAttribute("data-state"), action: (await p.getByTestId("discover-home-card-action").innerText()).trim(), text: (await card.innerText()).replace(/\s+/g, " ") };
}

async function openHelp(p) {
  await p.getByTestId("quick-actions-plus").click();
  await p.getByTestId("help-feedback-button").click();
}

/** A student explores every chapter of the release as it is now, then the closing: "completed". */
async function exploreAll(browser, who) {
  const { ctx, page: p } = await opening(browser, who, {}, `/discover/${R}`);
  await p.getByTestId("discover").waitFor({ timeout: 30_000 });
  const ids = await p.locator('[data-testid^="discover-chapter-link-"]').evaluateAll((els) => [...new Set(els.map((el) => el.getAttribute("data-testid").replace("discover-chapter-link-", "")))]);
  await p.goto(`${APP}/discover/${R}/${ids[0]}`);
  for (let i = 0; i < ids.length; i++) {
    await p.getByTestId("discover-chapter").waitFor();
    await p.getByTestId("discover-forward").click();
    await p.waitForURL(i < ids.length - 1 ? `${APP}/discover/${R}/${ids[i + 1]}` : `${APP}/discover/${R}/complete`);
  }
  await waitFor(`${who.name}'s release completed`, async () => (await p.getByTestId("discover-complete").getAttribute("data-status")) === "completed");
  await sleep(1500);
  // The same device from now on: its own copy of the account has the progress.
  who.state = await ctx.storageState();
  await ctx.close();
}

/** The chapters a student's overview lists, in order. */
async function chapterOrder(browser, who) {
  const { ctx, page: p } = await opening(browser, who, {}, `/discover/${R}`);
  await p.getByTestId("discover").waitFor({ timeout: 30_000 });
  const ids = await p.locator('[data-testid^="discover-chapter-link-"]').evaluateAll((els) => els.map((el) => el.getAttribute("data-testid").replace("discover-chapter-link-", "")));
  await ctx.close();
  return [...new Set(ids)];
}

/* ── the run ───────────────────────────────────────────────────── */

async function run(browser) {
  const owner = await signUp("Aman Owner", `releases-owner-${RUN}@example.com`);
  const admin = await signUp("Priya Admin", `releases-admin-${RUN}@example.com`);
  const mod = await signUp("Kabir Moderator", `releases-mod-${RUN}@example.com`);
  const asha = await signUp("Asha Verma", `releases-asha-${RUN}@example.com`);
  const ravi = await signUp("Ravi Kumar", `releases-ravi-${RUN}@example.com`);
  const mira = await signUp("Mira Shah", `releases-mira-${RUN}@example.com`);
  // Signed up before anything is published, and not opened again until the release is archived.
  const zara = await signUp("Zara Khan", `releases-zara-${RUN}@example.com`);
  // Writes in the diary when the announcement would appear; explores offline and signs out mid-chapter.
  const omar = await signUp("Omar Siddiqui", `releases-omar-${RUN}@example.com`);
  const lena = await signUp("Lena Joseph", `releases-lena-${RUN}@example.com`);
  await sql(bootstrapSql(owner.id));
  check((await api(owner.token, "POST", "/api/admin/access", { email: admin.email, role: "admin", reason: "Prepares releases" })).status === 200, "granting Admin");
  check((await api(owner.token, "POST", "/api/admin/access", { email: mod.email, role: "moderator", reason: "Moderates reviews" })).status === 200, "granting Moderator");
  for (const s of [asha, ravi, mira, zara, omar, lena]) await enrol(browser, s);
  let releaseId = null;

  await scenario("a live build with nothing published: no student sees Discover anywhere, and /whats-new has nothing", async () => {
    const empty = await page("/whats-new");
    check(empty.status === 200 && empty.html.includes('data-testid="whats-new-empty"'), `this isn't a live build (/whats-new answered ${empty.status}); build with NEXT_PUBLIC_DISCOVER_MODE=live or drop --no-build`);
    check(!empty.html.includes("Preview"), "/whats-new shows the owner's preview");
    check(/<meta name="robots" content="noindex/.test(empty.html), "an empty /whats-new isn't kept out of search");
    check((await page(`/whats-new/${R}`)).status === 404, "an unpublished release has a public page");
    check((await page("/discover")).html.includes("NEXT_HTTP_ERROR_FALLBACK;404"), "/discover shows something with nothing published");
    check(!(await page("/sitemap.xml")).html.includes("/whats-new"), "the sitemap lists /whats-new with nothing published");
    const { ctx, page: p } = await opening(browser, asha);
    await sleep(1200);
    check((await homeCard(p)) === null, "Home shows a card with nothing published");
    await openHelp(p);
    await p.getByRole("dialog").waitFor();
    check(!(await p.getByTestId("discover-help-entry").count()), "Help offers What's new with nothing published");
    await p.keyboard.press("Escape");
    await p.goto(`${APP}/settings`);
    await p.getByRole("heading", { name: "Settings", level: 1 }).waitFor();
    check(!(await p.getByTestId("discover-product-updates").count()), "Settings shows Product updates with nothing published");
    await ctx.close();
  });

  await scenario("who may use Release Studio: the API answers by role, the database again, and nothing crosses sites", async () => {
    check((await api(null, "GET", "/api/admin/releases")).status === 401, "no session isn't 401");
    check((await api(asha.token, "GET", "/api/admin/releases")).status === 403, "a student isn't refused");
    check((await api(mod.token, "GET", "/api/admin/releases")).status === 403, "a Moderator isn't refused");
    const list = await api(admin.token, "GET", "/api/admin/releases");
    check(list.status === 200 && data(list).releases.length === 0 && data(list).seeds.some((s) => s.id === R), `an Admin's list: ${JSON.stringify(list.body).slice(0, 300)}`);
    check((await api(owner.token, "GET", "/api/admin/releases")).status === 200, "the Super Admin's list");
    const crossSite = await api(owner.token, "POST", "/api/admin/releases", { source: "catalog", id: R }, { origin: "https://evil.example" });
    check(crossSite.status === 403 && crossSite.body?.code === "cross_site", `a cross-site create: ${crossSite.status}`);
    // The database functions are closed to browsers whoever calls them.
    for (const [who, token] of [["a student", asha.token], ["the Super Admin", owner.token], ["nobody", null]]) {
      const r = await rpcAs(token, "platform_admin_discover_list", { p_actor: owner.id });
      check(r.status === 401 || r.status === 403 || r.status === 404, `${who} called platform_admin_discover_list directly: ${r.status}`);
    }
    check((await releaseRow()) === null, "a refused request left a release behind");
  });

  await scenario("Release Studio is in the Admin Center's Publishing section: the journey and one primary action, Create a release", async () => {
    const { ctx, page: p } = await staff(browser, owner);
    const link = studioNav(p);
    check((await link.evaluate((a) => a.closest("div")?.querySelector("p")?.textContent?.trim())) === "Publishing", "Release Studio isn't in Publishing");
    await link.click();
    await p.getByTestId("release-studio").waitFor();
    await p.getByRole("heading", { name: "Release Studio", level: 1 }).waitFor();
    // Discover ONE: the four answers first (published, drafts, announcement, the next release), then one primary action.
    const glance = (await p.getByTestId("release-glance").innerText()).replace(/\s+/g, " ");
    for (const label of ["Published now", "Drafts", "Announcement", "Your next release"]) check(glance.toUpperCase().includes(label.toUpperCase()), `the overview doesn't answer "${label}": ${glance}`);
    check((await p.getByTestId("release-create-open").innerText()).includes("Create a release"), "no Create a release");
    check((await p.getByRole("link", { name: "Create a release", exact: true }).count()) === 1, "Create a release isn't the one primary action");
    check((await p.getByTestId("release-prepare-open").innerText()).includes("Prepare with AI"), "no Prepare with AI");
    await shot(p, "studio-overview-empty");
    await ctx.close();
    // A Moderator has no entry, and the page says it isn't theirs without asking for anything.
    const m = await staff(browser, mod);
    check(!(await studioNav(m.page).count()), "a Moderator has Release Studio in the menu");
    const asked = [];
    m.page.on("request", (r) => r.url().includes("/api/admin/releases") && asked.push(r.url()));
    await m.page.goto(`${APP}/admin/releases`);
    await m.page.getByRole("heading", { name: "Release Studio isn't part of your role" }).waitFor();
    check(asked.length === 0, `the page asked for releases anyway: ${asked}`);
    await m.ctx.close();
    const a = await staff(browser, admin);
    check(await studioNav(a.page).count(), "an Admin has no Release Studio");
    await a.ctx.close();
  });

  await scenario("an import that isn't a valid release is refused whole; The Next Chapter starts from the catalog as a draft", async () => {
    const bad = await api(owner.token, "POST", "/api/admin/releases", { source: "import", manifest: { id: "half-a-release", schemaVersion: 1, title: "Half" } });
    check(bad.status === 400 && /isn't a valid release/.test(bad.body?.error ?? ""), `a broken import: ${bad.status} ${bad.body?.error}`);
    check((await api(owner.token, "POST", "/api/admin/releases", { source: "catalog", id: "no-such-release" })).status === 400, "an unknown catalog release");
    check((await sql("select count(*)::int as n from public.platform_discover_releases"))[0].n === 0, "a refused import left a row");

    const { ctx, page: p } = await staff(browser, owner);
    await studioNav(p).click();
    await p.getByTestId("release-create-open").click();
    // Every time: the choice of Express Studio or Creative Studio, explicitly. The catalog is Creative Studio's.
    await p.getByTestId("release-modes").waitFor();
    check((await p.getByTestId("mode-express").innerText()).includes("Your update, ready to publish."), "no Express Studio");
    await p.getByTestId("mode-creative").click();
    const dialog = p.getByTestId("release-create");
    await dialog.waitFor();
    check(await dialog.getByRole("radio", { name: new RegExp(TITLE) }).isChecked(), "The Next Chapter isn't offered from the catalog");
    await shot(p, "studio-create");
    // A pasted manifest that isn't JSON says so, and nothing is created.
    await dialog.getByRole("button", { name: "Import a manifest" }).click();
    await p.getByTestId("release-import-text").fill("{ not json");
    await p.getByTestId("release-create-confirm").click();
    await p.getByTestId("release-create-error").waitFor();
    await dialog.getByRole("button", { name: "This version's catalog" }).click();
    await p.getByTestId("release-create-confirm").click();
    await p.waitForURL(/\/admin\/releases\/[0-9a-f-]{36}/, { timeout: 30_000 });
    await p.getByTestId("release-editor").waitFor();
    releaseId = new URL(p.url()).pathname.split("/").pop();
    const row = await releaseRow();
    check(row?.id === releaseId && row.status === "draft" && row.working_state === "draft" && row.version === 1 && row.current_revision === null, `the new release: ${JSON.stringify(row)}`);
    check((await revisions(releaseId)).length === 0, "a draft has a revision");
    check((await audited("discover.created")) === 1, "the creation isn't in the audit log");
    const tabs = await p.getByTestId("release-stages").locator("button").evaluateAll((els) => els.map((el) => el.getAttribute("data-testid")));
    check(JSON.stringify(tabs) === JSON.stringify(["identity", "inventory", "experience", "availability", "preview", "publication"].map((s) => `stage-tab-${s}`)), `the stages: ${tabs}`);
    await shot(p, "studio-identity");
    await ctx.close();
  });

  await scenario("the six stages: each shows its part of the release, says what's wrong, and the rail marks it", async () => {
    const { ctx, page: p } = await staff(browser, owner);
    await openEditor(p, releaseId, "inventory");
    const inventory = p.getByTestId("stage-inventory");
    const placed = await inventory.locator("li[data-chapter] li[data-feature]").count();
    check((await inventory.locator("li[data-chapter]").count()) === 7 && placed >= 40, `Inventory shows ${placed} features in its chapters`);
    check((await p.getByTestId("inventory-listed").locator("li[data-feature]").count()) >= 1, "Inventory lists nothing under All changes");
    check((await p.getByTestId("inventory-notes").locator("li").count()) >= 20, "Inventory has too few release notes");
    await shot(p, "studio-inventory");
    await p.getByTestId("stage-tab-experience").click();
    await p.getByTestId("experience-gallery").waitFor();
    await shot(p, "studio-experience");
    await p.getByTestId("stage-tab-availability").click();
    await p.getByTestId("availability-rows").waitFor();
    for (const t of ["availability-students", "availability-demo", "availability-public", "availability-announce"]) check(await p.getByTestId(t).count(), `${t} is missing`);
    await shot(p, "studio-availability");
    // A problem is named in its stage before anything is saved.
    await p.getByTestId("stage-tab-identity").click();
    const subtitle = p.getByTestId("identity-subtitle");
    const before = await subtitle.inputValue();
    await subtitle.fill("");
    await p.getByTestId("stage-issues-identity").waitFor({ timeout: 10_000 });
    await subtitle.fill(before);
    await p.getByTestId("stage-issues-identity").waitFor({ state: "detached", timeout: 10_000 });
    await ctx.close();
  });

  await scenario("the working copy saves itself; a save from an older version is refused, and nothing is overwritten", async () => {
    const { ctx, page: p } = await staff(browser, owner);
    await openEditor(p, releaseId);
    const summary = p.getByTestId("identity-summary");
    const original = await summary.inputValue();
    await summary.fill(`${original} ${RUN}`);
    await waitFor("the draft to save itself", async () => /^Saved/.test(await p.getByTestId("release-save-state").innerText()), 30_000);
    let w = await working(owner.token, releaseId);
    check(w.working.summary.endsWith(RUN) && w.version === 2, `the saved working copy: version ${w.version}`);
    // An API save that started from version 1 is refused.
    const stale = await api(admin.token, "PATCH", `/api/admin/releases/${releaseId}`, { manifest: { ...w.working, summary: original }, expectedVersion: 1 });
    check(stale.status === 409, `a stale save: ${stale.status}`);
    check((await working(owner.token, releaseId)).working.summary.endsWith(RUN), "the stale save overwrote the release");
    // Someone else saves while this page has changes of its own: the page says so and keeps both.
    await summary.fill(`${original} mine`);
    const theirs = await api(admin.token, "PATCH", `/api/admin/releases/${releaseId}`, { manifest: { ...w.working, summary: `${original} theirs` }, expectedVersion: w.version });
    check(theirs.status === 200, `the Admin's save: ${theirs.status}`);
    await p.getByTestId("release-conflict").waitFor({ timeout: 30_000 });
    check((await working(owner.token, releaseId)).working.summary.endsWith("theirs"), "the conflicting save overwrote theirs");
    await p.getByTestId("release-conflict-take").click();
    await waitFor("their version in the editor", async () => (await summary.inputValue()).endsWith("theirs"));
    await summary.fill(original);
    await waitFor("the summary put back", async () => (await working(owner.token, releaseId)).working.summary === original, 30_000);
    w = await working(owner.token, releaseId);
    check(w.check.ok, `the release no longer passes: ${JSON.stringify(w.check.issues.slice(0, 3))}`);
    await ctx.close();
  });

  await scenario("review: only a release that passes every check; in review it can't be changed, and it can go back to draft", async () => {
    const w = await working(owner.token, releaseId);
    const broken = await api(owner.token, "PATCH", `/api/admin/releases/${releaseId}`, { manifest: { ...w.working, subtitle: "" }, expectedVersion: w.version });
    check(broken.status === 200 && !data(broken).check.ok, "a working copy with no subtitle passes");
    const refused = await api(owner.token, "POST", `/api/admin/releases/${releaseId}/actions`, { action: "submit", expectedVersion: data(broken).version, key: randomUUID() });
    check(refused.status === 400 && /Fix what the stages list first/.test(refused.body?.error ?? ""), `submitting a failing release: ${refused.status} ${refused.body?.error}`);
    const fixed = await api(owner.token, "PATCH", `/api/admin/releases/${releaseId}`, { manifest: w.working, expectedVersion: data(broken).version });
    check(fixed.status === 200 && data(fixed).check.ok, "the fixed working copy");

    const { ctx, page: p } = await staff(browser, owner);
    await openEditor(p, releaseId, "publication");
    check((await p.getByTestId("release-publish-open").count()) === 0, "Publish… is offered before review");
    await p.getByTestId("release-submit").click();
    await waitFor("the release in review", async () => (await p.getByTestId("release-editor").getAttribute("data-working")) === "review");
    await p.getByTestId("release-readonly").waitFor();
    await p.getByTestId("stage-tab-identity").click();
    check(await p.getByTestId("identity-title").isDisabled(), "a release in review can be edited");
    const patch = await api(owner.token, "PATCH", `/api/admin/releases/${releaseId}`, { manifest: w.working, expectedVersion: (await releaseRow()).version });
    check(patch.status === 409 || patch.status === 400, `saving a release in review: ${patch.status}`);
    await p.getByTestId("stage-tab-publication").click();
    await p.getByTestId("release-return").click();
    await waitFor("the release back in draft", async () => (await p.getByTestId("release-editor").getAttribute("data-working")) === "draft");
    check((await audited("discover.submitted")) === 1 && (await audited("discover.returned")) === 1, "review isn't in the audit log");
    await ctx.close();
  });

  // A student has the app open while it's published: the card appears without a reload.
  const watching = await opening(browser, asha);
  await scenario("publishing: a Super Admin, after previewing it on a phone and a desktop, typing the title; an Admin can't", async () => {
    const before = await working(admin.token, releaseId);
    const tried = await api(admin.token, "POST", `/api/admin/releases/${releaseId}/publish`, { kind: "release", fingerprint: before.check.fingerprint, expectedVersion: before.version, confirm: TITLE, key: randomUUID() });
    check(tried.status === 403, `an Admin publishing: ${tried.status}`);
    const { ctx, page: p } = await staff(browser, owner);
    await openEditor(p, releaseId, "publication");
    await p.getByTestId("release-submit").click();
    await waitFor("the release in review", async () => (await p.getByTestId("release-editor").getAttribute("data-working")) === "review");
    check(await p.getByTestId("release-publish-open").isDisabled(), "Publish… is offered before the preview");
    const frame = await preview(p);
    await shot(p, "studio-preview-desktop");
    await p.getByRole("group", { name: "Device" }).getByRole("button", { name: "Phone" }).click();
    await frame.locator('[data-testid="discover"]').waitFor();
    await shot(p, "studio-preview-phone");
    // The frame is the real workspace, drawn from the server's pages: its links don't leave it.
    check((await frame.locator('[data-testid="discover-explore"]').count()) === 1, "the preview isn't the workspace's overview");
    await p.getByTestId("stage-tab-publication").click();
    const open = p.getByTestId("release-publish-open");
    await waitFor("Publish… to be offered", () => open.isEnabled());
    await shot(p, "studio-publication-ready");
    await open.click();
    const dialog = p.getByTestId("release-publish-dialog");
    await dialog.waitFor();
    const offered = await dialog.locator('input[name="kind"]').evaluateAll((els) => els.map((el) => el.value));
    check(JSON.stringify(offered) === '["release"]', `the first publication offers ${offered}`);
    await p.getByTestId("release-publish-title").fill("the next chapte");
    check(await p.getByTestId("release-publish-confirm").isDisabled(), "Publish now before the title is typed");
    await p.getByTestId("release-publish-title").fill(TITLE);
    await shot(p, "studio-publish-confirm");
    await p.getByTestId("release-publish-confirm").click();
    await dialog.waitFor({ state: "detached", timeout: 20_000 });
    await waitFor("published", async () => (await p.getByTestId("release-editor").getAttribute("data-status")) === "published");
    const row = await releaseRow();
    check(row.status === "published" && row.working_state === "draft" && row.current_revision === 1 && row.announce_revision === 1, `after publishing: ${JSON.stringify(row)}`);
    const revs = await revisions(releaseId);
    check(revs.length === 1 && revs[0].kind === "release" && revs[0].frozen === 1, `revision 1: ${JSON.stringify(revs)}`);
    check((await audited("discover.published")) === 1, "the publication isn't in the audit log");
    check((await p.getByTestId("publication-revisions").innerText()).includes("What students read"), "revision 1 isn't marked as what students read");
    await shot(p, "studio-published", { full: true });
    await studioNav(p).click();
    await p.getByTestId("release-current").waitFor();
    await shot(p, "studio-overview-published");
    await ctx.close();
    // The open dashboard heard it, and its card appeared without a reload.
    await waitFor("the open dashboard's card", async () => (await homeCard(watching.page))?.action === "Explore what's new", 30_000);
    await watching.ctx.close();
  });

  await scenario("students: Home's card, Help & feedback, Settings and /discover, at once and with no new build", async () => {
    const { ctx, page: p } = await opening(browser, asha);
    const card = await homeCard(p);
    check(card && card.state === "new" && card.action === "Explore what's new" && /What's new/i.test(card.text) && card.text.includes("A new chapter begins.") && !card.text.includes("Preview"), `Home's card: ${JSON.stringify(card)}`);
    await shot(p, "student-home-card");
    await openHelp(p);
    const entry = p.getByTestId("discover-help-entry");
    await entry.waitFor();
    const words = (await entry.innerText()).replace(/\s+/g, " ");
    check(words.includes("What's new in DoOrDie") && words.includes("Explore the latest improvements and discover new ways to prepare.") && (await p.getByTestId("discover-help-entry-new").count()) === 1, `Help's row: ${words}`);
    await shot(p, "student-help-entry");
    await p.keyboard.press("Escape");
    await p.goto(`${APP}/settings#updates`);
    const updates = p.getByTestId("discover-product-updates");
    await updates.waitFor();
    check((await p.getByRole("navigation", { name: "Settings sections" }).getByRole("link", { name: "Product updates" }).count()) === 1, "Settings has no Product updates jump");
    check((await p.getByTestId("discover-updates-action").innerText()).includes("Explore what's new"), "Settings doesn't offer Explore what's new");
    await updates.scrollIntoViewIfNeeded();
    await shot(p, "student-settings-updates");
    await p.getByTestId("discover-updates-action").click();
    await p.waitForURL(`${APP}/discover/${R}`);
    await p.getByTestId("discover").waitFor();
    await ctx.close();
    for (const path of ["/discover", `/discover/${R}`, `/discover/${R}/all-changes`, "/discover/history"]) {
      const r = await page(path);
      check(r.status === 200 && !r.html.includes(NOT_FOUND) && /noindex/.test(r.html), `${path} answered ${r.status}${r.html.includes(NOT_FOUND) ? ", not found" : ""}`);
    }
    check((await page("/discover")).html.includes("Intelligent Preparation"), "/discover doesn't carry the published release");
    check((await page(`/discover/${R}/no-such-chapter`)).html.includes(NOT_FOUND), "an unknown chapter isn't the not-found page");
  });

  await scenario("the public page: /whats-new shows public-safe features and public links only, and the sitemap lists it", async () => {
    const r = await page("/whats-new");
    check(r.status === 200 && r.html.includes(TITLE) && r.html.includes('data-testid="whats-new-chapters"') && !r.html.includes("Preview"), `/whats-new: ${r.status}`);
    for (const name of NOT_PUBLIC) check(!r.html.includes(name), `/whats-new names "${name}"`);
    const chapters = r.html.slice(r.html.indexOf('data-testid="whats-new-chapters"'), r.html.indexOf("</ol>", r.html.indexOf('data-testid="whats-new-chapters"')));
    check(chapters.length > 200 && !/href="\/(dashboard|settings|admin|discover|journal|goals|diary)/.test(chapters), "the release's chapters on /whats-new link into the app");
    check(r.html.includes('<link rel="canonical" href="http://localhost:3100/whats-new"/>') || r.html.includes('rel="canonical"'), "/whats-new has no canonical");
    check((await page(`/whats-new/${R}`)).status === 200, "the release's own address");
    check((await page("/sitemap.xml")).html.includes("/whats-new"), "the sitemap doesn't list /whats-new");
    if (EVIDENCE) {
      for (const [opts, name] of [[DESKTOP, "public-whats-new-desktop"], [PHONE, "public-whats-new-phone"]]) {
        const ctx = await newContext(browser, opts);
        const p = await ctx.newPage();
        await p.goto(`${APP}/whats-new`);
        await p.getByTestId("whats-new-chapters").waitFor();
        await shot(p, name);
        await shot(p, `${name}-full`, { full: true });
        await ctx.close();
      }
    }
  });

  if (EVIDENCE) {
    await scenario("evidence: the entry points and Release Studio in every theme, on a phone, with Reduce transparency and from the keyboard", async () => {
      const themed = async (who, mode, opts, extra = {}) => {
        const ctx = await newContext(browser, { ...(who.state ? { storageState: who.state } : {}), ...opts });
        await ctx.addInitScript(
          ([id, m, transparency]) => {
            localStorage.setItem(`upsc-chronicle-theme:${id}`, m);
            if (transparency) localStorage.setItem(`upsc-chronicle-transparency:${id}`, "reduced");
          },
          [who.id, mode, Boolean(extra.transparency)],
        );
        return ctx;
      };
      const LABEL = { lavender: "Lavender", light: "Light", dark: "Dark", "crimson-liquid-glass": "Crimson Liquid Glass" };
      for (const [mode, surface] of THEMES) {
        // A student's theme is part of the account: chosen in Appearance, as a student would.
        const { ctx, page: p } = await opening(browser, asha);
        await p.getByTestId("discover-home-card").waitFor({ timeout: 30_000 });
        await p.getByRole("button", { name: "Appearance" }).first().click();
        const dialog = p.getByRole("dialog", { name: "Appearance" });
        await dialog.waitFor();
        await dialog.getByRole("radiogroup", { name: "Theme" }).getByRole("radio", { name: new RegExp(`^${LABEL[mode]}`) }).click();
        await sleep(500);
        await p.keyboard.press("Escape");
        await dialog.waitFor({ state: "detached" });
        check((await p.evaluate(() => document.documentElement.getAttribute("data-surface"))) === surface, `the ${mode} theme didn't apply`);
        await shot(p, `theme-${mode}-home-card`);
        await ctx.close();
        const o = await themed(owner, mode, DESKTOP);
        const op = await o.newPage();
        await op.goto(`${APP}/admin/releases`);
        await op.getByTestId("release-current").waitFor({ timeout: 30_000 });
        await shot(op, `theme-${mode}-studio-overview`);
        await op.goto(`${APP}/admin/releases/${releaseId}?stage=publication`);
        await op.getByTestId("stage-publication").waitFor({ timeout: 30_000 });
        await shot(op, `theme-${mode}-studio-publication`);
        await o.close();
      }
      // Reduce transparency, on Crimson Liquid Glass, where it changes the most.
      const { ctx: rt, page: rp } = await opening(browser, asha);
      await rp.getByTestId("discover-home-card").waitFor({ timeout: 30_000 });
      const appearance = async () => {
        await rp.getByRole("button", { name: "Appearance" }).first().click();
        const d = rp.getByRole("dialog", { name: "Appearance" });
        await d.waitFor();
        await d.getByRole("switch", { name: /Reduce transparency/ }).click();
        await sleep(400);
        await rp.keyboard.press("Escape");
        await d.waitFor({ state: "detached" });
      };
      await appearance();
      check((await rp.evaluate(() => document.documentElement.getAttribute("data-transparency"))) === "reduced", "Reduce transparency didn't apply");
      await shot(rp, "reduced-transparency-home-card");
      // The keyboard: the card's one button is reached with Tab and shows where focus is.
      await rp.getByTestId("discover-home-card-action").focus();
      await rp.keyboard.press("Shift+Tab");
      await rp.keyboard.press("Tab");
      check(await rp.getByTestId("discover-home-card-action").evaluate((el) => el === document.activeElement && el.matches(":focus-visible")), "the card's button isn't reached from the keyboard");
      await shot(rp, "keyboard-home-card");
      await rp.keyboard.press("Enter");
      await rp.waitForURL(`${APP}/discover/${R}`);
      await rp.getByTestId("discover").waitFor();
      await appearance();
      await rt.close();
      // A phone: Home's card, Help's row, Settings, the Studio.
      const { ctx: pc, page: pp } = await opening(browser, asha, PHONE);
      await pp.getByTestId("discover-home-card").waitFor();
      await shot(pp, "phone-home-card");
      await openHelp(pp);
      await pp.getByTestId("discover-help-entry").waitFor();
      await shot(pp, "phone-help-entry");
      await pp.keyboard.press("Escape");
      await pp.goto(`${APP}/settings#updates`);
      await pp.getByTestId("discover-product-updates").waitFor();
      await pp.getByTestId("discover-product-updates").scrollIntoViewIfNeeded();
      await shot(pp, "phone-settings-updates");
      await pc.close();
      const { ctx: sc, page: sp } = await staff(browser, owner, PHONE);
      await sp.goto(`${APP}/admin/releases`);
      await sp.getByTestId("release-current").waitFor({ timeout: 30_000 });
      await shot(sp, "phone-studio-overview");
      await sp.goto(`${APP}/admin/releases/${releaseId}?stage=inventory`);
      await sp.getByTestId("stage-inventory").waitFor({ timeout: 30_000 });
      await shot(sp, "phone-studio-inventory");
      check(await sp.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), "the Studio scrolls sideways on a phone");
      await sc.close();
      // Reduced motion: the Discover workspace still and complete from the first frame.
      const { ctx: mc, page: mp } = await opening(browser, asha, { ...DESKTOP, reducedMotion: "reduce" }, `/discover/${R}`);
      await mp.getByTestId("discover").waitFor();
      const moving = await mp.getByTestId("discover").evaluate((el) => el.getAnimations({ subtree: true }).filter((a) => a.playState === "running").length);
      check(moving === 0, `${moving} animations run with reduced motion`);
      await shot(mp, "reduced-motion-discover");
      await mc.close();
    });
  }

  await scenario("progress: Continue exploring after a chapter, then a quieter Revisit the update once it's explored", async () => {
    const chapters = (await working(owner.token, releaseId)).working.chapters.map((c) => c.id);
    const { ctx, page: p } = await opening(browser, asha, {}, `/discover/${R}/${chapters[0]}`);
    await p.getByTestId("discover-chapter").waitFor();
    // "Mark explored and continue": explored, and the next chapter opens.
    await p.getByTestId("discover-forward").click();
    await p.waitForURL(`${APP}/discover/${R}/${chapters[1]}`);
    await sleep(600);
    await p.goto(`${APP}/dashboard`);
    await waitFor("Continue exploring", async () => (await homeCard(p))?.action === "Continue exploring");
    check((await p.getByTestId("discover-home-card-action").getAttribute("href")) === `/discover/${R}/${chapters[1]}`, "Continue exploring doesn't open where Asha left off");
    await shot(p, "student-home-card-continue");
    // Every other chapter, then Finish exploring on the last.
    await p.goto(`${APP}/discover/${R}/${chapters[1]}`);
    for (let i = 1; i < chapters.length; i++) {
      await p.getByTestId("discover-chapter").waitFor();
      await p.getByTestId("discover-forward").click();
      await p.waitForURL(i < chapters.length - 1 ? `${APP}/discover/${R}/${chapters[i + 1]}` : `${APP}/discover/${R}/complete`);
    }
    await p.getByTestId("discover-complete").waitFor();
    await waitFor("the release completed", async () => (await p.getByTestId("discover-complete").getAttribute("data-status")) === "completed");
    await p.goto(`${APP}/dashboard`);
    await waitFor("Revisit the update", async () => (await homeCard(p))?.action === "Revisit the update");
    check((await homeCard(p)).state === "completed", "the card doesn't know it's explored");
    await shot(p, "student-home-card-explored");
    await p.goto(`${APP}/settings#updates`);
    await p.getByTestId("discover-product-updates").waitFor();
    check((await p.getByTestId("discover-updates-status").innerText()).includes("Explored"), "Settings doesn't say Explored");
    await p.getByTestId("discover-product-updates").scrollIntoViewIfNeeded();
    await shot(p, "student-settings-history");
    asha.state = await ctx.storageState();
    await ctx.close();
  });

  await scenario("a content correction: the same chapters, revision 2, students keep their place, and nothing is announced again", async () => {
    const w = await working(owner.token, releaseId);
    const chapter = w.working.chapters[0];
    const { ctx, page: p } = await staff(browser, owner);
    await openEditor(p, releaseId, "experience");
    const headline = p.getByTestId(`chapter-${chapter.id}-headline`);
    check(chapter.headline.endsWith("momentum."), `the first chapter's headline is ${chapter.headline}`);
    await headline.fill(chapter.headline.replace(/momentum\.$/, CORRECTED));
    await waitFor("the correction saved", async () => /^Saved/.test(await p.getByTestId("release-save-state").innerText()), 30_000);
    const offered = await publishFromStudio(p, { kind: "correction", note: `A wording fix ${RUN}` });
    check(JSON.stringify(offered) === '["correction","experience"]', `a same-structure revision offers ${offered}`);
    const row = await releaseRow();
    const revs = await revisions(releaseId);
    check(row.current_revision === 2 && row.announce_revision === 1 && revs[1].kind === "correction" && revs[1].announce_revision === 1, `after the correction: ${JSON.stringify({ row, revs })}`);
    await ctx.close();
    const s = await opening(browser, asha);
    check((await homeCard(s.page))?.action === "Revisit the update", "a correction asked an explored student to explore again");
    await s.page.goto(`${APP}/discover/${R}/${chapter.id}`);
    await s.page.getByTestId("discover-chapter").waitFor();
    check((await s.page.getByTestId("discover-chapter").innerText()).includes(CORRECTED), "the corrected words aren't what students read");
    await s.ctx.close();
  });

  await scenario("a new experience revision: the chapters changed, so it can't be a correction; it is announced as new", async () => {
    const w = await working(owner.token, releaseId);
    const second = w.working.chapters[1];
    const { ctx, page: p } = await staff(browser, owner);
    await openEditor(p, releaseId, "inventory");
    await p.getByRole("button", { name: `Move ${second.title} down` }).click();
    await waitFor("the move saved", async () => /^Saved/.test(await p.getByTestId("release-save-state").innerText()), 30_000);
    const offered = await publishFromStudio(p, { shots: { preview: "studio-preview-experience", confirm: "studio-publish-experience" } });
    check(JSON.stringify(offered) === '["experience"]', `a changed structure offers ${offered}`);
    const row = await releaseRow();
    const revs = await revisions(releaseId);
    check(row.current_revision === 3 && row.announce_revision === 3 && revs[2].kind === "experience", `after the experience revision: ${JSON.stringify({ row, revs: revs.map((r) => r.kind) })}`);
    await ctx.close();
    const order = await chapterOrder(browser, asha);
    check(order.indexOf(second.id) === 2 && order.indexOf(w.working.chapters[2].id) === 1, `students read the chapters in the order ${order}`);
  });

  await scenario("a rollback: revision 1's own content again, as revision 4, with a reason, never announced again", async () => {
    const first = await working(owner.token, releaseId);
    const { ctx, page: p } = await staff(browser, owner);
    await openEditor(p, releaseId, "publication");
    await p.getByTestId("release-rollback-1").click();
    const dialog = p.getByRole("dialog", { name: "Roll back to revision 1?" });
    await dialog.waitFor();
    await dialog.getByLabel("Why").fill(`The new order confused people (${RUN})`);
    await dialog.getByRole("button", { name: "Roll back", exact: true }).click();
    await dialog.waitFor({ state: "detached" });
    await waitFor("revision 4", async () => (await releaseRow()).current_revision === 4);
    const row = await releaseRow();
    const revs = await revisions(releaseId);
    check(revs[3].kind === "rollback" && revs[3].restored_from === 1 && revs[3].announce_revision === 3 && row.announce_revision === 3 && revs[3].fingerprint === revs[0].fingerprint, `the rollback: ${JSON.stringify(revs[3])}`);
    check((await audited("discover.rolled_back")) === 1, "the rollback isn't in the audit log");
    // The working copy (the moved chapter) is kept; students read revision 1's words and order.
    check((await working(owner.token, releaseId)).working.chapters[2].id === first.working.chapters[2].id, "the rollback changed the working copy");
    const back = await page(`/discover/${R}/${first.working.chapters[0].id}`);
    check(!back.html.includes(CORRECTED) && back.html.includes("Your time becomes momentum."), "students don't read revision 1's words after rolling back to it");
    const order = await chapterOrder(browser, asha);
    check(order[1] === "a-more-personal-space", `after the rollback students read the chapters in the order ${order}`);
    await shot(p, "studio-revisions", { full: true });
    await ctx.close();
  });

  await scenario("the announcement: a Popup Studio draft from the What's new template, and once published there it reaches only students who haven't explored the release", async () => {
    const { ctx, page: p } = await staff(browser, owner);
    await openEditor(p, releaseId, "publication");
    await p.getByTestId("release-announce").click();
    await p.getByTestId("release-announcement").waitFor({ timeout: 20_000 });
    const row = await releaseRow();
    check(row.popup_campaign_id, "the announcement isn't linked to the release");
    const campaign = data(await api(owner.token, "GET", `/api/admin/popups/${row.popup_campaign_id}`));
    const c = campaign.campaign ?? campaign;
    const def = c.definition;
    check(c.status === "draft" && c.templateKey === "discover_release", `the campaign: ${c.status} ${c.templateKey}`);
    check(def.content.eyebrow === "THE NEXT CHAPTER" && def.content.headline === "A lot has changed." && def.content.subtitle === "Discover the improvements we have been building around your preparation.", `its words: ${JSON.stringify(def.content).slice(0, 300)}`);
    check(def.actions.primary.label === "Explore what's new" && def.actions.primary.target === "discover" && def.actions.secondary.label === "Maybe later", `its buttons: ${JSON.stringify(def.actions)}`);
    check(c.mode === "once" && c.delivery.interrupt === "next_opening", `its delivery: ${c.mode} ${JSON.stringify(c.delivery)}`);
    const before = await rpcAs(ravi.token, "platform_my_popups", {});
    check(before.status === 200 && !(before.body?.items ?? []).some((i) => i.id === c.id), `a draft reached a student: ${JSON.stringify(before.body).slice(0, 200)}`);
    // Ravi explores all of it now, while the campaign is still a draft.
    await exploreAll(browser, ravi);
    // Published in Popup Studio, as any campaign is.
    const pub = await api(owner.token, "POST", `/api/admin/popups/${c.id}/action`, { action: "publish", key: randomUUID(), expectedRevision: c.revision });
    check(pub.status === 200, `publishing the announcement: ${pub.status} ${JSON.stringify(pub.body)}`);
    await ctx.close();

    // Mira hasn't explored it: it shows once, at the next opening.
    const m1 = await opening(browser, mira);
    const dialog = m1.page.getByRole("dialog", { name: "A lot has changed." });
    await dialog.waitFor({ timeout: 30_000 });
    const text = (await dialog.innerText()).replace(/\s+/g, " ");
    check(text.includes("THE NEXT CHAPTER") && text.includes("Discover the improvements we have been building around your preparation."), `the popup: ${text}`);
    await shot(m1.page, "student-popup-desktop");
    await dialog.getByRole("button", { name: "Explore what's new" }).click();
    await m1.page.waitForURL(/\/discover/, { timeout: 20_000 });
    await m1.page.getByTestId("discover").waitFor();
    await m1.ctx.close();
    const m2 = await opening(browser, mira);
    await sleep(3000);
    check(!(await m2.page.getByRole("dialog", { name: "A lot has changed." }).count()), "the announcement came back at a later opening");
    await m2.ctx.close();
    // Ravi explored all of it (revision 3 was announced as new) before the campaign was published: nothing for him.
    const r1 = await opening(browser, ravi);
    await sleep(3500);
    check(!(await r1.page.getByRole("dialog", { name: "A lot has changed." }).count()), "a student who explored the announced revision was announced it");
    await r1.ctx.close();
    // Asha finished revision 1, before revision 3 was announced as new: she is invited back once. Maybe later, on a phone.
    const a1 = await opening(browser, asha, { ...PHONE, reducedMotion: "reduce" });
    const ad = a1.page.getByRole("dialog", { name: "A lot has changed." });
    await ad.waitFor({ timeout: 30_000 });
    await shot(a1.page, "student-popup-phone");
    await ad.getByRole("button", { name: "Maybe later" }).click();
    await ad.waitFor({ state: "detached" });
    await a1.ctx.close();
    const a2 = await opening(browser, asha);
    await sleep(3000);
    check(!(await a2.page.getByRole("dialog", { name: "A lot has changed." }).count()), "Maybe later came back within the day");
    await a2.ctx.close();
    // Someone who joins after the release gets Home's card. (Whether they also get the popup depends on
    // the day they finished setup, which is a date without a time: from the day after the release they
    // don't; tests/discover-integration.test.ts covers it. Here everything happens on one day.)
    const late = await signUp("Neha Late", `releases-late-${RUN}@example.com`);
    await enrol(browser, late);
    const l1 = await opening(browser, late);
    await l1.page.getByTestId("discover-home-card").waitFor({ timeout: 20_000 });
    check((await homeCard(l1.page))?.action === "Explore what's new", "a student who joined later has no card");
    await l1.ctx.close();
  });

  await scenario("the announcement never interrupts writing: it waits while the diary is open, and comes once the student leaves it", async () => {
    const { ctx, page: p } = await opening(browser, omar, {}, "/diary?new=1");
    await p.getByTestId("diary-writing").waitFor({ timeout: 30_000 });
    await p.getByTestId("diary-body").click();
    await p.keyboard.type("A quiet evening of revision.", { delay: 20 });
    await sleep(6000);
    check(!(await p.getByRole("dialog", { name: "A lot has changed." }).count()), "the announcement appeared over the diary");
    await p.getByTestId("diary-finish").click();
    await p.getByTestId("diary-library").waitFor({ timeout: 20_000 });
    await p.goto(`${APP}/dashboard`);
    await p.getByRole("dialog", { name: "A lot has changed." }).waitFor({ timeout: 30_000 });
    await shot(p, "student-popup-after-writing");
    await p.getByRole("dialog", { name: "A lot has changed." }).getByRole("button", { name: "Maybe later" }).click();
    await ctx.close();
  });

  await scenario("offline: a chapter marked explored is kept on the device and reaches the account once back online", async () => {
    const ids = (await working(owner.token, releaseId)).working.chapters.map((c) => c.id);
    const { ctx, page: p } = await opening(browser, lena, {}, `/discover/${R}/${ids[0]}`);
    await p.getByTestId("discover-chapter").waitFor({ timeout: 30_000 });
    // The next chapter's page is fetched ahead; then the connection goes.
    await sleep(1500);
    await ctx.setOffline(true);
    await p.getByTestId("discover-forward").click();
    await waitFor("the record on the device", async () => {
      const rec = await p.evaluate(() => {
        const key = Object.keys(localStorage).find((k) => k.startsWith("upsc-chronicle-store:"));
        return key ? JSON.parse(localStorage.getItem(key)).state?.profile?.discover?.["the-next-chapter"] ?? null : null;
      });
      return rec?.chapters?.includes(ids[0]);
    });
    check(!(await p.locator("[role=alert]").filter({ hasText: /went wrong|error/i }).count()), "going offline broke the page");
    await ctx.setOffline(false);
    // Offline, Next can't fetch the next chapter and says so in the console before trying again: expected here.
    expectedErrors.push(`${lena.name} console: Failed to fetch RSC payload`);
    const cloud = await waitFor(
      "the record in the cloud copy",
      async () => {
        const snap = await (await fetch(`${MOCK}/__mock/snapshot?email=${encodeURIComponent(lena.email)}`)).json();
        const r = snap?.data?.profile?.discover?.["the-next-chapter"];
        return r?.chapters?.includes(ids[0]) ? r : null;
      },
      40_000,
    );
    check(!Object.keys(cloud).some((k) => !["v", "status", "at", "chapters", "resume", "seen"].includes(k)), `the record holds more than progress: ${Object.keys(cloud)}`);
    // Signing out in the middle of a chapter: the next account on this browser starts with none of it.
    await p.getByRole("button", { name: /^Account:/ }).click();
    await p.getByRole("dialog", { name: "Account" }).getByRole("button", { name: "Sign out" }).click();
    await p.waitForURL(/\/welcome|\/login|\/$/, { timeout: 20_000 });
    const leftover = await p.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("upsc-chronicle-store:")).map((k) => localStorage.getItem(k)).join("").includes("the-next-chapter"));
    check(!leftover, "Lena's progress stayed in the browser after signing out");
    await p.goto(`${APP}/discover/${R}`);
    await p.waitForURL(/\/login|\/welcome/, { timeout: 20_000 });
    await ctx.close();
  });

  await scenario("the figures: counted from students' synced progress, five or more at a time, staff not counted", async () => {
    const f = await api(owner.token, "GET", `/api/admin/releases/${releaseId}/insights?fresh=1`);
    const x = data(f);
    check(f.status === 200 && x.available === true && x.minimum === 5, `the figures: ${JSON.stringify(f.body)}`);
    check(x.reached === null && x.completed === null, `fewer than five are shown as numbers: ${JSON.stringify(x)}`);
    check((await api(mod.token, "GET", `/api/admin/releases/${releaseId}/insights`)).status === 403, "a Moderator reads the figures");
    const { ctx, page: p } = await staff(browser, owner);
    await studioNav(p).click();
    await p.getByTestId("release-figures").waitFor({ timeout: 20_000 });
    check((await p.getByTestId("release-figures").innerText()).includes("fewer than 5"), "the figures don't say fewer than 5");
    await shot(p, "studio-overview-figures");
    await ctx.close();
  });

  await scenario("the demo: the published release on the sample account, its progress in memory, nothing written, no announcement", async () => {
    const ctx = await newContext(browser);
    const p = await ctx.newPage();
    watch(p, "demo");
    const writes = [];
    ctx.on("request", (r) => {
      const u = r.url();
      if (r.method() !== "GET" && r.method() !== "HEAD" && !u.includes("/_next/") && (u.startsWith(MOCK) || u.includes("/api/"))) writes.push(`${r.method()} ${u}`);
    });
    await p.goto(`${APP}/demo`);
    await p.getByRole("button", { name: /Start the demo/ }).first().click();
    await p.getByTestId("quick-actions-plus").waitFor({ timeout: 30_000 });
    await sleep(1500);
    check((await homeCard(p))?.action === "Explore what's new", "the demo has no card");
    check(!(await p.getByRole("dialog", { name: "A lot has changed." }).count()), "the demo was announced the release");
    await p.getByTestId("discover-home-card-action").click();
    await p.getByTestId("discover").waitFor();
    const skip = p.getByTestId("discover-skip-intro");
    if (await skip.count()) await skip.evaluate((el) => el.click()).catch(() => undefined);
    await p.getByTestId("discover-explore").click();
    await p.getByTestId("discover-chapter").waitFor();
    await p.getByTestId("discover-forward").click();
    await p.waitForURL(/\/discover\/the-next-chapter\/[a-z-]+$/);
    await sleep(800);
    const keys = await p.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("upsc-chronicle-store:")));
    check(keys.length === 0, `the demo stored records: ${keys}`);
    check(writes.length === 0, `the demo wrote: ${writes.join(", ")}`);
    await ctx.close();
  });

  await scenario("archiving: a reason, then off Home, Help, Settings, /discover and /whats-new, with the announcement no longer shown", async () => {
    // An Admin may prepare but not archive: the database asks for releases.publish.
    const v = (await releaseRow()).version;
    const tried = await api(admin.token, "POST", `/api/admin/releases/${releaseId}/actions`, { action: "archive", expectedVersion: v, reason: "Not mine to archive", key: randomUUID() });
    check(tried.status === 403, `an Admin archiving: ${tried.status}`);
    const { ctx, page: p } = await staff(browser, owner);
    await openEditor(p, releaseId, "publication");
    await p.getByTestId("release-archive-open").click();
    const dialog = p.getByRole("dialog", { name: `Archive ${TITLE}?` });
    await dialog.waitFor();
    await dialog.getByLabel("Why").fill(`Replaced by the next release (${RUN})`);
    // Left live in Popup Studio on purpose: Discover itself must not show an archived release's campaign.
    // (Ending it with the archive is tests/e2e/discover-one.e2e.mjs's.)
    await dialog.getByTestId("archive-end-announcement").uncheck();
    await dialog.getByRole("button", { name: "Archive", exact: true }).click();
    await dialog.waitFor({ state: "detached" });
    await waitFor("archived", async () => (await releaseRow()).status === "archived");
    await studioNav(p).click();
    await p.getByTestId(`release-row-${R}`).waitFor();
    check((await p.getByTestId("release-warnings").innerText()).includes("is archived, but its announcement is still published in Popup Studio"), "the overview doesn't say the archived release's campaign is still published");
    await shot(p, "studio-overview-archived");
    await ctx.close();
    check((await revisions(releaseId)).length === 4, "archiving changed the revisions");
    // Zara never explored it, and its campaign is still published in Popup Studio: she isn't shown it.
    const s = await opening(browser, zara);
    await sleep(4500);
    check((await homeCard(s.page)) === null, "Home still shows an archived release");
    check(!(await s.page.getByRole("dialog", { name: "A lot has changed." }).count()), "an archived release was announced");
    await openHelp(s.page);
    await s.page.getByRole("dialog").first().waitFor();
    check(!(await s.page.getByTestId("discover-help-entry").count()), "Help still offers an archived release");
    await s.page.keyboard.press("Escape");
    await s.page.goto(`${APP}/settings`);
    await s.page.getByRole("heading", { name: "Settings", level: 1 }).waitFor();
    check(!(await s.page.getByTestId("discover-product-updates").count()), "Settings still lists an archived release");
    await s.ctx.close();
    check((await page(`/discover/${R}`)).html.includes("NEXT_HTTP_ERROR_FALLBACK;404"), "/discover still shows an archived release");
    check((await page("/whats-new")).html.includes('data-testid="whats-new-empty"'), "/whats-new still shows an archived release");
    check((await page(`/whats-new/${R}`)).status === 404, "an archived release keeps its public address");
    // The public functions never return anything but published revisions.
    check((await rpcAs(null, "platform_public_discover_release", { p_key: R })).body === null, "the public function returns an archived release");
  });

  await scenario("where Release Studio's database functions are missing, it says it isn't set up, and offers nothing", async () => {
    await sql("drop function public.platform_admin_discover_list(uuid)");
    const { ctx, page: p } = await staff(browser, owner);
    await studioNav(p).click();
    await p.getByTestId("releases-not-set-up").waitFor({ timeout: 20_000 });
    check(!(await p.getByTestId("release-create-open").count()), "Create a release is offered where nothing can be created");
    await shot(p, "studio-not-set-up");
    await ctx.close();
  });

  await scenario("no page error or console error anywhere in the run", async () => {
    check(unexpectedErrors().length === 0, unexpectedErrors().join("\n"));
  });
}

async function main() {
  if (EVIDENCE) mkdirSync(SHOTS, { recursive: true });
  console.log("Starting the mock Supabase…");
  await start("node", ["scripts/mock-supabase.mjs"], "Mock Supabase on");
  // `next start` keeps the pages and answers it cached on disk from one run to the next, and the
  // build itself reads that data cache when it prerenders; the mock's database starts empty each
  // time, so both are cleared: what a page shows here must come from this run.
  const clearCaches = () => [".next/server/route-cache", ".next/cache/fetch-cache"].forEach((dir) => rmSync(join(root, dir), { recursive: true, force: true }));
  if (!process.argv.includes("--no-build")) {
    console.log("Building the app against it, with Discover live (a few minutes)…");
    clearCaches();
    execFileSync("npx", ["next", "build"], { cwd: root, env, stdio: "ignore" });
  }
  clearCaches();
  await start(process.execPath, ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", "3100"], "Ready");
  const browser = await chromium.launch();
  try {
    await run(browser);
    console.log(`\nAll ${passed} scenarios passed.`);
    if (EVIDENCE) writeFileSync(join(SHOTS, "run.json"), `${JSON.stringify({ run: RUN, at: new Date().toISOString(), scenarios: passed }, null, 2)}\n`);
  } catch (e) {
    console.log("✗");
    console.error(`\n${e.stack ?? e}`);
    if (unexpectedErrors().length) console.error(`\nPage errors:\n${unexpectedErrors().join("\n")}`);
    process.exitCode = 1;
  } finally {
    await browser.close().catch(() => {});
    stopAll();
  }
}

main();
