"use client";

import Link from "next/link";
import { CheckCircle2, Circle, CircleDot, RefreshCw, RotateCcw } from "lucide-react";
import { LoadingState } from "@/components/ui/loaders";
import type { ContextSnapshot, EvidenceRef, Measure, Provenance, TopicState } from "@/lib/continuity/types";
import { measureText } from "@/lib/continuity/learning";
import { cn, formatDate } from "@/lib/utils";
import styles from "./continuity.module.css";

/* ════════════════════════════════════════════════════════════════
   ECHO CONTINUITY — the small pieces every Continuity surface shares
   Freshness, provenance, a learning state, a measure, evidence and an
   empty state. Presentational only: they show what they're given and
   write nothing. A state always has its word, not just its colour; a
   measure that can't be worked out says why instead of showing 0%.
   ════════════════════════════════════════════════════════════════ */

/* ── how current the records are ───────────────────────────── */

export function FreshnessIndicator({
  sync,
  loading = false,
  onRefresh,
  refreshing = false,
}: {
  sync: ContextSnapshot["sync"];
  loading?: boolean;
  /** Offered only where it does something: a signed-in account's sync. */
  onRefresh?: () => void;
  refreshing?: boolean;
}) {
  return (
    <p className={styles.freshness} data-state={loading ? "loading" : sync.state} data-testid="continuity-freshness">
      <span className={styles.freshnessDot} aria-hidden />
      <span>{loading ? "Loading your records…" : sync.label}</span>
      {onRefresh && (
        <button type="button" className={styles.refresh} onClick={onRefresh} aria-busy={refreshing} disabled={refreshing} data-testid="continuity-refresh">
          <RefreshCw className="h-3.5 w-3.5" aria-hidden />
          {refreshing ? "Checking…" : "Refresh"}
        </button>
      )}
    </p>
  );
}

const PROVENANCE: Record<Provenance, string> = {
  verified: "Synced",
  local: "On this device",
  estimate: "Your estimate",
  assumption: "Assumed",
  missing: "Not recorded",
};

export function ProvenanceTag({ provenance }: { provenance: Provenance }) {
  return (
    <span className={styles.prov} data-prov={provenance}>
      {PROVENANCE[provenance]}
    </span>
  );
}

/* ── a topic's learning state ──────────────────────────────── */

export const STATE_LABEL: Record<TopicState, string> = {
  notStarted: "Not started",
  inProgress: "In progress",
  completed: "Completed",
  revisionDue: "Revision due",
};

const STATE_ICON = { notStarted: Circle, inProgress: CircleDot, completed: CheckCircle2, revisionDue: RotateCcw } as const;

export function LearningStateBadge({ state }: { state: TopicState }) {
  const Icon = STATE_ICON[state];
  return (
    <span className={styles.state} data-state={state} data-testid="learning-state">
      <Icon className="h-3 w-3" aria-hidden />
      {STATE_LABEL[state]}
    </span>
  );
}

/* ── a measure ─────────────────────────────────────────────── */

/** A measure in words, with a bar only when there is something on it: no row of empty 0% bars. */
export function MeasureView({ measure, label, scope = false }: { measure: Measure; label: string; scope?: boolean }) {
  const shown = measure.status === "available" && measure.numerator > 0;
  return (
    <div className={styles.measure} data-testid="continuity-measure" data-status={measure.status}>
      <span>
        <strong className={styles.measureLabel}>{label}:</strong> {measureText(measure)}
        {scope && measure.status === "available" ? ", since you started" : ""}
      </span>
      {shown && (
        <span className={styles.meter} role="img" aria-label={`${label}: ${measureText(measure)}`}>
          <span className={styles.meterFill} style={{ width: `${Math.max(2, Math.round(measure.ratio * 100))}%` }} />
        </span>
      )}
    </div>
  );
}

/* ── evidence ──────────────────────────────────────────────── */

const SOURCE: Record<EvidenceRef["source"]["collection"], string> = {
  journal: "Daily Journal",
  revisions: "Revision Tracker",
  subjects: "Subject Progress",
  plans: "Roadmap",
  goals: "Short Term Goals",
  focus: "Focus",
  profile: "Settings",
};

/** The records a statement rests on: what each one is, how it was read, its day, how current it is, and where to see it. */
export function EvidenceList({ evidence, id, onOpen }: { evidence: EvidenceRef[]; id?: string; onOpen?: () => void }) {
  if (!evidence.length) {
    return (
      <p id={id} className={styles.fine}>
        This suggestion doesn&apos;t rest on any record yet: it&apos;s a way to begin.
      </p>
    );
  }
  return (
    <ul id={id} className={styles.evidence} data-testid="continuity-evidence">
      {evidence.map((e, i) => (
        <li key={`${e.source.collection}:${e.source.id}:${e.entity?.id ?? ""}:${i}`} className={styles.evidenceItem}>
          <span className={styles.evidenceLabel}>{e.entity?.label ?? SOURCE[e.source.collection]}</span>
          <span className={styles.evidenceBasis}>{e.basis}</span>
          <span className={styles.evidenceMeta}>
            {e.measure && (
              <span>
                {e.measure.value} {e.measure.unit}
              </span>
            )}
            {e.date && <span>{formatDate(e.date)}</span>}
            {e.period && (
              <span>
                {formatDate(e.period.start)} to {formatDate(e.period.end)}
              </span>
            )}
            <ProvenanceTag provenance={e.current ? e.provenance : "missing"} />
            {e.href && (
              <Link href={e.href} onClick={onOpen}>
                Open in {SOURCE[e.source.collection]}
              </Link>
            )}
          </span>
        </li>
      ))}
    </ul>
  );
}

/* ── empty states ──────────────────────────────────────────── */

export type EmptyKind = "loading" | "noSubjects" | "noSyllabus" | "noCompleted" | "noRevisions" | "noJournal" | "permission" | "stale";

const EMPTY: Record<EmptyKind, { title: string; body: string }> = {
  loading: { title: "Loading your records", body: "Echo waits for your records before it says anything about them." },
  noSubjects: { title: "No subjects yet", body: "Add your subjects and their topics in Subject Progress. Echo then follows what you've completed and what's due for revision, topic by topic." },
  noSyllabus: { title: "No topics in your syllabus yet", body: "Your subjects have no topics, so there's nothing to measure coverage against. Add topics in Subject Progress." },
  noCompleted: { title: "Nothing completed yet", body: "When you record a topic as completed in your journal, or mark it Revised or Mastered, it shows here." },
  noRevisions: { title: "Nothing in your revision queue", body: "A topic joins the queue when you complete it. Its first revision is due the day after." },
  noJournal: { title: "Nothing recorded yet", body: "Tell Echo what you studied today, or fill in today's journal. Echo builds on what you record, and never on guesses." },
  permission: { title: "Health readings are off", body: "Echo reads health readings only when you allow it, for this sitting. Nothing else changes." },
  stale: { title: "Showing this device's copy", body: "Your records couldn't be checked with your account just now. What you see is what this device has; it updates when the connection is back." },
};

export function EmptyState({ kind, title, body, children, className }: { kind: EmptyKind; title?: string; body?: string; children?: React.ReactNode; className?: string }) {
  const e = EMPTY[kind];
  if (kind === "loading") {
    // The app's own wait (Three-Body), the status itself; nothing about the records is said until they're in.
    return (
      <div className={cn(styles.empty, className)} data-testid="continuity-empty" data-kind={kind}>
        <LoadingState scope="inline" label={title ?? e.title} />
        <p className={styles.emptyBody}>{body ?? e.body}</p>
      </div>
    );
  }
  return (
    <div className={cn(styles.empty, className)} data-testid="continuity-empty" data-kind={kind}>
      <p className={styles.emptyTitle}>{title ?? e.title}</p>
      <p className={styles.emptyBody}>{body ?? e.body}</p>
      {children}
    </div>
  );
}
