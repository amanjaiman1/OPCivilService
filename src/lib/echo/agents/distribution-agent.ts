import type { ISODate } from "@/lib/types";
import type { GoalDraft } from "@/lib/daily-capture";
import type { WeeklyTargetIntent } from "@/lib/roadmap";
import { ECHO_CONFIG, isSyntheticAccount } from "../config";
import { REGISTRY_VERSION } from "../registry";
import { fingerprintOf, recordFor } from "../context";
import {
  applyBookPage,
  applyDiaryEntry,
  applyGoal,
  applyHabits,
  applyJournalDay,
  applyLifeDay,
  applyWeeklyTargets,
  type AdapterContext,
  type EchoStorePort,
  type EchoStoreState,
} from "../actions/adapters";
import type { JournalDayParams, LifeDayParams } from "../actions/apply";
import { approvalDigest, checkProposal, type EchoApproval } from "../actions/protocol";
import { ACTIONS, isAllowlisted } from "../actions/registry";
import { Lifecycle } from "../verification/lifecycle";
import type { ActionProposal, DiagnosticEvent, EchoResult, ReasonCode } from "../types";

/* ════════════════════════════════════════════════════════════════
   THE DISTRIBUTION AGENT
   Applies approved proposals, and only those, through the adapters.
   Before anything is read it refuses: any target but a synthetic
   account (production execution is off in Phase 01), an approval that
   doesn't match what was shown, a session whose account changed. Then
   per write: proposals must be valid and allowlisted, come with every
   proposal they build on, not have been applied before (the ledger),
   and find their record exactly as it was when proposed (the
   fingerprint). One write per journal day and per Life Dashboard day,
   in Daily Capture's order. Writes are not atomic across records: each
   reports its own outcome, and what builds on a failed write fails too.
   ════════════════════════════════════════════════════════════════ */

export interface IdempotencyLedger {
  has(accountId: string, key: string): boolean;
  add(accountId: string, key: string): void;
}

/** Idempotency keys applied this session, per account. Phase 02 makes it durable. */
export class MemoryLedger implements IdempotencyLedger {
  private readonly keys = new Map<string, Set<string>>();
  has(accountId: string, key: string): boolean {
    return this.keys.get(accountId)?.has(key) ?? false;
  }
  add(accountId: string, key: string): void {
    let set = this.keys.get(accountId);
    if (!set) this.keys.set(accountId, (set = new Set()));
    set.add(key);
  }
  size(accountId: string): number {
    return this.keys.get(accountId)?.size ?? 0;
  }
}

export interface SyntheticTarget {
  kind: "synthetic";
  accountId: string;
  store: EchoStorePort;
  /** The session's account generation now; a change means the account switched. */
  generation: () => number;
  /** Pushes local changes to the cloud; true when the cloud confirmed them. */
  flush?: () => Promise<boolean>;
  /** The cloud's copy, for verification. */
  readRemote?: () => Promise<Partial<Pick<EchoStoreState, "journal" | "lifeLog" | "plans" | "goals" | "habits" | "books" | "reflections">> | null>;
}

/** A real account. Phase 01 refuses every one. */
export interface ProductionTarget {
  kind: "production";
  accountId: string;
}

export type ExecutionTarget = SyntheticTarget | ProductionTarget;

export interface Outcome {
  proposalId: string;
  proposal: ActionProposal | null;
  lifecycle: Lifecycle;
}

/** One write that ran: the proposals in it and the records as they were before. */
export interface AppliedWrite {
  group: string;
  proposals: ActionProposal[];
  before: Map<string, unknown>;
  isNewDay?: boolean;
}

export interface DistributionResult {
  outcomes: Outcome[];
  writes: AppliedWrite[];
  diagnostics: DiagnosticEvent[];
}

const orderOfKey = (key: string) => key.slice(1).split(".").map(Number);
export function byChangeKey(a: ActionProposal, b: ActionProposal): number {
  const [ac, an] = orderOfKey(a.changeKey);
  const [bc, bn] = orderOfKey(b.changeKey);
  return ac - bc || an - bn;
}

export interface DistributeInput {
  result: EchoResult;
  approval: EchoApproval;
  target: ExecutionTarget;
  ledger: IdempotencyLedger;
  signal?: AbortSignal;
}

export function distribute({ result, approval, target, ledger, signal }: DistributeInput): DistributionResult {
  const diagnostics: DiagnosticEvent[] = [];
  const outcomes = new Map<string, Outcome>();
  const ids = Array.isArray(approval?.proposalIds) ? approval.proposalIds : [];
  for (const id of new Set(ids)) {
    const proposal = result.proposals.find((p) => p.proposalId === id) ?? null;
    const lifecycle = new Lifecycle();
    if (proposal) lifecycle.to("approved");
    else lifecycle.stop("not_approved");
    outcomes.set(id, { proposalId: id, proposal, lifecycle });
  }
  const list = () => [...outcomes.values()];
  const live = () => list().filter((o) => o.lifecycle.state === "approved" && o.proposal);
  const finish = (): DistributionResult => {
    diagnostics.push({ stage: "distribution", code: "approved", count: outcomes.size });
    for (const s of ["applied_locally", "already_applied", "refused", "failed", "cancelled"] as const) {
      const n = list().filter((o) => o.lifecycle.state === s).length;
      if (n) diagnostics.push({ stage: "distribution", code: s, count: n });
    }
    return { outcomes: list(), writes, diagnostics };
  };
  const writes: AppliedWrite[] = [];
  const refuseAll = (reason: ReasonCode) => {
    for (const o of list()) o.lifecycle.stop(reason);
    diagnostics.push({ stage: "distribution", code: `refused:${reason}` });
    return finish();
  };

  // ── refusals before anything is read ────────────────────────
  if (target.kind !== "synthetic" || ECHO_CONFIG.productionExecution !== false) return refuseAll("production_execution_disabled");
  if (!isSyntheticAccount(target.accountId)) return refuseAll("not_synthetic_account");
  if (target.accountId !== result.scope.accountId || approval.scope?.accountId !== result.scope.accountId || approval.scope?.generation !== result.scope.generation) return refuseAll("scope_mismatch");
  if (ids.length !== new Set(ids).size) return refuseAll("duplicate_action_id");
  if (approval.batchId !== result.batchId) return refuseAll("approval_mismatch");
  // Fields may have changed meaning since: a proposal is executed only under the registry it was made with.
  if (result.registryVersion !== REGISTRY_VERSION || result.proposals.some((p) => p.registryVersion !== REGISTRY_VERSION)) return refuseAll("registry_version_mismatch");
  const approvedProposals = list().flatMap((o) => (o.proposal ? [o.proposal] : []));
  if (approval.digest !== approvalDigest(result.batchId, result.scope, approvedProposals)) return refuseAll("approval_mismatch");
  if (target.generation() !== result.scope.generation) return refuseAll("account_changed");
  if (signal?.aborted) return refuseAll("cancelled");

  // ── each proposal on its own ────────────────────────────────
  const approved = new Set(outcomes.keys());
  const keyOrder = new Map(result.proposals.map((p) => [p.proposalId, p] as const));
  for (const o of live()) {
    const p = o.proposal as ActionProposal;
    const problems = checkProposal(p);
    if (problems.includes("unknown_action") || !isAllowlisted(p.action) || p.params?.action !== p.action) o.lifecycle.stop("unknown_action");
    else if (p.state !== "valid" || !p.params) o.lifecycle.stop("not_approved");
    else if (problems.length) o.lifecycle.stop("approval_mismatch");
    else if (p.scope.accountId !== result.scope.accountId || p.batchId !== result.batchId) o.lifecycle.stop("scope_mismatch");
    else if (p.dependsOn.some((d) => !keyOrder.has(d) || byChangeKey(keyOrder.get(d)!, p) >= 0)) o.lifecycle.stop("dependency_cycle");
    else if (p.dependsOn.some((d) => !approved.has(d))) o.lifecycle.stop("dependency_failed");
    else if (ledger.has(result.scope.accountId, p.idempotencyKey)) o.lifecycle.to("already_applied", "already_applied");
  }
  // What builds on a refused proposal can't run either.
  for (const o of live()) {
    const p = o.proposal as ActionProposal;
    if (p.dependsOn.some((d) => ["refused", "failed", "cancelled"].includes(outcomes.get(d)?.lifecycle.state ?? ""))) o.lifecycle.stop("dependency_failed");
  }

  // ── the writes, in order ────────────────────────────────────
  const ac: AdapterContext = { store: target.store, today: result.reference.today, timeZone: result.reference.timeZone };
  const groups = new Map<string, ActionProposal[]>();
  for (const o of live()) {
    const p = o.proposal as ActionProposal;
    const g = p.writeGroup ?? p.proposalId;
    groups.set(g, [...(groups.get(g) ?? []), p]);
  }
  // A weekly target done on a day with a journal write goes with that write, as in the journal.
  const folded = new Map<string, ActionProposal[]>();
  for (const [g, ps] of [...groups]) {
    if (!g.startsWith("roadmap:")) continue;
    const date = g.slice("roadmap:".length);
    if (groups.has(`journal:${date}`)) {
      folded.set(`journal:${date}`, ps);
      groups.delete(g);
    }
  }
  const ordered = [...groups.entries()].sort(([ga, a], [gb, b]) => ACTIONS[a[0].action!].order - ACTIONS[b[0].action!].order || ga.localeCompare(gb));
  const outcome = (p: ActionProposal) => outcomes.get(p.proposalId) as Outcome;

  for (const [group, members] of ordered) {
    const extra = folded.get(group) ?? [];
    const all = [...members, ...extra].filter((p) => outcome(p).lifecycle.state === "approved").sort(byChangeKey);
    if (!all.length) continue;
    if (signal?.aborted) {
      for (const p of all) outcome(p).lifecycle.stop("cancelled");
      continue;
    }
    if (target.generation() !== result.scope.generation) {
      for (const p of all) outcome(p).lifecycle.stop("account_changed");
      continue;
    }
    // Builds on something that didn't apply in this run.
    for (const p of all) {
      const bad = p.dependsOn.some((d) => {
        const dep = outcomes.get(d);
        if (!dep) return true;
        if (all.some((x) => x.proposalId === d)) return dep.lifecycle.state !== "approved";
        return !["applied_locally", "already_applied", "content_verified"].includes(dep.lifecycle.state);
      });
      if (bad) outcome(p).lifecycle.fail("dependency_failed");
    }
    const state = target.store.getState();
    for (const p of all) {
      if (outcome(p).lifecycle.state !== "approved") continue;
      if (p.preconditions.some((pre) => fingerprintOf(state, pre.recordKey) !== pre.fingerprint)) outcome(p).lifecycle.stop("stale_precondition");
    }
    // A diary entry with this deterministic id was written by an earlier run.
    for (const p of all) {
      if (p.params?.action !== "diary.entry.create" || outcome(p).lifecycle.state !== "approved") continue;
      const entryId = p.params.entryId;
      if (state.reflections.some((r) => r.id === entryId)) {
        outcome(p).lifecycle.to("already_applied", "already_applied");
        ledger.add(result.scope.accountId, p.idempotencyKey);
      }
    }
    const running = all.filter((p) => outcome(p).lifecycle.state === "approved");
    if (!running.length) continue;
    const before = new Map<string, unknown>();
    for (const p of running) if (p.recordKey && !before.has(p.recordKey)) before.set(p.recordKey, structuredClone(recordFor(state, p.recordKey)));
    for (const p of running) outcome(p).lifecycle.to("applying");
    try {
      const write: AppliedWrite = { group, proposals: running, before };
      const kind = running[0].action;
      const params = running.map((p) => p.params!);
      if (group.startsWith("journal:")) {
        const date = group.slice("journal:".length) as ISODate;
        const journalParams = params.filter((x): x is JournalDayParams => x.action === "journal.day.apply");
        const intents = params.flatMap((x) => (x.action === "roadmap.target.complete" ? [x.intent as WeeklyTargetIntent] : []));
        write.isNewDay = applyJournalDay(ac, date, journalParams, intents).isNewDay;
      } else if (kind === "life.day.apply") {
        const date = group.slice("life:".length) as ISODate;
        applyLifeDay(ac, date, params.filter((x): x is LifeDayParams => x.action === "life.day.apply"));
      } else if (kind === "roadmap.target.complete") {
        const date = group.slice("roadmap:".length) as ISODate;
        applyWeeklyTargets(ac, date, params.flatMap((x) => (x.action === "roadmap.target.complete" ? [x.intent] : [])));
      } else if (kind === "goal.reading.log" || kind === "goal.milestone.complete") {
        const byDate = new Map<ISODate, GoalDraft>();
        let goalId = "";
        for (const x of params) {
          if (x.action !== "goal.reading.log" && x.action !== "goal.milestone.complete") continue;
          goalId = x.goalId;
          const d = byDate.get(x.date) ?? {};
          if (x.action === "goal.reading.log") d.value = String(x.value);
          else d.milestones = { ...(d.milestones ?? {}), [x.milestoneId]: true };
          byDate.set(x.date, d);
        }
        for (const [date, draft] of [...byDate].sort(([a], [b]) => a.localeCompare(b))) applyGoal(ac, goalId, date, draft);
      } else if (kind === "habit.checkin.set") {
        const date = group.slice("habits:".length) as ISODate;
        applyHabits(ac, date, params.flatMap((x) => (x.action === "habit.checkin.set" ? [x.habitId] : [])));
      } else if (kind === "book.progress.set") {
        const last = params[params.length - 1];
        if (last.action === "book.progress.set") applyBookPage(ac, last.bookId, last.page);
      } else if (kind === "diary.entry.create") {
        const p = params[0];
        if (p.action === "diary.entry.create") applyDiaryEntry(ac, p.entryId, p.date, p.content);
      } else {
        for (const x of running) outcome(x).lifecycle.stop("unknown_action");
        continue;
      }
      for (const x of running) {
        outcome(x).lifecycle.to("applied_locally");
        ledger.add(result.scope.accountId, x.idempotencyKey);
      }
      writes.push(write);
    } catch {
      for (const x of running) outcome(x).lifecycle.stop("writer_error");
      diagnostics.push({ stage: "distribution", code: "writer_error", count: running.length });
      // What builds on this write in later groups fails too (checked per group above).
    }
  }
  return finish();
}
