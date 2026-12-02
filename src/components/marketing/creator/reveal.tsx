"use client";

import { useEffect } from "react";

/**
 * Plays the Creator page's entrances as each part scrolls into view, once.
 *
 * Everything is in the server-rendered HTML and visible without this: it
 * only runs when JavaScript does, does nothing for a visitor who has asked
 * for reduced motion, and never hides what is already on screen. Before it
 * switches the page into reveal mode (`data-reveal-ready` on the root), it
 * marks every part that is on screen or above it as "static", so nothing
 * the visitor can see flickers. Parts further down are hidden until they
 * arrive, then marked "in", which starts their CSS animations
 * (creator.module.css, "The scroll reveal").
 */
export function RevealOnScroll({ rootId }: { rootId: string }) {
  useEffect(() => {
    const root = document.getElementById(rootId);
    if (!root || typeof IntersectionObserver === "undefined") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const parts = Array.from(root.querySelectorAll<HTMLElement>("[data-reveal]"));
    const fold = window.innerHeight * 0.94;
    const waiting: HTMLElement[] = [];
    for (const el of parts) {
      if (el.getBoundingClientRect().top < fold) el.dataset.shown = "static";
      else waiting.push(el);
    }
    root.dataset.revealReady = "";
    if (!waiting.length) return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          (entry.target as HTMLElement).dataset.shown = "in";
          observer.unobserve(entry.target);
        }
      },
      // Any part of it 8% above the bottom edge: works for parts of any height.
      { rootMargin: "0px 0px -8% 0px", threshold: 0 },
    );
    for (const el of waiting) observer.observe(el);
    return () => observer.disconnect();
  }, [rootId]);

  return null;
}
