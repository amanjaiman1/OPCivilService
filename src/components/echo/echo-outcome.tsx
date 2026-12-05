"use client";

import Link from "next/link";
import { ArrowRight, Check, Clock, RotateCcw, TriangleAlert } from "lucide-react";
import { motion } from "framer-motion";
import { cardEnter } from "@/components/flow/motion";
import { Panel, Stage, StageHeading } from "@/components/flow/stage";
import { Button } from "@/components/ui/button";
import type { EchoController, EchoViewState } from "./controller";
import { useEchoInternals } from "./echo-runtime";
import { outcomeView, type OutcomeRow } from "./presentation";
import styles from "./echo.module.css";
import { PlanOutcome } from "./echo-plan-outcome";
import { ConnectedOutcome } from "./connected-progress";

/* ════════════════════════════════════════════════════════════════
   PROJECT FLOW — Done: what became of it
   Said exactly as far as Echo verified it, from the execution report:
   recorded in the demo is not "synced", saved on this device is not
   "verified in your account", and a partial save lists what's in and
   what isn't, apart. The check mark is drawn only for a save in which
   every change landed; nothing celebrates a failure. "Review what
   remains" works the same request out again: what was applied shows
   as already applied, and nothing applies twice.

   A signed-in account's save is the server's, whole or not at all:
   in once the server saved it (read back, or not yet), with a look
   asked for when a change elsewhere met it; "Nothing was saved" when
   the server turned it away; and "Not confirmed yet" when its answer
   never came, with "Check again" reading the account before anything
   is tried again.
   ════════════════════════════════════════════════════════════════ */

function SuccessMark() {
  return (
    <span className={styles.successMark} aria-hidden data-testid="echo-success-mark">
      <svg viewBox="0 0 52 52">
        <circle cx="26" cy="26" r="23" className={styles.successRing} />
        <path d="M15.5 27.5l7 7 14-15" className={styles.successTick} />
      </svg>
    </span>
  );
}

/** `said`: details already given above the rows (the reasons, or one every change shares), not repeated under each. */
function Rows({ rows, said }: { rows: OutcomeRow[]; said: ReadonlySet<string> }) {
  return (
    <ul className={styles.outcomeRows}>
      {rows.map(({ proposalId, item, outcome, state }, i) => (
        <motion.li key={proposalId} {...cardEnter(i)} className={styles.outcomeRow} data-tone={outcome.tone} data-state={state} data-testid="echo-outcome-row">
          <span className={styles.outcomeIcon} data-tone={outcome.tone} aria-hidden>
            {outcome.tone === "problem" || outcome.tone === "attention" ? (
              <TriangleAlert className="h-3.5 w-3.5" />
            ) : outcome.tone === "pending" ? (
              <Clock className="h-3.5 w-3.5" />
            ) : (
              <Check className="h-3.5 w-3.5" />
            )}
          </span>
          <div className="min-w-0">
            <p className="text-[0.88rem] font-semibold text-paper">
              {item ? item.field.label : "A change"}
              {item?.records.filter((r) => r.label && r.label !== item.field.label).length ? (
                <span className="font-normal text-paper/60"> · {item.records.filter((r) => r.label && r.label !== item.field.label).map((r) => r.label).join(" · ")}</span>
              ) : null}
            </p>
            {item?.after && (
              <p className="mt-0.5 flex items-center gap-1 text-[0.8rem] text-paper/70">
                <ArrowRight className="h-3 w-3 shrink-0" aria-hidden />
                <span className="sr-only">now</span>
                <span className="tabular">{item.after}</span>
              </p>
            )}
            {outcome.detail && !said.has(outcome.detail) && <p className="mt-0.5 text-[0.76rem] text-paper/60">{outcome.detail}</p>}
          </div>
          <span className={styles.badge} data-tone={outcome.tone} data-testid="echo-outcome-label">
            {outcome.label}
          </span>
        </motion.li>
      ))}
    </ul>
  );
}

export function DoneStage({ state, controller, demo, onClose }: { state: EchoViewState; controller: EchoController; demo: boolean; onClose: () => void }) {
  // Discover's sample: its changes exist only in its copy, so no page of the app can show them.
  const { sample } = useEchoInternals();
  const save = state.save!;
  const base = outcomeView(save, state.contract, demo);
  // ECHO CONTINUITY · HORIZON: a plan saved is a plan, not progress: nothing in it counts as studied.
  const fromPlan = Boolean(state.planReview && state.voice.utterance?.planned?.length);
  const TITLE = { goal: "Your goal is updated.", undo: "Undone.", correction: "Corrected.", plan: "Your plan is saved.", recovery: "Your plan is saved." } as const;
  const view = fromPlan && base.step === "success" ? { ...base, title: TITLE[state.planReview?.origin ?? "plan"] } : base;
  const status = save.phase === "failed" || !save.report ? "failed" : save.report.status;
  const all = [...view.completed, ...view.remaining];
  // Said once when every change ended the same way, rather than under each.
  const common = all.length > 1 && all.every((x) => x.outcome.label === all[0].outcome.label && x.outcome.detail === all[0].outcome.detail) ? all[0].outcome.detail : null;
  const said = new Set([...view.reasons, ...(common ? [common] : [])]);
  const footer = (
    <div className={styles.doneActions}>
      {view.step === "partial" ? (
        <>
          <Button size="lg" onClick={() => void controller.retryRemaining()} data-testid="echo-retry-rest">
            <RotateCcw className="h-4 w-4" aria-hidden /> Review remaining changes
          </Button>
          <Button size="lg" variant="outline" onClick={() => controller.startOver()} data-testid="echo-start-over">
            Record something else
          </Button>
        </>
      ) : view.step === "failed" ? (
        <>
          <Button size="lg" onClick={() => void controller.retryRemaining()} data-testid="echo-retry-rest">
            <RotateCcw className="h-4 w-4" aria-hidden /> Try again
          </Button>
          <Button size="lg" variant="outline" onClick={() => controller.startOver()} data-testid="echo-start-over">
            Start a new entry
          </Button>
        </>
      ) : view.step === "unconfirmed" ? (
        <>
          {/* Reads the account first: a save that went through shows as already recorded, and nothing saves twice. */}
          <Button size="lg" onClick={() => void controller.retryRemaining()} data-testid="echo-retry-rest">
            <RotateCcw className="h-4 w-4" aria-hidden /> Check again
          </Button>
          <Button size="lg" variant="outline" onClick={() => controller.startOver()} data-testid="echo-start-over">
            Start a new entry
          </Button>
        </>
      ) : (
        <>
          <Button size="lg" onClick={onClose} data-testid="echo-done">
            Done
          </Button>
          <Button size="lg" variant="outline" onClick={() => controller.startOver()} data-testid="echo-start-over">
            Record something else
          </Button>
        </>
      )}
    </div>
  );
  return (
    <Stage stageKey={`done-${view.step}`} width="narrow" testId="echo-outcome" data-status={status} data-step={view.step} footer={footer}>
      <div className={styles.doneScreen}>
        {view.step === "success" ? (
          <SuccessMark />
        ) : (
          <span className={styles.doneIcon} data-tone={view.tone} aria-hidden>
            {view.step === "pending" || view.step === "unconfirmed" ? <Clock className="h-6 w-6" /> : view.step === "nothing" ? <Check className="h-6 w-6" /> : <TriangleAlert className="h-6 w-6" />}
          </span>
        )}
        <StageHeading
          title={view.title}
          titleTestId="echo-outcome-title"
          lede={
            <>
              <span data-testid="echo-outcome-summary">{view.summary}</span>
              {save.notice === "changed_elsewhere" && save.report ? (
                <span className="block text-[0.84rem] text-paper/55" data-testid="echo-outcome-moved">
                  Your records had changed on another device, so Echo added this to them as they are now.
                </span>
              ) : null}
              {/* Said once: in the reasons below when there are any, else here. */}
              {common && !view.reasons.includes(common) ? <span className="block text-[0.84rem] text-paper/55">{common}</span> : null}
              {demo && (view.step === "success" || view.step === "partial") ? (
                <span className="block text-[0.84rem] text-paper/55" data-testid="echo-outcome-sample">
                  {sample ? "Only the sample's copy changed. Nothing of yours was read or saved." : "Only this tab's sample records changed."}
                </span>
              ) : null}
            </>
          }
        />

        {view.reasons.length > 0 && (
          <Panel tone={view.step === "unconfirmed" ? "attention" : "danger"} className="mt-5 w-full p-4 text-left" role="alert">
            <ul className="space-y-1 text-[0.84rem] text-paper/80">
              {view.reasons.map((r) => (
                <li key={r}>{r}</li>
              ))}
            </ul>
          </Panel>
        )}

        {view.step === "partial" ? (
          <div className="mt-5 grid w-full gap-4 text-left">
            <section aria-labelledby="echo-done-saved">
              <h4 id="echo-done-saved" className={styles.groupTitle}>
                Saved
              </h4>
              <Rows rows={view.completed} said={said} />
            </section>
            <section aria-labelledby="echo-done-left">
              <h4 id="echo-done-left" className={styles.groupTitle}>
                Not saved yet
              </h4>
              <Rows rows={view.remaining} said={said} />
            </section>
          </div>
        ) : (
          all.length > 0 && (
            <div className="mt-5 w-full text-left">
              <Rows rows={all} said={said} />
            </div>
          )
        )}

        {/* PROJECT NEXUS: what the save really moved, read from the records before and after, by each engine. */}
        {!sample && (view.step === "success" || view.step === "partial" || view.step === "attention" || view.step === "pending") && state.save?.before && state.result && (
          <div className="mt-4 w-full text-left">
            <ConnectedOutcome before={state.save.before} date={state.result.proposals.find((p) => save.saved.includes(p.proposalId))?.effectiveDate ?? state.result.reference.today} today={state.result.reference.today} />
          </div>
        )}

        {/* ECHO CONTINUITY · HORIZON: a saved plan, read back from the records, and the Focus that follows. */}
        {!sample && state.planReview && (view.step === "success" || view.step === "partial" || view.step === "attention" || view.step === "pending") && <PlanOutcome state={state} controller={controller} />}

        {!sample && view.places.length > 0 && (
          <p className={styles.places}>
            <span className="text-paper/55">See it in</span>
            {view.places.map((p) => (
              <Link key={p.module} href={p.href} className="font-semibold text-accent underline-offset-2 hover:underline">
                {p.label}
              </Link>
            ))}
          </p>
        )}
      </div>
    </Stage>
  );
}
