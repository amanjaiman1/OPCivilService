import type { CaptureSection } from "@/lib/daily-capture";
import { formatHours, round } from "@/lib/utils";

/* ════════════════════════════════════════════════════════════════
   PROJECT ONE — the four ways into the day, summed up
   Your day opens on four categories (Daily Journal, Life, Goals,
   Habits), each with one line on where it stands, taken from the
   records and the open draft: "4h 30m recorded", "3 readings
   recorded", "2 updates", "3 of 5 checked in". Nothing here asks for
   every category to be filled: an empty one says so plainly and a
   category with nothing to do says that instead.
   ════════════════════════════════════════════════════════════════ */

export type CategoryTone = "empty" | "saved" | "edited" | "attention" | "quiet";

export interface CategoryView {
  id: CaptureSection;
  /** What a student calls it. */
  name: string;
  /** What it holds, in a few words. */
  tagline: string;
  /** Where it stands now, from the records and the draft. */
  status: string;
  /** A second line, when there's something worth adding. */
  detail: string | null;
  tone: CategoryTone;
}

export const CATEGORY_COPY: Record<CaptureSection, { name: string; tagline: string }> = {
  day: { name: "Daily Journal", tagline: "Study, revision and reflection" },
  life: { name: "Life", tagline: "Health, sleep and wellbeing" },
  goals: { name: "Goals", tagline: "Progress and milestones" },
  habit: { name: "Habits", tagline: "Daily consistency" },
};

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export interface SectionState {
  /** Unsaved edits in the section. */
  dirty: boolean;
  /** The last save of this section failed and its edits are still here. */
  failed: boolean;
  /** Echo's save and the student's edit disagree here: a question waits. */
  questions: number;
}

function toneOf(s: SectionState, saved: boolean): CategoryTone {
  if (s.failed || s.questions) return "attention";
  if (s.dirty) return "edited";
  return saved ? "saved" : "empty";
}

function lead(s: SectionState, text: string): string {
  if (s.questions) return `${plural(s.questions, "choice")} to make · ${text}`;
  if (s.failed) return `Not saved · ${text}`;
  if (s.dirty) return `Not saved yet · ${text}`;
  return text;
}

export function journalSummary(input: SectionState & { hours: number; topics: number; revisions: number; saved: boolean; reflection: boolean }): CategoryView {
  const hours = round(input.hours, 2);
  const status = hours > 0 ? `${formatHours(hours)} recorded` : input.saved || input.dirty ? "No study time yet" : "Nothing recorded yet";
  const parts = [input.topics ? plural(input.topics, "topic") : null, input.revisions ? plural(input.revisions, "revision") : null, input.reflection ? "a reflection" : null].filter(Boolean);
  return { id: "day", ...CATEGORY_COPY.day, status: lead(input, status), detail: parts.length ? parts.join(" · ") : null, tone: toneOf(input, input.saved) };
}

export function lifeSummary(input: SectionState & { recorded: number; tracked: number; saved: boolean }): CategoryView {
  const status = input.recorded ? `${plural(input.recorded, "reading")} recorded` : "Nothing recorded yet";
  const detail = input.tracked ? `${input.tracked} you track` : "Choose what you track";
  return { id: "life", ...CATEGORY_COPY.life, status: lead(input, status), detail, tone: toneOf(input, input.saved && input.recorded > 0) };
}

export function goalsSummary(input: SectionState & { active: number; updated: number; pending: number }): CategoryView {
  if (!input.active && !input.updated && !input.pending) {
    return { id: "goals", ...CATEGORY_COPY.goals, status: "No active goals", detail: "Set one from Short Term Goals", tone: input.questions ? "attention" : "quiet" };
  }
  const updates = input.pending + input.updated;
  const status = updates ? plural(updates, "update") : "No updates yet";
  return { id: "goals", ...CATEGORY_COPY.goals, status: lead(input, status), detail: plural(input.active, "active goal"), tone: toneOf(input, input.updated > 0) };
}

export function habitsSummary(input: SectionState & { due: number; done: number; hasHabits: boolean }): CategoryView {
  if (!input.hasHabits) return { id: "habit", ...CATEGORY_COPY.habit, status: "No habits yet", detail: "Build one from My Habits", tone: "quiet" };
  if (!input.due) return { id: "habit", ...CATEGORY_COPY.habit, status: lead(input, "Nothing due on this day"), detail: null, tone: input.dirty || input.failed ? toneOf(input, false) : "quiet" };
  return {
    id: "habit",
    ...CATEGORY_COPY.habit,
    status: lead(input, `${input.done} of ${input.due} checked in`),
    detail: input.done === input.due ? "Everything due is done" : `${input.due - input.done} still open`,
    tone: toneOf(input, input.done > 0),
  };
}
