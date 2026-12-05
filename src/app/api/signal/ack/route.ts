import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { sameSite } from "@/lib/report-server";
import { adminClient } from "@/lib/supabase-admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * The service worker reporting what happened to one push: shown, opened,
 * swiped away, or put off with "Later" (public/sw.js).
 *
 * The worker has no session to send, so the credential is the push's own
 * acknowledgement token: 64 hex characters, issued for that one delivery when
 * it was claimed, and only its SHA-256 is stored (`signal_ack`). It can say
 * something happened to that push and nothing else: no reading, no other
 * account, no other delivery. Same-site requests only, and rate limited.
 */

const KINDS = new Set(["displayed", "opened", "dismissed", "later"]);
const NO_STORE = { "Cache-Control": "no-store" };

let minute = 0;
let attempts = 0;
const byClient = new Map<string, number>();

function rateAllowed(request: Request) {
  const window = Math.floor(Date.now() / 60_000);
  if (window !== minute) {
    minute = window;
    attempts = 0;
    byClient.clear();
  }
  if (attempts++ >= 600) return false;
  const client = request.headers.get("x-forwarded-for")?.split(",")[0].trim() || "unknown";
  const count = (byClient.get(client) ?? 0) + 1;
  byClient.set(client, count);
  // A device rarely shows more than a few notifications a minute, each reported two or three times.
  return count <= 30;
}

export async function POST(request: Request) {
  if (!sameSite(request)) return NextResponse.json({ status: "unavailable" }, { status: 403, headers: NO_STORE });
  if (!rateAllowed(request)) {
    return NextResponse.json({ status: "unavailable" }, { status: 429, headers: { ...NO_STORE, "Retry-After": "60" } });
  }
  const declared = Number(request.headers.get("content-length") ?? 0);
  if (declared > 512) return NextResponse.json({ status: "invalid" }, { status: 413, headers: NO_STORE });

  let body: { token?: unknown; kind?: unknown };
  try {
    body = JSON.parse((await request.text()).slice(0, 512)) as typeof body;
  } catch {
    return NextResponse.json({ status: "invalid" }, { status: 400, headers: NO_STORE });
  }
  const token = typeof body.token === "string" && /^[a-f0-9]{64}$/.test(body.token) ? body.token : null;
  const kind = typeof body.kind === "string" && KINDS.has(body.kind) ? body.kind : null;
  if (!token || !kind) return NextResponse.json({ status: "invalid" }, { status: 400, headers: NO_STORE });

  const admin = adminClient();
  if (!admin) return NextResponse.json({ status: "unavailable" }, { status: 503, headers: NO_STORE });
  const { data, error } = await admin.rpc("signal_ack", {
    p_hash: createHash("sha256").update(token).digest("hex"),
    p_kind: kind,
  });
  if (error) return NextResponse.json({ status: "unavailable" }, { status: 503, headers: NO_STORE });
  // A token for nothing (expired, or never issued) gets the same short answer whatever the reason.
  return NextResponse.json({ status: data === "ok" ? "ok" : "unknown" }, { status: data === "ok" ? 200 : 404, headers: NO_STORE });
}
