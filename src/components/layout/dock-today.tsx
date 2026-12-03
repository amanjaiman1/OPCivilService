"use client";

import { useMemo, type CSSProperties, type Ref } from "react";
import { CLOSE_LABEL, CLOSE_RING, INVITE, LOGGED_LABEL, RING, TODAY_LABEL, ringArcs, ringMask, todayLabel, type TodayState } from "@/lib/dock-today";
import { badgeText } from "@/lib/radial-wheel";
import { cn } from "@/lib/utils";
import styles from "./dock-today.module.css";

/* ════════════════════════════════════════════════════════════════
   THE DOCK'S CENTRAL CONTROL — THE CROWN (Diamond Crystal)
   What sits inside the dock's main button (bottom-nav.tsx keeps the
   button itself, its keys and its wheel). Two parts of one object:

   The orb      a medallion of dark glass rising out of the capsule,
                lit from the upper left: a polished rim, a soft
                highlight, light gathering in its lower curve. On it, a
                small copy of the command wheel it opens: the pen inside
                a ring of four arcs cut by the wheel's X. It is about the
                size of the wheel's own centre, and the wheel rises out
                of it and falls back into it.
   The plate    a thin rectangle of cut glass under the orb, covering its
                lower edge, that says what pressing it does.

   Waiting   "Log today". The ring is faint and a dot of light is parked
             on it. On arriving at a page a comet of light sweeps the
             ring twice, the pen writes its line and a ripple goes out:
             four seconds, then it rests (lib/dock-today.ts has why).
   Done      "Logged". The ring is lit and a check sits on the orb's
             edge. When today's entry has just been saved, the ring
             closes arc by arc, the check settles, a reflection crosses
             the plate once and its words become "Logged".
   Open      "Close". The orb shows a × and the ring steps back.
   Unknown   (the account still loading) "Log today", the ring faint,
             nothing parked on it and nothing moving.

   The whole Crown is the one button: the orb and the plate are drawn,
   not controls. Motion is CSS on transform, opacity and stroke offsets
   only; with reduced motion each state is drawn still.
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
  orbRef,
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
  /** The orb: the wheel rises from its centre (bottom-nav.tsx measures it). */
  orbRef?: Ref<HTMLSpanElement>;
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
    "--plate-delay": `${CLOSE_RING.plate.delay}s`,
    "--plate-duration": `${CLOSE_RING.plate.duration}s`,
    "--label-delay": `${CLOSE_RING.label.delay}s`,
    "--label-duration": `${CLOSE_RING.label.duration}s`,
  } as CSSProperties;
  const words = todayLabel(open, state);

  return (
    <span
      className={styles.crown}
      data-today={state}
      data-open={open ? "true" : undefined}
      data-invite={inviting && state === "waiting" && !open ? "playing" : undefined}
      data-closing={celebrating && state === "done" ? "true" : undefined}
      style={timing}
    >
      <span ref={orbRef} aria-hidden className={styles.orb} data-dock-part="orb">
        <span className={styles.dial}>
          <svg focusable="false" className={styles.ring} viewBox={`${-H} ${-H} ${RING.box} ${RING.box}`}>
            {arcs.map((d) => (
              <path key={`base-${d}`} d={d} className={styles.arcBase} />
            ))}
            {arcs.map((d, i) => (
              <path key={`lit-${d}`} d={d} pathLength={1} className={styles.arcLit} style={{ "--arc": i } as CSSProperties} />
            ))}
          </svg>

          {/* The invitation, keyed so arriving at another page plays it from the start. */}
          <span key={inviteKey} className={styles.invite}>
            <span className={styles.comet} style={{ maskImage: mask, WebkitMaskImage: mask }}>
              <span className={styles.cometSpin} />
            </span>
            <span className={styles.headSpin}>
              <span className={styles.head} data-dock-part="dot" />
            </span>
            <span className={styles.ripple} />
          </span>
          <span className={styles.doneRipple} />
        </span>

        <span className={styles.hub}>
          <svg viewBox="0 0 24 24" focusable="false" className={styles.pen} data-dock-part="pen" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
            <path className={styles.penLine} pathLength={1} d="M13 21h8" />
            <path className={styles.penBody} d={PEN} />
          </svg>
          <svg viewBox="0 0 24 24" focusable="false" className={styles.cross} data-dock-part="cross" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round">
            <path d="M6.5 6.5l11 11M17.5 6.5l-11 11" />
          </svg>
        </span>

        <span className={styles.check} data-dock-part="check">
          <svg viewBox="0 0 24 24" focusable="false" fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round">
            <path d="M5.5 12.5l4.2 4.2 8.8-9.4" />
          </svg>
        </span>

        {badge > 0 && (
          <span className={styles.badge} data-dock-part="badge">
            {badgeText(badge)}
          </span>
        )}
      </span>

      {/* The nameplate. Its three words share one place, so it never changes size as they swap. */}
      <span aria-hidden className={styles.plate} data-dock-part="plate" data-words={words}>
        <span className={styles.sheen} data-dock-part="sheen" />
        <span className={styles.labels}>
          <span className={cn(styles.label, styles.wordsToday)} data-dock-part="label" data-shown={words === TODAY_LABEL ? "true" : undefined}>
            {TODAY_LABEL}
          </span>
          <span className={cn(styles.label, styles.wordsLogged)} data-dock-part="logged-label" data-shown={words === LOGGED_LABEL ? "true" : undefined}>
            {LOGGED_LABEL}
          </span>
          <span className={styles.label} data-dock-part="close-label" data-shown={words === CLOSE_LABEL ? "true" : undefined}>
            {CLOSE_LABEL}
          </span>
        </span>
      </span>
    </span>
  );
}
