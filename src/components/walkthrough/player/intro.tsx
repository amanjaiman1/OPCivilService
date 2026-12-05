"use client";

import { useEffect, useId, useRef } from "react";
import { Clock3, Hand, PlayCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { durationLabel, type WalkthroughMeta } from "@/lib/walkthroughs/registry";
import type { LessonIntro } from "@/lib/walkthroughs/lumen";
import { Motif } from "./motifs";
import { CloseButton, LessonFrame, OfferFrame, useLessonKeys } from "./shell";

/* ════════════════════════════════════════════════════════════════
   PROJECT LUMEN — a lesson's introduction
   Purpose before instructions: the feature's own picture, one line on
   why it exists in a student's words, an honest duration, and two ways
   in — Show me (a short demonstration) or Let me try (do it yourself on
   example records). Maybe later is always one tap away. Nothing is
   written by opening it.
   ════════════════════════════════════════════════════════════════ */

export function Intro({
  meta,
  intro,
  offer,
  resume,
  reduce,
  onShow,
  onTry,
  onLater,
}: {
  meta: WalkthroughMeta;
  intro: LessonIntro;
  /** Offered by itself on first use: a card beside the page rather than a dialog over it. */
  offer: boolean;
  /** A chapter to continue from. */
  resume: number;
  reduce: boolean;
  onShow: () => void;
  onTry: () => void;
  onLater: () => void;
}) {
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const first = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (offer) return;
    const t = window.setTimeout(() => first.current?.focus({ preventScroll: true }), 80);
    return () => window.clearTimeout(t);
  }, [offer]);

  const Icon = meta.icon;
  const body = (
    <div className={cn("relative flex flex-col", offer ? "p-4" : "p-5 sm:p-6")} data-testid="lumen-intro">
      {/* Offered by itself on a phone, the card stays compact: the words and the choices, without the picture. */}
      <div className={cn("relative overflow-hidden rounded-[1.35rem] border border-line bg-card/60", offer ? "hidden px-6 py-2 sm:block" : "px-6 py-4 sm:px-8")}>
        <Motif id={intro.motif} play={!reduce} className={cn("mx-auto", offer ? "max-w-[13rem]" : "max-w-[17rem]")} />
        {!offer && <CloseButton onClick={onLater} label="Close" className="absolute right-2.5 top-2.5" />}
      </div>
      <p className={cn("flex items-center gap-2 text-[0.76rem] font-semibold text-paper/65", offer ? "sm:mt-4" : "mt-4")}>
        <span className="grid h-6 w-6 place-items-center rounded-lg bg-accent/10 text-accent">
          <Icon className="h-3.5 w-3.5" aria-hidden />
        </span>
        {meta.title}
      </p>
      <h2 id={id} className={cn("mt-1.5 text-balance font-display font-bold leading-tight tracking-tightest text-paper", offer ? "text-[1.2rem]" : "text-[1.5rem] sm:text-[1.65rem]")}>
        {intro.headline}
      </h2>
      <p className={cn("mt-1.5 text-pretty leading-relaxed text-paper/75", offer ? "text-[0.86rem]" : "text-[0.95rem]")}>{intro.line}</p>
      <p className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-[0.76rem] font-medium text-paper/60">
        <span className="inline-flex items-center gap-1.5">
          <Clock3 className="h-3.5 w-3.5" aria-hidden /> {durationLabel(meta.seconds)}
        </span>
        <span>On example records. Nothing is saved.</span>
      </p>
      <div className={cn("mt-5 grid gap-2", offer ? "grid-cols-2" : "grid-cols-1 min-[400px]:grid-cols-2")}>
        <Button ref={first} size={offer ? "md" : "lg"} onClick={onShow} className="min-h-11 w-full" data-testid="lumen-show">
          <PlayCircle className="h-4 w-4" aria-hidden />
          {resume > 0 ? "Continue" : "Show me"}
        </Button>
        <Button size={offer ? "md" : "lg"} variant="ghost" onClick={onTry} className="min-h-11 w-full" data-testid="lumen-try">
          <Hand className="h-4 w-4" aria-hidden /> Let me try
        </Button>
      </div>
      <button
        type="button"
        onClick={onLater}
        className="mx-auto mt-2.5 inline-flex min-h-10 items-center gap-1 rounded-full px-3 text-[0.82rem] font-semibold text-paper/65 hover:text-paper focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/45"
      >
        Maybe later
      </button>
    </div>
  );

  if (offer) return <OfferFrame label={`New: ${meta.title} lesson`} describedBy={id}>{body}</OfferFrame>;
  return <DialogIntro id={id} label={`${meta.title} lesson`} root={root} onLater={onLater}>{body}</DialogIntro>;
}

function DialogIntro({ id, label, root, onLater, children }: { id: string; label: string; root: React.RefObject<HTMLDivElement>; onLater: () => void; children: React.ReactNode }) {
  useLessonKeys({ close: onLater });
  return (
    <LessonFrame size="compact" label={label} describedBy={id} onDismiss={onLater} rootRef={root}>
      <div className="no-scrollbar min-h-0 overflow-y-auto">{children}</div>
    </LessonFrame>
  );
}
