import type { ChronicleData, CoachLog, Goal, ISODate, LifeEntry, Profile, RoadmapPlan } from "../types";
import type { FocusRecord } from "../focus/types";
import { readFocusData } from "../focus/records";
import { metricDef } from "../goals";
import { addDays, isArchived, normalizeWeekStart, weekStartOf } from "../roadmap";
import { isValidTimeZone } from "../zoned-time";
import { sourceVersions } from "./fingerprint";
import type { ContextSnapshot, ContinuityFeatures, ContinuityRecords, Provenance, ScopeMode, SyncState } from "./types";

/* ════════════════════════════════════════════════════════════════
   ECHO CONTINUITY — the context: one account, one day, what may be read
   Built from the store's own collections, by reference (nothing is
   copied, nothing is kept): the account it belongs to, the effective
   day and week, whether the records are in yet and whether they're
   synced, the features open to the account and Echo's permissions.

   What it may not read is left out here, once, so no function further
   on can surface it: the Personal Diary and files never; My Health's
   readings, and goals measured from them, only with the health
   permission; a closed feature's records not at all.
   ════════════════════════════════════════════════════════════════ */

/** The store's collections the context reads (the diary, `reflections`, is not one of them). */
export type ContinuitySource = Pick<
  ChronicleData,
  "journal" | "subjects" | "revisions" | "plans" | "goals" | "habits" | "mocks" | "books" | "currentAffairs" | "mistakes" | "lifeLog"
> & {
  profile: Pick<Profile, "weekStart" | "dailyHourTarget"> & Partial<Pick<Profile, "examDate" | "targetExam" | "timezone" | "optionalSubject" | "focus">>;
  coach?: CoachLog;
};

export interface ContextInput {
  accountId: string | null;
  mode: ScopeMode;
  /** The account's records are in (the store has hydrated). */
  hydrated: boolean;
  /** The sync engine's state, for a signed-in account. */
  sync?: { status: string; pending: boolean } | null;
  /** The effective local day (the app's own day clock). */
  today: ISODate;
  permissions: { health: boolean };
  features?: Partial<ContinuityFeatures>;
  /** Minutes the student said they have. */
  availabilityMinutes?: number | null;
  source: ContinuitySource;
}

export const ALL_FEATURES: ContinuityFeatures = { journal: true, subjects: true, revision: true, roadmap: true, goals: true, focus: true, coach: true, life: true };

const NO_DECISIONS: CoachLog = { decisions: [], briefings: [] };
const EMPTY_LIFE: LifeEntry[] = [];
const EMPTY: never[] = [];

/* Filtered collections are memoised per source array, so an unchanged
   collection keeps its identity and its fingerprint is not worked out again. */
const livePlans = new WeakMap<RoadmapPlan[], RoadmapPlan[]>();
const visibleGoals = new WeakMap<Goal[], { open: Goal[]; withoutHealth: Goal[]; withheld: number; diary: number }>();
const focusOf = new WeakMap<object, FocusRecord[]>();

function plansOf(plans: RoadmapPlan[]): RoadmapPlan[] {
  let hit = livePlans.get(plans);
  if (!hit) {
    hit = plans.filter((p) => !isArchived(plans, p));
    livePlans.set(plans, hit);
  }
  return hit;
}

function goalsOf(goals: Goal[]) {
  let hit = visibleGoals.get(goals);
  if (!hit) {
    const active = goals.filter((g) => g.status === "Active");
    // A goal counted from the Personal Diary can't be measured without reading it, so it's left out (and counted).
    const open = active.filter((g) => g.metric !== "reflectionsWritten");
    const withoutHealth = open.filter((g) => metricDef(g.metric).privacy !== "health");
    hit = { open, withoutHealth, withheld: open.length - withoutHealth.length, diary: active.length - open.length };
    visibleGoals.set(goals, hit);
  }
  return hit;
}

function focusRecords(focus: unknown): FocusRecord[] {
  if (!focus || typeof focus !== "object") return EMPTY;
  let hit = focusOf.get(focus);
  if (!hit) {
    hit = readFocusData(focus).sessions;
    focusOf.set(focus, hit);
  }
  return hit;
}

/** What the sync state means for the facts on screen. */
export function syncOf(mode: ScopeMode, sync: ContextInput["sync"]): { state: SyncState; provenance: Provenance; label: string } {
  if (mode === "demo" || mode === "sample") return { state: "sample", provenance: "local", label: "Sample records in this tab" };
  if (mode === "local") return { state: "device", provenance: "local", label: "Kept on this device" };
  if (!sync) return { state: "synced", provenance: "verified", label: "Up to date" };
  if (sync.status === "offline") return { state: "offline", provenance: "local", label: "Offline: showing what's on this device" };
  if (["error", "held", "recovery", "outdated"].includes(sync.status)) return { state: "paused", provenance: "local", label: "Not syncing just now: showing this device's copy" };
  if (sync.pending || sync.status === "syncing") return { state: "pending", provenance: "local", label: "Saved on this device, syncing" };
  return { state: "synced", provenance: "verified", label: "Up to date" };
}

export function buildContext(input: ContextInput): ContextSnapshot {
  const features: ContinuityFeatures = { ...ALL_FEATURES, ...input.features };
  const health = Boolean(input.permissions.health && features.life);
  const s = input.source;
  const profile = s.profile;
  const goals = features.goals ? goalsOf(s.goals) : { open: EMPTY as Goal[], withoutHealth: EMPTY as Goal[], withheld: 0, diary: 0 };
  const records: ContinuityRecords = {
    journal: features.journal ? s.journal : EMPTY,
    subjects: features.subjects ? s.subjects : EMPTY,
    revisions: features.revision ? s.revisions : EMPTY,
    plans: features.roadmap ? plansOf(s.plans) : EMPTY,
    goals: health ? goals.open : goals.withoutHealth,
    habits: s.habits,
    focus: focusRecords(profile.focus),
    decisions: s.coach ?? NO_DECISIONS,
    mocks: s.mocks,
    books: s.books,
    currentAffairs: s.currentAffairs,
    mistakes: s.mistakes,
    lifeLog: health ? s.lifeLog : EMPTY_LIFE,
    profile: {
      weekStart: profile.weekStart,
      dailyHourTarget: profile.dailyHourTarget,
      examDate: profile.examDate,
      targetExam: profile.targetExam,
      timezone: profile.timezone,
      optionalSubject: profile.optionalSubject,
    },
  };
  const weekStart = normalizeWeekStart(profile.weekStart);
  const start = weekStartOf(input.today, weekStart);
  const timeZone = isValidTimeZone(profile.timezone) ? profile.timezone! : Intl.DateTimeFormat().resolvedOptions().timeZone;
  const minutes = Number(input.availabilityMinutes);
  const featureBits = (Object.keys(ALL_FEATURES) as (keyof ContinuityFeatures)[]).map((k) => (features[k] ? "1" : "0")).join("");
  return {
    scope: { accountId: input.accountId, mode: input.mode },
    phase: input.hydrated ? "ready" : "loading",
    day: { today: input.today, yesterday: addDays(input.today, -1), timeZone, weekStart, week: { start, end: addDays(start, 6) } },
    sync: syncOf(input.mode, input.sync),
    features,
    permissions: { health },
    availability: Number.isFinite(minutes) && minutes >= 5 ? { minutes: Math.min(240, Math.round(minutes)), provenance: "estimate" } : null,
    withheld: { healthGoals: health ? 0 : goals.withheld, diaryGoals: goals.diary },
    versions: sourceVersions(records, { accountId: input.accountId, today: input.today, permissions: health ? "h" : "-", features: featureBits }),
    records,
  };
}
