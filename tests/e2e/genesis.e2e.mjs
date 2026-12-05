#!/usr/bin/env node
/**
 * PROJECT GENESIS — the authenticated Home (/dashboard) in a real browser.
 *
 *     npx playwright install chromium        # once
 *     npm run test:e2e:genesis               # builds against the mock, then runs
 *     npm run test:e2e:genesis -- --no-build # reuse the last build (one made with this env)
 *     npm run test:e2e:genesis -- --only=established,time
 *
 * Every account is synthetic (scripts/genesis/accounts.ts), seeded into the
 * local mock Supabase through the app's own save function and thrown away
 * at the end. The time of day is set without moving a signed-in clock: the
 * browser is put in a time zone where it is already that hour (the session's
 * token stays valid), and the demo, which has no session, gets a fake clock.
 * The public homepage at / has its own suite (home.e2e.mjs).
 */

import { spawn, execFileSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { buildAccount } from "../../scripts/genesis/accounts.ts";
import { currentPlans, ownCounts } from "../../src/lib/roadmap";
import { habitContext, summarizeToday, todayHabits } from "../../src/lib/habit-engine";

process.env.TZ = "UTC";
const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const APP = "http://localhost:3100";
const MOCK = "http://localhost:54321";
const PASSWORD = `Genesis-e2e-${Date.now()}!`;
const ONLY = new Set((process.argv.find((a) => a.startsWith("--only="))?.split("=")[1] ?? "beginning,established,time,states,themes,phones,accounts,demo").split(","));

const mockEnv = Object.fromEntries(
  execFileSync("node", ["scripts/mock-supabase.mjs", "--print-env"], { cwd: root, encoding: "utf8" })
    .trim()
    .split("\n")
    .map((line) => line.split(/=(.*)/s).slice(0, 2)),
);
// Focus Mode on, so Home's Focus button can be checked against the real workspace.
const env = { ...process.env, ...mockEnv, NEXT_TELEMETRY_DISABLED: "1", MOCK_APP_URL: APP, NEXT_PUBLIC_FOCUS_MODE: "on" };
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
let current = null;
async function scenario(name, fn) {
  process.stdout.write(`• ${name} … `);
  current = name;
  await fn();
  passed++;
  console.log("✓");
}
function check(cond, message) {
  if (!cond) throw new Error(message);
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function waitFor(what, test, timeout = 15_000) {
  const until = Date.now() + timeout;
  for (;;) {
    const value = await test();
    if (value) return value;
    if (Date.now() > until) throw new Error(`timed out waiting for ${what}`);
    await sleep(150);
  }
}

/* ── time ──────────────────────────────────────────────────────── */

const ZONES = [
  "Pacific/Pago_Pago", "Pacific/Honolulu", "America/Anchorage", "America/Los_Angeles", "America/Denver", "America/Chicago",
  "America/New_York", "America/Halifax", "America/Sao_Paulo", "Atlantic/South_Georgia", "Atlantic/Azores", "Europe/London",
  "Europe/Paris", "Europe/Athens", "Europe/Moscow", "Asia/Dubai", "Asia/Karachi", "Asia/Kolkata", "Asia/Dhaka", "Asia/Bangkok",
  "Asia/Shanghai", "Asia/Tokyo", "Australia/Brisbane", "Pacific/Noumea", "Pacific/Auckland", "Pacific/Kiritimati",
];
function wallTime(zone) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
      .formatToParts(new Date())
      .map((x) => [x.type, x.value]),
  );
  return new Date(Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute));
}
/** A time zone where it is between `from` and `to` o'clock now, a quarter of an hour clear of either end, and its wall time. */
function zoneFor(from, to) {
  for (const zone of ZONES) {
    const now = wallTime(zone);
    const m = now.getUTCHours() * 60 + now.getUTCMinutes();
    if (m >= from * 60 + 15 && m < to * 60 - 15) return { zone, now };
  }
  throw new Error(`no zone is between ${from}:15 and ${to}:00 - 15 min now`);
}
const iso = (d) => `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;
/** A local time today, for the demo's fake clock. */
const at = (hour, minute = 0, second = 0) => {
  const t = new Date();
  t.setHours(hour, minute, second, 0);
  return t;
};

/* ── accounts and pages ────────────────────────────────────────── */

/** As the owner does in the Admin Center: Focus Mode on for signed-in accounts (focus.e2e.mjs does the same). */
async function enableFocusControl() {
  const res = await fetch(`${MOCK}/__mock/sql`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ sql: "insert into public.platform_settings (key, value) values ('focus_enabled', 'true'::jsonb) on conflict (key) do update set value = excluded.value" }),
  });
  check(res.ok, `couldn't switch Focus on: ${await res.text()}`);
}

let seq = 0;
async function account(kind, opts = {}) {
  const name = opts.name ?? "Meera Iyer";
  const email = `genesis.e2e.${kind}.${Date.now().toString(36)}.${seq++}@example.com`;
  const res = await fetch(`${MOCK}/auth/v1/signup`, { method: "POST", headers: { "content-type": "application/json", apikey: ANON }, body: JSON.stringify({ email, password: PASSWORD, data: { name } }) });
  const j = await res.json();
  check(res.ok && j.access_token, `couldn't sign up ${email}`);
  const data = buildAccount(kind, opts.now ?? new Date(), { ...opts, name });
  const save = await fetch(`${MOCK}/rest/v1/rpc/save_chronicle_state`, {
    method: "POST",
    headers: { "content-type": "application/json", apikey: ANON, authorization: `Bearer ${j.access_token}` },
    body: JSON.stringify({ p_data: data, p_base_version: 0 }),
  });
  check(save.ok, `seeding ${email} failed: ${save.status}`);
  return { name, email, id: j.user.id, data };
}

const errors = [];
async function newContext(browser, opts = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, ...opts });
  await ctx.addInitScript(() => {
    try {
      localStorage.setItem("doordie:walkthrough:auto", "off");
    } catch {}
  });
  ctx.on("page", (p) => p.on("pageerror", (e) => errors.push(`${current}: ${e.message}`)));
  return ctx;
}

async function signIn(page, who, { skipPrompt = true } = {}) {
  await page.goto(`${APP}/login?next=%2Fdashboard`);
  await page.getByLabel("Email").fill(who.email);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  if (!skipPrompt) return;
  const prompt = page.getByTestId("sleep-prompt");
  if (await prompt.waitFor({ timeout: 2500 }).then(() => true, () => false)) {
    await prompt.getByRole("button", { name: "Skip for today" }).click();
    await prompt.waitFor({ state: "detached" });
  }
  await page.getByRole("button", { name: /^Account:/ }).waitFor({ timeout: 30_000 });
}

async function openHome(page) {
  if (new URL(page.url()).pathname !== "/dashboard") await page.goto(`${APP}/dashboard`);
  await page.getByRole("heading", { level: 1, name: "Home", exact: true }).waitFor({ timeout: 30_000 });
  await page.locator("[data-genesis]").waitFor();
}

/** A signed-in Home for a new synthetic account; `hours` puts the browser in a zone where it's that time. */
async function homeFor(browser, kind, { hours, viewport, ...opts } = {}) {
  const z = hours ? zoneFor(...hours) : null;
  const ctx = await newContext(browser, { ...(viewport ? { viewport } : {}), ...(z ? { timezoneId: z.zone } : {}) });
  const page = await ctx.newPage();
  const who = await account(kind, { ...opts, now: z?.now ?? new Date() });
  await signIn(page, who);
  await openHome(page);
  return { ctx, page, who, today: z ? iso(z.now) : iso(new Date()) };
}

async function enterDemo(page) {
  await page.goto(`${APP}/demo`);
  await page.getByRole("button", { name: /Start the demo/ }).first().click();
  await page.getByTestId("quick-actions-plus").waitFor({ timeout: 30_000 });
  const hide = page.getByRole("button", { name: "Hide the guide" });
  if (await hide.isVisible().catch(() => false)) await hide.click();
  await openHome(page);
}

const next = (page) => page.locator("[data-genesis-next]");
const nextId = (page) => next(page).getAttribute("data-genesis-next");
const primary = (page) => page.locator("main [data-genesis-primary]");
const row = (page, kind) => page.locator(`main [data-genesis-row="${kind}"]`);
// Daily Capture opens as Your day (Project ONE).
const capture = (page) => page.getByRole("dialog", { name: "Your day", exact: true });
const stored = (page, id) => page.evaluate((id) => JSON.parse(localStorage.getItem(`upsc-chronicle-store:${id}`) ?? "null")?.state ?? null, id);
const memory = (page, id) => page.evaluate((id) => JSON.parse(localStorage.getItem(`upsc-chronicle-home:${id}`) ?? "null"), id);
const greetingText = (page) => page.locator("main p").filter({ hasText: /^Good (morning|afternoon|evening|night), / }).first().innerText();
const phaseOf = (page) => page.locator("[data-genesis]").getAttribute("data-phase");
const stageOf = (page) => page.locator("[data-genesis]").getAttribute("data-stage");

async function recordStudy(page, opener, hours = "2.5") {
  await opener.click();
  await capture(page).waitFor();
  // Your day opens on its overview unless the opener chose a category: then the Daily Journal.
  const journalTab = capture(page).getByRole("tab", { name: "Daily Journal", exact: true });
  await capture(page).getByTestId("day-overview").or(journalTab).first().waitFor();
  if (!(await journalTab.isVisible())) await capture(page).getByTestId("day-category-day").click();
  const add = capture(page).getByRole("button", { name: /Add a subject/ });
  if (await add.count()) await add.first().click();
  await capture(page).getByLabel("Subject 1", { exact: true }).selectOption({ label: "Polity & Governance" });
  await capture(page).getByLabel("Hours for subject 1", { exact: true }).fill(hours);
  await capture(page).getByTestId("day-review-button").click();
  await capture(page).getByTestId("day-finish").click();
  await capture(page).getByTestId("day-done").waitFor({ timeout: 15_000 });
  await capture(page).getByTestId("day-done-button").click();
  await capture(page).waitFor({ state: "detached", timeout: 15_000 });
  const party = page.getByRole("dialog", { name: "Day accomplished" });
  if (await party.waitFor({ timeout: 2500 }).then(() => true, () => false)) {
    await party.getByRole("button", { name: "Keep going" }).click();
    await party.waitFor({ state: "detached" });
  }
}

/** Nothing sideways: the page, main, or a clipped box inside it. */
const fits = (page) =>
  page.evaluate(() => {
    const main = document.querySelector("main");
    const wide = [...main.querySelectorAll("*")].filter((el) => {
      const s = getComputedStyle(el);
      return el.clientWidth > 1 && el.scrollWidth > el.clientWidth + 1 && s.overflowX !== "visible" && s.textOverflow !== "ellipsis" && !el.closest(".sr-only, .progress-track") && s.webkitLineClamp === "none";
    });
    return document.documentElement.scrollWidth <= innerWidth + 1 && main.scrollWidth - main.clientWidth <= 1 && wide.length === 0;
  });

/** The control is whole on the first screen, above the dock. */
const onFirstScreen = (page, locator) =>
  locator.evaluate((el) => {
    document.querySelector("main").scrollTo({ top: 0, behavior: "instant" });
    const r = el.getBoundingClientRect();
    const dock = document.querySelector("[data-quick-actions]")?.getBoundingClientRect();
    const floor = dock && dock.top > 0 ? dock.top : innerHeight;
    return r.top >= 0 && r.bottom <= floor && r.width > 0;
  });

/** How far below the first screen (above the dock) a control's bottom edge is, in screens; 0 when it's on it. */
const screensBelow = (page, locator) =>
  locator.evaluate((el) => {
    document.querySelector("main").scrollTo({ top: 0, behavior: "instant" });
    const r = el.getBoundingClientRect();
    const dock = document.querySelector("[data-quick-actions]")?.getBoundingClientRect();
    const floor = dock && dock.top > 0 ? dock.top : innerHeight;
    return Math.max(0, Math.round(((r.bottom - floor) / innerHeight) * 100) / 100);
  });

/* ── the groups ────────────────────────────────────────────────── */

async function beginning(browser) {
  const { ctx, page, who } = await homeFor(browser, "fresh", { hours: [13, 17] });

  await scenario("a new account starts with one step, Record my first study session, and no charts", async () => {
    check((await stageOf(page)) === "beginning", `the stage is ${await stageOf(page)}`);
    await page.getByText("Your journey begins today.", { exact: true }).waitFor();
    await page.getByText("You don't have to figure everything out right now.").waitFor();
    check((await primary(page).count()) === 1, `${await primary(page).count()} dominant actions`);
    check((await primary(page).innerText()).trim() === "Record my first study session", `the action is "${await primary(page).innerText()}"`);
    check(await onFirstScreen(page, primary(page)), "the first step isn't on the first screen");
    check((await page.locator("main [role=img]").count()) === 0, "a new account is shown a chart");
    check((await page.locator("#genesis-growth").count()) === 0, "Your Growth shows with nothing to grow from");
    check((await page.getByRole("heading", { name: "Your Today" }).count()) === 1, "no Your Today");
  });

  await scenario("Explore DoOrDie: every main place one press away, none of it required", async () => {
    await page.getByRole("button", { name: "Explore DoOrDie" }).click();
    await waitFor("focus on Explore", () => page.evaluate(() => document.activeElement?.id === "genesis-explore-title"));
    const nav = page.getByRole("navigation", { name: "Explore DoOrDie" });
    for (const name of ["Daily Journal", "Roadmap", "Short Term Goals", "My Habits", "Revision", "My Health", "Study Coach"]) check((await nav.getByRole("link", { name: new RegExp(`^${name}`) }).count()) === 1, `Explore has no ${name}`);
  });

  await scenario("the first session, recorded from Home in one press: Home moves on, and the first moment lights once", async () => {
    check(await page.locator("svg[data-phase]:not([data-today-lit])").count(), "today's lantern is lit before anything is recorded");
    await recordStudy(page, primary(page));
    await waitFor("the new stage", async () => (await stageOf(page)) === "direction");
    await row(page, "study").getByText("2h 30m of 8h recorded").waitFor();
    await page.locator("svg[data-today-lit]").waitFor();
    check(!(await memory(page, who.id))?.seen?.includes("first-entry"), "the first moment was acknowledged before it was seen");
    await page.locator("#genesis-growth").scrollIntoViewIfNeeded();
    await page.locator('[data-kind="first-entry"][data-lit]').waitFor({ timeout: 8000 });
    await waitFor("the moment acknowledged", async () => (await memory(page, who.id))?.seen?.includes("first-entry"), 8000);
    const s = await stored(page, who.id);
    check(s.journal.some((e) => e.totalHours === 2.5), "the entry isn't in the account's records");
    await page.goto(`${APP}/journal/history`);
    await page.locator("main h1").first().waitFor();
    await page.getByRole("navigation", { name: "Dock" }).getByRole("link", { name: "Home", exact: true }).click();
    await openHome(page);
    await page.locator('[data-kind="first-entry"]').waitFor();
    check((await page.locator("[data-fresh]").count()) === 0, "the moment lit again on return");
    check((await page.locator("svg[data-arrive]").count()) === 0, "the landscape rose in again on return");
  });
  await ctx.close();
}

async function established(browser) {
  const { ctx, page, who, today } = await homeFor(browser, "established", { hours: [13, 17] });
  const data = who.data;

  await scenario("three zones in reading order, one dominant action, and Show me how beside the title", async () => {
    check((await stageOf(page)) === "motion", `the stage is ${await stageOf(page)}`);
    const headings = await page.locator("main h2").allInnerTexts();
    const order = ["Your World", "Your Today", "Your Growth"].map((h) => headings.findIndex((x) => x.trim() === h));
    check(order.every((i, k) => i >= 0 && (k === 0 || i > order[k - 1])), `zones out of order: ${headings.join(" | ")}`);
    check((await primary(page).count()) === 1, `${await primary(page).count()} dominant actions`);
    const htf = page.locator("main").getByRole("button", { name: /^Show me how this page works/ });
    check((await htf.count()) === 1, "Home needs exactly one Show me how");
    const near = await page.evaluate(() => {
      let el = document.querySelector("main h1");
      const b = document.querySelector("main [data-walkthrough-button]");
      for (let up = 0; el && up <= 3; up++, el = el.parentElement) if (el.contains(b)) return true;
      return false;
    });
    check(near, "Show me how isn't beside Home's title");
    check(await fits(page), "Home scrolls sideways at 1440");
  });

  await scenario("the greeting names the person and the hour; the countdown counts calendar days", async () => {
    check(/^Good afternoon, Meera\.$/.test(await greetingText(page)), `greeting: ${await greetingText(page)}`);
    check((await phaseOf(page)) === "afternoon", "the light isn't the afternoon's");
    const days = Math.round((Date.parse(data.profile.examDate) - Date.parse(today)) / 86_400_000);
    await page.getByText(`${days} days to UPSC CSE 2027`, { exact: false }).first().waitFor();
    await page.getByText(/^Day \d+$/).first().waitFor();
  });

  await scenario("Your Today reads the records the way their own pages do", async () => {
    const due = data.revisions.filter((r) => r.nextDue <= today).length;
    await row(page, "revision").getByText(`${due} ${due === 1 ? "topic" : "topics"} due`).waitFor();
    const { week } = currentPlans(data.plans, today);
    const c = ownCounts(data.plans, week, today);
    await row(page, "plan").getByText(`${c.completed} of ${c.total} planned activities completed`).waitFor();
    const ctxH = habitContext({ ...data, profile: { weekStart: data.profile.weekStart } }, today);
    const sum = summarizeToday(todayHabits(data.habits, ctxH));
    await row(page, "habits").getByText(`${sum.done} of ${sum.due} habits completed`).waitFor();
    const todayHours = data.journal.filter((e) => e.date === today).reduce((a, e) => a + e.totalHours, 0);
    if (todayHours > 0) await row(page, "study").getByText(/recorded$/).first().waitFor();
    await row(page, "health").waitFor();
    check(!(await row(page, "health").innerText()).match(/\d+(\.\d+)?\s?h\b/), "Home shows a health reading");
    check((await row(page, "goals").locator("a[href^='/goals?goal=']").count()) <= 2, "more than two goals on Home");
  });

  await scenario("a habit check-in from Home, through My Habits' own row, and taking it back", async () => {
    const mark = page.locator('main button[aria-label^="Mark "][aria-label$=" as done today"]').first();
    const label = await mark.getAttribute("aria-label");
    const name = label.replace(/^Mark /, "").replace(/ as done today$/, "");
    const id = data.habits.find((h) => h.name === name).id;
    await mark.click();
    await waitFor("the check-in stored", async () => (await stored(page, who.id)).habits.find((h) => h.id === id)?.log?.[today] === true);
    await page.getByRole("button", { name: `Untick ${name} for today` }).click();
    await waitFor("the check-in taken back", async () => !(await stored(page, who.id)).habits.find((h) => h.id === id)?.log?.[today]);
  });

  await scenario("Other suggestions: up to three, each its own working action, and the Study Coach a press away", async () => {
    const toggle = page.getByRole("button", { name: /^Other suggestions/ });
    await toggle.click();
    const list = page.locator(`#${await toggle.getAttribute("aria-controls")}`.replace(/:/g, "\\:"));
    await list.waitFor();
    const items = await list.locator("li").count();
    check(items >= 2 && items <= 4, `${items} rows in Other suggestions`);
    check((await list.getByRole("link", { name: "All suggestions in Study Coach" }).count()) === 1, "no way to the Study Coach");
    await toggle.click();
    check(await list.isHidden(), "the list didn't close");
  });

  await scenario("Not now: the coach's suggestion is dismissed the coach's way, Home's own is put off here, and both hold after a reload", async () => {
    const seen = { coach: null, home: null };
    for (let i = 0; i < 8 && !(seen.coach && seen.home); i++) {
      const id = await nextId(page);
      if (!id || id === "clear" || id === "night") break;
      await page.getByRole("button", { name: "Not now" }).click();
      await waitFor("the next step to change", async () => (await nextId(page)) !== id);
      if (id.startsWith("coach:")) {
        const recId = id.slice("coach:".length);
        await waitFor("the coach's decision", async () => (await stored(page, who.id)).coach.decisions.some((d) => d.recId === recId && d.status === "dismissed"));
        seen.coach ??= id;
      } else {
        await waitFor("Home's note", async () => Boolean((await memory(page, who.id))?.putOff?.[id]));
        seen.home ??= id;
      }
    }
    check(seen.coach && seen.home, `didn't meet both kinds: ${JSON.stringify(seen)}`);
    await page.reload();
    await openHome(page);
    const ids = await page.evaluate(() => document.querySelector("[data-genesis-next]")?.getAttribute("data-genesis-next"));
    check(ids !== seen.coach && ids !== seen.home, `a step came back after a reload: ${ids}`);
  });

  await scenario("More insights opens every analysis the old Home had, on the same page", async () => {
    await page.getByRole("button", { name: "More insights" }).click();
    const panel = page.locator("[data-genesis-insights]");
    await panel.waitFor({ timeout: 15_000 });
    for (const t of ["Study streak", "Total hours", "Days studied", "Average mood", "A year of preparation, day by day", "Where the hours went", "Prelims GS", "Short Term Goals"]) await panel.getByText(t, { exact: false }).first().waitFor();
    await page.getByRole("button", { name: "Fewer insights" }).click();
    check(await panel.isHidden(), "insights didn't close");
  });

  await scenario("Daily Capture from Home: one press, the address unchanged, focus back, and Home still answers", async () => {
    await page.locator("main").evaluate((m) => m.scrollTo({ top: 0 }));
    const add = row(page, "study").getByRole("button", { name: /^(Record study|Add to today)$/ });
    const url = page.url();
    await add.click();
    await capture(page).waitFor();
    check(page.url() === url, "opening Daily Capture changed the address");
    await capture(page).getByRole("button", { name: "Close", exact: true }).first().click();
    await capture(page).waitFor({ state: "detached" });
    check(await add.evaluate((b) => document.activeElement === b), "focus didn't come back to the button");
    const hit = await primary(page).evaluate((el) => {
      el.scrollIntoView({ block: "center" });
      const r = el.getBoundingClientRect();
      return Boolean(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)?.closest("[data-genesis-primary]"));
    });
    check(hit, "something invisible covers Home after the dialog");
    const scrolled = await page.locator("main").evaluate((m) => {
      m.scrollTo({ top: 400 });
      return m.scrollTop > 0;
    });
    check(scrolled, "Home doesn't scroll after the dialog");
    // Again, without a reload.
    await add.click();
    await capture(page).waitFor();
    await page.keyboard.press("Escape");
    await capture(page).waitFor({ state: "detached" });
  });

  await scenario("Focus from Home's study line opens Focus Mode, and closing it leaves Home as it was", async () => {
    const focus = row(page, "study").getByRole("button", { name: /^Focus Mode/ });
    check((await focus.count()) === 1, "no Focus button");
    await focus.click();
    const dialog = page.getByRole("dialog").filter({ hasText: /How would you like to study\?|Make this moment count\./ });
    await dialog.first().waitFor({ timeout: 15_000 });
    await page.keyboard.press("Escape");
    await dialog.first().waitFor({ state: "detached", timeout: 10_000 });
    await openHome(page);
  });

  await scenario("keyboard: Show me how, the next step, Not now and Other suggestions in order, each with a visible ring", async () => {
    await page.locator("main [data-walkthrough-button]").focus();
    const seen = [];
    for (let i = 0; i < 3; i++) {
      await page.keyboard.press("Tab");
      seen.push(
        await page.evaluate(() => {
          const a = document.activeElement;
          const s = getComputedStyle(a);
          return { text: (a.getAttribute("aria-label") || a.textContent || "").trim().slice(0, 40), primary: a.hasAttribute("data-genesis-primary"), ring: s.outlineStyle !== "none" || s.boxShadow !== "none" };
        }),
      );
    }
    check(seen[0].primary, `Tab went to "${seen[0].text}", not the next step`);
    check(seen[1].text === "Not now", `then "${seen[1].text}"`);
    check(/^Other suggestions/.test(seen[2].text), `then "${seen[2].text}"`);
    check(seen.every((s) => s.ring), `a control has no focus ring: ${JSON.stringify(seen)}`);
  });

  await scenario("moments already in the records are acknowledged quietly on the first visit, never celebrated in a heap", async () => {
    check((await page.locator("#genesis-growth [data-kind]").count()) >= 2, "an established account shows no moments");
    check((await page.locator("[data-fresh]").count()) === 0, "old moments lit as new");
  });
  await ctx.close();
}

async function time(browser) {
  await scenario("morning, afternoon, evening and night: the greeting, its line and the light follow the local hour", async () => {
    for (const [hour, phase, greeting, line] of [
      [6, "dawn", "Good morning", "A quiet start. The day is yours to shape."],
      [9, "morning", "Good morning", "A new day, a little closer to your ambition."],
      [14, "afternoon", "Good afternoon", "Keep moving, one meaningful step at a time."],
      [19, "evening", "Good evening", "A good moment to record what the day held."],
      [22, "night", "Good night", "Rest is part of the preparation."],
    ]) {
      const ctx = await newContext(browser);
      const page = await ctx.newPage();
      await page.clock.install({ time: at(hour, 20) });
      await enterDemo(page);
      check((await phaseOf(page)) === phase, `${hour}:20 is ${await phaseOf(page)}`);
      check((await greetingText(page)) === `${greeting}, Meera.`, `${hour}:20 greets "${await greetingText(page)}"`);
      await page.getByText(line, { exact: true }).waitFor();
      check((await page.locator("svg[data-phase]").getAttribute("data-phase")) === phase, "the landscape's light isn't the hour's");
      await ctx.close();
    }
  });

  const ctx = await newContext(browser);
  const page = await ctx.newPage();
  await page.clock.install({ time: at(11, 59, 40) });
  await enterDemo(page);

  await scenario("a boundary crossed while Home is open changes the light once, without a reload", async () => {
    check((await phaseOf(page)) === "morning", "not morning at 11:59");
    await page.clock.runFor(30_000);
    await waitFor("the afternoon", async () => (await phaseOf(page)) === "afternoon", 5000);
    check((await greetingText(page)) === "Good afternoon, Meera.", "the greeting didn't follow");
  });

  await scenario("a tab brought back hours later shows the right hour at once", async () => {
    await page.clock.setSystemTime(at(19, 30));
    await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
    await waitFor("the evening", async () => (await phaseOf(page)) === "evening", 5000);
    check((await greetingText(page)) === "Good evening, Meera.", "the greeting is stale");
  });

  await scenario("at night Home doesn't push more study: only a calm step leads, and the rest stays a press away", async () => {
    await page.clock.setSystemTime(at(22, 15));
    await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
    await waitFor("the night", async () => (await phaseOf(page)) === "night", 5000);
    const id = await nextId(page);
    check(["record-today", "continue-entry", "habits-pending", "sleep-record", "first-entry", "night"].includes(id) || id.startsWith("coach:sleep"), `a study push leads at night: ${id}`);
    await page.getByRole("button", { name: /^(Other suggestions|Suggestions)/ }).click();
    check((await page.locator("[data-genesis-next] ~ ul li, [data-genesis-next] ul li").count()) > 0, "the other suggestions are gone at night");
  });

  await ctx.close();

  await scenario("midnight: the date and today's figures move to the new day, with Home left open", async () => {
    const c = await newContext(browser);
    const p = await c.newPage();
    await p.clock.install({ time: at(23, 59, 20) });
    await enterDemo(p);
    const before = await p.locator("main time[datetime]").first().getAttribute("datetime");
    check((await phaseOf(p)) === "night", "not night before midnight");
    await p.clock.runFor(90_000);
    await waitFor("the new day", async () => (await p.locator("main time[datetime]").first().getAttribute("datetime")) !== before, 5000);
    await row(p, "study").getByText("Nothing recorded yet today").waitFor({ timeout: 5000 });
    check((await phaseOf(p)) === "night", "midnight changed the light");
    await c.close();
  });
}

async function states(browser) {
  await scenario("finding direction: a few days recorded, one next part of the system, never a list of homework", async () => {
    const { ctx, page } = await homeFor(browser, "partial", { hours: [13, 17] });
    check((await stageOf(page)) === "direction", `the stage is ${await stageOf(page)}`);
    check((await nextId(page)) === "first-plan", `the step is ${await nextId(page)}`);
    check((await primary(page).getAttribute("href"))?.startsWith("/roadmap?new=week&start="), "Plan my week doesn't open the Planning Studio");
    await page.getByRole("button", { name: /^Other suggestions/ }).click();
    check((await page.locator("[data-genesis-next] ul > li").count()) <= 4, "more than three other suggestions");
    await page.locator("#genesis-growth").waitFor();
    await ctx.close();
  });

  await scenario("due revision leads: Three topics are ready for revision, and Start revision opens the queue", async () => {
    const { ctx, page } = await homeFor(browser, "partial", {
      hours: [13, 17],
      mutate: (d, day) => {
        d.revisions = ["Preamble", "Fundamental Rights", "Parliament"].map((topic, i) => ({ id: `rev-${i}`, subjectId: "polity", topic, addedOn: day(-10), nextDue: day(0), intervalDays: 3, repetitions: 1, confidence: 3, passes: [day(-3)], lastRevised: day(-3) }));
      },
    });
    await next(page).getByText("Three topics are ready for revision.").waitFor();
    await next(page).getByText("Reviewing them is your next scheduled revision activity.").waitFor();
    await primary(page).click();
    await page.getByRole("heading", { level: 1, name: "Revision" }).waitFor();
    await ctx.close();
  });

  await scenario("planned for today: the Roadmap's own activity leads and opens in HORIZON", async () => {
    const { ctx, page } = await homeFor(browser, "partial", {
      hours: [13, 17],
      mutate: (d, day) => {
        const stamp = `${day(-1)}T08:00:00.000Z`;
        d.plans = [{ id: "wk-e2e", level: "week", start: day(-1), end: day(5), createdAt: stamp, updatedAt: stamp, items: [{ id: "it-1", kind: "activity", title: "Read Laxmikanth chapter 12", status: "notStarted", targetDate: day(0), priority: "High", createdAt: stamp }] }];
      },
    });
    check((await nextId(page)) === "plan-today", `the step is ${await nextId(page)}`);
    await next(page).getByText("“Read Laxmikanth chapter 12” is planned for today.").waitFor();
    await row(page, "plan").getByText("0 of 1 planned activity completed").waitFor();
    await primary(page).click();
    await page.waitForURL(/\/roadmap\?plan=wk-e2e&item=it-1/);
    await ctx.close();
  });

  await scenario("a goal at its target: Review the goal, kept apart from the week's plan", async () => {
    const { ctx, page } = await homeFor(browser, "partial", {
      hours: [13, 17],
      mutate: (d, day) => {
        d.journal.push({ id: "j-today", date: day(0), blocks: [{ subjectId: "polity", hours: 6 }], totalHours: 6, mood: 4, energy: 3, motivation: 3, focus: 3 });
        d.goals = [{ id: "g-hours", title: "Study 5 hours this week", horizon: "Weekly", metric: "studyHours", target: 5, status: "Active", createdOn: day(-6) }];
      },
    });
    check((await nextId(page)) === "goal-reached", `the step is ${await nextId(page)}`);
    await next(page).getByText("“Study 5 hours this week” reached its target.").waitFor();
    check((await primary(page).getAttribute("href")) === "/goals?goal=g-hours", "Review the goal goes elsewhere");
    await row(page, "goals").getByText("Study 5 hours this week").waitFor();
    check((await row(page, "plan").count()) === 0, "a plan line without any plan");
    await page.locator('[data-kind="goal-reached"]').waitFor();
    await ctx.close();
  });

  await scenario("in the evening, an open habit you keep yourself leads, and Go to today's habits takes you to it", async () => {
    const { ctx, page, who, today } = await homeFor(browser, "partial", {
      hours: [17, 21],
      mutate: (d, day) => {
        d.journal.push({ id: "j-today", date: day(0), blocks: [{ subjectId: "polity", hours: 8 }], totalHours: 8, mood: 4, energy: 3, motivation: 3, focus: 3 });
        d.habits = [{ id: "news", name: "Read the newspaper", icon: "newspaper", cadence: "daily", createdOn: day(-6), targetPerWeek: 7, log: {}, schedule: { kind: "daily" }, category: "Study" }];
      },
    });
    check((await nextId(page)) === "habits-pending", `the step is ${await nextId(page)}`);
    await primary(page).click();
    await waitFor("focus on the habits", () => page.evaluate(() => document.activeElement?.closest("#genesis-today-habits") !== null));
    await page.getByRole("button", { name: "Mark Read the newspaper as done today" }).click();
    await waitFor("the check-in stored", async () => (await stored(page, who.id)).habits[0].log?.[today] === true);
    await waitFor("the step to move on", async () => (await nextId(page)) !== "habits-pending");
    await ctx.close();
  });

  await scenario("nothing relevant: Home says it's clear, and at night that the day is done", async () => {
    for (const [hours, id, title] of [
      [[13, 17], "clear", "You're up to date."],
      [[21, 24], "night", "Today is recorded."],
    ]) {
      const { ctx, page } = await homeFor(browser, "calm", { hours });
      check((await nextId(page)) === id, `the quiet state is ${await nextId(page)}`);
      await next(page).getByText(title).waitFor();
      check((await page.getByRole("button", { name: "Not now" }).count()) === 0, "Not now with nothing to put off");
      await ctx.close();
    }
  });

  await scenario("the exam: approaching, the day itself, a passed date and none set, each said plainly", async () => {
    const z = zoneFor(13, 17);
    const shift = (n) => iso(new Date(z.now.getTime() + n * 86_400_000));
    for (const [examDate, expect] of [
      [shift(9), "9 days to UPSC CSE 2027"],
      [shift(0), "UPSC CSE 2027 is today."],
      [shift(-12), "Update your exam date"],
      ["", "Add your exam date"],
    ]) {
      const { ctx, page } = await homeFor(browser, "established", { hours: [13, 17], profile: { examDate } });
      await page.locator("section[aria-labelledby='genesis-world-title']").getByText(expect, { exact: false }).first().waitFor();
      const tiles = await page.locator("main .flap").count();
      check(examDate === shift(9) ? tiles >= 3 : tiles === 0, `${expect}: ${tiles} countdown tiles`);
      if (examDate === shift(0)) await page.getByText("Today is the day. Trust the preparation you've done.").waitFor();
      await ctx.close();
    }
  });

  await scenario("a long name and a long exam title fit a 320 px phone, with the next step on the first screen", async () => {
    const { ctx, page } = await homeFor(browser, "established", {
      hours: [13, 17],
      viewport: { width: 320, height: 640 },
      name: "Venkatanarasimharajuvaripeta Subrahmanyam",
      profile: { targetExam: "UPSC Civil Services Examination 2027 (Preliminary and Main)", mission: "To serve in the district where I grew up, and to make its schools the reason children stay." },
    });
    check(await fits(page), "Home scrolls sideways at 320 with a long name");
    check(await onFirstScreen(page, page.locator("main p").filter({ hasText: /, Venkatanarasimharajuvaripeta\.$/ }).first()), "the greeting isn't whole on the first screen");
    check(await onFirstScreen(page, next(page).locator("p").first()), "the next step's title isn't on the first screen");
    const below = await screensBelow(page, primary(page));
    check(below <= 0.5, `the next step's action is ${below} screens below the first`);
    await ctx.close();
  });

  await scenario("the morning check-in still comes first, and Home then offers the skipped sleep in Daily Capture", async () => {
    const z = zoneFor(8, 11);
    const ctx = await newContext(browser, { timezoneId: z.zone });
    const page = await ctx.newPage();
    const who = await account("established", {
      now: z.now,
      sleepPrompt: true,
      // Last night recorded nowhere: neither in My Health nor on today's journal day.
      mutate: (d, day) => {
        d.lifeLog = d.lifeLog.filter((e) => e.date !== day(0));
        for (const e of d.journal) if (e.date === day(0)) delete e.sleepTime, delete e.wakeTime;
      },
    });
    await signIn(page, who, { skipPrompt: false });
    const prompt = page.getByTestId("sleep-prompt");
    await prompt.waitFor({ timeout: 30_000 });
    await prompt.getByRole("button", { name: "Skip for today" }).click();
    await prompt.waitFor({ state: "detached" });
    await openHome(page);
    await row(page, "health").getByText("Last night's sleep isn't recorded yet.").waitFor();
    await row(page, "health").getByRole("button", { name: "Record sleep" }).click();
    await capture(page).waitFor();
    await capture(page).getByRole("tab", { name: /^Life/, selected: true }).waitFor();
    await page.keyboard.press("Escape");
    await ctx.close();
  });
}

async function themes(browser) {
  await scenario("every theme draws the landscape from its own tokens; Crimson's cards stay clear white with nothing grey", async () => {
    const skies = new Set();
    for (const mode of ["lavender", "light", "dark", "crimson-liquid-glass"]) {
      const { ctx, page } = await homeFor(browser, "established", { hours: [13, 17], themeMode: mode });
      const sky = await page.locator("svg[data-phase] stop").first().evaluate((s) => getComputedStyle(s).stopColor);
      skies.add(sky);
      check(await fits(page), `${mode}: Home scrolls sideways`);
      if (mode === "crimson-liquid-glass") {
        check((await page.locator("main .bg-card").first().evaluate((c) => getComputedStyle(c).backgroundColor)) === "rgba(255, 255, 255, 0.84)", "Crimson's first card isn't clear white");
        const greys = await page.evaluate(() => {
          const neutral = (c) => {
            const m = /rgba?\((\d+), (\d+), (\d+)(?:, ([\d.]+))?\)/.exec(c);
            if (!m) return false;
            const [r, g, b, a = 1] = m.slice(1).map(Number);
            return a > 0.3 && Math.max(r, g, b) - Math.min(r, g, b) <= 2 && r >= 225 && r < 255;
          };
          return [...document.querySelectorAll("main *")].filter((el) => {
            const cs = getComputedStyle(el);
            return neutral(cs.backgroundColor) || (neutral(cs.borderTopColor) && parseFloat(cs.borderTopWidth) > 0);
          }).length;
        });
        check(greys === 0, `${greys} grey surfaces on Home under Crimson`);
      }
      await ctx.close();
    }
    check(skies.size === 4, `the sky is the same in two themes: ${[...skies].join(" | ")}`);
  });

  await scenario("reduced transparency makes Home's surfaces solid; reduced motion stills the landscape", async () => {
    const z = zoneFor(13, 17);
    const ctx = await newContext(browser, { timezoneId: z.zone, reducedMotion: "reduce" });
    const page = await ctx.newPage();
    const who = await account("established", { now: z.now, themeMode: "crimson-liquid-glass", reduceTransparency: true });
    await signIn(page, who);
    await openHome(page);
    check((await page.locator("main .bg-card").first().evaluate((c) => getComputedStyle(c).backgroundColor)) === "rgb(255, 255, 255)", "cards aren't solid");
    const moving = await page.evaluate(() => [...document.querySelectorAll("[data-genesis] *")].filter((el) => getComputedStyle(el).animationName !== "none" && parseFloat(getComputedStyle(el).animationDuration) > 0.05).length);
    check(moving === 0, `${moving} elements animate under reduced motion`);
    await ctx.close();
  });
}

async function phones(browser) {
  await scenario("phones from 320 to 430 px: nothing sideways, and the greeting and the next step on the first screen, above the dock", async () => {
    const z = zoneFor(13, 17);
    const who = await account("established", { now: z.now });
    const ctx = await newContext(browser, { timezoneId: z.zone, viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    const page = await ctx.newPage();
    await signIn(page, who);
    for (const [width, height] of [
      [320, 568],
      [360, 740],
      [375, 667],
      [390, 844],
      [430, 932],
      [768, 1024],
    ]) {
      await page.setViewportSize({ width, height });
      await openHome(page);
      await sleep(400);
      check(await fits(page), `${width}px scrolls sideways`);
      check(await onFirstScreen(page, page.locator("main p").filter({ hasText: /, Meera\.$/ }).first()), `${width}×${height}: the greeting isn't on the first screen`);
      // A 568 px tall phone shows the step's title first; every other size shows its action too.
      if (height > 600) check(await onFirstScreen(page, primary(page)), `${width}×${height}: the next step isn't on the first screen`);
      else check(await onFirstScreen(page, next(page).locator("p").first()), `${width}×${height}: the next step's title isn't on the first screen`);
      // WCAG 2.5.8: a target is 24 × 24 px, or small and spaced so a 24 px circle on it touches no other target.
      const touch = await page.evaluate(() => {
        const targets = [...document.querySelectorAll("[data-genesis] a, [data-genesis] button")]
          .filter((el) => el.getClientRects().length && !el.closest(".sr-only, [hidden]") && getComputedStyle(el).visibility !== "hidden")
          .map((el) => ({ el, r: el.getBoundingClientRect() }));
        const near = (a, b) => {
          const cx = a.r.left + a.r.width / 2;
          const cy = a.r.top + a.r.height / 2;
          const dx = Math.max(b.r.left - cx, 0, cx - b.r.right);
          const dy = Math.max(b.r.top - cy, 0, cy - b.r.bottom);
          return Math.hypot(dx, dy) < 12;
        };
        return targets
          .filter((t) => (t.r.height < 24 || t.r.width < 24) && targets.some((o) => o !== t && !o.el.contains(t.el) && !t.el.contains(o.el) && near(t, o)))
          .map((t) => (t.el.getAttribute("aria-label") || t.el.textContent).trim().slice(0, 30));
      });
      check(touch.length === 0, `${width}px: small touch targets: ${touch.join(", ")}`);
    }
    await ctx.close();
  });

  await scenario("tablet and desktop widths, the sidebar docked and collapsed: the zones fit the width Home has", async () => {
    const { ctx, page } = await homeFor(browser, "established", { hours: [13, 17] });
    for (const [width, collapsed] of [
      [1024, false],
      [1280, false],
      [1280, true],
      [1440, true],
      [1920, false],
    ]) {
      await page.evaluate((c) => (c ? localStorage.setItem("upsc-chronicle-sidebar", "1") : localStorage.removeItem("upsc-chronicle-sidebar")), collapsed);
      await page.setViewportSize({ width, height: 900 });
      await page.reload();
      await openHome(page);
      check(await fits(page), `${width}px${collapsed ? " collapsed" : ""} scrolls sideways`);
      check(await onFirstScreen(page, primary(page)), `${width}px: the next step isn't on the first screen`);
    }
    await ctx.close();
  });
}

async function accounts(browser) {
  await scenario("account isolation: what one account put off stays with it, sign-out removes it, the next account sees only its own Home", async () => {
    const { ctx, page, who } = await homeFor(browser, "partial", { hours: [13, 17] });
    const id = await nextId(page);
    await page.getByRole("button", { name: "Not now" }).click();
    await waitFor("Home's note", async () => Boolean((await memory(page, who.id))?.putOff?.[id]));
    await page.getByRole("button", { name: /^Account:/ }).click();
    await page.getByRole("dialog", { name: "Account" }).getByRole("button", { name: "Sign out" }).click();
    await page.waitForURL((u) => !u.pathname.startsWith("/dashboard"), { timeout: 20_000 });
    check((await memory(page, who.id)) === null, "sign-out left Home's note behind");
    const other = await account("partial", { name: "Ravi Kumar", now: zoneFor(13, 17).now });
    await signIn(page, other);
    await openHome(page);
    check(/, Ravi\.$/.test(await greetingText(page)), "the second account isn't greeted");
    check((await page.getByText("Meera").count()) === 0, "the first account's name shows for the second");
    check((await nextId(page)) === id, "the first account's Not now reached the second");
    await ctx.close();
  });

  await scenario("offline: Home opens again from the service worker, with More insights", async () => {
    const ctx = await newContext(browser, { serviceWorkers: "allow" });
    const page = await ctx.newPage();
    const who = await account("established");
    await signIn(page, who);
    await openHome(page);
    await sleep(6000);
    await page.reload();
    await openHome(page);
    await sleep(3500);
    await ctx.setOffline(true);
    await page.reload();
    await openHome(page);
    check((await primary(page).count()) === 1, "no next step offline");
    await page.getByRole("button", { name: "More insights" }).click();
    await page.locator("[data-genesis-insights]").waitFor({ timeout: 10_000 });
    await ctx.setOffline(false);
    await ctx.close();
  });
}

async function demo(browser) {
  const ctx = await newContext(browser);
  const page = await ctx.newPage();
  await page.clock.install({ time: at(14, 10) });
  await enterDemo(page);

  await scenario("the demo: Meera's Home, and Not now kept in memory only", async () => {
    check(/, Meera\.$/.test(await greetingText(page)), "the demo isn't Meera's");
    await page.getByRole("region", { name: "Demo" }).waitFor();
    const before = await nextId(page);
    await page.getByRole("button", { name: "Not now" }).click();
    await waitFor("the next step to change", async () => (await nextId(page)) !== before);
    const keys = await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("upsc-chronicle-home") || k.startsWith("upsc-chronicle-store")));
    check(keys.length === 0, `the demo wrote to storage: ${keys.join(", ")}`);
  });

  await scenario("the Home lesson plays on an isolated replica, ends on its completion, and changes nothing", async () => {
    const before = await page.evaluate(() => document.querySelector("[data-genesis]")?.outerHTML.length);
    await page.locator("main").getByRole("button", { name: /^Show me how this page works/ }).click();
    const walk = page.locator(".lumen-root").first();
    await walk.waitFor();
    await walk.getByTestId("lumen-show").click();
    await walk.getByRole("button", { name: "Pause" }).click();
    const titles = [];
    for (let step = 0; step < 14; step++) {
      await sleep(400);
      titles.push(await walk.locator("aside h2").first().innerText().catch(() => ""));
      const nextBtn = walk.getByTestId("lumen-continue");
      if (!(await nextBtn.isVisible().catch(() => false))) break;
      await nextBtn.click();
    }
    check(titles.some((t) => /Where you stand today/.test(t)) && titles.some((t) => /You know your way around Home/.test(t)), `the lesson's steps: ${titles.join(" | ")}`);
    await page.keyboard.press("Escape");
    await walk.waitFor({ state: "detached" });
    const after = await page.evaluate(() => document.querySelector("[data-genesis]")?.outerHTML.length);
    check(Math.abs(after - before) < 400, "Home changed under the lesson");
    check((await primary(page).count()) === 1, "Home lost its step after the lesson");
  });
  await ctx.close();
}

/* ── run ───────────────────────────────────────────────────────── */

async function main() {
  console.log("Starting the mock Supabase…");
  await start("node", ["scripts/mock-supabase.mjs"], "Mock Supabase on");
  if (!process.argv.includes("--no-build")) {
    console.log("Building the app against it (a minute or two)…");
    execFileSync("npx", ["next", "build"], { cwd: root, env, stdio: "ignore" });
  }
  await start(process.execPath, ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", "3100"], "Ready");
  await enableFocusControl();
  const browser = await chromium.launch();
  try {
    if (ONLY.has("beginning")) await beginning(browser);
    if (ONLY.has("established")) await established(browser);
    if (ONLY.has("time")) await time(browser);
    if (ONLY.has("states")) await states(browser);
    if (ONLY.has("themes")) await themes(browser);
    if (ONLY.has("phones")) await phones(browser);
    if (ONLY.has("accounts")) await accounts(browser);
    if (ONLY.has("demo")) await demo(browser);
    const real = errors.filter((e) => !/ResizeObserver loop/.test(e));
    check(real.length === 0, `page errors:\n  ${real.join("\n  ")}`);
    console.log(`\n${passed} GENESIS scenarios passed.`);
  } catch (e) {
    console.log("✗");
    const pages = browser.contexts().flatMap((c) => c.pages());
    await pages.at(-1)?.screenshot({ path: join(root, ".echo-cache/genesis-e2e-failure.png") }).catch(() => {});
    throw e;
  } finally {
    await browser.close();
    stopAll();
  }
}

main().catch((e) => {
  console.error(e);
  stopAll();
  process.exit(1);
});
