"use client";

import { ArrowRight, Check, Search } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { resolveAvailability, type AvailabilityContext } from "@/lib/discover/availability";
import { discoverHref } from "@/lib/discover/integration";
import type { ChangeItem, DiscoverView, HistoryItem } from "@/lib/discover/view";
import { cn } from "@/lib/utils";
import styles from "./discover.module.css";
import { useDiscoverEnv } from "./env";
import { AvailabilityTag, ButtonLink, WorkspaceLink } from "./ui";
import type { DiscoverProgress } from "./use-discover";

/* ════════════════════════════════════════════════════════════════
   PROJECT DISCOVER — All changes, the closing, and History
   All changes is the complete list: every chapter's features, the
   features with no chapter of their own, and the smaller fixes, each
   with its pull requests under "Technical details". The closing has
   no badge and no score: the release's own closing words, what was
   explored, and where to go next. History lists every release; in the
   owner's preview a draft is marked "Not published yet (preview)".
   ════════════════════════════════════════════════════════════════ */

/** Focus the page's heading when it opens, unless something else already has focus. */
function useHeadingFocus() {
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    const id = window.requestAnimationFrame(() => {
      if (!document.activeElement || document.activeElement === document.body) ref.current?.focus({ preventScroll: true });
    });
    return () => window.cancelAnimationFrame(id);
  }, []);
  return ref;
}

const prList = (prs: number[]) => (prs.length ? prs.map((n) => `#${n}`).join(", ") : "none recorded");

function ChangeRow({ item, ctx }: { item: ChangeItem; ctx: AvailabilityContext }) {
  return (
    <li className={styles.change} data-change={item.id}>
      <div className={styles.changeHead}>
        <span className={styles.changeName}>{item.name}</span>
        <AvailabilityTag availability={resolveAvailability(item.availability, ctx)} />
      </div>
      <p className={styles.body}>{item.summary}</p>
      <details className={styles.tech}>
        <summary>Technical details</summary>
        <p>
          Pull request{item.prs.length === 1 ? "" : "s"} {prList(item.prs)}.
        </p>
      </details>
    </li>
  );
}

export function AllChangesPage({ view, ctx }: { view: Extract<DiscoverView, { kind: "all-changes" }>; ctx: AvailabilityContext }) {
  const { release, changes } = view;
  const heading = useHeadingFocus();
  const [query, setQuery] = useState("");
  const searchId = useId();
  const q = query.trim().toLowerCase();
  const matches = (t: { name?: string; title?: string; summary?: string; detail?: string }) => !q || [t.name, t.title, t.summary, t.detail].some((s) => s?.toLowerCase().includes(q));
  const groups = changes.groups.map((g) => ({ ...g, items: g.items.filter(matches) })).filter((g) => g.items.length);
  const more = changes.more.filter(matches);
  const notes = changes.notes.filter(matches);
  const nothing = !groups.length && !more.length && !notes.length;
  const count = groups.reduce((n, g) => n + g.items.length, 0) + more.length + notes.length;
  return (
    <section aria-labelledby="changes-title" data-testid="discover-all-changes">
      <header className={styles.pageHead}>
        <p className={styles.eyebrow}>{release.title}</p>
        <h1 id="changes-title" ref={heading} tabIndex={-1} className={cn(styles.headline, styles.focusTarget)}>
          All changes
        </h1>
        <p className={styles.lede}>
          Everything that changed from pull request #{release.firstPr} to #{release.lastPr}, by chapter, then the smaller fixes.
        </p>
        <div className={styles.searchRow}>
          <label htmlFor={searchId} className={styles.searchLabel}>
            Find a change
          </label>
          <span className={styles.searchField}>
            <Search className="h-4 w-4" aria-hidden />
            <input id={searchId} type="search" value={query} onChange={(e) => setQuery(e.target.value.slice(0, 80))} className={styles.searchInput} placeholder="Echo, diary, backups…" data-testid="discover-search" />
          </span>
        </div>
      </header>
      <p className="sr-only" role="status">
        {q ? (count ? `${count} ${count === 1 ? "change matches" : "changes match"}.` : "") : ""}
      </p>
      <div className={styles.changes}>
        {nothing && (
          <p className={styles.notice} role="status" data-testid="discover-search-empty">
            Nothing matches “{query.trim()}”. Try another word.
          </p>
        )}
        {groups.map((g) => (
          <section key={g.chapter.id} className={styles.group} aria-labelledby={`group-${g.chapter.id}`}>
            <h2 id={`group-${g.chapter.id}`} className={styles.groupTitle}>
              <WorkspaceLink href={discoverHref({ kind: "chapter", release: release.id, chapter: g.chapter.id })} className={styles.textLink}>
                {g.chapter.eyebrow ? `${g.chapter.eyebrow} · ` : ""}
                {g.chapter.title}
              </WorkspaceLink>
            </h2>
            <ul className={styles.changeList}>
              {g.items.map((f) => (
                <ChangeRow key={f.id} item={f} ctx={ctx} />
              ))}
            </ul>
          </section>
        ))}
        {more.length > 0 && (
          <section className={styles.group} aria-labelledby="group-more">
            <h2 id="group-more" className={styles.groupTitle}>
              Also in this release
            </h2>
            <ul className={styles.changeList}>
              {more.map((f) => (
                <ChangeRow key={f.id} item={f} ctx={ctx} />
              ))}
            </ul>
          </section>
        )}
        {notes.length > 0 && (
          <section className={styles.group} aria-labelledby="group-notes">
            <h2 id="group-notes" className={styles.groupTitle}>
              Smaller fixes
            </h2>
            <ul className={styles.changeList}>
              {notes.map((n) => (
                <li key={n.id} className={styles.change} data-change={n.id}>
                  <span className={styles.changeName}>{n.title}</span>
                  <p className={styles.body}>{n.detail}</p>
                  <details className={styles.tech}>
                    <summary>Technical details</summary>
                    <p>
                      Pull request{n.prs.length === 1 ? "" : "s"} {prList(n.prs)}.
                    </p>
                  </details>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </section>
  );
}

export function CompletePage({ view, progress }: { view: Extract<DiscoverView, { kind: "complete" }>; progress: DiscoverProgress }) {
  const { release, chapters } = view;
  const { navigate } = useDiscoverEnv();
  const heading = useHeadingFocus();
  const completed = progress.status === "completed";
  const resume = progress.resume;
  return (
    <section className={styles.closing} aria-labelledby="closing-title" data-testid="discover-complete" data-status={progress.status}>
      <p className={styles.eyebrow}>{release.title}</p>
      <h1 id="closing-title" ref={heading} tabIndex={-1} className={cn(styles.display, styles.focusTarget)}>
        {view.completion.headline}
      </h1>
      <p className={styles.lede}>{view.completion.message}</p>
      <div className="grid gap-3">
        <h2 className={styles.groupTitle}>{completed ? "What you explored" : `You've explored ${progress.done.size} of ${chapters.length} chapters`}</h2>
        <ul className={styles.explored}>
          {chapters.map((c) => {
            const done = progress.done.has(c.id);
            return (
              <li key={c.id}>
                <WorkspaceLink href={discoverHref({ kind: "chapter", release: release.id, chapter: c.id })} className={cn(styles.exploredItem, done && styles.exploredDone)}>
                  {done ? <Check className="h-3.5 w-3.5" aria-hidden /> : <span className={styles.railDot} aria-hidden />}
                  {c.title}
                  <span className="sr-only">{done ? ", explored" : ", not explored yet"}</span>
                </WorkspaceLink>
              </li>
            );
          })}
        </ul>
      </div>
      <div className={styles.actions}>
        <ButtonLink href="/dashboard" data-testid="discover-home">
          Go to Home <ArrowRight className="h-4 w-4" aria-hidden />
        </ButtonLink>
        {!completed && resume && (
          <ButtonLink href={discoverHref({ kind: "chapter", release: release.id, chapter: resume })} variant="outline">
            Continue exploring
          </ButtonLink>
        )}
        <ButtonLink href={discoverHref({ kind: "all-changes", release: release.id })} variant="outline">
          See all changes
        </ButtonLink>
        {completed && (
          <Button
            variant="subtle"
            onClick={() => {
              progress.apply({ type: "replay-release" });
              navigate(discoverHref({ kind: "chapter", release: release.id, chapter: chapters[0].id }));
            }}
            data-testid="discover-replay"
          >
            Explore again
          </Button>
        )}
      </div>
    </section>
  );
}

function statusLine(r: HistoryItem): string {
  if (r.status === "published") return r.publishedAt ? `Published ${new Date(r.publishedAt).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" })}` : "Published";
  if (r.status === "archived") return "Archived";
  return "Not published yet (preview)";
}

export function HistoryPage({ view }: { view: Extract<DiscoverView, { kind: "history" }> }) {
  const heading = useHeadingFocus();
  return (
    <section aria-labelledby="history-title" data-testid="discover-history">
      <header className={styles.pageHead}>
        <p className={styles.eyebrow}>Discover</p>
        <h1 id="history-title" ref={heading} tabIndex={-1} className={cn(styles.headline, styles.focusTarget)}>
          History
        </h1>
        <p className={styles.lede}>Every release of DoOrDie, newest first.</p>
      </header>
      <ul className={styles.historyList}>
        {view.releases.map((r) => (
          <li key={r.id} className={styles.releaseCard} data-release={r.id} data-status={r.status}>
            <p className={cn(styles.small, styles.releaseStatus)} data-testid={`discover-history-status-${r.id}`}>
              {statusLine(r)}
            </p>
            <h2 className={styles.groupTitle}>{r.title}</h2>
            <p className={styles.body}>{r.subtitle}.</p>
            <p className={styles.small}>
              Pull requests #{r.firstPr} to #{r.lastPr} · {r.chapters} chapters
            </p>
            <p>
              <WorkspaceLink href={discoverHref({ kind: "release", release: r.id })} className={styles.textLink}>
                Open {r.title} <ArrowRight className="inline h-4 w-4" aria-hidden />
              </WorkspaceLink>
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}
