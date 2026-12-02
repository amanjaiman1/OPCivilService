"use client";

import { motion } from "framer-motion";
import { ArrowRight } from "lucide-react";
import { cn } from "@/lib/utils";
import type { Connection, ConnectionKind, EcosystemScene } from "@/lib/walkthroughs/types";
import { REVEAL_ROW } from "@/lib/walkthroughs/playback";
import { EASE_OUT, useReducedMotion } from "@/components/tour/kit";
import { demoIcon } from "./icons";

/* ════════════════════════════════════════════════════════════════
   INTERACTIVE WALKTHROUGHS — the connected ecosystem
   The signature reveal: the entry just saved, a pulse of light down
   each connection, and the module it reaches, each with a before and
   an after and a label that says whether it's automatic, conditional,
   explicit, derived or a manual follow-up. The numbers come from
   outcomes.ts, worked out by the real domain functions, so what the
   diagram promises is what a real save does. Pulses are transform and
   opacity; reduced motion shows the finished state with no pulse.
   ════════════════════════════════════════════════════════════════ */

const KIND_META: Record<ConnectionKind, { label: string; tone: string }> = {
  automatic: { label: "Updates automatically", tone: "bg-positive/15 text-positive border-positive/25" },
  conditional: { label: "If it qualifies", tone: "bg-warning/15 text-warning border-warning/25" },
  explicit: { label: "Your choice", tone: "bg-accent/15 text-accent border-accent/25" },
  derived: { label: "Worked out", tone: "bg-accent/15 text-accent border-accent/25" },
  manual: { label: "Your next step", tone: "bg-paper/[0.06] text-paper/65 border-line" },
};

export function Ecosystem({ scene, speed = 1 }: { scene: EcosystemScene; speed?: number }) {
  const reduce = useReducedMotion();
  const SourceIcon = demoIcon(scene.source.icon);
  const rate = speed > 0 ? speed : 1;
  return (
    <div className="mx-auto w-full max-w-5xl">
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,19rem)_minmax(0,1fr)] lg:gap-8">
        {/* The originating entry. */}
        <motion.div
          initial={reduce ? false : { opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 / rate, ease: EASE_OUT }}
          className="lg:sticky lg:top-2"
        >
          <div className="relative overflow-hidden rounded-3xl border border-accent/30 bg-card p-5 shadow-soft">
            <span aria-hidden className="pointer-events-none absolute -right-8 -top-8 h-24 w-24 rounded-full bg-accent/15 blur-2xl" />
            <div className="flex items-center gap-2.5">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-accent/15 text-accent">
                <SourceIcon className="h-5 w-5" aria-hidden />
              </span>
              <p className="text-[0.9rem] font-semibold text-paper">{scene.source.title}</p>
            </div>
            <ul className="mt-3 space-y-1.5">
              {scene.source.lines.map((l) => (
                <li key={l} className="flex items-start gap-2 text-[0.8rem] text-paper/70">
                  <span aria-hidden className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-accent/70" />
                  {l}
                </li>
              ))}
            </ul>
          </div>
        </motion.div>

        {/* The modules it reaches. */}
        <ul className="space-y-2.5">
          {scene.links.map((c, i) => (
            <ConnectionRow key={`${c.module}:${c.after}`} c={c} index={i} reduce={reduce} rate={rate} />
          ))}
        </ul>
      </div>
    </div>
  );
}

function ConnectionRow({ c, index, reduce, rate }: { c: Connection; index: number; reduce: boolean; rate: number }) {
  const Icon = demoIcon(c.icon);
  const meta = KIND_META[c.kind];
  // The connections arrive one by one at the playback speed (lib/walkthroughs/playback.ts).
  const delay = reduce ? 0 : (REVEAL_ROW.first + index * REVEAL_ROW.gap) / rate;
  return (
    <motion.li
      initial={reduce ? false : { opacity: 0, x: 18 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ delay, duration: REVEAL_ROW.duration / rate, ease: EASE_OUT }}
      className="relative overflow-hidden rounded-2xl border border-line bg-card p-3.5 shadow-soft"
    >
      {/* The pulse of light that runs in when the row arrives. */}
      {!reduce && (
        <motion.span
          aria-hidden
          className="pointer-events-none absolute inset-y-0 left-0 w-24 bg-gradient-to-r from-accent/25 to-transparent"
          initial={{ x: "-6rem", opacity: 0 }}
          animate={{ x: ["-6rem", "120%"], opacity: [0, 0.9, 0] }}
          transition={{ delay: delay + REVEAL_ROW.pulseDelay / rate, duration: REVEAL_ROW.pulse / rate, ease: EASE_OUT }}
        />
      )}
      <div className="relative flex items-start gap-3">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-accent/10 text-accent">
          <Icon className="h-4 w-4" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-[0.88rem] font-semibold text-paper">{c.module}</p>
            <span className={cn("rounded-full border px-2 py-0.5 text-[0.62rem] font-semibold", meta.tone)}>{meta.label}</span>
          </div>
          <p className="mt-1 text-[0.8rem] leading-relaxed text-paper/70">{c.detail}</p>
          {c.condition && <p className="mt-0.5 text-[0.74rem] italic text-paper/50">Only {c.condition}.</p>}
          <div className="mt-2 flex flex-wrap items-center gap-2 text-[0.76rem]">
            {c.before && (
              <>
                <span className="rounded-lg bg-paper/[0.05] px-2 py-1 text-paper/55 line-through decoration-paper/30">{c.before}</span>
                <ArrowRight className="h-3.5 w-3.5 text-paper/40" aria-hidden />
              </>
            )}
            <span className="rounded-lg bg-positive/10 px-2 py-1 font-medium text-positive">{c.after}</span>
          </div>
        </div>
      </div>
    </motion.li>
  );
}
