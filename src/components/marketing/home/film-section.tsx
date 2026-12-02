import { getImageProps } from "next/image";
import { FILM } from "@/lib/film";
import { FILM_SECTION } from "@/content/home";
import { Container } from "@/components/marketing/ui";
import { FilmPlayer } from "./film-player";
import { HomeSection, SectionIntro } from "./section";
import styles from "./home.module.css";

/* ════════════════════════════════════════════════════════════════
   THE FILM, IN ITS PLACE
   After the product and the person, the 58-second film, in a frame
   that is a film on a page rather than the page: 720px wide on a
   1440px screen, 760px at the most, the full width less the margins
   on a phone. Its size never depends on the height of the screen, and
   the frame holds 16:9 before anything loads, so nothing shifts.

   Without JavaScript the browser's own player takes the frame, with
   the captions, and fetches nothing until it is played.
   ════════════════════════════════════════════════════════════════ */

export function FilmSection() {
  const poster = getImageProps({
    src: FILM.poster,
    alt: "",
    width: 1920,
    height: 1080,
    sizes: "(min-width: 1800px) 760px, (min-width: 1440px) 720px, (min-width: 1280px) 680px, (min-width: 1024px) 640px, (min-width: 640px) 600px, calc(100vw - 2.5rem)",
    quality: 70,
  }).props;

  return (
    <HomeSection id="film" section="film" labelledBy="film-title" className={styles.filmSection}>
      <Container>
        <SectionIntro id="film-title" eyebrow={FILM_SECTION.eyebrow} title={FILM_SECTION.title} intro={FILM_SECTION.intro} align="center" />
        <div className={styles.filmStage} data-reveal="">
          <div className={styles.filmGlow} aria-hidden />
          <div className={styles.filmFrame} data-film-frame="">
            <FilmPlayer poster={{ src: poster.src, srcSet: poster.srcSet, sizes: poster.sizes, width: 1920, height: 1080 }} />
            <noscript>
              <video controls playsInline preload="none" poster={FILM.poster} width={1920} height={1080} className={styles.filmVideo}>
                <source src={FILM.srcSmall} type="video/mp4" />
                <track kind="captions" src={FILM.captions} srcLang="en" label="English" default />
              </video>
              <style>{"[data-film-enhanced]{display:none!important}"}</style>
            </noscript>
          </div>
          <p className={styles.filmNote}>{FILM_SECTION.note}</p>
        </div>
      </Container>
    </HomeSection>
  );
}
