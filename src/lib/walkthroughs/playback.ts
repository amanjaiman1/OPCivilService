/* ════════════════════════════════════════════════════════════════
   INTERACTIVE WALKTHROUGHS — playback timing
   How fast a walkthrough plays, and how long each kind of step stays
   before it moves on by itself. Times are at 1×; the player divides
   them by the chosen speed, so the default half speed doubles them.
   Every step moves on by itself, and the last one closes the
   walkthrough, unless it's paused. With reduced motion nothing moves
   on or closes by itself; the person steps with Next. Pure, so the
   rules are testable apart from the player.
   ════════════════════════════════════════════════════════════════ */

/** The speeds the player's control steps through, in order. */
export const PLAYBACK_SPEEDS = [0.5, 1, 1.5, 2] as const;
export type PlaybackSpeed = (typeof PLAYBACK_SPEEDS)[number];

/** Half speed by default, so each value can be followed as it's filled in. */
export const DEFAULT_SPEED: PlaybackSpeed = 0.5;

/** The next speed the control offers, wrapping round to the slowest. */
export function nextSpeed(speed: number): PlaybackSpeed {
  const i = PLAYBACK_SPEEDS.indexOf(speed as PlaybackSpeed);
  return PLAYBACK_SPEEDS[(i + 1) % PLAYBACK_SPEEDS.length];
}

/**
 * How the connected-ecosystem reveal's connections arrive, in seconds at 1×
 * (components/walkthrough/player/ecosystem.tsx): each one starts `gap` after
 * the one before, slides in over `duration`, and a pulse of light runs across
 * it, `pulseDelay` after it starts, for `pulse`.
 */
export const REVEAL_ROW = { first: 0.25, gap: 0.14, duration: 0.5, pulseDelay: 0.1, pulse: 0.9 } as const;

/** Reading time on the reveal, in seconds at 1×: a moment to take it in, then each connection. */
const READ_BASE = 2;
const READ_PER_CONNECTION = 1.5;

/**
 * How long the connected-ecosystem reveal stays before moving on, in ms at 1×:
 * until its last connection has arrived, then time to read every one.
 */
export function revealDwellMs(connections: number): number {
  const n = Math.max(0, connections);
  const arrived = REVEAL_ROW.first + Math.max(0, n - 1) * REVEAL_ROW.gap + REVEAL_ROW.pulseDelay + REVEAL_ROW.pulse;
  return Math.round((arrived + READ_BASE + READ_PER_CONNECTION * n) * 1000);
}

/** How long the closing step stays, counting down, before the walkthrough closes itself, in ms at 1×. */
export const FINALE_HOLD_MS = 6000;

/** Real milliseconds for a time given at 1×, at a speed. */
export function atSpeed(ms: number, speed: number): number {
  return ms / (speed > 0 ? speed : DEFAULT_SPEED);
}
