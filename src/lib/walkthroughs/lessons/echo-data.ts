/* ════════════════════════════════════════════════════════════════
   PROJECT LUMEN — what Echo proposes, for its lesson and practice
   The lesson and Let me try can't run Echo's engine: Echo is reached
   only through its own provider (tests/echo-isolation.test.ts), and a
   practice must never wake a real Echo. So the practice works from these
   two sentences and what Echo's engine proposes for them on the lesson's
   example world (fixtures.ts, echoWorld): this morning's 1 h 30 min of
   Polity is already in the journal.

   Nothing here is invented: tests/lumen-echo.test.ts runs the real engine
   (lib/echo/orchestrator, lib/echo/confirmation) on that world, with and
   without the health permission and with each answer to its question,
   and fails if any field, record, question, option or value below
   differs. If Echo changes how it reads these, the test says so.
   ════════════════════════════════════════════════════════════════ */

export interface EchoValue {
  label: "Before" | "After" | "Adding" | "Difference" | "New";
  value: string;
}

export interface EchoChange {
  /** Echo's change key ("c0.0"). */
  key: string;
  /** The field, as Echo's review titles it. */
  field: string;
  /** The record it touches, when Echo names one. */
  record: string | null;
  /** The module the change lands in. */
  module: "Daily Journal" | "My Health";
  /** The words it came from. */
  said: string;
  /** What Echo needs before it can be saved. */
  needs?: "answer" | "permission";
  /** Ready to save (after the answer or permission, when it needs one). */
  badge: string;
  values: EchoValue[];
}

export interface EchoQuestion {
  key: string;
  text: string;
  options: { label: string; badge: string; values: EchoValue[] }[];
}

export interface EchoExample {
  id: "study" | "water";
  text: string;
  changes: EchoChange[];
  question: EchoQuestion;
  /** The health permission, for a sentence that mentions a health reading. */
  permission?: { key: string; said: string };
}

const STUDY_QUESTION: EchoQuestion = {
  key: "c0.0",
  text: "Add to what's there, or make it the total?",
  options: [
    {
      label: "Add 2 h to the 1 h 30 min already recorded (3 h 30 min)",
      badge: "Adds to what's there",
      values: [
        { label: "Before", value: "1 h 30 min" },
        { label: "After", value: "3 h 30 min" },
        { label: "Adding", value: "2 h" },
      ],
    },
    {
      label: "Make it 2 h in total (it is 1 h 30 min now)",
      badge: "Replaces what's there",
      values: [
        { label: "Before", value: "1 h 30 min" },
        { label: "After", value: "2 h" },
        { label: "Difference", value: "30 min" },
      ],
    },
  ],
};

const STUDY: EchoChange = {
  key: "c0.0",
  field: "Study time",
  record: "Polity & Governance",
  module: "Daily Journal",
  said: "I studied Polity for two hours",
  needs: "answer",
  badge: STUDY_QUESTION.options[0].badge,
  values: STUDY_QUESTION.options[0].values,
};

const REVISION: EchoChange = {
  key: "c1.0",
  field: "Revision sessions",
  record: "Parliament",
  module: "Daily Journal",
  said: "revised Parliament",
  badge: "Adds to the record",
  values: [{ label: "Adding", value: "Parliament" }],
};

export const ECHO_EXAMPLES: readonly EchoExample[] = [
  {
    id: "study",
    text: "I studied Polity for two hours and revised Parliament.",
    changes: [STUDY, REVISION],
    question: STUDY_QUESTION,
  },
  {
    id: "water",
    text: "I studied Polity for two hours, revised Parliament and drank a litre of water.",
    changes: [
      STUDY,
      REVISION,
      {
        key: "c2.0",
        field: "Water",
        record: null,
        module: "My Health",
        said: "drank a litre of water",
        needs: "permission",
        badge: "New record",
        values: [{ label: "New", value: "1 L" }],
      },
    ],
    question: STUDY_QUESTION,
    permission: { key: "c2.0", said: "drank a litre of water" },
  },
];

/** The words Echo shows for the health permission (components/echo/echo-review.tsx). */
export const HEALTH_PERMISSION = {
  title: "Allow Echo to prepare this health entry?",
  allow: "Allow health readings",
  lasts: "For this sitting only. It turns off when you close Echo.",
};

/** Compares two sentences the way the practice does: case, spacing and punctuation don't matter. */
export function sameWords(a: string, b: string): boolean {
  const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  return norm(a) === norm(b);
}
