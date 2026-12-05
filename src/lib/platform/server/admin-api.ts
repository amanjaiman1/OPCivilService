/* ════════════════════════════════════════════════════════════════
   THE ADMIN API
   Every /api/admin/* request lands here (app/api/admin/[...path]). Each
   route names the permission it needs, and the dispatcher runs
   requireAdmin() with it before the handler sees anything. There is no
   way to add a route without a permission: the type requires one, and a
   test checks every entry.

   Mutations must also come from the site's own pages and are limited per
   administrator. Everything goes through the platform_admin_* functions,
   which check the actor's role again and audit in the same transaction.
   Dependencies are injected so the tests can run this without a network.
   ════════════════════════════════════════════════════════════════ */

import type { Actor, Permission } from "../roles";
import type { AccountBrief, Page, Presence, UserPage, UserSummary, VisitsStatus } from "../types";
import type { UserSort } from "../user-directory";
import {
  isUuid,
  legacyFilterFor,
  parseAnnouncement,
  parseAnnouncementAction,
  parseAuditQuery,
  parseChangelog,
  parseChangelogAction,
  parseFeedbackPatch,
  parseCrashAction,
  parseCrashQuery,
  parseFeedbackQuery,
  parseModeration,
  parseNote,
  parsePage,
  parseResponse,
  parseRestore,
  parseRoleChange,
  parseRoleGrant,
  parseSettings,
  parseSignalAction,
  parseSignalAudience,
  parseSignalCampaign,
  parseEmailList,
  parseSuspension,
  parseUserQuery,
  asBody,
  type Parsed,
  type UserQuery,
} from "../validate";
import { REVIEW_STATUS } from "../content";
import { PUBLIC_TAGS } from "../public-content";
import { sameSite } from "@/lib/report-server";
import { errorResponse, json, PlatformError } from "./errors";
import { requireAdmin, type AuthDeps } from "./auth";
import { bearerToken } from "./rpc";
import { DATA_GUARDIAN_ROUTES, type DataGuardianDeps } from "@/lib/data-guardian/admin-routes";
import { POPUP_ROUTES, type PopupDeps } from "@/lib/popups/server/admin-routes";
import { DISCOVER_ROUTES } from "@/lib/release-studio/admin-routes";

export { PUBLIC_TAGS };

export interface AdminDeps extends AuthDeps, DataGuardianDeps, PopupDeps {
  rpc: <T = unknown>(fn: string, args: Record<string, unknown>) => Promise<T>;
  /** Supabase Auth's ban: "none" lifts it, "<n>h" sets it. */
  setBan: (userId: string, banDuration: string) => Promise<void>;
  /** A short-lived link to a feedback screenshot. */
  signScreenshot: (path: string) => Promise<string | null>;
  revalidate: (tags: string[]) => void;
  /** False once an administrator has made too many changes in a short time. */
  allowMutation: (actorId: string) => boolean;
}

type Method = "GET" | "POST" | "PATCH" | "PUT" | "DELETE";

export interface Ctx {
  actor: Actor;
  params: Record<string, string>;
  query: URLSearchParams;
  body: unknown;
  deps: AdminDeps;
  /** The caller's verified bearer token, for routes that need a recent sign-in. */
  token: string;
}

export interface AdminRoute {
  method: Method;
  /** Segments after /api/admin/, with `:name` for an id. */
  path: string;
  permission: Permission;
  /** Largest request body accepted, in bytes (default 64 KB). */
  maxBody?: number;
  /**
   * A POST that changes nothing (a check of a body too large for an address):
   * still same-site only, but not counted against the administrator's limit
   * of changes.
   */
  readOnly?: true;
  run: (ctx: Ctx) => Promise<unknown>;
}

function take<T>(parsed: Parsed<T>): T {
  if (!parsed.ok) throw new PlatformError(400, "invalid", parsed.error);
  return parsed.value;
}

const actorArgs = (ctx: Ctx) => ({ p_actor: ctx.actor.userId });

/** Adds each account's latest visit (supabase/migrations/20261215120000_presence.sql).
 *  Best effort: if the lookup fails, say before that migration has run, the accounts
 *  still load, with presence null, and `visits` says why (for Refresh Data's status). */
async function withPresence<U extends { id: string }>(ctx: Ctx, users: U[]): Promise<{ users: (U & { presence: Presence | null })[]; visits: VisitsStatus }> {
  let found: Partial<Record<string, Presence>> | null = null;
  let visits: VisitsStatus = "ok";
  if (users.length) {
    try {
      found = await ctx.deps.rpc<Partial<Record<string, Presence>> | null>("platform_admin_presence", {
        ...actorArgs(ctx),
        p_users: users.map((u) => u.id),
      });
    } catch (e) {
      visits = e instanceof PlatformError && e.code === "not_migrated" ? "not_set_up" : "failed";
    }
  }
  return {
    users: users.map((u) => {
      const v = found?.[u.id];
      return { ...u, presence: v && typeof v === "object" ? v : null };
    }),
    visits,
  };
}

/** What platform_admin_users_page() answers (supabase/migrations/20261229120000_admin_users_activity.sql). */
interface UsersPageAnswer {
  total: number;
  limit: number;
  offset: number;
  items?: (Record<string, unknown> & { id: string; presence?: unknown })[];
  sort: UserSort;
  summary?: UserSummary | null;
  checkedAt?: string | null;
  nextExpiryAt?: string | null;
}

/**
 * Admin → Users (Project PULSE): one page, ordered, filtered and counted in
 * the database across every account, each row with its latest visit, in one
 * call. Until that migration has run (or if it fails just now), the
 * previous version's list instead: newest first, one filter at most, visits
 * looked up for the page, and the response says so. A refusal (forbidden,
 * invalid) is never turned into the fallback.
 */
async function listUsers(ctx: Ctx, q: UserQuery): Promise<UserPage | null> {
  let page: UsersPageAnswer | null;
  try {
    page = await ctx.deps.rpc<UsersPageAnswer | null>("platform_admin_users_page", {
      ...actorArgs(ctx),
      p_search: q.search,
      p_activity: q.activity,
      p_status: q.status,
      p_role: q.role,
      p_joined: q.joined,
      p_joined_after: q.joinedAfter,
      p_joined_before: q.joinedBefore,
      p_sort: q.sort,
      p_limit: q.limit,
      p_offset: q.offset,
    });
  } catch (e) {
    const state = e instanceof PlatformError ? (e.code === "not_migrated" ? "not_set_up" : e.code === "server" ? "failed" : null) : null;
    if (!state) throw e;
    return legacyUsers(ctx, q, state);
  }
  if (!page || !Array.isArray(page.items)) return null;
  return {
    total: page.total,
    limit: page.limit,
    offset: page.offset,
    items: page.items.map((u) => ({ ...u, presence: u.presence && typeof u.presence === "object" ? (u.presence as Presence) : null }) as unknown as AccountBrief),
    visits: "ok",
    directory: {
      state: "ok",
      sort: page.sort,
      summary: page.summary ?? null,
      checkedAt: page.checkedAt ?? null,
      nextExpiryAt: page.nextExpiryAt ?? null,
    },
  };
}

async function legacyUsers(ctx: Ctx, q: UserQuery, state: "not_set_up" | "failed"): Promise<UserPage | null> {
  const filter = legacyFilterFor(q);
  if (filter === null) {
    throw state === "not_set_up"
      ? new PlatformError(503, "not_migrated", "These filters need the Users activity update (supabase/migrations/20261229120000_admin_users_activity.sql). Until it runs, use one of: suspended, email unconfirmed, staff, or joined in the last 30 days.")
      : new PlatformError(503, "unavailable", "Activity couldn't be read just now, so only the simpler filters work. Try again in a moment.");
  }
  const page = await ctx.deps.rpc<(Page<AccountBrief> & { items?: AccountBrief[] }) | null>("platform_admin_list_users", {
    ...actorArgs(ctx),
    p_search: q.search,
    p_filter: filter,
    p_limit: q.limit,
    p_offset: q.offset,
  });
  if (!page?.items) return null;
  const { users, visits } = await withPresence(ctx, page.items);
  // Every account, for the overview's first figure. Nothing here can say who was active, so those stay unknown.
  let total: number | null = filter === "all" && !q.search ? page.total : null;
  if (total === null) {
    total = await ctx.deps
      .rpc<{ total?: number } | null>("platform_admin_list_users", { ...actorArgs(ctx), p_search: null, p_filter: "all", p_limit: 1, p_offset: 0 })
      .then((all) => (typeof all?.total === "number" ? all.total : null), () => null);
  }
  return {
    ...page,
    items: users,
    visits,
    directory: {
      state,
      sort: "newest",
      summary: total === null ? null : { total, online: null, active24h: null, inactive30d: null, noActivity: null },
      checkedAt: null,
      nextExpiryAt: null,
    },
  };
}

export const ADMIN_ROUTES: AdminRoute[] = [
  {
    method: "GET",
    path: "me",
    permission: "admin.access",
    run: async ({ actor }) => actor,
  },
  {
    method: "GET",
    path: "overview",
    permission: "admin.access",
    run: (ctx) => ctx.deps.rpc("platform_admin_overview", actorArgs(ctx)),
  },

  {
    method: "GET",
    path: "attention",
    permission: "admin.access",
    run: (ctx) => ctx.deps.rpc("platform_admin_attention", actorArgs(ctx)),
  },
  {
    method: "POST",
    path: "attention",
    permission: "admin.access",
    run: (ctx) => {
      const body = ctx.body as { section?: unknown; cursor?: unknown } | null;
      if ((body?.section !== "reviews" && body?.section !== "feedback") ||
          typeof body.cursor !== "string" || !/^\d{1,18}$/.test(body.cursor)) {
        throw new PlatformError(400, "invalid", "Invalid attention position.");
      }
      return ctx.deps.rpc("platform_admin_ack_attention", {
        ...actorArgs(ctx), p_section: body.section, p_version: body.cursor,
      });
    },
  },
  {
    method: "GET",
    path: "resource-usage",
    permission: "analytics.read",
    run: (ctx) => {
      const { limit, offset } = parsePage(ctx.query);
      const sort = ctx.query.get("sort") ?? "snapshot";
      const days = Number(ctx.query.get("days") ?? 7);
      if (![7, 14, 35].includes(days) || !["snapshot", "attachment", "transfer"].includes(sort)) {
        throw new PlatformError(400, "invalid", "Invalid usage period or sorting.");
      }
      return ctx.deps.rpc("platform_admin_resource_usage", {
        ...actorArgs(ctx), p_days: days, p_sort: sort, p_limit: Math.min(limit, 50),
        p_offset: offset, p_query: ctx.query.get("q")?.trim().slice(0, 100) ?? "",
      });
    },
  },

  /* ── users ── */
  {
    method: "GET",
    path: "users",
    permission: "users.read",
    run: (ctx) => listUsers(ctx, take(parseUserQuery(ctx.query))),
  },
  {
    method: "GET",
    path: "users/:id",
    permission: "users.read",
    run: async (ctx) => {
      const user = await ctx.deps.rpc<{ id: string } | null>("platform_admin_get_user", {
        ...actorArgs(ctx),
        p_user: ctx.params.id,
      });
      if (!user?.id) return user;
      const { users, visits } = await withPresence(ctx, [user]);
      return { ...users[0], visits };
    },
  },
  {
    method: "POST",
    path: "users/:id/suspend",
    permission: "users.suspend",
    run: async (ctx) => {
      const s = take(parseSuspension(ctx.body));
      const target = { ...actorArgs(ctx), p_user: ctx.params.id };
      await ctx.deps.rpc("platform_admin_account_check", { ...target, p_action: "suspend" });
      await ctx.deps.setBan(ctx.params.id, s.banDuration);
      try {
        return await ctx.deps.rpc("platform_admin_account_record", {
          ...target,
          p_action: "suspend",
          p_reason: s.reason,
          p_until: s.until,
        });
      } catch (e) {
        // Not recorded, so not done: lift the ban again rather than leave an unaudited one.
        await ctx.deps.setBan(ctx.params.id, "none").catch(() => {});
        throw e;
      }
    },
  },
  {
    method: "POST",
    path: "users/:id/restore",
    permission: "users.suspend",
    run: async (ctx) => {
      const r = take(parseRestore(ctx.body));
      const target = { ...actorArgs(ctx), p_user: ctx.params.id };
      await ctx.deps.rpc("platform_admin_account_check", { ...target, p_action: "restore" });
      await ctx.deps.setBan(ctx.params.id, "none");
      return ctx.deps.rpc("platform_admin_account_record", { ...target, p_action: "restore", p_reason: r.reason });
    },
  },

  /* ── reviews ── */
  {
    method: "GET",
    path: "reviews",
    permission: "reviews.moderate",
    run: (ctx) => {
      const status = ctx.query.get("status") ?? "pending";
      if (status !== "all" && !(REVIEW_STATUS.ids as string[]).includes(status)) {
        throw new PlatformError(400, "invalid", "Unknown status.");
      }
      const page = parsePage(ctx.query, 20);
      return ctx.deps.rpc("platform_admin_list_reviews", {
        ...actorArgs(ctx),
        p_status: status,
        p_limit: page.limit,
        p_offset: page.offset,
      });
    },
  },
  {
    method: "GET",
    path: "reviews/:id",
    permission: "reviews.moderate",
    run: (ctx) => ctx.deps.rpc("platform_admin_get_review", { ...actorArgs(ctx), p_id: ctx.params.id }),
  },
  {
    method: "POST",
    path: "reviews/:id/moderate",
    permission: "reviews.moderate",
    run: async (ctx) => {
      const m = take(parseModeration(ctx.body));
      // Hiding and restoring need more than moderation: the database checks this again.
      if ((m.action === "hide" || m.action === "restore") && !ctx.actor.permissions.includes("reviews.hide")) {
        throw new PlatformError(403, "forbidden", "Your role doesn't include hiding or restoring reviews.");
      }
      const out = await ctx.deps.rpc("platform_admin_moderate_review", {
        ...actorArgs(ctx),
        p_id: ctx.params.id,
        p_action: m.action,
        p_reason: m.reason,
        p_seen: m.seen,
        p_code: m.code,
      });
      ctx.deps.revalidate([PUBLIC_TAGS.testimonials]);
      return out;
    },
  },
  {
    method: "PUT",
    path: "reviews/:id/response",
    permission: "reviews.moderate",
    run: async (ctx) => {
      const r = take(parseResponse(ctx.body, 1000));
      const out = await ctx.deps.rpc("platform_admin_respond_review", {
        ...actorArgs(ctx),
        p_id: ctx.params.id,
        p_response: r.response,
      });
      ctx.deps.revalidate([PUBLIC_TAGS.testimonials]);
      return out;
    },
  },

  /* ── crash reports (in the Feedback Center) ── */
  {
    method: "GET",
    path: "crashes",
    permission: "feedback.manage",
    run: (ctx) => {
      const q = take(parseCrashQuery(ctx.query));
      return ctx.deps.rpc("platform_admin_list_crashes", { ...actorArgs(ctx), p_status: q.status, p_limit: q.limit, p_offset: q.offset });
    },
  },
  {
    method: "GET",
    path: "crashes/:id",
    permission: "feedback.manage",
    run: (ctx) => ctx.deps.rpc("platform_admin_get_crash", { ...actorArgs(ctx), p_id: ctx.params.id }),
  },
  {
    method: "POST",
    path: "crashes/:id/action",
    permission: "feedback.manage",
    run: (ctx) => {
      const a = take(parseCrashAction(ctx.body));
      return ctx.deps.rpc("platform_admin_crash_action", { ...actorArgs(ctx), p_id: ctx.params.id, p_action: a.action });
    },
  },

  /* ── feedback ── */
  {
    method: "GET",
    path: "feedback",
    permission: "feedback.manage",
    run: (ctx) => {
      const q = take(parseFeedbackQuery(ctx.query));
      return ctx.deps.rpc("platform_admin_list_feedback", {
        ...actorArgs(ctx),
        p_filters: q.filters,
        p_limit: q.limit,
        p_offset: q.offset,
      });
    },
  },
  {
    method: "GET",
    path: "feedback/:id",
    permission: "feedback.manage",
    run: (ctx) => withScreenshot(ctx, ctx.deps.rpc("platform_admin_get_feedback", { ...actorArgs(ctx), p_id: ctx.params.id })),
  },
  {
    method: "PATCH",
    path: "feedback/:id",
    permission: "feedback.manage",
    run: async (ctx) => {
      const patch = take(parseFeedbackPatch(ctx.body));
      const out = await ctx.deps.rpc("platform_admin_update_feedback", { ...actorArgs(ctx), p_id: ctx.params.id, p_patch: patch });
      // The changelog says how many requests each entry answered.
      if ("changelogEntryId" in patch) ctx.deps.revalidate([PUBLIC_TAGS.changelog]);
      return out;
    },
  },
  {
    method: "POST",
    path: "feedback/:id/notes",
    permission: "feedback.manage",
    run: (ctx) => {
      const n = take(parseNote(ctx.body));
      return withScreenshot(ctx, ctx.deps.rpc("platform_admin_add_feedback_note", { ...actorArgs(ctx), p_id: ctx.params.id, p_body: n.body }));
    },
  },
  {
    method: "PUT",
    path: "feedback/:id/response",
    permission: "feedback.manage",
    run: (ctx) => {
      const r = take(parseResponse(ctx.body, 2000));
      return withScreenshot(
        ctx,
        ctx.deps.rpc("platform_admin_respond_feedback", { ...actorArgs(ctx), p_id: ctx.params.id, p_response: r.response }),
      );
    },
  },

  /* ── announcements ── */
  {
    method: "GET",
    path: "announcements",
    permission: "announcements.manage",
    run: (ctx) => ctx.deps.rpc("platform_admin_list_announcements", actorArgs(ctx)),
  },
  {
    method: "POST",
    path: "announcements",
    permission: "announcements.manage",
    run: (ctx) =>
      ctx.deps.rpc("platform_admin_save_announcement", { ...actorArgs(ctx), p_id: null, p_fields: take(parseAnnouncement(ctx.body)) }),
  },
  {
    method: "PATCH",
    path: "announcements/:id",
    permission: "announcements.manage",
    run: (ctx) =>
      ctx.deps.rpc("platform_admin_save_announcement", {
        ...actorArgs(ctx),
        p_id: ctx.params.id,
        p_fields: take(parseAnnouncement(ctx.body)),
      }),
  },
  {
    method: "POST",
    path: "announcements/:id/action",
    permission: "announcements.manage",
    run: (ctx) => {
      const a = take(parseAnnouncementAction(ctx.body));
      return ctx.deps.rpc("platform_admin_announcement_action", {
        ...actorArgs(ctx),
        p_id: ctx.params.id,
        p_action: a.action,
        p_starts_at: a.startsAt,
        p_ends_at: a.endsAt,
      });
    },
  },
  {
    method: "DELETE",
    path: "announcements/:id",
    permission: "announcements.manage",
    run: (ctx) => ctx.deps.rpc("platform_admin_delete_announcement", { ...actorArgs(ctx), p_id: ctx.params.id }),
  },

  /* ── notifications (Project SIGNAL) ──
     The Control Room's figures are aggregates only (no account, no device
     address); the team's notifications are checked here and again by each
     function, which also confirms the actor's role and records the audit. */
  {
    method: "GET",
    path: "signal",
    permission: "analytics.read",
    run: (ctx) => ctx.deps.rpc("signal_admin_overview", actorArgs(ctx)),
  },
  {
    method: "GET",
    path: "signal/campaigns",
    permission: "announcements.manage",
    run: (ctx) => ctx.deps.rpc("signal_admin_campaigns", actorArgs(ctx)),
  },
  {
    method: "POST",
    path: "signal/campaigns",
    permission: "announcements.manage",
    run: (ctx) => ctx.deps.rpc("signal_admin_save_campaign", { ...actorArgs(ctx), p_id: null, p_fields: take(parseSignalCampaign(ctx.body)) }),
  },
  {
    method: "PATCH",
    path: "signal/campaigns/:id",
    permission: "announcements.manage",
    run: (ctx) => ctx.deps.rpc("signal_admin_save_campaign", { ...actorArgs(ctx), p_id: ctx.params.id, p_fields: take(parseSignalCampaign(ctx.body)) }),
  },
  {
    method: "POST",
    path: "signal/campaigns/:id/action",
    permission: "announcements.manage",
    run: (ctx) => {
      const a = take(parseSignalAction(ctx.body));
      return ctx.deps.rpc("signal_admin_campaign_action", { ...actorArgs(ctx), p_id: ctx.params.id, p_action: a.action, p_at: a.at, p_confirm: a.confirm });
    },
  },
  {
    method: "POST",
    path: "signal/campaigns/:id/test",
    permission: "announcements.manage",
    run: (ctx) => ctx.deps.rpc("signal_admin_campaign_test", { ...actorArgs(ctx), p_id: ctx.params.id }),
  },
  {
    method: "POST",
    path: "signal/estimate",
    permission: "announcements.manage",
    readOnly: true,
    run: (ctx) => {
      const b = asBody(ctx.body);
      const audience = take(parseSignalAudience(b?.audience));
      return ctx.deps.rpc("signal_admin_estimate", { ...actorArgs(ctx), p_audience: audience, p_push: b?.push === true });
    },
  },
  {
    method: "POST",
    path: "signal/resolve",
    permission: "announcements.manage",
    readOnly: true,
    maxBody: 32 * 1024,
    run: (ctx) => ctx.deps.rpc("signal_admin_resolve_emails", { ...actorArgs(ctx), p_emails: take(parseEmailList(ctx.body)) }),
  },

  /* ── changelog ── */
  {
    method: "GET",
    path: "changelog",
    permission: "changelog.manage",
    run: (ctx) => ctx.deps.rpc("platform_admin_list_changelog", actorArgs(ctx)),
  },
  {
    method: "POST",
    path: "changelog",
    permission: "changelog.manage",
    run: (ctx) => ctx.deps.rpc("platform_admin_save_changelog", { ...actorArgs(ctx), p_id: null, p_fields: take(parseChangelog(ctx.body)) }),
  },
  {
    method: "PATCH",
    path: "changelog/:id",
    permission: "changelog.manage",
    run: async (ctx) => {
      const out = await ctx.deps.rpc("platform_admin_save_changelog", {
        ...actorArgs(ctx),
        p_id: ctx.params.id,
        p_fields: take(parseChangelog(ctx.body)),
      });
      ctx.deps.revalidate([PUBLIC_TAGS.changelog]);
      return out;
    },
  },
  {
    method: "POST",
    path: "changelog/:id/action",
    permission: "changelog.manage",
    run: async (ctx) => {
      const a = take(parseChangelogAction(ctx.body));
      const out = await ctx.deps.rpc("platform_admin_changelog_action", {
        ...actorArgs(ctx),
        p_id: ctx.params.id,
        p_action: a.action,
        p_published_at: a.publishedAt,
      });
      ctx.deps.revalidate([PUBLIC_TAGS.changelog]);
      return out;
    },
  },
  {
    method: "DELETE",
    path: "changelog/:id",
    permission: "changelog.manage",
    run: (ctx) => ctx.deps.rpc("platform_admin_delete_changelog", { ...actorArgs(ctx), p_id: ctx.params.id }),
  },

  /* ── settings ── */
  {
    method: "GET",
    path: "settings",
    permission: "settings.manage",
    run: (ctx) => ctx.deps.rpc("platform_admin_get_settings", actorArgs(ctx)),
  },
  {
    method: "PATCH",
    path: "settings",
    permission: "settings.manage",
    run: async (ctx) => {
      const out = await ctx.deps.rpc("platform_admin_update_settings", { ...actorArgs(ctx), p_values: take(parseSettings(ctx.body)) });
      ctx.deps.revalidate([PUBLIC_TAGS.site, PUBLIC_TAGS.testimonials]);
      return out;
    },
  },

  /* ── access ── */
  {
    method: "GET",
    path: "access",
    permission: "access.manage",
    run: (ctx) => ctx.deps.rpc("platform_admin_list_members", actorArgs(ctx)),
  },
  {
    method: "POST",
    path: "access",
    permission: "access.manage",
    run: async (ctx) => {
      const g = take(parseRoleGrant(ctx.body));
      const found = await ctx.deps.rpc<{ id: string } | null>("platform_admin_find_account", { ...actorArgs(ctx), p_email: g.email });
      if (!found?.id) throw new PlatformError(404, "not_found", "No account uses that email. They need to sign up first.");
      return ctx.deps.rpc("platform_admin_set_role", { ...actorArgs(ctx), p_user: found.id, p_role: g.role, p_reason: g.reason });
    },
  },
  {
    method: "PATCH",
    path: "access/:id",
    permission: "access.manage",
    run: (ctx) => {
      const c = take(parseRoleChange(ctx.body));
      return ctx.deps.rpc("platform_admin_set_role", { ...actorArgs(ctx), p_user: ctx.params.id, p_role: c.role, p_reason: c.reason });
    },
  },
  {
    method: "DELETE",
    path: "access/:id",
    permission: "access.manage",
    run: (ctx) => {
      const r = take(parseRestore(ctx.body));
      return ctx.deps.rpc("platform_admin_revoke_role", { ...actorArgs(ctx), p_user: ctx.params.id, p_reason: r.reason });
    },
  },

  /* ── audit ── */
  {
    method: "GET",
    path: "audit",
    permission: "audit.read",
    run: (ctx) => {
      const q = take(parseAuditQuery(ctx.query));
      return ctx.deps.rpc("platform_admin_audit", { ...actorArgs(ctx), p_filters: q.filters, p_limit: q.limit, p_before: q.before });
    },
  },

  /* ── Popup Studio (popups.*: lib/popups/server/admin-routes.ts) ── */
  ...POPUP_ROUTES,

  /* ── Release Studio (releases.*: lib/release-studio/admin-routes.ts), where Discover exists ── */
  ...DISCOVER_ROUTES,

  /* ── Data Guardian: Super Admin only (recovery.manage) ── */
  ...DATA_GUARDIAN_ROUTES,
];

/** Adds a short-lived screenshot link to a feedback item, for its viewer only. */
async function withScreenshot(ctx: Ctx, pending: Promise<unknown>): Promise<unknown> {
  const item = (await pending) as { screenshotPath?: string | null } & Record<string, unknown>;
  if (!item?.screenshotPath) return item;
  return { ...item, screenshotUrl: await ctx.deps.signScreenshot(item.screenshotPath).catch(() => null) };
}

export function matchRoute(method: string, segments: string[]): { route: AdminRoute; params: Record<string, string> } | null {
  for (const route of ADMIN_ROUTES) {
    if (route.method !== method) continue;
    const parts = route.path.split("/");
    if (parts.length !== segments.length) continue;
    const params: Record<string, string> = {};
    let matched = true;
    for (let i = 0; i < parts.length; i++) {
      if (parts[i].startsWith(":")) {
        // Ids are UUIDs; anything else can't name a row.
        if (!isUuid(segments[i])) {
          matched = false;
          break;
        }
        params[parts[i].slice(1)] = segments[i].toLowerCase();
      } else if (parts[i] !== segments[i]) {
        matched = false;
        break;
      }
    }
    if (matched) return { route, params };
  }
  return null;
}

const MAX_BODY = 64_000;

async function readJson(request: Request, max = MAX_BODY): Promise<unknown> {
  const declared = Number(request.headers.get("content-length") ?? 0);
  if (declared > max) throw new PlatformError(413, "too_large", "That request is too large.");
  const raw = await request.text().catch(() => "");
  if (raw.length > max) throw new PlatformError(413, "too_large", "That request is too large.");
  if (!raw.trim()) return {};
  try {
    return JSON.parse(raw);
  } catch {
    throw new PlatformError(400, "invalid", "Expected JSON.");
  }
}

/**
 * One admin request, start to finish. Authentication comes before routing,
 * so an unknown address tells someone without access nothing.
 */
export async function handleAdminRequest(request: Request, segments: string[], deps: AdminDeps): Promise<Response> {
  try {
    const method = request.method.toUpperCase();
    const mutating = method !== "GET" && method !== "HEAD";
    if (mutating && !sameSite(request)) {
      throw new PlatformError(403, "cross_site", "Changes are accepted from this site's own pages only.");
    }
    const match = matchRoute(method, segments);
    if (!match) {
      await requireAdmin(request, "admin.access", deps);
      throw new PlatformError(404, "not_found", "No such address in the Admin API.");
    }
    const actor = await requireAdmin(request, match.route.permission, deps);
    if (mutating && !match.route.readOnly && !deps.allowMutation(actor.userId)) {
      throw new PlatformError(429, "rate_limited", "That's a lot of changes in a short time. Wait a few minutes.");
    }
    const body = mutating ? await readJson(request, match.route.maxBody) : undefined;
    const data = await match.route.run({
      actor,
      params: match.params,
      query: new URL(request.url).searchParams,
      body,
      deps,
      token: bearerToken(request) ?? "",
    });
    return json({ data: data ?? null });
  } catch (e) {
    return errorResponse(e);
  }
}

/** At most 120 changes per administrator in 10 minutes, per server instance. */
export function mutationLimiter(limit = 120, windowMs = 600_000): (actorId: string) => boolean {
  const hits = new Map<string, number[]>();
  return (actorId) => {
    const now = Date.now();
    const recent = (hits.get(actorId) ?? []).filter((t) => now - t < windowMs);
    if (recent.length >= limit) {
      hits.set(actorId, recent);
      return false;
    }
    recent.push(now);
    hits.set(actorId, recent);
    return true;
  };
}
