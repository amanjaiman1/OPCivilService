"use client";

import { AudioLines, Gem, House, ListChecks, NotebookPen, Sparkles, Timer } from "lucide-react";
import type { CSSProperties, ReactNode } from "react";
import dockStyles from "@/components/layout/bottom-nav.module.css";
import { HomeFace, NoteFace } from "@/components/layout/dock-glyphs";
import { DockTodayFace } from "@/components/layout/dock-today";
import { LiquidRipple, ThreeBody } from "@/components/ui/loaders";
import type { ExhibitArt } from "@/lib/discover/schema";
import { LEGACY_LABELS, LOGGED_LABEL, TODAY_LABEL, todayLabel, type TodayState } from "@/lib/dock-today";
import { cn } from "@/lib/utils";
import styles from "./discover.module.css";

/* ════════════════════════════════════════════════════════════════
   PROJECT DISCOVER — art, drawn
   Each exhibit's picture is the feature's own visual language, drawn
   with theme tokens and, where one exists, the real component: the
   dock's own faces, FLUID's own loaders, Crimson Liquid Glass's own
   tokens on one element. No image, no video, nothing downloaded.
   All of it is decoration (the caption says what it shows), and none
   of it moves by itself: the loaders are drawn still here.
   ════════════════════════════════════════════════════════════════ */

const WAVE = [10, 22, 34, 18, 40, 26, 14, 30, 20, 12];

function EchoOrb() {
  return (
    <div className={cn(styles.art, styles.artEcho)}>
      <div className={styles.orb}>
        <div className={styles.wave}>
          {WAVE.map((h, i) => (
            <span key={i} style={{ height: h }} />
          ))}
        </div>
      </div>
      <ul className={styles.proposals}>
        <li className={styles.proposal}>
          <b>Polity</b> <i>+2 h studied</i>
        </li>
        <li className={styles.proposal}>
          <b>Parliament</b> <i>revised</i>
        </li>
        <li className={styles.proposal}>
          <b>Water</b> <i>+1 L</i>
        </li>
      </ul>
    </div>
  );
}

/** A Focus ring part of the way round. `progress` 0–1; the time is said as the real Focus says it. */
export function FocusRingArt({ progress = 0.62, time = "25:00", label = "Focus", className }: { progress?: number; time?: string; label?: string; className?: string }) {
  const r = 44;
  const c = 2 * Math.PI * r;
  return (
    <svg viewBox="0 0 100 100" className={cn(styles.ring, className)} aria-hidden focusable="false">
      <circle cx="50" cy="50" r={r} strokeWidth="5" className={styles.ringTrack} />
      <circle cx="50" cy="50" r={r} strokeWidth="5" className={styles.ringArc} strokeDasharray={c} strokeDashoffset={c * (1 - Math.min(1, Math.max(0, progress)))} transform="rotate(-90 50 50)" />
      <text x="50" y="52" textAnchor="middle" className={styles.ringTime} style={{ fontSize: 17 }}>
        {time}
      </text>
      <text x="50" y="66" textAnchor="middle" className={styles.ringLabel} style={{ fontSize: 5.5 }}>
        {label}
      </text>
    </svg>
  );
}

function IntentStructure() {
  return (
    <div className={cn(styles.art, styles.artIntent)}>
      <p className={styles.sentence}>Study 40 hours this week</p>
      <span className={styles.arrow} aria-hidden>
        ↓
      </span>
      <div className={styles.structure}>
        <span className={styles.chip}>Goal</span>
        <span className={styles.chip}>40 hours</span>
        <span className={styles.chip}>This week</span>
        <span className={styles.chip}>
          <ListChecks className="h-3.5 w-3.5" aria-hidden /> Daily Journal keeps it
        </span>
      </div>
    </div>
  );
}

function SolacePaper() {
  return (
    <div className={cn(styles.art, styles.artSolace)}>
      <div className={styles.paper}>
        <p className={styles.paperDate}>Sunday · 6 December</p>
        <p className={styles.paperTitle}>A slow Sunday, on purpose</p>
        <p className={styles.paperText}>Took the morning off revision and walked to the lake. Came back and finished the Polity notes without forcing it.</p>
      </div>
    </div>
  );
}

function FlowStages() {
  return (
    <div className={cn(styles.art, styles.artFlow)}>
      <div className={styles.stages}>
        <span className={styles.stage}>
          Tell <small>your words</small>
        </span>
        <span className={cn(styles.stage, styles.stageOn)}>
          Review <small>one decision</small>
        </span>
        <span className={styles.stage}>
          Done <small>as saved</small>
        </span>
      </div>
    </div>
  );
}

function FluidLoaders() {
  return (
    <div className={cn(styles.art, styles.artFluid, styles.motionStill)}>
      <div className={styles.loaderCell}>
        <div style={{ "--fluid-ripple-size": "104px" } as CSSProperties}>
          <LiquidRipple />
        </div>
        <span>Liquid Ripple</span>
      </div>
      <div className={styles.loaderCell}>
        <div className={styles.threeBodyBox}>
          <ThreeBody size="large" />
        </div>
        <span>Three-Body</span>
      </div>
    </div>
  );
}

function CrimsonGlass() {
  // Crimson Liquid Glass's own tokens, on this element only: the theme the person chose is untouched.
  return (
    <div className={cn(styles.art, styles.artCrimson)} data-surface="crimson" data-theme-mode="crimson-liquid-glass">
      <div className={styles.crimsonCard}>
        <p className={styles.crimsonEyebrow}>Today</p>
        <p className={styles.crimsonTitle}>6 h 20 min of focused study</p>
        <div className={styles.bar}>
          <div className={styles.barFill} style={{ width: "72%" }} />
        </div>
        <span className={styles.crimsonPill}>Log today</span>
      </div>
    </div>
  );
}

/**
 * The dock as it is: the real faces (dock-glyphs.tsx, dock-today.tsx) in the
 * real dock's capsule (bottom-nav.module.css). With `controls`, each slot is
 * a button the caller wires to its own sample; without, it's a picture.
 */
export function DockReplica({
  at = "elsewhere",
  today = "waiting",
  wheelOpen = false,
  celebrating = false,
  arrival = 0,
  controls,
}: {
  at?: "home" | "diary" | "elsewhere";
  today?: TodayState;
  wheelOpen?: boolean;
  celebrating?: boolean;
  arrival?: number;
  controls?: { home: () => void; crown: () => void; note: () => void; crownLabel: string; crownExpanded: boolean; wheelId?: string };
}) {
  // The words The Next Chapter's Crown said, which this copy demonstrates (Project ONE changed the real one's).
  const crown = (
    <DockTodayFace
      state={today}
      open={wheelOpen}
      inviting={false}
      inviteKey={0}
      celebrating={celebrating}
      badge={0}
      words={todayLabel(wheelOpen, today)}
      wordSet={LEGACY_LABELS}
      celebrate={{ from: TODAY_LABEL, to: LOGGED_LABEL }}
    />
  );
  const home = (
    <span className={dockStyles.icon}>
      <HomeFace current={at === "home"} arrival={at === "home" ? arrival : 0} />
    </span>
  );
  const note = (
    <span className={dockStyles.icon}>
      <NoteFace current={at === "diary"} arrival={at === "diary" ? arrival : 0} />
    </span>
  );
  return (
    <div className={styles.dockFrame} data-dock-replica="">
      <div className={cn(dockStyles.dock, dockStyles.withCrown)}>
        {controls ? (
          <>
            <button type="button" className={cn(dockStyles.action, dockStyles.home)} aria-label="Home, in the sample" aria-current={at === "home" ? "page" : undefined} onClick={controls.home} data-testid="discover-dock-home">
              {home}
            </button>
            <button
              type="button"
              className={cn(dockStyles.action, dockStyles.plus, dockStyles.crown)}
              aria-label={controls.crownLabel}
              aria-expanded={controls.crownExpanded}
              aria-controls={controls.wheelId}
              onClick={controls.crown}
              data-testid="discover-dock-crown"
              data-today={today}
            >
              {crown}
            </button>
            <button type="button" className={cn(dockStyles.action, dockStyles.note)} aria-label="Personal note, in the sample" aria-current={at === "diary" ? "page" : undefined} onClick={controls.note} data-testid="discover-dock-note">
              {note}
            </button>
          </>
        ) : (
          <>
            <span className={cn(dockStyles.action, dockStyles.home)} aria-current={at === "home" ? "page" : undefined}>
              {home}
            </span>
            <span className={cn(dockStyles.action, dockStyles.plus, dockStyles.crown)}>{crown}</span>
            <span className={cn(dockStyles.action, dockStyles.note)}>{note}</span>
          </>
        )}
      </div>
    </div>
  );
}

function DockArt() {
  return (
    <div className={cn(styles.art, styles.artDock)}>
      <DockReplica at="home" />
    </div>
  );
}

function Guidance() {
  return (
    <div className={cn(styles.art, styles.artGuidance)}>
      <span className={styles.htf}>
        <Sparkles className="h-4 w-4 text-accent" aria-hidden /> How to fill
      </span>
      <p className={styles.link}>
        <span>Daily Journal</span> <span aria-hidden>→</span> <b>Subject Progress</b>
      </p>
      <p className={styles.link}>
        <span>Daily Journal</span> <span aria-hidden>→</span> <b>Revision</b>
      </p>
      <p className={styles.link}>
        <span>Daily Journal</span> <span aria-hidden>→</span> <b>My Habits</b>
      </p>
    </div>
  );
}

function Trust() {
  return (
    <div className={cn(styles.art, styles.artTrust)}>
      <svg viewBox="0 0 96 112" className={styles.shield} aria-hidden focusable="false">
        <path d="M48 4 88 18v34c0 26-17 46-40 56C25 98 8 78 8 52V18Z" fill="currentColor" opacity="0.14" />
        <path d="M48 4 88 18v34c0 26-17 46-40 56C25 98 8 78 8 52V18Z" fill="none" stroke="currentColor" strokeWidth="3" />
        <path d="m31 56 12 12 22-24" fill="none" stroke="currentColor" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </div>
  );
}

const ART: Record<ExhibitArt, () => ReactNode> = {
  "echo-orb": EchoOrb,
  "focus-ring": () => (
    <div className={cn(styles.art, styles.artFocus)}>
      <FocusRingArt />
    </div>
  ),
  "intent-structure": IntentStructure,
  "solace-paper": SolacePaper,
  "flow-stages": FlowStages,
  "fluid-loaders": FluidLoaders,
  "crimson-glass": CrimsonGlass,
  dock: DockArt,
  guidance: Guidance,
  trust: Trust,
};

export function ExhibitArtView({ art }: { art: ExhibitArt }) {
  const Art = ART[art];
  return (
    <div className={styles.exhibitArt} aria-hidden data-art={art}>
      <Art />
    </div>
  );
}

/** The welcome's possibilities: the release's major symbols, assembling into one composition. */
export function Constellation() {
  const symbols = [AudioLines, Timer, Sparkles, NotebookPen, House, Gem];
  return (
    <div className={styles.constellation} aria-hidden>
      {symbols.map((Icon, i) => (
        <span key={i} className={styles.symbol}>
          <Icon strokeWidth={1.8} />
        </span>
      ))}
    </div>
  );
}
