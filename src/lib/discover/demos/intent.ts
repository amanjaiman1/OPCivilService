import { recognizeIntent } from "../../intent/recognize";
import type { IntentAnswer, IntentEntity, IntentResult } from "../../intent/types";
import { DemoActionError, type DemoEngine } from "../demo-runtime";
import { DEMO_SUBJECTS, DEMO_TODAY, GOAL_SENTENCES, HABIT_SENTENCES } from "./fixtures";

/* ════════════════════════════════════════════════════════════════
   PROJECT DISCOVER — "Write a goal" and "Write a habit"
   The real INTENT recogniser (lib/intent/recognize.ts), which is pure:
   a bounded string, regular expressions, no network and no model. It
   reads the sentence against made-up subjects and a fixed today, and
   the demonstration shows what the real form would understand.

   "Save" here is simulated: it marks the state saved and nothing else.
   An answer that would open another form in the app (`href`) is shown
   as a sentence, never followed.
   ════════════════════════════════════════════════════════════════ */

export interface IntentView {
  title: string;
  state: IntentResult["state"];
  understood: string[];
  missing: IntentResult["missing"];
  question: { id: string; text: string; options: { id: string; label: string }[] } | null;
  note: string | null;
  /** What the real form would do next, when the answer points to another form. */
  elsewhere: string | null;
}

export interface IntentDemoState {
  entity: IntentEntity;
  text: string;
  answer: IntentAnswer | null;
  view: IntentView | null;
  /** True after the simulated save. Nothing was written anywhere. */
  saved: boolean;
  simulated: true;
}

export type IntentDemoAction =
  | { type: "type"; text: string }
  | { type: "example"; index: number }
  | { type: "answer"; option: string }
  | { type: "save" }
  | { type: "clear" };

const MAX_TEXT = 200;

function read(entity: IntentEntity, text: string, answer: IntentAnswer | null): IntentView | null {
  if (!text.trim()) return null;
  const r = recognizeIntent(text, {
    entity,
    today: DEMO_TODAY,
    subjects: DEMO_SUBJECTS.map((s) => ({ id: s.id, name: s.name })),
    dailyHourTarget: 6,
    timeFormat: "12h",
    ...(answer ? { answer } : {}),
  });
  return {
    title: r.title,
    state: r.state,
    understood: r.understood.map((u) => u.label),
    missing: [...r.missing],
    question: r.clarify ? { id: r.clarify.id, text: r.clarify.question, options: r.clarify.options.map((o) => ({ id: o.id, label: o.label })) } : null,
    note: r.note ?? null,
    elsewhere: answer?.href ? "In the app, this answer opens the other form." : null,
  };
}

function engineFor(entity: IntentEntity, examples: readonly string[]): DemoEngine<IntentDemoState, IntentDemoAction> {
  const fresh = (): IntentDemoState => ({ entity, text: "", answer: null, view: null, saved: false, simulated: true });
  return {
    init: fresh,
    reduce(state, action) {
      switch (action.type) {
        case "type": {
          const text = String(action.text ?? "").slice(0, MAX_TEXT);
          return { ...state, text, answer: null, view: read(entity, text, null), saved: false };
        }
        case "example": {
          const text = examples[action.index];
          if (text === undefined) throw new DemoActionError("There's no example with that number.");
          return { ...state, text, answer: null, view: read(entity, text, null), saved: false };
        }
        case "answer": {
          const r = state.text.trim()
            ? recognizeIntent(state.text, { entity, today: DEMO_TODAY, subjects: DEMO_SUBJECTS.map((s) => ({ id: s.id, name: s.name })), dailyHourTarget: 6, timeFormat: "12h" })
            : null;
          const option = r?.clarify?.options.find((o) => o.id === action.option);
          if (!option) throw new DemoActionError("That answer isn't one of the choices.");
          const answer = { ...option.answer };
          return { ...state, answer, view: read(entity, state.text, answer), saved: false };
        }
        case "save": {
          if (!state.view || state.view.missing.length > 0 || state.view.question) throw new DemoActionError("The form needs an answer before it can be saved.");
          return { ...state, saved: true };
        }
        case "clear":
          return fresh();
        default:
          throw new DemoActionError("Unknown action.");
      }
    },
  };
}

export const intentGoalEngine = engineFor("goal", GOAL_SENTENCES);
export const intentHabitEngine = engineFor("habit", HABIT_SENTENCES);
