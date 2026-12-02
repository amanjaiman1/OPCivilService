"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronDown, Maximize2, Minimize2, X } from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { Segmented } from "@/components/ui/misc";
import { FormWalkthroughButton } from "@/components/walkthrough/walkthrough-button";
import { isActiveState } from "@/lib/focus/controller";
import { awaitingCredit, readFocusData } from "@/lib/focus/records";
import { useChronicle } from "@/lib/store";
import { cn } from "@/lib/utils";
import { useFocusInternals, useFocusSession } from "./focus-runtime";
import { FocusSessionView } from "./focus-session";
import { FocusSummary } from "./focus-summary";
import { FocusHistory } from "./focus-history";
import { FocusInsightsView, FocusSettingsView } from "./focus-insights";
import styles from "./focus.module.css";

/* ════════════════════════════════════════════════════════════════
   PROJECT FOCUS — the workspace
   A quiet room over the page: the session, its history, insights and
   settings. Closing it (the arrow, Escape, a tap outside) only
   minimizes a running session; the session ends when the person
   finishes or cancels it. Focus goes back to whatever opened it (the
   dock's button, the minimized pill).
   ════════════════════════════════════════════════════════════════ */

type View = "session" | "history" | "insights" | "settings";

const VIEWS: { label: string; value: View }[] = [
  { label: "Session", value: "session" },
  { label: "History", value: "history" },
  { label: "Insights", value: "insights" },
  { label: "Settings", value: "settings" },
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

  const showSummary = view === "session" && !active && summaryId;

  return (
    <Modal open onClose={close} ariaLabel="Focus Mode" returnFocus={returnFocus} className="focus-workspace sm:max-w-[min(68rem,calc(100vw-2rem))] max-sm:h-[100dvh] max-sm:max-h-[100dvh] max-sm:rounded-none max-sm:pt-[env(safe-area-inset-top)] sm:h-[min(52rem,calc(100dvh-2rem))] sm:max-h-[calc(100dvh-2rem)]" bodyClassName="flex min-h-0 flex-1 flex-col px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 sm:px-6 sm:pb-6">
      <div ref={root} className={cn(styles.workspace, "flex min-h-0 flex-1 flex-col gap-4")} data-testid="focus-workspace">
        <header className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
          <div className="min-w-0">
            <h2 className="text-[1.15rem] font-semibold tracking-[-0.02em] text-paper">Focus</h2>
            <p className="text-[0.78rem] text-paper/55">
              {active ? "Your session keeps running if you close this." : mode === "demo" ? "In the demo: nothing is kept." : "Measured from the clock, so a sleeping screen or another page can't change it."}
            </p>
          </div>
          <div className="flex items-center gap-1">
            <FormWalkthroughButton id="focus" />
            {canFull && (
              <button type="button" onClick={() => void toggleFull()} className={styles.round} aria-label={full ? "Leave full screen" : "Full screen"} title={full ? "Leave full screen" : "Full screen"}>
                {full ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
              </button>
            )}
            <button type="button" onClick={close} className={styles.round} aria-label={active ? "Minimize Focus Mode (the session keeps running)" : "Close Focus Mode"} title={active ? "Minimize: the session keeps running" : "Close"} data-testid="focus-minimize">
              {active ? <ChevronDown className="h-5 w-5" /> : <X className="h-4 w-4" />}
            </button>
          </div>
        </header>
        <Segmented
          label="Focus Mode"
          compact
          options={VIEWS}
          value={view}
          onChange={(v) => {
            setDetail(null);
            setView(v);
          }}
        />
        <div className="no-scrollbar min-h-0 flex-1 overflow-y-auto overscroll-contain">
          {view === "session" &&
            (showSummary ? (
              <FocusSummary
                recordId={summaryId}
                onDone={() => setSummaryId(null)}
                onHistory={() => {
                  setSummaryId(null);
                  setView("history");
                }}
              />
            ) : (
              <FocusSessionView session={active ? session : null} />
            ))}
          {view === "history" &&
            (detail ? (
              <FocusSummary recordId={detail} fromHistory onDone={() => setDetail(null)} onHistory={() => setDetail(null)} />
            ) : (
              <FocusHistory onOpen={setDetail} />
            ))}
          {view === "insights" && <FocusInsightsView />}
          {view === "settings" && <FocusSettingsView />}
        </div>
      </div>
    </Modal>
  );
}
