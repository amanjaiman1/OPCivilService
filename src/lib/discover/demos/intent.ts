import { goalCapability, goalTypeOf, habitCapability } from "../../intent/capabilities";
import { recognizeIntent } from "../../intent/recognize";
import type { IntentAnswer, IntentEntity, IntentResult } from "../../intent/types";
import { DemoActionError, type DemoEngine } from "../demo-runtime";
import { DEMO_SUBJECTS, DEMO_TODAY, GOAL_SENTENCES, HABIT_SENTENCES } from "./fixtures";

/* ════════════════════════════════════════════════════════════════
   PROJECT DISCOVER — "Write a goal" and "Write a habit"
   The real INTENT recogniser (lib/intent/recognize.ts), which is pure:
   a bounded string, regular expressions, no network and no model. It
   reads the sentence against made-up subjects and a fixed today, and
   the demonstration shows what the real form would understand, which
   record would keep it up to date (lib/intent/capabilities.ts), and the
   one question the form asks when the words could mean two things.

   "Save" here is simulated: it marks the state saved and nothing else.
   An answer that would open another form in the app (`href`) is shown
   as a sentence, never followed.
   ════════════════════════════════════════════════════════════════ */

export interface IntentTracking {
  /** Records keep it up to date (true), or the student ticks it off (false). */
  automatic: boolean;
  /** The module whose records move it: "Daily Journal", "My Health"; null when the student does. */
  module: string | null;
  /** One sentence, from the capability: how progress moves. */
  how: string;
}

export interface IntentView {
  title: string;
  state: IntentResult["state"];
  understood: string[];
  missing: IntentResult["missing"];
  question: { id: string; text: string; options: { id: string; label: string }[] } | null;
  note: string | null;
  tracking: IntentTracking | null;
  /** What the real form would do next, when the answer points to another form. */
  elsewhere: string | null;
}

export interface IntentDemoState {
  entity: IntentEntity;
  text: string;
  answer: IntentAnswer | null;
  /** The recogniser's own result, for the real IntentInput component. */
  result: IntentResult | null;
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

function recognise(entity: IntentEntity, text: string, answer: IntentAnswer | null): IntentResult | null {
  if (!text.trim()) return null;
  return recognizeIntent(text, {
    entity,
    today: DEMO_TODAY,
    subjects: DEMO_SUBJECTS.map((s) => ({ id: s.id, name: s.name })),
    dailyHourTarget: 6,
    timeFormat: "12h",
    ...(answer ? { answer } : {}),
  });
}

function trackingOf(entity: IntentEntity, r: IntentResult): IntentTracking | null {
  if (entity === "goal") {
    if (!r.goal) return null;
    const cap = goalCapability(goalTypeOf({ metric: r.goal.metric, target: r.quantity?.value ?? 1 }));
    const subject = DEMO_SUBJECTS.find((s) => s.id === r.subjectId)?.name;
    return { automatic: cap.module !== null, module: cap.module, how: cap.updates.replace("{subject}", subject ?? "your subjects") };
  }
  if (!r.habit) return null;
  const cap = habitCapability(r.habit.metric);
  return { automatic: r.habit.source !== "manual" && cap.module !== null, module: r.habit.source === "manual" ? null : cap.module, how: r.habit.source === "manual" ? "No record can show this, so you tick it off yourself." : cap.records };
}

function read(entity: IntentEntity, text: string, answer: IntentAnswer | null): { result: IntentResult | null; view: IntentView | null } {
  const r = recognise(entity, text, answer);
  if (!r) return { result: null, view: null };
  return {
    result: r,
    view: {
      title: r.title,
      state: r.state,
      understood: r.understood.map((u) => u.label),
      missing: [...r.missing],
      question: r.clarify ? { id: r.clarify.id, text: r.clarify.question, options: r.clarify.options.map((o) => ({ id: o.id, label: o.label })) } : null,
      note: r.note ?? null,
      tracking: trackingOf(entity, r),
      elsewhere: answer?.href ? "In the app, this answer opens the other form." : null,
    },
  };
}

function engineFor(entity: IntentEntity, examples: readonly string[]): DemoEngine<IntentDemoState, IntentDemoAction> {
  const fresh = (): IntentDemoState => ({ entity, text: "", answer: null, result: null, view: null, saved: false, simulated: true });
  return {
    init: fresh,
    reduce(state, action) {
      switch (action.type) {
        case "type": {
          const text = String(action.text ?? "").slice(0, MAX_TEXT);
          return { ...state, text, answer: null, ...read(entity, text, null), saved: false };
        }
        case "example": {
          const text = examples[action.index];
          if (text === undefined) throw new DemoActionError("There's no example with that number.");
          return { ...state, text, answer: null, ...read(entity, text, null), saved: false };
        }
        case "answer": {
          const r = recognise(entity, state.text, null);
          const option = r?.clarify?.options.find((o) => o.id === action.option);
          if (!option) throw new DemoActionError("That answer isn't one of the choices.");
          const answer = { ...option.answer };
          return { ...state, answer, ...read(entity, state.text, answer), saved: false };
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
