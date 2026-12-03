import type { MotionProps } from "framer-motion";

/* ════════════════════════════════════════════════════════════════
   PROJECT FLOW — one motion language for Echo and Focus
   Starting points, not delays: nothing waits for an animation, and
   an operation never finishes later because something is moving.
   Everything animates transform and opacity only. The app shell's
   MotionConfig (reducedMotion="user") turns the transforms off for
   anyone who asks for less motion; the opacity still settles.

     small   160 ms  a press, a chip, a check
     card    210 ms  a card appearing or being selected
     stage   280 ms  Tell → Review → Done, Choose → Focus → Accomplish
     open    340 ms  a workspace opening (the Modal's own)

   Only `motion` and `AnimatePresence` from framer-motion, as the rest
   of the app uses: reaching for more of its parts from a lazily loaded
   chunk costs every page a few kilobytes (components/tour/kit.tsx).
   ════════════════════════════════════════════════════════════════ */

export const FLOW_EASE = [0.22, 1, 0.36, 1] as const;

export const FLOW_MS = { small: 160, card: 210, stage: 280, open: 340 } as const;

/** A stage arriving: it rises a few pixels into place as it fades in. */
export function stageEnter(): MotionProps {
  return {
    initial: { opacity: 0, y: 10 },
    animate: { opacity: 1, y: 0 },
    transition: { duration: FLOW_MS.stage / 1000, ease: FLOW_EASE },
  };
}

/** Cards in a list arriving one after another: 40 ms apart, the sixth and later together. */
export function cardEnter(index: number): MotionProps {
  return {
    initial: { opacity: 0, y: 8 },
    animate: { opacity: 1, y: 0 },
    transition: { duration: FLOW_MS.card / 1000, ease: FLOW_EASE, delay: Math.min(index, 5) * 0.04 },
  };
}

/** Something small appearing in place: a message, a check. */
export function popIn(): MotionProps {
  return {
    initial: { opacity: 0, scale: 0.96 },
    animate: { opacity: 1, scale: 1 },
    transition: { duration: FLOW_MS.small / 1000, ease: FLOW_EASE },
  };
}
