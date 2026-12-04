"use client";

import { memo } from "react";
import { formatDate, formatHours, weekday } from "@/lib/utils";
import type { StudyDay } from "@/lib/genesis/home-context";
import styles from "./genesis.module.css";

/* ════════════════════════════════════════════════════════════════
   PROJECT GENESIS — the last fourteen days
   Growth's one picture: a slender column for each day's recorded hours,
   rising from a shared ground line, with the daily target as a faint
   dashed line when one is set. A day with nothing recorded is a small
   mark on the ground, not a gap; today is outlined until it has hours.
   Drawn in HTML, so it stays crisp and its labels readable at any width,
   and said in full to screen readers.
   ════════════════════════════════════════════════════════════════ */

function RecentEffortImpl({ days, target, arrive }: { days: StudyDay[]; target: number; arrive: boolean }) {
  const max = Math.max(target, ...days.map((d) => d.hours), 1);
  const pct = (h: number) => Math.round((h / max) * 1000) / 10;
  const studied = days.filter((d) => d.hours > 0);
  const total = Math.round(days.reduce((a, d) => a + d.hours, 0) * 10) / 10;
  const best = studied.reduce<StudyDay | null>((b, d) => (!b || d.hours > b.hours ? d : b), null);
  const spoken =
    `Hours recorded on each of the last ${days.length} days: ${formatHours(total)} in total, on ${studied.length} of ${days.length} days` +
    (best ? `. The most was ${formatHours(best.hours)}, on ${formatDate(best.date)}` : "") +
    (target > 0 ? `. Your daily target is ${formatHours(target)}.` : ".");
  const last = days.length - 1;

  return (
    <div className={styles.effortPlot} role="img" aria-label={spoken} data-arrive={arrive ? "" : undefined}>
      {target > 0 && (
        <span className={styles.effortTarget} style={{ bottom: `calc(var(--g-tick) + (100% - var(--g-tick)) * ${pct(target) / 100})` }}>
          <span className={styles.effortTargetLabel}>Target {formatHours(target)}</span>
        </span>
      )}
      <ol className={styles.effortDays}>
        {days.map((d, i) => (
          <li
            key={d.date}
            className={styles.effortDay}
            data-today={i === last ? "" : undefined}
            data-rest={d.hours > 0 ? undefined : ""}
            style={{ "--h": pct(d.hours), "--i": i } as React.CSSProperties}
            title={`${formatDate(d.date)}: ${d.hours > 0 ? `${formatHours(d.hours)} recorded` : "nothing recorded"}`}
          >
            <span className={styles.effortBar} />
            <span className={styles.effortTick}>{i === last ? "Today" : (last - i) % 2 === 0 ? weekday(d.date).slice(0, 1) : ""}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

export const RecentEffort = memo(RecentEffortImpl);
