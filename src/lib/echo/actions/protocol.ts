import { REGISTRY_VERSION } from "../registry";
import { hashValue, stableId } from "../hash";
import type { EchoContext } from "../context";
import type { WorkItem } from "../agents/work";
import { isAllowlisted } from "./registry";
import {
  ECHO_ACTION_PROTOCOL,
  type AccountScope,
  type ActionProposal,
  type Clarification,
  type EchoRequest,
  type EchoResult,
  type EntityEvidence,
  type ReasonCode,
} from "../types";

/* ════════════════════════════════════════════════════════════════
   PROJECT ECHO — the action protocol (echo.action/1)
   A proposal is everything needed to show a change, approve it and
   apply it later without interpreting anything again: the record, the
   value before and after, the evidence, the preconditions that must
   still hold, and the allowlisted action with its parameters. Ids are
   hashes of their inputs, so the same request over the same records
   always yields the same proposals.

     batchId         account, request, normalised text, context
                     fingerprint, registry version, clarifications
     proposalId      batch + change key
     idempotencyKey  account, request, change key and the change's
                     content: the same change from the same request is
                     the same key in any later batch, so it applies once
   ════════════════════════════════════════════════════════════════ */

export const ECHO_APPROVAL_PROTOCOL = "echo.approval/1" as const;

export function batchIdOf(request: EchoRequest, normalized: string, contextFingerprint: string): string {
  return stableId("eb", {
    accountId: request.scope.accountId,
    requestId: request.requestId,
    normalized,
    contextFingerprint,
    registryVersion: REGISTRY_VERSION,
    clarifications: canonicalClarifications(request.clarifications ?? []),
  });
}

function canonicalClarifications(list: Clarification[]): unknown[] {
  return [...list].map((c) => [c.changeKey, c.choice]).sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)));
}

export function proposalIdOf(batchId: string, changeKey: string): string {
  return stableId("ep", { batchId, changeKey });
}

export function idempotencyKeyOf(request: EchoRequest, item: WorkItem): string {
  const c = item.change;
  return hashValue({
    accountId: request.scope.accountId,
    requestId: request.requestId,
    changeKey: c.key,
    fieldId: c.fieldId,
    target: c.target,
    mode: c.mode,
    value: c.value,
    date: c.date?.kind === "date" ? c.date.date : null,
    action: item.action,
    textDigest: c.text !== undefined ? hashValue(c.text) : null,
  });
}

export function toProposal(item: WorkItem, ctx: EchoContext, request: EchoRequest, batchId: string): ActionProposal {
  const c = item.change;
  const entities: EntityEvidence[] = c.entities.filter((r) => r.selected).map((r) => ({ role: r.role, id: r.selected!.id, tier: r.selected!.tier, score: r.selected!.score, evidence: r.selected!.evidence }));
  const preconditions = item.recordKey ? [{ recordKey: item.recordKey, fingerprint: ctx.fingerprint(item.recordKey) }] : [];
  return {
    protocol: ECHO_ACTION_PROTOCOL,
    proposalId: proposalIdOf(batchId, c.key),
    batchId,
    changeKey: c.key,
    scope: { ...request.scope },
    registryVersion: REGISTRY_VERSION,
    module: c.module,
    fieldId: c.fieldId,
    action: item.action,
    operation: item.state === "noop" || item.state === "duplicate" ? "noop" : item.operation,
    category: c.category,
    recordKey: item.recordKey,
    writeGroup: item.writeGroup,
    source: { clauseIndex: c.clauseIndex, text: c.sensitive && c.module === "diary" ? "" : c.source.text, span: c.source.span },
    existing: item.existing,
    proposed: item.proposed,
    delta: item.delta,
    unit: item.unit,
    effectiveDate: c.date?.kind === "date" ? c.date.date : null,
    evidence: { intent: [], entities, date: c.date?.kind === "date" ? c.date.evidence : (c.date?.kind ?? null) },
    state: item.state ?? "valid",
    reasons: item.reasons,
    warnings: item.warnings,
    requiresConfirmation: true,
    preconditions,
    dependsOn: [],
    idempotencyKey: idempotencyKeyOf(request, item),
    downstream: dedupe(item.downstream),
    sensitive: c.sensitive,
    options: item.options,
    params: item.state === "valid" ? item.params : null,
  };
}

function dedupe<T>(list: T[]): T[] {
  const seen = new Set<string>();
  return list.filter((x) => {
    const k = JSON.stringify(x);
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

/* ── approval ──────────────────────────────────────────────── */

export interface EchoApproval {
  protocol: typeof ECHO_APPROVAL_PROTOCOL;
  batchId: string;
  scope: AccountScope;
  proposalIds: string[];
  /** Binds the approval to the exact proposals shown: their keys, parameters and preconditions. */
  digest: string;
  approvedAt: string;
}

export function approvalDigest(batchId: string, scope: AccountScope, proposals: ActionProposal[]): string {
  const items = proposals
    .map((p) => ({ id: p.proposalId, key: p.idempotencyKey, action: p.action, params: hashValue(p.params), pre: p.preconditions, deps: p.dependsOn }))
    .sort((a, b) => a.id.localeCompare(b.id));
  return hashValue({ batchId, scope, items });
}

/**
 * The person's yes to some of a result's proposals. Only valid
 * proposals can be approved, and a proposal can only be approved with
 * every proposal it builds on.
 */
export function approve(result: EchoResult, proposalIds: string[], approvedAt: string): EchoApproval | { refused: ReasonCode; proposalId?: string } {
  const ids = [...new Set(proposalIds)];
  if (ids.length !== proposalIds.length) return { refused: "duplicate_action_id" };
  const byId = new Map(result.proposals.map((p) => [p.proposalId, p] as const));
  const chosen: ActionProposal[] = [];
  for (const id of ids) {
    const p = byId.get(id);
    if (!p) return { refused: "not_approved", proposalId: id };
    if (p.state !== "valid" || !p.params) return { refused: "not_approved", proposalId: id };
    if (!isAllowlisted(p.action)) return { refused: "unknown_action", proposalId: id };
    chosen.push(p);
  }
  for (const p of chosen) for (const dep of p.dependsOn) if (!ids.includes(dep)) return { refused: "dependency_failed", proposalId: p.proposalId };
  return {
    protocol: ECHO_APPROVAL_PROTOCOL,
    batchId: result.batchId,
    scope: { ...result.scope },
    proposalIds: ids,
    digest: approvalDigest(result.batchId, result.scope, chosen),
    approvedAt,
  };
}

/** Structural checks on a proposal that came back from outside (a UI, storage). Problems, or none. */
export function checkProposal(p: unknown): string[] {
  const x = p as Partial<ActionProposal> | null;
  const problems: string[] = [];
  if (!x || typeof x !== "object") return ["not_an_object"];
  if (x.protocol !== ECHO_ACTION_PROTOCOL) problems.push("protocol");
  if (typeof x.proposalId !== "string" || !x.proposalId.startsWith("ep_")) problems.push("proposal_id");
  if (typeof x.batchId !== "string" || !x.batchId.startsWith("eb_")) problems.push("batch_id");
  if (x.requiresConfirmation !== true) problems.push("requires_confirmation");
  if (x.state === "valid") {
    if (!isAllowlisted(x.action)) problems.push("unknown_action");
    if (!x.params || x.params.action !== x.action) problems.push("params");
  } else if (x.params) problems.push("params_on_non_valid");
  if (!Array.isArray(x.preconditions) || !Array.isArray(x.dependsOn)) problems.push("shape");
  return problems;
}
