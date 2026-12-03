"use client";

import styles from "./rhythm.module.css";

/* ════════════════════════════════════════════════════════════════
   PROJECT RHYTHM — the Rhythm Ring
   Today's habits, one arc each, done out of due: an arc fills when its
   habit is kept today (or, for a weekly habit, this week), and a habit
   part of the way there shows how far, faintly. It says the count in
   words; nothing is rounded into a score. With nothing due it draws a
   quiet open circle and says so, never 0% or 100%.

   An arc that changes eases to its new length once; on first paint the
   ring is drawn as it is, so it never sweeps up from zero on every
   visit. Reduced motion draws every change at once.
   ════════════════════════════════════════════════════════════════ */

const R = 42;
const MANY = 24;

export function RhythmRing({ items, label }: { items: { id: string; done: boolean; progress: number }[]; label: string }) {
  const n = items.length;
  const done = items.filter((i) => i.done).length;
  const gap = n > 1 && n <= MANY ? 4 : 0;
  const seg = n && n <= MANY ? (360 - n * gap) / n : 360;

  return (
    <svg viewBox="0 0 100 100" className={styles.ring} role="img" aria-label={label} data-testid="rhythm-ring" data-due={n} data-done={done}>
      <g transform="rotate(-90 50 50)">
        {n === 0 ? (
          <circle cx="50" cy="50" r={R} className={styles.ringRest} pathLength={360} />
        ) : n > MANY ? (
          <>
            <circle cx="50" cy="50" r={R} className={styles.ringTrack} />
            <circle cx="50" cy="50" r={R} pathLength={360} className={styles.ringDone} style={{ strokeDasharray: `${(done / n) * 360} 360` }} />
          </>
        ) : (
          items.map((it, i) => {
            const start = i * (seg + gap) + gap / 2;
            const part = it.done ? seg : Math.max(0, Math.min(1, it.progress)) * seg;
            return (
              <g key={it.id}>
                <circle cx="50" cy="50" r={R} pathLength={360} className={styles.ringTrack} strokeDasharray={`${seg} ${360 - seg}`} strokeDashoffset={-start} />
                {part > 0 && (
                  <circle
                    cx="50"
                    cy="50"
                    r={R}
                    pathLength={360}
                    className={it.done ? styles.ringDone : styles.ringPart}
                    style={{ strokeDasharray: `${part} ${360 - part}`, strokeDashoffset: -start }}
                  />
                )}
              </g>
            );
          })
        )}
      </g>
    </svg>
  );
}
