"use client";

import { motion } from "framer-motion";
import type { Motif as MotifId } from "@/lib/walkthroughs/lumen";
import type { Visual } from "@/lib/walkthroughs/types";
import { EASE_OUT } from "@/components/tour/kit";
import { Motif } from "./motifs";
import { Visualization } from "./stage";

/* ════════════════════════════════════════════════════════════════
   PROJECT LUMEN — the moment of arrival
   No confetti. Each lesson ends on its own picture arriving: the path
   reaching its milestone, the target struck, the ring closing, the days
   settling into a rhythm. After a practice, it's the student's own work
   that's drawn: their plan as a path, their mock as an insight, their
   night across the sky.
   ════════════════════════════════════════════════════════════════ */

export function Completion({ motif, visual, signature, reduce, speed }: { motif: MotifId; visual?: Visual; signature?: string; reduce: boolean; speed: number }) {
  return (
    <div className="mx-auto flex w-full max-w-xl flex-col items-center gap-5 py-2">
      {visual ? (
        <Visualization visual={visual} reduce={reduce} speed={speed} />
      ) : (
        <motion.div className="w-full max-w-[22rem] lg:max-w-[27rem]" initial={reduce ? false : { opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.6, ease: EASE_OUT }}>
          <Motif id={motif} play={!reduce} complete />
        </motion.div>
      )}
      {signature && (
        <motion.p
          className="text-center font-display text-[1.35rem] font-bold tracking-tightest text-paper sm:text-[1.6rem]"
          initial={reduce ? false : { opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: reduce ? 0 : 1 / speed, duration: 0.5, ease: EASE_OUT }}
        >
          {signature}
        </motion.p>
      )}
    </div>
  );
}
