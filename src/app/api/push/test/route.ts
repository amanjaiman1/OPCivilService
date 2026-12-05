import { NextResponse } from "next/server";
import webpush, { WebPushError } from "web-push";
import type { SupabaseClient } from "@supabase/supabase-js";
import { adminClient, userIdFromToken } from "@/lib/supabase-admin";
import {
  isGoneForever,
  payloadForPlatform,
  type PushPayload,
} from "@/lib/push-dispatch";
import { TEST_TAG } from "@/lib/notifications";
import { isAllowedPushEndpoint } from "@/lib/push-endpoint";
import { outcomeForError, pushPayloadFor, type ClaimedDelivery, type DeliveryResult } from "@/lib/signal/relay";
import { finishDeliveries, sendPush, sha256, workerName } from "@/lib/signal/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface TestBegun {
  limited: boolean;
  key?: string;
  deliveries: ClaimedDelivery[];
}

/**
 * SIGNAL's test (Settings → Notifications → "Send a test"): one recorded
 * event, a delivery for this device or for every device, sent at once, each
 * device's outcome kept, and the service worker's "shown" coming back with
 * the push's own token. Four in ten minutes and twenty a day per account
 * (`signal_test_begin`). Null when the SIGNAL migration isn't applied.
 */
async function signalTest(admin: SupabaseClient, userId: string, endpoint: string | null): Promise<NextResponse | null> {
  const owner = workerName("test");
  const begun = await admin.rpc("signal_test_begin", {
    p_user: userId,
    p_endpoint_hash: endpoint ? sha256(endpoint) : null,
    p_owner: owner,
  });
  if (begun.error) {
    // Not installed yet (PostgREST knows no such function): the earlier test below.
    if (begun.error.code === "PGRST202" || /could not find the function/i.test(begun.error.message)) return null;
    console.error(`[signal] test not started: ${begun.error.message}`);
    return NextResponse.json({ error: "The test couldn't start. Try again." }, { status: 500 });
  }
  const r = begun.data as TestBegun;
  if (r.limited) {
    return NextResponse.json(
      { error: "That's several tests in a short time. Try again in ten minutes.", limited: true },
      { status: 429, headers: { "Retry-After": "600" } },
    );
  }
  if (!r.deliveries?.length) {
    return NextResponse.json(
      { error: endpoint ? "This device isn't connected yet. Turn on notifications here first." : "No devices are connected yet." },
      { status: 400 },
    );
  }
  const results: DeliveryResult[] = await Promise.all(
    r.deliveries.map(async (d): Promise<DeliveryResult> => {
      if (!isAllowedPushEndpoint(d.endpoint)) return { id: d.delivery_id, outcome: "gone", class: "gone", error: "Not a public push service." };
      try {
        await sendPush(d, pushPayloadFor(d), { TTL: 120, urgency: "high", topic: sha256(`signal:${d.event.key}`).slice(0, 32) });
        return { id: d.delivery_id, outcome: "accepted", status: 201, attempted: true };
      } catch (e) {
        const out = outcomeForError(d, e, Date.now());
        // A test is never retried later: its answer is wanted now.
        return { ...out, outcome: out.outcome === "retry" ? "failed" : out.outcome, attempted: true };
      }
    }),
  );
  await finishDeliveries(admin, owner, results);
  const sent = results.filter((x) => x.outcome === "accepted").length;
  return NextResponse.json({
    ok: sent > 0,
    key: r.key,
    devices: results.length,
    sent,
    failed: results.filter((x) => x.outcome !== "accepted").map((x) => ({ class: x.class ?? null, status: x.status ?? null })),
  });
}

/**
 * Send a test notification to the caller's own devices, right now.
 *
 * This exists because the normal path is deliberately hard to observe on demand:
 * quiet hours, the digest hour, the per-day cap and the per-subject cooldown all
 * conspire — correctly — to send nothing most of the time. That makes "did I set
 * this up properly?" almost impossible to answer without waiting until morning.
 *
 * So this bypasses `planDelivery` entirely and pushes a fixed payload. What it
 * proves is the whole delivery *pipe*: subscription → server → push service →
 * service worker → a notification on screen. It says nothing about the rules,
 * which are covered by their own tests.
 *
 * Two deliberate choices:
 *  - It is authenticated as the *user*, not with `CRON_SECRET`, and only ever
 *    sends to that user's own rows. It cannot be used to notify anyone else.
 *  - It does **not** touch `chronicle_push_log`. A test must not burn the day's
 *    cap or set a cooldown, or testing would suppress the real notification you
 *    were testing for.
 */
export async function POST(request: Request) {
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  const subject = process.env.VAPID_SUBJECT;
  if (!publicKey || !privateKey || !subject) {
    return NextResponse.json(
      { error: "VAPID keys are not configured." },
      { status: 503 },
    );
  }

  const admin = adminClient();
  if (!admin) {
    return NextResponse.json(
      { error: "Push is not configured on the server." },
      { status: 503 },
    );
  }

  const userId = await userIdFromToken(
    admin,
    request.headers.get("authorization"),
  );
  if (!userId) {
    return NextResponse.json({ error: "Not signed in." }, { status: 401 });
  }

  // { scope: "this", endpoint } tests this device only; anything else, every device.
  let body: { scope?: unknown; endpoint?: unknown } = {};
  try {
    const text = (await request.text()).slice(0, 4096);
    body = text ? (JSON.parse(text) as typeof body) : {};
  } catch {
    body = {};
  }
  const endpoint = body.scope === "this" && typeof body.endpoint === "string" && body.endpoint.length <= 2048 ? body.endpoint : null;

  webpush.setVapidDetails(subject, publicKey, privateKey);
  const answered = await signalTest(admin, userId, endpoint);
  if (answered) return answered;

  // Before the SIGNAL migration is applied: the earlier test, unchanged.
  const { data: stored, error } = await admin
    .from("chronicle_push_subscriptions")
    .select("endpoint, key_p256dh, key_auth, platform")
    .eq("user_id", userId);
  if (error) {
    console.error(`[push] test: devices unreadable: ${error.message}`);
    return NextResponse.json({ error: "Your devices couldn't be read. Try again." }, { status: 500 });
  }
  // A row stored before endpoints were checked is never sent to unless it's a real push service.
  const rows = (stored ?? []).filter((row) => typeof row.endpoint === "string" && isAllowedPushEndpoint(row.endpoint));
  if (!rows || rows.length === 0) {
    return NextResponse.json(
      {
        error:
          "No devices are subscribed. Turn on “Even when the app is closed” first.",
      },
      { status: 400 },
    );
  }

  const base: PushPayload = {
    title: "Background push is working",
    body: "This is a test. Real notifications follow your schedule and quiet hours.",
    href: "/dashboard",
    tag: TEST_TAG,
    // Deliberately absent: no badgeCount. A test should not leave a number on
    // your dock for something that was never real.
  };

  let sent = 0;
  const failed: { platform: string | null; status?: number }[] = [];
  const dead: string[] = [];

  for (const row of rows) {
    try {
      await webpush.sendNotification(
        {
          endpoint: row.endpoint as string,
          keys: {
            p256dh: row.key_p256dh as string,
            auth: row.key_auth as string,
          },
        },
        JSON.stringify(
          payloadForPlatform(base, row.platform as string | null, "normal"),
        ),
        { TTL: 60, urgency: "high" },
      );
      sent++;
    } catch (e) {
      const status = e instanceof WebPushError ? e.statusCode : undefined;
      failed.push({ platform: (row.platform as string | null) ?? null, status });
      if (isGoneForever(status)) dead.push(row.endpoint as string);
    }
  }

  // A device the push service has retired is worth clearing out even from a
  // test — it would only fail again on the next real send.
  if (dead.length) {
    await admin
      .from("chronicle_push_subscriptions")
      .delete()
      .in("endpoint", dead);
  }

  return NextResponse.json({
    ok: sent > 0,
    devices: rows.length,
    sent,
    failed,
    pruned: dead.length,
  });
}
