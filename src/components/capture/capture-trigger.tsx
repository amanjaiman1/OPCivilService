"use client";

import { useCapture } from "./capture-provider";
import { cn } from "@/lib/utils";
import type { CaptureTarget } from "@/lib/capture-routing";

/**
 * A page's own way into Daily Capture (Your day), at one of its sections
 * (a goal's "Write today's journal entry", say). The dock's way in is its Crown, which
 * says Add entry, Update today or Continue entry and opens Your day in one
 * press; the command wheel's centre (Add entry) does the same, and Alt+N
 * opens it from anywhere (components/layout/bottom-nav.tsx).
 */
export function CaptureSectionButton({ target, className, children, nested }: {
  target: CaptureTarget;
  nested?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  const capture = useCapture();
  if (!capture.available) return null;
  return (
    <button type="button" aria-haspopup="dialog" onClick={() => capture.open(target, nested)}
      onFocus={capture.prepare} onPointerEnter={capture.prepare}
      className={cn("inline-flex min-h-11 items-center gap-2 rounded-lg text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent", className)}>
      {children}
    </button>
  );
}
