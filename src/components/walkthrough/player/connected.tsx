"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { ArrowRight, ChevronDown, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import type { Connection, ConnectionKind } from "@/lib/walkthroughs/types";
import { OUTCOMES_SHOWN, REVEAL_ROW } from "@/lib/walkthroughs/playback";
import { EASE_OUT } from "@/components/tour/kit";
import { demoIcon } from "./icons";

/* ════════════════════════════════════════════════════════════════
   PROJECT LUMEN — one entry becoming connected progress
   The entry the lesson recorded sits at the centre; a path of light
   runs from it to each part of DoOrDie it really changes, and each part
   says what it showed before and what it shows now. Only relationships
   the app has are drawn: every outcome is worked out by the real rules
   (lib/walkthroughs/outcomes.ts), and each says, in everyday words, how
   it happens (automatically, when a condition holds, because you chose
   it, calculated, or as a next step that's yours to take).

   The most important outcomes show first; the rest wait behind "Show
   more". Wide, it's a spatial composition, the entry on the left and
   the outcomes on paths to the right. Narrow, it flows downward: the
   entry, then each outcome along one line. Never a miniature diagram.
   ════════════════════════════════════════════════════════════════ */

export const KIND: Record<ConnectionKind, { label: string; tone: string }> = {
  automatic: { label: "Happens automatically", tone: "border-positive/30 bg-positive/10 text-positive" },
  conditional: { label: "Happens when this condition is met", tone: "border-warning/30 bg-warning/10 text-warning" },
  explicit: { label: "You decide", tone: "border-accent/30 bg-accent/10 text-paper" },
  derived: { label: "Calculated for you", tone: "border-accent/30 bg-accent/10 text-paper" },
  manual: { label: "Something you can do next", tone: "border-line bg-paper/[0.06] text-paper/75" },
};

interface Path {
  d: string;
  len: number;
}

export function Connected({
  source,
  links,
  reduce,
  speed = 1,
}: {
  source: { title: string; lines: string[]; icon: string | LucideIcon };
  links: Connection[];
  reduce: boolean;
  speed?: number;
}) {
  const [all, setAll] = useState(false);
  const shown = all ? links : links.slice(0, OUTCOMES_SHOWN);
  const more = links.length - OUTCOMES_SHOWN;
  const box = useRef<HTMLDivElement>(null);
  const src = useRef<HTMLDivElement>(null);
  const items = useRef<(HTMLLIElement | null)[]>([]);
  const [wide, setWide] = useState(false);
  const [paths, setPaths] = useState<Path[]>([]);
  const rate = speed > 0 ? speed : 1;
  const SourceIcon = typeof source.icon === "string" ? demoIcon(source.icon) : source.icon;

  // Measure, and draw a path from the entry to each outcome (wide layout only).
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => {
      const w = el.getBoundingClientRect().width;
      const isWide = w >= 620;
      setWide(isWide);
      if (!isWide || !src.current) return setPaths([]);
      const b = el.getBoundingClientRect();
      const s = src.current.getBoundingClientRect();
      const sx = s.right - b.left;
      const sy = s.top + s.height / 2 - b.top;
      setPaths(
        items.current.slice(0, shown.length).map((li) => {
          if (!li) return { d: "", len: 0 };
          const r = li.getBoundingClientRect();
          const tx = r.left - b.left;
          const ty = r.top + Math.min(r.height / 2, 34) - b.top;
          const mid = (sx + tx) / 2;
          return { d: `M${sx} ${sy} C ${mid} ${sy}, ${mid} ${ty}, ${tx} ${ty}`, len: Math.hypot(tx - sx, ty - sy) };
        }),
      );
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [shown.length, links]);

  const delayOf = (i: number) => (REVEAL_ROW.first + i * REVEAL_ROW.gap) / rate;

  return (
    <div ref={box} className={cn("relative mx-auto w-full max-w-4xl", reduce ? "" : "lm-play")}>
      {wide && (
        <svg aria-hidden className="pointer-events-none absolute inset-0 h-full w-full overflow-visible">
          {paths.map((p, i) =>
            p.d ? (
              <g key={i}>
                <motion.path d={p.d} fill="none" className="lumen-link-path" strokeWidth={2} strokeLinecap="round" initial={reduce ? false : { pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ delay: delayOf(i), duration: REVEAL_ROW.duration / rate, ease: EASE_OUT }} />
                <path d={p.d} pathLength={1} fill="none" className="lumen-link-pulse" strokeWidth={3} strokeLinecap="round" style={{ ["--d" as string]: `${delayOf(i) + REVEAL_ROW.pulseDelay / rate}s`, ["--t" as string]: `${REVEAL_ROW.pulse / rate}s` }} />
              </g>
            ) : null,
          )}
        </svg>
      )}
      <div className={cn("relative", wide ? "grid grid-cols-[minmax(0,17rem)_minmax(0,1fr)] items-center gap-x-20" : "space-y-3")}>
        <motion.div ref={src} initial={reduce ? false : { opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.5 / rate, ease: EASE_OUT }}>
          <div className="relative overflow-hidden rounded-3xl border border-accent/35 bg-card p-4 shadow-lift">
            <span aria-hidden className="pointer-events-none absolute -right-10 -top-10 h-28 w-28 rounded-full bg-accent/15 blur-2xl" />
            <div className="relative flex items-center gap-2.5">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-accent text-accent-fg shadow-accent">
                <SourceIcon className="h-5 w-5" aria-hidden />
              </span>
              <div className="min-w-0">
                <p className="text-[0.66rem] font-semibold uppercase tracking-[0.08em] text-paper/55">Recorded once</p>
                <p className="truncate text-[0.95rem] font-semibold text-paper">{source.title}</p>
              </div>
            </div>
            <ul className="relative mt-3 space-y-1.5">
              {source.lines.map((l) => (
                <li key={l} className="flex items-start gap-2 text-[0.8rem] text-paper/75">
                  <span aria-hidden className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-accent" />
                  {l}
                </li>
              ))}
            </ul>
          </div>
        </motion.div>

        <div className={cn(!wide && "relative pl-6")}>
          {!wide && <span aria-hidden className="absolute bottom-6 left-[0.55rem] top-0 w-0.5 rounded-full bg-gradient-to-b from-accent/50 to-accent/10" />}
          <ul className="space-y-2.5" aria-label="What it updated">
            {shown.map((c, i) => (
              <motion.li
                key={`${c.module}:${c.after}`}
                ref={(el) => {
                  items.current[i] = el;
                }}
                initial={reduce ? false : { opacity: 0, x: 16 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: i < OUTCOMES_SHOWN ? delayOf(i) : 0, duration: REVEAL_ROW.duration / rate, ease: EASE_OUT }}
                className="relative"
              >
                {!wide && <span aria-hidden className="absolute -left-[1.2rem] top-5 h-3 w-3 rounded-full border-2 border-accent bg-card" />}
                <Outcome c={c} />
              </motion.li>
            ))}
          </ul>
          {more > 0 && (
            <button
              type="button"
              onClick={() => setAll((a) => !a)}
              aria-expanded={all}
              className="mt-2.5 inline-flex min-h-10 items-center gap-1.5 rounded-full px-3 text-[0.8rem] font-semibold text-paper/75 hover:text-paper focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/45"
            >
              <ChevronDown className={cn("h-4 w-4 transition-transform", all && "rotate-180")} aria-hidden />
              {all ? "Show fewer" : `Show ${more} more`}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function Outcome({ c }: { c: Connection }) {
  const Icon = demoIcon(c.icon);
  const kind = KIND[c.kind];
  return (
    <div className="rounded-2xl border border-line bg-card px-3.5 py-3 shadow-soft">
      <div className="flex items-start gap-3">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-accent/10 text-accent">
          <Icon className="h-4 w-4" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <p className="text-[0.9rem] font-semibold text-paper">{c.module}</p>
            <span className={cn("rounded-full border px-2 py-0.5 text-[0.64rem] font-semibold", kind.tone)}>{kind.label}</span>
          </div>
          {c.condition && <p className="mt-0.5 text-[0.74rem] font-medium text-paper/65">Only {c.condition}.</p>}
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[0.78rem]">
            {c.before && (
              <>
                <span className="rounded-lg bg-paper/[0.05] px-2 py-0.5 text-paper/60">
                  <span className="sr-only">Before: </span>
                  {c.before}
                </span>
                <ArrowRight className="h-3.5 w-3.5 text-paper/45" aria-hidden />
              </>
            )}
            <span className="rounded-lg bg-positive/10 px-2 py-0.5 font-semibold text-positive">
              <span className="sr-only">{c.before ? "After: " : "Now: "}</span>
              {c.after}
            </span>
          </div>
          <p className="mt-1.5 text-[0.76rem] leading-relaxed text-paper/65">{c.detail}</p>
        </div>
      </div>
    </div>
  );
}
