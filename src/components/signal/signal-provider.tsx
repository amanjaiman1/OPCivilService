"use client";

/* ════════════════════════════════════════════════════════════════
   SIGNAL — in the app
   One per account session, inside the notifications provider: the
   account's events from the server (what reached the student, and the
   team's notifications), this device's own record, and the actions the
   banners, the centre and Settings share.

   The server's list is read when the app opens, again the moment
   something changes (a live update on the account's channel, or the
   team's on the shared one), and when the app comes back after five
   minutes away. No polling.

   Off (`signal_relay`, a runtime control), this does nothing but tell
   the service worker who is signed in, which every account needs so a
   push for someone else on a shared computer shows nothing of theirs.
   ════════════════════════════════════════════════════════════════ */

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useAccount } from "@/components/account/account-session";
import { useRuntimeFeatures } from "@/components/features/runtime-features";
import { useNotifications } from "@/components/notifications/use-notifications";
import { useAccountUpdates, usePlatformUpdates } from "@/lib/platform/live-updates";
import { announceAccount } from "@/lib/push";
import { useChronicle } from "@/lib/store";
import { fetchFeed, markEvents, reportSurfaced } from "@/lib/signal/client";
import { answeredKeys, historyOf, snoozesOf, type FeedItem } from "@/lib/signal/history";
import { EMPTY_LOCAL, readLocal, withHandled, withReported, withSnooze, withSurfaced, writeLocal, type InviteState, type LocalSignal, type SurfacedReport } from "@/lib/signal/local";
import type { Surfaced } from "@/lib/signal/policy";

/** A push that arrived while the app was on screen (public/sw.js): show it as a banner, or say no. */
export interface Handoff {
  key: string;
  kind: string;
  title: string;
  body: string;
  href: string;
}

export interface SignalValue {
  /** SIGNAL serves this account (a signed-in account, with `signal_relay` covering it). */
  enabled: boolean;
  userId: string | null;
  accountId: string;
  feed: FeedItem[];
  /** The server's list has been read at least once this visit. */
  loaded: boolean;
  local: LocalSignal;
  /** What reached the student, from the server and this device: the policy's history. */
  history: Surfaced[];
  /** Read, opened or dismissed on the server. */
  answered: Set<string>;
  /** "Later", from anywhere: key → epoch ms. */
  snoozes: Record<string, number>;
  refresh: () => void;
  recordShown: (records: Surfaced[], reports: SurfacedReport[]) => void;
  /** Read here: in the synced records (for notices) and on the server, so every device agrees. */
  markRead: (keys: string[], how?: "read" | "opened") => void;
  /** "Later": for an hour, or until `ms` from now. */
  snooze: (keys: string[], ms?: number) => void;
  setInvite: (invite: InviteState) => void;
  /** The invitation to Smart mode, on this device. */
  setUpgrade: (upgrade: InviteState) => void;
  /** This device disconnected here on purpose (true), or connected again (false). */
  setDisconnected: (disconnected: boolean) => void;
  centreOpen: boolean;
  setCentreOpen: (open: boolean) => void;
  /** The banner host decides about pushes the open app was handed. */
  onHandoff: (fn: ((h: Handoff) => boolean) | null) => void;
}

const SignalContext = createContext<SignalValue | null>(null);

/** SIGNAL's state. Null outside the provider. */
export const useSignal = () => useContext(SignalContext);
/** Whether SIGNAL is on here: the banners, the centre and Settings switch on this. */
export const useSignalEnabled = () => useContext(SignalContext)?.enabled === true;

const REFRESH_AFTER_MS = 5 * 60_000;
const LATER_MS = 60 * 60_000;

export function SignalProvider({ children }: { children: React.ReactNode }) {
  const { accountId, mode, user } = useAccount();
  const { features, known } = useRuntimeFeatures();
  const { inbox, ready } = useNotifications();
  const markNoticesRead = useChronicle((s) => s.markNoticesRead);
  const userId = mode === "cloud" ? (user?.id ?? null) : null;
  const enabled = Boolean(userId && known && features.signal === true);

  // Every signed-in account, on or off: a push meant for anyone else here shows nothing of theirs.
  useEffect(() => {
    if (userId) void announceAccount(userId);
  }, [userId]);

  const [feed, setFeed] = useState<FeedItem[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [local, setLocal] = useState<LocalSignal>(EMPTY_LOCAL);
  const [centreOpen, setCentreOpen] = useState(false);
  const last = useRef(0);
  const seq = useRef(0);
  const handoff = useRef<((h: Handoff) => boolean) | null>(null);

  // This device's record, for this account only.
  useEffect(() => {
    setLocal(enabled ? readLocal(accountId) : EMPTY_LOCAL);
    setFeed([]);
    setLoaded(false);
  }, [accountId, enabled]);
  const updateLocal = useCallback(
    (fn: (l: LocalSignal) => LocalSignal) => {
      setLocal((prev) => {
        const next = fn(prev);
        if (enabled) writeLocal(accountId, next);
        return next;
      });
    },
    [accountId, enabled],
  );

  const load = useCallback(async () => {
    if (!enabled) return;
    last.current = Date.now();
    const call = ++seq.current;
    const result = await fetchFeed(80);
    if (!result || call !== seq.current) return;
    setFeed(result.items);
    setLoaded(true);
  }, [enabled]);

  useEffect(() => {
    if (!enabled) return;
    void load();
    const again = () => {
      if (document.visibilityState === "visible" && Date.now() - last.current >= REFRESH_AFTER_MS) void load();
    };
    document.addEventListener("visibilitychange", again);
    window.addEventListener("focus", again);
    window.addEventListener("online", again);
    return () => {
      document.removeEventListener("visibilitychange", again);
      window.removeEventListener("focus", again);
      window.removeEventListener("online", again);
    };
  }, [enabled, load]);

  // The account's own events changed (a push opened on the phone, a banner on the laptop), or the team sent something.
  useAccountUpdates(userId, ["signal"], () => void load(), enabled);
  usePlatformUpdates(["signal"], () => void load(), enabled);

  /* What this device showed, told to the server; kept here until it has heard (and tried again once back online). */
  const reporting = useRef(false);
  const [online, setOnline] = useState(0);
  useEffect(() => {
    const back = () => setOnline((n) => n + 1);
    window.addEventListener("online", back);
    return () => window.removeEventListener("online", back);
  }, []);
  useEffect(() => {
    if (!enabled || reporting.current || local.unreported.length === 0) return;
    if (typeof navigator !== "undefined" && navigator.onLine === false) return;
    reporting.current = true;
    const batch = local.unreported.slice(0, 20);
    void reportSurfaced(batch)
      .then((ok) => {
        if (ok) updateLocal((l) => withReported(l, batch));
      })
      .finally(() => {
        reporting.current = false;
      });
  }, [enabled, local.unreported, updateLocal, online]);

  /**
   * Read on another device, or opened from a notification: the bell here
   * agrees as soon as the server's list says so, by marking the notice read
   * in the synced records too.
   */
  const answered = useMemo(() => answeredKeys(feed), [feed]);
  useEffect(() => {
    if (!enabled || !ready) return;
    const ids = inbox.items.filter((n) => !n.read && answered.has(n.id)).map((n) => n.id);
    if (ids.length) markNoticesRead(ids);
  }, [enabled, ready, inbox.items, answered, markNoticesRead]);

  /* Pushes handed to the open app by the service worker. */
  useEffect(() => {
    if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return;
    const onMessage = (event: MessageEvent) => {
      const d = event.data as Partial<Handoff> & { type?: unknown };
      if (!d || d.type !== "signal:push" || typeof d.key !== "string") return;
      const shown = Boolean(
        enabled &&
          handoff.current?.({
            key: d.key,
            kind: typeof d.kind === "string" ? d.kind : "reminder",
            title: typeof d.title === "string" ? d.title : "DoOrDie",
            body: typeof d.body === "string" ? d.body : "",
            href: typeof d.href === "string" ? d.href : "/dashboard",
          }),
      );
      event.ports[0]?.postMessage(shown ? "shown" : "skipped");
      if (shown) void load();
    };
    navigator.serviceWorker.addEventListener("message", onMessage);
    navigator.serviceWorker.startMessages?.();
    return () => navigator.serviceWorker.removeEventListener("message", onMessage);
  }, [enabled, load]);

  const history = useMemo(() => historyOf(feed, local.surfaced), [feed, local.surfaced]);
  const [snoozeClock, setSnoozeClock] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setSnoozeClock(Date.now()), 60_000);
    return () => window.clearInterval(id);
  }, []);
  const snoozes = useMemo(() => snoozesOf(feed, local.snoozes, snoozeClock), [feed, local.snoozes, snoozeClock]);

  const refresh = useCallback(() => void load(), [load]);
  const recordShown = useCallback(
    (records: Surfaced[], reports: SurfacedReport[]) => updateLocal((l) => withSurfaced(l, records, reports, Date.now())),
    [updateLocal],
  );
  const markRead = useCallback(
    (keys: string[], how: "read" | "opened" = "read") => {
      if (keys.length === 0) return;
      const live = new Set(inbox.items.map((n) => n.id));
      const notices = keys.filter((k) => live.has(k));
      if (notices.length) markNoticesRead(notices);
      updateLocal((l) => withHandled(l, keys));
      // Reported after what this device showed has reached the server, so the row exists to mark.
      void reportSurfaced(local.unreported.filter((r) => keys.includes(r.key))).then(() => markEvents(keys, how)).then(() => load());
    },
    [inbox.items, markNoticesRead, updateLocal, local.unreported, load],
  );
  const snooze = useCallback(
    (keys: string[], ms = LATER_MS) => {
      if (keys.length === 0) return;
      const until = Date.now() + ms;
      updateLocal((l) => withSnooze(l, keys, until));
      void reportSurfaced(local.unreported.filter((r) => keys.includes(r.key))).then(() => markEvents(keys, "snooze", new Date(until)));
    },
    [updateLocal, local.unreported],
  );
  const setInvite = useCallback((invite: InviteState) => updateLocal((l) => ({ ...l, invite })), [updateLocal]);
  const setUpgrade = useCallback((upgrade: InviteState) => updateLocal((l) => ({ ...l, upgrade })), [updateLocal]);
  const setDisconnected = useCallback(
    (disconnected: boolean) => updateLocal((l) => (Boolean(l.disconnectedAt) === disconnected ? l : { ...l, disconnectedAt: disconnected ? Date.now() : null })),
    [updateLocal],
  );
  const onHandoff = useCallback((fn: ((h: Handoff) => boolean) | null) => {
    handoff.current = fn;
  }, []);

  const value = useMemo<SignalValue>(
    () => ({
      enabled,
      userId,
      accountId,
      feed,
      loaded,
      local,
      history,
      answered,
      snoozes,
      refresh,
      recordShown,
      markRead,
      snooze,
      setInvite,
      setUpgrade,
      setDisconnected,
      centreOpen,
      setCentreOpen,
      onHandoff,
    }),
    [enabled, userId, accountId, feed, loaded, local, history, answered, snoozes, refresh, recordShown, markRead, snooze, setInvite, setUpgrade, setDisconnected, centreOpen, onHandoff],
  );
  return <SignalContext.Provider value={value}>{children}</SignalContext.Provider>;
}
