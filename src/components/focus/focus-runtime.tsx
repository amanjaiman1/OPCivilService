"use client";

import { createContext, lazy, Suspense, useCallback, useContext, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import type { AccountMode } from "@/lib/account/session";
import { readKey, removeKey, writeKey } from "@/lib/account/scope";
import { showDeviceNotification } from "@/components/notifications/notifier";
import { saveFocusRecord } from "@/lib/focus/actions";
import { playFocusChime } from "@/lib/focus/alerts";
import { FocusController, type FocusEvent, type FocusStorage } from "@/lib/focus/controller";
import { FOCUS_CREDITS_KEY, FOCUS_KEY, statusOf, type FocusStatus } from "@/lib/focus/peek";
import { readFocusData, recordOf } from "@/lib/focus/records";
import type { FocusSession } from "@/lib/focus/types";
import { ACTIVE_STATES } from "@/lib/focus/types";
import { useChronicle } from "@/lib/store";
import { FocusMinimized } from "./focus-minimized";

/* ════════════════════════════════════════════════════════════════
   PROJECT FOCUS — the session's runtime
   Loaded once a session is going on this device or Focus is opened. It
   holds the account's FocusController, ticks it about once a second
   while a session is active, stores a heartbeat when the page hides or
   goes, takes up changes other tabs make, plays the chime and turns a
   finished session into a record in the account. The workspace loads
   only when it's opened.
   ════════════════════════════════════════════════════════════════ */

const loadWorkspace = () => import("./focus-workspace");
const Workspace = lazy(() => loadWorkspace().then((m) => ({ default: m.FocusWorkspace })));
export const prepareWorkspace = () => loadWorkspace();

interface FocusInternals {
  controller: FocusController;
  accountId: string;
  mode: AccountMode;
  /** The finished session the workspace should show, until the person moves on. */
  summaryId: string | null;
  setSummaryId: (id: string | null) => void;
  close: () => void;
  readLocalCredits: () => { id: string; at: string }[];
  rememberCredit: (id: string, at: string) => void;
}

const InternalContext = createContext<FocusInternals | null>(null);

export function useFocusInternals(): FocusInternals {
  const ctx = useContext(InternalContext);
  if (!ctx) throw new Error("The Focus workspace needs the Focus runtime");
  return ctx;
}

/** The session as it stands, re-read only when it changes (not every tick). */
export function useFocusSession(controller: FocusController): FocusSession | null {
  return useSyncExternalStore(
    (cb) => controller.subscribe(cb),
    () => controller.current,
    () => null,
  );
}

const isActive = (s: FocusSession | null) => Boolean(s && ACTIVE_STATES.includes(s.state));

function memoryStorage(): FocusStorage {
  let value: string | null = null;
  return { read: () => value, write: (v) => ((value = v), true), remove: () => void (value = null) };
}

function deviceStorage(accountId: string): FocusStorage {
  const key = `${FOCUS_KEY}:${accountId}`;
  return { read: () => readKey(key), write: (v) => writeKey(key, v), remove: () => removeKey(key) };
}

const CHIME: Partial<Record<FocusEvent["kind"], "focus_done" | "break_done" | "limit">> = { focus_done: "focus_done", break_done: "break_done", limit_reached: "limit" };
const NOTICE: Partial<Record<FocusEvent["kind"], { title: string; body: string }>> = {
  focus_done: { title: "Focus interval done", body: "Take your break, or carry on when you're ready." },
  break_done: { title: "Break over", body: "Start the next focus interval when you're ready." },
  limit_reached: { title: "Focus session ended", body: "It reached its limit. Review it and add it to your journal." },
};

export function FocusRuntime({
  accountId,
  mode,
  opened,
  onOpen,
  onClose,
  onStatus,
  onPrepare,
}: {
  accountId: string;
  mode: AccountMode;
  opened: { opener: HTMLElement | null } | null;
  onOpen: () => void;
  onClose: () => void;
  onStatus: (status: FocusStatus | null) => void;
  onPrepare: () => void;
}) {
  // The demo writes nothing anywhere: its session lives in memory only.
  const controller = useMemo(() => new FocusController(accountId, mode === "demo" ? memoryStorage() : deviceStorage(accountId), { now: () => Date.now() }), [accountId, mode]);
  useEffect(() => () => controller.dispose(), [controller]);
  const session = useFocusSession(controller);
  const status = statusOf(session?.state);
  useEffect(() => onStatus(status), [status, onStatus]);
  useEffect(() => () => onStatus(null), [onStatus]);
  const [summaryId, setSummaryId] = useState<string | null>(null);

  /* ── a finished session becomes a record ─────────────────── */
  const settle = useCallback(
    (s: FocusSession | null) => {
      if (!s || isActive(s)) return;
      const exists = readFocusData(useChronicle.getState().profile.focus).sessions.some((r) => r.id === s.id);
      // Never over a record that's already there (it may have been credited since).
      if (!exists) saveFocusRecord(recordOf(s));
      controller.clear(s.id);
      if (s.state === "completed") setSummaryId(s.id);
    },
    [controller],
  );
  // A session that ended while no page was watching (or just before a reload).
  useEffect(() => settle(controller.current), [controller, settle]);

  /* ── alerts and announcements ────────────────────────────── */
  const [announcement, setAnnouncement] = useState("");
  useEffect(
    () =>
      controller.onEvent((e) => {
        const prefs = readFocusData(useChronicle.getState().profile.focus).prefs;
        const chime = CHIME[e.kind];
        if (chime && prefs.sound) playFocusChime(chime, prefs.volume);
        const notice = NOTICE[e.kind];
        if (notice) {
          setAnnouncement(notice.title);
          if (prefs.notify && document.visibilityState === "hidden" && mode !== "demo") {
            void showDeviceNotification({ ...notice, href: window.location.pathname, tag: "doordie-focus" });
          }
        }
        if (e.kind === "interrupted") setAnnouncement("Focus session paused: it needs you");
        if (e.kind === "ended") settle(e.session);
      }),
    [controller, mode, settle],
  );

  /* ── the clock: a tick while active, a heartbeat as the page hides or goes ─ */
  const active = status !== null;
  useEffect(() => {
    if (!active) return;
    const id = window.setInterval(() => controller.tick(), 1000);
    return () => window.clearInterval(id);
  }, [active, controller]);
  useEffect(() => {
    const onVisibility = () => (document.visibilityState === "hidden" ? controller.checkpoint() : controller.tick());
    const onHide = () => controller.checkpoint();
    const onStorage = (e: StorageEvent) => {
      if (e.key === `${FOCUS_KEY}:${accountId}`) controller.external(e.newValue);
    };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", onHide);
    window.addEventListener("storage", onStorage);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", onHide);
      window.removeEventListener("storage", onStorage);
    };
  }, [controller, accountId]);

  /* ── this device's credit receipts ───────────────────────── */
  const creditsKey = `${FOCUS_CREDITS_KEY}:${accountId}`;
  const readLocalCredits = useCallback((): { id: string; at: string }[] => {
    if (mode === "demo") return [];
    try {
      const v = JSON.parse(readKey(creditsKey) ?? "[]");
      return Array.isArray(v) ? v.filter((x) => typeof x?.id === "string" && typeof x?.at === "string") : [];
    } catch {
      return [];
    }
  }, [creditsKey, mode]);
  const rememberCredit = useCallback(
    (id: string, at: string) => {
      if (mode === "demo") return;
      const list = [{ id, at }, ...readLocalCredits().filter((x) => x.id !== id)].slice(0, 500);
      writeKey(creditsKey, JSON.stringify(list));
    },
    [creditsKey, mode, readLocalCredits],
  );

  const internals = useMemo<FocusInternals>(
    () => ({ controller, accountId, mode, summaryId, setSummaryId, close: onClose, readLocalCredits, rememberCredit }),
    [controller, accountId, mode, summaryId, onClose, readLocalCredits, rememberCredit],
  );

  return (
    <InternalContext.Provider value={internals}>
      <p className="sr-only" role="status" aria-live="polite">
        {announcement}
      </p>
      {!opened && session && status && <FocusMinimized session={session} onOpen={onOpen} onPrepare={onPrepare} />}
      {opened && (
        <Suspense fallback={<p className="sr-only" role="status">Opening Focus Mode</p>}>
          <Workspace returnFocus={opened.opener} />
        </Suspense>
      )}
    </InternalContext.Provider>
  );
}
