"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Route } from "lucide-react";
import { useChronicle, useHasHydrated } from "@/lib/store";
import { useAccount } from "@/components/account/account-session";
import { NO_FILTERS } from "@/lib/roadmap";
import { parseView, viewHref, viewKey, type HorizonView } from "@/lib/horizon";
import { Loading } from "@/components/ui/loading";
import { Button } from "@/components/ui/button";
import { HorizonNavContext, type FinishNotice, type HorizonNav } from "./horizon-bits";
import { dropStudio, keptStudio } from "./horizon-drafts";
import { HorizonJourney } from "./horizon-journey";
import { HorizonLibrary, NO_LIBRARY, type LibraryState } from "./horizon-library";
import { HorizonReview } from "./horizon-review";
import { HorizonStudio, requestKey, type StudioFinished } from "./horizon-studio";
import { HorizonWorkspace } from "./horizon-workspace";
import styles from "./horizon.module.css";

/* ════════════════════════════════════════════════════════════════
   PROJECT HORIZON — the Roadmap, one view at a time
   The address says which view is open (lib/horizon.ts parseView), so a
   link opens it, a reload keeps it, and the browser's Back and Forward
   move between views without leaving the Roadmap. Each move this page
   makes is its own history entry, numbered, so "back" inside the
   Roadmap is the browser's own Back whenever the entry before is where
   you're going (and the page comes back where it was scrolled).

   Finish planning and Finish review land you where you came from (the
   Journey, My plans, or a plan), with what was saved named and marked.
   My plans keeps its search and filters while you open a plan and come
   back. Nothing here writes a record: the views do, through the store.
   ════════════════════════════════════════════════════════════════ */

type HistoryState = { horizon?: number } | null;

function noticeAt(v: HorizonView): string {
  return v.kind === "plan" ? `plan:${v.planId}` : v.kind;
}

export function HorizonApp() {
  const hydrated = useHasHydrated();
  const { accountId } = useAccount();
  const plans = useChronicle((s) => s.plans);
  const params = useSearchParams();
  const view = useMemo(() => parseView(new URLSearchParams(params.toString())), [params]);
  const [notice, setNotice] = useState<FinishNotice | null>(null);
  const [lib, setLib] = useState<LibraryState>(NO_LIBRARY);
  const [reveal, setReveal] = useState(true);
  const depth = useRef(0);
  const stack = useRef<HorizonView[]>([]);
  const scrolls = useRef(new Map<string, number>());
  const restoring = useRef(false);
  const keepTop = useRef(false);
  // A Back of our own is on its way: nothing else moves until it lands, so two presses never go back twice.
  const backing = useRef(false);
  // Plans deleted from their own page: while the page moves on, they aren't announced as missing.
  const gone = useRef(new Set<string>());
  const [, rerender] = useState(0);
  const viewRef = useRef(view);
  viewRef.current = view;

  // What another account left unfinished in this tab is let go of, never offered here.
  useEffect(() => {
    if (accountId && !keptStudio(accountId)) dropStudio();
  }, [accountId]);

  // This entry gets its number, if it hasn't one (arriving from elsewhere in the app, or a link).
  useEffect(() => {
    const st = (window.history.state ?? {}) as Record<string, unknown> & HistoryState;
    const d = typeof st.horizon === "number" ? st.horizon : 0;
    depth.current = d;
    stack.current = [];
    stack.current[d] = viewRef.current;
    if (typeof st.horizon !== "number") window.history.replaceState({ ...st, horizon: 0 }, "", window.location.href);
  }, []);

  // Back and Forward: the view follows the address; the entry's number says where in this visit we are.
  useEffect(() => {
    const onPop = (e: PopStateEvent) => {
      const d = typeof (e.state as HistoryState)?.horizon === "number" ? (e.state as { horizon: number }).horizon : 0;
      depth.current = d;
      restoring.current = !keepTop.current;
      keepTop.current = false;
      backing.current = false;
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  const key = viewKey(view);
  useEffect(() => {
    stack.current[depth.current] = view;
    if (view.kind !== "journey") setReveal(false);
  }, [view]);

  // A new view starts at its top; one come back to by Back starts where it was left.
  const firstKey = useRef(true);
  useLayoutEffect(() => {
    if (firstKey.current) {
      firstKey.current = false;
      return;
    }
    const main = document.querySelector("main");
    if (restoring.current) {
      const top = scrolls.current.get(key) ?? 0;
      requestAnimationFrame(() => main?.scrollTo({ top }));
      restoring.current = false;
    } else main?.scrollTo({ top: 0 });
  }, [key]);

  // What was just saved is said where it landed, and let go once you move on.
  useEffect(() => {
    setNotice((n) => (n && n.at !== noticeAt(viewRef.current) ? null : n));
  }, [key]);

  // `?tab=find&overdue=1` (from elsewhere): My plans, showing what's past its date.
  const overdue = view.kind === "library" && view.overdue;
  useEffect(() => {
    // A fresh look: only what's overdue, with no earlier search or filter narrowing it.
    if (overdue) setLib((l) => ({ ...l, query: "", filters: { ...NO_FILTERS, status: "overdue" }, filtersOpen: true }));
  }, [overdue]);

  const go = useCallback<HorizonNav["go"]>((v, opts = {}) => {
    if (backing.current) return;
    const href = viewHref(v);
    if (href === `${window.location.pathname}${window.location.search}` && !opts.replace) return;
    scrolls.current.set(viewKey(viewRef.current), document.querySelector("main")?.scrollTop ?? 0);
    if (opts.replace) {
      window.history.replaceState({ horizon: depth.current }, "", href);
    } else {
      depth.current += 1;
      stack.current.length = depth.current;
      window.history.pushState({ horizon: depth.current }, "", href);
    }
    stack.current[depth.current] = v;
  }, []);

  const leave = useCallback<HorizonNav["leave"]>(
    (to, opts = {}) => {
      const d = depth.current;
      const prev = d > 0 ? stack.current[d - 1] : undefined;
      if (backing.current) return;
      if (prev && viewKey(prev) === viewKey(to) && (window.history.state as HistoryState)?.horizon === d) {
        keepTop.current = Boolean(opts.top);
        backing.current = true;
        window.history.back();
        return;
      }
      go(to, { replace: opts.replace });
    },
    [go],
  );

  const origin = depth.current > 0 ? (stack.current[depth.current - 1] ?? null) : null;

  const nav = useMemo<HorizonNav>(
    () => ({
      view,
      go,
      leave,
      origin,
      notice,
      announce: (n) => setNotice({ ...n, at: n.at ?? noticeAt(view) }),
      dismiss: () => setNotice(null),
      markGone: (id) => {
        gone.current.add(id);
        rerender((n) => n + 1);
      },
    }),
    [view, go, leave, origin, notice],
  );

  const finishStudio = useCallback(
    (r: StudioFinished) => {
      const from = depth.current > 0 ? stack.current[depth.current - 1] : undefined;
      const all = useChronicle.getState().plans;
      const saved = all.find((p) => p.id === r.planId);
      let target: HorizonView = from && (from.kind === "journey" || from.kind === "library" || from.kind === "plan") ? from : { kind: "journey" };
      if (target.kind === "plan") {
        const at = target.planId;
        if (!all.some((p) => p.id === at)) target = { kind: "journey" };
        else target = { kind: "plan", planId: at };
      }
      if (target.kind === "library") {
        // Back in My plans with the plan in sight: no search or filter hides it.
        if (target.level !== "all" && saved && saved.level !== target.level) target = { ...target, level: "all", find: false, overdue: false };
        setLib((l) => ({ ...l, query: "", filters: NO_FILTERS, filtersOpen: false }));
      }
      setNotice({ kind: "plan", planId: r.planId, savedAt: r.savedAt, isNew: r.isNew, at: noticeAt(target) });
      leave(target, { replace: true, top: true });
    },
    [leave],
  );

  const finishReview = useCallback(
    (r: { planId: string; savedAt: string }) => {
      setNotice({ kind: "review", planId: r.planId, savedAt: r.savedAt, isNew: false, at: `plan:${r.planId}` });
      leave({ kind: "plan", planId: r.planId }, { replace: true, top: true });
    },
    [leave],
  );

  if (!hydrated) return <Loading />;

  const plan = view.kind === "plan" || view.kind === "review" ? plans.find((p) => p.id === view.planId) : undefined;

  return (
    <HorizonNavContext.Provider value={nav}>
      <div className={styles.horizon} data-view={view.kind}>
        {view.kind === "journey" && <HorizonJourney plans={plans} reveal={reveal} />}
        {view.kind === "library" && <HorizonLibrary plans={plans} level={view.level} find={view.find} state={lib} onState={setLib} />}
        {view.kind === "studio" && <HorizonStudio key={requestKey(view.request)} request={view.request} plans={plans} onFinished={finishStudio} />}
        {view.kind === "plan" && (plan ? <HorizonWorkspace key={plan.id} plan={plan} plans={plans} item={view.item} add={view.add} carry={view.carry} /> : gone.current.has(view.planId) ? null : <Missing />)}
        {view.kind === "review" && (plan ? <HorizonReview key={plan.id} plan={plan} plans={plans} onFinished={finishReview} /> : gone.current.has(view.planId) ? null : <Missing />)}
      </div>
    </HorizonNavContext.Provider>
  );
}

function Missing() {
  return (
    <HorizonNavContext.Consumer>
      {(nav) => (
        <div className={styles.view} data-testid="horizon-missing">
          <div className={styles.missing}>
            <Route className="h-5 w-5" aria-hidden />
            <p className={styles.missingTitle}>This plan isn&apos;t here any more</p>
            <p className={styles.missingText}>It may have been deleted, on this device or another.</p>
            <Button variant="ghost" onClick={() => nav?.leave({ kind: "journey" }, { replace: true })}>
              Back to the Roadmap
            </Button>
          </div>
        </div>
      )}
    </HorizonNavContext.Consumer>
  );
}
