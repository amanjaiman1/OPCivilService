import { AudioLines, MessageCircleQuestion, PenLine, Timer, type LucideIcon } from "lucide-react";
import type { FeatureKey } from "./features";
import { WHEEL_ORDER, type WheelPosition } from "./radial-wheel";

/* ════════════════════════════════════════════════════════════════
   THE RADIAL COMMAND WHEEL — its actions
   What each position on the wheel holds. The centre logs an entry
   (Daily Capture), the right sector opens Focus Mode, the left sector
   opens Project Echo's workspace, the bottom sector opens Help &
   feedback, and the top sector is reserved: drawn as part of the
   wheel, never a control.

   An action is defined once here, as data. What it does in the app
   (whether it's available right now, what it runs, what it has
   waiting) is bound by useRadialActions
   (components/layout/use-radial-actions.ts). To add one: define it,
   put it in a reserved position, and bind it. The wheel's geometry and
   motion take any position as it comes.
   ════════════════════════════════════════════════════════════════ */

export type RadialActionId = "capture" | "help" | "focus" | "echo";

export interface RadialActionDefinition {
  id: RadialActionId;
  /** What an outer sector shows under its icon. The centre shows its icon only, and this is its tooltip. */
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
 * The centre: the Daily Capture form, for a whole day's entry. Its pen is
 * the one on the dock's "Log today" button, which the wheel rises out of.
 */
export const CAPTURE_ACTION = {
  id: "capture",
  label: "Log entry",
  ariaLabel: "Log entry",
  icon: PenLine,
  feature: "journal",
  shortcut: "Alt+N",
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
 * (components/echo). Opening it never starts the microphone or a download.
 */
export const ECHO_ACTION = {
  id: "echo",
  label: "Echo",
  ariaLabel: "Echo — Voice data entry",
  icon: AudioLines,
  feature: "echo",
} as const satisfies RadialActionDefinition;

/** A position nothing holds yet: part of the wheel's shape, never a control. */
export const RESERVED = null;

/** What holds each position on the wheel. */
export const WHEEL_LAYOUT: Readonly<Record<WheelPosition, RadialActionDefinition | typeof RESERVED>> = {
  center: CAPTURE_ACTION,
  // Kept for later.
  top: RESERVED,
  right: FOCUS_ACTION,
  bottom: HELP_ACTION,
  left: ECHO_ACTION,
};

/** The positions nothing holds yet. */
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
  /** Starts loading what it opens, when the pointer or focus reaches the Plus. */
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
 * available now, at its position, in focus order. Reserved positions, and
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
