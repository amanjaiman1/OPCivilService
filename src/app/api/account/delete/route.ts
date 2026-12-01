import { NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { adminClient, userIdFromToken } from "@/lib/supabase-admin";
import { FILE_BUCKET } from "@/lib/files";
import { isRecentSignIn } from "@/lib/account/reauth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Permanently deletes the caller's account.
 *
 * Who is deleted comes only from the verified bearer token, never from the
 * request body, so nobody can delete anyone but themselves. The sign-in behind
 * the token must also be recent: the app has the student re-enter their
 * password immediately before calling this, so a session left open on a
 * borrowed computer can't be used to destroy the account later. That is read
 * from the token's authentication time (`amr`), which a background refresh of
 * the session doesn't change, rather than from when the token was issued
 * (lib/account/reauth.ts).
 *
 * Attached files and feedback screenshots are deleted from Storage first. Then
 * deleting the auth user cascades (`on delete cascade`) to the snapshot, the
 * push subscriptions, the delivery log, and the account's reviews, feedback
 * and announcement read state, in one database operation. The platform's last
 * Super Admin can't be deleted here.
 */
const MAX_SIGN_IN_AGE_SECONDS = 10 * 60;
const CONFIRM_PHRASE = "DELETE";

export async function POST(request: Request) {
  const admin = adminClient();
  if (!admin) {
    return NextResponse.json(
      { error: "Account deletion isn't configured on the server. The owner needs to set SUPABASE_SERVICE_ROLE_KEY." },
      { status: 503 },
    );
  }

  const authorisation = request.headers.get("authorization");
  const userId = await userIdFromToken(admin, authorisation);
  if (!userId) {
    return NextResponse.json({ error: "Not signed in." }, { status: 401 });
  }

  const token = authorisation?.replace(/^Bearer\s+/i, "").trim() ?? "";
  if (!isRecentSignIn(token, MAX_SIGN_IN_AGE_SECONDS)) {
    return NextResponse.json(
      { error: "Confirm your password again, then retry.", code: "reauthenticate" },
      { status: 401 },
    );
  }

  let body: { confirm?: unknown };
  try {
    body = (await request.json()) as { confirm?: unknown };
  } catch {
    return NextResponse.json({ error: "Expected JSON." }, { status: 400 });
  }
  if (body.confirm !== CONFIRM_PHRASE) {
    return NextResponse.json({ error: `Type ${CONFIRM_PHRASE} to confirm.` }, { status: 400 });
  }

  // The platform must keep a Super Admin. Before the Admin Center migration the
  // function doesn't exist, and nobody can be one, so the check passes.
  const { data: lastSuperAdmin } = await admin.rpc("platform_admin_is_last_super_admin", { p_user: userId });
  if (lastSuperAdmin === true) {
    return NextResponse.json(
      {
        error:
          "You're the platform's only Super Admin. Add another Super Admin first (docs/ADMIN_SETUP.md), then delete your account.",
        code: "last_super_admin",
      },
      { status: 409 },
    );
  }

  // Attached files first: Storage objects aren't tied to the auth user, so
  // deleting the user alone would leave them behind. If this fails the account
  // is kept, so the student can retry rather than end up with orphaned files.
  // Screenshots sent with feedback go too.
  if (!(await removeAllFiles(admin, userId, FILE_BUCKET)) || !(await removeAllFiles(admin, userId, "platform-feedback"))) {
    return NextResponse.json({ error: "Your attached files couldn't be deleted. Try again." }, { status: 500 });
  }

  const { error } = await admin.auth.admin.deleteUser(userId);
  if (error) {
    return NextResponse.json({ error: "The account couldn't be deleted. Try again." }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}

/** Deletes every object in the account's folder of a bucket. */
async function removeAllFiles(admin: SupabaseClient, userId: string, bucketId: string): Promise<boolean> {
  const bucket = admin.storage.from(bucketId);
  for (let round = 0; round < 20; round++) {
    const { data, error } = await bucket.list(userId, { limit: 1000 });
    if (error) {
      // No bucket means its migration was never run: nothing to delete.
      return /not found/i.test(error.message);
    }
    const paths = (data ?? []).filter((o) => o.id).map((o) => `${userId}/${o.name}`);
    if (!paths.length) return true;
    const removed = await bucket.remove(paths);
    if (removed.error) return false;
  }
  return false;
}
