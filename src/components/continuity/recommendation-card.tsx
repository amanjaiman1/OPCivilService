"use client";

import { useId, useState } from "react";
import { ArrowRight, CalendarRange, Check, ChevronDown, Compass, History, Map as MapIcon, MessageCircleQuestion, PenLine, Sunrise, Timer, TriangleAlert, type LucideIcon } from "lucide-react";
import type { EchoAction, Recommendation } from "@/lib/continuity/types";
import { motion } from "framer-motion";
import { Reveal } from "@/components/flow/stage";
import { FLOW_EASE } from "@/components/flow/motion";
import { useMatchMedia } from "@/lib/hooks";
import { EvidenceList } from "./primitives";
import styles from "./continuity.module.css";

/* ════════════════════════════════════════════════════════════════
   ECHO CONTINUITY — a recommendation
   Its title, the reason from the records, a plain note when the
   student's own plan disagrees, its actions, "Not now", and a discreet
   "Why?" that opens the records behind it. Accepting it is said for
   what it is: it isn't done until the records show it.
   ════════════════════════════════════════════════════════════════ */

const ICON: Record<EchoAction["kind"], LucideIcon> = { focus: Timer, link: ArrowRight, compose: PenLine, map: MapIcon, plan: CalendarRange, foresight: Compass, comeback: Sunrise, resolve: Check, history: History, ask: MessageCircleQuestion, panel: ArrowRight };

export function RecommendationCard({
  rec,
  primary = false,
  kicker,
  onAction,
  onNotNow,
  onEvidenceLink,
}: {
  rec: Recommendation;
  /** The one to do next: larger, with its main action filled in. */
  primary?: boolean;
  kicker?: string;
  onAction: (action: EchoAction, rec: Recommendation) => void;
  /** Offered for recommendations from the records (not for ways to begin). */
  onNotNow?: (rec: Recommendation) => void;
  /** A link in the evidence was followed (Echo closes first). */
  onEvidenceLink?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const id = useId();
  // LUCID: one way to begin on the card; the other ways (View revision, Open on the Roadmap) are with the reasons.
  const [main, ...rest] = rec.actions;
  const button = (a: EchoAction, i: number, filled: boolean) => {
    const Icon = ICON[a.kind];
    return (
      <button key={`${a.id}:${i}`} type="button" className={styles.action} data-primary={filled ? "true" : "false"} data-kind={a.kind} onClick={() => onAction(a, rec)} data-testid="continuity-action">
        {a.kind !== "link" && <Icon className="h-3.5 w-3.5" aria-hidden />}
        {a.label}
        {a.kind === "link" && <Icon className="h-3.5 w-3.5" aria-hidden />}
      </button>
    );
  };
  // What to do, why, how to begin: in that order, the next a beat after the one before (no wait: all of it is there at once).
  // With reduced motion, all of it is simply there.
  const reduce = useMatchMedia("(prefers-reduced-motion: reduce)");
  const beat = (i: number) => (reduce ? { initial: false as const } : { initial: { opacity: 0, y: 4 }, animate: { opacity: 1, y: 0 }, transition: { duration: 0.18, delay: primary ? i * 0.05 : 0, ease: FLOW_EASE } });
  return (
    <article className={styles.rec} data-primary={primary ? "true" : "false"} data-testid="continuity-recommendation" data-rec={rec.id} data-class={rec.class} aria-labelledby={`${id}-title`}>
      <div>
        {kicker && <p className={styles.recKicker}>{kicker}</p>}
        <motion.h4 {...beat(0)} id={`${id}-title`} className={styles.recTitle}>
          {rec.title}
        </motion.h4>
        <motion.p {...beat(1)} className={styles.recReason}>
          {rec.reason}
        </motion.p>
      </div>
      {rec.conflict && (
        <p className={styles.recConflict} data-testid="continuity-conflict">
          <TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
          <span>{rec.conflict}</span>
        </p>
      )}
      {rec.decision?.status === "accepted" && (
        <p className={styles.recDecision} data-testid="continuity-accepted">
          You chose this. It counts as done once it&apos;s recorded.
        </p>
      )}
      <motion.div {...beat(2)} className={styles.recActions}>
        {main && button(main, 0, primary)}
        <button type="button" className={styles.quiet} aria-expanded={open} aria-controls={`${id}-why`} onClick={() => setOpen((o) => !o)} data-testid="continuity-why">
          Why this?
          <ChevronDown className="h-3.5 w-3.5" aria-hidden />
        </button>
        {onNotNow && (
          <button type="button" className={styles.quiet} onClick={() => onNotNow(rec)} data-testid="continuity-not-now" aria-label={`Not now: ${rec.title}`}>
            Not now
          </button>
        )}
      </motion.div>
      <Reveal open={open} id={`${id}-why`}>
        <div className={styles.recWhy}>
          <EvidenceList evidence={rec.evidence} onOpen={onEvidenceLink} />
          {rest.length > 0 && (
            <div className={styles.recActions} data-testid="continuity-other-actions">
              <span className={styles.fine}>Other ways:</span>
              {rest.map((a, i) => button(a, i + 1, false))}
            </div>
          )}
        </div>
      </Reveal>
    </article>
  );
}
