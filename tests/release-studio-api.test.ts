import { test } from "node:test";
import assert from "node:assert/strict";
import type { AdminDeps } from "@/lib/platform/server/admin-api";
import type { DiscoverRelease } from "@/lib/discover/schema";

/* ════════════════════════════════════════════════════════════════
   RELEASE STUDIO IN THE ADMIN API (Project DISCOVER, Phase 03)
   The routes with fake dependencies: no network, no database. Each one
   checks what it's sent before the database sees it, plans a
   publication or a rollback in full, hands the database exactly what was
   reviewed, clears the public pages' cache when students' view changes,
   and makes the announcement as a Popup Studio draft from the What's new
   template. The database's half is supabase/tests/discover_release.sql;
   the two together run end to end in tests/e2e/release-studio.e2e.mjs.

   Discover exists only where its switch says so; these tests are such a
   place, so the switch is set before anything reads it.
   ════════════════════════════════════════════════════════════════ */

process.env.NEXT_PUBLIC_DISCOVER_MODE = "preview";

const ID = { super_admin: "0a000000-0000-4000-8000-000000000001", admin: "0b000000-0000-4000-8000-000000000002", moderator: "0c000000-0000-4000-8000-000000000003" } as const;
const RELEASE = "1e000000-0000-4000-8000-000000000009";
const TOKEN: Record<string, keyof typeof ID> = { "t-super": "super_admin", "t-admin": "admin", "t-mod": "moderator" };

async function load() {
  const api = await import("@/lib/platform/server/admin-api");
  const routes = await import("@/lib/release-studio/admin-routes");
  const check = await import("@/lib/discover/studio-check");
  const roles = await import("@/lib/platform/roles");
  const seedModule = await import("@/lib/discover/releases/the-next-chapter");
  return { api, routes, check, roles, seed: () => structuredClone(seedModule.THE_NEXT_CHAPTER) as DiscoverRelease };
}

type Row = { status: string; workingState: string; version: number; currentRevision: number | null; announceRevision: number | null; publishedAt: string | null; working: unknown; current: DiscoverRelease | null };

async function harness(row: Partial<Row> = {}, over: Partial<AdminDeps> = {}) {
  const m = await load();
  const working = row.working ?? m.check.normaliseWorking(m.seed(), { currentRevision: row.currentRevision ?? null, announceRevision: row.announceRevision ?? null });
  const detail = {
    id: RELEASE,
    key: "the-next-chapter",
    slug: "the-next-chapter",
    status: "draft",
    workingState: "draft",
    version: 4,
    currentRevision: null,
    announceRevision: null,
    publishedAt: null,
    firstPr: 86,
    lastPr: 111,
    title: "The Next Chapter",
    popup: null,
    popupCampaignId: null,
    revisions: [],
    history: [],
    others: [],
    current: null,
    ...row,
    working,
  };
  const calls = { rpc: [] as { fn: string; args: Record<string, unknown> }[], revalidated: [] as string[] };
  let stored: unknown = null;
  const deps: AdminDeps = {
    verify: async (token) => (TOKEN[token] ? { id: ID[TOKEN[token]], email: `${token}@example.com` } : null),
    whoami: async (id) => {
      const role = (Object.keys(ID) as (keyof typeof ID)[]).find((k) => ID[k] === id);
      return role ? { role, permissions: m.roles.permissionsFor(role) } : null;
    },
    rpc: async <T>(fn: string, args: Record<string, unknown>) => {
      calls.rpc.push({ fn, args });
      if (fn === "platform_admin_discover_get") return detail as T;
      if (fn === "platform_admin_discover_create") return { id: RELEASE } as T;
      if (fn === "platform_admin_discover_list") return { releases: [], counts: {}, activity: [], generatedAt: "2026-12-10T00:00:00Z" } as T;
      if (fn === "platform_admin_discover_revision") return stored as T;
      return { fn } as T;
    },
    setBan: async () => undefined,
    signScreenshot: async () => null,
    revalidate: (tags) => void calls.revalidated.push(...tags),
    allowMutation: () => true,
    ...over,
  };
  const call = async (method: string, path: string, opts: { token?: string; body?: unknown } = {}) => {
    const headers: Record<string, string> = { "sec-fetch-site": "same-origin", authorization: `Bearer ${opts.token ?? "t-super"}` };
    const body = opts.body === undefined ? undefined : JSON.stringify(opts.body);
    if (body !== undefined) headers["content-type"] = "application/json";
    const res = await m.api.handleAdminRequest(new Request(`https://doordie.example/api/admin/${path}`, { method, headers, body }), path.split("?")[0].split("/"), deps);
    return { status: res.status, body: (await res.json()) as { data?: any; error?: string; code?: string } };
  };
  return { ...m, detail, calls, call, store: (v: unknown) => (stored = v) };
}

test("every Release Studio route names its permission: Super Admin publishes, Admins prepare, figures are their own", async () => {
  const { routes, api } = await load();
  const table = Object.fromEntries(routes.RELEASE_STUDIO_ROUTES.map((r) => [`${r.method} ${r.path}`, r.permission]));
  assert.deepEqual(table, {
    "GET releases": "releases.manage",
    "GET releases/reference": "releases.manage",
    "POST releases": "releases.manage",
    "POST releases/package/check": "releases.manage",
    "GET releases/kit": "releases.manage",
    "GET releases/:id": "releases.manage",
    "POST releases/:id/package/check": "releases.manage",
    "POST releases/:id/package": "releases.manage",
    "GET releases/:id/package": "releases.manage",
    "PATCH releases/:id": "releases.manage",
    "DELETE releases/:id": "releases.manage",
    "POST releases/:id/check": "releases.manage",
    "POST releases/:id/actions": "releases.manage",
    "POST releases/:id/publish": "releases.publish",
    "POST releases/:id/rollback": "releases.publish",
    "GET releases/:id/revision": "releases.manage",
    "GET releases/:id/announcement": "releases.manage",
    "POST releases/:id/announcement": "releases.manage",
    "POST releases/:id/announcement/action": "releases.manage",
    "GET releases/:id/insights": "releases.analytics.read",
  });
  for (const r of routes.RELEASE_STUDIO_ROUTES) {
    if (["PATCH releases/:id", "POST releases", "POST releases/:id/check", "POST releases/package/check", "POST releases/:id/package/check", "POST releases/:id/package"].includes(`${r.method} ${r.path}`)) assert.equal(r.maxBody, routes.RELEASE_MAX_BODY);
  }
  assert.deepEqual(routes.RELEASE_STUDIO_ROUTES.filter((r) => r.readOnly).map((r) => r.path), ["releases/package/check", "releases/:id/package/check", "releases/:id/check"], "only the checks are reads sent as a POST");
  // Where Discover exists, the Admin API serves them; elsewhere it has none.
  assert.equal(routes.DISCOVER_ROUTES.length, routes.RELEASE_STUDIO_ROUTES.length);
  for (const r of routes.RELEASE_STUDIO_ROUTES) assert.ok(api.ADMIN_ROUTES.includes(r));
});

test("roles: a Moderator is refused everything, an Admin can't publish or roll back", async () => {
  const h = await harness({ status: "review", workingState: "review" });
  assert.equal((await h.call("GET", "releases", { token: "t-mod" })).status, 403);
  assert.equal((await h.call("GET", `releases/${RELEASE}`, { token: "t-mod" })).status, 403);
  assert.equal((await h.call("GET", "releases", { token: "t-admin" })).status, 200);
  assert.equal((await h.call("POST", `releases/${RELEASE}/publish`, { token: "t-admin", body: { kind: "release", fingerprint: "0".repeat(16), expectedVersion: 4, confirm: "x" } })).status, 403);
  assert.equal((await h.call("POST", `releases/${RELEASE}/rollback`, { token: "t-admin", body: { toRevision: 1, expectedVersion: 4, reason: "because" } })).status, 403);
  assert.equal((await h.call("GET", `releases/${RELEASE}/insights`, { token: "t-admin" })).status, 200, "Admins read the figures");
  assert.ok(!h.calls.rpc.some((c) => c.fn === "platform_admin_discover_publish" || c.fn === "platform_admin_discover_rollback"));
});

test("creating: from the catalog's seed or a valid import, never anything else", async () => {
  const h = await harness();
  const made = await h.call("POST", "releases", { body: { source: "catalog", id: "the-next-chapter" } });
  assert.equal(made.status, 200, JSON.stringify(made.body));
  const create = h.calls.rpc.find((c) => c.fn === "platform_admin_discover_create")!;
  assert.equal(create.args.p_origin, "catalog");
  assert.equal((create.args.p_manifest as DiscoverRelease).status, "draft");
  assert.equal(made.body.data.check.ok, true, "the answer carries the checks");
  const before = h.calls.rpc.length;
  assert.equal((await h.call("POST", "releases", { body: { source: "catalog", id: "nope" } })).status, 400);
  const bad = await h.call("POST", "releases", { body: { source: "import", manifest: { ...h.seed(), status: "published", publishedAt: "2026-12-01T00:00:00Z" } } });
  assert.equal(bad.status, 400);
  assert.match(bad.body.error ?? "", /isn't a valid release/);
  assert.equal((await h.call("POST", "releases", { body: { source: "github" } })).status, 400);
  assert.equal(h.calls.rpc.slice(before).filter((c) => c.fn === "platform_admin_discover_create").length, 0, "nothing invalid reaches the database");
});

test("saving keeps the working copy in its own form: a draft, numbered for its next revision, with the version it started from", async () => {
  const h = await harness({ status: "published", currentRevision: 2, announceRevision: 1, publishedAt: "2026-12-01T00:00:00Z" });
  const sent = { ...h.seed(), status: "published", revision: 1, publishedAt: "2026-12-01T00:00:00Z" };
  const r = await h.call("PATCH", `releases/${RELEASE}`, { body: { manifest: sent, expectedVersion: 4 } });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const save = h.calls.rpc.find((c) => c.fn === "platform_admin_discover_save")!;
  const m = save.args.p_manifest as DiscoverRelease;
  assert.equal(m.status, "draft");
  assert.equal(m.revision, 3);
  assert.equal(m.publishedAt, undefined);
  assert.ok(m.announcement.announceRevision <= 3);
  assert.equal(save.args.p_expected_version, 4);
  assert.equal((await h.call("PATCH", `releases/${RELEASE}`, { body: { manifest: sent } })).status, 400, "a save names the version it started from");
});

test("publishing hands the database exactly what was reviewed, as planned, and clears the public pages' cache", async () => {
  const h = await harness({ status: "review", workingState: "review" });
  const fingerprint = h.check.checkRelease(h.detail.working, { others: [] }).check.fingerprint!;
  const wrong = await h.call("POST", `releases/${RELEASE}/publish`, { body: { kind: "release", fingerprint: "0".repeat(16), expectedVersion: 4, confirm: "The Next Chapter" } });
  assert.equal(wrong.status, 409);
  assert.equal(h.calls.revalidated.length, 0);
  const untyped = await h.call("POST", `releases/${RELEASE}/publish`, { body: { kind: "release", fingerprint, expectedVersion: 4, confirm: "" } });
  assert.equal(untyped.status, 400);
  const ok = await h.call("POST", `releases/${RELEASE}/publish`, { body: { kind: "release", fingerprint, expectedVersion: 4, confirm: "The Next Chapter", key: "5e000000-0000-4000-8000-000000000001" } });
  assert.equal(ok.status, 200, JSON.stringify(ok.body));
  const pub = h.calls.rpc.find((c) => c.fn === "platform_admin_discover_publish")!;
  assert.deepEqual(pub.args.p_working, h.detail.working, "exactly the reviewed working copy");
  assert.equal(pub.args.p_kind, "release");
  assert.equal(pub.args.p_fingerprint, fingerprint);
  assert.equal((pub.args.p_manifest as DiscoverRelease).status, "published");
  assert.equal((pub.args.p_brief as { revision: number }).revision, 1);
  assert.ok(pub.args.p_public, "the public page's view");
  assert.equal(pub.args.p_key, "5e000000-0000-4000-8000-000000000001");
  assert.deepEqual(h.calls.revalidated, ["platform-discover"]);
});

test("a rollback publishes the stored earlier revision's own content again, with a reason", async () => {
  const first = await harness({ status: "review", workingState: "review" });
  const planned = first.check.planPublication({
    row: { status: "review", workingState: "review", version: 4, currentRevision: null, announceRevision: null, publishedAt: null },
    working: first.detail.working,
    current: null,
    request: { kind: "release", fingerprint: first.check.checkRelease(first.detail.working, { others: [] }).check.fingerprint!, expectedVersion: 4, confirm: "The Next Chapter" },
    others: [],
    self: "the-next-chapter",
    now: "2026-12-10T05:00:00.000Z",
  });
  assert.ok(planned.ok);
  if (!planned.ok) return;
  const h = await harness({ status: "published", currentRevision: 2, announceRevision: 1, publishedAt: "2026-12-10T05:00:00.000Z" });
  h.store({ revision: 1, manifest: planned.value.manifest, snapshot: planned.value.snapshot, fingerprint: planned.value.fingerprint, kind: "release", createdAt: "2026-12-10T05:00:00Z" });
  assert.equal((await h.call("POST", `releases/${RELEASE}/rollback`, { body: { toRevision: 1, expectedVersion: 4, reason: "no" } })).status, 400);
  const ok = await h.call("POST", `releases/${RELEASE}/rollback`, { body: { toRevision: 1, expectedVersion: 4, reason: "Revision 2 lost a chapter" } });
  assert.equal(ok.status, 200, JSON.stringify(ok.body));
  const rb = h.calls.rpc.find((c) => c.fn === "platform_admin_discover_rollback")!;
  assert.equal(rb.args.p_to_revision, 1);
  assert.equal(rb.args.p_fingerprint, planned.value.fingerprint);
  assert.equal((rb.args.p_manifest as DiscoverRelease).revision, 3);
  assert.deepEqual(h.calls.revalidated, ["platform-discover"]);
});

test("the announcement is a Popup Studio draft from the What's new template, for a published release only", async () => {
  const draft = await harness();
  assert.equal((await draft.call("POST", `releases/${RELEASE}/announcement`, { body: { expectedVersion: 4 } })).status, 400);
  const h = await harness({ status: "published", currentRevision: 1, announceRevision: 1, publishedAt: "2026-12-10T05:00:00Z", current: { ...(await load()).seed(), status: "published" } });
  const ok = await h.call("POST", `releases/${RELEASE}/announcement`, { body: { expectedVersion: 4 } });
  assert.equal(ok.status, 200, JSON.stringify(ok.body));
  const link = h.calls.rpc.find((c) => c.fn === "platform_admin_discover_link_popup")!;
  const fields = link.args.p_fields as { templateKey: string; mode: string; delivery: Record<string, unknown>; definition: { content: Record<string, unknown>; actions: Record<string, { kind: string; label: string; target: string | null } | null>; dismissal: { options: string[] } } };
  assert.equal(fields.templateKey, "discover_release");
  assert.equal(fields.mode, "once");
  assert.equal(fields.delivery.interrupt, "next_opening", "at the start of a visit, never in the middle of one");
  assert.equal(fields.definition.content.eyebrow, "THE NEXT CHAPTER");
  assert.equal(fields.definition.content.headline, "A lot has changed.");
  assert.equal(fields.definition.content.subtitle, "Discover the improvements we have been building around your preparation.");
  assert.deepEqual(fields.definition.actions.primary, { kind: "navigate", label: "Explore what's new", target: "discover" });
  assert.deepEqual(fields.definition.actions.secondary, { kind: "remind_later", label: "Maybe later", target: null });
  assert.ok(!h.calls.rpc.some((c) => c.fn === "platform_admin_popup_action"), "nothing is published");
  assert.deepEqual(h.calls.revalidated, ["platform-discover"]);
});

test("the check is a read: not counted against the limit of changes, and it carries the preview only when asked and valid", async () => {
  const h = await harness({}, { allowMutation: () => false });
  const check = await h.call("POST", `releases/${RELEASE}/check`, { body: { manifest: h.seed() } });
  assert.equal(check.status, 200);
  assert.equal(check.body.data.views, null);
  const views = await h.call("POST", `releases/${RELEASE}/check`, { body: { manifest: h.seed(), views: true } });
  assert.ok(views.body.data.views["/discover/the-next-chapter"]);
  const broken = h.seed();
  broken.chapters[0].title = "";
  const none = await h.call("POST", `releases/${RELEASE}/check`, { body: { manifest: broken, views: true } });
  assert.equal(none.body.data.views, null);
  assert.equal(none.body.data.check.ok, false);
  assert.equal((await h.call("PATCH", `releases/${RELEASE}`, { body: { manifest: h.seed(), expectedVersion: 4 } })).status, 429, "a save is a change");
  assert.ok(!h.calls.rpc.some((c) => c.fn === "platform_admin_discover_save"));
});

test("submitting refuses a working copy that doesn't pass, before the database is asked", async () => {
  const broken = (await load()).seed();
  broken.summary = "";
  const h = await harness({ working: broken });
  const r = await h.call("POST", `releases/${RELEASE}/actions`, { body: { action: "submit", expectedVersion: 4 } });
  assert.equal(r.status, 400);
  assert.ok(!h.calls.rpc.some((c) => c.fn === "platform_admin_discover_action"));
  assert.equal((await h.call("POST", `releases/${RELEASE}/actions`, { body: { action: "publish", expectedVersion: 4 } })).status, 400, "publishing has its own route");
  assert.equal((await h.call("POST", `releases/${RELEASE}/actions`, { body: { action: "archive", expectedVersion: 4, reason: "x" } })).status, 400, "archiving needs a reason");
});

test("the What's new template and the discover button exist only where Discover does", async () => {
  const { NAV_TARGETS, planAction } = await import("@/lib/popups/actions");
  const { parseDefinition } = await import("@/lib/popups/schema");
  const { POPUP_TEMPLATES, RELEASE_ANNOUNCEMENT_TEMPLATE, releaseAnnouncement, templateByKey } = await import("@/lib/popups/templates");
  assert.deepEqual(NAV_TARGETS.discover, { href: "/discover", label: "What's new (Discover)" });
  const def = parseDefinition(releaseAnnouncement("The Next Chapter"), { draft: false });
  assert.ok(def.ok, def.ok ? "" : def.error);
  assert.ok(!POPUP_TEMPLATES.some((t) => t.key === "discover_release"), "never a starting point of its own: it's made from a published release");
  assert.equal(templateByKey("discover_release"), RELEASE_ANNOUNCEMENT_TEMPLATE);
  const button = { kind: "navigate" as const, label: "Explore what's new", target: "discover" };
  const ctx = { videoUrl: null, canOpen: () => true, helpAvailable: true, captureAvailable: true };
  assert.deepEqual(planAction(button, ctx), { type: "unavailable" }, "no release to explore: no button");
  assert.deepEqual(planAction(button, { ...ctx, discoverAvailable: true }), { type: "route", href: "/discover", feature: "discover" });
});

test("work in progress holds the announcement: unsaved changes and uploads, each let go of", async () => {
  const { beginUpload, holdUnsaved, workInProgress } = await import("@/lib/work-in-progress");
  assert.deepEqual(workInProgress(), { unsaved: false, uploading: false });
  holdUnsaved("diary-writing", true);
  const done = beginUpload();
  assert.deepEqual(workInProgress(), { unsaved: true, uploading: true });
  done();
  done();
  holdUnsaved("diary-writing", false);
  assert.deepEqual(workInProgress(), { unsaved: false, uploading: false }, "an upload ending twice counts once");
});
