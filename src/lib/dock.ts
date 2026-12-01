/* ════════════════════════════════════════════════════════════════
   THE QUICK ACTIONS DOCK, AS RULES
   What the dock's buttons are called and when the lens moves, shared by
   the web dock (components/layout/bottom-nav.tsx) and the native one, so
   both say and do the same thing. No DOM, no React.
   ════════════════════════════════════════════════════════════════ */

/** The Help & feedback button's name, with the answers waiting for the person. */
export function helpButtonLabel(unseen: number): string {
  if (!unseen) return "Help & feedback";
  return `Help & feedback: the team answered ${unseen === 1 ? "a message" : `${unseen} messages`}`;
}

/** The count on the Help button: nothing at zero, and never more than "9+". */
export function helpBadgeText(unseen: number): string | null {
  if (unseen <= 0) return null;
  return unseen > 9 ? "9+" : String(unseen);
}

export type LensSide = "home" | "help";

/**
 * How far the lens travels to a side, as a fraction-plus-pixels of the
 * dock's width: `calc((100% + centreWidth) / ±4)` in bottom-nav.module.css.
 */
export function lensOffset(side: LensSide | null, dockWidth: number, centreWidth: number): number {
  if (!side) return 0;
  const reach = (dockWidth + centreWidth) / 4;
  return side === "home" ? -reach : reach;
}
