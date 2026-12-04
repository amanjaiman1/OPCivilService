import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { AdminDeps } from "@/lib/platform/server/admin-api";
import type { DiscoverRelease } from "@/lib/discover/schema";

/* ════════════════════════════════════════════════════════════════
   PROJECT DISCOVER — adversarial checks (Phase 04)
   What an attacker would send to Release Studio's API and what the
   app does with release content it didn't write: nobody without the
   permission reaches the database, a forged or stale request changes
   nothing, oversized and malformed bodies are refused before any work,
   markup, links and unknown references never become a release, and
   the preview frame takes words only from its own Studio page. The
   database's own refusals are supabase/tests/discover_release.sql; the
   browser's are tests/e2e/release-studio.e2e.mjs.
   ════════════════════════════════════════════════════════════════ */

process.env.NEXT_PUBLIC_DISCOVER_MODE = "preview";

const root = process.cwd();
const ID = { super_admin: "0a000000-0000-4000-8000-000000000001", admin: "0b000000-0000-4000-8000-000000000002", moderator: "0c000000-0000-4000-8000-000000000003" } as const;
const RELEASE = "1e000000-0000-4000-8000-000000000009";
const TOKEN: Record<string, keyof typeof ID> = { "t-super": "super_admin", "t-admin": "admin", "t-mod": "moderator" };

async function harness() {
  const api = await import("@/lib/platform/server/admin-api");
  const roles = await import("@/lib/platform/roles");
  const check = await import("@/lib/discover/studio-check");
  const { THE_NEXT_CHAPTER } = await import("@/lib/discover/releases/the-next-chapter");
  const seed = () => structuredClone(THE_NEXT_CHAPTER) as DiscoverRelease;
  const calls: { fn: string; args: Record<string, unknown> }[] = [];
  const detail = { id: RELEASE, key: "the-next-chapter", slug: "the-next-chapter", status: "review", workingState: "review", version: 4, currentRevision: null, announceRevision: null, publishedAt: null, firstPr: 86, lastPr: 111, title: "The Next Chapter", popup: null, popupCampaignId: null, revisions: [], history: [], others: [], current: null, working: check.normaliseWorking(seed(), { currentRevision: null, announceRevision: null }) };
  const deps: AdminDeps = {
    verify: async (token) => (TOKEN[token] ? { id: ID[TOKEN[token]], email: `${token}@example.com` } : null),
    whoami: async (id) => {
      const role = (Object.keys(ID) as (keyof typeof ID)[]).find((k) => ID[k] === id);
      return role ? { role, permissions: roles.permissionsFor(role) } : null;
    },
    rpc: async <T>(fn: string, args: Record<string, unknown>) => {
      calls.push({ fn, args });
      if (fn === "platform_admin_discover_get") return detail as T;
      if (fn === "platform_admin_discover_create") return { id: RELEASE } as T;
      return { fn } as T;
    },
    setBan: async () => undefined,
    signScreenshot: async () => null,
    revalidate: () => undefined,
    allowMutation: () => true,
  };
  const call = async (method: string, path: string, opts: { token?: string | null; body?: string; site?: string; contentLength?: string } = {}) => {
    const headers: Record<string, string> = { "sec-fetch-site": opts.site ?? "same-origin" };
    if (opts.token !== null) headers.authorization = `Bearer ${opts.token ?? "t-super"}`;
    if (opts.body !== undefined) headers["content-type"] = "application/json";
    const res = await api.handleAdminRequest(new Request(`https://doordie.example/api/admin/${path}`, { method, headers, body: opts.body }), path.split("?")[0].split("/"), deps);
    return { status: res.status, body: (await res.json()) as { data?: unknown; error?: string; code?: string } };
  };
  return { call, calls, seed, check };
}

test("nobody without the permission reaches the database: no session, a student, a Moderator, an Admin publishing", async () => {
  const h = await harness();
  const publish = JSON.stringify({ kind: "release", fingerprint: "0".repeat(16), expectedVersion: 4, confirm: "The Next Chapter" });
  assert.equal((await h.call("GET", "releases", { token: null })).status, 401);
  assert.equal((await h.call("GET", "releases", { token: "t-student" })).status, 401, "an unknown session");
  assert.equal((await h.call("GET", "releases", { token: "t-mod" })).status, 403);
  assert.equal((await h.call("POST", `releases/${RELEASE}/publish`, { token: "t-admin", body: publish })).status, 403);
  assert.equal((await h.call("POST", `releases/${RELEASE}/rollback`, { token: "t-admin", body: JSON.stringify({ toRevision: 1, expectedVersion: 4, reason: "trying" }) })).status, 403);
  assert.equal((await h.call("GET", `releases/${RELEASE}/insights`, { token: "t-mod" })).status, 403);
  assert.equal(h.calls.length, 0, `the database was asked: ${h.calls.map((c) => c.fn)}`);
});

test("a request from another site changes nothing, whoever sends it", async () => {
  const h = await harness();
  for (const site of ["cross-site", "same-site"]) {
    const r = await h.call("POST", "releases", { body: JSON.stringify({ source: "catalog", id: "the-next-chapter" }), site });
    assert.equal(r.status, 403, site);
    assert.equal(r.body.code, "cross_site", site);
  }
  assert.equal(h.calls.length, 0);
});

test("forged addresses: a release id that isn't a UUID is no route at all; an unknown action or kind is refused before the database", async () => {
  const h = await harness();
  for (const forged of ["the-next-chapter", "1e000000-0000-4000-8000-00000000000Z", "../../popups", "%2e%2e"]) {
    assert.equal((await h.call("GET", `releases/${forged}`)).status, 404, forged);
  }
  assert.equal((await h.call("POST", `releases/${RELEASE}/actions`, { body: JSON.stringify({ action: "publish", expectedVersion: 4 }) })).status, 400);
  assert.equal((await h.call("POST", `releases/${RELEASE}/publish`, { body: JSON.stringify({ kind: "anything", fingerprint: "0".repeat(16), expectedVersion: 4, confirm: "x" }) })).status, 400);
  assert.equal((await h.call("POST", `releases/${RELEASE}/publish`, { body: JSON.stringify({ kind: "release", fingerprint: "not-hex", expectedVersion: 4, confirm: "x" }) })).status, 400);
  assert.equal((await h.call("POST", `releases/${RELEASE}/actions`, { body: JSON.stringify({ action: "submit", expectedVersion: 4, key: "not-a-uuid" }) })).status, 400);
  assert.ok(!h.calls.some((c) => c.fn !== "platform_admin_discover_get"), `wrote: ${h.calls.map((c) => c.fn)}`);
});

test("a stale publication changes nothing: another version, another preview, the wrong title", async () => {
  const h = await harness();
  const fp = h.check.checkRelease(h.check.normaliseWorking(h.seed(), { currentRevision: null, announceRevision: null }), { others: [] }).check.fingerprint!;
  const send = (over: Record<string, unknown>) => h.call("POST", `releases/${RELEASE}/publish`, { body: JSON.stringify({ kind: "release", fingerprint: fp, expectedVersion: 4, confirm: "The Next Chapter", ...over }) });
  assert.equal((await send({ expectedVersion: 3 })).status, 409);
  assert.equal((await send({ fingerprint: "f".repeat(16) })).status, 409);
  assert.equal((await send({ confirm: "Next Chapter" })).status, 400);
  assert.ok(!h.calls.some((c) => c.fn === "platform_admin_discover_publish"), "a stale publication reached the database");
  assert.equal((await send({})).status, 200);
  assert.ok(h.calls.some((c) => c.fn === "platform_admin_discover_publish"));
});

test("malformed and oversized bodies are refused before any work", async () => {
  const h = await harness();
  for (const body of ["{", "[1,2", "null x", "\u0000"]) assert.equal((await h.call("POST", "releases", { body })).status, 400, JSON.stringify(body));
  const big = JSON.stringify({ source: "import", manifest: { pad: "x".repeat(300_000) } });
  assert.equal((await h.call("POST", "releases", { body: big })).status, 413);
  // An array, a string or nothing where a manifest belongs.
  for (const manifest of [[], "release", null, 42]) assert.equal((await h.call("POST", "releases", { body: JSON.stringify({ source: "import", manifest }) })).status, 400, JSON.stringify(manifest));
  assert.equal(h.calls.length, 0);
});

test("content a release can never carry: markup, links, scripts, unknown features, demonstrations and destinations", async () => {
  const { parseImport } = await import("@/lib/discover/studio-check");
  const h = await harness();
  const attempt = (edit: (r: DiscoverRelease) => void) => {
    const r = h.seed();
    edit(r);
    return parseImport(r);
  };
  const cases: [string, (r: DiscoverRelease) => void][] = [
    ["a script tag", (r) => (r.title = "<script>alert(1)</script>")],
    ["an image tag", (r) => (r.chapters[0].headline = 'Hi <img src=x onerror="alert(1)">')],
    ["a link", (r) => (r.summary = "Read more at https://evil.example")],
    ["a javascript: URL", (r) => (r.chapters[0].matters = "javascript:alert(1)")],
    ["markdown", (r) => (r.subtitle = "Click [here](https://evil.example)")],
    ["a control character", (r) => (r.subtitle = "a\u0007b")],
    ["an unknown feature", (r) => r.chapters[0].features.push({ feature: "remote-control", role: "supporting" })],
    ["an unknown demonstration", (r) => (r.chapters[0].demonstration = { id: "run-anything", fallback: "explain" })],
    ["a destination outside the app", (r) => (r.chapters[0].actions = [{ kind: "open", label: "Go", destination: "https://evil.example" as never }])],
    ["an unknown field", (r) => ((r as unknown as Record<string, unknown>).component = "EvalEverything")],
    ["a status of published", (r) => (r.status = "published")],
    ["an absolute claim", (r) => (r.summary = "Your data is 100% secure and can never be lost.")],
  ];
  for (const [what, edit] of cases) assert.equal(attempt(edit).ok, false, what);
  // The untouched seed is fine, so each refusal is about its own change.
  assert.equal(parseImport(h.seed()).ok, true);
});

test("the preview frame takes pages only from its own Studio page, and is never framed elsewhere", () => {
  const frame = readFileSync(join(root, "src/app/release-preview/preview-frame.tsx"), "utf8");
  assert.match(frame, /e\.origin !== window\.location\.origin/, "messages from another origin are ignored");
  assert.match(frame, /e\.source !== window\.parent/, "messages from anything but the parent are ignored");
  const config = readFileSync(join(root, "next.config.mjs"), "utf8");
  assert.match(config, /"frame-ancestors": \["'self'"\]/);
  assert.match(config, /X-Frame-Options", value: "SAMEORIGIN"/);
  // What it draws comes from the server's check of the working copy, not from anything typed into the frame.
  const stage = readFileSync(join(root, "src/components/admin/releases/stage-preview.tsx"), "utf8");
  assert.match(stage, /adminApi\s*\.post<CheckResponse>\(`releases\/\$\{id\}\/check`, \{ manifest: draft, views: true \}\)/);
  assert.match(stage, /postMessage\([\s\S]*?window\.location\.origin,?\s*\)/, "the Studio posts to its own origin only");
});

test("published pages carry published words only: drafts never reach a public read", () => {
  const sql = readFileSync(join(root, "supabase/migrations/20261228120000_discover_release_studio.sql"), "utf8");
  for (const fn of ["platform_public_discover_index", "platform_public_discover_release", "platform_public_discover_page"]) {
    const at = sql.indexOf(`create or replace function public.${fn}(`);
    const body = sql.slice(at, sql.indexOf("\n$$;", at));
    assert.ok(at > 0, fn);
    assert.match(body, /status = 'published'|status in \('published'/, `${fn} reads published releases only`);
    assert.doesNotMatch(body, /\bworking\b/, `${fn} never reads a working copy`);
  }
});
