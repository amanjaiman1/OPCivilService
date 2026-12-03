"use client";

import { Plus } from "lucide-react";
import { EXAMPLE_INTENTS } from "@/lib/ascend";
import { Button } from "@/components/ui/button";
import { useOptionalWalkthrough } from "@/components/walkthrough/walkthrough-context";
import { AscendMark } from "./ascend-illustration";
import styles from "./ascend.module.css";

/* ════════════════════════════════════════════════════════════════
   PROJECT ASCEND — the first goal
   An empty page that is meant to be empty: one sentence of comfort,
   one action, and a few real starting points (the template registry's
   own, each read completely by the INTENT Engine; lib/ascend.ts
   EXAMPLE_INTENTS). Choosing one opens the Goal Studio filled in;
   nothing is saved until Finish, and nothing is ever added to an
   account on its behalf. The walkthrough is a press away.
   ════════════════════════════════════════════════════════════════ */

export function AscendFirstGoal({ onStart, reveal }: { onStart: (intent?: string) => void; reveal: boolean }) {
  const walkthrough = useOptionalWalkthrough();
  const canWatch = Boolean(walkthrough?.contextual);
  return (
    <section className={styles.first} aria-labelledby="ascend-first-title" data-testid="goals-empty">
      <AscendMark variant="first" reveal={reveal} className={styles.firstMark} />
      <div className={styles.firstText}>
        <h2 id="ascend-first-title" className={styles.firstTitle}>
          Your first achievement starts here.
        </h2>
        <p className={styles.firstLede}>You don&apos;t need to achieve everything today. Choose one thing that matters.</p>
        <Button size="lg" onClick={() => onStart()} className={styles.bigButton} data-testid="goal-first">
          <Plus className="h-[1.1rem] w-[1.1rem]" aria-hidden /> Set my first goal
        </Button>
        <div className={styles.examples}>
          <p className={styles.examplesLabel} id="ascend-examples">
            Or start from an example
          </p>
          <div className={styles.exampleList} role="group" aria-labelledby="ascend-examples">
            {EXAMPLE_INTENTS.map((ex) => (
              <button key={ex.text} type="button" className={styles.example} onClick={() => onStart(ex.text)} data-testid="goal-example">
                {ex.text}
              </button>
            ))}
          </div>
          <p className={styles.examplesNote}>An example only fills the goal in. Nothing is saved until you press Finish.</p>
        </div>
        {canWatch && (
          <button type="button" className={styles.linkButton} onClick={() => walkthrough?.open("goals")} onPointerEnter={walkthrough?.prepare} data-testid="goal-watch">
            See how it works, in two minutes
          </button>
        )}
      </div>
    </section>
  );
}
