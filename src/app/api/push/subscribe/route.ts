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
  const platform = str(body.platform);

  // Whose it was before: the same browser, signed in to another account on a shared computer, is "new" here.
  const before = await admin.from("chronicle_push_subscriptions").select("id, user_id").eq("endpoint", endpoint).maybeSingle();
  const isNew = !before.error && (!before.data || before.data.user_id !== userId);

  /**
   * Conflict on `endpoint`, not on the row id: the same browser re-subscribing
   * must update its existing row rather than accumulate duplicates, and the
   * endpoint is the only thing that identifies a device across sessions.
   *
   * `failure_count` resets — a device that just told us it is alive has earned a
   * clean slate, whatever happened to it before.
   */
  const row = {
    user_id: userId,
    endpoint,
    key_p256dh: p256dh,
    key_auth: auth,
    platform,
    timezone: str(body.timezone),
    user_agent: str(body.userAgent),
    last_seen_at: new Date().toISOString(),
    failure_count: 0,
  };
  const installed = typeof body.installed === "boolean" ? body.installed : null;
  let saved = await admin
    .from("chronicle_push_subscriptions")
    .upsert({ ...row, installed, retired_at: null }, { onConflict: "endpoint" })
    .select("id")
    .single();
  // A database without the SIGNAL migration has no `installed` or `retired_at`: store what it knows.
  if (saved.error && /installed|retired_at|PGRST204/i.test(`${saved.error.code} ${saved.error.message}`)) {
    saved = await admin.from("chronicle_push_subscriptions").upsert(row, { onConflict: "endpoint" }).select("id").single();
  }

  if (saved.error || !saved.data) {
    // The database's own words stay in the server log.
    console.error(`[push] subscription not stored: ${saved.error?.message ?? "no row"}`);
    return NextResponse.json({ error: "This device couldn't be registered. Try again." }, { status: 500 });
  }

  /**
   * SIGNAL hears of it: nothing still queued for a previous account goes to
   * this browser, the account is looked at now, and a device new to the
   * account gets a line in its history. Without the migration this does
   * nothing, and the device still works with the earlier dispatcher.
   */
  const registered = await admin.rpc("signal_device_registered", {
    p_user: userId,
    p_subscription: (saved.data as { id: string }).id,
    p_new: isNew,
    p_label: deviceLabel(platform, installed),
  });
  if (registered.error && registered.error.code !== "PGRST202") {
    console.error(`[signal] device not registered: ${registered.error.message}`);
  }
  return NextResponse.json({ ok: true, id: (saved.data as { id: string }).id });
}

/** How the account's history names a device: never its address or browser string. */
function deviceLabel(platform: string | null, installed: boolean | null): string {
  const app = installed ? " (installed app)" : "";
  switch (platform) {
    case "android":
      return `your Android device${app}`;
    case "ios":
      return `your iPhone or iPad${app}`;
    case "macos":
      return `your Mac${app}`;
    case "windows":
      return `your Windows computer${app}`;
    case "linux":
      return `your Linux computer${app}`;
    default:
      return `this device${app}`;
  }
}
