import type { ISODate, JournalEntry, LifeEntry, TopicStatus } from "@/lib/types";
import type { LifeDraft } from "@/lib/life-entry";
import type { EchoContext } from "../context";
import { journalDraftFor, lifeDraftFor } from "../actions/apply";
import type {
  ActionParams,
  ActionType,
  CanonicalUnit,
  ClarificationOption,
  DownstreamEffect,
  MappedChange,
  ProposalState,
  ReasonCode,
  RecordOperation,
  Value,
  WarningCode,
} from "../types";

/* ════════════════════════════════════════════════════════════════
   PROJECT ECHO — a change on its way to becoming a proposal
   The Reconciliation Agent fills in what the change does to the
   record as it stands; the Validation Agent decides whether it may.
   Both work against a VirtualState: copies of the records with the
   request's earlier valid changes already applied, so "another hour"
   after "two hours of Polity" adds to the two hours just proposed.
   ════════════════════════════════════════════════════════════════ */

export interface WorkItem {
  change: MappedChange;
  action: ActionType | null;
  recordKey: string | null;
  writeGroup: string | null;
  /** What a later change building on this one shares with it: `journal:2026-11-30|study:polity`. */
  scopes: string[];
  operation: RecordOperation;
  existing: Value | null;
  proposed: Value | null;
  delta: Value | null;
  unit: CanonicalUnit | null;
  params: ActionParams | null;
  /** A state the reconciliation already knows (noop, duplicate, ambiguous...). Validation has the last word. */
  state: ProposalState | null;
  reasons: ReasonCode[];
  warnings: WarningCode[];
  options: ClarificationOption[];
  /** Change keys of the earlier changes this one builds on. */
  dependsOn: string[];
  downstream: DownstreamEffect[];
}

export function blankItem(change: MappedChange): WorkItem {
  return {
    change,
    action: null,
    recordKey: null,
    writeGroup: null,
    scopes: [],
    operation: "noop",
    existing: null,
    proposed: null,
    delta: null,
    unit: null,
    params: null,
    state: null,
    reasons: [...change.issues],
    warnings: [...change.warnings],
    options: [],
    dependsOn: [],
    downstream: [],
  };
}

/** The account's records with this request's valid changes applied so far. */
export class VirtualState {
  private readonly journal = new Map<ISODate, JournalEntry | null>();
  private readonly life = new Map<ISODate, LifeDraft>();
  readonly completedItems = new Set<string>();
  readonly goalValues = new Map<string, number>();
  readonly milestones = new Set<string>();
  readonly habits = new Set<string>();
  readonly bookPages = new Map<string, number>();
  /** Committed change keys by scope. */
  readonly scopes = new Map<string, string[]>();
  /** Records that exist only because this request creates them. */
  readonly createdDays = new Set<string>();
  /* Phase 03: what this request's earlier valid changes did, so later ones build on them. */
  readonly topics = new Map<string, { status: TopicStatus; confidence: number }>();
  readonly createdTopics = new Set<string>();
  readonly createdRevisions = new Set<string>();
  readonly createdLinks = new Set<string>();
  /** Other records created earlier in the request, as `<kind>:<key>` (normalised names, ids). */
  readonly created = new Set<string>();
  /** Fields set earlier in the request, as `<recordKey>|<field>` → value. */
  readonly values = new Map<string, unknown>();

  constructor(readonly ctx: EchoContext) {}

  journalStored(date: ISODate): JournalEntry | undefined {
    return this.ctx.records.journal.find((j) => j.date === date);
  }

  /** The day's journal as it would be, or null when no day exists yet. */
  journalDay(date: ISODate): JournalEntry | null {
    if (this.journal.has(date)) return this.journal.get(date) ?? null;
    const stored = this.journalStored(date);
    return stored ? journalDraftFor(stored, date) : null;
  }

  /** A draft to change: the day as it would be, or a fresh one. */
  journalDraft(date: ISODate): JournalEntry {
    return this.journalDay(date) ?? journalDraftFor(undefined, date);
  }

  setJournal(date: ISODate, entry: JournalEntry): void {
    if (!this.journalStored(date)) this.createdDays.add(`journal:${date}`);
    this.journal.set(date, entry);
  }

  lifeStored(date: ISODate): LifeEntry | undefined {
    return this.ctx.records.lifeLog.find((l) => l.date === date);
  }

  lifeDraft(date: ISODate): LifeDraft {
    return this.life.get(date) ?? lifeDraftFor(this.lifeStored(date), date);
  }

  setLife(date: ISODate, draft: LifeDraft): void {
    this.life.set(date, draft);
  }

  committed(scope: string): string[] {
    return this.scopes.get(scope) ?? [];
  }

  commit(item: WorkItem): void {
    for (const s of item.scopes) this.scopes.set(s, [...this.committed(s), item.change.key]);
  }
}
