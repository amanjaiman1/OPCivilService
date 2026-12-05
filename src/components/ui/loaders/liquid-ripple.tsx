"use client";

import { useEffect, useLayoutEffect, useRef, type CSSProperties } from "react";
import { BrandMark } from "@/components/brand/brand-mark";
import { BRAND_MARK } from "@/lib/brand/assets";
import { cn } from "@/lib/utils";

const useIsoLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

/** When this page's first start-up animation started, on the document's timeline. */
let epoch: number | null = null;

/**
 * Keeps every CSS animation under `ref` on one clock for the whole page: a
 * start-up screen drawn again (a new element) carries on where the last one
 * was instead of starting over. The first one sets the clock: the
 * server-rendered one has been running since its stylesheet arrived, one
 * first drawn here starts now. Layout effect, so it's done before paint.
 */
export function useContinuousTimeline(ref: React.RefObject<HTMLElement | null>) {
  useIsoLayoutEffect(() => {
    const el = ref.current;
    if (!el || typeof el.getAnimations !== "function") return;
    try {
      // None under Reduce motion: everything is still.
      const animations = el.getAnimations({ subtree: true });
      if (!animations.length) return;
      if (epoch === null) {
        const running = animations.find((a) => typeof a.startTime === "number")?.startTime;
        const now = document.timeline?.currentTime;
        epoch = typeof running === "number" ? running : typeof now === "number" ? now : null;
        if (epoch === null) return;
      }
      for (const a of animations) a.startTime = epoch;
    } catch {
      // An older browser: the animation simply starts from the beginning.
    }
  }, []);
}

/**
 * Liquid Ripple (Uiverse.io, Smit-Prajapati, MIT): the wait before any
 * workspace exists. Five glass layers swell to 1.3 and settle every 2s, 0.2s
 * apart, around the DoOrDie emblem, whose crimson orb lights from within at
 * each peak (the emblem itself is never recoloured). Drawn by `loaders.css`
 * and in the server-rendered HTML, so it is moving before any JavaScript has
 * run.
 *
 * A start-up passes through several screens that each show it (the account
 * check, the account loading, this device's records), and each is a new
 * element. Left alone, every new one would start its swell again from
 * nothing, a visible jump. So a new ripple takes up the first one's timing:
 * one continuous ripple, however many screens it crosses. That is the only
 * script here, and the animation runs without it.
 */
export function LiquidRipple({ className }: { className?: string }) {
  const root = useRef<HTMLDivElement>(null);
  useContinuousTimeline(root);

  return (
    <div ref={root} aria-hidden="true" className={cn("fluid-ripple", className)}>
      <div className="fluid-ripple__box">
        <div className="fluid-ripple__logo">
          <span className="fluid-ripple__emblem" style={{ "--brand-orb-x": `${BRAND_MARK.orb.x}%`, "--brand-orb-y": `${BRAND_MARK.orb.y}%` } as CSSProperties}>
            <BrandMark className="h-full w-full" size={32} />
            {/* The orb's light, rising and settling with each swell. */}
            <span className="fluid-ripple__light" />
          </span>
        </div>
      </div>
      <div className="fluid-ripple__box" />
      <div className="fluid-ripple__box" />
      <div className="fluid-ripple__box" />
      <div className="fluid-ripple__box" />
    </div>
  );
}
