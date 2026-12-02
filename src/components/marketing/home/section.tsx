/* The home page's building blocks: a section, its eyebrow and its
   heading. Server components; the type scale and the rhythm live in
   home.module.css, in the visitor's theme. */

import { Fragment } from "react";
import Link from "next/link";
import type { HomeSection as SectionName } from "@/content/home";
import { cn } from "@/lib/utils";
import styles from "./home.module.css";

/** One band of the page. `section` names it for the tests and the layout; `tone` sets its ground. */
export function HomeSection({
  id,
  section,
  labelledBy,
  tone = "plain",
  className,
  children,
}: {
  id: string;
  section: SectionName;
  labelledBy: string;
  tone?: "plain" | "raised";
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section
      id={id}
      data-section={section}
      aria-labelledby={labelledBy}
      className={cn(styles.section, tone === "raised" && styles.raised, className)}
    >
      {children}
    </section>
  );
}

/** The small label above a heading, led by a ring and a node: the DoOrDie mark in miniature. */
export function Eyebrow({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <p className={cn(styles.eyebrow, className)}>
      <span className={styles.eyebrowMark} aria-hidden />
      {children}
    </p>
  );
}

/** Phrases of a heading, each kept whole, with a plain space between them for anyone reading the text. */
export function Lines({ lines }: { lines: readonly string[] }) {
  return (
    <>
      {lines.map((line, i) => (
        <Fragment key={line}>
          {i > 0 && " "}
          <span className={styles.line}>{line}</span>
        </Fragment>
      ))}
    </>
  );
}

/** A section's eyebrow, H2 and introduction, with an optional link beside them. */
export function SectionIntro({
  id,
  eyebrow,
  title,
  intro,
  align = "start",
  action,
  className,
}: {
  id: string;
  eyebrow?: string;
  /** Several strings are phrases that each wrap as a whole: two lines where there is room. */
  title: React.ReactNode | readonly string[];
  intro?: React.ReactNode;
  align?: "start" | "center";
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn(styles.intro, align === "center" && styles.introCenter, className)} data-reveal="">
      <div className={styles.introText}>
        {eyebrow && <Eyebrow>{eyebrow}</Eyebrow>}
        <h2 id={id} className={styles.h2}>
          {Array.isArray(title) ? <Lines lines={title} /> : title}
        </h2>
        {intro && <p className={styles.introBody}>{intro}</p>}
      </div>
      {action && <div className={styles.introAction}>{action}</div>}
    </div>
  );
}

/** The arrow the page's text links end with. */
export function ArrowGlyph({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" aria-hidden className={cn(styles.arrowGlyph, className)}>
      <path d="M3 8h9m-3.5-4L12 8l-3.5 4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/**
 * A quiet text link with an arrow, for "see more" beside a heading or under
 * a card. Pages of the site go through next/link; a fragment or another
 * site is a plain anchor.
 */
export function ArrowLink({
  href,
  children,
  track,
  className,
}: {
  href: string;
  children: React.ReactNode;
  track?: string;
  className?: string;
}) {
  const inner = (
    <>
      <span>{children}</span>
      <ArrowGlyph />
    </>
  );
  return href.startsWith("/") ? (
    <Link href={href} data-track={track} className={cn(styles.arrowLink, className)}>
      {inner}
    </Link>
  ) : (
    <a href={href} data-track={track} className={cn(styles.arrowLink, className)}>
      {inner}
    </a>
  );
}
