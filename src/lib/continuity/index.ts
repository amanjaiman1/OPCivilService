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
