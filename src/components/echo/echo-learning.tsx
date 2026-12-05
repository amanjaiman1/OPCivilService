"use client";

import { useMemo } from "react";
import { learningSummary } from "@/lib/continuity/learning";
import type { EchoAction } from "@/lib/continuity/types";
import { LearningMap } from "@/components/continuity/learning-map";
import continuityStyles from "@/components/continuity/continuity.module.css";
import type { EchoController, EchoViewState } from "./controller";
import { useEchoAction } from "./echo-actions";
import { backLabel } from "./echo-back";
import { useEchoInternals } from "./echo-runtime";
import { useContinuity } from "./use-continuity";

/* ECHO CONTINUITY — the Learning Map inside Echo's workspace: the same context and selectors
   as the briefing and the answers, so the three never disagree. Reading only: its actions
   prepare Focus, fill the composer or open a page, as the briefing's do. */

export function EchoLearningPanel({ state, controller }: { state: EchoViewState; controller: EchoController }) {
  const { close } = useEchoInternals();
  const { ctx } = useContinuity(state, controller);
  const summary = useMemo(() => learningSummary(ctx), [ctx]);
  const action = useEchoAction(controller, state);
  const run = (a: EchoAction) => {
    // Words for the composer go back to Echo's home, where the composer is.
    if (a.kind === "compose") controller.closePanel();
    action.run(a);
  };
  return (
    <div className={`${continuityStyles.scope} min-h-0 flex-1 overflow-y-auto`} data-testid="echo-learning-panel">
      <LearningMap
        summary={summary}
        sync={ctx.sync}
        initialSubjectId={state.panel?.kind === "learning" ? state.panel.subjectId : null}
        onAction={run}
        onBack={() => controller.backPanel()}
        backLabel={backLabel(state.panel)}
        onEvidenceLink={close}
        journalEmpty={ctx.records.journal.length === 0}
      />
    </div>
  );
}
