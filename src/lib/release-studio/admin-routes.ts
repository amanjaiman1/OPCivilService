/* ════════════════════════════════════════════════════════════════
   RELEASE STUDIO IN THE ADMIN API (Project DISCOVER, Phase 03)
   Every route names its permission; the dispatcher checks it before
   anything here runs, and each database function checks it again
   (archiving also needs releases.publish there; the announcement also
   needs popups.manage). Everything a request carries is checked here
   first, by the same code the catalog is checked with
   (lib/discover/studio-check.ts): an imported manifest at the trust
   boundary, a working copy before it's saved, and a publication or
   rollback planned in full before anything is written. The database
   then checks the lifecycle, the version and what was reviewed again,
   and audits in the same transaction.

   None of it exists where Discover is off (production, unless set to live):
   DISCOVER_ROUTES is empty there, so /api/admin/releases is a 404.
   ════════════════════════════════════════════════════════════════ */

import { RELEASE_CATALOG } from "@/lib/discover/catalog";
import { definesContent } from "@/lib/discover/definitions";
import { checkPackage, invitationOf, packageOf, type PackageBackup } from "@/lib/discover/package";
import type { PackageReport } from "@/lib/discover/package-format";
import { preparationKit } from "@/lib/discover/package-kit";
import { DEMONSTRATIONS } from "@/lib/discover/demonstrations";
import { DESTINATIONS } from "@/lib/discover/destinations";
import { FEATURE_INVENTORY } from "@/lib/discover/inventory";
import { discoverEnabled } from "@/lib/discover/mode";
import { RELEASE_BOUNDARY } from "@/lib/discover/boundary";
import { RELEASE_NOTES } from "@/lib/discover/release-notes";
import {
  CHAPTER_ARTS,
  CHAPTER_LAYOUTS,
  DISCOVER_SURFACES,
  EXHIBIT_ARTS,
  EXHIBIT_SIZES,
  MOTION_PROFILES,
  RELEASE_CATEGORIES,
  RELEASE_CATEGORY_LABEL,
  type DiscoverRelease,
} from "@/lib/discover/schema";
import type { ReleaseLifecycle } from "@/lib/discover/studio";
import { PUBLICATION_KINDS_FOR_REQUEST, type AnnouncementOutcome, type AnnouncementView, type ReleaseDetail, type ReleaseReference } from "@/lib/discover/studio-api";
import {
  allowedKinds,
  catalogSeeds,
  checkRelease,
  normaliseWorking,
  parseImport,
  planPublication,
  planRollback,
  previewViews,
  type OtherRelease,
  type StoredRevision,
  type StudioRow,
} from "@/lib/discover/studio-check";
import { TEXT_LIMITS, WALKTHROUGH_IDS } from "@/lib/discover/validate";
import { publicViewOf } from "@/lib/discover/public-view";
import { PUBLIC_TAGS } from "@/lib/platform/public-content";
import { PlatformError } from "@/lib/platform/server/errors";
import type { AdminRoute, Ctx } from "@/lib/platform/server/admin-api";
import { isUuid } from "@/lib/platform/validate";
import { announce, campaignAction, linkedCampaign, outcomeOf, readInvitation, type AnnouncedRelease } from "./announcement";
import type { AnnouncementInvitation } from "@/lib/discover/schema";
import type { PopupDefinition } from "@/lib/popups/types";

/** A manifest as JSON, with room: The Next Chapter is about 20 KB. */
export const RELEASE_MAX_BODY = 256_000;

const actor = (ctx: Ctx) => ({ p_actor: ctx.actor.userId });
const bad = (message: string) => new PlatformError(400, "invalid", message);
const body = (ctx: Ctx): Record<string, unknown> => (ctx.body && typeof ctx.body === "object" && !Array.isArray(ctx.body) ? (ctx.body as Record<string, unknown>) : {});

function version(v: unknown): number {
  if (typeof v !== "number" || !Number.isInteger(v) || v < 1) throw bad("Say which version of the release you started from.");
  return v;
}

function key(v: unknown): string | null {
  if (v === undefined || v === null) return null;
  if (typeof v !== "string" || !isUuid(v)) throw bad("Unreadable request key.");
  return v.toLowerCase();
}

function reason(v: unknown, required = false): string | null {
  const r = typeof v === "string" ? v.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "").trim().slice(0, 500) : "";
  if (required && r.length < 5) throw bad("Say why, in at least 5 characters. It's kept in the audit log.");
  return r || null;
}

/** One release as the database returns it, before its checks. */
type DbDetail = Omit<ReleaseDetail, "check" | "kinds" | "working" | "others"> & {
  working: unknown;
  others: OtherRelease[];
};

const rowOf = (d: DbDetail): StudioRow => ({
  status: d.status,
  workingState: d.workingState,
  version: d.version,
  currentRevision: d.currentRevision,
  announceRevision: d.announceRevision,
  publishedAt: d.publishedAt,
});

async function detail(ctx: Ctx, id: string): Promise<DbDetail> {
  return ctx.deps.rpc<DbDetail>("platform_admin_discover_get", { ...actor(ctx), p_id: id });
}

/** A release with its checks: what's wrong, stage by stage, and how it may be published. */
function withCheck(d: DbDetail): ReleaseDetail {
  const { check, snapshot } = checkRelease(d.working, { others: d.others, self: d.key });
  return { ...d, working: d.working as DiscoverRelease, check, kinds: snapshot ? allowedKinds(d.current, snapshot.release) : [] };
}

/** The facts and vocabularies the editor offers, from this version of the app. The same for every release. */
function reference(): ReleaseReference {
  return {
    inventory: FEATURE_INVENTORY.map((f) => ({
      id: f.id,
      project: f.project,
      name: f.name,
      summary: f.summary,
      benefit: f.benefit,
      detail: f.detail,
      category: f.category,
      status: f.status,
      availability: f.availability,
      reach: f.reach,
      publicSafe: f.publicSafe,
      notesOnly: f.notesOnly,
      sourcePrs: [...f.sourcePrs],
      sourceFiles: [...f.sourceFiles],
      limitations: [...f.limitations],
      demonstration: f.demonstration ?? null,
      supersededBy: f.supersededBy ?? null,
    })),
    notes: RELEASE_NOTES.map((n) => ({ id: n.id, title: n.title, detail: n.detail, category: n.category, audience: n.audience, sourcePrs: [...n.sourcePrs], studentVisible: n.studentVisible })),
    destinations: Object.entries(DESTINATIONS).map(([id, d]) => ({ id, href: d.href, audience: d.audience, describes: d.describes })),
    demonstrations: DEMONSTRATIONS.map((d) => ({ id: d.id, title: d.title, purpose: d.purpose, features: [...d.features] })),
    walkthroughs: [...WALKTHROUGH_IDS],
    surfaces: [...DISCOVER_SURFACES],
    layouts: [...CHAPTER_LAYOUTS],
    arts: [...CHAPTER_ARTS],
    motions: [...MOTION_PROFILES],
    exhibitArts: [...EXHIBIT_ARTS],
    exhibitSizes: [...EXHIBIT_SIZES],
    categories: RELEASE_CATEGORIES.map((id) => ({ id, label: RELEASE_CATEGORY_LABEL[id] })),
    limits: { ...TEXT_LIMITS },
    seeds: catalogSeeds(),
    boundary: { firstPr: RELEASE_BOUNDARY.firstPr, lastPr: RELEASE_BOUNDARY.lastPr, targetCommit: RELEASE_BOUNDARY.targetCommit },
  };
}

/** Every release Release Studio has, for a package's identity and range. */
async function othersFor(ctx: Ctx): Promise<(OtherRelease & { slug: string })[]> {
  const list = await ctx.deps.rpc<{ releases?: { key: string; slug: string; status: ReleaseLifecycle; firstPr: number; lastPr: number }[] }>("platform_admin_discover_list", actor(ctx));
  return (list.releases ?? []).map((r) => ({ key: r.key, slug: r.slug, status: r.status, firstPr: r.firstPr, lastPr: r.lastPr }));
}

const packageMessage = (report: PackageReport) =>
  `The package can't become a draft yet (${report.issues.length} thing${report.issues.length === 1 ? "" : "s"} to fix): ${report.issues
    .slice(0, 3)
    .map((i) => i.message)
    .join(" ")}`;

/** The release as the announcement needs it. */
const announced = (d: DbDetail): AnnouncedRelease => ({ id: d.id, key: d.key, status: d.status, version: d.version, working: d.working as DiscoverRelease, current: d.current, popup: d.popup });

/** The words a campaign says, read back for Release Studio's editor. */
function wordsOf(def: PopupDefinition, audience: { type?: string } | null, timing: string | undefined): AnnouncementInvitation {
  const icon = def.design.icon;
  return {
    eyebrow: def.content.eyebrow ?? undefined,
    headline: def.content.headline,
    message: def.content.subtitle ?? "",
    action: def.actions.primary?.label ?? "Explore what's new",
    appearance: icon === "compass" ? "calm" : icon === "party" ? "celebration" : "spotlight",
    audience: audience?.type === "active" ? "active" : "everyone",
    timing: timing === "safe_moment" ? "safe_moment" : "next_opening",
  };
}

const issuesMessage = (issues: { path: string; message: string }[]) =>
  `It isn't a valid release (${issues.length} issue${issues.length === 1 ? "" : "s"}): ${issues
    .slice(0, 3)
    .map((i) => `${i.path}: ${i.message}`)
    .join("; ")}${issues.length > 3 ? "; …" : ""}`;

/** Every Release Studio route, whatever the build (DISCOVER_ROUTES is what the Admin API serves). */
export const RELEASE_STUDIO_ROUTES: AdminRoute[] = [
  {
    method: "GET",
    path: "releases",
    permission: "releases.manage",
    run: async (ctx) => {
      const list = await ctx.deps.rpc<{ releases: { key: string }[] } & Record<string, unknown>>("platform_admin_discover_list", actor(ctx));
      const have = new Set((list.releases ?? []).map((r) => r.key));
      return { ...list, seeds: catalogSeeds().filter((s) => !have.has(s.id)) };
    },
  },
  {
    method: "GET",
    path: "releases/reference",
    permission: "releases.manage",
    run: async () => reference(),
  },
  {
    method: "POST",
    path: "releases",
    permission: "releases.manage",
    maxBody: RELEASE_MAX_BODY,
    run: async (ctx) => {
      const b = body(ctx);
      let manifest: DiscoverRelease;
      let origin: "catalog" | "import";
      if (b.source === "catalog") {
        const seed = RELEASE_CATALOG.find((r) => r.id === b.id);
        if (!seed) throw bad("That release isn't in this version's catalog.");
        const parsed = parseImport(seed);
        if (!parsed.ok) throw bad(issuesMessage(parsed.issues));
        manifest = parsed.value;
        origin = "catalog";
      } else if (b.source === "import") {
        const parsed = parseImport(b.manifest);
        if (!parsed.ok) throw bad(issuesMessage(parsed.issues));
        manifest = parsed.value;
        origin = "import";
      } else if (b.source === "package") {
        // Express Studio: the same checks as /releases/package/check, again, here. Nothing is stored unless they pass.
        const { report, release } = checkPackage(b.package, { others: await othersFor(ctx) });
        if (!release) throw bad(packageMessage(report));
        manifest = release;
        origin = "import";
      } else {
        throw bad("Start from the catalog, a manifest or a package.");
      }
      const created = await ctx.deps.rpc<{ id: string }>("platform_admin_discover_create", { ...actor(ctx), p_manifest: manifest, p_origin: origin });
      return withCheck(await detail(ctx, created.id));
    },
  },
  {
    // Express Studio's upload: a package read and checked in full, in the owner's words. Stores nothing.
    method: "POST",
    path: "releases/package/check",
    permission: "releases.manage",
    maxBody: RELEASE_MAX_BODY,
    readOnly: true,
    run: async (ctx) => checkPackage(body(ctx).package, { others: await othersFor(ctx) }).report,
  },
  {
    // Prepare with AI: the specification and the allowlists of this very version, an example, and the instructions.
    method: "GET",
    path: "releases/kit",
    permission: "releases.manage",
    run: async (ctx) => {
      const others = await othersFor(ctx).catch(() => []);
      return preparationKit({ releases: others.map((o) => ({ key: o.key, status: o.status, firstPr: o.firstPr, lastPr: o.lastPr })) });
    },
  },
  {
    method: "GET",
    path: "releases/:id",
    permission: "releases.manage",
    run: async (ctx) => withCheck(await detail(ctx, ctx.params.id)),
  },
  {
    // Replacing a release's working copy with a package: checked as for a new one, against the others.
    method: "POST",
    path: "releases/:id/package/check",
    permission: "releases.manage",
    maxBody: RELEASE_MAX_BODY,
    readOnly: true,
    run: async (ctx) => {
      const d = await detail(ctx, ctx.params.id);
      return checkPackage(body(ctx).package, { others: await othersFor(ctx), self: d.key, keep: d.currentRevision !== null ? { id: d.key, slug: d.slug } : undefined }).report;
    },
  },
  {
    method: "POST",
    path: "releases/:id/package",
    permission: "releases.manage",
    maxBody: RELEASE_MAX_BODY,
    run: async (ctx) => {
      const b = body(ctx);
      const expected = version(b.expectedVersion);
      const d = await detail(ctx, ctx.params.id);
      if (d.status === "archived") throw bad("An archived release can't be changed.");
      if (d.workingState === "review") throw new PlatformError(409, "conflict", "It's waiting for review. Return it to draft to replace it.");
      const { report, release } = checkPackage(b.package, { others: await othersFor(ctx), self: d.key, keep: d.currentRevision !== null ? { id: d.key, slug: d.slug } : undefined });
      if (!release) throw bad(packageMessage(report));
      await ctx.deps.rpc("platform_admin_discover_save", { ...actor(ctx), p_id: ctx.params.id, p_manifest: normaliseWorking(release, rowOf(d)), p_expected_version: expected });
      return withCheck(await detail(ctx, ctx.params.id));
    },
  },
  {
    // The release as a complete package: everything it describes itself, the announcement it proposes,
    // and (beside it, never imported) where it stands and what students read now.
    method: "GET",
    path: "releases/:id/package",
    permission: "releases.manage",
    run: async (ctx) => {
      const d = await detail(ctx, ctx.params.id);
      const stored = d.currentRevision
        ? await ctx.deps.rpc<StoredRevision & { kind: string; createdAt: string }>("platform_admin_discover_revision", { ...actor(ctx), p_id: ctx.params.id, p_revision: d.currentRevision }).catch(() => null)
        : null;
      const at = new Date().toISOString();
      const backup: PackageBackup = {
        exportedAt: at,
        publication: { status: d.status, currentRevision: d.currentRevision, publishedAt: d.publishedAt, revisedAt: d.revisedAt, archivedAt: d.archivedAt },
        announcement: d.popup ? { campaignId: d.popup.id, name: d.popup.name, status: d.popup.status, state: d.popup.state } : null,
        revision: stored ? { revision: stored.revision, kind: stored.kind, fingerprint: stored.fingerprint, createdAt: stored.createdAt, snapshot: stored.snapshot } : null,
      };
      return packageOf(d.working as DiscoverRelease, { by: "Release Studio backup", at, backup });
    },
  },
  {
    method: "PATCH",
    path: "releases/:id",
    permission: "releases.manage",
    maxBody: RELEASE_MAX_BODY,
    run: async (ctx) => {
      const b = body(ctx);
      const expected = version(b.expectedVersion);
      const m = b.manifest;
      if (!m || typeof m !== "object" || Array.isArray(m)) throw bad("Expected the release's manifest.");
      const d = await detail(ctx, ctx.params.id);
      // The working copy is kept in its own form: a draft, numbered for its next revision. The rest is the editor's.
      const working = normaliseWorking(m as DiscoverRelease, rowOf(d));
      await ctx.deps.rpc("platform_admin_discover_save", { ...actor(ctx), p_id: ctx.params.id, p_manifest: working, p_expected_version: expected });
      return withCheck(await detail(ctx, ctx.params.id));
    },
  },
  {
    method: "DELETE",
    path: "releases/:id",
    permission: "releases.manage",
    run: (ctx) => ctx.deps.rpc("platform_admin_discover_delete", { ...actor(ctx), p_id: ctx.params.id }),
  },
  {
    // A check of a working copy that may not be saved yet, with the preview of every page.
    method: "POST",
    path: "releases/:id/check",
    permission: "releases.manage",
    maxBody: RELEASE_MAX_BODY,
    readOnly: true,
    run: async (ctx) => {
      const b = body(ctx);
      const d = await detail(ctx, ctx.params.id);
      const m = b.manifest;
      if (!m || typeof m !== "object" || Array.isArray(m)) throw bad("Expected the release's manifest.");
      const working = normaliseWorking(m as DiscoverRelease, rowOf(d));
      const { check, snapshot } = checkRelease(working, { others: d.others, self: d.key });
      return {
        check,
        kinds: snapshot ? allowedKinds(d.current, snapshot.release) : [],
        views: b.views === true && snapshot ? previewViews(snapshot) : null,
        publicView: b.views === true && snapshot ? publicViewOf(snapshot) : null,
      };
    },
  },
  {
    method: "POST",
    path: "releases/:id/actions",
    permission: "releases.manage",
    run: async (ctx) => {
      const b = body(ctx);
      const action = b.action;
      if (action !== "submit" && action !== "return" && action !== "archive") throw bad("Unknown action.");
      if (action === "submit") {
        // Only a working copy that passes every check goes to review.
        const d = await detail(ctx, ctx.params.id);
        const { check } = checkRelease(d.working, { others: d.others, self: d.key });
        if (!check.ok) throw bad(`Fix what the stages list first (${check.issues.length} issue${check.issues.length === 1 ? "" : "s"}): ${check.issues[0]?.message ?? ""}`);
      }
      const out = await ctx.deps.rpc("platform_admin_discover_action", {
        ...actor(ctx),
        p_id: ctx.params.id,
        p_action: action,
        p_expected_version: version(b.expectedVersion),
        p_reason: reason(b.reason, action === "archive"),
        p_key: key(b.key),
      });
      if (action === "archive") {
        ctx.deps.revalidate([PUBLIC_TAGS.discover]);
        // An archived release's announcement is never shown (Discover skips it), but a campaign still live
        // in Popup Studio would mislead whoever looks there: end it too when asked, and say how that went.
        if (b.endAnnouncement === true) {
          const d = await detail(ctx, ctx.params.id);
          const live = d.popup && (d.popup.status === "published" || d.popup.status === "paused");
          const ended = live ? await campaignAction(ctx, announced(d), "end", null).catch((e: unknown): AnnouncementOutcome => ({ state: "failed", campaign: null, failed: "activate", message: e instanceof Error ? e.message : "It couldn't be ended." })) : null;
          return { ...(out as Record<string, unknown>), announcement: ended };
        }
      }
      return out;
    },
  },
  {
    method: "POST",
    path: "releases/:id/publish",
    permission: "releases.publish",
    run: async (ctx) => {
      const b = body(ctx);
      if (!PUBLICATION_KINDS_FOR_REQUEST.includes(b.kind as never)) throw bad("Choose how it's published.");
      if (typeof b.fingerprint !== "string" || !/^[0-9a-f]{16}$/.test(b.fingerprint)) throw bad("Preview it first: the publication names what was previewed.");
      const d = await detail(ctx, ctx.params.id);
      // What a release describes itself was written outside DoOrDie and checked by nobody here: the publisher confirms it.
      if (definesContent(d.working as DiscoverRelease) && b.factsConfirmed !== true) {
        throw bad("Confirm that every improvement this release describes itself is merged and live in DoOrDie: nothing here has checked them against the code.");
      }
      const wantsAnnouncement = b.announce !== undefined && b.announce !== null && b.announce !== false;
      const invitation = wantsAnnouncement && typeof b.announce === "object" ? readInvitation((b.announce as Record<string, unknown>).invitation) : null;
      const plan = planPublication({
        row: rowOf(d),
        working: d.working,
        current: d.current,
        request: { kind: b.kind as never, fingerprint: b.fingerprint, expectedVersion: version(b.expectedVersion), confirm: typeof b.confirm === "string" ? b.confirm : "" },
        others: d.others,
        self: d.key,
        now: new Date().toISOString(),
      });
      if (!plan.ok) throw new PlatformError(plan.status, plan.code, plan.reason);
      const p = plan.value;
      const out = await ctx.deps.rpc("platform_admin_discover_publish", {
        ...actor(ctx),
        p_id: ctx.params.id,
        p_expected_version: d.version,
        p_kind: p.kind,
        p_working: d.working,
        p_manifest: p.manifest,
        p_snapshot: p.snapshot,
        p_public: p.publicView,
        p_brief: p.brief,
        p_fingerprint: p.fingerprint,
        p_reason: reason(b.reason),
        p_key: key(b.key),
      });
      ctx.deps.revalidate([PUBLIC_TAGS.discover]);
      // Publish & announce: two operations. The release is published now, whatever happens next; the
      // announcement's outcome is read back from Popup Studio and said as it is.
      let announcement: AnnouncementOutcome | null = null;
      if (wantsAnnouncement) {
        announcement = await announce(ctx, async () => announced(await detail(ctx, ctx.params.id)), { invitation, activate: true, key: key((b.announce as Record<string, unknown>)?.key) }).catch(
          (e: unknown): AnnouncementOutcome => ({ state: "failed", campaign: null, failed: "create", message: e instanceof Error ? e.message : "The announcement couldn't be made." }),
        );
        ctx.deps.revalidate([PUBLIC_TAGS.discover]);
      }
      return { ...(out as Record<string, unknown>), announcement };
    },
  },
  {
    method: "POST",
    path: "releases/:id/rollback",
    permission: "releases.publish",
    run: async (ctx) => {
      const b = body(ctx);
      const to = b.toRevision;
      if (typeof to !== "number" || !Number.isInteger(to) || to < 1) throw bad("Choose the revision to bring back.");
      const d = await detail(ctx, ctx.params.id);
      const target = await ctx.deps
        .rpc<StoredRevision>("platform_admin_discover_revision", { ...actor(ctx), p_id: ctx.params.id, p_revision: to })
        .catch((e: unknown) => {
          if (e instanceof PlatformError && e.code === "not_found") return null;
          throw e;
        });
      const plan = planRollback({
        row: rowOf(d),
        target,
        request: { toRevision: to, expectedVersion: version(b.expectedVersion), reason: typeof b.reason === "string" ? b.reason : "" },
        now: new Date().toISOString(),
      });
      if (!plan.ok) throw new PlatformError(plan.status, plan.code, plan.reason);
      const p = plan.value;
      const out = await ctx.deps.rpc("platform_admin_discover_rollback", {
        ...actor(ctx),
        p_id: ctx.params.id,
        p_to_revision: to,
        p_expected_version: d.version,
        p_manifest: p.manifest,
        p_snapshot: p.snapshot,
        p_public: p.publicView,
        p_brief: p.brief,
        p_fingerprint: p.fingerprint,
        p_reason: reason(b.reason, true),
        p_key: key(b.key),
      });
      ctx.deps.revalidate([PUBLIC_TAGS.discover]);
      return out;
    },
  },
  {
    // One revision's manifest, for a download: an off-site copy of what was published.
    method: "GET",
    path: "releases/:id/revision",
    permission: "releases.manage",
    run: async (ctx) => {
      const n = Number(ctx.query.get("n"));
      if (!Number.isInteger(n) || n < 1) throw bad("Which revision?");
      const r = await ctx.deps.rpc<StoredRevision & { kind: string; createdAt: string }>("platform_admin_discover_revision", { ...actor(ctx), p_id: ctx.params.id, p_revision: n });
      return { revision: r.revision, kind: r.kind, createdAt: r.createdAt, fingerprint: r.fingerprint, manifest: r.manifest };
    },
  },
  {
    // The announcement as Release Studio manages it: the linked campaign, its words, and its content for the preview.
    method: "GET",
    path: "releases/:id/announcement",
    permission: "releases.manage",
    run: async (ctx): Promise<AnnouncementView> => {
      const d = await detail(ctx, ctx.params.id);
      const r = announced(d);
      const readable = ctx.actor.permissions.includes("popups.manage");
      const c = readable ? await linkedCampaign(ctx, r).catch(() => null) : null;
      const brief = c ?? (d.popup && d.popup.status !== "archived" ? d.popup : null);
      return {
        campaign: brief ? outcomeOf(brief as never).campaign : null,
        invitation: c ? wordsOf(c.definition, c.audience, c.delivery?.interrupt) : invitationOf(r.working),
        definition: c?.definition ?? null,
        readable,
      };
    },
  },
  {
    // Creates the announcement (a Popup Studio campaign from the What's new template, linked to this published
    // release), changes its words, and with `activate` makes it live: each only as far as it isn't already.
    method: "POST",
    path: "releases/:id/announcement",
    permission: "releases.manage",
    run: async (ctx) => {
      const b = body(ctx);
      const out = await announce(ctx, async () => announced(await detail(ctx, ctx.params.id)), { invitation: readInvitation(b.invitation), activate: b.activate === true, key: key(b.key), strict: true });
      ctx.deps.revalidate([PUBLIC_TAGS.discover]);
      return out;
    },
  },
  {
    // Pause, resume, end or show again the release's own campaign, without leaving Release Studio.
    method: "POST",
    path: "releases/:id/announcement/action",
    permission: "releases.manage",
    run: async (ctx) => {
      const b = body(ctx);
      if (b.action !== "pause" && b.action !== "resume" && b.action !== "end" && b.action !== "redistribute") throw bad("Unknown action.");
      const out = await campaignAction(ctx, announced(await detail(ctx, ctx.params.id)), b.action, key(b.key));
      ctx.deps.revalidate([PUBLIC_TAGS.discover]);
      return out;
    },
  },
  {
    method: "GET",
    path: "releases/:id/insights",
    permission: "releases.analytics.read",
    run: (ctx) => ctx.deps.rpc("platform_admin_discover_insights", { ...actor(ctx), p_id: ctx.params.id, p_fresh: ctx.query.get("fresh") === "1" }),
  },
];

/** Release Studio's routes: none at all where Discover is off. */
export const DISCOVER_ROUTES: AdminRoute[] = discoverEnabled() ? RELEASE_STUDIO_ROUTES : [];
