"use client";

import Link from "next/link";
import { ArrowLeft, BarChart3, ExternalLink, Globe, Megaphone, PencilRuler, Sparkles, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Disclosure } from "@/components/ui/misc";
import { useAdminActor } from "@/components/admin/admin-context";
import { When } from "@/components/admin/ui";
import { definesContent } from "@/lib/discover/definitions";
import type { ReleaseDetail } from "@/lib/discover/studio-api";
import { AnnouncementManager } from "./announcement-manager";
import { LifecycleBadge, prRange } from "./common";
import { AnnouncementPill, Figures, LinkButton, campaignState } from "./one-ui";
import { FinalActions, HistoryList, RevisionsList } from "./release-records";
import type { ReleaseEditor } from "./use-release-editor";

/* One release, one place (Discover ONE): what students see now, its
   announcement, the public page, the figures, the revisions, a complete
   backup, and the lifecycle, whichever studio made it. Editing opens
   Express Studio or Creative Studio on the same release. What can't be
   undone (archiving, deleting a draft) waits under Advanced. */

function Section({ id, icon: Icon, title, children, actions }: { id: string; icon: React.ElementType; title: string; children: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="scroll-mt-24 space-y-3 rounded-2xl border border-line bg-card p-5 shadow-soft" data-testid={`manage-${id}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id={`${id}-title`} className="flex items-center gap-2 text-sm font-semibold text-paper">
          <Icon className="h-4 w-4 text-accent" aria-hidden /> {title}
        </h2>
        {actions}
      </div>
      {children}
    </section>
  );
}

export function ManageView({ editor, switchTo }: { editor: ReleaseEditor; switchTo: (view: "express" | "creative", extra?: string) => void }) {
  const { can } = useAdminActor();
  const data: ReleaseDetail = editor.detail.data!;
  const r = data.current ?? data.working;
  const pending = data.currentRevision !== null && editor.draft && data.check.fingerprint && data.revisions.find((x) => x.revision === data.currentRevision)?.fingerprint !== data.check.fingerprint;
  const announcement = campaignState(data.popup);
  const onChanged = editor.applyServer;

  return (
    <div className="space-y-6" data-testid="release-manage" data-status={data.status} data-working={data.workingState}>
      <Link href="/admin/releases" className="inline-flex items-center gap-1.5 text-sm font-semibold text-paper/70 hover:text-paper">
        <ArrowLeft className="h-4 w-4" aria-hidden /> Release Studio
      </Link>
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 grow basis-64">
          <p className="eyebrow">Release</p>
          <h1 className="mt-1 flex flex-wrap items-center gap-2 break-words font-display text-2xl font-semibold tracking-snugg text-paper sm:text-3xl">
            {r.title}
            <LifecycleBadge status={data.status} workingState={data.workingState} />
          </h1>
          <p className="mt-1 break-words text-xs text-paper/60">
            {r.subtitle} · pull requests {prRange(data.firstPr, data.lastPr)}
            {data.currentRevision ? (
              <>
                {" "}
                · revision {data.currentRevision} · published <When at={data.publishedAt} date />
              </>
            ) : (
              " · never published"
            )}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {data.status === "published" && (
            <LinkButton href={`/discover/${data.slug}`} external testId="manage-view">
              View release <ExternalLink className="h-3.5 w-3.5" aria-hidden />
            </LinkButton>
          )}
          {data.status !== "archived" && (
            <>
              <Button variant="ghost" onClick={() => switchTo("express")} data-testid="manage-edit-express">
                <Sparkles className="h-4 w-4" aria-hidden /> Edit in Express
              </Button>
              <Button variant="ghost" onClick={() => switchTo("creative")} data-testid="manage-edit-creative">
                <PencilRuler className="h-4 w-4" aria-hidden /> Edit in Creative Studio
              </Button>
            </>
          )}
        </div>
      </header>

      {pending && data.status === "published" && (
        <p className="flex items-start gap-2 rounded-2xl border border-warning/30 bg-warning/[0.06] px-4 py-3 text-xs leading-relaxed text-paper/80" data-testid="manage-pending">
          <TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warning" aria-hidden /> The working copy has changes students don&apos;t see yet. Publish them as a new revision from Express or Creative Studio.
        </p>
      )}

      <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4" aria-label="Where it stands">
        <li className="rounded-2xl border border-line bg-card px-4 py-3.5 shadow-soft">
          <p className="text-[0.7rem] font-semibold uppercase tracking-[0.12em] text-paper/50">Students</p>
          <p className="mt-1.5 text-sm font-semibold text-paper">{data.status === "published" && r.availability.students ? "Home, Help, Settings and Discover" : data.status === "archived" ? "Archived: shown nowhere" : r.availability.students ? "After publication" : "Not enabled"}</p>
        </li>
        <li className="rounded-2xl border border-line bg-card px-4 py-3.5 shadow-soft">
          <p className="text-[0.7rem] font-semibold uppercase tracking-[0.12em] text-paper/50">Public page</p>
          <p className="mt-1.5 text-sm font-semibold text-paper">{data.status === "published" && r.availability.public ? "On /whats-new" : "Not enabled"}</p>
        </li>
        <li className="rounded-2xl border border-line bg-card px-4 py-3.5 shadow-soft">
          <p className="text-[0.7rem] font-semibold uppercase tracking-[0.12em] text-paper/50">Announcement</p>
          <p className="mt-1.5">
            <AnnouncementPill state={announcement} testId="manage-announcement-state" />
          </p>
        </li>
        <li className="rounded-2xl border border-line bg-card px-4 py-3.5 shadow-soft">
          <p className="text-[0.7rem] font-semibold uppercase tracking-[0.12em] text-paper/50">Made with</p>
          <p className="mt-1.5 text-sm font-semibold text-paper">{definesContent(data.working) ? "A Discover package" : "This version's catalog or a manifest"}</p>
        </li>
      </ul>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-5">
          <Section id="announcement" icon={Megaphone} title="Announcement">
            <AnnouncementManager detail={data} can={{ manage: can("releases.manage"), popupsManage: can("popups.manage"), popupsPublish: can("popups.publish") }} onChanged={onChanged} />
          </Section>
          <Section id="revisions" icon={Sparkles} title="Revisions and backup">
            <RevisionsList detail={data} canPublish={can("releases.publish")} onChanged={onChanged} />
            <p className="text-[0.72rem] leading-relaxed text-paper/50">
              The complete package holds everything this release describes itself, its announcement&apos;s words and, beside them, what students read now. Imported again, it starts as a draft: nothing is published or announced by it. Data Guardian keeps students&apos; progress, not releases: keep this file with your backups.
            </p>
          </Section>
        </div>
        <div className="min-w-0 space-y-5">
          {can("releases.analytics.read") && data.status === "published" && (
            <Section id="insights" icon={BarChart3} title="Insights">
              <Figures id={data.id} compact />
            </Section>
          )}
          <Section id="public" icon={Globe} title="Public page">
            <p className="text-xs leading-relaxed text-paper/65">
              {r.availability.public
                ? "Its public-safe improvements appear on /whats-new for anyone, with links to public pages only."
                : "It doesn't appear on the public website."}{" "}
              Changing that is a new revision: switch it in Express Studio&apos;s Publish step, preview, and publish it as a content correction.
            </p>
            <span className="flex flex-wrap gap-2">
              {data.status === "published" && r.availability.public && (
                <LinkButton href="/whats-new" size="sm" external>
                  Open /whats-new <ExternalLink className="h-3.5 w-3.5" aria-hidden />
                </LinkButton>
              )}
              {data.status === "published" && (
                <Button size="sm" variant="ghost" onClick={() => switchTo("express", "&step=publish")}>
                  Change visibility
                </Button>
              )}
            </span>
          </Section>
          <Disclosure summary="Advanced" className="rounded-2xl border border-line bg-card px-5 py-2 shadow-soft">
            <div className="space-y-4 pb-3">
              <dl className="grid gap-2 text-xs text-paper/70 sm:grid-cols-2">
                <div>
                  <dt className="font-semibold text-paper/45">Release id and address</dt>
                  <dd className="break-all font-mono">
                    {data.key} · /discover/{data.slug}
                  </dd>
                </div>
                <div>
                  <dt className="font-semibold text-paper/45">Version</dt>
                  <dd>{data.version}</dd>
                </div>
                <div>
                  <dt className="font-semibold text-paper/45">Pull requests</dt>
                  <dd>{prRange(data.firstPr, data.lastPr)}</dd>
                </div>
                <div>
                  <dt className="font-semibold text-paper/45">Target commit</dt>
                  <dd className="break-all font-mono">{r.source.targetCommit.slice(0, 12)}</dd>
                </div>
              </dl>
              <HistoryList detail={data} />
              <FinalActions detail={data} can={{ manage: can("releases.manage"), publish: can("releases.publish"), popupsPublish: can("popups.publish") }} onChanged={onChanged} />
            </div>
          </Disclosure>
        </div>
      </div>
    </div>
  );
}
