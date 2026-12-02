import { getImageProps } from "next/image";
import { Check } from "lucide-react";
import { Logo } from "@/components/layout/logo";
import { AT_A_GLANCE, HERO } from "@/content/home";
import { FILM } from "@/lib/film";
import { ButtonLink, Container } from "@/components/marketing/ui";
import { SAMPLE_NOTE, SHOTS } from "@/components/marketing/shots";
import styles from "./home.module.css";

/* ════════════════════════════════════════════════════════════════
   THE OPENING
   What DoOrDie is, who it is for, why it helps and how to begin, then
   the product itself: the dashboard in a window, and the same screen on
   a phone beside it. On a phone only the phone screen is shown, at a
   size that can be read, rather than a shrunken desktop.

   The dashboard is the page's largest picture on a computer, so it is
   fetched first (fetchpriority high). It sits in a <picture> whose only
   source is for screens 768px and wider: a phone gets a 43-byte stand-in
   and never downloads it. Nothing else here is preloaded, and the film
   lives further down, so nothing competes with the text and the CTA.
   ════════════════════════════════════════════════════════════════ */

/** A transparent pixel: what <img> shows where no <source> applies. */
const NOTHING = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";

const filmLength = `${Math.floor(FILM.seconds / 60)}:${String(FILM.seconds % 60).padStart(2, "0")}`;

export function Hero() {
  const desktop = getImageProps({
    src: SHOTS.dashboard.src,
    alt: SHOTS.dashboard.alt,
    width: SHOTS.dashboard.width,
    height: SHOTS.dashboard.height,
    sizes: "(min-width: 1280px) 960px, (min-width: 1024px) 880px, 92vw",
    quality: 80,
  }).props;
  const phone = getImageProps({
    src: SHOTS.dashboardMobile.src,
    alt: SHOTS.dashboardMobile.alt,
    width: SHOTS.dashboardMobile.width,
    height: SHOTS.dashboardMobile.height,
    // The phone is 13.75rem, 11.25rem, or min(68vw, 16.5rem) wide, less its 0.42rem bezel each side.
    sizes: "(min-width: 1024px) 207px, (min-width: 768px) 167px, (min-width: 389px) 251px, calc(68vw - 14px)",
    loading: "eager",
    quality: 80,
  }).props;

  return (
    <section id="top" data-section="hero" aria-labelledby="hero-title" className={styles.hero}>
      <div className={styles.heroBackdrop} aria-hidden>
        <div className={styles.heroRings} />
      </div>
      <Container className={styles.heroInner}>
        <div className={styles.heroCopy}>
          <h1 id="hero-title" className={styles.heroTitle}>
            <span className={styles.heroMark} aria-hidden>
              <Logo className="h-[1.15em] w-[1.15em]" />
            </span>
            <span>
              <span className={styles.heroBrand}>{HERO.title.brand}</span> {HERO.title.rest}
            </span>
          </h1>
          <p className={styles.heroStatement}>
            {HERO.statement.lead} <span className={styles.heroAccent}>{HERO.statement.accent}</span>
          </p>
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
              {filmLength}
            </span>
          </a>
        </div>

        <div className={styles.heroStage}>
          <div className={styles.heroGlow} aria-hidden />
          <figure className={styles.window}>
            <div className={styles.windowBar} aria-hidden>
              <span className={styles.windowDots}>
                <i />
                <i />
                <i />
              </span>
              <span className={styles.windowUrl}>itsdoordie.site/dashboard</span>
            </div>
            <picture>
              <source media="(min-width: 768px)" srcSet={desktop.srcSet} sizes={desktop.sizes} width={desktop.width} height={desktop.height} />
              {/* Art direction with next/image's own props (getImageProps), through <picture>. */}
              <img
                src={NOTHING}
                alt={desktop.alt}
                width={desktop.width}
                height={desktop.height}
                decoding="async"
                className={styles.windowImg}
                {...{ fetchpriority: "high" }}
              />
            </picture>
          </figure>
          <figure className={styles.phone}>
            <div className={styles.phoneScreen}>
              {/* eslint-disable-next-line @next/next/no-img-element -- next/image's props (getImageProps), without its preload */}
              <img {...phone} alt={phone.alt} className={styles.phoneImg} />
            </div>
          </figure>
        </div>
        <p className={styles.heroNote}>{SAMPLE_NOTE}</p>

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
