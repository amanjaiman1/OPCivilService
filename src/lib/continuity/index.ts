/* ECHO CONTINUITY — the shared intelligence foundation (see docs/continuity/01-architecture.md). */

export type * from "./types";
export { ALL_FEATURES, buildContext, syncOf, type ContextInput, type ContinuitySource } from "./context";
export { hashText, sourceVersions, versionOf } from "./fingerprint";
export {
  completionIndex,
  continuation,
  dayRecord,
  daySummary,
  dayWords,
  goalData,
  goalProgress,
  lastRecorded,
  passIndex,
  recallIndex,
  revisionPlannedAs,
  revisionWorkload,
  roadmapCommitments,
  topicName,
  type Commitment,
  type Continuation,
  type DayRecord,
  type DueRevision,
  type RevisionWorkload,
} from "./selectors";
export { COVERAGE_BASIS, learningSummary, measureText, ratio, REVISION_BASIS, subjectLearning } from "./learning";
export { decisionFor, stillCurrent, withDecisions, type DecisionStatus } from "./lifecycle";
export { prioritize, type Priorities } from "./priority";
export { dailyBriefing, type Briefing } from "./briefing";

/* Phase 02 · HORIZON: capacity, availability, allocation, the planner, the comeback, Foresight. */
export { formatAmount, formatMinutes, formatPace, isPlannable, quantityOf, sameKind, type NotPlannable, type QuantityKind, type QuantitySpec } from "./quantity";
export { availabilityKey, cleanAvailability, dayMinutes, MAX_DAY_MINUTES, NO_AVAILABILITY, saidAnything, withAvailability, type Availability, type AvailabilityProblem, type DaySource } from "./availability";
export { datesIn, dayCovering, EPSILON, planDays, workload, type EligibleDay, type ExcludedDay, type FixedWork, type PlanWindow, type UnitEstimate, type Workload, type WorkloadInput, type WorkloadStatus } from "./capacity";
export { collectTasks, compareTasks, datedElsewhere, NO_ESTIMATES, recordedRevisionMinutes, revisionEstimate, weekPlanFor, type Estimates, type PlanTask, type TaskKind, type TaskScope } from "./work";
export { allocate, placedIds, type Allocation, type AllocateOptions, type DayPlan, type Slot, type Unplaced, type UnplacedReason } from "./allocate";
export { buildPlan, planPeriod, shortfallWords, workloadWords, type PlanInputs } from "./planner";
export { comebackDecision, comebackOf, COMEBACK_ID, GAP_DAYS, lastActivityWords, type Comeback, type ComebackCount, type ComebackState } from "./comeback";
export { compareScenarios, runScenario, scenarioAvailability, scenarioBase, scenarioGoals, type ScenarioSource } from "./foresight";
export { readMinutes, readNumber, readPlanningWords, type PlanningRead } from "./plan-words";
