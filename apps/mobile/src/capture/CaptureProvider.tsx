/*
 * Opens Daily Capture from anywhere in the shell (src/components/capture/
 * capture-provider.tsx): the dock's Log entry, Home's "Log today's study",
 * a section button. One at a time, on the page it was opened from; a page
 * change closes it and its unsaved edits wait as a draft. It doesn't open
 * over another sheet unless that sheet asks (`nested`), as on the web.
 *
 * Available once the account's records are loaded and its access includes
 * the journal (lib/features.ts, shared with the web).
 */
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import type { CaptureTarget } from "@/lib/capture-routing";
import { canAccessFeature, resolveFeatureAccess } from "@/lib/features";
import { useHasHydrated } from "@/lib/store";
import { useOverlayOpen } from "~/components/Portal";
import { CaptureWorkspace, DEMO_SESSION, type CaptureSession } from "./CaptureWorkspace";

interface CaptureApi {
  /** Whether Capture can open here: without it, its buttons are hidden, as on the web. */
  available: boolean;
  opened: boolean;
  open: (target?: CaptureTarget, nested?: boolean) => void;
}

const CaptureContext = createContext<CaptureApi | null>(null);

export function useCapture(): CaptureApi {
  const context = useContext(CaptureContext);
  if (!context) throw new Error("useCapture must be used inside a <CaptureProvider>");
  return context;
}

export function CaptureProvider({
  pathname,
  navigate,
  session = DEMO_SESSION,
  children,
}: {
  pathname: string;
  navigate: (href: string) => void;
  session?: CaptureSession;
  children: ReactNode;
}) {
  const hydrated = useHasHydrated();
  const available = hydrated && canAccessFeature(resolveFeatureAccess({ accountId: session.accountId }), "journal");
  const overlayOpen = useOverlayOpen();
  const [active, setActive] = useState<{ target: CaptureTarget; pathname: string } | null>(null);
  // Following a link to another page closes it for good, as on the web; coming back doesn't reopen it.
  if (active && (!available || active.pathname !== pathname)) setActive(null);
  const shown = active && available && active.pathname === pathname ? active : null;

  const open = useCallback(
    (target: CaptureTarget = {}, nested = false) => {
      if (!available || shown) return;
      if (!nested && overlayOpen) return;
      setActive({ target, pathname });
    },
    [available, shown, overlayOpen, pathname],
  );
  const close = useCallback(() => setActive(null), []);

  const value = useMemo(() => ({ available, opened: shown !== null, open }), [available, shown, open]);
  return (
    <CaptureContext.Provider value={value}>
      {children}
      {shown ? <CaptureWorkspace target={shown.target} onClose={close} navigate={navigate} session={session} /> : null}
    </CaptureContext.Provider>
  );
}
