"use client";

import { AnimatePresence, motion } from "framer-motion";
import { X } from "lucide-react";
import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useChronicle, useHasHydrated } from "@/lib/store";
import { useAccount, useSyncStatus } from "@/components/account/account-session";
import { beginRouteTransition } from "@/components/layout/route-transition";
import { hasOpenOverlay, subscribeOverlays } from "@/components/ui/modal";
import { heldWork } from "@/lib/work-in-progress";
import { cn } from "@/lib/utils";
import { LumenMark } from "./lumen-glyph";
import { walkthroughForForm, walkthroughForPath, walkthroughMeta, type WalkthroughMeta } from "@/lib/walkthroughs/registry";
import { autoLaunchDecision, isQuiet, nextRecord, quietUntil, resumeChapter, walkthroughStatus, withRecord } from "@/lib/walkthroughs/progress";
import type { LearningMode, WalkthroughId } from "@/lib/walkthroughs/types";
import {
  WalkthroughContext,
  type LearningAvailability,
  type OpenView,
  type Opener,
  type WalkthroughContextValue,
} from "./walkthrough-context";

/* ════════════════════════════════════════════════════════════════
   PROJECT LUMEN — the always-loaded part
   Decides when a lesson is offered by itself (the first time a feature
   appears, for a new account), keeps each lesson's progress per account,
   and loads the lesson player only when one opens. Every page of the app
   pays for this and the button, and nothing more.

   Nothing ever starts by itself. A new account meeting a feature sees a
   compact, welcoming introduction beside the page, dismissed in one tap;
   an existing account, or an updated lesson, sees a small card. A form
   offers its lesson inside itself. Nothing is offered over an unsaved
   entry, a Focus session, an open dialog, during setup or loading, in the
   demo, after "Maybe later", or more than once a visit; two lessons never
   stack.

   The one thing written is progress, and only to profile.walkthroughs:
   opening an introduction writes nothing; choosing a way to learn starts
   the lesson; finishing it completes it; closing part way puts it off.
   ════════════════════════════════════════════════════════════════ */

const loadPlayer = () => import("./player");
const Lumen = lazy(loadPlayer);

/** How long after the page is ready a first-use introduction waits to appear. */
const LAUNCH_DELAY_MS = 1200;
const QUIET_KEY = "doordie:walkthrough:quiet";
/** A test seam: automation sets this to keep lessons from being offered unasked. */
const AUTO_OFF_KEY = "doordie:walkthrough:auto";

const NO_AVAILABILITY: LearningAvailability = { echo: false, voice: false, focus: false, help: false, account: false };

interface Surface {
  id: WalkthroughId;
  view: OpenView;
  /** Offered by itself on first use: the introduction stays beside the page, not over it. */
  auto: boolean;
  origin: { x: number; y: number };
  /** The chapter Show me resumes at. */
  resume: number;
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
  const pathname = usePathname() ?? "/";
  const hydrated = useHasHydrated();
  const { mode } = useAccount();
  const { sync } = useSyncStatus();
  const onboardedAt = useChronicle((s) => s.profile.onboardedAt);
  const walkthroughs = useChronicle((s) => s.profile.walkthroughs);
  const updateProfile = useChronicle((s) => s.updateProfile);

  const [surface, setSurface] = useState<Surface | null>(null);
  const [offer, setOffer] = useState<WalkthroughId | null>(null);
  const [formOffer, setFormOffer] = useState<{ form: string; id: WalkthroughId } | null>(null);
  const [guide, setGuide] = useState<WalkthroughId | null>(null);
  const [pendingGuide, setPendingGuide] = useState<WalkthroughId | null>(null);
  const [availability, setAvailability] = useState<LearningAvailability>(NO_AVAILABILITY);
  const openers = useRef<Partial<Record<Opener, () => void>>>({});
  const [formTick, setFormTick] = useState(0);
  const seen = useRef<Set<WalkthroughId>>(new Set());
  const quietVisit = useRef(false);
  const forms = useRef<Map<string, boolean>>(new Map());

  const demo = mode === "demo";
  // Finishing on another device arrives with the first sync; wait for it.
  const synced = mode !== "cloud" || sync.lastSyncedAt !== null || sync.status === "offline" || sync.status === "error";

  const contextualMeta = useMemo(() => walkthroughForPath(pathname), [pathname]);

  const recordEvent = useCallback(
    (id: WalkthroughId, event: "start" | "postpone" | "complete", chapter?: number, via?: LearningMode) => {
      const meta = walkthroughMeta(id);
      const current = useChronicle.getState().profile.walkthroughs;
      const prev = current?.[id];
      const rec = nextRecord(prev, event, meta.version, new Date().toISOString(), chapter, via);
      if (rec && rec !== prev) updateProfile({ walkthroughs: withRecord(current, id, rec) });
    },
    [updateProfile],
  );

  const quietNow = useCallback(() => {
    quietVisit.current = true;
    writeQuiet(quietUntil(new Date()));
  }, []);

  const doOpen = useCallback((id: WalkthroughId, view: OpenView = "intro", origin?: { x: number; y: number }, auto = false) => {
    void loadPlayer();
    seen.current.add(id);
    setOffer(null);
    setGuide(null);
    const meta = walkthroughMeta(id);
    const resume = resumeChapter(useChronicle.getState().profile.walkthroughs?.[id], meta.version);
    if (view !== "intro" && view !== "guide") recordEvent(id, "start");
    setSurface({ id, view, auto, origin: origin ?? findOrigin(), resume });
  }, [recordEvent]);

  const startGuide = useCallback(
    (id: WalkthroughId) => {
      void loadPlayer();
      setSurface(null);
      setOffer(null);
      const route = walkthroughMeta(id).routes[0]?.path;
      recordEvent(id, "start");
      if (route && pathname !== route && !pathname.startsWith(`${route}/`)) {
        setPendingGuide(id);
        beginRouteTransition(route);
        router.push(route);
        return;
      }
      setGuide(id);
    },
    [pathname, recordEvent, router],
  );

  // A guide asked for from elsewhere starts once its page is showing.
  useEffect(() => {
    if (!pendingGuide) return;
    const route = walkthroughMeta(pendingGuide).routes[0]?.path;
    if (!route || pathname === route || pathname.startsWith(`${route}/`)) {
      const id = pendingGuide;
      const t = window.setTimeout(() => {
        setPendingGuide(null);
        setGuide(id);
      }, 450);
      return () => window.clearTimeout(t);
    }
  }, [pendingGuide, pathname]);

  // Leaving the page ends a guide, and clears an offer card and a first-use introduction.
  const lastPath = useRef(pathname);
  useEffect(() => {
    if (lastPath.current === pathname) return;
    lastPath.current = pathname;
    setOffer(null);
    setGuide((g) => (g && pendingGuide !== g ? null : g));
    setSurface((s) => (s?.auto && s.view === "intro" ? null : s));
  }, [pathname, pendingGuide]);

  // Another dialog opening takes the place of an offer: it goes quietly, without being put off.
  useEffect(
    () =>
      subscribeOverlays(() => {
        if (!hasOpenOverlay()) return;
        setOffer(null);
        setSurface((s) => (s?.auto && s.view === "intro" ? null : s));
      }),
    [],
  );

  const prepare = useCallback(() => {
    void loadPlayer();
  }, []);

  /** A form tells us it's on screen; it offers its lesson inside itself on first use. */
  const registerForm = useCallback((form: string, ready: boolean) => {
    forms.current.set(form, ready);
    setFormTick((t) => t + 1); // re-run the eligibility effect
    return () => {
      forms.current.delete(form);
      setFormOffer((o) => (o?.form === form ? null : o));
      setFormTick((t) => t + 1);
    };
  }, []);

  // Decide whether to offer a lesson, for the current page or any open form.
  useEffect(() => {
    if (!hydrated || !synced || demo || surface || guide || pendingGuide) return;
    if (autoOff()) return;
    const quiet = quietVisit.current || isQuiet(readQuiet(), new Date());

    const candidates: { meta: WalkthroughMeta; form: string | null }[] = [];
    for (const [form, ready] of forms.current) {
      if (!ready) continue;
      const meta = walkthroughForForm(form);
      if (meta) candidates.push({ meta, form });
    }
    if (contextualMeta?.auto) candidates.push({ meta: contextualMeta.meta, form: null });
    if (!candidates.length) return;

    // One at a time, never stacked: the first eligible wins (forms before pages).
    for (const { meta, form } of candidates) {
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
      // A form offers inside itself, at once: it is the form being opened, so nothing is covered.
      if (form) {
        seen.current.add(meta.id);
        setFormOffer({ form, id: meta.id });
        return;
      }
      const t = window.setTimeout(() => {
        // A page offer waits for a clear screen: no dialog, no unsaved entry, no Focus session.
        if (hasOpenOverlay() || heldWork().length > 0) return;
        seen.current.add(meta.id);
        if (decision === "launch") doOpen(meta.id, "intro", undefined, true);
        else setOffer(meta.id);
      }, LAUNCH_DELAY_MS);
      return () => window.clearTimeout(t);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated, synced, demo, surface, guide, pendingGuide, pathname, contextualMeta, walkthroughs, onboardedAt, formTick]);

  const finishCta = useCallback(
    (meta: WalkthroughMeta) => {
      const cta = meta.cta;
      if (cta.kind === "open") {
        // After the lesson has closed, so the workspace opens over the page.
        window.setTimeout(() => openers.current[cta.target]?.(), 0);
        return;
      }
      let href: string | null = null;
      if (cta.kind === "href") href = cta.href;
      else if (cta.kind === "capture") href = forms.current.has("daily-capture") ? null : "/journal?new=1";
      else if (cta.kind === "focus") href = meta.routes[0]?.path ?? null;
      if (href && href !== pathname) {
        beginRouteTransition(href);
        router.push(href);
      }
      // Put focus on the real control the lesson taught, once it's on the page. Nothing is pressed.
      if (cta.kind === "focus") focusWhenShown(`[data-walkthrough-target="${cta.target}"]`);
    },
    [pathname, router],
  );

  const onClose = useCallback(
    (s: Surface, outcome: { completed: boolean; chapter: number; view: OpenView }) => {
      setSurface(null);
      if (outcome.completed) return;
      if (outcome.view === "intro") {
        // "Maybe later" on an introduction that offered itself; one opened by hand writes nothing.
        if (s.auto) {
          recordEvent(s.id, "postpone");
          quietNow();
        }
        return;
      }
      recordEvent(s.id, "postpone", outcome.chapter);
      if (s.auto) quietNow();
    },
    [recordEvent, quietNow],
  );

  const connect = useCallback((next: LearningAvailability, nextOpeners: Partial<Record<Opener, () => void>>) => {
    openers.current = nextOpeners;
    setAvailability((prev) =>
      prev.echo === next.echo && prev.voice === next.voice && prev.focus === next.focus && prev.help === next.help && prev.account === next.account ? prev : next,
    );
  }, []);

  const formOfferValue = useMemo<WalkthroughContextValue["formOffer"]>(() => {
    if (!formOffer || surface) return null;
    const { form, id } = formOffer;
    return {
      form,
      id,
      take: () => {
        setFormOffer(null);
        doOpen(id, "intro");
      },
      dismiss: () => {
        setFormOffer(null);
        recordEvent(id, "postpone");
        quietNow();
      },
    };
  }, [formOffer, surface, doOpen, recordEvent, quietNow]);

  const value = useMemo<WalkthroughContextValue>(() => {
    const contextual = contextualMeta
      ? { id: contextualMeta.meta.id, unwatched: walkthroughStatus(walkthroughs?.[contextualMeta.meta.id], contextualMeta.meta.version) !== "completed" }
      : null;
    const covering = surface !== null && !(surface.auto && surface.view === "intro");
    return {
      open: (id, view) => (view === "guide" ? startGuide(id) : doOpen(id, view ?? "intro")),
      prepare,
      registerForm,
      formOffer: formOfferValue,
      contextual,
      isOpen: covering,
      busy: surface !== null || offer !== null || guide !== null,
      availability,
      connect,
    };
  }, [contextualMeta, walkthroughs, surface, offer, guide, doOpen, startGuide, prepare, registerForm, formOfferValue, availability, connect]);

  const surfaceMeta = surface ? walkthroughMeta(surface.id) : null;

  return (
    <WalkthroughContext.Provider value={value}>
      {children}
      {offer && !surface && (
        <OfferCard
          meta={walkthroughMeta(offer)}
          onTake={() => doOpen(offer, "intro", { x: window.innerWidth - 60, y: window.innerHeight - 60 })}
          onDismiss={() => {
            setOffer(null);
            recordEvent(offer, "postpone");
            quietNow();
          }}
        />
      )}
      <AnimatePresence>
        {surface && surfaceMeta && (
          <Suspense key={`lumen-${surface.id}`} fallback={null}>
            <Lumen
              id={surface.id}
              view={surface.view}
              auto={surface.auto}
              resume={surface.resume}
              origin={surface.origin}
              availability={availability}
              onChoose={(view) => {
                if (view === "guide") {
                  startGuide(surface.id);
                  return;
                }
                recordEvent(surface.id, "start");
                setSurface((s) => (s ? { ...s, view, auto: false } : s));
              }}
              onComplete={(via) => recordEvent(surface.id, "complete", undefined, via)}
              onClose={(outcome) => onClose(surface, outcome)}
              onCta={() => finishCta(surfaceMeta)}
            />
          </Suspense>
        )}
      </AnimatePresence>
      {guide && !surface && (
        <Suspense fallback={null}>
          <Lumen
            id={guide}
            view="guide"
            auto={false}
            resume={0}
            origin={{ x: 0, y: 0 }}
            availability={availability}
            onChoose={() => {}}
            onComplete={(via) => recordEvent(guide, "complete", undefined, via)}
            onClose={() => setGuide(null)}
            onCta={() => {}}
          />
        </Suspense>
      )}
    </WalkthroughContext.Provider>
  );
}

/** Where a lesson opens from: the Show me how button, else the middle. */
function findOrigin(): { x: number; y: number } {
  const button = Array.from(document.querySelectorAll<HTMLElement>("[data-walkthrough-button]")).find((b) => b.getClientRects().length > 0);
  if (button) {
    const r = button.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }
  return { x: window.innerWidth / 2, y: window.innerHeight * 0.4 };
}

/** Moves keyboard focus to a real control once it's on the page (after a navigation), and nothing more. */
function focusWhenShown(selector: string) {
  let tries = 0;
  const look = () => {
    const el = Array.from(document.querySelectorAll<HTMLElement>(selector)).find((e) => e.getClientRects().length > 0);
    if (el) {
      el.scrollIntoView({ block: "center", behavior: "smooth" });
      el.focus({ preventScroll: true });
      return;
    }
    if (tries++ < 40) window.setTimeout(look, 150);
  };
  window.setTimeout(look, 250);
}

/** The small, non-blocking card for an existing account or an updated lesson. */
function OfferCard({ meta, onTake, onDismiss }: { meta: WalkthroughMeta; onTake: () => void; onDismiss: () => void }) {
  const Icon = meta.icon;
  return (
    <motion.div
      role="dialog"
      aria-modal="false"
      aria-label={`New: Show me how ${meta.title} works`}
      initial={{ opacity: 0, y: 24, scale: 0.97 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 16, scale: 0.98 }}
      transition={{ type: "spring", stiffness: 320, damping: 28 }}
      className="fixed inset-x-3 bottom-[calc(var(--bottom-nav-h,0px)+1rem)] z-[70] mx-auto w-auto max-w-sm sm:inset-x-auto sm:right-5"
      data-testid="lumen-offer"
    >
      <div className="relative overflow-hidden rounded-3xl border border-line bg-card p-4 shadow-lift">
        <span aria-hidden className="pointer-events-none absolute -right-8 -top-8 h-24 w-24 rounded-full bg-accent/15 blur-2xl" />
        <div className="relative flex items-start gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-accent/15 text-accent">
            <Icon className="h-5 w-5" aria-hidden />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[0.9rem] font-semibold text-paper">New to {meta.title}?</p>
            <p className="mt-0.5 text-[0.78rem] leading-relaxed text-paper/65">{meta.purpose}</p>
            <div className="mt-3 flex items-center gap-2">
              <button
                type="button"
                onClick={onTake}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-accent px-3.5 text-[0.78rem] font-semibold text-accent-fg shadow-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/45"
              >
                <LumenMark className="h-4 w-4" /> Show me how
              </button>
              <button
                type="button"
                onClick={onDismiss}
                className="min-h-10 rounded-full px-3 text-[0.78rem] font-semibold text-paper/60 transition-colors hover:text-paper focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/45"
              >
                Maybe later
              </button>
            </div>
          </div>
          <button type="button" onClick={onDismiss} aria-label="Dismiss" className={cn("-mr-1 -mt-1 grid h-9 w-9 shrink-0 place-items-center rounded-full text-paper/50 hover:text-paper")}>
            <X className="h-4 w-4" aria-hidden />
          </button>
        </div>
      </div>
    </motion.div>
  );
}
