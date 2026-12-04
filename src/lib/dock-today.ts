/* ════════════════════════════════════════════════════════════════
   THE DOCK'S CENTRAL CONTROL, THE CROWN — the pure parts
   The dock's main control says what it's for. A dark glass orb rises
   out of the capsule carrying the pen inside a ring of four arcs, and a
   glass nameplate under it says what pressing it does. Since Project
   ONE, pressing it opens Daily Capture ("Your day") at once: "Add
   entry", "Update today" once today's journal has an entry, "Continue
   entry" while an unfinished draft waits. The command wheel opens from
   its own quick-actions button beside the dock. Its look and motion are
   in components/layout/dock-today.tsx; this holds what they're built
   from: the day's state, the words and the names, which controls the
   dock has, the ring's geometry and the timings.

   While today's entry is missing, the ring invites: a comet of light
   sweeps it twice, the pen writes its line, a ripple goes out. It plays
   on arriving at a page and stops well inside five seconds (WCAG 2.2.2,
   Pause, Stop, Hide), then rests with a dot parked on the ring. When
   today's entry appears, the ring closes once, segment by segment, a
   check settles on it, a reflection crosses the nameplate and its words
   become "Update today". With reduced motion every state is still.
   ════════════════════════════════════════════════════════════════ */

/** Today's entry, as the button shows it. `unknown` until the store has loaded. */
export type TodayState = "unknown" | "waiting" | "done";

export function todayState(hydrated: boolean, logged: boolean): TodayState {
  if (!hydrated) return "unknown";
  return logged ? "done" : "waiting";
}

/* ── Project ONE: the Crown opens Daily Capture itself ──────────
   The Crown used to say "Log today" and open the command wheel, so the
   one button a beginner was sure about did something else. It now opens
   Daily Capture ("Your day") in one press, and says what that press
   finds: a new entry, today's entry to update, or a draft to continue.
   The wheel has a button of its own beside the dock (quick actions). */

/** The nameplate when nothing is waiting: pressing it starts the day's entry. */
export const ADD_LABEL = "Add entry";
/** Today's journal already has an entry. It says there is something to update, not that the day is complete. */
export const UPDATE_LABEL = "Update today";
/** An unfinished draft is kept in this tab: pressing it opens that day with the draft restored. */
export const CONTINUE_LABEL = "Continue entry";
/** Every word the nameplate can show, in one place on it, so the plate never changes size. */
export const ENTRY_LABELS = [ADD_LABEL, UPDATE_LABEL, CONTINUE_LABEL] as const;
export type EntryLabel = (typeof ENTRY_LABELS)[number];

/** What the Crown's press will open, as its words say it. */
export function entryLabel(state: TodayState, draft: boolean): EntryLabel {
  if (draft) return CONTINUE_LABEL;
  return state === "done" ? UPDATE_LABEL : ADD_LABEL;
}

/**
 * The Crown's accessible name: it starts with the words on screen (WCAG
 * 2.5.3), then says what the press finds. "Update today" only says that
 * today's journal has an entry; it never claims the day is complete.
 */
export function entryButtonName({ state, draft, draftDay }: { state: TodayState; draft: boolean; draftDay?: string | null }): string {
  if (draft) return `${CONTINUE_LABEL}. Your unfinished entry${draftDay ? ` for ${draftDay}` : ""} is kept on this device`;
  if (state === "done") return `${UPDATE_LABEL}. Today's journal has an entry; open your day to add to it`;
  if (state === "waiting") return `${ADD_LABEL}. Nothing recorded in today's journal yet`;
  return ADD_LABEL;
}

/** The quick-actions button's name: what it opens, then anything waiting in the wheel (Help's answers). */
export function quickActionsName({ open, waiting = [] }: { open: boolean; waiting?: readonly string[] }): string {
  if (open) return "Close quick actions";
  return ["Quick actions", ...waiting].join(". ");
}

/* ── the words before Project ONE ────────────────────────────────
   Kept because Discover's demonstration of The Next Chapter (#86 to
   #111) shows the dock as that release shipped it: the Crown said "Log
   today", "Logged" or "Close" and opened the wheel. The app's own dock no
   longer uses them. */

/** The words on the nameplate while today had no entry, in The Next Chapter. */
export const TODAY_LABEL = "Log today";
/** The words once today had a journal entry, in The Next Chapter. */
export const LOGGED_LABEL = "Logged";
/** The words while the wheel was open, in The Next Chapter. */
export const CLOSE_LABEL = "Close";
export const LEGACY_LABELS = [TODAY_LABEL, LOGGED_LABEL, CLOSE_LABEL] as const;

/** Which words The Next Chapter's nameplate showed. */
export function todayLabel(open: boolean, state: TodayState): string {
  if (open) return CLOSE_LABEL;
  return state === "done" ? LOGGED_LABEL : TODAY_LABEL;
}

/* ── which controls the dock has ─────────────────────────────── */

export type DockControl = "home" | "crown" | "plus" | "note";

export interface DockLayout {
  /** In order, left to right. The middle is the Crown when the account has Daily Capture, else the plain Plus. */
  controls: DockControl[];
  /** Space-separated, for `data-layout` on the dock and `data-quick-actions-dock` on <html>. */
  key: string;
  /** One control: the capsule is drawn round it alone. */
  single: boolean;
  /** The Crown is there: its orb stands above the capsule. */
  crown: boolean;
  /**
   * The quick-actions button beside the capsule, on its left (Focus's
   * minimized session sits on its right): with the Crown, it opens the
   * wheel. Without the Crown, the plain Plus in the capsule does.
   */
  quick: boolean;
}

/**
 * The dock for what this account has: Home, the Crown and Personal note,
 * each only when the account may use it, with no space kept for what it
 * can't. The Crown opens Daily Capture; the wheel then has its own button
 * beside the dock. An account without Daily Capture keeps the plain Plus,
 * which opens the wheel with whatever else it holds.
 */
export function dockLayout({ home, wheel, capture, note }: { home: boolean; wheel: boolean; capture: boolean; note: boolean }): DockLayout {
  const controls: DockControl[] = [];
  if (home) controls.push("home");
  if (capture) controls.push("crown");
  else if (wheel) controls.push("plus");
  if (note) controls.push("note");
  const crown = controls.includes("crown");
  return { controls, key: [...controls, ...(crown && wheel ? ["quick"] : [])].join(" "), single: controls.length === 1, crown, quick: crown && wheel };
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
 * "Update today". About 1.5 s in all, then nothing moves.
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
