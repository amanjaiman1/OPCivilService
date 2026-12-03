import { isDiscoverId } from "./schema";
import type { Issue } from "./validate";

/* ════════════════════════════════════════════════════════════════
   PROJECT DISCOVER — Release Studio's rules (the domain half)
   Phase 03 adds Release Studio to the Admin Center. This file fixes
   what it may do, so the UI and the database can only implement it:

   Content stays in code (catalog.ts): reviewed in a pull request,
   validated, fingerprinted. What Release Studio changes is one small
   publication record: which release and revision is live, whether to
   announce it, and the Popup Studio campaign that carries the
   announcement. Phase 03 stores it as one Platform setting
   (`discover_publication`, platform_settings, which the Admin API
   already validates, audits and broadcasts on the "settings" live
   area), behind two new permissions added to roles.ts and to SQL's
   platform_role_permissions in the same migration (the two are
   compared by tests/platform-permissions-sql.test.ts, so neither can
   be added alone).

   Until then no role holds those permissions, so `canPublishReleases`
   is false for everyone: publishing fails closed. Nothing here
   publishes by itself; every publication is a request by a named
   administrator, checked against the catalog's exact fingerprint, so
   what was previewed is what goes live.
   ════════════════════════════════════════════════════════════════ */

export const RELEASE_PERMISSIONS = Object.freeze({
  /** Preview drafts, review availability declarations, link a Popup Studio campaign, read aggregate progress. */
  manage: "releases.manage",
  /** Publish a revision, archive, withdraw. */
  publish: "releases.publish",
} as const);

/** The grants Phase 03 proposes. Super Admin publishes; Admins prepare; Moderators have neither. */
export const PROPOSED_ROLE_GRANTS = Object.freeze({
  super_admin: ["releases.manage", "releases.publish"],
  admin: ["releases.manage"],
  moderator: [],
} as const);

type HasPermissions = { permissions: readonly string[] } | null | undefined;

export function canManageReleases(actor: HasPermissions): boolean {
  return Boolean(actor?.permissions.includes(RELEASE_PERMISSIONS.manage));
}

export function canPublishReleases(actor: HasPermissions): boolean {
  return Boolean(actor?.permissions.includes(RELEASE_PERMISSIONS.publish));
}

/** Names for the audit log (platform_admin_audit_log.action is `^[a-z_]+\.[a-z_]+$`). */
export const STUDIO_AUDIT_ACTIONS = ["discover.publish", "discover.archive", "discover.withdraw", "discover.link_popup"] as const;
export type StudioAuditAction = (typeof STUDIO_AUDIT_ACTIONS)[number];

/* ── the publication record ──────────────────────────────────── */

export type PublicationState = "published" | "archived" | "withdrawn";

export interface PublicationRecord {
  releaseId: string;
  revision: number;
  fingerprint: string;
  state: PublicationState;
  publishedAt: string;
  announce: boolean;
  popupCampaignId?: string;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** The stored record, read strictly at the trust boundary: anything else is no publication. */
export function parsePublicationRecord(raw: unknown): PublicationRecord | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  const allowed = ["releaseId", "revision", "fingerprint", "state", "publishedAt", "announce", "popupCampaignId"];
  if (Object.keys(r).some((k) => !allowed.includes(k))) return null;
  if (!isDiscoverId(r.releaseId) || !Number.isSafeInteger(r.revision) || (r.revision as number) < 1) return null;
  if (typeof r.fingerprint !== "string" || !/^[0-9a-f]{16}$/.test(r.fingerprint)) return null;
  if (r.state !== "published" && r.state !== "archived" && r.state !== "withdrawn") return null;
  if (typeof r.publishedAt !== "string" || !Number.isFinite(Date.parse(r.publishedAt))) return null;
  if (typeof r.announce !== "boolean") return null;
  if (r.popupCampaignId !== undefined && (typeof r.popupCampaignId !== "string" || !UUID.test(r.popupCampaignId))) return null;
  return {
    releaseId: r.releaseId,
    revision: r.revision as number,
    fingerprint: r.fingerprint,
    state: r.state,
    publishedAt: r.publishedAt,
    announce: r.announce,
    ...(r.popupCampaignId ? { popupCampaignId: r.popupCampaignId as string } : {}),
  };
}

/* ── requests ────────────────────────────────────────────────── */

export type StudioRequest =
  | { action: "publish"; releaseId: string; revision: number; fingerprint: string; announce: boolean }
  | { action: "archive"; releaseId: string }
  | { action: "withdraw"; releaseId: string }
  | { action: "link-popup"; releaseId: string; campaignId: string };

/** What Release Studio knows about the catalog: each release's current revision, fingerprint and validity. */
export interface CatalogFacts {
  get(releaseId: string): { revision: number; fingerprint: string; valid: boolean; issues: Issue[] } | undefined;
}

export interface StudioContext {
  actor: ({ userId: string; permissions: readonly string[] } & Record<string, unknown>) | null;
  /** The account mode the request came from: the demo can never publish. */
  mode: "cloud" | "local" | "demo" | null;
  current: PublicationRecord | null;
  catalog: CatalogFacts;
  now: string;
}

export type StudioPlan =
  | { ok: true; record: PublicationRecord | null; audit: { action: StudioAuditAction; targetId: string; metadata: Record<string, string | number | boolean> } }
  | { ok: false; reason: string };

const refuse = (reason: string): StudioPlan => ({ ok: false, reason });

/**
 * What a Release Studio request would do, decided before anything is
 * written. The Admin API (Phase 03) runs this, then writes the record
 * through platform_admin_update_settings, which checks the role again
 * and audits in the same transaction.
 */
export function planStudioRequest(request: StudioRequest, ctx: StudioContext): StudioPlan {
  if (ctx.mode === "demo") return refuse("The demo can't publish anything.");
  if (!ctx.actor) return refuse("Sign in with an Admin Center role.");
  if (!isDiscoverId(request.releaseId)) return refuse("Not a release id.");
  const facts = ctx.catalog.get(request.releaseId);
  if (!facts) return refuse("That release isn't in this version's catalog.");
  const target = request.releaseId;
  switch (request.action) {
    case "publish": {
      if (!canPublishReleases(ctx.actor)) return refuse("Publishing needs the releases.publish permission.");
      if (!facts.valid) return refuse(`The release doesn't validate (${facts.issues.length} issue${facts.issues.length === 1 ? "" : "s"}).`);
      if (request.revision !== facts.revision) return refuse(`This version of the app has revision ${facts.revision}, not ${request.revision}.`);
      if (request.fingerprint !== facts.fingerprint) return refuse("The release changed since it was previewed. Preview it again.");
      const cur = ctx.current;
      if (cur && cur.releaseId === target && cur.state === "published" && cur.revision > request.revision) return refuse("A later revision is already published.");
      if (cur && cur.releaseId === target && cur.state === "published" && cur.revision === request.revision && cur.fingerprint === request.fingerprint) return refuse("That revision is already published.");
      const record: PublicationRecord = { releaseId: target, revision: request.revision, fingerprint: request.fingerprint, state: "published", publishedAt: ctx.now, announce: request.announce };
      if (cur?.releaseId === target && cur.popupCampaignId) record.popupCampaignId = cur.popupCampaignId;
      return { ok: true, record, audit: { action: "discover.publish", targetId: target, metadata: { revision: request.revision, fingerprint: request.fingerprint, announce: request.announce } } };
    }
    case "archive":
    case "withdraw": {
      if (!canPublishReleases(ctx.actor)) return refuse(`${request.action === "archive" ? "Archiving" : "Withdrawing"} needs the releases.publish permission.`);
      const cur = ctx.current;
      if (!cur || cur.releaseId !== target || cur.state !== "published") return refuse("That release isn't the one published.");
      const record: PublicationRecord = { ...cur, state: request.action === "archive" ? "archived" : "withdrawn", announce: false };
      return { ok: true, record, audit: { action: request.action === "archive" ? "discover.archive" : "discover.withdraw", targetId: target, metadata: { revision: cur.revision } } };
    }
    case "link-popup": {
      if (!canManageReleases(ctx.actor)) return refuse("Linking a campaign needs the releases.manage permission.");
      if (!UUID.test(request.campaignId)) return refuse("Not a campaign id.");
      const cur = ctx.current;
      if (!cur || cur.releaseId !== target) return refuse("Publish the release before linking its announcement.");
      return { ok: true, record: { ...cur, popupCampaignId: request.campaignId }, audit: { action: "discover.link_popup", targetId: target, metadata: { campaign: request.campaignId } } };
    }
    default:
      return refuse("Unknown request.");
  }
}

/* ── aggregate progress, for the team ────────────────────────── */

/** Counts below this are shown as "fewer than 5", so no figure can single anyone out. */
export const AGGREGATE_MIN_COUNT = 5;

export interface AggregateProgress {
  releaseId: string;
  revision: number;
  started: number;
  completed: number;
  dismissed: number;
  asOf: string;
}

export function presentAggregate(a: AggregateProgress): Record<"started" | "completed" | "dismissed", string> {
  const show = (n: number) => (!Number.isSafeInteger(n) || n < 0 ? "unknown" : n < AGGREGATE_MIN_COUNT ? `fewer than ${AGGREGATE_MIN_COUNT}` : String(n));
  return { started: show(a.started), completed: show(a.completed), dismissed: show(a.dismissed) };
}
