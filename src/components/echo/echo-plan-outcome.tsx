"use client";

import { useEffect, useRef } from "react";
import { CircleCheck, CircleDashed, Timer } from "lucide-react";
import { comebackDecision } from "@/lib/continuity/comeback";
import { changeHolds, type RecordsLike } from "./plan-bridge";
import horizon from "@/components/continuity/horizon.module.css";
import continuityStyles from "@/components/continuity/continuity.module.css";
import type { EchoController, EchoViewState } from "./controller";
import { useEchoAction } from "./echo-actions";
import { useEchoRecords } from "./echo-runtime";

/* ECHO CONTINUITY · HORIZON — a saved plan, read back. After Echo's save, each change the plan
   asked for is looked for in the records themselves (the activity on its day, the revision's new
   due day, the goal's new figure), so "on your Roadmap" is said only of what is really there. Then
   the plan's first activity is offered for Focus: preparing a session is not doing the work, and
   nothing here records any. A recovery plan saved for a gap settles the welcome back for it. */

export function PlanOutcome({ state, controller }: { state: EchoViewState; controller: EchoController }) {
  const review = state.planReview!;
  const plans = useEchoRecords((s) => s.plans);
  const revisions = useEchoRecords((s) => s.revisions);
  const goals = useEchoRecords((s) => s.goals);
  const journal = useEchoRecords((s) => s.journal);
  const recordCoachDecision = useEchoRecords((s) => s.recordCoachDecision);
  const action = useEchoAction(controller, state);
  const records: RecordsLike = { plans, revisions, goals, journal };
  const held = review.changes.map((c) => ({ change: c, holds: changeHolds(c, records) }));
  const verified = held.filter((h) => h.holds).length;
  const settled = useRef(false);

  // A recovery plan saved for this gap: the welcome back stays away while the last record is the same.
  useEffect(() => {
    if (settled.current || review.origin !== "recovery" || !review.comeback || !verified) return;
    settled.current = true;
    recordCoachDecision(comebackDecision(review.comeback, "applied"));
  }, [review, verified, recordCoachDecision]);

  return (
    <section className={`${horizon.scope} ${continuityStyles.scope} ${horizon.card} mt-4 w-full text-left`} data-tone="calm" aria-label="Your plan, read back" data-testid="horizon-plan-outcome" data-verified={String(verified)} data-total={String(held.length)}>
      <p className={horizon.cardTitle}>
        {verified === held.length
          ? review.origin === "goal"
            ? "Your goal is updated"
            : review.origin === "undo"
              ? "Set back, as it was before"
              : review.origin === "correction"
                ? "Corrected in your records"
                : "Your plan is on your Roadmap"
          : `${verified} of ${held.length} changes are in your records`}
      </p>
      <ul className={horizon.list}>
        {held.map(({ change, holds }) => (
          <li key={change.label} data-holds={holds ? "true" : "false"}>
            {holds ? <CircleCheck className="h-3.5 w-3.5 shrink-0 text-positive" aria-hidden /> : <CircleDashed className="h-3.5 w-3.5 shrink-0" aria-hidden />}
            <span>
              {change.label}
              {!holds && <span className="sr-only">: not in your records</span>}
            </span>
          </li>
        ))}
      </ul>
      {review.origin === "undo" || review.origin === "correction" ? (
        <p className={horizon.fine}>Only Echo&apos;s own entry changed. Goals and habits that count it are worked out again from the records.</p>
      ) : (
        <p className={horizon.fine}>Planned, not done: nothing counts as studied or revised until you record it.</p>
      )}
      {review.next && verified > 0 && (
        <div className={horizon.footer}>
          <button type="button" className={continuityStyles.action} data-primary="true" onClick={() => action.run(review.next!)} data-testid="horizon-outcome-focus">
            <Timer className="h-3.5 w-3.5" aria-hidden />
            {review.next.label}
          </button>
        </div>
      )}
    </section>
  );
}
