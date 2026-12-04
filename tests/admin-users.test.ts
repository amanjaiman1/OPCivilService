import { test } from "node:test";
import assert from "node:assert/strict";
import { handleAdminRequest, type AdminDeps } from "@/lib/platform/server/admin-api";
import { PlatformError } from "@/lib/platform/server/errors";
import { permissionsFor, type PlatformRole } from "@/lib/platform/roles";
import { legacyFilterFor, parseUserQuery } from "@/lib/platform/validate";
import {
  DEFAULT_VIEW,
  activeFilters,
  agoLabel,
  dayStart,
  isDefaultView,
  pickFilter,
  rangeLabel,
  rangeProblem,
  usersApiPath,
  validDay,
  viewFromParams,
  viewToParams,
  withoutFilter,
  type UserView,
} from "@/lib/platform/user-directory";
import type { UserPage } from "@/lib/platform/types";

/* Admin → Users (Project PULSE) without a network or a database: what the
   API accepts, what it asks the database for, how it falls back before the
   migration has run, and the page's own address and wording. The ordering
   and filtering themselves are proven in the database by
   supabase/tests/admin_users_activity.sql, and end to end, in a browser,
   by tests/e2e/admin-users.e2e.mjs. */

const parse = (q: string) => parseUserQuery(new URLSearchParams(q));
const value = (q: string) => {
  const p = parse(q);
  assert.ok(p.ok, `${q}: ${p.ok ? "" : p.error}`);
  return p.value;
};
const refused = (q: string, why: RegExp) => {
  const p = parse(q);
  assert.ok(!p.ok, `${q} was accepted`);
  assert.match(p.error, why);
};

test("an empty query is everyone, last active first, a page of 25", () => {
  assert.deepEqual(value(""), {
    search: null,
    activity: "all",
    status: "all",
    role: "all",
    joined: "any",
    joinedAfter: null,
    joinedBefore: null,
    sort: "active",
    limit: 25,
    offset: 0,
  });
});

test("every group takes its own values, and they combine", () => {
  const q = value("q=%20Ada%40&activity=inactive_30d&status=unconfirmed&role=moderator&joined=7d&sort=email_desc&limit=10&offset=20");
  assert.equal(q.search, "Ada@");
  assert.equal(q.activity, "inactive_30d");
  assert.equal(q.status, "unconfirmed");
  assert.equal(q.role, "moderator");
  assert.equal(q.joined, "7d");
  assert.equal(q.sort, "email_desc");
  assert.equal(q.limit, 10);
  assert.equal(q.offset, 20);
  for (const a of ["all", "online", "24h", "7d", "30d", "inactive_7d", "inactive_30d", "none"]) assert.equal(value(`activity=${a}`).activity, a);
  for (const s of ["all", "enabled", "suspended", "confirmed", "unconfirmed"]) assert.equal(value(`status=${s}`).status, s);
  for (const r of ["all", "student", "staff", "super_admin", "admin", "moderator"]) assert.equal(value(`role=${r}`).role, r);
  for (const s of ["active", "inactive", "newest", "oldest", "email", "email_desc"]) assert.equal(value(`sort=${s}`).sort, s);
});

test("anything else is refused before the database is asked", () => {
  refused("activity=recent", /activity/);
  refused("status=banned", /status/);
  refused("role=owner", /role/i);
  refused("joined=90d", /registration/i);
  refused("sort=created_at;drop", /order/i);
  refused("filter=everyone", /filter/);
  refused("joined=range", /start, an end or both/);
  refused("joined=range&joinedAfter=2026-12-01T00:00:00.000Z&joinedBefore=2026-11-01T00:00:00.000Z", /start before it ends/);
  refused("joined=range&joinedAfter=2026-12-01T00:00:00.000Z&joinedBefore=2026-12-01T00:00:00.000Z", /start before it ends/);
  refused("joined=range&joinedAfter=yesterday", /ISO/);
  refused("joined=range&joinedAfter=2026-11-01", /ISO/);
  refused("joinedAfter=2026-11-01T00:00:00Z", /joined=range only/);
  // Page sizes are kept in bounds, as everywhere in the Admin API.
  assert.equal(value("limit=5000").limit, 100);
  assert.equal(value("offset=-3").offset, 0);
});

test("a custom range goes on as instants, and either end may be open", () => {
  const q = value("joined=range&joinedAfter=2026-11-01T00:00:00%2B05:30&joinedBefore=2026-12-01T00:00:00Z");
  assert.equal(q.joinedAfter, "2026-10-31T18:30:00.000Z");
  assert.equal(q.joinedBefore, "2026-12-01T00:00:00.000Z");
  assert.equal(value("joined=range&joinedBefore=2026-12-01T00:00:00Z").joinedAfter, null);
});

test("the previous version's filter still works, as one option of one group, and can't contradict it", () => {
  assert.equal(value("filter=suspended").status, "suspended");
  assert.equal(value("filter=unconfirmed").status, "unconfirmed");
  assert.equal(value("filter=staff").role, "staff");
  assert.equal(value("filter=recent").joined, "30d");
  assert.equal(value("filter=all&status=enabled").status, "enabled");
  // The same thing twice is fine; another group alongside combines.
  assert.equal(value("filter=staff&role=staff").role, "staff");
  const both = value("filter=recent&activity=online&status=enabled");
  assert.deepEqual([both.joined, both.activity, both.status], ["30d", "online", "enabled"]);
  refused("filter=suspended&status=enabled", /either filter or status/);
  refused("filter=staff&role=student", /either filter or role/);
  refused("filter=recent&joined=7d", /either filter or joined/);
});

test("the fallback serves only what the previous version could: one filter, no activity", () => {
  const f = (q: string) => legacyFilterFor(value(q));
  assert.equal(f(""), "all");
  assert.equal(f("status=suspended"), "suspended");
  assert.equal(f("status=unconfirmed"), "unconfirmed");
  assert.equal(f("role=staff"), "staff");
  assert.equal(f("joined=30d"), "recent");
  assert.equal(f("sort=email"), "all", "an order isn't a filter: the fallback says which order it used");
  for (const q of ["activity=online", "status=enabled", "status=confirmed", "role=student", "role=admin", "joined=7d", "status=suspended&role=staff", "joined=range&joinedAfter=2026-11-01T00:00:00Z"]) {
    assert.equal(f(q), null, q);
  }
});

/* ── the route ───────────────────────────────────────────────── */

const ADMIN = "0b000000-0000-4000-8000-000000000002";
const MOD = "0c000000-0000-4000-8000-000000000003";
const STUDENT = "0d000000-0000-4000-8000-000000000004";
const A = "1a000000-0000-4000-8000-000000000001";
const B = "1b000000-0000-4000-8000-000000000002";
const ROLE: Record<string, PlatformRole> = { [ADMIN]: "admin", [MOD]: "moderator" };
const TOKEN: Record<string, string> = { "t-admin": ADMIN, "t-mod": MOD, "t-student": STUDENT };

const presence = {
  openedAt: "2026-12-04T09:00:00.000Z",
  seenAt: "2026-12-04T09:20:00.000Z",
  leftAt: null,
  online: true,
  onlineUntil: "2026-12-04T09:22:30.000Z",
  checkedAt: "2026-12-04T09:20:30.000Z",
};
const brief = (id: string, extra: Record<string, unknown> = {}) => ({
  id,
  email: `${id.slice(0, 2)}@example.com`,
  createdAt: "2026-11-01T00:00:00.000Z",
  lastSignInAt: null,
  emailConfirmedAt: "2026-11-01T00:00:00.000Z",
  bannedUntil: null,
  suspended: false,
  role: null,
  ...extra,
});

type Rpc = (fn: string, args: Record<string, unknown>) => unknown;
function fake(rpc: Rpc) {
  const calls: { fn: string; args: Record<string, unknown> }[] = [];
  const deps: AdminDeps = {
    verify: async (token) => (TOKEN[token] ? { id: TOKEN[token], email: `${token}@example.com` } : null),
    whoami: async (id) => (ROLE[id] ? { role: ROLE[id], permissions: permissionsFor(ROLE[id]) } : null),
    rpc: async <T>(fn: string, args: Record<string, unknown>) => {
      calls.push({ fn, args });
      return (await rpc(fn, args)) as T;
    },
    setBan: async () => {},
    signScreenshot: async () => null,
    revalidate: () => {},
    allowMutation: () => true,
  } as AdminDeps;
  return { deps, calls };
}

async function get(deps: AdminDeps, path: string, token = "t-admin") {
  const request = new Request(`https://doordie.example/api/admin/${path}`, { headers: { authorization: `Bearer ${token}` } });
  const res = await handleAdminRequest(request, path.split("?")[0].split("/"), deps);
  return { status: res.status, body: (await res.json()) as { data?: UserPage; error?: string; code?: string } };
}

const PULSE_ANSWER = {
  total: 2,
  limit: 25,
  offset: 0,
  items: [brief(A, { presence }), brief(B, { presence: null })],
  sort: "active",
  summary: { total: 9, online: 1, active24h: 3, inactive30d: 2, noActivity: 4 },
  checkedAt: "2026-12-04T09:20:30.000Z",
  nextExpiryAt: "2026-12-04T09:22:30.000Z",
};

test("one call to the database for a page: ordered, filtered, counted and with each visit", async () => {
  const { deps, calls } = fake(() => PULSE_ANSWER);
  const res = await get(deps, "users?q=ex&activity=24h&status=enabled&role=student&joined=range&joinedAfter=2026-11-01T00:00:00Z&sort=inactive&limit=10&offset=10");
  assert.equal(res.status, 200);
  assert.deepEqual(
    calls.map((c) => c.fn),
    ["platform_admin_users_page"],
    "no second lookup for the page's visits, and nothing per account",
  );
  assert.deepEqual(calls[0].args, {
    p_actor: ADMIN,
    p_search: "ex",
    p_activity: "24h",
    p_status: "enabled",
    p_role: "student",
    p_joined: "range",
    p_joined_after: "2026-11-01T00:00:00.000Z",
    p_joined_before: null,
    p_sort: "inactive",
    p_limit: 10,
    p_offset: 10,
  });
  const page = res.body.data!;
  assert.equal(page.visits, "ok");
  assert.deepEqual(page.directory, {
    state: "ok",
    sort: "active",
    summary: PULSE_ANSWER.summary,
    checkedAt: PULSE_ANSWER.checkedAt,
    nextExpiryAt: PULSE_ANSWER.nextExpiryAt,
  });
  assert.deepEqual(page.items[0].presence, presence);
  assert.equal(page.items[1].presence, null, "no recorded activity stays null, never an invented visit");
});

test("only users.read reaches it: no token, a student and a Moderator are refused before the database is asked", async () => {
  const { deps, calls } = fake(() => PULSE_ANSWER);
  const none = await handleAdminRequest(new Request("https://doordie.example/api/admin/users"), ["users"], deps);
  assert.equal(none.status, 401);
  assert.equal((await get(deps, "users", "t-student")).status, 403);
  assert.equal((await get(deps, "users?activity=online", "t-mod")).status, 403);
  assert.equal((await get(deps, "users", "forged")).status, 401);
  assert.equal(calls.length, 0);
  // A bad parameter is a 400, still before the database.
  assert.equal((await get(deps, "users?sort=password")).status, 400);
  assert.equal(calls.length, 0);
});

test("a refusal from the database is passed on, never turned into the fallback", async () => {
  const { deps, calls } = fake(() => {
    throw new PlatformError(403, "forbidden", "Your role doesn't include this.");
  });
  const res = await get(deps, "users");
  assert.equal(res.status, 403);
  assert.deepEqual(calls.map((c) => c.fn), ["platform_admin_users_page"]);
});

const legacyDb = (failWith: PlatformError) => (fn: string, args: Record<string, unknown>) => {
  if (fn === "platform_admin_users_page") throw failWith;
  if (fn === "platform_admin_list_users") {
    return args.p_limit === 1 ? { total: 40, limit: 1, offset: 0, items: [brief(A)] } : { total: 2, limit: 25, offset: 0, items: [brief(B), brief(A)] };
  }
  if (fn === "platform_admin_presence") return { [A]: presence };
  throw new Error(`unexpected ${fn}`);
};
const NOT_MIGRATED = new PlatformError(503, "not_migrated", "The Admin Center's database update hasn't been applied to this project yet.");

test("before the migration: the previous list, newest first, said so, with visits and the total only", async () => {
  const { deps, calls } = fake(legacyDb(NOT_MIGRATED));
  const res = await get(deps, "users");
  assert.equal(res.status, 200);
  const page = res.body.data!;
  assert.deepEqual(calls.map((c) => c.fn), ["platform_admin_users_page", "platform_admin_list_users", "platform_admin_presence"]);
  assert.equal(calls[1].args.p_filter, "all");
  assert.equal(page.directory?.state, "not_set_up");
  assert.equal(page.directory?.sort, "newest", "the order actually used, whatever was asked");
  assert.deepEqual(page.directory?.summary, { total: 2, online: null, active24h: null, inactive30d: null, noActivity: null }, "unknown, never zero");
  assert.equal(page.directory?.nextExpiryAt, null);
  assert.deepEqual(page.items.map((u) => [u.id, Boolean(u.presence)]), [[B, false], [A, true]]);
  assert.equal(page.visits, "ok");
});

test("before the migration: a filter the previous list has still works, and the overview counts everyone", async () => {
  const { deps, calls } = fake(legacyDb(NOT_MIGRATED));
  const page = (await get(deps, "users?status=suspended&q=ex")).body.data!;
  assert.equal(calls[1].args.p_filter, "suspended");
  assert.equal(calls[1].args.p_search, "ex");
  assert.equal(calls[3].fn, "platform_admin_list_users");
  assert.deepEqual([calls[3].args.p_filter, calls[3].args.p_search, calls[3].args.p_limit], ["all", null, 1]);
  assert.equal(page.directory?.summary?.total, 40);
});

test("before the migration: a filter it doesn't have is refused plainly, never dropped quietly", async () => {
  const { deps, calls } = fake(legacyDb(NOT_MIGRATED));
  const res = await get(deps, "users?activity=online");
  assert.equal(res.status, 503);
  assert.equal(res.body.code, "not_migrated");
  assert.match(res.body.error ?? "", /20261229120000_admin_users_activity\.sql/);
  assert.deepEqual(calls.map((c) => c.fn), ["platform_admin_users_page"]);
  assert.equal((await get(deps, "users?status=suspended&role=staff")).status, 503, "two filters at once");
});

test("if the activity query fails just now, the fallback says it failed, and an outage still fails", async () => {
  const { deps } = fake(legacyDb(new PlatformError(500, "server", "Something went wrong on the server. Try again.")));
  const page = (await get(deps, "users")).body.data!;
  assert.equal(page.directory?.state, "failed");
  const down = fake(() => {
    throw new PlatformError(500, "server", "Something went wrong on the server. Try again.");
  });
  assert.equal((await get(down.deps, "users")).status, 500);
});

test("one account's details are as before: the account, then its visit", async () => {
  const { deps, calls } = fake((fn) => (fn === "platform_admin_get_user" ? { ...brief(A), history: [], feedbackCount: 0, reviewStatus: null } : { [A]: presence }));
  const res = await get(deps, `users/${A}`);
  assert.equal(res.status, 200);
  assert.deepEqual(calls.map((c) => c.fn), ["platform_admin_get_user", "platform_admin_presence"]);
});

/* ── the page's address and words ─────────────────────────────── */

const view = (over: Partial<UserView>): UserView => ({ ...DEFAULT_VIEW, ...over });

test("opening Users is everyone, last active first; old links still open what they meant", () => {
  assert.deepEqual(viewFromParams(new URLSearchParams("")), DEFAULT_VIEW);
  assert.ok(isDefaultView(DEFAULT_VIEW));
  assert.equal(viewFromParams(new URLSearchParams("filter=recent")).joined, "30d");
  assert.equal(viewFromParams(new URLSearchParams("filter=suspended")).status, "suspended");
  assert.equal(viewFromParams(new URLSearchParams("filter=staff")).role, "staff");
  // An account link opens Users as usual (the page opens the account itself).
  assert.deepEqual(viewFromParams(new URLSearchParams(`id=${A}`)), DEFAULT_VIEW);
  // Anything unknown is left at the default rather than breaking the page.
  assert.deepEqual(viewFromParams(new URLSearchParams("activity=soon&sort=random&role=x&joined=range&from=2026-02-30")), DEFAULT_VIEW);
});

test("the page's address keeps only what differs, and reads back the same", () => {
  const v = view({ q: "ada", activity: "online", status: "enabled", role: "admin", joined: "range", from: "2026-11-01", to: "2026-11-30", sort: "email" });
  const p = viewToParams(v);
  assert.equal(p.toString(), "q=ada&activity=online&status=enabled&role=admin&joined=range&from=2026-11-01&to=2026-11-30&sort=email");
  assert.deepEqual(viewFromParams(p), v);
  assert.equal(viewToParams(DEFAULT_VIEW).toString(), "");
});

test("the API address: filters, the order and the page; a custom range as this calendar's day boundaries", () => {
  assert.equal(usersApiPath(DEFAULT_VIEW, 0, 25), "users?limit=25&offset=0");
  assert.equal(usersApiPath(view({ activity: "inactive_7d", sort: "oldest" }), 50, 25), "users?activity=inactive_7d&sort=oldest&limit=25&offset=50");
  const range = new URLSearchParams(usersApiPath(view({ joined: "range", from: "2026-11-01", to: "2026-11-30" }), 0, 25).split("?")[1]);
  assert.equal(range.get("joinedAfter"), new Date(2026, 10, 1).toISOString());
  assert.equal(range.get("joinedBefore"), new Date(2026, 11, 1).toISOString(), "the last day is included");
  assert.ok(value(range.toString()).joinedAfter, "and the API accepts what the page sends");
  // A range not ready yet isn't sent.
  assert.equal(usersApiPath(view({ joined: "range" }), 0, 25), "users?limit=25&offset=0");
  assert.equal(usersApiPath(view({ joined: "range", from: "2026-12-02", to: "2026-12-01" }), 0, 25), "users?limit=25&offset=0");
});

test("custom ranges: real days only, the right way round", () => {
  assert.equal(validDay("2026-02-28"), "2026-02-28");
  assert.equal(validDay("2026-02-30"), null);
  assert.equal(validDay("2026-2-3"), null);
  assert.equal(rangeProblem(view({ joined: "range" })), "Choose a first day, a last day or both.");
  assert.equal(rangeProblem(view({ joined: "range", from: "2026-12-02", to: "2026-12-01" })), "The first day has to come before the last.");
  assert.equal(rangeProblem(view({ joined: "range", from: "2026-12-01", to: "2026-12-01" })), null);
  assert.equal(dayStart("2026-12-31", 1), new Date(2027, 0, 1).toISOString());
  assert.equal(rangeLabel("2026-11-01", "2026-11-30"), "1 Nov – 30 Nov 2026");
  assert.equal(rangeLabel("2025-12-20", "2026-01-05"), "20 Dec 2025 – 5 Jan 2026");
  assert.equal(rangeLabel("2026-11-01", ""), "From 1 Nov 2026");
  assert.equal(rangeLabel("", "2026-11-30"), "Until 30 Nov 2026");
});

test("chips name each filter in use; removing one leaves the rest; the order and search aren't chips", () => {
  const v = view({ q: "ada", activity: "online", status: "suspended", role: "moderator", joined: "7d", sort: "email" });
  assert.deepEqual(activeFilters(v).map((c) => c.label), ["Online now", "Suspended", "Role: Moderator", "Joined in the last 7 days"]);
  const less = withoutFilter(v, "status");
  assert.deepEqual(activeFilters(less).map((c) => c.group), ["activity", "role", "joined"]);
  assert.equal(less.q, "ada");
  assert.equal(less.sort, "email");
  assert.deepEqual(withoutFilter(view({ joined: "range", from: "2026-11-01", to: "" }), "joined"), DEFAULT_VIEW);
  assert.deepEqual(activeFilters(view({ joined: "range", from: "2026-11-01" })).map((c) => c.label), ["Joined From 1 Nov 2026"]);
  assert.deepEqual(activeFilters(view({ joined: "range" })), [], "a range without dates isn't a filter yet");
});

test("in the fallback, choosing a filter clears the others: one at a time", () => {
  const v = view({ q: "ada", status: "suspended", sort: "newest" });
  assert.deepEqual(pickFilter(v, "role", "staff", true), view({ q: "ada", role: "staff", sort: "newest" }));
  assert.deepEqual(pickFilter(v, "role", "staff", false), view({ q: "ada", status: "suspended", role: "staff", sort: "newest" }));
  assert.deepEqual(pickFilter(view({ joined: "range", from: "2026-11-01" }), "joined", "7d", false), view({ joined: "7d" }));
});

test("last active, as a person says it", () => {
  const now = new Date(2026, 11, 4, 15, 0, 0).getTime();
  const ago = (ms: number) => agoLabel(now - ms, now);
  assert.equal(ago(10_000), "Just now");
  assert.equal(ago(60_000), "1 minute ago");
  assert.equal(ago(4 * 60_000), "4 minutes ago");
  assert.equal(ago(59 * 60_000 + 50_000), "1 hour ago");
  assert.equal(ago(2 * 3_600_000 + 5 * 60_000), "2 hours ago");
  assert.equal(agoLabel(new Date(2026, 11, 4, 0, 30).getTime(), now), "14 hours ago", "earlier today");
  assert.equal(agoLabel(new Date(2026, 11, 3, 9, 0).getTime(), now), "Yesterday");
  assert.equal(agoLabel(new Date(2026, 11, 3, 23, 0).getTime(), new Date(2026, 11, 4, 1, 0).getTime()), "2 hours ago", "just after midnight");
  assert.equal(agoLabel(new Date(2026, 11, 1, 9, 0).getTime(), now), "3 days ago");
  assert.equal(agoLabel(new Date(2026, 10, 12, 9, 0).getTime(), now), "12 Nov");
  assert.equal(agoLabel(new Date(2025, 10, 12, 9, 0).getTime(), now), "12 Nov 2025");
  assert.equal(agoLabel(now + 5_000, now), "Just now", "a time a moment ahead (clocks) is now");
  assert.equal(agoLabel("not a time", now), "");
});
