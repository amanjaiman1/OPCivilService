import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { COOKIE_POLICY_HREF, CONSENT_KEY, analyticsCookieNames, cookieDomains } from "@/components/marketing/cookie-consent";

/* The cookie banner and Cookie settings (components/marketing/cookie-consent.tsx):
   no choice favoured, a way back from every page, Google's cookies found and
   removed on withdrawal, and the stored values every script already reads.
   The browser checks are in tests/e2e/home.e2e.mjs ("Cookie consent: …"). */

const src = (...p: string[]) => readFileSync(join(process.cwd(), "src", ...p), "utf8");
const consent = src("components", "marketing", "cookie-consent.tsx");

test("Reject all and Accept all look the same, and nothing is preselected", () => {
  const reject = consent.match(/onClick=\{onReject\} className=\{(\w+)\}/)?.[1];
  const accept = consent.match(/onClick=\{onAccept\} className=\{(\w+)\}/)?.[1];
  assert.ok(reject && accept, "both buttons found");
  assert.equal(reject, accept, "the same class for both");
  // The switch starts at the current choice: off until analytics was granted.
  assert.match(src("components", "marketing", "analytics.tsx"), /analytics=\{choice === "granted"\}/);
});

test("the stored choice keeps its key and values, so every earlier choice still counts", () => {
  assert.equal(CONSENT_KEY, "doordie-analytics-consent");
  const analytics = src("components", "marketing", "analytics.tsx");
  assert.match(analytics, /v === "granted" \|\| v === "denied"/);
});

test("Cookie settings are at the foot of every public page, and lead to the policy where there are none", () => {
  assert.match(src("components", "marketing", "site-footer.tsx"), /<CookieSettingsLink /);
  assert.equal(COOKIE_POLICY_HREF, "/privacy-policy#analytics");
  const policy = src("app", "(marketing)", "privacy-policy", "page.tsx");
  assert.match(policy, /<h3 id="analytics">/, "the link's target exists");
  assert.match(policy, /<CookieSettingsButton \/>/);
  // The banner is first in the page's order.
  const layout = src("app", "(marketing)", "layout.tsx");
  assert.ok(layout.indexOf("<Analytics includeTagManager />") < layout.indexOf('href="#main"'), "before the skip link");
});

test("Google's cookies are found by name, and removed from the host and each parent domain", () => {
  assert.deepEqual(analyticsCookieNames("_ga=GA1.1.1; _ga_ABC123=GS1; theme=dark; _gid=GA1; _gat_UA-1=1; _gcl_au=1.1; _gallery=1; doordie=1"), [
    "_ga",
    "_ga_ABC123",
    "_gid",
    "_gat_UA-1",
    "_gcl_au",
  ]);
  assert.deepEqual(analyticsCookieNames(""), []);
  assert.deepEqual(cookieDomains("www.itsdoordie.site"), ["", ".www.itsdoordie.site", ".itsdoordie.site"]);
  assert.deepEqual(cookieDomains("itsdoordie.site"), ["", ".itsdoordie.site"]);
  assert.deepEqual(cookieDomains("localhost"), [""]);
  assert.deepEqual(cookieDomains("127.0.0.1"), [""]);
});
