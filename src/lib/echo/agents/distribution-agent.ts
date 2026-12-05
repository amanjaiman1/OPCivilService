import type { EchoChange, EchoReceipt, ISODate, JournalEntry, PlanItemStatus } from "@/lib/types";
import type { GoalDraft } from "@/lib/daily-capture";
import type { WeeklyTargetIntent } from "@/lib/roadmap";
import { receiptFor } from "@/lib/echo-account";
import { ECHO_CONFIG, ECHO_LIMITS, isSyntheticAccount } from "../config";
import { REGISTRY_VERSION } from "../registry";
import { fingerprintOf, recordFor, type RecordSource } from "../context";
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
} from "../actions/adapters";
import { studyRowsOf, type JournalDayParams, type LifeDayParams } from "../actions/apply";
import { approvalDigest, checkProposal, type EchoApproval } from "../actions/protocol";
import { ACTIONS, isAllowlisted } from "../actions/registry";
import { handlerOf, isModuleAction } from "../modules";
import { Lifecycle } from "../verification/lifecycle";
import type { ActionProposal, DiagnosticEvent, EchoResult, ModuleParams, ReasonCode } from "../types";
import { collectionOf, holds, moduleRecordKeys, recordsIn, type AppliedWrite } from "./readback";

type Rec = Record<string, unknown> | undefined;

/**
 * ECHO CONTINUITY · ONE ECHO: what one applied change did, as values, for its receipt. Only what
 * Echo can set back through its own actions keeps a before and after (study rows, a goal's target
 * or deadline, an activity's date, a revision's due day); a created record and anything else are
 * named, never copied. Diary text, health readings and words said are never kept.
 */
function changesOf(p: ActionProposal, before: Map<string, unknown>, after: RecordSource, key: string): EchoChange[] {
  const x = p.params;
  if (!x) return [];
  // The diary and other private fields are named by what they are, never by anything in them (a title, a reading).
  const quiet = p.sensitive || p.module === "diary" || p.module === "life";
  // Not even which reading it was (running, sleep): the module alone.
  if (quiet) return [x.action.endsWith(".create") ? { k: "created", what: x.action, label: "" } : { k: "other", field: p.module, label: "" }];
  const label = p.proposed?.kind === "ref" ? p.proposed.label : "";
  if (x.action === "journal.day.apply") {
    const b = before.get(`journal:${x.date}`) as JournalEntry | undefined;
    const a = recordFor(after, `journal:${x.date}`) as JournalEntry | undefined;
    const subjects = [x.studyMinutes?.subjectId, x.correction?.fromSubjectId, x.correction?.toSubjectId, x.studyRows?.subjectId].filter((s): s is string => Boolean(s));
    if (subjects.length) return [...new Set(subjects)].map((subjectId) => ({ k: "study", date: x.date, subjectId, before: studyRowsOf(b, subjectId), after: studyRowsOf(a, subjectId) }));
    return [{ k: "other", field: p.fieldId, label }];
  }
  if (x.action === "goal.update") {
    const b = before.get(`goal:${x.goalId}`) as Rec;
    const a = recordFor(after, `goal:${x.goalId}`) as Rec;
    const out: EchoChange[] = [];
    if (x.target !== undefined) out.push({ k: "goal", goalId: x.goalId, field: "target", before: (b?.target as number | undefined) ?? null, after: (a?.target as number | undefined) ?? null });
    if (x.deadline !== undefined) out.push({ k: "goal", goalId: x.goalId, field: "deadline", before: (b?.deadline as string | undefined) ?? null, after: (a?.deadline as string | undefined) ?? null });
    return out.length ? out : [{ k: "other", field: p.fieldId, label }];
  }
  if (x.action === "roadmap.item.update" && x.targetDate !== undefined) {
    const item = (plan: Rec) => ((plan?.items as Rec[] | undefined) ?? []).find((i) => i?.id === x.itemId);
    const b = item(before.get(`plan:${x.planId}`) as Rec);
    const a = item(recordFor(after, `plan:${x.planId}`) as Rec);
    return [{ k: "item", planId: x.planId, itemId: x.itemId, title: String(a?.title ?? b?.title ?? ""), status: (a?.status ?? "notStarted") as PlanItemStatus, field: "targetDate", before: (b?.targetDate as string | undefined) ?? null, after: (a?.targetDate as string | undefined) ?? null }];
  }
  if (x.action === "revision.item.reschedule") {
    const b = before.get(`revision:${x.itemId}`) as Rec;
    const a = recordFor(after, `revision:${x.itemId}`) as Rec;
    if (typeof b?.nextDue === "string" && typeof a?.nextDue === "string") return [{ k: "revision", itemId: x.itemId, topic: String(a.topic ?? ""), before: b.nextDue, after: a.nextDue }];
  }
  if (x.action.endsWith(".create")) return [{ k: "created", what: x.action, label: label || recordTitle(recordFor(after, key)) }];
  return [{ k: "other", field: p.fieldId, label }];
}

const recordTitle = (r: unknown) => {
  const x = r as { title?: unknown; name?: unknown; topic?: unknown } | undefined;
  return String(x?.title ?? x?.name ?? x?.topic ?? "");
};

/* ════════════════════════════════════════════════════════════════
   THE DISTRIBUTION AGENT
   Applies approved proposals, and only those, through the adapters
   and the module handlers. Before anything is read it refuses: a
   target that is neither a synthetic account nor a signed-in account
   with the server behind its save (AccountTarget), a real id dressed
   as a synthetic one or the reverse, an approval that doesn't match
   what was shown or has expired, a session whose account changed. Then per write: proposals must be valid and
   allowlisted with well-formed parameters, come with every proposal
   they build on, not have been applied before (the session's ledger
   and the account's own receipts), and find their record exactly as it
   was when proposed (the fingerprint). A writer that stamps the
   device's day runs only when that day is the request's.

   Each write and the receipt that records it are made inside one
   batch the host provides (`batchWrites`), so they reach the device's
   storage together, and the cloud together with the next sync: a
   change is never in the account without its receipt. Writes to
   different records are separate: each reports its own outcome, and
   what builds on a failed write fails too.
   ════════════════════════════════════════════════════════════════ */

export interface IdempotencyLedger {
  has(accountId: string, key: string): boolean;
  add(accountId: string, key: string): void;
}

/** Idempotency keys applied this session, per account. The account's receipts (profile.echo) are the durable record. */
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
  readRemote?: () => Promise<RecordSource | null>;
  /**
   * Holds the account's storage writes during `fn` and makes them in one
   * (lib/account/scope.ts batchAccountWrites), so a change and its receipt
   * are kept together. Without it each store action writes on its own.
   */
  batchWrites?: <T>(fn: () => T) => T;
}

/** A real account handed over directly, as a store. Always refused: a real account is written only as an AccountTarget. */
export interface ProductionTarget {
  kind: "production";
  accountId: string;
}

/** One operation an account save carries: what the server keeps as its receipt (echo_receipts). */
export interface CommitOperation {
  /** The proposal's idempotency key: the same change from the same request is the same id on any device. */
  id: string;
  batch: string;
  /** The record it wrote. */
  key: string;
  /** That record's fingerprint after the write. */
  fingerprint: string;
}

/** What the server said to an account save (echo_commit), or that no answer came. */
export type CommitOutcome =
  | { status: "saved"; version: number }
  /** Saved before, by an earlier try: nothing was written now. */
  | { status: "replayed"; version: number | null }
  /**
   * Turned away with nothing written. "expired": the approval's time is far
   * from the server's clock. "out_of_scope": the snapshot changes a part of
   * the account none of its operations can (settings, the diary without a
   * diary operation, …).
   */
  | { status: "disabled" | "recovered" | "conflict" | "outdated" | "refused" | "limited" | "missing" | "expired" | "out_of_scope" }
  /** The server turned the request away before saving anything (malformed, signed out, another account). */
  | { status: "invalid" }
  /** The server has no Echo saves (its migration hasn't been run). */
  | { status: "unavailable" }
  /** The request went and no answer came back (the connection dropped): it may or may not have saved. */
  | { status: "unconfirmed" };

/**
 * A signed-in account. Distribution writes to `store`, a working copy made
 * from the records this device and the cloud agree on, never to the
 * account itself. `commit` hands the copy and its operations to the
 * server, which saves both or neither (echo_commit: the account's runtime
 * controls, its version, the destructive-change guard). Nothing reaches the
 * account any other way, so without both functions the target is refused.
 */
export interface AccountTarget {
  kind: "account";
  accountId: string;
  store: EchoStorePort;
  /** The session's account generation now; a change means the account switched. */
  generation: () => number;
  commit: (operations: CommitOperation[]) => Promise<CommitOutcome>;
  /** The cloud's copy of the records named (chronicle_records), for verification. */
  readRemote: (keys: string[]) => Promise<RecordSource | null>;
}

export type ExecutionTarget = SyntheticTarget | AccountTarget | ProductionTarget;

/** A Supabase account id: what an account target must name. Synthetic ids and "local" never match. */
export function isAccountId(id: unknown): id is string {
  return typeof id === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id) && !isSyntheticAccount(id);
}

export interface Outcome {
  proposalId: string;
  proposal: ActionProposal | null;
  lifecycle: Lifecycle;
}

export type { AppliedWrite };

export interface DistributionResult {
  outcomes: Outcome[];
  writes: AppliedWrite[];
  /** The receipts this run recorded, one per applied proposal: what an account save carries to the server. */
  receipts: EchoReceipt[];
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
  /** ISO time of the execution on the host's clock. The approval's own time when not given. */
  now?: string;
  /** The device's calendar day, from the host's clock (what the store's writers stamp). The request's day when not given. */
  deviceDay?: ISODate;
}

/** Whether a proposal's writer stamps the device's day: then it may run only when that is the request's day. */
function stampsDeviceDay(p: ActionProposal, state: ReturnType<EchoStorePort["getState"]>): boolean {
  const x = p.params;
  if (!x) return false;
  if (isModuleAction(x.action)) return handlerOf(x.action).stampsDeviceDay?.(x as ModuleParams) ?? false;
  switch (x.action) {
    // A finished topic goes on the revision queue no earlier than the device's today (queueFinishedTopics).
    case "journal.day.apply":
      return Boolean(x.topic);
    // completeWeeklyTargets refuses a day after the device's today.
    case "roadmap.target.complete":
      return true;
    // updateBookProgress dates a finished book from the device's clock.
    case "book.progress.set": {
      const book = state.books.find((b) => b.id === x.bookId);
      return Boolean(book && x.page >= book.totalPages);
    }
    default:
      return false;
  }
}

/** The group a proposal is written in: one per record for the Phase 01 actions, one per module action and record otherwise. */
function groupOf(p: ActionProposal): string {
  const g = p.writeGroup ?? p.proposalId;
  return p.action && isModuleAction(p.action) ? `${p.action}|${g}` : g;
}

/** Why an approval can't be used now, if it can't. */
function expired(result: EchoResult, approval: EchoApproval, now: string): boolean {
  const proposedAt = Date.parse(result.reference.now);
  const approvedAt = Date.parse(approval.approvedAt);
  const at = Date.parse(now);
  if (![proposedAt, approvedAt, at].every(Number.isFinite)) return true;
  const earliest = proposedAt - ECHO_LIMITS.approvalSkewMs;
  const latest = proposedAt + ECHO_LIMITS.approvalTtlMs;
  return approvedAt < earliest || approvedAt > latest || at < earliest || at > latest || at < approvedAt - ECHO_LIMITS.approvalSkewMs;
}

export function distribute({ result, approval, target, ledger, signal, now: nowIn, deviceDay: deviceDayIn }: DistributeInput): DistributionResult {
  const diagnostics: DiagnosticEvent[] = [];
  const outcomes = new Map<string, Outcome>();
  const ids = Array.isArray(approval?.proposalIds) ? approval.proposalIds : [];
  for (const id of new Set(ids)) {
    const proposal = result.proposals.find((p) => p.proposalId === id) ?? null;
    const lifecycle = new Lifecycle();
    if (!proposal) lifecycle.stop("not_approved");
    else if (proposal.state === "valid" && proposal.params) lifecycle.to("validated").to("approved");
    outcomes.set(id, { proposalId: id, proposal, lifecycle });
  }
  const list = () => [...outcomes.values()];
  const live = () => list().filter((o) => o.lifecycle.state === "approved" && o.proposal);
  const writes: AppliedWrite[] = [];
  const receiptsMade: EchoReceipt[] = [];
  const finish = (): DistributionResult => {
    diagnostics.push({ stage: "distribution", code: "approved", count: outcomes.size });
    for (const s of ["applied_locally", "already_applied", "refused", "failed", "cancelled"] as const) {
      const n = list().filter((o) => o.lifecycle.state === s).length;
      if (n) diagnostics.push({ stage: "distribution", code: s, count: n });
    }
    return { outcomes: list(), writes, receipts: receiptsMade, diagnostics };
  };
  const refuseAll = (reason: ReasonCode) => {
    for (const o of list()) o.lifecycle.stop(reason);
    diagnostics.push({ stage: "distribution", code: `refused:${reason}` });
    return finish();
  };

  // ── refusals before anything is read ────────────────────────
  if (target.kind === "account") {
    // A real account only with the server behind the save, and never under a synthetic id.
    if (typeof target.commit !== "function" || typeof target.readRemote !== "function" || !target.store) return refuseAll("server_authority_missing");
    if (!isAccountId(target.accountId)) return refuseAll("scope_mismatch");
  } else {
    if (target.kind !== "synthetic" || ECHO_CONFIG.productionExecution !== false) return refuseAll("production_execution_disabled");
    if (!isSyntheticAccount(target.accountId)) return refuseAll("not_synthetic_account");
  }
  if (target.accountId !== result.scope.accountId || approval.scope?.accountId !== result.scope.accountId || approval.scope?.generation !== result.scope.generation) return refuseAll("scope_mismatch");
  if (ids.length !== new Set(ids).size) return refuseAll("duplicate_action_id");
  if (approval.batchId !== result.batchId) return refuseAll("approval_mismatch");
  // Fields may have changed meaning since: a proposal is executed only under the registry it was made with.
  if (result.registryVersion !== REGISTRY_VERSION || result.proposals.some((p) => p.registryVersion !== REGISTRY_VERSION)) return refuseAll("registry_version_mismatch");
  const approvedProposals = list().flatMap((o) => (o.proposal ? [o.proposal] : []));
  if (approval.digest !== approvalDigest(result.batchId, result.scope, approvedProposals)) return refuseAll("approval_mismatch");
  const now = typeof nowIn === "string" ? nowIn : approval.approvedAt;
  if (expired(result, approval, now)) return refuseAll("approval_expired");
  if (target.generation() !== result.scope.generation) return refuseAll("account_changed");
  if (signal?.aborted) return refuseAll("cancelled");
  const deviceDay = deviceDayIn ?? result.reference.today;

  // ── each proposal on its own ────────────────────────────────
  const approved = new Set(outcomes.keys());
  const keyOrder = new Map(result.proposals.map((p) => [p.proposalId, p] as const));
  const start = target.store.getState();
  const receipts = start.profile?.echo;
  for (const o of list()) {
    const p = o.proposal;
    if (!p || !["approved", "proposed"].includes(o.lifecycle.state)) continue;
    const problems = checkProposal(p);
    const moduleProblems = p.params && isModuleAction(p.params.action) ? handlerOf(p.params.action).check(p.params) : [];
    if (problems.includes("unknown_action") || !isAllowlisted(p.action) || p.params?.action !== p.action) o.lifecycle.stop("unknown_action");
    else if (p.state !== "valid" || !p.params) o.lifecycle.stop("not_approved");
    else if (problems.length) o.lifecycle.stop("approval_mismatch");
    else if (moduleProblems.length) o.lifecycle.stop("invalid_params");
    else if (p.scope.accountId !== result.scope.accountId || p.batchId !== result.batchId) o.lifecycle.stop("scope_mismatch");
    else if (p.dependsOn.some((d) => !keyOrder.has(d) || byChangeKey(keyOrder.get(d)!, p) >= 0)) o.lifecycle.stop("dependency_cycle");
    else if (p.dependsOn.some((d) => !approved.has(d))) o.lifecycle.stop("dependency_failed");
    else {
      const receipt = receiptFor(receipts, p.idempotencyKey);
      if (receipt) {
        // Applied before, on some device. If its record changed since and no longer shows the change
        // (edited, or restored from a backup), Echo can't tell what the person wants: it never applies it again, and says so.
        const unresolved = Boolean(receipt.f && receipt.r && !receipt.r.startsWith("diary:") && fingerprintOf(start, receipt.r) !== receipt.f && !holds(p, start, receipt.r));
        o.lifecycle.to("already_applied", unresolved ? "receipt_unresolved" : "already_applied");
      } else if (ledger.has(result.scope.accountId, p.idempotencyKey)) o.lifecycle.to("already_applied", "already_applied");
      else if (stampsDeviceDay(p, start) && deviceDay !== result.reference.today) o.lifecycle.stop("device_day_differs");
    }
  }
  // What builds on a refused proposal can't run either.
  for (const o of live()) {
    const p = o.proposal as ActionProposal;
    if (p.dependsOn.some((d) => ["refused", "failed", "cancelled"].includes(outcomes.get(d)?.lifecycle.state ?? ""))) o.lifecycle.stop("dependency_failed");
  }

  // ── the writes, in order ────────────────────────────────────
  const ac: AdapterContext = { store: target.store, today: result.reference.today, timeZone: result.reference.timeZone, now };
  // An account's working copy keeps nothing in storage: there is nothing to batch.
  const batch = (target.kind === "synthetic" ? target.batchWrites : undefined) ?? (<T>(fn: () => T): T => fn());
  const groups = new Map<string, ActionProposal[]>();
  for (const o of live()) {
    const p = o.proposal as ActionProposal;
    const g = groupOf(p);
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
  /**
   * Each record as this run's own earlier writes left it. Two approved changes to one record in
   * different groups (an activity added to a plan and another moved in it) were both proposed
   * against the record as it was; the second finds it changed, but only by the first. That is no
   * reason to refuse it. A change from anywhere else still is: the record then matches neither.
   */
  const ours = new Map<string, string>();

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
        return !["applied_locally", "already_applied"].includes(dep.lifecycle.state);
      });
      if (bad) outcome(p).lifecycle.fail("dependency_failed");
    }
    const state = target.store.getState();
    for (const p of all) {
      if (outcome(p).lifecycle.state !== "approved") continue;
      const stale = p.preconditions.some((pre) => {
        const now = fingerprintOf(state, pre.recordKey);
        return now !== pre.fingerprint && ours.get(pre.recordKey) !== now;
      });
      if (stale) outcome(p).lifecycle.stop("stale_precondition");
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
    const isModule = running.some((p) => p.params && isModuleAction(p.params.action));
    const write: AppliedWrite = { group, proposals: running, before: new Map(), collections: new Map(), written: new Map() };
    const keys = isModule ? moduleRecordKeys(running) : running.flatMap((p) => (p.recordKey ? [p.recordKey] : []));
    for (const key of keys) if (!write.before.has(key)) write.before.set(key, structuredClone(recordFor(state, key)));
    if (isModule) {
      for (const key of keys) {
        const c = collectionOf(key);
        if (c && !write.collections.has(c)) write.collections.set(c, recordsIn(state, c));
      }
    }
    for (const p of running) outcome(p).lifecycle.to("applying");
    const applied: ActionProposal[] = [];
    batch(() => {
      try {
        const kind = running[0].action;
        const params = running.map((p) => p.params!);
        if (isModule) {
          // One handler call per proposal, in order: each stands or fails on its own.
          for (const p of running) {
            const x = p.params as ModuleParams;
            try {
              const r = handlerOf(x.action).apply(ac, x);
              write.written.set(p.proposalId, r.recordKey ?? p.recordKey ?? "");
              if (r.status === "already_there") outcome(p).lifecycle.note("already_applied");
              applied.push(p);
            } catch {
              outcome(p).lifecycle.stop("writer_error");
              diagnostics.push({ stage: "distribution", code: "writer_error", count: 1 });
            }
          }
        } else {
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
            if (p.action === "diary.entry.create") applyDiaryEntry(ac, p.entryId, p.date, p.content, p.title);
          } else {
            for (const x of running) outcome(x).lifecycle.stop("unknown_action");
            return;
          }
          applied.push(...running);
        }
      } catch {
        for (const x of running) outcome(x).lifecycle.stop("writer_error");
        diagnostics.push({ stage: "distribution", code: "writer_error", count: running.length });
        // What builds on this write in later groups fails too (checked per group above).
        return;
      }
      if (!applied.length) return;
      // The receipts go in with the write: the same batch, the same sync. ECHO CONTINUITY · ONE ECHO: each
      // also keeps its save's batch and what it changed, as values, so Echo can show it, correct it or set it back.
      const after = target.store.getState();
      const made: EchoReceipt[] = applied.map((x) => {
        const key = write.written.get(x.proposalId) || x.recordKey || x.proposalId;
        const changes = changesOf(x, write.before, after, key);
        return {
          id: x.idempotencyKey,
          at: now,
          r: key,
          f: fingerprintOf(after, key),
          b: result.batchId,
          ...(x.action ? { a: x.action } : {}),
          ...(changes.length ? { c: changes } : {}),
          ...(result.undoOf ? { u: result.undoOf } : {}),
        };
      });
      after.recordEchoReceipts(made, now);
      receiptsMade.push(...made);
    });
    if (applied.length) {
      const after = target.store.getState();
      for (const key of keys) ours.set(key, fingerprintOf(after, key));
    }
    for (const x of applied) {
      outcome(x).lifecycle.to("applied_locally");
      // An account's working copy isn't the account: its keys are noted once the server has saved them (the orchestrator).
      if (target.kind !== "account") ledger.add(result.scope.accountId, x.idempotencyKey);
    }
    if (applied.length) writes.push({ ...write, proposals: applied });
  }
  return finish();
}
