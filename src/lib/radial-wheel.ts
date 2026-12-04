/* ════════════════════════════════════════════════════════════════
   THE RADIAL COMMAND WHEEL — geometry, keyboard and choreography
   The wheel the dock's quick-actions button opens (the plain Plus, for
   an account without Daily Capture): one circle, a central button, and
   four outer sectors between the arms of an X (top, right, bottom,
   left). Everything here is pure, so the shape, the arrow keys and the
   motion can be tested apart from React (tests/radial-wheel.test.ts).

   Drawing space is an SVG viewBox from -100 to 100 on both axes, with
   the centre at 0,0 and the wheel's edge at radius 100. Angles are in
   degrees, clockwise from 12 o'clock. A position on the HTML side is a
   percentage of the wheel's box, so it holds at any size.
   ════════════════════════════════════════════════════════════════ */

/** Where an action sits on the wheel. */
export type WheelPosition = "center" | "top" | "right" | "bottom" | "left";

/** The four outer sectors, clockwise from the top. */
export const OUTER_POSITIONS = ["top", "right", "bottom", "left"] as const;
export type OuterPosition = (typeof OUTER_POSITIONS)[number];

/** Every position in focus order: the centre, then the sectors clockwise from the top. */
export const WHEEL_ORDER: readonly WheelPosition[] = ["center", ...OUTER_POSITIONS];

/** Each sector's middle, in degrees clockwise from 12 o'clock. */
export const SECTOR_ANGLE: Record<OuterPosition, number> = { top: 0, right: 90, bottom: 180, left: 270 };

/** A sector is a quarter of the wheel, between two arms of the X. */
export const SECTOR_SPAN = 90;

/** The arms of the X that divide the sectors, on the diagonals. */
export const DIVIDER_ANGLES = [45, 135, 225, 315] as const;

/** A box on screen, as getBoundingClientRect() gives it. */
export interface ScreenBox {
  left: number;
  top: number;
  width: number;
  height: number;
}

/**
 * Where the wheel rises from and falls back into: the centre of what was
 * pressed (the Crown's orb, not the whole button, whose box also holds
 * its nameplate), measured from the centre of the place the wheel opens
 * in, in whole pixels.
 */
export function wheelOrigin(anchor: ScreenBox, slot: ScreenBox): { x: number; y: number } {
  return {
    x: Math.round(anchor.left + anchor.width / 2 - (slot.left + slot.width / 2)),
    y: Math.round(anchor.top + anchor.height / 2 - (slot.top + slot.height / 2)),
  };
}

/** Radii in the drawing space, where the wheel's edge is 100. */
export const RADIUS = {
  /** The outer edge of the wheel. */
  edge: 100,
  /** The fine metal rim just inside the edge. */
  rim: 99.2,
  /** The outer edge of the sector faces, inside the rim's bevel. */
  face: 95.5,
  /**
   * The groove the central button sits in; the sectors start here. Project
   * ONE widened the centre (26 → 30) so "Add entry" fits under its plus in
   * words, and the groove with it (31 → 35): each sector keeps 60 units of
   * ring, still far wider than a finger.
   */
  well: 35,
  /** The central button. */
  hub: 30,
  /** Where an outer sector's icon and label sit: halfway across the face. */
  anchor: 65.25,
} as const;

/** The central button's diameter as a share of the wheel's. */
export const HUB_SHARE = RADIUS.hub / RADIUS.edge;

const round = (n: number) => Math.round(n * 1000) / 1000;

/** A point at radius `r` and angle `deg` (clockwise from 12 o'clock). */
export function polar(r: number, deg: number): { x: number; y: number } {
  const t = (deg * Math.PI) / 180;
  // `+ 0` turns a -0 into 0, so paths and tests read cleanly.
  return { x: round(r * Math.sin(t)) + 0, y: round(-r * Math.cos(t)) + 0 };
}

/** The angles a sector runs between, clockwise. */
export function sectorBounds(pos: OuterPosition): [number, number] {
  const mid = SECTOR_ANGLE[pos];
  return [mid - SECTOR_SPAN / 2, mid + SECTOR_SPAN / 2];
}

/** A sector's face as an SVG path: out along one arm, round the arc, back along the other, and round the groove. */
export function sectorPath(pos: OuterPosition, inner: number = RADIUS.well, outer: number = RADIUS.face): string {
  const [a0, a1] = sectorBounds(pos);
  const p0 = polar(inner, a0);
  const p1 = polar(outer, a0);
  const p2 = polar(outer, a1);
  const p3 = polar(inner, a1);
  return `M${p0.x} ${p0.y}L${p1.x} ${p1.y}A${outer} ${outer} 0 0 1 ${p2.x} ${p2.y}L${p3.x} ${p3.y}A${inner} ${inner} 0 0 0 ${p0.x} ${p0.y}Z`;
}

/** A point in the drawing space as a percentage of the wheel's box. */
export function toPercent(p: { x: number; y: number }): { left: number; top: number } {
  return { left: round(50 + p.x / 2), top: round(50 + p.y / 2) };
}

/** The outline of a sector's ground, from the groove to the wheel's edge: the outer arc, then the groove back. */
function sectorOutline(pos: OuterPosition, inner: number, outer: number, steps: number): { x: number; y: number }[] {
  const [a0, a1] = sectorBounds(pos);
  const points: { x: number; y: number }[] = [];
  for (let i = 0; i <= steps; i++) points.push(polar(outer, a0 + ((a1 - a0) * i) / steps));
  const back = Math.max(2, Math.round(steps / 3));
  for (let i = 0; i <= back; i++) points.push(polar(inner, a1 - ((a1 - a0) * i) / back));
  return points;
}

export interface SectorLayout {
  /** The sector's own box, in percentages of the wheel's: tight round its quarter of the ring. */
  box: { left: number; top: number; width: number; height: number };
  /** Its hit area as a CSS `polygon()`, in percentages of its box. */
  polygon: string;
  /** The SVG viewBox that is its box in the drawing space, so drawing coordinates work inside it. */
  viewBox: string;
  /** Where its icon and label are centred, in percentages of its box. */
  anchor: { left: number; top: number };
}

/**
 * How a sector's button is laid out. The button is the box round its quarter
 * of the ring, clipped to the quarter itself: only that ground presses it,
 * the corners of its box (over its neighbours) don't, and the middle of its
 * box, where automation and some assistive tools press, lies on its own
 * ground rather than on the central button.
 */
export function sectorLayout(pos: OuterPosition, inner: number = RADIUS.well, outer: number = RADIUS.edge, steps = 24): SectorLayout {
  const outline = sectorOutline(pos, inner, outer, steps);
  const xs = outline.map((p) => p.x);
  const ys = outline.map((p) => p.y);
  const minX = Math.min(...xs);
  const minY = Math.min(...ys);
  const w = Math.max(...xs) - minX;
  const h = Math.max(...ys) - minY;
  const inBox = (p: { x: number; y: number }) => ({ left: round(((p.x - minX) / w) * 100), top: round(((p.y - minY) / h) * 100) });
  return {
    box: { left: round((minX + 100) / 2), top: round((minY + 100) / 2), width: round(w / 2), height: round(h / 2) },
    polygon: `polygon(${outline.map((p) => inBox(p)).map((p) => `${p.left}% ${p.top}%`).join(", ")})`,
    viewBox: `${round(minX)} ${round(minY)} ${round(w)} ${round(h)}`,
    anchor: inBox(polar(RADIUS.anchor, SECTOR_ANGLE[pos])),
  };
}

/** Where an outer sector's icon and label are centred, as a percentage of the wheel's box. */
export function sectorAnchor(pos: OuterPosition): { left: number; top: number } {
  return toPercent(polar(RADIUS.anchor, SECTOR_ANGLE[pos]));
}

/** One arm of the X, inset from the groove and the rim so it never touches either. */
export function dividerLine(deg: number): { x1: number; y1: number; x2: number; y2: number } {
  const a = polar(RADIUS.well + 1.5, deg);
  const b = polar(RADIUS.face - 1.5, deg);
  return { x1: a.x, y1: a.y, x2: b.x, y2: b.y };
}

/* ── keyboard ────────────────────────────────────────────────── */

const ARROW: Record<string, OuterPosition> = { ArrowUp: "top", ArrowRight: "right", ArrowDown: "bottom", ArrowLeft: "left" };
const OPPOSITE: Record<OuterPosition, OuterPosition> = { top: "bottom", right: "left", bottom: "top", left: "right" };

/**
 * Where an arrow key, Home or End moves focus on the wheel, given which
 * positions hold an action. An arrow points the way it reads: from the
 * centre, Down goes to the bottom sector; from a sector, the arrow back
 * towards the middle returns to the centre, and a sideways one goes to the
 * sector on that side, and one pointing outwards does nothing. An arrow
 * towards an empty position moves on through the actions in order instead
 * (Up and Left back, Down and Right forward, wrapping), so it isn't a dead
 * key. Null when focus stays where it is.
 */
export function wheelFocusTarget(from: WheelPosition, key: string, available: ReadonlySet<WheelPosition>): WheelPosition | null {
  const order = WHEEL_ORDER.filter((p) => available.has(p));
  if (!order.length) return null;
  if (key === "Home") return order[0] === from ? null : order[0];
  if (key === "End") return order[order.length - 1] === from ? null : order[order.length - 1];
  const dir = ARROW[key];
  if (!dir) return null;
  // Outwards from a sector there's nothing: stay.
  if (from !== "center" && dir === from) return null;
  const spatial: WheelPosition = from === "center" ? dir : dir === OPPOSITE[from] ? "center" : dir;
  if (available.has(spatial)) return spatial;
  const i = order.indexOf(from);
  if (i < 0) return order[0];
  if (order.length < 2) return null;
  const step = key === "ArrowUp" || key === "ArrowLeft" ? -1 : 1;
  return order[(i + step + order.length) % order.length];
}

/* ── unread ──────────────────────────────────────────────────── */

/**
 * Where unread counts show. With the wheel closed its actions can't be seen,
 * so the dock's Plus carries their total; open, each action shows its own and
 * the Plus shows none. One count, from the action itself, never a second one.
 */
export function wheelBadges<T extends { unread?: number }>(open: boolean, actions: readonly T[]): { plus: number; action: (a: T) => number } {
  const total = actions.reduce((n, a) => n + Math.max(0, a.unread ?? 0), 0);
  return { plus: open ? 0 : total, action: (a) => (open ? Math.max(0, a.unread ?? 0) : 0) };
}

/** A count as a badge shows it. */
export const badgeText = (n: number) => (n > 9 ? "9+" : String(n));

/* ── choreography ────────────────────────────────────────────── */

export interface Spring {
  stiffness: number;
  damping: number;
  mass: number;
}

export interface Choreography {
  /** The wheel rising from the Plus and settling into place. */
  rise: Spring;
  /** The central button settling into the middle. */
  hub: Spring & { delay: number };
  /** The arms of the X drawing themselves out from the centre. */
  dividers: { delay: number; duration: number; stagger: number };
  /** The rim's highlight coming up. */
  rim: { delay: number; duration: number };
  /** Icons and labels, last. */
  content: { delay: number; duration: number };
  /** Starting turn, in degrees, unwound as it rises. */
  turn: number;
  /** Starting size, as a share of the full wheel: about the Plus. */
  from: number;
  /** When everything has arrived, in seconds: the target the parts add up to. */
  total: number;
}

/**
 * Opening: a press on the Plus (0–100 ms), the wheel emerging from it
 * (100–250), expanding to full size as its arms draw out and the centre
 * settles (250–400), then the icons and labels (400–500). Times are targets,
 * not waits: everything starts on the press, and the wheel is usable at once.
 * A phone runs a little quicker.
 */
export const OPEN: Record<"desktop" | "phone", Choreography> = {
  desktop: {
    rise: { stiffness: 220, damping: 24, mass: 0.9 },
    hub: { stiffness: 520, damping: 30, mass: 0.7, delay: 0.1 },
    dividers: { delay: 0.14, duration: 0.24, stagger: 0.025 },
    rim: { delay: 0.1, duration: 0.3 },
    content: { delay: 0.28, duration: 0.22 },
    turn: -18,
    from: 0.16,
    total: 0.5,
  },
  phone: {
    rise: { stiffness: 300, damping: 27, mass: 0.8 },
    hub: { stiffness: 560, damping: 32, mass: 0.7, delay: 0.08 },
    dividers: { delay: 0.11, duration: 0.2, stagger: 0.02 },
    rim: { delay: 0.08, duration: 0.24 },
    content: { delay: 0.22, duration: 0.18 },
    turn: -14,
    from: 0.18,
    total: 0.4,
  },
};

/**
 * Closing reverses it, quicker: the icons and labels go first, the arms draw
 * back, then the wheel contracts into the Plus without overshooting.
 */
export const CLOSE = {
  content: { duration: 0.08 },
  dividers: { duration: 0.12 },
  hub: { duration: 0.14 },
  /** Over-damped, so it lands in the Plus without bouncing. */
  fall: { stiffness: 520, damping: 44, mass: 0.7 },
  /** The wheel fades over the end of its fall. */
  fade: { delay: 0.06, duration: 0.16 },
} as const;

/** With reduced motion: a short fade, no size, turn or travel. */
export const REDUCED_FADE = 0.14;

/** How bouncy a spring is: 1 settles without overshoot, below it swings past first. */
export function dampingRatio(s: Spring): number {
  return s.damping / (2 * Math.sqrt(s.stiffness * s.mass));
}

/** How far past its target an under-damped spring swings, as a share of the distance (0 for 1 and above). */
export function overshoot(s: Spring): number {
  const z = dampingRatio(s);
  if (z >= 1) return 0;
  return Math.exp((-z * Math.PI) / Math.sqrt(1 - z * z));
}

/** Seconds until a spring stays within about 2% of its target. */
export function settleTime(s: Spring): number {
  const z = dampingRatio(s);
  const wn = Math.sqrt(s.stiffness / s.mass);
  if (z < 1) return 4 / (z * wn);
  if (z === 1) return 5.83 / wn;
  // Over-damped: the slower of its two decays sets the pace.
  return 4 / (wn * (z - Math.sqrt(z * z - 1)));
}

/** When the last part of an opening has arrived, in seconds. */
export function openingEnds(c: Choreography): number {
  const dividers = c.dividers.delay + c.dividers.stagger * (DIVIDER_ANGLES.length - 1) + c.dividers.duration;
  return Math.max(settleTime(c.rise), c.hub.delay + settleTime(c.hub), dividers, c.rim.delay + c.rim.duration, c.content.delay + c.content.duration);
}
