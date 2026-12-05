"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Check, ChevronRight, Minus, Moon, Plus, Sunrise, X } from "lucide-react";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { Progress } from "@/components/ui/progress";
import { cn, formatDate } from "@/lib/utils";
import type { FieldDef, Group, ReplicaSchema, SaveDef } from "@/lib/walkthroughs/schema";
import type { DemoValue, DemoValues, PracticeInput } from "@/lib/walkthroughs/types";
import { demoIcon } from "./icons";
import { useSandbox } from "./sandbox";

/* ════════════════════════════════════════════════════════════════
   PROJECT LUMEN — the form replica
   Renders a form's schema (lib/walkthroughs/schema.ts) with the app's own
   form primitives (ui/form), reading every value from the sandbox. In
   Show me it is a faithful demonstration with no handlers at all. In Let
   me try, the one control the current step is about becomes a real,
   editable control, and it writes only to the sandbox: there is nothing
   behind any of these controls but in-memory state.

   The spotlight: when a control is in focus, every other part steps back
   (opacity and saturation, never darkness) and the control itself comes
   forward, lit by the theme's accent (`.lumen-spot`, globals.css).
   ════════════════════════════════════════════════════════════════ */

const SUBJECTS = [
  { value: "demo-ancient", label: "Ancient Indian History" },
  { value: "demo-polity", label: "Polity & Governance" },
  { value: "demo-economy", label: "Economy" },
  { value: "demo-geography", label: "Geography" },
];
const SUBJECT_LABEL: Record<string, string> = Object.fromEntries(SUBJECTS.map((s) => [s.value, s.label]));

export interface PracticeControl {
  at: string;
  input: PracticeInput;
  choices?: string[];
  tick?: boolean;
  min?: number;
  max?: number;
  problem: string | null;
  onPress: (demo: string) => void;
  onSubmit: () => void;
}

const shown = (values: DemoValues, key: string | undefined) => (key ? Boolean(values[key]) && !(Array.isArray(values[key]) && (values[key] as unknown[]).length === 0) : true);
const visible = (values: DemoValues, g: { when?: string; unless?: string }) => (!g.when || shown(values, g.when)) && (!g.unless || !shown(values, g.unless));

export function Replica({ schema, spot = null, practice = null }: { schema: ReplicaSchema; spot?: string | null; practice?: PracticeControl | null }) {
  const values = useSandbox().values;
  const section = schema.sectionField ? String(values[schema.sectionField] ?? "") : null;
  const groups = (Array.isArray(schema.body) ? schema.body : schema.body[section ?? ""] ?? []).filter((g) => visible(values, g));
  const dated = schema.subtitleDate ? values[schema.subtitleDate] : null;
  const subtitle = typeof dated === "string" && dated ? formatDate(dated) : schema.subtitle;
  const save: SaveDef = (section && schema.saveBySection?.[section]) || schema.save;
  const focus = practice?.at ?? spot;
  return (
    <div className="lumen-replica mx-auto w-full max-w-2xl" data-spot={focus ? "" : undefined}>
      <div className="overflow-hidden rounded-3xl border border-line bg-card shadow-soft">
        <header className="border-b border-line px-5 py-4 sm:px-6" data-lumen-part="">
          <h3 className="text-[1.05rem] font-semibold tracking-snugg text-paper">{schema.title}</h3>
          {subtitle && <p className="mt-0.5 text-[0.82rem] text-paper/60">{subtitle}</p>}
        </header>
        {schema.tabs && section && schema.tabs.items.some((t) => t.id === section || section === "review") && <ReplicaTabs tabs={schema.tabs} active={section} focus={focus} />}
        <div className="space-y-4 px-4 py-5 sm:px-6">
          {groups.map((g) => (
            <GroupView key={g.id} group={g} focus={focus} practice={practice} />
          ))}
        </div>
        {visible(values, save) && (
          <footer className="flex items-center justify-end gap-2 border-t border-line px-5 py-3.5 sm:px-6">
            <SaveButton save={save} focus={focus} practice={practice} />
          </footer>
        )}
      </div>
    </div>
  );
}

/** A part of the form, for the spotlight: on when it's the control in focus. */
function part(on: boolean) {
  return { "data-lumen-part": "", ...(on ? { "data-lumen-on": "" } : {}) };
}

function ReplicaTabs({ tabs, active, focus }: { tabs: NonNullable<ReplicaSchema["tabs"]>; active: string; focus: string | null }) {
  const on = focus === tabs.demo;
  return (
    <div className={cn("px-4 pt-4 sm:px-6")} {...part(on)}>
      <div
        className={cn("grid gap-1 rounded-xl border border-line bg-paper/[0.03] p-1", on && "lumen-spot")}
        style={{ gridTemplateColumns: `repeat(${tabs.items.length}, minmax(0, 1fr))` }}
        role="tablist"
        aria-label="Sections"
        data-demo={tabs.demo}
      >
        {tabs.items.map((t) => {
          const Icon = demoIcon(t.icon);
          const selected = t.id === active;
          return (
            <span
              key={t.id}
              role="tab"
              aria-selected={selected}
              // As the real Daily Capture tabs: no icon on a phone, so the names fit whole.
              className={cn(
                "flex min-h-10 min-w-0 items-center justify-center gap-1.5 rounded-lg px-1 text-[0.7rem] font-semibold sm:text-[0.8rem]",
                selected ? "bg-card text-accent shadow-soft ring-1 ring-line" : "text-paper/65",
              )}
            >
              <Icon className="hidden h-4 w-4 shrink-0 sm:block" aria-hidden />
              <span className="truncate">{t.label}</span>
            </span>
          );
        })}
      </div>
    </div>
  );
}

function GroupView({ group, focus, practice }: { group: Group; focus: string | null; practice: PracticeControl | null }) {
  const Icon = group.icon ? demoIcon(group.icon) : null;
  const holds = group.fields.some((f) => f.demo === focus);
  const shell =
    group.variant === "hero" || group.variant === "section"
      ? "rounded-2xl border border-line bg-paper/[0.02] p-4"
      : group.variant === "well"
        ? "rounded-2xl border border-dashed border-accent/25 bg-accent/[0.05] p-4"
        : group.variant === "plain"
          ? "rounded-2xl border border-line/70 p-4"
          : "";
  return (
    <section className={cn("min-w-0", shell)}>
      {group.heading && (
        <header className="mb-3" {...part(holds)}>
          <h4 className="flex items-center gap-2 text-[0.9rem] font-semibold tracking-snugg text-paper">
            {Icon && <Icon className="h-4 w-4 text-accent" aria-hidden />}
            {group.heading}
          </h4>
          {group.hint && <p className="mt-0.5 text-[0.76rem] text-paper/60">{group.hint}</p>}
        </header>
      )}
      <div className={cn(group.columns ? "grid gap-3 sm:grid-cols-2" : "space-y-3")}>
        {group.fields.map((f) => (
          <FieldView key={f.demo} field={f} focus={focus} practice={practice?.at === f.demo ? practice : null} />
        ))}
      </div>
    </section>
  );
}

interface FieldProps {
  field: FieldDef;
  /** The control is in the spotlight. */
  on: boolean;
  /** Let me try: this is the control to work, and how. */
  live: PracticeControl | null;
}

function FieldView({ field, focus, practice }: { field: FieldDef; focus: string | null; practice: PracticeControl | null }) {
  const on = focus === field.demo;
  const props: FieldProps = { field, on, live: practice };
  let body: React.ReactNode;
  switch (field.kind) {
    case "text":
    case "number":
      body = <TextField {...props} />;
      break;
    case "textarea":
      body = <AreaField {...props} />;
      break;
    case "date":
      body = <DateField {...props} />;
      break;
    case "select":
      body = <SelectField {...props} />;
      break;
    case "segmented":
      body = <SegmentedField {...props} />;
      break;
    case "rating":
    case "quality":
      body = <RatingField {...props} />;
      break;
    case "checkbox":
      body = <CheckboxField {...props} />;
      break;
    case "toggle":
      body = <ToggleField {...props} />;
      break;
    case "stepper":
      body = <StepperField {...props} />;
      break;
    case "chips":
      body = <ChipsField {...props} />;
      break;
    case "timefield":
      body = <TimeFieldView {...props} />;
      break;
    case "studyRows":
      body = <StudyRows {...props} />;
      break;
    default:
      body = <Readout {...props} />;
  }
  return (
    <div className={cn(field.width === "full" && "sm:col-span-2", field.kind === "readout" && field.format !== "percent" && "sm:col-span-2")} {...part(on)}>
      {body}
      {props.live?.problem && <p role="alert" className="mt-1.5 text-[0.78rem] font-medium text-warning">{props.live.problem}</p>}
    </div>
  );
}

function useValue(demo: string): [DemoValue | undefined, (v: DemoValue) => void, DemoValues] {
  const { values, set } = useSandbox();
  return [values[demo], (v) => set({ [demo]: v }), values];
}

/** Puts keyboard focus on the live control when its step begins, without scrolling the page under it. */
function useAutoFocus<T extends HTMLElement>(live: boolean) {
  const ref = useRef<T>(null);
  useEffect(() => {
    if (!live) return;
    const t = window.setTimeout(() => ref.current?.focus({ preventScroll: true }), 120);
    return () => window.clearTimeout(t);
  }, [live]);
  return ref;
}

const spotClass = (on: boolean, live: boolean) => cn(on && "lumen-spot", live && "lumen-live");

function labelOf(field: FieldDef, values: DemoValues): string | undefined {
  const from = field.labelFrom ? values[field.labelFrom] : undefined;
  return typeof from === "string" && from ? from : field.label;
}

function TextField({ field, on, live }: FieldProps) {
  const [v, setV, values] = useValue(field.demo);
  const ref = useAutoFocus<HTMLInputElement>(Boolean(live));
  const unit = (field.unitFrom && typeof values[field.unitFrom] === "string" ? (values[field.unitFrom] as string) : field.unit) || undefined;
  const value = String(v ?? "");
  return (
    <Field label={labelOf(field, values)} hint={field.hint} className={cn("relative rounded-2xl p-0.5", spotClass(on, Boolean(live)))}>
      {live ? (
        <Input
          ref={ref}
          value={value}
          onChange={(e) => setV(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              live.onSubmit();
            }
          }}
          placeholder={field.placeholder}
          inputMode={field.kind === "number" ? "decimal" : undefined}
          type="text"
          data-demo={field.demo}
          className={unit ? "pr-16" : undefined}
          autoComplete="off"
        />
      ) : (
        <Input value={value} readOnly tabIndex={-1} placeholder={field.placeholder} data-demo={field.demo} className={unit ? "pr-16" : undefined} />
      )}
      {unit && <span className="pointer-events-none absolute bottom-3 right-3 text-xs text-paper/50">{unit}</span>}
      {on && !live && <Caret />}
    </Field>
  );
}

function AreaField({ field, on, live }: FieldProps) {
  const [v, setV] = useValue(field.demo);
  const ref = useAutoFocus<HTMLTextAreaElement>(Boolean(live));
  return (
    <Field label={field.label} hint={field.hint} className={cn("rounded-2xl p-0.5", spotClass(on, Boolean(live)))}>
      {live ? (
        <Textarea ref={ref} value={String(v ?? "")} onChange={(e) => setV(e.target.value)} placeholder={field.placeholder} data-demo={field.demo} className="min-h-[88px]" />
      ) : (
        <Textarea value={String(v ?? "")} readOnly tabIndex={-1} placeholder={field.placeholder} data-demo={field.demo} className="min-h-[76px]" />
      )}
    </Field>
  );
}

function DateField({ field, on }: FieldProps) {
  const [v] = useValue(field.demo);
  return (
    <Field label={field.label} hint={field.hint} className={cn("w-48 rounded-2xl p-0.5", spotClass(on, false))}>
      <Input type="date" value={String(v ?? "")} readOnly tabIndex={-1} data-demo={field.demo} />
    </Field>
  );
}

function optionsOf(field: FieldDef, values: DemoValues): { value: string; label: string }[] {
  if (field.optionsFrom) {
    const raw = values[field.optionsFrom];
    return (Array.isArray(raw) ? (raw as string[]) : []).map((l) => ({ value: l, label: l }));
  }
  return field.options ?? [];
}

function SelectField({ field, on, live }: FieldProps) {
  const [v, setV, values] = useValue(field.demo);
  const ref = useAutoFocus<HTMLSelectElement>(Boolean(live));
  const options = optionsOf(field, values);
  return (
    <Field label={field.label} hint={field.hint} className={cn("rounded-2xl p-0.5", field.width === "half" && "sm:max-w-[16rem]", spotClass(on, Boolean(live)))}>
      <Select ref={ref} value={String(v ?? "")} data-demo={field.demo} tabIndex={live ? 0 : -1} disabled={!live} onChange={(e) => live && setV(e.target.value)} className="disabled:opacity-100">
        {!options.some((o) => o.value === String(v ?? "")) && <option value={String(v ?? "")}>{String(v ?? "") || "Choose…"}</option>}
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </Select>
    </Field>
  );
}

function Lbl({ field, id }: { field: FieldDef; id?: string }) {
  if (!field.label) return null;
  return (
    <span id={id} className="mb-1.5 block text-[0.78rem] font-semibold tracking-snugg text-paper/65">
      {field.label}
      {field.required && <span className="ml-1 text-accent" aria-hidden>*</span>}
    </span>
  );
}

function SegmentedField({ field, on, live }: FieldProps) {
  const [v, setV, values] = useValue(field.demo);
  const id = useId();
  const ref = useAutoFocus<HTMLDivElement>(Boolean(live));
  const value = String(v ?? "");
  const options = optionsOf(field, values);
  return (
    <div className={cn("rounded-2xl p-0.5", spotClass(on, Boolean(live)))}>
      <Lbl field={field} id={id} />
      <div
        ref={ref}
        tabIndex={live ? -1 : undefined}
        className="inline-flex max-w-full flex-wrap gap-1 rounded-[1.25rem] border border-line bg-paper/[0.03] p-1"
        data-demo={field.demo}
        role={live ? "radiogroup" : "group"}
        aria-labelledby={field.label ? id : undefined}
        aria-label={field.label ? undefined : "Choose one"}
      >
        {options.length === 0 && <span className="px-3 py-1.5 text-xs text-paper/50">Type above to see matches</span>}
        {options.map((o) => {
          const selected = o.value === value;
          const cls = cn("min-h-9 rounded-full px-3.5 text-xs font-semibold transition-colors", selected ? "bg-accent text-accent-fg shadow-accent" : "text-paper/65", live && !selected && "hover:bg-paper/[0.06] hover:text-paper");
          return live ? (
            <button key={o.value} type="button" role="radio" aria-checked={selected} onClick={() => setV(o.value)} className={cls}>
              {o.label}
            </button>
          ) : (
            <span key={o.value} className={cn(cls, "inline-flex items-center")}>
              {o.label}
            </span>
          );
        })}
      </div>
    </div>
  );
}

function RatingField({ field, on, live }: FieldProps) {
  const [v, setV] = useValue(field.demo);
  const id = useId();
  const value = Number(v ?? 0);
  return (
    <div className={cn("rounded-2xl p-0.5", spotClass(on, Boolean(live)))}>
      <Lbl field={field} id={id} />
      <div className="flex gap-1.5" data-demo={field.demo} role={live ? "radiogroup" : undefined} aria-labelledby={live ? id : undefined}>
        {[1, 2, 3, 4, 5].map((n) => {
          const cls = cn("grid h-10 flex-1 place-items-center rounded-xl border text-xs font-semibold", n <= value ? "border-accent bg-accent text-accent-fg" : "border-line bg-paper/[0.03] text-paper/50");
          return live ? (
            <button key={n} type="button" role="radio" aria-checked={n === value} aria-label={`${n} of 5`} onClick={() => setV(n)} className={cls}>
              {n}
            </button>
          ) : (
            <span key={n} className={cls}>
              {n}
            </span>
          );
        })}
      </div>
    </div>
  );
}

function CheckboxField({ field, on, live }: FieldProps) {
  const [v, setV] = useValue(field.demo);
  const checked = Boolean(v);
  const ref = useAutoFocus<HTMLButtonElement>(Boolean(live));
  const box = (
    <span className={cn("mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded border", checked ? "border-accent bg-accent text-accent-fg" : "border-paper/30")}>
      {checked && <Check className="h-3 w-3" strokeWidth={3} aria-hidden />}
    </span>
  );
  const cls = cn("flex w-full items-start gap-2.5 rounded-xl bg-accent/[0.05] px-3.5 py-2.5 text-left text-xs text-paper/80", spotClass(on, Boolean(live)));
  return live ? (
    <button ref={ref} type="button" role="checkbox" aria-checked={checked} onClick={() => setV(!checked)} className={cn(cls, "min-h-11")} data-demo={field.demo}>
      {box}
      <span>{field.label}</span>
    </button>
  ) : (
    <div className={cls} data-demo={field.demo}>
      {box}
      <span>{field.label}</span>
    </div>
  );
}

function ToggleField({ field, on, live }: FieldProps) {
  const [v, setV] = useValue(field.demo);
  const checked = Boolean(v);
  const ref = useAutoFocus<HTMLButtonElement>(Boolean(live));
  const track = (
    <span className={cn("relative h-6 w-11 shrink-0 rounded-full border transition-colors", checked ? "border-accent bg-accent" : "border-line bg-paper/[0.08]")}>
      <span className={cn("absolute top-0.5 h-[1.125rem] w-[1.125rem] rounded-full transition-all", checked ? "left-[1.4375rem] bg-accent-fg" : "left-0.5 bg-paper/60")} />
    </span>
  );
  const cls = cn("flex w-full items-center justify-between gap-3 rounded-xl border border-line px-3.5 py-2.5 text-left", spotClass(on, Boolean(live)));
  return live ? (
    <button ref={ref} type="button" role="switch" aria-checked={checked} onClick={() => setV(!checked)} className={cn(cls, "min-h-11")} data-demo={field.demo}>
      <span className="text-[0.84rem] font-medium text-paper">{field.label}</span>
      {track}
    </button>
  ) : (
    <div className={cls} data-demo={field.demo}>
      <span className="text-[0.84rem] font-medium text-paper">{field.label}</span>
      {track}
    </div>
  );
}

function StepperField({ field, on, live }: FieldProps) {
  const [v, setV] = useValue(field.demo);
  const id = useId();
  const n = Number(v ?? 0) || 0;
  const step = (d: number) => setV(String(Math.max(live?.min ?? 0, Math.min(live?.max ?? 999, n + d))));
  return (
    <div className={cn("rounded-2xl p-0.5", spotClass(on, Boolean(live)))}>
      <Lbl field={field} id={id} />
      <div className="inline-flex items-center gap-2" data-demo={field.demo} role="group" aria-labelledby={id}>
        {live ? (
          <button type="button" onClick={() => step(-1)} aria-label="One less" className="grid h-11 w-11 place-items-center rounded-xl border border-line text-paper/70 hover:text-paper">
            <Minus className="h-4 w-4" aria-hidden />
          </button>
        ) : (
          <span className="grid h-10 w-10 place-items-center rounded-xl border border-line text-paper/60"><Minus className="h-4 w-4" aria-hidden /></span>
        )}
        <span className="tabular w-16 rounded-xl border border-line bg-paper/[0.03] py-2 text-center text-sm font-semibold text-paper" aria-live={live ? "polite" : undefined}>{String(v ?? "0")}</span>
        {live ? (
          <button type="button" onClick={() => step(1)} aria-label="One more" className="grid h-11 w-11 place-items-center rounded-xl border border-line text-paper/70 hover:text-paper">
            <Plus className="h-4 w-4" aria-hidden />
          </button>
        ) : (
          <span className="grid h-10 w-10 place-items-center rounded-xl border border-line text-paper/60"><Plus className="h-4 w-4" aria-hidden /></span>
        )}
        {field.unit && <span className="text-xs text-paper/60">{field.unit}</span>}
      </div>
    </div>
  );
}

function ChipsField({ field, on, live }: FieldProps) {
  const [v, setV] = useValue(field.demo);
  const id = useId();
  const items = Array.isArray(v) ? (v as string[]) : [];
  const [draft, setDraft] = useState("");
  const ref = useAutoFocus<HTMLInputElement>(Boolean(live) && !live?.tick);
  const add = (chip: string) => {
    const clean = chip.trim();
    if (!clean || items.some((i) => i.replace(/\s*✓$/, "").toLowerCase() === clean.toLowerCase())) return;
    setV([...items, clean]);
  };
  const toggle = (chip: string) => {
    const base = chip.replace(/\s*✓$/, "");
    setV(items.map((i) => (i.replace(/\s*✓$/, "") === base ? (i.endsWith("✓") ? base : `${base} ✓`) : i)));
  };
  const suggestions = (live?.choices ?? []).filter((c) => !items.some((i) => i.replace(/\s*✓$/, "") === c));
  return (
    <div className={cn("rounded-2xl p-0.5", spotClass(on, Boolean(live)))}>
      <Lbl field={field} id={id} />
      <div className="flex flex-wrap gap-1.5 rounded-xl p-1" data-demo={field.demo} role="group" aria-labelledby={field.label ? id : undefined}>
        {items.length === 0 && !live && <span className="px-1 py-1 text-[0.76rem] text-paper/50">Nothing yet</span>}
        {items.map((t) => {
          const done = t.endsWith("✓");
          const cls = cn(
            "inline-flex min-h-8 items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium",
            done ? "border-positive/40 bg-positive/10 text-positive" : "border-line bg-paper/[0.04] text-paper/80",
          );
          const label = t.replace(/\s*✓$/, "");
          if (live?.tick) {
            return (
              <button key={t} type="button" role="checkbox" aria-checked={done} onClick={() => toggle(t)} className={cn(cls, "min-h-10")}>
                {done ? <Check className="h-3 w-3" strokeWidth={3} aria-hidden /> : <span className="h-1.5 w-1.5 rounded-full bg-accent" aria-hidden />}
                {label}
              </button>
            );
          }
          return (
            <span key={t} className={cls}>
              {done ? <Check className="h-3 w-3" strokeWidth={3} aria-hidden /> : <span className="h-1.5 w-1.5 rounded-full bg-accent" aria-hidden />}
              {label}
              {live && (
                <button type="button" onClick={() => setV(items.filter((i) => i !== t))} aria-label={`Remove ${label}`} className="-mr-1 grid h-6 w-6 place-items-center rounded-full text-paper/50 hover:text-paper">
                  <X className="h-3 w-3" aria-hidden />
                </button>
              )}
            </span>
          );
        })}
      </div>
      {live && !live.tick && (
        <div className="mt-2 space-y-2">
          <div className="flex gap-2">
            <Input
              ref={ref}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  if (draft.trim()) {
                    add(draft);
                    setDraft("");
                  } else live.onSubmit();
                }
              }}
              placeholder="Type, then press Add"
              aria-label={`Add to ${field.label ?? "the list"}`}
              autoComplete="off"
            />
            <button
              type="button"
              onClick={() => {
                add(draft);
                setDraft("");
              }}
              className="lg-clear inline-flex min-h-11 shrink-0 items-center gap-1 rounded-full border border-line px-4 text-sm font-semibold text-paper"
            >
              <Plus className="h-4 w-4" aria-hidden /> Add
            </button>
          </div>
          {suggestions.length > 0 && (
            <div className="flex flex-wrap gap-1.5" aria-label="Suggestions" role="group">
              {suggestions.map((c) => (
                <button key={c} type="button" onClick={() => add(c)} className="inline-flex min-h-9 items-center gap-1 rounded-full border border-dashed border-accent/40 px-3 text-xs font-medium text-paper/80 hover:border-accent hover:text-paper">
                  <Plus className="h-3 w-3 text-accent" aria-hidden /> {c}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function TimeFieldView({ field, on, live }: FieldProps) {
  const [v, setV] = useValue(field.demo);
  const ref = useAutoFocus<HTMLInputElement>(Boolean(live));
  const id = useId();
  const value = String(v ?? "");
  const bed = field.demo.includes("bed");
  const Icon = bed ? Moon : Sunrise;
  const time = value ? to12h(value) : null;
  return (
    <div className={cn("rounded-2xl p-0.5", spotClass(on, Boolean(live)))}>
      <label htmlFor={id} className="mb-1.5 flex items-center gap-1.5 text-[0.75rem] font-semibold text-paper/65">
        <Icon className="h-3.5 w-3.5 text-accent" aria-hidden /> {field.label}
      </label>
      {live ? (
        <input
          ref={ref}
          id={id}
          type="time"
          value={value}
          onChange={(e) => setV(e.target.value)}
          className="field w-full rounded-2xl border border-line bg-paper/[0.03] px-4 py-3 font-display text-xl font-bold tracking-tightest text-paper"
          data-demo={field.demo}
        />
      ) : (
        <div id={id} className="flex w-full flex-col items-start rounded-2xl border border-line bg-paper/[0.03] px-4 py-3" data-demo={field.demo}>
          {time ? (
            <span className="font-display text-2xl font-bold tracking-tightest text-paper">
              {time.time}
              <span className="ml-1 text-sm font-semibold text-paper/60">{time.suffix}</span>
            </span>
          ) : (
            <span className="font-display text-xl font-semibold text-paper/45">Set time</span>
          )}
        </div>
      )}
    </div>
  );
}

function StudyRows({ field, on, live }: FieldProps) {
  const [v, setV] = useValue(field.demo);
  const rows = (Array.isArray(v) ? v : []) as { subjectId: string; hours: string }[];
  const total = rows.reduce((a, r) => a + (Number(r.hours) || 0), 0);
  const ref = useAutoFocus<HTMLSelectElement>(Boolean(live));
  const update = (i: number, patch: Partial<{ subjectId: string; hours: string }>) => setV(rows.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const editRows = live && rows.length === 0 ? [{ subjectId: "", hours: "" }] : rows;
  return (
    <div className={cn("space-y-2 rounded-2xl p-1", spotClass(on, Boolean(live)))} data-demo={field.demo}>
      <p className="tabular text-lg font-semibold tracking-tightest text-paper" aria-live={live ? "polite" : undefined}>
        {total ? `${Math.round(total * 100) / 100}h total` : "No hours yet"}
      </p>
      {!live && rows.length === 0 && <p className="text-[0.78rem] text-paper/50">Add a subject and its hours.</p>}
      {(live ? editRows : rows).map((r, i) =>
        live ? (
          <div key={i} className="flex items-center gap-2">
            <Select
              ref={i === 0 ? ref : undefined}
              value={r.subjectId}
              aria-label={`Subject ${i + 1}`}
              onChange={(e) => (rows.length === 0 ? setV([{ subjectId: e.target.value, hours: r.hours }]) : update(i, { subjectId: e.target.value }))}
              className="min-w-0 flex-1"
            >
              <option value="">Choose a subject…</option>
              {SUBJECTS.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </Select>
            <div className="relative w-24 shrink-0">
              <Input
                value={r.hours}
                inputMode="decimal"
                aria-label={`Hours for subject ${i + 1}`}
                placeholder="0"
                onChange={(e) => (rows.length === 0 ? setV([{ subjectId: r.subjectId, hours: e.target.value }]) : update(i, { hours: e.target.value }))}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    live.onSubmit();
                  }
                }}
                className="pr-7 text-center"
              />
              <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-paper/50">h</span>
            </div>
            {rows.length > 1 && (
              <button type="button" onClick={() => setV(rows.filter((_, j) => j !== i))} aria-label={`Remove subject ${i + 1}`} className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-paper/50 hover:text-paper">
                <X className="h-4 w-4" aria-hidden />
              </button>
            )}
          </div>
        ) : (
          <div key={i} className="flex items-center gap-2">
            <span className="min-w-0 flex-1 truncate rounded-xl border border-line bg-paper/[0.03] px-3 py-2 text-sm font-medium text-paper">{SUBJECT_LABEL[r.subjectId] ?? "Choose a subject…"}</span>
            <span className="tabular w-16 rounded-xl border border-line bg-paper/[0.03] py-2 text-center text-sm font-semibold text-paper">{r.hours}h</span>
          </div>
        ),
      )}
      {live && rows.length > 0 && rows.length < 4 && (
        <button type="button" onClick={() => setV([...rows, { subjectId: "", hours: "" }])} className="inline-flex min-h-10 items-center gap-1.5 rounded-full px-2 text-xs font-semibold text-accent hover:underline">
          <Plus className="h-3.5 w-3.5" aria-hidden /> Add another subject
        </button>
      )}
    </div>
  );
}

function Readout({ field, on }: FieldProps) {
  const [v, , values] = useValue(field.demo);
  const label = labelOf(field, values);
  if (field.format === "percent") {
    const n = Number(v ?? 0);
    return (
      <div className={cn("rounded-2xl p-1", spotClass(on, false))} data-demo={field.demo}>
        {label && <span className="mb-1 block text-[0.78rem] font-semibold tracking-snugg text-paper/65">{label}</span>}
        <p className="tabular mb-1 text-sm font-semibold text-paper">{n}%</p>
        <Progress value={n} label={label ?? "Progress"} />
      </div>
    );
  }
  const text = String(v ?? "");
  return (
    <div className={cn("rounded-xl border border-line bg-paper/[0.02] px-3.5 py-2.5", spotClass(on, false))} data-demo={field.demo}>
      {label && <p className="text-[0.68rem] font-semibold uppercase tracking-[0.08em] text-paper/55">{label}</p>}
      <p className={cn("mt-0.5 text-[0.84rem] leading-relaxed", text ? "text-paper/85" : "text-paper/45")}>{text || "—"}</p>
    </div>
  );
}

function SaveButton({ save, focus, practice }: { save: SaveDef; focus: string | null; practice: PracticeControl | null }) {
  const { saved } = useSandbox();
  const on = focus === save.demo;
  const live = practice?.at === save.demo ? practice : null;
  const ref = useAutoFocus<HTMLButtonElement>(Boolean(live));
  const cls = cn(
    "inline-flex min-h-11 items-center gap-2 rounded-full px-5 text-sm font-semibold transition-all",
    saved && !live ? "bg-positive text-[rgb(var(--card))]" : "bg-accent text-accent-fg shadow-accent",
    on && "lumen-spot scale-[1.03]",
    live && "lumen-live",
  );
  if (live) {
    return (
      <button ref={ref} type="button" data-demo={save.demo} onClick={() => live.onPress(save.demo)} className={cls}>
        {save.label}
        <ChevronRight className="h-4 w-4" aria-hidden />
      </button>
    );
  }
  return (
    <span data-demo={save.demo} className={cls} {...part(on)}>
      {saved ? <Check className="h-4 w-4" aria-hidden /> : <ChevronRight className="h-4 w-4" aria-hidden />}
      {saved ? "Done (example)" : save.label}
    </span>
  );
}

function Caret() {
  return <span aria-hidden className="lumen-caret absolute bottom-3.5 left-auto right-4" />;
}

function to12h(hhmm: string): { time: string; suffix: string } {
  const [h, m] = hhmm.split(":").map(Number);
  const suffix = h < 12 ? "AM" : "PM";
  const hour = h % 12 === 0 ? 12 : h % 12;
  return { time: `${hour}:${String(m).padStart(2, "0")}`, suffix };
}
