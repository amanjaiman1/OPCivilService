"use client";

import { discoverHref } from "@/lib/discover/integration";
import type { DiscoverView, ReleaseSummary } from "@/lib/discover/view";
import { usePageTitle } from "@/lib/hooks";
import { ChapterPage } from "./chapter";
import styles from "./discover.module.css";
import { useDiscoverEnv } from "./env";
import { OverviewView } from "./overview";
import { AllChangesPage, CompletePage, HistoryPage } from "./release-views";
import { WorkspaceLink } from "./ui";
import { useDiscoverAvailability, useDiscoverProgress } from "./use-discover";

/* ════════════════════════════════════════════════════════════════
   PROJECT DISCOVER — the workspace
   "Discover — What's New in DoOrDie": one page per address, each built
   on the server (lib/discover/view.ts) and drawn here. Arrive (the
   welcome), explore (the gallery, or the chapters in order), experience
   (samples on made-up records), understand (why it matters), use (the
   real feature) and continue (the next chapter, or the closing). Every
   view is a real address, so a link, a refresh, a bookmark and the back
   gesture all land where they should.

   What it needs from around it comes through env.tsx: the app's own
   (discover-page.tsx) or Release Studio's preview. A release that isn't
   published yet says so in the top bar.
   ════════════════════════════════════════════════════════════════ */

function titleOf(view: DiscoverView): string {
  const suffix = "Discover · DoOrDie";
  switch (view.kind) {
    case "overview":
      return `${view.release.title} · ${suffix}`;
    case "chapter":
      return `${view.chapter.title} · ${suffix}`;
    case "all-changes":
      return `All changes · ${suffix}`;
    case "complete":
      return `${view.release.title} explored · ${suffix}`;
    case "history":
      return `History · ${suffix}`;
  }
}

function Topbar({ release, kind }: { release: ReleaseSummary | null; kind: DiscoverView["kind"] }) {
  const { pathname, preview } = useDiscoverEnv();
  const links = release
    ? [
        { href: discoverHref({ kind: "release", release: release.id }), label: "Overview", current: kind === "overview" || kind === "chapter" || kind === "complete" },
        { href: discoverHref({ kind: "all-changes", release: release.id }), label: "All changes", current: kind === "all-changes" },
        { href: discoverHref({ kind: "history" }), label: "History", current: kind === "history" },
      ]
    : [{ href: discoverHref({ kind: "history" }), label: "History", current: true }];
  return (
    <div className={styles.topbar} data-testid="discover-topbar">
      <p className={styles.brand}>
        <span className={styles.brandMark}>Discover</span>
        {release && <span className={styles.brandRelease}>{release.title}</span>}
      </p>
      <nav aria-label="Discover" className={styles.nav}>
        {links.map((l) => (
          <WorkspaceLink key={l.label} href={l.href} className={styles.navLink} aria-current={l.current ? (pathname === l.href ? "page" : "true") : undefined}>
            {l.label}
          </WorkspaceLink>
        ))}
      </nav>
      {release && release.status !== "published" && (
        <span className={styles.previewBadge} data-testid="discover-preview-badge">
          <span className={styles.previewLong}>{preview ? "Release Studio preview" : "Preview · not published"}</span>
          <span className={styles.previewShort} aria-hidden>
            Preview
          </span>
        </span>
      )}
    </div>
  );
}

function Body({ view }: { view: Exclude<DiscoverView, { kind: "history" }> }) {
  const ctx = useDiscoverAvailability();
  const progress = useDiscoverProgress(view.release);
  switch (view.kind) {
    case "overview":
      return <OverviewView view={view} progress={progress} ctx={ctx} />;
    case "chapter":
      return <ChapterPage view={view} progress={progress} ctx={ctx} />;
    case "all-changes":
      return <AllChangesPage view={view} ctx={ctx} />;
    case "complete":
      return <CompletePage view={view} progress={progress} />;
  }
}

/** The workspace for one view, in whatever environment surrounds it. */
export function Workspace({ view }: { view: DiscoverView }) {
  const { mode, preview } = useDiscoverEnv();
  usePageTitle(titleOf(view));
  const release = view.kind === "history" ? null : view.release;
  return (
    <div className={styles.root} data-testid="discover" data-view={view.kind} data-viewer={preview ? "preview" : mode === "demo" ? "demo" : "student"}>
      <Topbar release={release} kind={view.kind} />
      {view.kind === "history" ? <HistoryPage view={view} /> : <Body view={view} />}
    </div>
  );
}
