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
  const installed = typeof body.installed === "boolean" ? body.installed : null;

  /**
   * One database call (`signal_register_device`): the row is stored under the
   * endpoint, whose it was before is read under a lock (a shared computer's
   * browser moving to this account takes nothing of the previous account's
   * with it), the account is looked at now, and a device new to it gets a
   * line in its history. Conflict on `endpoint`, not on the row id: the same
   * browser re-subscribing updates its existing row, and `failure_count`
   * resets, since a device that just told us it is alive has earned a clean
   * slate.
   */
  const registered = await admin.rpc("signal_register_device", {
    p_user: userId,
    p_endpoint: endpoint,
    p_p256dh: p256dh,
    p_auth: auth,
    p_platform: platform,
    p_timezone: str(body.timezone),
    p_user_agent: str(body.userAgent),
    p_installed: installed,
    p_label: deviceLabel(platform, installed),
  });
  if (!registered.error) {
    return NextResponse.json({ ok: true, id: (registered.data as { id?: string } | null)?.id ?? null });
  }
  if (registered.error.code !== "PGRST202" && !/could not find the function/i.test(registered.error.message ?? "")) {
    // The database's own words stay in the server log.
    console.error(`[push] subscription not stored: ${registered.error.message}`);
    return NextResponse.json({ error: "This device couldn't be registered. Try again." }, { status: 500 });
  }

  // Before the SIGNAL migration is applied: the earlier registration, unchanged.
  const { error } = await admin.from("chronicle_push_subscriptions").upsert(
    {
      user_id: userId,
      endpoint,
      key_p256dh: p256dh,
      key_auth: auth,
      platform,
      timezone: str(body.timezone),
      user_agent: str(body.userAgent),
      last_seen_at: new Date().toISOString(),
      failure_count: 0,
    },
    { onConflict: "endpoint" },
  );
  if (error) {
    console.error(`[push] subscription not stored: ${error.message}`);
    return NextResponse.json({ error: "This device couldn't be registered. Try again." }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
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
