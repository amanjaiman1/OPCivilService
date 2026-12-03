"use client";

import { useEffect, useState, type CSSProperties } from "react";
import styles from "./dock-glyphs.module.css";

/* ════════════════════════════════════════════════════════════════
   THE DOCK'S HOME AND PERSONAL NOTE BUTTONS — their faces
   Drawn for the dock, white on its black like the "Log today" face
   (dock-today.tsx), and alive the way it is, each with its own story:

   Home            A house with a chimney. Arriving home, it settles on
                   its feet, the doorway lights up (and stays lit while
                   you're there), and two puffs rise from the chimney.
   Personal note   A sticky note with its corner turned, three lines
                   written on it. Arriving at the diary, it swings from
                   its top edge, settles straight, and its lines write
                   themselves in, one after another.

   Under the pointer (or keyboard focus) each plays a little of that
   again: the house hops and puffs, the note sways. Pressed, each gives
   under the finger. What plays by itself is over in under two seconds
   (WCAG 2.2.2 allows five). Motion is CSS on transform, opacity and
   stroke offsets only; with reduced motion every state is drawn still.
   ════════════════════════════════════════════════════════════════ */

/**
 * Counts arrivals at a button's page: the next number each time its page
 * is arrived at (the first render included), once any dialog over the
 * page has gone; 0 until then, and while the page isn't showing. A new
 * number replays the arrival from the start; the same page again doesn't.
 */
export function useArrival(active: boolean, pathname: string, covered: boolean): number {
  const [played, setPlayed] = useState<{ n: number; on: string | null }>({ n: 0, on: null });
  useEffect(() => {
    if (!active) {
      setPlayed((p) => (p.on === null ? p : { n: p.n, on: null }));
      return;
    }
    if (covered) return;
    setPlayed((p) => (p.on === pathname ? p : { n: p.n + 1, on: pathname }));
  }, [active, pathname, covered]);
  return active && played.on === pathname ? played.n : 0;
}

/** A house with a chimney and its door open to the ground. */
export function HomeFace({ current, arrival }: { current: boolean; arrival: number }) {
  return (
    <span key={arrival} className={styles.face} data-current={current ? "true" : undefined} data-arrive={arrival ? "playing" : undefined} data-dock-part="home-face">
      <svg viewBox="0 0 24 24" aria-hidden focusable="false" className={styles.svg}>
        <g className={styles.hop}>
          <circle className={styles.puff} data-puff="1" cx="17.5" cy="2.2" r="1.1" />
          <circle className={styles.puff} data-puff="2" cx="18.8" cy="0.1" r="0.85" />
          <circle className={styles.puff} data-puff="hover" cx="17.6" cy="2" r="1" />
          <g className={styles.house}>
            <path className={styles.solid} d="M16.3 9V4.9a.7.7 0 0 1 .7-.7h1a.7.7 0 0 1 .7.7V9z" />
            <path
              className={styles.solid}
              d="M12 3.2 3.4 10.4V19.4A1.6 1.6 0 0 0 5 21H9V15.4A1.4 1.4 0 0 1 10.4 14H13.6A1.4 1.4 0 0 1 15 15.4V21H19A1.6 1.6 0 0 0 20.6 19.4V10.4Z"
            />
            {/* The light in the doorway: on while Home's page is showing. */}
            <rect className={styles.door} data-dock-part="home-door" x="10.3" y="15.5" width="3.4" height="5.5" rx="0.8" />
          </g>
        </g>
      </svg>
    </span>
  );
}

const line = (i: number) => ({ "--i": i }) as CSSProperties;

/** A sticky note with its corner turned, three lines written on it, the last one short. */
export function NoteFace({ current, arrival }: { current: boolean; arrival: number }) {
  return (
    <span key={arrival} className={styles.face} data-current={current ? "true" : undefined} data-arrive={arrival ? "playing" : undefined} data-dock-part="note-face">
      <svg viewBox="0 0 24 24" aria-hidden focusable="false" className={styles.svg}>
        {/* Stuck along its top edge, as a sticky note is: it swings from there. */}
        <g className={styles.sway}>
          <g className={styles.card} data-dock-part="note-card">
            <path className={styles.paper} d="M6.6 3.4H17.4A2.4 2.4 0 0 1 19.8 5.8V14.6L14.2 20.6H6.6A2.4 2.4 0 0 1 4.2 18.2V5.8A2.4 2.4 0 0 1 6.6 3.4Z" />
            {/* The turned corner, showing the back of the paper. */}
            <path className={styles.fold} d="M19.8 14.6H15.6A1.4 1.4 0 0 0 14.2 16V20.6Z" />
            <path className={styles.line} style={line(0)} pathLength={1} d="M7.6 8.6H16.4" />
            <path className={styles.line} style={line(1)} pathLength={1} d="M7.6 12.1H16.4" />
            <path className={styles.line} style={line(2)} pathLength={1} d="M7.6 15.6H11.4" />
          </g>
        </g>
      </svg>
    </span>
  );
}
