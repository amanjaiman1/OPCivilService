import { demonstration, PURE_ENGINES, type DemonstrationEngine } from "../demonstrations";
import { createSession, type DemoEngine, type DemonstrationSession } from "../demo-runtime";
import { appearanceEngine } from "./appearance";
import { focusSessionEngine } from "./focus";
import { intentGoalEngine, intentHabitEngine } from "./intent";
import { loadersEngine } from "./loaders";

/* ════════════════════════════════════════════════════════════════
   PROJECT DISCOVER — the engines, by registry id
   The one table from a demonstration's id to code. A registered,
   engine-ready demonstration starts here; anything else is refused.
   Phase 02 imports this module only with import(), from the Discover
   workspace, so no ordinary page loads INTENT, Focus or theme code
   for a demonstration (tests/discover-demonstrations.test.ts).
   ════════════════════════════════════════════════════════════════ */

type PureEngine = Extract<DemonstrationEngine, "intent-goal" | "intent-habit" | "focus-session" | "appearance" | "loaders">;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const ENGINES: Record<PureEngine, DemoEngine<any, any>> = {
  "intent-goal": intentGoalEngine,
  "intent-habit": intentHabitEngine,
  "focus-session": focusSessionEngine,
  appearance: appearanceEngine,
  loaders: loadersEngine,
};

export class DemonstrationUnavailableError extends Error {
  constructor(id: string, why: string) {
    super(`The demonstration "${id}" can't start here: ${why}.`);
    this.name = "DemonstrationUnavailableError";
  }
}

const isPure = (engine: DemonstrationEngine): engine is PureEngine => (PURE_ENGINES as readonly string[]).includes(engine);

/**
 * Starts a registered, engine-ready demonstration for the account it's
 * opened under (null on the public page). Unknown ids, contract-only
 * entries and engines that aren't pure are refused.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function startDemonstration(id: string, options: { owner?: string | null; start?: number } = {}): DemonstrationSession<any, any> {
  const def = demonstration(id);
  if (!def) throw new DemonstrationUnavailableError(String(id).slice(0, 60), "it isn't registered");
  if (def.readiness !== "engine-ready" || !isPure(def.engine)) throw new DemonstrationUnavailableError(id, "its engine arrives in Phase 02");
  return createSession(def.id, ENGINES[def.engine], options);
}
