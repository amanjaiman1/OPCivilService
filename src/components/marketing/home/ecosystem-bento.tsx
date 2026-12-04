import Link from "next/link";
import { FEATURES } from "@/lib/features";
import { PRODUCT_MODULES } from "@/content/product-status";
import { ECOSYSTEM, HIGHLIGHTS, MODULE_GROUPS, type Highlight } from "@/content/home";
import { Container } from "@/components/marketing/ui";
import { SHOTS } from "@/components/marketing/shots";
import { Crop } from "./crop";
import { TAKEN_AT, VISUALS, VISUAL_WIDTH, type Region } from "./visuals";
import { ModuleIcon } from "./module-icons";
import { ArrowGlyph, ArrowLink, HomeSection, SectionIntro } from "./section";
import styles from "./home.module.css";

/* ════════════════════════════════════════════════════════════════
   EVERYTHING IN ONE PLACE
   Four large cards, two to a row on a computer, for the parts of
   DoOrDie 2.0 that changed the most and that the screens further down
   don't show: Short Term Goals, My Habits, the Personal Diary and My
   Health. Each has a part of the real screen, cropped so it can be
   read; on a phone the part comes from the phone's own screenshot. Then
   every other module, in three groups, each with its own one-line
   summary from content/product-status.ts and a link to where the site
   explains it.
   ════════════════════════════════════════════════════════════════ */

const SUMMARY = Object.fromEntries(PRODUCT_MODULES.map((m) => [m.key, m.summary]));

/** How many times wider than its box the whole screenshot is drawn. */
const zoom = (r: Region) => SHOTS[r.shot].width / TAKEN_AT / r.w;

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
                        </span>{" "}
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
