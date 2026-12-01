/* ════════════════════════════════════════════════════════════════
   UPSC PRELIMS SCORING
   The standard scheme in the Civil Services Examination notice
   (Appendix I, Plan of Examination): Paper I (General Studies) has 100
   questions for 200 marks, Paper II (CSAT) 80 questions for 200 marks.
   A wrong answer costs one-third of the marks for that question; more
   than one answer marked counts as wrong; a question left blank costs
   nothing. CSAT is qualifying, at 33 per cent.

   Exact fractions throughout (2/3 and 5/6 of a mark), rounded only for
   display. Used by the free calculator on the public site and its
   worked examples, so the two always agree.
   ════════════════════════════════════════════════════════════════ */

export type PaperId = "gs" | "csat";

export interface Paper {
  id: PaperId;
  label: string;
  questions: number;
  marksPerQuestion: number;
  maxMarks: number;
  /** Minimum share of the marks to qualify, for a qualifying paper. */
  qualifyingPct: number | null;
  /** The penalty for a wrong answer as an exact fraction of a mark, for formulas people can check by hand. */
  penaltyFraction: string;
}

export const PRELIMS_PAPERS: Record<PaperId, Paper> = {
  gs: { id: "gs", label: "GS Paper I", questions: 100, marksPerQuestion: 2, maxMarks: 200, qualifyingPct: null, penaltyFraction: "⅔" },
  csat: { id: "csat", label: "CSAT (Paper II)", questions: 80, marksPerQuestion: 2.5, maxMarks: 200, qualifyingPct: 33, penaltyFraction: "⅚" },
};

/** The share of a question's marks lost for a wrong answer. */
export const PENALTY_FRACTION = 1 / 3;

export interface PaperScore {
  attempted: number;
  unattempted: number;
  /** Marks from correct answers. */
  positive: number;
  /** Marks lost to negative marking (a positive number). */
  penalty: number;
  net: number;
  /** Correct answers as a share of attempts, 0–100, or null with no attempts. */
  accuracy: number | null;
  /** Net score as a share of the paper's maximum, 0–100 (negative if the score is). */
  pctOfMax: number;
  /** For a qualifying paper, whether the net score reaches the minimum; otherwise null. */
  qualifies: boolean | null;
  /** The marks needed to qualify, for a qualifying paper. */
  qualifyingMarks: number | null;
  /** How many correct answers' worth of marks the wrong answers cost. */
  correctAnswersLost: number;
}

export type ScoreResult = { ok: true; score: PaperScore } | { ok: false; error: string };

const isCount = (n: number) => Number.isInteger(n) && n >= 0;

/** The score for one paper from the count of correct and wrong answers. */
export function scorePaper(paper: Paper, correct: number, wrong: number): ScoreResult {
  if (!isCount(correct) || !isCount(wrong)) return { ok: false, error: "Enter whole numbers of 0 or more." };
  if (correct + wrong > paper.questions) {
    return { ok: false, error: `${paper.label} has ${paper.questions} questions; correct and wrong answers add up to ${correct + wrong}.` };
  }
  const attempted = correct + wrong;
  const perWrong = paper.marksPerQuestion * PENALTY_FRACTION;
  const positive = correct * paper.marksPerQuestion;
  const penalty = wrong * perWrong;
  const net = positive - penalty;
  const qualifyingMarks = paper.qualifyingPct == null ? null : (paper.maxMarks * paper.qualifyingPct) / 100;
  return {
    ok: true,
    score: {
      attempted,
      unattempted: paper.questions - attempted,
      positive,
      penalty,
      net,
      accuracy: attempted ? (correct / attempted) * 100 : null,
      pctOfMax: (net / paper.maxMarks) * 100,
      qualifies: qualifyingMarks == null ? null : net >= qualifyingMarks - 1e-9,
      qualifyingMarks,
      correctAnswersLost: penalty / paper.marksPerQuestion,
    },
  };
}

/** The marks lost for one wrong answer in a paper. */
export function penaltyPerWrong(paper: Paper): number {
  return paper.marksPerQuestion * PENALTY_FRACTION;
}

/** "84", "83.33", "-1.67": two decimals at most, no trailing zeros. */
export function formatMarks(n: number): string {
  const rounded = Math.round(n * 100) / 100;
  return (Object.is(rounded, -0) ? 0 : rounded).toFixed(2).replace(/\.?0+$/, "");
}
