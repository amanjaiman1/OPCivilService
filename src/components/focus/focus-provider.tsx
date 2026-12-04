"use client";

import { createContext, lazy, Suspense, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useAccount } from "@/components/account/account-session";
import { useFeatureAccess } from "@/components/features/feature-access";
import { useRuntimeFeatures } from "@/components/features/runtime-features";
import { hasOpenOverlay } from "@/components/ui/modal";
import { useWalkthrough } from "@/components/walkthrough/walkthrough-context";
import { useWorkHold } from "@/lib/work-in-progress";
import { readKey } from "@/lib/account/scope";
import { canAccessFeature } from "@/lib/features";
import { focusAvailable } from "@/lib/focus/availability";
import { FOCUS_KEY, peekSession, statusOf, type FocusStatus } from "@/lib/focus/peek";
import { useHasHydrated } from "@/lib/store";

/* ════════════════════════════════════════════════════════════════
   PROJECT FOCUS — the provider
   One per account (the app shell keys it by account), above every page.
   This part is all that every page loads: it glances at this device's
   stored session for the account and offers Focus to the dock. The
   rest (the session's runtime, then the workspace) loads only when a
   session is going or Focus is opened, so a page that never uses it
   pays a kilobyte or so.

   Nothing here or in the runtime starts Project Echo or touches its
   models: Focus works with Echo off, without a microphone and offline.

   For a signed-in account the build offering Focus isn't enough: its
   runtime control (Admin Center → Platform settings → Focus Mode) must
   be on too (lib/runtime-features.ts). Off, the dock stops offering a
   new session; a session already going on this device carries on to
   its end and is kept, since the time studied is the student's.
   ════════════════════════════════════════════════════════════════ */

const loadRuntime = () => import("./focus-runtime");
const Runtime = lazy(() => loadRuntime().then((m) => ({ default: m.FocusRuntime })));

export type { FocusStatus };

const STATUS_WORDS: Record<FocusStatus, string> = {
  running: "a session is running",
  paused: "a session is paused",
  break: "on a break",
  waiting: "a session is waiting for you",
  interrupted: "a session needs you",
};

/** The Focus sector's accessible name. */
export const focusButtonLabel = (status: FocusStatus | null) => (status ? `Focus Mode: ${STATUS_WORDS[status]}` : "Focus Mode");

interface FocusContextValue {
  available: boolean;
  status: FocusStatus | null;
  /** A session is going or the workspace is open: in-app campaigns wait (docs/focus/ARCHITECTURE.md). */
  busy: boolean;
  open: () => void;
  prepare: () => void;
}

const FocusContext = createContext<FocusContextValue>({ available: false, status: null, busy: false, open: () => {}, prepare: () => {} });

export const useFocus = () => useContext(FocusContext);

export function FocusProvider({ children }: { children: React.ReactNode }) {
  const { accountId, mode } = useAccount();
  const access = useFeatureAccess();
  const hydrated = useHasHydrated();
  const { isOpen: walkthroughOpen } = useWalkthrough();
  const runtimeFeatures = useRuntimeFeatures();
  // What the build offers this account. A session already on this device runs under this alone.
  const available = hydrated && Boolean(accountId) && focusAvailable(mode) && canAccessFeature(access, "focus");
  // A new session also needs a signed-in account's runtime control; the demo and a local-only account follow the build.
  const allowed = mode !== "cloud" || (runtimeFeatures.known && runtimeFeatures.features.focus);
  const key = `${FOCUS_KEY}:${accountId}`;

  // What this device holds for the account, before anything else loads. The demo keeps nothing.
  const [glance, setGlance] = useState<ReturnType<typeof peekSession>>(null);
  useEffect(() => {
    if (!available || mode === "demo") return setGlance(null);
    setGlance(peekSession(readKey(key), accountId));
    const onStorage = (e: StorageEvent) => {
      if (e.key === key) setGlance(peekSession(e.newValue, accountId));
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [available, key, accountId, mode]);

  const [opened, setOpened] = useState<{ opener: HTMLElement | null } | null>(null);
  const [status, setStatus] = useState<FocusStatus | null>(null);
  const [wanted, setWanted] = useState(false);
  const openedRef = useRef(opened);
  openedRef.current = opened;
  // The runtime loads for a session going (or ended unseen) on this device, or once Focus is opened.
  const runtime = available && (wanted || glance !== null);

  const shown = runtime ? status : statusOf(glance?.state);
  // Offered: a new session may start, or the one going on this device reopens.
  const offered = available && (allowed || shown !== null);

  const prepare = useCallback(() => void loadRuntime().then((m) => m.prepareWorkspace()).catch(() => undefined), []);
  const open = useCallback(() => {
    if (!offered || openedRef.current || walkthroughOpen || hasOpenOverlay()) return;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setWanted(true);
    setOpened({ opener });
  }, [offered, walkthroughOpen]);
  const close = useCallback(() => setOpened(null), []);
  useEffect(() => {
    if (!offered) setOpened(null);
  }, [offered]);

  const value = useMemo<FocusContextValue>(() => ({ available: offered, status: shown, busy: available && (opened !== null || shown !== null), open, prepare }), [offered, available, shown, opened, open, prepare]);
  // An app update doesn't interrupt a session (it's kept on this device and carries on after a
  // reload); the demo keeps nothing, so there it waits for the session to end.
  useWorkHold(
    "focus",
    value.busy ? { kind: mode === "demo" ? "busy" : "active", label: shown !== null ? "Your Focus session" : "Focus Mode is open" } : null,
  );

  return (
    <FocusContext.Provider value={value}>
      {children}
      {runtime && (
        <Suspense fallback={opened ? <p className="sr-only" role="status">Opening Focus Mode</p> : null}>
          <Runtime accountId={accountId} mode={mode} opened={opened} onOpen={open} onClose={close} onStatus={setStatus} onPrepare={prepare} />
        </Suspense>
      )}
    </FocusContext.Provider>
  );
}

/** For what gives way to a study session (in-app campaigns): whether Focus is busy. */
export function FocusBusy({ children }: { children: (busy: boolean) => React.ReactNode }) {
  return <>{children(useFocus().busy)}</>;
}
