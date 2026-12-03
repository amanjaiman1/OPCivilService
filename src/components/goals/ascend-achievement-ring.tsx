"use client";

import { useEffect, useId, useState } from "react";
import { useReducedMotion } from "framer-motion";
import { cn } from "@/lib/utils";
import styles from "./ascend.module.css";

/* ════════════════════════════════════════════════════════════════
   PROJECT ASCEND — the Achievement Ring
   A goal's real progress as one precise arc. The value is the Goals
   Engine's own (computeGoalProgress), given here uncapped: past the
   target the ring stays full and a second, finer lap shows how far
   beyond (48 of 40 hours draws a full ring and a fifth of a second
   lap, and says 120%). Nothing is rounded up to look done.

     • No target: no ring is drawn at all (the caller shows the figure).
     • Zero: an empty track with a bead waiting at the top.
     • Complete: the arc closes and a fine check draws itself, once,
       only when `celebrate` is set by a real completion.
     • Paused and ended goals are drawn quietly, never in alarm red.

   It never fills from zero on every render. The first time a goal's
   ring is drawn in a visit it appears at its value; after that, when
   the value has really changed (a new reading, a ticked step), it
   eases from the last value shown to the new one. Reduced motion
   shows the value at once. The ring is an image to assistive
   technology, named with the whole reading: "28.5 of 40 hours, 71%".
   ════════════════════════════════════════════════════════════════ */

/** The last value each goal's progress showed in this visit, so a remount eases from it rather than from zero. */
const lastShown = new Map<string, number>();

/**
 * The value to draw for a goal's progress, and whether it is easing there:
 * at once the first time, then from the last value shown whenever the real
 * value changes (a ring and a bar of the same goal share the memory).
 */
export function useEasedValue(memoryKey: string, value: number): { shown: number; moving: boolean; settle: () => void } {
  const reduce = useReducedMotion();
  const target = Math.max(0, Number.isFinite(value) ? value : 0);
  const [shown, setShown] = useState(() => (reduce ? target : lastShown.get(memoryKey) ?? target));
  const [moving, setMoving] = useState(false);
  useEffect(() => {
    if (reduce || shown === target) {
      lastShown.set(memoryKey, target);
      if (shown !== target) setShown(target);
      return;
    }
    const id = requestAnimationFrame(() => {
      setMoving(true);
      setShown(target);
      lastShown.set(memoryKey, target);
    });
    return () => cancelAnimationFrame(id);
    // `shown` is what's on screen; only a new value starts a move.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target, memoryKey, reduce]);
  return { shown, moving, settle: () => setMoving(false) };
}

export type RingState = "active" | "complete" | "paused" | "ended";

export function AchievementRing({
  memoryKey,
  value,
  state = "active",
  size = 128,
  stroke,
  label,
  celebrate = false,
  className,
  children,
}: {
  /** The goal's id: where the ring remembers its last value. */
  memoryKey: string;
  /** Percent of the target, uncapped (120 for 48 of 40). */
  value: number;
  state?: RingState;
  size?: number;
  stroke?: number;
  /** The reading in words, for assistive technology. */
  label: string;
  /** A real completion just happened: draw the check. */
  celebrate?: boolean;
  className?: string;
  children?: React.ReactNode;
}) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const { shown, moving, settle } = useEasedValue(memoryKey, value);

  const sw = stroke ?? Math.max(6, Math.round(size * 0.075));
  const r = (size - sw) / 2 - sw * 0.6;
  const c = 2 * Math.PI * r;
  const main = Math.min(100, shown);
  const extra = Math.min(100, Math.max(0, shown - 100));
  const lap = r + sw * 0.95;
  const lapC = 2 * Math.PI * lap;
  const center = size / 2;
  const angle = (main / 100) * 360;
  const done = state === "complete";

  return (
    <span
      role="img"
      aria-label={label}
      className={cn(styles.ring, className)}
      data-state={state}
      data-moving={moving ? "true" : undefined}
      data-celebrate={celebrate ? "true" : undefined}
      style={{ width: size, height: size }}
      onTransitionEnd={settle}
    >
      <span aria-hidden className={styles.ringDisc} style={{ inset: Math.round(sw * 1.9) }} />
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className={styles.ringSvg} aria-hidden focusable="false">
        <defs>
          <linearGradient id={`rg${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" className={styles.ringFrom} />
            <stop offset="100%" className={styles.ringTo} />
          </linearGradient>
        </defs>
        <circle cx={center} cy={center} r={r} className={styles.ringTrack} strokeWidth={sw} />
        {/* Quarter marks: where a quarter, half and three quarters of the target fall. */}
        {[0, 90, 180, 270].map((deg) => (
          <line
            key={deg}
            x1={center}
            y1={center - r - sw * 0.5 - 2}
            x2={center}
            y2={center - r - sw * 0.5 - (deg === 0 ? 7 : 4.5)}
            className={styles.ringMark}
            transform={`rotate(${deg} ${center} ${center})`}
          />
        ))}
        {/* Always drawn, so a first step from zero eases in; hidden while it has no length. */}
        <circle
          cx={center}
          cy={center}
          r={r}
          className={styles.ringArc}
          data-empty={main > 0 ? undefined : "true"}
          stroke={`url(#rg${uid})`}
          strokeWidth={sw}
          strokeDasharray={c}
          strokeDashoffset={c * (1 - main / 100)}
          transform={`rotate(-90 ${center} ${center})`}
        />
        {extra > 0 && (
          <circle
            cx={center}
            cy={center}
            r={lap}
            className={styles.ringLap}
            strokeWidth={Math.max(2, sw * 0.32)}
            strokeDasharray={lapC}
            strokeDashoffset={lapC * (1 - extra / 100)}
            transform={`rotate(-90 ${center} ${center})`}
          />
        )}
        {/* The bead: waiting at the top at zero, riding the arc's end until it closes. */}
        {main < 100 && (
          <g className={styles.ringBeadTurn} style={{ transform: `rotate(${angle}deg)`, transformOrigin: `${center}px ${center}px` }}>
            <circle cx={center} cy={center - r} r={Math.max(2, sw * 0.34)} className={main > 0 ? styles.ringBead : styles.ringBeadIdle} />
          </g>
        )}
        {done && (
          <path
            d={`M${center - size * 0.12} ${center + size * 0.005} l${size * 0.085} ${size * 0.085} l${size * 0.16} -${size * 0.17}`}
            pathLength={1}
            className={styles.ringCheck}
            strokeWidth={Math.max(2.4, size * 0.035)}
          />
        )}
      </svg>
      {children != null && !done && <span className={styles.ringCenter}>{children}</span>}
    </span>
  );
}
