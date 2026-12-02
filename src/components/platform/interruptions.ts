/* ════════════════════════════════════════════════════════════════
   INTERRUPTIONS
   The things that appear without being asked for (the review invitation
   and Popup Studio's campaigns) note when they last did, in this tab, so
   neither follows the other straight away: an ordinary popup waits ten
   minutes after the invitation (lib/popups/delivery.ts), and the
   invitation waits for a popup the same way.
   ════════════════════════════════════════════════════════════════ */

let last = 0;

export function noteInterruption(): void {
  last = Date.now();
}

export function lastInterruptionAt(): number {
  return last;
}

/** Another interruption within `ms`. */
export function interruptedWithin(ms: number): boolean {
  return Date.now() - last < ms;
}
