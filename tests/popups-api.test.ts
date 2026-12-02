import { test } from "node:test";
import assert from "node:assert/strict";
import { handleAdminRequest, type AdminDeps } from "@/lib/platform/server/admin-api";
import { permissionsFor } from "@/lib/platform/roles";
import { looksLikeImage, resetPopupUpkeep } from "@/lib/popups/server/admin-routes";
import { checkYouTubeVideo, oembedUrl } from "@/lib/popups/server/youtube-check";
import { blankDefinition } from "@/lib/popups/templates";

/* Popup Studio's Admin API routes with fake dependencies: what reaches the
   database, what is refused before it, the media upload, the upkeep and
   the YouTube check. The permission of every route is in admin-api.test.ts. */

const ADMIN = "0b000000-0000-4000-8000-000000000002";
const ID = "0e000000-0000-4000-8000-000000000005";

function fake(over: Partial<AdminDeps> = {}) {
  const calls = { rpc: [] as { fn: string; args: Record<string, unknown> }[], uploads: [] as { path: string; type: string; size: number }[], removed: [] as string[][], checked: [] as string[] };
  const deps: AdminDeps = {
    verify: async (t) => (t === "t-admin" ? { id: ADMIN, email: "admin@example.com" } : null),
    whoami: async () => ({ role: "admin", permissions: permissionsFor("admin") }),
    rpc: async <T>(fn: string, args: Record<string, unknown>) => {
      calls.rpc.push({ fn, args });
      return { fn } as T;
    },
    setBan: async () => undefined,
    signScreenshot: async () => null,
    revalidate: () => undefined,
    allowMutation: () => true,
    popupMedia: {
      upload: async (path, bytes, type) => void calls.uploads.push({ path, type, size: bytes.length }),
      remove: async (paths) => void calls.removed.push(paths),
    },
    youtubeCheck: async (id) => {
      calls.checked.push(id);
      return { status: "ok", title: "Big Buck Bunny", author: "Blender", thumbnailUrl: null };
    },
    ...over,
  };
  return { deps, calls };
}

async function call(deps: AdminDeps, method: string, path: string, body?: unknown) {
  const headers: Record<string, string> = { "sec-fetch-site": "same-origin", authorization: "Bearer t-admin" };
  if (body !== undefined) headers["content-type"] = "application/json";
  const request = new Request(`https://doordie.example/api/admin/${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  const res = await handleAdminRequest(request, path.split("?")[0].split("/"), deps);
  return { status: res.status, body: (await res.json()) as { data?: unknown; error?: string } };
}

const draft = (over: Record<string, unknown> = {}) => ({ name: "Mock week", definition: { ...blankDefinition(), ...over } });

test("a campaign reaches the database rebuilt; an unsafe one never reaches it", async () => {
  const { deps, calls } = fake();
  const ok = await call(deps, "POST", "popups", { ...draft(), sneaky: "x", audience: { type: "accounts", accounts: [ID, "nope"] } });
  assert.equal(ok.status, 200);
  const sent = calls.rpc.find((c) => c.fn === "platform_admin_popup_save")?.args;
  assert.equal(sent?.p_actor, ADMIN, "the verified actor");
  assert.equal(sent?.p_id, null);
  const fields = sent?.p_fields as Record<string, unknown>;
  assert.ok(!("sneaky" in fields));
  assert.deepEqual(fields.audience, { type: "accounts", accounts: [ID] });

  const before = calls.rpc.length;
  const unsafe = await call(deps, "POST", "popups", draft({ actions: { primary: { kind: "external", label: "Go", target: "javascript:alert(1)" }, secondary: null, postVideo: null } }));
  assert.equal(unsafe.status, 400);
  assert.match(unsafe.body.error ?? "", /https/);
  assert.equal(calls.rpc.length, before, "refused before the database");
});

test("saves carry the revision they started from, and state changes their key", async () => {
  const { deps, calls } = fake();
  await call(deps, "PATCH", `popups/${ID}`, { ...draft(), expectedRevision: 7 });
  assert.equal(calls.rpc.at(-1)?.args.p_expected_revision, 7);
  assert.equal((await call(deps, "PATCH", `popups/${ID}`, { ...draft(), expectedRevision: "7" })).status, 400);
  const key = "1a000000-0000-4000-8000-0000000000aa";
  await call(deps, "POST", `popups/${ID}/action`, { action: "publish", key, expectedRevision: 3, startsAt: "2026-12-24T10:00:00Z" });
  const a = calls.rpc.at(-1)?.args;
  assert.equal(a?.p_action, "publish");
  assert.equal(a?.p_key, key);
  assert.equal(a?.p_starts_at, "2026-12-24T10:00:00.000Z");
  for (const bad of [{ action: "delete_everything" }, { action: "publish", key: "not-a-uuid" }, { action: "publish", startsAt: "soon" },
    { action: "publish", startsAt: "2026-12-24T10:00:00Z", endsAt: "2026-12-23T10:00:00Z" }]) {
    assert.equal((await call(deps, "POST", `popups/${ID}/action`, bad)).status, 400, JSON.stringify(bad));
  }
});

test("tests go to at most ten accounts, by id", async () => {
  const { deps, calls } = fake();
  await call(deps, "POST", `popups/${ID}/test`, { recipients: [ID, ID, "x", ADMIN] });
  assert.deepEqual(calls.rpc.at(-1)?.args.p_users, [ID, ADMIN]);
  assert.equal((await call(deps, "POST", `popups/${ID}/test`, { recipients: [] })).status, 400);
  const eleven = Array.from({ length: 11 }, (_, i) => `0e000000-0000-4000-8000-${String(i).padStart(12, "0")}`);
  assert.equal((await call(deps, "POST", `popups/${ID}/test`, { recipients: eleven })).status, 400);
});

const png = () => Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(64)]);

test("an upload is checked by type, size and first bytes, stored under a random name, and removed if it can't be recorded", async () => {
  const { deps, calls } = fake();
  const ok = await call(deps, "POST", "popups/media", { type: "image/png", data: png().toString("base64"), width: 800, height: 450 });
  assert.equal(ok.status, 200);
  assert.match(calls.uploads[0].path, /^campaigns\/[0-9a-f-]{36}\.png$/);
  const recorded = calls.rpc.find((c) => c.fn === "platform_admin_popup_media_add")?.args;
  assert.equal(recorded?.p_path, calls.uploads[0].path);
  assert.equal(recorded?.p_bytes, 72);

  const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>').toString("base64");
  for (const bad of [
    { type: "image/svg+xml", data: svg },
    { type: "image/png", data: svg },
    { type: "image/jpeg", data: png().toString("base64") },
    { type: "image/gif", data: Buffer.from("GIF00a").toString("base64") },
    { type: "image/png", data: "not base64!" },
    { type: "image/png", data: Buffer.alloc(2 * 1024 * 1024 + 1, 0x89).toString("base64") },
  ]) {
    const res = await call(deps, "POST", "popups/media", bad);
    assert.equal(res.status === 400 || res.status === 413, true, `${bad.type}: ${res.status}`);
  }
  assert.equal(calls.uploads.length, 1, "nothing refused was stored");

  const failing = fake({ rpc: async (fn) => { if (fn === "platform_admin_popup_media_add") throw new Error("database down"); return {} as never; } });
  assert.equal((await call(failing.deps, "POST", "popups/media", { type: "image/png", data: png().toString("base64") })).status, 500);
  assert.deepEqual(failing.calls.removed, [[failing.calls.uploads[0].path]], "the unrecorded file was removed");

  assert.ok(looksLikeImage(Uint8Array.from(Buffer.from("GIF89a....")), "image/gif"));
  assert.ok(looksLikeImage(Uint8Array.from(Buffer.from("RIFF....WEBPVP8 ")), "image/webp"));
  assert.ok(!looksLikeImage(Uint8Array.from(Buffer.from("RIFF....WAVEfmt ")), "image/webp"));
});

test("upkeep removes the files nothing uses, and a failing upkeep never stops the page", async () => {
  resetPopupUpkeep();
  const orphan = { id: ID, path: `campaigns/${ID}.webp` };
  const { deps, calls } = fake({
    rpc: async (fn) => (fn === "platform_admin_popup_maintain" ? ({ ran: true, orphans: [orphan, { id: "x", path: "../../etc/passwd" }] } as never) : ({ fn } as never)),
  });
  assert.equal((await call(deps, "GET", "popups?state=live")).status, 200);
  assert.deepEqual(calls.removed, [[orphan.path]], "only well-formed orphans");
  resetPopupUpkeep();
  const broken = fake({ rpc: async (fn) => { if (fn === "platform_admin_popup_maintain") throw new Error("boom"); return { fn } as never; } });
  assert.equal((await call(broken.deps, "GET", "popups")).status, 200);
  assert.equal((await call(broken.deps, "GET", "popups?state=everything")).status, 400);
});

test("the YouTube check takes an id, never an address", async () => {
  const { deps, calls } = fake();
  assert.equal((await call(deps, "GET", "popups/youtube?id=aqz-KE-bpKQ")).status, 200);
  assert.deepEqual(calls.checked, ["aqz-KE-bpKQ"]);
  for (const bad of ["https://evil.example/", "aqz-KE-bpK", "aqz-KE-bpKQ%26x=1"]) {
    assert.equal((await call(deps, "GET", `popups/youtube?id=${encodeURIComponent(bad)}`)).status, 400, bad);
  }
});

test("YouTube's oEmbed answers become plain statuses, with nothing unsafe passed on", async () => {
  const seen: string[] = [];
  const answer = (status: number, body = "{}") =>
    (async (url: string | URL | Request) => {
      seen.push(String(url));
      return new Response(body, { status });
    }) as typeof fetch;
  assert.equal((await checkYouTubeVideo("aqz-KE-bpKQ", answer(401))).status, "not_embeddable");
  assert.equal((await checkYouTubeVideo("aqz-KE-bpKQ", answer(404))).status, "unavailable");
  assert.equal((await checkYouTubeVideo("aqz-KE-bpKQ", answer(500))).status, "unknown");
  const okay = await checkYouTubeVideo(
    "aqz-KE-bpKQ",
    answer(200, JSON.stringify({ title: "Big Buck Bunny\u0000", author_name: "Blender", thumbnail_url: "https://i.ytimg.com/vi/aqz-KE-bpKQ/hqdefault.jpg" })),
  );
  assert.deepEqual(okay, { status: "ok", title: "Big Buck Bunny", author: "Blender", thumbnailUrl: "https://i.ytimg.com/vi/aqz-KE-bpKQ/hqdefault.jpg" });
  const tricky = await checkYouTubeVideo("aqz-KE-bpKQ", answer(200, JSON.stringify({ title: "x", thumbnail_url: "https://evil.example/t.jpg" })));
  assert.equal(tricky.thumbnailUrl, null);
  const offline = await checkYouTubeVideo("aqz-KE-bpKQ", (async () => { throw new Error("offline"); }) as typeof fetch);
  assert.equal(offline.status, "unknown");
  assert.equal((await checkYouTubeVideo("not-an-id", answer(200))).status, "unknown");
  assert.ok(seen.every((u) => u === oembedUrl("aqz-KE-bpKQ")), "only the fixed endpoint, built from the id");
});
