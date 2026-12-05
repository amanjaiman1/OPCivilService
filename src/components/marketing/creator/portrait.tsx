import Image from "next/image";
import { BrandMark } from "@/components/brand/brand-mark";
import { CREATOR } from "@/content/creator";
import { cn } from "@/lib/utils";
import styles from "./creator.module.css";

/**
 * The hero's portrait: the approved photograph in a glass frame, or, when
 * there is none (CREATOR.portrait set to null), the AJ monogram in the
 * same frame, so a photograph can be added or removed without touching
 * the layout.
 *
 * The photograph is the largest thing above the fold on every screen, so
 * it is the page's LCP element: preloaded at high priority and never
 * started from full transparency.
 */
export function CreatorPortrait({ className }: { className?: string }) {
  const photo = CREATOR.portrait;
  return (
    <div className={cn(styles.portrait, className)}>
      <div className={styles.portraitHalo} aria-hidden />
      <div className={styles.portraitFrame}>
        {photo ? (
          <div className={styles.portraitDepth}>
            <Image
              src={photo.src}
              alt={photo.alt}
              fill
              priority
              // The LCP image: 65 keeps the photograph clean at a third fewer
              // bytes than the default 75 (measured with Lighthouse, mobile).
              quality={65}
              sizes="(min-width: 1280px) 440px, (min-width: 1024px) 36vw, (min-width: 640px) 416px, 88vw"
              placeholder="blur"
              blurDataURL={photo.blurDataURL}
              className={styles.portraitImg}
            />
          </div>
        ) : (
          <div className={styles.monogram} role="img" aria-label={`${CREATOR.name} monogram`}>
            <span className={styles.monogramLetters} aria-hidden>
              {CREATOR.initials}
            </span>
          </div>
        )}
        <div className={styles.portraitTag} aria-hidden>
          <span className={styles.portraitTagMark}>
            <BrandMark className="h-4 w-4" size={16} />
          </span>
          Creator of DoOrDie
        </div>
      </div>
    </div>
  );
}

/** A small round copy for the letter's signature. Decorative: the name is beside it. */
export function SignaturePortrait() {
  const photo = CREATOR.portrait;
  return (
    <span className={styles.signaturePortrait} aria-hidden>
      {photo ? (
        <Image src={photo.crops[0].src} alt="" width={104} height={104} sizes="52px" className="h-full w-full object-cover" />
      ) : (
        <span className={styles.monogram}>
          <span className={cn(styles.monogramLetters, "!text-base")}>{CREATOR.initials}</span>
        </span>
      )}
    </span>
  );
}
