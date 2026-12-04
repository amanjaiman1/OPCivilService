"use client";

import Link from "next/link";
import { ArrowRight, BookOpenText, DatabaseZap, FilePlus2, Megaphone, PencilRuler, Sparkles, TriangleAlert, Wand2 } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Disclosure } from "@/components/ui/misc";
import { useAdminActor } from "@/components/admin/admin-context";
import { AdminHeader, ErrorPanel, LoadingRows, When, actionLabel, actorLine, metadataLine } from "@/components/admin/ui";
import { useAdmin } from "@/lib/platform/client";
import type { StudioReleaseBrief, StudioReleaseList } from "@/lib/discover/studio-api";
import { cn } from "@/lib/utils";
import { LifecycleBadge, prRange } from "./common";
import { AnnouncementPill, Figures, LinkButton, campaignState } from "./one-ui";

/* Release Studio's home (Discover ONE). It answers four questions before
   anything else: what is published, whether a draft needs attention,
   whether the announcement is active, and how to create the next release.
   Everything technical waits under Advanced management. One primary
   action: Create a release. */

function NotSetUp() {
  return (
    <Card className="mx-auto max-w-2xl p-6 sm:p-8" data-testid="releases-not-set-up">
      <span className="grid h-11 w-11 place-items-center rounded-2xl bg-warning/15 text-warning">
        <DatabaseZap className="h-5 w-5" aria-hidden />
      </span>
      <h2 className="mt-4 text-lg font-semibold tracking-snugg text-paper">Release Studio isn&apos;t set up on this project yet</h2>
      <p className="mt-1.5 text-sm leading-relaxed text-paper/65">
        Its database update hasn&apos;t been applied here, so nothing can be created or published. Apply{" "}
        <code className="rounded bg-paper/[0.06] px-1 text-[0.8rem]">supabase/migrations/20261228120000_discover_release_studio.sql</code> in the Supabase SQL Editor, as{" "}
        <code className="rounded bg-paper/[0.06] px-1 text-[0.8rem]">docs/discover/OWNER_DEPLOYMENT_GUIDE.md</code> describes.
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
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-2">
            <span className="min-w-0 break-words text-sm font-semibold text-paper">{r.title}</span>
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

function warningsOf(list: StudioReleaseList): { id: string; text: string; href: string }[] {
  const out: { id: string; text: string; href: string }[] = [];
  for (const r of list.releases) {
    if (r.status === "published" && r.kind === "major" && !r.popupCampaignId) out.push({ id: `${r.id}-popup`, text: `${r.title} is published without an announcement. Announce it from its page, if students should be told.`, href: `/admin/releases/${r.id}?view=manage#announcement` });
    if (r.status === "published" && r.popup?.status === "draft") out.push({ id: `${r.id}-draft`, text: `${r.title}'s announcement is ready but not active yet.`, href: `/admin/releases/${r.id}?view=manage#announcement` });
    if (r.status === "archived" && r.popup && (r.popup.status === "published" || r.popup.status === "paused")) out.push({ id: `${r.id}-live`, text: `${r.title} is archived, but its announcement is still ${r.popup.status} in Popup Studio. Students aren't shown it; end it to tidy up.`, href: `/admin/releases/${r.id}?view=manage#announcement` });
    if (r.workingState === "review") out.push({ id: `${r.id}-review`, text: `${r.title} is waiting for review.`, href: `/admin/releases/${r.id}` });
  }
  return out;
}

/** One of the four answers at the top: a label, the answer, and where to act. */
function Answer({ icon: Icon, label, children, href, testId }: { icon: React.ElementType; label: string; children: React.ReactNode; href?: string; testId?: string }) {
  const body = (
    <>
      <span className="flex items-center gap-2 text-[0.7rem] font-semibold uppercase tracking-[0.12em] text-paper/50">
        <Icon className="h-3.5 w-3.5 text-accent" aria-hidden /> {label}
      </span>
      <span className="mt-1.5 block min-w-0 text-sm font-semibold leading-snug text-paper">{children}</span>
    </>
  );
  const box = "block min-w-0 rounded-2xl border border-line bg-card px-4 py-3.5 shadow-soft";
  return href ? (
    <Link href={href} className={cn(box, "transition hover:border-paper/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/45")} data-testid={testId}>
      {body}
    </Link>
  ) : (
    <div className={box} data-testid={testId}>
      {body}
    </div>
  );
}

export function ReleaseStudioOverview() {
  const { can } = useAdminActor();
  const list = useAdmin<StudioReleaseList>("releases");
  const data = list.data;
  const notSetUp = list.error?.code === "not_migrated";

  const releases = data?.releases ?? [];
  const published = releases.filter((r) => r.status === "published").sort((a, b) => b.lastPr - a.lastPr);
  const current = published[0] ?? null;
  const earlier = published.slice(1);
  const preparing = releases.filter((r) => r.status === "draft" || r.status === "review" || (r.status === "published" && r.workingState === "review"));
  const drafts = releases.filter((r) => r.status === "draft" || r.status === "review");
  const archived = releases.filter((r) => r.status === "archived");
  const warnings = data ? warningsOf(data) : [];
  const announcement = current ? campaignState(current.popup) : "none";
  const nextFrom = releases.length ? Math.max(...releases.map((r) => r.lastPr)) + 1 : null;

  return (
    <div className="space-y-7" data-testid="release-studio">
      <AdminHeader
        icon={BookOpenText}
        title="Release Studio"
        description={<>Two ways to create. One place to manage. Tell students what changed in DoOrDie as a release they can explore, and publish it when you&apos;re ready.</>}
        actions={
          can("releases.manage") &&
          !notSetUp &&
          data && (
            <span className="flex flex-wrap gap-2">
              <LinkButton href="/admin/releases/prepare" variant="ghost" testId="release-prepare-open">
                <Wand2 className="h-4 w-4" aria-hidden /> Prepare with AI
              </LinkButton>
              <LinkButton href="/admin/releases/new" variant="primary" testId="release-create-open">
                <FilePlus2 className="h-4 w-4" aria-hidden /> Create a release
              </LinkButton>
            </span>
          )
        }
      />

      {notSetUp ? (
        <NotSetUp />
      ) : list.error && !data ? (
        <ErrorPanel error={list.error} onRetry={list.reload} />
      ) : !data ? (
        <LoadingRows rows={3} />
      ) : (
        <>
          <section aria-label="At a glance" className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4" data-testid="release-glance">
            <Answer icon={Sparkles} label="Published now" href={current ? `/admin/releases/${current.id}` : undefined} testId="glance-published">
              {current ? (
                <>
                  {current.title} <span className="font-normal text-paper/55">· revision {current.currentRevision}</span>
                </>
              ) : (
                <span className="text-paper/70">Nothing yet. Students see no release.</span>
              )}
            </Answer>
            <Answer icon={PencilRuler} label="Drafts" href={drafts[0] ? `/admin/releases/${drafts[0].id}` : undefined} testId="glance-drafts">
              {drafts.length ? `${drafts.length} in progress${drafts.some((d) => d.workingState === "review") ? ", one waiting for review" : ""}` : <span className="text-paper/70">None waiting</span>}
            </Answer>
            <Answer icon={Megaphone} label="Announcement" href={current ? `/admin/releases/${current.id}?view=manage#announcement` : undefined} testId="glance-announcement">
              {current ? <AnnouncementPill state={announcement} testId="glance-announcement-state" /> : <span className="text-paper/70">Nothing to announce yet</span>}
            </Answer>
            <Answer icon={FilePlus2} label="Your next release" href={can("releases.manage") ? "/admin/releases/new" : undefined} testId="glance-next">
              {nextFrom ? `From pull request #${nextFrom}: Create a release` : "Create a release, or prepare one with AI"}
            </Answer>
          </section>

          <div className="grid gap-7 xl:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
            <div className="min-w-0 space-y-7">
              <section aria-labelledby="releases-current">
                <h2 id="releases-current" className="text-sm font-semibold text-paper">
                  Current release
                </h2>
                {current ? (
                  <Card className="mt-3 space-y-4 p-5" data-testid="release-current">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0 grow basis-64">
                        <p className="flex flex-wrap items-center gap-2">
                          <span className="break-words text-lg font-semibold tracking-snugg text-paper">{current.title}</span>
                          <LifecycleBadge status={current.status} workingState={current.workingState} />
                        </p>
                        <p className="mt-0.5 text-xs text-paper/60">
                          {current.subtitle} · revision {current.currentRevision} · published <When at={current.publishedAt} date />
                        </p>
                      </div>
                      <span className="flex flex-wrap gap-2">
                        <LinkButton href={`/discover/${current.slug}`} size="sm" external>
                          View release
                        </LinkButton>
                        <LinkButton href={`/admin/releases/${current.id}`} size="sm" variant="primary" testId="release-current-manage">
                          Manage <ArrowRight className="h-3.5 w-3.5" aria-hidden />
                        </LinkButton>
                      </span>
                    </div>
                    <p className="flex flex-wrap items-center gap-2 text-xs text-paper/65">
                      <Megaphone className="h-3.5 w-3.5 text-accent" aria-hidden /> Announcement <AnnouncementPill state={announcement} />
                      {current.popup && <span className="text-paper/50">{current.popup.name}</span>}
                    </p>
                    {can("releases.analytics.read") && <Figures id={current.id} />}
                  </Card>
                ) : (
                  <div className="mt-3 rounded-2xl border border-dashed border-line px-5 py-8 text-center">
                    <p className="text-sm font-semibold text-paper">Nothing is published</p>
                    <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-paper/60">Students see no release until you publish one. Create it with a prepared package, or design every part yourself.</p>
                  </div>
                )}
              </section>

              {warnings.length > 0 && (
                <section aria-labelledby="releases-warnings">
                  <h2 id="releases-warnings" className="text-sm font-semibold text-paper">
                    Needs your attention
                  </h2>
                  <ul className="mt-3 space-y-2" data-testid="release-warnings">
                    {warnings.map((w) => (
                      <li key={w.id}>
                        <Link href={w.href} className="flex items-start gap-2 rounded-xl border border-warning/30 bg-warning/[0.06] px-3 py-2 text-xs leading-relaxed text-paper/80 hover:border-warning/50">
                          <TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warning" aria-hidden /> {w.text}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              <section aria-labelledby="releases-preparing">
                <h2 id="releases-preparing" className="text-sm font-semibold text-paper">
                  Continue a draft
                </h2>
                {preparing.length ? (
                  <ul className="mt-3 space-y-2">
                    {preparing.map((r) => (
                      <ReleaseRow key={r.id} r={r} />
                    ))}
                  </ul>
                ) : (
                  <p className="mt-3 text-xs text-paper/55">No drafts. Your next release starts with Create a release.</p>
                )}
              </section>

              {(earlier.length > 0 || archived.length > 0) && (
                <section aria-labelledby="releases-earlier">
                  <h2 id="releases-earlier" className="text-sm font-semibold text-paper">
                    Previous releases
                  </h2>
                  <ul className="mt-3 space-y-2">
                    {[...earlier, ...archived].map((r) => (
                      <ReleaseRow key={r.id} r={r} />
                    ))}
                  </ul>
                </section>
              )}
            </div>

            <aside className="min-w-0 space-y-4">
              <Card className="space-y-3 p-5">
                <p className="text-sm font-semibold text-paper">Two ways to create</p>
                <p className="text-xs leading-relaxed text-paper/65">
                  <b className="text-paper">Express Studio</b>: upload a prepared package, preview it, publish. <b className="text-paper">Creative Studio</b>: design every chapter yourself. Both work on the same release, so you can move between them at any time.
                </p>
                <Link href="/admin/releases/prepare" className="inline-flex items-center gap-1 text-xs font-semibold text-accent hover:underline">
                  Prepare a package with AI <ArrowRight className="h-3.5 w-3.5" aria-hidden />
                </Link>
              </Card>
              <Disclosure summary="Advanced management" className="rounded-2xl border border-line bg-card px-4 py-1 shadow-soft">
                <div className="space-y-4 pb-3">
                  <section aria-labelledby="releases-activity">
                    <h3 id="releases-activity" className="text-xs font-semibold text-paper">
                      Recent changes
                    </h3>
                    {data.activity.length ? (
                      <ol className="mt-2 space-y-2" data-testid="release-activity">
                        {data.activity.slice(0, 12).map((e) => {
                          const meta = metadataLine(e.metadata);
                          return (
                            <li key={e.id} className="rounded-xl border border-line bg-paper/[0.02] px-3 py-2 text-xs">
                              <p className="flex flex-wrap items-center gap-x-2">
                                <span className="font-semibold text-paper">{actionLabel(e.action)}</span>
                                <span className="text-paper/50">
                                  <When at={e.createdAt} />
                                </span>
                              </p>
                              <p className="mt-0.5 text-paper/60">{actorLine({ actorEmail: e.actorEmail, actorRole: e.actorRole, metadata: e.metadata })}</p>
                              {e.reason && <p className="mt-1 text-paper/75">“{e.reason}”</p>}
                              {meta && <p className="mt-1 break-words text-paper/45">{meta}</p>}
                            </li>
                          );
                        })}
                      </ol>
                    ) : (
                      <p className="mt-2 text-xs text-paper/55">Nothing yet.</p>
                    )}
                  </section>
                  <p className="text-xs leading-relaxed text-paper/60">
                    {data.seeds.length ? `${data.seeds.map((s) => s.title).join(", ")} can still be started from this version's catalog in Creative Studio. ` : ""}
                    Announcements are Popup Studio campaigns; every one is also in{" "}
                    <Link href="/admin/popups" className="font-semibold text-accent hover:underline">
                      Popup Studio
                    </Link>
                    .
                  </p>
                </div>
              </Disclosure>
            </aside>
          </div>
        </>
      )}
    </div>
  );
}
