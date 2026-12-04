/* ════════════════════════════════════════════════════════════════
   A RELEASE'S ANNOUNCEMENT, FROM RELEASE STUDIO (Discover ONE)
   Release Studio introduces a published release to students through
   Popup Studio's own campaign, created from the What's new template and
   linked to the release: never a second popup engine, never a second
   delivery path. Everything here calls Popup Studio's existing database
   functions, which check the actor's permissions again (popups.manage
   to create or edit a draft, popups.publish to publish, pause, resume,
   end, or change what students may already be seeing) and audit each
   change in the same transaction.

   Publishing a release and announcing it are separate operations, and
   this never pretends otherwise. Each step reconciles with the
   database's own state before and after it runs: a campaign already
   linked is used, never duplicated (the database refuses a second one
   too); a campaign already live isn't published again; a request whose
   answer was lost is checked against what the campaign now is. The
   outcome says exactly what the campaign is, never what it was hoped
   to be.
   ════════════════════════════════════════════════════════════════ */

import { invitationOf } from "@/lib/discover/package";
import type { AnnouncementInvitation, DiscoverRelease } from "@/lib/discover/schema";
import type { AnnouncementOutcome, LinkedCampaign } from "@/lib/discover/studio-api";
import { invitationIssues } from "@/lib/discover/validate";
import { PlatformError } from "@/lib/platform/server/errors";
import type { Ctx } from "@/lib/platform/server/admin-api";
import { parseCampaignFields } from "@/lib/popups/schema";
import { RELEASE_ANNOUNCEMENT_TEMPLATE, releaseAnnouncement } from "@/lib/popups/templates";
import type { PopupAudience, PopupDefinition, PopupDelivery } from "@/lib/popups/types";

/** The release's row as the announcement needs it. */
export interface AnnouncedRelease {
  id: string;
  key: string;
  status: string;
  version: number;
  working: DiscoverRelease;
  current: DiscoverRelease | null;
  popup: { id: string; name: string; status: string; state: string } | null;
}

/** A campaign as Popup Studio's admin functions return it (platform_popup_admin_json). */
interface CampaignRow {
  id: string;
  name: string;
  status: "draft" | "published" | "paused" | "ended" | "archived";
  state: string;
  revision: number;
  priority: string;
  mode: string;
  definition: PopupDefinition;
  audience: PopupAudience;
  delivery: PopupDelivery;
  templateKey: string | null;
  linkedAnnouncementId: string | null;
  linkedChangelogId: string | null;
  startsAt: string | null;
  endsAt: string | null;
  publishedAt: string | null;
}

const actor = (ctx: Ctx) => ({ p_actor: ctx.actor.userId });
const can = (ctx: Ctx, p: string) => ctx.actor.permissions.includes(p as never);
const messageOf = (e: unknown) => (e instanceof Error ? e.message : "Popup Studio didn't answer.");

/** What Release Studio shows of a campaign. */
export function linkedOf(c: Pick<CampaignRow, "id" | "name" | "status" | "state" | "revision" | "startsAt" | "endsAt" | "publishedAt">): LinkedCampaign {
  return { id: c.id, name: c.name, status: c.status, state: c.state, revision: c.revision, startsAt: c.startsAt, endsAt: c.endsAt, publishedAt: c.publishedAt };
}

/** The outcome as it really is: "active" only when Popup Studio says the campaign is live or scheduled. */
export function outcomeOf(c: CampaignRow | LinkedCampaign | null, extra: Partial<AnnouncementOutcome> = {}): AnnouncementOutcome {
  const state: AnnouncementOutcome["state"] = !c
    ? "none"
    : c.status === "published" && (c.state === "live" || c.state === "scheduled")
      ? c.state === "scheduled"
        ? "scheduled"
        : "active"
      : c.status === "published"
        ? "ended"
        : c.status === "paused"
          ? "paused"
          : c.status === "ended"
            ? "ended"
            : c.status === "archived"
              ? "none"
              : "draft";
  return { state, campaign: c ? linkedOf(c as CampaignRow) : null, failed: null, message: null, ...extra };
}

/** The words, checked like any release's own: plain text, within Popup Studio's limits. */
export function readInvitation(raw: unknown): AnnouncementInvitation | null {
  if (raw === undefined || raw === null) return null;
  const issues = invitationIssues(raw, "invitation");
  if (issues.length) throw new PlatformError(400, "invalid", `The announcement's words need a look: ${issues[0].message} (${issues[0].path.replace(/^invitation\.?/, "") || "words"}).`);
  return raw as AnnouncementInvitation;
}

/** Popup Studio's fields for a release's announcement in these words. */
export function campaignFields(title: string, words: AnnouncementInvitation, keep?: CampaignRow) {
  const t = RELEASE_ANNOUNCEMENT_TEMPLATE;
  const parsed = parseCampaignFields({
    name: keep?.name ?? `${title}: what's new announcement`.slice(0, 120),
    priority: keep?.priority ?? t.priority,
    mode: keep?.mode ?? t.mode,
    definition: releaseAnnouncement(title, words),
    audience: words.audience === "active" ? { type: "active", days: 30 } : keep && words.audience === undefined ? keep.audience : t.audience,
    delivery: { ...(keep?.delivery ?? t.delivery), interrupt: words.timing ?? keep?.delivery.interrupt ?? "next_opening" },
    templateKey: t.key,
    linkedAnnouncementId: keep?.linkedAnnouncementId ?? null,
    linkedChangelogId: keep?.linkedChangelogId ?? null,
    startsAt: keep?.startsAt ?? null,
    endsAt: keep?.endsAt ?? null,
  });
  if (!parsed.ok) throw new PlatformError(400, "invalid", parsed.error);
  return parsed.value;
}

async function campaign(ctx: Ctx, id: string): Promise<CampaignRow> {
  return ctx.deps.rpc<CampaignRow>("platform_admin_popup_get", { ...actor(ctx), p_id: id });
}

/** The campaign linked to a release, if any (an archived one counts as none: a new one may be made). */
export async function linkedCampaign(ctx: Ctx, r: AnnouncedRelease): Promise<CampaignRow | null> {
  if (!r.popup || r.popup.status === "archived") return null;
  if (!can(ctx, "popups.manage")) return null;
  return campaign(ctx, r.popup.id);
}

/**
 * Makes sure a published release has its announcement, in these words,
 * and (with `activate`) live: create the campaign if none is linked, update
 * its words if asked, then publish, resume or show it again, whichever its
 * state needs. Never throws for a step that fails after the release was
 * published: the outcome names the step, and a retry runs only what's left.
 */
export async function announce(
  ctx: Ctx,
  load: () => Promise<AnnouncedRelease>,
  input: { invitation?: AnnouncementInvitation | null; activate: boolean; key: string | null; strict?: boolean },
): Promise<AnnouncementOutcome> {
  let r = await load();
  // What must hold before anything is tried: a refusal on its own (strict), or an outcome after publishing.
  const precondition = (status: 400 | 403, message: string): AnnouncementOutcome => {
    if (input.strict) throw new PlatformError(status, status === 403 ? "forbidden" : "invalid", message);
    return outcomeOf(null, { state: "failed", failed: "create", message });
  };
  if (!can(ctx, "popups.manage")) return precondition(403, "Announcing needs Popup Studio (the popups.manage permission).");
  if (r.status !== "published" || !r.current) return precondition(400, "Publish the release before announcing it.");
  if (!(r.current.kind === "major" && r.current.announcement.enabled)) return precondition(400, "This release isn't announced: it's a minor release, or announcements are off for it.");
  const title = r.current.title;
  const words = input.invitation ?? invitationOf(r.working);
  let c = await linkedCampaign(ctx, r).catch(() => null);

  // 1. The campaign: the one linked, or a new draft linked to the release (the database refuses a second).
  if (!c) {
    try {
      const made = await ctx.deps.rpc<{ campaign?: { id?: string } }>("platform_admin_discover_link_popup", {
        ...actor(ctx),
        p_id: r.id,
        p_fields: campaignFields(title, words),
        p_expected_version: r.version,
      });
      c = made.campaign?.id ? await campaign(ctx, made.campaign.id) : null;
    } catch (e) {
      // Perhaps it was made after all (an answer lost on its way, another tab): read what is there now.
      r = await load();
      c = await linkedCampaign(ctx, r).catch(() => null);
      if (!c) return outcomeOf(null, { state: "failed", failed: "create", message: messageOf(e) });
    }
    if (!c) return outcomeOf(null, { state: "failed", failed: "create", message: "The announcement was created but couldn't be read back. Retry to check it." });
  } else if (input.invitation) {
    // 2. New words for a campaign that exists already (editing a live one needs popups.publish; the database checks).
    try {
      c = await ctx.deps.rpc<CampaignRow>("platform_admin_popup_save", { ...actor(ctx), p_id: c.id, p_fields: campaignFields(title, words, c), p_expected_revision: c.revision });
    } catch (e) {
      return outcomeOf(await campaign(ctx, c.id).catch(() => c), { state: "failed", failed: "update", message: messageOf(e) });
    }
  }
  if (!input.activate) return outcomeOf(c);

  // 3. Live: whatever its state needs, and nothing if it's live already.
  if (!can(ctx, "popups.publish")) return outcomeOf(c, { message: "It's ready as a draft. Publishing it needs the popups.publish permission." });
  return activate(ctx, c, input.key);
}

/** Publish, resume or show again, as the campaign's state needs. A live or scheduled campaign is left as it is. */
async function activate(ctx: Ctx, c: CampaignRow, key: string | null): Promise<AnnouncementOutcome> {
  const action =
    c.status === "draft" ? (c.publishedAt ? "redistribute" : "publish") : c.status === "paused" ? "resume" : c.status === "ended" || (c.status === "published" && c.state === "expired") ? "redistribute" : null;
  if (!action) return outcomeOf(c);
  try {
    await ctx.deps.rpc("platform_admin_popup_action", { ...actor(ctx), p_id: c.id, p_action: action, p_starts_at: null, p_ends_at: null, p_expected_revision: c.revision, p_key: key, p_reason: null });
  } catch (e) {
    // Whatever the error said, the campaign's own state decides.
    const now = await campaign(ctx, c.id).catch(() => null);
    const o = outcomeOf(now ?? c);
    if (o.state === "active" || o.state === "scheduled") return o;
    return { ...o, state: "failed", failed: "activate", message: messageOf(e) };
  }
  return outcomeOf(await campaign(ctx, c.id));
}

/** Pause, resume, end, or show again the release's own campaign, from Release Studio. */
export async function campaignAction(ctx: Ctx, r: AnnouncedRelease, action: "pause" | "resume" | "end" | "redistribute", key: string | null): Promise<AnnouncementOutcome> {
  if (!can(ctx, "popups.publish")) throw new PlatformError(403, "forbidden", "Changing what students are shown needs the popups.publish permission.");
  const c = await linkedCampaign(ctx, r);
  if (!c) throw new PlatformError(404, "not_found", "This release has no announcement campaign.");
  try {
    await ctx.deps.rpc("platform_admin_popup_action", { ...actor(ctx), p_id: c.id, p_action: action, p_starts_at: null, p_ends_at: null, p_expected_revision: c.revision, p_key: key, p_reason: null });
  } catch (e) {
    return { ...outcomeOf(await campaign(ctx, c.id).catch(() => c)), state: "failed", failed: "activate", message: messageOf(e) };
  }
  return outcomeOf(await campaign(ctx, c.id));
}
