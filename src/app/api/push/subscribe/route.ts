import { NextResponse } from "next/server";
import { adminClient, userIdFromToken } from "@/lib/supabase-admin";
import { parsePushSubscription } from "@/lib/push-endpoint";

/** web-push needs Node's crypto; the Edge runtime cannot sign VAPID. */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Register one device for background push.
 *
 * The user id is taken from the verified bearer token, never from the body — a
 * body-supplied id would let anyone attach a subscription to someone else's
 * account and receive their notifications.
 */
export async function POST(request: Request) {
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

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Expected JSON." }, { status: 400 });
  }

  // The server will send to this address, so only a public HTTPS push
  // service is accepted (lib/push-endpoint.ts), never an internal one.
  const parsed = parsePushSubscription(body);
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }
  const { endpoint, p256dh, auth } = parsed.value;

  const str = (v: unknown) => (typeof v === "string" && v ? v.slice(0, 400) : null);

  /**
   * Conflict on `endpoint`, not on the row id: the same browser re-subscribing
   * must update its existing row rather than accumulate duplicates, and the
   * endpoint is the only thing that identifies a device across sessions.
   *
   * `failure_count` resets — a device that just told us it is alive has earned a
   * clean slate, whatever happened to it before.
   */
  const { error } = await admin.from("chronicle_push_subscriptions").upsert(
    {
      user_id: userId,
      endpoint,
      key_p256dh: p256dh,
      key_auth: auth,
      platform: str(body.platform),
      timezone: str(body.timezone),
      user_agent: str(body.userAgent),
      last_seen_at: new Date().toISOString(),
      failure_count: 0,
    },
    { onConflict: "endpoint" },
  );

  if (error) {
    // The database's own words stay in the server log.
    console.error(`[push] subscription not stored: ${error.message}`);
    return NextResponse.json({ error: "This device couldn't be registered. Try again." }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
