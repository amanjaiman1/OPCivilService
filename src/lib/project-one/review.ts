import type { Goal, Habit, ISODate, JournalEntry } from "@/lib/types";
import { goalChanges, readingOn, type GoalDraft, type HabitDrafts } from "@/lib/daily-capture";
import { inputDef, LIFE_INPUTS, type LifeDraft } from "@/lib/life-entry";
import { completedTopicsOf } from "@/lib/topics";
import type { WeeklyTargetIntent } from "@/lib/roadmap";
import { formatHours, round } from "@/lib/utils";

/* ════════════════════════════════════════════════════════════════
   PROJECT ONE — Review & finish
   Before anything is saved, the day's changes in words, grouped where
   they'll be written: Daily Journal, Life, Goals, Habits. Each line is
   measured against what is saved now, so it says exactly what saving
   will do ("Polity & Governance: 2h, was nothing"), never a count made
   up for effect. What Echo already saved, what follows automatically
   and what still needs a choice are listed apart by the screen
   (components/capture/review-view.tsx); this builds the lines.
   ════════════════════════════════════════════════════════════════ */

export interface ReviewLine {
  id: string;
  text: string;
  /** "was 1h": what it replaces, when there's something. */
  was?: string;
  kind: "add" | "change" | "remove";
}

const MOOD = ["", "Drained", "Low", "Steady", "Good", "In flow"];
const ENERGY = ["", "Empty", "Low", "Okay", "High", "Charged"];
const MOTIVATION = ["", "Lost", "Shaky", "Steady", "Driven", "On fire"];
const FOCUS = ["", "Scattered", "Patchy", "Okay", "Sharp", "Locked in"];
const RATINGS = [
  { key: "mood", label: "Mood", words: MOOD },
  { key: "energy", label: "Energy", words: ENERGY },
  { key: "motivation", label: "Motivation", words: MOTIVATION },
  { key: "focus", label: "Focus", words: FOCUS },
] as const;

const LISTS = [
  { key: "wins", one: "win", many: "wins" },
  { key: "failures", one: "setback", many: "setbacks" },
  { key: "lessons", one: "lesson", many: "lessons" },
  { key: "tags", one: "tag", many: "tags" },
] as const;

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const quote = (s: string, max = 70) => {
  const t = s.trim().replace(/\s+/g, " ");
  return `“${t.length > max ? `${t.slice(0, max - 1).trimEnd()}…` : t}”`;
};

function hoursBySubject(e: Pick<JournalEntry, "blocks">): Map<string, number> {
  const out = new Map<string, number>();
  for (const b of e.blocks) {
    const h = Number(b.hours) || 0;
    if (!b.subjectId || h <= 0) continue;
    out.set(b.subjectId, round((out.get(b.subjectId) ?? 0) + h, 2));
  }
  return out;
}

function added<T>(before: readonly T[], after: readonly T[], key: (t: T) => string): T[] {
  const had = new Set(before.map(key));
  return after.filter((t) => !had.has(key(t)));
}

/**
 * What saving the journal draft changes, line by line. `base` is the
 * record as saved (a fresh day when there's none), `draft` the edit.
 */
export function journalLines(input: {
  base: JournalEntry;
  draft: JournalEntry;
  subjectName: (id: string) => string;
  weekly?: readonly (WeeklyTargetIntent & { title: string })[];
  links?: { added: string[]; removed: string[] };
  newFiles?: number;
}): ReviewLine[] {
  const { base, draft } = input;
  const out: ReviewLine[] = [];
  const before = hoursBySubject(base);
  const after = hoursBySubject(draft);
  for (const [id, h] of after) {
    const was = before.get(id);
    if (was === undefined) out.push({ id: `study:${id}`, kind: "add", text: `${input.subjectName(id)}: ${formatHours(h)}` });
    else if (Math.abs(was - h) > 1e-6) out.push({ id: `study:${id}`, kind: "change", text: `${input.subjectName(id)}: ${formatHours(h)}`, was: formatHours(was) });
  }
  for (const [id, h] of before) if (!after.has(id)) out.push({ id: `study:${id}`, kind: "remove", text: `${input.subjectName(id)} removed`, was: formatHours(h) });

  const topicKey = (c: { topicId?: string; name: string }) => c.topicId || c.name.trim().toLowerCase();
  const tBefore = completedTopicsOf(base);
  const tAfter = (draft.completedTopics ?? []).filter((c) => c.name.trim());
  const newTopics = added(tBefore, tAfter, topicKey);
  const goneTopics = added(tAfter, tBefore, topicKey);
  if (newTopics.length) out.push({ id: "topics:add", kind: "add", text: `Topics completed: ${newTopics.map((t) => t.name.trim()).join(", ")}` });
  if (goneTopics.length) out.push({ id: "topics:remove", kind: "remove", text: `Topics no longer marked completed: ${goneTopics.map((t) => t.name.trim()).join(", ")}` });

  const revKey = (s: { topic: string; revisionItemId?: string }) => s.revisionItemId || s.topic.trim().toLowerCase();
  const newRev = added(base.revisionSessions ?? [], draft.revisionSessions ?? [], revKey);
  const goneRev = added(draft.revisionSessions ?? [], base.revisionSessions ?? [], revKey);
  if (newRev.length) out.push({ id: "revision:add", kind: "add", text: `Revised: ${newRev.map((s) => s.topic.trim()).join(", ")}` });
  if (goneRev.length) out.push({ id: "revision:remove", kind: "remove", text: `Revision removed: ${goneRev.map((s) => s.topic.trim()).join(", ")}` });

  for (const r of RATINGS) {
    if (draft[r.key] !== base[r.key]) out.push({ id: `rating:${r.key}`, kind: "change", text: `${r.label}: ${r.words[draft[r.key]] ?? draft[r.key]}`, was: r.words[base[r.key]] ?? String(base[r.key]) });
  }
  if ((draft.highlights ?? "").trim() !== (base.highlights ?? "").trim()) {
    const h = (draft.highlights ?? "").trim();
    out.push({ id: "highlight", kind: h ? ((base.highlights ?? "").trim() ? "change" : "add") : "remove", text: h ? `Highlight: ${quote(h)}` : "Highlight removed" });
  }
  if ((draft.reflection ?? "").trim() !== (base.reflection ?? "").trim()) {
    const r = (draft.reflection ?? "").trim();
    const words = r ? r.split(/\s+/).length : 0;
    out.push({ id: "reflection", kind: r ? ((base.reflection ?? "").trim() ? "change" : "add") : "remove", text: r ? `Reflection: ${plural(words, "word", "words")}` : "Reflection removed" });
  }
  for (const l of LISTS) {
    const now = draft[l.key] ?? [];
    const was = base[l.key] ?? [];
    const plus = added(was, now, (x) => x.trim().toLowerCase());
    const minus = added(now, was, (x) => x.trim().toLowerCase());
    if (plus.length) out.push({ id: `${l.key}:add`, kind: "add", text: `${plural(plus.length, `new ${l.one}`, `new ${l.many}`)}: ${plus.map((x) => x.trim()).join(", ")}` });
    if (minus.length) out.push({ id: `${l.key}:remove`, kind: "remove", text: `${plural(minus.length, `${l.one} removed`, `${l.many} removed`)}` });
  }
  const linkLists = [
    { key: "booksStudied" as const, one: "book", many: "books", name: (x: { title: string }) => x.title },
    { key: "currentAffairs" as const, one: "current-affairs item", many: "current-affairs items", name: (x: { title: string }) => x.title },
    { key: "mocksAttempted" as const, one: "mock test", many: "mock tests", name: (x: { name: string }) => x.name },
  ];
  for (const l of linkLists) {
    const now = (draft[l.key] ?? []) as { title?: string; name?: string }[];
    const was = (base[l.key] ?? []) as { title?: string; name?: string }[];
    const label = (x: { title?: string; name?: string }) => (x.title ?? x.name ?? "").trim();
    const plus = added(was, now, (x) => label(x).toLowerCase());
    const minus = added(now, was, (x) => label(x).toLowerCase());
    if (plus.length) out.push({ id: `${l.key}:add`, kind: "add", text: `${plural(plus.length, l.one, l.many)} linked: ${plus.map(label).join(", ")}` });
    if (minus.length) out.push({ id: `${l.key}:remove`, kind: "remove", text: `${plural(minus.length, `${l.one} unlinked`, `${l.many} unlinked`)}` });
  }
  const filesBefore = new Set(base.fileIds ?? []);
  const filesAfter = new Set(draft.fileIds ?? []);
  const filesAdded = [...filesAfter].filter((f) => !filesBefore.has(f)).length;
  const filesGone = [...filesBefore].filter((f) => !filesAfter.has(f)).length;
  if (filesAdded) out.push({ id: "files:add", kind: "add", text: `${plural(filesAdded, "file", "files")} attached` });
  if (filesGone) out.push({ id: "files:remove", kind: "remove", text: `${plural(filesGone, "file", "files")} removed` });
  for (const w of input.weekly ?? []) {
    out.push({ id: `weekly:${w.itemId}`, kind: w.complete ? "add" : "remove", text: w.complete ? `Weekly target done: ${w.title}` : `Weekly target reopened: ${w.title}` });
  }
  for (const g of input.links?.added ?? []) out.push({ id: `link:${g}`, kind: "add", text: `Linked to the goal ${g}` });
  for (const g of input.links?.removed ?? []) out.push({ id: `unlink:${g}`, kind: "remove", text: `No longer linked to ${g}` });
  return out;
}

const shown = (v: string, key: Parameters<typeof inputDef>[0]) => `${v.trim()} ${inputDef(key).unit}`;

/** What saving the Life draft changes. A blank box is "not recorded", never zero. */
export function lifeLines(base: LifeDraft, draft: LifeDraft): ReviewLine[] {
  const out: ReviewLine[] = [];
  for (const d of LIFE_INPUTS) {
    const now = draft.numbers[d.key]?.trim() ?? "";
    const was = base.numbers[d.key]?.trim() ?? "";
    if (now === was || (now && was && Number(now) === Number(was))) continue;
    const label = d.key === "sleepHours" ? "Time asleep" : d.label;
    if (!now) out.push({ id: `life:${d.key}`, kind: "remove", text: `${label}: not recorded`, was: shown(was, d.key) });
    else out.push({ id: `life:${d.key}`, kind: was ? "change" : "add", text: `${label}: ${shown(now, d.key)}`, ...(was ? { was: shown(was, d.key) } : {}) });
  }
  const clock = [
    { key: "bedtime" as const, label: "Went to bed" },
    { key: "wakeTime" as const, label: "Woke up" },
  ];
  for (const c of clock) {
    if ((draft[c.key] || "") === (base[c.key] || "")) continue;
    out.push({ id: `life:${c.key}`, kind: draft[c.key] ? (base[c.key] ? "change" : "add") : "remove", text: draft[c.key] ? `${c.label}: ${draft[c.key]}` : `${c.label}: not recorded`, ...(base[c.key] ? { was: base[c.key] } : {}) });
  }
  if ((draft.sleepQuality ?? null) !== (base.sleepQuality ?? null)) {
    out.push({ id: "life:quality", kind: draft.sleepQuality ? "change" : "remove", text: draft.sleepQuality ? `Sleep quality: ${draft.sleepQuality} of 5` : "Sleep quality: not rated" });
  }
  if ((draft.exerciseType || "") !== (base.exerciseType || "")) {
    out.push({ id: "life:activity", kind: draft.exerciseType ? "change" : "remove", text: draft.exerciseType ? `Activity: ${draft.exerciseType}` : "Activity: not recorded" });
  }
  if ((draft.note ?? "").trim() !== (base.note ?? "").trim()) {
    out.push({ id: "life:note", kind: draft.note.trim() ? "change" : "remove", text: draft.note.trim() ? `Note: ${quote(draft.note)}` : "Note removed" });
  }
  return out;
}

/** What saving the goal drafts changes, measured against each goal as it is now. */
export function goalLines(goals: readonly Goal[], drafts: Readonly<Record<string, GoalDraft>>, date: ISODate): ReviewLine[] {
  const out: ReviewLine[] = [];
  for (const [id, draft] of Object.entries(drafts)) {
    const g = goals.find((x) => x.id === id);
    if (!g) continue;
    const c = goalChanges(g, draft, date);
    if (c.invalid) out.push({ id: `goal:${id}:invalid`, kind: "change", text: `${g.title}: the total needs a number of zero or more` });
    if (c.value !== null) out.push({ id: `goal:${id}:value`, kind: "change", text: `${g.title}: total ${c.value}${g.unit ? ` ${g.unit}` : ""}`, was: String(readingOn(g, date).value) });
    for (const m of c.milestones) {
      const step = (g.milestones ?? []).find((x) => x.id === m);
      if (!step) continue;
      out.push({ id: `goal:${id}:m:${m}`, kind: step.doneOn ? "remove" : "add", text: step.doneOn ? `${g.title}: “${step.title}” reopened` : `${g.title}: “${step.title}” done` });
    }
    if (c.status) out.push({ id: `goal:${id}:status`, kind: "change", text: `${g.title}: ${c.status}`, was: g.status });
    if (c.note && c.value === null) out.push({ id: `goal:${id}:note`, kind: "add", text: `${g.title}: note ${quote(c.note, 50)}` });
    else if (c.note) out.push({ id: `goal:${id}:note`, kind: "add", text: `With the note ${quote(c.note, 50)}` });
  }
  return out;
}

/** What saving the check-in drafts changes. Connected habits are never written: they follow the records. */
export function habitLines(habits: readonly Habit[], drafts: Readonly<HabitDrafts>, date: ISODate): ReviewLine[] {
  const out: ReviewLine[] = [];
  for (const [id, want] of Object.entries(drafts)) {
    const h = habits.find((x) => x.id === id);
    if (!h || (h.log?.[date] === true) === want) continue;
    out.push({ id: `habit:${id}`, kind: want ? "add" : "remove", text: want ? `Checked in: ${h.name}` : `Check-in removed: ${h.name}` });
  }
  return out;
}
