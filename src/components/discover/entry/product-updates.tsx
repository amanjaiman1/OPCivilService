"use client";

import { ArrowRight, Sparkles } from "lucide-react";
import { useAccount } from "@/components/account/account-session";
import { AppLink } from "@/components/layout/app-link";
import { SettingsSection } from "@/components/settings/section";
import type { DiscoverStatus } from "@/lib/discover/progress";
import { briefStatus, entryAction, entryHref, releaseDate, releasesFor, type DiscoverSummary, type ReleaseBrief } from "@/lib/discover/summary";
import { useChronicle } from "@/lib/store";
import { cn } from "@/lib/utils";

/* ════════════════════════════════════════════════════════════════
   PROJECT DISCOVER — Product updates, in Settings
   Every release this account may open: the latest, then the ones
   before it, each with its date, where the student stands, a way to
   pick up or revisit it, and its release notes. Links are each
   release's own address, so they keep working whatever is published
   later. A release describes DoOrDie as it was when it was published:
   its pages mark a feature that has been retired since, rather than
   offering it.
   ════════════════════════════════════════════════════════════════ */

const STATUS_LABEL: Record<DiscoverStatus, string> = { new: "New", started: "In progress", updated: "Updated", completed: "Explored" };

function Dates({ brief }: { brief: ReleaseBrief }) {
  const published = releaseDate(brief.publishedAt);
  const revised = releaseDate(brief.revisedAt);
  if (!published) return null;
  return (
    <span className="tabular">
      Published {published}
      {revised && revised !== published ? ` · updated ${revised}` : ""}
    </span>
  );
}

const linkClass = "inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 text-[0.82rem] font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/45";

/** Whether Settings has a Product updates section for this viewer: a release they may open. */
export function useHasProductUpdates(summary: DiscoverSummary | null): boolean {
  const { mode } = useAccount();
  return releasesFor(summary, mode === "demo" ? "demo" : "student").length > 0;
}

export function ProductUpdates({ summary }: { summary: DiscoverSummary }) {
  const { mode } = useAccount();
  const releases = releasesFor(summary, mode === "demo" ? "demo" : "student");
  const records = useChronicle((s) => s.profile.discover);
  if (!releases.length) return null;
  const [latest, ...previous] = releases;
  const latestStatus = briefStatus(records?.[latest.id], latest);
  const action = entryAction(latestStatus);
  const preview = summary.source === "preview";
  return (
    <SettingsSection
      id="updates"
      icon={Sparkles}
      title="Product updates"
      description="What changed in DoOrDie, release by release. Each one opens where you left off."
    >
      <div className="space-y-4" data-testid="discover-product-updates">
        <article className="rounded-2xl border border-line bg-paper/[0.02] p-4" aria-labelledby="updates-latest-title" data-release={latest.id} data-state={latestStatus}>
          <p className="eyebrow">
            Latest{preview && <span className="ml-2 rounded-full border border-line px-2 py-0.5 text-[0.62rem] font-semibold normal-case tracking-normal text-paper/60">Preview</span>}
          </p>
          <h3 id="updates-latest-title" className="mt-1 text-[0.98rem] font-semibold text-paper">
            {latest.title}
          </h3>
          <p className="mt-0.5 text-[0.82rem] text-paper/65">{latest.subtitle}</p>
          <p className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[0.74rem] text-paper/55">
            <Dates brief={latest} />
            <span className={cn(latestStatus === "completed" ? "text-positive" : "text-accent")} data-testid="discover-updates-status">
              {STATUS_LABEL[latestStatus]}
            </span>
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <AppLink href={entryHref(latest, records?.[latest.id])} className={cn(linkClass, "bg-accent px-4 text-accent-fg")} data-testid="discover-updates-action">
              {action.label} <ArrowRight className="h-3.5 w-3.5" aria-hidden />
            </AppLink>
            <AppLink href={`/discover/${latest.id}/all-changes`} className={cn(linkClass, "border border-line text-paper")} data-testid="discover-updates-notes">
              Release notes
            </AppLink>
          </div>
        </article>

        {previous.length > 0 && (
          <section aria-labelledby="updates-previous-title">
            <h3 id="updates-previous-title" className="text-sm font-semibold text-paper">
              Earlier releases
            </h3>
            <ul className="mt-2 divide-y divide-line rounded-2xl border border-line">
              {previous.map((b) => {
                const status = briefStatus(records?.[b.id], b);
                return (
                  <li key={b.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3" data-release={b.id} data-state={status}>
                    <div className="min-w-0">
                      <p className="text-[0.88rem] font-semibold text-paper">{b.title}</p>
                      <p className="text-[0.74rem] text-paper/55">
                        <Dates brief={b} /> · {STATUS_LABEL[status]}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-1">
                      <AppLink href={entryHref(b, records?.[b.id])} className={cn(linkClass, "text-accent")}>
                        {status === "completed" ? "Revisit" : status === "new" ? "Explore" : "Continue"}
                      </AppLink>
                      <AppLink href={`/discover/${b.id}/all-changes`} className={cn(linkClass, "text-paper/70")}>
                        Release notes
                      </AppLink>
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        )}

        <p className="text-[0.74rem] leading-relaxed text-paper/50">
          Each release describes DoOrDie as it was when it was published. Where a feature has changed or been retired since, its page says so.
        </p>
      </div>
    </SettingsSection>
  );
}
