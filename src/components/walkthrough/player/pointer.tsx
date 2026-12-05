"use client";

import { useEffect, useRef, useState } from "react";
import { MousePointer2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { useSandbox } from "./sandbox";

/* ════════════════════════════════════════════════════════════════
   PROJECT LUMEN — the guided pointer and its callout
   A soft virtual pointer that glides to whichever control the sandbox
   marks active, so the eye follows the demonstration, with a short
   callout beside the control saying what's happening ("Polity, 2 more.")
   so the explanation sits next to what it explains. It only ever moves
   over the replica; it never touches the real cursor and dispatches no
   clicks anywhere. It follows the stage as it scrolls, and keeps the
   callout inside the stage, above the control when there's room and
   below it otherwise, so it never covers the label being explained.
   Movement is a CSS transition on transform, at the playback speed;
   with reduced motion it jumps.
   ════════════════════════════════════════════════════════════════ */

/** The glide and the tap pulse at 1×, in seconds; the playback speed scales both. */
const GLIDE_S = 0.55;
const TAP_S = 0.42;

interface Place {
  x: number;
  y: number;
  rect: { left: number; top: number; right: number; bottom: number; width: number };
  stage: { left: number; right: number; top: number; bottom: number };
}

export function GuidedPointer({ stageRef, reduce, speed = 1, say }: { stageRef: React.RefObject<HTMLElement>; reduce: boolean; speed?: number; say?: string }) {
  const active = useSandbox().active;
  const [place, setPlace] = useState<Place | null>(null);
  const [tapping, setTapping] = useState(false);
  const prev = useRef<string | null>(null);
  const rate = speed > 0 ? speed : 1;
  const tapMs = Math.round((TAP_S / rate) * 1000);

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage || !active) {
      setPlace(null);
      return;
    }
    let raf = 0;
    let tapTimer = 0;
    const measure = () => {
      const target = stage.querySelector<HTMLElement>(`[data-demo="${cssEscape(active)}"]`);
      if (!target) return;
      const tr = target.getBoundingClientRect();
      if (tr.width === 0 && tr.height === 0) return;
      const sr = stage.getBoundingClientRect();
      setPlace({
        x: tr.left + Math.min(tr.width * 0.32, 44),
        y: tr.top + Math.min(tr.height * 0.52, 26),
        rect: { left: tr.left, top: tr.top, right: tr.right, bottom: tr.bottom, width: tr.width },
        stage: { left: sr.left, right: sr.right, top: sr.top, bottom: sr.bottom },
      });
    };
    // A changed control needs a frame to lay out; a tap pulse marks the move.
    if (prev.current && prev.current !== active) {
      setTapping(true);
      tapTimer = window.setTimeout(() => setTapping(false), tapMs);
    }
    prev.current = active;
    raf = window.requestAnimationFrame(() => window.requestAnimationFrame(measure));
    const follow = () => measure();
    stage.addEventListener("scroll", follow, { passive: true });
    window.addEventListener("resize", follow);
    const interval = window.setInterval(measure, 250); // settle as the form animates in
    return () => {
      window.cancelAnimationFrame(raf);
      window.clearInterval(interval);
      window.clearTimeout(tapTimer);
      stage.removeEventListener("scroll", follow);
      window.removeEventListener("resize", follow);
    };
  }, [active, stageRef, tapMs]);

  if (!place) return null;
  const visible = place.rect.bottom > place.stage.top && place.rect.top < place.stage.bottom;
  const calloutW = Math.min(260, place.stage.right - place.stage.left - 24);
  const above = place.rect.top - place.stage.top > 64;
  const left = Math.max(place.stage.left + 12, Math.min(place.rect.left, place.stage.right - calloutW - 12));
  return (
    <>
      {say && visible && (
        <div
          aria-hidden
          className="lumen-callout pointer-events-none fixed z-40 rounded-xl px-3 py-1.5 text-[0.78rem] font-semibold leading-snug"
          style={{
            left,
            maxWidth: calloutW,
            top: above ? undefined : Math.min(place.rect.bottom + 10, place.stage.bottom - 40),
            bottom: above ? window.innerHeight - place.rect.top + 10 : undefined,
            transition: reduce ? "none" : `left ${GLIDE_S / rate}s cubic-bezier(0.5, 0, 0.1, 1), top ${GLIDE_S / rate}s cubic-bezier(0.5, 0, 0.1, 1), bottom ${GLIDE_S / rate}s cubic-bezier(0.5, 0, 0.1, 1)`,
          }}
        >
          {say}
        </div>
      )}
      {visible && (
        <div
          aria-hidden
          className="lumen-pointer pointer-events-none fixed left-0 top-0 z-40"
          style={{
            transform: `translate3d(${place.x}px, ${place.y}px, 0)`,
            transition: reduce ? "none" : `transform ${GLIDE_S / rate}s cubic-bezier(0.5, 0, 0.1, 1)`,
          }}
        >
          <span className={cn("lumen-pointer-dot", tapping && !reduce && "lumen-pointer-tap")} style={tapping && !reduce ? { animationDuration: `${tapMs}ms` } : undefined} />
          <MousePointer2 className="relative h-5 w-5 -translate-x-[3px] -translate-y-[2px] fill-paper text-ink drop-shadow" />
        </div>
      )}
    </>
  );
}

function cssEscape(value: string): string {
  return value.replace(/["\\]/g, "\\$&");
}
