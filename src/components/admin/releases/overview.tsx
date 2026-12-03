"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, BookOpenText, DatabaseZap, Megaphone, Plus, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/misc";
import { useAdminActor } from "@/components/admin/admin-context";
import { AdminHeader, ErrorPanel, LoadingRows, When, actionLabel, actorLine, metadataLine } from "@/components/admin/ui";
import { useAdmin } from "@/lib/platform/client";
import { JOURNEY, presentCount } from "@/lib/discover/studio";
import type { ReleaseInsights, StudioReleaseBrief, StudioReleaseList } from "@/lib/discover/studio-api";
import { cn } from "@/lib/utils";
import { CreateReleaseDialog } from "./create-dialog";
import { LifecycleBadge, prRange } from "./common";

/* Release Studio's workspace: what's published now and how it's being
   explored, what's being prepared, what came before, what needs a look,
   and the latest changes. One primary action: Create a release. */

function Journey() {
  return (
    <ol className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[0.72rem] font-semibold text-paper/55" aria-label="How a release goes">
      {JOURNEY.map((step, i) => (
        <li key={step} className="inline-flex items-center gap-2">
          <span className="rounded-full border border-line px-2.5 py-0.5 text-paper/75">{step}</span>
          {i < JOURNEY.length - 1 && <ArrowRight className="h-3 w-3 text-paper/35" aria-hidden />}
        </li>
      ))}
    </ol>
  );
}

function NotSetUp() {
  return (
    <Card className="mx-auto max-w-2xl p-6 sm:p-8" data-testid="releases-not-set-up">
      <span className="grid h-11 w-11 place-items-center rounded-2xl bg-warning/15 text-warning">
        <DatabaseZap className="h-5 w-5" aria-hidden />
      </span>
      <h2 className="mt-4 text-lg font-semibold tracking-snugg text-paper">Release Studio isn&apos;t set up on this project yet</h2>
      <p className="mt-1.5 text-sm leading-relaxed text-paper/65">
        Its database update hasn&apos;t been applied here, so nothing can be created or published. Phase 04 applies{" "}
        <code className="rounded bg-paper/[0.06] px-1 text-[0.8rem]">supabase/migrations/20261228120000_discover_release_studio.sql</code> in the Supabase SQL Editor, as{" "}
        <code className="rounded bg-paper/[0.06] px-1 text-[0.8rem]">docs/discover/PHASE_04_INTEGRATION_GUIDE.md</code> describes.
      </p>
      <p className="mt-3 text-sm leading-relaxed text-paper/65">Students see nothing of Release Studio meanwhile.</p>
    </Card>
  );
}

function ReleaseRow({ r }: { r: StudioReleaseBrief }) {
  return (
    <li>
      <Link
        href={`/admin/releases/${r.id}`}
        className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-card px-4 py-3 shadow-soft transition hover:border-paper/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/45"
        data-testid={`release-row-${r.key}`}
      >
        <span className="min-w-0">
          <span className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-semibold text-paper">{r.title}</span>
            <LifecycleBadge status={r.status} workingState={r.workingState} />
          </span>
          <span className="mt-0.5 block truncate text-xs text-paper/55">
            {r.name ?? r.subtitle} · pull requests {prRange(r.firstPr, r.lastPr)}
            {r.currentRevision ? ` · revision ${r.currentRevision}` : ""}
          </span>
        </span>
        <span className="text-[0.72rem] text-paper/50">
          {r.status === "published" ? (
            <>
              Published <When at={r.publishedAt} date />
            </>
          ) : r.status === "archived" ? (
            <>
              Archived <When at={r.archivedAt} date />
            </>
          ) : (
            <>
              Edited <When at={r.updatedAt} />
            </>
          )}
        </span>
      </Link>
    </li>
  );
}

function Figures({ id }: { id: string }) {
  const insights = useAdmin<ReleaseInsights>(`releases/${id}/insights`);
  const f = insights.data;
  if (insights.error) return <p className="text-xs text-paper/55">Figures couldn&apos;t be read: {insights.error.message}</p>;
  if (!f) return <p className="text-xs text-paper/50">Counting…</p>;
  if (!f.available) return <p className="text-xs text-paper/55">{f.reason}</p>;
  const cell = (label: string, n: number | null | undefined) => (
    <div className="rounded-xl border border-line px-3 py-2">
      <p className="text-[0.68rem] text-paper/55">{label}</p>
      <p className="tabular text-sm font-semibold text-paper">{n === null || n === undefined ? `fewer than ${f.minimum ?? 5}` : presentCount(n)}</p>
    </div>
  );
  return (
    <div className="space-y-2" data-testid="release-figures">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {cell("Opened it", f.reached)}
        {cell("Explored all of it", f.completed)}
        {cell("Still exploring", f.inProgress)}
        {cell("Dismissed the announcement", f.dismissed)}
      </div>
      <p className="text-[0.7rem] leading-relaxed text-paper/50">
        Counted from students&apos; own synced progress, five or more at a time; staff accounts, the demo and accounts kept in one browser aren&apos;t counted. As of <When at={f.asOf} />.
      </p>
    </div>
  );
}

function warningsOf(list: StudioReleaseList): { id: string; text: string; href: string }[] {
  const out: { id: string; text: string; href: string }[] = [];
  for (const r of list.releases) {
    if (r.status === "published" && r.kind === "major" && !r.popupCampaignId) out.push({ id: `${r.id}-popup`, text: `${r.title} is published without an announcement. Create one from its Publication stage, if students should be told.`, href: `/admin/releases/${r.id}?stage=publication` });
    if (r.status === "published" && r.popup?.status === "draft") out.push({ id: `${r.id}-draft`, text: `${r.title}'s announcement is still a draft in Popup Studio.`, href: `/admin/popups/${r.popup.id}` });
    if (r.status === "archived" && r.popup && (r.popup.status === "published" || r.popup.status === "paused")) out.push({ id: `${r.id}-live`, text: `${r.title} is archived, but its announcement is still ${r.popup.status} in Popup Studio. Students aren't shown it; end it there to tidy up.`, href: `/admin/popups/${r.popup.id}` });
    if (r.workingState === "review") out.push({ id: `${r.id}-review`, text: `${r.title} is waiting for review.`, href: `/admin/releases/${r.id}?stage=publication` });
  }
  return out;
}

export function ReleaseStudioOverview() {
  const { can } = useAdminActor();
  const list = useAdmin<StudioReleaseList>("releases");
  const [creating, setCreating] = useState(false);
  const data = list.data;
  const notSetUp = list.error?.code === "not_migrated";

  const releases = data?.releases ?? [];
  const published = releases.filter((r) => r.status === "published").sort((a, b) => b.lastPr - a.lastPr);
  const current = published[0] ?? null;
  const earlier = published.slice(1);
  const preparing = releases.filter((r) => r.status === "draft" || r.status === "review");
  const archived = releases.filter((r) => r.status === "archived");
  const warnings = data ? warningsOf(data) : [];

  return (
    <div className="space-y-6" data-testid="release-studio">
      <AdminHeader
        icon={BookOpenText}
        title="Release Studio"
        description={
          <>
            Tell students what changed in DoOrDie as a release they can explore, chapter by chapter, and publish it on purpose. Releases go live when you publish them; scheduling isn&apos;t offered.
          </>
        }
        actions={
          can("releases.manage") &&
          !notSetUp && (
            <Button onClick={() => setCreating(true)} disabled={!data} data-testid="release-create-open">
              <Plus className="h-4 w-4" aria-hidden /> Create a release
            </Button>
          )
        }
      />
      <Journey />

      {notSetUp ? (
        <NotSetUp />
      ) : list.error && !data ? (
        <ErrorPanel error={list.error} onRetry={list.reload} />
      ) : !data ? (
        <LoadingRows rows={3} />
      ) : releases.length === 0 ? (
        <EmptyState
          icon={<BookOpenText className="h-5 w-5" aria-hidden />}
          title="No releases yet"
          description={
            data.seeds.length
              ? `${data.seeds.map((s) => s.title).join(", ")} is ready to start from this version's catalog: Create a release, above.`
              : "Import a manifest prepared with the release tools: Create a release, above."
          }
        />
      ) : (
        <div className="grid gap-6 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
          <div className="min-w-0 space-y-6">
            <section aria-labelledby="releases-current">
              <h2 id="releases-current" className="text-sm font-semibold text-paper">
                Published now
              </h2>
              {current ? (
                <Card className="mt-3 space-y-4 p-5" data-testid="release-current">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="flex flex-wrap items-center gap-2">
                        <span className="text-base font-semibold text-paper">{current.title}</span>
                        <LifecycleBadge status={current.status} workingState={current.workingState} />
                      </p>
                      <p className="mt-0.5 text-xs text-paper/60">
                        Revision {current.currentRevision} · published <When at={current.publishedAt} date />
                        {current.revisedAt && current.revisedAt !== current.publishedAt ? (
                          <>
                            {" "}
                            · last revised <When at={current.revisedAt} date />
                          </>
                        ) : null}
                      </p>
                    </div>
                    <Link href={`/admin/releases/${current.id}`} className="inline-flex items-center gap-1 text-sm font-semibold text-accent hover:underline">
                      Open <ArrowRight className="h-4 w-4" aria-hidden />
                    </Link>
                  </div>
                  <p className="flex items-center gap-2 text-xs text-paper/65">
                    <Megaphone className="h-3.5 w-3.5 text-accent" aria-hidden />
                    {current.popup ? (
                      <>
                        Announcement:{" "}
                        <Link href={`/admin/popups/${current.popup.id}`} className="font-semibold text-accent hover:underline">
                          {current.popup.name}
                        </Link>{" "}
                        ({current.popup.state})
                      </>
                    ) : (
                      "No announcement campaign."
                    )}
                  </p>
                  {can("releases.analytics.read") && <Figures id={current.id} />}
                </Card>
              ) : (
                <p className="mt-3 rounded-2xl border border-dashed border-line px-4 py-6 text-center text-sm text-paper/60">Nothing is published. Students see no release.</p>
              )}
            </section>

            {preparing.length > 0 && (
              <section aria-labelledby="releases-preparing">
                <h2 id="releases-preparing" className="text-sm font-semibold text-paper">
                  Drafts and reviews
                </h2>
                <ul className="mt-3 space-y-2">
                  {preparing.map((r) => (
                    <ReleaseRow key={r.id} r={r} />
                  ))}
                </ul>
              </section>
            )}
            {earlier.length > 0 && (
              <section aria-labelledby="releases-earlier">
                <h2 id="releases-earlier" className="text-sm font-semibold text-paper">
                  Earlier releases
                </h2>
                <ul className="mt-3 space-y-2">
                  {earlier.map((r) => (
                    <ReleaseRow key={r.id} r={r} />
                  ))}
                </ul>
              </section>
            )}
            {archived.length > 0 && (
              <section aria-labelledby="releases-archived">
                <h2 id="releases-archived" className="text-sm font-semibold text-paper">
                  Archived
                </h2>
                <ul className="mt-3 space-y-2">
                  {archived.map((r) => (
                    <ReleaseRow key={r.id} r={r} />
                  ))}
                </ul>
              </section>
            )}
          </div>

          <aside className="min-w-0 space-y-6">
            <section aria-labelledby="releases-warnings">
              <h2 id="releases-warnings" className="text-sm font-semibold text-paper">
                Needs a look
              </h2>
              {warnings.length ? (
                <ul className="mt-3 space-y-2" data-testid="release-warnings">
                  {warnings.map((w) => (
                    <li key={w.id}>
                      <Link href={w.href} className="flex items-start gap-2 rounded-xl border border-warning/30 bg-warning/[0.06] px-3 py-2 text-xs leading-relaxed text-paper/80 hover:border-warning/50">
                        <TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warning" aria-hidden /> {w.text}
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-3 text-xs text-paper/55">Nothing waiting.</p>
              )}
            </section>
            <section aria-labelledby="releases-activity">
              <h2 id="releases-activity" className="text-sm font-semibold text-paper">
                Recent changes
              </h2>
              {data.activity.length ? (
                <ol className="mt-3 space-y-2" data-testid="release-activity">
                  {data.activity.slice(0, 12).map((e) => {
                    const meta = metadataLine(e.metadata);
                    return (
                      <li key={e.id} className={cn("rounded-xl border border-line bg-paper/[0.02] px-3 py-2 text-xs")}>
                        <p className="flex flex-wrap items-center gap-x-2">
                          <span className="font-semibold text-paper">{actionLabel(e.action)}</span>
                          <span className="text-paper/50">
                            <When at={e.createdAt} />
                          </span>
                        </p>
                        <p className="mt-0.5 text-paper/60">{actorLine({ actorEmail: e.actorEmail, actorRole: e.actorRole, metadata: e.metadata })}</p>
                        {e.reason && <p className="mt-1 text-paper/75">“{e.reason}”</p>}
                        {meta && <p className="mt-1 text-paper/45">{meta}</p>}
                      </li>
                    );
                  })}
                </ol>
              ) : (
                <p className="mt-3 text-xs text-paper/55">Nothing yet.</p>
              )}
            </section>
          </aside>
        </div>
      )}

      {data && <CreateReleaseDialog open={creating} onClose={() => setCreating(false)} seeds={data.seeds} />}
    </div>
  );
}
