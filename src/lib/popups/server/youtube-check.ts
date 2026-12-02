/* ════════════════════════════════════════════════════════════════
   ASKING YOUTUBE ABOUT ONE VIDEO (server only)
   YouTube's public oEmbed endpoint, which needs no API key, describes a
   video that may be embedded: its title, its channel and a thumbnail.
   It answers 401 or 403 when the owner doesn't allow embedding, and 404
   (or 400) when the video is private, removed or never existed.

   The request is built from an 11-character id and nothing else, to one
   fixed address, with a five-second limit, no redirects and at most 20 KB
   read. It only helps the editor say what will happen; whether a video
   plays is decided by YouTube's player, in each student's browser.
   ════════════════════════════════════════════════════════════════ */

import { isYouTubeId } from "../youtube";
import type { YouTubeCheck } from "../types";

const UNKNOWN: YouTubeCheck = { status: "unknown", title: null, author: null, thumbnailUrl: null };
const clip = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, max) || null : null);

export function oembedUrl(id: string): string {
  return `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(`https://www.youtube.com/watch?v=${id}`)}`;
}

export async function checkYouTubeVideo(id: string, fetcher: typeof fetch = fetch): Promise<YouTubeCheck> {
  if (!isYouTubeId(id)) return UNKNOWN;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5_000);
  try {
    const res = await fetcher(oembedUrl(id), {
      signal: controller.signal,
      redirect: "error",
      cache: "no-store",
      headers: { accept: "application/json" },
    });
    if (res.status === 401 || res.status === 403) return { ...UNKNOWN, status: "not_embeddable" };
    if (res.status === 404 || res.status === 400) return { ...UNKNOWN, status: "unavailable" };
    if (!res.ok) return UNKNOWN;
    const text = await res.text();
    if (text.length > 20_000) return UNKNOWN;
    const j = JSON.parse(text) as Record<string, unknown>;
    const thumb = clip(j.thumbnail_url, 300);
    return {
      status: "ok",
      title: clip(j.title, 200),
      author: clip(j.author_name, 100),
      thumbnailUrl: thumb && /^https:\/\/i\d?\.ytimg\.com\/[\w./-]+$/.test(thumb) ? thumb : null,
    };
  } catch {
    return UNKNOWN;
  } finally {
    clearTimeout(timer);
  }
}
