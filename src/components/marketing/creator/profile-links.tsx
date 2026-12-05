import Link from "next/link";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import { BrandMark } from "@/components/brand/brand-mark";
import { CREATOR } from "@/content/creator";
import { cn } from "@/lib/utils";
import { GitHubMark, LinkedInMark } from "./brand-marks";
import styles from "./creator.module.css";

/* Where to find Aman Jaiman: his two verified profiles and DoOrDie itself.
   Plain anchors, crawlable, with no embedded feed and no third-party
   script. `rel="me"` says each profile is the same person as this page.
   `data-track` names the click for analytics, which only runs after the
   visitor agrees (components/marketing/analytics.tsx). */

/** The three buttons under the hero's introduction. */
export function ProfileButtons({ className }: { className?: string }) {
  return (
    <ul className={cn(styles.actions, className)} aria-label="Profiles">
      <li>
        <a
          href={CREATOR.linkedin.href}
          rel="me"
          data-track="creator_linkedin"
          className={cn(styles.btn, "rounded-full bg-accent text-accent-fg shadow-accent")}
        >
          <LinkedInMark className={styles.btnIcon} />
          {CREATOR.linkedin.label}
        </a>
      </li>
      <li>
        <a href={CREATOR.github.href} rel="me" data-track="creator_github" className={cn(styles.btn, styles.btnObsidian, "rounded-full")}>
          <GitHubMark className={styles.btnIcon} />
          {CREATOR.github.label}
        </a>
      </li>
      <li>
        <Link href="/" data-track="creator_doordie" className={cn(styles.btn, "rounded-full border border-line text-paper")}>
          <BrandMark className={styles.btnIcon} size={18} interactive lazy />
          Explore DoOrDie
          <ArrowRight className="h-4 w-4" aria-hidden />
        </Link>
      </li>
    </ul>
  );
}

/** The same three, as cards that show each address in full. */
export function ProfileCards() {
  const cards = [
    {
      href: CREATOR.linkedin.href,
      external: true,
      name: "LinkedIn",
      action: CREATOR.linkedin.label,
      display: CREATOR.linkedin.display,
      icon: <LinkedInMark className="h-5 w-5" />,
      tone: styles.profileIconCrimson,
      track: "creator_connect_linkedin",
    },
    {
      href: CREATOR.github.href,
      external: true,
      name: "GitHub",
      action: CREATOR.github.label,
      display: CREATOR.github.display,
      icon: <GitHubMark className="h-5 w-5" />,
      tone: styles.profileIconObsidian,
      track: "creator_connect_github",
    },
    {
      href: "/",
      external: false,
      name: "DoOrDie",
      action: "Explore DoOrDie",
      display: "itsdoordie.site",
      icon: <BrandMark className="h-6 w-6" size={24} lazy />,
      tone: styles.profileIconCrystal,
      track: "creator_connect_doordie",
    },
  ];
  return (
    <ul className={styles.profileCards} aria-label="Profiles">
      {cards.map((c, i) => {
        const inner = (
          <>
            <span className={cn(styles.profileIcon, c.tone)} aria-hidden>
              {c.icon}
            </span>
            <span className={styles.profileText}>
              <span className={styles.profileAction}>{c.action}</span>
              <span className={styles.profileDisplay}>{c.display}</span>
            </span>
            {c.external ? (
              <ArrowUpRight className={styles.profileArrow} aria-hidden />
            ) : (
              <ArrowRight className={styles.profileArrow} aria-hidden />
            )}
          </>
        );
        return (
          <li key={c.name} data-reveal="" style={{ "--d": `${i * 90}ms` } as React.CSSProperties}>
            {c.external ? (
              <a href={c.href} rel="me" data-track={c.track} className={styles.profileCard}>
                {inner}
              </a>
            ) : (
              <Link href={c.href} data-track={c.track} className={styles.profileCard}>
                {inner}
              </Link>
            )}
          </li>
        );
      })}
    </ul>
  );
}
