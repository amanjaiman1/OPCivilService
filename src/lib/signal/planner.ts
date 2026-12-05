/* ════════════════════════════════════════════════════════════════
   SIGNAL RELAY — planning one account
   Pure. Given an account's privacy-trimmed snapshot, its devices and
   what it has already been sent or shown, decide:
     - which events to create now, and whether to push them;
     - which pushes still waiting are no longer true (done, read, or
       resolved on another device) and should be cancelled;
     - when this account next needs looking at.

   The decision is the shared policy (policy.ts), the same one the open
   app uses for banners, over the same rules engine the bell uses. So a
   push and the bell can't disagree, and the day's budget is one budget.

   Nothing is planned for an account whose app is on screen with banners
   on: the app shows it, and a push on top would be the same thing twice.
   Nothing routine while it is in a Focus session.
   ════════════════════════════════════════════════════════════════ */

import {
  buildInbox,
  evaluate,
  withDefaults,
  type DeliveryLog,
  type Notice,
  type NoticeView,
} from "../notifications";
import { accountZone, bedtimeNotice, snapshotData, type Snapshot } from "../push-dispatch";
import { clockMinutes } from "../sleep";
import { fromISODate, toISODate } from "../utils";
import { instantForWallTime, zonedDayAndHour, zonedNow } from "../zoned-time";
import { lockScreenText, safeHref } from "./model";
import { PERSONALITIES, clockOf, windowAt } from "./personality";
import { MAX_ROUNDS, decideInterruption, type Decision, type Surfaced } from "./policy";
import { signalSettings, type SignalSettings } from "./settings";

export interface PlanDevice {
  id: string;
  platform: string | null;
  timezone: string | null;
}

/** An event the account already has, as `signal_plan_context` returns it. */
export interface ContextEvent {
  key: string;
  /** 1 to 3: the same notice interrupting again is a new round of it. Absent reads as 1. */
  round?: number;
  dedupe_key: string;
  group_key: string | null;
  window_id: string | null;
  local_day: string | null;
  routine: boolean;
  channel: string | null;
  delivery_state: "none" | "pending" | "accepted" | "failed";
  created_at: string;
  surfaced_at: string | null;
  opened_at: string | null;
  read_at: string | null;
  dismissed_at: string | null;
  snoozed_until: string | null;
  cancelled_at: string | null;
}

export interface PlanContext {
  events: ContextEvent[];
  /** The legacy dispatcher's log for the account, so a cutover never repeats today's sends. */
  legacyLog?: Partial<DeliveryLog> | null;
  focusUntil?: string | null;
  /** The app is on screen on some device right now. */
  present?: boolean;
}

/** One event to create, as `signal_plan_commit` takes it. */
export interface PlannedEvent {
  key: string;
  round: number;
  dedupe_key: string;
  group_key: string;
  kind: "reminder";
  source: "rules";
  category: string;
  priority: Notice["priority"];
  rule_id: string;
  title: string;
  body: string;
  push_title: string | null;
  push_body: string | null;
  href: string;
  action_label: string;
  local_day: string;
  window_id: string | null;
  routine: boolean;
  expires_at: string;
  /** This event carries the push for its group (the lead). The others are recorded, not pushed. */
  push: boolean;
  payload: { badge: number; members?: string[]; bedtime?: { night: string; timezone: string } };
}

export interface AccountPlan {
  user: string;
  /** When to look at this account again (ISO). */
  next: string;
  /** Why, in words, for the run's summary and the admin's view. Never personal. */
  result: string;
  events: PlannedEvent[];
  /** Keys of today's events whose pushes should stop: no longer true, or already read. */
  cancel: string[];
}

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
/** Looked at again at least this often, whatever happens. */
export const SAFETY_RECHECK_MS = 3 * HOUR;
/** And never sooner than this: a busy account can't spin the planner. */
export const MIN_RECHECK_MS = 2 * MINUTE;
/** On screen: check again shortly, in case the app closes. */
export const PRESENT_RECHECK_MS = 5 * MINUTE;
/** No devices, or delivery off: a data change (settings included) or a new device wakes it sooner. */
export const DORMANT_MS = 12 * HOUR;

const BEDTIME = "bedtime-reminder";

/** The account's history, as the policy reads it. */
export function surfacedFromContext(context: PlanContext, tz: string, today: string, at: Date): Surfaced[] {
  const records: Surfaced[] = [];
  for (const e of context.events) {
    if (e.cancelled_at && !e.surfaced_at) continue;
    // Planned for a push that is still on its way counts: it is about to arrive.
    const reached = e.surfaced_at !== null || e.delivery_state === "pending" || e.delivery_state === "accepted";
    if (!reached) continue;
    const when = Date.parse(e.surfaced_at ?? e.created_at);
    if (!Number.isFinite(when)) continue;
    const snoozed = e.snoozed_until ? Date.parse(e.snoozed_until) : NaN;
    records.push({
      key: e.key,
      dedupeKey: e.dedupe_key,
      group: e.group_key ?? e.key,
      at: when,
      day: e.local_day ?? zonedDayAndHour(tz, new Date(when)).date,
      window: (e.window_id as Surfaced["window"]) ?? null,
      channel: e.channel === "banner" || e.channel === "page" ? e.channel : "push",
      routine: e.routine,
      handled: Boolean(e.opened_at || e.read_at || e.dismissed_at),
      ...(Number.isFinite(snoozed) ? { snoozedUntil: snoozed } : {}),
      round: e.round ?? 1,
    });
  }
  // The legacy dispatcher's sends today, so switching to SIGNAL mid-day repeats nothing.
  const log = context.legacyLog;
  if (log && log.sentOnDate === today) {
    for (const [key, on] of Object.entries(log.lastSentOn ?? {})) {
      if (on !== today) continue;
      const when = Date.parse(log.lastSentAt?.[key] ?? "");
      records.push({
        key: `legacy:${key}`,
        dedupeKey: key,
        group: `legacy:${log.lastSentAt?.[key] ?? key}`,
        at: Number.isFinite(when) ? when : at.getTime(),
        day: today,
        window: null,
        channel: "push",
        routine: true,
      });
    }
  }
  if (log && log.lastDigestOn === today) {
    records.push({ key: `legacy:summary`, dedupeKey: "summary", group: `summary:${today}`, at: at.getTime(), day: today, window: null, channel: "push", routine: true });
  }
  return records;
}

function snoozesFromContext(context: PlanContext, at: Date): Record<string, number> {
  const out: Record<string, number> = {};
  for (const e of context.events) {
    const until = e.snoozed_until ? Date.parse(e.snoozed_until) : NaN;
    if (Number.isFinite(until) && until > at.getTime()) out[e.key] = until;
  }
  return out;
}

function shiftDay(iso: string, days: number): string {
  const d = fromISODate(iso);
  d.setDate(d.getDate() + days);
  return toISODate(d);
}

/** The instant for a local wall-clock minute, stepping past a time a clock change skips. */
function wallInstant(day: string, minutes: number, tz: string): number | null {
  for (let step = 0; step <= 60; step += 30) {
    const t = instantForWallTime(day, clockOf(minutes + step), tz);
    if (t !== null) return t;
  }
  return null;
}

/**
 * The next moment this account's situation can change on its own: a window
 * of the day opening, the evening reminder hour, 8 pm (streak risk), 9 pm
 * (bedtime), the summary time, the end of quiet hours, or a habit's own
 * reminder time. Data changes are caught separately (a database trigger),
 * and a check every three hours catches anything else.
 */
export function nextPlanAt(at: Date, tz: string, settings: SignalSettings, habits: { remindAt?: string; archived?: boolean }[], after?: number): Date {
  const { date: today } = zonedDayAndHour(tz, at);
  const local = zonedNow(tz, at);
  const nowMin = local.getHours() * 60 + local.getMinutes();
  const marks = new Set<number>();
  for (const w of PERSONALITIES[settings.personality].windows) marks.add(w.start);
  marks.add(settings.reminderHour * 60);
  marks.add(20 * 60);
  marks.add(21 * 60);
  marks.add(settings.summaryHour * 60);
  marks.add(settings.quietTo * 60);
  for (const h of habits) {
    if (h.archived) continue;
    const m = clockMinutes(h.remindAt);
    if (m !== null) marks.add(m);
  }
  const sorted = [...marks].filter((m) => m >= 0 && m < 24 * 60).sort((a, b) => a - b);
  const floor = at.getTime() + MIN_RECHECK_MS;
  const ceiling = at.getTime() + SAFETY_RECHECK_MS;
  let next: number | null = null;
  for (const m of sorted) {
    if (m <= nowMin) continue;
    const t = wallInstant(today, m, tz);
    if (t !== null && t > at.getTime()) {
      next = t;
      break;
    }
  }
  if (next === null && sorted.length) next = wallInstant(shiftDay(today, 1), sorted[0], tz);
  let chosen = Math.min(next ?? ceiling, ceiling);
  if (after !== undefined && after > at.getTime()) chosen = Math.min(chosen, after);
  return new Date(Math.max(chosen, floor));
}

function plan(user: string, at: Date, next: Date, result: string, events: PlannedEvent[] = [], cancel: string[] = []): AccountPlan {
  return { user, next: next.toISOString(), result, events, cancel };
}

/** A grouped notification's words on a lock screen: how many, and of what, never the names. */
function groupLockText(list: NoticeView[], details: boolean, title: string, body: string): { title: string; body: string } {
  if (details) return { title, body };
  const kinds = [...new Set(list.map((n) => lockScreenText(n, false).title))];
  return {
    title: `${list.length} reminders from DoOrDie`,
    body: kinds.length <= 1 ? (kinds[0] ?? "Open DoOrDie to see them.") : `${kinds.slice(0, -1).join(", ")} and ${kinds[kinds.length - 1]}.`,
  };
}

export function planAccount(
  user: string,
  snapshot: Snapshot | null | undefined,
  devices: PlanDevice[],
  context: PlanContext,
  at: Date,
): AccountPlan {
  if (devices.length === 0) return plan(user, at, new Date(at.getTime() + DORMANT_MS), "No devices.");
  if (!snapshot || !snapshot.profile) return plan(user, at, new Date(at.getTime() + DORMANT_MS), "No synced records.");
  const settings = signalSettings(snapshot.notify);
  if (!settings.enabled) return plan(user, at, new Date(at.getTime() + DORMANT_MS), "Notifications are off.");
  if (!settings.deliver) return plan(user, at, new Date(at.getTime() + DORMANT_MS), "Device notifications are off.");

  const knownZone = accountZone(snapshot, devices);
  const tz = knownZone ?? "UTC";
  const local = zonedNow(tz, at);
  const { date: today } = zonedDayAndHour(tz, at);
  const data = snapshotData(snapshot, tz);
  const habits = data.habits ?? [];

  const notices = evaluate(data, { now: local, settings: snapshot.notify, roadmapKnown: Array.isArray(snapshot.plans), signal: true });
  const bedtime = bedtimeNotice(data, withDefaults(snapshot.notify), local, knownZone);
  // Bedtime is a shortcut the student keeps for themselves: it comes at its time.
  const all = bedtime ? [...notices, { ...bedtime, timed: true }] : notices;
  const inbox = buildInbox(all, snapshot.notifyState, today);

  // Read, opened or dismissed on any device (or from a notification), even if
  // the synced records haven't caught up yet: it's read.
  const answered = new Set(context.events.filter((e) => e.read_at || e.opened_at || e.dismissed_at).map((e) => e.key));
  const rounds = new Map<string, number>();
  const onItsWay = new Set<string>();
  for (const e of context.events) {
    rounds.set(e.key, Math.max(rounds.get(e.key) ?? 0, e.round ?? 1));
    if (e.delivery_state === "pending" && !e.surfaced_at && !e.cancelled_at) onItsWay.add(e.key);
  }

  // Waiting pushes for things no longer true, or already read: stop them.
  const live = new Map(inbox.items.map((n) => [n.id, n]));
  const cancel = [
    ...new Set(
      context.events
        .filter((e) => e.routine && e.delivery_state === "pending" && !e.surfaced_at && !e.cancelled_at)
        .filter((e) => !live.has(e.key) || live.get(e.key)?.read || answered.has(e.key))
        .map((e) => e.key),
    ),
  ];
  // What may interrupt: unread, not already on its way, and not out of rounds for today.
  const candidates = inbox.deliverable.filter(
    (n) => !answered.has(n.id) && !onItsWay.has(n.id) && (rounds.get(n.id) ?? 0) < MAX_ROUNDS,
  );

  const surfaced = surfacedFromContext(context, tz, today, at);
  const focusUntil = context.focusUntil ? Date.parse(context.focusUntil) : NaN;
  const focusing = Number.isFinite(focusUntil) && focusUntil > at.getTime();

  if (context.present && settings.inApp) {
    return plan(user, at, nextPlanAt(at, tz, settings, habits, at.getTime() + PRESENT_RECHECK_MS), "On screen: the app shows it.", [], cancel);
  }

  const decision: Decision = decideInterruption({
    candidates,
    settings,
    local,
    instant: at,
    surfaced,
    focusing,
    snoozedUntil: snoozesFromContext(context, at),
  });

  if (decision.kind === "none") {
    let after: number | undefined;
    if (focusing) after = focusUntil;
    else if (decision.reason === "Too soon after the last one.") {
      const last = surfaced.filter((r) => r.routine).reduce((m, r) => Math.max(m, r.at), 0);
      after = last + settings.minGapMinutes * MINUTE + MINUTE;
    }
    return plan(user, at, nextPlanAt(at, tz, settings, habits, after), decision.reason, [], cancel);
  }

  // Bedtime travels alone: its "Sleeping now" button means nothing on a group.
  let members = decision.notices;
  if (members.some((n) => n.ruleId === BEDTIME) && members.length > 1) {
    members = members[0].ruleId === BEDTIME ? [members[0]] : members.filter((n) => n.ruleId !== BEDTIME);
  }
  const lead = members[0];
  const grouped = members.length > 1;
  const window = decision.window ? windowAt(local.getHours() * 60 + local.getMinutes(), settings.personality) : null;
  const nextWindow = window
    ? PERSONALITIES[settings.personality].windows.find((w) => w.start > window.start)
    : undefined;
  const windowEnd = nextWindow ? wallInstant(today, nextWindow.start, tz) : null;
  // A reminder for this part of the day is stale once the next part begins (never less than half an
  // hour to arrive), and one still being retried never arrives once quiet hours have begun.
  const ttl = lead.priority === "critical" ? 2 * HOUR : lead.timed ? HOUR : 3 * HOUR;
  const end = Math.max(Math.min(at.getTime() + ttl, windowEnd ?? Infinity), at.getTime() + 30 * MINUTE);
  let quietStart = settings.quietFrom === settings.quietTo ? null : wallInstant(today, settings.quietFrom * 60, tz);
  if (quietStart !== null && quietStart <= at.getTime()) quietStart = wallInstant(shiftDay(today, 1), settings.quietFrom * 60, tz);
  const expires = new Date(quietStart !== null ? Math.min(end, quietStart) : end);
  const words = grouped ? { title: decision.title, body: decision.body } : { title: lead.title, body: lead.body };
  const lock = grouped ? groupLockText(members, settings.details, words.title, words.body) : lockScreenText(lead, settings.details);
  const group = decision.group;

  const events: PlannedEvent[] = members.map((n, i) => ({
    key: n.id,
    round: (rounds.get(n.id) ?? 0) + 1,
    dedupe_key: n.dedupeKey,
    group_key: group,
    kind: "reminder",
    source: "rules",
    category: n.category,
    priority: n.priority,
    rule_id: n.ruleId,
    title: n.title.slice(0, 160),
    body: n.body.slice(0, 400),
    // Only the lead is pushed: the others need no lock-screen words of their own.
    push_title: i === 0 ? lock.title.slice(0, 160) : null,
    push_body: i === 0 ? lock.body.slice(0, 400) : null,
    href: i === 0 && grouped ? "/dashboard" : safeHref(n.href),
    action_label: n.cta.slice(0, 40),
    local_day: today,
    window_id: decision.window,
    routine: true,
    expires_at: expires.toISOString(),
    push: i === 0,
    payload: {
      badge: inbox.unread,
      ...(i === 0 && grouped ? { members: members.map((m) => m.id) } : {}),
      ...(n.ruleId === BEDTIME && knownZone ? { bedtime: { night: n.id.slice(BEDTIME.length + 1), timezone: tz } } : {}),
    },
  }));
  return plan(user, at, nextPlanAt(at, tz, settings, habits, at.getTime() + settings.minGapMinutes * MINUTE + MINUTE), `Sending ${grouped ? `${members.length} together` : "one"}.`, events, cancel);
}
