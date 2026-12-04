import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { latestRelease, releaseHistory, resolveRelease, RELEASE_CATALOG } from "@/lib/discover/catalog";
import { announcementDecision, discoverHold, type DiscoverSignals } from "@/lib/discover/eligibility";
import { discoverHref, entryPointVisible, parseDiscoverPath, publicReleaseView } from "@/lib/discover/integration";
import { DISCOVER_THEMES, MIN_TOUCH_TARGET_PX, MOTION, REDUCED_MOTION } from "@/lib/discover/presentation";
import { THE_NEXT_CHAPTER } from "@/lib/discover/releases/the-next-chapter";
import type { DiscoverRelease } from "@/lib/discover/schema";
import {
  AGGREGATE_MIN_COUNT,
  canManageReleases,
  canPublishReleases,
  canReadReleaseInsights,
  presentAggregate,
  RELEASE_PERMISSIONS,
  ROLE_GRANTS,
  STUDIO_AUDIT_ACTIONS,
} from "@/lib/discover/studio";
import { holdReason } from "@/lib/popups/delivery";
import { PERMISSIONS, PLATFORM_ROLES, permissionsFor } from "@/lib/platform/roles";
import { THEME_MODES } from "@/lib/theme";

/* ════════════════════════════════════════════════════════════════
   PROJECT DISCOVER — integration with the rest of DoOrDie
   When an announcement may appear, who may publish, how routes read,
   what the public page may show, and that every entry point Phase 03
   adds exists only where Discover does (never in production yet).
   ════════════════════════════════════════════════════════════════ */

const root = process.cwd();
const NOW = 1_800_000_000_000;
const calm: DiscoverSignals = {
  visible: true,
  overlayOpen: false,
  shellBlocked: false,
  walkthroughOpen: false,
  captureOpen: false,
  editing: false,
  lastInputAt: NOW - 60_000,
  openingStartedAt: NOW - 60_000,
  lastInterruptionAt: 0,
  focusActive: false,
  echoActive: false,
  unsavedWork: false,
  uploadsPending: false,
  accountTransition: false,
  popupShowing: false,
};

test("an announcement waits for every sensitive moment, then for Popup Studio's own safe moment", () => {
  assert.equal(discoverHold(calm, NOW), null);
  const cases: [Partial<DiscoverSignals>, string][] = [
    [{ accountTransition: true }, "account"],
    [{ focusActive: true }, "focus"],
    [{ echoActive: true }, "echo"],
    [{ unsavedWork: true }, "unsaved"],
    [{ uploadsPending: true }, "uploading"],
    [{ popupShowing: true }, "popup"],
    [{ visible: false }, "hidden"],
    [{ overlayOpen: true }, "overlay"],
    [{ walkthroughOpen: true }, "walkthrough"],
    [{ captureOpen: true }, "capture"],
    [{ editing: true }, "editing"],
    [{ lastInputAt: NOW - 1_000 }, "typing"],
    [{ openingStartedAt: NOW - 1_000 }, "settling"],
    [{ lastInterruptionAt: NOW - 60_000 }, "interrupted"],
  ];
  for (const [over, hold] of cases) assert.equal(discoverHold({ ...calm, ...over }, NOW), hold, hold);
  // Popup Studio's rules are reused, not copied: every one of its holds still applies.
  for (const [over] of cases.slice(6)) assert.equal(discoverHold({ ...calm, ...over }, NOW), holdReason({ ...calm, ...over }, NOW));
});

const published = (over: Partial<DiscoverRelease> = {}): DiscoverRelease => ({ ...structuredClone(THE_NEXT_CHAPTER), status: "published", publishedAt: "2026-12-10T05:00:00Z", ...over });

test("announcement policy: once per announcement revision, only the latest, never in the demo or during setup", () => {
  const r = published();
  const base = { release: r, latestId: r.id, record: undefined, viewer: "student" as const, onboardedAt: "2026-11-20" };
  assert.equal(announcementDecision(base), "announce");
  assert.equal(announcementDecision({ ...base, release: { ...r, status: "draft", publishedAt: undefined } }), "none", "a draft is never announced");
  assert.equal(announcementDecision({ ...base, latestId: "a-newer-release" }), "none", "older releases are never announced");
  assert.equal(announcementDecision({ ...base, viewer: "demo" }), "none");
  assert.equal(announcementDecision({ ...base, viewer: "public" }), "none");
  assert.equal(announcementDecision({ ...base, onboardedAt: undefined }), "none", "not during first-run setup");
  assert.equal(announcementDecision({ ...base, release: { ...r, kind: "minor" } }), "none");
  assert.equal(announcementDecision({ ...base, release: { ...r, announcement: { enabled: false, announceRevision: 1 } } }), "none");
  const dismissed = { v: 1, status: "started" as const, at: "2026-12-11T00:00:00Z", chapters: [], seen: 1 };
  assert.equal(announcementDecision({ ...base, record: dismissed }), "none", "dismissed stays dismissed");
  const completed = { v: 1, status: "completed" as const, at: "2026-12-11T00:00:00Z", chapters: [], seen: 1 };
  assert.equal(announcementDecision({ ...base, record: completed }), "none");
  const again = { ...r, revision: 2, announcement: { enabled: true, announceRevision: 2 } };
  assert.equal(announcementDecision({ ...base, release: again, record: dismissed }), "announce", "only a deliberately re-announced revision comes back");
  assert.equal(announcementDecision({ ...base, release: { ...r, revision: 2 }, record: dismissed }), "none", "a quiet revision doesn't");
  assert.equal(announcementDecision({ ...base, onboardedAt: "2026-12-12" }), "offer", "a student who joined after publication gets a quiet card");
});

test("manual entry points always work once a release is live, and never before", () => {
  const latest = { id: "the-next-chapter", status: "published" as const };
  for (const entry of ["help-feedback", "settings-history", "workspace", "home-card"] as const) {
    assert.equal(entryPointVisible({ entry, latest, record: undefined, viewer: "student" }), true, entry);
    assert.equal(entryPointVisible({ entry, latest: null, record: undefined, viewer: "student" }), false, entry);
    assert.equal(entryPointVisible({ entry, latest, record: undefined, viewer: "public" }), false, `${entry} on the public site`);
  }
  // Home's card stays once the release is explored, quieter (summary.ts entryAction).
  assert.equal(entryPointVisible({ entry: "home-card", latest, record: { v: 1, status: "completed", at: "2026-12-11T00:00:00Z", chapters: [] }, viewer: "student" }), true);
  assert.equal(entryPointVisible({ entry: "popup-announcement", latest, record: undefined, viewer: "demo" }), false);
  assert.equal(entryPointVisible({ entry: "public-whats-new", latest, record: undefined, viewer: "public" }), true);
});

test("nothing is published in Phase 01: no latest release, no history, nothing for any entry point", () => {
  assert.equal(latestRelease(), null);
  assert.deepEqual(releaseHistory(), []);
  assert.ok(RELEASE_CATALOG.every((r) => r.status === "draft"));
  assert.equal(publicReleaseView(resolveRelease(THE_NEXT_CHAPTER)), null, "a draft has no public page");
});

test("Release Studio's permissions: Super Admin publishes, Admins prepare and read the figures, Moderators have neither", () => {
  for (const p of Object.values(RELEASE_PERMISSIONS)) assert.ok((PERMISSIONS as readonly string[]).includes(p), `${p} is a platform permission`);
  for (const role of PLATFORM_ROLES) {
    for (const flags of [{}, { adminsReadAudit: true, moderatorsHandleFeedback: true, moderatorsHideReviews: true }]) {
      const actor = { permissions: permissionsFor(role, flags) };
      assert.deepEqual(
        Object.values(RELEASE_PERMISSIONS).filter((p) => (actor.permissions as string[]).includes(p)).sort(),
        [...ROLE_GRANTS[role]].sort(),
        `${role} with ${JSON.stringify(flags)}`,
      );
    }
  }
  assert.equal(canPublishReleases({ permissions: permissionsFor("super_admin") }), true);
  assert.equal(canPublishReleases({ permissions: permissionsFor("admin", { adminsReadAudit: true }) }), false, "Admins prepare; only a Super Admin publishes");
  assert.equal(canManageReleases({ permissions: permissionsFor("admin") }), true);
  assert.equal(canReadReleaseInsights({ permissions: permissionsFor("admin") }), true);
  assert.equal(canManageReleases({ permissions: permissionsFor("moderator", { moderatorsHandleFeedback: true }) }), false);
  assert.equal(canPublishReleases(null), false);
  for (const a of STUDIO_AUDIT_ACTIONS) assert.match(a, /^[a-z_]+\.[a-z_]+$/, "fits platform_admin_audit_log's check");
});

test("aggregate progress never shows a count small enough to single anyone out", () => {
  assert.deepEqual(presentAggregate({ releaseId: "x", revision: 1, started: 3, completed: 12, dismissed: 0, asOf: "2026-12-10T00:00:00Z" }), { started: `fewer than ${AGGREGATE_MIN_COUNT}`, completed: "12", dismissed: `fewer than ${AGGREGATE_MIN_COUNT}` });
  assert.equal(presentAggregate({ releaseId: "x", revision: 1, started: -1, completed: 1.5, dismissed: 5, asOf: "" }).started, "unknown");
});

test("routes are real addresses that read back exactly, and nothing else is accepted", () => {
  const routes = [{ kind: "latest" }, { kind: "release", release: "the-next-chapter" }, { kind: "chapter", release: "the-next-chapter", chapter: "a-more-personal-space" }, { kind: "all-changes", release: "the-next-chapter" }] as const;
  for (const route of routes) assert.deepEqual(parseDiscoverPath(discoverHref(route)), { base: "/discover", route });
  assert.deepEqual(parseDiscoverPath("/whats-new/the-next-chapter"), { base: "/whats-new", route: { kind: "release", release: "the-next-chapter" } });
  assert.deepEqual(parseDiscoverPath("/discover/the-next-chapter/?x=1#y"), { base: "/discover", route: { kind: "release", release: "the-next-chapter" } });
  for (const bad of ["/discover/../admin", "/discover/The-Next", "/discover/a/b/c", "/whats-new/the-next-chapter/a-more-personal-space", "/dashboard", "/discover/%3Cscript%3E"]) assert.equal(parseDiscoverPath(bad), null, bad);
});

test("the public page shows only public-safe features and public links, with no demonstrations", () => {
  const view = publicReleaseView(resolveRelease(published()))!;
  assert.ok(view);
  for (const c of view.chapters) {
    assert.ok(c.features.length > 0);
    for (const f of c.features) assert.equal(f.publicSafe, true, f.id);
    for (const a of c.actions) assert.equal(a.kind, "open");
    assert.equal("demonstration" in c, false);
  }
  const ids = view.chapters.flatMap((c) => c.features.map((f) => f.id));
  for (const hidden of ["echo-typed-entry", "focus-mode", "echo-duplicate-protection", "data-guardian-center"]) assert.ok(!ids.includes(hidden), hidden);
  assert.ok(view.allChanges.features.every((f) => f.publicSafe));
  assert.equal(publicReleaseView(resolveRelease(published({ availability: { students: true, demo: true, public: false } }))), null);
});

test("every route and entry point Discover adds exists only where Discover does: no menu entry, no dock change", () => {
  const walk = (d: string): string[] => readdirSync(d).flatMap((n) => (statSync(join(d, n)).isDirectory() ? [join(d, n), ...walk(join(d, n))] : []));
  const dirs = walk(join(root, "src/app")).map((d) => d.slice(root.length + 1).split("\\").join("/"));
  assert.deepEqual(
    dirs.filter((d) => /(^|\/)(discover|whats-new|release-preview|releases)(\/|$)/.test(d)).sort(),
    [
      "src/app/(marketing)/whats-new",
      "src/app/(marketing)/whats-new/[release]",
      "src/app/(product)/(admin)/admin/releases",
      "src/app/(product)/(admin)/admin/releases/[id]",
      "src/app/(product)/(admin)/admin/releases/new",
      "src/app/(product)/(admin)/admin/releases/prepare",
      "src/app/(product)/(app)/discover",
      "src/app/(product)/(app)/discover/[[...path]]",
      "src/app/release-preview",
    ],
  );
  // Where Discover is off its addresses are rewritten to no route at all, so they are real 404s
  // before any page runs (next.config.mjs); each page also says notFound() on its own.
  const config = readFileSync(join(root, "next.config.mjs"), "utf8");
  assert.match(config, /if \(discoverMode !== "off"\) return \[\];/);
  for (const source of ["/discover", "/discover/:path*", "/admin/releases", "/admin/releases/:path*", "/release-preview", "/whats-new", "/whats-new/:path*"]) assert.ok(config.includes(`"${source}"`), source);
  // Each page is a 404 where Discover is off, whatever is asked for.
  const route = readFileSync(join(root, "src/app/(product)/(app)/discover/[[...path]]/page.tsx"), "utf8");
  assert.match(route, /if \(discoverMode\(\) !== "preview"\) return \[\];/);
  assert.match(route, /if \(discoverMode\(\) === "off"\) notFound\(\);/);
  for (const f of ["src/app/release-preview/page.tsx", "src/app/(product)/(admin)/admin/releases/page.tsx", "src/app/(product)/(admin)/admin/releases/[id]/page.tsx", "src/app/(product)/(admin)/admin/releases/new/page.tsx", "src/app/(product)/(admin)/admin/releases/prepare/page.tsx"]) {
    assert.match(readFileSync(join(root, f), "utf8"), /if \(!discoverEnabled\(\)\) notFound\(\);/, f);
  }
  assert.match(readFileSync(join(root, "src/lib/release-studio/published.ts"), "utf8"), /if \(mode === "off"\) return null;/);
  assert.ok(!/discover|what'?s new/i.test(readFileSync(join(root, "src/lib/nav.ts"), "utf8")), "no menu entry");
  // Home's card, Help, Settings and the popup host reach Discover only through gate.ts, where every
  // export is chosen by the build switch written out on its own line, with `require` in the branch
  // that runs: webpack drops the other branch, so production carries none of it (an `import` would
  // ship whatever the switch says).
  const gate = readFileSync(join(root, "src/components/discover/entry/gate.ts"), "utf8");
  const exports = [...gate.matchAll(/^export const (\w+)[^\n]* =\n\s*(.*)$/gm)];
  assert.equal(exports.length, 7, "the gate's exports");
  for (const [, name, line] of exports) {
    assert.match(line, /^process\.env\.NEXT_PUBLIC_DISCOVER_MODE === "preview" \|\| process\.env\.NEXT_PUBLIC_DISCOVER_MODE === "live"$|^process\.env\.NEXT_PUBLIC_DISCOVER_MODE === "preview" \|\| process\.env\.NEXT_PUBLIC_DISCOVER_MODE === "live" \? require\(/, name);
  }
  assert.doesNotMatch(gate.replace(/^\s*(\/\/|\/\*|\*).*$/gm, ""), /^import (?!type )/m, "the gate imports nothing at run time");
  const users: Record<string, RegExp> = {
    "src/app/(product)/(app)/dashboard/page.tsx": /from "@\/components\/discover\/entry\/gate"/,
    "src/app/(product)/(app)/settings/page.tsx": /from "@\/components\/discover\/entry\/gate"/,
    "src/components/help/help-feedback.tsx": /from "@\/components\/discover\/entry\/gate"/,
    "src/components/help/demo-help.tsx": /from "@\/components\/discover\/entry\/gate"/,
    "src/components/popups/popup-host.tsx": /from "@\/components\/discover\/entry\/gate"/,
    // REVEL's "See what's new", offered only when Release Studio has published a release.
    "src/components/pwa/update-capsule.tsx": /from "@\/components\/discover\/entry\/gate"/,
  };
  for (const [f, re] of Object.entries(users)) {
    const src = readFileSync(join(root, f), "utf8");
    assert.match(src, re, f);
    assert.doesNotMatch(src, /from "@\/(components\/discover\/entry\/(home-card|product-updates|help-entry)|lib\/discover\/(summary|announcement|eligibility|progress))"/, `${f} imports Discover past the gate`);
  }
  for (const f of ["src/components/layout/sidebar.tsx", "src/components/layout/topbar.tsx"]) {
    if (existsSync(join(root, f))) assert.ok(!/["'`]\/discover/.test(readFileSync(join(root, f), "utf8")), `${f} links to Discover`);
  }
  for (const f of ["src/components/layout/bottom-nav.tsx", "src/components/layout/radial-action-wheel.tsx", "src/lib/radial-actions.ts"]) {
    assert.ok(existsSync(join(root, f)));
    assert.ok(!/discover/i.test(readFileSync(join(root, f), "utf8")), `${f} is untouched by Discover`);
  }
});

test("the presentation contract follows the app's own rules", () => {
  assert.deepEqual([...DISCOVER_THEMES].sort(), THEME_MODES.map((m) => m.id).sort(), "exactly the four themes, no fifth");
  assert.ok(Object.values(REDUCED_MOTION).every((m) => m === "still"));
  assert.ok(MOTION.maxUnrequestedMotionMs <= 5000);
  assert.ok(MIN_TOUCH_TARGET_PX >= 44);
});
