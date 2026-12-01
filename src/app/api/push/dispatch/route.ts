import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import webpush from "web-push";
import { adminClient } from "@/lib/supabase-admin";
import type { Snapshot } from "@/lib/push-dispatch";
import { runDispatch, type DispatchDeps, type DispatchRow } from "@/lib/push-dispatch-run";
import type { DeliveryLog } from "@/lib/notifications";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
/** Vercel's limit for this function. A pass stops starting new batches well before it. */
export const maxDuration = 60;

/**
 * Send the notifications that are due, to every subscribed device.
 *
 * Called on a schedule — see docs/notifications.md for the cron options. Every
 * decision is made by the same pure engine the browser uses, so a pushed
 * notification and the bell can never disagree. The pass itself, in batches
 * that are each recorded before the next, is `runDispatch`
 * (lib/push-dispatch-run.ts); this route is its database and network.
 *
 * Run it often. The engine's own rate limits (one per subject per day, the
 * per-day cap, the minimum gap, quiet hours, the digest hour) are what decide
 * whether anything is actually sent, so calling every 15 minutes does not mean
 * notifying every 15 minutes — it means the hour-gated rules fire close to their
 * hour instead of up to an hour late.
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

function liveDeps(admin: SupabaseClient, started: number): DispatchDeps {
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
      return error || !Array.isArray(data) ? null : (data as string[]);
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

  // Bounded and idempotent per UTC day, independent of the presence of subscribers.
  await admin.rpc("platform_sample_footprint");
  try {
    const result = await runDispatch(liveDeps(admin, started));
    if (!result.ok) return NextResponse.json(result, { status: result.status });
    return NextResponse.json(result);
  } catch (e) {
    console.error(`[push] dispatch failed: ${e instanceof Error ? e.message : String(e)}`);
    return NextResponse.json({ ok: false, error: "Subscriptions unavailable." }, { status: 500 });
  }
}
