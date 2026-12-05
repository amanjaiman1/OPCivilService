"use client";

import { useId, useState } from "react";
import { ArrowRight, CalendarRange, Check, ChevronDown, Compass, History, Map as MapIcon, MessageCircleQuestion, PenLine, Sunrise, Timer, TriangleAlert, type LucideIcon } from "lucide-react";
import type { EchoAction, Recommendation } from "@/lib/continuity/types";
import { EvidenceList } from "./primitives";
import styles from "./continuity.module.css";

/* ════════════════════════════════════════════════════════════════
   ECHO CONTINUITY — a recommendation
   Its title, the reason from the records, a plain note when the
   student's own plan disagrees, its actions, "Not now", and a discreet
   "Why?" that opens the records behind it. Accepting it is said for
   what it is: it isn't done until the records show it.
   ════════════════════════════════════════════════════════════════ */

const ICON: Record<EchoAction["kind"], LucideIcon> = { focus: Timer, link: ArrowRight, compose: PenLine, map: MapIcon, plan: CalendarRange, foresight: Compass, comeback: Sunrise, resolve: Check, history: History, ask: MessageCircleQuestion };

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
  const actions = rec.actions.slice(0, primary ? 2 : 1);
  return (
    <article className={styles.rec} data-primary={primary ? "true" : "false"} data-testid="continuity-recommendation" data-rec={rec.id} data-class={rec.class} aria-labelledby={`${id}-title`}>
      <div>
        {kicker && <p className={styles.recKicker}>{kicker}</p>}
        <h4 id={`${id}-title`} className={styles.recTitle}>
          {rec.title}
        </h4>
        <p className={styles.recReason}>{rec.reason}</p>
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
      <div className={styles.recActions}>
        {actions.map((a, i) => {
          const Icon = ICON[a.kind];
          return (
            <button key={`${a.id}:${i}`} type="button" className={styles.action} data-primary={primary && i === 0 ? "true" : "false"} data-kind={a.kind} onClick={() => onAction(a, rec)} data-testid="continuity-action">
              {a.kind !== "link" && <Icon className="h-3.5 w-3.5" aria-hidden />}
              {a.label}
              {a.kind === "link" && <Icon className="h-3.5 w-3.5" aria-hidden />}
            </button>
          );
        })}
        {onNotNow && (
          <button type="button" className={styles.quiet} onClick={() => onNotNow(rec)} data-testid="continuity-not-now" aria-label={`Not now: ${rec.title}`}>
            Not now
          </button>
        )}
        <button type="button" className={styles.quiet} aria-expanded={open} aria-controls={`${id}-why`} onClick={() => setOpen((o) => !o)} data-testid="continuity-why">
          Why?
          <ChevronDown className="h-3.5 w-3.5" aria-hidden />
        </button>
      </div>
      <div id={`${id}-why`} hidden={!open}>
        {open && <EvidenceList evidence={rec.evidence} onOpen={onEvidenceLink} />}
      </div>
    </article>
  );
}
