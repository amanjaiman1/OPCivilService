/**
 * The DoOrDie 2.0 film at the top of the home page: a video on DoOrDie's own
 * YouTube channel. The page shows a compressed copy of its thumbnail, and
 * YouTube's privacy-enhanced player loads only when someone presses play
 * (components/marketing/home/film-facade.tsx). Nothing of the film itself is
 * hosted here.
 *
 * Every fact below is YouTube's own, read on 4 December 2026, the day the film
 * was added: the title and channel from YouTube's oEmbed answer (which it only
 * gives for a video that may be embedded), the publication date from the
 * video's page, and the length from YouTube's player (getDuration, 121
 * seconds). Replace the video and these change together. Plain values with no
 * server-only imports, so the page's structured data and the player can both
 * read them.
 */
export const FILM = {
  id: "YB_iyd-I3nI",
  /** As YouTube shows it. */
  title: "DOORDIE - FOCUS & ECHO EDITION",
  channel: "ItsDoorDie",
  /** The video's page, for "Watch on YouTube". */
  watchUrl: "https://www.youtube.com/watch?v=YB_iyd-I3nI",
  /** The privacy-enhanced player (frame-src in next.config.mjs's policy allows it). */
  embedUrl: "https://www.youtube-nocookie.com/embed/YB_iyd-I3nI",
  /** YouTube's own thumbnail (maxresdefault), compressed to WebP and served from this site. */
  thumbnail: { src: "/media/doordie-2-film.webp", width: 1280, height: 720 },
  /** YouTube's largest thumbnail, named in the structured data beside the local copy. */
  youtubeThumbnail: "https://i.ytimg.com/vi/YB_iyd-I3nI/maxresdefault.jpg",
  seconds: 121,
  /** The date YouTube gives for it. */
  uploadDate: "2026-12-04",
} as const;

/** "2:01". */
export const filmLength = (seconds: number = FILM.seconds): string => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

/** "2 minutes 1 second", for a screen reader. */
export function filmSpokenLength(seconds: number = FILM.seconds): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  const part = (n: number, unit: string) => `${n} ${unit}${n === 1 ? "" : "s"}`;
  return [m ? part(m, "minute") : "", s ? part(s, "second") : ""].filter(Boolean).join(" ");
}

/** ISO 8601, for the structured data: "PT2M1S". */
export const filmDuration = (seconds: number = FILM.seconds): string =>
  `PT${seconds >= 60 ? `${Math.floor(seconds / 60)}M` : ""}${seconds % 60 || seconds < 60 ? `${seconds % 60}S` : ""}`;
