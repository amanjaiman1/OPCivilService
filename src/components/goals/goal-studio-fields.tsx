"use client";

import { useId, useState } from "react";
import { ChevronDown, Plus, Trash2, TriangleAlert } from "lucide-react";
import type { GoalCategory, GoalPriority } from "@/lib/types";
import { GOAL_CATEGORIES, GOAL_PRIORITIES, computeGoalProgress } from "@/lib/goals";
import { GOAL_CAPABILITIES, goalCapability, goalTypeOf, goalUnitWord, goalUpdatesText, type GoalTypeId } from "@/lib/intent/capabilities";
import { PERIOD_OPTIONS, progressSentence, type GoalPlan } from "@/lib/intent/goal-adapter";
import type { PeriodChoice } from "@/lib/intent/types";
import { dayLabel } from "@/lib/ascend";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { Segmented } from "@/components/ui/misc";
import { ChoiceList, INTENT_ICON, IntentInput, MoreOptions, TemplateGrid, TrackingNote } from "@/components/intent/intent-ui";
import { cn, daysBetween, formatDate, formatDayShort, round, uid } from "@/lib/utils";
import type { GoalDraftState } from "./use-goal-draft";
import styles from "./ascend.module.css";

/* ════════════════════════════════════════════════════════════════
   PROJECT ASCEND — the goal form, as the Goal Studio shows it
   One question first: What would you like to achieve? The INTENT
   Engine reads the answer (use-goal-draft.ts) and the form says, in a
   short card, how it will be tracked: what it counts, how much, over
   what time, and how progress moves, every part editable in place.
   Templates wait under the question for anyone who would rather tap.
   Everything else is under More options, and only the fields that fit
   the kind of goal are ever shown.

   The same fields render in the Goal Studio (/goals) and in the goal
   dialog Daily Capture opens (goal-form.tsx).
   ════════════════════════════════════════════════════════════════ */

const UNIT_SUGGESTIONS = ["lectures", "pages", "questions", "chapters"];

export function GoalStudioFields({ draft, variant }: { draft: GoalDraftState; variant: "studio" | "dialog" }) {
  const d = draft;
  const { formId, plan, setPlan, cap, isNew, show, mark, today } = d;
  const studio = variant === "studio";

  return (
    <div className={styles.fields} data-variant={variant}>
      {isNew && (
        <section className={styles.ask} aria-label={studio ? undefined : "What you want to achieve"}>
          <IntentInput
            id={`${formId}-intent`}
            label="What would you like to achieve?"
            placeholder="e.g. Study 40 hours this week"
            value={d.text}
            onChange={(v) => d.applyText(v, d.answers)}
            result={d.result}
            onAnswer={(id, a) => d.answer(id, a)}
            helper="Say it in your own words. DoOrDie works out how to track it."
            autoFocus
            heading={studio}
            labelClassName={studio ? styles.question : undefined}
            inputClassName={studio ? styles.questionInput : undefined}
          />
          {/* Starting points while nothing is typed; once something is, the sentence leads. */}
          {!d.text.trim() && (
            <div className={styles.starts}>
              <p className={styles.startsLabel}>Or start from one of these</p>
              <TemplateGrid items={d.templates} selected={d.templateId} onSelect={d.pickTemplate} label="Suggested goals" />
              <button type="button" onClick={() => d.setTypesOpen((o) => !o)} aria-expanded={d.typesOpen} className={styles.textButton}>
                {d.typesOpen ? "Hide goal types" : "More goal types"}
              </button>
            </div>
          )}
        </section>
      )}

      {d.typesOpen && <TypePicker value={plan.type} onPick={d.setType} />}

      {d.hasSuggestion && (
        <section aria-labelledby={`${formId}-how`} className={styles.understanding} data-testid="goal-understanding">
          <h2 id={`${formId}-how`} className={styles.understandingTitle}>
            {isNew ? "Here's how we'll track it" : "How this goal is tracked"}
          </h2>

          <div className={styles.what}>
            <span className={styles.whatIcon} aria-hidden>
              {(() => {
                const Icon = INTENT_ICON[cap.icon];
                return <Icon className="h-[1.1rem] w-[1.1rem]" />;
              })()}
            </span>
            <div className="min-w-0 flex-1">
              <p className={styles.whatName}>{cap.name}</p>
              <p className={styles.whatHint}>{cap.summary}</p>
            </div>
            <Button type="button" size="sm" variant="subtle" onClick={() => d.setTypesOpen((o) => !o)} aria-expanded={d.typesOpen}>
              Change
            </Button>
          </div>

          <Field label="Goal name" error={show("title")}>
            <Input
              id={`${formId}-title`}
              value={d.title}
              onChange={(e) => {
                setPlan((p) => ({ ...p, title: e.target.value }));
                mark("title");
              }}
              placeholder="Name your goal"
              maxLength={140}
            />
          </Field>

          {(cap.tracking === "auto" || cap.tracking === "self") && (
            <div className={styles.pair}>
              <Field
                label={cap.tracking === "self" ? "Target" : cap.targetLabel}
                error={show("target")}
                hint={cap.id === "mockAverage" ? "The average percentage across the mocks you record in the period." : undefined}
              >
                <UnitInput
                  id={`${formId}-target`}
                  unit={cap.tracking === "self" ? plan.unit : d.unitWord}
                  type="number"
                  inputMode="decimal"
                  min={0}
                  max={cap.percent ? 100 : undefined}
                  step="any"
                  value={plan.target}
                  onChange={(e) => {
                    setPlan((p) => ({ ...p, target: e.target.value }));
                    mark("target");
                  }}
                />
              </Field>
              {cap.tracking === "self" ? (
                <Field label="What are you counting?" hint={plan.unit ? undefined : "e.g. lectures, pages, questions"}>
                  <Input
                    id={`${formId}-unit`}
                    value={plan.unit}
                    onChange={(e) => {
                      setPlan((p) => ({ ...p, unit: e.target.value }));
                      mark("unit");
                    }}
                    placeholder="lectures"
                    maxLength={20}
                    list={`${formId}-units`}
                  />
                </Field>
              ) : (
                d.usesPeriodSelect && <PeriodField id={`${formId}-period`} plan={plan} keepLabel={d.keepLabel} onChange={d.setPeriod} error={show("period")} span={d.span} today={today} />
              )}
            </div>
          )}
          <datalist id={`${formId}-units`}>
            {UNIT_SUGGESTIONS.map((u) => (
              <option key={u} value={u} />
            ))}
          </datalist>

          {cap.tracking === "self" && (
            <div className={styles.pair}>
              <Field label="Already completed" optional error={show("current")} hint={isNew ? "Your starting point. It's kept as your first update." : undefined}>
                <UnitInput
                  id={`${formId}-current`}
                  unit={plan.unit}
                  type="number"
                  inputMode="decimal"
                  min={0}
                  step="any"
                  value={plan.current}
                  onChange={(e) => setPlan((p) => ({ ...p, current: e.target.value }))}
                />
              </Field>
              <PeriodField id={`${formId}-period`} plan={plan} keepLabel={d.keepLabel} onChange={d.setPeriod} error={show("period")} span={d.span} today={today} />
            </div>
          )}

          {plan.period === "byDate" && d.usesPeriodSelect && (
            <Field label="Finish by" error={show("deadline")}>
              <Input
                id={`${formId}-deadline`}
                type="date"
                value={plan.deadline}
                min={isNew ? today : undefined}
                onChange={(e) => {
                  setPlan((p) => ({ ...p, deadline: e.target.value }));
                  mark("deadline");
                }}
                className="max-w-[12rem]"
              />
            </Field>
          )}

          {(cap.needsSubject || cap.id === "studyHours") && (
            <div>
              {cap.needsSubject ? (
                <Field label="Subject" error={show("subject")}>
                  <Select
                    id={`${formId}-subject`}
                    value={plan.subjectId}
                    onChange={(e) => {
                      setPlan((p) => ({ ...p, subjectId: e.target.value }));
                      mark("subjectId");
                    }}
                  >
                    <option value="">Choose a subject…</option>
                    {d.subjects.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </Select>
                </Field>
              ) : null}
              {cap.id === "studyHours" && (
                <button type="button" onClick={() => d.setType("subjectHours")} className={styles.textButton}>
                  Count one subject only
                </button>
              )}
              {cap.id === "subjectHours" && (
                <button type="button" onClick={() => d.setType("studyHours")} className={cn(styles.textButton, "mt-1.5")}>
                  Count all study hours instead
                </button>
              )}
            </div>
          )}

          {cap.tracking === "steps" && (
            <StepsEditor
              id={`${formId}-steps`}
              steps={plan.steps}
              onChange={d.setSteps}
              error={show("steps")}
              topics={d.allTopics ? d.topicChoices : d.topicChoices.slice(0, 8)}
              moreTopics={d.allTopics ? 0 : Math.max(0, d.topicChoices.length - 8)}
              onAllTopics={() => d.setAllTopics(true)}
              subjectName={d.subject?.name}
            />
          )}

          {(cap.tracking === "steps" || cap.tracking === "done" || (cap.tracking === "auto" && !cap.usesPeriod)) && (
            <Field label="Due date" optional error={show("deadline")}>
              <Input
                id={`${formId}-deadline`}
                type="date"
                value={plan.deadline}
                min={isNew ? today : undefined}
                onChange={(e) => {
                  setPlan((p) => ({ ...p, deadline: e.target.value, period: p.period === "keep" ? "keep" : e.target.value ? "byDate" : null }));
                  mark("deadline");
                }}
                className="max-w-[12rem]"
              />
            </Field>
          )}

          {d.result?.offerSteps && cap.tracking === "done" && (
            <div className={styles.offer}>
              <div className="min-w-0 flex-1">
                <p className={styles.offerTitle}>Break this into steps?</p>
                <p className={styles.offerText}>
                  Tick each one off as you go{d.subjectName ? `, or pick from your ${d.subjectName} topics` : ""}. You can also keep it as one thing to mark complete.
                </p>
              </div>
              <Button type="button" size="sm" variant="outline" onClick={() => d.setType("milestones")}>
                Break into steps
              </Button>
            </div>
          )}

          <TrackingNote
            tone={cap.tracking}
            heading={
              cap.tracking === "auto" ? "Updates automatically" : cap.tracking === "self" ? "You'll update your progress" : cap.tracking === "steps" ? "Tick off each step" : "Mark it complete when it's done"
            }
            text={goalUpdatesText(cap, d.subjectName)}
          >
            {cap.limitation && <p className="mt-1.5 text-[0.72rem] leading-relaxed text-paper/55">{cap.limitation}</p>}
            <HowItCounts counts={cap.counts} missing={cap.missing} />
            <button type="button" onClick={() => d.setTrackingOpen((o) => !o)} aria-expanded={d.trackingOpen} className={cn(styles.textButton, "mt-2")}>
              Change how progress is updated
            </button>
            {d.trackingOpen && (
              <ChoiceList className="mt-3" name={`${formId}-tracking`} legend="How should progress update?" value={cap.tracking} onChange={d.setTracking} choices={d.trackingChoices} />
            )}
          </TrackingNote>

          {d.preview && <ProgressLine p={d.preview} plan={d.effective} unit={d.unitWord} />}

          {d.measuring && d.before && (
            <div className={styles.confirm} role="group" aria-labelledby={`${formId}-confirm-label`}>
              <p id={`${formId}-confirm-label`} className={styles.confirmTitle}>
                <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0 text-warning" aria-hidden />
                This changes how the goal is measured
              </p>
              <p className={styles.confirmText}>
                From {goalCapability(goalTypeOf(d.initial)).name.toLowerCase()} ({figure(d.before.current, goalUnitWord(goalCapability(goalTypeOf(d.initial)), d.before.target, d.initial.unit))} now) to{" "}
                {cap.name.toLowerCase()} ({figure(d.preview?.current ?? null, d.unitWord)} now). Your earlier updates, steps and links are kept.
              </p>
              <label className={styles.confirmCheck}>
                <input id={`${formId}-confirm`} type="checkbox" checked={d.confirmChange} onChange={(e) => d.setConfirmChange(e.target.checked)} />
                Change how it&apos;s measured
              </label>
            </div>
          )}

          {d.periodChange && (
            <div className={styles.confirm} role="group" aria-labelledby={`${formId}-confirm-period-label`} data-testid="goal-period-change">
              <p id={`${formId}-confirm-period-label`} className={styles.confirmTitle}>
                <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0 text-warning" aria-hidden />
                This changes which records count
              </p>
              <p className={styles.confirmText}>
                It counts {dayLabel(d.periodChange.from.start)} – {dayLabel(d.periodChange.from.end)} now, and would count {dayLabel(d.periodChange.to.start)} – {dayLabel(d.periodChange.to.end)}. Nothing you recorded is changed or deleted; only which days this goal reads.
              </p>
              <label className={styles.confirmCheck}>
                <input id={`${formId}-confirm-period`} type="checkbox" checked={d.confirmPeriod} onChange={(e) => d.setConfirmPeriod(e.target.checked)} />
                Change the time period
              </label>
            </div>
          )}
        </section>
      )}

      {d.hasSuggestion && (
        <MoreOptions open={d.moreOpen} onToggle={d.setMoreOpen} summary="category, priority, deadline, steps, notes">
          <div className={styles.pair}>
            <Field label="Category">
              <Select
                value={plan.category}
                onChange={(e) => {
                  setPlan((p) => ({ ...p, category: e.target.value as GoalCategory }));
                  mark("category");
                }}
              >
                {GOAL_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </Select>
            </Field>
            <div>
              <p className="mb-2 text-[0.78rem] font-semibold tracking-snugg text-paper/60">Priority</p>
              <Segmented label="Priority" value={plan.priority} onChange={(v) => setPlan((p) => ({ ...p, priority: v as GoalPriority }))} options={GOAL_PRIORITIES.map((p) => ({ label: p, value: p }))} />
            </div>
          </div>
          {d.usesPeriodSelect && plan.period !== "byDate" && (
            <Field
              label="Deadline"
              optional
              hint={plan.period && plan.period !== "keep" && plan.period.startsWith("this") ? "Set by the time period. Choose an earlier day to finish sooner." : "Leave it empty to keep going with no end date."}
              error={show("deadline")}
            >
              <Input
                id={`${formId}-deadline`}
                type="date"
                value={plan.deadline}
                min={isNew ? today : undefined}
                onChange={(e) => {
                  setPlan((p) => ({ ...p, deadline: e.target.value }));
                  mark("deadline");
                }}
                className="max-w-[12rem]"
              />
            </Field>
          )}
          {cap.tracking !== "steps" && <StepsEditor id={`${formId}-optional-steps`} steps={plan.steps} onChange={d.setSteps} optional topics={[]} moreTopics={0} onAllTopics={() => undefined} />}
          <Field label={cap.tracking === "done" ? "What done looks like" : "Notes for the goal card"} optional>
            <Textarea
              value={plan.description}
              onChange={(e) => setPlan((p) => ({ ...p, description: e.target.value }))}
              placeholder={cap.tracking === "done" ? "e.g. Registered and paid for the series" : "Shown on the goal when it has no number to show"}
              maxLength={140}
              className="min-h-[64px]"
            />
          </Field>
        </MoreOptions>
      )}
    </div>
  );
}

/**
 * The inline review before Finish: what the goal is, what moves it, the
 * dates it counts, and that it is never closed for you. Read from the goal
 * Finish would save.
 */
export function GoalReview({ draft }: { draft: GoalDraftState }) {
  const d = draft;
  if (!d.hasSuggestion || !d.title.trim()) return null;
  const cap = d.cap;
  const period = d.plan.period;
  const when =
    !cap.usesPeriod && cap.tracking === "auto"
      ? "It reads where things stand right now."
      : period === "keep"
        ? d.keepLabel
          ? `${d.keepLabel}.`
          : null
        : period === "byDate"
          ? d.plan.deadline
            ? `Counts from today until ${dayLabel(d.plan.deadline)}.`
            : null
          : period === "none"
            ? "No end date."
            : period && d.span
              ? period.startsWith("every")
                ? `Starts again each ${period.replace("every", "").toLowerCase()}; this one runs ${dayLabel(d.span.start)} – ${dayLabel(d.span.end)}.`
                : period === "today"
                  ? `Just today, ${dayLabel(d.today)}.`
                  : `Counts ${dayLabel(d.span.start)} – ${dayLabel(d.span.end)}.`
              : d.plan.deadline
                ? `Due ${dayLabel(d.plan.deadline)}.`
                : null;
  const how =
    cap.tracking === "auto"
      ? `Updates from ${cap.module}.`
      : cap.tracking === "self"
        ? `You update it yourself${d.plan.unit ? `, in ${d.plan.unit}` : ""}.`
        : cap.tracking === "steps"
          ? `${d.plan.steps.filter((s) => s.title.trim()).length} steps to tick off.`
          : "No number to track: you mark it complete.";
  const target = cap.tracking === "auto" || cap.tracking === "self" ? (d.plan.target.trim() ? `${d.plan.target}${cap.percent ? "%" : d.unitWord ? ` ${d.unitWord}` : ""}` : null) : null;
  return (
    <section className={styles.review} aria-labelledby={`${d.formId}-review`} data-testid="goal-review">
      <p id={`${d.formId}-review`} className={styles.reviewLabel}>
        {d.isNew ? "You're creating" : "After Finish"}
      </p>
      <p className={styles.reviewTitle}>{d.title.trim()}</p>
      <p className={styles.reviewLine}>
        {[target ? `Target ${target}.` : null, how, when].filter(Boolean).join(" ")}
        {cap.tracking !== "done" && " Reaching the target doesn't close it: you mark it complete when you're ready."}
      </p>
    </section>
  );
}

/** "How this goal progresses": exactly what is counted, and what an empty day means. */
function HowItCounts({ counts, missing }: { counts: string; missing: string }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <div className="mt-2">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-controls={id} className={styles.textButton}>
        How this goal progresses <ChevronDown className={cn("h-3.5 w-3.5 transition-transform", open && "rotate-180")} aria-hidden />
      </button>
      {open && (
        <div id={id} className={styles.howCounts}>
          <p>{counts}</p>
          <p>{missing}</p>
        </div>
      )}
    </div>
  );
}

function figure(value: number | null, unit: string): string {
  if (value == null) return "nothing yet";
  return `${round(value, 1)}${unit === "%" ? "%" : unit ? ` ${unit}` : ""}`;
}

/** The time period, with the dates it covers today said underneath. */
export function PeriodField({
  id,
  plan,
  keepLabel,
  onChange,
  error,
  span,
  today,
}: {
  id: string;
  plan: GoalPlan;
  /** An edited goal's saved period, when no choice matches it exactly. */
  keepLabel: string | null;
  onChange: (p: PeriodChoice | "keep") => void;
  error?: string;
  span: { start: string; end: string } | null;
  today: string;
}) {
  const once = PERIOD_OPTIONS.filter((o) => o.group === "once");
  const repeat = PERIOD_OPTIONS.filter((o) => o.group === "repeat");
  const choice = plan.period;
  const hint =
    choice === "keep"
      ? "As it was saved. Choose a period to change it."
      : choice === "byDate"
        ? plan.deadline && plan.deadline >= today
          ? `Counts from today until ${formatDate(plan.deadline)}: ${daysBetween(today, plan.deadline) + 1} days.`
          : "Counts from today until the date."
        : choice === "none"
          ? "Counts from the day you set it, with no end date."
          : span && choice
            ? choice.startsWith("every")
              ? `Starts again each ${choice.replace("every", "").toLowerCase()}. Now: ${formatDayShort(span.start)} – ${formatDayShort(span.end)}.`
              : choice === "today"
                ? `Just today, ${formatDate(today)}.`
                : `${formatDayShort(span.start)} – ${formatDayShort(span.end)}, then it's done.`
            : "Over what time? This decides which of your records count.";
  return (
    <Field label="Time period" hint={hint} error={error}>
      <Select id={id} value={choice ?? ""} onChange={(e) => onChange(e.target.value as PeriodChoice | "keep")}>
        {!choice && <option value="">Choose a time period…</option>}
        {keepLabel && <option value="keep">{keepLabel} (as saved)</option>}
        <optgroup label="One time">
          {once.map((o) => (
            <option key={o.id} value={o.id}>
              {o.label}
            </option>
          ))}
        </optgroup>
        <optgroup label="Repeats">
          {repeat.map((o) => (
            <option key={o.id} value={o.id}>
              {o.label}
            </option>
          ))}
        </optgroup>
        <option value="none">No end date</option>
      </Select>
    </Field>
  );
}

/** Every goal type, the common ones first, each in a few plain words. */
function TypePicker({ value, onPick }: { value: GoalTypeId; onPick: (t: GoalTypeId) => void }) {
  // My Health's goals have a group of their own, so a running goal is found where a student looks for it.
  const common = GOAL_CAPABILITIES.filter((c) => !c.advanced && c.category !== "Health");
  const health = GOAL_CAPABILITIES.filter((c) => c.category === "Health");
  const more = GOAL_CAPABILITIES.filter((c) => c.advanced && c.category !== "Health");
  const group = (title: string, list: typeof GOAL_CAPABILITIES) => (
    <div>
      <p className="mb-1.5 text-[0.7rem] font-semibold uppercase tracking-[0.08em] text-paper/50">{title}</p>
      <div className="grid gap-1.5 sm:grid-cols-2" role="group" aria-label={title}>
        {list.map((c) => {
          const Icon = INTENT_ICON[c.icon];
          const on = c.id === value;
          return (
            <button
              key={c.id}
              type="button"
              aria-pressed={on}
              onClick={() => onPick(c.id)}
              className={cn(
                "flex min-h-[3.25rem] items-start gap-2.5 rounded-xl border px-3 py-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/45",
                on ? "border-accent/50 bg-accent/10" : "border-line hover:border-paper/25",
              )}
            >
              <Icon className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden />
              <span className="min-w-0">
                <span className="block text-[0.8rem] font-semibold text-paper">{c.name}</span>
                <span className="block text-[0.7rem] leading-snug text-paper/55">
                  {c.summary}
                  {c.module ? ` · ${c.module}` : ""}
                </span>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
  return (
    <section aria-label="Goal types" className={styles.types}>
      {group("Goal types", common)}
      {group("Health goals", health)}
      {group("More goal types", more)}
    </section>
  );
}

/** "24 of 40 hours so far this week (60%)": the goal as it would read today. */
function ProgressLine({ p, plan, unit }: { p: ReturnType<typeof computeGoalProgress>; plan: GoalPlan; unit: string }) {
  const line = progressSentence(p, plan, unit);
  if (!line) return null;
  return (
    <p className={styles.progressLine}>
      <span className="font-semibold text-paper">Your current progress: </span>
      {line}
    </p>
  );
}

/** A number field with its unit inside, on the right. Takes the props `Field` wires up. */
function UnitInput({ unit, className, ...props }: React.InputHTMLAttributes<HTMLInputElement> & { unit?: string }) {
  return (
    <div className="relative">
      <Input {...props} className={cn("tabular", unit && "pr-24", className)} />
      {unit && (
        <span aria-hidden className="pointer-events-none absolute inset-y-0 right-3.5 flex max-w-[5.5rem] items-center truncate text-[0.8rem] text-paper/50">
          {unit}
        </span>
      )}
    </div>
  );
}

function StepsEditor({
  id,
  steps,
  onChange,
  optional,
  error,
  topics,
  moreTopics,
  onAllTopics,
  subjectName,
}: {
  id: string;
  steps: GoalPlan["steps"];
  onChange: (m: GoalPlan["steps"]) => void;
  optional?: boolean;
  error?: string;
  topics: { id: string; name: string }[];
  moreTopics: number;
  onAllTopics: () => void;
  subjectName?: string;
}) {
  return (
    <div>
      <p id={id} tabIndex={-1} className="mb-2 text-[0.78rem] font-semibold tracking-snugg text-paper/70 focus:outline-none">
        {optional ? (
          <>
            Steps <span className="font-normal text-paper/45">· optional, ticked off on the way</span>
          </>
        ) : (
          "Steps to complete"
        )}
      </p>
      {steps.length > 0 && (
        <ul className="mb-2 space-y-2">
          {steps.map((m, i) => (
            <li key={m.id} className="flex items-center gap-2">
              <Input
                value={m.title}
                onChange={(e) => onChange(steps.map((x) => (x.id === m.id ? { ...x, title: e.target.value } : x)))}
                placeholder={`Step ${i + 1}`}
                aria-label={`Step ${i + 1}`}
                maxLength={120}
                className="flex-1"
              />
              <Input
                type="date"
                value={m.dueOn ?? ""}
                onChange={(e) => onChange(steps.map((x) => (x.id === m.id ? { ...x, dueOn: e.target.value || undefined } : x)))}
                aria-label={`Step ${i + 1} due`}
                className="hidden w-40 shrink-0 sm:block"
              />
              <button
                type="button"
                onClick={() => onChange(steps.filter((x) => x.id !== m.id))}
                aria-label={`Remove step ${i + 1}`}
                className="grid h-11 w-11 shrink-0 place-items-center rounded-lg text-paper/45 hover:bg-paper/[0.06] hover:text-paper"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <button type="button" onClick={() => onChange([...steps, { id: uid("gm"), title: "" }])} className="inline-flex min-h-9 items-center gap-1.5 text-xs font-semibold text-accent hover:underline">
        <Plus className="h-3.5 w-3.5" /> Add a step
      </button>
      {topics.length > 0 && (
        <div className="mt-3">
          <p className="mb-1.5 text-[0.72rem] text-paper/60">Add from your {subjectName} topics:</p>
          <div className="flex flex-wrap gap-1.5">
            {topics.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => onChange([...steps.filter((s) => s.title.trim()), { id: uid("gm"), title: t.name }])}
                className="inline-flex min-h-9 items-center gap-1 rounded-full border border-line px-3 py-1 text-[0.74rem] font-semibold text-paper/75 hover:border-accent/45 hover:text-accent"
              >
                <Plus className="h-3 w-3" aria-hidden /> {t.name}
              </button>
            ))}
            {moreTopics > 0 && (
              <button type="button" onClick={onAllTopics} className="min-h-9 px-2 text-[0.74rem] font-semibold text-accent hover:underline">
                {moreTopics} more
              </button>
            )}
          </div>
        </div>
      )}
      {error && (
        <p role="alert" className="field-error mt-1 text-[0.72rem] font-medium text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
