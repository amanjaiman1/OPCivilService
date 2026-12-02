import { Check, Lock, ShieldCheck } from "lucide-react";
import { CREATOR_PAGE, type EngineeringCard } from "@/content/creator";
import { cn } from "@/lib/utils";
import styles from "./creator.module.css";

type Vars = React.CSSProperties & Record<`--${string}`, string | number>;

const AREA: Record<EngineeringCard["id"], string> = {
  stack: styles["area-stack"],
  ecosystem: styles["area-ecosystem"],
  sync: styles["area-sync"],
  privacy: styles["area-privacy"],
  design: styles["area-design"],
  reliability: styles["area-reliability"],
};

/**
 * The engineering behind DoOrDie, as a bento of six cards. Each card's
 * words are the content; the small drawing above them is decoration
 * (hidden from screen readers) and moves once, when the card arrives.
 */
export function EngineeringBento() {
  return (
    <ul className={styles.bento}>
      {CREATOR_PAGE.engineering.cards.map((card, i) => (
        <li key={card.id} className={AREA[card.id]} data-reveal="" style={{ "--d": `${(i % 3) * 90}ms` } as Vars}>
          <article className={styles.card} aria-labelledby={`eng-${card.id}`}>
            <div className={styles.cardVisual} aria-hidden>
              <Visual id={card.id} />
            </div>
            <p className={styles.cardKicker}>{card.kicker}</p>
            <h3 id={`eng-${card.id}`} className={styles.cardTitle}>
              {card.title}
            </h3>
            <p className={styles.cardBody}>{card.body}</p>
            {card.scope && <p className={styles.cardScope}>{card.scope}</p>}
          </article>
        </li>
      ))}
    </ul>
  );
}

function Visual({ id }: { id: EngineeringCard["id"] }) {
  switch (id) {
    case "stack":
      return <Layers />;
    case "ecosystem":
      return <Hub />;
    case "sync":
      return <Devices />;
    case "privacy":
      return <Vault />;
    case "design":
      return <Themes />;
    case "reliability":
      return <Copies />;
  }
}

/** Interface over logic over data: the three layers of one application. */
function Layers() {
  const layers = [
    { name: "Interface", tech: "React · Next.js" },
    { name: "Application logic", tech: "TypeScript · Zustand" },
    { name: "Data and accounts", tech: "Supabase · PostgreSQL" },
  ];
  return (
    <div className={styles.layers}>
      {layers.map((l, i) => (
        <div key={l.name} className={styles.layer} style={{ "--l": i } as Vars}>
          <span>{l.name}</span>
          <small>{l.tech}</small>
        </div>
      ))}
    </div>
  );
}

/* The modules that read a Daily Journal entry (docs/connected-ecosystem.md). */
const SPOKES = [
  { name: "Revision", x: 50, y: 11 },
  { name: "Habits", x: 81, y: 30 },
  { name: "Goals", x: 81, y: 70 },
  { name: "Performance Review", x: 50, y: 89 },
  { name: "Study Coach", x: 19, y: 70 },
  { name: "Home", x: 19, y: 30 },
];

function Hub() {
  return (
    <div className={styles.hub}>
      <svg className={styles.hubLines} viewBox="0 0 100 86" preserveAspectRatio="none" focusable="false">
        {SPOKES.map((s) => (
          <line key={s.name} className={styles.hubLine} x1="50" y1="43" x2={s.x} y2={(s.y * 86) / 100} />
        ))}
      </svg>
      {SPOKES.map((s, k) => (
        <span key={s.name} className={styles.hubNode} style={{ "--x": `${s.x}%`, "--y": `${s.y}%`, "--k": k } as Vars}>
          {s.name}
        </span>
      ))}
      <span className={cn(styles.hubNode, styles.hubCentre)} style={{ "--x": "50%", "--y": "50%" } as Vars}>
        Daily Journal
      </span>
    </div>
  );
}

function Devices() {
  return (
    <div>
      <div className={styles.devices}>
        <div className={styles.laptop}>
          <div className={styles.laptopScreen}>
            <span className={styles.screenLine} />
            <span className={styles.screenLine} />
            <span className={styles.screenLine} style={{ width: "80%" }} />
            <span className={styles.screenLine} style={{ width: "55%" }} />
          </div>
          <div className={styles.laptopBase} />
        </div>
        <div className={styles.syncTrack}>
          <span className={styles.syncLine} />
          <span className={styles.syncRunner}>
            <span className={styles.syncDot} />
          </span>
        </div>
        <div className={styles.phone}>
          <div className={styles.phoneScreen}>
            <span className={styles.screenLine} />
            <span className={styles.screenLine} />
            <span className={styles.screenLine} style={{ width: "70%" }} />
          </div>
        </div>
      </div>
      <span className={styles.syncChip}>
        <Check className="h-3 w-3 text-positive" strokeWidth={3} />
        Up to date on both
      </span>
    </div>
  );
}

function Vault() {
  return (
    <div className={styles.vault}>
      {[0, 1, 2].map((k) => (
        <div key={k} className={styles.vaultCell}>
          <span className={styles.vaultLock} style={{ "--k": k } as Vars}>
            <Lock className="h-3.5 w-3.5" />
          </span>
          <span className={styles.vaultLine} />
          <span className={styles.vaultLine} style={{ width: "70%" }} />
        </div>
      ))}
    </div>
  );
}

/* The four themes' own canvas and accent (globals.css, crimson-liquid-glass.css). */
const THEMES = [
  { name: "Crimson", bg: "#FFF7F8", fg: "#D62740" },
  { name: "Light", bg: "#D6EEFB", fg: "#0E6BC4" },
  { name: "Dark", bg: "#000000", fg: "#F5F5F5" },
  { name: "Lavender", bg: "#F7F6FC", fg: "#6C5CE7" },
];

function Themes() {
  return (
    <div className={styles.themes}>
      {THEMES.map((t, k) => (
        <span key={t.name} className={styles.swatch} style={{ "--k": k } as Vars}>
          <span className={styles.swatchDisc} style={{ "--bg": t.bg, "--fg": t.fg } as Vars} />
          {t.name}
        </span>
      ))}
      <span className={styles.contrast}>
        <span className={styles.contrastAa}>Aa</span>
        WCAG AA
      </span>
    </div>
  );
}

function Copies() {
  return (
    <div>
      <div className={styles.copies}>
        {[0, 1, 2, 3].map((k) => (
          <span key={k} className="contents">
            <span className={styles.copy} style={{ "--k": k } as Vars}>
              <Check className="h-4 w-4" strokeWidth={2.5} />
            </span>
            <span className={styles.copyJoin} />
          </span>
        ))}
        <span className={cn(styles.copy, styles.copySealed)} style={{ "--k": 4 } as Vars}>
          <ShieldCheck className="h-4 w-4" />
        </span>
      </div>
      <div className={styles.copyLabel}>
        <span>Versioned saves</span>
        <span>Encrypted backup</span>
      </div>
    </div>
  );
}
