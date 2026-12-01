/* ════════════════════════════════════════════════════════════════
   DAILY CAPTURE'S WORKSPACE RULES
   What the web's Daily Capture (components/capture/capture-workspace.tsx)
   and the native one share: the four sections, how each tab reads from the
   records and the unsaved edits, the order Save All Changes applies them in,
   and what the status line and the closing message say. The screens only
   draw these.
   ════════════════════════════════════════════════════════════════ */

import { format } from "date-fns";
import { applyGoalDraft, applyGoalLinks, applyHabitDrafts, goalUpdatedOn, lifeRecorded, type CaptureSection, type GoalDraft, type HabitDrafts } from "./daily-capture";
import type { TodaySummary } from "./habit-engine";
import type { JournalEditor } from "./journal-editor";
import { commitJournalEntry, prepareJournalEntry } from "./journal-editor";
import type { LifeEditor } from "./life-editor";
import { entryFromDraft } from "./life-entry";
import { useChronicle } from "./store";
import type { Goal, ISODate, JournalEntry, LifeEntry, LifeField } from "./types";
import { formatDate, formatHours } from "./utils";

export const CAPTURE_TABS: { id: CaptureSection; label: string; icon: "NotebookPen" | "Activity" | "Target" | "CircleCheck" }[] = [
  { id: "day", label: "Study", icon: "NotebookPen" },
  { id: "life", label: "Life", icon: "Activity" },
  { id: "goals", label: "Goals", icon: "Target" },
  { id: "habit", label: "Habits", icon: "CircleCheck" },
];
export const CAPTURE_LABEL = Object.fromEntries(CAPTURE_TABS.map((s) => [s.id, s.label])) as Record<CaptureSection, string>;

export type SectionState = "empty" | "progress" | "complete" | "unsaved" | "error" | "na";

export interface SectionView {
  state: SectionState;
  /** The tab's figure: "3h 30m", "5/9", "2", "1/4". */
  badge: string;
  /** 0–1, from the records: hours against the target, readings, goals touched, habits done. */
  progress: number;
  text: string;
  /** Counts towards the day's capture; null when the section has nothing to do. */
  done: boolean | null;
}

export interface SectionResult {
  ok: boolean;
  message?: string;
}

export interface SaveOutcome {
  at: Date;
  results: Partial<Record<CaptureSection, SectionResult>>;
  goalErrors: Record<string, string>;
  /** Where the saved changes are: in the account, still on their way, or kept on this device. */
  cloud: "synced" | "pending" | "device" | "memory" | null;
}

export const errorMessage = (e: unknown) => (e instanceof Error && e.message ? e.message : "Something went wrong while saving.");
export const sameRecord = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
/** "Tuesday, 1 December 2026". */
export const longDate = (d: ISODate) => format(new Date(`${d}T00:00:00`), "EEEE, d MMMM yyyy");

/* ── the tabs ─────────────────────────────────────────────────────── */

export interface CaptureViewsInput {
  outcome: SaveOutcome | null;
  dirty: Record<CaptureSection, boolean>;
  savedEntry: JournalEntry | undefined;
  lifeEntry: LifeEntry | null;
  lifeSaved: LifeEntry | undefined;
  tracked: LifeField[];
  goals: Goal[];
  date: ISODate;
  goalIdsChanged: string[];
  linkDiff: Goal[];
  habitSummary: TodaySummary;
  /** Hours in the draft, as typed. */
  liveHours: number;
  target: number;
}

/** How far each section has got: what its tab shows. */
export function captureViews(i: CaptureViewsInput): Record<CaptureSection, SectionView> {
  const { outcome, dirty, savedEntry, tracked, goals, date, goalIdsChanged, linkDiff, habitSummary, liveHours, target } = i;
  const failed = (s: CaptureSection) => Boolean(outcome?.results[s] && !outcome.results[s]!.ok);
  const lead = (s: CaptureSection, text: string) => (failed(s) && dirty[s] ? `Not saved · ${text}` : dirty[s] ? `Unsaved · ${text}` : text);
  const editing = (s: CaptureSection): SectionState | null => (failed(s) && dirty[s] ? "error" : dirty[s] ? "unsaved" : null);

  const hours = savedEntry?.totalHours ? formatHours(savedEntry.totalHours) : null;
  const day: SectionView = {
    state: editing("day") ?? (savedEntry ? "complete" : "empty"),
    badge: dirty.day ? "Edited" : savedEntry ? (hours ?? "Saved") : "New",
    progress: target > 0 ? Math.min(1, liveHours / target) : savedEntry ? 1 : 0,
    text: dirty.day ? lead("day", savedEntry ? "edited" : "new entry") : savedEntry ? (hours ? `Saved · ${hours}` : "Saved") : "Not started",
    done: Boolean(savedEntry) && !dirty.day,
  };

  const recorded = lifeRecorded(dirty.life ? i.lifeEntry : i.lifeSaved, tracked);
  const life: SectionView = {
    state: editing("life") ?? (i.lifeSaved ? "complete" : "empty"),
    badge: `${recorded}/${tracked.length}`,
    progress: tracked.length ? recorded / tracked.length : 0,
    text: lead("life", `${recorded}/${tracked.length} recorded`),
    done: Boolean(i.lifeSaved) && !dirty.life,
  };

  const active = goals.filter((g) => g.status === "Active").length;
  const updated = goals.filter((g) => goalUpdatedOn(g, date)).length;
  const pending = new Set([...goalIdsChanged, ...linkDiff.map((g) => g.id)]).size;
  const touched = new Set([...goals.filter((g) => goalUpdatedOn(g, date)).map((g) => g.id), ...goalIdsChanged, ...linkDiff.map((g) => g.id)]).size;
  const goalsView: SectionView =
    !dirty.goals && !active && !updated
      ? { state: "na", badge: "–", progress: 0, text: "No active goals", done: null }
      : {
          state: editing("goals") ?? (updated ? "complete" : "empty"),
          badge: dirty.goals ? `${pending}` : `${updated}`,
          progress: active ? Math.min(1, touched / active) : 1,
          text: dirty.goals ? lead("goals", `${pending} to save`) : updated ? `${updated} updated` : "None updated",
          done: updated > 0 && !dirty.goals,
        };

  const { due, done } = habitSummary;
  const habit: SectionView = !due
    ? { state: editing("habit") ?? "na", badge: "–", progress: 0, text: lead("habit", "Nothing due"), done: null }
    : {
        state: editing("habit") ?? (done === due ? "complete" : done ? "progress" : "empty"),
        badge: `${done}/${due}`,
        progress: done / due,
        text: lead("habit", `${done}/${due} done`),
        done: done === due && !dirty.habit,
      };
  return { day, life, goals: goalsView, habit };
}

/* ── Save All Changes ─────────────────────────────────────────────── */

export interface SaveSectionsInput {
  dirty: Record<CaptureSection, boolean>;
  date: ISODate;
  today: ISODate;
  journalEd: JournalEditor;
  lifeEd: LifeEditor;
  /** The saved records the day's edits started from. */
  base: { journal: JournalEntry | null; life: LifeEntry | null };
  goalIdsChanged: string[];
  goalDrafts: Record<string, GoalDraft>;
  linkDiff: Goal[];
  habitDrafts: HabitDrafts;
  /** Asks before replacing a record another device or tab changed meanwhile. */
  confirm: (o: { title: string; description: string; confirmLabel: string; cancelLabel: string }) => Promise<boolean>;
}

export interface SaveSectionsResult {
  results: SaveOutcome["results"];
  goalErrors: Record<string, string>;
  /** Goal drafts that saved, to clear. */
  goalsSaved: string[];
  habitsSaved: boolean;
}

/**
 * Applies the day's drafts through the store's own actions, in the order
 * that keeps them consistent: the journal entry, then the life entry (which
 * mirrors bedtime and wake-up onto it), then goals, then habit check-ins.
 * Each section saves or fails on its own; a failed one keeps its edits.
 */
export async function saveCaptureSections(i: SaveSectionsInput): Promise<SaveSectionsResult> {
  const { dirty, date, today, journalEd, lifeEd, base, confirm } = i;
  const s = () => useChronicle.getState();
  const results: SaveOutcome["results"] = {};
  const goalErrors: Record<string, string> = {};
  const goalsSaved: string[] = [];
  let habitsSaved = false;
  let journalSaved = false;

  // 1. The journal entry, with its goal links, files, topics and revisions.
  if (dirty.day) {
    try {
      if (!journalEd.entryDirty) {
        s().completeWeeklyTargets(date, journalEd.weeklyTargets);
        results.day = { ok: true };
      } else {
        const prepared = prepareJournalEntry({ ...journalEd.draft, date }, today);
        if (!prepared.entry) throw new Error(prepared.error);
        const latest = s().journal.find((j) => j.date === date) ?? null;
        if (!sameRecord(latest, base.journal)) {
          const ok = await confirm({
            title: "This day's entry changed elsewhere",
            description: `${formatDate(date)} was updated on another device or tab after you started. Saving replaces that version with yours.`,
            confirmLabel: "Save mine",
            cancelLabel: "Not now",
          });
          if (!ok) throw new Error("Not saved, so the other version stays. Review the entry and save again.");
        }
        commitJournalEntry(journalEd, prepared.entry, { isEdit: Boolean(latest) });
        journalSaved = true;
        results.day = { ok: true };
      }
    } catch (e) {
      results.day = { ok: false, message: errorMessage(e) };
      journalEd.setError(errorMessage(e));
    }
  }

  // 2. The life entry. It mirrors bedtime and wake-up onto the journal, so it goes second.
  if (dirty.life) {
    try {
      lifeEd.setTouched(true);
      const latest = s().lifeLog.find((l) => l.date === date) ?? null;
      const { entry, errors } = entryFromDraft(lifeEd.draft, today, latest ?? undefined);
      if (Object.keys(errors).length) throw new Error("Some readings need fixing. They're marked in the form.");
      if (!sameRecord(latest, base.life)) {
        const ok = await confirm({
          title: "This day's readings changed elsewhere",
          description: `${formatDate(date)} was updated on another device or tab after you started. Saving replaces those readings with yours.`,
          confirmLabel: "Save mine",
          cancelLabel: "Not now",
        });
        if (!ok) throw new Error("Not saved, so the other readings stay. Review them and save again.");
      }
      if (entry) s().upsertLifeEntry(entry);
      else if (latest) s().deleteLifeEntry(date);
      results.life = { ok: true };
    } catch (e) {
      results.life = { ok: false, message: errorMessage(e) };
    }
  }

  // 3. Goals: each update goes to the original goal.
  if (dirty.goals) {
    for (const id of i.goalIdsChanged) {
      try {
        applyGoalDraft(s, id, i.goalDrafts[id], date);
        goalsSaved.push(id);
      } catch (e) {
        goalErrors[id] = errorMessage(e);
      }
    }
    if (i.linkDiff.length && !journalSaved) {
      if (s().journal.some((j) => j.date === date)) applyGoalLinks(s, journalEd.goalIds, date);
      else goalErrors.__links = "Goal links need a Day Update for this day. Save the Day Update and they'll be linked.";
    }
    const failures = Object.keys(goalErrors).length;
    results.goals = failures ? { ok: false, message: `${failures === 1 ? "One update" : `${failures} updates`} didn't save.` } : { ok: true };
  }

  // 4. Manual check-ins. Connected habits read the records saved above.
  if (dirty.habit) {
    try {
      applyHabitDrafts(s, i.habitDrafts, date);
      habitsSaved = true;
      results.habit = { ok: true };
    } catch (e) {
      results.habit = { ok: false, message: errorMessage(e) };
    }
  }

  return { results, goalErrors, goalsSaved, habitsSaved };
}

/** The message after saving: what saved, and where it is. */
export function saveToastFor(
  results: SaveOutcome["results"],
  cloud: SaveOutcome["cloud"],
  date: ISODate,
  moved: string | undefined,
): { title: string; description: string; tone?: "error" } {
  const list = Object.entries(results) as [CaptureSection, SectionResult][];
  const okCount = list.filter(([, r]) => r.ok).length;
  const failedNames = list.filter(([, r]) => !r.ok).map(([k]) => CAPTURE_LABEL[k]);
  if (!failedNames.length) {
    return {
      title: cloud === "pending" ? "Saved on this device · sync pending" : `${formatDate(date)} saved`,
      description: [list.length ? list.map(([k]) => CAPTURE_LABEL[k]).join(", ") + " saved." : undefined, moved].filter(Boolean).join(" "),
    };
  }
  return {
    title: okCount ? "Some changes didn't save" : "Nothing was saved",
    description: `${failedNames.join(", ")} didn't save. Your edits are still here to fix and save again.`,
    tone: "error",
  };
}

/* ── the status line ──────────────────────────────────────────────── */

export type SaveStatusTone = "quiet" | "danger" | "accent" | "positive" | "warning";
export type SaveStatusIcon = "check" | "spinner" | "alert" | "dot" | "cloud-off";

/** What the line under the week says: saving, saved where, or what still needs a look. */
export function saveStatusFor(i: {
  saving: boolean;
  anyDirty: boolean;
  outcome: SaveOutcome | null;
  failures: [CaptureSection, SectionResult][];
  mode: string;
  sync: { status: string; pending?: boolean | number };
}): { tone: SaveStatusTone; icon: SaveStatusIcon; text: string; retry: boolean } {
  const { saving, anyDirty, outcome, failures, mode, sync } = i;
  if (saving) return { tone: "quiet", icon: "spinner", text: outcome ? "Saving to your account…" : "Saving…", retry: false };
  if (outcome?.cloud === "memory") return { tone: "danger", icon: "alert", text: "Couldn’t save to this device or account", retry: true };
  if (failures.length) {
    const all = failures.length === Object.keys(outcome?.results ?? {}).length;
    return {
      tone: "danger",
      icon: "alert",
      text: `${all ? "Couldn't save" : "Partly saved"}: ${failures.map(([k]) => CAPTURE_LABEL[k]).join(", ")} ${failures.length === 1 ? "needs" : "need"} another look`,
      retry: anyDirty,
    };
  }
  if (anyDirty) return { tone: "accent", icon: "dot", text: "Unsaved changes", retry: false };
  if (outcome) {
    const time = format(outcome.at, "HH:mm");
    const offline = sync.status === "offline" || sync.status === "error";
    if (mode !== "cloud") return { tone: "positive", icon: "check", text: `Saved at ${time} on this device`, retry: false };
    if (outcome.cloud === "synced" && !sync.pending) return { tone: "positive", icon: "check", text: `Saved at ${time} · synced to your account`, retry: false };
    if (offline) return { tone: "warning", icon: "cloud-off", text: `Saved at ${time} on this device · syncs when you're back online`, retry: true };
    return { tone: "positive", icon: "spinner", text: `Saved at ${time} · syncing to your account…`, retry: false };
  }
  return { tone: "quiet", icon: "check", text: "Everything's saved", retry: false };
}
