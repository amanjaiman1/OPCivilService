"use client";

import { useId } from "react";
import { cn } from "@/lib/utils";
import styles from "./ascend.module.css";

/* ════════════════════════════════════════════════════════════════
   PROJECT ASCEND — the mark
   Four steps rising to a target, joined by one fine trajectory: small
   victories climbing to a destination. Drawn inline from the theme's
   own colours (accent, card, paper, line), so it is lilac in Lavender,
   blue in Light, silver in Dark and crimson in Crimson Liquid Glass.
   No image is downloaded.

   It reveals itself once (the steps rise, the line draws, the target
   settles), when the page first opens in a visit, and is still after
   that. `variant="first"` is the empty page's: the steps drawn but not
   yet lit, the target waiting.
   ════════════════════════════════════════════════════════════════ */

const STEPS = [
  { x: 34, h: 30 },
  { x: 92, h: 54 },
  { x: 150, h: 80 },
  { x: 208, h: 108 },
];
const GROUND = 178;

export function AscendMark({ reveal = false, variant = "hero", className }: { reveal?: boolean; variant?: "hero" | "first"; className?: string }) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const first = variant === "first";
  return (
    <div className={cn(styles.mark, className)} data-reveal={reveal ? "true" : undefined} data-variant={variant} aria-hidden>
      <svg viewBox="0 0 320 200" className={styles.markSvg} focusable="false">
        <defs>
          <linearGradient id={`st${uid}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" className={styles.markStepTop} />
            <stop offset="100%" className={styles.markStepBottom} />
          </linearGradient>
          <linearGradient id={`tr${uid}`} x1="0" y1="1" x2="1" y2="0">
            <stop offset="0%" className={styles.markTrailFrom} />
            <stop offset="100%" className={styles.markTrailTo} />
          </linearGradient>
          <radialGradient id={`gl${uid}`} cx="50%" cy="50%" r="50%">
            <stop offset="0%" className={styles.markGlowIn} />
            <stop offset="100%" className={styles.markGlowOut} />
          </radialGradient>
        </defs>

        {/* The light behind the destination. */}
        <circle cx="270" cy="44" r="56" fill={`url(#gl${uid})`} className={styles.markGlow} />

        {/* The ground, a hairline with fine ticks. */}
        <line x1="14" y1={GROUND} x2="306" y2={GROUND} className={styles.markGround} />
        {[14, 72, 130, 188, 246, 304].map((x) => (
          <line key={x} x1={x} y1={GROUND} x2={x} y2={GROUND + 4} className={styles.markTick} />
        ))}

        {/* The steps, each lit along its top edge. */}
        {STEPS.map((s, i) => (
          <g key={s.x} className={styles.markStep} style={{ ["--i" as string]: i }}>
            <rect x={s.x} y={GROUND - s.h} width="46" height={s.h} rx="7" fill={`url(#st${uid})`} className={styles.markStepBody} />
            <line x1={s.x + 8} y1={GROUND - s.h + 0.75} x2={s.x + 38} y2={GROUND - s.h + 0.75} className={first ? styles.markEdgeIdle : styles.markEdge} />
          </g>
        ))}

        {/* The trajectory, from the first step to the target. */}
        <path d="M57 144 C 112 134, 176 108, 255 52" pathLength={1} className={first ? styles.markTrailIdle : styles.markTrail} stroke={`url(#tr${uid})`} />
        {!first && <circle cx="57" cy="144" r="3.2" className={styles.markStart} />}

        {/* The target. */}
        <g className={styles.markTarget}>
          <circle cx="270" cy="44" r="26" className={styles.markRingOuter} />
          <circle cx="270" cy="44" r="16.5" className={styles.markRingMid} />
          <circle cx="270" cy="44" r="7.5" className={first ? styles.markCoreIdle : styles.markCore} />
        </g>
      </svg>
    </div>
  );
}
