import { sameSite } from "@/lib/report-server";
import { errorResponse, json, PlatformError } from "@/lib/platform/server/errors";
import { bearerToken, serviceClient, userRpc } from "@/lib/platform/server/rpc";
import { isUuid, parseFeedbackSubmission } from "@/lib/platform/validate";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Feedback from Help & feedback, the button at the bottom right of the app.
 * Stored through the person's own database function (their token, their
 * account only), straight into the team's Feedback Center in the Admin
 * Center. Nothing is emailed: the team answers in the app. A screenshot goes
 * to the private `platform-feedback` bucket under the person's id.
 */
const ext = { "image/webp": "webp", "image/png": "png", "image/jpeg": "jpg" } as const;

function guard(request: Request): string {
  if (request.method !== "GET" && !sameSite(request)) {
    throw new PlatformError(403, "cross_site", "Messages are accepted from this site's own pages only.");
  }
  const token = bearerToken(request);
  if (!token) throw new PlatformError(401, "unauthorized", "Sign in first.");
  return token;
}

export async function GET(request: Request) {
  try {
    return json({ data: await userRpc(guard(request), "platform_my_feedback") });
  } catch (e) {
    return errorResponse(e);
  }
}

/**
 * Marks the team's responses as read: the ones the list showed (`ids`), as
 * they were when it showed them (`through`, the newest answer time on
 * screen), so an answer that arrives or changes meanwhile stays new. A body
 * without them is an app version from before, and marks every answer.
 */
export async function PATCH(request: Request) {
  try {
    const token = guard(request);
    const body = (await request.json().catch(() => null)) as { ids?: unknown; through?: unknown } | null;
    if (body?.ids === undefined && body?.through === undefined) {
      return json({ data: await userRpc(token, "platform_mark_feedback_seen") });
    }
    const ids = Array.isArray(body?.ids) ? body.ids : null;
    const through = typeof body?.through === "string" ? body.through : null;
    if (!ids || ids.length > 100 || !ids.every((id) => typeof id === "string" && isUuid(id)) || !through || Number.isNaN(Date.parse(through))) {
      throw new PlatformError(400, "invalid", "That isn't a list of messages.");
    }
    try {
      return json({ data: await userRpc(token, "platform_mark_feedback_seen", { p_ids: ids, p_through: through }) });
    } catch (e) {
      // Before 20261224120000_feedback_seen_scope.sql has run, the old way.
      if (e instanceof PlatformError && e.code === "not_migrated") {
        return json({ data: await userRpc(token, "platform_mark_feedback_seen") });
      }
      throw e;
    }
  } catch (e) {
    return errorResponse(e);
  }
}

export async function POST(request: Request) {
  try {
    const token = guard(request);
    const raw = await request.text();
    if (raw.length > 3_000_000) throw new PlatformError(413, "too_large", "That's too large to send.");
    const parsed = parseFeedbackSubmission(raw ? JSON.parse(raw) : null);
    if (!parsed.ok) throw new PlatformError(400, "invalid", parsed.error);
    const f = parsed.value;

    const item = await userRpc<{ id: string; userId: string } & Record<string, unknown>>(token, "platform_submit_feedback", {
      p_fields: { category: f.category, message: f.message, context: f.context },
    });

    let screenshot: "stored" | "failed" | null = null;
    if (f.screenshot) {
      const path = `${item.userId}/${item.id}.${ext[f.screenshot.type]}`;
      const upload = await serviceClient()
        ?.storage.from("platform-feedback")
        .upload(path, f.screenshot.bytes, { contentType: f.screenshot.type, upsert: false });
      screenshot = upload && !upload.error ? "stored" : "failed";
      if (screenshot === "stored") await userRpc(token, "platform_attach_feedback_screenshot", { p_id: item.id, p_path: path });
      else console.error(`[feedback] screenshot not stored: ${upload?.error?.message ?? "no storage"}`);
    }

    // The account id was only for filing the screenshot.
    const { userId: _userId, ...mine } = item;
    void _userId;
    return json({ data: { ...mine, screenshot } });
  } catch (e) {
    return errorResponse(e);
  }
}
