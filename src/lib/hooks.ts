"use client";

import { useEffect, useState, useSyncExternalStore } from "react";

/** True only after the component has mounted on the client. */
export function useMounted(): boolean {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  return mounted;
}

/**
 * A media query, correct from the first client render. For components that
 * only ever mount on the client after hydration (the app shell sits behind the
 * account gate), so the layout never jumps on load. On the server it is false.
 */
export function useMatchMedia(query: string): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const m = window.matchMedia(query);
      m.addEventListener("change", onChange);
      return () => m.removeEventListener("change", onChange);
    },
    () => window.matchMedia(query).matches,
    () => false,
  );
}

/** Tracks a CSS media query. */
export function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = useState(false);
  useEffect(() => {
    const m = window.matchMedia(query);
    const handler = () => setMatches(m.matches);
    handler();
    m.addEventListener("change", handler);
    return () => m.removeEventListener("change", handler);
  }, [query]);
  return matches;
}


import { useCallback, useRef } from "react";
import { toISODate } from "./utils";
import type { ISODate } from "./types";

/* ── Today, kept current ───────────────────────────────────────────
   A page that read `toISODate(new Date())` while drawing kept yesterday's
   date for as long as nothing else redrew it: an app left open overnight,
   or a phone's installed app brought back in the morning, showed
   yesterday's "today" (hours logged, revisions due, the day's habits) until
   something was tapped. One shared clock for the whole app instead: it
   changes only when the calendar day does (at local midnight, or when the
   app comes back on screen on a later day), so the pages that read it
   redraw once a day rather than every minute. */

let currentDay: ISODate | null = null;
const dayListeners = new Set<() => void>();
let midnightTimer: ReturnType<typeof setTimeout> | undefined;

function checkDay(): void {
  const day = toISODate(new Date());
  if (day === currentDay) return;
  currentDay = day;
  dayListeners.forEach((listener) => listener());
}

function scheduleDayCheck(): void {
  clearTimeout(midnightTimer);
  const now = new Date();
  const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 1).getTime();
  // At most an hour at a time: timers drift while a device sleeps, and the
  // clock or time zone can change under them.
  midnightTimer = setTimeout(() => {
    checkDay();
    scheduleDayCheck();
  }, Math.min(Math.max(midnight - now.getTime(), 1_000), 3_600_000));
}

function subscribeDay(listener: () => void): () => void {
  dayListeners.add(listener);
  if (dayListeners.size === 1) {
    currentDay = toISODate(new Date());
    scheduleDayCheck();
    document.addEventListener("visibilitychange", checkDay);
    window.addEventListener("focus", checkDay);
    window.addEventListener("pageshow", checkDay);
  }
  return () => {
    dayListeners.delete(listener);
    if (dayListeners.size) return;
    clearTimeout(midnightTimer);
    document.removeEventListener("visibilitychange", checkDay);
    window.removeEventListener("focus", checkDay);
    window.removeEventListener("pageshow", checkDay);
  };
}

/**
 * Holds the browser tab's title while mounted. Next.js writes the layout's
 * shared title into <title> again once the first page has loaded, after this
 * component's effect, so a plain assignment didn't last; <head> is watched
 * and the page's title put back if anything else writes one there.
 */
export function useDocumentTitle(title: string): void {
  useEffect(() => {
    document.title = title;
    // The whole <head>, in case the <title> element itself is replaced.
    const keep = new MutationObserver(() => {
      if (document.title !== title) document.title = title;
    });
    keep.observe(document.head, { childList: true, characterData: true, subtree: true });
    return () => keep.disconnect();
  }, [title]);
}

/* A page's own title, for a page whose title depends on what it shows (one
   address for many views). The app shell holds the tab's title with
   useDocumentTitle, and two holders would each put theirs back for ever; so
   such a page hands its title to the shell instead, and the shell holds it
   while the page is mounted. */
let pageTitle: string | null = null;
const pageTitleListeners = new Set<() => void>();
const emitPageTitle = () => {
  for (const l of [...pageTitleListeners]) l();
};

/** Names the tab while mounted (the app shell shows it): "Intelligent Preparation · Discover · DoOrDie". */
export function usePageTitle(title: string): void {
  useEffect(() => {
    pageTitle = title;
    emitPageTitle();
    return () => {
      if (pageTitle === title) {
        pageTitle = null;
        emitPageTitle();
      }
    };
  }, [title]);
}

/** The title a mounted page asked for, or null: the shell's own then applies. */
export function usePageTitleOverride(): string | null {
  return useSyncExternalStore(
    (onChange) => {
      pageTitleListeners.add(onChange);
      return () => pageTitleListeners.delete(onChange);
    },
    () => pageTitle,
    () => null,
  );
}

/** Today in the device's calendar (yyyy-mm-dd), updated when the day changes. */
export function useToday(): ISODate {
  return useSyncExternalStore(
    subscribeDay,
    // Nobody listening means nobody has kept it current: read the clock.
    () => (dayListeners.size && currentDay ? currentDay : (currentDay = toISODate(new Date()))),
    () => toISODate(new Date()),
  );
}

/**
 * The current time, refreshed every `intervalMs` and whenever the tab comes
 * back into view, so "now" buttons don't offer a time from an hour ago.
 */
export function useNow(intervalMs = 30_000): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const tick = () => setNow(new Date());
    const id = window.setInterval(tick, intervalMs);
    document.addEventListener("visibilitychange", tick);
    window.addEventListener("focus", tick);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", tick);
      window.removeEventListener("focus", tick);
    };
  }, [intervalMs]);
  return now;
}

/** Measures an element's width, updating on resize. */
export function useMeasure<T extends HTMLElement = HTMLDivElement>(): [
  (node: T | null) => void,
  number,
] {
  const [width, setWidth] = useState(0);
  const observer = useRef<ResizeObserver | null>(null);

  const ref = useCallback((node: T | null) => {
    if (observer.current) {
      observer.current.disconnect();
      observer.current = null;
    }
    if (node) {
      observer.current = new ResizeObserver((entries) => {
        const w = entries[0]?.contentRect.width ?? 0;
        setWidth(w);
      });
      observer.current.observe(node);
      setWidth(node.getBoundingClientRect().width);
    }
  }, []);

  return [ref, width];
}
