"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowLeft, ArrowRight, Check, Compass, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { hasOpenOverlay, subscribeOverlays } from "@/components/ui/modal";
import type { Guide } from "@/lib/walkthroughs/guide";
import type { WalkthroughMeta } from "@/lib/walkthroughs/registry";

/* ════════════════════════════════════════════════════════════════
   PROJECT LUMEN — Guide me, on the real page
   A light coach over the real page: a soft ring around the next control
   that matters and a short note beside it. It only measures the page.
   It never clicks, types, submits or changes anything, and it covers
   nothing: the ring lets every press through, the page stays usable all
   around, drafts stay exactly as they are. When the person presses the
   control themselves, the guide moves on with them.

   It steps aside when the page changes under it: another dialog opening
   hides it until that dialog closes, and leaving the page ends it (the
   provider does that). Escape, or the close button, ends it at any time.
   ════════════════════════════════════════════════════════════════ */

interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

function findTarget(selector: string): HTMLElement | null {
  for (const part of selector.split(",")) {
    const els = Array.from(document.querySelectorAll<HTMLElement>(part.trim()));
    const shown = els.find((el) => el.getClientRects().length > 0 && !el.closest("[data-lumen]"));
    if (shown) return shown;
  }
  return null;
}

export function GuideCoach({ meta, guide, reduce, onComplete, onClose }: { meta: WalkthroughMeta; guide: Guide; reduce: boolean; onComplete: () => void; onClose: () => void }) {
  const titleId = useId();
  const [index, setIndex] = useState(0);
  const [box, setBox] = useState<Box | null>(null);
  const [missing, setMissing] = useState(false);
  const [suspended, setSuspended] = useState(false);
  const [viewport, setViewport] = useState({ w: 0, h: 0 });
  const bubble = useRef<HTMLDivElement>(null);
  const target = useRef<HTMLElement | null>(null);
  const scrolled = useRef(-1);
  const step = guide.steps[index];
  const last = index === guide.steps.length - 1;

  const next = useCallback(() => {
    if (last) {
      onComplete();
      onClose();
      return;
    }
    setIndex((i) => i + 1);
  }, [last, onComplete, onClose]);

  // Find the step's control, keep the ring on it as the page scrolls or changes, and bring it into view once.
  useEffect(() => {
    setMissing(false);
    let timer = 0;
    let tries = 0;
    const measure = () => {
      const el = findTarget(step.target);
      target.current = el;
      setViewport({ w: window.innerWidth, h: window.innerHeight });
      if (!el) {
        setBox(null);
        if (tries++ > 12) setMissing(true);
        return;
      }
      setMissing(false);
      if (scrolled.current !== index) {
        scrolled.current = index;
        const r0 = el.getBoundingClientRect();
        if (r0.top < 80 || r0.bottom > window.innerHeight - 160) el.scrollIntoView({ block: "center", behavior: reduce ? "auto" : "smooth" });
      }
      const r = el.getBoundingClientRect();
      setBox({ left: r.left, top: r.top, width: r.width, height: r.height });
    };
    measure();
    timer = window.setInterval(measure, 200);
    const onMove = () => measure();
    window.addEventListener("resize", onMove);
    document.addEventListener("scroll", onMove, { passive: true, capture: true });
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("resize", onMove);
      document.removeEventListener("scroll", onMove, { capture: true });
    };
  }, [step.target, index, reduce]);

  // Another dialog over the page: step aside until it closes.
  useEffect(() => {
    const check = () => setSuspended(hasOpenOverlay());
    check();
    return subscribeOverlays(() => window.setTimeout(check, 220));
  }, []);

  // The person pressed the control themselves: move on with them. Their press goes through untouched.
  useEffect(() => {
    if (!step.advanceOnPress) return;
    const onPress = (e: Event) => {
      const el = target.current;
      if (el && e.target instanceof Node && el.contains(e.target)) window.setTimeout(next, 420);
    };
    document.addEventListener("click", onPress, true);
    return () => document.removeEventListener("click", onPress, true);
  }, [step.advanceOnPress, next]);

  // The coach speaks first: focus goes to its note, so a screen reader hears it.
  useEffect(() => {
    const t = window.setTimeout(() => bubble.current?.focus({ preventScroll: true }), 120);
    return () => window.clearTimeout(t);
  }, [index]);

  if (suspended || typeof document === "undefined") return null;

  const phone = viewport.w < 640;
  const pad = 6;
  const ring = box ? { left: box.left - pad, top: box.top - pad, width: box.width + pad * 2, height: box.height + pad * 2 } : null;
  const W = Math.min(340, viewport.w - 24);
  let style: React.CSSProperties;
  if (phone || !ring) {
    const low = ring && ring.top + ring.height > viewport.h * 0.55;
    style = low ? { left: 12, right: 12, top: "calc(env(safe-area-inset-top) + 12px)" } : { left: 12, right: 12, bottom: "calc(var(--bottom-nav-h, 0px) + 12px)" };
  } else {
    const below = ring.top + ring.height + 14;
    const fitsBelow = below + 190 < viewport.h;
    const left = Math.max(12, Math.min(ring.left, viewport.w - W - 12));
    style = fitsBelow ? { left, top: below, width: W } : { left, top: Math.max(12, ring.top - 14 - 190), width: W };
  }

  return createPortal(
    <>
      {ring && (
        <div
          aria-hidden
          className="lumen-coach-ring pointer-events-none fixed left-0 top-0 z-[58]"
          style={{ transform: `translate(${ring.left}px, ${ring.top}px)`, width: ring.width, height: ring.height }}
        />
      )}
      <div
        ref={bubble}
        tabIndex={-1}
        role="dialog"
        aria-modal="false"
        aria-labelledby={titleId}
        data-lumen="guide"
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            e.stopPropagation();
            onClose();
          }
        }}
        className={cn("lumen-coach lumen-panel fixed z-[59] rounded-2xl p-4 shadow-lift focus:outline-none")}
        style={style}
      >
        <div className="flex items-start gap-2.5">
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-accent/10 text-accent">
            <Compass className="h-4 w-4" aria-hidden />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[0.7rem] font-semibold text-paper/55">
              Guide · {meta.title} · {index + 1} of {guide.steps.length}
            </p>
            <h2 id={titleId} className="mt-0.5 text-[1rem] font-semibold leading-snug text-paper">
              {step.title}
            </h2>
          </div>
          <button type="button" onClick={onClose} aria-label="End the guide" className="-mr-1 -mt-1 grid h-9 w-9 shrink-0 place-items-center rounded-full text-paper/55 hover:text-paper focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/45">
            <X className="h-4 w-4" aria-hidden />
          </button>
        </div>
        <p className="mt-2 text-[0.86rem] leading-relaxed text-paper/75" aria-live="polite">
          {missing ? "This part isn't on the screen right now. It may appear once you open something above, or you can skip it." : step.text}
        </p>
        <p className="mt-2 text-[0.72rem] text-paper/55">This guide only points. It doesn&apos;t change anything.</p>
        <div className="mt-3 flex items-center gap-2">
          <button
            type="button"
            onClick={() => setIndex((i) => Math.max(0, i - 1))}
            disabled={index === 0}
            aria-label="Back"
            className="grid h-10 w-10 place-items-center rounded-full border border-line text-paper/70 hover:text-paper disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/45"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden />
          </button>
          <button
            type="button"
            onClick={next}
            className="ml-auto inline-flex min-h-10 items-center gap-1.5 rounded-full bg-accent px-4 text-[0.84rem] font-semibold text-accent-fg shadow-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/45"
            data-testid="lumen-guide-next"
          >
            {last ? (
              <>
                Done <Check className="h-4 w-4" aria-hidden />
              </>
            ) : (
              <>
                {missing ? "Skip" : "Next"} <ArrowRight className="h-4 w-4" aria-hidden />
              </>
            )}
          </button>
        </div>
      </div>
    </>,
    document.body,
  );
}
