import { test } from "node:test";
import assert from "node:assert/strict";

/* The Content Security Policy grows by exactly what Popup Studio's YouTube
   player needs, and nothing broad: no wildcards, no new connect or media
   sources, and every other header as it was. */

async function policy(): Promise<{ directives: Map<string, string[]>; headers: { key: string; value: string }[] }> {
  process.env.NEXT_PUBLIC_SUPABASE_URL ??= "https://project.supabase.co";
  // Reading the headers doesn't need Echo's speech runtime built (next.config.mjs builds it for a demo build).
  process.env.ECHO_RUNTIME ??= "skip";
  const mod = (await import("../next.config.mjs")) as { default: { headers: () => Promise<{ source: string; headers: { key: string; value: string }[] }[]> } };
  const all = await mod.default.headers();
  const site = all.find((h) => h.source === "/:path*" && h.headers.some((x) => x.key === "Content-Security-Policy"));
  assert.ok(site, "the site-wide headers");
  const csp = site.headers.find((x) => x.key === "Content-Security-Policy")?.value ?? "";
  const directives = new Map(csp.split(";").map((d) => d.trim().split(/\s+/)).map(([name, ...sources]) => [name, sources] as [string, string[]]));
  return { directives, headers: site.headers };
}

test("the player's frame and the IFrame API's script are allowed, by exact origin", async () => {
  const { directives } = await policy();
  assert.ok(directives.get("frame-src")?.includes("https://www.youtube-nocookie.com"));
  assert.ok(directives.get("script-src")?.includes("https://www.youtube.com"));
  // Not the cookie-setting player, and nothing that would match more than one host.
  assert.ok(!directives.get("frame-src")?.includes("https://www.youtube.com"));
  for (const [name, sources] of directives) {
    for (const s of sources) {
      if (/youtube|ytimg|googlevideo/.test(s)) assert.ok(!s.includes("*"), `${name} has a wildcard YouTube source: ${s}`);
    }
    assert.ok(!sources.includes("*"), `${name} allows everything`);
  }
  assert.ok(!(directives.get("connect-src") ?? []).some((s) => /youtube|googlevideo/.test(s)), "the page itself never talks to YouTube");
  assert.ok(!(directives.get("media-src") ?? []).some((s) => /youtube|googlevideo|supabase/.test(s)), "no video is hosted or streamed by the page");
});

test("everything else in the security headers stays as it was", async () => {
  const { directives, headers } = await policy();
  assert.deepEqual(directives.get("object-src"), ["'none'"]);
  assert.deepEqual(directives.get("frame-ancestors"), ["'self'"]);
  assert.deepEqual(directives.get("base-uri"), ["'self'"]);
  const get = (k: string) => headers.find((h) => h.key === k)?.value;
  assert.equal(get("X-Frame-Options"), "SAMEORIGIN");
  assert.equal(get("X-Content-Type-Options"), "nosniff");
  assert.equal(get("Referrer-Policy"), "strict-origin-when-cross-origin");
  // The microphone: nobody's, or (where the build offers Project Echo, as a local build does) this site's own pages only.
  const permissions = get("Permissions-Policy") ?? "";
  assert.match(permissions, /camera=\(\), microphone=\((self)?\), geolocation=\(\)/);
  assert.doesNotMatch(permissions, /microphone=\*|microphone=\([^)]*"/);
});
