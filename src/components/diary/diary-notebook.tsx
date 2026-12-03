"use client";

import { useId } from "react";
import { cn } from "@/lib/utils";
import styles from "./diary.module.css";

/* ════════════════════════════════════════════════════════════════
   PROJECT SOLACE — the notebook
   An open notebook drawn in SVG from the theme's own colours (the
   cover in the accent, pages in the card's white or charcoal, rules
   in the line colour), with a ribbon and a pen. Nothing is downloaded.

   `reveal` opens it once, as the diary opens: the pages settle open
   from the spine, a few lines write themselves on the left page, the
   pen slides into place. About a second, then still. With reduced
   motion it is drawn open and still. `blank` leaves the pages empty,
   for the diary with nothing in it yet.
   ════════════════════════════════════════════════════════════════ */

const RULES = [74, 92, 110, 128, 146, 164, 182];

export function DiaryNotebook({ reveal = false, blank = false, className }: { reveal?: boolean; blank?: boolean; className?: string }) {
  const id = useId().replace(/:/g, "");
  return (
    <div className={cn(styles.notebook, className)} data-reveal={reveal ? "true" : undefined} aria-hidden>
      <svg viewBox="0 0 360 250" className={styles.notebookSvg} focusable="false">
        <defs>
          <linearGradient id={`${id}-cover`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" className={styles.nbCoverLight} />
            <stop offset="1" className={styles.nbCoverDeep} />
          </linearGradient>
          <linearGradient id={`${id}-left`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" className={styles.nbPage} />
            <stop offset="0.82" className={styles.nbPage} />
            <stop offset="1" className={styles.nbPageShade} />
          </linearGradient>
          <linearGradient id={`${id}-right`} x1="1" y1="0" x2="0" y2="0">
            <stop offset="0" className={styles.nbPage} />
            <stop offset="0.82" className={styles.nbPage} />
            <stop offset="1" className={styles.nbPageShade} />
          </linearGradient>
          <radialGradient id={`${id}-ground`} cx="0.5" cy="0.5" r="0.5">
            <stop offset="0" className={styles.nbGround} />
            <stop offset="1" className={styles.nbGroundFade} />
          </radialGradient>
        </defs>

        <ellipse cx="180" cy="228" rx="158" ry="16" fill={`url(#${id}-ground)`} />
        <g className={styles.nbBook}>
          {/* The cover, under both pages. */}
          <rect x="20" y="36" width="320" height="186" rx="16" fill={`url(#${id}-cover)`} className={styles.nbCover} />
          <g className={styles.nbLeft}>
            <path d="M180 44C142 30 84 26 38 33V208C84 201 142 204 180 216Z" fill={`url(#${id}-left)`} className={styles.nbSheet} />
            {RULES.map((y) => (
              <path key={`l${y}`} d={`M58 ${y + 1}C96 ${y - 3} 134 ${y - 1} 164 ${y + 5}`} className={styles.nbRule} />
            ))}
            {!blank && (
              <g className={styles.nbWriting}>
                <path pathLength={1} style={{ "--w": 0 } as React.CSSProperties} d="M60 70c8-5 14 3 21-2s12 4 19 0 11-5 18 0 13 2 20-1" />
                <path pathLength={1} style={{ "--w": 1 } as React.CSSProperties} d="M60 88c7-4 13 4 20-1s14 3 22-1 10 4 17 1" />
                <path pathLength={1} style={{ "--w": 2 } as React.CSSProperties} d="M60 106c9-5 15 4 22-1s12 3 18 0" />
              </g>
            )}
          </g>
          <g className={styles.nbRight}>
            <path d="M180 44C218 30 276 26 322 33V208C276 201 218 204 180 216Z" fill={`url(#${id}-right)`} className={styles.nbSheet} />
            {RULES.map((y) => (
              <path key={`r${y}`} d={`M196 ${y + 5}C226 ${y - 1} 264 ${y - 3} 302 ${y + 1}`} className={styles.nbRule} />
            ))}
          </g>
          {/* The fold, and the ribbon from it. */}
          <path d="M180 44V216" className={styles.nbSpine} />
          <path d="M188 40V238L194 230L200 238V40Z" className={styles.nbRibbon} />
          {/* The pen, resting on the right page. */}
          <g className={styles.nbPen}>
            <g transform="rotate(-26 262 150)">
              <rect x="212" y="145" width="104" height="10" rx="5" className={styles.nbPenBody} />
              <rect x="292" y="145" width="12" height="10" className={styles.nbPenBand} />
              <path d="M212 145L196 150L212 155Z" className={styles.nbPenNib} />
            </g>
          </g>
        </g>
      </svg>
    </div>
  );
}
