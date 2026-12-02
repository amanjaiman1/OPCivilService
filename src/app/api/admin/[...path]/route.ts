import { revalidateTag } from "next/cache";
import { liveAuthDeps } from "@/lib/platform/server/auth";
import { handleAdminRequest, mutationLimiter, type AdminDeps } from "@/lib/platform/server/admin-api";
import { PlatformError } from "@/lib/platform/server/errors";
import { serviceClient, serviceRpc } from "@/lib/platform/server/rpc";
import { POPUP_MEDIA_BUCKET } from "@/lib/popups/server/admin-routes";
import { checkYouTubeVideo } from "@/lib/popups/server/youtube-check";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * The whole Admin API, one route table (lib/platform/server/admin-api.ts).
 * Each route verifies the caller's token, reads their role fresh and checks
 * the permission it needs before anything else runs.
 */
const deps: AdminDeps = {
  ...liveAuthDeps,
  rpc: serviceRpc,
  async setBan(userId, banDuration) {
    const client = serviceClient();
    if (!client) throw new PlatformError(503, "not_configured", "The service-role key isn't set on the server.");
    const { error } = await client.auth.admin.updateUserById(userId, { ban_duration: banDuration });
    if (error) {
      console.error(`[admin] Supabase Auth refused the change: ${error.message}`);
      throw new PlatformError(502, "auth_failed", "Supabase Auth didn't accept the change. Nothing was changed.");
    }
  },
  async signScreenshot(path) {
    const { data } = (await serviceClient()?.storage.from("platform-feedback").createSignedUrl(path, 300)) ?? {};
    return data?.signedUrl ?? null;
  },
  revalidate: (tags) => tags.forEach((t) => revalidateTag(t)),
  allowMutation: mutationLimiter(),
  // Popup Studio's images: written and removed by the server only (the bucket has no browser policies).
  popupMedia: {
    async upload(path, bytes, type) {
      const client = serviceClient();
      if (!client) throw new PlatformError(503, "not_configured", "Image uploads need the service-role key on the server.");
      const { error } = await client.storage
        .from(POPUP_MEDIA_BUCKET)
        .upload(path, bytes, { contentType: type, upsert: false, cacheControl: "31536000" });
      if (error) {
        console.error(`[popups] Storage refused the image: ${error.message}`);
        throw new PlatformError(502, "storage_failed", "Storage didn't accept the image. Nothing was saved.");
      }
    },
    async remove(paths) {
      const { error } = (await serviceClient()?.storage.from(POPUP_MEDIA_BUCKET).remove(paths)) ?? {};
      if (error) throw new Error(error.message);
    },
  },
  youtubeCheck: (id) => checkYouTubeVideo(id),
};

type Params = { params: Promise<{ path?: string[] }> };
const handle = async (request: Request, { params }: Params) => handleAdminRequest(request, (await params).path ?? [], deps);

export const GET = handle;
export const POST = handle;
export const PATCH = handle;
export const PUT = handle;
export const DELETE = handle;
