import { getImageProps } from "next/image";
import type { FeatureKey } from "@/lib/features";
import { EXPLORER, EXPLORER_PANELS, HOW_IT_WORKS, type ExplorerPanel } from "@/content/home";
import { Container } from "@/components/marketing/ui";
import { SAMPLE_NOTE, SHOTS, type ShotKey } from "@/components/marketing/shots";
import { ModuleIcon } from "./module-icons";
import { ProductExplorer, type ExplorerImage } from "./product-explorer";
import { ArrowLink, HomeSection, SectionIntro } from "./section";
import styles from "./home.module.css";

/** Each screen's module, for its icon. */
const PANEL_FEATURE: Record<ExplorerPanel["id"], FeatureKey> = {
  dashboard: "dashboard",
  journal: "journal",
  roadmap: "roadmap",
  syllabus: "subjects",
  revision: "revision",
  mocks: "mocks",
};

function image(key: ShotKey, sizes: string): ExplorerImage {
  const shot = SHOTS[key];
  const { props } = getImageProps({ src: shot.src, alt: shot.alt, width: shot.width, height: shot.height, sizes, quality: 80 });
  return { src: props.src, srcSet: props.srcSet, sizes: props.sizes, width: shot.width, height: shot.height, alt: shot.alt };
}

/** From sign-up to the first review, in three steps, under the screens. */
function HowItWorks() {
  return (
    <div className={styles.how} data-reveal="">
      <h3 className={styles.howTitle}>{HOW_IT_WORKS.title}</h3>
      <ol className={styles.howSteps}>
        {HOW_IT_WORKS.steps.map((s, i) => (
          <li key={s.title} className={styles.howStep}>
            <span className={styles.howNum} aria-hidden>
              {String(i + 1).padStart(2, "0")}
            </span>
            <span className={styles.howText}>
              <span className={styles.howName}>{s.title}</span>{" "}
              <span className={styles.howBody}>{s.body}</span>
            </span>
          </li>
        ))}
      </ol>
      <ArrowLink href={HOW_IT_WORKS.guide.href} className={styles.howGuide}>
        {HOW_IT_WORKS.guide.label}
      </ArrowLink>
    </div>
  );
}

export function ExplorerSection() {
  const items = EXPLORER_PANELS.map((p) => ({
    id: p.id,
    tab: p.tab,
    title: p.title,
    summary: p.summary,
    points: p.points,
    link: p.link,
    icon: <ModuleIcon feature={PANEL_FEATURE[p.id]} className={styles.tabIconSvg} />,
    desktop: image(p.shot, "(min-width: 1280px) 760px, (min-width: 1024px) 62vw, (min-width: 640px) 88vw, 1px"),
    // The phone is min(64vw, 17rem) wide, less its 0.42rem bezel each side.
    phone: image(p.phoneShot, "(min-width: 640px) 1px, (min-width: 425px) 259px, calc(64vw - 14px)"),
  }));

  return (
    <HomeSection id="explore" section="explorer" labelledBy="explore-title" tone="raised">
      <Container>
        <SectionIntro id="explore-title" eyebrow={EXPLORER.eyebrow} title={EXPLORER.title} intro={EXPLORER.intro} align="center" />
        <div data-reveal="">
          <ProductExplorer items={items} />
        </div>
        {/* Without JavaScript there are no tabs: every screen, one after another. */}
        <noscript>
          <style>{"[data-explorer] [role=tablist]{display:none}[data-explorer] [role=tabpanel]{visibility:visible!important;opacity:1!important;grid-area:auto!important;transform:none!important}[data-explorer] [role=tabpanel] img{display:block!important}[data-explorer] [role=tabpanel]+[role=tabpanel]{margin-top:3rem}"}</style>
        </noscript>
        <p className={styles.explorerNote}>{SAMPLE_NOTE}</p>
        <HowItWorks />
      </Container>
    </HomeSection>
  );
}
