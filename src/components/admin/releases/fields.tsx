"use client";

import { useId } from "react";
import { Input, Textarea } from "@/components/ui/form";
import type { StageId } from "@/lib/discover/studio";
import type { ReleaseCheck } from "@/lib/discover/studio-check";
import { cn } from "@/lib/utils";
import { Count } from "./common";

/* Release Studio's fields: plain text with its limit shown, the issue the
   server found under the field it's about, and read-only facts. Nothing
   typed here is ever markup: the checks refuse it, and students read text. */

export type StageIssues = ReleaseCheck["issues"];

/** The issues at one path (or under it), for a field. */
export const issuesAt = (issues: StageIssues, path: string) => issues.filter((i) => i.path === path || i.path.startsWith(`${path}.`) || i.path.startsWith(`${path}[`));

export function TextField({
  label,
  value,
  onChange,
  max,
  multiline = false,
  rows = 3,
  disabled = false,
  hint,
  issues = [],
  testId,
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  max: number;
  multiline?: boolean;
  rows?: number;
  disabled?: boolean;
  hint?: React.ReactNode;
  issues?: StageIssues;
  testId?: string;
  placeholder?: string;
}) {
  const id = useId();
  const problem = issues[0]?.message ?? null;
  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={id} className="text-xs font-semibold text-paper/80">
          {label}
        </label>
        <span className="text-[0.68rem]">
          <Count value={value} max={max} />
        </span>
      </div>
      {multiline ? (
        <Textarea id={id} value={value} rows={rows} onChange={(e) => onChange(e.target.value)} disabled={disabled} aria-invalid={problem ? true : undefined} aria-describedby={problem ? `${id}-err` : hint ? `${id}-hint` : undefined} data-testid={testId} placeholder={placeholder} />
      ) : (
        <Input id={id} value={value} onChange={(e) => onChange(e.target.value)} disabled={disabled} aria-invalid={problem ? true : undefined} aria-describedby={problem ? `${id}-err` : hint ? `${id}-hint` : undefined} data-testid={testId} placeholder={placeholder} />
      )}
      {problem ? (
        <p id={`${id}-err`} className="text-[0.72rem] text-danger">
          {problem}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="text-[0.72rem] leading-relaxed text-paper/50">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export function SelectField<T extends string>({
  label,
  value,
  options,
  onChange,
  disabled = false,
  testId,
  hint,
}: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
  disabled?: boolean;
  testId?: string;
  hint?: React.ReactNode;
}) {
  const id = useId();
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="text-xs font-semibold text-paper/80">
        {label}
      </label>
      <select id={id} value={value} onChange={(e) => onChange(e.target.value as T)} disabled={disabled} className="field h-10 w-full rounded-xl border border-line bg-paper/[0.03] px-3 text-sm text-paper" data-testid={testId}>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      {hint && <p className="text-[0.72rem] leading-relaxed text-paper/50">{hint}</p>}
    </div>
  );
}

export function Fact({ label, children, mono = false }: { label: string; children: React.ReactNode; mono?: boolean }) {
  return (
    <div className="min-w-0">
      <dt className="text-[0.68rem] font-semibold uppercase tracking-wide text-paper/45">{label}</dt>
      <dd className={cn("mt-0.5 break-words text-sm text-paper/85", mono && "font-mono text-[0.78rem]")}>{children}</dd>
    </div>
  );
}

/** The issues of one stage, listed at its top. */
export function StageIssueList({ issues, stage }: { issues: StageIssues; stage: StageId }) {
  const mine = issues.filter((i) => i.stage === stage);
  if (!mine.length) return null;
  return (
    <div role="status" className="rounded-2xl border border-danger/30 bg-danger/[0.05] px-4 py-3" data-testid={`stage-issues-${stage}`}>
      <p className="text-xs font-semibold text-danger">
        {mine.length} thing{mine.length === 1 ? "" : "s"} to fix in this stage
      </p>
      <ul className="mt-1.5 space-y-1 text-[0.74rem] leading-relaxed text-paper/75">
        {mine.slice(0, 12).map((i, n) => (
          <li key={`${i.path}-${n}`}>
            <span className="font-mono text-[0.68rem] text-paper/50">{i.path.replace(/^release\./, "")}</span> · {i.message}
          </li>
        ))}
        {mine.length > 12 && <li>… and {mine.length - 12} more.</li>}
      </ul>
    </div>
  );
}

export function StageHead({ id, number, title, purpose, children }: { id: string; number: string; title: string; purpose: string; children?: React.ReactNode }) {
  return (
    <header className="flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0">
        <p className="eyebrow">Stage {number}</p>
        <h2 id={id} className="mt-0.5 text-lg font-semibold tracking-snugg text-paper">
          {title}
        </h2>
        <p className="mt-0.5 text-sm text-paper/60">{purpose}</p>
      </div>
      {children}
    </header>
  );
}
