"use client";

import { memo, useId } from "react";
import { cn } from "@/lib/utils";
import type { DayPhase } from "@/lib/genesis/day-atmosphere";
import { AHEAD_MARKS, DESTINATION, FIELDS, ROAD_SURFACE, SCENE, TODAY_AT, journeyMarks, roadPath } from "@/lib/genesis/journey";
import styles from "./living-horizon.module.css";

/* ════════════════════════════════════════════════════════════════
   PROJECT GENESIS — the Living Horizon
   A landscape in layered planes, as an engraving might draw it: a sky
   lit for the time of day with a few long clouds, a distant range and
   nearer ridges fading into haze, a horizon with one point of light on
   it, fields drawn with fine contour lines, and a road winding towards
   the light. Along the road stand the last seven days: each day with
   study recorded is a lantern left behind, any other a quiet mark, and
   the traveller stands at today, always. Nothing moves them back. The
   road ahead is unlit and the same for everyone.

   Every colour is mixed from the theme's own tokens in the module
   (living-horizon.module.css), per phase of the day, so it belongs to
   Lavender, Light, Dark and Crimson Liquid Glass alike. One SVG, no
   filters: gradients make the glow. It moves only with a reason: it
   rises in once a visit, changes light when the hour crosses a boundary,
   and today's lantern brightens when study is recorded. Reduced motion
   stills it. Decorative, so hidden from assistive technology: Home
   writes the same facts out in words.
   ════════════════════════════════════════════════════════════════ */

const AHEAD_LINE = roadPath(TODAY_AT, 0.985);
const TRAIL_LINE = roadPath(0.02, TODAY_AT);

/** Static stars: placed, never twinkling. */
const STARS: [number, number, number][] = [
  [64, 58, 1.1], [138, 112, 0.8], [226, 46, 1], [296, 96, 0.7], [372, 38, 1.2], [448, 122, 0.8], [512, 64, 0.9],
  [604, 140, 0.7], [664, 34, 1], [716, 102, 0.8], [786, 56, 1.1], [846, 126, 0.7], [906, 70, 0.9], [958, 150, 0.8],
  [408, 176, 0.7], [552, 196, 0.6], [876, 188, 0.7], [700, 206, 0.6], [980, 214, 0.6], [626, 222, 0.5], [924, 30, 0.8],
  [756, 168, 0.6], [330, 150, 0.6], [470, 32, 0.7],
];

/* The planes, back to front. */
const DISTANT =
  "M0,214 C86,200 146,172 232,166 C316,160 360,188 432,195 C512,203 566,188 640,186 C720,184 790,236 842,246 C884,238 916,214 950,206 C972,202 988,201 1000,200 L1000,262 L0,262 Z";
const FAR =
  "M0,228 C70,216 122,192 196,188 C268,184 320,208 382,216 C452,225 512,231 574,236 C660,243 760,254.5 842,254.5 C880,254 906,246 934,238 C960,231 980,227 1000,225 L1000,262 L0,262 Z";
const FAR_EDGE =
  "M0,228 C70,216 122,192 196,188 C268,184 320,208 382,216 C452,225 512,231 574,236 C660,243 760,254.5 842,254.5 C880,254 906,246 934,238 C960,231 980,227 1000,225";
const MID =
  "M0,249 C66,239 142,232 218,237 C300,242 356,253 424,258 L842,258 C900,258 950,252 1000,248 L1000,262 L0,262 Z";
const LAND = `M0,258 L${SCENE.width},258 L${SCENE.width},${SCENE.height} L0,${SCENE.height} Z`;
const FORE_LEFT =
  "M0,318 C110,300 236,306 336,330 C404,346 452,372 472,400 L0,400 Z";
const FORE_LEFT_EDGE =
  "M0,318 C110,300 236,306 336,330 C404,346 452,372 472,400";
const FORE_RIGHT =
  "M1000,318 C960,320 930,334 908,352 C892,366 884,384 882,400 L1000,400 Z";
const FORE_RIGHT_EDGE =
  "M1000,318 C960,320 930,334 908,352 C892,366 884,384 882,400";
/** Fine contour lines across the fields, as an engraving shades them. */
const CONTOURS = [
  "M0,286 C160,278 340,284 500,300 C580,309 630,322 668,338",
  "M0,304 C150,296 320,303 456,320 C530,330 580,344 610,360",
  "M0,326 C120,320 260,326 380,342",
  "M1000,282 C962,282 930,290 906,302 C888,312 874,326 866,342",
  "M1000,300 C972,302 948,312 930,326",
];
/** The same, across the near rises. */
const FORE_CONTOURS = ["M1000,338 C970,340 944,352 928,370", "M0,340 C90,330 190,334 270,352", "M0,364 C70,358 140,362 196,376"];
/** Long, thin clouds: a few, never drifting. */
const CLOUDS: [number, number, number, number][] = [
  [280, 96, 120, 3.8],
  [700, 70, 132, 3.2],
  [930, 132, 92, 3.4],
  [520, 146, 74, 2.4],
];

export interface LivingHorizonProps {
  phase: DayPhase;
  /** The last seven days, oldest first: whether each has recorded study. */
  week: readonly boolean[];
  /** Rise in: the first time Home opens in this visit only. */
  arrive: boolean;
  className?: string;
}

/**
 * One picture for every width: it fills its frame from the bottom right,
 * so the road and the light are always in view, whether the frame is a tall
 * panel beside the greeting or the short strip above it on a phone (which
 * frames it closer, genesis.module.css, with the sun and moon set lower).
 */
function LivingHorizonImpl({ phase, week, arrive, className }: LivingHorizonProps) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const id = (name: string) => `${uid}-${name}`;
  const url = (name: string) => `url(#${id(name)})`;
  const marks = journeyMarks(week);
  const here = marks[6];
  const layer = (i: number) => ({ "--i": i }) as React.CSSProperties;

  return (
    <svg
      viewBox={`0 0 ${SCENE.width} ${SCENE.height}`}
      preserveAspectRatio="xMaxYMax slice"
      className={cn(styles.scene, className)}
      data-phase={phase}
      data-arrive={arrive ? "" : undefined}
      data-today-lit={here.lit ? "" : undefined}
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient id={id("sky")} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" className={styles.skyTop} />
          <stop offset="0.58" className={styles.skyMid} />
          <stop offset="1" className={styles.skyLow} />
        </linearGradient>
        <radialGradient id={id("halo")}>
          <stop offset="0" className={styles.haloIn} />
          <stop offset="0.38" className={styles.haloMid} />
          <stop offset="1" className={styles.haloOut} />
        </radialGradient>
        <radialGradient id={id("body")} cx="0.42" cy="0.38" r="0.7">
          <stop offset="0" className={styles.bodyIn} />
          <stop offset="1" className={styles.bodyOut} />
        </radialGradient>
        <radialGradient id={id("lamp")}>
          <stop offset="0" className={styles.lampIn} />
          <stop offset="0.42" className={styles.lampMid} />
          <stop offset="1" className={styles.lampOut} />
        </radialGradient>
        <linearGradient id={id("cloud")} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" className={styles.cloudEdge} />
          <stop offset="0.5" className={styles.cloudCore} />
          <stop offset="1" className={styles.cloudEdge} />
        </linearGradient>
        <linearGradient id={id("haze")} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" className={styles.hazeEdge} />
          <stop offset="0.55" className={styles.hazeCore} />
          <stop offset="1" className={styles.hazeEdge} />
        </linearGradient>
        <linearGradient id={id("land")} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" className={styles.landTop} />
          <stop offset="1" className={styles.landLow} />
        </linearGradient>
        <linearGradient id={id("road")} x1="0" y1={SCENE.height} x2="0" y2={SCENE.horizon} gradientUnits="userSpaceOnUse">
          <stop offset="0" className={styles.roadNear} />
          <stop offset="1" className={styles.roadFar} />
        </linearGradient>
        <linearGradient id={id("ahead")} x1={here.x} y1={here.y} x2={DESTINATION.x} y2={DESTINATION.y} gradientUnits="userSpaceOnUse">
          <stop offset="0" className={styles.aheadNear} />
          <stop offset="1" className={styles.aheadFar} />
        </linearGradient>
        <linearGradient id={id("beam")} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" className={styles.beamEdge} />
          <stop offset="0.82" className={styles.beamCore} />
          <stop offset="1" className={styles.beamEdge} />
        </linearGradient>
        <mask id={id("crescent")} maskUnits="userSpaceOnUse" x="-40" y="-40" width="80" height="80">
          <rect x="-40" y="-40" width="80" height="80" fill="white" />
          <circle cx="8" cy="-6" r="16" fill="black" />
        </mask>
      </defs>

      {/* The sky, its stars (only the dark hours show them), and a few long clouds. */}
      <rect className={cn(styles.layer, styles.sky)} style={layer(0)} x="0" y="0" width={SCENE.width} height={SCENE.horizon + 8} fill={url("sky")} />
      <g className={styles.stars}>
        {STARS.map(([x, y, r]) => (
          <circle key={`${x}-${y}`} cx={x} cy={y} r={r} />
        ))}
      </g>
      <g className={styles.celestial}>
        <circle className={styles.halo} r="176" fill={url("halo")} />
        <g className={styles.sun}>
          <circle r="21" fill={url("body")} />
        </g>
        <g className={styles.moon}>
          <circle r="15" fill={url("body")} mask={url("crescent")} />
        </g>
      </g>
      <g className={cn(styles.layer, styles.clouds)} style={layer(1)}>
        {CLOUDS.map(([cx, cy, rx, ry]) => (
          <ellipse key={cx} cx={cx} cy={cy} rx={rx} ry={ry} fill={url("cloud")} />
        ))}
      </g>

      {/* Distant planes, each a little deeper than the one behind it. */}
      <path className={cn(styles.layer, styles.distant)} style={layer(1)} d={DISTANT} />
      <g className={styles.layer} style={layer(2)}>
        <path className={styles.far} d={FAR} />
        <path className={styles.edge} d={FAR_EDGE} />
      </g>
      <path className={cn(styles.layer, styles.mid)} style={layer(3)} d={MID} />
      <rect className={styles.haze} x="0" y="220" width={SCENE.width} height="70" fill={url("haze")} />

      {/* The point of light on the horizon: where the road leads. */}
      <g className={styles.destination} transform={`translate(${DESTINATION.x} ${DESTINATION.y})`}>
        <rect className={styles.beam} x="-0.9" y="-122" width="1.8" height="122" fill={url("beam")} />
        <ellipse className={styles.glint} rx="96" ry="1.1" />
        <circle className={styles.destHalo} r="44" fill={url("lamp")} />
        <circle className={styles.destCore} r="3.4" />
      </g>

      {/* The land: fields with fine contours, the road across them, and the near rises. */}
      <path className={cn(styles.layer)} style={layer(3)} d={LAND} fill={url("land")} />
      <path className={cn(styles.layer, styles.fieldLeft)} style={layer(4)} d={FIELDS.left} />
      <path className={cn(styles.layer, styles.fieldRight)} style={layer(4)} d={FIELDS.right} />
      <g className={cn(styles.layer, styles.contours)} style={layer(4)}>
        {CONTOURS.map((d) => (
          <path key={d} d={d} />
        ))}
      </g>
      <path className={cn(styles.layer, styles.road)} style={layer(5)} d={ROAD_SURFACE} fill={url("road")} />
      <path className={styles.trail} d={TRAIL_LINE} />
      <path className={styles.ahead} d={AHEAD_LINE} stroke={url("ahead")} pathLength={1} />
      <g className={styles.layer} style={layer(6)}>
        <path className={styles.fore} d={FORE_LEFT} />
        <path className={styles.fore} d={FORE_RIGHT} />
        <path className={styles.foreEdge} d={FORE_LEFT_EDGE} />
        <path className={styles.foreEdge} d={FORE_RIGHT_EDGE} />
        <g className={styles.contours}>
          {FORE_CONTOURS.map((d) => (
            <path key={d} d={d} />
          ))}
        </g>
      </g>

      {/* The road ahead, unlit. */}
      <g className={styles.aheadMarks}>
        {AHEAD_MARKS.map((m) => (
          <circle key={m.x} cx={m.x} cy={m.y} r={m.r * 0.6} style={{ opacity: m.fade }} />
        ))}
      </g>

      {/* The last six days: lanterns where study was recorded, quiet marks otherwise. */}
      <g className={styles.marks}>
        {marks.slice(0, 6).map((m, i) =>
          m.lit ? (
            <g key={i} transform={`translate(${m.x} ${m.y})`}>
              <g className={styles.lit} style={{ "--i": i } as React.CSSProperties}>
                <circle r={m.r * 3.6} fill={url("lamp")} className={styles.litHalo} />
                <circle r={m.r} className={styles.litCore} />
              </g>
            </g>
          ) : (
            <circle key={i} className={styles.rest} cx={m.x} cy={m.y} r={Math.max(1.4, m.r * 0.62)} />
          ),
        )}
      </g>

      {/* The traveller, at today: a small light carried along the road. */}
      <g transform={`translate(${here.x} ${here.y})`}>
        <g className={styles.traveller}>
          <ellipse className={styles.shadow} cx="-2" cy="3.4" rx="10" ry="2.4" />
          <circle className={styles.travellerHalo} r="26" fill={url("lamp")} />
          <circle className={styles.travellerRing} r="7.6" />
          <circle className={styles.travellerCore} r="4.2" />
        </g>
      </g>
    </svg>
  );
}

/** Redrawn only when the phase or the week's lights change. */
export const LivingHorizon = memo(LivingHorizonImpl, (a, b) => a.phase === b.phase && a.arrive === b.arrive && a.className === b.className && a.week.join() === b.week.join());
