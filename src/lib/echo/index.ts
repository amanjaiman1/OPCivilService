/* ════════════════════════════════════════════════════════════════
   PROJECT ECHO — the data intelligence engine (Phases 01-03)
   An account-aware, deterministic, rule-based engine that turns what a
   student says about their day into field-level proposals across the
   app's modules, and applies approved ones through the app's own
   trusted store actions, with a receipt in the account so each applies
   once, and reads them back from the store and the cloud.

   Echo is internal. No page, component or route imports it
   (tests/echo-isolation.test.ts holds that), it uses no network but the
   model download, no hosted model and no external service, and it
   executes only against synthetic accounts. Phase 04 wires it in
   through EchoAccountRuntime. See docs/echo/PHASE_03_ARCHITECTURE.md.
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
export { MODULE_HANDLERS, isModuleAction } from "./modules";
export { coverageMatrix, coverageMarkdown } from "./registry/coverage";
export { buildConfirmation, REASON_TEXT, WARNING_TEXT, NOTICE_TEXT, ECHO_CONFIRMATION_PROTOCOL, type ConfirmationContract, type ConfirmationItem } from "./confirmation";
export { EchoAccountRuntime, type EchoHost, type RuntimeRefusal } from "./runtime";
export { MemoryExecutionLock, type ExecutionLock } from "./orchestrator/lock";
export { snapshotFromStore } from "./context";
export * from "./types";
