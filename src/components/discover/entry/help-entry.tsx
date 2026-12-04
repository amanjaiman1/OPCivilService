"use client";

import { ArrowRight, Sparkles } from "lucide-react";
import { useAccount } from "@/components/account/account-session";
import { AppLink } from "@/components/layout/app-link";
import { briefStatus, entryAction, entryHref, latestFor } from "@/lib/discover/summary";
import { useChronicle } from "@/lib/store";
import { useDiscoverSummary } from "./summary-context";

/* ════════════════════════════════════════════════════════════════
   PROJECT DISCOVER — "What's new in DoOrDie" in Help
   One row at the top of Help & feedback (signed in) and of the demo's
   help: always there while a release is, never held back by anything,
   with a small "New" while the release is new to this viewer. It
   opens the release where the student left off. The team's unread
   answers keep their own mark, unchanged. Help imports it through
   gate.ts, so a build where Discover is off has none of it.
   ════════════════════════════════════════════════════════════════ */

export function WhatsNewHelpEntry({ onOpen }: { onOpen: () => void }) {
  const summary = useDiscoverSummary();
  const { mode } = useAccount();
  const brief = latestFor(summary, mode === "demo" ? "demo" : "student");
  const record = useChronicle((s) => (brief ? s.profile.discover?.[brief.id] : undefined));
  if (!brief) return null;
  const fresh = entryAction(briefStatus(record, brief)).fresh;
  return (
    <AppLink
      href={entryHref(brief, record)}
      onClick={onOpen}
      className="mb-5 flex w-full items-start gap-3 rounded-2xl border border-line px-3 py-2.5 text-left transition-colors hover:border-paper/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/45"
      data-testid="discover-help-entry"
    >
      <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden />
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2">
          <span className="text-sm font-semibold text-paper">What&apos;s new in DoOrDie</span>
          {fresh && (
            <span className="rounded-full bg-accent/15 px-2 py-0.5 text-[0.62rem] font-semibold text-accent" data-testid="discover-help-entry-new">
              New
            </span>
          )}
        </span>
        <span className="mt-0.5 block text-xs leading-relaxed text-paper/60">Explore the latest improvements and discover new ways to prepare.</span>
      </span>
      <ArrowRight className="mt-0.5 h-4 w-4 shrink-0 text-paper/40" aria-hidden />
    </AppLink>
  );
}
