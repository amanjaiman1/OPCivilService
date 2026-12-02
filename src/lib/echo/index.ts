/* ════════════════════════════════════════════════════════════════
   PROJECT ECHO — Phase 01: the data intelligence foundation
   An account-aware, deterministic, rule-based engine that turns what a
   student says about their day into field-level proposals, and applies
   approved ones through the app's own trusted store actions.

   Phase 01 is internal. No page, component or route imports Echo
   (tests/echo-isolation.test.ts holds that), it uses no network, no
   model and no external service, and it executes only against
   synthetic accounts. See docs/echo/ARCHITECTURE.md.
   ════════════════════════════════════════════════════════════════ */

export { ECHO_CONFIG, ECHO_LIMITS, ECHO_PHASE, SYNTHETIC_ACCOUNT_PREFIX, isSyntheticAccount } from "./config";
export { EchoOrchestrator, ECHO_EXECUTION_PROTOCOL, type ActionReport, type ExecutionReport, type ProposeOptions, type ExecuteOptions } from "./orchestrator";
export { approve, approvalDigest, checkProposal, ECHO_APPROVAL_PROTOCOL, type EchoApproval } from "./actions/protocol";
export { ACTIONS, isAllowlisted, type ActionDefinition } from "./actions/registry";
export type { EchoStorePort, EchoStoreState } from "./actions/adapters";
export { MemoryLedger, type ExecutionTarget, type SyntheticTarget, type ProductionTarget, type IdempotencyLedger } from "./agents/distribution-agent";
export { AGENTS, type AgentContract } from "./agents";
export { buildContext, fingerprintOf, recordFor, type EchoSnapshot, type EchoContext } from "./context";
export { PersonalAliasStore, type PersonalAlias, type AliasExport } from "./personalization";
export { PRIVACY_POLICY, sanitizeDiagnostics, redactDiary } from "./privacy";
export { deterministicInterpreter, validateInterpretation, type LanguageInterpreter } from "./language/interpreter";
export { segment } from "./language/segment";
export { readQuantities } from "./language/quantities";
export { readDates, referenceDay } from "./language/dates";
export { tokenize } from "./language/tokens";
export { FIELD_REGISTRY, FIELD_AUDIT, REGISTRY_VERSION, fieldById, coverageSummary } from "./registry";
export { Lifecycle, TRANSITIONS, type LifecycleState } from "./verification/lifecycle";
export * from "./types";
