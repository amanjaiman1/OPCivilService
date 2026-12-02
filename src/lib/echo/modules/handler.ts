import type { ISODate } from "@/lib/types";
import type { RecordSource } from "../context";
import type { AdapterContext } from "../actions/adapters";
import type { VirtualState, WorkItem } from "../agents/work";
import type { EchoRequest, MappedChange, ModuleAction, ModuleData, ModuleId, ParamsOf, ReasonCode, WarningCode } from "../types";

/* ════════════════════════════════════════════════════════════════
   PROJECT ECHO — a Phase 03 module action
   Each action Phase 03 adds (create a topic, add a revision item,
   record a mock…) is one handler: how a change is measured against the
   records (reconcile), what the app's own rules say about it (validate),
   how it is written through the app's trusted store action (apply),
   how the write is read back (holds) and which parts of which records
   it may change (touches). The agents call these; nothing else writes.
   ════════════════════════════════════════════════════════════════ */

export interface ApplyResult {
  /** The record written, when the store made its id (a new habit). */
  recordKey?: string;
  /** Written now, or found already there (an id made by an earlier run). */
  status: "written" | "already_there";
}

/** A record a write may change, and which of its properties; "new" for one it creates. */
export interface Touch {
  recordKey: string;
  keys: readonly string[] | "new";
}

export interface ModuleHandler<A extends ModuleAction = ModuleAction> {
  action: A;
  module: ModuleId;
  /** Registry fields the action writes. */
  fields: readonly string[];
  /** The trusted store path, for the allowlist and the documents. */
  writer: string;
  /** Lower writes first (journal 1, life 2, … diary 7). */
  order: number;
  reconcile(change: MappedChange, data: ModuleData[A], virtual: VirtualState, request: EchoRequest): WorkItem;
  /** The app's rules on the record as it would be. */
  validate?(item: WorkItem, params: ParamsOf<A>, virtual: VirtualState, request: EchoRequest): { reasons: ReasonCode[]; warnings: WarningCode[] };
  /** Adds a valid change to the request's virtual records. */
  commit?(params: ParamsOf<A>, virtual: VirtualState): void;
  /** Writes through the trusted store action. Throws AdapterError when the app's rules refuse. */
  apply(ac: AdapterContext, params: ParamsOf<A>): ApplyResult;
  /** Whether the records hold what was approved. */
  holds(params: ParamsOf<A>, state: RecordSource, written?: string): boolean;
  /** What the write may change: anything else changed is a verification failure. */
  touches(params: ParamsOf<A>, written?: string): Touch[];
  /** Problems with parameters that came back from outside (a UI, storage); none means well formed. */
  check(params: unknown): string[];
  /**
   * Whether the trusted writer stamps a day from the device's clock (a
   * habit's createdOn, a goal's completedOn). Execution then refuses
   * (`device_day_differs`) unless the device's day is the request's, so
   * the stamp is the day the person meant.
   */
  stampsDeviceDay?(params: ParamsOf<A>): boolean;
}

export type { ISODate };
