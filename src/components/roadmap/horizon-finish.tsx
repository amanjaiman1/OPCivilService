"use client";

import { ArrowRight, Pencil } from "lucide-react";
import { useAccount, useSyncStatus } from "@/components/account/account-session";
import { Button } from "@/components/ui/button";
import type { RoadmapPlan } from "@/lib/types";
import { savedWords } from "@/lib/horizon";
import { periodLabel, planName } from "@/lib/roadmap";
import { Dismiss, DrawnCheck, SaveBadge, useHorizon, type FinishNotice } from "./horizon-bits";
import styles from "./horizon.module.css";

/* ════════════════════════════════════════════════════════════════
   PROJECT HORIZON — after Finish
   Where Finish planning, Finish review or a carry lands you: what was
   saved, by name, and how far the save has got (on this device, on its
   way, synced; in the demo, kept only in the demo), with the next thing
   to do. It stays until dismissed or you go elsewhere, so nobody is left
   wondering whether it worked. It listens to the sync on its own, so the
   view under it doesn't redraw on every sync tick.
   ════════════════════════════════════════════════════════════════ */

export function FinishBanner({ notice, plan }: { notice: FinishNotice; plan?: RoadmapPlan }) {
  const { mode } = useAccount();
  const { sync } = useSyncStatus();
  const nav = useHorizon();
  const words = savedWords(notice.savedAt, { mode, status: sync.status, pending: sync.pending, lastSyncedAt: sync.lastSyncedAt }, false);
  const title =
    notice.kind === "plan"
      ? notice.isNew
        ? "Your plan is saved."
        : "Your changes are saved."
      : notice.kind === "review"
        ? "Your review is saved."
        : (notice.text ?? "Done.");
  const here = nav.view.kind === "plan" && nav.view.planId === notice.planId;

  return (
    <section className={styles.finished} role="status" aria-live="polite" data-testid="horizon-finished" data-kind={notice.kind}>
      <DrawnCheck className={styles.finishedMark} />
      <div className={styles.finishedBody}>
        <p className={styles.finishedTitle}>{title}</p>
        {plan && (
          <p className={styles.finishedPlan}>
            <span className={styles.finishedName} data-testid="horizon-finished-name">
              {planName(plan)}
            </span>
            <span className={styles.finishedPeriod}>{periodLabel(plan)}</span>
          </p>
        )}
        {notice.kind === "carry" && notice.text && plan && <p className={styles.finishedNote}>The originals stay where they were, marked as carried forward.</p>}
        <SaveBadge words={words} testId="horizon-finished-save" />
      </div>
      <div className={styles.finishedActions}>
        {plan && !here && (
          <Button onClick={() => nav.go({ kind: "plan", planId: plan.id })} data-testid="horizon-open-plan">
            Open plan <ArrowRight className="h-4 w-4" aria-hidden />
          </Button>
        )}
        {plan && notice.kind === "plan" && (
          <Button variant="ghost" onClick={() => nav.go({ kind: "studio", request: { mode: "edit", planId: plan.id } })} data-testid="horizon-continue-planning">
            <Pencil className="h-3.5 w-3.5" aria-hidden /> Continue planning
          </Button>
        )}
        <Dismiss onClick={nav.dismiss} label="Dismiss this message" />
      </div>
    </section>
  );
}
