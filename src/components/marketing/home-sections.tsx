/* The home page's later sections, after the product itself: try it with
   a sample account, then what changed lately and what's available today.
   Server components. Nothing here counts users or invents a number: the
   changes are the published changelog, and the status is the list in
   content/product-status.ts. Only the home page uses them. */

import Link from "next/link";
import { CHANGELOG_CATEGORY } from "@/lib/platform/content";
import type { PublicChangelog } from "@/lib/platform/public-content";
import type { YouAskedItem } from "@/lib/platform/types";
import { DEMO_STEPS, SAMPLE_NAME } from "@/lib/demo/guide";
import { PAGES } from "@/lib/seo/pages";
import { PRODUCT_MODULES, PRODUCT_STATUS, PRODUCT_STATUS_ORDER, statusCounts } from "@/content/product-status";
import { DEMO, EVOLUTION } from "@/content/home";
import { CHANGELOG_ICON, changelogDate } from "@/components/platform/changelog-entry";
import { YouAskedList } from "@/components/platform/you-asked";
import { ButtonLink, Container } from "./ui";
import { StartDemo } from "./start-demo";
import { ArrowGlyph, ArrowLink, Eyebrow, HomeSection, Lines, SectionIntro } from "./home/section";
import styles from "./home/home.module.css";

/** "Experience it before you begin": the demo, from the home page. */
export function DemoInvite() {
  return (
    <HomeSection id="demo" section="demo" labelledBy="demo-title">
      <Container>
        <div className={styles.demo} data-reveal="">
          <div className={styles.demoText}>
            <Eyebrow>{DEMO.eyebrow}</Eyebrow>
            <h2 id="demo-title" className={styles.h2}>
              <Lines lines={DEMO.title} />
            </h2>
            <p className={styles.introBody}>{DEMO.intro}</p>
            <div className={styles.demoActions}>
              <StartDemo label={DEMO.launch} />
              <ButtonLink href={DEMO.signup.href} variant="ghost" track={DEMO.signup.track}>
                {DEMO.signup.label}
              </ButtonLink>
            </div>
            <ArrowLink href={DEMO.details.href} track={DEMO.details.track} className={styles.demoDetails}>
              {DEMO.details.label}
            </ArrowLink>
          </div>
          <figure className={styles.route}>
            <figcaption className={styles.routeTitle}>
              The guided tour, through {SAMPLE_NAME}&apos;s made-up preparation
            </figcaption>
            <ol className={styles.routeStops}>
              {DEMO_STEPS.map((s, i) => (
                <li key={s.path} className={styles.routeStop}>
                  <span className={styles.routeNum} aria-hidden>
                    {i + 1}
                  </span>
                  <span className={styles.routeText}>
                    <span className={styles.routeName}>{s.page}</span>{" "}
                    <span className={styles.routeLine}>{s.title}</span>
                  </span>
                </li>
              ))}
            </ol>
          </figure>
        </div>
      </Container>
    </HomeSection>
  );
}

/**
 * The latest published changes, and the feedback behind them. With none
 * published it says so; when the database couldn't be asked, it says that
 * instead and points to the changelog, so the page is still whole.
 */
export function RecentImprovements({ changelog, asked }: { changelog: PublicChangelog; asked: YouAskedItem[] }) {
  const latest = changelog.items.slice(0, 3);
  return (
    <div className={styles.changes}>
      <h3 className={styles.blockTitle}>Recent improvements</h3>
      {latest.length ? (
        <ul className={styles.changeList}>
          {latest.map((e) => {
            const Icon = CHANGELOG_ICON[e.category];
            return (
              <li key={e.slug}>
                <Link href={`${PAGES.changelog.path}/${e.slug}`} className={styles.change}>
                  <span className={styles.changeMeta}>
                    <Icon className={styles.changeIcon} aria-hidden />
                    {CHANGELOG_CATEGORY.label[e.category]} · {changelogDate(e.publishedAt)}
                  </span>{" "}
                  <span className={styles.changeTitle}>
                    {e.title}
                    <ArrowGlyph className={styles.groupArrow} />
                  </span>{" "}
                  <span className={styles.changeWhy}>{e.whyItMatters ?? e.summary}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      ) : (
        <>
          <p className={styles.changeEmpty}>{changelog.known === false ? EVOLUTION.unavailable : EVOLUTION.none}</p>
          {/* What an entry can be, from the changelog's own categories: no entry is made up to fill the space. */}
          <p className={styles.blockNote}>{EVOLUTION.kinds}</p>
          <ul className={styles.statusChips} aria-label="Kinds of update">
            {CHANGELOG_CATEGORY.ids.map((id) => {
              const Icon = CHANGELOG_ICON[id];
              return (
                <li key={id} className={styles.chip}>
                  <Icon className={styles.chipIcon} aria-hidden />
                  {CHANGELOG_CATEGORY.label[id]}
                </li>
              );
            })}
          </ul>
          <ArrowLink href={PAGES.changelog.path} className={styles.statusLink}>
            Visit the changelog
          </ArrowLink>
        </>
      )}
      {asked.length > 0 && (
        <div className={styles.asked}>
          <h3 className={styles.blockTitle}>You asked. We improved.</h3>
          <p className={styles.blockNote}>Themes from students&apos; feedback, in our words. Who asked stays private.</p>
          <div className={styles.askedList}>
            <YouAskedList items={asked.slice(0, 3)} compact />
          </div>
        </div>
      )}
    </div>
  );
}

/** What's available today, from the same list as the Trust Center, with each status in words as well as colour. */
export function ProductStatusBand() {
  const counts = statusCounts();
  const total = PRODUCT_MODULES.length;
  const allAvailable = counts.available === total;
  const groups = PRODUCT_STATUS_ORDER.map((status) => ({ status, modules: PRODUCT_MODULES.filter((m) => m.status === status) })).filter((g) => g.modules.length);
  return (
    <div className={styles.status}>
      <h3 className={styles.blockTitle}>Available today</h3>
      <p className={styles.statusFigure}>
        <span className={styles.statusNumber}>
          {counts.available}
          <span className={styles.statusOf}>/{total}</span>
        </span>
        <span className={styles.statusText}>
          {allAvailable
            ? `All ${total} parts of DoOrDie are available to every account, free, with nothing in beta or still being built.`
            : `${counts.available} of ${total} parts of DoOrDie are available to every account, free. The Trust Center says where the rest stand.`}
        </span>
      </p>
      {groups.map((g) => (
        <div key={g.status} className={styles.statusGroup}>
          <p className={styles.statusLabel}>
            {PRODUCT_STATUS[g.status].label}
            <span className="sr-only">: {PRODUCT_STATUS[g.status].meaning}</span>
          </p>
          <ul className={styles.statusChips}>
            {g.modules.map((m) => (
              <li key={m.key} className={styles.chip} data-status={m.status}>
                <span className={styles.statusDot} aria-hidden />
                {m.name}
              </li>
            ))}
          </ul>
        </div>
      ))}
      <ArrowLink href={`${PAGES.trust.path}#status`} className={styles.statusLink}>
        Feature status in the Trust Center
      </ArrowLink>
    </div>
  );
}

/** "Built to keep getting better": what changed lately, and what's there now. */
export function ProductEvolution({ changelog, asked }: { changelog: PublicChangelog; asked: YouAskedItem[] }) {
  return (
    <HomeSection id="updates" section="evolution" labelledBy="updates-title">
      <Container>
        <SectionIntro
          id="updates-title"
          eyebrow={EVOLUTION.eyebrow}
          title={EVOLUTION.title}
          intro={EVOLUTION.intro}
          action={<ArrowLink href={PAGES.changelog.path}>The full changelog</ArrowLink>}
        />
        <div className={styles.evolution} data-reveal="">
          <RecentImprovements changelog={changelog} asked={asked} />
          <ProductStatusBand />
        </div>
      </Container>
    </HomeSection>
  );
}
