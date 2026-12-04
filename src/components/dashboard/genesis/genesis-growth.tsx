"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";
import { Card } from "@/components/ui/card";
import { LoadingState } from "@/components/ui/loaders";
import { cn, formatHours } from "@/lib/utils";
import type { Moment } from "@/lib/genesis/moments";
import { RecentEffort } from "./recent-effort";
import type { HomeModel } from "./use-home-model";
import styles from "./genesis.module.css";

/* ════════════════════════════════════════════════════════════════
   ZONE 03 — Your Growth
   Looking back, quietly: the last fourteen days of recorded study, and
   the Moments of Progress the records hold. Everything the old Home
   showed is one press further, under More insights, on this same page:
   the year of study, the headline figures, where the hours went, mock
   scores and goal progress, drawn by the same components and the same
   calculations as before. They load only when opened (and are fetched
   while the page is idle, so they open offline too).
   ════════════════════════════════════════════════════════════════ */

const loadInsights = () => import("./genesis-insights");
const Insights = dynamic(loadInsights, {
  ssr: false,
  loading: () => <LoadingState scope="section" label="Loading insights" srLabel="Loading insights" />,
});

const SHOWN_MOMENTS = 4;

export function GenesisGrowth({ model, arrive }: { model: HomeModel; arrive: boolean }) {
  const { study, moments, memory, acknowledge, can } = model;
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const shown = moments.slice(0, SHOWN_MOMENTS);

  // A moment is lit once, the first time it is actually seen; those already there when Home first
  // ran on this device were acknowledged quietly (genesis-home.tsx), so a backlog is never celebrated.
  const fresh = new Set(memory.started ? shown.filter((m) => !memory.seen.includes(m.id)).map((m) => m.id) : []);
  const onSeen = useCallback((id: string) => acknowledge([id]), [acknowledge]);

  // The insights' code, fetched while the page is idle: kept by the service worker for offline use.
  useEffect(() => {
    const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number; cancelIdleCallback?: (id: number) => void };
    if (w.requestIdleCallback) {
      const id = w.requestIdleCallback(() => void loadInsights(), { timeout: 6000 });
      return () => w.cancelIdleCallback?.(id);
    }
    const t = window.setTimeout(() => void loadInsights(), 3000);
    return () => window.clearTimeout(t);
  }, []);

  const average = study.studied14 ? Math.round((study.total14 / study.studied14) * 10) / 10 : 0;

  return (
    <section className={styles.zone} id="genesis-growth" aria-labelledby="genesis-growth-title">
      <header className={styles.zoneHead}>
        <h2 id="genesis-growth-title" className={styles.zoneTitle} tabIndex={-1} data-genesis-focus="">
          Your Growth
        </h2>
        <p className={styles.zoneLead}>Recorded effort, and the moments that mattered.</p>
      </header>

      <Card className={styles.growth}>
        <figure className={styles.effort}>
          <figcaption className={styles.effortHead}>
            <span className={styles.effortLabel}>Last 14 days</span>
            <span className={styles.effortFigure}>
              <span className="tabular">{formatHours(study.total14)}</span> recorded
            </span>
            <span className={styles.effortNote}>
              {study.studied14 > 0 ? (
                <>
                  On <span className="tabular">{study.studied14}</span> of 14 days · <span className="tabular">{formatHours(average)}</span> a day when you studied
                </>
              ) : (
                "Nothing recorded in the last two weeks."
              )}
            </span>
          </figcaption>
          <RecentEffort days={study.last14} target={study.target} arrive={arrive} />
        </figure>

        <div className={styles.momentsWrap}>
          <h3 className={styles.momentsTitle}>Moments of progress</h3>
          {shown.length === 0 ? (
            <p className={styles.momentsEmpty}>Your milestones appear here as they happen, from your own records. Nothing is added that isn&apos;t there.</p>
          ) : (
            <ol className={styles.moments}>
              {shown.map((m) => (
                <MomentItem key={m.id} moment={m} fresh={fresh.has(m.id)} onSeen={onSeen} />
              ))}
            </ol>
          )}
        </div>
      </Card>

      <div className={styles.insightsBar}>
        <button type="button" className={cn("glass-ghost", styles.insightsToggle)} aria-expanded={open} aria-controls={panelId} onClick={() => setOpen((v) => !v)}>
          {open ? "Fewer insights" : "More insights"}
          <ChevronDown className={cn("h-4 w-4 transition-transform duration-200", open && "rotate-180")} aria-hidden />
        </button>
        <nav aria-label="Analytics" className={styles.insightsLinks}>
          {can("heatmap") && <Link href="/heatmap">Study Heatmap</Link>}
          {can("performanceReview") && <Link href="/performance-review">Performance Review</Link>}
          {can("coach") && <Link href="/coach">Study Coach</Link>}
        </nav>
      </div>
      <div id={panelId} hidden={!open} className={styles.insightsPanel}>
        {open && <Insights />}
      </div>
    </section>
  );
}

function MomentItem({ moment, fresh, onSeen }: { moment: Moment; fresh: boolean; onSeen: (id: string) => void }) {
  const ref = useRef<HTMLLIElement>(null);
  const [lit, setLit] = useState(false);

  // Lights when it is on screen, the page is in view and no dialog covers it (the day's own
  // celebration, say); then it counts as seen, so the next visit shows it settled.
  useEffect(() => {
    const el = ref.current;
    if (!fresh || !el) return;
    let timer = 0;
    let done = false;
    const light = () => {
      if (done) return;
      if (document.visibilityState === "hidden" || document.querySelector('[aria-modal="true"]')) {
        timer = window.setTimeout(light, 600);
        return;
      }
      done = true;
      setLit(true);
      timer = window.setTimeout(() => onSeen(moment.id), 2600);
    };
    const io = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.isIntersecting)) return;
        io.disconnect();
        light();
      },
      { threshold: 0.6 },
    );
    io.observe(el);
    return () => {
      io.disconnect();
      window.clearTimeout(timer);
    };
  }, [fresh, moment.id, onSeen]);

  return (
    <li ref={ref} className={styles.moment} data-kind={moment.kind} data-fresh={fresh ? "" : undefined} data-lit={fresh && lit ? "" : undefined}>
      <span className={styles.momentMark} aria-hidden>
        <svg viewBox="0 0 24 24" className={styles.momentSvg}>
          <circle cx="12" cy="12" r="10" className={styles.momentHalo} />
          <circle cx="12" cy="12" r="7.5" className={styles.momentRing} pathLength={1} />
          <path d="M8.4 12.3l2.4 2.4 4.8-5.2" className={styles.momentCheck} pathLength={1} />
        </svg>
      </span>
      <div className={styles.momentText}>
        {moment.href ? (
          <Link href={moment.href} className={styles.momentTitle}>
            {moment.title}
          </Link>
        ) : (
          <p className={styles.momentTitle}>{moment.title}</p>
        )}
        <p className={styles.momentDetail}>{moment.detail}</p>
      </div>
      {fresh && <span className="sr-only">New</span>}
    </li>
  );
}
