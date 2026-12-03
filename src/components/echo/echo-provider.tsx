"use client";

import { createContext, lazy, Suspense, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { useAccount } from "@/components/account/account-session";
import { useFeatureAccess } from "@/components/features/feature-access";
import { hasOpenOverlay } from "@/components/ui/modal";
import { useWalkthrough } from "@/components/walkthrough/walkthrough-context";
import { canAccessFeature } from "@/lib/features";
import { useHasHydrated } from "@/lib/store";
import { echoAvailable } from "./availability";

/* ════════════════════════════════════════════════════════════════
   PROJECT ECHO — the provider
   One per account (the app shell keys it by account), above every page.
   This part is all that every page loads: whether Echo is offered here,
   and the way the dock's left sector opens it. Echo's engine, the
   workspace and anything to do with speech load only when it's opened,
   and the speech runtime only when the person chooses voice; the
   microphone and the model download only on their own buttons.

   Echo and Focus are independent: nothing here reads, starts or
   changes a Focus session. The shell tells Echo whether one is going
   (`focusActive`), only so its workspace can mention it.
   ════════════════════════════════════════════════════════════════ */

const loadRuntime = () => import("./echo-runtime");
const Runtime = lazy(() => loadRuntime().then((m) => ({ default: m.EchoRuntime })));

interface EchoContextValue {
  available: boolean;
  /** The workspace is open: in-app campaigns wait. */
  busy: boolean;
  open: () => void;
  prepare: () => void;
}

const EchoContext = createContext<EchoContextValue>({ available: false, busy: false, open: () => {}, prepare: () => {} });

export const useEcho = () => useContext(EchoContext);

export function EchoProvider({ focusActive = false, children }: { focusActive?: boolean; children: React.ReactNode }) {
  const { accountId, mode } = useAccount();
  const access = useFeatureAccess();
  const hydrated = useHasHydrated();
  const { isOpen: walkthroughOpen } = useWalkthrough();
  const available = hydrated && Boolean(accountId) && echoAvailable(mode) && canAccessFeature(access, "echo");
  const pathname = usePathname();

  const [opened, setOpened] = useState<{ opener: HTMLElement | null } | null>(null);
  // Mounted from the first opening on, so a draft survives closing and opening again.
  const [wanted, setWanted] = useState(false);
  const openedRef = useRef(opened);
  openedRef.current = opened;

  const prepare = useCallback(() => void loadRuntime().catch(() => undefined), []);
  const open = useCallback(() => {
    if (!available || openedRef.current || walkthroughOpen || hasOpenOverlay()) return;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setWanted(true);
    setOpened({ opener });
  }, [available, walkthroughOpen]);
  const close = useCallback(() => setOpened(null), []);
  // Another page closes it (and with it any recording); so does Echo stopping being offered.
  useEffect(() => setOpened(null), [pathname]);
  useEffect(() => {
    if (!available) setOpened(null);
  }, [available]);

  const value = useMemo<EchoContextValue>(() => ({ available, busy: available && opened !== null, open, prepare }), [available, opened, open, prepare]);

  return (
    <EchoContext.Provider value={value}>
      {children}
      {available && wanted && (
        <Suspense fallback={opened ? <p className="sr-only" role="status">Opening Echo</p> : null}>
          <Runtime mode={mode} opened={opened} onClose={close} focusActive={focusActive} />
        </Suspense>
      )}
    </EchoContext.Provider>
  );
}

/** For what gives way to Echo's workspace (in-app campaigns): whether it's open. */
export function EchoBusy({ children }: { children: (busy: boolean) => React.ReactNode }) {
  return <>{children(useEcho().busy)}</>;
}
