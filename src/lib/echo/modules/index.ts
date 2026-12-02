import type { ModuleAction, ModuleData, ModuleParams, ParamsOf } from "../types";
import type { ModuleHandler } from "./handler";
import { graphLink, revisionAdd, revisionReschedule, subjectCreate, topicCreate, topicProgress } from "./syllabus";
import { goalCreate, goalLinkDay, goalUpdate, planCreate, planItemCreate, planItemUpdate, planUpdate } from "./planning";
import { habitCorrect, habitCreate, habitUpdate } from "./habits";
import { bookCreate, bookUpdate, caCreate, caUpdate, mistakeCreate, mistakeUpdate, mockCreate } from "./records";
import { aliasSet, reviewAnswer } from "./reflections";

/* ════════════════════════════════════════════════════════════════
   PROJECT ECHO — the Phase 03 module actions, by name
   One handler per allowlisted action. The agents look an action up
   here and nowhere else; an action without a handler can't be
   reconciled, approved or applied.
   ════════════════════════════════════════════════════════════════ */

export const MODULE_HANDLERS: { readonly [A in ModuleAction]: ModuleHandler<A> } = {
  "topic.progress.set": topicProgress,
  "topic.create": topicCreate,
  "subject.create": subjectCreate,
  "revision.item.add": revisionAdd,
  "revision.item.reschedule": revisionReschedule,
  "roadmap.plan.create": planCreate,
  "roadmap.plan.update": planUpdate,
  "roadmap.item.create": planItemCreate,
  "roadmap.item.update": planItemUpdate,
  "goal.create": goalCreate,
  "goal.update": goalUpdate,
  "goal.link.day": goalLinkDay,
  "habit.create": habitCreate,
  "habit.update": habitUpdate,
  "habit.correct": habitCorrect,
  "mock.create": mockCreate,
  "mistake.create": mistakeCreate,
  "mistake.update": mistakeUpdate,
  "currentAffair.create": caCreate,
  "currentAffair.update": caUpdate,
  "book.create": bookCreate,
  "book.update": bookUpdate,
  "review.answer.record": reviewAnswer,
  "graph.link.create": graphLink,
  "personal.alias.set": aliasSet,
};

export function isModuleAction(action: unknown): action is ModuleAction {
  return typeof action === "string" && Object.prototype.hasOwnProperty.call(MODULE_HANDLERS, action);
}

/** The handler of an action, typed loosely for callers that hold any module's params. */
export function handlerOf(action: ModuleAction): ModuleHandler<ModuleAction> {
  return MODULE_HANDLERS[action] as unknown as ModuleHandler<ModuleAction>;
}

/** Narrows a params object to its action's own shape, when its action is the one named. */
export function paramsOf<A extends ModuleAction>(params: ModuleParams, action: A): ParamsOf<A> | null {
  return params.action === action ? (params as unknown as ParamsOf<A>) : null;
}

export type { ModuleData, ModuleHandler };
