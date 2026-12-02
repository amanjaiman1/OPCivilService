import Link from "next/link";
import { FEATURES } from "@/lib/features";
import { PRODUCT_MODULES } from "@/content/product-status";
import { ECOSYSTEM, HIGHLIGHTS, MODULE_GROUPS, REVISION_GAPS, type Highlight } from "@/content/home";
import { Container } from "@/components/marketing/ui";
import { SHOTS } from "@/components/marketing/shots";
import { Crop, type Region } from "./crop";
import { ModuleIcon } from "./module-icons";
import { ArrowGlyph, ArrowLink, HomeSection, SectionIntro } from "./section";
import styles from "./home.module.css";

/* ════════════════════════════════════════════════════════════════
   EVERYTHING IN ONE PLACE
   Four large cards for the four things done most (plan, log, revise,
   test), each with a part of the real screen, cropped so it can be read;
   a phone gets a tighter crop. Then every other module, in three groups,
   each with its own one-line summary from content/product-status.ts and
   a link to where the site explains it.
   ════════════════════════════════════════════════════════════════ */

/** The part of each screen a card shows, on a computer and on a phone (CSS pixels of the shot). */
const VISUALS: Record<Highlight["id"], { wide: Region; narrow: Region }> = {
  roadmap: { wide: { shot: "roadmap", x: 600, y: 330, w: 638, h: 316 }, narrow: { shot: "roadmap", x: 676, y: 330, w: 282, h: 190 } },
  journal: { wide: { shot: "journalEntry", x: 150, y: 256, w: 511, h: 402 }, narrow: { shot: "journalEntryMobile", x: 10, y: 292, w: 370, h: 400 } },
  revision: { wide: { shot: "revision", x: 400, y: 408, w: 553, h: 310 }, narrow: { shot: "revision", x: 966, y: 408, w: 272, h: 310 } },
  mocks: { wide: { shot: "mocks", x: 400, y: 266, w: 836, h: 456 }, narrow: { shot: "mocks", x: 400, y: 338, w: 420, h: 382 } },
};

const SUMMARY = Object.fromEntries(PRODUCT_MODULES.map((m) => [m.key, m.summary]));

/** How wide each card's picture is drawn on a computer, for the browser's choice of file. */
const VISUAL_WIDTH: Record<Highlight["id"], number> = { roadmap: 600, journal: 420, revision: 420, mocks: 600 };

/** How many times wider than its box the whole screenshot is drawn. */
const zoom = (r: Region) => SHOTS[r.shot].width / 1.5 / r.w;

function Visual({ id }: { id: Highlight["id"] }) {
  const v = VISUAL_WIDTH[id];
  const { wide, narrow } = VISUALS[id];
  return (
    <div className={styles.bentoVisual}>
      <div className={styles.bentoWindow}>
        <div className={styles.bentoWindowBar} aria-hidden>
          <i />
          <i />
          <i />
        </div>
        {/* From 640px the computer crop; below it a tighter one. Only the one on screen loads. */}
        <Crop region={wide} sizes={`(min-width: 1024px) ${Math.round(v * zoom(wide))}px, (min-width: 640px) calc(88vw * ${zoom(wide).toFixed(2)}), 1px`} className={styles.cropWide} />
        <Crop region={narrow} sizes={`(min-width: 640px) 1px, calc(88vw * ${zoom(narrow).toFixed(2)})`} className={styles.cropNarrow} />
      </div>
    </div>
  );
}

/**
 * The revision gaps on a line of days: what "spaced" means, drawn. Each
 * stop sits at the square root of its day, so the gaps visibly widen and
 * the labels never collide.
 */
function Ladder() {
  const last = REVISION_GAPS[REVISION_GAPS.length - 1];
  return (
    <figure className={styles.ladder}>
      <ol className={styles.ladderSteps} aria-label="Revision gaps, in days">
        {REVISION_GAPS.map((d) => (
          <li key={d} className={styles.ladderStep} style={{ "--p": (Math.sqrt(d - 1) / Math.sqrt(last - 1)).toFixed(3) } as React.CSSProperties}>
            <span className={styles.ladderDot} aria-hidden />
            <span className={styles.ladderDay}>
              {d}
              <span className="sr-only"> {d === 1 ? "day" : "days"}</span>
            </span>
          </li>
        ))}
      </ol>
      <figcaption className={styles.ladderCaption}>Days between one revision and the next</figcaption>
    </figure>
  );
}

export function EcosystemBento() {
  return (
    <HomeSection id="features" section="ecosystem" labelledBy="features-title">
      <Container>
        <SectionIntro
          id="features-title"
          eyebrow={ECOSYSTEM.eyebrow}
          title={ECOSYSTEM.title}
          intro={ECOSYSTEM.intro}
          action={<ArrowLink href={ECOSYSTEM.all.href}>{ECOSYSTEM.all.label}</ArrowLink>}
        />

        <div className={styles.bento}>
          {HIGHLIGHTS.map((h, i) => (
            <article key={h.id} className={styles.bentoCard} data-card={h.id} aria-labelledby={`bento-${h.id}`} data-reveal="" style={{ "--d": `${(i % 2) * 90}ms` } as React.CSSProperties}>
              <div className={styles.bentoText}>
                <p className={styles.bentoKicker}>
                  <ModuleIcon feature={h.feature} className={styles.bentoKickerIcon} />
                  {FEATURES[h.feature].label}
                </p>
                <h3 id={`bento-${h.id}`} className={styles.bentoTitle}>
                  {h.title}
                </h3>
                <p className={styles.bentoBody}>{h.body}</p>
                {h.id === "revision" && <Ladder />}
                <ArrowLink href={h.link.href} className={styles.bentoLink}>
                  {h.link.label}
                </ArrowLink>
              </div>
              <Visual id={h.id} />
            </article>
          ))}

          {MODULE_GROUPS.map((g, i) => (
            <article key={g.title} className={styles.groupCard} aria-labelledby={`group-${i}`} data-reveal="" style={{ "--d": `${i * 80}ms` } as React.CSSProperties}>
              <h3 id={`group-${i}`} className={styles.groupTitle}>
                {g.title}
              </h3>
              <p className={styles.groupIntro}>{g.intro}</p>
              <ul className={styles.groupList}>
                {g.modules.map((m) => (
                  <li key={m.feature}>
                    <Link href={m.href} className={styles.groupItem}>
                      <span className={styles.groupIcon} aria-hidden>
                        <ModuleIcon feature={m.feature} className={styles.groupIconSvg} />
                      </span>
                      <span className={styles.groupText}>
                        <span className={styles.groupName}>
                          {FEATURES[m.feature].label}
                          <ArrowGlyph className={styles.groupArrow} />
                        </span>
                        <span className={styles.groupSummary}>{SUMMARY[m.feature]}</span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </article>
          ))}
        </div>
      </Container>
    </HomeSection>
  );
}
