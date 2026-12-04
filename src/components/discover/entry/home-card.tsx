"use client";

import { ArrowRight, Sparkles } from "lucide-react";
import { useAccount } from "@/components/account/account-session";
import { AppLink } from "@/components/layout/app-link";
import { Card } from "@/components/ui/card";
import { briefStatus, entryAction, entryHref, latestFor, type DiscoverSummary } from "@/lib/discover/summary";
import { useChronicle } from "@/lib/store";
import { cn } from "@/lib/utils";

/* ════════════════════════════════════════════════════════════════
   PROJECT DISCOVER — Home's card
   "WHAT'S NEW · A new chapter begins." with one button that follows
   where the student is: Explore what's new, Continue exploring, or,
   once explored, a quieter Revisit the update. Drawn with the page from
   the layout's list (no request, no shift), never animated, and only
   for a release this viewer may open: a published one where Discover
   is live, the code catalog's draft (marked Preview) in the owner's
   preview. Nothing here writes anything.
   ════════════════════════════════════════════════════════════════ */

/** The card's height, kept while its code loads so nothing below it moves. */
export const HOME_CARD_MIN = "min-h-[4.75rem]";

export function HomeCard({ summary, className, quietClassName }: { summary: DiscoverSummary; className?: string; quietClassName?: string }) {
  const { mode } = useAccount();
  const viewer = mode === "demo" ? "demo" : "student";
  const brief = latestFor(summary, viewer);
  const record = useChronicle((s) => (brief ? s.profile.discover?.[brief.id] : undefined));
  if (!brief) return null;
  const status = briefStatus(record, brief);
  const action = entryAction(status);
  const href = entryHref(brief, record);
  const preview = summary.source === "preview";
  const headline = brief.kind === "major" ? "A new chapter begins." : brief.title;

  if (action.quiet) {
    return (
      <Card className={cn("flex flex-wrap items-center justify-between gap-3 px-4 py-3", HOME_CARD_MIN, quietClassName ?? className)} data-testid="discover-home-card" data-state={status}>
        <p className="min-w-0 text-[0.82rem] text-paper/65">
          <span className="font-semibold text-paper/80">{brief.title}</span> · explored
          {preview && <PreviewTag />}
        </p>
        <AppLink href={href} className="inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 text-[0.82rem] font-semibold text-accent hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/45" data-testid="discover-home-card-action">
          {action.label} <ArrowRight className="h-3.5 w-3.5" aria-hidden />
        </AppLink>
      </Card>
    );
  }

  return (
    <Card className={cn("relative flex flex-wrap items-center justify-between gap-4 overflow-hidden p-4 sm:px-5", HOME_CARD_MIN, className)} data-testid="discover-home-card" data-state={status}>
      <div className="flex min-w-0 items-center gap-3.5">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-accent/[0.12] text-accent" aria-hidden>
          <Sparkles className="h-[1.1rem] w-[1.1rem]" />
        </span>
        <div className="min-w-0">
          <p className="eyebrow flex flex-wrap items-center gap-y-1">
            What&apos;s new{preview && <PreviewTag />}
          </p>
          <h2 className="mt-0.5 text-[0.98rem] font-semibold leading-snug text-paper">{headline}</h2>
          <p className="mt-0.5 truncate text-[0.78rem] text-paper/60">
            {brief.title} · {brief.subtitle}
          </p>
        </div>
      </div>
      <AppLink
        href={href}
        className="inline-flex min-h-11 max-w-full items-center gap-2 rounded-full bg-accent px-5 py-1.5 text-sm font-semibold text-accent-fg shadow-accent transition hover:brightness-[1.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/45 focus-visible:ring-offset-2 focus-visible:ring-offset-ink"
        data-testid="discover-home-card-action"
      >
        {action.label} <ArrowRight className="h-4 w-4" aria-hidden />
      </AppLink>
    </Card>
  );
}

function PreviewTag() {
  return <span className="ml-2 rounded-full border border-line px-2 py-0.5 align-middle text-[0.62rem] font-semibold normal-case tracking-normal text-paper/60">Preview</span>;
}
