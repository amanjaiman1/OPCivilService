"use client";

import { ArrowRight, PlayCircle } from "lucide-react";
import type { PlanLevel } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { useOptionalWalkthrough } from "@/components/walkthrough/walkthrough-context";
import { LEVEL_MEANING, THIS_LEVEL } from "@/lib/horizon";
import { LevelMark, useHorizon } from "./horizon-bits";
import styles from "./horizon.module.css";

/* ════════════════════════════════════════════════════════════════
   PROJECT HORIZON — the first visit
   No plans yet: one thing to do (Create my first plan), a way to see it
   done first (the walkthrough, on its own sample plan, so nothing is
   written here), and the three levels in plain words. A week is
   suggested as the place to start; nothing is planned for you, and no
   example becomes a plan unless you choose it and Finish.
   ════════════════════════════════════════════════════════════════ */

const LEVELS: PlanLevel[] = ["week", "month", "year"];

export function HorizonEmptyState() {
  const nav = useHorizon();
  const walkthrough = useOptionalWalkthrough();
  return (
    <section className={styles.empty} aria-labelledby="horizon-empty-title" data-testid="horizon-empty">
      <div className={styles.emptyText}>
        <h2 id="horizon-empty-title" className={styles.emptyTitle}>
          A great journey starts with one small plan.
        </h2>
        <p className={styles.emptyLede}>You don&apos;t need to figure out the entire year today. Start with something achievable.</p>
        <div className={styles.emptyActions}>
          <Button size="lg" onClick={() => nav.go({ kind: "studio", request: { mode: "new" } })} data-testid="horizon-first-plan">
            Create my first plan <ArrowRight className="h-4 w-4" aria-hidden />
          </Button>
          {walkthrough && (
            <Button size="lg" variant="ghost" onClick={() => walkthrough.open("roadmap")} onPointerEnter={walkthrough.prepare} onFocus={walkthrough.prepare} data-testid="horizon-explore">
              <PlayCircle className="h-4 w-4" aria-hidden /> Explore how it works
            </Button>
          )}
        </div>
      </div>
      <div className={styles.levels} aria-labelledby="horizon-levels-title">
        <p id="horizon-levels-title" className={styles.eyebrow}>
          Three ways to look ahead
        </p>
        <ol className={styles.levelList}>
          {LEVELS.map((level) => (
            <li key={level} className={styles.levelRow} data-level={level}>
              <LevelMark level={level} />
              <span className="min-w-0">
                <span className={styles.levelName}>{THIS_LEVEL[level]}</span>
                <span className={styles.levelMeaning}> — {LEVEL_MEANING[level]}.</span>
              </span>
              {level === "week" && <span className={styles.recommend}>A good place to start</span>}
            </li>
          ))}
        </ol>
        <p className={styles.levelsNote}>Use one level or all three. A week can sit inside a month, and a month inside a year, but none of them has to.</p>
      </div>
    </section>
  );
}
