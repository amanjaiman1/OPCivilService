#!/usr/bin/env node
/**
 * Project SIGNAL in a real browser, against the local mock Supabase:
 * off by default; once on, a due reminder becomes a banner in the open app
 * (once, never over a dialog, put off with Later, read everywhere once
 * acted on), the notification centre, the invitation to turn on device
 * notifications (with the browser's PushManager mocked: headless Chromium
 * has no push service), the iPhone's Home Screen guide, a test sent through
 * the server's real path, turning device notifications off stopping what
 * waits, the dashboard's connection card (every theme, Not now, Don't show
 * again, a new account's first record, Turn on), the invitation to Smart
 * mode for an account from before SIGNAL (close, keep, switch), the
 * dispatcher refusing to send when the rollout can't be read, the
 * dispatcher's SIGNAL tick through the database's claims, and the Admin
 * Center's Control Room and composer.
 *
 *     npx playwright install chromium          # once
 *     npm run test:e2e:signal                   # builds against the mock, then runs
 *     npm run test:e2e:signal -- --build-only   # just the build
 *     npm run test:e2e:signal -- --no-build     # reuse the last build (and its keys)
 *
 * Real push delivery to a phone can't happen here: the push endpoints are
 * made up, so the push services refuse them (or can't be reached), and the
 * test checks that the outcome is recorded honestly. Screenshots land in
 * docs/signal/evidence.
 */
import { spawn, execFileSync } from "node:child_process";
import { createECDH, randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium, devices } from "playwright";
import webpush from "web-push";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const APP = "http://localhost:3100";
const MOCK = "http://localhost:54321";
const PASSWORD = `Signal-${Date.now()}!`;
const RUN = Date.now().toString(36);
const SHOTS = join(root, "docs", "signal", "evidence");
mkdirSync(SHOTS, { recursive: true });
mkdirSync(join(root, ".debug"), { recursive: true });

// The build inlines the public key: a run reusing a build reuses the keys it was built with.
const KEYS_FILE = join(root, ".debug", "signal-e2e-keys.json");
const REUSE = process.argv.includes("--no-build");
const vapid = REUSE && existsSync(KEYS_FILE) ? JSON.parse(readFileSync(KEYS_FILE, "utf8")) : webpush.generateVAPIDKeys();
const CRON_SECRET = randomBytes(24).toString("hex");
const mockEnv = Object.fromEntries(
  execFileSync("node", ["scripts/mock-supabase.mjs", "--print-env"], { cwd: root, encoding: "utf8" })
    .trim()
    .split("\n")
    .map((line) => line.split(/=(.*)/s).slice(0, 2)),
);
const env = {
  ...process.env,
  ...mockEnv,
  NEXT_TELEMETRY_DISABLED: "1",
  MOCK_APP_URL: APP,
  NEXT_PUBLIC_VAPID_PUBLIC_KEY: vapid.publicKey,
  VAPID_PRIVATE_KEY: vapid.privateKey,
  VAPID_SUBJECT: "mailto:signal-e2e@example.com",
  CRON_SECRET,
};
const ANON = mockEnv.NEXT_PUBLIC_SUPABASE_ANON_KEY;

/* ── processes and checks ─────────────────────────────────────── */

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
async function waitFor(what, test, timeout = 20_000) {
  const until = Date.now() + timeout;
  for (;;) {
    const value = await test();
    if (value) return value;
    if (Date.now() > until) throw new Error(`timed out waiting for ${what}`);
    await new Promise((r) => setTimeout(r, 250));
  }
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* ── the mock ───────────────────────────────────────────────────── */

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
async function call(token, method, path, body, extra = {}) {
  const headers = { origin: APP, ...extra };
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
const setting = (key, value) => sql(`insert into public.platform_settings (key, value) values ('${key}', '${JSON.stringify(value)}') on conflict (key) do update set value = excluded.value`);

/** A zone where it's late morning now, so a revision reminder is due in the day's rhythm whenever this runs. */
const ZONES = ["Pacific/Kiritimati", "Pacific/Auckland", "Australia/Sydney", "Asia/Tokyo", "Asia/Shanghai", "Asia/Bangkok", "Asia/Dhaka", "Asia/Kolkata", "Asia/Karachi", "Asia/Dubai", "Europe/Moscow", "Europe/Athens", "Europe/Paris", "UTC", "Atlantic/Azores", "America/Noronha", "America/Sao_Paulo", "America/Halifax", "America/New_York", "America/Chicago", "America/Denver", "America/Los_Angeles", "America/Anchorage", "Pacific/Honolulu", "Pacific/Pago_Pago"];
const hourIn = (zone) => Number(new Intl.DateTimeFormat("en-GB", { timeZone: zone, hour: "2-digit", hourCycle: "h23" }).format(new Date()));
const ZONE = ZONES.find((z) => hourIn(z) >= 11 && hourIn(z) <= 13) ?? ZONES.find((z) => hourIn(z) >= 8 && hourIn(z) <= 14) ?? "UTC";
const dayIn = (zone, shift = 0) => new Intl.DateTimeFormat("en-CA", { timeZone: zone }).format(new Date(Date.now() + shift * 86_400_000));

const NOTIFY = {
  enabled: true, deliver: false, digest: false, digestHour: 7, quietFrom: 22, quietTo: 7, maxPerDay: 5, minGapMinutes: 45, reminderHour: 18,
  // Quiet about what isn't being tested: one reminder, the revisions.
  mutedRules: ["review-unwritten", "reflection-gap", "subject-stale-topics", "ca-gap", "journal-unlogged", "exam-countdown"],
  mutedCategories: [], personality: "smart", inApp: true, details: false, version: 1,
};
/** An account saved before SIGNAL: the earlier daily summary at 07:00, its own most-a-day, and none of SIGNAL's fields. */
const LEGACY_NOTIFY = {
  enabled: true, deliver: false, digest: true, digestHour: 7, quietFrom: 22, quietTo: 7, maxPerDay: 4, minGapMinutes: 45, reminderHour: 18,
  mutedRules: NOTIFY.mutedRules, mutedCategories: [],
};
const study = (n) => ({ id: `j${n}`, date: dayIn(ZONE, -n), blocks: [{ subjectId: "polity", hours: 2 }], totalHours: 2, mood: 3, energy: 3, motivation: 3, focus: 3 });
function snapshot(who, { revisions = true, deliver = false, legacy = false, records = true } = {}) {
  const revision = (id) => ({ id, subjectId: "polity", topic: `Topic ${id}`, addedOn: "2026-10-01", nextDue: dayIn(ZONE, -3), intervalDays: 3, repetitions: 1, confidence: 3 });
  return {
    profile: { name: who.name, examDate: "2028-05-28", startDate: "2026-10-01", targetExam: "UPSC CSE 2028", attemptNumber: 1, optionalSubject: "", dailyHourTarget: 8, onboardedAt: "2026-10-01", timezone: ZONE },
    journal: records ? [study(5), study(4)] : [],
    revisions: records && revisions ? [revision("r1"), revision("r2")] : [],
    notify: legacy ? { ...LEGACY_NOTIFY, deliver } : { ...NOTIFY, deliver },
  };
}
const notifyOf = async (who) => (await sql(`select data -> 'notify' as n from public.chronicle_state where user_id = '${who.id}'`))[0]?.n ?? null;
/** The account's first real record, saved the way the app saves (over whatever the app saved before). */
async function firstRecord(who) {
  const row = (await sql(`select data, version, schema_version from public.chronicle_state where user_id = '${who.id}'`))[0];
  const data = typeof row.data === "string" ? JSON.parse(row.data) : row.data;
  const res = await fetch(`${MOCK}/rest/v1/rpc/chronicle_save`, {
    method: "POST",
    headers: { "content-type": "application/json", apikey: ANON, authorization: `Bearer ${who.token}` },
    body: JSON.stringify({ p_data: { ...data, journal: [study(0)] }, p_base_version: Number(row.version), p_schema: Number(row.schema_version), p_device: "e2e" }),
  });
  const out = await res.json().catch(() => null);
  check(res.ok && out?.[0]?.status === "saved", `saving ${who.email}'s first record: ${res.status} ${JSON.stringify(out)}`);
}
const resetLocal = (page, who, field) =>
  page.evaluate(
    ([k, f]) => {
      const v = JSON.parse(localStorage.getItem(k) || "{}");
      v[f] = { shownAt: null, later: 0, until: null };
      localStorage.setItem(k, JSON.stringify(v));
    },
    [`upsc-chronicle-signal:${who.id}`, field],
  );
async function seed(who, opts) {
  const res = await fetch(`${MOCK}/rest/v1/rpc/save_chronicle_state`, {
    method: "POST",
    headers: { "content-type": "application/json", apikey: ANON, authorization: `Bearer ${who.token}` },
    body: JSON.stringify({ p_data: snapshot(who, opts), p_base_version: 0 }),
  });
  check(res.ok, `seeding ${who.email}: ${res.status} ${await res.text()}`);
}
const events = (who, extra = "") => sql(`select key, round, kind, channel, delivery_state, surfaced_at, read_at, opened_at, snoozed_until, push_title, push_body from public.signal_events where user_id = '${who.id}' ${extra} order by created_at`);
const forget = (who) => sql(`delete from public.signal_events where user_id = '${who.id}'`);

/** A made-up push subscription the server accepts (a public push service, keys of the right sizes). */
function fakeSubscription() {
  const ecdh = createECDH("prime256v1");
  ecdh.generateKeys();
  return {
    endpoint: `https://fcm.googleapis.com/fcm/send/signal-e2e-${randomBytes(8).toString("hex")}`,
    p256dh: ecdh.getPublicKey().toString("base64url"),
    auth: randomBytes(16).toString("base64url"),
  };
}

/* ── in the browser ────────────────────────────────────────────── */

/**
 * The browser's push service, replaced: headless Chromium has none. The
 * permission starts unasked; asking grants it; the subscription survives
 * reloads (kept in sessionStorage). Everything after it (the app, the
 * server, the database) is real.
 */
const FAKE_PUSH = (sub, initial = {}) => `(() => {
  const SUB = ${JSON.stringify(sub)};
  const KEY = "e2e-push";
  const read = () => { try { return JSON.parse(sessionStorage.getItem(KEY) || "{}"); } catch { return {}; } };
  const write = (v) => { try { sessionStorage.setItem(KEY, JSON.stringify({ ...read(), ...v })); } catch {} };
  // A device connected in an earlier browser context is still connected in this one.
  try { if (!sessionStorage.getItem(KEY)) write(${JSON.stringify(initial)}); } catch {}
  Object.defineProperty(Notification, "permission", { configurable: true, get: () => read().permission || "default" });
  Notification.requestPermission = async () => { write({ permission: "granted" }); return "granted"; };
  const make = () => ({
    endpoint: SUB.endpoint, expirationTime: null, options: { userVisibleOnly: true },
    getKey: () => null,
    toJSON: () => ({ endpoint: SUB.endpoint, expirationTime: null, keys: { p256dh: SUB.p256dh, auth: SUB.auth } }),
    unsubscribe: async () => { write({ subscribed: false }); return true; },
  });
  PushManager.prototype.getSubscription = async function () { return read().subscribed ? make() : null; };
  PushManager.prototype.subscribe = async function () { write({ subscribed: true }); return make(); };
  PushManager.prototype.permissionState = async function () { return read().permission === "granted" ? "granted" : "prompt"; };
})();`;

async function newContext(browser, who, opts = {}) {
  const { push, connected, ...rest } = opts;
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce", timezoneId: ZONE, storageState: who?.state, ...rest });
  await ctx.addInitScript(() => {
    try {
      localStorage.setItem("doordie:walkthrough:auto", "off");
    } catch {}
  });
  if (push) await ctx.addInitScript(FAKE_PUSH(push, connected ? { permission: "granted", subscribed: true } : {}));
  return ctx;
}
async function skipSleepPrompt(page, wait = 4000) {
  const prompt = page.getByTestId("sleep-prompt");
  if (await prompt.waitFor({ timeout: wait }).then(() => true, () => false)) {
    await prompt.getByRole("button", { name: "Skip for today" }).click();
    await prompt.waitFor({ state: "detached" });
  }
}
async function enrol(browser, who) {
  const ctx = await newContext(browser, null);
  const page = await ctx.newPage();
  await page.goto(`${APP}/login?next=%2Fdashboard`);
  await page.getByLabel("Email").fill(who.email);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await skipSleepPrompt(page, 10_000);
  try {
    await page.getByRole("button", { name: /^Account:/ }).waitFor({ timeout: 30_000 });
  } catch (e) {
    await page.screenshot({ path: join(root, ".debug", `signal-enrol-${who.name.replace(/\W+/g, "-")}.png`) });
    throw new Error(`${who.email} didn't reach the app (${page.url()}): ${e.message}`);
  }
  who.state = await ctx.storageState();
  await ctx.close();
}
async function opening(browser, who, opts = {}) {
  const ctx = await newContext(browser, who, opts);
  const page = await ctx.newPage();
  await page.goto(`${APP}${opts.path ?? "/dashboard"}`);
  await skipSleepPrompt(page, 2500);
  await page.getByRole("button", { name: /^Account:/ }).first().waitFor({ timeout: 30_000 });
  return { ctx, page };
}
const banner = (page, kind) => page.locator(kind ? `[data-signal-banner="${kind}"]` : "[data-signal-banner]");
const bell = (page) => page.getByRole("button", { name: /^Notifications/ }).first();
/** No sideways scrolling, and the element whole inside the window. */
const fits = (page, selector) =>
  page.evaluate((sel) => {
    const el = document.querySelector(sel);
    if (!el) return { ok: false, why: "missing" };
    const b = el.getBoundingClientRect();
    const sideways = document.documentElement.scrollWidth > window.innerWidth + 1;
    const ok = b.left >= -1 && b.right <= window.innerWidth + 1 && b.top >= -1 && !sideways;
    return { ok, why: JSON.stringify({ left: b.left, right: b.right, top: b.top, width: window.innerWidth, sideways }) };
  }, selector);
const localKey = (who) => `upsc-chronicle-signal:${who.id}`;
async function freshHistory(page, who) {
  await forget(who);
  await page.evaluate((k) => localStorage.removeItem(k), localKey(who));
}
const themeRadio = (page, name) => page.getByRole("radiogroup", { name: "Theme" }).getByRole("radio", { name: new RegExp(`^${name}`) });
async function chooseTheme(page, label, mode) {
  await page.goto(`${APP}/settings`);
  await skipSleepPrompt(page, 1500);
  await themeRadio(page, label).click();
  await waitFor(`${label} on screen`, () => page.evaluate((m) => document.documentElement.dataset.themeMode === m, mode));
  await sleep(600);
}

const THEMES = [
  ["Lavender", "lavender"],
  ["Light", "light"],
  ["Dark", "dark"],
  ["Crimson Liquid Glass", "crimson-liquid-glass"],
];
/** Each theme's surface (lib/theme.ts, THEME_SURFACES). */
const SURFACE = { lavender: "lavender", light: "white", dark: "black", "crimson-liquid-glass": "crimson" };
const WIDTHS = [320, 375, 390, 430, 768, 1024, 1440, 1920];
const heightFor = (w) => (w < 768 ? 844 : w < 1440 ? 900 : 1000);

/* ── the scenarios ─────────────────────────────────────────────── */

async function scenarios(browser, p) {
  const { owner, admin, s1, s2, s3, s4, s5, s6, s7, s8 } = p;
  const today = dayIn(ZONE);

  await scenario("off by default: the bell and the app are exactly as before, and nothing is planned", async () => {
    const { ctx, page } = await opening(browser, s1);
    await sleep(9_000);
    check((await banner(page).count()) === 0, "a banner appeared with SIGNAL off");
    await bell(page).click();
    await page.getByRole("dialog", { name: "Notifications" }).waitFor();
    check((await page.locator("[data-signal-centre]").count()) === 0, "SIGNAL's centre opened with SIGNAL off");
    check((await events(s1)).length === 0, "events were recorded with SIGNAL off");
    await ctx.close();
  });

  await setting("signal_relay", "everyone");

  await scenario("on: a reminder due now becomes a banner in the open app, once, recorded on the server", async () => {
    const { ctx, page } = await opening(browser, s1);
    const b = banner(page, "reminder");
    await b.waitFor({ timeout: 30_000 });
    const text = await b.innerText();
    check(/2 revisions overdue/.test(text), `the banner says what's due: ${text}`);
    check(/Open revision/.test(text) && /Later/.test(text), "with its action and Later");
    const f = await fits(page, "[data-signal-banner]");
    check(f.ok, `the banner fits at 1440: ${f.why}`);
    await page.screenshot({ path: join(SHOTS, "banner-1440-lavender.jpg"), type: "jpeg", quality: 72 });
    const row = await waitFor("the banner reported to the server", async () => (await events(s1)).find((e) => e.key === `revision-overdue:${today}` && e.surfaced_at));
    check(row.channel === "banner" && row.kind === "reminder", `recorded as a banner: ${JSON.stringify(row)}`);
    // It goes by itself, without being read.
    await b.waitFor({ state: "detached", timeout: 15_000 });
    check(!(await events(s1)).find((e) => e.key === `revision-overdue:${today}`)?.read_at, "a banner that went by itself was marked read");
    // The same reminder isn't shown again today, on a reload or anywhere else.
    await page.reload();
    await page.getByRole("button", { name: /^Account:/ }).first().waitFor();
    await sleep(10_000);
    check((await banner(page).count()) === 0, "the same reminder came back after a reload");
    await ctx.close();
  });

  await scenario("the centre lists it under Needs your attention, with tabs, and the bell counts it", async () => {
    const { ctx, page } = await opening(browser, s1);
    check(/1 unread|[1-9] unread/.test((await bell(page).getAttribute("aria-label")) ?? ""), "the bell counts what's unread");
    await bell(page).click();
    const centre = page.locator("[data-signal-centre]");
    await centre.waitFor();
    for (const t of ["All", "Unread", "Preparation", "Updates"]) check(await centre.getByRole("tab", { name: new RegExp(`^${t}`) }).count(), `tab ${t}`);
    await centre.getByRole("region", { name: "Needs your attention" }).getByText("2 revisions overdue").waitFor();
    await centre.getByRole("tab", { name: /^Updates/ }).click();
    await centre.getByText("No updates").waitFor();
    await ctx.close();
  });

  await scenario("banners wait for a dialog, and Later puts the reminder off for an hour on every device", async () => {
    const { ctx, page } = await opening(browser, s1);
    await freshHistory(page, s1);
    await page.reload();
    await page.getByRole("button", { name: /^Account:/ }).first().waitFor();
    // The command palette opens before the banner's moment: nothing appears over it.
    await page.keyboard.press("Control+k");
    await page.getByRole("dialog").first().waitFor();
    await sleep(10_000);
    check((await banner(page).count()) === 0, "a banner appeared over the command palette");
    await page.keyboard.press("Escape");
    const b = banner(page, "reminder");
    await b.waitFor({ timeout: 20_000 });
    await b.getByRole("button", { name: "Later" }).click();
    const row = await waitFor("Later reaching the server", async () => (await events(s1)).find((e) => e.key === `revision-overdue:${today}` && e.snoozed_until));
    const minutes = (Date.parse(row.snoozed_until) - Date.now()) / 60_000;
    check(minutes > 55 && minutes < 65, `put off for an hour: ${minutes}`);
    await ctx.close();
  });

  await scenario("acting on a banner opens the page and reads it on every device", async () => {
    const { ctx, page } = await opening(browser, s1);
    await freshHistory(page, s1);
    await page.reload();
    const b = banner(page, "reminder");
    await b.waitFor({ timeout: 25_000 });
    await b.getByRole("button", { name: "Open revision" }).click();
    await page.waitForURL(/\/revision/);
    await waitFor("read on the server", async () => (await events(s1)).find((e) => e.key === `revision-overdue:${today}`)?.read_at);
    // Another device of the same account.
    const other = await opening(browser, s1, { viewport: { width: 390, height: 844 } });
    await bell(other.page).click();
    const centre = other.page.locator("[data-signal-centre]");
    await centre.waitFor();
    await centre.getByText("2 revisions overdue").first().waitFor();
    await waitFor("read there too", async () => (await centre.getByRole("button", { name: 'Mark "2 revisions overdue" as read' }).count()) === 0);
    await other.ctx.close();
    await ctx.close();
  });

  // Its own account: s1 has read today's reminder by now, so nothing is due for it.
  await scenario(`the banner and the centre at ${WIDTHS.length} widths in every theme, inside the window`, async () => {
    const ctx = await newContext(browser, s4);
    const page = await ctx.newPage();
    for (const [label, mode] of THEMES) {
      await page.setViewportSize({ width: 1440, height: 900 });
      await chooseTheme(page, label, mode);
      await freshHistory(page, s4);
      await page.goto(`${APP}/dashboard`);
      const b = banner(page, "reminder");
      await b.waitFor({ timeout: 30_000 });
      for (const w of WIDTHS) {
        await page.setViewportSize({ width: w, height: heightFor(w) });
        await sleep(250);
        await b.hover();
        const f = await fits(page, "[data-signal-banner]");
        check(f.ok, `${mode} at ${w}: ${f.why}`);
        await page.screenshot({ path: join(SHOTS, `banner-${mode}-${w}.jpg`), type: "jpeg", quality: 70 });
      }
      await b.getByRole("button", { name: "Close notification" }).click();
      for (const w of [390, 1440]) {
        await page.setViewportSize({ width: w, height: heightFor(w) });
        await sleep(300);
        if (!(await page.locator("[data-signal-centre]").count())) await bell(page).click();
        await page.locator("[data-signal-centre]").waitFor();
        await sleep(300);
        const f = await fits(page, "[data-signal-centre]");
        check(f.ok, `the centre in ${mode} at ${w}: ${f.why}`);
        await page.screenshot({ path: join(SHOTS, `centre-${mode}-${w}.jpg`), type: "jpeg", quality: 72 });
      }
      await page.keyboard.press("Escape");
      for (const w of [390, 1440]) {
        // Tall enough for the whole pane: it sits in the page's own scroll area.
        await page.setViewportSize({ width: w, height: 2400 });
        await page.goto(`${APP}/settings#notifications`);
        const pane = page.locator("[data-signal-settings]").first();
        await pane.waitFor({ timeout: 20_000 });
        await pane.scrollIntoViewIfNeeded();
        await sleep(400);
        await pane.screenshot({ path: join(SHOTS, `settings-${mode}-${w}.jpg`), type: "jpeg", quality: 72 });
      }
    }
    await chooseTheme(page, "Lavender", "lavender");
    await ctx.close();
  });

  const sub2 = fakeSubscription();
  await scenario("the invitation comes after real use, asks plainly, and Maybe later waits three days", async () => {
    // Away from the dashboard, whose own card asks instead.
    const { ctx, page } = await opening(browser, s2, { push: sub2, path: "/journal" });
    const sheet = page.locator("[data-signal-connect]");
    await sheet.waitFor({ timeout: 75_000 });
    for (const words of ["Stay connected to your preparation.", "Get helpful reminders about your goals, study plans and daily progress — even when DoOrDie is closed.", "Never miss important deadlines.", "Stay consistent with your preparation.", "Receive reminders at the right time.", "You're always in control."]) {
      check(await page.getByText(words, { exact: true }).count(), `the invitation says "${words}"`);
    }
    await page.screenshot({ path: join(SHOTS, "connect-1440-lavender.jpg"), type: "jpeg", quality: 72 });
    await page.getByRole("button", { name: "Maybe later" }).click();
    await sheet.waitFor({ state: "detached" });
    const local = await page.evaluate((k) => JSON.parse(localStorage.getItem(k) || "{}"), localKey(s2));
    const days = Math.round((local.invite?.until - Date.now()) / 86_400_000);
    check(local.invite?.later === 1 && days === 3, `Maybe later: ${JSON.stringify(local.invite)}`);
    await ctx.close();
  });

  await scenario("on an iPhone in Safari, the invitation shows how to add DoOrDie to the Home Screen", async () => {
    const { ctx, page } = await opening(browser, s2, { ...devices["iPhone 14"], push: sub2, path: "/journal" });
    await page.evaluate((k) => {
      const v = JSON.parse(localStorage.getItem(k) || "{}");
      if (v.invite) v.invite = { shownAt: null, later: 0, until: null };
      localStorage.setItem(k, JSON.stringify(v));
    }, localKey(s2));
    await page.reload();
    const sheet = page.locator('[data-signal-connect="install"]');
    await sheet.waitFor({ timeout: 75_000 });
    await page.getByText("Add DoOrDie to your Home Screen").waitFor();
    check((await page.getByRole("button", { name: "Enable smart notifications" }).count()) === 0, "no Enable button where it can't work");
    await page.screenshot({ path: join(SHOTS, "connect-iphone-install.jpg"), type: "jpeg", quality: 72 });
    await page.getByRole("button", { name: "Maybe later" }).click();
    await ctx.close();
  });

  await scenario("Enable: permission, this device registered with the server, and device notifications on", async () => {
    const { ctx, page } = await opening(browser, s2, { push: sub2, path: "/journal", viewport: { width: 390, height: 844 } });
    await page.evaluate((k) => {
      const v = JSON.parse(localStorage.getItem(k) || "{}");
      v.invite = { shownAt: null, later: 0, until: null };
      localStorage.setItem(k, JSON.stringify(v));
    }, localKey(s2));
    await page.reload();
    const sheet = page.locator("[data-signal-connect]");
    await sheet.waitFor({ timeout: 75_000 });
    await page.screenshot({ path: join(SHOTS, "connect-390-lavender.jpg"), type: "jpeg", quality: 72 });
    await page.getByRole("button", { name: "Enable smart notifications" }).click();
    await page.getByText("You're connected.").waitFor({ timeout: 20_000 });
    await page.screenshot({ path: join(SHOTS, "connect-390-connected.jpg"), type: "jpeg", quality: 72 });
    const rows = await waitFor("the device on the server", async () => {
      const r = await sql(`select id, platform, installed, endpoint from public.chronicle_push_subscriptions where user_id = '${s2.id}'`);
      return r.length ? r : null;
    });
    check(rows[0].endpoint === sub2.endpoint && rows[0].installed === false, `registered: ${JSON.stringify(rows)}`);
    const note = await waitFor("the device's line in the history", async () => (await events(s2)).find((e) => e.kind === "account"));
    check(note.read_at, "the account notice is already read");
    await sheet.getByRole("button", { name: "Done", exact: true }).click();
    const deliver = await waitFor("device notifications on, synced", async () => {
      const r = await sql(`select data #>> '{notify,deliver}' as d from public.chronicle_state where user_id = '${s2.id}'`);
      return r[0]?.d === "true";
    });
    check(deliver, "deliver wasn't saved");
    await ctx.close();
  });

  await scenario("a test goes through the server's real path, and the app says what happened", async () => {
    const { ctx, page } = await opening(browser, s2, { push: sub2, connected: true, path: "/settings#notifications", viewport: { width: 1440, height: 1800 } });
    // A new browser profile has no service worker until the app registers one; a returning browser does.
    await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
    await page.reload();
    await page.locator('[data-signal-device="connected"]').waitFor({ timeout: 20_000 });
    await page.locator("[data-signal-settings]").first().screenshot({ path: join(SHOTS, "settings-connected-1440.jpg"), type: "jpeg", quality: 72 });
    // Whatever the push service answers, the panel stays; its state may change (a retired device needs reconnecting).
    const device = page.locator("[data-signal-device]");
    await device.getByRole("button", { name: "Send a test" }).click();
    // The endpoint is made up: the push service refuses it, or can't be reached from here. Either way it's said.
    await waitFor("the test's answer", async () => (await device.getByText(/Did you receive it|didn't accept|couldn't|Couldn't|push service/i).count()) > 0, 30_000);
    const test = await waitFor("the test recorded", async () => {
      const r = await sql(`select d.status, d.failure_class, d.attempts from public.signal_deliveries d join public.signal_events e on e.id = d.event_id where e.user_id = '${s2.id}' and e.kind = 'test'`);
      return r.length ? r : null;
    });
    check(test[0].status !== "processing", `the test's delivery was finished: ${JSON.stringify(test)}`);
    await page.getByRole("button", { name: /Check notifications/ }).click();
    await page.getByRole("list", { name: "Notification checks" }).waitFor();
    await page.locator("[data-signal-settings]").first().screenshot({ path: join(SHOTS, "device-after-test-1440.jpg"), type: "jpeg", quality: 72 });
    console.log(`\n   (test delivery to a made-up endpoint: ${test[0].status}${test[0].failure_class ? `, ${test[0].failure_class}` : ""})`);
    await ctx.close();
  });

  /** A reminder waiting to be pushed to each of the account's devices, as the planner leaves one. */
  const queueReminder = async (who, key) => {
    await sql(`insert into public.signal_events (user_id, key, kind, source, category, priority, rule_id, title, push_title, push_body, dedupe_key, group_key, routine, expires_at, delivery_state)
               values ('${who.id}', '${key}', 'reminder', 'rules', 'revision', 'high', 'revision-overdue', '2 revisions overdue', 'Revision', '2 revisions are past their date.', 'revision-overdue', 'rhythm:${key}', true, now() + interval '1 hour', 'pending')`);
    await sql(`insert into public.signal_deliveries (event_id, user_id, subscription_id, expires_at, priority)
               select e.id, e.user_id, s.id, now() + interval '1 hour', 1 from public.signal_events e join public.chronicle_push_subscriptions s on s.user_id = e.user_id
                where e.user_id = '${who.id}' and e.key = '${key}' and s.retired_at is null`);
  };
  const deliveriesFor = (key) => sql(`select d.user_id, d.status, d.failure_class from public.signal_deliveries d join public.signal_events e on e.id = d.event_id where e.key = '${key}' order by d.created_at`);

  await scenario("turning device notifications off in Settings stops what was waiting to be pushed, in the same save", async () => {
    // The made-up endpoint may have been retired by the push service's answer to the test: it's this device again.
    await sql(`update public.chronicle_push_subscriptions set retired_at = null, failure_count = 0 where user_id = '${s2.id}'`);
    const { ctx, page } = await opening(browser, s2, { push: sub2, connected: true, path: "/settings#notifications", viewport: { width: 1440, height: 1800 } });
    // A new browser profile has no service worker until the app registers one.
    await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
    await page.reload();
    const device = page.locator('[data-signal-device="connected"]');
    await device.waitFor({ timeout: 20_000 });
    const key = `revision-overdue:consent-${RUN}`;
    await queueReminder(s2, key);
    check((await deliveriesFor(key)).every((d) => d.status === "queued"), "the reminder is waiting");
    await device.getByRole("switch", { name: "Notifications on my devices" }).click();
    const stopped = await waitFor("the waiting push stopped", async () => {
      const rows = await deliveriesFor(key);
      return rows.length && rows.every((d) => d.status === "cancelled") ? rows : null;
    }, 30_000);
    check(stopped.every((d) => d.failure_class === "withdrawn"), `stopped as withdrawn: ${JSON.stringify(stopped)}`);
    // Back on for the scenarios after this one; what was stopped stays stopped.
    await device.getByRole("switch", { name: "Notifications on my devices" }).click();
    await waitFor("device notifications on again", async () => (await notifyOf(s2))?.deliver === true, 30_000);
    check((await deliveriesFor(key)).every((d) => d.status === "cancelled"), "turning them back on revived a stopped push");
    await ctx.close();
  });

  const cardSel = "[data-signal-connect-card]";
  const sub6 = fakeSubscription();
  const asked = (page) => page.evaluate(() => JSON.parse(sessionStorage.getItem("e2e-push") || "{}").permission ?? null);
  await scenario("a device not connected gets a compact card on the dashboard, in every theme, and nowhere else", async () => {
    const ctx = await newContext(browser, s6, { push: sub6 });
    const page = await ctx.newPage();
    for (const [label, mode] of THEMES) {
      await page.setViewportSize({ width: 1440, height: 900 });
      await chooseTheme(page, label, mode);
      await page.goto(`${APP}/dashboard`);
      const card = page.locator(cardSel);
      await card.waitFor({ timeout: 20_000 });
      check((await card.getAttribute("data-signal-connect-card")) === "ask", `the card's state: ${await card.getAttribute("data-signal-connect-card")}`);
      for (const w of [390, 1440]) {
        await page.setViewportSize({ width: w, height: heightFor(w) });
        await sleep(350);
        const f = await fits(page, cardSel);
        check(f.ok, `the card in ${mode} at ${w}: ${f.why}`);
        await card.screenshot({ path: join(SHOTS, `connect-card-${mode}-${w}.jpg`), type: "jpeg", quality: 74 });
      }
    }
    await chooseTheme(page, "Lavender", "lavender");
    for (const w of [390, 1440]) {
      await page.setViewportSize({ width: w, height: heightFor(w) });
      await page.goto(`${APP}/dashboard`);
      await page.locator(cardSel).waitFor({ timeout: 20_000 });
      await sleep(500);
      await page.screenshot({ path: join(SHOTS, `connect-card-dashboard-${w}.jpg`), type: "jpeg", quality: 72 });
    }
    check((await asked(page)) === null, "the browser was asked for permission without a tap");
    await page.goto(`${APP}/journal`);
    await page.getByRole("button", { name: /^Account:/ }).first().waitFor();
    await sleep(2_000);
    check((await page.locator(cardSel).count()) === 0, "the card appeared outside the dashboard");
    await ctx.close();
  });

  await scenario("Not now waits three days on this device; Don't show again stops it on every device", async () => {
    const { ctx, page } = await opening(browser, s6, { push: sub6 });
    const card = page.locator(cardSel);
    await card.waitFor({ timeout: 20_000 });
    await card.getByRole("button", { name: "Not now" }).click();
    await card.waitFor({ state: "detached" });
    const local = await page.evaluate((k) => JSON.parse(localStorage.getItem(k) || "{}"), localKey(s6));
    const days = Math.round((local.invite?.until - Date.now()) / 86_400_000);
    check(local.invite?.later === 1 && days === 3, `Not now: ${JSON.stringify(local.invite)}`);
    await page.reload();
    await page.getByRole("button", { name: /^Account:/ }).first().waitFor();
    await sleep(2_500);
    check((await card.count()) === 0, "the card came back the same day");
    await resetLocal(page, s6, "invite");
    await page.reload();
    await card.waitFor({ timeout: 20_000 });
    await card.getByRole("button", { name: "Don't show again" }).click();
    await card.waitFor({ state: "detached" });
    await waitFor("Don't show again synced", async () => (await notifyOf(s6))?.inviteDeclined === true, 30_000);
    await ctx.close();
    const other = await opening(browser, s6, { push: fakeSubscription(), viewport: { width: 390, height: 844 } });
    await sleep(3_000);
    check((await other.page.locator(cardSel).count()) === 0, "Don't show again didn't reach another device");
    await other.ctx.close();
  });

  const sub8 = fakeSubscription();
  await scenario("a new account sees the card after its first real record; Turn on asks the browser only then, and connects", async () => {
    const first = await opening(browser, s8, { push: sub8 });
    await sleep(3_000);
    check((await first.page.locator(cardSel).count()) === 0, "a new account with nothing logged got the card");
    await first.ctx.close();
    await firstRecord(s8);
    const { ctx, page } = await opening(browser, s8, { push: sub8, viewport: { width: 390, height: 844 } });
    const card = page.locator(cardSel);
    await card.waitFor({ timeout: 20_000 });
    check((await asked(page)) === null, "the browser was asked before Turn on");
    await card.getByRole("button", { name: "Turn on" }).click();
    await page.locator('[data-signal-connect-card="connected"]').waitFor({ timeout: 20_000 });
    check((await asked(page)) === "granted", "the tap asked the browser");
    await sleep(300);
    await page.screenshot({ path: join(SHOTS, "connect-card-connected-390.jpg"), type: "jpeg", quality: 72 });
    const rows = await waitFor("the device on the server", async () => {
      const r = await sql(`select endpoint from public.chronicle_push_subscriptions where user_id = '${s8.id}'`);
      return r.length ? r : null;
    });
    check(rows[0].endpoint === sub8.endpoint, `registered: ${JSON.stringify(rows)}`);
    await waitFor("device notifications on, synced", async () => (await notifyOf(s8))?.deliver === true, 30_000);
    await card.getByRole("button", { name: "Done" }).click();
    await card.waitFor({ state: "detached" });
    await ctx.close();
  });

  const upgradeSel = "[data-signal-upgrade]";
  await scenario("an account on its earlier settings is invited to Smart mode at a calm moment; closing it changes nothing", async () => {
    const before = await notifyOf(s5);
    check(before && before.version === undefined && before.digest === true && before.personality === undefined, `s5 starts on its earlier settings: ${JSON.stringify(before)}`);
    const { ctx, page } = await opening(browser, s5, { path: "/journal" });
    const sheet = page.locator(upgradeSel);
    check((await sheet.count()) === 0, "offered the moment the app opened");
    await sheet.waitFor({ timeout: 60_000 });
    for (const words of ["Meet Smart notifications.", "One summary a day, at 07:00", "Up to 5 a day, only when something is due", "Quiet hours and Focus sessions are always respected.", "Several things due at once arrive together, as one.", "A reminder you keep ignoring comes less often, never more.", "Nothing changes unless you choose. You can switch back any time in Settings → Notifications."]) {
      check(await sheet.getByText(words, { exact: true }).count(), `the invitation says "${words}"`);
    }
    for (const name of ["Switch to Smart mode", "Keep my daily summary", "Not now", "Close"]) check(await sheet.getByRole("button", { name, exact: true }).count(), `a ${name} button`);
    // Every theme, as the theme picker puts it on the page (the same two attributes), while the invitation is open.
    for (const [, mode] of THEMES) {
      await page.evaluate(([m, s]) => {
        document.documentElement.setAttribute("data-theme-mode", m);
        document.documentElement.setAttribute("data-surface", s);
      }, [mode, SURFACE[mode]]);
      for (const w of [390, 1440]) {
        await page.setViewportSize({ width: w, height: heightFor(w) });
        await sleep(400);
        const f = await fits(page, upgradeSel);
        check(f.ok, `the invitation in ${mode} at ${w}: ${f.why}`);
        await page.screenshot({ path: join(SHOTS, `upgrade-${mode}-${w}.jpg`), type: "jpeg", quality: 72 });
      }
    }
    await page.evaluate(() => {
      document.documentElement.setAttribute("data-theme-mode", "lavender");
      document.documentElement.setAttribute("data-surface", "lavender");
    });
    await page.setViewportSize({ width: 1440, height: 900 });
    check(JSON.stringify(await notifyOf(s5)) === JSON.stringify(before), "the settings changed while it was only shown");
    await sheet.getByRole("button", { name: "Close", exact: true }).click();
    await sheet.waitFor({ state: "detached" });
    const local = await page.evaluate((k) => JSON.parse(localStorage.getItem(k) || "{}"), localKey(s5));
    const days = Math.round((local.upgrade?.until - Date.now()) / 86_400_000);
    check(local.upgrade?.later === 1 && days === 7, `closing waits a week here: ${JSON.stringify(local.upgrade)}`);
    await sleep(1_500);
    check(JSON.stringify(await notifyOf(s5)) === JSON.stringify(before), "closing it changed the settings");
    await page.reload();
    await page.getByRole("button", { name: /^Account:/ }).first().waitFor();
    await sleep(34_000);
    check((await sheet.count()) === 0, "offered again the same day");
    await ctx.close();
  });

  await scenario("Keep my daily summary is an answer, on every device, and leaves every setting as it was", async () => {
    const before = await notifyOf(s5);
    const { ctx, page } = await opening(browser, s5, { path: "/journal", viewport: { width: 390, height: 844 } });
    await resetLocal(page, s5, "upgrade");
    await page.reload();
    const sheet = page.locator(upgradeSel);
    await sheet.waitFor({ timeout: 60_000 });
    await sheet.getByRole("button", { name: "Keep my daily summary" }).click();
    await sheet.waitFor({ state: "detached" });
    const after = await waitFor("the answer synced", async () => {
      const n = await notifyOf(s5);
      return n?.upgradeDeclined === true ? n : null;
    }, 30_000);
    const { upgradeDeclined, ...rest } = after;
    check(upgradeDeclined && JSON.stringify(rest) === JSON.stringify(before), `only the answer was added: ${JSON.stringify(after)}`);
    await ctx.close();
    const other = await opening(browser, s5, { path: "/journal" });
    await sleep(34_000);
    check((await other.page.locator(upgradeSel).count()) === 0, "offered again on another device after Keep");
    await other.ctx.close();
  });

  await scenario("Switch to Smart mode: up to five a day, with quiet hours, mutes and the earlier summary kept; Settings agrees", async () => {
    // Settings says what an earlier account has, with the switch beside it.
    const settings = await opening(browser, s7, { path: "/settings#notifications", viewport: { width: 1440, height: 2200 } });
    const callout = settings.page.locator("[data-signal-legacy]");
    await callout.waitFor({ timeout: 20_000 });
    check(/Now: one summary a day, at 07:00\. Smart mode: up to 5 a day, only when something is due\./.test(await callout.innerText()), `the callout: ${await callout.innerText()}`);
    await callout.scrollIntoViewIfNeeded();
    await sleep(300);
    await settings.page.locator("[data-signal-settings]").first().screenshot({ path: join(SHOTS, "settings-legacy-1440.jpg"), type: "jpeg", quality: 72 });
    await settings.ctx.close();

    const before = await notifyOf(s7);
    const { ctx, page } = await opening(browser, s7, { path: "/journal" });
    const sheet = page.locator(upgradeSel);
    await sheet.waitFor({ timeout: 60_000 });
    await sheet.getByRole("button", { name: "Switch to Smart mode" }).click();
    await page.locator('[data-signal-upgrade="switched"]').getByText("You're on Smart mode.").waitFor();
    await sleep(400);
    await page.screenshot({ path: join(SHOTS, "upgrade-switched-1440.jpg"), type: "jpeg", quality: 72 });
    const after = await waitFor("Smart mode saved", async () => {
      const n = await notifyOf(s7);
      return n?.version === 1 ? n : null;
    }, 30_000);
    check(after.personality === "smart" && after.summary === false && after.maxPerDay === 5, `Smart, five a day: ${JSON.stringify(after)}`);
    for (const k of ["quietFrom", "quietTo", "digest", "digestHour", "deliver", "mutedRules", "mutedCategories", "reminderHour", "minGapMinutes"]) {
      check(JSON.stringify(after[k]) === JSON.stringify(before[k]), `${k} changed: ${JSON.stringify(before[k])} → ${JSON.stringify(after[k])}`);
    }
    await page.locator('[data-signal-upgrade="switched"]').getByRole("button", { name: "Done" }).click();
    await sheet.waitFor({ state: "detached" });
    await page.goto(`${APP}/settings#notifications`);
    await page.locator("[data-signal-settings]").first().waitFor({ timeout: 20_000 });
    check((await page.getByRole("radio", { name: /^Smart/ }).getAttribute("aria-checked")) === "true", "Settings shows Smart chosen");
    check((await page.locator("[data-signal-legacy]").count()) === 0, "the earlier-settings callout stayed after switching");
    await ctx.close();
  });

  await scenario("the dispatcher sends nothing when it can't tell who SIGNAL serves, and says why", async () => {
    const pending = async () => (await sql(`select count(*)::int as n from public.signal_deliveries where status in ('queued', 'retrying')`))[0].n;
    const key = `revision-overdue:failsafe-${RUN}`;
    await queueReminder(s2, key);
    const waiting = await pending();
    // A failure that isn't a missing migration: an outage inside the function.
    await sql(`alter function public.signal_relay_mode() rename to signal_relay_mode_saved`);
    await sql(`create function public.signal_relay_mode() returns text language plpgsql as $f$ begin raise exception 'simulated outage'; end $f$`);
    let r;
    try {
      r = await call(null, "GET", "/api/push/dispatch?source=e2e-failsafe", undefined, { authorization: `Bearer ${CRON_SECRET}` });
    } finally {
      await sql(`drop function public.signal_relay_mode()`);
      await sql(`alter function public.signal_relay_mode_saved() rename to signal_relay_mode`);
    }
    check(r.status === 503 && r.body?.ok === false && r.body?.relay === "unknown", `answered ${r.status}: ${JSON.stringify(r.body)}`);
    check(/nothing was sent/.test(r.body?.error ?? ""), `says why: ${r.body?.error}`);
    check(r.body?.signal === undefined && r.body?.sent === undefined, `a sender ran: ${JSON.stringify(r.body)}`);
    check((await pending()) === waiting, "something waiting was claimed or sent");
    check((await deliveriesFor(key)).every((d) => d.status === "queued"), "the waiting reminder was touched");
    const back = await call(null, "GET", "/api/push/dispatch?source=e2e", undefined, { authorization: `Bearer ${CRON_SECRET}` });
    check(back.body?.relay === "everyone" && back.body?.signal, `back to normal: ${JSON.stringify(back.body)}`);
    check((await deliveriesFor(key)).every((d) => d.status !== "queued"), "the reminder wasn't sent once the rollout could be read");
  });

  await scenario("the dispatcher's SIGNAL tick plans through the database, keeps the lock screen discreet, and shares the budget with banners", async () => {
    // s3 never opened the app: a device, delivery on, two revisions overdue. s1 saw it as a banner today.
    for (const who of [s3, s1]) {
      const sub = fakeSubscription();
      await sql(`insert into public.chronicle_push_subscriptions (user_id, endpoint, key_p256dh, key_auth, platform, timezone) values ('${who.id}', '${sub.endpoint}', '${sub.p256dh}', '${sub.auth}', 'android', '${ZONE}') on conflict (endpoint) do nothing`);
      await sql(`update public.chronicle_state set data = jsonb_set(data, '{notify,deliver}', 'true') where user_id = '${who.id}'`);
      await sql(`select public.signal_touch_account('${who.id}', now() - interval '1 minute')`);
    }
    await sql(`update public.signal_accounts set next_plan_at = now() - interval '1 minute', lease_owner = null, lease_until = null where user_id in ('${s1.id}', '${s3.id}')`);
    const r = await call(null, "GET", "/api/push/dispatch?source=e2e", undefined, { authorization: `Bearer ${CRON_SECRET}` });
    check(r.status === 200 || r.status === 503, `dispatch answered ${r.status}: ${JSON.stringify(r.body)}`);
    check(r.body?.relay === "everyone" && r.body?.signal, `the SIGNAL tick ran: ${JSON.stringify(r.body)}`);
    const planned = await waitFor("s3's reminder planned", async () => (await events(s3)).find((e) => e.key === `revision-overdue:${today}`));
    check(planned.push_title === "Revision" && planned.push_body === "2 revisions are past their date.", `discreet on the lock screen: ${planned.push_title} / ${planned.push_body}`);
    const outcome = await sql(`select d.status, d.failure_class, d.attempts from public.signal_deliveries d join public.signal_events e on e.id = d.event_id where e.user_id = '${s3.id}'`);
    check(outcome.length === 1 && outcome[0].attempts >= 1, `one delivery, attempted: ${JSON.stringify(outcome)}`);
    const s1Events = (await events(s1, "and kind = 'reminder'")).filter((e) => e.key === `revision-overdue:${today}`);
    check(s1Events.every((e) => e.channel === "banner"), `already shown as a banner, so not pushed: ${JSON.stringify(s1Events)}`);
    const beat = await sql(`select source, runs from public.signal_heartbeats where source = 'e2e'`);
    check(beat.length === 1, "the run's heartbeat was recorded");
    // A second call at once finds nothing new to claim.
    const again = await call(null, "GET", "/api/push/dispatch?source=e2e", undefined, { authorization: `Bearer ${CRON_SECRET}` });
    check((again.body?.signal?.events ?? 0) === 0, `nothing planned twice: ${JSON.stringify(again.body?.signal)}`);
    check((await events(s3)).filter((e) => e.key === `revision-overdue:${today}`).length === 1, "one event per reminder");
    check((await call(null, "GET", "/api/push/dispatch")).status === 401, "the dispatcher refuses a call without the secret");
    console.log(`\n   (push to a made-up endpoint: ${outcome[0].status}${outcome[0].failure_class ? `, ${outcome[0].failure_class}` : ""})`);
  });

  await scenario("the Control Room shows the run from the database's own records; a student can't open it", async () => {
    check((await call(s1.token, "GET", "/api/admin/signal")).status === 403, "a student reached the Control Room");
    const overview = await api(admin.token, "GET", "/api/admin/signal");
    check(overview.relay === "everyone", `rollout: ${overview.relay}`);
    check(overview.heartbeats.some((h) => h.source === "e2e"), "the run's heartbeat is shown");
    // Tall windows: the Admin Center scrolls inside its own frame, so a full-page picture would stop at the fold.
    const ctx = await newContext(browser, admin, { viewport: { width: 1440, height: 2000 } });
    const page = await ctx.newPage();
    await page.goto(`${APP}/admin/notifications`);
    await page.locator("[data-control-room]").waitFor({ timeout: 30_000 });
    await page.locator('[data-scheduler="e2e"][data-health="ok"]').waitFor();
    await sleep(400);
    await page.screenshot({ path: join(SHOTS, "control-room-1440.jpg"), type: "jpeg", quality: 72 });
    await page.setViewportSize({ width: 390, height: 3200 });
    await sleep(600);
    check((await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)), "the Control Room scrolls sideways on a phone");
    await page.screenshot({ path: join(SHOTS, "control-room-390.jpg"), type: "jpeg", quality: 72 });
    await ctx.close();
  });

  const title = `Focus Mode is here ${RUN}`;
  await scenario("the composer: preview, a counted audience, sent to one account, which sees it once as a banner and in Updates", async () => {
    const ctx = await newContext(browser, admin, { viewport: { width: 1440, height: 1300 } });
    const page = await ctx.newPage();
    await page.goto(`${APP}/admin/notifications`);
    await page.getByRole("button", { name: "New notification" }).click();
    const dialog = page.getByRole("dialog", { name: "New notification" });
    await dialog.getByLabel("Title").fill(title);
    await dialog.getByLabel("Message").fill("Choose a task, set a timer and study without distractions.");
    await dialog.getByRole("group", { name: "Audience" }).getByRole("button", { name: "Selected", exact: true }).click();
    await dialog.getByLabel("Accounts by email").fill(s2.email);
    await dialog.getByRole("button", { name: "Add accounts" }).click();
    await dialog.locator("[data-estimate]").filter({ hasText: "Reaches 1 account" }).waitFor({ timeout: 15_000 });
    await page.screenshot({ path: join(SHOTS, "composer-1440.jpg"), type: "jpeg", quality: 72 });
    await dialog.getByRole("button", { name: "Save and send…" }).click();
    const send = page.getByRole("dialog", { name: "Send this notification?" });
    await send.locator("[data-estimate]").filter({ hasText: "1 account" }).waitFor();
    await send.getByRole("button", { name: "Send now" }).click();
    await page.locator('[data-campaign="sent"]').filter({ hasText: title }).waitFor({ timeout: 15_000 });
    const audit = await sql(`select action from public.platform_admin_audit_log where actor_id = '${admin.id}' and action like 'notification.%' order by id`);
    check(audit.map((a) => a.action).join(",") === "notification.created,notification.published", `audited: ${JSON.stringify(audit)}`);
    await ctx.close();

    const student = await opening(browser, s2, { push: sub2, connected: true });
    const b = banner(student.page, "announcement");
    await b.waitFor({ timeout: 30_000 });
    check((await b.innerText()).includes(title), "the team's banner says what was written");
    await student.page.screenshot({ path: join(SHOTS, "team-banner-1440.jpg"), type: "jpeg", quality: 72 });
    await b.getByRole("button", { name: "Close notification" }).click();
    await bell(student.page).click();
    const centre = student.page.locator("[data-signal-centre]");
    await centre.getByRole("tab", { name: /^Updates/ }).click();
    await centre.getByText(title).waitFor();
    await student.ctx.close();
    const nobody = await sql(`select count(*)::int as n from public.signal_events where key like 'campaign:%' and user_id <> '${s2.id}' and title = '${title}'`);
    check(nobody[0].n === 0, "it reached someone outside its audience");
  });

  void owner;
}

/* ── run ───────────────────────────────────────────────────────── */

async function main() {
  console.log(`Zone for the run: ${ZONE} (${hourIn(ZONE)}:00 there now)`);
  console.log("Starting the mock Supabase…");
  await start("node", ["scripts/mock-supabase.mjs"], "Mock Supabase on");
  if (!REUSE) {
    console.log("Building the app against it (a few minutes)…");
    execFileSync("npx", ["next", "build"], { cwd: root, env, stdio: "ignore" });
    writeFileSync(KEYS_FILE, JSON.stringify(vapid));
    if (process.argv.includes("--build-only")) {
      stopAll();
      console.log("Built.");
      return;
    }
  } else if (!existsSync(KEYS_FILE)) {
    console.log("(No keys from the last build: pushes are signed with keys that don't match it.)");
  }
  await start(process.execPath, ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", "3100"], "Ready");
  const browser = await chromium.launch();
  try {
    const owner = await signUpApi("Signal Owner", `signal-owner-${RUN}@example.com`);
    await makeOwner(owner);
    const admin = await signUpApi("Meera Admin", `signal-admin-${RUN}@example.com`);
    await api(owner.token, "POST", "/api/admin/access", { email: admin.email, role: "admin", reason: "Runs notifications" });
    const s1 = await signUpApi("Asha Rao", `signal-s1-${RUN}@example.com`);
    const s2 = await signUpApi("Vikram Iyer", `signal-s2-${RUN}@example.com`);
    const s3 = await signUpApi("Nisha Menon", `signal-s3-${RUN}@example.com`);
    const s4 = await signUpApi("Rohan Das", `signal-s4-${RUN}@example.com`);
    // Two accounts from before SIGNAL (the earlier daily summary), one with records and no device, one brand new.
    const s5 = await signUpApi("Priya Nair", `signal-s5-${RUN}@example.com`);
    const s6 = await signUpApi("Kavya Reddy", `signal-s6-${RUN}@example.com`);
    const s7 = await signUpApi("Arjun Mehta", `signal-s7-${RUN}@example.com`);
    const s8 = await signUpApi("Neha Kapoor", `signal-s8-${RUN}@example.com`);
    await seed(s1);
    await seed(s4);
    await seed(s2, { revisions: false });
    await seed(s3);
    await seed(admin, { revisions: false });
    await seed(s5, { legacy: true, revisions: false });
    await seed(s6, { revisions: false });
    await seed(s7, { legacy: true, revisions: false });
    await seed(s8, { records: false });
    for (const who of [admin, s1, s2, s4, s5, s6, s7, s8]) await enrol(browser, who);
    await scenarios(browser, { owner, admin, s1, s2, s3, s4, s5, s6, s7, s8 });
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
