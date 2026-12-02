/**
 * The 58-second film on the home page (made in promo-film/), in its own
 * section after the introduction to the creator, played only when asked
 * (components/marketing/home/film-player.tsx).
 * Plain paths with no server-only imports, so both the page's structured data
 * and the client player can use them.
 */
export const FILM = {
  /** 1080p, about 17 MB: for frames wider than 1280 device pixels. */
  src: "/media/doordie-film.mp4",
  /** 720p, about 8 MB: phones, most computer screens at this frame size, and Save-Data. */
  srcSmall: "/media/doordie-film-720.mp4",
  /** The end card without its call to action; the player draws real buttons there. */
  poster: "/media/doordie-film-poster.jpg",
  captions: "/media/doordie-film.vtt",
  seconds: 58,
} as const;
