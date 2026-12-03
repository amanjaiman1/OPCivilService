/* ════════════════════════════════════════════════════════════════
   THE DOCK'S CENTRAL CONTROL, THE CROWN — the pure parts
   The dock's main control says what it's for. A dark glass orb rises
   out of the capsule carrying a small copy of the command wheel it opens
   (a pen inside a ring cut by the same X), and a glass nameplate under
   it says what pressing it does: "Log today", "Logged" once today has an
   entry, "Close" while the wheel is open. Its look and motion are in
   components/layout/dock-today.tsx; this holds what they're built from:
   the day's state, the words and the name, which controls the dock has,
   the ring's geometry and the timings.

   While today's entry is missing, the ring invites: a comet of light
   sweeps it twice, the pen writes its line, a ripple goes out. It plays
   on arriving at a page and stops well inside five seconds (WCAG 2.2.2,
   Pause, Stop, Hide), then rests with a dot parked on the ring. When
   today's entry appears, the ring closes once, segment by segment, a
   check settles on it, a reflection crosses the nameplate and its words
   become "Logged". With reduced motion every state is still.
   ════════════════════════════════════════════════════════════════ */

/** Today's entry, as the button shows it. `unknown` until the store has loaded. */
export type TodayState = "unknown" | "waiting" | "done";

export function todayState(hydrated: boolean, logged: boolean): TodayState {
  if (!hydrated) return "unknown";
  return logged ? "done" : "waiting";
}

/** The words on the nameplate while today has no entry (and before the account has loaded). */
export const TODAY_LABEL = "Log today";
/** The words once today has a journal entry. Only that: not that every target was met. */
export const LOGGED_LABEL = "Logged";
/** The words while the wheel is open: pressing it closes the wheel. */
export const CLOSE_LABEL = "Close";

/** Which words the nameplate shows. */
export function todayLabel(open: boolean, state: TodayState): string {
  if (open) return CLOSE_LABEL;
  return state === "done" ? LOGGED_LABEL : TODAY_LABEL;
}

/**
 * The button's accessible name: it starts with the words on screen (WCAG
 * 2.5.3), then says how today stands, then anything waiting in the wheel.
 * Logged, it still says the quick actions are there: pressing it opens
 * the wheel as before.
 */
export function todayButtonName({ open, state, waiting = [] }: { open: boolean; state: TodayState; waiting?: readonly string[] }): string {
  if (open) return `${CLOSE_LABEL} quick actions`;
  const head =
    state === "done"
      ? `${LOGGED_LABEL}, today's entry is saved. Open quick actions`
      : state === "waiting"
        ? `${TODAY_LABEL}, nothing logged yet`
        : TODAY_LABEL;
  return [head, ...waiting].join(". ");
}

/* ── which controls the dock has ─────────────────────────────── */

export type DockControl = "home" | "crown" | "plus" | "note";

export interface DockLayout {
  /** In order, left to right. The middle is the Crown when the wheel's centre is Daily Capture, else the plain Plus. */
  controls: DockControl[];
  /** Space-separated, for `data-layout` on the dock and `data-quick-actions-dock` on <html>. */
  key: string;
  /** One control: the capsule is drawn round it alone. */
  single: boolean;
  /** The Crown is there: its orb stands above the capsule. */
  crown: boolean;
}

/**
 * The dock for what this account has: Home, the wheel's button and
 * Personal note, each only when the account may use it, with no space
 * kept for what it can't. The wheel's button is the Crown when the wheel
 * opens Daily Capture at its centre, and the plain Plus otherwise (an
 * account without Daily Capture: its wheel holds only the other actions).
 */
export function dockLayout({ home, wheel, capture, note }: { home: boolean; wheel: boolean; capture: boolean; note: boolean }): DockLayout {
  const controls: DockControl[] = [];
  if (home) controls.push("home");
  if (wheel) controls.push(capture ? "crown" : "plus");
  if (note) controls.push("note");
  return { controls, key: controls.join(" "), single: controls.length === 1, crown: controls.includes("crown") };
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
 * from twelve o'clock, and the check settles. As the check lands, one
 * reflection crosses the nameplate, and halfway across it the words become
 * "Logged". About 1.5 s in all, then nothing moves.
 */
export const CLOSE_RING = {
  delay: 0.3,
  stagger: 0.09,
  draw: 0.3,
  check: { delay: 0.72, duration: 0.42 },
  plate: { delay: 0.86, duration: 0.56 },
  label: { delay: 1.08, duration: 0.3 },
} as const;

/** When the last part of the ring closing has settled, in seconds. */
export function closeRingEnds(): number {
  const arcs = CLOSE_RING.delay + (ARC_CENTRES.length - 1) * CLOSE_RING.stagger + CLOSE_RING.draw;
  return Math.max(arcs, CLOSE_RING.check.delay + CLOSE_RING.check.duration, CLOSE_RING.plate.delay + CLOSE_RING.plate.duration, CLOSE_RING.label.delay + CLOSE_RING.label.duration);
}

/** How long a state must have held before a change to `done` is celebrated: not the store loading. */
export const CELEBRATE_AFTER_MS = 1200;

/** Whether a change of state is the day being logged just now, worth closing the ring for. */
export function closesRing(from: { state: TodayState; since: number; account: string } | null, to: { state: TodayState; at: number; account: string }): boolean {
  return Boolean(from && from.account === to.account && from.state === "waiting" && to.state === "done" && to.at - from.since >= CELEBRATE_AFTER_MS);
}
