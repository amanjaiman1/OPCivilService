#!/usr/bin/env node
/**
 * Popup Studio in a real browser, against the local mock Supabase: an Admin
 * builds and publishes a campaign in the Admin Center, and students get it
 * in the app at their next opening, once, on one device at a time.
 *
 *     npx playwright install chromium        # once
 *     npm run test:e2e:popups                 # builds against the mock, then runs
 *     npm run test:e2e:popups -- --no-build   # reuse the last build
 *
 * YouTube is replaced inside the browser by a stand-in for its IFrame Player
 * API, so the video's events can be driven exactly; real playback is never
 * claimed here. Screenshots land in docs/popup-studio/evidence.
 */
import { spawn, execFileSync } from "node:child_process";
import { mkdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const APP = "http://localhost:3100";
const MOCK = "http://localhost:54321";
const PASSWORD = `Popups-${Date.now()}!`;
const RUN = Date.now().toString(36);
const SHOTS = join(root, "docs", "popup-studio", "evidence");
mkdirSync(SHOTS, { recursive: true });

const mockEnv = Object.fromEntries(
  execFileSync("node", ["scripts/mock-supabase.mjs", "--print-env"], { cwd: root, encoding: "utf8" })
    .trim()
    .split("\n")
    .map((line) => line.split(/=(.*)/s).slice(0, 2)),
);
const env = { ...process.env, ...mockEnv, NEXT_TELEMETRY_DISABLED: "1", MOCK_APP_URL: APP };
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
async function scenario(name, fn) {
  process.stdout.write(`• ${name} … `);
  await fn();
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
    await new Promise((r) => setTimeout(r, 200));
  }
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* ── the mock and the app's API ────────────────────────────────── */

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

async function sql(query) {
  const res = await fetch(`${MOCK}/__mock/sql`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ sql: query }) });
  const j = await res.json().catch(() => null);
  check(res.ok, `sql: ${JSON.stringify(j)}`);
  return j;
}

async function call(token, method, path, body) {
  const headers = { origin: APP };
  if (token) headers.authorization = `Bearer ${token}`;
  if (body !== undefined) headers["content-type"] = "application/json";
  const res = await fetch(`${APP}${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  return { status: res.status, body: await res.json().catch(() => null) };
}
async function api(token, method, path, body) {
  const r = await call(token, method, path, body);
  check(r.status >= 200 && r.status < 300, `${method} ${path}: ${r.status} ${JSON.stringify(r.body)}`);
  return r.body?.data ?? r.body;
}

async function makeOwner(owner) {
  const guide = readFileSync(join(root, "docs", "ADMIN_SETUP.md"), "utf8");
  const block = /<!-- bootstrap-sql:start -->\s*```sql\n([\s\S]*?)```/.exec(guide)?.[1];
  check(block, "the setup guide has the bootstrap SQL");
  await sql(block.replace("00000000-0000-0000-0000-000000000000", owner.id));
}

const receipt = async (campaign, user) =>
  (
    await sql(
      `select shown_count, delivery_version, dismissed_at, snoozed_until, snooze_count, video_requested_at, video_started_at, video_ended_at, video_failed_at, video_error, platform
         from public.platform_popup_receipts where campaign_id = '${campaign}' and user_id = '${user}' order by delivery_version desc limit 1`,
    )
  )[0] ?? null;

/** A complete campaign definition, as the editor would send it. */
function definition(headline, over = {}) {
  return {
    v: 1,
    content: {
      category: "announcement",
      eyebrow: "Test run",
      headline,
      subtitle: "Checked end to end in a real browser.",
      media: { kind: "illustration", icon: "sparkles", tone: "accent" },
      blocks: [{ id: "b1", type: "paragraph", text: "Popup Studio delivers this **once** at the next opening of the app." }],
      footer: null,
      attribution: "The DoOrDie team",
      summary: null,
      ...over.content,
    },
    actions: {
      primary: { kind: "acknowledge", label: "Got it", target: null },
      secondary: { kind: "remind_later", label: "Later", target: null },
      postVideo: null,
      ...over.actions,
    },
    dismissal: { options: ["dismiss_forever"], snoozeHours: 4, ...over.dismissal },
    design: { layout: "standard", radius: "lg", mediaPlacement: "top", align: "start", accent: "accent", animation: "rise", icon: null, banner: null, ...over.design },
  };
}

async function campaign(token, fields) {
  const c = await api(token, "POST", "/api/admin/popups", { priority: "normal", mode: "once", delivery: {}, ...fields });
  return api(token, "POST", `/api/admin/popups/${c.id}/action`, { action: "publish", key: crypto.randomUUID(), expectedRevision: c.revision });
}
const redistribute = (token, id) => api(token, "POST", `/api/admin/popups/${id}/action`, { action: "redistribute", key: crypto.randomUUID() });

/* ── in the browser ────────────────────────────────────────────── */

async function newContext(browser, opts = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce", ...opts });
  await ctx.addInitScript(() => {
    try {
      localStorage.setItem("doordie:walkthrough:auto", "off");
    } catch {}
  });
  return ctx;
}

/** Signs in once through the real screens (setup, the sleep check-in), and keeps the session for later contexts. */
async function enrol(browser, who) {
  const ctx = await newContext(browser);
  const page = await ctx.newPage();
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
  // The sleep check-in is a whole screen before the app, once a day.
  await skipSleepPrompt(page, 10_000);
  try {
    await page.getByRole("button", { name: /^Account:/ }).waitFor({ timeout: 30_000 });
  } catch (e) {
    await page.screenshot({ path: join(root, ".debug", `enrol-${who.name.replace(/\W+/g, "-")}.png`) });
    throw new Error(`${who.email} didn't reach the app (${page.url()}): ${e.message}`);
  }
  who.state = await ctx.storageState();
  await ctx.close();
}

async function skipSleepPrompt(page, wait = 4000) {
  const prompt = page.getByTestId("sleep-prompt");
  if (await prompt.waitFor({ timeout: wait }).then(() => true, () => false)) {
    await prompt.getByRole("button", { name: "Skip for today" }).click();
    await prompt.waitFor({ state: "detached" });
  }
}

/** A new opening of the app for an account already signed in: a new browser, the same session. */
async function opening(browser, who, opts = {}) {
  const ctx = await newContext(browser, { storageState: who.state, ...opts });
  const page = await ctx.newPage();
  await page.goto(`${APP}/dashboard`);
  await skipSleepPrompt(page, 2500);
  await page.getByRole("button", { name: /^Account:/ }).waitFor({ timeout: 30_000 });
  return { ctx, page };
}

const popupNamed = (page, name) => page.getByRole("dialog", { name });
const fits = (page) =>
  page.evaluate(() => {
    const d = document.querySelector('[role="dialog"]');
    if (!d) return { ok: false, why: "no dialog" };
    const b = d.getBoundingClientRect();
    const close = d.querySelector('button[aria-label="Close"]')?.getBoundingClientRect();
    const sideways = document.documentElement.scrollWidth > window.innerWidth;
    const ok = b.left >= -1 && b.right <= window.innerWidth + 1 && !sideways && Boolean(close && close.top >= 0 && close.right <= window.innerWidth + 1);
    return { ok, why: JSON.stringify({ left: b.left, right: b.right, width: window.innerWidth, sideways, close: close ? { top: close.top, right: close.right } : null }) };
  });

/** A stand-in for YouTube's IFrame Player API: the test fires the player's events itself. */
const FAKE_YT = `
  window.__yt = [];
  window.YT = { Player: function (el, opts) {
    var self = this; window.__yt.push(opts);
    self.playVideo = function () {}; self.pauseVideo = function () {}; self.stopVideo = function () {};
    setTimeout(function () { opts.events && opts.events.onReady && opts.events.onReady({ target: self }); }, 30);
  } };
  if (typeof window.onYouTubeIframeAPIReady === "function") window.onYouTubeIframeAPIReady();
`;
async function fakeYouTube(ctx) {
  await ctx.route("https://www.youtube.com/iframe_api", (r) => r.fulfill({ contentType: "text/javascript", body: FAKE_YT }));
  await ctx.route("https://www.youtube.com/s/**", (r) => r.fulfill({ contentType: "text/javascript", body: "" }));
  await ctx.route("https://www.youtube-nocookie.com/**", (r) => r.fulfill({ contentType: "text/html", body: "<!doctype html><title>Player</title><body style='margin:0;background:#000'></body>" }));
}

/* ── the scenarios ─────────────────────────────────────────────── */

async function scenarios(browser, people) {
  const { owner, admin, mod, s1, s2, s3, tester } = people;
  const ids = {};

  await scenario("only Admins and Super Admins reach Popup Studio, and only a Super Admin can pause it", async () => {
    check((await call(null, "GET", "/api/admin/popups")).status === 401, "no session should be 401");
    check((await call(s1.token, "GET", "/api/admin/popups")).status === 403, "a student should be 403");
    check((await call(mod.token, "GET", "/api/admin/popups")).status === 403, "a Moderator should be 403");
    check((await call(admin.token, "GET", "/api/admin/popups")).status === 200, "an Admin should be 200");
    check((await call(admin.token, "PATCH", "/api/admin/popups/config", { values: { paused: true }, reason: "Trying it" })).status === 403, "an Admin can't pause every popup");
    check((await call(s1.token, "POST", "/api/admin/popups", { name: "Nope", definition: definition("Nope") })).status === 403, "a student can't create one");
    const bad = await call(admin.token, "POST", "/api/admin/popups", {
      name: "Unsafe link",
      definition: definition("Unsafe", { actions: { primary: { kind: "external", label: "Go", target: "javascript:alert(1)" } } }),
    });
    check(bad.status === 400, `a javascript: link is refused: ${bad.status}`);
    const critical = await api(admin.token, "POST", "/api/admin/popups", { name: "Critical by an Admin", priority: "critical", definition: definition("Outage tonight") });
    const refused = await call(admin.token, "POST", `/api/admin/popups/${critical.id}/action`, { action: "publish", key: crypto.randomUUID() });
    check(refused.status === 403, `an Admin can't publish a critical campaign: ${refused.status}`);
    await api(admin.token, "DELETE", `/api/admin/popups/${critical.id}`);
  });

  const headline = `Revision plans itself ${RUN}`;
  const adminCtx = await newContext(browser, { storageState: admin.state });
  const ap = await adminCtx.newPage();
  await scenario("an Admin builds a campaign in the editor: drafts save themselves and the preview follows", async () => {
    await ap.goto(`${APP}/admin/popups`);
    await ap.getByRole("heading", { name: "Popup Studio", level: 1 }).waitFor({ timeout: 30_000 });
    await ap.getByRole("button", { name: "New campaign" }).first().click();
    const dialog = ap.getByRole("dialog", { name: "New campaign" });
    await dialog.getByLabel("Campaign name").fill(`Revision reveal ${RUN}`);
    await dialog.getByRole("button", { name: "Create draft" }).click();
    await ap.waitForURL(/\/admin\/popups\/[0-9a-f-]{36}$/, { timeout: 20_000 });
    ids.c1 = ap.url().split("/").pop();
    await ap.getByLabel("Headline", { exact: true }).fill(headline);
    await ap.frameLocator('[data-testid="popup-preview-frame"]').getByRole("dialog", { name: headline }).waitFor({ timeout: 20_000 });
    // Only s1, chosen by email.
    await ap.getByRole("button", { name: "Audience", exact: true }).click();
    await ap.getByRole("radio", { name: /^Chosen accounts/ }).click();
    await ap.getByLabel("Find an account").fill(s1.email);
    await ap.getByRole("list", { name: "Matching accounts" }).getByRole("button", { name: "Add" }).first().click();
    // Saved by itself, without a Save button: at most one save every ten seconds.
    await waitFor(
      "the draft to save itself",
      async () => {
        const saved = await api(admin.token, "GET", `/api/admin/popups/${ids.c1}`);
        return saved.definition.content.headline === headline && saved.audience.type === "accounts" && saved.audience.accounts?.includes(s1.id);
      },
      45_000,
    );
    await ap.getByText(/^Saved at \d\d:\d\d/).waitFor({ timeout: 20_000 });
    await ap.screenshot({ path: join(SHOTS, "admin-editor-1440.png") });
  });

  await scenario("publishing asks first, then it's live", async () => {
    await ap.getByRole("button", { name: "Publish…" }).click();
    const pub = ap.getByRole("dialog", { name: "Publish campaign" });
    await pub.getByRole("button", { name: "Publish now" }).click();
    await pub.waitFor({ state: "detached" });
    await waitFor("live", async () => (await api(admin.token, "GET", `/api/admin/popups/${ids.c1}`)).state === "live");
    await ap.getByText("Live", { exact: true }).first().waitFor();
  });

  await scenario("the student gets it at the next opening, once: a reload is the same opening", async () => {
    const { ctx, page } = await opening(browser, s1);
    const popup = popupNamed(page, headline);
    await popup.waitFor({ timeout: 30_000 });
    await waitFor("the showing confirmed", async () => (await receipt(ids.c1, s1.id))?.shown_count === 1);
    check((await receipt(ids.c1, s1.id)).platform === "web", "the platform is recorded as the app reports it");
    await page.screenshot({ path: join(SHOTS, "app-popup-1440-lavender.png") });
    await popup.getByRole("button", { name: "Close", exact: true }).first().click();
    await popup.waitFor({ state: "detached" });
    await page.reload();
    await page.getByRole("button", { name: /^Account:/ }).waitFor();
    await sleep(9_000);
    check(!(await popupNamed(page, headline).count()), "it came back after a reload");
    await ctx.close();
    const fresh = await opening(browser, s1);
    await sleep(9_000);
    check(!(await popupNamed(fresh.page, headline).count()), "a once campaign came back at a later opening");
    await fresh.ctx.close();
    check((await receipt(ids.c1, s1.id)).shown_count === 1, "shown more than once");
  });

  await scenario("shown again as a new version it returns; Don't show again lasts through later versions", async () => {
    await redistribute(owner.token, ids.c1);
    const { ctx, page } = await opening(browser, s1, { viewport: { width: 390, height: 844 } });
    const popup = popupNamed(page, headline);
    await popup.waitFor({ timeout: 30_000 });
    check(await fits(page).then((f) => f.ok), "the popup doesn't fit a phone");
    await page.screenshot({ path: join(SHOTS, "app-popup-390-lavender.png") });
    await popup.getByRole("button", { name: "Don't show again" }).click();
    await popup.waitFor({ state: "detached" });
    await waitFor("dismissal recorded", async () => (await receipt(ids.c1, s1.id))?.dismissed_at);
    await ctx.close();
    await redistribute(owner.token, ids.c1);
    const again = await opening(browser, s1);
    await sleep(9_000);
    check(!(await popupNamed(again.page, headline).count()), "Don't show again didn't hold for version 3");
    await again.ctx.close();
  });

  const h2 = `Two devices, one popup ${RUN}`;
  await scenario("two devices open at once: exactly one shows it", async () => {
    ids.c2 = (await campaign(admin.token, { name: `Two devices ${RUN}`, definition: definition(h2), audience: { type: "accounts", accounts: [s2.id] } })).id;
    const [a, b] = await Promise.all([opening(browser, s2), opening(browser, s2)]);
    await waitFor("one of them to show it", async () => (await popupNamed(a.page, h2).count()) + (await popupNamed(b.page, h2).count()) >= 1, 30_000);
    await sleep(12_000);
    const shown = (await popupNamed(a.page, h2).count()) + (await popupNamed(b.page, h2).count());
    check(shown === 1, `${shown} devices showed it`);
    check((await receipt(ids.c2, s2.id)).shown_count === 1, "counted more than once");
    await a.ctx.close();
    await b.ctx.close();
  });

  await scenario("Later snoozes it for the campaign's hours, and it stays away meanwhile", async () => {
    await redistribute(owner.token, ids.c2);
    const { ctx, page } = await opening(browser, s2);
    const popup = popupNamed(page, h2);
    await popup.waitFor({ timeout: 30_000 });
    await popup.getByRole("button", { name: "Later", exact: true }).click();
    await popup.waitFor({ state: "detached" });
    const r = await waitFor("the snooze", async () => {
      const x = await receipt(ids.c2, s2.id);
      return x?.snoozed_until ? x : null;
    });
    const hours = (Date.parse(r.snoozed_until) - Date.now()) / 3_600_000;
    check(hours > 3.9 && hours <= 4.01, `snoozed for ${hours.toFixed(2)} hours, not 4`);
    await ctx.close();
    const next = await opening(browser, s2);
    await sleep(9_000);
    check(!(await popupNamed(next.page, h2).count()), "a snoozed campaign came back early");
    await next.ctx.close();
  });

  const h3 = `Planning a week ${RUN}`;
  const video = definition(h3, {
    content: {
      category: "video",
      media: {
        kind: "youtube",
        video: { id: "dQw4w9WgXcQ", start: 0, short: false },
        title: "Planning a week",
        description: null,
        aspect: "landscape",
        poster: "placeholder",
        posterMedia: null,
        fullscreen: true,
        externalLink: true,
        watchLater: false,
      },
      summary: "Two minutes on planning a study week around mocks and revision.",
    },
    design: { layout: "video" },
  });
  await scenario("a video asks before loading YouTube, then reports start and end", async () => {
    ids.c3 = (await campaign(admin.token, { name: `Video ${RUN}`, mode: "daily", definition: video, audience: { type: "accounts", accounts: [s3.id] } })).id;
    const ctx = await newContext(browser, { storageState: s3.state });
    await fakeYouTube(ctx);
    const requests = [];
    ctx.on("request", (r) => /youtube|ytimg|googlevideo/.test(r.url()) && requests.push(r.url()));
    const page = await ctx.newPage();
    await page.goto(`${APP}/dashboard`);
    const popup = popupNamed(page, h3);
    await popup.waitFor({ timeout: 30_000 });
    check(!requests.length, `YouTube was contacted before play: ${requests.join(", ")}`);
    await popup.getByTestId("youtube-play").click();
    await popup.getByTestId("youtube-consent").waitFor();
    await page.screenshot({ path: join(SHOTS, "app-video-consent-1440.png") });
    await popup.getByRole("button", { name: "Play the video" }).click();
    await popup.getByTestId("youtube-player").waitFor();
    const src = await popup.getByTestId("youtube-player").getAttribute("src");
    check(src.startsWith("https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?"), `the player isn't the privacy-enhanced embed: ${src}`);
    check((await popup.getByTestId("youtube-player").getAttribute("referrerpolicy")) === "strict-origin-when-cross-origin", "the player's referrer policy");
    await waitFor("the player API", () => page.evaluate(() => (window.__yt ?? []).length > 0));
    await page.evaluate(() => window.__yt[0].events.onStateChange({ data: 1 }));
    await waitFor("start recorded", async () => (await receipt(ids.c3, s3.id))?.video_started_at);
    await page.evaluate(() => window.__yt[0].events.onStateChange({ data: 0 }));
    await waitFor("end recorded", async () => (await receipt(ids.c3, s3.id))?.video_ended_at);
    check((await receipt(ids.c3, s3.id)).video_requested_at, "pressing play recorded");
    await ctx.close();
  });

  await scenario("when YouTube refuses a video, the student gets the reason and a link to it", async () => {
    await redistribute(owner.token, ids.c3);
    const ctx = await newContext(browser, { storageState: s3.state, viewport: { width: 390, height: 844 } });
    await fakeYouTube(ctx);
    const page = await ctx.newPage();
    await page.goto(`${APP}/dashboard`);
    const popup = popupNamed(page, h3);
    await popup.waitFor({ timeout: 30_000 });
    await popup.getByTestId("youtube-play").click();
    await popup.getByRole("button", { name: "Play the video" }).click();
    await waitFor("the player API", () => page.evaluate(() => (window.__yt ?? []).length > 0));
    await page.evaluate(() => window.__yt[0].events.onError({ data: 150 }));
    await popup.getByRole("alert").getByRole("link", { name: /Watch on YouTube/ }).waitFor();
    await waitFor("failure recorded", async () => (await receipt(ids.c3, s3.id))?.video_error === 150);
    await page.screenshot({ path: join(SHOTS, "app-video-error-390.png") });
    ids.videoPage = { ctx, page };
  });

  await scenario("pausing every popup takes one off the screen at once, and nothing else appears", async () => {
    const { ctx, page } = ids.videoPage;
    await api(owner.token, "PATCH", "/api/admin/popups/config", { values: { paused: true }, reason: "End-to-end check" });
    await popupNamed(page, h3).waitFor({ state: "detached", timeout: 20_000 });
    await ctx.close();
    await redistribute(owner.token, ids.c3);
    const next = await opening(browser, s3);
    await sleep(9_000);
    check(!(await popupNamed(next.page, h3).count()), "a popup appeared while every popup was paused");
    await api(owner.token, "PATCH", "/api/admin/popups/config", { values: { paused: false } });
    await next.page.reload();
    await popupNamed(next.page, h3).waitFor({ timeout: 30_000 });
    await next.ctx.close();
  });

  await scenario("a test waits while the student is typing, then appears, and is never counted", async () => {
    await api(admin.token, "POST", "/api/admin/popups/test-accounts", { email: tester.email, label: "E2E tester" });
    const { ctx, page } = await opening(browser, tester);
    await sleep(5_000);
    await page.evaluate(() => {
      const i = document.createElement("input");
      i.id = "e2e-field";
      i.setAttribute("aria-label", "Notes");
      document.body.prepend(i);
    });
    await page.locator("#e2e-field").focus();
    await page.keyboard.type("Notes for today");
    await api(admin.token, "POST", `/api/admin/popups/${ids.c1}/test`, { recipients: [tester.id] });
    await sleep(10_000);
    check(!(await popupNamed(page, headline).count()), "the test interrupted a field being filled in");
    await page.locator("#e2e-field").evaluate((el) => el.blur());
    await popupNamed(page, headline).waitFor({ timeout: 30_000 });
    await popupNamed(page, headline).getByRole("button", { name: "Close", exact: true }).first().click();
    await waitFor("the test marked as shown", async () => (await sql(`select shown_at from public.platform_popup_tests where user_id = '${tester.id}'`))[0]?.shown_at);
    const counted = await sql(`select count(*)::int as n from public.platform_popup_receipts where user_id = '${tester.id}'`);
    check(counted[0].n === 0, "a test made a receipt");
    await ctx.close();
  });

  await scenario("the results page shows the figures with what each counts", async () => {
    await ap.goto(`${APP}/admin/popups/${ids.c1}/results`);
    await ap.getByRole("heading", { name: /^Results:/, level: 1 }).waitFor({ timeout: 30_000 });
    await ap.getByText(METRIC_DEFINITION).first().waitFor();
    const a = await api(admin.token, "GET", `/api/admin/popups/${ids.c1}/analytics`);
    // Version 1 and version 2 each reached s1 once; the test sent to the tester isn't counted.
    check(a.totals.reached === 2 && a.totals.impressions === 2 && a.totals.dismissed === 1, `figures: ${JSON.stringify(a.totals)}`);
    check(a.versions.length === 2 && a.versions.every((v) => v.reached === 1), `versions: ${JSON.stringify(a.versions)}`);
    await ap.screenshot({ path: join(SHOTS, "admin-results-1440.png"), fullPage: true });
    await ap.goto(`${APP}/admin/popups`);
    await ap.getByRole("heading", { name: "Popup Studio", level: 1 }).waitFor();
    await ap.waitForLoadState("networkidle");
    await ap.screenshot({ path: join(SHOTS, "admin-list-1440.png"), fullPage: true });
    await ap.setViewportSize({ width: 390, height: 844 });
    await ap.goto(`${APP}/admin/popups/${ids.c1}`);
    await ap.getByRole("button", { name: "Preview", exact: true }).click();
    await ap.frameLocator('[data-testid="popup-preview-frame"]').getByRole("dialog", { name: headline }).waitFor({ timeout: 20_000 });
    check(!(await ap.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)), "the editor spills sideways on a phone");
    await ap.screenshot({ path: join(SHOTS, "admin-editor-390-preview.png") });
  });

  await scenario("the popup fits at every width, in every theme (the real dialog and renderer, /popup-preview)", async () => {
    const ctx = await newContext(browser);
    const page = await ctx.newPage();
    const def = definition(`Mock analysis is here ${RUN}`, {
      content: { blocks: [{ id: "b1", type: "paragraph", text: "See where every mark went." }, { id: "b2", type: "list", ordered: false, items: ["By subject", "By question type", "Against your last mock"] }] },
      design: { layout: "large", banner: { text: "New", tone: "accent" } },
    });
    for (const theme of ["lavender", "light", "dark", "crimson-liquid-glass"]) {
      for (const [w, h] of [[320, 640], [375, 812], [390, 844], [430, 932], [768, 1024], [1024, 768], [1440, 900], [1920, 1080]]) {
        await page.setViewportSize({ width: w, height: h });
        await page.goto(`${APP}/popup-preview`);
        await page.waitForLoadState("networkidle");
        const message = { type: "doordie:popup-preview", definition: def, priority: "normal", theme, reducedTransparency: false, reducedMotion: true, linkedAnnouncementId: null, linkedChangelogSlug: null, test: false };
        // Posted until the page is listening (it starts once hydrated).
        await waitFor(`the preview at ${w}px`, async () => {
          await page.evaluate(([m]) => window.postMessage(m, location.origin), [message]);
          return page.getByRole("dialog").waitFor({ timeout: 1_000 }).then(() => true, () => false);
        });
        check((await page.evaluate(() => document.documentElement.getAttribute("data-theme-mode"))) === theme, `the ${theme} theme applies`);
        await sleep(350);
        const f = await fits(page);
        check(f.ok, `${theme} at ${w}×${h}: ${f.why}`);
        await page.screenshot({ path: join(SHOTS, `matrix-${theme}-${w}.jpg`), type: "jpeg", quality: 70 });
      }
    }
    await ctx.close();
  });

  await adminCtx.close();
}

const METRIC_DEFINITION = "Accounts on whose screen the campaign actually appeared at least once.";

/* ── run ───────────────────────────────────────────────────────── */

async function main() {
  console.log("Starting the mock Supabase…");
  await start("node", ["scripts/mock-supabase.mjs"], "Mock Supabase on");
  if (!process.argv.includes("--no-build")) {
    console.log("Building the app against it (a minute or two)…");
    execFileSync("npx", ["next", "build"], { cwd: root, env, stdio: "ignore" });
  }
  await start(process.execPath, ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", "3100"], "Ready");
  const browser = await chromium.launch();
  try {
    const owner = await signUpApi("Popup Owner", `popups-owner-${RUN}@example.com`);
    await makeOwner(owner);
    const admin = await signUpApi("Meera Admin", `popups-admin-${RUN}@example.com`);
    const mod = await signUpApi("Kabir Moderator", `popups-mod-${RUN}@example.com`);
    await api(owner.token, "POST", "/api/admin/access", { email: admin.email, role: "admin", reason: "Runs Popup Studio" });
    await api(owner.token, "POST", "/api/admin/access", { email: mod.email, role: "moderator", reason: "Moderates reviews" });
    const s1 = await signUpApi("Asha Rao", `popups-s1-${RUN}@example.com`);
    const s2 = await signUpApi("Vikram Iyer", `popups-s2-${RUN}@example.com`);
    const s3 = await signUpApi("Nisha Menon", `popups-s3-${RUN}@example.com`);
    const tester = await signUpApi("Test Phone", `popups-tester-${RUN}@example.com`);
    for (const who of [admin, s1, s2, s3, tester]) await enrol(browser, who);
    await scenarios(browser, { owner, admin, mod, s1, s2, s3, tester });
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
