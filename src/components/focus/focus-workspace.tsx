"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, BarChart3, ChevronDown, History, Maximize2, Minimize2, Settings2, X } from "lucide-react";
import { StageIndicator, useKeyboardInset, useStageFocus } from "@/components/flow/stage";
import { Modal } from "@/components/ui/modal";
import { FormWalkthroughButton } from "@/components/walkthrough/walkthrough-button";
import { isActiveState } from "@/lib/focus/controller";
import { awaitingCredit, readFocusData } from "@/lib/focus/records";
import { useChronicle } from "@/lib/store";
import { cn } from "@/lib/utils";
import { FocusHistory } from "./focus-history";
import { FocusInsightsView, FocusSettingsView } from "./focus-insights";
import { useFocusInternals, useFocusSession } from "./focus-runtime";
import { FocusLive } from "./focus-session";
import { FocusSetup } from "./focus-setup";
import { FocusSummary } from "./focus-summary";
import { FOCUS_STEPS, focusStage } from "./presentation";
import styles from "./focus.module.css";

/* ════════════════════════════════════════════════════════════════
   PROJECT FOCUS — the workspace (Project FLOW: Choose → Focus → Accomplish)
   A quiet room over the page. The session is the point of it: the
   setup, then the session, then what it measured and the journal
   decision. History, insights and settings are a press away in the
   header, not tabs beside the session. Closing it (the arrow,
   Escape, a tap outside) only minimizes a running session; the
   session ends when the person finishes or discards it. Focus goes
   back to whatever opened it (the dock's button, the minimized pill).
   ════════════════════════════════════════════════════════════════ */

type View = "session" | "history" | "insights" | "settings";

const SECONDARY: { view: Exclude<View, "session">; label: string; icon: typeof History }[] = [
  { view: "history", label: "History", icon: History },
  { view: "insights", label: "Insights", icon: BarChart3 },
  { view: "settings", label: "Settings", icon: Settings2 },
];

export function FocusWorkspace({ returnFocus }: { returnFocus: HTMLElement | null }) {
  const { controller, close, summaryId, setSummaryId, mode } = useFocusInternals();
  const session = useFocusSession(controller);
  const active = Boolean(session && isActiveState(session.state));
  const [view, setView] = useState<View>("session");
  const [detail, setDetail] = useState<string | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const [full, setFull] = useState(false);

  // A session that just ended shows its summary.
  useEffect(() => {
    if (summaryId) setView("session");
  }, [summaryId]);
  // Opened again later: the last summary only if it still needs a decision; otherwise a new session.
  useEffect(() => {
    if (!summaryId) return;
    const r = readFocusData(useChronicle.getState().profile.focus).sessions.find((x) => x.id === summaryId);
    if (!r || !awaitingCredit(r)) setSummaryId(null);
    // Only as it opens: while it's open, the summary stays to show what became of it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const onChange = () => setFull(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);
  const toggleFull = useCallback(async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await root.current?.closest<HTMLElement>('[role="dialog"]')?.requestFullscreen();
    } catch {
      // Refused (a phone, an iframe, a setting): the workspace stays as it is.
    }
  }, []);
  // Leaving full screen never ends anything; closing the workspace leaves it.
  useEffect(() => () => void (document.fullscreenElement && document.exitFullscreen().catch(() => undefined)), []);
  const canFull = typeof document !== "undefined" && Boolean(document.fullscreenEnabled);

  const stage = focusStage(active, view === "session" && !active ? summaryId : null);
  const shown = view === "session" ? stage : detail ? `${view}-detail` : view;
  useStageFocus(root, shown);
  const keyboard = useKeyboardInset(root);
  const go = (v: View) => {
    setDetail(null);
    setView(v);
  };

  return (
    <Modal
      open
      onClose={close}
      ariaLabel="Focus Mode"
      returnFocus={returnFocus}
      className="focus-workspace sm:max-w-[min(58rem,calc(100vw-2rem))] max-sm:h-[100dvh] max-sm:max-h-[100dvh] max-sm:rounded-none max-sm:pt-[env(safe-area-inset-top)] sm:h-[min(52rem,calc(100dvh-2rem))] sm:max-h-[calc(100dvh-2rem)]"
      bodyClassName="flex min-h-0 flex-1 flex-col px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 sm:px-7 sm:pb-6 sm:pt-4"
    >
      <div ref={root} className={cn(styles.workspace, "flex min-h-0 flex-1 flex-col")} data-testid="focus-workspace" data-stage={shown} data-quiet={view === "session" && active ? "true" : "false"} data-keyboard={keyboard ? "open" : "closed"}>
        <header className={styles.head}>
          <div className={cn("min-w-0", styles.titleBlock)}>
            <h2 className={styles.brandName}>Focus</h2>
            <p className={styles.brandSub}>{active ? "Your session keeps running if you close this." : mode === "demo" ? "In the demo: nothing is kept." : "Measured from the clock, so a sleeping screen can't change it."}</p>
          </div>
          <div className={styles.tools}>
            <nav aria-label="Focus" className={styles.secondaryNav}>
              {SECONDARY.map(({ view: v, label, icon: Icon }) => (
                <button key={v} type="button" className={styles.navButton} aria-pressed={view === v} onClick={() => go(view === v ? "session" : v)} aria-label={label} title={label}>
                  <Icon aria-hidden className="h-4 w-4" />
                  <span className={styles.navLabel}>{label}</span>
                </button>
              ))}
            </nav>
            <FormWalkthroughButton id="focus" />
            {canFull && (
              <button type="button" onClick={() => void toggleFull()} className={styles.round} aria-label={full ? "Leave full screen" : "Full screen"} title={full ? "Leave full screen" : "Full screen"}>
                {full ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
              </button>
            )}
          </div>
          <button type="button" onClick={close} className={cn(styles.round, styles.closeButton)} aria-label={active ? "Minimize Focus Mode (the session keeps running)" : "Close Focus Mode"} title={active ? "Minimize: the session keeps running" : "Close"} data-testid="focus-minimize">
            {active ? <ChevronDown className="h-5 w-5" /> : <X className="h-4 w-4" />}
          </button>
        </header>

        {view === "session" ? (
          <StageIndicator steps={FOCUS_STEPS} current={stage} label="Focus steps" className={styles.steps} />
        ) : (
          <div className={styles.backRow}>
            <button type="button" className={styles.backButton} onClick={() => (detail ? setDetail(null) : go("session"))} data-testid="focus-back">
              <ArrowLeft aria-hidden className="h-4 w-4" /> {detail ? "Back to history" : active ? "Back to your session" : "Back to focus"}
            </button>
          </div>
        )}

        {view === "session" &&
          (stage === "accomplish" && summaryId ? (
            <FocusSummary
              recordId={summaryId}
              onDone={() => setSummaryId(null)}
              onHistory={() => {
                setSummaryId(null);
                go("history");
              }}
            />
          ) : active && session ? (
            <FocusLive session={session} />
          ) : (
            <FocusSetup />
          ))}
        {view === "history" && (detail ? <FocusSummary recordId={detail} fromHistory onDone={() => setDetail(null)} onHistory={() => setDetail(null)} /> : <FocusHistory onOpen={setDetail} />)}
        {view === "insights" && <FocusInsightsView />}
        {view === "settings" && <FocusSettingsView />}
      </div>
    </Modal>
  );
}
