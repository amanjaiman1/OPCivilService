"use client";

import { useEffect, useRef, useState } from "react";
import { useMatchMedia } from "@/lib/hooks";

/**
 * ECHO CONTINUITY · LUCID: a figure that changed moves to its new value in 240 ms (ease-out), so the
 * student sees which way it went; the words beside it carry the value for screen readers. The value
 * on screen is the real one the moment the time is up (never later), and at once with reduced motion.
 */
export function useTween(value: number, ms = 240): number {
  const reduce = useMatchMedia("(prefers-reduced-motion: reduce)");
  const [shown, setShown] = useState(value);
  const at = useRef(value);
  useEffect(() => {
    const from = at.current;
    if (reduce || !Number.isFinite(value) || !Number.isFinite(from) || from === value) {
      at.current = value;
      setShown(value);
      return;
    }
    const start = performance.now();
    let frame = 0;
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / ms);
      const v = t >= 1 ? value : from + (value - from) * (1 - Math.pow(1 - t, 3));
      at.current = v;
      setShown(v);
      if (t < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [value, reduce, ms]);
  return shown;
}
