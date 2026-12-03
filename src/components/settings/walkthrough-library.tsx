"use client";

import { ArrowRight, Check } from "lucide-react";
import { useRouter } from "next/navigation";
import { useChronicle } from "@/lib/store";
import { beginRouteTransition } from "@/components/layout/route-transition";
import { HtfMark } from "@/components/walkthrough/htf-glyph";
import { useWalkthrough } from "@/components/walkthrough/walkthrough-context";
import { WALKTHROUGHS } from "@/lib/walkthroughs/registry";
import { walkthroughStatus } from "@/lib/walkthroughs/progress";
import { cn } from "@/lib/utils";

/* ════════════════════════════════════════════════════════════════
   INTERACTIVE WALKTHROUGHS — the library in Settings
   Every walkthrough in one place, so a person can replay any of them.
   Each one plays where it belongs, so the How to fill button on a page always
   opens the same thing; from here, a walkthrough whose page differs
   from the current one takes you there first.
   ════════════════════════════════════════════════════════════════ */

export function WalkthroughLibrary() {
  const router = useRouter();
  const { open } = useWalkthrough();
  const records = useChronicle((s) => s.profile.walkthroughs);

  const items = WALKTHROUGHS;
  const done = items.filter((w) => walkthroughStatus(records?.[w.id], w.version) === "completed").length;

  return (
    <div className="space-y-4">
      <p className="text-sm text-paper/65">
        {done} of {items.length} watched. Replay any of them, or use the <span className="font-medium text-paper">How to fill</span> button beside each page&apos;s title.
      </p>
      <ul className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        {items.map((w) => {
          const status = walkthroughStatus(records?.[w.id], w.version);
          const watched = status === "completed";
          const Icon = w.icon;
          const route = w.routes[0]?.path;
          const launch = () => {
            // A walkthrough tied to a page plays there, so its How to fill button and
            // this always open the same thing; one without a page (Help,
            // reviews) plays in place, since its demonstration is self-contained.
            if (!route || (typeof window !== "undefined" && window.location.pathname === route)) {
              open(w.id);
            } else {
              beginRouteTransition(route);
              router.push(route);
            }
          };
          return (
            <li key={w.id}>
              <button
                type="button"
                onClick={launch}
                className="group flex w-full items-center gap-3 rounded-2xl border border-line bg-card p-3.5 text-left shadow-soft transition-transform duration-200 hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/45"
              >
                <span className={cn("grid h-10 w-10 shrink-0 place-items-center rounded-xl", watched ? "bg-positive/15 text-positive" : "bg-accent/10 text-accent")}>
                  {watched ? <Check className="h-5 w-5" aria-hidden /> : <Icon className="h-5 w-5" aria-hidden />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2">
                    <span className="truncate text-[0.9rem] font-semibold text-paper">{w.title}</span>
                    {!watched && status !== "new" && <span className="rounded-full bg-accent/15 px-2 py-0.5 text-[0.62rem] font-semibold text-accent">{status === "updated" ? "Updated" : status === "postponed" ? "Saved" : "Started"}</span>}
                  </span>
                  <span className="mt-0.5 line-clamp-2 text-[0.76rem] text-paper/55 sm:block sm:truncate">{w.purpose}</span>
                </span>
                <ArrowRight className="h-4 w-4 shrink-0 text-paper/35 transition-all group-hover:translate-x-0.5 group-hover:text-accent" aria-hidden />
              </button>
            </li>
          );
        })}
      </ul>
      <p className="flex items-start gap-2 text-[0.78rem] leading-relaxed text-paper/55">
        <HtfMark className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent" />
        Each walkthrough shows the real form filling itself in, a simulated save, and where the entry flows. Nothing it shows is ever saved to your records.
      </p>
    </div>
  );
}
