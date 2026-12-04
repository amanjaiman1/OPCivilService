"use client";

import { useMemo, type CSSProperties, type Ref } from "react";
import { ADD_LABEL, CLOSE_RING, ENTRY_LABELS, INVITE, RING, UPDATE_LABEL, ringArcs, ringMask, type TodayState } from "@/lib/dock-today";
import { badgeText } from "@/lib/radial-wheel";
import { cn } from "@/lib/utils";
import styles from "./dock-today.module.css";

/* ════════════════════════════════════════════════════════════════
   THE DOCK'S CENTRAL CONTROL — THE CROWN (Diamond Crystal)
   What sits inside the dock's main button (bottom-nav.tsx keeps the
   button itself and what it opens). Two parts of one object:

   The orb      a medallion of dark glass rising out of the capsule,
                lit from the upper left: a polished rim, a soft
                highlight, light gathering in its lower curve. On it,
                the pen inside a ring of four arcs cut by an X.
   The plate    a thin rectangle of cut glass under the orb, covering its
                lower edge, that says what pressing it does.

   Since Project ONE pressing the Crown opens Your day (Daily Capture)
   directly, and its words say what that finds: "Add entry", "Update
   today" once today's journal has an entry, "Continue entry" while a
   draft waits. The command wheel has its own button beside the dock.

   Waiting   The ring is faint and a dot of light is parked on it. On
             arriving at a page a comet of light sweeps the ring twice,
             the pen writes its line and a ripple goes out: four
             seconds, then it rests (lib/dock-today.ts has why).
   Done      The ring is lit and a check sits on the orb's edge. When
             today's entry has just been saved, the ring closes arc by
             arc, the check settles, a reflection crosses the plate once
             and its words change ("Add entry" becomes "Update today").
   Unknown   (the account still loading) the ring faint, nothing parked
             on it and nothing moving.

   `open` is for Discover's copy of the dock as The Next Chapter shipped
   it, when the Crown still opened the wheel: the orb shows a ×.

   The whole Crown is the one button: the orb and the plate are drawn,
   not controls. Motion is CSS on transform, opacity and stroke offsets
   only; with reduced motion each state is drawn still.
   ════════════════════════════════════════════════════════════════ */

const PEN = "M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z";
const H = RING.box / 2;

export function DockTodayFace({
  state,
  open = false,
  inviting,
  inviteKey,
  celebrating,
  badge = 0,
  orbRef,
  words = ADD_LABEL,
  wordSet = ENTRY_LABELS,
  celebrate = { from: ADD_LABEL, to: UPDATE_LABEL },
}: {
  state: TodayState;
  /** Discover's copy of The Next Chapter's dock: the wheel is open over it. */
  open?: boolean;
  /** The invitation is playing (it stops by itself). */
  inviting: boolean;
  /** Changes to play the invitation again from the start. */
  inviteKey: number;
  /** Today's entry has just been saved: the ring closes. */
  celebrating: boolean;
  /** A count to show on the orb (The Next Chapter's dock showed Help's unread answers there). */
  badge?: number;
  /** The orb, for whoever needs to measure it. */
  orbRef?: Ref<HTMLSpanElement>;
  /** The words on the plate now. */
  words?: string;
  /** Every word the plate can show: they share one place on it, so it never changes size. */
  wordSet?: readonly string[];
  /** The words the ring's closing turns from and into. */
  celebrate?: { from: string; to: string };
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
  const all = wordSet.includes(words) ? wordSet : [...wordSet, words];
  // The words change with the ring only when they really do: a draft still waiting keeps "Continue entry".
  const swap = celebrate.from !== celebrate.to;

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

      {/* The nameplate. Its words share one place, so it never changes size as they swap. */}
      <span aria-hidden className={styles.plate} data-dock-part="plate" data-words={words}>
        <span className={styles.sheen} data-dock-part="sheen" />
        <span className={styles.labels}>
          {all.map((w) => (
            <span
              key={w}
              className={cn(styles.label, swap && w === celebrate.from && styles.wordsFrom, swap && w === celebrate.to && styles.wordsTo)}
              data-dock-part="label"
              data-shown={w === words ? "true" : undefined}
            >
              {w}
            </span>
          ))}
        </span>
      </span>
    </span>
  );
}
