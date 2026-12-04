"use client";

import { ArrowLeft, ArrowRight, Check, ExternalLink } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { hasOpenOverlay } from "@/components/ui/modal";
import { resolveAvailability, type AvailabilityContext } from "@/lib/discover/availability";
import { discoverHref } from "@/lib/discover/integration";
import type { ChapterSummary, ChapterView, DiscoverView, ReleaseSummary } from "@/lib/discover/view";
import { cn } from "@/lib/utils";
import { BeforeAfter } from "./before-after";
import { DemoShelf } from "./demo-stage";
import styles from "./discover.module.css";
import { useDiscoverEnv } from "./env";
import { AvailabilityTag, ButtonLink, StepHead, WorkspaceLink } from "./ui";
import { useDiscoverActions, type DiscoverProgress } from "./use-discover";

/* ════════════════════════════════════════════════════════════════
   PROJECT DISCOVER — a chapter
   The same four steps every time: what changed, why it matters,
   experience it (a sample, isolated), use it yourself (the real
   feature, only on a click, only if this account has it). The rail
   shows every chapter and which are explored; ArrowLeft and
   ArrowRight move between chapters, and Escape ends a running sample.

   A chapter is explored only when the student says so: "Mark explored
   and continue" (or "Finish exploring" on the last). Scrolling to the
   end, opening a sample or staying a while marks nothing.

   An address can point at one feature (…/chapter#feature): the page
   opens at it, its card lit and, for a supporting feature, its details
   open, so a gallery exhibit lands exactly where it should.
   ════════════════════════════════════════════════════════════════ */

function Rail({ release, chapters, current, done }: { release: ReleaseSummary; chapters: ChapterSummary[]; current: string; done: ReadonlySet<string> }) {
  return (
    <nav aria-label="Chapters" className={styles.railNav}>
      <ol className={styles.rail}>
        {chapters.map((c, i) => (
          <li key={c.id}>
            <WorkspaceLink
              href={discoverHref({ kind: "chapter", release: release.id, chapter: c.id })}
              className={cn(styles.railItem, done.has(c.id) && styles.railDone)}
              aria-current={c.id === current ? "step" : undefined}
              data-testid={`discover-rail-${c.id}`}
            >
              <span className={styles.railDot} aria-hidden />
              <span className={styles.railNumber}>{String(i + 1).padStart(2, "0")}</span>
              <span className={styles.railTitle}>{c.title}</span>
              {done.has(c.id) && <span className="sr-only">, explored</span>}
            </WorkspaceLink>
          </li>
        ))}
      </ol>
    </nav>
  );
}

/** The feature an address points at (#feature-id), if this chapter has it. */
function useTarget(chapter: ChapterView): string | null {
  const [target, setTarget] = useState<string | null>(null);
  useEffect(() => {
    const read = () => {
      const id = decodeURIComponent(window.location.hash.slice(1));
      setTarget(chapter.features.some((f) => f.id === id) ? id : null);
    };
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, [chapter.features]);
  return target;
}

function WhatChanged({ chapter, ctx, target }: { chapter: ChapterView; ctx: AvailabilityContext; target: string | null }) {
  const leads = chapter.features.filter((f) => f.role === "lead");
  const supporting = chapter.features.filter((f) => f.role === "supporting");
  return (
    <section id="what-changed" className={styles.step} aria-labelledby="step-what">
      <StepHead number="01" id="step-what" title="What changed">
        <p className={styles.lede}>{chapter.introduced}</p>
      </StepHead>
      <div className={styles.leads}>
        {leads.map((f) => (
          <article key={f.id} id={f.id} tabIndex={-1} className={cn(styles.feature, styles.focusTarget, target === f.id && styles.featureTarget)} data-feature={f.id} aria-labelledby={`${f.id}-name`}>
            <h3 id={`${f.id}-name`} className={styles.featureName}>
              {f.name}
            </h3>
            <p className={styles.body}>{f.summary}</p>
            <p className={styles.body}>{f.detail}</p>
            <AvailabilityTag availability={resolveAvailability(f.availability, ctx)} sentence />
            {f.limitations.length > 0 && (
              <div className={styles.goodToKnow}>
                <p className={styles.featureLabel}>Good to know</p>
                <ul>
                  {f.limitations.map((l) => (
                    <li key={l}>{l}</li>
                  ))}
                </ul>
              </div>
            )}
          </article>
        ))}
      </div>
      {chapter.evidence.length > 0 && (
        <div className={styles.evidence}>
          <h3 className={styles.groupTitle}>Before and after</h3>
          <div className={styles.evidenceList}>
            {chapter.evidence.map((p) => (
              <BeforeAfter key={p.id} pair={p} />
            ))}
          </div>
        </div>
      )}
      {supporting.length > 0 && (
        <div className={styles.supportList}>
          <h3 className={styles.groupTitle}>Also in this chapter</h3>
          {supporting.map((f) => (
            <details key={`${f.id}-${target === f.id}`} id={f.id} className={cn(styles.supportItem, target === f.id && styles.featureTarget)} open={target === f.id} data-feature={f.id}>
              <summary>
                <span className="min-w-0">
                  <span className={styles.supportName}>{f.name}</span>
                  <span className={styles.small}>{f.summary}</span>
                </span>
                <AvailabilityTag availability={resolveAvailability(f.availability, ctx)} />
              </summary>
              <div className={styles.supportBody}>
                <p className={styles.body}>{f.detail}</p>
                {f.limitations.length > 0 && (
                  <ul className={styles.small}>
                    {f.limitations.map((l) => (
                      <li key={l}>{l}</li>
                    ))}
                  </ul>
                )}
              </div>
            </details>
          ))}
        </div>
      )}
    </section>
  );
}

function WhyItMatters({ chapter }: { chapter: ChapterView }) {
  const leads = chapter.features.filter((f) => f.role === "lead");
  return (
    <section id="why-it-matters" className={styles.step} aria-labelledby="step-why">
      <StepHead number="02" id="step-why" title="Why it matters">
        <p className={styles.lede}>{chapter.matters}</p>
      </StepHead>
      <ul className={styles.why}>
        {leads.map((f) => (
          <li key={f.id} className={styles.whyItem}>
            <b>{f.name}</b>
            <p className={styles.whyRow}>
              <span className={styles.whyTag}>Before</span> <span>{f.problem}</span>
            </p>
            <p className={styles.whyRow}>
              <span className={cn(styles.whyTag, styles.whyTagNow)}>Now</span> <span>{f.benefit}</span>
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}

function ExperienceIt({ chapter, open, onOpen }: { chapter: ChapterView; open: string | null; onOpen: (id: string | null) => void }) {
  // Without a sample, a release may say how each improvement works, step by step (FeatureEntry.steps): words the app draws.
  const how = chapter.demos.length ? [] : [...chapter.features.filter((f) => f.role === "lead"), ...chapter.features.filter((f) => f.role === "supporting")].filter((f) => f.steps?.length);
  return (
    <section id="experience-it" className={styles.step} aria-labelledby="step-experience">
      <StepHead number="03" id="step-experience" title="Experience it">
        <p className={styles.lede}>
          {chapter.demos.length
            ? "Try it on made-up records. Nothing of yours is read, and nothing you do here is kept."
            : how.length
              ? "Here's how it works, step by step. The links below open the real thing."
              : "There's no sample for this chapter: these changes work where they live. The links below show you where."}
        </p>
      </StepHead>
      {chapter.demos.length > 0 && <DemoShelf ids={chapter.demos} open={open} onOpen={onOpen} />}
      {how.length > 0 && (
        <div className={styles.how} data-testid="discover-how-it-works">
          {how.map((f) => (
            <article key={f.id} className={styles.howCard} aria-labelledby={`how-${f.id}`}>
              <h3 id={`how-${f.id}`} className={styles.howTitle}>
                {f.name}
              </h3>
              <ol className={styles.howSteps}>
                {f.steps!.map((t, i) => (
                  <li key={`${i}-${t}`} className={styles.howStep}>
                    <span className={styles.howNumber} aria-hidden>
                      {i + 1}
                    </span>
                    <span className={styles.howText}>{t}</span>
                  </li>
                ))}
              </ol>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}

function UseIt({ release, chapter, ctx, onDemonstration }: { release: ReleaseSummary; chapter: ChapterView; ctx: AvailabilityContext; onDemonstration: (id: string) => void }) {
  const actions = useDiscoverActions(chapter.actions, ctx, { onDemonstration, allChangesHref: discoverHref({ kind: "all-changes", release: release.id }) });
  return (
    <section id="use-it" className={styles.step} aria-labelledby="step-use">
      <StepHead number="04" id="step-use" title="Use it yourself">
        <p className={styles.lede}>These open the real thing, in your own account.</p>
      </StepHead>
      <ul className={styles.actions}>
        {chapter.actions.map((a, i) => {
          const s = actions[i];
          return (
            <li key={`${a.kind}-${a.label}`} className={styles.actionCard} data-action={a.kind} data-offered={s.offered ? "true" : "false"}>
              {s.offered && s.href ? (
                <ButtonLink href={s.href} variant={i === 0 ? "primary" : "outline"} data-testid={`discover-action-${i}`}>
                  {a.label} <ArrowRight className="h-4 w-4" aria-hidden />
                </ButtonLink>
              ) : s.offered && s.run ? (
                <Button variant={i === 0 ? "primary" : "outline"} onClick={s.run} data-testid={`discover-action-${i}`}>
                  {a.label}
                  {a.kind === "surface" || a.kind === "walkthrough" ? <ExternalLink className="h-4 w-4" aria-hidden /> : <ArrowRight className="h-4 w-4" aria-hidden />}
                </Button>
              ) : (
                <p className={styles.actionOff} data-testid={`discover-action-${i}`}>
                  {a.label}
                </p>
              )}
              <AvailabilityTag availability={s.availability} sentence={!s.offered || s.availability.state === "demo"} />
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function Foot({ release, chapters, chapter, progress }: { release: ReleaseSummary; chapters: ChapterSummary[]; chapter: ChapterView; progress: DiscoverProgress }) {
  const { navigate } = useDiscoverEnv();
  const prev = chapters[chapter.index - 1];
  const next = chapters[chapter.index + 1];
  const done = progress.done.has(chapter.id);
  const forward = () => {
    progress.apply({ type: "chapter-done", chapter: chapter.id });
    if (next) navigate(discoverHref({ kind: "chapter", release: release.id, chapter: next.id }));
    else {
      progress.apply({ type: "complete" });
      navigate(discoverHref({ kind: "complete", release: release.id }));
    }
  };
  return (
    <footer className={styles.chapterFoot}>
      <div className={styles.footGroup}>
        {prev ? (
          <ButtonLink href={discoverHref({ kind: "chapter", release: release.id, chapter: prev.id })} variant="outline" data-testid="discover-previous">
            <ArrowLeft className="h-4 w-4" aria-hidden /> <span className="sr-only">Previous chapter: </span>
            {prev.title}
          </ButtonLink>
        ) : (
          <ButtonLink href={discoverHref({ kind: "release", release: release.id })} variant="outline" data-testid="discover-previous">
            <ArrowLeft className="h-4 w-4" aria-hidden /> Overview
          </ButtonLink>
        )}
      </div>
      <div className={cn(styles.footGroup, styles.footForward)}>
        <Button size="lg" onClick={forward} data-testid="discover-forward">
          {next ? (done ? "Next chapter" : "Mark explored and continue") : "Finish exploring"} <ArrowRight className="h-4 w-4" aria-hidden />
        </Button>
        <p className={styles.small}>{next ? `Next: ${next.eyebrow ? `${next.eyebrow}, ` : ""}${next.title}` : "The last chapter of this release."}</p>
      </div>
    </footer>
  );
}

const editable = (el: EventTarget | null) => el instanceof HTMLElement && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) || Boolean(el.closest("[data-sample-stage],[role=slider],[role=menu],[role=dialog]")));

export function ChapterPage({ view, progress, ctx }: { view: Extract<DiscoverView, { kind: "chapter" }>; progress: DiscoverProgress; ctx: AvailabilityContext }) {
  const { release, chapters, chapter } = view;
  const { navigate } = useDiscoverEnv();
  const heading = useRef<HTMLHeadingElement>(null);
  const target = useTarget(chapter);
  const [demo, setDemo] = useState<string | null>(null);
  const { apply } = progress;

  // Where to pick up next time: written only when it changes.
  useEffect(() => {
    apply({ type: "open", chapter: chapter.id });
  }, [apply, chapter.id]);

  // A new chapter: the reader starts at its heading (or the feature the address names), and hears its name once.
  useEffect(() => {
    const id = window.requestAnimationFrame(() => {
      const el = target ? document.getElementById(target) : null;
      if (el) {
        el.scrollIntoView({ block: "start" });
        el.focus({ preventScroll: true });
      } else if (!document.activeElement || document.activeElement === document.body) {
        heading.current?.focus({ preventScroll: true });
      }
    });
    return () => window.cancelAnimationFrame(id);
  }, [target, chapter.id]);

  const go = useCallback((c: ChapterSummary | undefined) => c && navigate(discoverHref({ kind: "chapter", release: release.id, chapter: c.id })), [navigate, release.id]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || hasOpenOverlay() || editable(e.target)) return;
      const inRail = e.target instanceof HTMLElement && Boolean(e.target.closest(`.${styles.railNav}`));
      if (e.key === "ArrowRight") go(chapters[chapter.index + 1]);
      else if (e.key === "ArrowLeft") go(chapters[chapter.index - 1]);
      // Home and End scroll the page everywhere else; in the rail they go to the first and last chapter.
      else if (inRail && e.key === "Home") go(chapters[0]);
      else if (inRail && e.key === "End") go(chapters[chapters.length - 1]);
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [go, chapters, chapter.index]);

  const openDemo = useCallback((id: string) => {
    setDemo(id);
    window.requestAnimationFrame(() => document.querySelector(`[data-sample="${CSS.escape(id)}"]`)?.scrollIntoView({ block: "nearest" }));
  }, []);

  const done = progress.done.has(chapter.id);

  return (
    <article aria-labelledby="chapter-title" data-chapter={chapter.id} data-testid="discover-chapter" data-layout={chapter.presentation.layout}>
      <Rail release={release} chapters={chapters} current={chapter.id} done={progress.done} />
      <header className={styles.chapterHead} data-art={chapter.presentation.art}>
        <p className={styles.eyebrow}>
          {chapter.eyebrow}
          <span className="sr-only"> of {String(chapters.length).padStart(2, "0")}</span>
        </p>
        <h1 id="chapter-title" ref={heading} tabIndex={-1} className={cn(styles.chapterName, styles.focusTarget)}>
          {chapter.title}
        </h1>
        <p className={styles.headline}>{chapter.headline}</p>
        {done && (
          <p className={styles.chapterStatus} data-testid="discover-chapter-status">
            <Check className="h-4 w-4" aria-hidden /> Explored
          </p>
        )}
      </header>
      <div className={styles.steps}>
        <WhatChanged chapter={chapter} ctx={ctx} target={target} />
        <WhyItMatters chapter={chapter} />
        <ExperienceIt chapter={chapter} open={demo} onOpen={setDemo} />
        <UseIt release={release} chapter={chapter} ctx={ctx} onDemonstration={openDemo} />
      </div>
      <Foot release={release} chapters={chapters} chapter={chapter} progress={progress} />
    </article>
  );
}
