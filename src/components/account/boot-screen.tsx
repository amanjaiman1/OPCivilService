"use client";

import { useEffect, useLayoutEffect } from "react";
import { LiquidRipple } from "@/components/ui/loaders";
import { BrandMark } from "@/components/brand/brand-mark";
import { cn } from "@/lib/utils";

/** The backdrop every full-screen state sits on, matching the app shell. */
export function FullScreen({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "relative grid min-h-[100dvh] place-items-center overflow-hidden px-5 py-10",
        className,
      )}
    >
      <div aria-hidden className="app-backdrop pointer-events-none fixed inset-0 -z-10" />
      {children}
    </div>
  );
}

const useIsoLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;
/** The words on the start-up screen showing now, kept while one hands over to the next (client only). */
let carried: string | undefined;
let showing = 0;

/**
 * A wait with nothing to show yet: the account check, an account loading,
 * this device's records, the Admin Center's first check. The Liquid Ripple,
 * the name and the tagline, and what's happening when there's something
 * true to say ("Loading your chronicle…").
 *
 * It is in the server-rendered HTML of every app page, so a cold start
 * shows it, moving, before any JavaScript has run, and it goes the moment
 * the workspace can render: nothing waits for a cycle to finish. The
 * screens after the first carry straight on, ripple and words. `delay`
 * holds it back 200ms, for a check that is usually over in a moment (the
 * sign-in page's), so a quick one shows nothing. The line for the message
 * is kept even when empty, so a message arriving moves nothing.
 */
export function BootScreen({ label, delay }: { label?: string; delay?: boolean }) {
  // The ripple keeps one clock across these screens itself (LiquidRipple).
  // The screen's own 200ms hold (`delay`) is its own, so every sign-in
  // page's check gets it, not only a tab's first.
  // One start-up crosses several of these screens; one without words of its
  // own keeps the last one's ("Loading your chronicle…") for its moment,
  // rather than blanking the line for a frame.
  const text = label ?? carried;
  useIsoLayoutEffect(() => {
    showing++;
    return () => {
      showing--;
      queueMicrotask(() => {
        if (showing === 0) carried = undefined;
      });
    };
  }, []);
  useIsoLayoutEffect(() => {
    if (label) carried = label;
  }, [label]);
  return (
    <FullScreen>
      <div className="fluid-boot" data-delay={delay ? "" : undefined}>
        <LiquidRipple />
        <p className="font-brand text-[1.7rem] font-bold leading-none tracking-[-0.03em] text-paper sm:text-[1.9rem]">DoOrDie</p>
        {/* The left padding balances the letter-spacing after the last letter. */}
        <p className="mt-3 pl-[0.3em] text-[0.7rem] font-semibold uppercase tracking-[0.3em] text-paper/60">Make every day count</p>
        <p role="status" className="mt-6 min-h-5 text-sm leading-5 text-paper/60">
          {text ?? <span className="sr-only">Loading DoOrDie</span>}
        </p>
      </div>
    </FullScreen>
  );
}

/** A blocking state that needs the student's attention, with a way forward. */
export function StatusScreen({
  icon: Icon,
  title,
  body,
  children,
}: {
  icon?: React.ElementType;
  title: string;
  body?: React.ReactNode;
  children?: React.ReactNode;
}) {
  return (
    <FullScreen>
      <div className="w-full max-w-md rounded-3xl border border-line bg-card p-7 text-center shadow-lift">
        {Icon ? (
          <span className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-accent/[0.12] text-accent">
            <Icon className="h-5 w-5" />
          </span>
        ) : (
          <BrandMark className="mx-auto h-9 w-9" size={36} />
        )}
        <h1 className="mt-4 font-display text-xl font-bold tracking-tightest text-paper">{title}</h1>
        {body && <div className="mt-2 text-sm leading-relaxed text-paper/60">{body}</div>}
        {children && <div className="mt-6 flex flex-col gap-2.5">{children}</div>}
      </div>
    </FullScreen>
  );
}
