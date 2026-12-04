"use client";

import { Check, ChevronDown, Minus, Moon, Plus, Sunrise } from "lucide-react";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { Progress } from "@/components/ui/progress";
import { cn, formatDate } from "@/lib/utils";
import type { FieldDef, Group, ReplicaSchema } from "@/lib/walkthroughs/schema";
import { demoIcon } from "./icons";
import { useSandbox } from "./sandbox";

/* ════════════════════════════════════════════════════════════════
   INTERACTIVE WALKTHROUGHS — the form replica
   Renders a form's schema (lib/walkthroughs/schema.ts) with the app's
   own form primitives (ui/form), reading every value from the sandbox
   and writing nothing anywhere else. Each control carries a
   `data-demo` id so the virtual pointer can touch it and the focus
   spotlight can find it. These are faithful demonstrations of the real
   controls, never live forms: there are no real handlers behind them.
   ════════════════════════════════════════════════════════════════ */

const SUBJECT_LABEL: Record<string, string> = {
  "demo-ancient": "Ancient Indian History",
  "demo-polity": "Polity & Governance",
  "demo-economy": "Economy",
  "demo-geography": "Geography",
};

/** The ring the pointer lights as it touches a control. */
function spotlight(active: boolean): string {
  return active ? "ring-2 ring-accent/60 ring-offset-2 ring-offset-card rounded-xl" : "";
}

function useActive(demo: string): boolean {
  return useSandbox().active === demo;
}

export function Replica({ schema }: { schema: ReplicaSchema }) {
  const values = useSandbox().values;
  const section = schema.sectionField ? String(values[schema.sectionField] ?? "") : null;
  const groups = Array.isArray(schema.body) ? schema.body : schema.body[section ?? ""] ?? [];
  const dated = schema.subtitleDate ? values[schema.subtitleDate] : null;
  const subtitle = typeof dated === "string" && dated ? formatDate(dated) : schema.subtitle;
  return (
    <div className="walk-replica mx-auto w-full max-w-2xl">
      <div className="overflow-hidden rounded-3xl border border-line bg-card shadow-soft">
        <header className="border-b border-line px-5 py-4 sm:px-6">
          <h3 className="text-[1.05rem] font-semibold tracking-snugg text-paper">{schema.title}</h3>
          {subtitle && <p className="mt-0.5 text-[0.82rem] text-paper/60">{subtitle}</p>}
        </header>
        {schema.tabs && <ReplicaTabs tabs={schema.tabs} active={section ?? ""} />}
        <div className="space-y-4 px-5 py-5 sm:px-6">
          {groups.map((g) => (
            <GroupView key={g.id} group={g} />
          ))}
        </div>
        <footer className="flex items-center justify-end gap-2 border-t border-line px-5 py-3.5 sm:px-6">
          <SaveButton demo={schema.save.demo} label={schema.save.label} />
        </footer>
      </div>
    </div>
  );
}

function ReplicaTabs({ tabs, active }: { tabs: NonNullable<ReplicaSchema["tabs"]>; active: string }) {
  const pointer = useActive(tabs.demo);
  return (
    <div className={cn("px-5 pt-4 sm:px-6", spotlight(pointer))}>
      <div className="grid gap-1 rounded-xl border border-line bg-paper/[0.03] p-1" style={{ gridTemplateColumns: `repeat(${tabs.items.length}, minmax(0, 1fr))` }} role="tablist" aria-label="Sections">
        {tabs.items.map((t) => {
          const Icon = demoIcon(t.icon);
          const on = t.id === active;
          return (
            <span
              key={t.id}
              role="tab"
              aria-selected={on}
              // As the real Daily Capture tabs: no icon on a phone, so the
              // four names fit whole.
              className={cn(
                "flex min-h-10 min-w-0 items-center justify-center gap-1.5 rounded-lg px-1 text-[0.7rem] font-semibold sm:text-[0.8rem]",
                on ? "bg-card text-accent shadow-soft ring-1 ring-line" : "text-paper/65",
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

function GroupView({ group }: { group: Group }) {
  const Icon = group.icon ? demoIcon(group.icon) : null;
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
        <header className="mb-3">
          <h4 className="flex items-center gap-2 text-[0.9rem] font-semibold tracking-snugg text-paper">
            {Icon && <Icon className="h-4 w-4 text-accent" aria-hidden />}
            {group.heading}
          </h4>
          {group.hint && <p className="mt-0.5 text-[0.76rem] text-paper/55">{group.hint}</p>}
        </header>
      )}
      <div className={cn(group.columns ? "grid gap-3 sm:grid-cols-2" : "space-y-3")}>
        {group.fields.map((f) => (
          <FieldView key={f.demo} field={f} />
        ))}
      </div>
    </section>
  );
}

function FieldView({ field }: { field: FieldDef }) {
  switch (field.kind) {
    case "text":
    case "number":
      return <TextField field={field} />;
    case "textarea":
      return <AreaField field={field} />;
    case "date":
      return <DateField field={field} />;
    case "select":
      return <SelectField field={field} />;
    case "segmented":
      return <SegmentedField field={field} />;
    case "rating":
      return <RatingField field={field} max={5} />;
    case "quality":
      return <RatingField field={field} max={5} />;
    case "checkbox":
      return <CheckboxField field={field} />;
    case "toggle":
      return <ToggleField field={field} />;
    case "stepper":
      return <StepperField field={field} />;
    case "chips":
      return <ChipsField field={field} />;
    case "timefield":
      return <TimeFieldView field={field} />;
    case "studyRows":
      return <StudyRows field={field} />;
    case "readout":
    case "note":
      return <Readout field={field} />;
  }
}

function Lbl({ field, children }: { field: FieldDef; children?: React.ReactNode }) {
  if (!field.label && !children) return null;
  return (
    <span className="mb-1.5 block text-[0.78rem] font-semibold tracking-snugg text-paper/60">
      {field.label}
      {field.required && <span className="ml-1 text-accent" aria-hidden>*</span>}
      {children}
    </span>
  );
}

function TextField({ field }: { field: FieldDef }) {
  const value = String(useSandbox().values[field.demo] ?? "");
  const active = useActive(field.demo);
  return (
    <Field label={field.label} hint={field.hint}>
      <div className={cn("relative", spotlight(active))}>
        <Input value={value} readOnly tabIndex={-1} placeholder={field.placeholder} data-demo={field.demo} className={field.unit ? "pr-9" : undefined} />
        {field.unit && <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-paper/45">{field.unit}</span>}
        {active && <Caret />}
      </div>
    </Field>
  );
}

function AreaField({ field }: { field: FieldDef }) {
  const value = String(useSandbox().values[field.demo] ?? "");
  const active = useActive(field.demo);
  return (
    <Field label={field.label} hint={field.hint}>
      <div className={cn("relative", spotlight(active))}>
        <Textarea value={value} readOnly tabIndex={-1} placeholder={field.placeholder} data-demo={field.demo} className="min-h-[76px]" />
      </div>
    </Field>
  );
}

function DateField({ field }: { field: FieldDef }) {
  const value = String(useSandbox().values[field.demo] ?? "");
  const active = useActive(field.demo);
  return (
    <Field label={field.label} hint={field.hint}>
      <div className={cn("w-48", spotlight(active))}>
        <Input type="date" value={value} readOnly tabIndex={-1} data-demo={field.demo} />
      </div>
    </Field>
  );
}

function SelectField({ field }: { field: FieldDef }) {
  const value = String(useSandbox().values[field.demo] ?? "");
  const active = useActive(field.demo);
  return (
    <Field label={field.label} hint={field.hint}>
      <div className={cn(field.width === "half" ? "max-w-[16rem]" : "", spotlight(active))}>
        <Select value={value} data-demo={field.demo} tabIndex={-1} onChange={() => {}}>
          {(field.options ?? []).map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </Select>
      </div>
    </Field>
  );
}

function SegmentedField({ field }: { field: FieldDef }) {
  const value = String(useSandbox().values[field.demo] ?? "");
  const active = useActive(field.demo);
  return (
    <div>
      <Lbl field={field} />
      <div className={cn("inline-flex rounded-full border border-line bg-paper/[0.03] p-1", spotlight(active))} data-demo={field.demo} role="group">
        {(field.options ?? []).map((o) => (
          <span
            key={o.value}
            className={cn(
              "rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors",
              o.value === value ? "bg-accent text-accent-fg shadow-accent" : "text-paper/60",
            )}
          >
            {o.label}
          </span>
        ))}
      </div>
    </div>
  );
}

function RatingField({ field, max }: { field: FieldDef; max: number }) {
  const value = Number(useSandbox().values[field.demo] ?? 0);
  const active = useActive(field.demo);
  return (
    <div>
      <Lbl field={field} />
      <div className={cn("flex gap-1.5", spotlight(active))} data-demo={field.demo}>
        {Array.from({ length: max }, (_, i) => i + 1).map((n) => (
          <span
            key={n}
            className={cn(
              "grid h-9 flex-1 place-items-center rounded-xl border text-xs font-semibold",
              n <= value ? "border-accent bg-accent text-accent-fg" : "border-line bg-paper/[0.03] text-paper/45",
            )}
          >
            {n}
          </span>
        ))}
      </div>
    </div>
  );
}

function CheckboxField({ field }: { field: FieldDef }) {
  const on = Boolean(useSandbox().values[field.demo]);
  const active = useActive(field.demo);
  return (
    <label className={cn("flex cursor-default items-start gap-2.5 rounded-xl bg-accent/[0.05] px-3.5 py-2.5 text-xs text-paper/80", spotlight(active))} data-demo={field.demo}>
      <span className={cn("mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded border", on ? "border-accent bg-accent text-accent-fg" : "border-paper/30")}>
        {on && <Check className="h-3 w-3" strokeWidth={3} aria-hidden />}
      </span>
      <span>{field.label}</span>
    </label>
  );
}

function ToggleField({ field }: { field: FieldDef }) {
  const on = Boolean(useSandbox().values[field.demo]);
  const active = useActive(field.demo);
  return (
    <div className={cn("flex items-center justify-between gap-3 rounded-xl border border-line px-3.5 py-2.5", spotlight(active))} data-demo={field.demo}>
      <span className="text-[0.84rem] font-medium text-paper">{field.label}</span>
      <span className={cn("relative h-6 w-11 shrink-0 rounded-full border transition-colors", on ? "border-accent bg-accent" : "border-line bg-paper/[0.08]")}>
        <span className={cn("absolute top-0.5 h-[1.125rem] w-[1.125rem] rounded-full transition-all", on ? "left-[1.4375rem] bg-accent-fg" : "left-0.5 bg-paper/60")} />
      </span>
    </div>
  );
}

function StepperField({ field }: { field: FieldDef }) {
  const value = String(useSandbox().values[field.demo] ?? "0");
  const active = useActive(field.demo);
  return (
    <div>
      <Lbl field={field} />
      <div className={cn("inline-flex items-center gap-2", spotlight(active))} data-demo={field.demo}>
        <span className="grid h-10 w-10 place-items-center rounded-xl border border-line text-paper/60"><Minus className="h-4 w-4" aria-hidden /></span>
        <span className="tabular w-16 rounded-xl border border-line bg-paper/[0.03] py-2 text-center text-sm font-semibold text-paper">{value}</span>
        <span className="grid h-10 w-10 place-items-center rounded-xl border border-line text-paper/60"><Plus className="h-4 w-4" aria-hidden /></span>
        {field.unit && <span className="text-xs text-paper/55">{field.unit}</span>}
      </div>
    </div>
  );
}

function ChipsField({ field }: { field: FieldDef }) {
  const raw = useSandbox().values[field.demo];
  const items = Array.isArray(raw) ? (raw as string[]) : [];
  const active = useActive(field.demo);
  return (
    <div>
      <Lbl field={field} />
      <div className={cn("flex flex-wrap gap-1.5 rounded-xl p-1", spotlight(active))} data-demo={field.demo}>
        {items.length === 0 && <span className="px-1 py-1 text-[0.76rem] text-paper/40">Nothing yet</span>}
        {items.map((t) => {
          const done = t.endsWith("✓");
          return (
            <span
              key={t}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium",
                done ? "border-positive/40 bg-positive/10 text-positive" : "border-line bg-paper/[0.04] text-paper/80",
              )}
            >
              {done ? <Check className="h-3 w-3" strokeWidth={3} aria-hidden /> : <span className="h-1.5 w-1.5 rounded-full bg-accent" aria-hidden />}
              {t.replace(/\s*✓$/, "")}
            </span>
          );
        })}
      </div>
    </div>
  );
}

function TimeFieldView({ field }: { field: FieldDef }) {
  const value = String(useSandbox().values[field.demo] ?? "");
  const active = useActive(field.demo);
  const bed = field.demo.includes("bed");
  const Icon = bed ? Moon : Sunrise;
  const shown = value ? to12h(value) : null;
  return (
    <div>
      <span className="mb-1.5 flex items-center gap-1.5 text-[0.75rem] font-semibold text-paper/65">
        <Icon className="h-3.5 w-3.5 text-accent" aria-hidden /> {field.label}
      </span>
      <div className={cn("flex w-full flex-col items-start rounded-2xl border border-line bg-paper/[0.03] px-4 py-3", spotlight(active))} data-demo={field.demo}>
        {shown ? (
          <span className="font-display text-2xl font-bold tracking-tightest text-paper">
            {shown.time}
            <span className="ml-1 text-sm font-semibold text-paper/55">{shown.suffix}</span>
          </span>
        ) : (
          <span className="font-display text-xl font-semibold text-paper/45">Set time</span>
        )}
      </div>
    </div>
  );
}

function StudyRows({ field }: { field: FieldDef }) {
  const raw = useSandbox().values[field.demo];
  const rows = (Array.isArray(raw) ? raw : []) as { subjectId: string; hours: string }[];
  const active = useActive(field.demo);
  const total = rows.reduce((a, r) => a + (Number(r.hours) || 0), 0);
  return (
    <div className={cn("space-y-2", spotlight(active))} data-demo={field.demo}>
      <p className="tabular text-lg font-semibold tracking-tightest text-paper">{total ? `${total}h total` : "No hours yet"}</p>
      {rows.length === 0 && <p className="text-[0.78rem] text-paper/40">Add a subject and its hours.</p>}
      {rows.map((r, i) => (
        <div key={i} className="flex items-center gap-2">
          <span className="min-w-0 flex-1 truncate rounded-xl border border-line bg-paper/[0.03] px-3 py-2 text-sm font-medium text-paper">
            {SUBJECT_LABEL[r.subjectId] ?? "Choose a subject…"}
          </span>
          <span className="tabular w-16 rounded-xl border border-line bg-paper/[0.03] py-2 text-center text-sm font-semibold text-paper">{r.hours}h</span>
        </div>
      ))}
    </div>
  );
}

function Readout({ field }: { field: FieldDef }) {
  const v = useSandbox().values[field.demo];
  const active = useActive(field.demo);
  const text = field.format === "percent" ? `${Number(v ?? 0)}%` : String(v ?? "");
  if (field.format === "percent") {
    return (
      <div className={cn("rounded-xl", spotlight(active))} data-demo={field.demo}>
        <Lbl field={field} />
        <p className="tabular mb-1 text-sm font-semibold text-paper">{text}</p>
        <Progress value={Number(v ?? 0)} label={field.label ?? "Progress"} />
      </div>
    );
  }
  return (
    <div className={cn("rounded-xl border border-line bg-paper/[0.02] px-3.5 py-2.5", spotlight(active))} data-demo={field.demo}>
      {field.label && <p className="text-[0.68rem] font-semibold uppercase tracking-[0.08em] text-paper/45">{field.label}</p>}
      <p className="mt-0.5 text-[0.84rem] leading-relaxed text-paper/80">{text}</p>
    </div>
  );
}

function SaveButton({ demo, label }: { demo: string; label: string }) {
  const { active, saved } = useSandbox();
  const on = active === demo;
  return (
    <span
      data-demo={demo}
      className={cn(
        "inline-flex items-center gap-2 rounded-full px-4 py-2.5 text-sm font-semibold transition-all",
        saved ? "bg-positive text-paper" : "bg-accent text-accent-fg shadow-accent",
        on && "ring-2 ring-accent/60 ring-offset-2 ring-offset-card scale-[1.03]",
      )}
    >
      {saved ? <Check className="h-4 w-4" aria-hidden /> : <ChevronDown className="h-4 w-4 rotate-[-90deg]" aria-hidden />}
      {saved ? "Saved (example)" : label}
    </span>
  );
}

function Caret() {
  return <span aria-hidden className="walk-caret absolute top-1/2 ml-0.5 -translate-y-1/2" />;
}

function to12h(hhmm: string): { time: string; suffix: string } {
  const [h, m] = hhmm.split(":").map(Number);
  const suffix = h < 12 ? "AM" : "PM";
  const hour = h % 12 === 0 ? 12 : h % 12;
  return { time: `${hour}:${String(m).padStart(2, "0")}`, suffix };
}
