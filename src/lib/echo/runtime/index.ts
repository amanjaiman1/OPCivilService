import type { ISODate } from "@/lib/types";
import { ECHO_CONFIG } from "../config";
import type { EchoSnapshot, RecordSource } from "../context";
import type { EchoStorePort } from "../actions/adapters";
import type { EchoApproval } from "../actions/protocol";
import { buildConfirmation, type ConfirmationContract } from "../confirmation";
import { EchoOrchestrator, type ExecutionReport } from "../orchestrator";
import type { ExecutionLock } from "../orchestrator/lock";
import type { Clarification, EchoPermissions, EchoRequest, EchoResult, InputSource, ReasonCode } from "../types";

/* ════════════════════════════════════════════════════════════════
   PROJECT ECHO — the account runtime (Phase 04's way in)
   Everything a screen needs to use Echo for the signed-in account, in
   one place, with the host handing in every piece of the app it uses:
   the session (who is signed in, and its generation), the account's
   store as a port, the storage batch, the sync engine's flush and the
   cloud's copy, the clock and the execution lock. Echo itself imports
   none of them, so it can't reach another account or a store it wasn't
   given. Two switches sit in front of everything:

     enabled   off by default (ECHO_CONFIG.enabled); on only for
               accounts Phase 04 chooses
     killed    checked before every step; on stops Echo at once,
               whatever was proposed or approved

   Execution still refuses every real account: production execution is
   off (ECHO_CONFIG.productionExecution), so in Phase 03 only synthetic
   accounts are ever written. See docs/echo/PHASE_04_INTEGRATION_GUIDE.md.
   ════════════════════════════════════════════════════════════════ */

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
}

const isRefusal = (x: unknown): x is RuntimeRefusal => typeof x === "object" && x !== null && (x as RuntimeRefusal).status === "refused" && Array.isArray((x as RuntimeRefusal).reasons);

export class EchoAccountRuntime {
  readonly orchestrator: EchoOrchestrator;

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
    const accountId = this.host.session.accountId()!;
    const prefs = this.host.preferences();
    const request: EchoRequest = {
      requestId: input.requestId,
      scope: { accountId, generation: this.host.session.generation() },
      text: input.text,
      source: input.source ?? { kind: "typed", providerId: "keyboard" },
      reference: { now: this.host.clock.now(), timeZone: prefs.timeZone, ...(prefs.weekStart !== undefined ? { weekStart: prefs.weekStart } : {}), ...(prefs.timeFormat ? { timeFormat: prefs.timeFormat } : {}) },
      permissions: input.permissions,
      ...(input.clarifications?.length ? { clarifications: input.clarifications } : {}),
    };
    return this.orchestrator.propose(request, this.host.snapshot(), { session: this.host.session });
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
    return this.orchestrator.execute(
      result,
      approval,
      {
        kind: "synthetic",
        accountId,
        store: this.host.store,
        generation: () => this.host.session.generation(),
        ...(this.host.flush ? { flush: this.host.flush } : {}),
        ...(this.host.readRemote ? { readRemote: this.host.readRemote } : {}),
        ...(this.host.batchWrites ? { batchWrites: this.host.batchWrites } : {}),
      },
      { signal: options.signal, now: this.host.clock.now(), deviceDay: this.host.clock.deviceDay() },
    );
  }
}
