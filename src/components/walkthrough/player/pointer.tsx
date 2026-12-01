"use client";

import { useEffect, useRef, useState } from "react";
import { MousePointer2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { useSandbox } from "./sandbox";

/* ════════════════════════════════════════════════════════════════
   INTERACTIVE WALKTHROUGHS — the guided pointer
   A soft virtual pointer that glides to whichever control the sandbox
   marks active, so the eye follows the demonstration. It only ever
   moves over the replica; it never touches the real operating-system
   cursor and dispatches no clicks into any form. It is positioned in
   viewport space (the player is a full-screen portal) from the target's
   own rectangle, and follows the stage as it scrolls, so it stays on
   the control even when the camera moves. Movement is a CSS transition
   on transform; with reduced motion it jumps.
   ════════════════════════════════════════════════════════════════ */

export function GuidedPointer({ stageRef, reduce }: { stageRef: React.RefObject<HTMLElement>; reduce: boolean }) {
  const active = useSandbox().active;
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);
  const [tapping, setTapping] = useState(false);
  const prev = useRef<string | null>(null);

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage || !active) {
      setPos(null);
      return;
    }
    let raf = 0;
    const place = () => {
      const target = stage.querySelector<HTMLElement>(`[data-demo="${cssEscape(active)}"]`);
      if (!target) return;
      const tr = target.getBoundingClientRect();
      if (tr.width === 0 && tr.height === 0) return;
      const x = tr.left + Math.min(tr.width * 0.32, 44);
      const y = tr.top + Math.min(tr.height * 0.52, 26);
      setPos({ x, y });
    };
    // A changed scene needs a frame to lay out; a tap pulse marks the move.
    if (prev.current && prev.current !== active) {
      setTapping(true);
      window.setTimeout(() => setTapping(false), 420);
    }
    prev.current = active;
    raf = window.requestAnimationFrame(() => window.requestAnimationFrame(place));
    const follow = () => place();
    stage.addEventListener("scroll", follow, { passive: true });
    window.addEventListener("resize", follow);
    const interval = window.setInterval(place, 250); // settle as the form animates in
    return () => {
      window.cancelAnimationFrame(raf);
      window.clearInterval(interval);
      stage.removeEventListener("scroll", follow);
      window.removeEventListener("resize", follow);
    };
  }, [active, stageRef]);

  if (!pos) return null;
  return (
    <div
      aria-hidden
      className="walk-pointer pointer-events-none fixed left-0 top-0 z-40"
      style={{
        transform: `translate3d(${pos.x}px, ${pos.y}px, 0)`,
        transition: reduce ? "none" : "transform 0.55s cubic-bezier(0.5, 0, 0.1, 1)",
      }}
    >
      <span className={cn("walk-pointer-dot", tapping && !reduce && "walk-pointer-tap")} />
      <MousePointer2 className="relative h-5 w-5 -translate-x-[3px] -translate-y-[2px] fill-paper text-ink drop-shadow" />
    </div>
  );
}

function cssEscape(value: string): string {
  return value.replace(/["\\]/g, "\\$&");
}
