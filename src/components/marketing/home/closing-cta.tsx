import { BrandMark } from "@/components/brand/brand-mark";
import { CLOSING } from "@/content/home";
import { ButtonLink, Container } from "@/components/marketing/ui";
import { HomeSection } from "./section";
import styles from "./home.module.css";

/* The way in: the page's last word before the footer. Rings of light
   around the mark, as at the top of the page; no deadline, no count, no
   promise of a result. */

export function ClosingCta() {
  return (
    <HomeSection id="start" section="closing" labelledBy="closing-title" className={styles.closingSection}>
      <Container>
        <div className={styles.closing} data-reveal="">
          <div className={styles.closingRings} aria-hidden />
          <span className={styles.closingMark} aria-hidden>
            <BrandMark className={styles.closingLogo} size={40} lazy />
          </span>
          <h2 id="closing-title" className={styles.closingTitle}>
            {CLOSING.title}
          </h2>
          <p className={styles.closingBody}>{CLOSING.body}</p>
          <div className={styles.closingActions}>
            <ButtonLink href={CLOSING.primary.href} arrow track={CLOSING.primary.track}>
              {CLOSING.primary.label}
            </ButtonLink>
            <ButtonLink href={CLOSING.secondary.href} variant="ghost" track={CLOSING.secondary.track}>
              {CLOSING.secondary.label}
            </ButtonLink>
          </div>
          <p className={styles.closingNote}>{CLOSING.note}</p>
        </div>
      </Container>
    </HomeSection>
  );
}
