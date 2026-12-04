#!/usr/bin/env node
/**
 * Project DISCOVER ONE in a real browser: Express Studio and Creative Studio
 * on the same release engine, in a build where Discover is live, against the
 * local mock Supabase with every migration applied. Nothing reaches a real
 * project; nothing real is published or announced.
 *
 *   A  Creative Studio: The Next Chapter from the catalog, a chapter edited,
 *      previewed, published and announced, then the announcement paused and
 *      resumed from Release Studio.
 *   B  Express Studio: a package describing improvements the code inventory
 *      doesn't know, checked, previewed and published; every entry point.
 *   C  Switching: Express → Creative (a chapter edited) → Express, the edit
 *      kept, the preview redrawn.
 *   D  One linked campaign, its words from the package, delivered only to
 *      students who haven't explored the release.
 *   E  The announcement failing after the release published: said honestly,
 *      retried alone, no second publication, no second campaign.
 *   F  What was there before: the published release, its revision, students'
 *      progress, its campaign, a draft that still edits.
 *   G  Hostile and broken packages: refused or adjusted, said in plain words,
 *      a fix applied without editing the file, nothing stored.
 *   H  Recovery: the complete package downloaded, the release lost, the file
 *      imported again: a draft, nothing published, nothing announced.
 *   And the new pages in four themes and five widths: axe, sideways scroll.
 *
 *     npm run test:e2e:discover-one                  # builds (live) against the mock, then runs
 *     npm run test:e2e:discover-one -- --no-build    # reuse the last live build
 *     npm run test:e2e:discover-one -- --evidence    # also saves docs/discover-one/evidence
 */
import { spawn, execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const APP = "http://localhost:3100";
const MOCK = "http://localhost:54321";
const PASSWORD = `DiscoverOne-${randomUUID()}`;
const RUN = Date.now().toString(36);
const TNC = "the-next-chapter";
const TNE = "the-next-evolution";
const EVIDENCE = process.argv.includes("--evidence");
const SHOTS = join(root, "docs/discover-one/evidence");
const DESKTOP = { viewport: { width: 1440, height: 900 } };
const THEMES = ["lavender", "light", "dark", "crimson-liquid-glass"];
const WIDTHS = [320, 390, 768, 1024, 1440];
const AXE = readFileSync(join(root, "node_modules/axe-core/axe.min.js"), "utf8");
const PACKAGE = readFileSync(join(root, "src/lib/discover/packages/the-next-evolution.discover.json"), "utf8");

const mockEnv = Object.fromEntries(
  execFileSync("node", ["scripts/mock-supabase.mjs", "--print-env"], { cwd: root, encoding: "utf8" })
    .trim()
    .split("\n")
    .map((line) => line.split(/=(.*)/s).slice(0, 2)),
);
const env = { ...process.env, ...mockEnv, NEXT_TELEMETRY_DISABLED: "1", MOCK_APP_URL: APP, NEXT_PUBLIC_FOCUS_MODE: "on", NEXT_PUBLIC_DISCOVER_MODE: "live" };
delete env.VERCEL_ENV;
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
const errors = [];
const expectedErrors = [];
const unexpectedErrors = () => errors.filter((e) => !expectedErrors.some((x) => e.includes(x)));
const a11y = { axe: [], overflow: [] };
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

/* ── the mock and the API ──────────────────────────────────────── */

async function sql(query) {
  const res = await fetch(`${MOCK}/__mock/sql`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ sql: query }) });
  const body = await res.json();
  if (!res.ok) throw new Error(`SQL failed: ${JSON.stringify(body)}\n${query}`);
  return body;
}
async function signUp(name, email) {
  const res = await fetch(`${MOCK}/auth/v1/signup`, { method: "POST", headers: { "content-type": "application/json", apikey: ANON }, body: JSON.stringify({ email, password: PASSWORD, data: { name } }) });
  const j = await res.json();
  check(res.ok && j.access_token, `couldn't sign up ${email}: ${JSON.stringify(j)}`);
  return { name, email, id: j.user.id, token: j.access_token };
}
async function api(token, method, path, body) {
  const headers = { origin: APP };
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
async function rpcAs(token, fn, args = {}) {
  const res = await fetch(`${MOCK}/rest/v1/rpc/${fn}`, { method: "POST", headers: { "content-type": "application/json", apikey: ANON, authorization: `Bearer ${token ?? ANON}` }, body: JSON.stringify(args) });
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null };
}
function bootstrapSql(userId) {
  const guide = readFileSync(join(root, "docs", "ADMIN_SETUP.md"), "utf8");
  const block = /<!-- bootstrap-sql:start -->\s*```sql\n([\s\S]*?)```\s*<!-- bootstrap-sql:end -->/.exec(guide)?.[1];
  return block.replace("00000000-0000-0000-0000-000000000000", userId);
}
const row = async (key) => (await sql(`select id, status, working_state, version, current_revision, popup_campaign_id, working from public.platform_discover_releases where release_key = '${key}'`))[0] ?? null;
const revisionCount = async (key) => (await sql(`select count(*)::int as n from public.platform_discover_revisions v join public.platform_discover_releases r on r.id = v.release_id where r.release_key = '${key}'`))[0].n;
const campaignsFor = async (title) => (await sql(`select id, status from public.platform_popup_campaigns where template_key = 'discover_release' and name like '${title}:%'`));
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
async function newContext(browser, opts = {}, theme = null, who = null) {
  const ctx = await browser.newContext({ ...DESKTOP, ...opts });
  await ctx.addInitScript(
    ([id, m]) => {
      try {
        localStorage.setItem("doordie:walkthrough:auto", "off");
        if (id && m) localStorage.setItem(`upsc-chronicle-theme:${id}`, m);
      } catch {}
    },
    [who?.id ?? null, theme],
  );
  return ctx;
}
async function skipSleepPrompt(p, wait = 4000) {
  const prompt = p.getByTestId("sleep-prompt");
  if (await prompt.waitFor({ timeout: wait }).then(() => true, () => false)) {
    await prompt.getByRole("button", { name: "Skip for today" }).click();
    await prompt.waitFor({ state: "detached" });
  }
}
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
async function opening(browser, who, opts = {}, path = "/dashboard") {
  const ctx = await newContext(browser, { storageState: who.state, ...opts });
  const p = await ctx.newPage();
  watch(p, who.name);
  await p.goto(`${APP}${path}`);
  await skipSleepPrompt(p, 2500);
  await p.getByRole("button", { name: /^Account:/ }).waitFor({ timeout: 30_000 });
  return { ctx, page: p };
}
/** The owner, signed in once through the real screens, then reused (as the Admin Center keeps a session). */
async function staff(browser, who, opts = {}, theme = null) {
  if (!who.state) {
    const ctx = await newContext(browser);
    const p = await ctx.newPage();
    watch(p, who.name);
    await p.goto(`${APP}/login`);
    await p.getByLabel("Email").fill(who.email);
    await p.getByLabel("Password", { exact: true }).fill(PASSWORD);
    await p.getByRole("button", { name: "Sign in" }).click();
    await p.getByRole("heading", { name: "Overview", level: 1 }).waitFor({ timeout: 45_000 });
    who.state = await ctx.storageState();
    await ctx.close();
  }
  const ctx = await newContext(browser, { storageState: who.state, ...opts }, theme, who);
  const p = await ctx.newPage();
  watch(p, who.name);
  return { ctx, page: p };
}
async function shot(p, name, { full = false, at = null } = {}) {
  if (!EVIDENCE) return;
  // The admin pages scroll inside their own panel, so a full-page shot can't reach below the fold:
  // bring the part the picture is about to the top first.
  if (at) await p.getByTestId(at).evaluate((el) => el.scrollIntoView({ block: "start" }));
  await sleep(500);
  await p.screenshot({ path: join(SHOTS, `${name}.jpg`), type: "jpeg", quality: 72, fullPage: full });
}
async function axeOn(p, label) {
  await p.addScriptTag({ content: AXE });
  const v = await p.evaluate(async () => {
    const r = await axe.run(document, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] }, resultTypes: ["violations"] });
    return r.violations.map((x) => ({ id: x.id, impact: x.impact, nodes: x.nodes.length, targets: x.nodes.slice(0, 3).map((n) => n.target.join(" ")) }));
  });
  a11y.axe.push({ page: label, violations: v });
  check(!v.length, `axe on ${label}: ${JSON.stringify(v).slice(0, 600)}`);
}
const fits = (p) => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
const homeCard = async (p) => {
  const card = p.getByTestId("discover-home-card");
  if (!(await card.count())) return null;
  return { action: (await p.getByTestId("discover-home-card-action").innerText()).trim(), text: (await card.innerText()).replace(/\s+/g, " ") };
};
/** Uploads a package file in Express Studio's upload and waits for the report. */
async function upload(p, name, text) {
  await p.getByTestId("package-file").setInputFiles({ name, mimeType: "application/json", buffer: Buffer.from(text) });
  await p.getByTestId("package-report").waitFor({ timeout: 30_000 });
  await waitFor("the check to settle", async () => !(await p.getByText("Checking again…").count()), 20_000);
}
/** The Express or Creative preview frame, drawn. */
async function previewFrame(p) {
  const frame = p.frameLocator('[data-testid="release-preview-frame"]');
  await frame.locator('[data-testid="discover"], [data-testid="release-preview-public"]').first().waitFor({ timeout: 30_000 });
  return frame;
}
/** Types the title and confirms the publication dialog. */
async function confirmPublish(p, title) {
  const dialog = p.getByTestId("release-publish-dialog");
  await dialog.waitFor();
  await p.getByTestId("release-publish-title").fill(title);
  await p.getByTestId("release-publish-confirm").click();
}

/* ── the run ───────────────────────────────────────────────────── */

async function run(browser) {
  const owner = await signUp("Aman Owner", `one-owner-${RUN}@example.com`);
  const nia = await signUp("Nia Rao", `one-nia-${RUN}@example.com`);
  const tom = await signUp("Tom Paul", `one-tom-${RUN}@example.com`);
  await sql(bootstrapSql(owner.id));
  for (const s of [nia, tom]) await enrol(browser, s);
  if (EVIDENCE) {
    rmSync(SHOTS, { recursive: true, force: true });
    mkdirSync(SHOTS, { recursive: true });
  }
  let tnc = null;
  let tne = null;

  await scenario("Release Studio's home answers the four questions, and Create a release offers two ways every time", async () => {
    const { ctx, page: p } = await staff(browser, owner);
    await p.goto(`${APP}/admin/releases`);
    await p.getByTestId("release-glance").waitFor({ timeout: 30_000 });
    const glance = (await p.getByTestId("release-glance").innerText()).replace(/\s+/g, " ");
    for (const q of ["PUBLISHED NOW", "DRAFTS", "ANNOUNCEMENT", "YOUR NEXT RELEASE"]) check(glance.toUpperCase().includes(q), `no answer to ${q}: ${glance}`);
    check(glance.includes("Nothing yet"), "the empty state isn't plain");
    await shot(p, "01-landing-empty");
    await p.getByTestId("release-create-open").click();
    await p.getByTestId("release-modes").waitFor();
    const express = await p.getByTestId("mode-express").innerText();
    const creative = await p.getByTestId("mode-creative").innerText();
    check(express.includes("Your update, ready to publish.") && /Upload\s*Preview\s*Publish/.test(express.replace(/\s+/g, " ")) && express.includes("Recommended"), `Express Studio's choice: ${express}`);
    check(creative.includes("Create something entirely your own.") && /Design\s*Customize\s*Review\s*Publish/.test(creative.replace(/\s+/g, " ")), `Creative Studio's choice: ${creative}`);
    check(new URL(p.url()).pathname === "/admin/releases/new" && !new URL(p.url()).searchParams.get("mode"), "a mode was chosen for the owner");
    await shot(p, "02-mode-selection");
    await ctx.close();
  });

  await scenario("A: Creative Studio, as before: the catalog, a chapter edited, previewed, published and announced from the same place", async () => {
    const { ctx, page: p } = await staff(browser, owner);
    await p.goto(`${APP}/admin/releases/new`);
    await p.getByTestId("mode-creative").click();
    await p.getByTestId("release-create").waitFor();
    await p.getByTestId("release-create-confirm").click();
    await p.waitForURL(/\/admin\/releases\/[0-9a-f-]{36}\?view=creative/, { timeout: 30_000 });
    await p.getByTestId("release-editor").waitFor();
    tnc = new URL(p.url()).pathname.split("/").pop();
    await shot(p, "03-creative-studio");
    await p.getByTestId("stage-tab-experience").click();
    const first = (await row(TNC)).working.chapters[0];
    await p.getByTestId(`chapter-${first.id}-headline`).fill(`${first.headline.replace(/\.$/, "")}, in your words.`.slice(0, 90));
    await waitFor("the edit saved", async () => /^Saved/.test(await p.getByTestId("release-save-state").innerText()), 30_000);
    await p.getByTestId("stage-tab-preview").click();
    await previewFrame(p);
    await p.getByTestId("stage-tab-publication").click();
    await p.getByTestId("release-submit").click();
    await waitFor("in review", async () => (await p.getByTestId("release-editor").getAttribute("data-working")) === "review");
    // The preview counts for exactly this version: in review, it's the same release.
    await p.getByTestId("stage-tab-preview").click();
    await previewFrame(p);
    await p.getByTestId("stage-tab-publication").click();
    await p.getByTestId("publish-panel").waitFor();
    check((await p.getByTestId("publish-panel").innerText()).includes("Introduce your new release."), "the shared publication isn't Creative Studio's");
    await shot(p, "04-unified-publication");
    await waitFor("Publish & announce to be offered", () => p.getByTestId("release-publish-announce").isEnabled());
    await p.getByTestId("release-publish-announce").click();
    await confirmPublish(p, "The Next Chapter");
    await p.getByTestId("publish-success").waitFor({ timeout: 30_000 });
    await waitFor("the announcement read back as active", async () => (await p.getByTestId("publish-announcement-state").innerText()).includes("Active"), 20_000);
    const r = await row(TNC);
    check(r.status === "published" && r.current_revision === 1 && r.popup_campaign_id, `after A: ${JSON.stringify({ ...r, working: undefined })}`);
    check((await campaignsFor("The Next Chapter")).length === 1, "not exactly one campaign");
    await shot(p, "05-post-publication-success");
    // The unified workspace: pause and resume without Popup Studio.
    await p.goto(`${APP}/admin/releases/${tnc}`);
    await p.getByTestId("release-manage").waitFor({ timeout: 30_000 });
    await p.getByTestId("announcement-pause").click();
    await waitFor("paused", async () => (await p.getByTestId("announcement-state").innerText()).includes("Paused"));
    const items = async (who) => ((await rpcAs(who.token, "platform_my_popups", {})).body?.items ?? []).map((i) => i.id);
    check(!(await items(tom)).includes(r.popup_campaign_id), "a paused announcement is offered");
    await p.getByTestId("announcement-resume").click();
    await waitFor("live again", async () => (await p.getByTestId("announcement-state").innerText()).includes("Active"));
    check((await items(tom)).includes(r.popup_campaign_id), "a resumed announcement isn't offered");
    await shot(p, "06-announcement-management");
    await ctx.close();
    // Nia explores all of it now: she's the student whose progress must survive what follows.
    const n = await opening(browser, nia, {}, `/discover/${TNC}`);
    await n.page.getByTestId("discover").waitFor({ timeout: 30_000 });
    const ids = r.working.chapters.map((c) => c.id);
    await n.page.goto(`${APP}/discover/${TNC}/${ids[0]}`);
    for (let i = 0; i < ids.length; i++) {
      await n.page.getByTestId("discover-chapter").waitFor();
      await n.page.getByTestId("discover-forward").click();
      await n.page.waitForURL(i < ids.length - 1 ? `${APP}/discover/${TNC}/${ids[i + 1]}` : `${APP}/discover/${TNC}/complete`);
    }
    await sleep(2500);
    nia.state = await n.ctx.storageState();
    await n.ctx.close();
  });

  await scenario("G: hostile and broken packages are refused or adjusted, in plain words, fixed without editing the file, and nothing is stored", async () => {
    const before = (await sql("select count(*)::int as n from public.platform_discover_releases"))[0].n;
    const { ctx, page: p } = await staff(browser, owner);
    await p.goto(`${APP}/admin/releases/new?mode=express`);
    await p.getByTestId("express-start").waitFor();
    await shot(p, "07-express-upload");
    await p.getByTestId("package-file").setInputFiles({ name: "broken.discover.json", mimeType: "application/json", buffer: Buffer.from("{ not json") });
    await p.getByTestId("package-error").waitFor();
    check((await p.getByTestId("package-error").innerText()).includes("isn't JSON"), "a broken file isn't said plainly");
    const hostile = JSON.parse(PACKAGE);
    hostile.release.definitions.features[0].detail = "<script>alert(1)</script> Better habits.";
    hostile.release.chapters[2].actions[0].destination = "roadmap-v3";
    hostile.release.chapters[1].presentation.layout = "matrix";
    await upload(p, "hostile.discover.json", JSON.stringify(hostile));
    check((await p.getByTestId("package-report").getAttribute("data-ok")) === "false", "a hostile package passed");
    const issues = await p.getByTestId("package-issue").allInnerTexts();
    check(issues.some((t) => t.includes("markup, a link or code")), `markup isn't refused: ${issues}`);
    const where = issues.find((t) => t.includes("roadmap-v3"));
    check(where?.includes("The “Open the Roadmap” button in “Plans in Four Steps” leads to a place this version of DoOrDie doesn't recognise"), `the destination isn't said plainly: ${where}`);
    check((await p.getByTestId("package-notices").innerText()).includes("matrix"), "the replaced layout isn't shown");
    check(await p.getByTestId("package-proceed").isDisabled(), "a package with issues can become a draft");
    await shot(p, "08-package-validation-error", { at: "package-row-issues" });
    // Fixes, here: a supported destination, plainer words.
    const destIssue = p.getByTestId("package-issue").filter({ hasText: "roadmap-v3" });
    await destIssue.getByRole("combobox").selectOption("roadmap");
    await destIssue.getByRole("button", { name: "Use this" }).click();
    await waitFor("the destination fixed", async () => !(await p.getByTestId("package-issue").filter({ hasText: "roadmap-v3" }).count()));
    const textIssue = p.getByTestId("package-issue").filter({ hasText: "markup, a link or code" }).first();
    await textIssue.getByLabel("New words").fill("Each habit has a journey with its streaks and calendar.");
    await textIssue.getByRole("button", { name: "Use these words" }).click();
    await waitFor("the package passing", async () => (await p.getByTestId("package-report").getAttribute("data-ok")) === "true", 20_000);
    check((await sql("select count(*)::int as n from public.platform_discover_releases"))[0].n === before, "checking stored a release");
    await ctx.close();
    // The API refuses the same things whatever the page does.
    const proto = await api(owner.token, "POST", "/api/admin/releases", { source: "package", package: JSON.parse('{"format":"doordie.discover-package","formatVersion":1,"release":{"__proto__":{"x":1},"id":"x"}}') });
    check(proto.status === 400 && /__proto__/.test(proto.body?.error ?? ""), `a prototype key: ${proto.status} ${proto.body?.error}`);
    const overlap = JSON.parse(PACKAGE);
    overlap.release.source = { ...overlap.release.source, firstPr: 110, includedPrs: [110, 111, 112, 113, 114], excludedPrs: [] };
    const o = await api(owner.token, "POST", "/api/admin/releases/package/check", { package: overlap });
    check(o.status === 200 && data(o).issues.some((i) => /overlap "the-next-chapter"/.test(i.technical)), "an overlapping range isn't refused");
    const priv = JSON.parse(PACKAGE);
    priv.release.definitions.features[0].availability = { kind: "permission", permission: "releases.publish" };
    priv.release.definitions.features[0].publicSafe = true;
    const pv = await api(owner.token, "POST", "/api/admin/releases/package/check", { package: priv });
    check(data(pv).issues.some((i) => /staff-only/.test(i.message)), "a package declaring staff-only work public");
    const big = { format: "doordie.discover-package", formatVersion: 1, release: { ...JSON.parse(PACKAGE).release, summary: "x".repeat(300_000) } };
    check((await api(owner.token, "POST", "/api/admin/releases/package/check", { package: big })).status === 413, "an oversized package isn't refused");
    check((await sql("select count(*)::int as n from public.platform_discover_releases"))[0].n === before, "a refused package left a row");
  });

  await scenario("B and C: a package becomes a release with no code change; Express → Creative → Express keeps the edit", async () => {
    const { ctx, page: p } = await staff(browser, owner);
    await p.goto(`${APP}/admin/releases/new?mode=express`);
    await upload(p, "the-next-evolution.discover.json", PACKAGE);
    check((await p.getByTestId("package-report").getAttribute("data-ok")) === "true", "the example package doesn't pass");
    const summary = await p.getByTestId("package-summary").innerText();
    check(summary.includes("The Next Evolution") && summary.includes("4 chapters prepared") && summary.includes("4 improvements included") && summary.includes("Announcement prepared"), `the report: ${summary}`);
    const trust = await p.getByTestId("package-trust").innerText();
    check(trust.includes("Not checked against GitHub") && trust.includes("awaiting your confirmation"), `the report claims more than it checked: ${trust}`);
    await shot(p, "09-package-validation-success", { at: "package-summary" });
    await p.getByTestId("package-proceed").click();
    await p.waitForURL(/view=express&step=preview/, { timeout: 30_000 });
    tne = new URL(p.url()).pathname.split("/").pop();
    const frame = await previewFrame(p);
    await waitFor("the release in the preview", async () => (await frame.locator("body").innerText()).includes("The Next Evolution"), 30_000);
    await shot(p, "10-express-preview");
    // The public page, and the announcement.
    await p.getByRole("group", { name: "What to preview" }).getByRole("button", { name: "Public page" }).click();
    await p.frameLocator('[data-testid="release-preview-frame"]').locator('[data-testid="release-preview-public"]').waitFor({ timeout: 30_000 });
    await shot(p, "11-express-preview-public");
    await p.getByRole("group", { name: "What to preview" }).getByRole("button", { name: "Announcement" }).click();
    await p.getByTestId("express-announcement-preview").waitFor();
    await p.frameLocator('[data-testid="invitation-preview"] iframe').getByRole("dialog", { name: "Room to grow." }).waitFor({ timeout: 30_000 });
    await shot(p, "12-express-preview-announcement");
    // C: Customize further, edit a chapter, back to Express.
    await p.getByTestId("switch-creative").click();
    await p.getByTestId("release-editor").waitFor({ timeout: 30_000 });
    check(new URL(p.url()).searchParams.get("view") === "creative", "Customize further didn't open Creative Studio");
    await p.getByTestId("stage-tab-experience").click();
    const edited = "Begin. Repeat. Recover. Continue. Every day.";
    await p.getByTestId("chapter-your-daily-rhythm-headline").fill(edited);
    await p.getByTestId("stage-tab-inventory").click();
    check((await p.getByTestId("stage-inventory").innerText()).includes("from the package"), "Creative Studio doesn't list the package's improvements");
    await shot(p, "13-mode-switch-creative");
    // Switching saves first: nothing typed is lost, and it's the same release.
    await p.getByTestId("switch-express").click();
    await p.getByTestId("release-express").waitFor({ timeout: 30_000 });
    await waitFor("the edit saved by the switch", async () => (await row(TNE)).working.chapters[0].headline === edited, 20_000);
    check((await sql(`select count(*)::int as n from public.platform_discover_releases where release_key = '${TNE}'`))[0].n === 1, "switching made a second release");
    await p.getByTestId("mode-step-preview").click();
    const again = await previewFrame(p);
    await again.locator('[data-testid^="discover-chapter-link-"]').first().waitFor();
    await p.goto(`${APP}/admin/releases/${tne}?view=express&step=preview`);
    const f2 = await previewFrame(p);
    await waitFor("the release in the preview", async () => (await f2.locator("body").innerText()).includes("The Next Evolution"), 30_000);
    const views = data(await api(owner.token, "POST", `/api/admin/releases/${tne}/check`, { manifest: (await row(TNE)).working, views: true })).views;
    check(JSON.stringify(views[`/discover/${TNE}/your-daily-rhythm`]).includes(edited), "the preview isn't of the edited release");
    await shot(p, "14-mode-switch-express");
    await ctx.close();
  });

  await scenario("E and D: Publish & announce when the announcement fails: the release published once, the failure said, the retry alone, one campaign", async () => {
    const { ctx, page: p } = await staff(browser, owner);
    await p.goto(`${APP}/admin/releases/${tne}?view=express&step=preview`);
    await previewFrame(p);
    await waitFor("the preview approved", () => p.getByTestId("express-to-publish").isEnabled(), 30_000);
    await p.getByTestId("express-to-publish").click();
    await p.getByTestId("publish-panel").waitFor();
    // Its words, from the package; and the publisher's confirmation of the facts.
    check((await p.getByTestId("publish-invitation-headline").inputValue()) === "Room to grow.", "the announcement isn't the package's");
    check(await p.getByTestId("release-publish-announce").isDisabled(), "publishable before the facts are confirmed");
    await p.getByTestId("publish-facts").check();
    await shot(p, "15-publish-and-announce", { full: true });
    // Popup Studio refuses for a moment: its action function is missing.
    await sql("alter function public.platform_admin_popup_action(uuid, uuid, text, timestamptz, timestamptz, integer, uuid, text) rename to platform_admin_popup_action_off");
    expectedErrors.push("platform_admin_popup_action");
    await p.getByTestId("release-publish-announce").click();
    await confirmPublish(p, "The Next Evolution");
    await p.getByTestId("publish-partial").waitFor({ timeout: 30_000 });
    check((await p.getByTestId("publish-partial").innerText()).includes("Your release is published. The announcement couldn't be activated."), "the partial success isn't said");
    check(!(await p.getByTestId("publish-announcement-state").innerText()).includes("Active"), "a failed announcement is shown as active");
    await shot(p, "16-partial-failure");
    let r = await row(TNE);
    check(r.status === "published" && r.current_revision === 1, `the release: ${r.status} ${r.current_revision}`);
    const camps = await campaignsFor("The Next Evolution");
    check(camps.length === 1 && camps[0].status === "draft" && camps[0].id === r.popup_campaign_id, `the campaign after the failure: ${JSON.stringify(camps)}`);
    await sql("alter function public.platform_admin_popup_action_off(uuid, uuid, text, timestamptz, timestamptz, integer, uuid, text) rename to platform_admin_popup_action");
    await p.getByTestId("publish-retry-announcement").click();
    await waitFor("the retried announcement live", async () => (await p.getByTestId("publish-announcement-state").innerText()).includes("Active"), 30_000);
    r = await row(TNE);
    check(r.current_revision === 1 && (await revisionCount(TNE)) === 1, "the retry published the release again");
    const after = await campaignsFor("The Next Evolution");
    check(after.length === 1 && after[0].status === "published", `campaigns after the retry: ${JSON.stringify(after)}`);
    await shot(p, "17-post-publication-success");
    await ctx.close();
    // D: delivered only to students who haven't explored it, in the package's words.
    const t = await opening(browser, tom);
    const dialog = t.page.getByRole("dialog", { name: "Room to grow." });
    await dialog.waitFor({ timeout: 30_000 });
    check((await dialog.innerText()).includes("THE NEXT EVOLUTION"), "the announcement's words aren't the package's");
    await shot(t.page, "18-student-announcement");
    await dialog.getByRole("button", { name: "Explore what's new" }).click();
    await t.page.waitForURL(new RegExp(`/discover`), { timeout: 20_000 });
    await t.ctx.close();
  });

  await scenario("B: every entry point shows the package's release, and its improvements read as available, not retired", async () => {
    const { ctx, page: p } = await opening(browser, nia);
    await p.getByTestId("discover-home-card").waitFor({ timeout: 30_000 });
    // Nia explored The Next Chapter; the newer release invites her again.
    const card = await homeCard(p);
    check(card?.action === "Explore what's new", `Home's card: ${JSON.stringify(card)}`);
    await p.goto(`${APP}/discover/${TNE}/goals-with-room`);
    await p.getByTestId("discover-chapter").waitFor({ timeout: 30_000 });
    check((await p.getByTestId("discover-how-it-works").innerText()).includes("Answer one question: what would you like to achieve?"), "the package's steps aren't drawn");
    check(!(await p.getByTestId("discover-chapter").innerText()).includes("Retired"), "a package improvement reads as retired");
    await p.goto(`${APP}/discover/${TNE}/your-daily-rhythm`);
    await p.getByTestId("discover-chapter").waitFor();
    await p.getByTestId("discover-demo-intent-habit").waitFor({ timeout: 20_000 });
    await p.goto(`${APP}/settings#updates`);
    await p.getByTestId("discover-product-updates").waitFor({ timeout: 30_000 });
    const updates = await p.getByTestId("discover-product-updates").innerText();
    check(updates.includes("The Next Evolution"), `Settings: ${updates.slice(0, 300)}`);
    await ctx.close();
    const pub = await page("/whats-new");
    check(pub.html.includes("The Next Evolution") && pub.html.includes("Short Term Goals, one view at a time"), "/whats-new doesn't show the package's public-safe improvements");
    check(!pub.html.includes("rhythm-studio.tsx") && !pub.html.includes("In the merged code"), "/whats-new shows the preparer's evidence");
  });

  await scenario("F: what was there before Discover ONE still works: the published release, its revision, students' progress, its campaign, a draft", async () => {
    const t = await row(TNC);
    check(t.status === "published" && t.current_revision === 1 && (await revisionCount(TNC)) === 1, "The Next Chapter changed");
    check((await campaignsFor("The Next Chapter")).length === 1, "The Next Chapter's campaign changed");
    check((await page(`/discover/${TNC}`)).status === 200, "The Next Chapter is gone");
    const snap = await sql(`select snapshot -> 'features' as f from public.platform_discover_revisions v join public.platform_discover_releases r on r.id = v.release_id where r.release_key = '${TNC}'`);
    check(!JSON.stringify(snap[0].f).includes('"origin"'), "a code release's frozen revision gained package fields");
    const progress = await (await fetch(`${MOCK}/__mock/snapshot?email=${encodeURIComponent(nia.email)}`)).json();
    check(progress?.data?.profile?.discover?.[TNC]?.status === "completed", `Nia's progress: ${JSON.stringify(progress?.data?.profile?.discover).slice(0, 300)}`);
    // A draft made the old way still opens and saves (Creative Studio, as a manifest import).
    const manifest = JSON.parse(JSON.stringify((await row(TNC)).working));
    manifest.id = manifest.slug = `phase-four-draft-${RUN}`;
    manifest.title = "A Phase 04 draft";
    manifest.revision = 1;
    delete manifest.publishedAt;
    const made = await api(owner.token, "POST", "/api/admin/releases", { source: "import", manifest });
    check(made.status === 200, `the import: ${made.status} ${made.body?.error}`);
    const { ctx, page: p } = await staff(browser, owner);
    await p.goto(`${APP}/admin/releases/${data(made).id}`);
    await p.getByTestId("release-editor").waitFor({ timeout: 30_000 });
    await p.getByTestId("identity-subtitle").fill("Kept from before Discover ONE, and still editable.");
    await waitFor("saved", async () => /^Saved/.test(await p.getByTestId("release-save-state").innerText()), 30_000);
    await api(owner.token, "DELETE", `/api/admin/releases/${data(made).id}`, {});
    // The Next Chapter's page: one place for everything.
    await p.goto(`${APP}/admin/releases/${tnc}`);
    await p.getByTestId("release-manage").waitFor({ timeout: 30_000 });
    check((await p.getByTestId("manage-announcement-state").innerText()).includes("Active"), "its announcement isn't shown as it is");
    await ctx.close();
  });

  await scenario("H: the complete package, downloaded; the release lost; imported again as a draft, with nothing published or announced", async () => {
    const { ctx, page: p } = await staff(browser, owner);
    await p.goto(`${APP}/admin/releases/${tne}`);
    await p.getByTestId("release-manage").waitFor({ timeout: 30_000 });
    await shot(p, "19-release-management", { full: true });
    const [download] = await Promise.all([p.waitForEvent("download"), p.getByTestId("release-download-package").click()]);
    // Saved outside the repository, as a browser would: the file is read back, then imported again.
    const file = join(mkdtempSync(join(tmpdir(), "discover-one-")), `${TNE}.discover.json`);
    await download.saveAs(file);
    const backup = JSON.parse(readFileSync(file, "utf8"));
    check(backup.format === "doordie.discover-package" && backup.release.definitions.features.length === 4 && backup.backup.publication.status === "published" && backup.backup.revision.snapshot.features["ascend-goal-spaces"].origin === "package", "the download isn't the complete package");
    check(backup.release.status === "draft" && !backup.release.announcement.popupCampaignId, "the editable package carries publication state");
    // The owner ends the announcement first (the runbook), then the release is lost with its tables' rows.
    await api(owner.token, "POST", `/api/admin/releases/${tne}/announcement/action`, { action: "end" });
    await sql(`alter table public.platform_discover_revisions disable trigger platform_discover_revisions_frozen;
      delete from public.platform_discover_revisions where release_id = '${tne}';
      delete from public.platform_discover_insights where release_id = '${tne}';
      delete from public.platform_discover_releases where id = '${tne}';
      alter table public.platform_discover_revisions enable trigger platform_discover_revisions_frozen;`);
    const campaignsBefore = (await campaignsFor("The Next Evolution")).map((c) => `${c.id}:${c.status}`).join();
    await p.goto(`${APP}/admin/releases/new?mode=express`);
    await upload(p, `${TNE}.discover.json`, readFileSync(file, "utf8"));
    check((await p.getByTestId("package-report").getAttribute("data-ok")) === "true", "the backup doesn't import");
    check((await p.getByTestId("package-notices").innerText()).includes("aren't imported"), "the report doesn't say the backup's state isn't restored");
    await p.getByTestId("package-proceed").click();
    await p.waitForURL(/view=express&step=preview/, { timeout: 30_000 });
    // A new release row: the lost one isn't brought back, its content is.
    tne = new URL(p.url()).pathname.split("/").pop();
    const r = await row(TNE);
    check(r.status === "draft" && r.current_revision === null && r.popup_campaign_id === null, `the restored release: ${JSON.stringify({ ...r, working: undefined })}`);
    check(r.working.definitions.features.length === 4 && r.working.chapters[0].headline === "Begin. Repeat. Recover. Continue. Every day.", "the content wasn't reconstructed");
    check((await campaignsFor("The Next Evolution")).map((c) => `${c.id}:${c.status}`).join() === campaignsBefore, "importing changed an announcement");
    await ctx.close();
  });

  await scenario("Prepare with AI: instructions and a kit from this version, copied and downloaded, with nothing private", async () => {
    const { ctx, page: p } = await staff(browser, owner);
    await ctx.grantPermissions(["clipboard-read", "clipboard-write"], { origin: APP });
    await p.goto(`${APP}/admin/releases/prepare`);
    await p.getByTestId("prepare-ai").waitFor();
    await p.getByTestId("prepare-from").waitFor({ timeout: 30_000 });
    await p.getByTestId("prepare-from").fill("115");
    await p.getByTestId("prepare-to").fill("130");
    await p.getByTestId("prepare-name").fill("The Next Horizon");
    await p.getByTestId("prepare-copy").click();
    await p.getByTestId("prepare-copied").getByText(/Copied/).waitFor({ timeout: 10_000 });
    const text = await p.evaluate(() => navigator.clipboard.readText());
    check(text.includes("#115 to #130") && text.includes("The Next Horizon") && text.includes("Read the merged code itself") && text.includes("roadmap-v3") === false, "the instructions aren't for this range");
    check(text.includes("doordie.discover-package") && text.includes("`intent-habit`") && text.includes('"id": "the-next-evolution"'), "the instructions miss the specification, the registry or the example");
    // Keys, tokens and connection details, never; the word "password" may appear in a release note's words.
    check(!/service_role|SUPABASE_|password=|apikey|eyJhbGci|postgres(ql)?:\/\//i.test(text), "the instructions carry something private");
    check(!text.includes(owner.email) && !text.includes(nia.email), "the instructions carry an account");
    const [kit] = await Promise.all([p.waitForEvent("download"), p.getByTestId("prepare-kit").click()]);
    check(kit.suggestedFilename() === "doordie-discover-kit.md", "the kit's file");
    await shot(p, "20-prepare-with-ai");
    await ctx.close();
  });

  await scenario("the new pages in four themes and five widths: no axe violation, nothing sideways, and a phone", async () => {
    const pages = [
      ["landing", "/admin/releases", "release-studio"],
      ["modes", "/admin/releases/new", "release-modes"],
      ["express-upload", "/admin/releases/new?mode=express", "express-start"],
      ["prepare", "/admin/releases/prepare", "prepare-ai"],
      ["manage", `/admin/releases/${tnc}`, "release-manage"],
      ["express", `/admin/releases/${tne}?view=express&step=upload`, "release-express"],
    ];
    for (const theme of THEMES) {
      const { ctx, page: p } = await staff(browser, owner, {}, theme);
      for (const [name, path, ready] of pages) {
        await p.goto(`${APP}${path}`);
        await p.getByTestId(ready).waitFor({ timeout: 30_000 });
        await sleep(400);
        await axeOn(p, `${name} · ${theme}`);
      }
      await p.goto(`${APP}/admin/releases/new`);
      await p.getByTestId("release-modes").waitFor();
      await shot(p, `theme-${theme}-modes`);
      await p.goto(`${APP}/admin/releases/${tnc}`);
      await p.getByTestId("release-manage").waitFor();
      await shot(p, `theme-${theme}-manage`);
      await ctx.close();
    }
    for (const width of WIDTHS) {
      const { ctx, page: p } = await staff(browser, owner, { viewport: { width, height: width < 768 ? 844 : 900 }, ...(width < 768 ? { isMobile: true, hasTouch: true } : {}) });
      for (const [name, path, ready] of pages) {
        await p.goto(`${APP}${path}`);
        await p.getByTestId(ready).waitFor({ timeout: 30_000 });
        await sleep(300);
        const ok = await fits(p);
        a11y.overflow.push({ page: name, width, fits: ok });
        check(ok, `${name} scrolls sideways at ${width} px`);
        if (width === 390 && ["landing", "modes", "express-upload", "manage"].includes(name)) await shot(p, `mobile-${name}`);
      }
      await ctx.close();
    }
    // The keyboard reaches the mode choice and the upload.
    const { ctx, page: p } = await staff(browser, owner);
    await p.goto(`${APP}/admin/releases/new`);
    await p.getByTestId("release-modes").waitFor();
    await p.getByTestId("mode-express").focus();
    check(await p.getByTestId("mode-express").evaluate((el) => el === document.activeElement), "the Express choice can't take focus");
    await p.keyboard.press("Enter");
    await p.getByTestId("express-start").waitFor();
    await p.getByTestId("package-choose").focus();
    check(await p.getByTestId("package-choose").evaluate((el) => el === document.activeElement && el.tagName === "BUTTON"), "the upload isn't a button the keyboard reaches");
    await ctx.close();
    if (EVIDENCE) writeFileSync(join(SHOTS, "a11y.json"), `${JSON.stringify({ generated: new Date().toISOString(), browser: "Chromium (Playwright), emulated", ...a11y }, null, 2)}\n`);
  });

  await scenario("no page error or console error anywhere in the run", async () => {
    check(unexpectedErrors().length === 0, unexpectedErrors().join("\n"));
  });
}

async function main() {
  if (EVIDENCE) mkdirSync(SHOTS, { recursive: true });
  console.log("Starting the mock Supabase…");
  await start("node", ["scripts/mock-supabase.mjs"], "Mock Supabase on");
  // `next start` keeps pages and data cached on disk from one run to the next, and the build itself
  // reads that data cache when it prerenders; the mock starts empty each time, so both are cleared.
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
