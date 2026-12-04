"use client";

import { Activity, AudioLines, ChevronRight, CircleCheck, NotebookPen, Target, TriangleAlert, type LucideIcon } from "lucide-react";
import type { CaptureSection } from "@/lib/daily-capture";
import type { CategoryView } from "@/lib/project-one/summary";
import type { ReconcileQuestion } from "@/lib/project-one/reconcile";
import { cn } from "@/lib/utils";
import styles from "./project-one.module.css";

/* ════════════════════════════════════════════════════════════════
   PROJECT ONE — Your day, on opening
   One question ("What did you do today?"), Echo at the centre, the
   four categories for entering it yourself, then a few quick things.
   Nothing long shows until the student picks where to go, and no
   category has to be filled: each says where it stands, plainly.
   ════════════════════════════════════════════════════════════════ */

export const CATEGORY_ICON: Record<CaptureSection, LucideIcon> = {
  day: NotebookPen,
  life: Activity,
  goals: Target,
  habit: CircleCheck,
};

export function Ask({ title, lede }: { title: string; lede: string }) {
  return (
    <div className={styles.ask}>
      <h2 className={styles.askTitle} data-testid="day-ask">
        {title}
      </h2>
      <p className={styles.askLede}>{lede}</p>
    </div>
  );
}

export function Categories({ views, onOpen, withEcho = true }: { views: CategoryView[]; onOpen: (id: CaptureSection) => void; withEcho?: boolean }) {
  return (
    <section className={styles.section} aria-labelledby="day-manual-title">
      <div className={styles.sectionHead}>
        {/* "Prefer to…" only where there's something else to prefer it to: Echo above it. */}
        <h3 id="day-manual-title" className={styles.sectionTitle}>
          {withEcho ? "Prefer to enter it yourself?" : "Enter it yourself"}
        </h3>
        <p className={styles.sectionHint}>Open any of them. None has to be filled.</p>
      </div>
      <div className={styles.categories}>
        {views.map((v, i) => {
          const Icon = CATEGORY_ICON[v.id];
          return (
            <button
              key={v.id}
              type="button"
              className={styles.category}
              data-tone={v.tone}
              onClick={() => onOpen(v.id)}
              aria-keyshortcuts={String(i + 1)}
              data-testid={`day-category-${v.id}`}
            >
              <span className={styles.categoryIcon} aria-hidden>
                <Icon className="h-5 w-5" strokeWidth={2} />
              </span>
              <span className={styles.categoryName}>{v.name}</span>
              <span className={styles.categoryTag}>{v.tagline}</span>
              <span className={styles.categoryStatus}>
                <span className={styles.dot} aria-hidden />
                <span className="min-w-0" data-testid={`day-category-${v.id}-status`}>
                  {v.status}
                </span>
              </span>
              {v.detail && <span className={styles.categoryDetail}>{v.detail}</span>}
              <ChevronRight className={cn(styles.categoryChevron, "h-4 w-4")} aria-hidden />
            </button>
          );
        })}
      </div>
    </section>
  );
}

/** What Echo saved to this day while Your day was open: already in the records. */
export function EchoSaved({ items, onDismiss }: { items: { id: string; label: string; after: string | null }[]; onDismiss?: () => void }) {
  if (!items.length) return null;
  return (
    <div className={cn(styles.notice, styles.noticeAccent)} role="status" data-testid="day-echo-saved">
      <AudioLines className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden />
      <div className="min-w-0 flex-1">
        <p className="font-semibold text-paper">
          Echo saved {items.length === 1 ? "1 change" : `${items.length} changes`} to this day
        </p>
        <ul className="mt-1 space-y-0.5 text-[0.8rem] text-paper/70">
          {items.slice(0, 6).map((x) => (
            <li key={x.id}>
              {x.label}
              {x.after ? <span className="text-paper/55"> · now {x.after}</span> : null}
            </li>
          ))}
          {items.length > 6 && <li>and {items.length - 6} more</li>}
        </ul>
        <p className="mt-1 text-[0.76rem] text-paper/55">They&apos;re in your records already. Anything you enter here is added on top.</p>
      </div>
      {onDismiss && (
        <button type="button" onClick={onDismiss} className="self-start text-[0.76rem] font-semibold text-accent hover:underline">
          OK
        </button>
      )}
    </div>
  );
}

/** Where Echo's save and the student's own entry disagree: a choice each, nothing guessed. */
export function Questions({ questions, onAnswer }: { questions: ReconcileQuestion[]; onAnswer: (q: ReconcileQuestion, option: ReconcileQuestion["options"][number]) => void }) {
  if (!questions.length) return null;
  return (
    <section aria-labelledby="day-questions-title" className="mt-4" data-testid="day-questions">
      <h3 id="day-questions-title" className="flex items-center gap-2 text-[0.92rem] font-semibold text-paper">
        <TriangleAlert className="h-4 w-4 text-warning" aria-hidden />
        {questions.length === 1 ? "One thing to settle before you finish" : `${questions.length} things to settle before you finish`}
      </h3>
      {questions.map((q) => (
        <div key={q.id} className={styles.question} role="group" aria-label={q.title} data-testid="day-question">
          <p className="text-[0.88rem] font-semibold text-paper">{q.title}</p>
          <p className="mt-0.5 text-[0.8rem] text-paper/70">{q.detail}</p>
          <div className={styles.options}>
            {q.options.map((o) => (
              <button key={o.id} type="button" className={styles.option} data-holding={o.id === q.holding ? "" : undefined} onClick={() => onAnswer(q, o)} data-testid={`day-question-${o.id}`}>
                {o.label}
              </button>
            ))}
          </div>
          <p className="mt-2 text-[0.72rem] text-paper/55">Until you choose, your entry keeps your own value.</p>
        </div>
      ))}
    </section>
  );
}
