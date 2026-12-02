/* ════════════════════════════════════════════════════════════════
   YOUTUBE LINKS
   A pasted link becomes a video id, a start time and whether it was a
   Short. Nothing else from the link is kept, so what is stored can only
   ever be YouTube's own player for one video. No network: recognising a
   link never asks YouTube anything.

   Accepted: youtube.com/watch?v=, youtu.be/, youtube.com/shorts/,
   youtube.com/embed/, youtube.com/live/, youtube.com/v/, the m. and
   music. hosts, and youtube-nocookie.com/embed/. With t= or start=
   (90, 90s, 1m30s, 1h2m3s) or #t=. Refused: any other host (including
   look-alikes and hosts that merely contain "youtube"), user names or
   ports in the address, protocols other than http and https, and ids
   that aren't eleven characters of letters, digits, - and _.
   ════════════════════════════════════════════════════════════════ */

import type { YouTubeRef } from "./types";

const ID = /^[A-Za-z0-9_-]{11}$/;
const HOSTS = new Set([
  "youtube.com",
  "www.youtube.com",
  "m.youtube.com",
  "music.youtube.com",
  "youtu.be",
  "www.youtu.be",
  "youtube-nocookie.com",
  "www.youtube-nocookie.com",
]);
/** Twelve hours: more than any start a popup would use. */
export const MAX_START_SECONDS = 43_200;

export const isYouTubeId = (v: unknown): v is string => typeof v === "string" && ID.test(v);

export type ParsedYouTube =
  | { ok: true; video: YouTubeRef; canonical: string; notes: string[] }
  | { ok: false; error: string };

/** "90", "90s", "1m30s", "1h2m3s" → seconds; null when it doesn't read. */
export function parseStartTime(raw: string | null | undefined): number | null {
  if (!raw) return null;
  const v = raw.trim().toLowerCase();
  if (/^\d{1,6}$/.test(v)) return Number(v);
  const m = /^(?:(\d{1,2})h)?(?:(\d{1,4})m)?(?:(\d{1,6})s)?$/.exec(v);
  if (!m || (!m[1] && !m[2] && !m[3])) return null;
  return Number(m[1] ?? 0) * 3600 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0);
}

/** "1:05:09" for the editor. */
export function formatStartTime(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  return h ? `${h}:${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}` : `${m}:${String(r).padStart(2, "0")}`;
}

/** "1:30", "90", "1m30s" typed in the editor → seconds, or null. */
export function readStartInput(raw: string): number | null {
  const v = raw.trim();
  if (!v) return 0;
  const clock = /^(?:(\d{1,2}):)?(\d{1,2}):(\d{2})$/.exec(v);
  if (clock) {
    const s = Number(clock[1] ?? 0) * 3600 + Number(clock[2]) * 60 + Number(clock[3]);
    return Number(clock[3]) < 60 && s <= MAX_START_SECONDS ? s : null;
  }
  const n = parseStartTime(v);
  return n !== null && n <= MAX_START_SECONDS ? n : null;
}

export function parseYouTubeUrl(input: unknown): ParsedYouTube {
  if (typeof input !== "string" || !input.trim()) return { ok: false, error: "Paste a YouTube link." };
  let raw = input.trim();
  if (raw.length > 500) return { ok: false, error: "That link is too long to be a YouTube video link." };
  // "youtu.be/abc" pasted without a scheme.
  if (!/^[a-z][a-z0-9+.-]*:/i.test(raw)) raw = `https://${raw}`;
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return { ok: false, error: "That isn't a web address." };
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return { ok: false, error: "Only YouTube web links work here." };
  if (url.username || url.password) return { ok: false, error: "That link hides another site behind a YouTube name." };
  if (url.port) return { ok: false, error: "YouTube links don't name a port." };
  const host = url.hostname.toLowerCase().replace(/\.$/, "");
  if (!HOSTS.has(host)) return { ok: false, error: "That isn't a YouTube link. Only youtube.com and youtu.be videos can be embedded." };

  const parts = url.pathname.split("/").filter(Boolean);
  let id: string | null = null;
  let short = false;
  const notes: string[] = [];
  if (host === "youtu.be" || host === "www.youtu.be") {
    id = parts[0] ?? null;
  } else if (parts[0] === "watch") {
    id = url.searchParams.get("v");
  } else if (parts[0] === "shorts" || parts[0] === "embed" || parts[0] === "live" || parts[0] === "v") {
    id = parts[1] ?? null;
    short = parts[0] === "shorts";
  } else if (!parts.length && url.searchParams.get("v")) {
    id = url.searchParams.get("v");
  }
  if (host.includes("nocookie") && parts[0] !== "embed") return { ok: false, error: "That isn't a link to a video." };
  if (!id) return { ok: false, error: "That YouTube link doesn't point to one video. Open the video and copy its address." };
  if (!ID.test(id)) return { ok: false, error: "That doesn't look like a YouTube video id." };

  const hashT = /(?:^|&)t=([^&]+)/.exec(url.hash.replace(/^#/, ""))?.[1] ?? null;
  const rawStart = url.searchParams.get("t") ?? url.searchParams.get("start") ?? hashT;
  let start = 0;
  if (rawStart !== null) {
    const s = parseStartTime(rawStart);
    if (s === null) notes.push("The start time in the link couldn't be read, so it starts from the beginning.");
    else if (s > MAX_START_SECONDS) notes.push("The start time is past twelve hours, so it starts from the beginning.");
    else start = s;
  }
  if (url.searchParams.get("list")) notes.push("Only this video is used, not the playlist it's in.");
  return { ok: true, video: { id, start, short }, canonical: watchUrl({ id, start, short }), notes };
}

/** The video's page on YouTube, for "Watch on YouTube". */
export function watchUrl(video: Pick<YouTubeRef, "id" | "start" | "short">): string {
  if (!isYouTubeId(video.id)) return "https://www.youtube.com/";
  if (video.short) return `https://www.youtube.com/shorts/${video.id}`;
  return `https://www.youtube.com/watch?v=${video.id}${video.start > 0 ? `&t=${Math.floor(video.start)}s` : ""}`;
}

/** The origin the privacy-enhanced player is served from. The CSP allows it in frame-src. */
export const EMBED_ORIGIN = "https://www.youtube-nocookie.com";
/** Where the IFrame Player API's loader and its script come from. The CSP allows it in script-src. */
export const PLAYER_API_ORIGIN = "https://www.youtube.com";
export const PLAYER_API_URL = `${PLAYER_API_ORIGIN}/iframe_api`;

/**
 * The player's address. Only the video, where to start, and what the player
 * needs to work: the site's own origin (for the IFrame API and YouTube's
 * client identification), inline play on phones, autoplay because the
 * student has just pressed play, and no suggestions from other channels at
 * the end. Never anything about the student.
 */
export function embedUrl(video: YouTubeRef, origin: string, options: { autoplay?: boolean } = {}): string {
  if (!isYouTubeId(video.id)) throw new Error("Not a YouTube video id.");
  const params = new URLSearchParams({ enablejsapi: "1", playsinline: "1", rel: "0" });
  if (/^https?:\/\/[a-z0-9.-]+(:\d+)?$/i.test(origin)) params.set("origin", origin);
  if (options.autoplay) params.set("autoplay", "1");
  if (video.start > 0) params.set("start", String(Math.floor(video.start)));
  return `${EMBED_ORIGIN}/embed/${video.id}?${params.toString()}`;
}

/**
 * YouTube's thumbnail for a video, used as the poster only when the campaign
 * says so: loading it is a request to YouTube's image servers before the
 * student has chosen to play anything.
 */
export function thumbnailUrl(id: string): string | null {
  return isYouTubeId(id) ? `https://i.ytimg.com/vi/${id}/hqdefault.jpg` : null;
}

/**
 * The player's error codes, from the IFrame Player API, in words a student
 * can act on. Every one offers "Watch on YouTube" instead.
 */
export const PLAYER_ERRORS: Record<number, string> = {
  2: "The video link has a mistake in it.",
  5: "This browser couldn't play the video here.",
  100: "This video was removed, made private, or never existed.",
  101: "The video's owner doesn't allow it to play outside YouTube.",
  150: "YouTube won't play this video here. It may be age-restricted, limited to some countries, or not allowed to play on other sites.",
  153: "YouTube couldn't tell which site the player is on, so it didn't start.",
};

export function playerErrorText(code: number | null | undefined): string {
  return (code !== null && code !== undefined && PLAYER_ERRORS[code]) || "The video couldn't be played here.";
}

/** The IFrame Player API's states (YT.PlayerState). */
export const PLAYER_STATE = { unstarted: -1, ended: 0, playing: 1, paused: 2, buffering: 3, cued: 5 } as const;
