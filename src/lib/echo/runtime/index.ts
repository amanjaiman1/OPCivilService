import type { ISODate } from "@/lib/types";
import { ECHO_CONFIG } from "../config";
import type { EchoSnapshot, RecordSource } from "../context";
import type { EchoStorePort } from "../actions/adapters";
import type { EchoApproval } from "../actions/protocol";
import type { CommitOperation, CommitOutcome } from "../agents/distribution-agent";
import { buildConfirmation, type ConfirmationContract } from "../confirmation";
import { EchoOrchestrator, type ExecutionReport } from "../orchestrator";
import type { ExecutionLock } from "../orchestrator/lock";
import type { Clarification, EchoPermissions, EchoRequest, EchoResult, InputSource, PlannedOperation, ReasonCode } from "../types";

export { carryOver, type CarryOver } from "./rebase";

/* ════════════════════════════════════════════════════════════════
   PROJECT ECHO — the account runtime
   Everything a screen needs to use Echo for the signed-in account, in
   one place, with the host handing in every piece of the app it uses:
   the session (who is signed in, and its generation), the account's
   store as a port, the storage batch, the sync engine's flush and the
   cloud's copy, the clock and the execution lock. Echo itself imports
   none of them, so it can't reach another account or a store it wasn't
   given. Two switches sit in front of everything:

     enabled   off by default (ECHO_CONFIG.enabled); on only where the
               host says so (the demo's host; the account host when the
               Admin Center has turned Echo on for this account)
     killed    checked before every step; on stops Echo at once,
               whatever was proposed or approved

   How a save reaches the account depends on the host. The demo's host
   hands in its store: execution writes there, and only under a
   synthetic id. A signed-in account's host hands in `account` instead:
   execution writes to a working copy of the account and the server
   saves it (echo_commit) or doesn't; the account's own store changes
   only once the server has. A host with neither can't save to a real
   account: the Distribution Agent refuses it.
   ════════════════════════════════════════════════════════════════ */

/** A working copy of a signed-in account, with the server behind it. */
export interface AccountCopy {
  /** The records this device and the cloud agree on, as a store of their own: execution writes here. */
  store: EchoStorePort;
  /** Hands the copy and its operations to the server (echo_commit), which saves both or neither. */
  commit(operations: CommitOperation[]): Promise<CommitOutcome>;
  /** The cloud's copy of chosen records (chronicle_records). */
  readRemote(keys: string[]): Promise<RecordSource | null>;
}

export type InputKind = "typed" | "voice";

/** How a signed-in account's saves reach the server. */
export interface AccountAuthority {
  /**
   * Runs one save: `work` gets a working copy of the account and runs while
   * the device's sync is held still, so nothing else is pushed meanwhile. A
   * commit the server took is folded into the account's store afterwards. Not
   * possible offline, from a tab that doesn't sync the account, or while this
   * device still has changes on their way: then the reason, and nothing ran.
   */
  run<T>(input: { source: InputKind; recovery: number; approvedAt: string }, work: (copy: AccountCopy) => Promise<T>): Promise<{ ok: true; value: T } | { ok: false; reason: ReasonCode }>;
  /** The account's recovery count as last read (platform_my_features): stamped on each proposal, checked by the server. */
  recovery(): number | null;
  /** Whether this input may be used now (the Admin Center's typed and voice controls). */
  allows(source: InputKind): boolean;
  /** Brings this device up to the cloud's copy (a save from another device), before the same words are worked out again. */
  catchUp(): Promise<boolean>;
}

export interface EchoHost {
  /** The signed-in session now: its account and generation (bumped on every switch). */
  session: { accountId(): string | null; generation(): number };
  /** The account's store, as the port Echo reads and writes through. */
  store: EchoStorePort;
  /** The account's records as Echo may see them (snapshotFromStore). */
  snapshot(): EchoSnapshot;
  /** lib/account/scope.ts batchAccountWrites: a change and its receipt reach storage together. */
  batchWrites?: <T>(fn: () => T) => T;
  /** The sync engine's push; true when the cloud confirmed. */
  flush?: () => Promise<boolean>;
  /** The cloud's copy of the account. */
  readRemote?: () => Promise<RecordSource | null>;
  /** A signed-in account's server: with it, execution goes through a working copy the server saves (or doesn't). */
  account?: AccountAuthority;
  /** The host's clock: the current time, and the device's calendar day (what the store's writers stamp). */
  clock: { now(): string; deviceDay(): ISODate };
  /** The person's zone and preferences, from their profile. */
  preferences(): { timeZone: string; weekStart?: number; timeFormat?: "12h" | "24h" };
  /** Web Locks in the browser (browser/locks.ts); the orchestrator's in-memory lock otherwise. */
  lock?: ExecutionLock;
  /** The switches. Off unless the host turns Echo on; the kill switch wins over everything. */
  switches?: { enabled(): boolean; killed(): boolean };
}

export interface RuntimeRefusal {
  status: "refused";
  reasons: ReasonCode[];
}

export interface ProposeInput {
  /** One per utterance or submission; a resubmission repeats it. */
  requestId: string;
  text: string;
  source?: InputSource;
  permissions: EchoPermissions;
  clarifications?: Clarification[];
  /** ECHO CONTINUITY: a reviewed plan's changes, as data (EchoRequest.planned). */
  planned?: PlannedOperation[];
  /** ECHO CONTINUITY · ONE ECHO: the save these planned operations undo. */
  undoOf?: string;
}

/** What the runtime noted when a result was proposed, for its save. */
export interface ProposalMeta {
  source: InputKind;
  /** The account's recovery count when it was proposed. */
  recovery: number;
}

const isRefusal = (x: unknown): x is RuntimeRefusal => typeof x === "object" && x !== null && (x as RuntimeRefusal).status === "refused" && Array.isArray((x as RuntimeRefusal).reasons);

const inputKind = (source: InputSource | undefined): InputKind => (!source || source.kind === "typed" ? "typed" : "voice");

/** Proposals kept for their saves: enough for any review on screen, never a growing list. */
const META_LIMIT = 64;

export class EchoAccountRuntime {
  readonly orchestrator: EchoOrchestrator;
  private readonly meta = new Map<string, ProposalMeta>();

  constructor(
    private readonly host: EchoHost,
    options: { orchestrator?: EchoOrchestrator } = {},
  ) {
    this.orchestrator = options.orchestrator ?? new EchoOrchestrator(host.lock ? { lock: host.lock } : {});
  }

  /** Why Echo can't run now, if it can't. */
  private gate(): RuntimeRefusal | null {
    const switches = this.host.switches ?? { enabled: () => ECHO_CONFIG.enabled, killed: () => false };
    if (switches.killed()) return { status: "refused", reasons: ["kill_switch_engaged"] };
    if (!switches.enabled()) return { status: "refused", reasons: ["echo_disabled"] };
    if (!this.host.session.accountId()) return { status: "refused", reasons: ["account_changed"] };
    return null;
  }

  /** Reads what was said into proposals for the signed-in account. Writes nothing. */
  async propose(input: ProposeInput): Promise<EchoResult | RuntimeRefusal> {
    const stop = this.gate();
    if (stop) return stop;
    const kind = inputKind(input.source);
    if (this.host.account && !this.host.account.allows(kind)) return { status: "refused", reasons: [kind === "typed" ? "typed_paused" : "voice_paused"] };
    const accountId = this.host.session.accountId()!;
    const prefs = this.host.preferences();
    const recovery = this.host.account ? this.host.account.recovery() : 0;
    const request: EchoRequest = {
      requestId: input.requestId,
      scope: { accountId, generation: this.host.session.generation() },
      text: input.text,
      source: input.source ?? { kind: "typed", providerId: "keyboard" },
      reference: { now: this.host.clock.now(), timeZone: prefs.timeZone, ...(prefs.weekStart !== undefined ? { weekStart: prefs.weekStart } : {}), ...(prefs.timeFormat ? { timeFormat: prefs.timeFormat } : {}) },
      permissions: input.permissions,
      ...(input.clarifications?.length ? { clarifications: input.clarifications } : {}),
      ...(input.planned?.length ? { planned: input.planned } : {}),
      ...(input.planned?.length && input.undoOf ? { undoOf: input.undoOf } : {}),
    };
    const result = await this.orchestrator.propose(request, this.host.snapshot(), { session: this.host.session });
    if (result.batchId) {
      this.meta.delete(result.batchId);
      this.meta.set(result.batchId, { source: kind, recovery: recovery ?? 0 });
      while (this.meta.size > META_LIMIT) this.meta.delete(this.meta.keys().next().value as string);
    }
    return result;
  }

  /** What was noted when this result was proposed: its input and the account's recovery count then. */
  proposalMeta(result: EchoResult): ProposalMeta | null {
    return this.meta.get(result.batchId) ?? null;
  }

  /** What the confirmation screen shows. */
  confirmation(result: EchoResult): ConfirmationContract {
    return buildConfirmation(result);
  }

  /** The person's yes to some proposals, stamped with the host's clock. */
  approve(result: EchoResult, proposalIds: string[]): EchoApproval | RuntimeRefusal | { refused: ReasonCode; proposalId?: string } {
    const stop = this.gate();
    if (stop) return stop;
    if (result.scope.accountId !== this.host.session.accountId() || result.scope.generation !== this.host.session.generation()) return { status: "refused", reasons: ["account_changed"] };
    return this.orchestrator.approve(result, proposalIds, this.host.clock.now());
  }

  /** Applies what was approved, reads it back, pushes it and reads the cloud's copy. */
  async execute(result: EchoResult, approval: EchoApproval, options: { signal?: AbortSignal } = {}): Promise<ExecutionReport | RuntimeRefusal> {
    const stop = this.gate();
    if (stop) return stop;
    const accountId = this.host.session.accountId()!;
    if (isRefusal(approval)) return approval;
    const account = this.host.account;
    const generation = () => this.host.session.generation();
    const execOptions = { signal: options.signal, now: this.host.clock.now(), deviceDay: this.host.clock.deviceDay() };
    if (account) {
      // A signed-in account: a working copy, saved by the server or not at all.
      const meta = this.meta.get(result.batchId);
      if (!meta) return { status: "refused", reasons: ["approval_mismatch"] };
      if (!account.allows(meta.source)) return { status: "refused", reasons: [meta.source === "typed" ? "typed_paused" : "voice_paused"] };
      const ran = await account.run({ source: meta.source, recovery: meta.recovery, approvedAt: approval.approvedAt }, (copy) =>
        this.orchestrator.execute(result, approval, { kind: "account", accountId, store: copy.store, generation, commit: (ops) => copy.commit(ops), readRemote: (keys) => copy.readRemote(keys) }, execOptions),
      );
      return ran.ok ? ran.value : { status: "refused", reasons: [ran.reason] };
    }
    return this.orchestrator.execute(
      result,
      approval,
      {
        kind: "synthetic",
        accountId,
        store: this.host.store,
        generation,
        ...(this.host.flush ? { flush: this.host.flush } : {}),
        ...(this.host.readRemote ? { readRemote: this.host.readRemote } : {}),
        ...(this.host.batchWrites ? { batchWrites: this.host.batchWrites } : {}),
      },
      execOptions,
    );
  }
}
