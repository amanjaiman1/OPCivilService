"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, ChevronDown, History, PenLine, RotateCcw } from "lucide-react";
import { echoSaves, undoPlan, type EchoSave, type StudyCorrection } from "@/lib/continuity/saves";
import { addDays } from "@/lib/roadmap";
import { formatDate } from "@/lib/utils";
import { MinutesInput } from "@/components/continuity/horizon";
import horizon from "@/components/continuity/horizon.module.css";
import continuityStyles from "@/components/continuity/continuity.module.css";
import type { EchoController, EchoViewState } from "./controller";
import { useEchoInternals, useEchoRecords } from "./echo-runtime";
import { useContinuity } from "./use-continuity";

/* ════════════════════════════════════════════════════════════════
   ECHO CONTINUITY · ONE ECHO — what Echo saved
   The last seven days of Echo's saves, from the account's receipts:
   each confirmation once, in plain words, with where it stands now.
   Undo is offered only when Echo can set the save back exactly (the
   records are as Echo left them); a study entry can be corrected
   (its subject, its time, its day) without making a second entry.
   Both open Echo's ordinary review: nothing changes until Confirm.
   Anything else says why, and where to change it by hand.
   ════════════════════════════════════════════════════════════════ */

const time = (iso: string) => new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });

export function EchoHistoryPanel({ state, controller }: { state: EchoViewState; controller: EchoController }) {
  const { ctx } = useContinuity(state, controller);
  const { close } = useEchoInternals();
  const receipts = useEchoRecords((s) => s.profile?.echo?.receipts);
  const saves = useMemo(() => echoSaves(receipts, ctx.records), [receipts, ctx.records]);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus({ preventScroll: true }), []);
  return (
    <section className={horizon.panel} aria-labelledby="echo-history-title" data-testid="echo-history">
      <div className={horizon.head}>
        <div className="min-w-0">
          <p className={horizon.eyebrow}>
            <History className="mr-1 inline h-3.5 w-3.5 align-[-2px]" aria-hidden />
            History
          </p>
          <h3 id="echo-history-title" ref={heading} tabIndex={-1} data-stage-heading="" className={horizon.title}>
            What Echo saved
          </h3>
          <p className={horizon.lead}>The last seven days. Undo sets a save back exactly while nothing has changed since; anything else is changed where it lives.</p>
        </div>
        <button type="button" className={continuityStyles.quiet} onClick={() => controller.closePanel()} data-testid="horizon-back">
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden />
          Back to Echo
        </button>
      </div>
      {!saves.length ? (
        <div className={horizon.card} data-testid="echo-history-empty">
          <p className={horizon.cardTitle}>Nothing saved through Echo in the last seven days.</p>
          <p className={horizon.cardText}>Once you confirm a change, it shows here, with Undo while it&apos;s safe.</p>
        </div>
      ) : (
        <ol className="grid gap-3" aria-label="Saves, newest first">
          {saves.slice(0, 30).map((s) => (
            <SaveCard key={s.batch} save={s} controller={controller} today={ctx.day.today} subjects={ctx.records.subjects} records={ctx.records} onLink={close} />
          ))}
        </ol>
      )}
    </section>
  );
}

function SaveCard({ save, controller, today, subjects, records, onLink }: { save: EchoSave; controller: EchoController; today: string; subjects: { id: string; name: string }[]; records: Parameters<typeof undoPlan>[1]; onLink: () => void }) {
  const undo = undoPlan(save, records);
  const study = save.parts.filter((p) => p.change?.k === "study");
  const [correcting, setCorrecting] = useState(false);
  const [problem, setProblem] = useState("");
  const [minutes, setMinutes] = useState<number | null>(null);
  const correct = async (c: StudyCorrection) => {
    const r = await controller.proposeCorrection(save, c);
    if (!r.ok) setProblem(r.explain);
  };
  const studyChange = study[0]?.change?.k === "study" ? study[0].change : null;
  const canCorrect = study.length === 1 && study[0].state === "asLeft" && !save.undoOf && !save.undoneBy && Boolean(studyChange);
  return (
    <li className={horizon.card} data-testid="echo-history-save" data-batch={save.batch} data-undone={save.undoneBy ? "true" : "false"}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <p className={horizon.cardTitle}>{save.undoOf ? "An undo" : "Saved"}</p>
        <span className={horizon.fine}>
          {formatDate(save.at.slice(0, 10))} · {time(save.at)}
          {save.undoneBy ? " · undone" : ""}
        </span>
      </div>
      <ul className={horizon.list}>
        {save.parts.map((p, i) => (
          <li key={`${p.receiptId}-${i}`} data-state={p.state}>
            <span>
              {p.words}
              {!p.reversible && p.why && !save.undoneBy && !save.undoOf ? (
                <span className={horizon.fine}>
                  {" "}
                  · {p.why}{" "}
                  {p.href && (
                    <Link href={p.href} onClick={onLink}>
                      Open
                    </Link>
                  )}
                </span>
              ) : null}
            </span>
          </li>
        ))}
      </ul>
      {!undo.refused && (
        <div className={horizon.footer}>
          <button type="button" className={continuityStyles.action} onClick={() => void controller.proposeUndo(save)} data-testid="echo-history-undo">
            <RotateCcw className="h-3.5 w-3.5" aria-hidden />
            Undo{undo.stays.length ? " what can be undone" : ""}
          </button>
          {canCorrect && (
            <button type="button" className={continuityStyles.quiet} aria-expanded={correcting} onClick={() => setCorrecting((v) => !v)} data-testid="echo-history-correct">
              <PenLine className="h-3.5 w-3.5" aria-hidden />
              Correct this entry
              <ChevronDown className="h-3.5 w-3.5" aria-hidden />
            </button>
          )}
        </div>
      )}
      {correcting && studyChange && (
        <div className="grid gap-3" data-testid="echo-history-correct-form">
          <label className={horizon.field}>
            It was a different subject
            <select defaultValue="" onChange={(e) => e.target.value && void correct({ kind: "subject", toSubjectId: e.target.value })} data-testid="echo-correct-subject">
              <option value="">Choose the subject</option>
              {subjects
                .filter((x) => x.id !== studyChange.subjectId)
                .map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.name}
                  </option>
                ))}
            </select>
          </label>
          <div className="grid gap-1.5">
            <MinutesInput label="It took a different time" value={minutes ?? undefined} onChange={setMinutes} testId="echo-correct-minutes" />
            <button type="button" className={`${continuityStyles.quiet} justify-self-start`} disabled={!minutes} onClick={() => minutes && void correct({ kind: "minutes", minutes })} data-testid="echo-correct-minutes-review">
              Review this time
            </button>
          </div>
          <label className={horizon.field}>
            It was on another day
            <select defaultValue="" onChange={(e) => e.target.value && void correct({ kind: "date", to: e.target.value })} data-testid="echo-correct-date">
              <option value="">Choose the day</option>
              {[0, 1, 2, 3, 4, 5, 6]
                .map((n) => addDays(today, -n))
                .filter((d) => d !== studyChange.date)
                .map((d) => (
                  <option key={d} value={d}>
                    {d === today ? "Today" : formatDate(d)}
                  </option>
                ))}
            </select>
          </label>
          <button type="button" className={`${continuityStyles.quiet} justify-self-start`} onClick={() => void correct({ kind: "focusDuplicate" })} data-testid="echo-correct-focus">
            Focus already recorded this study
          </button>
          {problem && (
            <p className={horizon.cardText} role="alert" data-testid="echo-correct-problem">
              {problem}
            </p>
          )}
        </div>
      )}
    </li>
  );
}
