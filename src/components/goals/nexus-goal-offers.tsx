"use client";

import { useMemo, useState } from "react";
import { Link2, Tag } from "lucide-react";
import type { Goal, ISODate } from "@/lib/types";
import { goalCategory, suggestedRecategorisation, type GoalData, type GoalProgress } from "@/lib/goals";
import { connectionOffer } from "@/lib/nexus/goal-connection";
import { progressFigure } from "@/lib/ascend";
import { useChronicle } from "@/lib/store";
import { Button } from "@/components/ui/button";
import styles from "./ascend.module.css";

/* ════════════════════════════════════════════════════════════════
   PROJECT NEXUS — offers on a goal, never changes made for you
   Two things a goal can be offered, each with both sides shown before
   anything changes, and each a choice the student can wave away:

   · a goal kept by hand that a record now measures ("Run 50 km this
     month") can be connected: today's typed figure and the measured one,
     side by side; the typed figures stay in its history;
   · a goal filed where its words don't belong (a run under Study) can be
     moved to the category it fits. A category the student chose is never
     changed without them.

   "Not now" is remembered for this visit only.
   ════════════════════════════════════════════════════════════════ */

const dismissed = new Set<string>();

function figureText(p: GoalProgress): string {
  const f = progressFigure(p);
  if (!f) return "nothing to measure";
  return `${f.current}${f.target ? ` of ${f.target}` : ""}${f.unit ? ` ${f.unit}` : ""}`;
}

export function GoalOffers({ goal, data, today }: { goal: Goal; data: GoalData; today: ISODate }) {
  const subjects = useChronicle((s) => s.subjects);
  const upsertGoal = useChronicle((s) => s.upsertGoal);
  const [, rerender] = useState(0);
  const [done, setDone] = useState<string | null>(null);
  const offer = useMemo(() => connectionOffer(goal, data, today, subjects.map((s) => ({ id: s.id, name: s.name }))), [goal, data, today, subjects]);
  const category = suggestedRecategorisation(goal);
  const hide = (key: string) => {
    dismissed.add(key);
    rerender((n) => n + 1);
  };
  const connectKey = `${goal.id}:connect`;
  const categoryKey = `${goal.id}:category:${category}`;
  const showConnect = offer && !dismissed.has(connectKey);
  const showCategory = category && !dismissed.has(categoryKey);

  if (done) {
    return (
      <p className={styles.offerDone} role="status" data-testid="goal-offer-done">
        {done}
      </p>
    );
  }
  if (!showConnect && !showCategory) return null;

  return (
    <div className={styles.offers} data-testid="goal-offers">
      {showConnect && offer && (
        <section className={styles.offer} aria-labelledby={`${goal.id}-connect-title`} data-testid="goal-connect-offer">
          <span className={styles.offerMark} aria-hidden>
            <Link2 className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <h3 id={`${goal.id}-connect-title`} className={styles.offerTitle}>
              {offer.source} can keep this goal for you
            </h3>
            <p className={styles.offerText}>
              You update it by hand now. Connected, it reads what you record in {offer.source}, so it never needs a second update.
            </p>
            <dl className={styles.offerCompare}>
              <div>
                <dt>Now, by hand</dt>
                <dd data-testid="goal-connect-before">{figureText(offer.before)}</dd>
              </div>
              <div>
                <dt>Connected, from your records</dt>
                <dd data-testid="goal-connect-after">{figureText(offer.after)}</dd>
              </div>
            </dl>
            <p className={styles.offerFine}>Every number you typed stays in this goal&apos;s history. You can switch back to updating it by hand in Edit goal.</p>
            <div className={styles.offerActions}>
              <Button
                size="sm"
                onClick={() => {
                  upsertGoal(offer.goal);
                  setDone(`Connected. This goal now updates from ${offer.source}.`);
                }}
                data-testid="goal-connect-yes"
              >
                Connect it
              </Button>
              <Button size="sm" variant="ghost" onClick={() => hide(connectKey)} data-testid="goal-connect-later">
                Not now
              </Button>
            </div>
          </div>
        </section>
      )}
      {showCategory && category && (
        <section className={styles.offer} aria-labelledby={`${goal.id}-category-title`} data-testid="goal-category-offer">
          <span className={styles.offerMark} aria-hidden>
            <Tag className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <h3 id={`${goal.id}-category-title`} className={styles.offerTitle}>
              This looks like a {category} goal
            </h3>
            <p className={styles.offerText}>
              It&apos;s filed under {goalCategory(goal)}. Moving it changes only where it is listed: its progress and history stay as they are.
            </p>
            <div className={styles.offerActions}>
              <Button
                size="sm"
                onClick={() => {
                  upsertGoal({ ...goal, category });
                  setDone(`Moved to ${category}.`);
                }}
                data-testid="goal-category-yes"
              >
                Move to {category}
              </Button>
              <Button size="sm" variant="ghost" onClick={() => hide(categoryKey)} data-testid="goal-category-keep">
                Keep in {goalCategory(goal)}
              </Button>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
