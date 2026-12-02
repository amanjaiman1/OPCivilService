/* ════════════════════════════════════════════════════════════════
   POPUP STUDIO IN THE ADMIN API
   Every route names its permission; the dispatcher checks it before
   anything here runs, and each database function checks it again (a
   live edit also needs popups.publish there, a critical campaign
   popups.critical.publish). Bodies are rebuilt by the shared parsers
   (src/lib/popups/schema.ts) before they reach the database.

   Two things reach outside the database, both on the server only:
     media    an image the editor uploads: type, size and first bytes
              checked, then stored in the platform-popup-media bucket with
              the service role under a random name.
     youtube  a check of one video id against YouTube's public oEmbed
              endpoint, built from the id alone. No address an
              administrator types is ever fetched.
   ════════════════════════════════════════════════════════════════ */

import { randomUUID } from "node:crypto";
import { isUuid } from "@/lib/platform/validate";
import { PlatformError } from "@/lib/platform/server/errors";
import type { AdminRoute, Ctx } from "@/lib/platform/server/admin-api";
import { parseCampaignFields, parseDefinition, parseDelivery } from "../schema";
import { isYouTubeId } from "../youtube";
import { DELIVERY_MODES, PRIORITIES, type DeliveryMode, type YouTubeCheck } from "../types";

export const POPUP_MEDIA_BUCKET = "platform-popup-media";
export const POPUP_MEDIA_MAX_BYTES = 2 * 1024 * 1024;
/** A 2 MB image as base64 in JSON, with room to spare; Vercel accepts 4.5 MB. */
export const POPUP_MEDIA_MAX_BODY = 2_900_000;

export interface PopupDeps {
  popupMedia?: {
    upload: (path: string, bytes: Uint8Array, type: string) => Promise<void>;
    remove: (paths: string[]) => Promise<void>;
  };
  youtubeCheck?: (id: string) => Promise<YouTubeCheck>;
}

const actor = (ctx: Ctx) => ({ p_actor: ctx.actor.userId });
const bad = (message: string) => new PlatformError(400, "invalid", message);
const body = (ctx: Ctx): Record<string, unknown> =>
  ctx.body && typeof ctx.body === "object" && !Array.isArray(ctx.body) ? (ctx.body as Record<string, unknown>) : {};
const deps = (ctx: Ctx) => ctx.deps as typeof ctx.deps & PopupDeps;

function take<T>(r: { ok: true; value: T } | { ok: false; error: string }): T {
  if (!r.ok) throw bad(r.error);
  return r.value;
}

function page(q: URLSearchParams, fallback = 25, max = 50) {
  const n = (v: string | null, d: number, lo: number, hi: number) => {
    const x = v === null ? NaN : Number(v);
    return Number.isInteger(x) ? Math.min(hi, Math.max(lo, x)) : d;
  };
  return { limit: n(q.get("limit"), fallback, 1, max), offset: n(q.get("offset"), 0, 0, 100_000) };
}

function time(v: unknown, what: string): string | null {
  if (v === null || v === undefined || v === "") return null;
  if (typeof v !== "string" || Number.isNaN(Date.parse(v))) throw bad(`${what} isn't a date.`);
  return new Date(v).toISOString();
}

function revision(v: unknown): number | null {
  if (v === null || v === undefined) return null;
  if (typeof v !== "number" || !Number.isInteger(v) || v < 1) throw bad("Unreadable revision.");
  return v;
}

/* ── media ─────────────────────────────────────────────────────── */

const MEDIA_TYPES = { "image/webp": "webp", "image/png": "png", "image/jpeg": "jpg", "image/gif": "gif" } as const;
type MediaType = keyof typeof MEDIA_TYPES;

/** The file's first bytes match the type it claims, so a script can't be stored as a picture. */
export function looksLikeImage(bytes: Uint8Array, type: MediaType): boolean {
  const at = (i: number, values: number[]) => values.every((v, k) => bytes[i + k] === v);
  if (type === "image/png") return at(0, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  if (type === "image/jpeg") return at(0, [0xff, 0xd8, 0xff]);
  if (type === "image/gif") return at(0, [0x47, 0x49, 0x46, 0x38]) && (bytes[4] === 0x37 || bytes[4] === 0x39) && bytes[5] === 0x61;
  return at(0, [0x52, 0x49, 0x46, 0x46]) && at(8, [0x57, 0x45, 0x42, 0x50]);
}

export function parseUpload(input: unknown): { type: MediaType; bytes: Uint8Array; width: number | null; height: number | null } {
  const b = input && typeof input === "object" && !Array.isArray(input) ? (input as Record<string, unknown>) : null;
  if (!b) throw bad("Expected JSON.");
  if (typeof b.type !== "string" || !(b.type in MEDIA_TYPES)) throw bad("Upload a PNG, JPEG, WebP or GIF image. SVG isn't accepted.");
  if (typeof b.data !== "string" || !/^[A-Za-z0-9+/]+={0,2}$/.test(b.data)) throw bad("The image didn't arrive in one piece.");
  if (b.data.length > Math.ceil((POPUP_MEDIA_MAX_BYTES * 4) / 3) + 4) throw bad("Images can be up to 2 MB.");
  const bytes = Uint8Array.from(Buffer.from(b.data, "base64"));
  if (!bytes.length || bytes.length > POPUP_MEDIA_MAX_BYTES) throw bad("Images can be up to 2 MB.");
  const type = b.type as MediaType;
  if (!looksLikeImage(bytes, type)) throw bad("That file isn't the image it says it is.");
  const dim = (v: unknown) => (typeof v === "number" && Number.isInteger(v) && v > 0 && v <= 10_000 ? v : null);
  return { type, bytes, width: dim(b.width), height: dim(b.height) };
}

/** Removes files nothing uses any more, when the six-hourly upkeep lists them. Never fails the page. */
let lastUpkeep = 0;
async function upkeep(ctx: Ctx): Promise<void> {
  if (Date.now() - lastUpkeep < 30 * 60_000) return;
  lastUpkeep = Date.now();
  try {
    const out = await ctx.deps.rpc<{ ran?: boolean; orphans?: { id: string; path: string }[] }>("platform_admin_popup_maintain", actor(ctx));
    const orphans = (out?.orphans ?? []).filter((o) => isUuid(o.id) && /^campaigns\/[0-9a-f-]{36}\.(webp|png|jpg|gif)$/.test(o.path));
    const media = deps(ctx).popupMedia;
    if (!orphans.length || !media) return;
    await media.remove(orphans.map((o) => o.path));
    await ctx.deps.rpc("platform_admin_popup_media_forget", { ...actor(ctx), p_ids: orphans.map((o) => o.id) });
  } catch (e) {
    console.warn(`[popups] upkeep didn't finish: ${e instanceof Error ? e.message.slice(0, 200) : "unknown"}`);
  }
}

/** Tests only. */
export function resetPopupUpkeep(): void {
  lastUpkeep = 0;
}

/* ── templates ─────────────────────────────────────────────────── */

function templateFields(input: unknown) {
  const b = input && typeof input === "object" && !Array.isArray(input) ? (input as Record<string, unknown>) : null;
  if (!b) throw bad("Expected JSON.");
  const mode = (DELIVERY_MODES as readonly unknown[]).includes(b.mode) ? (b.mode as DeliveryMode) : "once";
  return {
    name: typeof b.name === "string" ? b.name.trim().slice(0, 81) : "",
    description: typeof b.description === "string" ? b.description.trim().slice(0, 201) : null,
    base: typeof b.base === "string" && /^[a-z][a-z0-9_]{1,40}$/.test(b.base) ? b.base : null,
    priority: (PRIORITIES as readonly unknown[]).includes(b.priority) ? b.priority : "normal",
    mode,
    definition: take(parseDefinition(b.definition, { draft: true })),
    delivery: take(parseDelivery(b.delivery, mode)),
  };
}

const ACTIONS = ["publish", "redistribute", "pause", "resume", "end", "archive", "restore"] as const;

export const POPUP_ROUTES: AdminRoute[] = [
  {
    method: "GET",
    path: "popups",
    permission: "popups.manage",
    run: async (ctx) => {
      const q = ctx.query;
      const state = q.get("state") ?? "all";
      const priority = q.get("priority") ?? "";
      if (!["all", "live", "scheduled", "draft", "paused", "ended", "archived"].includes(state)) throw bad("Unknown state.");
      if (priority && !(PRIORITIES as readonly string[]).includes(priority)) throw bad("Unknown priority.");
      await upkeep(ctx);
      const { limit, offset } = page(q);
      return ctx.deps.rpc("platform_admin_popups", {
        ...actor(ctx),
        p_filters: { state, priority, q: (q.get("q") ?? "").trim().slice(0, 100) },
        p_limit: limit,
        p_offset: offset,
      });
    },
  },
  {
    method: "POST",
    path: "popups",
    permission: "popups.manage",
    run: (ctx) => ctx.deps.rpc("platform_admin_popup_save", { ...actor(ctx), p_id: null, p_fields: take(parseCampaignFields(ctx.body)), p_expected_revision: null }),
  },
  {
    method: "GET",
    path: "popups/:id",
    permission: "popups.manage",
    run: (ctx) => ctx.deps.rpc("platform_admin_popup_get", { ...actor(ctx), p_id: ctx.params.id }),
  },
  {
    method: "PATCH",
    path: "popups/:id",
    permission: "popups.manage",
    run: (ctx) =>
      ctx.deps.rpc("platform_admin_popup_save", {
        ...actor(ctx),
        p_id: ctx.params.id,
        p_fields: take(parseCampaignFields(ctx.body)),
        p_expected_revision: revision(body(ctx).expectedRevision),
      }),
  },
  {
    method: "DELETE",
    path: "popups/:id",
    permission: "popups.manage",
    run: (ctx) => ctx.deps.rpc("platform_admin_popup_delete", { ...actor(ctx), p_id: ctx.params.id }),
  },
  {
    method: "POST",
    path: "popups/:id/action",
    permission: "popups.publish",
    run: (ctx) => {
      const b = body(ctx);
      if (!(ACTIONS as readonly unknown[]).includes(b.action)) throw bad("Unknown action.");
      const startsAt = time(b.startsAt, "The start");
      const endsAt = time(b.endsAt, "The end");
      if (startsAt && endsAt && endsAt <= startsAt) throw bad("The end has to come after the start.");
      const reason = typeof b.reason === "string" ? b.reason.replace(/\s+/g, " ").trim() : "";
      if (reason.length > 300) throw bad("Keep the reason under 300 characters.");
      if (b.key !== undefined && b.key !== null && !isUuid(b.key)) throw bad("Unreadable request key.");
      return ctx.deps.rpc("platform_admin_popup_action", {
        ...actor(ctx),
        p_id: ctx.params.id,
        p_action: b.action,
        p_starts_at: startsAt,
        p_ends_at: endsAt,
        p_expected_revision: revision(b.expectedRevision),
        p_key: b.key ?? null,
        p_reason: reason || null,
      });
    },
  },
  {
    method: "POST",
    path: "popups/:id/duplicate",
    permission: "popups.manage",
    run: (ctx) => ctx.deps.rpc("platform_admin_popup_duplicate", { ...actor(ctx), p_id: ctx.params.id }),
  },
  {
    method: "POST",
    path: "popups/:id/test",
    permission: "popups.manage",
    run: (ctx) => {
      const raw = body(ctx).recipients;
      const recipients = Array.isArray(raw) ? [...new Set(raw.filter(isUuid).map((x) => x.toLowerCase()))] : [];
      if (!recipients.length || recipients.length > 10) throw bad("Choose 1 to 10 accounts to send the test to.");
      return ctx.deps.rpc("platform_admin_popup_test_send", { ...actor(ctx), p_id: ctx.params.id, p_users: recipients });
    },
  },
  {
    method: "GET",
    path: "popups/:id/analytics",
    permission: "popups.analytics.read",
    run: (ctx) => ctx.deps.rpc("platform_admin_popup_analytics", { ...actor(ctx), p_id: ctx.params.id }),
  },
  {
    method: "GET",
    path: "popups/:id/responses",
    permission: "popups.analytics.read",
    run: (ctx) => {
      const block = ctx.query.get("block") ?? "";
      if (!/^[a-z0-9]{1,12}$/.test(block)) throw bad("Unknown question.");
      const { limit, offset } = page(ctx.query, 20);
      return ctx.deps.rpc("platform_admin_popup_responses", { ...actor(ctx), p_id: ctx.params.id, p_block: block, p_limit: limit, p_offset: offset });
    },
  },
  {
    method: "GET",
    path: "popups/youtube",
    permission: "popups.manage",
    run: async (ctx) => {
      const id = ctx.query.get("id") ?? "";
      if (!isYouTubeId(id)) throw bad("That isn't a YouTube video id.");
      const check = deps(ctx).youtubeCheck;
      if (!check) return { status: "unknown", title: null, author: null, thumbnailUrl: null } satisfies YouTubeCheck;
      return check(id);
    },
  },
  {
    method: "POST",
    path: "popups/media",
    permission: "popups.manage",
    maxBody: POPUP_MEDIA_MAX_BODY,
    run: async (ctx) => {
      const media = deps(ctx).popupMedia;
      if (!media) throw new PlatformError(503, "not_configured", "Image uploads need the service-role key on the server.");
      const file = parseUpload(ctx.body);
      const path = `campaigns/${randomUUID()}.${MEDIA_TYPES[file.type]}`;
      await media.upload(path, file.bytes, file.type);
      try {
        return await ctx.deps.rpc("platform_admin_popup_media_add", {
          ...actor(ctx),
          p_path: path,
          p_mime: file.type,
          p_bytes: file.bytes.length,
          p_width: file.width,
          p_height: file.height,
        });
      } catch (e) {
        // Not recorded, so not kept: an unrecorded file would never be cleaned up.
        await media.remove([path]).catch(() => undefined);
        throw e;
      }
    },
  },
  {
    method: "GET",
    path: "popups/templates",
    permission: "popups.manage",
    run: (ctx) => ctx.deps.rpc("platform_admin_popup_templates", actor(ctx)),
  },
  {
    method: "POST",
    path: "popups/templates",
    permission: "popups.manage",
    run: (ctx) => ctx.deps.rpc("platform_admin_popup_template_save", { ...actor(ctx), p_id: null, p_fields: templateFields(ctx.body) }),
  },
  {
    method: "PATCH",
    path: "popups/templates/:id",
    permission: "popups.manage",
    run: (ctx) => ctx.deps.rpc("platform_admin_popup_template_save", { ...actor(ctx), p_id: ctx.params.id, p_fields: templateFields(ctx.body) }),
  },
  {
    method: "DELETE",
    path: "popups/templates/:id",
    permission: "popups.manage",
    run: (ctx) => ctx.deps.rpc("platform_admin_popup_template_archive", { ...actor(ctx), p_id: ctx.params.id }),
  },
  {
    method: "GET",
    path: "popups/test-accounts",
    permission: "popups.manage",
    run: (ctx) => ctx.deps.rpc("platform_admin_popup_test_accounts", actor(ctx)),
  },
  {
    method: "POST",
    path: "popups/test-accounts",
    permission: "popups.manage",
    run: (ctx) => {
      const b = body(ctx);
      const email = typeof b.email === "string" ? b.email.trim().toLowerCase() : "";
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || email.length > 200) throw bad("Enter the account's email address.");
      const label = typeof b.label === "string" ? b.label.trim() : "";
      if (label.length > 60) throw bad("Keep the label under 60 characters.");
      return ctx.deps.rpc("platform_admin_popup_test_account_add", { ...actor(ctx), p_email: email, p_label: label || null });
    },
  },
  {
    method: "DELETE",
    path: "popups/test-accounts/:id",
    permission: "popups.manage",
    run: (ctx) => ctx.deps.rpc("platform_admin_popup_test_account_remove", { ...actor(ctx), p_user: ctx.params.id }),
  },
  {
    method: "PATCH",
    path: "popups/config",
    permission: "popups.emergency.manage",
    run: (ctx) => {
      const b = body(ctx);
      const values = b.values && typeof b.values === "object" && !Array.isArray(b.values) ? (b.values as Record<string, unknown>) : null;
      if (!values || !Object.keys(values).length) throw bad("Nothing to change.");
      for (const [k, v] of Object.entries(values)) {
        if (k === "paused" ? typeof v !== "boolean" : !["dailyCapNormal", "dailyCapHigh", "dailyCapCritical", "minGapMinutes"].includes(k) || !Number.isInteger(v)) {
          throw bad("Unknown setting.");
        }
      }
      const reason = typeof b.reason === "string" ? b.reason.replace(/\s+/g, " ").trim() : "";
      if (reason.length > 300) throw bad("Keep the reason under 300 characters.");
      return ctx.deps.rpc("platform_admin_popup_set_config", { ...actor(ctx), p_values: values, p_reason: reason || null });
    },
  },
];
