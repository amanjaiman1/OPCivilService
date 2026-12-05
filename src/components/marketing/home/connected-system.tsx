import { BrandMark } from "@/components/brand/brand-mark";
import { Container } from "@/components/marketing/ui";
import { PHILOSOPHY, STAGES, moduleLabel } from "@/content/home";
import { ModuleIcon } from "./module-icons";
import { ArrowGlyph, ArrowLink, HomeSection, SectionIntro } from "./section";
import { offered, signatureOffer } from "./signature";
import styles from "./home.module.css";

/* ════════════════════════════════════════════════════════════════
   HOW IT FITS TOGETHER
   Plan, execute, strengthen, improve, and back to plan: four stages
   around a ring, the DoOrDie mark drawn large. Each stage names the
   modules in it and the one thing it hands to the next, as the app
   does it (docs/connected-ecosystem.md), never "everything updates
   everything".

   The ring is decoration, hidden from screen readers: the ordered list
   carries the same order in text. When the diagram scrolls into view a
   node travels once around it and the ring fills in behind it; with
   reduced motion or without JavaScript it is simply drawn.
   ════════════════════════════════════════════════════════════════ */

const R = 150;
const C = 200;
const CIRCUMFERENCE = 2 * Math.PI * R;
/** Plan top left, then clockwise: execute, strengthen, improve. */
const ANGLES = [225, 315, 45, 135];
const at = (deg: number, r = R) => {
  const a = (deg * Math.PI) / 180;
  return { x: +(C + r * Math.cos(a)).toFixed(2), y: +(C + r * Math.sin(a)).toFixed(2) };
};

function Ring() {
  return (
    <svg viewBox="0 0 400 400" className={styles.ringSvg} aria-hidden focusable="false">
      <defs>
        <linearGradient id="fi-ring" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" style={{ stopColor: "rgb(var(--accent-ink))" }} />
          <stop offset="1" style={{ stopColor: "rgb(var(--accent))" }} />
        </linearGradient>
      </defs>
      {/* The inner rings of the mark. */}
      <circle cx={C} cy={C} r={R - 46} className={styles.ringInner} />
      <circle cx={C} cy={C} r={R + 34} className={styles.ringOuter} />
      {/* The track, and the cycle drawn over it. */}
      <circle cx={C} cy={C} r={R} className={styles.ringTrack} />
      <circle
        cx={C}
        cy={C}
        r={R}
        className={styles.ringProgress}
        stroke="url(#fi-ring)"
        strokeDasharray={CIRCUMFERENCE.toFixed(2)}
        transform={`rotate(${ANGLES[0]} ${C} ${C})`}
        style={{ "--fi-circ": CIRCUMFERENCE.toFixed(2) } as React.CSSProperties}
      />
      {/* Which way it turns: a chevron between each pair of stages. */}
      {[270, 0, 90, 180].map((deg) => {
        const p = at(deg);
        return (
          <path
            key={deg}
            d="M-4.5 -6 L2.5 0 L-4.5 6"
            className={styles.ringChevron}
            transform={`translate(${p.x} ${p.y}) rotate(${deg + 90})`}
          />
        );
      })}
      {/* The four stages. */}
      {ANGLES.map((deg, i) => {
        const p = at(deg);
        const label = at(deg, R - 26);
        return (
          <g key={deg}>
            <circle cx={p.x} cy={p.y} r={9} className={styles.ringStop} />
            <circle cx={p.x} cy={p.y} r={3.2} className={styles.ringStopDot} />
            <text x={label.x} y={label.y} className={styles.ringLabel} textAnchor="middle" dominantBaseline="central">
              {String(i + 1).padStart(2, "0")}
            </text>
          </g>
        );
      })}
      {/* Today's node, as on the mark: it travels the ring once, then rests at Plan. */}
      <g className={styles.ringTraveller}>
        <circle cx={C + R} cy={C} r={11} className={styles.ringHalo} />
        <circle cx={C + R} cy={C} r={5.5} className={styles.ringNode} />
      </g>
    </svg>
  );
}

export function ConnectedSystem() {
  // Echo and Focus Mode are named only where this build offers them (signature.ts).
  const offer = signatureOffer();
  return (
    <HomeSection id="connected" section="philosophy" labelledBy="connected-title" className={styles.philosophy}>
      <Container>
        <SectionIntro
          id="connected-title"
          eyebrow={PHILOSOPHY.eyebrow}
          title={PHILOSOPHY.title}
          intro={PHILOSOPHY.intro}
          align="center"
        />

        <div className={styles.system}>
          <figure className={styles.ring} data-reveal="fade">
            <Ring />
            <div className={styles.ringCenter} aria-hidden>
              <BrandMark className={styles.ringLogo} size={48} lazy />
              <span>DoOrDie</span>
            </div>
          </figure>

          <ol className={styles.stages} aria-label="The four stages, in order">
            {STAGES.map((s, i) => (
              <li key={s.id} className={styles.stage} data-stage={s.id} data-reveal="" style={{ "--d": `${i * 90}ms` } as React.CSSProperties}>
                <div className={styles.stageHead}>
                  <span className={styles.stageNum} aria-hidden>
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <h3 className={styles.stageName}>{s.name}</h3>
                </div>
                <p className={styles.stageSummary}>{s.summary}</p>
                <ul className={styles.stageModules} aria-label={`${s.name} in DoOrDie`}>
                  {s.modules.filter((m) => offered(m.feature, offer)).map((m) => (
                    <li key={moduleLabel(m)} className={styles.chip}>
                      <ModuleIcon feature={m.feature} className={styles.chipIcon} />
                      {moduleLabel(m)}
                    </li>
                  ))}
                </ul>
                <p className={styles.stageHandoff}>
                  <ArrowGlyph className={styles.stageHandoffIcon} />
                  <span>
                    <span className="sr-only">{i === STAGES.length - 1 ? `Then back to ${STAGES[0].name}: ` : `Leads to ${STAGES[i + 1].name}: `}</span>
                    {s.handoff}
                  </span>
                </p>
              </li>
            ))}
          </ol>
        </div>

        <div className={styles.systemFoot} data-reveal="">
          <p className={styles.systemNote}>{PHILOSOPHY.note}</p>
          <ArrowLink href={PHILOSOPHY.guide.href}>{PHILOSOPHY.guide.label}</ArrowLink>
        </div>
      </Container>
    </HomeSection>
  );
}
