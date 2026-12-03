import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { latestRelease, releaseFingerprint, releaseHistory, resolveRelease, RELEASE_CATALOG } from "@/lib/discover/catalog";
import { announcementDecision, discoverHold, type DiscoverSignals } from "@/lib/discover/eligibility";
import { discoverHref, entryPointVisible, parseDiscoverPath, publicReleaseView } from "@/lib/discover/integration";
import { DISCOVER_THEMES, MIN_TOUCH_TARGET_PX, MOTION, REDUCED_MOTION } from "@/lib/discover/presentation";
import { THE_NEXT_CHAPTER } from "@/lib/discover/releases/the-next-chapter";
import type { DiscoverRelease } from "@/lib/discover/schema";
import {
  AGGREGATE_MIN_COUNT,
  canManageReleases,
  canPublishReleases,
  parsePublicationRecord,
  planStudioRequest,
  presentAggregate,
  PROPOSED_ROLE_GRANTS,
  RELEASE_PERMISSIONS,
  STUDIO_AUDIT_ACTIONS,
  type CatalogFacts,
  type PublicationRecord,
  type StudioContext,
} from "@/lib/discover/studio";
import { holdReason } from "@/lib/popups/delivery";
import { PERMISSIONS, PLATFORM_ROLES, permissionsFor } from "@/lib/platform/roles";
import { THEME_MODES } from "@/lib/theme";

/* ════════════════════════════════════════════════════════════════
   PROJECT DISCOVER — integration with the rest of DoOrDie
   When an announcement may appear, who may publish (nobody yet), how
   routes read, what the public page may show, and that Phase 01
   changes nothing a student can reach.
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
  for (const entry of ["help-feedback", "settings-history", "workspace"] as const) {
    assert.equal(entryPointVisible({ entry, latest, record: undefined, viewer: "student", homeCardDismissed: true }), true, entry);
    assert.equal(entryPointVisible({ entry, latest: null, record: undefined, viewer: "student", homeCardDismissed: false }), false, entry);
  }
  assert.equal(entryPointVisible({ entry: "home-card", latest, record: undefined, viewer: "student", homeCardDismissed: true }), false, "the Home card can be dismissed");
  assert.equal(entryPointVisible({ entry: "home-card", latest, record: { v: 1, status: "completed", at: "2026-12-11T00:00:00Z", chapters: [] }, viewer: "student", homeCardDismissed: false }), false);
  assert.equal(entryPointVisible({ entry: "popup-announcement", latest, record: undefined, viewer: "demo", homeCardDismissed: false }), false);
});

test("nothing is published in Phase 01: no latest release, no history, nothing for any entry point", () => {
  assert.equal(latestRelease(), null);
  assert.deepEqual(releaseHistory(), []);
  assert.ok(RELEASE_CATALOG.every((r) => r.status === "draft"));
  assert.equal(publicReleaseView(resolveRelease(THE_NEXT_CHAPTER)), null, "a draft has no public page");
});

test("Release Studio's permissions exist in no role yet, so nobody can publish", () => {
  for (const p of Object.values(RELEASE_PERMISSIONS)) assert.ok(!(PERMISSIONS as readonly string[]).includes(p), `${p} must arrive with its SQL in Phase 03`);
  for (const role of PLATFORM_ROLES) {
    const actor = { permissions: permissionsFor(role, { adminsReadAudit: true, moderatorsHandleFeedback: true }) };
    assert.equal(canPublishReleases(actor), false, role);
    assert.equal(canManageReleases(actor), false, role);
  }
  assert.equal(canPublishReleases(null), false);
  assert.deepEqual(PROPOSED_ROLE_GRANTS.moderator, []);
  assert.ok(!(PROPOSED_ROLE_GRANTS.admin as readonly string[]).includes(RELEASE_PERMISSIONS.publish), "Admins prepare; only a Super Admin publishes");
  for (const a of STUDIO_AUDIT_ACTIONS) assert.match(a, /^[a-z_]+\.[a-z_]+$/, "fits platform_admin_audit_log's check");
});

function studio(over: Partial<StudioContext> = {}): StudioContext {
  const fp = releaseFingerprint(THE_NEXT_CHAPTER);
  const catalog: CatalogFacts = { get: (id) => (id === THE_NEXT_CHAPTER.id ? { revision: 1, fingerprint: fp, valid: true, issues: [] } : undefined) };
  return { actor: { userId: "u1", permissions: [RELEASE_PERMISSIONS.manage, RELEASE_PERMISSIONS.publish] }, mode: "cloud", current: null, catalog, now: "2026-12-10T05:00:00.000Z", ...over };
}

test("publishing: an explicit request by a permitted administrator, for exactly what was previewed", () => {
  const fp = releaseFingerprint(THE_NEXT_CHAPTER);
  const req = { action: "publish" as const, releaseId: THE_NEXT_CHAPTER.id, revision: 1, fingerprint: fp, announce: true };
  const ok = planStudioRequest(req, studio());
  assert.ok(ok.ok);
  assert.deepEqual(ok.ok && ok.record, { releaseId: "the-next-chapter", revision: 1, fingerprint: fp, state: "published", publishedAt: "2026-12-10T05:00:00.000Z", announce: true });
  assert.equal(ok.ok && ok.audit.action, "discover.publish");
  const refused = (c: Partial<StudioContext>, r = req) => {
    const p = planStudioRequest(r, studio(c));
    return p.ok ? "" : p.reason;
  };
  assert.match(refused({ mode: "demo" }), /demo/);
  assert.match(refused({ actor: null }), /Sign in/);
  assert.match(refused({ actor: { userId: "u2", permissions: permissionsFor("super_admin") } }), /releases\.publish/, "today's Super Admin lacks the permission");
  assert.match(refused({ actor: { userId: "u3", permissions: [RELEASE_PERMISSIONS.manage] } }), /releases\.publish/);
  assert.match(refused({}, { ...req, fingerprint: "0".repeat(16) }), /changed since it was previewed/);
  assert.match(refused({}, { ...req, revision: 2 }), /revision 1/);
  assert.match(refused({}, { ...req, releaseId: "nope" }), /catalog/);
  assert.match(refused({ catalog: { get: () => ({ revision: 1, fingerprint: fp, valid: false, issues: [{ path: "x", code: "text", message: "x" }] }) } }), /doesn't validate/);
  const current: PublicationRecord = { releaseId: THE_NEXT_CHAPTER.id, revision: 2, fingerprint: "a".repeat(16), state: "published", publishedAt: "2026-12-09T00:00:00Z", announce: true };
  assert.match(refused({ current }), /later revision/);
});

test("archive, withdraw and linking an announcement campaign", () => {
  const current: PublicationRecord = { releaseId: THE_NEXT_CHAPTER.id, revision: 1, fingerprint: releaseFingerprint(THE_NEXT_CHAPTER), state: "published", publishedAt: "2026-12-10T05:00:00Z", announce: true };
  const archive = planStudioRequest({ action: "archive", releaseId: THE_NEXT_CHAPTER.id }, studio({ current }));
  assert.ok(archive.ok && archive.record?.state === "archived" && archive.record.announce === false);
  const withdraw = planStudioRequest({ action: "withdraw", releaseId: THE_NEXT_CHAPTER.id }, studio({ current }));
  assert.ok(withdraw.ok && withdraw.record?.state === "withdrawn");
  assert.equal(planStudioRequest({ action: "archive", releaseId: THE_NEXT_CHAPTER.id }, studio()).ok, false, "only the published release");
  const campaign = "3f1c2b8e-1a2b-4c3d-8e9f-0a1b2c3d4e5f";
  const link = planStudioRequest({ action: "link-popup", releaseId: THE_NEXT_CHAPTER.id, campaignId: campaign }, studio({ current, actor: { userId: "u4", permissions: [RELEASE_PERMISSIONS.manage] } }));
  assert.ok(link.ok && link.record?.popupCampaignId === campaign);
  assert.equal(planStudioRequest({ action: "link-popup", releaseId: THE_NEXT_CHAPTER.id, campaignId: "x" }, studio({ current })).ok, false);
});

test("the publication record is read strictly at the trust boundary", () => {
  const good = { releaseId: "the-next-chapter", revision: 1, fingerprint: "0123456789abcdef", state: "published", publishedAt: "2026-12-10T05:00:00Z", announce: true };
  assert.deepEqual(parsePublicationRecord(good), good);
  for (const bad of [null, [], { ...good, extra: 1 }, { ...good, revision: 0 }, { ...good, fingerprint: "xyz" }, { ...good, state: "live" }, { ...good, releaseId: "../x" }, { ...good, popupCampaignId: "nope" }, { ...good, announce: "yes" }]) {
    assert.equal(parsePublicationRecord(bad), null, JSON.stringify(bad));
  }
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

test("Phase 02 adds one gated route and nothing a student can reach: no menu entry, no dock change, no public page", () => {
  const walk = (d: string): string[] => readdirSync(d).flatMap((n) => (statSync(join(d, n)).isDirectory() ? [join(d, n), ...walk(join(d, n))] : []));
  const dirs = walk(join(root, "src/app")).map((d) => d.slice(root.length + 1).split("\\").join("/"));
  // The workspace, only: no /whats-new yet (Phase 03), and no second way to the workspace.
  assert.deepEqual(
    dirs.filter((d) => /(^|\/)(discover|whats-new)(\/|$)/.test(d)),
    ["src/app/(product)/(app)/discover", "src/app/(product)/(app)/discover/[[...path]]"],
  );
  const route = readFileSync(join(root, "src/app/(product)/(app)/discover/[[...path]]/page.tsx"), "utf8");
  // Every address is built ahead, none beyond them; and none at all unless Discover is a preview.
  assert.match(route, /export const dynamicParams = false;/);
  assert.match(route, /if \(discoverMode\(\) !== "preview"\) return \[\];/);
  assert.match(route, /if \(discoverMode\(\) !== "preview"\) notFound\(\);/);
  assert.ok(!/discover|what'?s new/i.test(readFileSync(join(root, "src/lib/nav.ts"), "utf8")), "no menu entry");
  // No entry point links to it yet: Home's card, Help and Settings come with Phase 03's publication.
  for (const f of ["src/app/(product)/(app)/dashboard/page.tsx", "src/app/(product)/(app)/settings/page.tsx", "src/components/help/help-feedback.tsx", "src/components/layout/sidebar.tsx", "src/components/layout/topbar.tsx"]) {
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
