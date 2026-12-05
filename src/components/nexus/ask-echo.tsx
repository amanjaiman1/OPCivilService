"use client";

import { Sparkles } from "lucide-react";
import { launchEcho, useEchoAvailable, type EchoLaunchRequest } from "@/lib/echo-launch";
import { cn } from "@/lib/utils";

/* ════════════════════════════════════════════════════════════════
   PROJECT NEXUS — "Ask Echo", from the page you're on
   One quiet button a page can place in its own header. It opens the
   same Echo the dock opens, saying where it was opened from, so Echo
   leads with what fits here (a goal on Goals, a run on My Health, the
   subject on Subject Progress). It shows only while Echo can open, and
   loads none of Echo itself.
   ════════════════════════════════════════════════════════════════ */

export function AskEcho({ from, label = "Ask Echo", className }: { from: EchoLaunchRequest; label?: string; className?: string }) {
  const available = useEchoAvailable();
  if (!available) return null;
  return (
    <button
      type="button"
      onClick={() => launchEcho(from)}
      className={cn(
        "inline-flex min-h-[2.5rem] items-center gap-1.5 rounded-full border border-line bg-card px-3.5 text-[0.82rem] font-semibold text-paper transition-colors hover:border-accent/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/45",
        className,
      )}
      data-testid="ask-echo"
      data-area={from.area}
    >
      <Sparkles className="h-4 w-4 text-accent" aria-hidden />
      {label}
    </button>
  );
}
