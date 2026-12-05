import { getImageProps } from "next/image";
import { Check, ExternalLink } from "lucide-react";
import { BrandMark } from "@/components/brand/brand-mark";
import { AT_A_GLANCE, FILM_FRAME, HERO } from "@/content/home";
import { FILM, filmLength, filmSpokenLength } from "@/lib/film";
import { ButtonLink, Container } from "@/components/marketing/ui";
import { FilmFacade } from "./film-facade";
import styles from "./home.module.css";

/* ════════════════════════════════════════════════════════════════
   THE OPENING
   DoOrDie 2.0 in a few lines, the two ways in (Start for free and
   Explore the demo), a link down to the film, then the film itself,
   straight under it: one video on the page, in a frame that is a film
   on a page rather than the page (880px wide on a computer, 960px on
   the largest screens, the full width less the margins on a phone).

   The film's frame holds 16:9 before anything loads, and the player
   takes the same frame when pressed, so nothing moves. Until then the
   frame is the film's thumbnail, served from this site, and nothing is
   asked of YouTube (film-facade.tsx). The thumbnail is the opening's
   largest picture, so it is fetched first (fetchpriority high).

   Without JavaScript the frame is a link to the film on YouTube.
   ════════════════════════════════════════════════════════════════ */

export function Hero() {
  const thumb = getImageProps({
    src: FILM.thumbnail.src,
    alt: "",
    width: FILM.thumbnail.width,
    height: FILM.thumbnail.height,
    // The frame's widths (home.module.css, .filmFrame), less nothing: it has no border inside.
    sizes: "(min-width: 1800px) 960px, (min-width: 1280px) 880px, (min-width: 1024px) 800px, (min-width: 768px) 680px, (min-width: 640px) calc(100vw - 4rem), calc(100vw - 2.5rem)",
    quality: 75,
    loading: "eager",
  }).props;

  return (
    <section id="top" data-section="hero" aria-labelledby="hero-title" className={styles.hero}>
      <div className={styles.heroBackdrop} aria-hidden>
        <div className={styles.heroRings} />
      </div>
      <Container className={styles.heroInner}>
        <div className={styles.heroCopy}>
          <h1 id="hero-title" className={styles.heroTitle}>
            <span className={styles.heroVersion}>
              <span className={styles.heroMark} aria-hidden>
                <BrandMark className="h-[1.1em] w-[1.1em]" size={20} />
              </span>
              <span className={styles.heroBrand}>{HERO.version.brand}</span> <span className={styles.heroNumber}>{HERO.version.number}</span>
            </span>
            <span className="sr-only">: </span>
            <span className={styles.heroHeadline}>
              {HERO.title.lead} <span className={styles.heroAccent}>{HERO.title.accent}</span>
            </span>
          </h1>
          <p className={styles.heroStatement}>{HERO.statement}</p>
          <p className={styles.heroLede}>{HERO.lede}</p>
          <div className={styles.heroActions}>
            <ButtonLink href={HERO.primary.href} arrow track={HERO.primary.track}>
              {HERO.primary.label}
            </ButtonLink>
            <ButtonLink href={HERO.secondary.href} variant="ghost" track={HERO.secondary.track}>
              {HERO.secondary.label}
            </ButtonLink>
          </div>
          <a href={HERO.film.href} data-track={HERO.film.track} className={styles.heroFilmLink}>
            <span className={styles.heroFilmIcon} aria-hidden>
              <svg viewBox="0 0 16 16">
                <path d="M5.5 3.8v8.4a.6.6 0 0 0 .92.5l6.3-4.2a.6.6 0 0 0 0-1L6.42 3.3a.6.6 0 0 0-.92.5Z" fill="currentColor" />
              </svg>
            </span>
            {HERO.film.label}
            <span className={styles.heroFilmTime}>
              <span className="sr-only">, a film of </span>
              {filmLength()}
            </span>
          </a>
        </div>

        <div id="film" className={styles.filmStage}>
          <div className={styles.filmGlow} aria-hidden />
          <div className={styles.filmFrame} data-film-frame="">
            {/* next/image's own props (getImageProps), without its preload: the play button says what this is. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img {...thumb} alt="" aria-hidden decoding="async" className={styles.filmThumb} {...{ fetchpriority: "high" }} />
            <FilmFacade text={FILM_FRAME} />
            <noscript>
              <a href={FILM.watchUrl} aria-label={`${FILM_FRAME.watch}: ${FILM_FRAME.name}, ${filmSpokenLength()}`} className={styles.filmNoscript}>
                <span className={styles.filmPlayDisc} aria-hidden>
                  <svg viewBox="0 0 16 16">
                    <path d="M5.2 3.4v9.2c0 .5.55.8.97.53l7.1-4.6a.62.62 0 0 0 0-1.06l-7.1-4.6a.62.62 0 0 0-.97.53Z" fill="currentColor" />
                  </svg>
                </span>
                <span className={styles.filmPlayLabel}>
                  {FILM_FRAME.watch}
                  <span className={styles.filmPlayTime}>{filmLength()}</span>
                </span>
              </a>
              <style>{"[data-film-enhanced]{display:none!important}"}</style>
            </noscript>
          </div>
          <p className={styles.filmNote}>
            {FILM_FRAME.note}{" "}
            <a href={FILM.watchUrl} target="_blank" rel="noopener noreferrer" data-track="film_youtube_link" className={styles.filmWatch}>
              {FILM_FRAME.watch}
              <ExternalLink className={styles.filmWatchGlyph} aria-hidden />
              <span className="sr-only"> (opens in a new tab)</span>
            </a>
          </p>
        </div>

        <dl className={styles.glance}>
          {AT_A_GLANCE.map((f) => (
            <div key={f.term} className={styles.glanceItem}>
              <dt className="sr-only">{f.term}</dt>
              <dd className={styles.glanceDetail}>
                <Check className={styles.glanceIcon} aria-hidden strokeWidth={2.25} />
                {f.detail}
              </dd>
            </div>
          ))}
        </dl>
      </Container>
    </section>
  );
}
