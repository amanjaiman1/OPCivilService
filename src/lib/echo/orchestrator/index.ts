import type { ISODate } from "@/lib/types";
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
import { mapPlanned, plannedProblems } from "../agents/plan-agent";
import { blankItem, VirtualState, type WorkItem } from "../agents/work";
import { distribute, MemoryLedger, type AccountTarget, type CommitOperation, type CommitOutcome, type ExecutionTarget, type IdempotencyLedger, type Outcome } from "../agents/distribution-agent";
import {
  ACCOUNT_VERIFIED_STATES,
  compareRemote,
  remoteKeysOf,
  verificationDiagnostics,
  verify,
  verifyLocal,
  writtenKeys,
  type LocalCheck,
  type RemoteCheck,
} from "../agents/verification-agent";
import type { ReadState } from "../agents/readback";
import { Lifecycle, type LifecycleState } from "../verification/lifecycle";
import { foldIntoOpenRecord, isOpenRecord } from "../modules/fold";
import { MemoryExecutionLock, type ExecutionLock } from "./lock";
import type { PersonalAlias } from "../personalization";
import { ComparisonBudget } from "../entities/match";
import { expandClauses } from "./coordination";
import { applyCorrections } from "../session/corrections";
import {
  ECHO_RESULT_PROTOCOL,
  type ActionProposal,
  type ActionType,
  type ClauseIntent,
  type ClauseTrace,
  type DiagnosticEvent,
  type EchoRequest,
  type EchoResult,
  type EntityKind,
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
   approval names: to a synthetic account's store, or to a signed-in
   account's working copy that only the server can save. Same input,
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
  /** ISO time of the execution on the host's clock (approvals expire). The approval's own time when not given. */
  now?: string;
  /** The device's calendar day, for writers that stamp it. The request's day when not given. */
  deviceDay?: ISODate;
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
  /** "conflicted": applied, but the cloud's copy of a record differs from the device's: look at it. */
  status: "applied" | "partially_applied" | "conflicted" | "refused" | "failed" | "cancelled" | "nothing_to_do";
  /**
   * false: writes to different records are separate, each reports its own outcome.
   * true: a signed-in account's save, which the server took (or refused) in one
   * transaction with its receipts: what was saved was saved together.
   */
  atomic: boolean;
  actions: ActionReport[];
  diagnostics: DiagnosticEvent[];
}

/** Why an account save didn't happen, by the server's answer. */
const COMMIT_REASON: Record<Exclude<CommitOutcome["status"], "saved" | "replayed">, ReasonCode> = {
  disabled: "echo_paused",
  recovered: "account_recovered",
  conflict: "commit_conflict",
  outdated: "commit_outdated",
  refused: "commit_refused",
  limited: "commit_limited",
  missing: "not_saved",
  invalid: "not_saved",
  unavailable: "server_authority_missing",
  unconfirmed: "commit_unconfirmed",
  expired: "commit_expired",
  out_of_scope: "commit_out_of_scope",
};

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
    !["typed", "local-speech", "native-transcription"].includes(r.source.kind) ||
    plannedProblems(r.planned).length > 0 ||
    // ECHO CONTINUITY · ONE ECHO: an undo names the save it takes back, and only planned operations can.
    (r.undoOf !== undefined && (typeof r.undoOf !== "string" || !/^eb_[0-9a-f]{22}$/.test(r.undoOf) || !r.planned?.length))
  );
}

/** The account's own confirmed words (profile.echo.aliases), as the context reads aliases. */
function aliasesOf(snapshot: EchoSnapshot, accountId: string): PersonalAlias[] {
  const list = snapshot?.profile?.echo?.aliases ?? [];
  return list
    .filter((a) => a && typeof a.phrase === "string" && typeof a.recordId === "string" && typeof a.kind === "string")
    .map((a) => ({ id: a.id, accountId, phrase: a.phrase.split(" ").filter(Boolean), kind: a.kind as EntityKind, recordId: a.recordId, confirmedAt: a.at }));
}

export class EchoOrchestrator {
  readonly interpreter: LanguageInterpreter;
  readonly personal: PersonalAliasStore;
  readonly ledger: IdempotencyLedger;
  readonly lock: ExecutionLock;

  constructor(options: { interpreter?: LanguageInterpreter; personal?: PersonalAliasStore; ledger?: IdempotencyLedger; lock?: ExecutionLock } = {}) {
    this.interpreter = options.interpreter ?? deterministicInterpreter;
    this.personal = options.personal ?? new PersonalAliasStore();
    this.ledger = options.ledger ?? new MemoryLedger();
    this.lock = options.lock ?? new MemoryExecutionLock();
  }

  /* ── proposing ──────────────────────────────────────────── */

  async propose(request: EchoRequest, snapshot: EchoSnapshot, options: ProposeOptions = {}): Promise<EchoResult> {
    const diagnostics: DiagnosticEvent[] = [];
    const empty = (status: ResultStatus, reasons: ReasonCode[], extra: Partial<EchoResult> = {}): EchoResult => this.finish(request, { status, reasons, diagnostics, ...extra });
    if (requestProblems(request)) return empty("refused", ["invalid_request"]);
    const { signal } = options;
    const cancelled = () => (signal?.aborted ? empty("cancelled", ["cancelled"]) : null);

    // Context, first without health readings: the language agent needs the names.
    // Personal words: the ones this session confirmed, and the account's own, kept in its profile.
    const own = aliasesOf(snapshot, request.scope.accountId);
    const personal = [...this.personal.list(request.scope.accountId).filter((a) => !own.some((o) => o.kind === a.kind && o.phrase.join(" ") === a.phrase.join(" "))), ...own];
    const receipts = new Set((snapshot?.profile?.echo?.receipts ?? []).map((r) => r.id));
    let ctx = contextFor(request, snapshot, personal, null);
    if (ctx === "scope_mismatch") return empty("refused", ["scope_mismatch"]);
    diagnostics.push({ stage: "input", code: request.source.kind.replace(/-/g, "_"), count: request.text.length });

    // ECHO CONTINUITY: a reviewed plan's changes are data already. No words are read; from here
    // on they are reconciled, validated and proposed exactly as changes read from words are.
    if (request.planned?.length) {
      const planned = mapPlanned(request.planned, ctx);
      diagnostics.push({ stage: "mapping", code: "planned", count: planned.changes.length });
      return this.settle(request, ctx, planned.changes, {
        intents: planned.intents,
        traces: planned.traces,
        notices: [],
        unresolved: [],
        duplicateClauses: new Set(),
        input: { original: request.text, normalized: request.text },
        diagnostics,
        receipts,
        options,
      });
    }

    // Repairs said within the words themselves ("three hours today, no, two and a half"), as the
    // voice session applies them to a recording: typed or spoken, a value taken back never counts.
    // (A recording already repaired has nothing left to repair: this changes nothing for it.)
    const repair = applyCorrections("", request.text, request.reference);
    if (repair.kind === "applied") diagnostics.push({ stage: "input", code: "repaired", count: repair.edits.length });
    const lang = await runLanguage(repair.kind === "applied" ? { ...request, text: repair.text } : request, ctx, this.interpreter, signal);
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
    /** The record the request created last that later words can describe ("put it under …"). */
    let open: MappedChange | null = null;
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
      const entities: EntityResolution[] = resolveClauseEntities({ clause, intent, ctx, date, earlier, budget, original: input.original });
      for (const r of entities) {
        if (r.status !== "resolved" || !r.selected) continue;
        if (r.selected.kind === "topic" && ["topic", "source_topic", "target_topic"].includes(r.role) && !(earlier.topics ?? []).some((t) => t.id === r.selected!.id)) earlier.topics = [...(earlier.topics ?? []), r.selected];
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
      const mapped = mapClause({ clause, intent, entities, ctx, timeFormat: request.reference.timeFormat ?? "12h", clarifications: (request.clarifications ?? []).slice(0, ECHO_LIMITS.maxClarifications), original: input.original, reference: request.reference });
      // Words about a record made earlier in the request go into that record: "put it under …",
      // or a second sentence about the same mock ("my mock had sixty-five correct answers").
      const secondMockClause = intent.kind === "mock.record" && open?.target.kind === "module" && open.target.action === "mock.create" && mapped.changes.length === 1 && mapped.changes[0].target.kind === "module" && mapped.changes[0].target.action === "mock.create" && mapped.changes[0].target.data.score === null && mapped.changes[0].target.data.max === null && mapped.changes[0].target.data.name === null;
      let folded: ReasonCode | null | undefined;
      if (intent.kind === "record.attribute" || secondMockClause) {
        folded = foldIntoOpenRecord(open, clause, intent, input.original);
        mapped.changes = [];
        if (folded === null && open) notices.push({ code: "folded_into_earlier_record", module: open.module, clauseIndex: clause.index });
      }
      for (const c of mapped.changes) if (isOpenRecord(c)) open = c;
      changes.push(...mapped.changes);
      notices.push(...mapped.notices);
      const reason = intent.unsupported?.reason;
      if ((intent.kind === "none" || intent.kind === "unsupported") && reason) unresolved.push({ text: clause.text, span: clause.span, reason });
      else if (folded) unresolved.push({ text: clause.text, span: clause.span, reason: folded });
      else if (!mapped.changes.length && !mapped.notices.length && folded !== null) unresolved.push({ text: clause.text, span: clause.span, reason: "no_recordable_information" });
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
        // A folded clause points at the change its words went into.
        changes: folded === null && open ? [open.key] : mapped.changes.map((c) => c.key),
        issues: reason ? [reason] : folded ? [folded] : [],
      });
    }
    // Answer counts for a whole paper: the mock composer keeps counts per section only. Said, so listed; not saved.
    for (const c of changes) {
      if (c.target.kind !== "module" || c.target.action !== "mock.create") continue;
      const d = c.target.data;
      if (d.sections.length || [d.correct, d.wrong, d.attempted, d.unattempted, d.questions, d.negative].every((v) => v === null)) continue;
      const sayers = (c.merged ?? []).filter((m) => m.attribute === "mockCounts");
      const where = sayers.length ? sayers.map((m) => ({ text: m.text, span: m.span })) : [{ text: c.source.text, span: c.source.span }];
      for (const w of where) unresolved.push({ ...w, reason: "mock_counts_need_section" });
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
    for (const t of traces) {
      const own = changes.filter((c) => c.clauseIndex === t.index).map((c) => c.key);
      const into = changes.filter((c) => (c.merged ?? []).some((m) => m.clauseIndex === t.index)).map((c) => c.key);
      t.changes = [...own, ...into.filter((k) => !own.includes(k))];
    }
    diagnostics.push(
      { stage: "intent", code: "classified", count: intents.length },
      { stage: "entity", code: "fuzzy_comparisons", count: budget.used },
      { stage: "mapping", code: "changes", count: changes.length },
    );
    if (budget.exhausted) diagnostics.push({ stage: "entity", code: "fuzzy_budget_exhausted" });
    if (changes.length > ECHO_LIMITS.maxProposals) return empty("refused", ["too_many_proposals"], { contextFingerprint: ctx.contextFingerprint });
    const stop2 = cancelled();
    if (stop2) return stop2;

    return this.settle(request, ctx, changes, { intents, traces, notices, unresolved, duplicateClauses, input: { original: input.original, normalized: input.normalized }, diagnostics, receipts, options });
  }

  /**
   * From mapped changes to the result: each reconciled and validated against
   * the records as they would be, then proposed. Words (`propose`) and a
   * reviewed plan's operations (ECHO CONTINUITY) both end here, so a change
   * means the same whichever way it was asked for.
   */
  private settle(
    request: EchoRequest,
    ctx: EchoContext,
    changes: MappedChange[],
    parts: {
      intents: ClauseIntent[];
      traces: ClauseTrace[];
      notices: Notice[];
      unresolved: UnresolvedSegment[];
      duplicateClauses: Set<number>;
      input: { original: string; normalized: string };
      diagnostics: DiagnosticEvent[];
      receipts: Set<string>;
      options: ProposeOptions;
    },
  ): EchoResult {
    const { intents, traces, notices, unresolved, duplicateClauses, input, diagnostics, receipts, options } = parts;
    const empty = (status: ResultStatus, reasons: ReasonCode[], extra: Partial<EchoResult> = {}): EchoResult => this.finish(request, { status, reasons, diagnostics, ...extra });
    const cancelled = () => (options.signal?.aborted ? empty("cancelled", ["cancelled"]) : null);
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
      // Applied by an earlier run of this same request, on this device or another (the account's receipts): nothing more to do.
      if (p.state === "valid" && (this.ledger.has(request.scope.accountId, p.idempotencyKey) || receipts.has(p.idempotencyKey))) {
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
      reference: valid ? { today: referenceDay(request.reference), timeZone: request.reference.timeZone, now: request.reference.now } : { today: "", timeZone: "", now: "" },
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
      ...(valid && request.undoOf ? { undoOf: request.undoOf } : {}),
    };
    return redactDiary(result);
  }

  /* ── the confirmation boundary ──────────────────────────── */

  approve(result: EchoResult, proposalIds: string[], approvedAt: string): EchoApproval | { refused: ReasonCode; proposalId?: string } {
    return approveResult(result, proposalIds, approvedAt);
  }

  /* ── executing ──────────────────────────────────────────── */

  async execute(result: EchoResult, approval: EchoApproval, target: ExecutionTarget, options: ExecuteOptions = {}): Promise<ExecutionReport> {
    // One execution per account at a time: a second one is refused at once, never interleaved.
    const ran = await this.lock.run(result.scope?.accountId ?? "", () => this.executeHeld(result, approval, target, options));
    if (ran.ran) return ran.value;
    const ids = [...new Set(Array.isArray(approval?.proposalIds) ? approval.proposalIds : [])];
    const actions: ActionReport[] = ids.map((id) => {
      const l = new Lifecycle().stop("execution_locked");
      return { proposalId: id, action: result.proposals.find((p) => p.proposalId === id)?.action ?? null, state: l.state, reasons: [...l.reasons], history: [...l.history] };
    });
    return { protocol: ECHO_EXECUTION_PROTOCOL, batchId: result.batchId, scope: { ...result.scope }, status: "refused", atomic: false, actions, diagnostics: [{ stage: "distribution", code: "refused:execution_locked" }] };
  }

  private async executeHeld(result: EchoResult, approval: EchoApproval, target: ExecutionTarget, options: ExecuteOptions): Promise<ExecutionReport> {
    if (target.kind === "account") return this.executeAccount(result, approval, target, options);
    const dist = distribute({ result, approval, target, ledger: this.ledger, signal: options.signal, now: options.now, deviceDay: options.deviceDay });
    const diagnostics = [...dist.diagnostics];
    let outcomes = dist.outcomes.map((o) => ({ ...o, local: undefined as LocalCheck | undefined, remote: undefined as RemoteCheck | undefined }));
    if (target.kind === "synthetic" && dist.writes.length) {
      const v = await verify({ result, target, distribution: dist });
      outcomes = v.outcomes.map((o) => ({ ...o, local: o.local, remote: o.remote }));
      diagnostics.push(...v.diagnostics);
    }
    return this.report(result, outcomes, diagnostics, false);
  }

  /**
   * A signed-in account: the approved proposals are applied to the target's
   * working copy and read back there; then, only if every write read back as
   * approved, the copy and one receipt per proposal go to the server, which
   * saves both or neither. A save the server took is read back from the
   * cloud, record by record. Nothing here writes to the account itself.
   */
  private async executeAccount(result: EchoResult, approval: EchoApproval, target: AccountTarget, options: ExecuteOptions): Promise<ExecutionReport> {
    const dist = distribute({ result, approval, target, ledger: this.ledger, signal: options.signal, now: options.now, deviceDay: options.deviceDay });
    const diagnostics = [...dist.diagnostics];
    const outcomes = verifyLocal(target.store, dist);
    const writtenOf = writtenKeys(dist);
    const written = outcomes.filter((o) => o.lifecycle.state === "applied_locally");
    let atomic = false;
    if (written.length) {
      // A write that failed half-way, or didn't read back as approved, leaves the working copy in doubt: none of it is saved.
      const doubt = outcomes.some((o) => o.lifecycle.state === "failed" || o.lifecycle.state === "verification_failed");
      if (doubt) {
        for (const o of written) o.lifecycle.to("failed", "not_saved");
      } else {
        const ids = new Set(written.map((o) => o.proposal!.idempotencyKey));
        const operations: CommitOperation[] = dist.receipts
          .filter((r) => ids.has(r.id))
          .map((r) => ({ id: r.id, batch: result.batchId, key: (r.r || r.id).slice(0, 300), fingerprint: (r.f || "absent").slice(0, 200) }));
        for (const o of written) o.lifecycle.to("pending_sync");
        let answer: CommitOutcome;
        try {
          answer = await target.commit(operations);
        } catch {
          answer = { status: "unconfirmed" };
        }
        atomic = true;
        if (answer.status === "saved") {
          for (const o of written) o.lifecycle.to("cloud_synchronized");
          const keys = remoteKeysOf(written, writtenOf);
          const remote = keys.length ? ((await target.readRemote(keys).catch(() => null)) as ReadState | null) : null;
          compareRemote(outcomes, writtenOf, remote, target.store.getState() as unknown as ReadState);
        } else if (answer.status === "replayed") {
          // An earlier try went through: in the account already, not saved again.
          for (const o of written) o.lifecycle.to("already_applied", "already_applied");
        } else {
          for (const o of written) o.lifecycle.to("failed", COMMIT_REASON[answer.status]);
        }
        diagnostics.push({ stage: "distribution", code: `commit:${answer.status}`, count: operations.length });
        // Now in the account: this session won't apply them again.
        for (const o of written) if (["cloud_synchronized", "content_verified", "conflicted", "already_applied"].includes(o.lifecycle.state)) this.ledger.add(result.scope.accountId, o.proposal!.idempotencyKey);
      }
    }
    diagnostics.push(...verificationDiagnostics(outcomes, ACCOUNT_VERIFIED_STATES));
    return this.report(result, outcomes, diagnostics, atomic);
  }

  private report(result: EchoResult, outcomes: (Outcome & { local?: LocalCheck; remote?: RemoteCheck })[], diagnostics: DiagnosticEvent[], atomic: boolean): ExecutionReport {
    const actions: ActionReport[] = outcomes.map((o) => ({
      proposalId: o.proposalId,
      action: o.proposal?.action ?? null,
      state: o.lifecycle.state,
      reasons: [...o.lifecycle.reasons],
      history: [...o.lifecycle.history],
      ...(o.local ? { local: o.local } : {}),
      ...(o.remote ? { remote: o.remote } : {}),
    }));
    const done = actions.filter((a) => ["applied_locally", "pending_sync", "cloud_synchronized", "content_verified", "already_applied"].includes(a.state)).length;
    const conflicted = actions.some((a) => a.state === "conflicted");
    const status: ExecutionReport["status"] = !actions.length
      ? "nothing_to_do"
      : conflicted
        ? "conflicted"
        : done === actions.length
        ? "applied"
        : done > 0
          ? "partially_applied"
          : actions.every((a) => a.state === "cancelled")
            ? "cancelled"
            : actions.some((a) => a.state === "failed" || a.state === "verification_failed")
              ? "failed"
              : "refused";
    return { protocol: ECHO_EXECUTION_PROTOCOL, batchId: result.batchId, scope: { ...result.scope }, status, atomic, actions, diagnostics: sanitizeDiagnostics(diagnostics) };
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
