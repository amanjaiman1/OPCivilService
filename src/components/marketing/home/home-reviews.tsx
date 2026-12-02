import { getPublicReviews, getPublicSite } from "@/lib/platform/public-content";
import { PAGES } from "@/lib/seo/pages";
import { REVIEWS } from "@/content/home";
import { Container } from "@/components/marketing/ui";
import { pickTestimonials } from "@/components/marketing/testimonials";
import { BadgeRow, StarRow, eligibilityRule, reviewContext, reviewDate, reviewPath } from "@/components/marketing/review-card";
import type { PublicReview } from "@/lib/platform/types";
import { ArrowLink, HomeSection, SectionIntro } from "./section";
import styles from "./home.module.css";

/* ════════════════════════════════════════════════════════════════
   WHAT STUDENTS SAY
   Published reviews only, chosen the way every strip on the site chooses
   them (testimonials.tsx: featured first, then the newest, never by
   rating), and only where the settings put them on the home page. The
   first is set large, as written; the rest beside it. With none
   published, one honest line instead of a section of empty space.
   ════════════════════════════════════════════════════════════════ */

const quoteOf = (r: PublicReview) => r.body ?? r.useful ?? r.changeNote ?? r.problemBefore;

function Byline({ review: r }: { review: PublicReview }) {
  const context = reviewContext(r);
  return (
    <figcaption className={styles.reviewBy}>
      <span className={styles.reviewName}>{r.displayName}</span>
      {context && <span className={styles.reviewContext}>{context}</span>}
      <span className={styles.reviewContext}>Published {reviewDate(r.publishedAt)}</span>
    </figcaption>
  );
}

export async function HomeReviews() {
  const [site, reviews] = await Promise.all([getPublicSite(), getPublicReviews(12)]);
  if (!site.testimonials.onHome) return null;
  const shown = pickTestimonials(reviews.items, site.testimonials.homeCount);
  const [first, ...rest] = shown;
  const readAll = reviews.total === 1 ? "Read the review" : `Read all ${reviews.total} reviews`;

  return (
    <HomeSection id="reviews" section="reviews" labelledBy="reviews-title" tone="raised" className={first ? undefined : styles.reviewsQuiet}>
      <Container>
        <SectionIntro
          id="reviews-title"
          eyebrow={REVIEWS.eyebrow}
          title={REVIEWS.title}
          intro={first ? REVIEWS.intro : undefined}
          action={first ? <ArrowLink href={PAGES.reviews.path}>{readAll}</ArrowLink> : undefined}
        />

        {first ? (
          <div className={styles.reviews} data-count={shown.length}>
            <figure className={styles.quote} data-reveal="">
              <StarRow value={first.rating} />
              {first.headline && <h3 className={styles.quoteHeadline}>{first.headline}</h3>}
              {quoteOf(first) && (
                <blockquote className={styles.quoteText}>
                  <p>{quoteOf(first)}</p>
                </blockquote>
              )}
              <Byline review={first} />
              <BadgeRow badges={first.badges} className={styles.reviewBadges} />
              {first.story && (
                <ArrowLink href={reviewPath(first.slug)} className={styles.reviewMore}>
                  Read the full story
                </ArrowLink>
              )}
            </figure>
            {rest.length > 0 && (
              <ul className={styles.reviewList}>
                {rest.map((r) => (
                  <li key={r.slug}>
                    <figure className={styles.reviewCard} data-reveal="">
                      <StarRow value={r.rating} size="sm" />
                      {r.headline && <h3 className={styles.reviewHeadline}>{r.headline}</h3>}
                      {quoteOf(r) && (
                        <blockquote className={styles.reviewText}>
                          <p>{quoteOf(r)}</p>
                        </blockquote>
                      )}
                      <Byline review={r} />
                      {r.story && (
                        <ArrowLink href={reviewPath(r.slug)} className={styles.reviewMore}>
                          Read the full story
                        </ArrowLink>
                      )}
                    </figure>
                  </li>
                ))}
              </ul>
            )}
          </div>
        ) : (
          <div className={styles.reviewsEmpty} data-reveal="">
            <p>
              <strong>No student reviews published yet.</strong> DoOrDie is new, and this space won&apos;t be filled with made-up
              quotes. Students can review it {eligibilityRule(site.reviewRules?.minDays, site.reviewRules?.minUsageDays)}, and
              every review is published as written.
            </p>
            <ArrowLink href={PAGES.reviews.path}>How reviews work</ArrowLink>
          </div>
        )}
      </Container>
    </HomeSection>
  );
}
