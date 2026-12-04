import { AudioLines, MessageCircleQuestion, NotebookText, PenLine, Plus, Timer, type LucideIcon } from "lucide-react";
import type { FeatureKey } from "./features";
import { WHEEL_ORDER, type WheelPosition } from "./radial-wheel";

/* ════════════════════════════════════════════════════════════════
   THE RADIAL COMMAND WHEEL — its actions
   What each position on the wheel holds. The centre adds the day's
   entry (Daily Capture, "Your day"), the top sector opens My day (the
   Daily Journal's browsing pages), the right sector opens Focus Mode,
   the left sector opens Project Echo, and the bottom sector opens Help
   & feedback.

   An action is defined once here, as data. What it does in the app
   (whether it's available right now, what it runs, what it has
   waiting) is bound by useRadialActions
   (components/layout/use-radial-actions.ts). To add one: define it,
   put it in a free position, and bind it. The wheel's geometry and
   motion take any position as it comes.
   ════════════════════════════════════════════════════════════════ */

export type RadialActionId = "capture" | "day" | "help" | "focus" | "echo";

export interface RadialActionDefinition {
  id: RadialActionId;
  /** What the action shows under (or, at the centre, beside) its icon. Always visible: nothing relies on a tooltip. */
  label: string;
  /** Its accessible name, unless the binding has something more specific to say. */
  ariaLabel: string;
  icon: LucideIcon;
  /** The feature the account must have (lib/features.ts). None: anyone who has the wheel. */
  feature?: FeatureKey;
  /** A shortcut that does the same from anywhere, announced with it (aria-keyshortcuts). */
  shortcut?: string;
}

/**
 * The centre: Daily Capture, the whole day's entry. It says so in words
 * ("Add entry") under a plus, so it never depends on a tooltip.
 */
export const CAPTURE_ACTION = {
  id: "capture",
  label: "Add entry",
  ariaLabel: "Add entry",
  icon: Plus,
  feature: "journal",
  shortcut: "Alt+N",
} as const satisfies RadialActionDefinition;

/** The top sector: My day, the Daily Journal's browsing pages (entries, topics, analysis). */
export const DAY_ACTION = {
  id: "day",
  label: "My day",
  ariaLabel: "My day — Daily Journal",
  icon: NotebookText,
  feature: "journal",
} as const satisfies RadialActionDefinition;

/** The bottom sector: the Help & feedback panel. */
export const HELP_ACTION = {
  id: "help",
  label: "Help",
  ariaLabel: "Help & feedback",
  icon: MessageCircleQuestion,
} as const satisfies RadialActionDefinition;

/** The right sector: Focus Mode, the study-session timer (components/focus). */
export const FOCUS_ACTION = {
  id: "focus",
  label: "Focus",
  ariaLabel: "Focus Mode",
  icon: Timer,
  feature: "focus",
} as const satisfies RadialActionDefinition;

/**
 * The left sector: Project Echo, data entry by voice or typing
 * (components/echo). With Daily Capture it opens Your day with Echo in
 * front; without it, Echo's own workspace. Opening it never starts the
 * microphone or a download.
 */
export const ECHO_ACTION = {
  id: "echo",
  label: "Echo",
  ariaLabel: "Echo — Voice data entry",
  icon: AudioLines,
  feature: "echo",
} as const satisfies RadialActionDefinition;

/** A position nothing holds: part of the wheel's shape, never a control. */
export const RESERVED = null;

/** What holds each position on the wheel. */
export const WHEEL_LAYOUT: Readonly<Record<WheelPosition, RadialActionDefinition | typeof RESERVED>> = {
  center: CAPTURE_ACTION,
  top: DAY_ACTION,
  right: FOCUS_ACTION,
  bottom: HELP_ACTION,
  left: ECHO_ACTION,
};

/**
 * The wheel as The Next Chapter (#86 to #111) shipped it: the centre was
 * "Log entry" with the pen, and the top was kept for later. That
 * release's own demonstration of the dock draws it, so it shows what the
 * release shipped.
 */
export const NEXT_CHAPTER_WHEEL: Readonly<Record<WheelPosition, (Pick<RadialActionDefinition, "label" | "ariaLabel" | "icon"> & { id: Exclude<RadialActionId, "day"> }) | null>> = {
  center: { id: "capture", label: "Log entry", ariaLabel: "Log entry", icon: PenLine },
  top: null,
  right: FOCUS_ACTION,
  bottom: HELP_ACTION,
  left: ECHO_ACTION,
};

/** The positions nothing holds. */
export function reservedPositions(layout: Readonly<Record<WheelPosition, RadialActionDefinition | null>> = WHEEL_LAYOUT): WheelPosition[] {
  return WHEEL_ORDER.filter((p) => layout[p] === RESERVED);
}

/** An action in the app as it is now. */
export interface RadialActionBinding {
  /** Offered right now: the account has it and it can open. */
  available: boolean;
  run: () => void;
  /** Its accessible name now, when there's more to say than the definition's (something waiting, say). */
  ariaLabel?: string;
  /** What it has waiting, shown as a count. */
  unread?: number;
  /** Something it has going (a Focus session): a small dot, never a count, so it can't be read as one. */
  indicator?: "on" | "paused" | null;
  /** Starts loading what it opens, when the pointer or focus reaches the quick-actions button. */
  prepare?: () => void;
  /** For tests to find it by. */
  testId?: string;
}

export type RadialActionBindings = Readonly<Record<RadialActionId, RadialActionBinding>>;

/** An action at its position, ready to draw. */
export interface PlacedRadialAction extends RadialActionDefinition {
  position: WheelPosition;
  run: () => void;
  ariaLabel: string;
  unread: number;
  indicator: "on" | "paused" | null;
  prepare?: () => void;
  testId?: string;
}

/**
 * The wheel as it stands for an account: each action it may use and that's
 * available now, at its position, in focus order. Free positions, and
 * positions whose action isn't available, are left out, so the wheel draws
 * them empty and nothing can focus them.
 */
export function placeActions(
  bindings: RadialActionBindings,
  has: (feature: FeatureKey) => boolean,
  layout: Readonly<Record<WheelPosition, RadialActionDefinition | null>> = WHEEL_LAYOUT,
): PlacedRadialAction[] {
  const placed: PlacedRadialAction[] = [];
  for (const position of WHEEL_ORDER) {
    const def = layout[position];
    if (!def) continue;
    const bound = bindings[def.id];
    if (!bound?.available || (def.feature && !has(def.feature))) continue;
    placed.push({
      ...def,
      position,
      run: bound.run,
      ariaLabel: bound.ariaLabel ?? def.ariaLabel,
      unread: Math.max(0, bound.unread ?? 0),
      indicator: bound.indicator ?? null,
      prepare: bound.prepare,
      testId: bound.testId,
    });
  }
  return placed;
}
