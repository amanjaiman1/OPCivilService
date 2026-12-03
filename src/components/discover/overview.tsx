"use client";

import { ArrowRight, Check } from "lucide-react";
import { useReducedMotion } from "framer-motion";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { useAccount } from "@/components/account/account-session";
import { AppLink } from "@/components/layout/app-link";
import { Logo } from "@/components/layout/logo";
import { Button } from "@/components/ui/button";
import { resolveAvailability, type AvailabilityContext } from "@/lib/discover/availability";
import { discoverHref } from "@/lib/discover/integration";
import type { ChapterSummary, DiscoverView, ExhibitView, ReleaseSummary } from "@/lib/discover/view";
import { cn } from "@/lib/utils";
import { Constellation, ExhibitArtView } from "./art";
import styles from "./discover.module.css";
import { AvailabilityTag, ButtonLink, linkButtonClass } from "./ui";
import type { DiscoverProgress } from "./use-discover";

/* ════════════════════════════════════════════════════════════════
   PROJECT DISCOVER — arriving
   The welcome, in four short scenes played once: who it's from (the
   DoOrDie mark), what's possible (the release's symbols gathering),
   the reveal ("The Next Chapter", "Discover what's possible.") and the
   invitation, two ways in. Under three seconds, and every scene is
   only CSS on opacity and transform. "Skip intro", a click, a key or
   keyboard focus anywhere in it settles it at once; a student who has
   been here before, a second visit in the same sitting and reduced
   motion all find it settled.

   Then the two ways to explore: guided (the chapters in order, picking
   up where the student left off) and independent (the gallery, where
   every exhibit opens its chapter at its feature).
   ════════════════════════════════════════════════════════════════ */

/** Releases whose welcome has played in this sitting, per account: it plays once. */
const played = new Set<string>();
const INTRO_MS = 2900;

function Welcome({ release, progress, chapters }: { release: ReleaseSummary; progress: DiscoverProgress; chapters: ChapterSummary[] }) {
  const { accountId, mode } = useAccount();
  const router = useRouter();
  const reduce = useReducedMotion();
  const key = `${mode}:${accountId}:${release.id}`;
  const [settled, setSettled] = useState(() => Boolean(reduce) || progress.status !== "new" || played.has(key));
  const heading = useRef<HTMLHeadingElement>(null);
  const skip = useRef<HTMLButtonElement>(null);
  /** Settles the intro. Skip goes with it, so whoever was on Skip carries on at the way in. */
  const settle = useCallback((moveFocus = false) => {
    const onSkip = Boolean(skip.current) && document.activeElement === skip.current;
    setSettled(true);
    if (moveFocus || onSkip) window.requestAnimationFrame(() => document.getElementById("discover-explore")?.focus());
  }, []);
  useEffect(() => {
    played.add(key);
  }, [key]);
  useEffect(() => {
    if (settled) return;
    const t = window.setTimeout(() => settle(), INTRO_MS);
    return () => window.clearTimeout(t);
  }, [settled, settle]);

  const resume = progress.resume ?? chapters[0]?.id;
  const resumeChapter = chapters.find((c) => c.id === resume);
  const doneCount = progress.done.size;
  const guidedHref = resume ? discoverHref({ kind: "chapter", release: release.id, chapter: resume }) : discoverHref({ kind: "all-changes", release: release.id });

  const browse = (e: React.MouseEvent) => {
    e.preventDefault();
    setSettled(true);
    const target = document.getElementById("gallery");
    target?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
    document.getElementById("gallery-title")?.focus({ preventScroll: true });
  };

  return (
    <section
      className={cn(styles.welcome, settled && styles.settled)}
      aria-labelledby="discover-title"
      data-testid="discover-welcome"
      data-settled={settled ? "true" : "false"}
      onPointerDown={(e) => {
        // Skip handles its own press.
        if (!skip.current?.contains(e.target as Node)) settle();
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") settle();
      }}
      onFocusCapture={(e) => {
        // Reaching any control but Skip shows everything at once: nothing in the welcome is ever focused while invisible.
        if (e.target !== heading.current && e.target !== skip.current) settle();
      }}
    >
      <Constellation />
      {!settled && (
        <button ref={skip} type="button" className={cn(styles.skip, styles.skipButton)} onClick={() => settle(true)} data-testid="discover-skip-intro">
          Skip intro
        </button>
      )}
      <div className={styles.welcomeInner}>
        <p className={styles.identity}>
          <Logo className={styles.identityMark} />
          <span>
            DoOrDie <span className={styles.identityQuiet}>· Discover</span>
          </span>
        </p>
        <p className={cn(styles.eyebrow, styles.campaign)} data-testid="discover-campaign">
          {release.title}
        </p>
        <h1 id="discover-title" ref={heading} tabIndex={-1} className={cn(styles.display, styles.focusTarget)}>
          <span className={styles.reveal}>
            <span className={styles.revealLine}>Discover what&apos;s</span>
          </span>{" "}
          <span className={styles.reveal}>
            <span className={styles.revealLineLate}>possible.</span>
          </span>
        </h1>
        <p className={cn(styles.lede, styles.supportingLine)}>Less managing. More preparing.</p>
        <div className={styles.invitation}>
          {progress.status === "completed" ? (
            <Button
              size="lg"
              onClick={() => {
                progress.apply({ type: "replay-release" });
                router.push(discoverHref({ kind: "chapter", release: release.id, chapter: chapters[0].id }));
              }}
              id="discover-explore"
              data-testid="discover-explore"
            >
              Explore again <ArrowRight className="h-4 w-4" aria-hidden />
            </Button>
          ) : (
            <ButtonLink href={guidedHref} id="discover-explore" className="min-h-12 px-6 text-[0.95rem]" data-testid="discover-explore">
              {progress.status === "new" ? "Explore what's new" : "Continue where you left off"} <ArrowRight className="h-4 w-4" aria-hidden />
            </ButtonLink>
          )}
          <a href="#gallery" onClick={browse} className={linkButtonClass("outline", "min-h-12 px-6 text-[0.95rem]")} data-testid="discover-browse">
            Browse all changes
          </a>
        </div>
        {progress.status !== "new" && (
          <p className={cn(styles.small, styles.resumeNote)} data-testid="discover-progress-note">
            {progress.status === "completed"
              ? `You've explored all ${chapters.length} chapters.`
              : `You've explored ${doneCount} of ${chapters.length} chapters.${resumeChapter ? ` Next: ${resumeChapter.eyebrow ? `${resumeChapter.eyebrow}, ` : ""}${resumeChapter.title}.` : ""}`}
          </p>
        )}
      </div>
    </section>
  );
}

/* ── the gallery ─────────────────────────────────────────────── */

function Gallery({ release, exhibits, chapters, ctx }: { release: ReleaseSummary; exhibits: ExhibitView[]; chapters: ChapterSummary[]; ctx: AvailabilityContext }) {
  return (
    <section id="gallery" className={styles.section} aria-labelledby="gallery-title" data-testid="discover-gallery">
      <div className={styles.sectionHead}>
        <p className={styles.eyebrow}>Browse</p>
        <h2 id="gallery-title" tabIndex={-1} className={cn(styles.headline, styles.focusTarget)}>
          Everything new, at a glance.
        </h2>
        <p className={styles.lede}>Choose anything to see what changed, why it helps and how to try it.</p>
      </div>
      <ul className={styles.gallery}>
        {exhibits.map((x) => {
          const chapter = chapters.find((c) => c.id === x.chapter);
          const href = `${discoverHref({ kind: "chapter", release: release.id, chapter: x.chapter })}#${x.feature}`;
          return (
            <li key={x.id} className={cn(styles.exhibit, styles[x.size])} data-exhibit={x.id}>
              <ExhibitArtView art={x.art} />
              <div className={styles.exhibitCaption}>
                <p className={styles.exhibitLabel}>{x.label}</p>
                <h3 className={styles.exhibitHeadline}>
                  <AppLink href={href} className={styles.exhibitLink} data-testid={`discover-exhibit-${x.id}`}>
                    {x.headline}
                  </AppLink>
                </h3>
                <p className={styles.exhibitStatement}>{x.statement}</p>
                <p className={styles.exhibitMeta}>
                  <AvailabilityTag availability={resolveAvailability(x.availability, ctx)} />
                  {chapter?.eyebrow && <span className={styles.small}>{chapter.eyebrow}</span>}
                </p>
              </div>
            </li>
          );
        })}
      </ul>
      <p className="mt-6">
        <AppLink href={discoverHref({ kind: "all-changes", release: release.id })} className={styles.textLink} data-testid="discover-all-changes-link">
          Every change in this release, in detail <ArrowRight className="inline h-4 w-4" aria-hidden />
        </AppLink>
      </p>
    </section>
  );
}

/* ── the guided path ─────────────────────────────────────────── */

function ChapterList({ release, chapters, progress }: { release: ReleaseSummary; chapters: ChapterSummary[]; progress: DiscoverProgress }) {
  return (
    <section className={styles.section} aria-labelledby="chapters-title" data-testid="discover-chapters">
      <div className={styles.sectionHead}>
        <p className={styles.eyebrow}>Guided</p>
        <h2 id="chapters-title" className={styles.headline}>
          One chapter at a time.
        </h2>
        <p className={styles.lede}>Each chapter tells what changed, why it matters, lets you try it on sample records and shows where to use it yourself.</p>
      </div>
      <ol className={styles.chapterList}>
        {chapters.map((c) => {
          const done = progress.done.has(c.id);
          const next = !done && progress.status !== "new" && progress.resume === c.id;
          return (
            <li key={c.id}>
              <AppLink href={discoverHref({ kind: "chapter", release: release.id, chapter: c.id })} className={cn(styles.chapterCard, done && styles.chapterCardDone)} data-testid={`discover-chapter-link-${c.id}`}>
                <span className={styles.eyebrow}>{c.eyebrow}</span>
                <span className={styles.chapterCardTitle}>{c.title}</span>
                <span className={styles.body}>{c.headline}</span>
                <span className={styles.chapterCardState}>
                  {done ? (
                    <>
                      <Check className="h-3.5 w-3.5" aria-hidden /> Explored
                    </>
                  ) : next ? (
                    "Up next"
                  ) : (
                    <span className="sr-only">Not explored yet</span>
                  )}
                </span>
              </AppLink>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

export function OverviewView({ view, progress, ctx }: { view: Extract<DiscoverView, { kind: "overview" }>; progress: DiscoverProgress; ctx: AvailabilityContext }) {
  return (
    <>
      <Welcome release={view.release} progress={progress} chapters={view.chapters} />
      {view.gallery.length > 0 && <Gallery release={view.release} exhibits={view.gallery} chapters={view.chapters} ctx={ctx} />}
      <ChapterList release={view.release} chapters={view.chapters} progress={progress} />
    </>
  );
}
