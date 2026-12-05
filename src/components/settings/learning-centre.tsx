"use client";

import { useMemo, useState } from "react";
import { Check, Compass, Hand, PlayCircle, Search } from "lucide-react";
import { useChronicle } from "@/lib/store";
import { useFeatureAccess } from "@/components/features/feature-access";
import { useWalkthrough } from "@/components/walkthrough/walkthrough-context";
import { Motif } from "@/components/walkthrough/player/motifs";
import { canAccessFeature } from "@/lib/features";
import { LEARNING_GROUPS, WALKTHROUGHS, durationShort, type WalkthroughMeta } from "@/lib/walkthroughs/registry";
import { INTROS } from "@/lib/walkthroughs/lumen";
import { resumeChapter, statusWord, walkthroughStatus } from "@/lib/walkthroughs/progress";
import { cn } from "@/lib/utils";

/* ════════════════════════════════════════════════════════════════
   PROJECT LUMEN — the Learning Centre
   Every lesson in one calm place, grouped the way a student thinks
   about their preparation: getting started, the intelligent helpers,
   direction and discipline, study, their personal space, and help. Each
   says what the feature is for, how long the lesson takes, and where
   the student stands with it, and opens straight into Show me, Let me
   try, or (where the page has one) Guide me. Only lessons for features
   this account can use are listed.

   Progress is said quietly, as encouragement: no scores, no streaks.
   ════════════════════════════════════════════════════════════════ */

export function LearningCentre() {
  const { open, prepare, availability } = useWalkthrough();
  const access = useFeatureAccess();
  const records = useChronicle((s) => s.profile.walkthroughs);
  const [query, setQuery] = useState("");

  const offered = useMemo(
    () =>
      WALKTHROUGHS.filter((w) => {
        if (w.id === "echo") return availability.echo;
        if (w.id === "focus") return availability.focus;
        if (w.id === "feedback") return availability.help;
        if (w.id === "product-review") return availability.account;
        return !w.feature || canAccessFeature(access, w.feature);
      }),
    [availability, access],
  );

  const q = query.trim().toLowerCase();
  const shown = q ? offered.filter((w) => `${w.title} ${w.purpose} ${INTROS[w.id].headline}`.toLowerCase().includes(q)) : offered;
  const done = offered.filter((w) => walkthroughStatus(records?.[w.id], w.version) === "completed").length;

  return (
    <div className="space-y-5" data-testid="learning-centre">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-paper/70">
          {done === 0 ? "Short lessons on example records. Nothing you do in them is saved." : `${done} of ${offered.length} explored. Come back whenever something's new.`}
        </p>
        <label className="relative block sm:w-64">
          <span className="sr-only">Find a lesson</span>
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-paper/45" aria-hidden />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Find a lesson"
            className="field h-11 w-full rounded-full border border-line bg-paper/[0.03] pl-9 pr-4 text-sm text-paper placeholder:text-paper/45"
          />
        </label>
      </div>

      {shown.length === 0 && <p className="rounded-2xl border border-dashed border-line px-4 py-6 text-center text-sm text-paper/60">No lesson matches “{query}”.</p>}

      {LEARNING_GROUPS.map((g) => {
        const items = shown.filter((w) => w.group === g.id);
        if (!items.length) return null;
        return (
          <section key={g.id} aria-labelledby={`learn-${g.id}`}>
            <div className="mb-2.5 flex items-baseline gap-2">
              <h3 id={`learn-${g.id}`} className="text-[0.95rem] font-semibold tracking-snugg text-paper">
                {g.title}
              </h3>
              <p className="hidden text-[0.78rem] text-paper/55 sm:block">{g.line}</p>
            </div>
            <ul className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {items.map((w) => (
                <li key={w.id}>
                  <LessonCard meta={w} records={records} onOpen={(view) => open(w.id, view)} onPrepare={prepare} />
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

function LessonCard({
  meta,
  records,
  onOpen,
  onPrepare,
}: {
  meta: WalkthroughMeta;
  records: ReturnType<typeof useChronicle.getState>["profile"]["walkthroughs"];
  onOpen: (view: "show" | "try" | "guide") => void;
  onPrepare: () => void;
}) {
  const record = records?.[meta.id];
  const status = walkthroughStatus(record, meta.version);
  const word = statusWord(status, record);
  const resuming = resumeChapter(record, meta.version) > 0;
  const finished = status === "completed";
  const intro = INTROS[meta.id];
  return (
    <article className="flex h-full flex-col overflow-hidden rounded-2xl border border-line bg-card shadow-soft" aria-labelledby={`lesson-${meta.id}`}>
      <div className="flex items-start gap-3 p-3.5">
        <div className="grid h-[4.5rem] w-[6.5rem] shrink-0 place-items-center overflow-hidden rounded-xl border border-line bg-paper/[0.02] px-1.5">
          <Motif id={intro.motif} play={false} />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <h4 id={`lesson-${meta.id}`} className="text-[0.92rem] font-semibold text-paper">
              {meta.title}
            </h4>
            <span
              className={cn(
                "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[0.64rem] font-semibold",
                finished ? "bg-positive/10 text-positive" : status === "new" ? "bg-accent/10 text-paper/80" : "bg-warning/10 text-warning",
              )}
            >
              {finished && <Check className="h-3 w-3" strokeWidth={3} aria-hidden />}
              {word}
            </span>
          </div>
          <p className="mt-0.5 line-clamp-2 text-[0.78rem] leading-relaxed text-paper/65">{meta.purpose}</p>
          <p className="mt-1 text-[0.7rem] font-medium text-paper/50">{durationShort(meta.seconds)} to watch</p>
        </div>
      </div>
      <div className="mt-auto flex flex-wrap gap-1.5 border-t border-line px-3 py-2.5">
        <button
          type="button"
          onClick={() => onOpen("show")}
          onPointerEnter={onPrepare}
          onFocus={onPrepare}
          aria-label={`${resuming ? "Continue" : "Show me"}: ${meta.title}`}
          className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-accent px-3.5 text-[0.78rem] font-semibold text-accent-fg shadow-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/45"
        >
          <PlayCircle className="h-4 w-4" aria-hidden />
          {resuming ? "Continue" : finished ? "Watch again" : "Show me"}
        </button>
        <button
          type="button"
          onClick={() => onOpen("try")}
          onPointerEnter={onPrepare}
          aria-label={`Let me try: ${meta.title}`}
          className="lg-clear inline-flex min-h-10 items-center gap-1.5 rounded-full border border-line px-3.5 text-[0.78rem] font-semibold text-paper focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/45"
        >
          <Hand className="h-4 w-4" aria-hidden /> Let me try
        </button>
        {meta.guide && (
          <button
            type="button"
            onClick={() => onOpen("guide")}
            onPointerEnter={onPrepare}
            aria-label={`Guide me on the ${meta.title} page`}
            title="Opens the page with a light guide. It changes nothing."
            className="inline-flex min-h-10 items-center gap-1.5 rounded-full px-3 text-[0.78rem] font-semibold text-paper/70 hover:text-paper focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/45"
          >
            <Compass className="h-4 w-4" aria-hidden /> Guide me
          </button>
        )}
      </div>
    </article>
  );
}
