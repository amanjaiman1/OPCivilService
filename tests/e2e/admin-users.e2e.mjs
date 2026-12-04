#!/usr/bin/env node
/**
 * Admin → Users, activity first (Project PULSE), end to end against the local
 * mock Supabase (the real schema and migrations in PGlite): a population of
 * accounts with visits of every kind, then
 *
 *   - the API: the default order across pages against the tables themselves,
 *     every other order, combined filters with exact totals, old links, bad
 *     parameters and who may ask at all;
 *   - the page: the overview and the rows as the API gave them, the cards as
 *     shortcuts, the filter panel, chips, Reset, the order menu, the account
 *     dialog and its suspend and restore, deep links, the keyboard;
 *   - live: an account arriving moves to the top on its own, rows hold still
 *     while the pointer is on the list and follow once it leaves, and an
 *     "online" whose reports stopped runs out on time, counts included;
 *   - the fallback before the migration has run, said plainly;
 *   - every width from 320 to 1920 and every theme, with screenshots.
 *
 *     npx playwright install chromium        # once
 *     npm run test:e2e:admin-users           # builds against the mock, then runs
 *     npm run test:e2e:admin-users -- --no-build
 *     npm run test:e2e:admin-users -- --no-build --evidence   # screenshots into docs/pulse/evidence
 *
 * Everything is local and thrown away at the end. The build points at the
 * mock, so run `npm run build` again before using the app for real.
 */

import { spawn, execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdirSync, readFileSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const APP = "http://localhost:3130";
const MOCK = "http://localhost:54321";
const PASSWORD = randomUUID();
const EVIDENCE = process.argv.includes("--evidence");
const SHOTS = EVIDENCE ? join(root, "docs", "pulse", "evidence") : join(root, "..", "admin-users-e2e-shots");
const MIGRATION = "supabase/migrations/20261229120000_admin_users_activity.sql";

const mockEnv = Object.fromEntries(
  execFileSync("node", ["scripts/mock-supabase.mjs", "--print-env"], { cwd: root, encoding: "utf8" })
    .trim()
    .split("\n")
    .map((line) => line.split(/=(.*)/s).slice(0, 2)),
);
const env = { ...process.env, ...mockEnv, NEXT_TELEMETRY_DISABLED: "1", MOCK_APP_URL: APP };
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
async function waitFor(what, test, timeout = 20_000) {
  const until = Date.now() + timeout;
  for (;;) {
    const value = await test();
    if (value) return value;
    if (Date.now() > until) throw new Error(`timed out waiting for ${what}`);
    await new Promise((r) => setTimeout(r, 300));
  }
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* ── the mock and the app ──────────────────────────────────────── */

async function sql(query) {
  const res = await fetch(`${MOCK}/__mock/sql`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ sql: query }) });
  const body = await res.json();
  if (!res.ok) throw new Error(`SQL failed: ${JSON.stringify(body)}\n${query.slice(0, 400)}`);
  return body;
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

async function api(token, path) {
  const headers = { origin: APP };
  if (token) headers.authorization = `Bearer ${token}`;
  const res = await fetch(`${APP}${path}`, { headers });
  const text = await res.text();
  let body = null;
  try {
    body = JSON.parse(text);
  } catch {
    /* not JSON */
  }
  return { status: res.status, body };
}
const users = async (token, query = "") => {
  const r = await api(token, `/api/admin/users${query ? `?${query}` : ""}`);
  check(r.status === 200, `/api/admin/users?${query} answered ${r.status}: ${JSON.stringify(r.body)}`);
  return r.body.data;
};

async function rpcAs(token, fn, args = {}) {
  const res = await fetch(`${MOCK}/rest/v1/rpc/${fn}`, {
    method: "POST",
    headers: { "content-type": "application/json", apikey: ANON, authorization: `Bearer ${token ?? ANON}` },
    body: JSON.stringify(args),
  });
  return { status: res.status };
}

/** The account reports what the app reports: on screen ("here") or gone ("left"). */
let seq = 0;
async function report(person, state) {
  const r = await rpcAs(person.token, "platform_mark_presence", { p_state: state, p_tab: `pulse-${person.id.slice(0, 8)}`, p_seq: ++seq });
  check(r.status === 204 || r.status === 200, `${person.email} couldn't report ${state}: ${r.status}`);
}

function bootstrapSql(userId) {
  const guide = readFileSync(join(root, "docs", "ADMIN_SETUP.md"), "utf8");
  const block = /<!-- bootstrap-sql:start -->\s*```sql\n([\s\S]*?)```\s*<!-- bootstrap-sql:end -->/.exec(guide)?.[1];
  const placeholder = "00000000-0000-0000-0000-000000000000";
  check(block?.includes(placeholder), "the setup guide has the bootstrap SQL");
  return block.replace(placeholder, userId);
}

async function signInUi(page, email, next) {
  await page.goto(`${APP}/login${next ? `?next=${encodeURIComponent(next)}` : ""}`);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
}

const listening = async (topic) => (await (await fetch(`${MOCK}/__mock/realtime`)).json()).listening.some((l) => l.topic === topic && l.sockets > 0);

/* ── the population ────────────────────────────────────────────── */

const STUDENTS = 30;
const SUSPENDED = [5, 12, 25];
const UNCONFIRMED = [7, 22, 27];
const ONLINE = [0, 1, 2];

/**
 * Thirty students: three on the site, seven gone within the last hours, five
 * gone days ago, two last seen at the very same moment, four quiet for over a
 * month, nine never seen; three suspended, three with the email unconfirmed;
 * and an Admin and a Moderator.
 */
async function seed(owner) {
  const students = [];
  for (let i = 0; i < STUDENTS; i++) students.push(await signUpApi(`Pulse ${i}`, `pulse-${String(i).padStart(2, "0")}@example.com`));
  const admin = await signUpApi("Pulse Admin", "pulse-admin@example.com");
  const mod = await signUpApi("Pulse Moderator", "pulse-moderator@example.com");
  await sql(`insert into public.platform_admin_memberships (user_id, role, granted_by) values ('${admin.id}', 'admin', '${owner.id}'), ('${mod.id}', 'moderator', '${owner.id}')`);
  await sql(
    students
      .map(
        (s, i) =>
          `update auth.users set created_at = now() - interval '${i * 3 + 1} days'` +
          (SUSPENDED.includes(i) ? ", banned_until = now() + interval '7 days'" : "") +
          (UNCONFIRMED.includes(i) ? ", email_confirmed_at = null" : "") +
          ` where id = '${s.id}';`,
      )
      .join("\n"),
  );
  const rows = [];
  students.forEach((s, i) => {
    let at = null;
    if (ONLINE.includes(i)) at = `now() - interval '${5 + i * 20} seconds'`;
    else if (i <= 9) at = `now() - interval '${(i - 2) * 37} minutes'`;
    else if (i <= 14) at = `now() - interval '${i - 8} days'`;
    else if (i <= 16) at = `date_trunc('second', now()) - interval '3 days'`;
    else if (i <= 20) at = `now() - interval '${30 + i} days'`;
    if (at) rows.push(`('${s.id}', ${at} - interval '25 minutes', ${at}, ${ONLINE.includes(i) ? "null" : at})`);
  });
  await sql(`insert into public.platform_last_active (user_id, opened_at, active_at, left_at) values ${rows.join(",\n")}`);
  return { students, admin, mod };
}

/** Every account as the tables have it, to work out the expected order independently of the function. */
async function tables() {
  return sql(`
    select u.id::text as id, u.email, (extract(epoch from u.created_at) * 1000000)::bigint::text as created,
           coalesce(u.banned_until > now(), false) as suspended, u.email_confirmed_at is not null as confirmed, m.role,
           l.user_id is not null as seen, (extract(epoch from l.active_at) * 1000000)::bigint::text as active,
           coalesce(l.left_at is null and l.active_at > now() - interval '150 seconds', false) as online
      from auth.users u
      left join public.platform_admin_memberships m on m.user_id = u.id
      left join public.platform_last_active l on l.user_id = u.id`);
}

const big = (s) => (s === null || s === undefined ? null : BigInt(s));
const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
/** The order the spec asks for, written out in plain JavaScript. */
function ordered(rows, sort = "active") {
  const tie = (a, b) => cmp(big(b.created), big(a.created)) || cmp(a.id, b.id);
  const by = {
    active: (a, b) => cmp(a.online ? 0 : a.seen ? 1 : 2, b.online ? 0 : b.seen ? 1 : 2) || (a.seen && b.seen ? cmp(big(b.active), big(a.active)) : 0) || tie(a, b),
    inactive: (a, b) =>
      cmp(!a.seen ? 2 : a.online ? 1 : 0, !b.seen ? 2 : b.online ? 1 : 0) || (a.seen && b.seen ? cmp(big(a.active), big(b.active)) : 0) || tie(a, b),
    newest: (a, b) => cmp(big(b.created), big(a.created)) || tie(a, b),
    oldest: (a, b) => cmp(big(a.created), big(b.created)) || tie(a, b),
    email: (a, b) => cmp(a.email.toLowerCase(), b.email.toLowerCase()) || tie(a, b),
    email_desc: (a, b) => cmp(b.email.toLowerCase(), a.email.toLowerCase()) || tie(a, b),
  }[sort];
  return [...rows].sort(by);
}

async function allPages(token, query, limit) {
  const seen = [];
  let total = null;
  for (let offset = 0; ; offset += limit) {
    const page = await users(token, `${query ? `${query}&` : ""}limit=${limit}&offset=${offset}`);
    check(total === null || page.total === total, `the total moved between pages: ${total} then ${page.total}`);
    total = page.total;
    seen.push(...page.items);
    if (offset + limit >= total) break;
  }
  return { items: seen, total };
}

/* ── the page ──────────────────────────────────────────────────── */

/** Row ids as drawn, top to bottom. */
const rowIds = (page) => page.locator("tbody tr[data-user]").evaluateAll((rows) => rows.map((r) => r.getAttribute("data-user")));
const rowPresence = (page) => page.locator("tbody tr[data-user]").evaluateAll((rows) => rows.map((r) => r.getAttribute("data-presence")));
const card = (page, id) => page.locator(`[data-testid="users-overview"] [data-card="${id}"]`);
const cardValue = async (page, id) => (await card(page, id).getAttribute("data-value")) ?? "";

/** Waits for the page's own next answer from /api/admin/users and returns it. */
const nextList = (page, action) =>
  Promise.all([
    page.waitForResponse((r) => new URL(r.url()).pathname === "/api/admin/users" && r.request().method() === "GET", { timeout: 20_000 }),
    action(),
  ]).then(async ([r]) => (await r.json()).data);

const fitsWidth = (page) =>
  page.evaluate(() => {
    const stage = document.querySelector("main");
    const wide = [...document.querySelectorAll("main *")].filter((el) => {
      const r = el.getBoundingClientRect();
      return r.width > 0 && (r.right > window.innerWidth + 1 || r.left < -1) && getComputedStyle(el).position !== "fixed";
    });
    return {
      ok: (stage ? stage.scrollWidth <= stage.clientWidth + 1 : true) && document.documentElement.scrollWidth <= window.innerWidth + 1 && wide.length === 0,
      wide: wide.slice(0, 3).map((el) => `${el.tagName}.${String(el.className).slice(0, 60)}`),
    };
  });

async function noErrorShown(page, where) {
  const alerts = await page.locator("main [role=alert]").allInnerTexts();
  check(!alerts.some((t) => t.trim()), `${where} shows an error: ${alerts.join(" | ")}`);
}

const shot = (page, name, fullPage = false) => page.screenshot({ path: join(SHOTS, `${name}.${EVIDENCE ? "jpg" : "png"}`), fullPage, ...(EVIDENCE ? { type: "jpeg", quality: 82 } : {}) });

/* ── scenarios ─────────────────────────────────────────────────── */

async function apiScenarios(people) {
  const { owner, students, admin, mod } = people;

  await scenario("1. The default order, across pages of seven, is exactly online, then most recently active, then no record", async () => {
    const want = ordered(await tables());
    const got = await allPages(owner.token, "", 7);
    check(got.total === want.length, `the total is ${got.total}, the tables have ${want.length}`);
    const ids = got.items.map((u) => u.id);
    check(new Set(ids).size === ids.length, "an account is on two pages");
    const diff = ids.findIndex((id, i) => id !== want[i].id);
    check(diff === -1, `position ${diff}: the API has ${got.items[diff]?.email}, expected ${want[diff]?.email}`);
    // The groups, as the rows say them.
    const states = got.items.map((u) => (u.presence?.online ? "online" : u.presence ? "offline" : "none"));
    const firstOffline = states.indexOf("offline");
    const firstNone = states.indexOf("none");
    check(states.slice(0, firstOffline).every((s) => s === "online") && firstOffline >= ONLINE.length, `online first: ${states.join(",")}`);
    check(states.slice(firstNone).every((s) => s === "none") && states.slice(firstOffline, firstNone).every((s) => s === "offline"), `then offline, then none: ${states.join(",")}`);
    // Two accounts last seen at the very same moment keep one order on every call.
    const a = students[15].id;
    const b = students[16].id;
    check(ids.indexOf(a) === ids.indexOf(b) - 1, "the tie isn't broken by the newer account");
    for (const limit of [5, 11]) {
      const again = (await allPages(owner.token, "", limit)).items.map((u) => u.id);
      check(again.join() === ids.join(), `pages of ${limit} disagree with pages of 7`);
    }
  });

  await scenario("2. Every other order, cut into pages, is the order written out by hand", async () => {
    const rows = await tables();
    for (const sort of ["inactive", "newest", "oldest", "email", "email_desc"]) {
      const want = ordered(rows, sort).map((r) => r.id);
      const got = await allPages(owner.token, `sort=${sort}`, 9);
      const diff = got.items.findIndex((u, i) => u.id !== want[i]);
      check(diff === -1 && got.items.length === want.length, `${sort}, position ${diff}: ${got.items[diff]?.email}`);
    }
  });

  await scenario("3. Filters combine, before pagination, with exact totals", async () => {
    const rows = await tables();
    const day = 86_400_000_000n;
    const now = BigInt(Date.now()) * 1000n;
    const cases = [
      ["activity=online", (r) => r.online],
      ["activity=24h", (r) => r.seen && big(r.active) > now - day],
      ["activity=inactive_30d", (r) => r.seen && big(r.active) <= now - 30n * day],
      ["activity=none", (r) => !r.seen],
      ["status=suspended", (r) => r.suspended],
      ["status=unconfirmed", (r) => !r.confirmed],
      ["role=staff", (r) => r.role !== null],
      ["role=moderator", (r) => r.role === "moderator"],
      ["activity=7d&role=student&status=enabled", (r) => r.seen && big(r.active) > now - 7n * day && r.role === null && !r.suspended],
      ["activity=30d&status=confirmed&q=pulse-", (r) => r.seen && big(r.active) > now - 30n * day && r.confirmed && r.email.includes("pulse-")],
      ["joined=30d&role=student&activity=none", (r) => big(r.created) > now - 30n * day && r.role === null && !r.seen],
    ];
    for (const [query, keep] of cases) {
      const want = ordered(rows.filter(keep)).map((r) => r.id);
      const got = await allPages(owner.token, query, 4);
      check(got.total === want.length, `${query}: total ${got.total}, expected ${want.length}`);
      check(got.items.map((u) => u.id).join() === want.join(), `${query}: the rows differ`);
    }
    // A custom range, and the old single filter as the Overview links to it.
    const from = new Date(Date.now() - 20 * 86_400_000).toISOString();
    const to = new Date(Date.now() - 5 * 86_400_000).toISOString();
    const ranged = await users(owner.token, `joined=range&joinedAfter=${encodeURIComponent(from)}&joinedBefore=${encodeURIComponent(to)}&limit=100`);
    const inRange = rows.filter((r) => big(r.created) >= BigInt(Date.parse(from)) * 1000n && big(r.created) < BigInt(Date.parse(to)) * 1000n);
    check(ranged.total === inRange.length && inRange.length > 0, `the custom range has ${ranged.total}, expected ${inRange.length}`);
    const recent = await users(owner.token, "filter=recent&limit=100");
    check(recent.total === (await users(owner.token, "joined=30d&limit=100")).total, "filter=recent isn't joined in 30 days");
    // The overview counts everyone, whatever the filters.
    const summary = recent.directory.summary;
    check(JSON.stringify(summary) === JSON.stringify((await users(owner.token, "activity=none&role=staff")).directory.summary), "the overview moved with the filters");
    check(summary.total === rows.length && summary.online === rows.filter((r) => r.online).length && summary.noActivity === rows.filter((r) => !r.seen).length, `the overview: ${JSON.stringify(summary)}`);
  });

  await scenario("4. Only users.read gets an answer, and every parameter is checked", async () => {
    check((await api(null, "/api/admin/users")).status === 401, "no session");
    check((await api(students[3].token, "/api/admin/users")).status === 403, "a student");
    check((await api(students[3].token, "/api/admin/users?activity=online")).status === 403, "a student with a filter");
    check((await api(mod.token, "/api/admin/users")).status === 403, "a Moderator");
    const asAdmin = await api(admin.token, "/api/admin/users?activity=online");
    check(asAdmin.status === 200 && asAdmin.body.data.directory.state === "ok", "an Admin");
    for (const bad of ["sort=password", "activity=soon", "status=banned", "role=owner", "joined=forever", "joined=range", "filter=suspended&status=enabled", "joinedAfter=2026-01-01T00:00:00Z"]) {
      const r = await api(owner.token, `/api/admin/users?${bad}`);
      check(r.status === 400, `${bad} answered ${r.status}`);
    }
    // Straight to the database, as a browser could: refused.
    const direct = await rpcAs(students[3].token, "platform_admin_users_page", { p_actor: owner.id });
    check(direct.status >= 400, `a browser called platform_admin_users_page: ${direct.status}`);
    // What a row carries: account metadata and visit times, nothing else.
    const row = (await users(owner.token, "activity=online&limit=1")).items[0];
    check(Object.keys(row).sort().join() === "bannedUntil,createdAt,email,emailConfirmedAt,id,lastSignInAt,presence,role,suspended", `a row carries ${Object.keys(row)}`);
    check(Object.keys(row.presence).sort().join() === "checkedAt,leftAt,online,onlineUntil,openedAt,seenAt", `a visit carries ${Object.keys(row.presence)}`);
  });
}

async function browserScenarios(browser, people) {
  const { owner, students } = people;
  mkdirSync(SHOTS, { recursive: true });
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await signInUi(page, owner.email);
  await page.getByRole("heading", { name: "Overview", level: 1 }).waitFor();
  const nav = page.getByRole("navigation", { name: "Admin Center" });

  await scenario("5. Opening Users shows the API's order and the overview's figures, and says which accounts are online", async () => {
    const answer = await nextList(page, () => nav.getByRole("link", { name: "Users", exact: true }).click());
    await page.getByRole("heading", { name: "Users", level: 1 }).waitFor();
    await page.locator("tbody tr[data-user]").first().waitFor();
    check(new URL(page.url()).search === "", `opening Users came with ${page.url()}`);
    check((await rowIds(page)).join() === answer.items.map((u) => u.id).join(), "the rows aren't in the API's order");
    const s = answer.directory.summary;
    for (const [id, v] of [["total", s.total], ["online", s.online], ["24h", s.active24h], ["inactive", s.inactive30d]]) {
      check((await cardValue(page, id)) === String(v), `the ${id} card shows ${await cardValue(page, id)}, the API ${v}`);
    }
    const presence = await rowPresence(page);
    const online = answer.items.filter((u) => u.presence?.online).length;
    check(presence.slice(0, online).every((p) => p === "online") && !presence.slice(online).includes("online"), `presence: ${presence}`);
    const first = page.locator("tbody tr[data-user]").first();
    check((await first.innerText()).includes("Online now"), "the first row doesn't say Online now");
    const quiet = page.locator(`tbody tr[data-user="${students[25].id}"]`);
    check((await page.getByText("No recorded activity").count()) > 0, "no row says No recorded activity");
    check((await page.locator("tbody").innerText()).includes("Enabled"), "an enabled account doesn't say Enabled");
    check(!(await quiet.count()) || !(await quiet.innerText()).includes("Online now"), "a quiet account reads as online");
    await noErrorShown(page, "Users");
    await page.mouse.move(5, 5);
    await shot(page, "desktop-1440-default");
  });

  await scenario("6. A card is a shortcut to exactly its accounts; the filter panel combines groups; chips, the count and Reset", async () => {
    let answer = await nextList(page, () => card(page, "online").click());
    check(new URL(page.url()).searchParams.get("activity") === "online", `the card led to ${page.url()}`);
    check((await card(page, "online").getAttribute("aria-pressed")) === "true", "the card isn't marked as the one shown");
    check(answer.total === answer.directory.summary.online, "the shortcut doesn't show exactly the card's accounts");
    check((await rowPresence(page)).every((p) => p === "online"), "the online shortcut shows someone offline");
    await page.getByRole("list", { name: "Filters on" }).getByText("Online now").waitFor();

    // Two groups at once, from the panel.
    await page.getByRole("button", { name: "Reset filters" }).first().click();
    await page.waitForURL((u) => !u.search);
    await page.getByTestId("users-filters").click();
    const panel = page.getByRole("dialog", { name: "Filter accounts" });
    await panel.waitFor();
    await nextList(page, () => panel.getByText("Active in the last 7 days", { exact: true }).click());
    answer = await nextList(page, () => panel.getByText("Students (no role)", { exact: true }).click());
    check((await panel.getByRole("button", { name: /^Show \d+ accounts?$/ }).innerText()).includes(String(answer.total)), "the panel's button doesn't say how many");
    await page.waitForTimeout(300);
    await shot(page, "desktop-1440-filter-panel");
    await panel.getByRole("button", { name: /^Show / }).click();
    await panel.waitFor({ state: "detached" });
    const want = await users(owner.token, "activity=7d&role=student&limit=25");
    check(want.total === answer.total, "the panel's filters don't match the API's");
    check((await rowIds(page)).join() === answer.items.map((u) => u.id).join(), "the rows aren't the page's own answer");
    check(answer.items.every((u) => !u.role && u.presence), "a row outside the filters");
    check((await page.getByTestId("users-filters").getAttribute("aria-label")) === "Filters, 2 on", "the button doesn't count the filters");
    check((await page.getByTestId("users-result-count").innerText()).startsWith(`${want.total} account`), "the result count is wrong");
    const url = new URL(page.url());
    check(url.searchParams.get("activity") === "7d" && url.searchParams.get("role") === "student", `the address is ${page.url()}`);
    await shot(page, "desktop-1440-filtered");

    // A chip removes its own filter only.
    await nextList(page, () => page.getByRole("button", { name: "Remove filter: Role: Students (no role)" }).click());
    check(new URL(page.url()).searchParams.get("activity") === "7d" && !new URL(page.url()).searchParams.get("role"), "the chip removed the wrong filter");

    // Reset brings back the default view, last active first.
    answer = await nextList(page, () => page.getByRole("button", { name: "Reset filters" }).first().click());
    check(!new URL(page.url()).search, "Reset left something in the address");
    check(answer.directory.sort === "active", "Reset didn't bring back last active first");
    check((await page.getByTestId("users-sort").innerText()).includes("Last active first"), "the order menu doesn't say last active first");
  });

  await scenario("7. The order menu: by keyboard, the chosen order said on the button, the rows in that order", async () => {
    await page.getByTestId("users-sort").focus();
    await page.keyboard.press("ArrowDown");
    const menu = page.getByRole("menu", { name: "Sort accounts" });
    await menu.waitFor();
    check((await page.evaluate(() => document.activeElement?.getAttribute("aria-checked"))) === "true", "focus didn't start on the chosen order");
    await page.waitForTimeout(250);
    await shot(page, "desktop-1440-sort-menu");
    for (let i = 0; i < 4; i++) await page.keyboard.press("ArrowDown");
    const answer = await nextList(page, () => page.keyboard.press("Enter"));
    await menu.waitFor({ state: "detached" });
    check((await page.getByTestId("users-sort").getAttribute("aria-label")) === "Sort: Email A–Z", `the button says ${await page.getByTestId("users-sort").getAttribute("aria-label")}`);
    check((await page.evaluate(() => document.activeElement?.getAttribute("data-testid"))) === "users-sort", "focus didn't return to the button");
    const emails = answer.items.map((u) => u.email);
    check(emails.join() === [...emails].sort().join(), "the rows aren't by email");
    check((await rowIds(page)).join() === answer.items.map((u) => u.id).join(), "the page isn't in the API's email order");
    // Escape closes without choosing.
    await page.keyboard.press("Enter");
    await menu.waitFor();
    await page.keyboard.press("Escape");
    await menu.waitFor({ state: "detached" });
    await nextList(page, () => page.getByRole("button", { name: "Reset filters" }).first().click());
  });

  await scenario("8. The filter panel by keyboard: focus goes in, Escape closes it and comes back to the button", async () => {
    await page.getByTestId("users-filters").focus();
    await page.keyboard.press("Enter");
    const panel = page.getByRole("dialog", { name: "Filter accounts" });
    await panel.waitFor();
    check(await panel.evaluate((p) => p.contains(document.activeElement)), "focus didn't move into the panel");
    // The arrows move within a group and apply at once.
    await nextList(page, () => page.keyboard.press("ArrowRight"));
    check(new URL(page.url()).searchParams.get("activity") === "online", "the arrow key didn't choose the next activity");
    await page.keyboard.press("Escape");
    await panel.waitFor({ state: "detached" });
    check((await page.evaluate(() => document.activeElement?.getAttribute("data-testid"))) === "users-filters", "focus didn't return to Filters");
    await nextList(page, () => page.getByRole("button", { name: "Reset filters" }).first().click());
  });

  await scenario("9. Manage opens the account with its last activity; suspending and restoring still work, and the list follows", async () => {
    const target = students[8];
    const row = page.locator(`tbody tr[data-user="${target.id}"]`);
    await row.waitFor();
    await row.getByRole("button", { name: `Manage ${target.email}` }).click();
    const dialog = page.getByRole("dialog", { name: target.email });
    await dialog.waitFor();
    await dialog.getByText("Last active", { exact: true }).waitFor();
    check(/ago|Just now/.test(await dialog.innerText()), "the dialog doesn't say how long ago");
    check(new URL(page.url()).searchParams.get("id") === target.id, "the address doesn't name the open account");
    await shot(page, "desktop-1440-account-dialog");
    await dialog.getByRole("button", { name: "Suspend", exact: true }).click();
    const ask = page.getByRole("dialog", { name: "Suspend this account?" });
    await ask.getByLabel("Why").fill("PULSE end-to-end check");
    await ask.getByRole("button", { name: "Suspend account" }).click();
    await page.getByText("Account suspended").first().waitFor();
    await dialog.getByRole("button", { name: "Restore account" }).waitFor();
    await page.keyboard.press("Escape");
    await dialog.waitFor({ state: "detached" });
    await row.getByText("Suspended", { exact: true }).last().waitFor();
    await row.getByRole("button", { name: `Manage ${target.email}` }).click();
    await dialog.getByRole("button", { name: "Restore account" }).click();
    await page.getByRole("dialog", { name: "Restore this account?" }).getByRole("button", { name: "Restore account" }).click();
    await page.getByText("Account restored").first().waitFor();
    await page.keyboard.press("Escape");
    await dialog.waitFor({ state: "detached" });
    await row.getByText("Enabled", { exact: true }).last().waitFor();
    check(!new URL(page.url()).searchParams.get("id"), "the address still names the closed account");
  });

  await scenario("10. Old links and account links still open what they meant", async () => {
    await page.goto(`${APP}/admin/users?filter=suspended`);
    await page.getByRole("list", { name: "Filters on" }).getByText("Suspended").waitFor();
    await page.locator("tbody tr[data-user]").first().waitFor();
    const n = await page.locator("tbody tr[data-user]").count();
    check(n === SUSPENDED.length, `filter=suspended shows ${n} rows`);
    await page.goto(`${APP}/admin/users?id=${students[3].id}`);
    await page.getByRole("dialog", { name: students[3].email }).waitFor();
    await page.keyboard.press("Escape");
  });

  await ctx.close();
  check(!errors.length, `the page threw: ${errors.join(" | ")}`);
}

async function liveScenarios(browser, people) {
  const { owner, students } = people;
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  await signInUi(page, owner.email, "/admin/users");
  await page.getByRole("heading", { name: "Users", level: 1 }).waitFor();
  await page.locator("tbody tr[data-user]").first().waitFor();
  await waitFor("the Admin Center to listen", () => listening("realtime:platform-admin-updates"));
  let loads = 0;
  page.on("load", () => loads++);
  const onlineCard = () => cardValue(page, "online");

  await scenario("11. Someone arriving moves to the top by themselves, and the count follows, with no reload", async () => {
    await page.mouse.move(700, 40);
    const before = Number(await onlineCard());
    const arriving = students[21];
    await report(arriving, "here");
    const row = page.locator(`tbody tr[data-user="${arriving.id}"]`);
    await row.waitFor({ timeout: 15_000 });
    await waitFor("the arrival to read online", async () => (await row.getAttribute("data-presence")) === "online", 15_000);
    const ids = await rowIds(page);
    const online = (await rowPresence(page)).filter((p) => p === "online").length;
    check(ids.indexOf(arriving.id) < online, "the arrival isn't with the online accounts at the top");
    await waitFor("the online count to rise", async () => Number(await onlineCard()) === before + 1, 10_000);
    await shot(page, "desktop-1440-live-arrival");
    // And leaving: offline at once, out of the online group.
    await report(arriving, "left");
    await waitFor("the departure", async () => (await row.getAttribute("data-presence")) === "offline", 15_000);
    await waitFor("the online count to fall", async () => Number(await onlineCard()) === before, 10_000);
  });

  await scenario("12. While the pointer is on the list, rows hold still and say there's news; leaving it brings the new order", async () => {
    await page.locator("tbody tr[data-user]").nth(4).hover();
    const held = await rowIds(page);
    const arriving = students[23];
    await report(arriving, "here");
    await page.getByTestId("users-pending").waitFor({ timeout: 15_000 });
    check((await rowIds(page)).join() === held.join(), "the rows moved under the pointer");
    check(!held.includes(arriving.id) || held.indexOf(arriving.id) > 3, "the arrival was already at the top");
    await shot(page, "desktop-1440-live-held");
    await page.mouse.move(700, 40);
    await page.getByTestId("users-pending").waitFor({ state: "detached", timeout: 5_000 });
    const now = await rowIds(page);
    check(now.indexOf(arriving.id) !== -1 && now.indexOf(arriving.id) < 6, "the new order didn't arrive after the pointer left");
    await report(arriving, "left");
  });

  await scenario("13. An online account whose reports stopped runs out after 150 seconds, by the database's clock, counts included", async () => {
    const fading = students[24];
    const other = students[26];
    await page.mouse.move(700, 40);
    await report(fading, "here");
    const row = page.locator(`tbody tr[data-user="${fading.id}"]`);
    await waitFor("the arrival", async () => (await row.getAttribute("data-presence").catch(() => null)) === "online", 15_000);
    // Its last report, 135 s ago: fifteen seconds left. Nothing tells the page (no visit began or ended)...
    await sql(`update public.platform_last_active set active_at = now() - interval '135 seconds',
                 tabs = (select coalesce(jsonb_object_agg(key, value || jsonb_build_object('at', (value ->> 'at')::numeric - 135)), '{}'::jsonb) from jsonb_each(tabs))
               where user_id = '${fading.id}'`);
    // ...until the page next hears anything at all; from then on it knows when to look again.
    await report(other, "here");
    await waitFor("the other arrival", async () => (await page.locator(`tbody tr[data-user="${other.id}"]`).getAttribute("data-presence").catch(() => null)) === "online", 15_000);
    const before = Number(await onlineCard());
    const t0 = Date.now();
    await waitFor("the stale visit to run out", async () => (await row.getAttribute("data-presence")) === "offline", 30_000);
    const took = Date.now() - t0;
    check(took > 2_000, `it went out too early (${took} ms): the page didn't wait for the database's time`);
    await waitFor("the online count to drop", async () => Number(await onlineCard()) === before - 1, 10_000);
    await report(other, "left");
  });

  check(loads === 0, `the page reloaded ${loads} time(s)`);
  await ctx.close();
}

async function fallbackScenario(browser, people) {
  const { owner } = people;
  await scenario("14. Before the migration: the previous list, newest first, said plainly; activity figures unknown, never zero", async () => {
    await sql("drop function public.platform_admin_users_page(uuid, text, text, text, text, text, timestamptz, timestamptz, text, int, int)");
    try {
      const data = await users(owner.token);
      check(data.directory.state === "not_set_up" && data.directory.sort === "newest", `the fallback says ${JSON.stringify(data.directory)}`);
      check((await api(owner.token, "/api/admin/users?activity=online")).status === 503, "an activity filter was quietly dropped");
      const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const page = await ctx.newPage();
      await signInUi(page, owner.email, "/admin/users");
      await page.getByTestId("users-fallback").waitFor();
      await page.locator("tbody tr[data-user]").first().waitFor();
      check((await rowIds(page)).join() === data.items.map((u) => u.id).join(), "the fallback rows aren't the previous list's");
      check((await cardValue(page, "total")) === String(data.directory.summary.total), "the total isn't shown");
      check((await cardValue(page, "online")) === "" && (await card(page, "online").isDisabled()), "an unknown figure is shown as a number");
      check((await page.getByTestId("users-sort").innerText()).includes("Newest accounts"), "the order menu doesn't say newest first");
      await page.getByTestId("users-filters").click();
      const panel = page.getByRole("dialog", { name: "Filter accounts" });
      await panel.waitFor();
      check(await panel.getByRole("radio", { name: "Online now" }).isDisabled(), "an activity filter is offered in the fallback");
      await nextList(page, () => panel.getByText("Suspended", { exact: true }).click());
      await nextList(page, () => panel.getByText("Staff (any role)", { exact: true }).click());
      check(new URL(page.url()).searchParams.get("role") === "staff" && !new URL(page.url()).searchParams.get("status"), "two filters at once in the fallback");
      await page.keyboard.press("Escape");
      await panel.waitFor({ state: "detached" });
      await noErrorShown(page, "the fallback");
      await page.locator("main").evaluate((m) => (m.scrollTop = 0));
      await page.mouse.move(5, 5);
      await page.waitForTimeout(300);
      await shot(page, "desktop-1440-fallback");
      await ctx.close();
    } finally {
      await sql(readFileSync(join(root, MIGRATION), "utf8"));
    }
    check((await users(owner.token)).directory.state === "ok", "the migration didn't come back");
  });
}

const WIDTHS = [320, 375, 390, 430, 768, 1024, 1440, 1920];
const THEMES = [
  ["lavender", "lavender"],
  ["light", "white"],
  ["dark", "black"],
  ["crimson-liquid-glass", "crimson"],
];

async function layoutScenarios(browser, people) {
  const { owner } = people;
  await scenario(`15. Every width (${WIDTHS.join(", ")}) fits, with nothing spilling sideways; a phone gets the filters as a sheet`, async () => {
    for (const width of WIDTHS) {
      const phone = width < 640;
      const ctx = await browser.newContext({ viewport: { width, height: phone ? 844 : 900 }, ...(phone ? { isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : {}) });
      const page = await ctx.newPage();
      await signInUi(page, owner.email, "/admin/users");
      await page.getByRole("heading", { name: "Users", level: 1 }).waitFor();
      await page.locator("tbody tr[data-user]").first().waitFor();
      await page.waitForLoadState("networkidle");
      const fit = await fitsWidth(page);
      check(fit.ok, `Users spills sideways at ${width}px: ${fit.wide.join(" | ")}`);
      await noErrorShown(page, `Users at ${width}px`);
      if ([320, 390, 768, 1024, 1920].includes(width)) await shot(page, `width-${width}`);
      if (width === 390) {
        await page.locator("tbody tr[data-user]").first().evaluate((r) => r.scrollIntoView({ block: "start" }));
        await page.locator("main").evaluate((m) => m.scrollBy(0, -96));
        await page.waitForTimeout(200);
        await shot(page, "width-390-rows");
        await page.locator("main").evaluate((m) => (m.scrollTop = 0));
      }
      if (phone) {
        await page.getByTestId("users-filters").click();
        const sheet = page.getByRole("dialog", { name: "Filter accounts" });
        await sheet.waitFor();
        await page.waitForTimeout(350);
        const box = await sheet.boundingBox();
        check(box && box.x >= 0 && box.x + box.width <= width + 1 && box.y + box.height <= 844 + 1, `the sheet is off screen at ${width}: ${JSON.stringify(box)}`);
        if (width === 390 || width === 320) await shot(page, `width-${width}-filters-sheet`);
        await sheet.getByRole("button", { name: "Close filters" }).click();
        await sheet.waitFor({ state: "detached" });
        await page.getByTestId("users-sort").click();
        const menu = page.getByRole("menu", { name: "Sort accounts" });
        await menu.waitFor();
        const m = await menu.boundingBox();
        check(m && m.x >= 0 && m.x + m.width <= width + 1, `the order menu is off screen at ${width}: ${JSON.stringify(m)}`);
        if (width === 390) {
          await page.waitForTimeout(250);
          await shot(page, "width-390-sort-menu");
        }
        await page.keyboard.press("Escape");
      }
      await ctx.close();
    }
  });

  await scenario("16. Every theme draws Users in its own colours", async () => {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    await signInUi(page, owner.email, "/admin/users");
    await page.getByRole("heading", { name: "Users", level: 1 }).waitFor();
    for (const [mode, surface] of THEMES) {
      await page.evaluate(([id, m]) => localStorage.setItem(`upsc-chronicle-theme:${id}`, m), [owner.id, mode]);
      await page.goto(`${APP}/admin/users`);
      await page.locator("tbody tr[data-user]").first().waitFor();
      check((await page.evaluate(() => document.documentElement.getAttribute("data-surface"))) === surface, `the ${mode} theme applies`);
      await page.waitForLoadState("networkidle");
      await page.mouse.move(5, 5);
      await shot(page, `theme-${mode}`);
    }
    await page.evaluate((id) => localStorage.setItem(`upsc-chronicle-theme:${id}`, "lavender"), owner.id);
    await ctx.close();
  });
}

/* ── run ───────────────────────────────────────────────────────── */

async function main() {
  console.log("Starting the mock Supabase…");
  await start("node", ["scripts/mock-supabase.mjs"], "Mock Supabase on");
  if (!process.argv.includes("--no-build")) {
    console.log("Building the app against it (a minute or two)…");
    execFileSync("npx", ["next", "build"], { cwd: root, env, stdio: "ignore" });
  }
  rmSync(join(root, ".next", "cache", "fetch-cache"), { recursive: true, force: true });
  await start(process.execPath, ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", "3130"], "Ready");
  const browser = await chromium.launch();
  const openContext = browser.newContext.bind(browser);
  browser.newContext = async (...args) => {
    const ctx = await openContext(...args);
    await ctx.addInitScript(() => {
      try {
        localStorage.setItem("doordie:walkthrough:auto", "off");
      } catch {
        // Storage blocked.
      }
    });
    return ctx;
  };
  let keepAlive = null;
  try {
    const owner = await signUpApi("Pulse Owner", "pulse-owner@example.com");
    await sql(bootstrapSql(owner.id));
    const { students, admin, mod } = await seed(owner);
    const people = { owner, students, admin, mod };
    // The three online students keep reporting, as an open app does (once a minute; here twice).
    const online = ONLINE.map((i) => students[i]);
    for (const s of online) await report(s, "here");
    // No report lands while the API's order is checked against a snapshot of the tables.
    await apiScenarios(people);
    for (const s of online) await report(s, "here");
    keepAlive = setInterval(() => {
      for (const s of online) report(s, "here").catch(() => {});
    }, 30_000);
    await browserScenarios(browser, people);
    await liveScenarios(browser, people);
    await fallbackScenario(browser, people);
    await layoutScenarios(browser, people);
    console.log(`\nAll ${passed} scenarios passed. Screenshots: ${SHOTS}`);
  } catch (e) {
    console.log("✗");
    console.error(`\n${e.stack ?? e}`);
    process.exitCode = 1;
  } finally {
    if (keepAlive) clearInterval(keepAlive);
    await browser.close().catch(() => {});
    stopAll();
  }
}

main().catch((e) => {
  console.error(e);
  stopAll();
  process.exit(1);
});
