"use client";

import { useEffect, useId, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Check, ChevronDown, Flag, Pause, Pencil, Play, RotateCcw, Trash2 } from "lucide-react";
import type { Goal, GoalStatus, ISODate } from "@/lib/types";
import { goalCategory, milestoneCounts, type GoalData, type GoalProgress } from "@/lib/goals";
import { goalCapability, goalTypeOf } from "@/lib/intent/capabilities";
import { explainGoal, goalSourceText, periodLabelOf } from "@/lib/intent/goal-adapter";
import { achievementLine, attentionText, dayLabel, needsAttention, paceLine, progressFigure, rawPercent, remainingText, targetReached, timeLeft, trackingOf } from "@/lib/ascend";
import { useChronicle } from "@/lib/store";
import { useMatchMedia } from "@/lib/hooks";
import { Button } from "@/components/ui/button";
import { Segmented } from "@/components/ui/misc";
import { cn, formatDate } from "@/lib/utils";
import { AchievementRing } from "./ascend-achievement-ring";
import { Celebration } from "./ascend-celebration";
import { ProgressUpdater, RecordLink, StatusPill } from "./ascend-parts";
import { HistorySection, LinksSection, NotesSection, RoadmapSection, StepsSection } from "./goal-sections";
import { GoalOffers } from "./nexus-goal-offers";
import styles from "./ascend.module.css";

/* ════════════════════════════════════════════════════════════════
   PROJECT ASCEND — the Goal Workspace
   One goal, as a page of its own: its name, where it stands, the time
   it has, and the one thing to do next, then what remains, in plain
   words, and how it progresses. The rest of what a goal holds (steps,
   history, Roadmap plans, journal days and files, notes) is a section
   each, closed until wanted. Edit, pause, reopen and delete are there,
   at the end, out of the way.

   A numbered goal gets the Achievement Ring; a checklist its steps as
   a sequence; a goal with no number a seal, and no percentage. Pace is
   only said for amounts that add up day by day.
   ════════════════════════════════════════════════════════════════ */

const STATUSES: GoalStatus[] = ["Active", "Completed", "Paused", "Missed"];

export function AscendWorkspace({
  p,
  data,
  today,
  roadmapEnabled,
  celebrating,
  highlight,
  onBack,
  onEdit,
  onDelete,
  onComplete,
  onUndoComplete,
  onSetStatus,
  onSeeAchievements,
}: {
  p: GoalProgress;
  data: GoalData;
  today: ISODate;
  roadmapEnabled: boolean;
  celebrating: boolean;
  highlight: boolean;
  onBack: () => void;
  onEdit: (focusDeadline?: boolean) => void;
  onDelete: (g: Goal) => void;
  onComplete: (p: GoalProgress) => void;
  onUndoComplete: (p: GoalProgress) => void;
  onSetStatus: (p: GoalProgress, s: GoalStatus) => void;
  onSeeAchievements: () => void;
}) {
  const g = p.goal;
  const kind = trackingOf(g);
  const cap = goalCapability(goalTypeOf(g));
  const subjectName = useChronicle((s) => s.subjects.find((x) => x.id === g.linkedSubjectId)?.name);
  const wide = useMatchMedia("(min-width: 640px)");
  const [updating, setUpdating] = useState(false);
  const [saved, setSaved] = useState(false);
  const figure = progressFigure(p);
  const raw = rawPercent(p);
  const time = timeLeft(p, today);
  const reached = targetReached(p);
  const active = g.status === "Active";
  const remain = remainingText(p);
  const pace = paceLine(p);
  const attention = needsAttention(p, today);
  const steps = milestoneCounts(g);
  const explanation = explainGoal(g, subjectName);
  const reading = figure ? `${figure.current}${figure.target ? ` of ${figure.target}` : ""}${figure.unit ? ` ${figure.unit}` : ""}` : "";
  const linkCount = (g.journalDates?.length ?? 0) + (g.fileIds?.length ?? 0);
  const noteCount = g.notes?.length ?? 0;

  useEffect(() => {
    setUpdating(false);
  }, [g.id]);

  return (
    <article className={styles.workspace} aria-labelledby="ascend-goal-title" data-testid="goal-workspace" data-goal-id={g.id} data-kind={kind} data-highlight={highlight ? "true" : undefined}>
      <div className={styles.workspaceTop}>
        <button type="button" className={styles.backButton} onClick={onBack} data-testid="goal-workspace-back">
          <ArrowLeft className="h-4 w-4" aria-hidden /> Back to goals
        </button>
        <Button variant="ghost" size="sm" onClick={() => onEdit()} data-testid="goal-edit">
          <Pencil className="h-3.5 w-3.5" aria-hidden /> Edit goal
        </Button>
      </div>

      <header className={styles.wsHero}>
        <div className={styles.wsVisual}>
          {raw != null ? (
            <AchievementRing
              memoryKey={`${g.id}:ring`}
              value={raw}
              size={wide ? 184 : 148}
              state={g.status === "Completed" ? "complete" : g.status === "Paused" ? "paused" : p.window.closed || p.overdue ? "ended" : "active"}
              celebrate={celebrating}
              label={`${reading}, ${raw}%`}
            >
              <span className={styles.ringPct}>
                {raw}
                <span className={styles.ringPctSign}>%</span>
              </span>
              <span className={styles.ringSub}>{kind === "steps" ? "of the steps" : "of the target"}</span>
            </AchievementRing>
          ) : (
            <span className={styles.wsSeal} data-done={g.status === "Completed" ? "true" : undefined} aria-hidden>
              {g.status === "Completed" ? (
                <svg viewBox="0 0 24 24" className={styles.wsSealCheck}>
                  <path d="M6 12.5l4 4L18 8.5" pathLength={1} />
                </svg>
              ) : (
                <Flag className="h-9 w-9" />
              )}
            </span>
          )}
        </div>

        <div className={styles.wsText}>
          <p className={styles.wsEyebrow}>
            {goalCategory(g)} · {periodLabelOf(g, today)}
          </p>
          <h1 id="ascend-goal-title" className={styles.wsTitle}>
            {g.title}
          </h1>
          <div className={styles.wsStatus}>
            <StatusPill p={p} />
            {time && (
              <span className={styles.focusTime} data-tone={time.tone}>
                {time.text}
              </span>
            )}
          </div>
          {figure ? (
            <p className={styles.wsFigure} data-testid="goal-workspace-figure">
              <span className={styles.wsFigureNow}>{figure.current}</span>
              {figure.target && (
                <span className={styles.wsFigureOf}>
                  {" of "}
                  {figure.target}
                  {figure.unit ? ` ${figure.unit}` : ""}
                </span>
              )}
              {raw != null && raw > 100 && <span className={styles.wsBeyond}>{raw}% of the target</span>}
            </p>
          ) : kind === "done" ? (
            <p className={styles.wsWords}>{g.metricLabel?.trim() || (g.status === "Completed" ? "Done." : "No number to track: it's done when you say it is.")}</p>
          ) : (
            <p className={styles.wsWords}>{p.problem ?? "Nothing recorded yet."}</p>
          )}
          <p className={styles.wsSource}>{goalSourceText(p)}</p>

          {celebrating ? (
            <Celebration title={g.title} detail={achievementLine(p)} onContinue={onSeeAchievements} onUndo={() => onUndoComplete(p)} />
          ) : updating ? (
            <ProgressUpdater
              p={p}
              date={today}
              withNote
              onDone={(r) => {
                setUpdating(false);
                if (r === "saved") {
                  setSaved(true);
                  window.setTimeout(() => setSaved(false), 2600);
                }
              }}
            />
          ) : (
            <div className={styles.wsActions}>
              {active && (reached || kind === "done") ? (
                <>
                  <Button onClick={() => onComplete(p)} data-testid="goal-workspace-complete">
                    <Check className="h-4 w-4" aria-hidden /> Mark complete
                  </Button>
                  {/* A figure you keep yourself can still be corrected after the target. */}
                  {kind === "self" && (
                    <Button variant="ghost" onClick={() => setUpdating(true)} data-testid="goal-workspace-update">
                      Update progress
                    </Button>
                  )}
                </>
              ) : active && kind === "self" ? (
                <Button onClick={() => setUpdating(true)} data-testid="goal-workspace-update">
                  Update progress
                </Button>
              ) : active && kind === "auto" ? (
                <RecordLink goal={g} primary />
              ) : g.status === "Paused" ? (
                <Button onClick={() => onSetStatus(p, "Active")}>
                  <Play className="h-4 w-4" aria-hidden /> Resume
                </Button>
              ) : g.status === "Completed" || g.status === "Missed" ? (
                <Button variant="outline" onClick={() => onSetStatus(p, "Active")} data-testid="goal-reopen">
                  <RotateCcw className="h-4 w-4" aria-hidden /> Reopen
                </Button>
              ) : null}
              {saved && (
                <span className={styles.cardSaved} role="status">
                  <Check className="h-3.5 w-3.5" aria-hidden /> Progress saved
                </span>
              )}
            </div>
          )}
        </div>
      </header>

      <section className={styles.remain} aria-labelledby="ascend-remain-title" data-testid="goal-remaining">
        <h2 id="ascend-remain-title" className={styles.eyebrowTitle}>
          {g.status === "Completed" ? "What you achieved" : "What remains"}
        </h2>
        {g.status === "Completed" ? (
          <p className={styles.remainLead}>
            {g.completedOn ? `Completed ${formatDate(g.completedOn)}.` : "Completed."} {achievementLine(p)}.
          </p>
        ) : g.status === "Paused" ? (
          <p className={styles.remainLead}>Paused. It isn&apos;t judged on pace while it rests; resume it whenever you like.</p>
        ) : attention && !reached ? (
          <>
            <p className={styles.remainLead}>{attentionText(p, today)}</p>
            <div className={styles.recovery} role="group" aria-label="What to do next">
              {kind === "auto" ? <RecordLink goal={g} /> : kind === "self" ? (
                <button type="button" className={styles.recordLink} onClick={() => setUpdating(true)}>
                  Continue working
                </button>
              ) : null}
              <button type="button" className={styles.recordLink} onClick={() => onEdit()}>
                Update the goal
              </button>
              {g.deadline && (
                <button type="button" className={styles.recordLink} onClick={() => onEdit(true)}>
                  Adjust the date
                </button>
              )}
              <button type="button" className={styles.recordLink} onClick={() => onSetStatus(p, "Paused")}>
                Pause it for now
              </button>
            </div>
          </>
        ) : reached ? (
          <p className={styles.remainLead}>
            You&apos;ve reached the target{reading ? `: ${reading}` : ""}. It stays open until you mark it complete, so you decide when it&apos;s done.
          </p>
        ) : kind === "done" ? (
          <p className={styles.remainLead}>It&apos;s done when you mark it complete.</p>
        ) : (
          <>
            {remain && <p className={styles.remainLead}>{remain}.</p>}
            {pace && <p className={styles.remainPace}>{pace}</p>}
            {kind === "steps" && steps.total > 0 && <p className={styles.remainPace}>{`${steps.done} of ${steps.total} steps completed.`}</p>}
          </>
        )}
        {g.deadline && g.status !== "Completed" && <p className={styles.remainDates}>Target date: {formatDate(g.deadline)}.</p>}
      </section>

      {/* PROJECT NEXUS: a record that could keep this goal, or a category it fits better: offered, never applied for you. */}
      <GoalOffers key={g.id} goal={g} data={data} today={today} />

      <Panel title="How this goal progresses" defaultOpen={kind === "auto"} testId="goal-how">
        <div className={styles.how}>
          <p className={styles.howHeading}>{explanation.heading}</p>
          <p>{explanation.text}</p>
          <p className={styles.howFine}>{cap.counts}</p>
          <p className={styles.howFine}>{cap.missing}</p>
          {explanation.limitation && <p className={styles.howFine}>{explanation.limitation}</p>}
          {cap.usesPeriod && kind === "auto" && (
            <p className={styles.howFine}>
              Counting {dayLabel(p.window.start)} – {dayLabel(p.window.end)} ({p.window.label}).
            </p>
          )}
          {kind !== "done" && <p className={styles.howFine}>Reaching the target doesn&apos;t complete the goal: you mark it complete yourself.</p>}
          {explanation.action && kind === "auto" && (
            <Link href={explanation.action.href} className={styles.linkButton}>
              {explanation.action.label}
            </Link>
          )}
        </div>
      </Panel>

      <Panel title={steps.total ? `Steps · ${steps.done} of ${steps.total} done` : "Steps"} defaultOpen={kind === "steps"} testId="goal-steps">
        {!steps.total && <p className={styles.subheadHint}>Break the goal into steps you can tick off.</p>}
        <StepsSection goal={g} editable={g.status !== "Completed"} />
      </Panel>

      <Panel title="Progress history" testId="goal-history">
        <HistorySection p={p} data={data} />
      </Panel>

      {roadmapEnabled && (
        <Panel title="In your Roadmap" testId="goal-roadmap">
          <RoadmapSection goal={g} />
        </Panel>
      )}

      <Panel title={linkCount ? `Journal days and files · ${linkCount}` : "Journal days and files"} testId="goal-links">
        <LinksSection goal={g} />
      </Panel>

      <Panel title={noteCount ? `Notes · ${noteCount}` : "Notes"} testId="goal-notes">
        <NotesSection goal={g} />
      </Panel>

      <section className={styles.manage} aria-labelledby="ascend-manage-title" data-testid="goal-manage">
        <h2 id="ascend-manage-title" className={styles.eyebrowTitle}>
          Manage this goal
        </h2>
        <div className={styles.manageRow}>
          <div>
            <p className={styles.groupLabel}>Status</p>
            <Segmented
              label="Status"
              compact
              value={g.status}
              onChange={(s) => (s === "Completed" ? onComplete(p) : onSetStatus(p, s))}
              options={STATUSES.map((s) => ({ label: s, value: s }))}
            />
          </div>
          <p className={styles.manageMeta}>
            Set on {formatDate(g.createdOn)}
            {g.priority ? ` · ${g.priority} priority` : ""}
          </p>
        </div>
        <div className={styles.manageActions}>
          <Button variant="ghost" size="sm" onClick={() => onEdit()}>
            <Pencil className="h-3.5 w-3.5" aria-hidden /> Edit goal
          </Button>
          {active ? (
            <Button variant="ghost" size="sm" onClick={() => onSetStatus(p, "Paused")}>
              <Pause className="h-3.5 w-3.5" aria-hidden /> Pause
            </Button>
          ) : (
            <Button variant="ghost" size="sm" onClick={() => onSetStatus(p, "Active")}>
              <RotateCcw className="h-3.5 w-3.5" aria-hidden /> {g.status === "Paused" ? "Resume" : "Reopen"}
            </Button>
          )}
          <Button variant="danger" size="sm" onClick={() => onDelete(g)} className={styles.deleteButton}>
            <Trash2 className="h-3.5 w-3.5" aria-hidden /> Delete goal
          </Button>
        </div>
      </section>
    </article>
  );
}

/** A section of the workspace that opens in place. Closed ones keep their content out of the way, not out of reach. */
function Panel({ title, children, defaultOpen = false, testId }: { title: string; children: React.ReactNode; defaultOpen?: boolean; testId?: string }) {
  const [open, setOpen] = useState(defaultOpen);
  const id = useId();
  return (
    <section className={styles.panel} data-open={open ? "true" : undefined} data-testid={testId}>
      <h2 className={styles.panelHeading}>
        <button type="button" className={styles.panelButton} aria-expanded={open} aria-controls={id} onClick={() => setOpen((o) => !o)}>
          <span>{title}</span>
          <ChevronDown className={cn("h-4 w-4 shrink-0 transition-transform duration-200", open && "rotate-180")} aria-hidden />
        </button>
      </h2>
      {open && (
        <div id={id} className={styles.panelBody}>
          {children}
        </div>
      )}
    </section>
  );
}
