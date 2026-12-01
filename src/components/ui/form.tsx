"use client";

import * as React from "react";
import { useId, useState } from "react";
import { Plus, X } from "lucide-react";
import { cn } from "@/lib/utils";

export function Label({
  className,
  ...props
}: React.LabelHTMLAttributes<HTMLLabelElement>) {
  return (
    <label
      className={cn(
        "mb-2 block text-[0.78rem] font-semibold tracking-snugg text-paper/60",
        className,
      )}
      {...props}
    />
  );
}

/* `field` is the hook the glass materials use for form controls. */
const fieldBase =
  "field min-h-11 w-full rounded-xl border border-line bg-paper/[0.03] px-3.5 py-2.5 text-sm text-paper placeholder:text-paper/35 transition-all focus:border-accent/60 focus:bg-card focus:outline-none focus:ring-4 focus:ring-accent/10 focus-visible:ring-accent/30";

export const Input = React.forwardRef<
  HTMLInputElement,
  React.InputHTMLAttributes<HTMLInputElement>
>(({ className, ...props }, ref) => (
  <input ref={ref} className={cn(fieldBase, className)} {...props} />
));
Input.displayName = "Input";

export const Textarea = React.forwardRef<
  HTMLTextAreaElement,
  React.TextareaHTMLAttributes<HTMLTextAreaElement>
>(({ className, ...props }, ref) => (
  <textarea
    ref={ref}
    className={cn(fieldBase, "min-h-[88px] resize-y leading-relaxed", className)}
    {...props}
  />
));
Textarea.displayName = "Textarea";

export const Select = React.forwardRef<
  HTMLSelectElement,
  React.SelectHTMLAttributes<HTMLSelectElement>
>(({ className, children, ...props }, ref) => (
  <select
    ref={ref}
    className={cn(fieldBase, "appearance-none pr-9", className)}
    style={{
      backgroundImage:
        "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' viewBox='0 0 24 24' fill='none' stroke='%23888' stroke-width='2'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E\"), var(--select-sheen, none)",
      backgroundRepeat: "no-repeat",
      backgroundPosition: "right 0.75rem center, center",
    }}
    {...props}
  >
    {children}
  </select>
));
Select.displayName = "Select";

/**
 * Label + control + guidance.
 *
 * The label is *associated* with the control rather than merely sitting above
 * it: the field mints an id, points `htmlFor` at it, and passes it to the child
 * unless the child brought its own. Without that a screen reader announces an
 * unlabelled textbox, and clicking the label does nothing.
 *
 * What the field asks for is said under it: `hint` (what to enter, and what
 * happens with it), `example` (a real value in the expected format) and
 * `error` (what is wrong, and how to fix it), all read out as the control's
 * description. An error also marks the control invalid.
 */
export function Field({
  label,
  children,
  className,
  hint,
  example,
  error,
  optional,
}: {
  label?: string;
  children: React.ReactNode;
  className?: string;
  hint?: React.ReactNode;
  /** A real value in the expected format: "2.5 for two and a half hours". */
  example?: string;
  error?: string | null;
  /** Says "Optional" beside the label. */
  optional?: boolean;
}) {
  const generatedId = useId();
  const hintId = hint || example ? `${generatedId}-hint` : undefined;
  const errorId = error ? `${generatedId}-error` : undefined;

  // Only a single element child can be wired up; anything else is left alone.
  let control = children;
  let controlId: string | undefined;
  if (React.isValidElement(children)) {
    const props = children.props as { id?: string; "aria-describedby"?: string };
    controlId = props.id ?? generatedId;
    const describedBy = [props["aria-describedby"], hintId, errorId].filter(Boolean).join(" ") || undefined;
    control = React.cloneElement(
      children as React.ReactElement<{ id?: string; "aria-describedby"?: string; "aria-invalid"?: boolean }>,
      {
        id: controlId,
        "aria-describedby": describedBy,
        ...(error ? { "aria-invalid": true } : {}),
      },
    );
  }

  return (
    <div className={className}>
      {label && (
        <Label htmlFor={controlId}>
          {label}
          {optional && <span className="ml-1.5 font-normal text-paper/45">Optional</span>}
        </Label>
      )}
      {control}
      {(hint || example) && (
        <p id={hintId} className="mt-1 text-[0.72rem] leading-relaxed text-paper/55">
          {hint}
          {hint && example ? " " : null}
          {example && <span className="text-paper/45">e.g. {example}</span>}
        </p>
      )}
      {error && (
        <p id={errorId} role="alert" className="field-error mt-1 text-[0.72rem] font-medium text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

/** A 1-5 rating selector rendered as pips. */
export function RatingPicker({
  value,
  onChange,
  max = 5,
  labels,
}: {
  value: number;
  onChange: (v: number) => void;
  max?: number;
  labels?: string[];
}) {
  return (
    <div className="flex items-center gap-1.5">
      {Array.from({ length: max }).map((_, i) => {
        const v = i + 1;
        return (
          <button
            key={v}
            type="button"
            onClick={() => onChange(v)}
            title={labels?.[i]}
            className={cn(
              "h-9 flex-1 rounded-xl border text-xs font-semibold transition-all",
              v <= value
                ? "border-accent bg-accent text-accent-fg shadow-accent"
                : "border-line bg-paper/[0.03] text-paper/45 hover:border-paper/25 hover:text-paper",
            )}
          >
            {v}
          </button>
        );
      })}
    </div>
  );
}


/**
 * Editable list of short strings. `chips` renders inline pills (good for
 * topics/tags); `rows` renders stacked bullet rows (good for wins/lessons).
 */
export function ListEditor({
  items,
  onChange,
  placeholder,
  variant = "rows",
  emptyHint,
}: {
  items: string[];
  onChange: (items: string[]) => void;
  placeholder?: string;
  variant?: "chips" | "rows";
  emptyHint?: string;
}) {
  const [val, setVal] = useState("");

  function add() {
    const t = val.trim();
    if (!t) return;
    onChange([...items, t]);
    setVal("");
  }
  function remove(i: number) {
    onChange(items.filter((_, k) => k !== i));
  }

  return (
    <div className="space-y-2">
      {items.length > 0 &&
        (variant === "chips" ? (
          <div className="flex flex-wrap gap-1.5">
            {items.map((it, i) => (
              <span
                key={i}
                className="inline-flex items-center gap-1 rounded-full border border-line bg-paper/[0.04] py-1 pl-3 pr-1 text-xs font-medium text-paper/75"
              >
                {it}
                <button
                  type="button"
                  onClick={() => remove(i)}
                  aria-label={`Remove ${it}`}
                  // 24px to tap (WCAG 2.5.8); the pill's padding absorbs it.
                  className="-my-1 grid h-6 w-6 place-items-center rounded-full text-paper/40 hover:bg-paper/10 hover:text-paper focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/45"
                >
                  <X className="h-3 w-3" aria-hidden />
                </button>
              </span>
            ))}
          </div>
        ) : (
          <ul className="space-y-1.5">
            {items.map((it, i) => (
              <li
                key={i}
                className="group flex items-start gap-2.5 rounded-xl bg-paper/[0.03] px-3.5 py-2.5 text-sm text-paper/80"
              >
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-accent/70" />
                <span className="min-w-0 flex-1">{it}</span>
                {/* Shown on hover where there is hover, and always on touch
                    screens and keyboard focus, where hover never happens. */}
                <button
                  type="button"
                  onClick={() => remove(i)}
                  aria-label={`Remove ${it}`}
                  className="-m-1.5 grid h-7 w-7 shrink-0 place-items-center rounded-full text-paper/30 transition-opacity hover:text-paper focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/45 group-hover:opacity-100 [@media(hover:hover)]:opacity-0"
                >
                  <X className="h-3.5 w-3.5" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        ))}
      {items.length === 0 && emptyHint && (
        <p className="text-[0.7rem] text-paper/30">{emptyHint}</p>
      )}
      <div className="flex gap-2">
        <Input
          value={val}
          onChange={(e) => setVal(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              add();
            }
          }}
          placeholder={placeholder}
        />
        <button
          type="button"
          onClick={add}
          aria-label={placeholder ? `Add “${placeholder.replace(/[…?.\s]+$/, "")}”` : "Add item"}
          className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-line bg-paper/[0.03] text-paper/55 transition-colors hover:border-paper/25 hover:text-paper"
        >
          <Plus className="h-4 w-4" aria-hidden />
        </button>
      </div>
    </div>
  );
}
