/* ════════════════════════════════════════════════════════════════
   THE DOCK'S "LOG TODAY" BUTTON — the pure parts
   The dock's main control says what it's for: "Log today", beside a
   small copy of the command wheel it opens (a raised centre with a pen,
   inside a ring cut by the same X). Its look and motion are in
   components/layout/dock-today.tsx; this holds what they're built from:
   the day's state, the button's name, the ring's geometry and the
   timings.

   While today's entry is missing, the ring invites: a comet of light
   sweeps it twice, the pen writes its line, a ripple goes out. It plays
   on arriving at a page and stops well inside five seconds (WCAG 2.2.2,
   Pause, Stop, Hide), then rests with a dot parked on the ring. When
   today's entry appears, the ring closes once, segment by segment, and
   a check settles on it. With reduced motion every state is still.
   ════════════════════════════════════════════════════════════════ */

/** Today's entry, as the button shows it. `unknown` until the store has loaded. */
export type TodayState = "unknown" | "waiting" | "done";

export function todayState(hydrated: boolean, logged: boolean): TodayState {
  if (!hydrated) return "unknown";
  return logged ? "done" : "waiting";
}

/** The words on the button. */
export const TODAY_LABEL = "Log today";
/** The words on it while the wheel is open: it closes the wheel. */
export const CLOSE_LABEL = "Close";

/**
 * The button's accessible name: it starts with the words on screen (WCAG
 * 2.5.3), then says how today stands, then anything waiting in the wheel.
 */
export function todayButtonName({ open, state, waiting = [] }: { open: boolean; state: TodayState; waiting?: readonly string[] }): string {
  if (open) return `${CLOSE_LABEL} quick actions`;
  const status = state === "done" ? "already logged" : state === "waiting" ? "nothing logged yet" : null;
  return [status ? `${TODAY_LABEL}, ${status}` : TODAY_LABEL, ...waiting].join(". ");
}

/* ── the ring ─────────────────────────────────────────────────── */

/**
 * In the ring's own units: a 40 × 40 box centred on 0,0. The ring is four
 * arcs, one per sector of the wheel (top, right, bottom, left), with the
 * X's arms as the gaps between them, on the diagonals.
 */
export const RING = {
  box: 40,
  /** The ring's centre line. */
  r: 18.25,
  /** How far each arc reaches either side of its sector's middle, in degrees. The gaps are 2 × (45 − half). */
  half: 38,
  /** The ring's width. */
  width: 1.8,
} as const;

/** The middle of each arc, clockwise from 12 o'clock: the wheel's top, right, bottom and left sectors. */
export const ARC_CENTRES = [0, 90, 180, 270] as const;

const round = (n: number) => Math.round(n * 1000) / 1000 + 0;

/** A point on a circle of radius `r`, `deg` clockwise from 12 o'clock (y points down, as on screen). */
export function onRing(deg: number, r: number = RING.r): { x: number; y: number } {
  const rad = (deg * Math.PI) / 180;
  return { x: round(r * Math.sin(rad)), y: round(-r * Math.cos(rad)) };
}

/** The four arcs as SVG path data, each drawn clockwise, top first. */
export function ringArcs(r: number = RING.r, half: number = RING.half): string[] {
  return ARC_CENTRES.map((c) => {
    const a = onRing(c - half, r);
    const b = onRing(c + half, r);
    return `M${a.x} ${a.y}A${r} ${r} 0 0 1 ${b.x} ${b.y}`;
  });
}

/**
 * The arcs as a mask image, so the comet of light only lights the ring
 * itself and jumps the X's gaps, exactly where the drawn ring has them.
 */
export function ringMask(r: number = RING.r, half: number = RING.half, width: number = RING.width + 0.8): string {
  const h = RING.box / 2;
  const paths = ringArcs(r, half)
    .map((d) => `<path d='${d}' fill='none' stroke='white' stroke-width='${width}'/>`)
    .join("");
  return `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='${-h} ${-h} ${RING.box} ${RING.box}'>${paths}</svg>`)}")`;
}

/* ── timings, in seconds ─────────────────────────────────────── */

/**
 * The invitation on arriving at a page: a short wait so the page settles
 * first, then two sweeps of the comet, the pen writing, one ripple.
 */
export const INVITE = { delay: 0.45, duration: 3.6 } as const;

/** WCAG 2.2.2: moving content that starts by itself must stop within five seconds. */
export const MOTION_LIMIT = 5;

/**
 * The ring closing once today is logged: a moment for the eye to come back
 * from the form that just closed, then each arc draws in turn, clockwise
 * from twelve o'clock, and the check settles. About 1.1 s in all.
 */
export const CLOSE_RING = { delay: 0.3, stagger: 0.09, draw: 0.3, check: { delay: 0.72, duration: 0.42 } } as const;

/** How long a state must have held before a change to `done` is celebrated: not the store loading. */
export const CELEBRATE_AFTER_MS = 1200;

/** Whether a change of state is the day being logged just now, worth closing the ring for. */
export function closesRing(from: { state: TodayState; since: number; account: string } | null, to: { state: TodayState; at: number; account: string }): boolean {
  return Boolean(from && from.account === to.account && from.state === "waiting" && to.state === "done" && to.at - from.since >= CELEBRATE_AFTER_MS);
}
