#!/usr/bin/env node
/**
 * The Admin Center end to end, against the local mock Supabase: the first
 * Super Admin from the setup guide, every role's permissions (in TypeScript
 * and in the database), reviews from writing one to the website, feedback
 * and its private notes, announcements, the changelog, suspension, settings
 * and the audit log. Then the Admin Center itself in a browser: no access for
 * a student, every page for a Super Admin, a Moderator's limits, a phone, and
 * all three themes.
 *
 *     npx playwright install chromium     # once
 *     npm run test:e2e:admin              # builds against the mock, then runs
 *     npm run test:e2e:admin -- --no-build
 *     npm run test:e2e:admin -- --no-build --trust-only   # the review form and the demo only
 *     npm run test:e2e:admin -- --no-build --help-only    # Help & feedback and crash reports only
 *     npm run test:e2e:admin -- --no-build --refresh-only # Refresh Data only
 *     npm run test:e2e:admin -- --no-build --data-guardian-only # Data Guardian only
 *
 * Everything here is local and thrown away at the end. The build points at
 * the mock, so run `npm run build` again before using the app for real.
 * Screenshots of each Admin Center page land in ../admin-e2e-shots.
 */

import { spawn, execFileSync } from "node:child_process";
import { createHash, generateKeyPairSync, randomUUID, sign } from "node:crypto";
import { mkdirSync, readFileSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { isDeepStrictEqual } from "node:util";
import { chromium } from "playwright";
import { PLATFORM_ROLES, permissionsFor } from "../../src/lib/platform/roles.ts";
import { ADMIN_RESOURCES } from "../../src/lib/platform/admin-refresh.ts";
import { PRODUCT_MODULES } from "../../src/content/product-status.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const APP = "http://localhost:3100";
const MOCK = "http://localhost:54321";
// Each run creates its own accounts in the local mock Supabase.
const PASSWORD = randomUUID();
const SHOTS = join(root, "..", "admin-e2e-shots");

// `next start` keeps the public pages it rebuilt from one run to the next,
// and the mock's database starts empty each time, so whatever a public page
// shows carries this run's id: a page left over from an earlier run can't
// make a check pass, or fail.
const RUN = Date.now().toString(36);
const REVIEW_MARK = `REVIEW-${RUN}`;
const SUGGESTION_MARK = `SUGGESTION-${RUN}`;
const ENTRY_TITLE = `Faster mocks on phones ${RUN}`;
const ENTRY_SLUG = `faster-mocks-on-phones-${RUN}`;
const SUPPORT = `help-${RUN}@doordie.example`;
const STORY_MARK = `STORY-${RUN}`;
const CRASH_MARK = `CRASH-${RUN}`;
const HELP_MARK = `HELP-${RUN}`;
const HELP_REPLY = `Thanks, the timer is fixed in today's update (${RUN}).`;
const EDIT_MARK = `EDITED-${RUN}`;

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
    await new Promise((r) => setTimeout(r, 400));
  }
}

/* ── talking to the mock and the app ───────────────────────────── */

/** SQL as the database owner, like the Supabase SQL Editor. */
async function sql(query) {
  const res = await fetch(`${MOCK}/__mock/sql`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ sql: query }) });
  const body = await res.json();
  return res.ok ? { ok: true, rows: body } : { ok: false, error: body };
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

async function signInApi(email, password = PASSWORD) {
  const res = await fetch(`${MOCK}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: { "content-type": "application/json", apikey: ANON },
    body: JSON.stringify({ email, password }),
  });
  return { status: res.status, body: await res.json() };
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
  return { status: res.status, body: json, headers: res.headers };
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

/** A public page as a visitor gets it, with React's text separators removed so sentences match. */
const pageText = async (path) => {
  const res = await fetch(`${APP}${path}`);
  return { status: res.status, text: (await res.text()).replace(/<!-- -->/g, "") };
};

const q = (s) => String(s).replace(/'/g, "''");

/**
 * Real use, as the database counts it: an account a month old with study
 * logged on `days` different days over the last three weeks. The journal
 * text is a marker that must never show up anywhere an administrator looks.
 */
async function giveUsage(user, days = 6) {
  check((await sql(`update auth.users set created_at = now() - interval '30 days' where id = '${user.id}'`)).ok, "couldn't backdate the account");
  // Whole entries, as the app saves them: the dashboard reads every field.
  const journal = Array.from({ length: days }, (_, i) => ({
    id: `e2e-${i}`,
    date: new Date(Date.now() - (20 - i * 3) * 86_400_000).toISOString().slice(0, 10),
    blocks: [{ subjectId: "polity", hours: 4, topics: ["Parliament"] }],
    totalHours: 4,
    mood: 4,
    energy: 3,
    motivation: 4,
    focus: 3,
    highlights: "PRIVATE-JOURNAL-TEXT",
  }));
  const r = await sql(
    `insert into public.chronicle_state (user_id, data) values ('${user.id}', '${q(JSON.stringify({ journal }))}'::jsonb)
     on conflict (user_id) do update set data = excluded.data`,
  );
  check(r.ok, `couldn't store usage: ${JSON.stringify(r.error)}`);
}

/** Use on each of the last `days` days, in an account `ageDays` old: enough for every badge. */
async function giveDailyUsage(user, days, ageDays) {
  check((await sql(`update auth.users set created_at = now() - interval '${ageDays} days' where id = '${user.id}'`)).ok, "couldn't backdate the account");
  const journal = Array.from({ length: days }, (_, i) => ({
    id: `e2e-day-${i}`,
    date: new Date(Date.now() - (days - i) * 86_400_000).toISOString().slice(0, 10),
    blocks: [{ subjectId: "economy", hours: 5, topics: ["Inflation"] }],
    totalHours: 5,
    mood: 4,
    energy: 4,
    motivation: 4,
    focus: 4,
    highlights: "PRIVATE-JOURNAL-TEXT",
  }));
  const r = await sql(
    `insert into public.chronicle_state (user_id, data) values ('${user.id}', '${q(JSON.stringify({ journal }))}'::jsonb)
     on conflict (user_id) do update set data = excluded.data`,
  );
  check(r.ok, `couldn't store usage: ${JSON.stringify(r.error)}`);
}

const invited = async (person) => (await rpcAs(person.token, "platform_my_announcements")).body?.reviewInvite;

/** The bootstrap statement exactly as docs/ADMIN_SETUP.md gives it to the owner. */
function bootstrapSql(userId) {
  const guide = readFileSync(join(root, "docs", "ADMIN_SETUP.md"), "utf8");
  const block = /<!-- bootstrap-sql:start -->\s*```sql\n([\s\S]*?)```\s*<!-- bootstrap-sql:end -->/.exec(guide)?.[1];
  const placeholder = "00000000-0000-0000-0000-000000000000";
  check(block?.includes(placeholder), "the setup guide has the bootstrap SQL, with a placeholder for the user id");
  return block.replace(placeholder, userId);
}

const auditRows = async (where = "true") =>
  (await sql(`select id, action, target_type, target_id, actor_id, actor_role, reason, metadata::text as metadata from public.platform_admin_audit_log where ${where} order by id`)).rows;

/* ── the API scenarios ─────────────────────────────────────────── */

async function apiScenarios(people) {
  const { owner, admin, mod, s1, s2, s3, s4, s6 } = people;

  await scenario("1. Nobody has the Admin Center until the owner runs the guide's SQL", async () => {
    check((await api(null, "GET", "/api/admin/me")).status === 401, "no session should be 401");
    check((await api(owner.token, "GET", "/api/admin/me")).status === 403, "an account without a role should be 403");
    const r = await sql(bootstrapSql(owner.id));
    check(r.ok, `the bootstrap SQL failed: ${JSON.stringify(r.error)}`);
    const me = await api(owner.token, "GET", "/api/admin/me");
    check(me.status === 200 && data(me).role === "super_admin", `the owner should be Super Admin: ${JSON.stringify(me.body)}`);
    check(data(me).userId === owner.id && data(me).email === owner.email, "the actor is the verified account");
    const granted = await auditRows(`target_id = '${owner.id}' and action = 'role.granted'`);
    check(granted.length === 1 && JSON.parse(granted[0].metadata).via === "sql", "the SQL Editor grant is audited as such");
    // Running it again changes nothing and logs nothing.
    check((await sql(bootstrapSql(owner.id))).ok, "the bootstrap SQL is safe to run twice");
    check((await auditRows(`target_id = '${owner.id}'`)).length === 1, "a repeat run adds no audit entry");
  });

  await scenario("2. TypeScript and the database agree on what every role may do, under every combination of switches", async () => {
    const sorted = (xs) => JSON.stringify([...(xs ?? [])].sort());
    for (const role of PLATFORM_ROLES) {
      for (const feedback of [false, true]) {
        for (const hide of [false, true]) {
          for (const audit of [false, true]) {
            const flags = JSON.stringify({ moderators_handle_feedback: feedback, moderators_hide_reviews: hide, admins_read_audit: audit });
            const r = await sql(`select public.platform_role_permissions('${role}', '${flags}'::jsonb) as p`);
            const fromDb = r.rows?.[0]?.p;
            const fromTs = permissionsFor(role, { moderatorsHandleFeedback: feedback, moderatorsHideReviews: hide, adminsReadAudit: audit });
            check(sorted(fromDb) === sorted(fromTs), `${role} ${flags}: database ${JSON.stringify(fromDb)}, app ${JSON.stringify(fromTs)}`);
          }
        }
      }
      // The older two-argument form still answers, with the other switches at their defaults.
      const legacy = (await sql(`select public.platform_permissions('${role}', false) as p`)).rows?.[0]?.p;
      check(sorted(legacy) === sorted(permissionsFor(role)), `${role}: the two-argument form ${JSON.stringify(legacy)}`);
    }
  });

  await scenario("3. Roles are granted by email, never to oneself, never as Super Admin, never through a profile", async () => {
    check((await api(owner.token, "POST", "/api/admin/access", { email: admin.email, role: "admin", reason: "Runs the Feedback Center" })).status === 200, "granting Admin");
    check((await api(owner.token, "POST", "/api/admin/access", { email: mod.email, role: "moderator" })).status === 200, "granting Moderator");
    check(data(await api(mod.token, "GET", "/api/admin/me")).role === "moderator", "the Moderator's role is live at once");
    check((await api(owner.token, "POST", "/api/admin/access", { email: s1.email, role: "super_admin" })).status === 400, "Super Admin can't be granted in the app");
    check((await api(owner.token, "POST", "/api/admin/access", { email: "nobody@example.com", role: "admin" })).status === 404, "an unknown email is a 404");
    check((await api(admin.token, "POST", "/api/admin/access", { email: s1.email, role: "moderator" })).status === 403, "an Admin can't grant roles");
    check((await api(mod.token, "PATCH", `/api/admin/access/${mod.id}`, { role: "admin" })).status === 403, "a Moderator can't promote themselves");
    check((await api(owner.token, "PATCH", `/api/admin/access/${owner.id}`, { role: "admin" })).status === 403, "nobody changes their own role");
    check((await api(owner.token, "DELETE", `/api/admin/access/${owner.id}`, { reason: "Testing" })).status === 403, "nobody removes their own role");

    // A forged claim in the profile, or in the request, changes nothing.
    const forged = await fetch(`${MOCK}/auth/v1/user`, {
      method: "PUT",
      headers: { "content-type": "application/json", apikey: ANON, authorization: `Bearer ${s1.token}` },
      body: JSON.stringify({ data: { role: "super_admin", is_admin: true, platform_role: "super_admin" } }),
    });
    check(forged.ok, "the profile update itself is allowed");
    check((await api(s1.token, "GET", "/api/admin/me")).status === 403, "a profile claiming a role gets nowhere");
    check((await api(s1.token, "GET", "/api/admin/users?role=super_admin")).status === 403, "nor does a query string");

    // The database's admin functions can't be called from a browser at all.
    for (const [fn, args] of [
      ["platform_admin_set_role", { p_actor: owner.id, p_user: s1.id, p_role: "admin" }],
      ["platform_admin_whoami", { p_user: owner.id }],
      ["platform_admin_list_users", { p_actor: owner.id }],
      ["platform_admin_audit", { p_actor: owner.id }],
    ]) {
      const r = await rpcAs(s1.token, fn, args);
      check(r.status === 403 || r.status === 401 || r.status === 404, `${fn} answered ${r.status} to a student`);
      check((await rpcAs(null, fn, args)).status >= 400, `${fn} answered a visitor`);
    }
    check((await rpcAs(s1.token, "platform_my_role")).body === null, "a student's own role is none");
    check((await rpcAs(owner.token, "platform_my_role")).body?.role === "super_admin", "the owner's own role reads back");

    // The last Super Admin stays, even in the SQL Editor.
    const del = await sql(`delete from public.platform_admin_memberships where user_id = '${owner.id}'`);
    check(!del.ok && /last_super_admin/.test(JSON.stringify(del.error)), `deleting the last Super Admin: ${JSON.stringify(del)}`);
    const demote = await sql(`update public.platform_admin_memberships set role = 'admin' where user_id = '${owner.id}'`);
    check(!demote.ok && /last_super_admin/.test(JSON.stringify(demote.error)), "demoting the last Super Admin");
    // Every change above is in the log, with who did it.
    const roleLog = await auditRows(`action like 'role.%'`);
    check(roleLog.some((e) => e.action === "role.granted" && e.target_id === admin.id && e.actor_id === owner.id && e.reason === "Runs the Feedback Center"), "the Admin grant is audited with its reason");
    check(roleLog.some((e) => e.action === "role.granted" && e.target_id === mod.id), "the Moderator grant is audited");
  });

  await scenario("4. Each role reaches its own pages' data and no one else's", async () => {
    const expect = async (token, path, status, who) => {
      const r = await api(token, "GET", path);
      check(r.status === status, `${who} GET ${path}: ${r.status}, expected ${status}`);
    };
    for (const p of ["/api/admin/overview", "/api/admin/users", "/api/admin/reviews", "/api/admin/feedback", "/api/admin/announcements", "/api/admin/changelog"]) {
      await expect(admin.token, p, 200, "Admin");
    }
    for (const p of ["/api/admin/settings", "/api/admin/access", "/api/admin/audit"]) await expect(admin.token, p, 403, "Admin");
    await expect(mod.token, "/api/admin/reviews", 200, "Moderator");
    for (const p of ["/api/admin/users", "/api/admin/feedback", "/api/admin/announcements", "/api/admin/changelog", "/api/admin/settings"]) {
      await expect(mod.token, p, 403, "Moderator");
    }
    // The setting widens the Moderator role to feedback, on the next request, in the database too.
    check((await api(owner.token, "PATCH", "/api/admin/settings", { moderators_handle_feedback: true })).status === 200, "turning the setting on");
    await expect(mod.token, "/api/admin/feedback", 200, "Moderator with the setting on");
    check(data(await api(mod.token, "GET", "/api/admin/me")).permissions.includes("feedback.manage"), "the Moderator's permissions say so");
    check((await api(owner.token, "PATCH", "/api/admin/settings", { moderators_handle_feedback: false })).status === 200, "turning it off");
    await expect(mod.token, "/api/admin/feedback", 403, "Moderator with the setting off");
    // The overview's figures for a Moderator leave out accounts entirely.
    const modView = data(await api(mod.token, "GET", "/api/admin/overview"));
    check(modView.reviews && !modView.accounts && !modView.recentAccounts, "a Moderator's overview has no account figures");
    const full = data(await api(owner.token, "GET", "/api/admin/overview"));
    check(full.accounts.total >= 5, `the overview counts accounts: ${JSON.stringify(full.accounts)}`);
    // Changes must come from the site's own pages.
    check((await api(owner.token, "PATCH", "/api/admin/settings", { reviews_open: true }, { origin: "https://evil.example" })).status === 403, "a cross-site change is refused");
  });

  await scenario("5. A review goes from real use, through a moderator, to the website, and comes down when its author says so", async () => {
    const fresh = data(await api(s1.token, "GET", "/api/reviews"));
    check(fresh.review === null && fresh.open === true && fresh.eligibility.eligible === false, `a new account isn't eligible: ${JSON.stringify(fresh)}`);
    const review = {
      rating: 2,
      headline: "Useful, but the mocks page is slow",
      body: `${REVIEW_MARK}: I log every day and the revision reminders work, but the mocks page is slow on my phone.`,
      useful: "The revision reminders",
      suggestions: `${SUGGESTION_MARK}: make mocks faster`,
      features: ["journal", "mocks"],
      stage: "prelims",
      displayName: "Student O.",
      feedbackConsent: true,
      publicConsent: true,
    };
    check((await api(s1.token, "POST", "/api/reviews", review)).status === 403, "a brand-new account can't review yet");
    check((await sql(`update auth.users set created_at = now() - interval '90 days' where id = '${s1.id}'`)).ok, "backdating");
    check((await api(s1.token, "POST", "/api/reviews", review)).status === 403, "an old account with no records still can't: age alone isn't use");
    await giveUsage(s1);
    const elig = data(await api(s1.token, "GET", "/api/reviews")).eligibility;
    check(elig.eligible && elig.usageDays === 6 && elig.daysSinceFirstUse === 20, `real use counts: ${JSON.stringify(elig)}`);
    check((await api(s1.token, "POST", "/api/reviews", { ...review, feedbackConsent: false })).status === 400, "the team must be allowed to read it");

    const sent = data(await api(s1.token, "POST", "/api/reviews", review));
    check(sent?.status === "pending" && sent.feedbackConsentAt && sent.publicConsentAt, `sent and waiting: ${JSON.stringify(sent)}`);
    check(!(await pageText("/reviews")).text.includes(REVIEW_MARK), "a pending review isn't public");

    const queue = data(await api(mod.token, "GET", "/api/admin/reviews?status=pending"));
    check(queue.items.some((r) => r.id === sent.id && r.rating === 2), "the low rating is in the queue like any other");
    check(!JSON.stringify(queue).includes("PRIVATE-JOURNAL-TEXT"), "nothing from the author's records reaches the moderator");

    // Whatever a moderator sends, the words and the rating stay the author's.
    check((await api(mod.token, "POST", `/api/admin/reviews/${sent.id}/moderate`, { action: "publish", body: "Edited", rating: 5 })).status === 200, "publishing");
    const live = data(await api(mod.token, "GET", `/api/admin/reviews/${sent.id}`));
    check(live.status === "published" && live.rating === 2 && live.body === review.body, "moderators can't edit a review");

    await waitFor("the review on /reviews", async () => (await pageText("/reviews")).text.includes(REVIEW_MARK));
    const page = (await pageText("/reviews")).text;
    check(!page.includes(SUGGESTION_MARK) && !page.includes(s1.email), "suggestions and the author's email stay private");
    await waitFor("the review on the home page", async () => (await pageText("/")).text.includes(REVIEW_MARK));
    await waitFor("the review on a feature page", async () => (await pageText("/upsc-progress-tracker")).text.includes(REVIEW_MARK));

    // Taking back public display takes it down at once, everywhere.
    const off = data(await api(s1.token, "PATCH", "/api/reviews", { publicConsent: false }));
    check(off.status === "approved" && off.publicConsent === false && off.publicConsentAt === null, `consent withdrawn: ${JSON.stringify(off)}`);
    await waitFor("the review off /reviews", async () => !(await pageText("/reviews")).text.includes(REVIEW_MARK));
    await waitFor("the review off the home page", async () => !(await pageText("/")).text.includes(REVIEW_MARK));

    // Allowing it again sends it back to a moderator, and so does editing what's public.
    check(data(await api(s1.token, "PATCH", "/api/reviews", { publicConsent: true })).status === "pending", "consent again means moderation again");
    check((await api(mod.token, "POST", `/api/admin/reviews/${sent.id}/moderate`, { action: "reject" })).status === 400, "a rejection needs a reason");
    check((await api(mod.token, "POST", `/api/admin/reviews/${sent.id}/moderate`, { action: "reject", reason: "It includes a phone number" })).status === 400, "a note alone isn't a reason: it needs one of the listed ones");
    check((await api(mod.token, "POST", `/api/admin/reviews/${sent.id}/moderate`, { action: "reject", code: "negative", reason: "Too harsh" })).status === 400, "being critical is never a reason");
    check((await api(mod.token, "POST", `/api/admin/reviews/${sent.id}/moderate`, { action: "reject", code: "personal_info", reason: "It includes a phone number" })).status === 200, "rejecting");
    const rejected = data(await api(s1.token, "GET", "/api/reviews")).review;
    check(rejected.moderationReason === "It includes a phone number" && rejected.moderationCode === "personal_info", "the author sees why");
    check(data(await api(s1.token, "POST", "/api/reviews", { ...review, body: `${review.body} Fixed.` })).status === "pending", "an edit goes back to a moderator");
    const onlyPrivate = data(await api(s1.token, "POST", "/api/reviews", { ...review, body: `${review.body} Fixed.`, suggestions: `${SUGGESTION_MARK}: changed` }));
    check(onlyPrivate.status === "pending", "still waiting");

    check(data(await api(s1.token, "DELETE", "/api/reviews?mode=withdraw")).status === "withdrawn", "withdrawing");
    check(!data(await api(mod.token, "GET", "/api/admin/reviews?status=pending")).items.some((r) => r.id === sent.id), "a withdrawn review leaves the queue");
    check((await api(s1.token, "DELETE", "/api/reviews?mode=delete")).status === 200, "deleting");
    check(data(await api(s1.token, "GET", "/api/reviews")).review === null, "deleted means gone");

    // With nothing published, the site says so in plain words, and invents nothing.
    await waitFor("the honest empty state on the home page", async () => (await pageText("/")).text.includes("No student reviews published yet"));
    await waitFor("and on /reviews", async () => (await pageText("/reviews")).text.includes("No student reviews published yet"));
    check(!/"aggregateRating"/.test((await pageText("/reviews")).text), "no rating markup without reviews");

    const log = await auditRows(`target_type = 'review'`);
    check(log.some((e) => e.action === "review.published" && e.actor_id === mod.id && e.actor_role === "moderator"), "publishing is audited with the moderator");
    check(log.some((e) => e.action === "review.rejected" && e.reason === "It includes a phone number" && JSON.parse(e.metadata).code === "personal_info"), "the rejection is audited with its reason");
    check(!JSON.stringify(log).includes(REVIEW_MARK) && !JSON.stringify(log).includes(SUGGESTION_MARK), "the audit log holds no review text");
  });

  await scenario("6. Feedback reaches the team with its screenshot; the author sees the answer, never the notes", async () => {
    const png = Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
      "base64",
    ).toString("base64");
    const sent = await api(s1.token, "POST", "/api/feedback", {
      category: "bug",
      message: "FEEDBACK-E2E: the Save button on Mocks does nothing on my phone.",
      shareEmail: false,
      includeDetails: true,
      context: { userAgent: "e2e", screen: "390×844", installed: false },
      screenshot: { type: "image/png", data: png },
    });
    check(sent.status === 200 && data(sent).screenshot === "stored" && data(sent).status === "new", `sent: ${JSON.stringify(sent.body)}`);
    check(!("userId" in data(sent)) && !("email" in data(sent)), "the answer to the author carries no account fields");
    const id = data(sent).id;
    const fake = await api(s1.token, "POST", "/api/feedback", {
      category: "bug",
      message: "This screenshot is really a script.",
      screenshot: { type: "image/png", data: Buffer.from("<script>alert(1)</script>").toString("base64") },
    });
    check(fake.status === 400, "a file that isn't the image it claims is refused");

    const list = data(await api(admin.token, "GET", "/api/admin/feedback"));
    const item = list.items.find((f) => f.id === id);
    check(item && !("email" in item) && !("shareEmail" in item), `the Feedback Center never shows an email address: ${JSON.stringify(item)}`);
    const detail = data(await api(admin.token, "GET", `/api/admin/feedback/${id}`));
    check(detail.screenshotUrl && detail.context.screen === "390×844", "the team sees the screenshot and the details shared");
    const shot = await fetch(new URL(detail.screenshotUrl, MOCK));
    check(shot.ok && (await shot.arrayBuffer()).byteLength > 20, "the screenshot link opens for the team");

    check((await api(admin.token, "PATCH", `/api/admin/feedback/${id}`, { status: "in_progress", priority: "high" })).status === 200, "triage");
    check((await api(admin.token, "POST", `/api/admin/feedback/${id}/notes`, { body: "PRIVATE-NOTE-E2E: reproduced on Android" })).status === 200, "a private note");
    check((await api(admin.token, "PUT", `/api/admin/feedback/${id}/response`, { response: "Fixed in the next update. Thank you!" })).status === 200, "a response");

    const mine = await api(s1.token, "GET", "/api/feedback");
    const seen = data(mine).items.find((f) => f.id === id);
    check(seen.status === "in_progress" && seen.response === "Fixed in the next update. Thank you!" && seen.responseSeen === false, "the author sees the status and answer");
    check(!JSON.stringify(mine.body).includes("PRIVATE-NOTE-E2E") && !JSON.stringify(mine.body).includes('"priority"'), "the author never sees notes or priority");
    check((await rpcAs(s1.token, "platform_my_announcements")).body.unseenResponses === 1, "the app knows there's an unread answer");
    check((await api(s1.token, "PATCH", "/api/feedback", {})).status === 200, "marking it read");
    check((await rpcAs(s1.token, "platform_my_announcements")).body.unseenResponses === 0, "read");
    check(data(await api(s2.token, "GET", "/api/feedback")).items.length === 0, "another student sees none of it");

    // Ten a day per account, counted by the database.
    let last;
    for (let i = 0; i < 10; i++) last = await api(s2.token, "POST", "/api/feedback", { category: "general", message: `Message number ${i} from the second student.` });
    check(last.status === 200, "ten messages are fine");
    check((await api(s2.token, "POST", "/api/feedback", { category: "general", message: "One message too many today." })).status === 429, "the eleventh waits for tomorrow");
    check((await api(s1.token, "POST", "/api/feedback", { category: "general", message: "Sent from another site." }, { origin: "https://evil.example" })).status === 403, "feedback from another site is refused");

    const log = await auditRows(`target_type = 'feedback'`);
    check(log.some((e) => e.action === "feedback.note_added") && log.some((e) => e.action === "feedback.responded"), "notes and answers are audited");
    check(!JSON.stringify(log).includes("PRIVATE-NOTE-E2E") && !JSON.stringify(log).includes("FEEDBACK-E2E"), "the audit log holds neither the note nor the message");
  });

  await scenario("7. Announcements wait for their start, and read state belongs to each account", async () => {
    const draft = data(await api(admin.token, "POST", "/api/admin/announcements", { title: "Draft only", body: "Not ready.", category: "general" }));
    check(draft.status === "draft" && draft.state === "draft", "a new announcement is a draft");
    const live = data(await api(admin.token, "POST", "/api/admin/announcements", {
      title: "ANNOUNCE-E2E: Habits now count Roadmap work",
      body: "Connect a habit to the **Roadmap** and it fills itself in.",
      category: "new_feature",
    }));
    const published = data(await api(admin.token, "POST", `/api/admin/announcements/${live.id}/action`, { action: "publish" }));
    check(published.state === "live", `publishing now is live: ${JSON.stringify(published)}`);
    const later = data(await api(admin.token, "POST", "/api/admin/announcements", { title: "Maintenance on Sunday", body: "Sync pauses for ten minutes.", category: "maintenance" }));
    const scheduled = data(await api(admin.token, "POST", `/api/admin/announcements/${later.id}/action`, { action: "publish", startsAt: new Date(Date.now() + 3_600_000).toISOString() }));
    check(scheduled.state === "scheduled", "a future start is scheduled");
    check((await api(admin.token, "DELETE", `/api/admin/announcements/${live.id}`, {})).status === 400, "a published announcement can't be deleted, only archived");
    check((await api(mod.token, "POST", "/api/admin/announcements", { title: "Moderator news", body: "No." })).status === 403, "Moderators can't announce");

    const forS1 = (await rpcAs(s1.token, "platform_my_announcements")).body;
    check(forS1.items.length === 1 && forS1.items[0].id === live.id, `students see only what has started: ${JSON.stringify(forS1.items.map((i) => i.title))}`);
    check((await rpcAs(null, "platform_my_announcements")).status >= 400, "visitors get nothing");
    const markDraft = await rpcAs(s1.token, "platform_mark_announcement", { p_id: draft.id, p_action: "read" });
    check(markDraft.status >= 400 && /not_found/.test(JSON.stringify(markDraft.body)), "a draft can't even be marked as read");
    check((await rpcAs(s1.token, "platform_mark_announcement", { p_id: live.id, p_action: "dismiss" })).status === 200, "dismissing");
    check((await rpcAs(s1.token, "platform_my_announcements")).body.items[0].dismissedAt, "dismissed for the first student");
    check((await rpcAs(s2.token, "platform_my_announcements")).body.items[0].readAt === null, "still unread for the second");

    // Time passes: the scheduled one starts.
    check((await sql(`update public.platform_announcements set starts_at = now() - interval '1 minute' where id = '${later.id}'`)).ok, "moving the clock");
    check((await rpcAs(s2.token, "platform_my_announcements")).body.items.length === 2, "the scheduled announcement appears once it starts");
    check((await rpcAs(s2.token, "platform_mark_announcements_read")).body.marked === 2, "opening the page reads both");

    const counts = data(await api(admin.token, "GET", "/api/admin/announcements")).items.find((a) => a.id === live.id);
    check(counts.reads >= 2 && counts.dismissals === 1, `the team sees how many read and dismissed: ${JSON.stringify(counts)}`);
    check(data(await api(admin.token, "POST", `/api/admin/announcements/${later.id}/action`, { action: "archive" })).state === "archived", "archiving");
    check((await rpcAs(s2.token, "platform_my_announcements")).body.items.length === 1, "an archived announcement comes down");
  });

  await scenario("8. Changelog drafts don't exist in public; a published entry does, in the sitemap too", async () => {
    const entry = data(await api(admin.token, "POST", "/api/admin/changelog", {
      title: ENTRY_TITLE,
      summary: "The Mocks page now opens twice as fast on a phone.",
      body: "## What changed\nWe load charts only when you scroll to them.",
      category: "performance",
      featureKey: "mocks",
    }));
    check(entry.status === "draft" && entry.slug === ENTRY_SLUG, `a draft with an address: ${JSON.stringify(entry)}`);
    check((await pageText(`/changelog/${entry.slug}`)).status === 404, "a draft's address is a 404");
    check(!(await pageText("/changelog")).text.includes(ENTRY_TITLE), "a draft isn't listed");
    check((await rpcAs(null, "platform_public_changelog_entry", { p_slug: entry.slug })).body === null, "nor returned to a visitor");

    // The feedback that asked for it is linked, so the entry can say so.
    const fb = data(await api(admin.token, "GET", "/api/admin/feedback?status=all")).items.find((f) => f.message.startsWith("FEEDBACK-E2E"));
    check((await api(admin.token, "PATCH", `/api/admin/feedback/${fb.id}`, { changelogEntryId: entry.id, status: "resolved" })).status === 200, "linking the feedback");

    check(data(await api(admin.token, "POST", `/api/admin/changelog/${entry.id}/action`, { action: "publish" })).state === "published", "publishing");
    await waitFor("the entry's page", async () => (await pageText(`/changelog/${entry.slug}`)).status === 200);
    const page = (await pageText(`/changelog/${entry.slug}`)).text;
    check(page.includes(ENTRY_TITLE) && page.includes("1 request from students led to this"), "the entry says it came from a request");
    check(!page.includes("FEEDBACK-E2E"), "without showing the request");
    await waitFor("the entry in the list", async () => (await pageText("/changelog")).text.includes(ENTRY_TITLE));
    await waitFor("the entry in the sitemap", async () => (await pageText("/sitemap.xml")).text.includes(`/changelog/${entry.slug}`));
    // With an entry published, the changelog index is a real page, so the sitemap lists it.
    // (This build is a local one, noindex everywhere, so only the sitemap is checked here;
    // seo:audit:local checks the index's robots tag on an indexable build.)
    check((await pageText("/sitemap.xml")).text.includes("/changelog</loc>"), "the index is in the sitemap once it has an entry");
    const mine = data(await api(s1.token, "GET", "/api/feedback")).items.find((f) => f.id === fb.id);
    check(mine.status === "resolved" && mine.changelog?.slug === entry.slug && mine.changelog.published, "the author sees it shipped");

    check(data(await api(admin.token, "POST", `/api/admin/changelog/${entry.id}/action`, { action: "unpublish" })).state === "draft", "unpublishing");
    await waitFor("the entry gone again", async () => (await pageText(`/changelog/${entry.slug}`)).status === 404);
    // Nothing published again: the empty index leaves the sitemap (lib/seo/sitemap.ts).
    await waitFor("the empty index out of the sitemap", async () => !(await pageText("/sitemap.xml")).text.includes("/changelog</loc>"));
  });

  await scenario("9. A suspension stops sign-in and is recorded; a role holder can't be suspended; restoring lifts it", async () => {
    check((await api(admin.token, "POST", `/api/admin/users/${s2.id}/suspend`, { reason: "spam" })).status === 400, "a suspension needs a real reason");
    check((await api(admin.token, "POST", `/api/admin/users/${mod.id}/suspend`, { reason: "Testing the rule" })).status === 403, "someone with a role can't be suspended");
    check((await api(admin.token, "POST", `/api/admin/users/${admin.id}/suspend`, { reason: "Testing the rule" })).status === 403, "nobody suspends themselves");
    check((await api(mod.token, "POST", `/api/admin/users/${s2.id}/suspend`, { reason: "Testing the rule" })).status === 403, "Moderators can't suspend");
    const done = await api(admin.token, "POST", `/api/admin/users/${s2.id}/suspend`, { reason: "Repeated spam in feedback", length: "7" });
    check(done.status === 200 && data(done).suspended === true, `suspended: ${JSON.stringify(done.body)}`);
    const signIn = await signInApi(s2.email);
    check(signIn.status === 400 && signIn.body.error_code === "user_banned", `a suspended account can't sign in: ${JSON.stringify(signIn.body)}`);
    const detail = data(await api(admin.token, "GET", `/api/admin/users/${s2.id}`));
    check(detail.suspended && detail.history.some((h) => h.action === "user.suspended" && h.reason === "Repeated spam in feedback"), "the history shows it, with the reason");
    check(!JSON.stringify(detail).includes("PRIVATE-JOURNAL-TEXT") && !("data" in detail), "an account's details never include its records");
    const search = data(await api(admin.token, "GET", `/api/admin/users?q=${encodeURIComponent("student.two")}`));
    check(search.total === 1 && search.items[0].id === s2.id && search.items[0].suspended, "search by email finds it");
    check(data(await api(admin.token, "GET", "/api/admin/users?filter=suspended")).items.some((u) => u.id === s2.id), "the Suspended filter finds it");
    check((await api(admin.token, "POST", `/api/admin/users/${s2.id}/restore`, {})).status === 200, "restoring");
    check((await signInApi(s2.email)).status === 200, "restored accounts sign in again");
    const userLog = await auditRows(`target_id = '${s2.id}'`);
    check(userLog.map((e) => e.action).join(",") === "user.suspended,user.restored", `suspension and restore audited in order: ${userLog.map((e) => e.action)}`);
  });

  await scenario("10. Settings are checked, recorded, and reach the public site", async () => {
    check((await api(owner.token, "PATCH", "/api/admin/settings", { review_min_days: -1 })).status === 400, "out of range is refused");
    check((await api(owner.token, "PATCH", "/api/admin/settings", { grant_admin: true })).status === 400, "unknown settings are refused");
    check((await api(admin.token, "PATCH", "/api/admin/settings", { reviews_open: false })).status === 403, "only a Super Admin changes settings");
    const saved = data(await api(owner.token, "PATCH", "/api/admin/settings", { support_email: SUPPORT, app_notice: { enabled: true, message: "NOTICE-E2E: maintenance on Sunday", tone: "warning" } }));
    check(saved.values.support_email === SUPPORT && saved.changed.support_email.by === owner.email, "saved, with who changed it");
    await waitFor("the support address on /contact", async () => (await pageText("/contact")).text.includes(SUPPORT));
    check((await rpcAs(s1.token, "platform_my_announcements")).body.notice?.message === "NOTICE-E2E: maintenance on Sunday", "the app gets the notice");
    const log = await auditRows(`action = 'setting.updated' and target_id = 'support_email'`);
    check(log.length === 1 && JSON.parse(log[0].metadata).to === SUPPORT, "the change is audited with its new value");
  });

  await scenario("11. The audit log is complete, append-only, and holds no one's private words", async () => {
    const page = data(await api(owner.token, "GET", "/api/admin/audit?limit=200"));
    const actions = new Set(page.items.map((e) => e.action));
    for (const a of ["role.granted", "review.published", "review.rejected", "feedback.updated", "feedback.note_added", "feedback.responded", "announcement.published", "announcement.scheduled", "announcement.archived", "changelog.created", "changelog.published", "changelog.unpublished", "setting.updated", "user.suspended", "user.restored"]) {
      check(actions.has(a), `the log has ${a}`);
    }
    check(page.items.every((e, i, all) => i === 0 || all[i - 1].id > e.id), "newest first");
    const older = data(await api(owner.token, "GET", `/api/admin/audit?limit=5&before=${page.items[4].id}`));
    check(older.items.length === 5 && older.items[0].id < page.items[4].id, "and pages backwards by id");
    const roles = data(await api(owner.token, "GET", "/api/admin/audit?action=role."));
    check(roles.items.length > 0 && roles.items.every((e) => e.action.startsWith("role.")), "filtered by area");

    for (const attempt of [
      "update public.platform_admin_audit_log set reason = 'rewritten'",
      "delete from public.platform_admin_audit_log",
      "truncate public.platform_admin_audit_log",
    ]) {
      const r = await sql(attempt);
      check(!r.ok, `the database refused: ${attempt}`);
    }
    const everything = JSON.stringify(await auditRows());
    for (const secret of ["PRIVATE-JOURNAL-TEXT", REVIEW_MARK, SUGGESTION_MARK, "FEEDBACK-E2E", "PRIVATE-NOTE-E2E", s1.email, s2.email, PASSWORD]) {
      check(!everything.includes(secret), `the audit log holds ${secret}`);
    }
  });

  await scenario("12. The last Super Admin can't delete their account from the app", async () => {
    const fresh = await signInApi(owner.email);
    const r = await api(fresh.body.access_token, "POST", "/api/account/delete", { confirm: "DELETE" });
    check(r.status === 409 && r.body.code === "last_super_admin", `deleting the last Super Admin: ${r.status} ${JSON.stringify(r.body)}`);
    check(data(await api(owner.token, "GET", "/api/admin/me")).role === "super_admin", "still there");
  });

  await scenario("13. Badges come from the author's records, a long review gets a page of its own, and an edit keeps the approved version up", async () => {
    await giveDailyUsage(s2, 16, 120);
    const story = {
      rating: 4,
      headline: `Finally one place for the whole preparation ${RUN}`,
      problemBefore: `${STORY_MARK} Hours went in a notebook, mocks in a spreadsheet and revision dates in my head. ${"I kept losing track of which topics had gone cold, and every Sunday went on adding things up. ".repeat(3)}`,
      useful: "The revision queue, and the dashboard pulling everything together without typing anything twice. ".repeat(2),
      changeNote: "I plan the week on Sunday, log each evening in a few minutes, and revise what is due before anything new. ".repeat(2),
      body: "Give it two weeks of honest logging before you judge it. The value shows once the records add up.",
      suggestions: `${SUGGESTION_MARK}-2: the mocks page could load faster`,
      features: ["journal", "mocks", "dashboard"],
      stage: "mains",
      aspirantType: "working",
      displayName: "Student Two",
      displayPreference: "initials",
      showTenure: true,
      feedbackConsent: true,
      publicConsent: true,
      consentVersion: "2026-11-19",
      source: "invitation",
    };
    const sent = data(await api(s2.token, "POST", "/api/reviews", { ...story, badges: { activeUser: true, features: ["coach"] } }));
    check(sent?.status === "pending" && sent.source === "invitation" && sent.consentVersion === "2026-11-19" && sent.publicName === "S. T.", `sent: ${JSON.stringify(sent)}`);
    check(sent.live === false && sent.publicVersion === null, "nothing is public before a moderator looks");
    check((await api(mod.token, "POST", `/api/admin/reviews/${sent.id}/moderate`, { action: "publish" })).status === 200, "publishing");

    const pub = (await rpcAs(null, "platform_public_reviews", { p_limit: 50, p_offset: 0 })).body;
    const item = pub.items.find((r) => (r.problemBefore ?? "").includes(STORY_MARK));
    check(item, "on the website");
    for (const field of ["id", "userId", "usage", "suggestions", "email", "displayPreference"]) check(!(field in item), `the public review carries ${field}`);
    check(item.displayName === "S. T.", `the name as its author chose: ${item.displayName}`);
    const b = item.badges ?? {};
    check(
      b.verifiedUser === true && b.activeUser === true && b.established === true && JSON.stringify(b.features) === JSON.stringify(["journal"]),
      `badges from the records only (journal has records; mocks and the dashboard don't count): ${JSON.stringify(item.badges)}`,
    );
    check(item.story === true && pub.averageRating === null, `a story, and no average from one review: ${JSON.stringify({ story: item.story, avg: pub.averageRating })}`);
    const slug = item.slug;
    check(!slug.includes("student") && /-review-[0-9a-f]{8}$/.test(slug), `the address never holds the author's name: ${slug}`);

    await waitFor("the story's page", async () => (await pageText(`/reviews/${slug}`)).status === 200);
    const story1 = (await pageText(`/reviews/${slug}`)).text;
    check(story1.includes(STORY_MARK) && story1.includes("Verified active user") && story1.includes("Established member"), "the page shows the review and its badges");
    check(!story1.includes(SUGGESTION_MARK) && !story1.includes(s2.email) && !story1.includes("Student Two"), "never the suggestions, the email or the full name");
    check(story1.includes('"@type":"Review"') && !story1.includes('"aggregateRating"'), "review markup, and no aggregate below five reviews");
    await waitFor("the review on /reviews", async () => (await pageText("/reviews")).text.includes(story.body));
    await waitFor("the story in the sitemap", async () => (await pageText("/sitemap.xml")).text.includes(`/reviews/${slug}</loc>`));
    // Real reviews take the home page's slot, and the empty state goes.
    await waitFor("the review on the home page", async () => {
      const home = (await pageText("/")).text;
      return home.includes(story.body) && !home.includes("No student reviews published yet");
    });

    // An edit goes back to a moderator; the approved version stays up meanwhile.
    const edited = data(await api(s2.token, "POST", "/api/reviews", { ...story, body: `${EDIT_MARK}: two weeks of honest logging, then judge it.` }));
    check(edited.status === "pending" && edited.live === true && edited.publicVersion?.body === story.body, `edited: ${JSON.stringify({ status: edited.status, live: edited.live })}`);
    check((await rpcAs(null, "platform_public_review", { p_slug: slug })).body?.body === story.body, "the website keeps the approved words");
    await waitFor("the page rebuilt after the edit", async () => (await pageText(`/reviews/${slug}`)).text.includes(STORY_MARK));
    check(!(await pageText(`/reviews/${slug}`)).text.includes(EDIT_MARK), "the edit isn't public yet");
    const detail = data(await api(mod.token, "GET", `/api/admin/reviews/${sent.id}`));
    check(detail.revisions?.length >= 1 && JSON.stringify(detail.revisions).includes(story.body), "the team keeps the earlier version");
    const kinds = (detail.consentHistory ?? []).map((e) => `${e.kind}:${e.version ?? ""}`);
    check(kinds.includes("feedback_granted:2026-11-19") && kinds.includes("public_granted:2026-11-19"), `consent history: ${kinds}`);
    check(!JSON.stringify(detail).includes("PRIVATE-JOURNAL-TEXT"), "nothing from the author's records");
    check((await api(mod.token, "POST", `/api/admin/reviews/${sent.id}/moderate`, { action: "publish" })).status === 200, "publishing the edit");
    await waitFor("the edit on the page", async () => (await pageText(`/reviews/${slug}`)).text.includes(EDIT_MARK));

    // Featured by the team, for being useful: never by stars.
    check((await api(mod.token, "POST", `/api/admin/reviews/${sent.id}/moderate`, { action: "feature" })).status === 200, "featuring");
    await waitFor("the featured section", async () => (await pageText("/reviews")).text.includes("Featured experiences"));

    // Hiding needs a listed reason, and the switch.
    check((await api(mod.token, "POST", `/api/admin/reviews/${sent.id}/moderate`, { action: "hide" })).status === 400, "hiding needs a reason");
    check((await api(mod.token, "POST", `/api/admin/reviews/${sent.id}/moderate`, { action: "hide", code: "personal_info", reason: "A phone number in the text" })).status === 200, "hiding");
    await waitFor("the story gone", async () => (await pageText(`/reviews/${slug}`)).status === 404);
    const mine = data(await api(s2.token, "GET", "/api/reviews")).review;
    check(mine.status === "hidden" && mine.moderationCode === "personal_info" && mine.live === false, "the author sees it's down, and why");
    check((await api(owner.token, "PATCH", "/api/admin/settings", { moderators_hide_reviews: false })).status === 200, "switching Moderators' hiding off");
    check((await api(mod.token, "POST", `/api/admin/reviews/${sent.id}/moderate`, { action: "restore" })).status === 403, "a Moderator can't restore with the switch off");
    check(!data(await api(mod.token, "GET", "/api/admin/me")).permissions.includes("reviews.hide"), "and their permissions say so");
    check((await api(owner.token, "POST", `/api/admin/reviews/${sent.id}/moderate`, { action: "restore" })).status === 200, "a Super Admin restores it");
    check((await api(owner.token, "PATCH", "/api/admin/settings", { moderators_hide_reviews: true })).status === 200, "switching it back on");
    await waitFor("the story back", async () => (await pageText(`/reviews/${slug}`)).status === 200);

    const log = await auditRows(`target_type = 'review' and target_id = '${sent.id}'`);
    const actions = log.map((e) => e.action);
    for (const a of ["review.published", "review.featured", "review.hidden", "review.restored"]) check(actions.includes(a), `the log has ${a}`);
    check(!JSON.stringify(log).includes(STORY_MARK) && !JSON.stringify(log).includes(EDIT_MARK), "and no review text");
  });

  await scenario("14. The invitation needs real use; Later asks again in two weeks; No thanks, or a third Later, ends it", async () => {
    check((await invited(s3)) === false, "no invitation without real use");
    await giveUsage(s3);
    check((await invited(s3)) === true, "invited once the use is real");
    check((await rpcAs(s3.token, "platform_review_invite", { p_action: "postpone" })).status === 200, "Later");
    check((await invited(s3)) === false, "not asked again straight away");
    const row = (await sql(`select postpone_count, postponed_until > now() + interval '13 days' as later, dismissed_at from public.platform_review_invitations where user_id = '${s3.id}'`)).rows[0];
    check(row.postpone_count === 1 && row.later === true && row.dismissed_at === null, `two weeks later: ${JSON.stringify(row)}`);
    for (const n of [2, 3]) {
      check((await sql(`update public.platform_review_invitations set postponed_until = now() - interval '1 minute' where user_id = '${s3.id}'`)).ok, "two weeks pass");
      check((await invited(s3)) === true, `asked again (${n})`);
      check((await rpcAs(s3.token, "platform_review_invite", { p_action: "postpone" })).status === 200, `Later (${n})`);
    }
    check((await sql(`update public.platform_review_invitations set postponed_until = now() - interval '1 minute' where user_id = '${s3.id}'`)).ok, "and two more weeks");
    check((await invited(s3)) === false, "the third Later is the last");

    await giveUsage(s4);
    check((await invited(s4)) === true, "the next student is invited");
    check((await rpcAs(s4.token, "platform_review_invite", { p_action: "dismiss" })).status === 200, "No thanks");
    check((await invited(s4)) === false, "and not asked again");
    check((await rpcAs(s4.token, "platform_review_invite", { p_action: "accept" })).status >= 400, "unknown answers are refused");
    check((await rpcAs(null, "platform_review_invite", { p_action: "dismiss" })).status >= 400, "a visitor has nothing to answer");

    // The Super Admin's switch.
    await giveUsage(s6);
    check((await invited(s6)) === true, "eligible");
    check((await api(owner.token, "PATCH", "/api/admin/settings", { review_invite_enabled: false })).status === 200, "invitations off");
    check((await invited(s6)) === false, "nobody is invited while it's off");
    check((await api(owner.token, "PATCH", "/api/admin/settings", { review_invite_enabled: true })).status === 200, "invitations on");
    check((await invited(s6)) === true, "and again once it's on");
  });

  await scenario("15. The Trust Center, the demo page and the reviews page say only what's true", async () => {
    const trust = await pageText("/trust");
    check(trust.status === 200, `/trust: ${trust.status}`);
    for (const phrase of ["Not affiliated with UPSC", "The database itself lets each account read only its own records", "DoOrDie has no security certification", "There&#x27;s no guaranteed reply time"]) {
      check(trust.text.includes(phrase), `/trust says: ${phrase}`);
    }
    for (const m of PRODUCT_MODULES) check(trust.text.includes(m.name), `/trust lists ${m.name}`);
    check((trust.text.match(/>Available</g) ?? []).length >= PRODUCT_MODULES.length, "each one marked Available");
    check(!/ISO 27001|SOC 2|GDPR certified|bank-grade/i.test(trust.text), "no certification it doesn't have");
    const demo = await pageText("/demo");
    check(demo.status === 200 && demo.text.includes("Try DoOrDie with a sample account") && demo.text.includes("Nothing is saved"), "/demo explains itself");
    const reviews = (await pageText("/reviews")).text;
    check(reviews.includes("Real Aspirants. Real Experiences.") && reviews.includes("What the badges mean"), "/reviews explains its badges");
    const old = await fetch(`${APP}/testimonials`, { redirect: "manual" });
    check(old.status === 308 && new URL(old.headers.get("location"), APP).pathname === "/reviews", `the old address moves for good: ${old.status}`);
    const reminder = await fetch(`${APP}/reviews?open=rv-1`, { redirect: "manual" });
    const to = new URL(reminder.headers.get("location") ?? "/", APP);
    check(reminder.status === 307 && to.pathname === "/performance-review" && to.searchParams.get("open") === "rv-1", "an old reminder link still opens the Performance Review");
    const map = (await pageText("/sitemap.xml")).text;
    for (const path of ["/reviews", "/trust", "/demo"]) check(map.includes(`${path}</loc>`), `the sitemap lists ${path}`);
    // The changelog index is listed only while it has a published entry.
    const published = Number((await rpcAs(null, "platform_public_changelog", { p_limit: 1, p_offset: 0 })).body?.total ?? 0);
    check(map.includes("/changelog</loc>") === published > 0, `the sitemap lists /changelog only with entries (${published} published)`);
    for (const path of ["/admin", "/performance-review", "/dashboard"]) check(!map.includes(`${path}</loc>`), `the sitemap leaves out ${path}`);
  });
}

/* ── in the browser ────────────────────────────────────────────── */

async function signInUi(page, email, next) {
  await page.goto(`${APP}/login${next ? `?next=${encodeURIComponent(next)}` : ""}`);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
}

/** First-run setup for an account made through the API, if the app asks for it. */
async function onboardIfAsked(page, name) {
  const field = page.getByLabel("What should we call you?");
  try {
    await field.waitFor({ timeout: 8000 });
  } catch {
    return;
  }
  if (!(await field.inputValue())) await field.fill(name);
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByText("Which attempt are you preparing for?").waitFor();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: "Start my chronicle" }).click();
}

async function passSleepPromptIfShown(page) {
  const prompt = page.getByTestId("sleep-prompt");
  try {
    await prompt.waitFor({ timeout: 4000 });
  } catch {
    return;
  }
  await prompt.getByRole("button", { name: "Skip for today" }).click();
  await prompt.waitFor({ state: "detached" });
}

/**
 * The interactive walkthroughs (which replaced the feature tour) don't open
 * by themselves in the run: every context sets their auto-off seam. As a
 * guard this still closes a walkthrough player or its offer card if one is
 * somehow on screen.
 */
async function passTourIfShown(page) {
  const player = page.locator(".lumen-root").first();
  if (await player.waitFor({ timeout: 1500 }).then(() => true, () => false)) {
    await player.getByRole("button", { name: /^(Close lesson|Close|Maybe later)$/ }).first().click().catch(() => {});
    await player.waitFor({ state: "detached", timeout: 4000 }).catch(() => {});
    return;
  }
  const offer = page.getByRole("button", { name: /^(Not now|Maybe later)$/ }).first();
  if (await offer.isVisible().catch(() => false)) await offer.click().catch(() => {});
}

/** The app's error screen, which the shell's banners would otherwise hide from a check. */
async function notCrashed(page, where) {
  check(!(await page.getByText("This page ran into a problem.").count()), `${where} crashed`);
}

/** Into the app proper: setup, the sleep check-in and the tour out of the way. */
async function intoApp(page, person) {
  await page.goto(`${APP}/dashboard`);
  await onboardIfAsked(page, person.name);
  await passSleepPromptIfShown(page);
  await passTourIfShown(page);
  try {
    await page.getByRole("button", { name: /^Account:/ }).waitFor();
  } catch (e) {
    // What was on screen instead, for whoever reads the failure.
    await page.screenshot({ path: join(SHOTS, `failed-into-app-${person.name.replace(/\s+/g, "-")}.png`), fullPage: true }).catch(() => {});
    const text = await page.locator("body").innerText().catch(() => "");
    throw new Error(`${person.name} didn't get into the app at ${page.url()}. On screen: ${text.slice(0, 600)}\n${e.message}`);
  }
  await page.getByRole("heading", { level: 1 }).first().waitFor();
  await notCrashed(page, "the dashboard");
}

async function accountMenuLinks(page) {
  await page.getByRole("button", { name: /^Account:/ }).click();
  const menu = page.getByRole("dialog", { name: "Account" });
  await menu.waitFor();
  const links = await menu.getByRole("link").allInnerTexts();
  await page.keyboard.press("Escape");
  await menu.waitFor({ state: "detached" });
  return links.map((l) => l.replace(/\s+/g, " ").trim());
}

const ADMIN_PAGES = [
  ["Overview", "Overview"],
  ["Users", "Users"],
  ["Reviews", "Reviews"],
  ["Feedback", "Feedback"],
  ["Announcements", "Announcements"],
  ["Changelog", "Changelog"],
  ["Platform settings", "Platform settings"],
  ["Admin access", "Admin access"],
  ["Audit log", "Audit log"],
  ["Data Guardian", "Data Guardian"],
];

/** The page's own content doesn't spill sideways. */
const fitsWidth = (page) =>
  page.evaluate(() => {
    const stage = document.querySelector("main");
    return stage ? stage.scrollWidth <= stage.clientWidth + 1 : document.documentElement.scrollWidth <= window.innerWidth + 1;
  });

async function noErrorShown(page, where) {
  // Inside the page only: Next's route announcer is an alert too, outside <main>.
  const alerts = await page.locator("main [role=alert]").allInnerTexts();
  check(!alerts.some((t) => t.trim()), `${where} shows an error: ${alerts.join(" | ")}`);
}

/** Requests that read or change data: the database, storage and the app's API. Sign-in housekeeping isn't counted. */
function watchDataCalls(page) {
  const calls = [];
  page.on("request", (r) => {
    const u = new URL(r.url());
    const data = (u.origin === MOCK && (u.pathname.startsWith("/rest/") || u.pathname.startsWith("/storage/"))) || (u.origin === APP && u.pathname.startsWith("/api/"));
    if (data) calls.push(`${r.method()} ${u.pathname}`);
  });
  return calls;
}

const storedStores = (page) => page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("upsc-chronicle-store")));

async function browserScenarios(browser, people) {
  const { owner, mod, s1 } = people;
  check((await api(owner.token, "PATCH", "/api/admin/settings", { review_invite_enabled: false })).status === 200, "keep the scheduled dialog out of unrelated scenarios");
  mkdirSync(SHOTS, { recursive: true });

  await scenario("16. A student who opens /admin is told there's no access, and their menu has no link to it", async () => {
    const page = await (await browser.newContext()).newPage();
    await signInUi(page, s1.email, "/admin");
    await page.getByRole("heading", { name: "No access" }).waitFor();
    check(!(await page.locator("[data-admin-center]").count()), "nothing of the Admin Center rendered");
    await page.screenshot({ path: join(SHOTS, "no-access.png") });
    await intoApp(page, s1);
    const links = await accountMenuLinks(page);
    check(!links.some((l) => l.includes("Admin Center")), `a student's menu: ${links}`);
    // The app-wide notice the Super Admin switched on, and a new announcement as a banner.
    await page.getByText("NOTICE-E2E: maintenance on Sunday").waitFor();
    // The open app is listening for the team's changes, and arrives at them without a reload.
    await waitFor("the app to listen for live updates", async () => {
      const r = await (await fetch(`${MOCK}/__mock/realtime`)).json();
      return r.listening.some((l) => l.topic === "realtime:platform-updates" && l.sockets > 0);
    });
    const loads = [];
    page.on("framenavigated", (f) => f === page.mainFrame() && loads.push(f.url()));
    const a = data(await api(owner.token, "POST", "/api/admin/announcements", { title: "BANNER-E2E: Weekly reviews are faster", body: "They open in half the time.", category: "product_update" }));
    await api(owner.token, "POST", `/api/admin/announcements/${a.id}/action`, { action: "publish" });
    const banner = page.getByRole("region", { name: "Announcement from the team" });
    await banner.getByText("BANNER-E2E: Weekly reviews are faster").waitFor({ timeout: 10_000 });
    check(loads.length === 0, `the banner needed a page load: ${loads}`);
    // The notice switched off in Platform settings leaves every open app too.
    const notice = data(await api(owner.token, "GET", "/api/admin/settings")).values.app_notice;
    await api(owner.token, "PATCH", "/api/admin/settings", { app_notice: { ...notice, enabled: false } });
    await page.getByText("NOTICE-E2E: maintenance on Sunday").waitFor({ state: "detached", timeout: 10_000 });
    await api(owner.token, "PATCH", "/api/admin/settings", { app_notice: notice });
    await page.getByText("NOTICE-E2E: maintenance on Sunday").waitFor({ timeout: 10_000 });
    check(loads.length === 0, `the notice needed a page load: ${loads}`);
    await page.screenshot({ path: join(SHOTS, "student-banner.png") });
    await banner.getByRole("button", { name: /^Dismiss/ }).click();
    await banner.waitFor({ state: "detached" });
    await page.reload();
    await page.getByText("NOTICE-E2E: maintenance on Sunday").waitFor();
    await notCrashed(page, "the dashboard with a notice");
    check(!(await page.getByText("BANNER-E2E: Weekly reviews are faster").count()), "a dismissed announcement stays dismissed");
    // A scheduled one appears at its start, and an unpublished one goes, in the open app.
    loads.length = 0;
    const s = data(await api(owner.token, "POST", "/api/admin/announcements", { title: "SCHEDULED-E2E: Mock week starts", body: "Every mock is open.", category: "general" }));
    await api(owner.token, "POST", `/api/admin/announcements/${s.id}/action`, { action: "publish", startsAt: new Date(Date.now() + 6_000).toISOString() });
    await page.waitForTimeout(2_000);
    check(!(await banner.getByText("SCHEDULED-E2E: Mock week starts").count()), "a scheduled announcement showed before its start");
    await banner.getByText("SCHEDULED-E2E: Mock week starts").waitFor({ timeout: 20_000 });
    await api(owner.token, "POST", `/api/admin/announcements/${s.id}/action`, { action: "unpublish" });
    await banner.getByText("SCHEDULED-E2E: Mock week starts").waitFor({ state: "detached", timeout: 10_000 });
    check(loads.length === 0, `the scheduled announcement needed a page load: ${loads}`);
    // It's still on the Announcements page, with its text.
    await page.goto(`${APP}/announcements`);
    await page.getByRole("heading", { name: "Announcements", level: 1 }).waitFor();
    await page.getByRole("heading", { name: "BANNER-E2E: Weekly reviews are faster" }).waitFor();
    await page.getByText("They open in half the time.").waitFor();
    await notCrashed(page, "the Announcements page");
    await page.screenshot({ path: join(SHOTS, "student-announcements.png") });
    // The team's answer is in Help & feedback, at the bottom of the dock's command wheel.
    await page.getByTestId("quick-actions-plus").click();
    await page.getByRole("menuitem", { name: /^Help & feedback/ }).click();
    const help = page.getByRole("dialog", { name: "Help & feedback" });
    await help.getByRole("button", { name: /^Your messages/ }).click();
    await help.getByText("Fixed in the next update. Thank you!").waitFor();
    await page.keyboard.press("Escape");
    await help.waitFor({ state: "detached" });
    // Settings no longer has a Help & feedback section.
    await page.goto(`${APP}/settings`);
    await page.getByRole("heading", { name: "Review DoOrDie", level: 2 }).waitFor();
    await page.getByRole("button", { name: "Write a review" }).waitFor();
    // A section is a level-2 heading; the Learning Centre's card for the Help & feedback lesson is not one.
    check(!(await page.getByRole("heading", { name: "Help & feedback", level: 2 }).count()), "Settings still has a Help & feedback section");
    await notCrashed(page, "Settings");
    await page.screenshot({ path: join(SHOTS, "student-settings.png"), fullPage: true });
    await page.close();
  });

  await scenario("17. A Super Admin signs in on the ordinary sign-in page, lands in the Admin Center, and every page renders its own data", async () => {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    // Nothing typed after /login: the account's role decides.
    await signInUi(page, owner.email);
    await page.getByRole("heading", { name: "Overview", level: 1 }).waitFor();
    check(new URL(page.url()).pathname === "/admin", `a Super Admin's sign-in landed on ${page.url()}`);
    const nav = page.getByRole("navigation", { name: "Admin Center" });
    for (const [link, title] of ADMIN_PAGES) {
      await nav.getByRole("link", { name: link, exact: true }).click();
      await page.getByRole("heading", { name: title, level: 1 }).waitFor();
      await page.waitForLoadState("networkidle");
      await noErrorShown(page, title);
      await page.screenshot({ path: join(SHOTS, `desktop-${link.toLowerCase().replace(/\s+/g, "-")}.png`), fullPage: true });
      check(await fitsWidth(page), `${title} spills sideways on a laptop`);
    }
    // A setting saved through the page, and put back.
    await nav.getByRole("link", { name: "Platform settings", exact: true }).click();
    const open = page.getByRole("switch", { name: "Accept new reviews" });
    check((await open.getAttribute("aria-checked")) === "true", "reviews start open");
    await open.click();
    await page.getByRole("button", { name: "Save changes" }).first().click();
    await page.getByText("Settings saved").waitFor();
    check(data(await api(owner.token, "GET", "/api/admin/settings")).values.reviews_open === false, "the page saved it");
    await open.click();
    await page.getByRole("button", { name: "Save changes" }).first().click();
    await waitFor("reviews open again", async () => data(await api(owner.token, "GET", "/api/admin/settings")).values.reviews_open === true);
    // The student app sends a Super Admin to the Admin Center: no setup, no dashboard, no way back into it.
    for (const path of ["/dashboard", "/dashboard?source=pwa", "/journal", "/"]) {
      await page.goto(`${APP}${path}`);
      await page.getByRole("heading", { name: "Overview", level: 1 }).waitFor();
      check(new URL(page.url()).pathname === "/admin", `a Super Admin opening ${path} ended on ${page.url()}`);
      check(!(await page.getByLabel("What should we call you?").count()), `${path} showed student setup`);
    }
    check(!(await page.getByRole("link", { name: "Back to the app" }).count()), "a Super Admin is offered the student app");

    // Every theme.
    for (const [mode, surface] of [["crimson-liquid-glass", "crimson"], ["lavender", "lavender"], ["light", "white"], ["dark", "black"]]) {
      await page.evaluate(([id, m]) => localStorage.setItem(`upsc-chronicle-theme:${id}`, m), [owner.id, mode]);
      await page.goto(`${APP}/admin/reviews`);
      await page.getByRole("heading", { name: "Reviews", level: 1 }).waitFor();
      check((await page.evaluate(() => document.documentElement.getAttribute("data-surface"))) === surface, `the ${mode} theme applies`);
      await page.waitForLoadState("networkidle");
      await page.screenshot({ path: join(SHOTS, `theme-${mode}.png`) });
    }

    // Signing out from the Admin Center ends the session here and goes to the sign-in screen.
    await page.getByRole("button", { name: "Sign out" }).click();
    await page.getByRole("button", { name: "Sign in" }).waitFor();
    check(new URL(page.url()).pathname === "/login", `signing out of the Admin Center went to ${page.url()}`);
    check(!(await page.evaluate(() => localStorage.getItem("upsc-chronicle-auth"))), "the session is still saved after signing out");
    check(!(await page.evaluate((id) => localStorage.getItem(`upsc-chronicle-platform-role:${id}`), owner.id)), "the remembered role outlived the sign-out");
    await page.goto(`${APP}/admin`);
    await page.getByRole("button", { name: "Sign in" }).waitFor();
    await ctx.close();
  });

  await scenario("18. A Moderator sees only Reviews, and a page outside the role says so without loading it", async () => {
    const page = await (await browser.newContext()).newPage();
    const asked = [];
    page.on("request", (r) => r.url().includes("/api/admin/") && asked.push(new URL(r.url()).pathname));
    await signInUi(page, mod.email, "/admin/settings");
    await page.getByRole("heading", { name: "Platform settings isn't part of your role" }).waitFor();
    check(!asked.includes("/api/admin/settings"), `the settings page asked for its data anyway: ${asked}`);
    const links = await page.getByRole("navigation", { name: "Admin Center" }).getByRole("link").evaluateAll((nodes) => nodes.map((node) => node.getAttribute("aria-label")));
    check(JSON.stringify(links) === JSON.stringify(["Overview", "Reviews"]), `a Moderator's navigation: ${links}`);
    await page.goto(`${APP}/admin/reviews`);
    await page.getByRole("heading", { name: "Reviews", level: 1 }).waitFor();
    await page.waitForLoadState("networkidle");
    await noErrorShown(page, "a Moderator's Reviews page");
    await page.close();
  });

  await scenario("19. On a phone, every page fits and the menu opens as a drawer", async () => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
    const page = await ctx.newPage();
    await signInUi(page, owner.email, "/admin");
    await page.getByRole("heading", { name: "Overview", level: 1 }).waitFor();
    for (const [link, title] of ADMIN_PAGES) {
      await page.getByRole("button", { name: "Open the Admin Center menu" }).click();
      const drawer = page.getByRole("dialog", { name: "Admin Center menu" });
      await drawer.waitFor();
      await drawer.getByRole("link", { name: link, exact: true }).click();
      await drawer.waitFor({ state: "detached" });
      await page.getByRole("heading", { name: title, level: 1 }).waitFor();
      await page.waitForLoadState("networkidle");
      await noErrorShown(page, `${title} on a phone`);
      await page.screenshot({ path: join(SHOTS, `phone-${link.toLowerCase().replace(/\s+/g, "-")}.png`), fullPage: true });
      check(await fitsWidth(page), `${title} spills sideways on a phone`);
    }
    await ctx.close();
  });
}

/** The review invitation and form, and the demo, in the browser. `--trust-only` runs just these, after a minimal setup. */
async function trustBrowserScenarios(browser, people) {
  const { s5, s6 } = people;
  mkdirSync(SHOTS, { recursive: true });

  await scenario("20. An eligible student is invited on the dashboard, writes a review in five steps, and finds it in Settings", async () => {
    check((await api(people.owner.token, "PATCH", "/api/admin/settings", { review_invite_enabled: true, review_invite_time: "00:00" })).status === 200, "enable the invitation for this fixture");
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const page = await ctx.newPage();
    await signInUi(page, s6.email, "/dashboard");
    await page.waitForURL(`${APP}/dashboard`);
    await intoApp(page, s6);
    const card = page.getByRole("dialog", { name: "How is your DoOrDie experience?" });
    await card.waitFor();
    await card.getByRole("button", { name: "Write a review" }).focus();
    await page.keyboard.press("Tab");
    check(await card.evaluate((element) => element.contains(document.activeElement)), "tab leaves the invitation modal");
    await page.screenshot({ path: join(SHOTS, "review-invitation.png") });
    await card.getByRole("button", { name: "Write a review" }).click();
    const wizard = page.getByRole("dialog", { name: "Review DoOrDie" });
    await wizard.waitFor();
    const next = wizard.getByRole("button", { name: /^Next/ });
    check(await next.isDisabled(), "with no rating chosen there's nothing to go on with");
    check((await wizard.getByRole("radio", { checked: true }).count()) === 0, "no rating is chosen for them");
    await wizard.getByRole("radio", { name: "4 out of 5: Good" }).click();
    await next.click();
    await wizard.getByLabel("What has been most helpful?").fill("The revision queue tells me what to do first every morning.");
    await wizard.getByLabel("What would you tell another aspirant considering DoOrDie?").fill("Log honestly for two weeks and the dashboard starts to mean something.");
    await next.click();
    await wizard.getByRole("button", { name: "Daily Journal", exact: true }).click();
    await wizard.getByRole("button", { name: "Home", exact: true }).click();
    await next.click();
    await wizard.getByText("Full time or working").first().waitFor();
    await next.click();
    const privateBox = wizard.getByRole("checkbox", { name: /Private product feedback/ });
    const publicBox = wizard.getByRole("checkbox", { name: /Public student testimonial/ });
    check(!(await privateBox.isChecked()) && !(await publicBox.isChecked()), "neither permission is assumed");
    await wizard.getByRole("button", { name: "Send review" }).click();
    await wizard.getByText(/let the team read it/).waitFor();
    await privateBox.check();
    await publicBox.check();
    await wizard.getByText("How it would look").waitFor();
    await page.screenshot({ path: join(SHOTS, "review-wizard-sharing.png") });
    await wizard.getByRole("button", { name: "Send review" }).click();
    await wizard.waitFor({ state: "detached" });
    await page.getByText("Review sent").first().waitFor();
    check(!(await card.count()), "the invitation goes once a review is sent");
    const mine = data(await api(s6.token, "GET", "/api/reviews")).review;
    check(
      mine.rating === 4 && mine.source === "invitation" && mine.publicConsent === true && mine.consentVersion && mine.features.length === 2 && mine.features.includes("dashboard"),
      `saved as sent: ${JSON.stringify(mine)}`,
    );
    await page.goto(`${APP}/settings#review`);
    await page.getByText("Waiting for a moderator").waitFor();
    await notCrashed(page, "Settings with a review");
    await page.screenshot({ path: join(SHOTS, "review-settings.png"), fullPage: true });
    await page.goto(`${APP}/dashboard`);
    await page.getByRole("button", { name: /^Account:/ }).waitFor();
    await page.waitForLoadState("networkidle");
    check(!(await page.getByRole("dialog", { name: "How is your DoOrDie experience?" }).count()), "and isn't asked again");
    await ctx.close();
  });

  check((await api(people.owner.token, "PATCH", "/api/admin/settings", { review_invite_enabled: false })).status === 200, "restore the unrelated browser fixtures");

  await scenario("21. A visitor tries the demo: the sample account, the seven-stop guide, nothing saved, and the way out", async () => {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const page = await ctx.newPage();
    const calls = watchDataCalls(page);
    await page.goto(`${APP}/demo`);
    await page.getByRole("heading", { name: "Try DoOrDie with a sample account", level: 1 }).waitFor();
    await page.getByRole("button", { name: "Start the demo" }).first().click();
    await page.waitForURL(`${APP}/dashboard`);
    const bar = page.getByRole("region", { name: "Demo" });
    await bar.getByText("Meera’s sample account, with made-up data.").waitFor();
    await page.getByRole("button", { name: "Account: Meera. Demo." }).waitFor();
    const guide = page.getByRole("complementary", { name: "Demo guide" });
    await guide.getByText("Guided tour · 1 of 7").waitFor();
    await notCrashed(page, "the demo's dashboard");
    await page.screenshot({ path: join(SHOTS, "demo-dashboard.png") });
    for (const [i, path] of ["/journal", "/subjects", "/revision", "/mocks", "/roadmap", "/coach"].entries()) {
      await guide.getByRole("button", { name: /^Next:/ }).click();
      await page.waitForURL(`${APP}${path}`);
      await guide.getByText(`Guided tour · ${i + 2} of 7`).waitFor();
      await page.getByRole("heading", { level: 1 }).first().waitFor();
      await notCrashed(page, `the demo's ${path}`);
      check(await fitsWidth(page), `${path} spills sideways in the demo`);
    }
    await guide.getByRole("button", { name: "Create your free account" }).waitFor();
    await page.screenshot({ path: join(SHOTS, "demo-guide-end.png") });

    await page.goto(`${APP}/settings`);
    await page.getByRole("heading", { name: "Start the demo over" }).waitFor();
    check(!(await page.getByRole("button", { name: "Delete my account" }).count()), "no account to delete");
    check(!(await page.getByRole("heading", { name: "Review DoOrDie" }).count()), "no review from the demo");
    await page.getByRole("button", { name: "Reset the sample" }).click();
    check((await storedStores(page)).length === 0, `the sample reached this browser's storage: ${await storedStores(page)}`);
    check(calls.length === 0, `the demo called for data: ${calls}`);

    await page.screenshot({ path: join(SHOTS, "demo-settings.png") });
    await bar.getByRole("button", { name: "Exit demo" }).click();
    await page.waitForURL(`${APP}/demo?left=1`);
    await page.getByText("left the demo").waitFor();
    await page.goto(`${APP}/dashboard`);
    await page.waitForURL(/\/welcome/);
    await ctx.close();
  });

  await scenario("22. A signed-in student's demo tab never touches their account, and their own tab stays theirs", async () => {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const own = await ctx.newPage();
    await signInUi(own, s5.email, "/dashboard");
    await own.waitForURL(`${APP}/dashboard`);
    await intoApp(own, s5);
    const mine = own.getByRole("button", { name: /^Account: Student Five\./ });
    await mine.waitFor();
    const storeKey = `upsc-chronicle-store:${s5.id}`;
    await waitFor("the account saved in this browser", async () => (await own.evaluate((k) => localStorage.getItem(k), storeKey)) !== null);

    const demo = await ctx.newPage();
    const calls = watchDataCalls(demo);
    await demo.goto(`${APP}/demo`);
    await demo.getByRole("button", { name: "Start the demo" }).first().click();
    await demo.waitForURL(`${APP}/dashboard`);
    await demo.getByRole("button", { name: "Account: Meera. Demo." }).waitFor();
    check(!(await demo.getByText("Student Five").count()), "nothing of the student's account shows in the demo");
    await demo.goto(`${APP}/settings`);
    await demo.getByRole("button", { name: "Reset the sample" }).click();
    check(calls.length === 0, `the demo called for data with the student's session: ${calls}`);
    const saved = JSON.parse((await demo.evaluate((k) => localStorage.getItem(k), storeKey)) ?? "{}");
    check(saved.state?.profile?.name === "Student Five" && !JSON.stringify(saved).includes("Meera"), "the student's saved copy is still theirs alone");
    check(JSON.stringify(await storedStores(demo)) === JSON.stringify([storeKey]), `no other store appeared: ${await storedStores(demo)}`);

    await own.reload();
    await mine.waitFor();
    check(!(await own.getByRole("region", { name: "Demo" }).count()), "no demo in the student's own tab");

    await demo.getByRole("region", { name: "Demo" }).getByRole("button", { name: "Exit demo" }).click();
    await demo.waitForURL(`${APP}/dashboard`);
    await demo.getByRole("button", { name: /^Account: Student Five\./ }).waitFor();
    const cloud = (await sql(`select data::text as d from public.chronicle_state where user_id = '${s5.id}'`)).rows[0]?.d ?? "";
    check(cloud.includes("Student Five") && !cloud.includes("Meera"), "and the account in the cloud holds nothing of the demo");
    await ctx.close();
  });
}

/* ── Help & feedback ───────────────────────────────────────────── */

async function helpScenarios(browser, people) {
  const { owner, mod, s1, s4 } = people;
  mkdirSync(SHOTS, { recursive: true });

  await scenario("23. Crash reports reach the Admin Center's Feedback Center, grouped and counted, never emailed, with nothing about the person", async () => {
    const report = (extra = {}, opts) =>
      api(null, "POST", "/api/report", { kind: "crash", message: `TypeError: ${CRASH_MARK} is undefined`, source: "render", page: "/mocks?id=1", userAgent: "e2e", signedIn: true, online: true, ...extra }, opts);
    check((await report()).status === 200, "a crash report is accepted");
    check((await report({ note: "I pressed Save twice.", email: s1.email, userId: s1.id })).status === 200, "one with a note");
    check((await report({}, { origin: "https://evil.example" })).status === 403, "one from another site is refused");
    const old = await api(null, "POST", "/api/report", { kind: "feedback", topic: "bug", message: "Saving a mock fails", includeEmail: true });
    check(old.status === 400 && /Help & feedback/.test(old.body?.error ?? ""), `messages don't go this way: ${JSON.stringify(old.body)}`);

    const list = data(await api(owner.token, "GET", "/api/admin/crashes?status=new"));
    const item = list.items.find((c) => c.message.includes(CRASH_MARK));
    check(item && item.reports === 2 && item.page === "/mocks" && item.noteCount === 1 && list.counts.new >= 1, `grouped and counted: ${JSON.stringify(item)}`);
    const detail = data(await api(owner.token, "GET", `/api/admin/crashes/${item.id}`));
    check(detail.notes[0]?.text === "I pressed Save twice.", "the note is kept with it");
    check(!JSON.stringify(detail).includes(s1.email) && !JSON.stringify(detail).includes(s1.id), "nothing about the person is kept");

    check((await api(mod.token, "GET", "/api/admin/crashes")).status === 403, "a Moderator without feedback can't see them");
    check((await api(s1.token, "GET", "/api/admin/crashes")).status === 403, "nor can a student");
    check((await rpcAs(s1.token, "platform_record_crash", { p_report: { message: "forged" } })).status >= 400, "a browser can't record one directly");
    check((await rpcAs(null, "platform_admin_list_crashes", { p_actor: owner.id })).status >= 400, "nor read them");

    check(data(await api(owner.token, "POST", `/api/admin/crashes/${item.id}/action`, { action: "resolve" })).status === "resolved", "resolving");
    check((await report()).status === 200, "it happens again");
    check(data(await api(owner.token, "GET", `/api/admin/crashes/${item.id}`)).status === "new", "and is new again");
    const log = await auditRows(`target_type = 'crash' and target_id = '${item.id}'`);
    check(log.map((e) => e.action).join(",") === "crash.resolved" && log[0].actor_id === owner.id, `resolving is audited: ${log.map((e) => e.action)}`);
  });

  await scenario("24. Help & feedback: on the dock's command wheel for signed-in students only, and a message goes straight to the Feedback Center", async () => {
    // Not for visitors, on the public site or in the demo.
    const visitor = await (await browser.newContext()).newPage();
    for (const path of ["/", "/reviews", "/login"]) {
      // Not "networkidle": the home page's film keeps streaming.
      await visitor.goto(`${APP}${path}`, { waitUntil: "load" });
      await visitor.waitForTimeout(1_500);
      check(!(await visitor.getByTestId("help-feedback-button").count()), `a visitor gets the button on ${path}`);
    }
    await visitor.goto(`${APP}/demo`);
    await visitor.getByRole("button", { name: "Start the demo" }).first().click();
    await visitor.waitForURL(`${APP}/dashboard`);
    await visitor.getByRole("button", { name: "Account: Meera. Demo." }).waitFor();
    await visitor.waitForTimeout(1_500);
    // The demo's command wheel has Daily Capture (Add entry) at its centre and, at the bottom, the demo's own help:
    // how it works, the walkthroughs and an invitation, with no feedback form, no messages and no request.
    const sentFromDemo = [];
    visitor.on("request", (r) => {
      if (/\/api\/feedback|\/rest\/v1\//.test(r.url())) sentFromDemo.push(r.url());
    });
    await visitor.getByTestId("quick-actions-plus").click();
    await visitor.getByRole("menuitem", { name: "Add entry", exact: true }).waitFor();
    check((await visitor.getByTestId("help-feedback-button").getAttribute("aria-label")) === "Help & feedback", "the demo's help counts something");
    await visitor.getByTestId("help-feedback-button").click();
    await visitor.getByTestId("demo-help").waitFor();
    check(!(await visitor.getByTestId("demo-help").getByRole("textbox").count()), "the demo's help has a message box");
    check(!(await visitor.getByText("Your messages").count()), "the demo's help shows messages");
    await visitor.keyboard.press("Escape");
    check(sentFromDemo.length === 0, `the demo's help sent: ${sentFromDemo.join(", ")}`);
    await visitor.close();

    // A signed-in student reaches Home from the mobile dock, and Daily Capture
    // and Help & feedback from the command wheel its quick-actions button opens
    // (Project ONE: the Crown opens Your day itself).
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
    const page = await ctx.newPage();
    await signInUi(page, s4.email, "/dashboard");
    await page.waitForURL(`${APP}/dashboard`);
    await intoApp(page, s4);
    const dock = page.getByRole("navigation", { name: "Dock" });
    const plus = dock.getByTestId("quick-actions-plus");
    const button = page.getByTestId("help-feedback-button");
    const home = dock.getByRole("link", { name: "Home" });
    const openHelp = async () => {
      await plus.click();
      await button.click();
    };
    await plus.waitFor();
    // Home, the Crown and Personal note in the capsule, and the quick-actions button beside it on the left.
    const note = dock.getByRole("link", { name: "Personal note", exact: true });
    const crown = dock.getByTestId("dock-add-entry");
    const [left, right, capsule, third, bead] = await Promise.all([home.boundingBox(), crown.boundingBox(), dock.locator("> div").last().boundingBox(), note.boundingBox(), plus.boundingBox()]);
    check(left && right && capsule && third && bead && bead.x >= 0 && bead.x + bead.width <= capsule.x && left.x >= 0 && third.x + third.width <= 390 && left.x + left.width <= right.x + 1 && right.x + right.width <= third.x + 1 &&
      Math.abs(capsule.x + capsule.width / 2 - 195) <= 1 && (await dock.locator("a, button").count()) === 4,
      `dock layout: ${JSON.stringify({ bead, left, right, third, capsule })}`);
    await plus.click();
    // Measured once it has risen into place.
    await page.locator('[role="menu"][data-rest="open"]').waitFor();
    const entry = page.getByRole("menuitem", { name: "Add entry", exact: true });
    const [center, help1] = await Promise.all([entry.boundingBox(), button.boundingBox()]);
    check(center && help1 && Math.abs(center.x + center.width / 2 - 195) <= 1 && center.y + center.height <= capsule.y,
      `wheel layout: ${JSON.stringify({ center, help1 })}`);
    await plus.click();
    await page.goto(`${APP}/journal`);
    await home.click();
    await page.waitForURL(`${APP}/dashboard`);
    check((await home.getAttribute("aria-current")) === "page", "Home is marked current in the dock");
    await page.goto(`${APP}/journal`);
    await plus.waitFor();

    await openHelp();
    const help = page.getByRole("dialog", { name: "Help & feedback" });
    await help.waitFor();
    check(!(await help.getByText(/Include my email/i).count()) && !(await help.getByText(s4.email).count()), "the form offers no email");
    const crashSwitch = help.getByRole("switch", { name: "Send crash reports automatically" });
    check((await crashSwitch.getAttribute("aria-checked")) === "true", "crash reports start on, in the same panel");
    await help.getByRole("button", { name: "Bug report" }).click();
    await help.getByLabel("Your message").fill(`${HELP_MARK}: the timer on Mocks resets when I switch tabs.`);
    // Closing keeps the draft.
    await page.keyboard.press("Escape");
    await help.waitFor({ state: "detached" });
    await openHelp();
    await help.waitFor();
    check((await help.getByLabel("Your message").inputValue()).startsWith(HELP_MARK), "the draft is kept while it's closed");
    await page.screenshot({ path: join(SHOTS, "help-phone-form.png") });
    await help.getByRole("button", { name: "Send to the team" }).click();
    await help.getByText("Sent to the team").waitFor();
    await page.screenshot({ path: join(SHOTS, "help-phone-sent.png") });

    // In the Feedback Center at once, as the account, with no email.
    const fc = data(await api(owner.token, "GET", "/api/admin/feedback?status=all"));
    const mine = fc.items.find((f) => f.message.startsWith(HELP_MARK));
    check(mine && mine.category === "bug" && mine.userId === s4.id && !("email" in mine) && mine.status === "new", `in the Feedback Center: ${JSON.stringify(mine)}`);
    await help.getByRole("button", { name: "See your messages" }).click();
    await help.getByText(`${HELP_MARK}: the timer`, { exact: false }).waitFor();
    await page.keyboard.press("Escape");
    await help.waitFor({ state: "detached" });

    // The team answers in the Admin Center. The open app shows it on the dock's
    // quick-actions button while the wheel is closed, then on Help once it's
    // open, and the panel opens on the answer.
    check((await api(owner.token, "PUT", `/api/admin/feedback/${mine.id}/response`, { response: HELP_REPLY })).status === 200, "answering");
    // What's waiting is said after what the button opens.
    const waiting = page.getByRole("button", { name: /^Quick actions\. Help & feedback: the team answered/ });
    await waiting.waitFor({ timeout: 15_000 });
    const count = async () => (await plus.innerText()).match(/\d+/)?.[0] ?? "";
    check((await count()) === "1", `the Plus shows "${await plus.innerText()}"`);
    await plus.click();
    const answered = page.getByRole("menuitem", { name: /^Help & feedback: the team answered/ });
    await answered.waitFor();
    check((await count()) === "" && (await answered.innerText()).includes("1"), "the count didn't move from the Plus to Help");
    await answered.click();
    await help.getByText(HELP_REPLY).waitFor();
    await waitFor("the answer marked as read", async () => (await rpcAs(s4.token, "platform_my_announcements")).body.unseenResponses === 0);
    await page.keyboard.press("Escape");
    await help.waitFor({ state: "detached" });
    await waitFor("the count gone from the quick-actions button", async () => (await plus.getAttribute("aria-label")) === "Quick actions" && !(await count()));
    await ctx.close();

    // A laptop: the wider dock sits at the bottom centre, and its wheel opens the same feedback panel.
    const wide = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const lap = await wide.newPage();
    await signInUi(lap, s4.email, "/dashboard");
    await lap.waitForURL(`${APP}/dashboard`);
    await intoApp(lap, s4);
    const desktopDock = lap.getByRole("navigation", { name: "Dock" });
    const desktopHome = desktopDock.getByRole("link", { name: "Home", exact: true });
    const desktopPlus = desktopDock.getByTestId("quick-actions-plus");
    const desktopHelp = lap.getByTestId("help-feedback-button");
    await desktopPlus.waitFor();
    const [l, r, m, q] = await Promise.all([desktopHome.boundingBox(), desktopDock.getByTestId("dock-add-entry").boundingBox(), desktopDock.locator("> div").last().boundingBox(), desktopPlus.boundingBox()]);
    check(l && r && m && q && m.height > capsule.height && l.x + l.width <= r.x + 1 && q.x + q.width <= m.x && Math.abs(m.x + m.width / 2 - 720) <= 1,
      `desktop dock layout: ${JSON.stringify({ l, r, m, q })}`);
    await desktopPlus.click();
    await desktopHelp.click();
    const panel = lap.getByRole("dialog", { name: "Help & feedback" });
    await panel.waitFor();
    await lap.screenshot({ path: join(SHOTS, "help-laptop.png") });
    await panel.getByRole("button", { name: "Close", exact: true }).click();
    await panel.waitFor({ state: "detached" });
    check((await desktopPlus.getAttribute("aria-expanded")) === "false" && (await desktopPlus.evaluate((el) => document.activeElement === el)),
      "the dock's quick-actions button reflects that feedback closed, and has focus back");
    await wide.close();

    // The Admin Center has no button; its Feedback page has the message and the crash reports.
    const adminPage = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
    await signInUi(adminPage, owner.email);
    await adminPage.getByRole("heading", { name: "Overview", level: 1 }).waitFor();
    await adminPage.goto(`${APP}/admin/feedback`);
    await adminPage.getByRole("heading", { name: "Feedback", level: 1 }).waitFor();
    await adminPage.getByRole("button", { name: /^All/ }).click();
    await adminPage.getByText(`${HELP_MARK}: the timer`, { exact: false }).first().waitFor();
    await adminPage.getByRole("button", { name: /^Crash reports/ }).click();
    await adminPage.getByText(CRASH_MARK, { exact: false }).first().click();
    await adminPage.getByRole("dialog", { name: "Crash report" }).getByText("I pressed Save twice.").waitFor();
    await adminPage.screenshot({ path: join(SHOTS, "admin-crash-report.png") });
    check(!(await adminPage.getByTestId("help-feedback-button").count()) && !(await adminPage.getByTestId("quick-actions-plus").count()), "the Admin Center has the button");
    await adminPage.close();
  });
}

/* ── live updates ──────────────────────────────────────────────── */

/** Whether a browser has joined `topic` on the mock's Realtime. */
const listening = async (topic) =>
  (await (await fetch(`${MOCK}/__mock/realtime`)).json()).listening.some((l) => l.topic === topic && l.sockets > 0);

async function liveBrowserScenarios(browser, people) {
  const { owner, admin } = people;
  const s7 = { name: "Student Seven", email: "student.seven@example.com" };

  await scenario("25. The Admin Center updates by itself: a new account, a student's review and feedback, other administrators' changes, settings and the audit log", async () => {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    let loads = 0;
    page.on("load", () => loads++);
    await signInUi(page, owner.email);
    await page.getByRole("heading", { name: "Overview", level: 1 }).waitFor();
    const nav = page.getByRole("navigation", { name: "Admin Center" });
    const go = async (link) => {
      await nav.getByRole("link", { name: link, exact: true }).click();
      await page.getByRole("heading", { name: link, level: 1 }).waitFor();
      await page.waitForLoadState("networkidle");
    };
    await waitFor("the Admin Center to listen", () => listening("realtime:platform-admin-updates"));
    const settled = loads;

    // Someone signs up: Users shows them.
    await go("Users");
    Object.assign(s7, await signUpApi(s7.name, s7.email));
    await page.getByText(s7.email).first().waitFor({ timeout: 10_000 });

    // A student sends a review from the app: it's waiting at once, and goes when another moderator publishes it.
    await go("Reviews");
    await giveUsage(s7);
    const headline = `Live ${RUN}: honest and quick`;
    const sent = data(
      await api(s7.token, "POST", "/api/reviews", {
        rating: 4,
        headline,
        body: `${REVIEW_MARK} live: the journal and the revision queue keep my weeks honest.`,
        features: ["journal"],
        stage: "prelims",
        displayName: "Student S.",
        feedbackConsent: true,
        publicConsent: true,
      }),
    );
    check(sent?.status === "pending", `the live review was sent: ${JSON.stringify(sent)}`);
    await page.getByRole("heading", { name: headline }).waitFor({ timeout: 10_000 });
    check((await sql(`update public.platform_reviews set status = 'approved' where id = '${sent.id}'`)).ok, "another moderator decides on it");
    await page.getByRole("heading", { name: headline }).waitFor({ state: "detached", timeout: 10_000 });

    // Feedback arrives.
    await go("Feedback");
    const message = `LIVE-FEEDBACK-${RUN}: the timer stops when the phone locks.`;
    const fb = data(await api(s7.token, "POST", "/api/feedback", { category: "bug", message, shareEmail: false, includeDetails: false }));
    check(fb?.id, `feedback sent: ${JSON.stringify(fb)}`);
    await page.getByText(message).waitFor({ timeout: 10_000 });
    // Answered elsewhere: the row says so without a reload.
    const row = page.getByRole("listitem").filter({ hasText: message });
    check((await sql(`update public.platform_feedback set response = 'LIVE-ANSWER: fixed today.', response_at = now() where id = '${fb.id}'`)).ok, "an answer saved elsewhere");
    await row.getByText("Answered").waitFor({ timeout: 10_000 });

    // Settings: a change made elsewhere (the SQL Editor) shows in a field nobody touched here;
    // a field being edited here keeps its value.
    await go("Platform settings");
    const before = data(await api(owner.token, "GET", "/api/admin/settings")).values;
    const usage = page.getByLabel("Days with records (days)");
    const sinceFirst = page.getByLabel("Days since first use (days)");
    await usage.fill("9");
    const to = Number(before.review_min_days) + 7;
    check(
      (await sql(`insert into public.platform_settings (key, value) values ('review_min_days', '${to}'::jsonb) on conflict (key) do update set value = excluded.value`)).ok,
      "a setting changed in the SQL Editor",
    );
    await waitFor("the SQL Editor's change on the open page", async () => (await sinceFirst.inputValue()) === String(to), 10_000);
    check((await usage.inputValue()) === "9", "the field being edited kept its value");
    await page.getByRole("button", { name: "Discard" }).first().click();
    await api(owner.token, "PATCH", "/api/admin/settings", { review_min_days: before.review_min_days });

    // The audit log: another administrator's action appears at the top.
    await go("Audit log");
    check((await sql(`insert into public.platform_admin_audit_log (actor_id, actor_role, action, target_type, target_id, reason) values ('${admin.id}', 'admin', 'user.suspended', 'user', '${s7.id}', 'Live audit check')`)).ok, "an entry added elsewhere");
    await page.getByText("“Live audit check”").waitFor({ timeout: 10_000 });
    await page.screenshot({ path: join(SHOTS, "live-audit.png") });

    check(loads === settled, `the Admin Center loaded the page again ${loads - settled} time(s)`);
    await ctx.close();
  });
}

/* ── Refresh Data ──────────────────────────────────────────────── */

/** Presses Refresh Data in the header and waits for it to finish; returns how it went. */
async function refreshData(page) {
  const control = page.locator("[data-refresh-control]").first();
  const before = Number((await control.getAttribute("data-refresh-run")) ?? 0);
  await control.locator("[data-refresh-button]").click();
  await waitFor("Refresh Data to finish", async () => Number(await control.getAttribute("data-refresh-run")) > before, 20_000);
  return control.getAttribute("data-refresh-outcome");
}

/** A figure on the Overview, by its label. */
const metric = (page, label) =>
  page.evaluate((l) => {
    const p = [...document.querySelectorAll("main p.eyebrow")].find((x) => x.textContent?.trim() === l);
    return p?.parentElement?.parentElement?.querySelector("p.tabular")?.textContent?.trim() ?? null;
  }, label);

/** The status panel's rows, as "Label: state text". */
const panelRows = (page) =>
  page.evaluate(() =>
    [...document.querySelectorAll('[role=dialog][aria-label="Refresh details"] li[data-resource]')].map(
      (li) => `${li.getAttribute("data-resource")}:${li.getAttribute("data-state")}`,
    ),
  );

async function refreshScenarios(browser, people) {
  const { owner, mod } = people;
  const RS = `refresh-${RUN}`;

  await scenario("26. Refresh Data brings every module's changes in with no live updates and no page load, keeping filters, pages, open sections and drafts", async () => {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    // No live updates in this browser: whatever changes on screen, Refresh Data brought.
    await ctx.routeWebSocket(/\/realtime\/v1\//, (ws) => ws.close());
    const page = await ctx.newPage();
    let loads = 0;
    page.on("load", () => loads++);
    const adminCalls = [];
    page.on("request", (r) => {
      const u = new URL(r.url());
      if (u.origin === APP && u.pathname.startsWith("/api/admin/")) adminCalls.push(`${u.pathname.slice("/api/admin/".length)}${u.search}`);
    });
    await signInUi(page, owner.email);
    await page.getByRole("heading", { name: "Overview", level: 1 }).waitFor();
    await page.waitForLoadState("networkidle");
    const nav = page.getByRole("navigation", { name: "Admin Center" });
    const go = async (link) => {
      await nav.getByRole("link", { name: link, exact: true }).click();
      await page.getByRole("heading", { name: link, level: 1 }).waitFor();
      await page.waitForLoadState("networkidle");
    };
    const settled = loads;
    const header = page.locator("[data-refresh-control]");
    check(await header.locator("[data-refresh-button]").isVisible(), "Refresh Data is in the header");
    await page.screenshot({ path: join(SHOTS, "refresh-header.png") });

    // A. The Overview: a new account shows in the figures.
    const before = await metric(page, "Registered accounts");
    const fresh = await signUpApi("Refresh One", `${RS}-new@example.com`);
    await page.waitForTimeout(1_500);
    check((await metric(page, "Registered accounts")) === before, "the Overview changed without a refresh: live updates weren't off");
    check((await refreshData(page)) === "success", "the Overview's refresh");
    await page.getByText("Admin data refreshed successfully.").waitFor();
    const total = data(await api(owner.token, "GET", "/api/admin/overview")).accounts.total;
    check((await metric(page, "Registered accounts")) === total.toLocaleString("en-IN"), `the Overview shows ${await metric(page, "Registered accounts")}, the API ${total}`);
    check(/^Refreshed \d\d:\d\d:\d\d$/.test(await header.locator("button").first().innerText()), "the header says when it refreshed, to the second");

    // B, H. Users: a search, its first page scrolled down, then a suspension on its second page:
    // the search, the page and the scroll position stay as they were.
    const crowd = [];
    for (let i = 0; i < 26; i++) crowd.push(await signUpApi(`Refresh ${i}`, `${RS}-${String(i).padStart(2, "0")}@example.com`));
    await go("Users");
    await page.getByLabel("Search accounts").fill(RS);
    await page.getByText(/^1–25 of 27$/).waitFor();
    const main = page.locator("main");
    await main.evaluate((m) => (m.scrollTop = 400));
    const scrolled = await main.evaluate((m) => m.scrollTop);
    check(scrolled > 100, `the list is too short to scroll: ${scrolled}`);
    check((await refreshData(page)) === "success", "the Users refresh");
    check(Math.abs((await main.evaluate((m) => m.scrollTop)) - scrolled) <= 1, "the scroll position was kept");
    check((await page.getByLabel("Search accounts").inputValue()) === RS, "the search was kept");
    await page.getByRole("button", { name: "Next" }).click();
    await page.getByText(/^26–27 of 27$/).waitFor();
    const second = (await page.locator("tbody tr").first().locator("td").first().locator("p").first().innerText()).trim();
    const target = [...crowd, fresh].find((p) => p.email === second);
    check(target, `the second page shows ${second}`);
    check((await api(owner.token, "POST", `/api/admin/users/${target.id}/suspend`, { reason: "Refresh Data check", length: "7" })).status === 200, "the suspension");
    const row = page.locator("tbody tr", { hasText: second });
    await page.waitForTimeout(1_000);
    check(!(await row.getByText("Suspended", { exact: true }).count()), "the suspension showed without a refresh");
    check((await refreshData(page)) === "success", "the Users refresh after a suspension");
    // The badge in the status column (the one beside the email is for phones).
    await row.getByText("Suspended", { exact: true }).last().waitFor();
    await page.getByText(/^26–27 of 27$/).waitFor();
    check((await page.getByLabel("Search accounts").inputValue()) === RS, "the search was kept on the second page");
    check(new URL(page.url()).pathname === "/admin/users", `the refresh moved to ${page.url()}`);
    await api(owner.token, "POST", `/api/admin/users/${target.id}/restore`, { reason: "Done checking" });

    // G. Changes in other modules while Users is open: refreshed or loaded fresh when opened.
    const student = await signUpApi("Refresh Student", `${RS}-student@example.com`);
    await giveUsage(student);
    const headline = `Refresh ${RUN}: the queue keeps me honest`;
    const review = data(
      await api(student.token, "POST", "/api/reviews", {
        rating: 5,
        headline,
        body: `${REVIEW_MARK} refresh: the revision queue tells me what to read each morning.`,
        features: ["journal"],
        stage: "prelims",
        displayName: "Student R.",
        feedbackConsent: true,
        publicConsent: true,
      }),
    );
    check(review?.status === "pending", `the review was sent: ${JSON.stringify(review)}`);
    const message = `REFRESH-FEEDBACK-${RUN}: the timer pauses when the tab is hidden.`;
    check(data(await api(student.token, "POST", "/api/feedback", { category: "bug", message, shareEmail: false, includeDetails: false }))?.id, "the feedback was sent");
    const annTitle = `REFRESH-ANNOUNCE-${RUN}: Mocks open faster`;
    const ann = data(await api(owner.token, "POST", "/api/admin/announcements", { title: annTitle, body: "Half the time.", category: "product_update" }));
    check(data(await api(owner.token, "POST", `/api/admin/announcements/${ann.id}/action`, { action: "publish" }))?.state === "live", "the announcement is live");
    const entryTitle = `Refresh check ${RUN}`;
    const entry = data(await api(owner.token, "POST", "/api/admin/changelog", { title: entryTitle, summary: "A refresh check.", body: "Nothing to see.", category: "improvement" }));
    check(data(await api(owner.token, "POST", `/api/admin/changelog/${entry.id}/action`, { action: "publish" }))?.state === "published", "the update is published");
    check((await refreshData(page)) === "success", "the refresh with other modules changed");
    await page.locator("[data-refresh-control]").getByRole("button", { name: /^Refresh details/ }).click();
    const rows = await panelRows(page);
    check(rows.includes("users:updated") && rows.includes("visits:updated") && rows.includes("role:updated"), `what's on screen was refreshed: ${rows}`);
    const panel = page.getByRole("dialog", { name: "Refresh details" });
    const closedLine = await panel.getByText(/^Not open now:/).locator("..").innerText();
    for (const name of ["Overview", "Reviews", "Feedback", "Announcements", "Changelog", "Audit log"]) check(closedLine.includes(name), `${name} isn't listed as not open: ${closedLine}`);
    await page.waitForTimeout(400); // the panel has finished opening
    await page.screenshot({ path: join(SHOTS, "refresh-panel.png") });
    await page.keyboard.press("Escape");
    await panel.waitFor({ state: "detached" });

    // C. Reviews: the new one is waiting, and the count says so.
    await go("Reviews");
    await page.getByRole("heading", { name: headline }).waitFor();
    const waiting = async () =>
      Number((await page.getByRole("group", { name: "Review status" }).getByRole("button", { name: /^Waiting/ }).innerText()).match(/· (\d+)/)?.[1] ?? 0);
    const waitingBefore = await waiting();
    const second2 = data(
      await api(student.token, "POST", "/api/reviews", {
        rating: 4,
        headline: `${headline} (edited)`,
        body: `${REVIEW_MARK} refresh: edited, and still the revision queue.`,
        features: ["journal"],
        stage: "prelims",
        displayName: "Student R.",
        feedbackConsent: true,
        publicConsent: true,
      }),
    );
    check(second2?.status === "pending", "the edit was sent");
    // H. An open section and an unsent response stay as they are.
    /** A review's card: the innermost box with both its headline and its response section. */
    const cardOf = (h) =>
      page
        .locator("div")
        .filter({ has: page.getByRole("heading", { name: h, exact: true }) })
        .filter({ has: page.getByRole("button", { name: /Respond officially/ }) })
        .last();
    const card = cardOf(headline);
    await card.getByRole("button", { name: /Respond officially/ }).click();
    await card.getByLabel("Official response").fill("REFRESH-DRAFT: thank you, written but not sent.");
    await card.getByRole("button", { name: /History, consent and earlier versions/ }).click();
    await card.getByText("Moderation history").waitFor();
    check((await refreshData(page)) === "success", "the Reviews refresh");
    await page.getByRole("heading", { name: `${headline} (edited)` }).waitFor();
    const edited = cardOf(`${headline} (edited)`);
    check((await edited.getByLabel("Official response").inputValue()) === "REFRESH-DRAFT: thank you, written but not sent.", "the unsent response was kept");
    check(await edited.getByText("Moderation history").isVisible(), "the open section stayed open");
    check((await waiting()) === waitingBefore, `an edit isn't a new review: ${await waiting()} waiting`);

    // D. Feedback: the message is there; a new one arrives with Refresh Data.
    await go("Feedback");
    await page.getByText(message).waitFor();
    const message2 = `REFRESH-FEEDBACK-2-${RUN}: the export button is hidden on phones.`;
    await api(student.token, "POST", "/api/feedback", { category: "bug", message: message2, shareEmail: false, includeDetails: false });
    await page.waitForTimeout(1_000);
    check(!(await page.getByText(message2).count()), "the feedback arrived without a refresh");
    // J. Pressed five times in a row: one refresh, one request per address on screen. The list is
    // held back a moment, as on a slow connection, so every press lands while the refresh runs.
    const slowList = (url) => url.pathname === "/api/admin/feedback";
    await page.route(slowList, (r) => setTimeout(() => r.continue().catch(() => undefined), 1_200));
    const callsBefore = adminCalls.length;
    const button = await header.locator("[data-refresh-button]").elementHandle();
    const runBefore = Number(await header.getAttribute("data-refresh-run"));
    // Three in the same instant (a double-click and then some), then two more a moment apart.
    await button.evaluate((b) => {
      b.click();
      b.click();
      b.click();
    });
    check(await header.getByRole("button", { name: "Refreshing admin data" }).isVisible(), "the button didn't say it was refreshing");
    const loader = page.getByRole("status").filter({ hasText: "Refreshing admin data…" });
    await loader.waitFor();
    for (let i = 0; i < 2; i++) {
      await page.waitForTimeout(150);
      await button.click({ force: true, noWaitAfter: true });
    }
    await waitFor("the refresh to finish", async () => Number(await header.getAttribute("data-refresh-run")) > runBefore);
    await loader.waitFor({ state: "hidden" });
    await page.unroute(slowList);
    await page.waitForTimeout(500);
    check(Number(await header.getAttribute("data-refresh-run")) === runBefore + 1, "five presses made more than one refresh");
    const during = adminCalls.slice(callsBefore);
    check(new Set(during).size === during.length, `an address was asked twice: ${during}`);
    check(during.some((c) => c.startsWith("feedback?")) && during.some((c) => c.startsWith("crashes?")) && during.includes("me"), `what was asked: ${during}`);
    await page.getByText(message2).waitFor();

    // I. One resource failing: the rest refresh, it's named, and a retry brings it back.
    const crashes = (url) => url.pathname === "/api/admin/crashes";
    await page.route(crashes, (r) => r.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ error: "relation crash_secrets does not exist", code: "server" }) }));
    check((await refreshData(page)) === "partial", "one failing resource is a partial refresh");
    await page.getByText("Some information could not be refreshed. Your existing data is still available.").waitFor();
    await page.getByText("Not refreshed: Crash reports.").waitFor();
    await header.getByRole("button", { name: /^Refresh details/ }).click();
    check((await panelRows(page)).includes("crashes:failed") && (await panelRows(page)).includes("feedback:updated"), `the panel: ${await panelRows(page)}`);
    check(!(await panel.innerText()).includes("crash_secrets"), "the server's own words reached the panel");
    await page.unroute(crashes);
    await panel.getByRole("button", { name: "Retry Crash reports" }).click();
    await page.getByText("Crash reports refreshed.").waitFor();
    await waitFor("the retried row to update", async () => (await panelRows(page)).includes("crashes:updated"));
    check((await header.getAttribute("data-refresh-outcome")) === "success", "the retry is folded into the last refresh");
    await page.keyboard.press("Escape");
    await panel.waitFor({ state: "detached" });
    check(!(await page.locator("main [role=alert]").allInnerTexts()).some((t) => t.trim()), "the failure showed as an error on the page");

    // E. Announcements, F. Changelog: what was published, live and published.
    await go("Announcements");
    await page.getByRole("heading", { name: annTitle }).waitFor();
    const ann2 = `REFRESH-ANNOUNCE-2-${RUN}: Notes sync faster`;
    const a2 = data(await api(owner.token, "POST", "/api/admin/announcements", { title: ann2, body: "At once.", category: "product_update" }));
    await api(owner.token, "POST", `/api/admin/announcements/${a2.id}/action`, { action: "publish" });
    check((await refreshData(page)) === "success", "the Announcements refresh");
    const annRow = page.locator("li").filter({ has: page.getByRole("heading", { name: ann2 }) });
    await annRow.getByText("Live", { exact: true }).first().waitFor();
    await go("Changelog");
    await page.getByRole("heading", { name: entryTitle }).first().waitFor();
    const entry2Title = `Refresh check two ${RUN}`;
    const e2 = data(await api(owner.token, "POST", "/api/admin/changelog", { title: entry2Title, summary: "Another check.", body: "Still nothing.", category: "improvement" }));
    await api(owner.token, "POST", `/api/admin/changelog/${e2.id}/action`, { action: "publish" });
    check((await refreshData(page)) === "success", "the Changelog refresh");
    const entryRow = page.locator("li").filter({ has: page.getByRole("heading", { name: entry2Title }) });
    await entryRow.getByText("Published", { exact: true }).first().waitFor();

    // H. Unsaved fields: a setting being edited, and an email being typed in Admin access.
    await go("Platform settings");
    const usage = page.getByLabel("Days with records (days)");
    await usage.fill("11");
    check((await refreshData(page)) === "success", "the Settings refresh");
    check((await usage.inputValue()) === "11", "the setting being edited kept its value");
    await page.getByRole("button", { name: "Discard" }).first().click();
    await go("Admin access");
    await page.getByLabel("Account email").fill(`${RS}-typed@example.com`);
    check((await refreshData(page)) === "success", "the Admin access refresh");
    check((await page.getByLabel("Account email").inputValue()) === `${RS}-typed@example.com`, "the email being typed was kept");

    // The audit log: an entry made elsewhere arrives on top; older ones stay.
    await go("Audit log");
    await page.locator('main [aria-busy="false"] ol li').first().waitFor();
    check((await sql(`insert into public.platform_admin_audit_log (actor_id, actor_role, action, target_type, target_id, reason) values ('${owner.id}', 'super_admin', 'user.suspended', 'user', '${student.id}', 'Refresh audit check ${RUN}')`)).ok, "an audit entry added elsewhere");
    await page.waitForTimeout(1_000);
    check(!(await page.getByText(`“Refresh audit check ${RUN}”`).count()), "the audit entry arrived without a refresh");
    check((await refreshData(page)) === "success", "the audit refresh");
    await page.getByText(`“Refresh audit check ${RUN}”`).waitFor();

    // K. Not one page load in all of it.
    check(loads === settled, `the Admin Center loaded the page again ${loads - settled} time(s)`);
    await ctx.close();
  });

  await scenario("27. A Moderator's Refresh Data covers only what the role includes, and asks for nothing else", async () => {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    const responses = [];
    page.on("response", (r) => {
      const u = new URL(r.url());
      if (u.origin === APP && u.pathname.startsWith("/api/admin/")) responses.push(`${r.status()} ${u.pathname}`);
    });
    await signInUi(page, mod.email, "/admin");
    await page.getByRole("heading", { name: "Overview", level: 1 }).waitFor();
    await page.waitForLoadState("networkidle");
    responses.length = 0;
    check((await refreshData(page)) === "success", "the Moderator's refresh");
    const asked = [...new Set(responses)];
    check(asked.every((r) => /^200 \/api\/admin\/(overview|me|attention)$/.test(r)), `the Moderator's refresh asked: ${asked}`);
    await page.locator("[data-refresh-control]").getByRole("button", { name: /^Refresh details/ }).click();
    const panel = page.getByRole("dialog", { name: "Refresh details" });
    const outside = await panel.getByText(/^Not part of your role:/).locator("..").innerText();
    // Whatever the platform settings let a Moderator do today, the server's word for it.
    const { permissions } = data(await api(mod.token, "GET", "/api/admin/me"));
    for (const r of ADMIN_RESOURCES) {
      const listed = new RegExp(`(: |, )${r.label}(,|\\.)`).test(outside);
      check(listed === !permissions.includes(r.permission), `${r.label} is${listed ? "" : "n't"} listed outside the role: ${outside}`);
    }
    await page.waitForTimeout(400); // the panel has finished opening
    await page.screenshot({ path: join(SHOTS, "refresh-moderator.png") });
    await ctx.close();

    // L. Without a role there's no Admin Center, so nothing to refresh, and the API refuses its data.
    const s = await signUpApi("Refresh Stranger", `${RS}-stranger@example.com`);
    for (const p of ["/api/admin/overview", "/api/admin/users", "/api/admin/audit", "/api/admin/me"]) {
      check((await api(s.token, "GET", p)).status === 403, `${p} answered someone without a role`);
    }
  });

  await scenario("28. Refresh Data on a phone and in every theme: two round buttons, the panel as a sheet, nothing spilling sideways", async () => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    const page = await ctx.newPage();
    await signInUi(page, owner.email);
    await page.getByRole("heading", { name: "Overview", level: 1 }).waitFor();
    await page.waitForLoadState("networkidle");
    const control = page.locator("[data-refresh-control]");
    check(await control.locator("[data-refresh-button]").isVisible(), "Refresh Data is in the phone's header");
    check((await refreshData(page)) === "success", "the phone's refresh");
    await control.getByRole("button", { name: /^Refresh details/ }).click();
    const sheet = page.getByRole("dialog", { name: "Refresh details" });
    await sheet.waitFor();
    const box = await sheet.boundingBox();
    check(box && box.x >= 0 && box.x + box.width <= 390 + 1 && box.y + box.height <= 844 + 1, `the sheet is off screen: ${JSON.stringify(box)}`);
    check(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), "the header spills sideways on a phone");
    await page.waitForTimeout(400); // the panel has finished opening
    await page.screenshot({ path: join(SHOTS, "refresh-phone.png") });
    await page.keyboard.press("Escape");
    for (const [mode, surface] of [["crimson-liquid-glass", "crimson"], ["lavender", "lavender"], ["light", "white"], ["dark", "black"]]) {
      await page.evaluate(([id, m]) => localStorage.setItem(`upsc-chronicle-theme:${id}`, m), [owner.id, mode]);
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.goto(`${APP}/admin/users`);
      await page.getByRole("heading", { name: "Users", level: 1 }).waitFor();
      check((await page.evaluate(() => document.documentElement.getAttribute("data-surface"))) === surface, `the ${mode} theme applies`);
      await page.waitForLoadState("networkidle");
      check((await refreshData(page)) === "success", `the refresh in ${mode}`);
      await control.getByRole("button", { name: /^Refresh details/ }).click();
      await page.getByRole("dialog", { name: "Refresh details" }).waitFor();
      await page.waitForTimeout(400); // the panel has finished opening
      await page.screenshot({ path: join(SHOTS, `refresh-theme-${mode}.png`) });
      await page.keyboard.press("Escape");
    }
    await ctx.close();
  });
}

async function webReleaseScenarios(browser, people) {
  await scenario("29. Usage shows authorized metadata, and acknowledging attention keeps pending work visible", async () => {
    const { owner, mod } = people;
    const student = await signUpApi("Usage Student", "usage.student@example.com");
    await giveUsage(student);
    const usage = await rpcAs(student.token, "platform_record_sync_usage", {
      p_account: student.id, p_batch: randomUUID(), p_pulls: 1, p_saves: 2,
      p_successes: 2, p_failures: 0, p_conflicts: 1, p_upload: 24000, p_download: 18000,
    });
    check(usage.body === true, "recorded fixture sync measurements");
    check((await sql("select public.platform_sample_footprint()")).ok, "sampled fixture footprint");
    const report = await api(owner.token, "GET", `/api/admin/resource-usage?q=${encodeURIComponent(student.email)}&limit=1`);
    check(report.status === 200 && data(report).items.length === 1 && data(report).items[0].upload === 24000, "bounded usage lookup");
    check((await api(mod.token, "GET", "/api/admin/resource-usage")).status === 403, "moderators cannot read usage");
    check(!("feedback" in data(await api(mod.token, "GET", "/api/admin/attention"))), "moderators cannot see feedback counts");
    const created = await rpcAs(student.token, "platform_submit_feedback", { p_fields: { category: "general", message: "Private web release fixture text." } });
    check(created.status === 200, "created feedback fixture");
    const ready = data(await api(owner.token, "GET", "/api/admin/attention")).feedback;
    check(ready.unseen && ready.pending > 0, "feedback raised a pending item and new cursor");

    mkdirSync(SHOTS, { recursive: true });
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 960 } });
    const page = await ctx.newPage();
    await signInUi(page, owner.email);
    await page.getByRole("heading", { name: "Needs attention" }).waitFor();
    await page.screenshot({ path: join(SHOTS, "web-release-attention.png") });
    await page.getByRole("button", { name: "Mark feedback updates seen" }).click();
    await page.getByRole("button", { name: "Mark feedback updates seen" }).waitFor({ state: "detached" });
    const seen = data(await api(owner.token, "GET", "/api/admin/attention")).feedback;
    check(!seen.unseen && seen.pending === ready.pending, "acknowledgment changes unseen only");

    await page.getByRole("navigation", { name: "Admin Center" }).getByRole("link", { name: "Resource usage", exact: true }).click();
    await page.getByRole("heading", { name: "Resource usage", level: 1 }).waitFor();
    await page.getByLabel("Account email").fill(student.email);
    await page.getByRole("button", { name: "Search", exact: true }).click();
    await page.getByRole("rowheader", { name: student.email }).waitFor();
    await waitFor("email search to show only the matching account", async () => await page.getByRole("rowheader").count() === 1);
    await page.screenshot({ path: join(SHOTS, "web-release-resource-usage.png") });
    await page.setViewportSize({ width: 390, height: 844 });
    check(await fitsWidth(page), "the resource page spills on mobile");
    await page.screenshot({ path: join(SHOTS, "web-release-resource-mobile.png") });
    await ctx.close();
  });
}

/* ── Data Guardian ─────────────────────────────────────────────── */

// Keys made for this run only and given to the app server: the manifest key
// stands in for Data Guardian's signing key (a GitHub secret), the recovery
// key for the owner's offline one. Every backup and plan below is synthetic.
const DG_MANIFEST = generateKeyPairSync("ed25519");
const DG_RECOVERY = generateKeyPairSync("ed25519");
const DG_STRANGER = generateKeyPairSync("ed25519");
const publicPem = (k) => k.publicKey.export({ type: "spki", format: "pem" }).toString();
// As Data Guardian prints it: SHA-256 of the SPKI DER, first 32 hex digits.
const fingerprint = (k) => `sha256:${createHash("sha256").update(k.publicKey.export({ type: "spki", format: "der" })).digest("hex").slice(0, 32)}`;
Object.assign(env, {
  DATA_GUARDIAN_MANIFEST_PUBLIC_KEY: publicPem(DG_MANIFEST),
  DATA_GUARDIAN_RECOVERY_PUBLIC_KEY: publicPem(DG_RECOVERY),
  // On for this local run, so a recovery runs end to end. Off (the default)
  // in every deployment until the owner turns it on. Mass recovery stays off.
  DATA_GUARDIAN_RECOVERY_ENABLED: "true",
});
const sha256 = (data) => createHash("sha256").update(data).digest("hex");
const signB64 = (key, text) => sign(null, Buffer.from(text), key.privateKey).toString("base64");
const AGE_HEADER = Buffer.from(readFileSync(join(root, "tests", "fixtures", "age-pq-header.b64"), "utf8"), "base64");

/** The three files of one synthetic backup, named and signed as Data Guardian does. */
function dgPackage({ agoMs = 1000, label = "doordie", signer = DG_MANIFEST, accounts = 3 } = {}) {
  const at = new Date(Date.now() - agoMs).toISOString();
  const id = `${at.replace(/[-:.]/g, "")}-${randomUUID().slice(0, 6)}`;
  const encrypted = Buffer.concat([AGE_HEADER, Buffer.from(`synthetic encrypted payload ${id}`)]);
  const manifest = {
    format: "doordie-dataguardian-manifest",
    manifestVersion: 2,
    backupId: id,
    createdAt: at,
    backupFile: { name: `dataguardian-${id}.json.gz.age`, bytes: encrypted.length, sha256: sha256(encrypted), md5: createHash("md5").update(encrypted).digest("hex") },
    content: { formatVersion: 1, accountCount: accounts, accountsDigest: sha256(`accounts ${id}`), jsonBytes: 1000, jsonSha256: sha256(`json ${id}`), gzipBytes: 400, gzipSha256: sha256(`gzip ${id}`) },
    encryption: { tool: "age", ageVersion: "v1.4.0", postQuantum: true, stanzaTypes: ["mlkem768x25519"], recipients: ["sha256:0123456789abcdef"] },
    signing: { algorithm: "ed25519", publicKeyFingerprint: fingerprint(signer) },
    source: { label, table: "public.chronicle_state" },
    tool: { name: "doordie-dataguardian", version: "0.2.1", gitSha: null },
  };
  const manifestText = `${JSON.stringify(manifest, null, 2)}\n`;
  const signature = `${signB64(signer, manifestText)}\n`;
  const file = (suffix, mimeType, buffer) => ({ name: `dataguardian-${id}${suffix}`, mimeType, buffer });
  return {
    id,
    manifest,
    manifestText,
    signature,
    digest: `sha256:${sha256(manifestText)}`,
    files: [
      file(".json.gz.age", "application/octet-stream", encrypted),
      file(".manifest.json", "application/json", Buffer.from(manifestText)),
      file(".manifest.json.sig", "text/plain", Buffer.from(signature)),
    ],
  };
}

/** One account's recovery file, as `dg recover --plan` writes it (docs/DATA_GUARDIAN_ARCHITECTURE.md). */
function dgRecoveryFile(pkg, accountId, snapshot, { operation = "replace", signer = DG_RECOVERY, tamper = false } = {}) {
  const snapshotText = JSON.stringify(snapshot);
  const now = Date.now();
  const plan = {
    format: "doordie-dataguardian-recovery-plan",
    formatVersion: 1,
    planId: randomUUID(),
    operation,
    accountId,
    backupId: pkg.id,
    manifestSha256: pkg.digest,
    snapshotSha256: sha256(snapshotText),
    snapshotVersion: 3,
    schemaVersion: 19,
    createdAt: new Date(now - 60_000).toISOString(),
    expiresAt: new Date(now + 3600_000).toISOString(),
  };
  const planText = JSON.stringify(plan);
  const head = JSON.stringify({
    app: "the-upsc-chronicle",
    schemaVersion: 19,
    exportedAt: pkg.manifest.createdAt,
    account: { id: accountId },
    dataGuardian: { backupId: pkg.id, snapshotVersion: 3 },
    dataGuardianPlan: planText,
    dataGuardianPlanSignature: signB64(signer, planText),
  });
  const body = tamper ? snapshotText.replace("RECOVERED", "REPLACED!") : snapshotText;
  const text = `${head.slice(0, -1)},"data":${body}}\n`;
  return { plan, text, upload: { name: `${accountId}.json`, mimeType: "application/json", buffer: Buffer.from(text) } };
}

/** Journal entries as the app saves them, carrying a marker that must never reach a log. */
const journalOf = (n, marker) =>
  Array.from({ length: n }, (_, i) => ({
    id: `dg-${marker}-${i}`,
    date: new Date(Date.now() - (30 - i) * 86_400_000).toISOString().slice(0, 10),
    blocks: [{ subjectId: "polity", hours: 3, topics: ["Federalism"] }],
    totalHours: 3,
    mood: 4,
    energy: 3,
    motivation: 4,
    focus: 4,
    highlights: `${marker}-JOURNAL-TEXT`,
  }));

const journalCount = async (id) =>
  Number((await sql(`select coalesce(jsonb_array_length(data -> 'journal'), -1) as n from public.chronicle_state where user_id = '${id}'`)).rows[0]?.n ?? -2);
const freshToken = async (person) => (await signInApi(person.email)).body.access_token;

async function sendReport(fields, { signer = DG_MANIFEST, pkg } = {}) {
  const report = JSON.stringify({
    format: "doordie-dataguardian-status-report",
    formatVersion: 1,
    reportId: randomUUID(),
    sentAt: new Date().toISOString(),
    sourceLabel: "doordie",
    toolVersion: "0.3.0",
    ...fields,
  });
  const body = { report, signature: signB64(signer, report) };
  if (pkg) Object.assign(body, { manifest: pkg.manifestText, manifestSignature: pkg.signature.trim() });
  const send = async () => {
    const res = await fetch(`${APP}/api/data-guardian/report`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    return { status: res.status, body: await res.json().catch(() => null) };
  };
  return { ...(await send()), again: send };
}

const dgHealth = async (owner) => data(await api(owner.token, "GET", "/api/admin/data-guardian/overview")).health;

async function dataGuardianScenarios(browser, people) {
  const { owner, s1 } = people;
  mkdirSync(SHOTS, { recursive: true });
  const dgAdmin = await signUpApi("Guardian Admin", `dg-admin-${RUN}@example.com`);
  const dgMod = await signUpApi("Guardian Moderator", `dg-mod-${RUN}@example.com`);
  check((await api(owner.token, "POST", "/api/admin/access", { email: dgAdmin.email, role: "admin" })).status === 200, "the Admin's role");
  check((await api(owner.token, "POST", "/api/admin/access", { email: dgMod.email, role: "moderator" })).status === 200, "the Moderator's role");
  const rec = await signUpApi("Recovering Student", `dg-recover-${RUN}@example.com`);
  const gone = await signUpApi("Missing Student", `dg-missing-${RUN}@example.com`);
  for (const [who, n] of [[rec, 6], [gone, 5]]) {
    const r = await sql(`insert into public.chronicle_state (user_id, data) values ('${who.id}', '${q(JSON.stringify({ journal: journalOf(n, "PRIVATE") }))}'::jsonb)`);
    check(r.ok, `couldn't store a snapshot: ${JSON.stringify(r.error)}`);
  }
  const reported = dgPackage({ agoMs: 3 * 3600_000 });
  let imported = null;

  await scenario("DG1. Data Guardian is Super Admin only, in the roles, the API and the database", async () => {
    check(permissionsFor("super_admin").includes("recovery.manage"), "Super Admin holds recovery.manage");
    for (const role of PLATFORM_ROLES.filter((r) => r !== "super_admin")) check(!permissionsFor(role).includes("recovery.manage"), `${role} holds recovery.manage`);
    const o = await api(owner.token, "GET", "/api/admin/data-guardian/overview");
    check(o.status === 200, `the overview: ${o.status} ${JSON.stringify(o.body)}`);
    const t = data(o).trust;
    check(t.manifestKeyConfigured && t.manifestKeyFingerprint === fingerprint(DG_MANIFEST), `the manifest key: ${JSON.stringify(t)}`);
    check(t.recoveryKeyConfigured && t.recoveryKeyFingerprint === fingerprint(DG_RECOVERY), "the recovery key");
    check(t.recoveryEnabled === true && t.massRecoveryEnabled === false && t.problems.length === 0, `the switches: ${JSON.stringify(t)}`);
    const routes = [
      ["GET", "/api/admin/data-guardian/overview"],
      ["GET", "/api/admin/data-guardian/backups"],
      ["GET", `/api/admin/data-guardian/account?q=${rec.id}`],
      ["POST", "/api/admin/data-guardian/import", {}],
      ["POST", "/api/admin/data-guardian/inventory", {}],
      ["POST", "/api/admin/data-guardian/recovery/prepare", {}],
      ["GET", "/api/admin/data-guardian/recoveries"],
      ["GET", "/api/admin/data-guardian/config"],
      ["PATCH", "/api/admin/data-guardian/config", { monitoringEnabled: true }],
    ];
    for (const [who, person] of [["an Admin", dgAdmin], ["a Moderator", dgMod], ["a student", s1]]) {
      for (const [method, path, body] of routes) {
        const r = await api(person.token, method, path, body);
        check(r.status === 403, `${who}: ${method} ${path} answered ${r.status}`);
      }
    }
    check((await api(null, "GET", "/api/admin/data-guardian/overview")).status === 401, "no session is 401");
    check((await api(owner.token, "PATCH", "/api/admin/data-guardian/config", { monitoringEnabled: true }, { origin: "https://evil.example" })).status === 403, "a cross-site change is refused");
    // Straight at the database through the Data API, as a browser could try, even as the Super Admin.
    for (const [fn, args] of [["platform_admin_dg_overview", { p_actor: owner.id }], ["platform_dg_health", {}], ["platform_admin_dg_update_config", { p_actor: owner.id, p_values: { monitoringEnabled: true } }]]) {
      const r = await rpcAs(owner.token, fn, args);
      check(r.status !== 200, `${fn} answered the Data API: ${JSON.stringify(r.body)}`);
    }
    for (const table of ["platform_dg_backups", "platform_dg_reports", "platform_dg_recoveries", "platform_dg_config"]) {
      const res = await fetch(`${MOCK}/rest/v1/${table}?select=*`, { headers: { apikey: ANON, authorization: `Bearer ${owner.token}` } });
      const text = await res.text();
      check(!res.ok || text.trim() === "[]", `${table} is readable through the Data API: ${res.status} ${text.slice(0, 200)}`);
    }
    const health = await dgHealth(owner);
    check(health.state === (health.missingSnapshots > 0 ? "recovery_required" : "not_configured"), `health before any backup: ${health.state}`);
  });

  await scenario("DG2. Signed status reports count only from the trusted key, once each, while fresh", async () => {
    const ok = await sendReport({ kind: "backup_succeeded", backupId: reported.id, manifestSha256: reported.digest, detail: { accounts: 3, uploadVerified: true } }, { pkg: reported });
    check(ok.status === 200 && ok.body?.data?.status === "recorded", `a signed success report: ${ok.status} ${JSON.stringify(ok.body)}`);
    const again = await ok.again();
    check(again.status === 200 && again.body?.data?.status === "duplicate", `a replayed report: ${JSON.stringify(again.body)}`);
    const forged = await sendReport({ kind: "backup_succeeded", backupId: reported.id, manifestSha256: reported.digest }, { pkg: reported, signer: DG_STRANGER });
    check(forged.status === 401, `another key's report: ${forged.status}`);
    const stale = await sendReport({ kind: "backup_failed", errorCode: "database_auth_failed", sentAt: new Date(Date.now() - 20 * 60_000).toISOString() });
    check(stale.status === 400, `a 20-minute-old report: ${stale.status}`);
    const test = dgPackage({ agoMs: 3 * 3600_000, label: "synthetic" });
    const synthetic = await sendReport({ kind: "backup_succeeded", backupId: test.id, manifestSha256: test.digest }, { pkg: test });
    check(synthetic.status === 400, `a synthetic test backup: ${synthetic.status}`);
    const listed = data(await api(owner.token, "GET", "/api/admin/data-guardian/backups")).items.map((b) => b.backupId);
    check(listed.includes(reported.id) && !listed.includes(test.id), `the history: ${listed}`);
    const b = data(await api(owner.token, "GET", `/api/admin/data-guardian/backup?id=${reported.id}`));
    check(b.uploadVerifiedAt && b.signatureVerifiedAt && !b.decryptionVerifiedAt, `the reported backup's steps: ${JSON.stringify(b)}`);
    check(b.commands.verify === `node bin/dg.mjs verify --backup ${reported.id} --identity "$HOME/DoOrDie-SecureKeys/recovery-pq.txt"`, `the verify command: ${b.commands.verify}`);
    const pending = await dgHealth(owner);
    check(pending.state === (pending.missingSnapshots > 0 ? "recovery_required" : "verification_pending"), `health after an unverified backup: ${pending.state}`);
    const failed = await sendReport({ kind: "backup_failed", errorCode: "database_auth_failed" });
    check(failed.status === 200, `a signed failure report: ${failed.status} ${JSON.stringify(failed.body)}`);
    const after = await dgHealth(owner);
    check(after.state === (after.missingSnapshots > 0 ? "recovery_required" : "failed") && after.issues.some((i) => i.code === "backup_failed"), `health after a failure: ${JSON.stringify(after)}`);
  });

  await scenario("DG3. Import backup verifies the three files in the browser and the signature on the server, and never says restored", async () => {
    // Made after DG2's failure report, as the next scheduled backup would be.
    imported = dgPackage({ agoMs: 0 });
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 960 } });
    const page = await ctx.newPage();
    const sent = [];
    page.on("request", (r) => r.url().endsWith("/api/admin/data-guardian/import") && sent.push(r.postData() ?? ""));
    await signInUi(page, owner.email, "/admin/data-guardian/import");
    await page.getByRole("heading", { name: "Data Guardian", level: 1 }).waitFor();
    const input = page.getByLabel("Backup files");

    // Two files only: the third is reported missing and nothing can be verified.
    await input.setInputFiles(imported.files.slice(1));
    await page.getByText("1 of 3 files still missing.").waitFor();
    check(await page.getByRole("button", { name: "Verify package" }).isDisabled(), "an incomplete package can be verified");

    // The encrypted file changed after it was made: refused in the browser, nothing sent.
    const corrupted = { ...imported.files[0], buffer: Buffer.concat([imported.files[0].buffer, Buffer.from("x")]) };
    await input.setInputFiles([corrupted]);
    await page.getByRole("button", { name: "Verify package" }).click();
    await page.getByText("Package refused").waitFor();
    await page.getByText(/It is incomplete or corrupted/).waitFor();
    check(sent.length === 0, "a corrupted package reached the server");
    await page.screenshot({ path: join(SHOTS, "dg-import-refused.png"), fullPage: true });

    // Signed by a key the server doesn't trust: refused by the server.
    await page.getByRole("button", { name: "Start over" }).click();
    const forged = dgPackage({ agoMs: 1000, signer: DG_STRANGER });
    await input.setInputFiles(forged.files);
    await page.getByRole("button", { name: "Verify package" }).click();
    await page.getByText(/isn't from the trusted Data Guardian key/).waitFor();
    check(sent.length === 1 && !sent[0].includes("synthetic encrypted payload"), "the encrypted file itself was uploaded");

    // The real package.
    await page.getByRole("button", { name: "Start over" }).click();
    await input.setInputFiles(imported.files);
    await page.getByRole("button", { name: "Verify package" }).click();
    await page.getByRole("heading", { name: "Encrypted package verified" }).waitFor();
    await page.getByText("Added to the backup history. No student data was decrypted or restored.").waitFor();
    await page.getByText(`node bin/dg.mjs verify --from "$HOME/DataGuardianCopies" --backup ${imported.id} --identity "$HOME/DoOrDie-SecureKeys/recovery-pq.txt"`).waitFor();
    check(!(await page.getByText(/\brestored successfully\b|\bdecrypted successfully\b/i).count()), "the page claims a restore or decryption");
    check(sent.length === 2 && !sent[1].includes("synthetic encrypted payload") && JSON.parse(sent[1]).observed.sha256 === sha256(imported.files[0].buffer), "the server got the measurements, not the file");
    await page.screenshot({ path: join(SHOTS, "dg-import-verified.png"), fullPage: true });

    // The same files again only refresh the checks.
    await page.getByRole("button", { name: "Start over" }).click();
    await input.setInputFiles(imported.files);
    await page.getByRole("button", { name: "Verify package" }).click();
    await page.getByText("Already in the history; its checks were refreshed.", { exact: false }).waitFor();
    await ctx.close();

    const b = data(await api(owner.token, "GET", `/api/admin/data-guardian/backup?id=${imported.id}`));
    check(b.packageVerifiedAt && b.signatureVerifiedAt && !b.decryptionVerifiedAt && !b.recoveryTestedAt, `the imported backup's steps: ${JSON.stringify(b)}`);
    // The owner's Mac reports a decryption and a recovery drill: the ladder completes, and health recovers from the earlier failure.
    for (const kind of ["decryption_verified", "recovery_tested"]) {
      const r = await sendReport({ kind, backupId: imported.id, manifestSha256: imported.digest, detail: { accounts: 3 } });
      check(r.status === 200 && r.body?.data?.status === "recorded", `${kind}: ${JSON.stringify(r.body)}`);
    }
    const health = await dgHealth(owner);
    check(health.state === (health.missingSnapshots > 0 ? "recovery_required" : "healthy"), `health after a verified, newer backup: ${JSON.stringify(health)}`);
    const audit = await auditRows("action like 'data_guardian.%'");
    check(audit.some((a) => a.action === "data_guardian.backup_imported" && a.actor_id === owner.id), `the import's audit entry: ${audit.map((a) => a.action)}`);
  });

  await scenario("DG4. Every Data Guardian page renders on a laptop and a phone, for a Super Admin", async () => {
    for (const [width, height, name] of [[1440, 960, "desktop"], [390, 844, "phone"]]) {
      const ctx = await browser.newContext({ viewport: { width, height }, ...(name === "phone" ? { isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : {}) });
      const page = await ctx.newPage();
      await signInUi(page, owner.email, "/admin/data-guardian");
      await page.getByRole("heading", { name: "Data Guardian", level: 1 }).waitFor();
      const sections = page.getByRole("navigation", { name: "Data Guardian" });
      for (const label of ["Overview", "Backup history", "Import backup", "Account recovery", "Mass recovery", "Emergency recovery", "Backup health", "Recovery audit", "Recovery settings"]) {
        const link = sections.getByRole("link", { name: label, exact: true });
        await link.click();
        await waitFor(`${label} to open`, async () => (await link.getAttribute("aria-current")) === "page");
        await page.waitForLoadState("networkidle");
        await notCrashed(page, label);
        await noErrorShown(page, `Data Guardian ${label}`);
        check(await fitsWidth(page), `Data Guardian ${label} spills sideways (${name})`);
        await page.screenshot({ path: join(SHOTS, `dg-${name}-${label.toLowerCase().replace(/\s+/g, "-")}.png`), fullPage: true });
      }
      await ctx.close();
    }
    // The overview and the emergency page say what they must.
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 960 } });
    const page = await ctx.newPage();
    await signInUi(page, owner.email, "/admin/data-guardian");
    await page.getByText(imported.id).first().waitFor();
    await page.goto(`${APP}/admin/data-guardian/emergency`);
    await page.getByText("ON CONFLICT (user_id) DO UPDATE SET role = 'super_admin';", { exact: false }).waitFor();
    check(!(await page.getByText(/master password|emergency login/i).filter({ hasNotText: "There is no" }).count()), "the emergency page offers a bypass");
    await page.goto(`${APP}/admin/data-guardian/history`);
    await page.getByRole("row", { name: new RegExp(imported.id) }).getByRole("button", { name: "Details" }).click();
    await page.getByRole("heading", { name: "Backup details" }).waitFor();
    await page.screenshot({ path: join(SHOTS, "dg-history-details.png"), fullPage: true });
    await ctx.close();
  });

  await scenario("DG5. Account recovery: a signed plan, a preview, a fresh sign-in, the UUID typed again, then the write read back and rolled back", async () => {
    const snapshot = { journal: journalOf(9, "RECOVERED") };
    const file = dgRecoveryFile(imported, rec.id, snapshot);
    const prepare = (token, body) => api(token, "POST", "/api/admin/data-guardian/recovery/prepare", { reason: "Journal entries lost in the e2e incident", ...body });
    // Refusals first, through the API.
    const tampered = await prepare(owner.token, { file: dgRecoveryFile(imported, rec.id, snapshot, { tamper: true }).text });
    check(tampered.status === 400 && tampered.body.code === "tampered", `a changed snapshot: ${JSON.stringify(tampered.body)}`);
    const wrongKey = await prepare(owner.token, { file: dgRecoveryFile(imported, rec.id, snapshot, { signer: DG_MANIFEST }).text });
    check(wrongKey.status === 400 && wrongKey.body.code === "untrusted", `a plan signed with the manifest key: ${JSON.stringify(wrongKey.body)}`);
    const elsewhere = await prepare(owner.token, { file: file.text, expectedAccount: gone.id });
    check(elsewhere.status === 400 && elsewhere.body.code === "wrong_account", `a file for another account: ${JSON.stringify(elsewhere.body)}`);
    const nobody = await prepare(owner.token, { file: dgRecoveryFile(imported, randomUUID(), snapshot).text });
    check(nobody.status === 409 && nobody.body.code === "identity_missing", `an account that doesn't exist: ${JSON.stringify(nobody.body)}`);
    const unknownBackup = await prepare(owner.token, { file: dgRecoveryFile({ ...dgPackage(), digest: imported.digest }, rec.id, snapshot).text });
    check(unknownBackup.status === 400, `a backup not in the history: ${JSON.stringify(unknownBackup.body)}`);
    const versionBefore = Number((await sql(`select version from public.chronicle_state where user_id = '${rec.id}'`)).rows[0].version);

    const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
    const page = await ctx.newPage();
    await signInUi(page, owner.email, "/admin/data-guardian/account");
    await page.getByRole("heading", { name: "Data Guardian", level: 1 }).waitFor();
    await page.getByLabel("Exact account UUID or email").fill(rec.email);
    await page.getByRole("button", { name: "Find" }).click();
    await page.getByText(rec.id, { exact: true }).first().waitFor();
    await page.getByRole("button", { name: "This is the account" }).click();
    await page.getByRole("radio", { name: new RegExp(imported.id) }).check();
    await page.getByText(`--account ${rec.id} --out "$HOME/DataGuardianRecovery"`, { exact: false }).waitFor();
    await page.getByRole("button", { name: "I have the recovery file" }).click();
    // A file for a different account is refused before anything is sent.
    await page.locator('input[type="file"]').setInputFiles(dgRecoveryFile(imported, gone.id, snapshot).upload);
    await page.getByText("This recovery file is for a different account than the one selected. Nothing was sent.").waitFor();
    await page.locator('input[type="file"]').setInputFiles(file.upload);
    await page.getByText("Layout, account and backup match.", { exact: false }).waitFor();
    await page.getByLabel("Recovery reason").fill("Journal entries lost in the e2e incident");
    await page.getByLabel(/^Incident id/).fill("INC-E2E-001");
    await page.getByRole("button", { name: "Validate and preview (dry run)" }).click();
    await page.getByRole("heading", { name: "4. Preview the changes" }).waitFor();
    await page.getByRole("row", { name: /Journal entries\s+6\s+9\s+\+3/ }).waitFor();
    check(!(await page.getByText(/PRIVATE-JOURNAL-TEXT|RECOVERED-JOURNAL-TEXT/).count()), "the preview shows journal text");
    check(await journalCount(rec.id) === 6, "the preview changed the account");
    await page.screenshot({ path: join(SHOTS, "dg-account-preview.png"), fullPage: true });
    await page.getByRole("button", { name: "Continue to approval" }).click();
    const go = page.getByRole("button", { name: "Recover this account", exact: true });
    check(await go.isDisabled(), "approval is possible before the sign-in and the UUID");
    await page.getByLabel(`Password for ${owner.email}`).fill(PASSWORD);
    await page.getByRole("button", { name: "Confirm it's you" }).click();
    await page.getByText("Identity confirmed. Approve within ten minutes.").waitFor();
    await page.getByLabel("Type the account's UUID to confirm the target").fill(rec.id.slice(0, 30));
    check(await go.isDisabled(), "a partly typed UUID approves");
    await page.getByLabel("Type the account's UUID to confirm the target").fill(rec.id);
    await page.screenshot({ path: join(SHOTS, "dg-account-approve.png"), fullPage: true });
    await go.click();
    await page.getByRole("heading", { name: "Recovered and read back" }).waitFor();
    await page.getByText("Identical", { exact: true }).waitFor();
    await page.screenshot({ path: join(SHOTS, "dg-account-recovered.png"), fullPage: true });

    // What the database did: the write, the copy kept first, the sync event, an audit entry without content.
    check(await journalCount(rec.id) === 9, "the recovery didn't write the backup's snapshot");
    const row = (await sql(`select version, data::text as data from public.chronicle_state where user_id = '${rec.id}'`)).rows[0];
    check(Number(row.version) === versionBefore + 1, `the version went ${versionBefore} → ${row.version}`);
    // jsonb keeps its own key order, so compare the values.
    check(isDeepStrictEqual(JSON.parse(row.data), snapshot), "the recovered snapshot isn't exactly the backup's");
    const copy = (await sql(`select jsonb_array_length(data -> 'journal') as n from public.chronicle_state_history where user_id = '${rec.id}' and reason = 'before_restore' order by id desc limit 1`)).rows[0];
    check(Number(copy?.n) === 6, "the pre-restore copy wasn't kept");
    check((await sql(`select 1 from public.chronicle_sync_events where user_id = '${rec.id}' and event = 'restored' and detail ->> 'source' = 'data_guardian'`)).rows.length === 1, "no 'restored' sync event");
    const recRows = (await sql(`select row_to_json(r)::text as t from public.platform_dg_recoveries r where target_user = '${rec.id}'`)).rows;
    const audit = await auditRows(`action like 'data_guardian.recovery%' and target_id = '${rec.id}'`);
    check(audit.some((a) => a.action === "data_guardian.recovery_executed") && audit.some((a) => a.action === "data_guardian.recovery_planned"), `audit: ${audit.map((a) => a.action)}`);
    for (const t of [...recRows.map((r) => r.t), ...audit.map((a) => a.metadata)]) check(!/JOURNAL-TEXT/.test(t), `content leaked into a recovery record: ${t.slice(0, 200)}`);

    // The same plan can't be used twice.
    const replay = await prepare(owner.token, { file: file.text });
    check(replay.status === 409, `a reused plan: ${replay.status} ${JSON.stringify(replay.body)}`);
    const id = data(await api(owner.token, "GET", `/api/admin/data-guardian/recovery/by-plan?plan=${file.plan.planId}`)).id;
    const twice = await api(await freshToken(owner), "POST", `/api/admin/data-guardian/recovery/${id}/execute`, { file: file.text, confirmAccount: rec.id });
    check(twice.status === 200 && data(twice).status === "already_executed" && await journalCount(rec.id) === 9, `executing again: ${JSON.stringify(twice.body)}`);

    // Rollback from Recovery audit, under the same checks.
    await page.getByRole("navigation", { name: "Data Guardian" }).getByRole("link", { name: "Recovery audit", exact: true }).click();
    await page.getByRole("button", { name: "Roll back" }).first().click();
    const dialog = page.getByRole("dialog", { name: "Roll back this recovery?" });
    await dialog.waitFor();
    await dialog.getByLabel("Reason", { exact: true }).fill("Undoing the e2e recovery drill");
    await dialog.getByLabel(`Password for ${owner.email}`).fill(PASSWORD);
    await dialog.getByRole("button", { name: "Confirm it's you" }).click();
    await dialog.getByText("Identity confirmed.", { exact: false }).waitFor();
    await dialog.getByRole("button", { name: "Roll back", exact: true }).click();
    await dialog.getByText(/Rolled back and read back \(version \d+\)/).waitFor();
    await page.screenshot({ path: join(SHOTS, "dg-audit-rolled-back.png"), fullPage: true });
    check(await journalCount(rec.id) === 6, "the rollback didn't restore the pre-recovery data");
    check((await auditRows(`action = 'data_guardian.recovery_rolled_back' and target_id = '${rec.id}'`)).length === 1, "no rollback audit entry");
    await ctx.close();
  });

  await scenario("DG6. A missing snapshot: health says so, Mass recovery finds it and previews, its execution stays off, and one account is restored on its own", async () => {
    check((await sql(`delete from public.chronicle_state where user_id = '${gone.id}'`)).ok, "the incident");
    const health = await dgHealth(owner);
    check(health.state === "recovery_required" && health.missingSnapshots >= 1, `health with a missing snapshot: ${JSON.stringify(health)}`);
    const snapshot = { journal: journalOf(5, "RECOVERED") };
    const missing = dgRecoveryFile(imported, gone.id, snapshot, { operation: "restore_missing" });
    const replace = dgRecoveryFile(imported, rec.id, { journal: journalOf(2, "RECOVERED") });

    const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
    const page = await ctx.newPage();
    await signInUi(page, owner.email, "/admin/data-guardian");
    await page.getByText("Recovery required").first().waitFor();
    await page.screenshot({ path: join(SHOTS, "dg-overview-recovery-required.png"), fullPage: true });
    await page.getByRole("navigation", { name: "Data Guardian" }).getByRole("link", { name: "Mass recovery", exact: true }).click();
    await page.getByText("Mass recovery execution is off on this server").waitFor();
    await page.getByRole("button", { name: "Scan the database" }).click();
    await page.getByText(gone.id).first().waitFor();
    await page.getByLabel(/^Incident id/).fill("INC-E2E-002");
    await page.getByLabel("Reason", { exact: true }).fill("Snapshot deleted in the e2e incident");
    await page.locator('input[type="file"][multiple]').setInputFiles([missing.upload, replace.upload]);
    await page.getByText(/skipped · Replaces existing data/).waitFor();
    await page.getByRole("button", { name: "Dry run (preview each)" }).click();
    await page.getByText("previewed · 5 journal entries would return").waitFor();
    check(!(await page.getByRole("button", { name: "Restore missing snapshots" }).count()), "mass execution is offered while switched off");
    await page.screenshot({ path: join(SHOTS, "dg-mass-dry-run.png"), fullPage: true });
    await ctx.close();
    check((await sql(`select count(*)::int as n from public.chronicle_state where user_id = '${gone.id}'`)).rows[0].n === 0, "the dry run wrote a snapshot");

    const id = data(await api(owner.token, "GET", `/api/admin/data-guardian/recovery/by-plan?plan=${missing.plan.planId}`)).id;
    const token = await freshToken(owner);
    const batch = await api(token, "POST", `/api/admin/data-guardian/recovery/${id}/execute`, { file: missing.text, confirmAccount: gone.id, batch: true });
    check(batch.status === 409 && batch.body.code === "mass_recovery_disabled", `a batch execution while switched off: ${JSON.stringify(batch.body)}`);
    const stale = await api(owner.token, "POST", `/api/admin/data-guardian/recovery/${id}/execute`, { file: missing.text, confirmAccount: gone.id });
    // The owner's first token is from sign-up: older than ten minutes in a full run, fresh in a short one.
    check(stale.status === 401 || stale.status === 200, `an execution without a recent sign-in: ${stale.status}`);
    if (stale.status === 401) {
      check(stale.body.code === "reauthenticate", "the refusal names re-authentication");
      const one = await api(token, "POST", `/api/admin/data-guardian/recovery/${id}/execute`, { file: missing.text, confirmAccount: gone.id });
      check(one.status === 200 && data(one).status === "restored", `restoring one missing snapshot: ${JSON.stringify(one.body)}`);
    } else {
      check(data(stale).status === "restored", `restoring one missing snapshot: ${JSON.stringify(stale.body)}`);
    }
    check(await journalCount(gone.id) === 5, "the missing snapshot didn't come back");
    const after = await dgHealth(owner);
    check(after.state !== "recovery_required" || after.missingSnapshots > 0, `health after the restore: ${JSON.stringify(after)}`);
  });

  await scenario("DG7. Admins and Moderators have no Data Guardian: no menu item, the page refuses, and nothing is asked for", async () => {
    for (const [person, role] of [[dgAdmin, "Admin"], [dgMod, "Moderator"]]) {
      const page = await (await browser.newContext()).newPage();
      const asked = [];
      page.on("request", (r) => r.url().includes("/api/admin/data-guardian") && asked.push(new URL(r.url()).pathname));
      await signInUi(page, person.email, "/admin/data-guardian/account");
      await page.getByRole("heading", { name: "Data Guardian isn't part of your role" }).waitFor();
      const links = await page.getByRole("navigation", { name: "Admin Center" }).getByRole("link").evaluateAll((nodes) => nodes.map((n) => n.getAttribute("aria-label") ?? n.textContent));
      check(!links.some((l) => /Data Guardian/.test(l ?? "")), `${role}'s navigation: ${links}`);
      check(asked.length === 0, `${role}'s page asked for Data Guardian data: ${asked}`);
      await page.screenshot({ path: join(SHOTS, `dg-no-access-${role.toLowerCase()}.png`) });
      await page.close();
    }
  });

  await scenario("DG8. Restore from file: another account's recovery file is refused, the student's own export restores and is confirmed by the cloud", async () => {
    const student = await signUpApi("Restoring Student", `dg-restore-${RUN}@example.com`);
    await giveUsage(student);
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const page = await ctx.newPage();
    await signInUi(page, student.email);
    await page.waitForURL((u) => !u.pathname.startsWith("/login"));
    await intoApp(page, student);
    await page.goto(`${APP}/settings`);
    await page.getByRole("button", { name: "Restore from file" }).waitFor();
    await page.waitForLoadState("networkidle");
    const versionOf = async () => Number((await sql(`select version from public.chronicle_state where user_id = '${student.id}'`)).rows[0].version);
    const before = await versionOf();
    const input = page.locator('input[type="file"][accept="application/json,.json"]');
    check((await input.count()) === 1, "one restore input in Settings");

    // A Data Guardian file for someone else.
    await input.setInputFiles({ name: "other.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify({ app: "the-upsc-chronicle", schemaVersion: 19, exportedAt: new Date().toISOString(), account: { id: rec.id }, dataGuardian: { backupId: imported.id, snapshotVersion: 3 }, data: { journal: journalOf(9, "RECOVERED") } })) });
    await page.getByRole("alert").filter({ hasText: "This recovery file belongs to a different account." }).waitFor();
    // A file from a newer app version.
    await input.setInputFiles({ name: "newer.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify({ app: "the-upsc-chronicle", schemaVersion: 99, exportedAt: new Date().toISOString(), account: { id: student.id }, data: { journal: [] } })) });
    await page.getByRole("alert").filter({ hasText: "This file comes from a newer version of DoOrDie." }).waitFor();
    await page.screenshot({ path: join(SHOTS, "dg-student-restore-refused.png") });
    check((await versionOf()) === before, "a refused file changed the account");

    // The student's own export, with three more journal entries: restored, then read back from the cloud.
    const current = JSON.parse((await sql(`select data::text as d from public.chronicle_state where user_id = '${student.id}'`)).rows[0].d);
    const own = { ...current, journal: [...(current.journal ?? []), ...journalOf(3, "EXPORTED")] };
    await input.setInputFiles({ name: "mine.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify({ app: "the-upsc-chronicle", schemaVersion: 19, exportedAt: new Date().toISOString(), account: { id: student.id }, data: own })) });
    const dialog = page.getByRole("alertdialog").or(page.getByRole("dialog")).filter({ hasText: "Restore this backup?" });
    await dialog.waitFor({ timeout: 8000 }).catch(async (e) => {
      const said = await page.getByRole("alert").allInnerTexts();
      throw new Error(`no confirmation for the student's own file; on screen: ${said.join(" | ")}\n${e.message}`);
    });
    await dialog.getByRole("button", { name: "Restore backup" }).click();
    await page.getByText(/Restored and confirmed in the cloud \(version \d+\)/).waitFor({ timeout: 30_000 });
    check((await versionOf()) > before && (await journalCount(student.id)) === own.journal.length, "the restore didn't reach the cloud");
    const copies = await page.evaluate((id) => JSON.parse(localStorage.getItem(`upsc-chronicle-safety:${id}`) ?? "[]"), student.id);
    check(copies.some((c) => c.reason === "before_restore_file"), "no local safety copy was kept before restoring");
    await page.screenshot({ path: join(SHOTS, "dg-student-restore-confirmed.png") });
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
  // The mock's database starts empty every run, so answers Next stored from an
  // earlier run (published reviews, changelog entries) would be wrong here.
  rmSync(join(root, ".next", "cache", "fetch-cache"), { recursive: true, force: true });
  await start(process.execPath, ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", "3100"], "Ready");
  const browser = await chromium.launch();
  // Keep the first-use interactive walkthroughs from opening by themselves
  // during the run, as the accounts suite does: here they'd stand over the
  // pages and forms the test drives. A test-only seam the walkthrough
  // provider reads; real users never set it.
  const openContext = browser.newContext.bind(browser);
  browser.newContext = async (...args) => {
    const ctx = await openContext(...args);
    await ctx.addInitScript(() => {
      try {
        localStorage.setItem("doordie:walkthrough:auto", "off");
      } catch {
        // Storage blocked; passTourIfShown still closes one.
      }
    });
    return ctx;
  };
  try {
    const people = {
      owner: await signUpApi("Platform Owner", "owner@example.com"),
      admin: await signUpApi("Team Admin", "admin@example.com"),
      mod: await signUpApi("Team Moderator", "moderator@example.com"),
      s1: await signUpApi("Student One", "student.one@example.com"),
      s2: await signUpApi("Student Two", "student.two@example.com"),
      s3: await signUpApi("Student Three", "student.three@example.com"),
      s4: await signUpApi("Student Four", "student.four@example.com"),
      s5: await signUpApi("Student Five", "student.five@example.com"),
      s6: await signUpApi("Student Six", "student.six@example.com"),
    };
    if (process.argv.includes("--web-release-only")) {
      check((await sql(bootstrapSql(people.owner.id))).ok, "the owner's role");
      check((await api(people.owner.token, "POST", "/api/admin/access", { email: people.mod.email, role: "moderator" })).status === 200, "the Moderator's role");
      await webReleaseScenarios(browser, people);
      console.log(`\nAll ${passed} scenarios passed. Screenshots: ${SHOTS}`);
      return;
    }
    if (process.argv.includes("--data-guardian-only")) {
      check((await sql(bootstrapSql(people.owner.id))).ok, "the owner's role");
      await dataGuardianScenarios(browser, people);
      console.log(`\nAll ${passed} scenarios passed. Screenshots: ${SHOTS}`);
      return;
    }
    if (process.argv.includes("--refresh-only")) {
      check((await sql(bootstrapSql(people.owner.id))).ok, "the owner's role");
      check((await api(people.owner.token, "POST", "/api/admin/access", { email: people.mod.email, role: "moderator" })).status === 200, "the Moderator's role");
      await refreshScenarios(browser, people);
      console.log(`\nAll ${passed} scenarios passed. Screenshots: ${SHOTS}`);
      return;
    }
    if (process.argv.includes("--help-only")) {
      check((await sql(bootstrapSql(people.owner.id))).ok, "the owner's role");
      check((await api(people.owner.token, "POST", "/api/admin/access", { email: people.mod.email, role: "moderator" })).status === 200, "the Moderator's role");
    } else {
      if (process.argv.includes("--trust-only")) {
        check((await sql(bootstrapSql(people.owner.id))).ok, "the owner's role");
        await giveUsage(people.s6);
      } else {
        await apiScenarios(people);
        await browserScenarios(browser, people);
      }
      await trustBrowserScenarios(browser, people);
    }
    await helpScenarios(browser, people);
    if (!process.argv.includes("--trust-only") && !process.argv.includes("--help-only")) {
      await liveBrowserScenarios(browser, people);
      await refreshScenarios(browser, people);
      await webReleaseScenarios(browser, people);
      await dataGuardianScenarios(browser, people);
    }
    console.log(`\nAll ${passed} scenarios passed. Screenshots: ${SHOTS}`);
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
