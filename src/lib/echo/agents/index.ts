import type { StageName } from "../types";

/* ════════════════════════════════════════════════════════════════
   PROJECT ECHO — the nine agents
   Each is a module with one job, a typed input and output, and no
   access beyond what it is handed. Only the Distribution Agent can
   write, only through the action allowlist, and only to a synthetic
   account in Phase 01. They are internal: nothing here is shown to a
   student, and the Echo Orchestrator is the only caller.
   ════════════════════════════════════════════════════════════════ */

export interface AgentContract {
  name: string;
  module: string;
  stage: StageName;
  does: string;
  input: string;
  output: string;
  reads: string;
  writes: "nothing" | "allowlisted actions on a synthetic account";
}

export const AGENTS: readonly AgentContract[] = [
  {
    name: "Context Agent",
    module: "agents/context-agent.ts",
    stage: "context",
    does: "Builds the account context: names, records, fingerprints. Refuses a snapshot from another account.",
    input: "EchoRequest, EchoSnapshot, confirmed personal aliases",
    output: "EchoContext | 'scope_mismatch'",
    reads: "The snapshot's listed collections; Life Dashboard only with permission and need; never the diary",
    writes: "nothing",
  },
  {
    name: "Language Agent",
    module: "agents/language-agent.ts",
    stage: "language",
    does: "Normalises text into clauses with amounts, units, dates, tense and markers; validates any interpreter's output.",
    input: "Request text and reference time, the account's protected names",
    output: "NormalizedInput | refusal",
    reads: "The text only",
    writes: "nothing",
  },
  {
    name: "Intent Agent",
    module: "agents/intent-agent.ts",
    stage: "intent",
    does: "Classifies each clause: record kind, add/set/unspecified, or a refusal (destructive, bulk, another account, embedded instruction, question, negation).",
    input: "Clause, context",
    output: "ClauseIntent",
    reads: "The clause; record names to recognise clauses without a verb",
    writes: "nothing",
  },
  {
    name: "Entity Agent",
    module: "agents/entity-agent.ts",
    stage: "entity",
    does: "Finds the subjects, topics, books, goals, milestones, habits and planned items named, in evidence tiers; never picks between close candidates.",
    input: "Clause, intent, context, the clause's date, entities named earlier",
    output: "EntityResolution[]",
    reads: "The account's record names and ids",
    writes: "nothing",
  },
  {
    name: "Field Mapping Agent",
    module: "agents/mapping-agent.ts",
    stage: "mapping",
    does: "Turns intents, amounts and records into field-level changes against the registry; applies clarifications; emits notices where the app fills a value in itself.",
    input: "Clause, intent, entities, context, clarifications",
    output: "MappedChange[], Notice[]",
    reads: "The registry; goal and habit settings",
    writes: "nothing",
  },
  {
    name: "Reconciliation Agent",
    module: "agents/reconciliation-agent.ts",
    stage: "reconciliation",
    does: "Measures each change against the record as it stands, with the request's earlier changes applied: create, increment, replace, already recorded, or ask.",
    input: "MappedChange, virtual state",
    output: "WorkItem (existing, proposed, delta, operation, parameters)",
    reads: "The target record, as a copy it changes in memory",
    writes: "nothing",
  },
  {
    name: "Validation Agent",
    module: "agents/validation-agent.ts",
    stage: "validation",
    does: "Runs the app's own rules on the record as it would be, plus the registry allowlist and permissions; decides the proposal state.",
    input: "WorkItem, virtual state, request permissions",
    output: "WorkItem with state, reasons, options",
    reads: "The target record (copy)",
    writes: "nothing",
  },
  {
    name: "Distribution Agent",
    module: "agents/distribution-agent.ts",
    stage: "distribution",
    does: "Applies approved, valid, allowlisted proposals through the trusted store actions, after checking scope, approval digest, dependencies, the idempotency ledger and record fingerprints.",
    input: "EchoResult, EchoApproval, ExecutionTarget",
    output: "Outcomes per proposal, the writes made",
    reads: "The target store",
    writes: "allowlisted actions on a synthetic account",
  },
  {
    name: "Verification Agent",
    module: "agents/verification-agent.ts",
    stage: "verification",
    does: "Reads every written record back, compares field by field and checks nothing else changed; then confirms the cloud copy when it can.",
    input: "Distribution result, target",
    output: "Outcomes with local and remote verification",
    reads: "The target store and, when available, its cloud copy",
    writes: "nothing",
  },
];
