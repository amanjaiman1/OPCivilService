"use client";

import { useId } from "react";
import type { PlanLevel } from "@/lib/types";
import type { JourneyPicture, Station } from "@/lib/horizon";
import { THIS_LEVEL } from "@/lib/horizon";
import { planName } from "@/lib/roadmap";
import { useMatchMedia } from "@/lib/hooks";
import { cn } from "@/lib/utils";
import styles from "./horizon.module.css";

/* ════════════════════════════════════════════════════════════════
   PROJECT HORIZON — the Living Journey
   A road that rises from where you stand (this week, nearest) past
   this month to this year, near the horizon, with a summit and a flag
   beyond it and faint contour lines around it, like a map. Drawn from
   the theme's own colours; nothing is downloaded.

   It tells the truth about the plans, and only that:
     · a checkpoint is lit when that period has a plan, with a ring of
       the planned work actually done around it, and a check only when
       all of it is;
     · two checkpoints are joined by the road only when one plan really
       sits inside the other; plans that stand alone are drawn apart;
     · with no plans at all, everything is an outline: possibilities,
       not progress.
   The road draws itself once when the Roadmap opens, then stays still.
   Reduced motion draws it still. The same facts are in words for
   screen readers, and in the list under it.
   ════════════════════════════════════════════════════════════════ */

type Pt = readonly [number, number];

interface Geometry {
  w: number;
  h: number;
  start: Pt;
  week: Pt;
  month: Pt;
  year: Pt;
  peak: Pt;
  r: Record<PlanLevel, number>;
  contour: Pt;
  horizon: number;
}

const WIDE: Geometry = {
  w: 600,
  h: 220,
  start: [16, 212],
  week: [140, 150],
  month: [318, 108],
  year: [476, 66],
  peak: [552, 38],
  r: { week: 15, month: 12, year: 10 },
  contour: [520, 64],
  horizon: 46,
};

const COMPACT: Geometry = {
  w: 340,
  h: 150,
  start: [8, 136],
  week: [70, 100],
  month: [178, 74],
  year: [268, 48],
  peak: [318, 28],
  r: { week: 13, month: 11, year: 9 },
  contour: [292, 44],
  horizon: 30,
};

/** A smooth rise from one point to the next: level where it leaves and where it arrives. */
function rise(a: Pt, b: Pt): string {
  const dx = b[0] - a[0];
  return `M${a[0]} ${a[1]}C${a[0] + dx * 0.5} ${a[1]} ${b[0] - dx * 0.5} ${b[1]} ${b[0]} ${b[1]}`;
}

/** A closed, slightly uneven loop: one contour line. */
function contour(c: Pt, rx: number, ry: number, wobble: number): string {
  const pts: string[] = [];
  const n = 10;
  for (let i = 0; i <= n; i++) {
    const t = (i / n) * Math.PI * 2;
    const k = 1 + wobble * Math.sin(t * 3 + rx * 0.05) * 0.5;
    pts.push(`${(c[0] + Math.cos(t) * rx * k).toFixed(1)} ${(c[1] + Math.sin(t) * ry * k).toFixed(1)}`);
  }
  return `M${pts[0]}${pts
    .slice(1)
    .map((p) => `L${p}`)
    .join("")}Z`;
}

function share(s: Station): number | null {
  const c = s.summary?.counts;
  if (!c) return null;
  const items = c.total + c.objectives + c.milestones;
  if (!items) return null;
  return (c.completed + c.objectivesDone + c.milestonesDone) / items;
}

/** The picture in words, for anyone not seeing it. */
export function journeyInWords(p: JourneyPicture): string {
  if (p.empty) return "Your journey: nothing is planned yet. This week, this month and this year are all open.";
  const part = (s: Station) =>
    s.plan ? `${THIS_LEVEL[s.level].toLowerCase()} is planned, “${planName(s.plan)}”, ${s.summary?.workLabel.toLowerCase()}` : `${THIS_LEVEL[s.level].toLowerCase()} has no plan`;
  const joined = [p.links.weekMonth && "this week's plan is part of this month's", p.links.monthYear && "this month's plan is part of this year's", p.links.weekYear && "this week's plan is part of this year's"]
    .filter(Boolean)
    .join("; ");
  return `Your journey: ${part(p.week)}; ${part(p.month)}; ${part(p.year)}.${joined ? ` ${joined[0].toUpperCase()}${joined.slice(1)}.` : ""}`;
}

export function LivingJourney({ picture, reveal, className }: { picture: JourneyPicture; reveal: boolean; className?: string }) {
  const wide = useMatchMedia("(min-width: 640px)");
  const g = wide ? WIDE : COMPACT;
  const id = useId().replace(/:/g, "");
  const { week, month, year, links, empty } = picture;

  // How each stretch of road is drawn: the route (lit, joined), apart (both planned, not joined), or open.
  const join = (a: Station, b: Station, linked: boolean) => (linked ? "route" : a.plan && b.plan ? "apart" : "open");
  const stretches: { d: string; kind: "route" | "apart" | "open"; key: string }[] = [
    { key: "approach", d: rise(g.start, g.week), kind: week.plan ? "route" : "open" },
    // A week placed straight in the year, with no month plan between: one road, through the open month.
    { key: "week-month", d: rise(g.week, g.month), kind: join(week, month, links.weekMonth) === "open" && links.weekYear && !month.plan ? "route" : join(week, month, links.weekMonth) },
    { key: "month-year", d: rise(g.month, g.year), kind: join(month, year, links.monthYear || (links.weekYear && !month.plan)) },
    { key: "year-peak", d: rise(g.year, g.peak), kind: "open" },
  ];

  const stations: { s: Station; at: Pt; delay: number }[] = [
    { s: week, at: g.week, delay: 1 },
    { s: month, at: g.month, delay: 2 },
    { s: year, at: g.year, delay: 3 },
  ];

  return (
    <div className={cn(styles.journeyArt, className)} data-reveal={reveal ? "true" : undefined} data-empty={empty ? "true" : undefined} data-testid="horizon-journey-art">
      <p className="sr-only">{journeyInWords(picture)}</p>
      <div className={styles.journeyFrame} style={{ aspectRatio: `${g.w} / ${g.h}` }} aria-hidden>
        <svg viewBox={`0 0 ${g.w} ${g.h}`} className={styles.journeySvg} focusable="false">
          <defs>
            <linearGradient id={`${id}-route`} x1="0" y1="1" x2="1" y2="0">
              <stop offset="0" className={styles.jRouteFrom} />
              <stop offset="1" className={styles.jRouteTo} />
            </linearGradient>
            {/* In the drawing's own units: a flat line has no height for a bounding-box gradient to paint on. */}
            <linearGradient id={`${id}-horizon`} gradientUnits="userSpaceOnUse" x1={g.w * 0.42} y1={g.horizon} x2={g.w} y2={g.horizon}>
              <stop offset="0" className={styles.jHorizonFade} />
              <stop offset="0.5" className={styles.jHorizonMid} />
              <stop offset="1" className={styles.jHorizonFade} />
            </linearGradient>
            <radialGradient id={`${id}-glow`} cx="0.5" cy="0.5" r="0.5">
              <stop offset="0" className={styles.jGlowCore} />
              <stop offset="1" className={styles.jGlowEdge} />
            </radialGradient>
          </defs>

          {/* The map: contour lines round the summit, and the horizon. */}
          <g className={styles.jContours}>
            {[
              [34, 18, 0.1],
              [62, 32, 0.12],
              [94, 48, 0.14],
              [130, 66, 0.12],
              [170, 86, 0.1],
            ].map(([rx, ry, wob]) => (
              <path key={rx} d={contour(g.contour, rx, ry, wob)} />
            ))}
            <path d={contour([g.start[0] + 40, g.h + 10], 90, 40, 0.12)} />
            <path d={contour([g.start[0] + 40, g.h + 10], 130, 62, 0.1)} />
          </g>
          <line x1={g.w * 0.42} y1={g.horizon} x2={g.w} y2={g.horizon} stroke={`url(#${id}-horizon)`} className={styles.jHorizon} />

          {/* The road. */}
          {stretches.map((s, i) => (
            <g key={s.key} data-kind={s.kind}>
              {s.kind === "route" && <path d={s.d} className={styles.jRouteGlow} />}
              <path
                d={s.d}
                pathLength={s.kind === "route" ? 1 : undefined}
                className={cn(styles.jRoad, s.kind === "route" && styles.jRouteLine, s.kind === "apart" && styles.jApart, s.kind === "open" && styles.jOpen)}
                stroke={s.kind === "route" ? `url(#${id}-route)` : undefined}
                style={{ "--i": i } as React.CSSProperties}
              />
            </g>
          ))}

          {/* The summit beyond the year, and its flag. */}
          <g className={styles.jPeak} transform={`translate(${g.peak[0]} ${g.peak[1]})`}>
            <path d="M-18 14L-4 -6L3 3L8 -2L20 14" className={styles.jPeakLine} />
            <path d="M-4 -6V-24" className={styles.jFlagPole} />
            <path d="M-4 -24L9 -19.5L-4 -15Z" className={styles.jFlag} />
          </g>

          {/* The checkpoints: this week, this month, this year. */}
          {stations.map(({ s, at, delay }) => {
            const r = g.r[s.level];
            const sh = share(s);
            const lit = Boolean(s.plan);
            const done = Boolean(s.summary?.allDone);
            const ring = 2 * Math.PI * (r + 4.5);
            return (
              <g key={s.level} transform={`translate(${at[0]} ${at[1]})`}>
                <g className={cn(styles.jStation, styles.jStationArt)} data-lit={lit ? "true" : undefined} style={{ "--d": delay } as React.CSSProperties}>
                  {lit && <circle r={r + 14} fill={`url(#${id}-glow)`} className={styles.jHalo} />}
                  <circle r={r + 4.5} className={styles.jTrack} />
                  {lit && sh != null && sh > 0 && <circle r={r + 4.5} className={styles.jShare} strokeDasharray={`${ring * sh} ${ring}`} transform="rotate(-90)" />}
                  <circle r={r} className={styles.jNode} />
                  {done ? <path d={`M${-r * 0.42} ${r * 0.02}l${r * 0.3} ${r * 0.3} ${r * 0.56} ${-r * 0.6}`} className={styles.jCheck} /> : <circle r={lit ? r * 0.28 : r * 0.18} className={styles.jCore} />}
                </g>
              </g>
            );
          })}
        </svg>

        {/* Their names, in the page's own type so they stay readable at any width. */}
        {stations.map(({ s, at }) => (
          <span
            key={s.level}
            className={styles.jLabel}
            data-lit={s.plan ? "true" : undefined}
            style={{ left: `${(at[0] / g.w) * 100}%`, top: `${((at[1] + g.r[s.level] + 9) / g.h) * 100}%` }}
          >
            <span className={styles.jLabelLevel}>{THIS_LEVEL[s.level]}</span>
            <span className={styles.jLabelState}>{s.plan ? (s.summary?.allDone ? "All done" : shortWork(s)) : "Not planned"}</span>
          </span>
        ))}
      </div>
    </div>
  );
}

function shortWork(s: Station): string {
  const c = s.summary?.counts;
  if (!c) return "Planned";
  if (c.total) return `${c.completed} of ${c.total} done`;
  const items = c.objectives + c.milestones;
  return items ? `${c.objectivesDone + c.milestonesDone} of ${items} done` : "Planned";
}
