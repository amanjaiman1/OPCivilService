"use client";

import { ArrowRight, Check, CloudOff, Plus, TriangleAlert, X } from "lucide-react";
import type { GoalCategory, ISODate } from "@/lib/types";
import type { GoalProgress } from "@/lib/goals";
import type { AccountMode } from "@/lib/account/session";
import { goalSaveLabel, type FocusReason, type Glance, type GoalSaveStatus, type LibraryFilter, type LibraryView } from "@/lib/ascend";
import type { WeeklyGoalItem } from "@/lib/weekly-goal-items";
import { useSyncStatus } from "@/components/account/account-session";
import { Button } from "@/components/ui/button";
import { HowToFillButton } from "@/components/walkthrough/walkthrough-button";
import { AscendMark } from "./ascend-illustration";
import { AscendFocus } from "./ascend-focus";
import { AscendLibrary, type LibraryHandlers } from "./ascend-library";
import { AscendWeekly } from "./ascend-weekly";
import { AscendFirstGoal } from "./ascend-empty-state";
import styles from "./ascend.module.css";
import { AskEcho } from "@/components/nexus/ask-echo";

/* ════════════════════════════════════════════════════════════════
   PROJECT ASCEND — the Achievement Space
   Short Term Goals' first page, top to bottom: what this is (one line),
   the goal in focus, a gentle word when something needs a look, every
   goal, the targets shared from the weekly Roadmap, and a small "at a
   glance" with the page's figures. It answers, in order: what am I
   working towards, how far have I come, what remains, what's next.
   The first visit to an empty page is its own welcome.
   ════════════════════════════════════════════════════════════════ */

export interface SavedNote {
  id: string;
  title: string;
  isNew: boolean;
  status: GoalSaveStatus;
}

export function AscendOverview({
  reveal,
  empty,
  today,
  mode,
  focus,
  focusHighlight,
  celebrating,
  attention,
  library,
  weekly,
  glance,
  saved,
  notice,
  onDismissSaved,
  onDismissNotice,
  onNew,
  onOpen,
  handlers,
}: {
  reveal: boolean;
  empty: boolean;
  today: ISODate;
  mode: AccountMode;
  focus: { p: GoalProgress; reason: FocusReason } | null;
  focusHighlight: boolean;
  celebrating: string | null;
  attention: number;
  library: {
    filter: LibraryFilter;
    onFilter: (f: LibraryFilter) => void;
    shown: GoalProgress[];
    counts: Record<LibraryView, number>;
    categories: GoalCategory[];
    categoryCounts: Partial<Record<GoalCategory, number>>;
    highlight: string | null;
    total: number;
  };
  weekly: { rows: WeeklyGoalItem[]; total: number };
  glance: Glance;
  saved: SavedNote | null;
  notice: string | null;
  onDismissSaved: () => void;
  onDismissNotice: () => void;
  onNew: (intent?: string) => void;
  onOpen: (id: string) => void;
  handlers: LibraryHandlers;
}) {
  const scrollToLibrary = () => document.getElementById("ascend-library-title")?.scrollIntoView({ behavior: "smooth", block: "start" });
  return (
    <div className={styles.space} data-testid="goals-space">
      <section className={styles.hero} aria-labelledby="ascend-title" data-reveal={reveal ? "true" : undefined}>
        <div className={styles.heroText}>
          <div className={styles.heroTitleRow}>
            <h1 id="ascend-title" className={styles.heroTitle}>
              Short Term Goals
            </h1>
          </div>
          <p className={styles.heroStatement}>Small victories. Extraordinary destinations.</p>
          <p className={styles.heroLede}>Make today count towards something that matters.</p>
          <div className={styles.heroActions}>
            {!empty && (
              <Button size="lg" onClick={() => onNew()} className={styles.bigButton} data-testid="goal-new">
                <Plus className="h-[1.1rem] w-[1.1rem]" aria-hidden /> New goal
              </Button>
            )}
            <HowToFillButton />
            {/* PROJECT NEXUS: the same Echo, opened here to set or check a goal. */}
            <AskEcho from={{ area: "goals" }} label="Set a goal with Echo" />
          </div>
        </div>
        <AscendMark reveal={reveal} className={styles.heroMark} />
      </section>

      {saved && <SaveNote saved={saved} mode={mode} onDismiss={onDismissSaved} onOpen={() => onOpen(saved.id)} />}
      {notice && (
        <p className={styles.notice} role="status" data-testid="goal-notice">
          <span className="min-w-0 flex-1">{notice}</span>
          <button type="button" className={styles.chipClose} onClick={onDismissNotice} aria-label="Dismiss">
            <X className="h-3.5 w-3.5" aria-hidden />
          </button>
        </p>
      )}

      {empty ? (
        <AscendFirstGoal onStart={onNew} reveal={reveal} />
      ) : (
        <>
          {focus ? (
            <AscendFocus
              focus={focus}
              today={today}
              onOpen={() => onOpen(focus.p.goal.id)}
              onComplete={handlers.onComplete}
              onUndoComplete={handlers.onUndoComplete}
              onSeeAchievements={() => {
                library.onFilter({ ...library.filter, view: "completed", refine: null, query: "", category: "all" });
                window.setTimeout(scrollToLibrary, 60);
              }}
              onSeeAll={scrollToLibrary}
              highlight={focusHighlight}
              celebrating={celebrating === focus.p.goal.id}
            />
          ) : (
            <section className={styles.focusNone} aria-labelledby="ascend-focus-none">
              <h2 id="ascend-focus-none" className={styles.eyebrowTitle}>
                Your focus right now
              </h2>
              <p className={styles.focusNoneText}>No active goal at the moment. When you&apos;re ready, choose the next thing that matters.</p>
              <Button onClick={() => onNew()} variant="outline">
                <Plus className="h-4 w-4" aria-hidden /> Set a new goal
              </Button>
            </section>
          )}

          {attention > 0 && library.filter.refine !== "attention" && (
            <div className={styles.attention} role="note" data-testid="goal-attention-callout">
              <TriangleAlert className="h-4 w-4 shrink-0" aria-hidden />
              <p className="min-w-0 flex-1">
                <span className="font-semibold text-paper">{attention === 1 ? "One goal could use a look." : `${attention} goals could use a look.`}</span> Behind, or past their date: you decide what happens next.
              </p>
              <button
                type="button"
                className={styles.linkButton}
                onClick={() => {
                  library.onFilter({ ...library.filter, view: "active", refine: "attention", query: "", category: "all" });
                  window.setTimeout(scrollToLibrary, 60);
                }}
                data-testid="goal-review-attention"
              >
                Review {attention === 1 ? "it" : "them"} <ArrowRight className="h-3.5 w-3.5" aria-hidden />
              </button>
            </div>
          )}

          <AscendLibrary {...library} focusId={focus?.p.goal.id ?? null} today={today} celebrating={celebrating} handlers={handlers} />
        </>
      )}

      <AscendWeekly rows={weekly.rows} total={weekly.total} filtering={library.filter.query.trim() !== "" || library.filter.refine !== null || library.filter.category !== "all"} today={today} />

      {!empty && <AtAGlance g={glance} />}
    </div>
  );
}

/** The page's figures, kept small: personal goals first, shared Roadmap targets counted apart. */
function AtAGlance({ g }: { g: Glance }) {
  return (
    <section className={styles.glance} aria-labelledby="ascend-glance-title" data-testid="goal-glance">
      <h2 id="ascend-glance-title" className={styles.eyebrowTitle}>
        At a glance
      </h2>
      <dl className={styles.glanceList}>
        <div className={styles.glanceItem}>
          <dt>Average progress</dt>
          <dd className="tabular">{g.avgProgress == null ? "—" : `${g.avgProgress}%`}</dd>
          <p>{g.avgProgress == null ? "No active goal has a number yet" : "Across active goals with a target"}</p>
        </div>
        <div className={styles.glanceItem}>
          <dt>Active</dt>
          <dd className="tabular">{g.active}</dd>
          <p>{g.automatic ? `${g.automatic} update${g.automatic === 1 ? "s" : ""} automatically` : "You update them yourself"}</p>
        </div>
        <div className={styles.glanceItem}>
          <dt>Completed</dt>
          <dd className="tabular">{g.completed}</dd>
          <p>{g.completionRate == null ? "None yet" : `${Math.round(g.completionRate * 100)}% of goals not paused`}</p>
        </div>
        <div className={styles.glanceItem}>
          <dt>Need a look</dt>
          <dd className="tabular">{g.attention}</dd>
          <p>{g.attention ? "Behind or past their date" : "Nothing slipping"}</p>
        </div>
      </dl>
      <p className={styles.glanceNote}>
        These count your own goals.
        {g.sharedOpen + g.sharedCompleted > 0 && ` Your weekly Roadmap adds ${g.sharedOpen} open and ${g.sharedCompleted} completed target${g.sharedCompleted === 1 ? "" : "s"}, counted there.`}
      </p>
    </section>
  );
}

/** After Finish: the goal is saved, and where: this device, then the account once a sync has confirmed it. */
function SaveNote({ saved, mode, onDismiss, onOpen }: { saved: SavedNote; mode: AccountMode; onDismiss: () => void; onOpen: () => void }) {
  const { sync } = useSyncStatus();
  const label = goalSaveLabel(saved.status, { mode, status: sync.status, pending: sync.pending, lastSyncedAt: sync.lastSyncedAt });
  return (
    <div className={styles.saveNote} role="status" data-testid="goal-save-note" data-tone={label.tone}>
      <span className={styles.saveNoteIcon} aria-hidden>
        {label.tone === "pending" && label.text === "Saved on this device" ? <CloudOff className="h-4 w-4" /> : <Check className="h-4 w-4" strokeWidth={2.6} />}
      </span>
      <p className="min-w-0 flex-1">
        <span className="font-semibold text-paper">
          “{saved.title}” {saved.isNew ? "is ready." : "is updated."}
        </span>{" "}
        <span className={styles.saveNoteState} data-testid="goal-save-state" title={label.detail}>
          {label.text}
        </span>
      </p>
      <button type="button" className={styles.linkButton} onClick={onOpen}>
        Open it
      </button>
      <button type="button" className={styles.chipClose} onClick={onDismiss} aria-label="Dismiss">
        <X className="h-3.5 w-3.5" aria-hidden />
      </button>
    </div>
  );
}
