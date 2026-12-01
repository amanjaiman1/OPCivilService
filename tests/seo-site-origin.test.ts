import { test } from "node:test";
import assert from "node:assert/strict";
import { PRODUCTION_ORIGIN, aliasHost, hostMatcher, parseOrigin, resolveSite } from "../src/lib/seo/site-origin.mjs";

/* Which address the site publishes, and whether a deployment may be indexed.
   Every production, preview and local combination the site can be built in,
   including the missing and malformed values that used to fall through to
   localhost or to whichever domain Vercel listed first. */

const prod = (extra: Record<string, string> = {}) => ({ VERCEL_ENV: "production", NODE_ENV: "production", ...extra });
const preview = (extra: Record<string, string> = {}) => ({ VERCEL_ENV: "preview", NODE_ENV: "production", ...extra });

test("production with the address set publishes exactly that origin and is indexable", () => {
  const s = resolveSite(prod({ NEXT_PUBLIC_SITE_URL: "https://itsdoordie.site" }));
  assert.equal(s.origin, "https://itsdoordie.site");
  assert.equal(s.source, "NEXT_PUBLIC_SITE_URL");
  assert.equal(s.indexable, true);
  assert.equal(s.deployment, "production");
  assert.deepEqual(s.errors, []);
  assert.deepEqual(s.warnings, []);
  assert.equal(s.alias, "www.itsdoordie.site");
});

test("a trailing slash, a path or a missing scheme still give the bare origin", () => {
  assert.equal(resolveSite(prod({ NEXT_PUBLIC_SITE_URL: "https://itsdoordie.site/" })).origin, "https://itsdoordie.site");
  const pathy = resolveSite(prod({ NEXT_PUBLIC_SITE_URL: "https://itsdoordie.site/home?x=1" }));
  assert.equal(pathy.origin, "https://itsdoordie.site");
  assert.match(pathy.warnings.join(" "), /only https:\/\/itsdoordie\.site is used/);
  const bare = resolveSite(prod({ NEXT_PUBLIC_SITE_URL: "  itsdoordie.site  " }));
  assert.equal(bare.origin, "https://itsdoordie.site");
  assert.deepEqual(bare.errors, []);
  assert.match(bare.warnings.join(" "), /no scheme/);
});

test("production without the address falls back to the project's domain, never localhost or a Vercel host", () => {
  const s = resolveSite(prod({ VERCEL_PROJECT_PRODUCTION_URL: "npa-27-853v.vercel.app" }));
  assert.equal(s.origin, PRODUCTION_ORIGIN);
  assert.equal(s.source, "PRODUCTION_ORIGIN");
  assert.equal(s.indexable, true);
  assert.deepEqual(s.errors, []);
  assert.match(s.warnings.join(" "), /NEXT_PUBLIC_SITE_URL is not set/);
  assert.match(s.warnings.join(" "), /Vercel reports https:\/\/npa-27-853v\.vercel\.app/);
  // Vercel agreeing with the default is not worth a warning of its own.
  const agreeing = resolveSite(prod({ VERCEL_PROJECT_PRODUCTION_URL: "itsdoordie.site" }));
  assert.equal(agreeing.warnings.filter((w) => w.startsWith("Vercel reports")).length, 0);
});

test("an address that would publish the wrong canonical stops a production build", () => {
  for (const bad of ["http://itsdoordie.site", "http://localhost:3000", "https://localhost", "not a url", "ftp://itsdoordie.site", "https://user:pw@itsdoordie.site", "https://itsdoordie.site."]) {
    const s = resolveSite(prod({ NEXT_PUBLIC_SITE_URL: bad }));
    assert.ok(s.errors.length > 0, `expected an error for ${bad}`);
    // Even then the resolved origin is never local or http.
    assert.equal(s.origin, PRODUCTION_ORIGIN, bad);
  }
});

test("the same mistakes outside production only warn, and change nothing indexable", () => {
  for (const bad of ["http://itsdoordie.site", "not a url"]) {
    const s = resolveSite(preview({ NEXT_PUBLIC_SITE_URL: bad }));
    assert.deepEqual(s.errors, [], bad);
    assert.ok(s.warnings.length > 0, bad);
    assert.equal(s.indexable, false, bad);
  }
});

test("previews are never indexable, whatever they are told, and point at the production domain", () => {
  assert.equal(resolveSite(preview()).indexable, false);
  assert.equal(resolveSite(preview()).origin, PRODUCTION_ORIGIN);
  assert.equal(resolveSite(preview({ NEXT_PUBLIC_SITE_URL: "https://itsdoordie.site" })).indexable, false);
  assert.equal(resolveSite(preview({ NEXT_PUBLIC_SITE_URL: "https://itsdoordie.site" })).alias, null);
  assert.equal(resolveSite({ VERCEL_ENV: "development", NODE_ENV: "development" }).indexable, false);
});

test("local development and test runs are localhost and never indexable", () => {
  for (const env of [{ NODE_ENV: "development" }, { NODE_ENV: "test" }, {}, { NODE_ENV: "production" }]) {
    const s = resolveSite(env);
    assert.equal(s.origin, "http://localhost:3000");
    assert.equal(s.indexable, false);
    assert.equal(s.deployment, "local");
    assert.deepEqual(s.errors, []);
  }
  // A local production build pointed at localhost stays local.
  assert.equal(resolveSite({ NODE_ENV: "production", NEXT_PUBLIC_SITE_URL: "http://localhost:3000" }).indexable, false);
});

test("a self-hosted production build is indexable only when it names a public https address", () => {
  const s = resolveSite({ NODE_ENV: "production", NEXT_PUBLIC_SITE_URL: "https://example.org" });
  assert.equal(s.indexable, true);
  assert.equal(s.origin, "https://example.org");
  assert.equal(resolveSite({ NODE_ENV: "production", NEXT_PUBLIC_SITE_URL: "http://example.org" }).indexable, false);
});

test("www and bare spellings redirect to each other, and nothing else gets a twin", () => {
  assert.equal(aliasHost("itsdoordie.site"), "www.itsdoordie.site");
  assert.equal(aliasHost("www.itsdoordie.site"), "itsdoordie.site");
  assert.equal(aliasHost("npa-27-853v.vercel.app"), null);
  assert.equal(aliasHost("localhost"), null);
  assert.equal(aliasHost("127.0.0.1"), null);
  assert.equal(aliasHost("www.site"), null, "a single-label bare name is not a domain");
  assert.equal(resolveSite(prod({ NEXT_PUBLIC_SITE_URL: "https://www.itsdoordie.site" })).alias, "itsdoordie.site");
});

test("host matchers escape dots, so www.itsdoordie.site can't match wwwxitsdoordie.site", () => {
  const matcher = new RegExp(`^${hostMatcher("www.itsdoordie.site")}$`);
  assert.ok(matcher.test("www.itsdoordie.site"));
  assert.ok(!matcher.test("wwwxitsdoordieysite"));
});

test("parseOrigin reports nothing for an empty value", () => {
  assert.equal(parseOrigin(undefined), null);
  assert.equal(parseOrigin("   "), null);
});
