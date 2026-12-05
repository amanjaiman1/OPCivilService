import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import webpush from "web-push";
import { adminClient } from "@/lib/supabase-admin";
import type { Snapshot } from "@/lib/push-dispatch";
import { runDispatch, type DispatchDeps, type DispatchResult, type DispatchRow } from "@/lib/push-dispatch-run";
import type { DeliveryLog } from "@/lib/notifications";
import { runSignalTick, type TickResult } from "@/lib/signal/relay";
import { recordRun, relayMode, signalDeps, tickSummary, trySlot, workerName } from "@/lib/signal/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
/** Vercel's limit for this function. A pass stops starting new batches well before it. */
export const maxDuration = 60;

/**
 * Send the notifications that are due.
 *
 * Called on a schedule by any of: Supabase Cron (every two minutes, the
 * primary), GitHub Actions and Vercel Cron (fallbacks). See
 * docs/signal/ACTIVATION.md. Each says where it is calling from with
 * `?source=`, which the Control Room shows as that scheduler's heartbeat.
 *
 * Two senders share this route, and never serve the same account:
 *
 *   SIGNAL (lib/signal) serves the accounts the platform setting
 *   `signal_relay` names ('staff', then 'everyone'): it plans each due
 *   account, then sends what is queued, through the database's atomic
 *   claims, so schedulers calling at the same moment never send twice.
 *
 *   The earlier dispatcher (`runDispatch`, lib/push-dispatch-run.ts) serves
 *   everyone else exactly as before, at most once every 14 minutes however
 *   often this is called. Before the SIGNAL migration is applied it is the
 *   only sender, and runs on every call as it always did.
 */

/** Rows per read of the subscriptions table; PostgREST answers at most 1,000 at a time. */
const PAGE = 1000;

function configuredVapid(): { subject: string; publicKey: string; privateKey: string } | null {
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  const subject = process.env.VAPID_SUBJECT;
  if (!publicKey || !privateKey || !subject) return null;
  return { subject, publicKey, privateKey };
}

/** Compares in constant time, so the response time says nothing about how much of a guess was right. */
function secretMatches(provided: string | undefined, secret: string): boolean {
  if (provided === undefined) return false;
  const a = createHash("sha256").update(provided).digest();
  const b = createHash("sha256").update(secret).digest();
  return timingSafeEqual(a, b);
}

const sha256 = (value: string) => createHash("sha256").update(value).digest("hex");

export async function POST(request: Request) {
  return dispatch(request);
}

/**
 * GET as well as POST: most schedulers (Vercel Cron among them) only ever issue
 * a GET. The bearer secret is what protects it, not the verb.
 */
export async function GET(request: Request) {
  return dispatch(request);
}

/** Where the call came from: `?source=`, Vercel's own cron, or a person. */
function sourceOf(request: Request): string {
  let source: string | null = null;
  try {
    source = new URL(request.url).searchParams.get("source");
  } catch {
    source = null;
  }
  if (source && /^[a-z][a-z0-9_-]{0,30}$/.test(source)) return source;
  return /^vercel-cron\//i.test(request.headers.get("user-agent") ?? "") ? "vercel" : "manual";
}

/** The accounts SIGNAL serves in 'staff' mode: the earlier dispatcher leaves them alone. */
async function staffIds(admin: SupabaseClient): Promise<Set<string> | null> {
  const { data, error } = await admin.from("platform_admin_memberships").select("user_id");
  if (error) return null;
  return new Set(((data ?? []) as { user_id: string }[]).map((r) => r.user_id));
}

function liveDeps(admin: SupabaseClient, started: number, exclude: Set<string> | null = null): DispatchDeps {
  return {
    now: () => new Date(),
    elapsed: () => Date.now() - started,
    async subscriptions() {
      const rows: DispatchRow[] = [];
      for (let from = 0; ; from += PAGE) {
        // A stable order, so the pages neither overlap nor skip.
        const { data, error } = await admin
          .from("chronicle_push_subscriptions")
          .select("id, user_id, endpoint, key_p256dh, key_auth, platform, timezone")
          .order("created_at", { ascending: true })
          .order("id", { ascending: true })
          .range(from, from + PAGE - 1);
        if (error) throw new Error(error.message);
        rows.push(...((data ?? []) as DispatchRow[]));
        if (!data || data.length < PAGE) return rows;
      }
    },
    async eligible(userIds) {
      const { data, error } = await admin.rpc("platform_push_eligible_users", { p_users: userIds });
      if (error || !Array.isArray(data)) return null;
      // Never an account SIGNAL serves: one sender per account.
      return exclude ? (data as string[]).filter((id) => !exclude.has(id)) : (data as string[]);
    },
    async removeExpiredActions(at) {
      await admin.from("chronicle_sleep_push_actions").delete().lt("expires_at", at.toISOString());
    },
    async batch(userIds) {
      /**
       * The snapshots come trimmed — no journal prose, no photos, no long notes —
       * from `chronicle_dispatch_snapshots`, which is most of the egress this
       * route used to cost.
       */
      const [trimmed, logs] = await Promise.all([
        admin.rpc("chronicle_dispatch_snapshots", { p_user_ids: userIds }),
        admin.from("chronicle_push_log").select("user_id, log").in("user_id", userIds),
      ]);
      if (trimmed.error || logs.error) return null;
      const snapshots = new Map<string, Snapshot>();
      for (const row of (trimmed.data ?? []) as { user_id: string; data: unknown }[]) snapshots.set(row.user_id, (row.data ?? {}) as Snapshot);
      const byUser = new Map<string, Partial<DeliveryLog>>();
      for (const row of (logs.data ?? []) as { user_id: string; log: unknown }[]) byUser.set(row.user_id, (row.log ?? {}) as Partial<DeliveryLog>);
      return { snapshots, logs: byUser };
    },
    async issueAction(a) {
      const issued = await admin
        .from("chronicle_sleep_push_actions")
        .upsert(
          {
            token_hash: a.tokenHash,
            subscription_id: a.subscriptionId,
            user_id: a.userId,
            night: a.night,
            timezone: a.timezone,
            expires_at: a.expiresAt.toISOString(),
          },
          { onConflict: "subscription_id,night", ignoreDuplicates: true },
        )
        .select("token_hash");
      return !issued.error && Boolean(issued.data?.length);
    },
    async revokeAction(tokenHash) {
      await admin.from("chronicle_sleep_push_actions").delete().eq("token_hash", tokenHash);
    },
    async send(row, payload, options) {
      await webpush.sendNotification(
        { endpoint: row.endpoint, keys: { p256dh: row.key_p256dh, auth: row.key_auth } },
        JSON.stringify(payload),
        { ...options, timeout: 10_000 },
      );
    },
    async saveLogs(rows) {
      const { error } = await admin.from("chronicle_push_log").upsert(rows, { onConflict: "user_id" });
      if (error) console.error(`[push] delivery log not recorded: ${error.message}`);
    },
    async removeEndpoints(endpoints) {
      await admin.from("chronicle_push_subscriptions").delete().in("endpoint", endpoints);
    },
    token: () => randomBytes(32).toString("hex"),
    sha256,
  };
}

async function dispatch(request: Request) {
  const started = Date.now();
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    return NextResponse.json({ error: "CRON_SECRET is not set; dispatch is disabled." }, { status: 503 });
  }
  const provided = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "").trim();
  if (!secretMatches(provided, secret)) {
    return NextResponse.json({ error: "Unauthorised." }, { status: 401 });
  }

  const vapid = configuredVapid();
  if (!vapid) {
    return NextResponse.json({ error: "VAPID keys are not configured." }, { status: 503 });
  }
  webpush.setVapidDetails(vapid.subject, vapid.publicKey, vapid.privateKey);

  const admin = adminClient();
  if (!admin) {
    return NextResponse.json({ error: "Supabase service role is not configured." }, { status: 503 });
  }

  const source = sourceOf(request);
  // Bounded and idempotent per UTC day, independent of the presence of subscribers.
  await admin.rpc("platform_sample_footprint");

  // Null: the SIGNAL migration isn't applied, and the earlier dispatcher runs as it always did.
  const mode = await relayMode(admin);
  let signal: TickResult | null = null;
  if (mode === "staff" || mode === "everyone") {
    try {
      // Staff are few: their tick leaves most of the time to the earlier dispatcher's pass.
      signal = await runSignalTick(
        signalDeps(admin, { started, owner: workerName(source), audience: mode }),
        mode === "staff" ? { planBudgetMs: 10_000, budgetMs: 20_000 } : {},
      );
    } catch (e) {
      console.error(`[signal] tick failed: ${e instanceof Error ? e.message : String(e)}`);
      signal = { ok: false, campaigns: 0, planned: 0, events: 0, queued: 0, sent: 0, accepted: 0, retrying: 0, failed: 0, gone: 0, expired: 0, cancelled: 0, more: false, error: "The tick failed." };
    }
  }

  let legacy: DispatchResult | null = null;
  let legacySkipped: string | null = null;
  if (mode === "everyone") {
    legacySkipped = "SIGNAL serves every account.";
  } else {
    const slot = mode === null ? true : await trySlot(admin, "legacy", 14);
    const exclude = mode === "staff" ? await staffIds(admin) : null;
    if (mode === "staff" && exclude === null) {
      // Without the list, it can't tell whose SIGNAL's are: skip rather than send twice.
      legacySkipped = "Staff list unavailable.";
    } else if (slot === false) {
      legacySkipped = "Ran less than 14 minutes ago.";
    } else {
      try {
        legacy = await runDispatch(liveDeps(admin, started, exclude));
      } catch (e) {
        console.error(`[push] dispatch failed: ${e instanceof Error ? e.message : String(e)}`);
        legacy = { ok: false, status: 503, error: "Subscriptions unavailable.", users: 0, sent: 0, pruned: 0, remaining: 0 };
      }
    }
  }

  const ok = (signal?.ok ?? true) && (legacy?.ok ?? true);
  if (mode !== null) {
    await recordRun(admin, source, {
      ok,
      mode,
      ms: Date.now() - started,
      ...(signal ? { signal: tickSummary(signal) } : {}),
      legacy: legacy ? { ok: legacy.ok, users: legacy.users, sent: legacy.sent, pruned: legacy.pruned, remaining: legacy.remaining } : { skipped: legacySkipped },
    });
  }
  // The earlier dispatcher's response shape, at the top level, as its scheduler logs expect; SIGNAL's beside it.
  const body = { ...(legacy ?? { ok: true, skipped: legacySkipped }), ok, source, relay: mode ?? "not installed", ...(signal ? { signal: tickSummary(signal) } : {}) };
  return NextResponse.json(body, { status: ok ? 200 : legacy && !legacy.ok ? legacy.status : 503 });
}
