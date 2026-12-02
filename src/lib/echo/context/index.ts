import type { Book, Goal, Habit, ISODate, JournalEntry, LifeEntry, Profile, RevisionItem, RoadmapPlan, Subject } from "@/lib/types";
import { metricDef } from "@/lib/goals";
import { isAutomatic } from "@/lib/habit-engine";
import { REGISTRY_VERSION } from "../registry";
import { hashValue } from "../hash";
import { STOP_WORDS } from "../language/lexicon";
import { nameTokens } from "../language/tokens";
import { referenceDay } from "../language/dates";
import type { AnchorKind, EchoRequest, EntityKind } from "../types";
import type { PersonalAlias } from "../personalization";

/* ════════════════════════════════════════════════════════════════
   PROJECT ECHO — the account context (the Context Agent's data)
   Echo reads only what the host passes in: a snapshot of the signed-in
   account's records, taken from the store the pages use. It never
   fetches, never reads another account and never reads the Personal
   Diary: the snapshot type has no place for diary entries, and the
   copy below takes the listed collections only, so a diary passed in
   by mistake is dropped before anything sees it. Life Dashboard
   readings are kept out unless the request may read health data.
   ════════════════════════════════════════════════════════════════ */

/** What the host passes in: the signed-in account's records, as the store holds them. */
export interface EchoSnapshot {
  /** The account these records were read from. Must equal the request's scope. */
  accountId: string;
  profile?: Partial<Pick<Profile, "timezone" | "weekStart" | "timeFormat" | "lifeFields">>;
  subjects: Subject[];
  journal: JournalEntry[];
  revisions: RevisionItem[];
  plans: RoadmapPlan[];
  goals: Goal[];
  habits: Habit[];
  books: Book[];
  /** Read only when the request may read health readings. */
  lifeLog?: LifeEntry[];
}

/** The collections a snapshot may carry, and nothing else. */
const SNAPSHOT_COLLECTIONS = ["subjects", "journal", "revisions", "plans", "goals", "habits", "books"] as const;

/** One record Echo can name, with the words its name is matched on. */
export interface IndexedEntity {
  kind: EntityKind;
  id: string;
  label: string;
  /** Subject of a topic, goal of a milestone, plan of an item. */
  parentId?: string;
  /** Each way the record is named, as normalised words ("Indian Polity", "M. Laxmikanth"). */
  names: string[][];
  /** Name words that identify it, without stop words. */
  content: string[];
}

export interface EchoContext {
  accountId: string;
  generation: number;
  today: ISODate;
  timeZone: string;
  weekStart: number;
  /** Whether Life Dashboard readings were loaded. */
  health: boolean;
  records: Readonly<{
    subjects: Subject[];
    journal: JournalEntry[];
    revisions: RevisionItem[];
    plans: RoadmapPlan[];
    goals: Goal[];
    habits: Habit[];
    books: Book[];
    lifeLog: LifeEntry[];
  }>;
  /** Names that are never split into clauses or read as verbs (multi-word). */
  protectedNames: string[][];
  /** Names that start a clause by themselves: active habits, by their words. */
  anchorNames: { kind: AnchorKind; phrase: string[] }[];
  entities: (kind: EntityKind) => IndexedEntity[];
  personal: PersonalAlias[];
  fingerprint: (recordKey: string) => string;
  contextFingerprint: string;
  /** How many records of each kind were read, for diagnostics (counts only). */
  reads: Record<string, number>;
}

export type ContextRefusal = "scope_mismatch";

/* ── caching by array identity ─────────────────────────────── */

// The store replaces an array whenever anything in it changes, so the same
// array is the same records: hashes and indexes are worked out once per version.
const HASHES = new WeakMap<object, string>();
const INDEXES = new Map<EntityKind, WeakMap<object, IndexedEntity[]>>();

function collectionHash(list: readonly unknown[]): string {
  let h = HASHES.get(list);
  if (!h) {
    h = hashValue(list);
    HASHES.set(list, h);
  }
  return h;
}

function cachedIndex<T extends object>(kind: EntityKind, list: readonly T[], build: (list: readonly T[]) => IndexedEntity[]): IndexedEntity[] {
  let byList = INDEXES.get(kind);
  if (!byList) INDEXES.set(kind, (byList = new WeakMap()));
  let idx = byList.get(list);
  if (!idx) {
    idx = build(list);
    byList.set(list, idx);
  }
  return idx;
}

const content = (names: string[][]) => [...new Set(names.flat().filter((w) => !STOP_WORDS.has(w) && w !== "and"))];

function entity(kind: EntityKind, id: string, label: string, names: string[][], parentId?: string): IndexedEntity {
  const clean = names.filter((n) => n.length);
  return { kind, id, label, names: clean, content: content(clean), ...(parentId ? { parentId } : {}) };
}

/* ── the record key scheme ─────────────────────────────────── */

/** The record a key names, from any object shaped like the store: a snapshot or the live state. */
export function recordFor(
  state: Partial<Pick<EchoSnapshot, (typeof SNAPSHOT_COLLECTIONS)[number] | "lifeLog">>,
  recordKey: string,
): unknown | undefined {
  const at = recordKey.indexOf(":");
  const kind = recordKey.slice(0, at);
  const id = recordKey.slice(at + 1);
  switch (kind) {
    case "journal":
      return state.journal?.find((j) => j.date === id);
    case "life":
      return state.lifeLog?.find((l) => l.date === id);
    case "plan":
      return state.plans?.find((p) => p.id === id);
    case "goal":
      return state.goals?.find((g) => g.id === id);
    case "habit":
      return state.habits?.find((h) => h.id === id);
    case "book":
      return state.books?.find((b) => b.id === id);
    case "revision":
      return state.revisions?.find((r) => r.id === id);
    default:
      return undefined;
  }
}

/** A record's fingerprint: the hash of it as it is, or `absent`. Diary entries are never read: `unread`. */
export function fingerprintOf(state: Parameters<typeof recordFor>[0], recordKey: string): string {
  if (recordKey.startsWith("diary:")) return "unread";
  const record = recordFor(state, recordKey);
  return record === undefined ? "absent" : hashValue(record);
}

/* ── the indexes ───────────────────────────────────────────── */

function subjectIndex(subjects: readonly Subject[]): IndexedEntity[] {
  return subjects.map((s) => entity("subject", s.id, s.name, [nameTokens(s.name)]));
}

function topicIndex(subjects: readonly Subject[]): IndexedEntity[] {
  return subjects.flatMap((s) => s.topics.map((t) => entity("topic", t.id, t.name, [nameTokens(t.name)], s.id)));
}

function bookIndex(books: readonly Book[]): IndexedEntity[] {
  return books.map((b) => {
    const author = nameTokens(b.author ?? "");
    const surname = author.length ? [author[author.length - 1]] : [];
    return entity("book", b.id, b.author ? `${b.title} (${b.author})` : b.title, [nameTokens(b.title), author, surname]);
  });
}

function goalIndex(goals: readonly Goal[]): IndexedEntity[] {
  return goals.filter((g) => g.status === "Active").map((g) => entity("goal", g.id, g.title, [nameTokens(g.title)]));
}

function milestoneIndex(goals: readonly Goal[]): IndexedEntity[] {
  return goals
    .filter((g) => g.status === "Active")
    .flatMap((g) => (g.milestones ?? []).map((m) => entity("milestone", m.id, m.title, [nameTokens(m.title)], g.id)));
}

function habitIndex(habits: readonly Habit[]): IndexedEntity[] {
  return habits.filter((h) => !h.archived).map((h) => entity("habit", h.id, h.name, [nameTokens(h.name)]));
}

function planItemIndex(plans: readonly RoadmapPlan[]): IndexedEntity[] {
  return plans
    .filter((p) => p.level === "week" && !p.archivedAt)
    .flatMap((p) => (p.items ?? []).map((it) => entity("plan_item", it.id, it.title, [nameTokens(it.title)], p.id)));
}

function revisionIndex(revisions: readonly RevisionItem[]): IndexedEntity[] {
  return revisions.map((r) => entity("revision_item", r.id, r.topic, [nameTokens(r.topic)], r.subjectId));
}

/** Whether a goal's figure is typed by hand (the only goals Echo may write). */
export function isManualGoal(goal: Goal): boolean {
  return metricDef(goal.metric).id === "manual";
}

/** Whether a habit can take a manual check-in: manual habits, and automatic ones that allow it. */
export function takesManualCheckin(habit: Habit): boolean {
  return !isAutomatic(habit) || habit.allowManual === true;
}

/* ── building it ───────────────────────────────────────────── */

export interface ContextOptions {
  /** Life Dashboard readings are needed for this request (it names a reading or a night). */
  needsHealth: boolean;
  personal: PersonalAlias[];
}

/**
 * The context for one request. Refuses a snapshot from another account
 * than the request's scope: a stale snapshot from before an account
 * switch can't be interpreted as the new account's records.
 */
export function buildContext(request: EchoRequest, snapshot: EchoSnapshot, options: ContextOptions): EchoContext | ContextRefusal {
  if (!snapshot || snapshot.accountId !== request.scope.accountId) return "scope_mismatch";
  const health = request.permissions.health && options.needsHealth;
  const records = {
    subjects: arrayOf<Subject>(snapshot.subjects),
    journal: arrayOf<JournalEntry>(snapshot.journal),
    revisions: arrayOf<RevisionItem>(snapshot.revisions),
    plans: arrayOf<RoadmapPlan>(snapshot.plans),
    goals: arrayOf<Goal>(snapshot.goals),
    habits: arrayOf<Habit>(snapshot.habits),
    books: arrayOf<Book>(snapshot.books),
    lifeLog: health ? arrayOf<LifeEntry>(snapshot.lifeLog) : ([] as LifeEntry[]),
  };
  // Personal aliases only ever come from this account's own list.
  const personal = options.personal.filter((a) => a.accountId === request.scope.accountId);

  const indexes: Record<EntityKind, () => IndexedEntity[]> = {
    subject: () => cachedIndex("subject", records.subjects, subjectIndex),
    topic: () => cachedIndex("topic", records.subjects, topicIndex),
    book: () => cachedIndex("book", records.books, bookIndex),
    goal: () => cachedIndex("goal", records.goals, goalIndex),
    milestone: () => cachedIndex("milestone", records.goals, milestoneIndex),
    habit: () => cachedIndex("habit", records.habits, habitIndex),
    plan_item: () => cachedIndex("plan_item", records.plans, planItemIndex),
    revision_item: () => cachedIndex("revision_item", records.revisions, revisionIndex),
  };

  const protectedNames = [
    ...indexes.subject(),
    ...indexes.topic(),
    ...indexes.book(),
    ...indexes.goal(),
    ...indexes.habit(),
  ]
    .flatMap((e) => e.names)
    .concat(personal.map((a) => a.phrase))
    .filter((n) => n.length >= 2);

  const reads: Record<string, number> = {
    subjects: records.subjects.length,
    journal: records.journal.length,
    revisions: records.revisions.length,
    plans: records.plans.length,
    goals: records.goals.length,
    habits: records.habits.length,
    books: records.books.length,
    lifeLog: records.lifeLog.length,
    diary: 0,
  };

  const contextFingerprint = hashValue({
    accountId: request.scope.accountId,
    registryVersion: REGISTRY_VERSION,
    health,
    collections: Object.fromEntries(
      [...SNAPSHOT_COLLECTIONS.map((k) => [k, collectionHash(records[k])] as const), ["lifeLog", health ? collectionHash(records.lifeLog) : "not-read"] as const],
    ),
    personal: hashValue(personal.map((a) => [a.phrase, a.kind, a.recordId])),
  });

  return {
    accountId: request.scope.accountId,
    generation: request.scope.generation,
    today: referenceDay(request.reference),
    timeZone: request.reference.timeZone,
    weekStart: request.reference.weekStart ?? snapshot.profile?.weekStart ?? 1,
    health,
    records,
    protectedNames,
    anchorNames: indexes
      .habit()
      .flatMap((e) => e.names)
      .concat(personal.filter((a) => a.kind === "habit").map((a) => a.phrase))
      .filter((n) => n.length >= 2)
      .map((phrase) => ({ kind: "habit" as const, phrase })),
    entities: (kind) => indexes[kind](),
    personal,
    fingerprint: (key) => {
      if (key.startsWith("life:") && !health) return "not-read";
      return fingerprintOf(records, key);
    },
    contextFingerprint,
    reads,
  };
}

function arrayOf<T>(v: unknown): T[] {
  return Array.isArray(v) ? (v as T[]) : [];
}
