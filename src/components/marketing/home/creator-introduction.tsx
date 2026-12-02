import Image from "next/image";
import Link from "next/link";
import { CREATOR, CREATOR_INTRODUCTION } from "@/content/creator";
import { PAGES } from "@/lib/seo/pages";
import { Container } from "@/components/marketing/ui";
import { CreatorAvatar } from "@/components/marketing/creator-credit";
import { LinkedInMark } from "@/components/marketing/creator/brand-marks";
import { ArrowGlyph, Eyebrow, HomeSection } from "./section";
import styles from "./home.module.css";

/* ════════════════════════════════════════════════════════════════
   THE PERSON BEHIND IT
   Right after how DoOrDie works, who built it: the approved portrait,
   his name and designation, three sentences and the way to his page.
   Identity comes from content/creator.ts, the one source the Creator
   page and its Person markup also read, so the two can't disagree. The
   page's subject stays the product: this is an introduction with a
   link, not a profile.

   A computer shows the portrait at 264px; a phone shows the round crop
   beside his name instead. Both are lazy and only the one on screen is
   fetched. Without an approved photograph, the AJ monogram.
   ════════════════════════════════════════════════════════════════ */

export function CreatorIntroduction() {
  const [role, product] = CREATOR.designation.split(" & ");
  const photo = CREATOR.portrait;
  return (
    <HomeSection id="meet-the-creator" section="creator" labelledBy="home-creator-name" tone="raised" className={styles.creatorSection}>
      <Container>
        <div className={styles.creator}>
          <figure className={styles.creatorPortrait} data-reveal="">
            <div className={styles.creatorOrbit} aria-hidden />
            <div className={styles.creatorFrame}>
              {photo ? (
                <Image
                  src={photo.src}
                  alt={photo.alt}
                  width={photo.width}
                  height={photo.height}
                  sizes="264px"
                  quality={70}
                  placeholder="blur"
                  blurDataURL={photo.blurDataURL}
                  className={styles.creatorImg}
                />
              ) : (
                <div className={styles.creatorMonogram} role="img" aria-label={`${CREATOR.name} monogram`}>
                  <span aria-hidden>{CREATOR.initials}</span>
                </div>
              )}
            </div>
          </figure>

          <div className={styles.creatorText} data-reveal="" style={{ "--d": "90ms" } as React.CSSProperties}>
            <Eyebrow>{CREATOR_INTRODUCTION.eyebrow}</Eyebrow>
            <div className={styles.creatorHead}>
              <CreatorAvatar size={64} className={styles.creatorAvatar} />
              <hgroup>
                <h2 id="home-creator-name" className={styles.creatorName}>
                  {CREATOR.name}
                </h2>
                <p className={styles.creatorRole}>
                  {role} <span className={styles.creatorAmp}>&amp;</span> {product}
                </p>
              </hgroup>
            </div>
            <p className={styles.creatorBody}>{CREATOR_INTRODUCTION.body}</p>
            <div className={styles.creatorActions}>
              <Link href={PAGES.creator.path} data-track="home_creator" className={styles.btnSolid}>
                {CREATOR_INTRODUCTION.meet}
                <ArrowGlyph />
              </Link>
              <a href={CREATOR.linkedin.href} data-track="home_creator_linkedin" className={styles.btnQuiet}>
                <LinkedInMark className={styles.btnMark} />
                {CREATOR.linkedin.label}
              </a>
            </div>
          </div>
        </div>
      </Container>
    </HomeSection>
  );
}
