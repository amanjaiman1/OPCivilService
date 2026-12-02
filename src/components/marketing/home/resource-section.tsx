import Link from "next/link";
import { PAGES, RESOURCE_PAGES } from "@/lib/seo/pages";
import { SOCIAL_CARDS } from "@/lib/seo/social-cards";
import { POSTS, postPath } from "@/content/blog";
import { RESOURCES } from "@/content/home";
import { Container } from "@/components/marketing/ui";
import { ArrowGlyph, ArrowLink, HomeSection, SectionIntro } from "./section";
import styles from "./home.module.css";

/* ════════════════════════════════════════════════════════════════
   GUIDES AND FREE TOOLS
   The three newest guides and the four free tools, with their published
   titles and descriptions; every link is a plain, crawlable anchor. Each
   tool shows the one figure its own social card shows (the Prelims date,
   the revision gaps, the marking scheme, one page), from the same list.
   ════════════════════════════════════════════════════════════════ */

/** A tool's figure and caption, from its social card. */
function figureFor(path: string): { figure: string; caption: string } | null {
  const visual = SOCIAL_CARDS.find((c) => c.path === path)?.visual;
  return visual && "figure" in visual ? visual : null;
}

export function ResourceSection() {
  const guides = [...POSTS].sort((a, b) => b.published.localeCompare(a.published)).slice(0, 3);
  return (
    <HomeSection id="resources" section="resources" labelledBy="resources-title" tone="raised">
      <Container>
        <SectionIntro
          id="resources-title"
          eyebrow={RESOURCES.eyebrow}
          title={RESOURCES.title}
          intro={RESOURCES.intro}
          action={
            <div className={styles.resourceLinks}>
              <ArrowLink href={PAGES.blog.path}>All guides</ArrowLink>
              <ArrowLink href={PAGES.resources.path}>All free tools</ArrowLink>
            </div>
          }
        />

        <ul className={styles.guides} aria-label="Guides">
          {guides.map((p, i) => (
            <li key={p.slug} data-reveal="" style={{ "--d": `${i * 80}ms` } as React.CSSProperties}>
              <Link href={postPath(p.slug)} className={styles.guide}>
                <span className={styles.guideTopic}>{p.topic}</span>{" "}
                <span className={styles.guideTitle}>{p.title}</span>{" "}
                <span className={styles.guideExcerpt}>{p.excerpt}</span>{" "}
                <span className={styles.guideMeta}>
                  {p.readingMinutes} min read
                  <ArrowGlyph className={styles.guideArrow} />
                </span>
              </Link>
            </li>
          ))}
        </ul>

        <ul className={styles.tools} aria-label="Free tools">
          {RESOURCE_PAGES.map((r, i) => {
            const f = figureFor(r.path);
            return (
              <li key={r.path} data-reveal="" style={{ "--d": `${i * 70}ms` } as React.CSSProperties}>
                <Link href={r.path} className={styles.tool}>
                  <span className={styles.toolName}>
                    {r.label}
                    <ArrowGlyph className={styles.guideArrow} />
                  </span>
                  {f && (
                    <>
                      {" "}
                      <span className={styles.toolFigure}>{f.figure}</span>{" "}
                      <span className={styles.toolCaption}>{f.caption}</span>
                    </>
                  )}
                </Link>
              </li>
            );
          })}
        </ul>
      </Container>
    </HomeSection>
  );
}
