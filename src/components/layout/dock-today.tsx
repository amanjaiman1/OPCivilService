"use client";

import { useMemo, type CSSProperties } from "react";
import { CLOSE_LABEL, CLOSE_RING, INVITE, RING, TODAY_LABEL, ringArcs, ringMask, type TodayState } from "@/lib/dock-today";
import { badgeText } from "@/lib/radial-wheel";
import styles from "./dock-today.module.css";

/* ════════════════════════════════════════════════════════════════
   THE DOCK'S "LOG TODAY" BUTTON — its face
   What sits inside the dock's main button (bottom-nav.tsx keeps the
   button itself, its keys and its wheel). A small copy of the command
   wheel the button opens: a raised centre with a pen, in a ring of four
   arcs cut by the same X as the wheel's sectors. Beside it, the words.

   Waiting   the ring is faint and a dot of light is parked on it. On
             arriving at a page a comet of light sweeps the ring twice,
             the pen writes its line and a ripple goes out: four seconds,
             then it rests (lib/dock-today.ts has why and how long).
   Done      the ring is lit and a check sits on it. When today's entry
             has just been saved, the ring closes arc by arc first.
   Open      the centre shows a × and the words say Close.

   Motion is CSS on transform, opacity and stroke offsets only; with
   reduced motion each state is drawn still.
   ════════════════════════════════════════════════════════════════ */

const PEN = "M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z";
const H = RING.box / 2;

export function DockTodayFace({
  state,
  open,
  inviting,
  inviteKey,
  celebrating,
  badge,
}: {
  state: TodayState;
  open: boolean;
  /** The invitation is playing (it stops by itself, or when the wheel opens). */
  inviting: boolean;
  /** Changes to play the invitation again from the start. */
  inviteKey: number;
  /** Today's entry has just been saved: the ring closes. */
  celebrating: boolean;
  /** What the wheel's actions have waiting, while it's closed. */
  badge: number;
}) {
  const arcs = useMemo(() => ringArcs(), []);
  const mask = useMemo(() => ringMask(), []);
  const timing = {
    "--invite-delay": `${INVITE.delay}s`,
    "--invite-duration": `${INVITE.duration}s`,
    "--close-delay": `${CLOSE_RING.delay}s`,
    "--close-stagger": `${CLOSE_RING.stagger}s`,
    "--close-draw": `${CLOSE_RING.draw}s`,
    "--check-delay": `${CLOSE_RING.check.delay}s`,
    "--check-duration": `${CLOSE_RING.check.duration}s`,
  } as CSSProperties;

  return (
    <span className={styles.face}>
      <span
        className={styles.mini}
        data-today={state}
        data-open={open ? "true" : undefined}
        data-invite={inviting && state === "waiting" && !open ? "playing" : undefined}
        data-closing={celebrating && state === "done" ? "true" : undefined}
        style={timing}
      >
        <svg aria-hidden focusable="false" className={styles.ring} viewBox={`${-H} ${-H} ${RING.box} ${RING.box}`}>
          {arcs.map((d) => (
            <path key={`base-${d}`} d={d} className={styles.arcBase} />
          ))}
          {arcs.map((d, i) => (
            <path key={`lit-${d}`} d={d} pathLength={1} className={styles.arcLit} style={{ "--arc": i } as CSSProperties} />
          ))}
        </svg>

        {/* The invitation, keyed so arriving at another page plays it from the start. */}
        <span key={inviteKey} aria-hidden className={styles.invite}>
          <span className={styles.comet} style={{ maskImage: mask, WebkitMaskImage: mask }}>
            <span className={styles.cometSpin} />
          </span>
          <span className={styles.headSpin}>
            <span className={styles.head} data-dock-part="dot" />
          </span>
          <span className={styles.ripple} />
        </span>
        <span aria-hidden className={styles.doneRipple} />

        <span aria-hidden className={styles.hub}>
          <svg viewBox="0 0 24 24" focusable="false" className={styles.pen} fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
            <path className={styles.penLine} pathLength={1} d="M13 21h8" />
            <path className={styles.penBody} d={PEN} />
          </svg>
          <svg viewBox="0 0 24 24" focusable="false" className={styles.cross} data-dock-part="cross" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round">
            <path d="M6.5 6.5l11 11M17.5 6.5l-11 11" />
          </svg>
        </span>

        <span aria-hidden className={styles.check} data-dock-part="check">
          <svg viewBox="0 0 24 24" focusable="false" fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round">
            <path d="M5.5 12.5l4.2 4.2 8.8-9.4" />
          </svg>
        </span>

        {badge > 0 && (
          <span aria-hidden className={styles.badge}>
            {badgeText(badge)}
          </span>
        )}
      </span>

      {/* Both labels share one place, so the button keeps its width as they swap. */}
      <span aria-hidden className={styles.labels}>
        <span className={styles.label} data-dock-part="label" data-shown={!open ? "true" : undefined}>
          {TODAY_LABEL}
        </span>
        <span className={styles.label} data-dock-part="close-label" data-shown={open ? "true" : undefined}>
          {CLOSE_LABEL}
        </span>
      </span>
    </span>
  );
}
