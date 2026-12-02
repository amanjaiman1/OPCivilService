import { isValidTimeZone } from "@/lib/zoned-time";
import { ECHO_LIMITS } from "../config";
import type { EchoContext, EchoSnapshot } from "../context";
import { deterministicInterpreter, type LanguageInterpreter } from "../language/interpreter";
import { referenceDay } from "../language/dates";
import { PersonalAliasStore } from "../personalization";
import { redactDiary, sanitizeDiagnostics } from "../privacy";
import { REGISTRY_VERSION } from "../registry";
import { approve as approveResult, batchIdOf, proposalIdOf, toProposal, type EchoApproval } from "../actions/protocol";
import { contextFor } from "../agents/context-agent";
import { runLanguage } from "../agents/language-agent";
import { classifyClause } from "../agents/intent-agent";
import { resolveClauseEntities, type EarlierEntities } from "../agents/entity-agent";
import { mapClause, mergeNights } from "../agents/mapping-agent";
import { commitToVirtual, reconcile } from "../agents/reconciliation-agent";
import { validate } from "../agents/validation-agent";
import { blankItem, VirtualState, type WorkItem } from "../agents/work";
import { distribute, MemoryLedger, type ExecutionTarget, type IdempotencyLedger } from "../agents/distribution-agent";
import { verify, type LocalCheck, type RemoteCheck } from "../agents/verification-agent";
import type { LifecycleState } from "../verification/lifecycle";
import { ComparisonBudget } from "../entities/match";
import { expandClauses } from "./coordination";
import {
  ECHO_RESULT_PROTOCOL,
  type ActionProposal,
  type ActionType,
  type ClauseIntent,
  type ClauseTrace,
  type DiagnosticEvent,
  type EchoRequest,
  type EchoResult,
  type EntityResolution,
  type MappedChange,
  type Notice,
  type ProposalState,
  type ReasonCode,
  type ResultStatus,
  type UnresolvedSegment,
} from "../types";

/* ════════════════════════════════════════════════════════════════
   THE ECHO ORCHESTRATOR
   Runs the agents in order, one request at a time:

     input → language → context → intent → entity → mapping →
     reconciliation → validation → proposal
     ── the confirmation boundary: nothing below runs without the
        person's explicit approval of specific proposals ──
     distribution → verification

   `propose` reads and never writes. `execute` writes only what an
   approval names, only to a synthetic account in Phase 01. Same input,
   same records, same result: no clock is read except the request's
   own reference time, and no randomness is used.
   ════════════════════════════════════════════════════════════════ */

export interface ProposeOptions {
  signal?: AbortSignal;
  /** The signed-in session as it is now. A different account or generation at the end discards the result. */
  session?: { accountId(): string | null; generation(): number };
}

export interface ExecuteOptions {
  signal?: AbortSignal;
}

export const ECHO_EXECUTION_PROTOCOL = "echo.execution/1" as const;

export interface ActionReport {
  proposalId: string;
  action: ActionType | null;
  state: LifecycleState;
  reasons: ReasonCode[];
  history: LifecycleState[];
  local?: LocalCheck;
  remote?: RemoteCheck;
}

export interface ExecutionReport {
  protocol: typeof ECHO_EXECUTION_PROTOCOL;
  batchId: string;
  scope: EchoResult["scope"];
  status: "applied" | "partially_applied" | "refused" | "failed" | "cancelled" | "nothing_to_do";
  /** Writes to different records are separate: each reports its own outcome. */
  atomic: false;
  actions: ActionReport[];
  diagnostics: DiagnosticEvent[];
}

const STATES: ProposalState[] = ["valid", "invalid", "ambiguous", "needs_info", "conflicting", "duplicate", "noop"];
const ATTENTION: ProposalState[] = ["invalid", "ambiguous", "needs_info", "conflicting"];
const SECURITY: ReasonCode[] = ["account_reference_refused", "embedded_instruction_ignored", "destructive_operation_unsupported", "bulk_operation_unsupported"];

function requestProblems(r: EchoRequest): boolean {
  return (
    !r ||
    typeof r.text !== "string" ||
    typeof r.requestId !== "string" ||
    !r.requestId ||
    !r.scope ||
    typeof r.scope.accountId !== "string" ||
    !r.scope.accountId ||
    !Number.isInteger(r.scope.generation) ||
    !r.reference ||
    Number.isNaN(Date.parse(r.reference.now)) ||
    !isValidTimeZone(r.reference.timeZone) ||
    !r.permissions ||
    !r.source ||
    !["typed", "local-speech", "native-transcription"].includes(r.source.kind)
  );
}

export class EchoOrchestrator {
  readonly interpreter: LanguageInterpreter;
  readonly personal: PersonalAliasStore;
  readonly ledger: IdempotencyLedger;

  constructor(options: { interpreter?: LanguageInterpreter; personal?: PersonalAliasStore; ledger?: IdempotencyLedger } = {}) {
    this.interpreter = options.interpreter ?? deterministicInterpreter;
    this.personal = options.personal ?? new PersonalAliasStore();
    this.ledger = options.ledger ?? new MemoryLedger();
  }

  /* ── proposing ──────────────────────────────────────────── */

  async propose(request: EchoRequest, snapshot: EchoSnapshot, options: ProposeOptions = {}): Promise<EchoResult> {
    const diagnostics: DiagnosticEvent[] = [];
    const empty = (status: ResultStatus, reasons: ReasonCode[], extra: Partial<EchoResult> = {}): EchoResult => this.finish(request, { status, reasons, diagnostics, ...extra });
    if (requestProblems(request)) return empty("refused", ["invalid_request"]);
    const { signal } = options;
    const cancelled = () => (signal?.aborted ? empty("cancelled", ["cancelled"]) : null);

    // Context, first without health readings: the language agent needs the names.
    const personal = this.personal.list(request.scope.accountId);
    let ctx = contextFor(request, snapshot, personal, null);
    if (ctx === "scope_mismatch") return empty("refused", ["scope_mismatch"]);
    diagnostics.push({ stage: "input", code: request.source.kind.replace(/-/g, "_"), count: request.text.length });

    const lang = await runLanguage(request, ctx, this.interpreter, signal);
    if ("refused" in lang) return empty("refused", [lang.refused]);
    const input = lang.input;
    diagnostics.push({ stage: "language", code: "clauses", count: input.clauses.length }, { stage: "language", code: "tokens", count: input.tokens.length });
    const stop = cancelled();
    if (stop) return stop;

    // Then with the Life Dashboard, if a clause needs it and the request may read it.
    const full = contextFor(request, snapshot, personal, input);
    if (full === "scope_mismatch") return empty("refused", ["scope_mismatch"]);
    ctx = full;
    for (const [k, n] of Object.entries(ctx.reads)) if (n) diagnostics.push({ stage: "context", code: `read:${k}`, count: n });

    // Intent, entities and mapping, clause by clause.
    const budget = new ComparisonBudget(ECHO_LIMITS.maxFuzzyComparisons);
    const traces: ClauseTrace[] = [];
    const notices: Notice[] = [];
    const unresolved: UnresolvedSegment[] = [];
    let changes: MappedChange[] = [];
    const earlier: EarlierEntities = {};
    const intents: ClauseIntent[] = [];
    const seen = new Map<string, number>();
    const duplicateClauses = new Set<number>();
    // One verb with records of different kinds becomes one clause per record (orchestrator/coordination.ts).
    const clauses = expandClauses(input, ctx, budget);
    if (clauses.length > input.clauses.length) diagnostics.push({ stage: "intent", code: "coordinated_parts", count: clauses.length - input.clauses.length });
    for (const clause of clauses) {
      const intent = classifyClause(clause, ctx);
      intents.push(intent);
      const key = clause.tokens.filter((t) => t.kind !== "punct").map((t) => t.norm).join(" ");
      if (seen.has(key) && intent.kind !== "none" && intent.kind !== "unsupported") duplicateClauses.add(clause.index);
      else seen.set(key, clause.index);
      const date = clause.effectiveDate?.kind === "date" ? clause.effectiveDate.date : clause.effectiveDate ? null : ctx.today;
      const entities: EntityResolution[] = resolveClauseEntities({ clause, intent, ctx, date, earlier, budget });
      for (const r of entities) {
        if (r.status !== "resolved" || !r.selected) continue;
        if (r.role === "subject" || r.role === "to_subject") earlier.subject = r.selected;
        // "Studied Fundamental Rights for two hours and revised it": the topic behind the subject.
        const viaTopic = r.selected.evidence.find((e) => e.startsWith("subject_of_topic:"))?.slice("subject_of_topic:".length);
        const topic = viaTopic ? ctx.entities("topic").find((t) => t.id === viaTopic) : undefined;
        if (topic) earlier.topic = { kind: "topic", id: topic.id, label: topic.label, parentId: topic.parentId, tier: "exact", score: 1, evidence: ["named_earlier"] };
        if (r.role === "topic") {
          earlier.topic = r.selected;
          const subject = ctx.entities("subject").find((s) => s.id === r.selected?.parentId);
          if (subject) earlier.subject = { kind: "subject", id: subject.id, label: subject.label, tier: "exact", score: 1, evidence: ["subject_of_topic"] };
        }
      }
      const mapped = mapClause({ clause, intent, entities, ctx, timeFormat: request.reference.timeFormat ?? "12h", clarifications: (request.clarifications ?? []).slice(0, ECHO_LIMITS.maxClarifications) });
      changes.push(...mapped.changes);
      notices.push(...mapped.notices);
      const reason = intent.unsupported?.reason;
      if ((intent.kind === "none" || intent.kind === "unsupported") && reason) unresolved.push({ text: clause.text, span: clause.span, reason });
      else if (!mapped.changes.length && !mapped.notices.length) unresolved.push({ text: clause.text, span: clause.span, reason: "no_recordable_information" });
      traces.push({
        index: clause.index,
        text: clause.text,
        span: clause.span,
        intent: intent.kind,
        mode: intent.mode,
        category: intent.category,
        evidence: intent.evidence,
        date: clause.effectiveDate,
        quantities: clause.quantities.map((q) => ({ kind: q.kind, value: q.value, unit: q.unit, text: q.text, incremental: q.incremental })),
        entities,
        changes: mapped.changes.map((c) => c.key),
        issues: reason ? [reason] : [],
      });
    }
    // A request that names another account, carries an instruction or markup,
    // or asks to delete or bulk-change records is refused whole: what's left
    // of it could mean something else without the refused part.
    const refusals = [...new Set(intents.flatMap((i) => (i.unsupported && SECURITY.includes(i.unsupported.reason) ? [i.unsupported.reason] : [])))];
    if (refusals.length) {
      diagnostics.push({ stage: "intent", code: "request_refused", count: refusals.length });
      return empty("refused", refusals, { clauses: traces, unresolved, input: { original: input.original, normalized: input.normalized }, contextFingerprint: ctx.contextFingerprint });
    }
    changes = mergeNights(changes);
    for (const t of traces) t.changes = changes.filter((c) => c.clauseIndex === t.index).map((c) => c.key);
    diagnostics.push(
      { stage: "intent", code: "classified", count: intents.length },
      { stage: "entity", code: "fuzzy_comparisons", count: budget.used },
      { stage: "mapping", code: "changes", count: changes.length },
    );
    if (budget.exhausted) diagnostics.push({ stage: "entity", code: "fuzzy_budget_exhausted" });
    if (changes.length > ECHO_LIMITS.maxProposals) return empty("refused", ["too_many_proposals"], { contextFingerprint: ctx.contextFingerprint });
    const stop2 = cancelled();
    if (stop2) return stop2;

    // Reconcile and validate each change against the records as they would be.
    const virtual = new VirtualState(ctx);
    const items: WorkItem[] = [];
    for (const change of changes) {
      if (duplicateClauses.has(change.clauseIndex)) {
        const dup = blankItem(change);
        dup.state = "duplicate";
        dup.reasons.push("duplicate_in_request");
        items.push(validate(dup, virtual, request));
        continue;
      }
      const reconciled = reconcile(change, virtual, request);
      reconciled.dependsOn = [...new Set(reconciled.scopes.flatMap((s) => virtual.committed(s)))];
      const checked = validate(reconciled, virtual, request);
      if (checked.state === "valid") commitToVirtual(checked, virtual);
      items.push(checked);
    }
    markConflicts(items);
    diagnostics.push({ stage: "reconciliation", code: "items", count: items.length }, { stage: "validation", code: "valid", count: items.filter((i) => i.state === "valid").length });

    // Proposals.
    const batchId = batchIdOf(request, input.normalized, ctx.contextFingerprint);
    const proposals: ActionProposal[] = items.map((item) => {
      const p = toProposal(item, ctx as EchoContext, request, batchId);
      p.dependsOn = item.dependsOn.map((k) => proposalIdOf(batchId, k));
      p.evidence.intent = intents[item.change.clauseIndex]?.evidence ?? [];
      // Applied by an earlier run of this same request: nothing more to do.
      if (p.state === "valid" && this.ledger.has(request.scope.accountId, p.idempotencyKey)) {
        p.state = "noop";
        p.operation = "noop";
        p.reasons = [...p.reasons, "already_applied"];
        p.params = null;
      }
      return p;
    });

    // The session may have moved on while this ran.
    if (options.session && (options.session.accountId() !== request.scope.accountId || options.session.generation() !== request.scope.generation)) {
      return empty("stale_account", ["account_changed"], { contextFingerprint: ctx.contextFingerprint, batchId });
    }
    const stop3 = cancelled();
    if (stop3) return stop3;

    const buckets = Object.fromEntries(STATES.map((s) => [s, proposals.filter((p) => p.state === s).map((p) => p.proposalId)])) as Record<ProposalState, string[]>;
    const needsAttention = proposals.some((p) => ATTENTION.includes(p.state));
    const refusedAll = !proposals.length && !notices.length && unresolved.length > 0 && unresolved.every((u) => SECURITY.includes(u.reason));
    const status: ResultStatus = refusedAll ? "refused" : needsAttention ? "needs_attention" : buckets.valid.length ? "ok" : "nothing_to_record";
    const reasons = [...new Set(unresolved.map((u) => u.reason))];
    for (const s of STATES) if (buckets[s].length) diagnostics.push({ stage: "validation", code: `state:${s}`, count: buckets[s].length });

    return this.finish(request, {
      status,
      reasons,
      diagnostics,
      batchId,
      contextFingerprint: ctx.contextFingerprint,
      input: { original: input.original, normalized: input.normalized },
      clauses: traces,
      proposals,
      notices,
      unresolved,
      buckets,
    });
  }

  private finish(request: EchoRequest, parts: Partial<EchoResult> & { status: ResultStatus; reasons: ReasonCode[]; diagnostics: DiagnosticEvent[] }): EchoResult {
    const valid = !requestProblems(request);
    const result: EchoResult = {
      protocol: ECHO_RESULT_PROTOCOL,
      requestId: valid ? request.requestId : "",
      batchId: parts.batchId ?? "",
      scope: valid ? { ...request.scope } : { accountId: "", generation: 0 },
      registryVersion: REGISTRY_VERSION,
      contextFingerprint: parts.contextFingerprint ?? "",
      reference: valid ? { today: referenceDay(request.reference), timeZone: request.reference.timeZone } : { today: "", timeZone: "" },
      interpreter: this.interpreter.id,
      input: parts.input ?? { original: valid ? request.text : "", normalized: "" },
      status: parts.status,
      clauses: parts.clauses ?? [],
      proposals: parts.proposals ?? [],
      notices: parts.notices ?? [],
      unresolved: parts.unresolved ?? [],
      buckets: parts.buckets ?? (Object.fromEntries(STATES.map((s) => [s, []])) as unknown as Record<ProposalState, string[]>),
      reasons: parts.reasons,
      diagnostics: sanitizeDiagnostics(parts.diagnostics),
    };
    return redactDiary(result);
  }

  /* ── the confirmation boundary ──────────────────────────── */

  approve(result: EchoResult, proposalIds: string[], approvedAt: string): EchoApproval | { refused: ReasonCode; proposalId?: string } {
    return approveResult(result, proposalIds, approvedAt);
  }

  /* ── executing ──────────────────────────────────────────── */

  async execute(result: EchoResult, approval: EchoApproval, target: ExecutionTarget, options: ExecuteOptions = {}): Promise<ExecutionReport> {
    const dist = distribute({ result, approval, target, ledger: this.ledger, signal: options.signal });
    const diagnostics = [...dist.diagnostics];
    let outcomes = dist.outcomes.map((o) => ({ ...o, local: undefined as LocalCheck | undefined, remote: undefined as RemoteCheck | undefined }));
    if (target.kind === "synthetic" && dist.writes.length) {
      const v = await verify({ result, target, distribution: dist });
      outcomes = v.outcomes.map((o) => ({ ...o, local: o.local, remote: o.remote }));
      diagnostics.push(...v.diagnostics);
    }
    const actions: ActionReport[] = outcomes.map((o) => ({
      proposalId: o.proposalId,
      action: o.proposal?.action ?? null,
      state: o.lifecycle.state,
      reasons: [...o.lifecycle.reasons],
      history: [...o.lifecycle.history],
      ...(o.local ? { local: o.local } : {}),
      ...(o.remote ? { remote: o.remote } : {}),
    }));
    const done = actions.filter((a) => ["applied_locally", "content_verified", "already_applied"].includes(a.state)).length;
    const status: ExecutionReport["status"] = !actions.length
      ? "nothing_to_do"
      : done === actions.length
        ? "applied"
        : done > 0
          ? "partially_applied"
          : actions.every((a) => a.state === "cancelled")
            ? "cancelled"
            : actions.some((a) => a.state === "failed" || a.state === "verification_failed")
              ? "failed"
              : "refused";
    return { protocol: ECHO_EXECUTION_PROTOCOL, batchId: result.batchId, scope: { ...result.scope }, status, atomic: false, actions, diagnostics: sanitizeDiagnostics(diagnostics) };
  }
}

/**
 * Two explicit totals for the same value in one request ("set Polity to
 * two hours … set it to three") can't both be kept: both, and anything
 * built on them, are marked conflicting for the person to choose.
 */
function markConflicts(items: WorkItem[]): void {
  const sets = new Map<string, WorkItem[]>();
  for (const item of items) {
    if (item.change.mode !== "set" || item.change.value === null) continue;
    for (const s of item.scopes) sets.set(s, [...(sets.get(s) ?? []), item]);
  }
  const conflicted = new Set<string>();
  for (const list of sets.values()) {
    const values = new Set(list.map((i) => i.change.value));
    if (list.length > 1 && values.size > 1) for (const i of list) conflicted.add(i.change.key);
  }
  if (!conflicted.size) return;
  for (const item of items) {
    if (conflicted.has(item.change.key) || item.dependsOn.some((k) => conflicted.has(k))) {
      conflicted.add(item.change.key);
      item.state = "conflicting";
      if (!item.reasons.includes("conflicting_values")) item.reasons.push("conflicting_values");
      item.params = null;
    }
  }
}
