"use client";

import { useMemo, useState } from "react";
import { track } from "@/components/marketing/analytics";
import { PRELIMS_PAPERS, formatMarks, penaltyPerWrong, scorePaper, type PaperId } from "@/lib/negative-marking";

/* ════════════════════════════════════════════════════════════════
   NEGATIVE MARKING CALCULATOR
   Correct and wrong answers in, net score out, for UPSC Prelims GS
   Paper I or CSAT, with the scheme in lib/negative-marking.ts.
   Everything runs in the browser; nothing is stored or sent. The page
   around it explains the rule and works two examples without
   JavaScript.
   ════════════════════════════════════════════════════════════════ */

const START: Record<PaperId, { correct: number; wrong: number }> = {
  gs: { correct: 52, wrong: 30 },
  csat: { correct: 30, wrong: 6 },
};

const inputClass =
  "mt-2 h-11 w-full rounded-xl border border-line bg-paper/[0.03] px-3.5 text-base text-paper outline-none tabular focus:border-accent/55 focus:ring-2 focus:ring-accent/20";

/** A count from a text field: whole numbers only, empty is 0. */
const toCount = (v: string) => (v.trim() === "" ? 0 : Number(v));

export function NegativeMarkingCalculator() {
  const [paperId, setPaperId] = useState<PaperId>("gs");
  const [correct, setCorrect] = useState(String(START.gs.correct));
  const [wrong, setWrong] = useState(String(START.gs.wrong));
  const [touched, setTouched] = useState(false);
  const paper = PRELIMS_PAPERS[paperId];

  const touch = () => {
    if (touched) return;
    setTouched(true);
    track("tool_use", { tool: "negative_marking_calculator", action: "calculate" });
  };

  const result = useMemo(() => scorePaper(paper, toCount(correct), toCount(wrong)), [paper, correct, wrong]);

  const choosePaper = (id: PaperId) => {
    setPaperId(id);
    setCorrect(String(START[id].correct));
    setWrong(String(START[id].wrong));
    touch();
  };

  return (
    <div className="grid gap-4 lg:grid-cols-[0.9fr_1.1fr]">
      <div className="rounded-3xl border border-line bg-card p-6 shadow-soft sm:p-8">
        <h2 className="font-display text-xl font-bold tracking-tightest text-paper">Your answers</h2>
        <fieldset className="mt-5">
          <legend className="text-sm font-semibold text-paper">Paper</legend>
          <div className="mt-2 grid grid-cols-2 gap-2">
            {(Object.keys(PRELIMS_PAPERS) as PaperId[]).map((id) => (
              <label
                key={id}
                className={
                  id === paperId
                    ? "flex cursor-pointer items-center justify-center rounded-xl border border-accent/55 bg-accent/10 px-3 py-2.5 text-sm font-semibold text-paper"
                    : "flex cursor-pointer items-center justify-center rounded-xl border border-line px-3 py-2.5 text-sm font-semibold text-paper/70 hover:border-paper/25"
                }
              >
                <input
                  type="radio"
                  name="nm-paper"
                  value={id}
                  checked={id === paperId}
                  onChange={() => choosePaper(id)}
                  className="sr-only"
                />
                {PRELIMS_PAPERS[id].label}
              </label>
            ))}
          </div>
        </fieldset>
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="nm-correct" className="text-sm font-semibold text-paper">
              Correct answers
            </label>
            <input
              id="nm-correct"
              type="number"
              inputMode="numeric"
              min={0}
              max={paper.questions}
              step={1}
              value={correct}
              onChange={(e) => {
                setCorrect(e.target.value);
                touch();
              }}
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor="nm-wrong" className="text-sm font-semibold text-paper">
              Wrong answers
            </label>
            <input
              id="nm-wrong"
              type="number"
              inputMode="numeric"
              min={0}
              max={paper.questions}
              step={1}
              value={wrong}
              onChange={(e) => {
                setWrong(e.target.value);
                touch();
              }}
              className={inputClass}
            />
          </div>
        </div>
        <p className="mt-5 text-xs leading-relaxed text-paper/55">
          {paper.label}: {paper.questions} questions, {formatMarks(paper.marksPerQuestion)} marks each, and{" "}
          {paper.penaltyFraction} of a mark (about {formatMarks(penaltyPerWrong(paper))}) off for each wrong answer, a
          third of the question&apos;s marks. Leave a question blank and nothing is deducted. Marking more than one option
          counts as wrong.
        </p>
      </div>

      <div className="rounded-3xl border border-line bg-card p-6 shadow-lift sm:p-8" aria-live="polite">
        <h2 className="font-display text-xl font-bold tracking-tightest text-paper">Your score</h2>
        {!result.ok ? (
          <p role="alert" className="mt-4 rounded-2xl border border-danger/40 bg-danger/10 px-4 py-3 text-sm text-paper">
            {result.error}
          </p>
        ) : (
          <>
            <p className="mt-4">
              <span className="tabular font-display text-5xl font-bold tracking-tightest text-paper">
                {formatMarks(result.score.net)}
              </span>
              <span className="ml-2 text-sm text-paper/60">out of {paper.maxMarks}</span>
            </p>
            {result.score.qualifies !== null && (
              <p
                className={
                  result.score.qualifies
                    ? "mt-3 inline-flex rounded-full bg-positive/15 px-3 py-1 text-xs font-semibold text-paper"
                    : "mt-3 inline-flex rounded-full bg-danger/15 px-3 py-1 text-xs font-semibold text-paper"
                }
              >
                {result.score.qualifies
                  ? `Clears the 33% qualifying mark (${formatMarks(result.score.qualifyingMarks ?? 0)})`
                  : `Below the 33% qualifying mark (${formatMarks(result.score.qualifyingMarks ?? 0)} needed)`}
              </p>
            )}
            <dl className="mt-6 grid grid-cols-2 gap-3 text-sm">
              {[
                ["Marks from correct answers", `+${formatMarks(result.score.positive)}`],
                ["Lost to negative marking", `−${formatMarks(result.score.penalty)}`],
                ["Attempted", `${result.score.attempted} of ${paper.questions}`],
                ["Left blank", String(result.score.unattempted)],
                ["Accuracy", result.score.accuracy == null ? "No attempts" : `${Math.round(result.score.accuracy)}%`],
                ["Wrong answers cost", `${formatMarks(result.score.correctAnswersLost)} correct answers`],
              ].map(([label, value]) => (
                <div key={label} className="rounded-2xl border border-line bg-paper/[0.03] px-4 py-3">
                  <dt className="text-xs text-paper/55">{label}</dt>
                  <dd className="tabular mt-0.5 font-semibold text-paper">{value}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-5 text-xs leading-relaxed text-paper/55">
              {toCount(correct)} × {formatMarks(paper.marksPerQuestion)} − {toCount(wrong)} × {paper.penaltyFraction} ={" "}
              {formatMarks(result.score.net)}. An estimate from the standard scheme; UPSC&apos;s answer key and result
              decide the real marks.
            </p>
          </>
        )}
      </div>
    </div>
  );
}
