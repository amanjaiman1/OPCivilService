"use client";

import { AnimatePresence, motion } from "framer-motion";
import { X } from "lucide-react";
import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useChronicle, useHasHydrated } from "@/lib/store";
import { useAccount, useSyncStatus } from "@/components/account/account-session";
import { beginRouteTransition } from "@/components/layout/route-transition";
import { hasOpenOverlay } from "@/components/ui/modal";
import { cn } from "@/lib/utils";
import { HtfMark } from "./htf-glyph";
import {
  walkthroughForForm,
  walkthroughForPath,
  walkthroughMeta,
  type WalkthroughMeta,
} from "@/lib/walkthroughs/registry";
import {
  autoLaunchDecision,
  isQuiet,
  nextRecord,
  quietUntil,
  walkthroughStatus,
  withRecord,
} from "@/lib/walkthroughs/progress";
import type { WalkthroughId } from "@/lib/walkthroughs/types";
import { WalkthroughContext, type WalkthroughContextValue } from "./walkthrough-context";

/* ════════════════════════════════════════════════════════════════
   INTERACTIVE WALKTHROUGHS — the always-loaded part
   Decides when a walkthrough opens by itself (the first time an entry
   page or form appears, for a new account), keeps each one's progress
   per account, and loads the player only when one opens. Every page of
   the app pays for this and the button, and nothing more.

   First use is handled with care: a new account meets a walkthrough
   full-screen with Learn later always one tap away; an existing account
   or an updated version is offered a small card, never trapped. Closing
   without finishing records it incomplete and quiets the automatic
   prompt for a while, so nobody is nagged.
   ════════════════════════════════════════════════════════════════ */

const loadPlayer = () => import("./player");
const Player = lazy(loadPlayer);

/** How long after the page is ready a first-use walkthrough waits to rise. */
const LAUNCH_DELAY_MS = 850;
const QUIET_KEY = "doordie:walkthrough:quiet";
/** A test seam: automation sets this to keep walkthroughs from opening unasked. */
const AUTO_OFF_KEY = "doordie:walkthrough:auto";

interface OpenState {
  id: WalkthroughId;
  origin: { x: number; y: number };
}

function readQuiet(): string | null {
  try {
    return window.localStorage.getItem(QUIET_KEY);
  } catch {
    return null;
  }
}
function writeQuiet(until: string) {
  try {
    window.localStorage.setItem(QUIET_KEY, until);
  } catch {
    // Storage blocked; quiet lasts only this visit via the ref below.
  }
}
function autoOff(): boolean {
  try {
    return window.localStorage.getItem(AUTO_OFF_KEY) === "off";
  } catch {
    return false;
  }
}

export function WalkthroughProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const hydrated = useHasHydrated();
  const { mode } = useAccount();
  const { sync } = useSyncStatus();
  const onboardedAt = useChronicle((s) => s.profile.onboardedAt);
  const walkthroughs = useChronicle((s) => s.profile.walkthroughs);
  const updateProfile = useChronicle((s) => s.updateProfile);

  const [open, setOpen] = useState<OpenState | null>(null);
  const [offer, setOffer] = useState<WalkthroughId | null>(null);
  const [formTick, setFormTick] = useState(0);
  const seen = useRef<Set<WalkthroughId>>(new Set());
  const quietVisit = useRef(false);
  const forms = useRef<Map<string, boolean>>(new Map());

  const demo = mode === "demo";
  // Finishing on another device arrives with the first sync; wait for it, as the old tour did.
  const synced = mode !== "cloud" || sync.lastSyncedAt !== null || sync.status === "offline" || sync.status === "error";

  const contextualMeta = useMemo(() => walkthroughForPath(pathname), [pathname]);

  const recordEvent = useCallback(
    (id: WalkthroughId, event: "start" | "postpone" | "complete", chapter?: number) => {
      const meta = walkthroughMeta(id);
      const current = useChronicle.getState().profile.walkthroughs;
      const prev = current?.[id];
      const rec = nextRecord(prev, event, meta.version, new Date().toISOString(), chapter);
      if (rec && rec !== prev) updateProfile({ walkthroughs: withRecord(current, id, rec) });
    },
    [updateProfile],
  );

  const doOpen = useCallback(
    (id: WalkthroughId, origin?: { x: number; y: number }) => {
      void loadPlayer();
      seen.current.add(id);
      setOffer(null);
      recordEvent(id, "start");
      setOpen({ id, origin: origin ?? findOrigin() });
    },
    [recordEvent],
  );

  const prepare = useCallback(() => {
    void loadPlayer();
  }, []);

  const quietNow = useCallback(() => {
    quietVisit.current = true;
    writeQuiet(quietUntil(new Date()));
  }, []);

  /** A form tells us it's on screen; offer or launch its walkthrough on first use. */
  const registerForm = useCallback((form: string, ready: boolean) => {
    forms.current.set(form, ready);
    setFormTick((t) => t + 1); // re-run the eligibility effect
    return () => {
      forms.current.delete(form);
      setFormTick((t) => t + 1);
    };
  }, []);

  // Decide whether to launch or offer, for the current page or any open form.
  useEffect(() => {
    if (!hydrated || !synced || demo || open) return;
    if (autoOff()) return;
    const quiet = quietVisit.current || isQuiet(readQuiet(), new Date());

    const candidates: { meta: WalkthroughMeta; fromForm: boolean }[] = [];
    for (const [form, ready] of forms.current) {
      if (!ready) continue;
      const meta = walkthroughForForm(form);
      if (meta) candidates.push({ meta, fromForm: true });
    }
    if (contextualMeta?.auto) candidates.push({ meta: contextualMeta.meta, fromForm: false });
    if (!candidates.length) return;

    // One at a time, never stacked: the first eligible wins (forms before pages).
    for (const { meta, fromForm } of candidates) {
      if (seen.current.has(meta.id)) continue;
      const decision = autoLaunchDecision({
        record: walkthroughs?.[meta.id],
        version: meta.version,
        onboardedAt,
        demo,
        quiet,
        seenThisVisit: seen.current.has(meta.id),
      });
      if (decision === "none") continue;
      seen.current.add(meta.id);
      if (decision === "launch") {
        const t = window.setTimeout(() => {
          // A page launch waits for a clear screen; a form launch is expected
          // to open over its own popup (the form is the trigger).
          if ((fromForm || !hasOpenOverlay()) && !open) {
            doOpen(meta.id, { x: window.innerWidth / 2, y: window.innerHeight * 0.42 });
          }
        }, LAUNCH_DELAY_MS);
        return () => window.clearTimeout(t);
      }
      setOffer(meta.id);
      return;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated, synced, demo, open, pathname, contextualMeta, walkthroughs, onboardedAt, formTick]);

  // Leaving the page clears a pending offer.
  useEffect(() => setOffer(null), [pathname]);

  const finishCta = useCallback(
    (meta: WalkthroughMeta) => {
      const cta = meta.cta;
      let href: string | null = null;
      if (cta.kind === "href") href = cta.href;
      else if (cta.kind === "capture") href = forms.current.has("daily-capture") ? null : "/journal?new=1";
      else if (cta.kind === "focus") href = meta.routes[0]?.path ?? null;
      if (href && href !== pathname) {
        beginRouteTransition(href);
        router.push(href);
      }
    },
    [pathname, router],
  );

  const onClose = useCallback(
    (id: WalkthroughId, outcome: { completed: boolean; chapter: number }) => {
      setOpen(null);
      if (outcome.completed) recordEvent(id, "complete");
      else {
        recordEvent(id, "postpone", outcome.chapter);
        quietNow();
      }
    },
    [recordEvent, quietNow],
  );

  const value = useMemo<WalkthroughContextValue>(() => {
    const contextual = contextualMeta
      ? { id: contextualMeta.meta.id, unwatched: walkthroughStatus(walkthroughs?.[contextualMeta.meta.id], contextualMeta.meta.version) !== "completed" }
      : null;
    return { open: (id) => doOpen(id), prepare, registerForm, contextual, isOpen: open !== null || offer !== null };
  }, [contextualMeta, walkthroughs, open, offer, doOpen, prepare, registerForm]);

  const openMeta = open ? walkthroughMeta(open.id) : null;

  return (
    <WalkthroughContext.Provider value={value}>
      {children}
      {offer && !open && (
        <OfferCard
          meta={walkthroughMeta(offer)}
          onTake={() => doOpen(offer, { x: window.innerWidth - 60, y: window.innerHeight - 60 })}
          onDismiss={() => {
            setOffer(null);
            quietNow();
          }}
        />
      )}
      <AnimatePresence>
        {open && openMeta && (
          <Suspense key="walk" fallback={null}>
            <Player
              id={open.id}
              origin={open.origin}
              onClose={(outcome) => onClose(open.id, outcome)}
              onFinish={() => finishCta(openMeta)}
            />
          </Suspense>
        )}
      </AnimatePresence>
    </WalkthroughContext.Provider>
  );
}

/** Where a walkthrough opens from: the How to fill button, else the middle. */
function findOrigin(): { x: number; y: number } {
  const button = Array.from(document.querySelectorAll<HTMLElement>("[data-walkthrough-button]")).find((b) => b.getClientRects().length > 0);
  if (button) {
    const r = button.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }
  return { x: window.innerWidth / 2, y: window.innerHeight * 0.4 };
}

/** The non-blocking invitation for an existing account or an updated walkthrough. */
function OfferCard({ meta, onTake, onDismiss }: { meta: WalkthroughMeta; onTake: () => void; onDismiss: () => void }) {
  const Icon = meta.icon;
  return (
    <motion.div
      role="dialog"
      aria-label={`${meta.title} walkthrough`}
      initial={{ opacity: 0, y: 24, scale: 0.97 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 16, scale: 0.98 }}
      transition={{ type: "spring", stiffness: 320, damping: 28 }}
      className="fixed inset-x-3 bottom-[calc(var(--bottom-nav-h,0px)+1rem)] z-[70] mx-auto w-auto max-w-sm sm:inset-x-auto sm:right-5 sm:bottom-5"
    >
      <div className="relative overflow-hidden rounded-3xl border border-line bg-card p-4 shadow-lift">
        <span aria-hidden className="pointer-events-none absolute -right-8 -top-8 h-24 w-24 rounded-full bg-accent/15 blur-2xl" />
        <div className="relative flex items-start gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-accent/15 text-accent">
            <Icon className="h-5 w-5" aria-hidden />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[0.9rem] font-semibold text-paper">See how {meta.title} works</p>
            <p className="mt-0.5 text-[0.78rem] leading-relaxed text-paper/65">{meta.purpose}</p>
            <div className="mt-3 flex items-center gap-2">
              <button
                type="button"
                onClick={onTake}
                className="inline-flex items-center gap-1.5 rounded-full bg-accent px-3.5 py-2 text-[0.78rem] font-semibold text-accent-fg shadow-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/45"
              >
                <HtfMark className="h-3.5 w-3.5" /> Show me ({meta.minutes} min)
              </button>
              <button
                type="button"
                onClick={onDismiss}
                className="rounded-full px-3 py-2 text-[0.78rem] font-semibold text-paper/60 transition-colors hover:text-paper focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/45"
              >
                Not now
              </button>
            </div>
          </div>
          <button type="button" onClick={onDismiss} aria-label="Dismiss" className={cn("-mr-1 -mt-1 grid h-7 w-7 shrink-0 place-items-center rounded-full text-paper/50 hover:text-paper")}>
            <X className="h-3.5 w-3.5" aria-hidden />
          </button>
        </div>
      </div>
    </motion.div>
  );
}
