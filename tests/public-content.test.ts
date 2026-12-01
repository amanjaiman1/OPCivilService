import { afterEach, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import {
  PAGE_CAP,
  PublicContentUnavailable,
  callPublicRpc,
  getAllPublicChangelog,
  getAllPublicReviews,
  getChangelogEntry,
  getPublicChangelog,
} from "@/lib/platform/public-content";

/* What the public site does when the database is slow, down or not set up.
   A failure that will pass must never be shown, or cached, as "nothing":
   pages throw so Next keeps the last good copy, the sitemap keeps every page
   that doesn't need the database, and a build carries on. */

const realFetch = globalThis.fetch;
const env = { ...process.env };
let calls: string[] = [];

function answer(handler: (url: URL) => Response | Promise<Response>) {
  globalThis.fetch = (async (input: string | URL | Request) => {
    const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url);
    calls.push(`${url.pathname.split("/").pop()}?${url.searchParams.toString()}`);
    return handler(url);
  }) as typeof fetch;
}
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

beforeEach(() => {
  calls = [];
  process.env.NEXT_PUBLIC_SUPABASE_URL = "https://db.example";
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "anon";
  delete process.env.NEXT_PHASE;
});
afterEach(() => {
  globalThis.fetch = realFetch;
  process.env = { ...env };
});

test("each outcome is told apart: answered, not set up, absent, and failed", async () => {
  answer(() => json({ total: 0, items: [] }));
  assert.equal((await callPublicRpc("platform_public_changelog", {}, "t")).state, "ok");
  answer(() => json({ code: "PGRST202" }, 404));
  assert.equal((await callPublicRpc("platform_public_changelog", {}, "t")).state, "absent");
  for (const status of [500, 502, 503, 408, 429]) {
    answer(() => json({}, status));
    assert.equal((await callPublicRpc("platform_public_changelog", {}, "t")).state, "failed", String(status));
  }
  answer(() => {
    throw new TypeError("fetch failed");
  });
  assert.equal((await callPublicRpc("platform_public_changelog", {}, "t")).state, "failed");
  delete process.env.NEXT_PUBLIC_SUPABASE_URL;
  assert.equal((await callPublicRpc("platform_public_changelog", {}, "t")).state, "off");
});

test("while the site runs, a passing failure throws instead of rendering an empty page", async () => {
  answer(() => json({}, 503));
  const original = console.error;
  console.error = () => {};
  try {
    await assert.rejects(getPublicChangelog(3), PublicContentUnavailable);
    // A single entry page answers 500 (try again), not 404 (gone).
    await assert.rejects(getChangelogEntry("faster-journal"), PublicContentUnavailable);
  } finally {
    console.error = original;
  }
});

test("during a build the same failure is logged and the page is built without that content", async () => {
  process.env.NEXT_PHASE = "phase-production-build";
  answer(() => json({}, 503));
  const original = console.error;
  console.error = () => {};
  try {
    assert.deepEqual(await getPublicChangelog(3), { total: 0, items: [], known: false });
  } finally {
    console.error = original;
  }
});

test("'no entries' is known only when the database said so", async () => {
  answer(() => json({ total: 0, items: [] }));
  assert.equal((await getPublicChangelog(1)).known, true);
  delete process.env.NEXT_PUBLIC_SUPABASE_URL;
  assert.equal((await getPublicChangelog(1)).known, false);
});

test("the sitemap reads every page of entries, not just the first hundred", async () => {
  const total = 230;
  answer((url) => {
    const limit = Number(url.searchParams.get("p_limit"));
    const offset = Number(url.searchParams.get("p_offset"));
    const items = Array.from({ length: Math.max(0, Math.min(limit, total - offset)) }, (_, i) => ({
      slug: `entry-${offset + i}`,
      publishedAt: "2026-11-20T00:00:00Z",
    }));
    return json({ total, items });
  });
  const all = await getAllPublicChangelog();
  assert.equal(all.state, "ok");
  assert.equal(all.items.length, total);
  assert.equal(calls.length, Math.ceil(total / PAGE_CAP.changelog));
  assert.match(calls[0], new RegExp(`p_limit=${PAGE_CAP.changelog}&p_offset=0`));
});

test("a failure part-way through keeps what was read and says it is partial", async () => {
  let n = 0;
  answer(() => (n++ === 0 ? json({ total: 400, items: Array.from({ length: PAGE_CAP.reviews }, (_, i) => ({ slug: `r-${i}`, story: true, publishedAt: "2026-11-20T00:00:00Z" })) }) : json({}, 500)));
  const all = await getAllPublicReviews();
  assert.equal(all.state, "partial");
  assert.equal(all.items.length, PAGE_CAP.reviews);
  answer(() => json({}, 500));
  const none = await getAllPublicReviews();
  assert.equal(none.state, "unavailable");
  assert.equal(none.items.length, 0);
});
