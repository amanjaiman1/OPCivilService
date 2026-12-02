"use client";

import { useEffect, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import type { MockTest, MockType, MockSection } from "@/lib/types";
import { useChronicle } from "@/lib/store";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { Field, Input, Select } from "@/components/ui/form";
import { MOCK_TYPES, isMainsType, mockMarks, normalizeMockSections } from "@/lib/mock-analytics";
import { cn, round, sum, toISODate } from "@/lib/utils";
import { progressBefore, progressSince } from "@/components/intent/progress-feedback";

const TYPES: MockType[] = MOCK_TYPES;

const QUICK: Record<string, string[]> = {
  "Prelims GS": ["Polity", "Modern History", "Geography", "Economy", "Environment", "Science & Tech", "Current Affairs"],
  "Prelims CSAT": ["Comprehension", "Quantitative", "Reasoning", "Data Interpretation", "Decision Making"],
  Sectional: ["Polity", "History", "Geography", "Economy", "Environment"],
  "Mains GS": ["GS Paper I", "GS Paper II", "GS Paper III", "GS Paper IV"],
  "Mains Essay": ["Essay 1", "Essay 2"],
  "Mains Optional": ["Paper I", "Paper II"],
};

// The marking scheme and section maths are shared with the walkthrough's
// worked example (lib/mock-analytics.ts).
const marksFor = mockMarks;
const normalize = normalizeMockSections;

/**
 * A single labelled number box used inside a section card. Each box carries an
 * explicit, human-readable label (so no more guessing what "Att" or "Min"
 * meant) plus a `title` tooltip with a fuller explanation on hover.
 */
function NumField({
  label,
  hint,
  value,
  onChange,
  decimal = false,
}: {
  label: string;
  hint: string;
  value: number;
  onChange: (n: number) => void;
  decimal?: boolean;
}) {
  return (
    <label className="block min-w-0" title={hint}>
      <span className="mb-1 block truncate text-[0.72rem] font-medium text-paper/45">
        {label}
      </span>
      <input
        type="number"
        inputMode={decimal ? "decimal" : "numeric"}
        min={0}
        step={decimal ? "0.1" : "1"}
        value={value || ""}
        onChange={(e) =>
          onChange((decimal ? parseFloat(e.target.value) : parseInt(e.target.value)) || 0)
        }
        placeholder="0"
        className="field tabular w-full rounded-lg border border-line bg-paper/[0.03] px-2 py-2 text-center text-sm text-paper placeholder:text-paper/25 transition-colors focus:border-accent/50 focus:outline-none focus:ring-1 focus:ring-accent/30"
      />
    </label>
  );
}

export function MockComposer({
  open,
  onClose,
  initial,
}: {
  open: boolean;
  onClose: () => void;
  initial: MockTest;
}) {
  const upsert = useChronicle((s) => s.upsertMock);
  const toast = useToast();
  const [draft, setDraft] = useState<MockTest>(initial);

  useEffect(() => {
    if (open) setDraft({ ...initial, sections: initial.sections?.map((s) => ({ ...s })) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const mains = isMainsType(draft.type);
  const { neg } = marksFor(draft.type);
  const sections = draft.sections ?? [];
  const norm = normalize(sections, draft.type);
  const hasSections = norm.length > 0;

  const totals = hasSections
    ? {
        score: round(sum(norm.map((s) => s.score)), 1),
        max: sum(norm.map((s) => s.max)),
        attempted: sum(norm.map((s) => s.attempted)),
        correct: sum(norm.map((s) => s.correct)),
        wrong: sum(norm.map((s) => s.wrong)),
        negative: round(sum(norm.map((s) => s.wrong)) * neg, 1),
        time: sum(norm.map((s) => s.timeSpent ?? 0)),
      }
    : null;

  function setSection(i: number, patch: Partial<MockSection>) {
    const next = [...sections];
    next[i] = { ...next[i], ...patch };
    setDraft({ ...draft, sections: next });
  }
  function addSection(name = "") {
    setDraft({
      ...draft,
      sections: [
        ...sections,
        { name, questions: 0, attempted: 0, correct: 0, wrong: 0, score: 0, max: 0, timeSpent: 0 },
      ],
    });
  }

  function save() {
    if (!draft.name.trim()) {
      toast({ title: "Name the mock", description: "e.g. “Prelims Test 4”, so you can tell it apart later.", tone: "error" });
      return;
    }
    const finalSections = hasSections ? norm : undefined;
    const score = totals ? totals.score : draft.score;
    const max = totals ? totals.max : draft.max;
    if (!max) {
      toast({ title: "Enter the maximum marks", description: "The score is read against them.", tone: "error" });
      return;
    }
    const before = progressBefore();
    upsert({
      ...draft,
      sections: finalSections,
      score,
      max,
      attempted: totals?.attempted,
      correct: totals?.correct,
      wrong: totals?.wrong,
      negative: totals && !mains ? totals.negative : undefined,
      unattempted:
        totals && !mains
          ? sum(norm.map((s) => (s.questions ?? 0) - s.attempted))
          : undefined,
      markPerQ: mains ? undefined : marksFor(draft.type).mark,
      negPerWrong: mains ? undefined : neg,
      timeTakenMin: totals ? totals.time : draft.timeTakenMin,
      category: mains ? "Mains" : draft.type.startsWith("Prelims") ? "Prelims" : "Sectional",
    });
    onClose();
    toast({ title: "Mock saved", description: `${score} of ${max} marks, now in your mock analytics.`, ...progressSince(before, draft.date, toISODate(new Date())) });
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Log a mock test"
      description="Capture section-wise detail — accuracy, time and negatives — to unlock the full analytics."
      className="sm:max-w-2xl"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={save}>Save mock</Button>
        </>
      }
    >
      <div className="space-y-5">
        <div className="grid grid-cols-2 gap-4">
          <Field label="Test name">
            <Input
              value={draft.name}
              onChange={(e) => setDraft({ ...draft, name: e.target.value })}
              placeholder="e.g. Prelims GS FLT #14"
            />
          </Field>
          <Field label="Type">
            <Select
              value={draft.type}
              onChange={(e) => setDraft({ ...draft, type: e.target.value as MockType })}
            >
              {TYPES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Provider">
            <Input
              value={draft.provider ?? ""}
              onChange={(e) => setDraft({ ...draft, provider: e.target.value })}
              placeholder="e.g. Vision IAS"
            />
          </Field>
          <Field label="Date">
            <Input
              type="date"
              value={draft.date}
              onChange={(e) => setDraft({ ...draft, date: e.target.value })}
            />
          </Field>
        </div>

        {/* Sections */}
        <div>
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-medium text-paper/45">
              Section breakdown
            </span>
            {totals && (
              <span className="tabular text-xs text-paper/55">
                {totals.score}/{totals.max}
                {!mains && ` · −${totals.negative} neg`}
              </span>
            )}
          </div>

          {/* quick add */}
          <div className="mb-2 flex flex-wrap gap-1.5">
            {(QUICK[draft.type] ?? []).map((nm) => (
              <button
                key={nm}
                type="button"
                onClick={() => addSection(nm)}
                className="rounded-full border border-line px-2.5 py-1 text-[0.7rem] text-paper/55 transition-colors hover:border-paper/25 hover:text-paper"
              >
                + {nm}
              </button>
            ))}
          </div>

          {sections.length > 0 && (
            <div className="space-y-2">
              {sections.map((s, i) => (
                <div
                  key={i}
                  className="rounded-xl border border-line bg-paper/[0.02] p-2.5 sm:p-3"
                >
                  {/* name + remove */}
                  <div className="flex items-center gap-2">
                    <input
                      value={s.name}
                      onChange={(e) => setSection(i, { name: e.target.value })}
                      placeholder="Section name"
                      className="field min-w-0 flex-1 rounded-lg border border-line bg-paper/[0.03] px-3 py-2 text-sm text-paper placeholder:text-paper/30 transition-colors focus:border-accent/50 focus:outline-none focus:ring-1 focus:ring-accent/30"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setDraft({ ...draft, sections: sections.filter((_, k) => k !== i) })
                      }
                      aria-label="Remove section"
                      className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-paper/35 transition-colors hover:bg-paper/[0.06] hover:text-rose-300"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>

                  {/* labelled number boxes */}
                  <div
                    className={cn(
                      "mt-2.5 grid gap-2",
                      mains ? "grid-cols-3" : "grid-cols-2 sm:grid-cols-4",
                    )}
                  >
                    {mains ? (
                      <>
                        <NumField
                          label="Score"
                          hint="Net marks you scored in this section"
                          value={s.score}
                          onChange={(n) => setSection(i, { score: n })}
                          decimal
                        />
                        <NumField
                          label="Max marks"
                          hint="Maximum marks this section is out of"
                          value={s.max}
                          onChange={(n) => setSection(i, { max: n })}
                          decimal
                        />
                        <NumField
                          label="Time (min)"
                          hint="Minutes you spent on this section"
                          value={s.timeSpent ?? 0}
                          onChange={(n) => setSection(i, { timeSpent: n })}
                        />
                      </>
                    ) : (
                      <>
                        <NumField
                          label="Questions"
                          hint="Total number of questions in this section"
                          value={s.questions ?? 0}
                          onChange={(n) => setSection(i, { questions: n })}
                        />
                        <NumField
                          label="Attempted"
                          hint="How many questions you actually attempted"
                          value={s.attempted}
                          onChange={(n) => setSection(i, { attempted: n })}
                        />
                        <NumField
                          label="Correct"
                          hint="How many of your attempts were correct"
                          value={s.correct}
                          onChange={(n) => setSection(i, { correct: n })}
                        />
                        <NumField
                          label="Time (min)"
                          hint="Minutes you spent on this section"
                          value={s.timeSpent ?? 0}
                          onChange={(n) => setSection(i, { timeSpent: n })}
                        />
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          <button
            type="button"
            onClick={() => addSection()}
            className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-paper/60 hover:text-paper"
          >
            <Plus className="h-3.5 w-3.5" /> Add section
          </button>
        </div>

        {/* Manual totals (used when no sections) */}
        {!hasSections && (
          <div className="grid grid-cols-2 gap-4 border-t border-paper/[0.06] pt-4">
            <Field label="Score">
              <Input
                type="number"
                value={draft.score || ""}
                onChange={(e) => setDraft({ ...draft, score: parseFloat(e.target.value) || 0 })}
              />
            </Field>
            <Field label="Max marks">
              <Input
                type="number"
                value={draft.max || ""}
                onChange={(e) => setDraft({ ...draft, max: parseFloat(e.target.value) || 0 })}
              />
            </Field>
          </div>
        )}
      </div>
    </Modal>
  );
}
