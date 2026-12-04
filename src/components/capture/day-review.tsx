"use client";

import { AudioLines, Check, Clock, CloudOff, Link2, Pencil, RotateCcw, Sparkles, TriangleAlert, type LucideIcon } from "lucide-react";
import type { CaptureSection } from "@/lib/daily-capture";
import type { ReviewLine } from "@/lib/project-one/review";
import type { ReconcileQuestion } from "@/lib/project-one/reconcile";
import { cn } from "@/lib/utils";
import { Questions } from "./day-overview";
import styles from "./project-one.module.css";

/* ════════════════════════════════════════════════════════════════
   PROJECT ONE — Review & finish, and the end of an entry
   The review lists what saving will do, grouped where it's written,
   apart from what is already in the records (Echo's saves), what
   follows on its own (connected habits, Subject Progress) and what
   still needs a choice. Finishing waits only for those choices.

   The end says what really happened: saved and synced, saved on this
   device, still on its way, or partly saved, with each section that
   didn't save kept as it was and a retry for it alone. Nothing claims
   the cloud has it before the account says so.
   ════════════════════════════════════════════════════════════════ */

export interface ReviewGroup {
  section: CaptureSection;
  title: string;
  icon: LucideIcon;
  lines: ReviewLine[];
  /** A message from the section that saving would stop at (a day over 24 hours, a reading out of range). */
  problem?: string | null;
}

export function ReviewView({
  groups,
  connected,
  echoSaved,
  questions,
  onAnswer,
  onEdit,
  saved,
}: {
  groups: ReviewGroup[];
  /** What follows from these changes on its own, in words. */
  connected: string[];
  echoSaved: { id: string; label: string; after: string | null }[];
  questions: ReconcileQuestion[];
  onAnswer: (q: ReconcileQuestion, o: ReconcileQuestion["options"][number]) => void;
  onEdit: (section: CaptureSection) => void;
  /** What the day already holds, for context: "Daily Journal: 4h 30m recorded". */
  saved: string[];
}) {
  const pending = groups.filter((g) => g.lines.length || g.problem);
  return (
    <div data-testid="day-review">
      <div className={styles.ask}>
        <h2 className={styles.askTitle}>Review your day</h2>
        <p className={styles.askLede}>
          {pending.length ? "Here's what finishing will save. Change anything first if you like." : "There's nothing new to save. Your day is as it was."}
        </p>
      </div>

      <Questions questions={questions} onAnswer={onAnswer} />

      {pending.map((g) => {
        const Icon = g.icon;
        return (
          <section key={g.section} className={styles.group} aria-labelledby={`review-${g.section}`} data-testid={`review-group-${g.section}`}>
            <div className={styles.groupHead}>
              <h3 id={`review-${g.section}`} className={styles.groupTitle}>
                <Icon className="h-4 w-4 text-accent" aria-hidden /> {g.title}
                <span className="rounded-full bg-accent/10 px-2 py-0.5 text-[0.68rem] font-semibold text-accent">Not saved yet</span>
              </h3>
              <button type="button" onClick={() => onEdit(g.section)} className="inline-flex min-h-9 items-center gap-1 rounded-full px-3 text-[0.78rem] font-semibold text-accent hover:bg-accent/10" data-testid={`review-edit-${g.section}`}>
                <Pencil className="h-3.5 w-3.5" aria-hidden /> Edit
              </button>
            </div>
            {g.problem && (
              <p className="mt-2 flex items-start gap-2 text-[0.8rem] text-danger" role="alert">
                <TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden /> {g.problem}
              </p>
            )}
            <ul className={styles.lines}>
              {g.lines.map((l) => (
                <li key={l.id} className={styles.line} data-kind={l.kind}>
                  <span className={styles.lineMark} aria-hidden />
                  <span>
                    {l.text}
                    {l.was && <span className={styles.lineWas}> · was {l.was}</span>}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        );
      })}

      {connected.length > 0 && (
        <section className={styles.group} aria-labelledby="review-connected" data-testid="review-connected">
          <h3 id="review-connected" className={styles.groupTitle}>
            <Link2 className="h-4 w-4 text-accent" aria-hidden /> Connected progress
            <span className="rounded-full bg-paper/[0.06] px-2 py-0.5 text-[0.68rem] font-semibold text-paper/65">Updates automatically</span>
          </h3>
          <ul className={styles.lines}>
            {connected.map((c) => (
              <li key={c} className={styles.line}>
                <Sparkles className="mt-0.5 h-3.5 w-3.5 text-accent" aria-hidden />
                <span>{c}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {echoSaved.length > 0 && (
        <section className={styles.group} aria-labelledby="review-echo" data-testid="review-echo">
          <h3 id="review-echo" className={styles.groupTitle}>
            <AudioLines className="h-4 w-4 text-accent" aria-hidden /> Already saved by Echo
          </h3>
          <ul className={styles.lines}>
            {echoSaved.map((x) => (
              <li key={x.id} className={styles.line}>
                <Check className="mt-0.5 h-3.5 w-3.5 text-positive" aria-hidden />
                <span>
                  {x.label}
                  {x.after ? <span className={styles.lineWas}> · now {x.after}</span> : null}
                </span>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-[0.74rem] text-paper/55">Confirmed in Echo and in your records already: finishing doesn&apos;t save them again.</p>
        </section>
      )}

      {saved.length > 0 && (
        <section className={cn(styles.group, "bg-paper/[0.02]")} aria-labelledby="review-saved">
          <h3 id="review-saved" className={styles.groupTitle}>
            <Check className="h-4 w-4 text-positive" aria-hidden /> Saved earlier for this day
          </h3>
          <ul className={styles.lines}>
            {saved.map((s) => (
              <li key={s} className={styles.line}>
                <span className={cn(styles.lineMark, "bg-positive")} aria-hidden />
                <span>{s}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

export interface DoneSummary {
  /** Sections that saved, in the student's words. */
  saved: string[];
  /** Sections that didn't, with why, kept as they were. */
  failed: { section: CaptureSection; name: string; message: string }[];
  /** Where the saved changes are. */
  cloud: "synced" | "pending" | "device" | "memory" | null;
  /** What moved because of it (goals, habits), from the engines. */
  progress: string[];
  /** A day newly accomplished, with the streak. */
  streak: number | null;
  echo: number;
}

const CLOUD: Record<NonNullable<DoneSummary["cloud"]>, { icon: LucideIcon; text: string }> = {
  synced: { icon: Check, text: "Saved and synced to your account." },
  pending: { icon: Clock, text: "Saved on this device. It's on its way to your account and syncs by itself." },
  device: { icon: Check, text: "Saved on this device." },
  memory: { icon: CloudOff, text: "Couldn't be kept on this device. Keep this page open and try again." },
};

export function DoneView({ summary, onRetry }: { summary: DoneSummary; onRetry: (section?: CaptureSection) => void }) {
  const partial = summary.failed.length > 0;
  const nothing = !summary.saved.length && !summary.echo;
  const tone = partial || summary.cloud === "memory" ? "problem" : summary.cloud === "pending" ? "pending" : "done";
  const cloud = summary.cloud ? CLOUD[summary.cloud] : null;
  return (
    <div className="pt-4 text-center" data-testid="day-done" data-tone={tone} data-cloud={summary.cloud ?? ""}>
      <span className={styles.doneMark} data-tone={tone} aria-hidden>
        {tone === "problem" ? (
          <TriangleAlert className="h-7 w-7" />
        ) : (
          <svg viewBox="0 0 24 24" className="h-8 w-8" fill="none" stroke="currentColor" strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round">
            <path className={styles.doneTick} d="M5 12.5l4.5 4.5L19 7.5" />
          </svg>
        )}
      </span>
      <h2 className={cn(styles.askTitle, "mt-5")} data-testid="day-done-title">
        {partial ? (summary.saved.length ? "Part of your day is recorded." : "Your day isn't saved yet.") : nothing ? "Nothing new to save." : "Your day is recorded."}
      </h2>
      {cloud && (
        <p className={cn(styles.askLede, "inline-flex items-center gap-1.5")} role="status" data-testid="day-done-cloud">
          <cloud.icon className="h-4 w-4 shrink-0" aria-hidden /> {cloud.text}
        </p>
      )}

      {summary.saved.length > 0 && (
        <ul className="mx-auto mt-5 flex max-w-md flex-wrap justify-center gap-2" aria-label="Saved">
          {summary.saved.map((s) => (
            <li key={s} className="inline-flex items-center gap-1.5 rounded-full bg-positive/10 px-3 py-1.5 text-[0.8rem] font-semibold text-positive">
              <Check className="h-3.5 w-3.5" aria-hidden /> {s}
            </li>
          ))}
        </ul>
      )}
      {summary.echo > 0 && (
        <p className="mt-3 text-[0.8rem] text-paper/60">
          {summary.echo === 1 ? "1 change" : `${summary.echo} changes`} from Echo were saved earlier.
        </p>
      )}

      {partial && (
        <div className="mx-auto mt-5 max-w-lg space-y-2 text-left" role="alert" data-testid="day-done-failed">
          {summary.failed.map((f) => (
            <div key={f.section} className={styles.question}>
              <p className="text-[0.86rem] font-semibold text-paper">{f.name} didn&apos;t save</p>
              <p className="mt-0.5 text-[0.8rem] text-paper/70">{f.message} Your changes there are still here.</p>
              <button type="button" onClick={() => onRetry(f.section)} className="mt-2 inline-flex min-h-10 items-center gap-1.5 rounded-full border border-line px-3.5 text-[0.8rem] font-semibold text-paper hover:border-accent/50" data-testid={`day-retry-${f.section}`}>
                <RotateCcw className="h-3.5 w-3.5" aria-hidden /> Open {f.name} and try again
              </button>
            </div>
          ))}
        </div>
      )}

      {(summary.progress.length > 0 || summary.streak) && !partial && (
        <div className="mx-auto mt-6 max-w-md rounded-2xl border border-line bg-paper/[0.025] p-4 text-left" data-testid="day-done-progress">
          <p className="flex items-center gap-2 text-[0.84rem] font-semibold text-paper">
            <Sparkles className="h-4 w-4 text-accent" aria-hidden /> What moved
          </p>
          <ul className="mt-1.5 space-y-1 text-[0.8rem] text-paper/75">
            {summary.streak ? <li>A new day accomplished: {summary.streak === 1 ? "your first in a row" : `${summary.streak} days in a row`}.</li> : null}
            {summary.progress.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        </div>
      )}
      <p className="mt-6 text-[0.78rem] text-paper/55">You can add more to this day at any time.</p>
    </div>
  );
}
