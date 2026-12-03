import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { GTM_ID, isPrivatePath, PRIVATE_SEGMENTS } from "@/lib/analytics-isolation";

/* ════════════════════════════════════════════════════════════════
   GOOGLE TAGS STAY ON THE PUBLIC SITE (lib/analytics-isolation.ts)
   The list of private pages is the app's own folders: every page of
   the app, the sign-in screens and the Admin Center is on it, and no
   page of the public site is. The browser half (a link opening the app
   as a new page, the private layout reloading a page that still has a
   container) is proven in tests/e2e/release.e2e.mjs.
   ════════════════════════════════════════════════════════════════ */

const app = join(process.cwd(), "src/app");
/** A route group's top-level route folders: not groups, not private folders, not files. */
const routes = (dir: string) =>
  readdirSync(join(app, dir)).filter((n) => statSync(join(app, dir, n)).isDirectory() && !n.startsWith("(") && !n.startsWith("_") && !n.startsWith("["));

test("every private page is on the list: the app, the sign-in screens, the Admin Center, email links", () => {
  // src/app/auth is a route of its own (/auth/confirm, the email links).
  const privateRoutes = [...routes("(product)/(app)"), ...routes("(product)/(auth)"), ...routes("(product)/(admin)"), "auth"];
  assert.ok(privateRoutes.length > 20, `found only ${privateRoutes.length} private routes`);
  for (const r of privateRoutes) {
    assert.ok((PRIVATE_SEGMENTS as readonly string[]).includes(r), `/${r} isn't on the private list`);
    assert.ok(isPrivatePath(`/${r}`) && isPrivatePath(`/${r}/anything?x=1`), `/${r} isn't treated as private`);
  }
});

test("no page of the public site is on it", () => {
  for (const r of routes("(marketing)")) assert.ok(!isPrivatePath(`/${r}`), `the public /${r} is treated as private`);
  for (const p of ["/", "/features", "/demo", "/blog/x", "/privacy-policy"]) assert.ok(!isPrivatePath(p), p);
});

test("the container id is the one the public site loads", () => {
  const analytics = readFileSync(join(process.cwd(), "src/components/marketing/analytics.tsx"), "utf8");
  assert.match(analytics, /from "@\/lib\/analytics-isolation"/);
  // One place holds the id: the public site loads it from there, and the guard looks for it there.
  assert.ok(!/GTM-[A-Z0-9]+/.test(analytics), "analytics.tsx hard-codes a container id of its own");
  assert.match(GTM_ID, /^GTM-[A-Z0-9]+$/);
  // The private side's layout wraps everything in the guard.
  const layout = readFileSync(join(app, "(product)/layout.tsx"), "utf8");
  assert.match(layout, /<PrivateDocument>/);
});
