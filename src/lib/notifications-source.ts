/*
 * The notification inbox, worked out from the account's records once and
 * shared by everything that shows it: the bell, its panel and the notifier
 * on the web, and the bell and its panel in the native app. Moved out of
 * the web's components/notifications/use-notifications.ts so both apps run
 * the same evaluation, the same minute clock and the same daily tidy of
 * read state, which syncs between devices.
 *
 * The platform supplies the clock and the moments the app comes back into
 * view: a tab's focus and visibility on the web, the foreground on a phone.
 */
import { startTransition, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import type { AccountMode } from "./account/session";
import {
  buildInbox,
  evaluate,
  rulesData,
  staleStateIds,
  withDefaults,
  type DeliveryLog,
  type Inbox,
  type NotifySettings,
  type Priority,
} from "./notifications";
import { useChronicle, useHasHydrated } from "./store";
import type { SyncState } from "./sync/engine";
import type { ChronicleData } from "./types";
import { toISODate } from "./utils";

export const EMPTY_INBOX: Inbox = {
  items: [],
  groups: [],
  unread: 0,
  deliverable: [],
};

/**
 * How often the clock is re-read. Several rules are hour-gated ("you haven't
 * logged today", habits after your reminder hour), so the inbox has to notice
 * time passing without a reload — but a minute is far finer than any rule needs,
 * and re-evaluating is cheap and pure.
 */
export const TICK_MS = 60_000;

export interface NotificationsValue {
  inbox: Inbox;
  settings: NotifySettings;
  notifyLog: DeliveryLog;
  /** The current minute. Changes once a minute, and on returning to the app. */
  now: Date;
  today: string;
  /** The account's data has been read from this device. */
  hydrated: boolean;
  /**
   * The inbox describes the records as they are now. Briefly false while the
   * page first paints and right after an edit, when evaluation runs deferred.
   */
  evaluated: boolean;
  /**
   * Hydrated, and the first cloud sync of this visit has finished or cannot
   * happen. Interrupting someone, and tidying their read-state, both wait for
   * this: until then the data on screen may be days behind another device.
   */
  ready: boolean;
}

/** The clock and the app's comings and goings, from the platform. Keep the object stable. */
export interface NotificationsPlatform {
  /** The current time in ms: the device's clock, or a fixed one (reference screenshots, previews). */
  now(): number;
  /** Calls back when the app comes back into view. Returns the unsubscribe. */
  onWake(callback: () => void): () => void;
}

/**
 * Binds the pure rules engine to the store. Runs once, in the platform's
 * provider, and every reader shares the result.
 *
 * Every slice is selected individually rather than through one object-returning
 * selector: zustand compares selector output by reference, so an object literal
 * would allocate a new one on every store change and re-render constantly.
 * Individual array references are stable until that array actually changes.
 */
export function useNotificationsSource({
  mode,
  sync,
  platform,
}: {
  mode: AccountMode;
  /** The session's sync status (`SyncState`'s fields; a platform may narrow `status`). */
  sync: { status: SyncState["status"] | (string & {}); lastSyncedAt: SyncState["lastSyncedAt"] };
  platform: NotificationsPlatform;
}): NotificationsValue {
  const hydrated = useHasHydrated();

  const profile = useChronicle((s) => s.profile);
  const subjects = useChronicle((s) => s.subjects);
  const journal = useChronicle((s) => s.journal);
  const mocks = useChronicle((s) => s.mocks);
  const revisions = useChronicle((s) => s.revisions);
  const currentAffairs = useChronicle((s) => s.currentAffairs);
  const mistakes = useChronicle((s) => s.mistakes);
  const habits = useChronicle((s) => s.habits);
  const sleep = useChronicle((s) => s.sleep);
  const lifeLog = useChronicle((s) => s.lifeLog);
  const goals = useChronicle((s) => s.goals);
  const books = useChronicle((s) => s.books);
  const reflections = useChronicle((s) => s.reflections);
  const reviews = useChronicle((s) => s.reviews);

  const notify = useChronicle((s) => s.notify);
  const notifyState = useChronicle((s) => s.notifyState);
  const notifyLog = useChronicle((s) => s.notifyLog);
  const pruneNotifyState = useChronicle((s) => s.pruneNotifyState);

  const settings: NotifySettings = useMemo(() => withDefaults(notify), [notify]);

  /**
   * Settled once a sync has completed this visit, or once it is clear none can
   * (offline, an error, a local-only or demo account). Read-state and settings acknowledged
   * on another device arrive with that first sync.
   */
  const synced =
    mode !== "cloud" ||
    sync.lastSyncedAt !== null ||
    sync.status === "offline" ||
    sync.status === "error";
  const ready = hydrated && synced;

  /* ── the clock ───────────────────────────────────────────────
     Kept in state so a tick re-renders. Coming back to the app also forces a
     re-read: an interval in a throttled tab or a sleeping phone can be minutes
     late, and the first thing you do on returning is look at the bell. */
  const [nowMs, setNowMs] = useState(() => platform.now());
  useEffect(() => {
    // A transition: re-reading every rule once a minute must never hold up a tap.
    const bump = () => startTransition(() => setNowMs(platform.now()));
    const id = setInterval(bump, TICK_MS);
    const stop = platform.onWake(bump);
    return () => {
      clearInterval(id);
      stop();
    };
  }, [platform]);

  /**
   * Rounded down to the minute so that a bump inside the same minute doesn't
   * produce a fractionally different `now` and invalidate everything below.
   */
  const minute = Math.floor(nowMs / 60_000) * 60_000;
  const now = useMemo(() => new Date(minute), [minute]);
  const today = useMemo(() => toISODate(now), [now]);

  /**
   * The slices no rule reads are passed as empty rather than subscribed to, so
   * pinning a milestone or drawing a graph edge doesn't re-evaluate every rule.
   * A new rule that needs one of these must add the matching selector above —
   * otherwise it would quietly see nothing. The engine takes a full
   * `ChronicleData` so it stays reusable server-side, where all of it is present.
   */
  const data: ChronicleData | null = useMemo(() => {
    if (!hydrated) return null;
    return rulesData({ profile, subjects, journal, mocks, revisions, currentAffairs, mistakes, habits, sleep, lifeLog, goals, books, reflections, reviews });
  }, [
    hydrated,
    profile,
    subjects,
    journal,
    mocks,
    revisions,
    currentAffairs,
    mistakes,
    habits,
    sleep,
    lifeLog,
    goals,
    books,
    reflections,
    reviews,
  ]);

  /**
   * Never evaluated before hydration: the store starts from fresh defaults, so
   * evaluating early would flash a bell full of notices about data that is about
   * to be replaced by what's actually on disk.
   *
   * Never in the way of the student, either. Every rule reads the records, so
   * on a long history an evaluation is a noticeable piece of work. It waits
   * for the page's first paint (`settled`), and after an edit it runs on the
   * deferred value: the tap that changed the records paints first, and the
   * bell catches up a moment later in a render React can interrupt.
   */
  const [settled, setSettled] = useState(false);
  useEffect(() => {
    if (hydrated && !settled) startTransition(() => setSettled(true));
  }, [hydrated, settled]);
  const deferredData = useDeferredValue(settled ? data : null);
  const notices = useMemo(
    () => (deferredData ? evaluate(deferredData, { now, settings }) : []),
    [deferredData, now, settings],
  );

  const inbox = useMemo(
    () => (deferredData ? buildInbox(notices, notifyState, today) : EMPTY_INBOX),
    [deferredData, notices, notifyState, today],
  );

  /* ── pruning ─────────────────────────────────────────────────
     Read/dismiss state for a notice that has stopped being true is dead weight
     in a snapshot that syncs to the cloud. It is swept once per day rather than
     on every recomputation, because several rules only hold during part of the
     day — sweeping continuously would discard "I've seen this" for a notice
     that is merely between its hours, and it would come back unread.

     It waits for the first sync, too. Swept against data that is days behind
     another device, it would throw away "read" for notices that are still true
     there, and they would come back unread everywhere. */
  const sweptOn = useRef<string | null>(null);
  // Only once the notices describe the records as they are: while the
  // deferred evaluation is behind (or hasn't run), every read state would look
  // stale and be thrown away.
  const current = deferredData !== null && deferredData === data;
  useEffect(() => {
    if (!ready || !data || !current || sweptOn.current === today) return;
    sweptOn.current = today;
    pruneNotifyState(staleStateIds(notices, notifyState));
    // `notices`/`notifyState` are read at sweep time, not tracked: re-running on
    // every change is exactly what this guard exists to prevent.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, data, current, today, pruneNotifyState]);

  return useMemo(
    () => ({ inbox, settings, notifyLog, now, today, hydrated, evaluated: current, ready }),
    [inbox, settings, notifyLog, now, today, hydrated, current, ready],
  );
}

/** How long "later" is, per priority. Urgent things come back sooner. */
export const SNOOZE_DAYS: Record<Priority, number> = {
  critical: 1,
  high: 1,
  normal: 3,
  low: 7,
};

/** A day `days` after `iso` (yyyy-mm-dd), in local time: when a snoozed notice comes back. */
export function shiftIso(iso: string, days: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + days);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(
    dt.getDate(),
  ).padStart(2, "0")}`;
}
