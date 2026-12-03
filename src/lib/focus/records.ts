import type { ISODate } from "../types";
import { dayIn, isValidZone, splitByDay } from "./days";
import { FOCUS_LIMITS, focusStretches, measure, plannedMinutes } from "./engine";
import type { DistractionCategory, FocusAccountData, FocusCredit, FocusCreditStatus, FocusMode, FocusPreferences, FocusRecord, FocusSession } from "./types";
import { DISTRACTION_CATEGORIES, FOCUS_MODES } from "./types";

/* ════════════════════════════════════════════════════════════════
   PROJECT FOCUS — the account's Focus data
   A finished session becomes a compact record in `profile.focus`, which
   syncs with the profile and is in every backup. Records are validated
   whenever they're read: one written by a newer version, cut short or
   edited by hand is dropped rather than trusted, and preferences that
   don't check out fall back to the defaults.
   ════════════════════════════════════════════════════════════════ */

const iso = (ms: number) => new Date(ms).toISOString();

/** The record a finished session leaves. */
export function recordOf(s: FocusSession): FocusRecord {
  if (s.state !== "completed" && s.state !== "cancelled") throw new Error("Only a finished session becomes a record.");
  const ended = s.endedAt ?? s.seenAt;
  const m = measure(s, ended);
  const record: FocusRecord = {
    id: s.id,
    mode: s.mode,
    outcome: s.state,
    subjectId: s.subjectId,
    topicId: s.topicId,
    zone: s.zone,
    startedAt: iso(s.createdAt),
    endedAt: iso(ended),
    plannedMin: plannedMinutes(s),
    focusMs: Math.round(m.focusMs),
    breakMs: Math.round(m.breakMs),
    pausedMs: Math.round(m.pausedMs),
    cycles: s.completedCycles,
    distractions: s.distractions.map((d) => ({ at: iso(d.at), category: d.category, ...(d.note ? { note: d.note } : {}) })),
    days: splitByDay(focusStretches(s, ended), s.zone),
    endReason: s.endReason ?? (s.state === "cancelled" ? "cancelled" : "finished"),
    credit: { status: "none" },
  };
  if (s.roadmap) record.roadmap = { ...s.roadmap };
  if (s.objective) record.objective = s.objective;
  if (m.unmeasuredMs > 0) record.unmeasuredMs = Math.round(m.unmeasuredMs);
  if (m.confirmedMs > 0) record.confirmedMs = Math.round(m.confirmedMs);
  if (m.unmeasuredMs > 0 || s.segments.some((g) => g.confirmed)) record.interrupted = true;
  return record;
}

/* ── validation ──────────────────────────────────────────────── */

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const isStr = (v: unknown, max = 200): v is string => typeof v === "string" && v.length <= max;
const isId = (v: unknown): v is string => typeof v === "string" && v.length > 0 && v.length <= 80;
const isMs = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v) && v >= 0 && v < 1e9;
const isDate = (v: unknown): v is ISODate => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);
const isTime = (v: unknown): v is string => typeof v === "string" && v.length <= 40 && Number.isFinite(Date.parse(v));
const CREDIT: FocusCreditStatus[] = ["none", "kept", "applied", "synced", "verified", "conflicted"];

function validCredit(v: unknown): FocusCredit | null {
  if (!isObj(v) || !CREDIT.includes(v.status as FocusCreditStatus)) return null;
  const c: FocusCredit = { status: v.status as FocusCreditStatus };
  if (isTime(v.at)) c.at = v.at;
  if (isId(v.subjectId)) c.subjectId = v.subjectId;
  if (isTime(v.checkedAt)) c.checkedAt = v.checkedAt;
  if (isStr(v.problem, 300)) c.problem = v.problem;
  if (Array.isArray(v.entries)) {
    const entries = v.entries.filter(
      (e): e is FocusCredit["entries"] extends (infer T)[] | undefined ? T : never =>
        isObj(e) && isDate(e.date) && isId(e.entryId) && typeof e.minutes === "number" && e.minutes > 0 && e.minutes <= 1440 && typeof e.before === "number" && typeof e.after === "number",
    );
    if (entries.length !== v.entries.length) return null;
    c.entries = entries.map((e) => ({ date: e.date, entryId: e.entryId, minutes: e.minutes, before: e.before, after: e.after }));
  }
  // A credit that says it was applied names what it added.
  if (["applied", "synced", "verified", "conflicted"].includes(c.status) && !c.entries?.length) return null;
  return c;
}

/** A stored record, checked; null when it can't be trusted. */
export function validRecord(v: unknown): FocusRecord | null {
  if (!isObj(v) || !isId(v.id) || !FOCUS_MODES.includes(v.mode as FocusMode)) return null;
  if (v.outcome !== "completed" && v.outcome !== "cancelled") return null;
  if (!isTime(v.startedAt) || !isTime(v.endedAt) || Date.parse(v.endedAt) < Date.parse(v.startedAt)) return null;
  if (!isMs(v.focusMs) || !isMs(v.breakMs) || !isMs(v.pausedMs)) return null;
  if (!Array.isArray(v.days) || !v.days.every((d) => isObj(d) && isDate(d.date) && isMs(d.ms))) return null;
  const credit = validCredit(v.credit);
  if (!credit) return null;
  const r: FocusRecord = {
    id: v.id,
    mode: v.mode as FocusMode,
    outcome: v.outcome,
    subjectId: isId(v.subjectId) ? v.subjectId : null,
    topicId: isId(v.topicId) ? v.topicId : null,
    zone: isValidZone(v.zone) ? v.zone : "UTC",
    startedAt: v.startedAt,
    endedAt: v.endedAt,
    plannedMin: typeof v.plannedMin === "number" && v.plannedMin > 0 && v.plannedMin <= 10_000 ? v.plannedMin : null,
    focusMs: v.focusMs,
    breakMs: v.breakMs,
    pausedMs: v.pausedMs,
    cycles: typeof v.cycles === "number" && v.cycles >= 0 && v.cycles <= 100 ? Math.floor(v.cycles) : 0,
    distractions: Array.isArray(v.distractions)
      ? v.distractions
          .filter((d): d is Record<string, unknown> => isObj(d) && isTime(d.at))
          .slice(0, FOCUS_LIMITS.distractions)
          .map((d) => ({
            at: d.at as string,
            category: DISTRACTION_CATEGORIES.includes(d.category as DistractionCategory) ? (d.category as DistractionCategory) : null,
            ...(isStr(d.note, FOCUS_LIMITS.distractionNote) && d.note ? { note: d.note } : {}),
          }))
      : [],
    days: (v.days as { date: ISODate; ms: number }[]).map((d) => ({ date: d.date, ms: d.ms })),
    endReason: v.endReason === "max_duration" || v.endReason === "cancelled" ? v.endReason : "finished",
    credit,
  };
  if (isObj(v.roadmap) && isId(v.roadmap.planId) && isId(v.roadmap.itemId)) r.roadmap = { planId: v.roadmap.planId, itemId: v.roadmap.itemId };
  if (isStr(v.objective, FOCUS_LIMITS.objective) && v.objective) r.objective = v.objective;
  if (isStr(v.note, FOCUS_LIMITS.note) && v.note) r.note = v.note;
  if (isMs(v.unmeasuredMs) && v.unmeasuredMs > 0) r.unmeasuredMs = v.unmeasuredMs;
  if (isMs(v.confirmedMs) && v.confirmedMs > 0) r.confirmedMs = v.confirmedMs;
  if (v.interrupted === true) r.interrupted = true;
  return r;
}

/* ── preferences ─────────────────────────────────────────────── */

export const DEFAULT_FOCUS_PREFS: FocusPreferences = {
  mode: "pomodoro",
  pomodoroMin: 25,
  shortBreakMin: 5,
  longBreakMin: 15,
  longEvery: 4,
  cycles: 4,
  deepMin: 60,
  countdownMin: 30,
  autoBreak: true,
  sound: true,
  volume: 50,
  notify: false,
  lastSubjectId: null,
};

const inRange = (v: unknown, r: { min: number; max: number }): v is number => typeof v === "number" && Number.isInteger(v) && v >= r.min && v <= r.max;

/** Stored preferences, each one checked; anything that doesn't check out is the default. */
export function validPrefs(v: unknown): FocusPreferences {
  const d = DEFAULT_FOCUS_PREFS;
  if (!isObj(v)) return { ...d };
  return {
    mode: FOCUS_MODES.includes(v.mode as FocusMode) ? (v.mode as FocusMode) : d.mode,
    pomodoroMin: inRange(v.pomodoroMin, FOCUS_LIMITS.pomodoro) ? v.pomodoroMin : d.pomodoroMin,
    shortBreakMin: inRange(v.shortBreakMin, FOCUS_LIMITS.shortBreak) ? v.shortBreakMin : d.shortBreakMin,
    longBreakMin: inRange(v.longBreakMin, FOCUS_LIMITS.longBreak) ? v.longBreakMin : d.longBreakMin,
    longEvery: inRange(v.longEvery, FOCUS_LIMITS.longEvery) ? v.longEvery : d.longEvery,
    cycles: v.cycles === null ? null : inRange(v.cycles, FOCUS_LIMITS.cycles) ? v.cycles : d.cycles,
    deepMin: inRange(v.deepMin, FOCUS_LIMITS.deep) ? v.deepMin : d.deepMin,
    countdownMin: inRange(v.countdownMin, FOCUS_LIMITS.countdown) ? v.countdownMin : d.countdownMin,
    autoBreak: typeof v.autoBreak === "boolean" ? v.autoBreak : d.autoBreak,
    sound: typeof v.sound === "boolean" ? v.sound : d.sound,
    volume: inRange(v.volume, { min: 0, max: 100 }) ? v.volume : d.volume,
    notify: typeof v.notify === "boolean" ? v.notify : d.notify,
    lastSubjectId: isId(v.lastSubjectId) ? v.lastSubjectId : null,
  };
}

/** `profile.focus` as the app may use it: valid records only, newest first, each id once. */
export function readFocusData(v: unknown): { prefs: FocusPreferences; sessions: FocusRecord[]; dropped: number } {
  const data = isObj(v) ? v : {};
  const raw = Array.isArray(data.sessions) ? data.sessions : [];
  const seenIds = new Set<string>();
  const sessions: FocusRecord[] = [];
  for (const item of raw) {
    const r = validRecord(item);
    if (!r || seenIds.has(r.id)) continue;
    seenIds.add(r.id);
    sessions.push(r);
  }
  sessions.sort((a, b) => b.startedAt.localeCompare(a.startedAt));
  return { prefs: validPrefs(data.prefs), sessions, dropped: raw.length - sessions.length };
}

/** The same data with one record put in (or replaced). */
export function withRecord(data: FocusAccountData | undefined, record: FocusRecord): FocusAccountData {
  const sessions = (data?.sessions ?? []).filter((r) => r?.id !== record.id);
  return { ...(data ?? {}), v: 1, sessions: [record, ...sessions] };
}

/** The day a record started on, in its own zone. */
export const recordDay = (r: FocusRecord): ISODate => dayIn(Date.parse(r.startedAt), r.zone);

/** Whether a record still needs the person: finished, not credited and not set aside. */
export const awaitingCredit = (r: FocusRecord) => r.outcome === "completed" && r.credit.status === "none" && r.focusMs >= 60_000;
