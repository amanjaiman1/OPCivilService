/* ════════════════════════════════════════════════════════════════
   PROJECT GENESIS — the Living Horizon's road, as geometry
   The road winds from the foot of the picture to a point of light on the
   horizon. Along it stand seven marks, one for each of the last seven
   days: a day with study recorded is lit, any other day is a quiet mark,
   never a dark one. The traveller always stands at today's mark, so a
   rest day or a missed one never moves anyone back. The road and the
   horizon are symbolic; only the lights are read from records.

   Worked out once, in the picture's own units (1000 × 400), so the
   component draws fixed paths and nothing is measured while it renders.
   ════════════════════════════════════════════════════════════════ */

export const SCENE = { width: 1000, height: 400, horizon: 258 } as const;

/** The point of light the road leads to. */
export const DESTINATION = { x: 842, y: 256 } as const;

type Pt = { x: number; y: number };
type Cubic = [Pt, Pt, Pt, Pt];

/** The road's centre line: two curves, a long sweep and a last bend into the light. */
const CURVES: Cubic[] = [
  [
    { x: 700, y: 400 },
    { x: 790, y: 372 },
    { x: 744, y: 330 },
    { x: 786, y: 302 },
  ],
  [
    // Leaving the join in the same direction it arrived, so the road has no kink.
    { x: 786, y: 302 },
    { x: 816, y: 282 },
    { x: 822, y: 268 },
    { x: DESTINATION.x, y: DESTINATION.y },
  ],
];

function at(c: Cubic, t: number): Pt {
  const u = 1 - t;
  const a = u * u * u;
  const b = 3 * u * u * t;
  const d = 3 * u * t * t;
  const e = t * t * t;
  return { x: a * c[0].x + b * c[1].x + d * c[2].x + e * c[3].x, y: a * c[0].y + b * c[1].y + d * c[2].y + e * c[3].y };
}

/** The centre line, sampled evenly by length from the foot (0) to the light (1). */
const SAMPLES: { p: Pt; s: number }[] = (() => {
  const raw: Pt[] = [];
  CURVES.forEach((c, i) => {
    for (let k = i === 0 ? 0 : 1; k <= 160; k++) raw.push(at(c, k / 160));
  });
  let s = 0;
  const out = raw.map((p, i) => {
    if (i > 0) s += Math.hypot(p.x - raw[i - 1].x, p.y - raw[i - 1].y);
    return { p, s };
  });
  return out.map((o) => ({ p: o.p, s: o.s / s }));
})();

/** The point a fraction of the way along the road, and the road's direction there. */
export function along(f: number): { x: number; y: number; dx: number; dy: number } {
  const t = Math.max(0, Math.min(1, f));
  let i = SAMPLES.findIndex((o) => o.s >= t);
  if (i <= 0) i = 1;
  const a = SAMPLES[i - 1];
  const b = SAMPLES[i];
  const k = b.s === a.s ? 0 : (t - a.s) / (b.s - a.s);
  const dx = b.p.x - a.p.x;
  const dy = b.p.y - a.p.y;
  const len = Math.hypot(dx, dy) || 1;
  return { x: a.p.x + dx * k, y: a.p.y + dy * k, dx: dx / len, dy: dy / len };
}

/**
 * How wide the road is at a fraction of the way: wide at the foot, a thread at
 * the light. Never wider than its bends allow, so its edges never fold back on
 * themselves (tests/genesis.test.ts checks).
 */
export const roadWidth = (f: number) => 2.5 + 100 * Math.pow(1 - Math.max(0, Math.min(1, f)), 1.7);

const r2 = (n: number) => Math.round(n * 10) / 10;

/** The road's surface, as one closed path (`scale` widens it). */
export function roadSurface(scale = 1): string {
  const left: string[] = [];
  const right: string[] = [];
  for (let k = 0; k <= 60; k++) {
    const f = k / 60;
    const { x, y, dx, dy } = along(f);
    const w = (roadWidth(f) * scale) / 2;
    // The normal to the direction of travel.
    left.push(`${r2(x - dy * w)},${r2(y + dx * w)}`);
    right.push(`${r2(x + dy * w)},${r2(y - dx * w)}`);
  }
  return `M${left.join("L")}L${right.reverse().join("L")}Z`;
}

export const ROAD_SURFACE: string = roadSurface(1);

/** The road's centre line, for the line of light that traces it. */
export const ROAD_LINE: string = (() => {
  const [a, b] = CURVES;
  const p = (q: Pt) => `${q.x},${q.y}`;
  return `M${p(a[0])}C${p(a[1])} ${p(a[2])} ${p(a[3])}C${p(b[1])} ${p(b[2])} ${p(b[3])}`;
})();

/** Part of the centre line, between two fractions of the way, as a fine polyline. */
export function roadPath(from: number, to: number, steps = 48): string {
  const pts: string[] = [];
  for (let k = 0; k <= steps; k++) {
    const { x, y } = along(from + ((to - from) * k) / steps);
    pts.push(`${r2(x)},${r2(y)}`);
  }
  return `M${pts.join("L")}`;
}

/**
 * The two fields either side of the road. Each runs up to the road's centre
 * line, so they meet under the road and no bare ground shows between them.
 */
export const FIELDS: { left: string; right: string } = (() => {
  const top = along(0.92);
  const line: string[] = [];
  for (let k = 46; k >= 0; k--) {
    const { x, y } = along((0.92 * k) / 46);
    line.push(`${r2(x)},${r2(y)}`);
  }
  const join = `L${line.join("L")}`;
  const t = `${r2(top.x)},${r2(top.y)}`;
  return {
    left: `M0,270 C180,262 380,268 560,280 Q${r2(top.x - 110)},${r2(top.y + 14)} ${t} ${join} L0,400 Z`,
    right: `M1000,266 C960,265 ${r2(top.x + 70)},${r2(top.y + 2)} ${t} ${join} L1000,400 Z`,
  };
})();

/** Where today's mark stands: always here. */
export const TODAY_AT = 0.5;
/** The six days before today, nearest the viewer first being the oldest. */
const PAST_AT = [0.08, 0.15, 0.22, 0.29, 0.36, 0.43];
/** Marks ahead, unlit, fading towards the light. */
const AHEAD_AT = [0.61, 0.71, 0.8, 0.88];

export interface JourneyMark {
  x: number;
  y: number;
  /** Radius in scene units, smaller with distance. */
  r: number;
  lit: boolean;
  today: boolean;
  /** The fraction of the way along the road. */
  at: number;
}

const markRadius = (f: number) => r2(1.4 + 6.2 * Math.pow(1 - f, 1.35));

/** The last seven days (oldest first, today last) as marks on the road. */
export function journeyMarks(week: readonly boolean[]): JourneyMark[] {
  const days = Array.from({ length: 7 }, (_, i) => Boolean(week[week.length - 7 + i]));
  return days.map((lit, i) => {
    const f = i === 6 ? TODAY_AT : PAST_AT[i];
    const { x, y } = along(f);
    return { x: r2(x), y: r2(y), r: markRadius(f), lit, today: i === 6, at: f };
  });
}

/** The road ahead: marks the traveller hasn't reached, the same for everyone. */
export const AHEAD_MARKS: { x: number; y: number; r: number; fade: number }[] = AHEAD_AT.map((f, i) => {
  const { x, y } = along(f);
  return { x: r2(x), y: r2(y), r: markRadius(f), fade: r2(0.55 - i * 0.11) };
});

/** The length of the line of light, for drawing it in. */
export const ROAD_LINE_LENGTH: number = (() => {
  let s = 0;
  let prev = along(0);
  for (let k = 1; k <= 200; k++) {
    const p = along(k / 200);
    s += Math.hypot(p.x - prev.x, p.y - prev.y);
    prev = p;
  }
  return Math.ceil(s);
})();
