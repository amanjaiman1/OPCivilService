/* ════════════════════════════════════════════════════════════════
   SIGNAL CORE — when to interrupt
   One decision, made the same way by the server (a push to a device)
   and by the open app (a banner), from the same inputs: what is due,
   the settings, the account's local time, and what has already reached
   the student today on any channel. Because both count the same
   history, five interruptions a day means five in total, not five per
   device or per channel.

   Before anything interrupts, in order:
     - notifications are on, and it isn't quiet hours
     - the student isn't in a Focus session
     - something is still due, unread, not snoozed and not low priority
     - one summary a day, if that is what they chose; otherwise
     - the current window of the day is open and hasn't had one yet
       (a critical notice, or a reminder at a time they set, may go in
       a window that has)
     - the minimum gap since the last interruption has passed
     - the day's budget isn't spent (a critical notice may go over by one)
     - the rule hasn't been ignored three times running (then it waits
       three days: frequency only ever goes down for being ignored)
   Related notices due together go out as one, three at most.

   Pure and deterministic: every input is passed in, nothing is read
   from a clock or a store. Explainable: a "none" says why.
   ════════════════════════════════════════════════════════════════ */

import { inQuietHours, PRIORITY_WEIGHT, type NoticeView } from "../notifications";
import type { ISODate } from "../types";
import { toISODate } from "../utils";
import type { Channel } from "./model";
import { PERSONALITIES, fitsWindow, windowAt, type RhythmWindow, type WindowId } from "./personality";
import type { SignalSettings } from "./settings";

/** Something that reached the student: a push, a banner, or a notification the page showed. */
export interface Surfaced {
  /** The event's identity (a notice id). */
  key: string;
  dedupeKey: string;
  /** The interruption it was part of. Several keys share one when they went out together. */
  group: string;
  /** Epoch milliseconds. */
  at: number;
  /** The account's local day it happened on. */
  day: ISODate;
  window: WindowId | null;
  channel: Channel;
  /** Counts toward the day's budget. */
  routine: boolean;
  /** The student opened, read or dismissed it. */
  handled?: boolean;
  /** They chose "Later": epoch ms it was put off until. Past that, it may come back once more. */
  snoozedUntil?: number;
  /** The same notice's interruptions are rounds 1, 2, 3 (`MAX_ROUNDS`). */
  round?: number;
}

export interface PolicyInput {
  /** What may interrupt: `buildInbox(...).deliverable`, unread and not low priority. */
  candidates: readonly NoticeView[];
  settings: SignalSettings;
  /** The account's wall clock: local getters read its time zone (`zonedNow` on the server). */
  local: Date;
  /** The true instant, for gaps and ages. */
  instant: Date;
  /** Recent history, any day; only the last week matters. */
  surfaced: readonly Surfaced[];
  focusing?: boolean;
  /** key or dedupeKey → epoch ms it is snoozed until. */
  snoozedUntil?: Readonly<Record<string, number>>;
}

export type Decision =
  | { kind: "none"; reason: string }
  | {
      kind: "interrupt";
      mode: "summary" | "rhythm";
      lane: "summary" | "critical" | "timed" | "routine";
      window: WindowId | null;
      group: string;
      notices: NoticeView[];
      title: string;
      body: string;
    };

export const MAX_GROUP = 3;
/** One notice interrupts three times in a day at most, whatever else allows it. */
export const MAX_ROUNDS = 3;
/** Ignored this many times running, a rule waits. */
export const IGNORED_RUN = 3;
export const IGNORED_PAUSE_MS = 3 * 86_400_000;
/** Something surfaced less than this long ago hasn't been ignored yet: it may still be read. */
export const IGNORED_AFTER_MS = 12 * 3600_000;
/** Accountability's one follow-up waits at least this long. */
export const FOLLOW_UP_AFTER_MS = 90 * 60_000;
/** Even a critical notice waits this long after the last interruption. */
export const CRITICAL_GAP_MS = 15 * 60_000;

const none = (reason: string): Decision => ({ kind: "none", reason });

export const summaryGroup = (day: ISODate) => `summary:${day}`;

const WINDOW_PHRASE: Record<WindowId, string> = {
  morning: "this morning",
  "late-morning": "this morning",
  midday: "midday",
  afternoon: "this afternoon",
  evening: "this evening",
  "late-evening": "this evening",
  night: "tonight",
};

function plural(n: number, one: string, many = `${one}s`): string {
  return `${n} ${n === 1 ? one : many}`;
}

const byPriority = (a: NoticeView, b: NoticeView) =>
  PRIORITY_WEIGHT[a.priority] - PRIORITY_WEIGHT[b.priority] || a.ruleId.localeCompare(b.ruleId) || a.id.localeCompare(b.id);

/** The rule family of a dedupe key: "goal-deadline:abc" → "goal-deadline". */
export const familyOf = (dedupeKey: string) => dedupeKey.split(":")[0];

/**
 * Families ignored `IGNORED_RUN` times running, and so paused: only
 * surfacings old enough to have been read count, newest first, and any
 * handled one breaks the run.
 */
export function ignoredFamilies(surfaced: readonly Surfaced[], now: number): Set<string> {
  const byFamily = new Map<string, Surfaced[]>();
  for (const r of surfaced) {
    if (!r.routine) continue;
    const f = familyOf(r.dedupeKey);
    const list = byFamily.get(f);
    if (list) list.push(r);
    else byFamily.set(f, [r]);
  }
  const paused = new Set<string>();
  for (const [family, list] of byFamily) {
    const sorted = [...list].sort((a, b) => b.at - a.at);
    if (now - sorted[0].at >= IGNORED_PAUSE_MS) continue;
    let run = 0;
    for (const r of sorted) {
      if (now - r.at < IGNORED_AFTER_MS) continue;
      // "Later" is an answer too: only silence counts as ignoring.
      if (r.handled || r.snoozedUntil !== undefined) break;
      run++;
      if (run >= IGNORED_RUN) break;
    }
    if (run >= IGNORED_RUN) paused.add(family);
  }
  return paused;
}

function words(list: NoticeView[], phrase: string): { title: string; body: string } {
  if (list.length === 1) return { title: list[0].title, body: list[0].body };
  return { title: `${plural(list.length, "thing")} for ${phrase}`, body: list.map((n) => n.title).join(" · ") };
}

export function decideInterruption(input: PolicyInput): Decision {
  const { settings: s, local, instant } = input;
  if (!s.enabled) return none("Notifications are off.");
  const now = instant.getTime();
  const today = toISODate(local);
  const minutes = local.getHours() * 60 + local.getMinutes();
  if (inQuietHours(local.getHours(), s.quietFrom, s.quietTo)) return none("Quiet hours.");
  if (input.focusing) return none("In a Focus session.");

  const snoozed = input.snoozedUntil ?? {};
  const pool = input.candidates
    .filter(
      (n) =>
        n.priority !== "low" &&
        n.kind !== "acknowledgement" &&
        !n.read &&
        !((snoozed[n.id] ?? 0) > now) &&
        !((snoozed[n.dedupeKey] ?? 0) > now),
    )
    .sort(byPriority);
  if (pool.length === 0) return none("Nothing is due.");

  const todays = input.surfaced.filter((r) => r.day === today);
  const routineToday = todays.filter((r) => r.routine);
  const interruptions = new Set(routineToday.map((r) => r.group)).size;
  const surfacedToday = new Set(todays.map((r) => r.dedupeKey));
  const everSurfaced = new Set(input.surfaced.map((r) => r.dedupeKey));
  const lastAt = input.surfaced.filter((r) => r.routine).reduce((m, r) => Math.max(m, r.at), -Infinity);
  const sinceLast = Number.isFinite(lastAt) ? now - lastAt : Infinity;
  const gapMs = s.minGapMinutes * 60_000;
  // The first-entry reminder is one interruption in the whole first week, as it always was.
  const firstOk = (n: NoticeView) => n.ruleId !== "first-study-entry" || !everSurfaced.has(n.dedupeKey);
  const paused = ignoredFamilies(input.surfaced, now);
  const priorToday = (n: NoticeView) => todays.filter((r) => r.dedupeKey === n.dedupeKey).sort((a, b) => b.at - a.at);
  /**
   * Put off with "Later", and that time has come: it comes back once, at the
   * time they asked for, like a reminder they set themselves.
   */
  const resend = new Set(
    pool
      .filter((n) => {
        const prior = priorToday(n);
        if (prior.length === 0 || prior.length >= MAX_ROUNDS) return false;
        const latest = prior[0];
        return latest.snoozedUntil !== undefined && latest.snoozedUntil <= now && !latest.handled;
      })
      .map((n) => n.id),
  );
  const atTheirTime = (n: NoticeView) => n.timed === true || resend.has(n.id);

  /* ── one summary a day ─────────────────────────────────────── */
  if (s.summary) {
    const timed = pool.filter((n) => (n.timed && !surfacedToday.has(n.dedupeKey)) || resend.has(n.id));
    // A reminder at a time the student set still comes at that time.
    if (timed.length > 0 && sinceLast >= gapMs && interruptions < s.budget + 1) {
      const list = timed.slice(0, MAX_GROUP);
      const again = priorToday(list[0]).length;
      return {
        kind: "interrupt",
        mode: "summary",
        lane: "timed",
        window: null,
        group: `timed:${today}:${list[0].dedupeKey}${again > 0 ? `:r${again + 1}` : ""}`,
        notices: list,
        ...words(list, "now"),
      };
    }
    if (todays.some((r) => r.group === summaryGroup(today))) return none("Today's summary already went out.");
    if (local.getHours() < s.summaryHour) return none("Before the summary time.");
    const list = pool.filter((n) => firstOk(n) && !n.timed);
    if (list.length === 0) return none("Nothing is due.");
    const top = list[0];
    return {
      kind: "interrupt",
      mode: "summary",
      lane: "summary",
      window: null,
      group: summaryGroup(today),
      notices: list,
      title: list.length === 1 ? top.title : `${plural(list.length, "thing")} need you today`,
      body: list.length === 1 ? top.body : list.slice(0, MAX_GROUP).map((n) => n.title).join(" · "),
    };
  }

  /* ── the day's rhythm ──────────────────────────────────────── */
  const personality = PERSONALITIES[s.personality];
  const window = windowAt(minutes, s.personality);
  if (!window) return none("Before the day's first window.");
  const windowUsed = routineToday.some((r) => r.window === window.id);

  const fits = (n: NoticeView, w: RhythmWindow) => n.priority === "critical" || atTheirTime(n) || fitsWindow(n.ruleId, w);
  const eligible = pool.filter((n) => {
    if (!firstOk(n)) return false;
    const critical = n.priority === "critical";
    const timed = atTheirTime(n);
    if (!personality.allowNormal && n.priority === "normal" && !timed) return false;
    if (!fits(n, window)) return false;
    if (surfacedToday.has(n.dedupeKey) && !resend.has(n.id)) {
      // Accountability's one follow-up, for something important still unanswered.
      if (!personality.followUps || !(critical || n.priority === "high")) return false;
      const prior = priorToday(n);
      if (prior.length !== 1 || prior[0].handled || now - prior[0].at < FOLLOW_UP_AFTER_MS) return false;
    }
    if (!critical && !timed && paused.has(familyOf(n.dedupeKey))) return false;
    return true;
  });
  if (eligible.length === 0) return none("Nothing for this part of the day.");

  const phrase = WINDOW_PHRASE[window.id];
  const build = (lane: "critical" | "timed" | "routine", lead: NoticeView[]): Decision => {
    // Others that belong in this window ride along, so related reminders arrive as one.
    const rest = windowUsed ? [] : eligible.filter((n) => !lead.includes(n) && fitsWindow(n.ruleId, window));
    // What opened this lane leads (a reminder at their time stays first); the rest by priority.
    const list = [...[...lead].sort(byPriority), ...rest.sort(byPriority)].slice(0, MAX_GROUP);
    // A notice coming back (a follow-up, or after "Later") is an interruption of its own.
    const again = priorToday(list[0]).length;
    return {
      kind: "interrupt",
      mode: "rhythm",
      lane,
      window: window.id,
      group: `${lane === "routine" ? "rhythm" : lane}:${today}:${window.id}:${list[0].dedupeKey}${again > 0 ? `:r${again + 1}` : ""}`,
      notices: list,
      ...words(list, phrase),
    };
  };

  const critical = eligible.filter((n) => n.priority === "critical");
  if (critical.length > 0 && sinceLast >= CRITICAL_GAP_MS && interruptions < s.budget + 1) {
    return build("critical", critical);
  }
  if (sinceLast < gapMs) return none("Too soon after the last one.");
  if (interruptions >= s.budget) return none("Today's interruptions are used up.");
  const timed = eligible.filter(atTheirTime);
  if (timed.length > 0) return build("timed", timed);
  if (windowUsed) return none("This part of the day already had one.");
  const routine = eligible.filter((n) => fitsWindow(n.ruleId, window));
  if (routine.length === 0) return none("Nothing for this part of the day.");
  return build("routine", routine.slice(0, 1));
}

/**
 * An acknowledgement (a goal completed, a streak reached), for a banner in
 * the open app: never pushed, never counted against the budget, two a day at
 * most, and never in quiet hours or a Focus session.
 */
export function pickAcknowledgement(input: Omit<PolicyInput, "candidates"> & { notices: readonly NoticeView[] }): NoticeView | null {
  const { settings: s, local, instant } = input;
  if (!s.enabled || !s.inApp || input.focusing) return null;
  if (inQuietHours(local.getHours(), s.quietFrom, s.quietTo)) return null;
  const today = toISODate(local);
  const shown = new Set(input.surfaced.map((r) => r.key));
  const todays = input.surfaced.filter((r) => r.day === today && r.group.startsWith("ack:"));
  if (todays.length >= 2) return null;
  const now = instant.getTime();
  return (
    input.notices.find((n) => n.kind === "acknowledgement" && !n.read && !shown.has(n.id) && !((input.snoozedUntil?.[n.id] ?? 0) > now)) ?? null
  );
}

/** Records for the members of an interruption, to add to the history once it is shown. */
export function surfacedFor(
  decision: Extract<Decision, { kind: "interrupt" }>,
  channel: Channel,
  at: number,
  day: ISODate,
  rounds: Readonly<Record<string, number>> = {},
): Surfaced[] {
  return decision.notices.map((n) => ({
    key: n.id,
    dedupeKey: n.dedupeKey,
    group: decision.group,
    at,
    day,
    window: decision.window,
    channel,
    routine: true,
    round: rounds[n.id] ?? 1,
  }));
}
