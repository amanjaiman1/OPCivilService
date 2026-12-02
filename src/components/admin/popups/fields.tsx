"use client";

/* The editor's own controls: a button's action, an uploaded image, a tick
   box with its meaning, and a titled part of the form. */

import { useId, useRef, useState } from "react";
import { ImagePlus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/form";
import { popupMediaUrl } from "@/components/popups/media";
import { ACTIONS, NAV_TARGETS, actionFitProblem, parseAction } from "@/lib/popups/actions";
import { POPUP_ICONS, POPUP_TONES, type ActionKind, type AdminCampaignDetail, type PopupAction, type PopupDefinition, type PopupIcon, type PopupMediaRef, type PopupTone } from "@/lib/popups/types";
import { TONE_LABEL } from "@/lib/popups/content";
import { cn } from "@/lib/utils";
import { IMAGE_ACCEPT, UploadProblem, uploadPopupImage } from "./media-upload";
import { ThreeBody } from "@/components/ui/loaders";

export type Linkable = AdminCampaignDetail["linkable"];

/** A part of the editor, with what it's for. */
export function EditorSection({ title, description, children, className }: { title: string; description?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section className={cn("space-y-4 rounded-2xl border border-line bg-paper/[0.02] p-4 sm:p-5", className)}>
      <header>
        <h3 className="text-sm font-semibold text-paper">{title}</h3>
        {description && <p className="mt-0.5 text-xs leading-relaxed text-paper/60">{description}</p>}
      </header>
      {children}
    </section>
  );
}

/** A tick box and what ticking it means. */
export function Check({
  checked,
  onChange,
  label,
  description,
  disabled,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  description?: string;
  disabled?: boolean;
}) {
  const id = useId();
  return (
    <div className="flex items-start gap-2.5">
      <input
        id={id}
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
        aria-describedby={description ? `${id}-d` : undefined}
        className="mt-1 h-4 w-4 shrink-0 accent-[rgb(var(--accent))]"
      />
      <div className="min-w-0">
        <label htmlFor={id} className={cn("text-sm font-medium text-paper", disabled && "text-paper/50")}>
          {label}
        </label>
        {description && (
          <p id={`${id}-d`} className="text-xs leading-relaxed text-paper/55">
            {description}
          </p>
        )}
      </div>
    </div>
  );
}

export function ToneSelect({ value, onChange, label = "Colour", disabled }: { value: PopupTone; onChange: (v: PopupTone) => void; label?: string; disabled?: boolean }) {
  return (
    <Field label={label}>
      <Select value={value} disabled={disabled} onChange={(e) => onChange(e.target.value as PopupTone)}>
        {POPUP_TONES.map((t) => (
          <option key={t} value={t}>
            {TONE_LABEL[t]}
          </option>
        ))}
      </Select>
    </Field>
  );
}

const ICON_LABEL: Record<PopupIcon, string> = {
  sparkles: "Sparkles",
  megaphone: "Megaphone",
  wrench: "Wrench",
  party: "Party popper",
  calendar: "Calendar",
  video: "Video",
  vote: "Ballot box",
  star: "Star",
  rocket: "Rocket",
  info: "Information",
  alert: "Warning sign",
  graduation: "Graduation cap",
  compass: "Compass",
  trophy: "Trophy",
  clock: "Alarm clock",
};

export function IconSelect({
  value,
  onChange,
  label = "Icon",
  allowNone = false,
  disabled,
}: {
  value: PopupIcon | null;
  onChange: (v: PopupIcon | null) => void;
  label?: string;
  allowNone?: boolean;
  disabled?: boolean;
}) {
  return (
    <Field label={label}>
      <Select value={value ?? ""} disabled={disabled} onChange={(e) => onChange((e.target.value || null) as PopupIcon | null)}>
        {allowNone && <option value="">No icon</option>}
        {POPUP_ICONS.map((i) => (
          <option key={i} value={i}>
            {ICON_LABEL[i]}
          </option>
        ))}
      </Select>
    </Field>
  );
}

/** What a button does, its label, and where it goes. */
export function ActionEditor({
  value,
  onChange,
  kinds,
  definition,
  linkable,
  optional = false,
  legend,
  disabled,
}: {
  value: PopupAction | null;
  onChange: (a: PopupAction | null) => void;
  kinds: readonly ActionKind[];
  definition: PopupDefinition;
  linkable: Linkable | null;
  optional?: boolean;
  legend: string;
  disabled?: boolean;
}) {
  const choose = (kind: string) => {
    if (!kind) return onChange(null);
    const k = kind as ActionKind;
    const keepLabel = value && value.label && value.label !== ACTIONS[value.kind].defaultLabel;
    onChange({ kind: k, label: keepLabel ? value.label : ACTIONS[k].defaultLabel, target: null });
  };
  const meta = value ? ACTIONS[value.kind] : null;
  const checked = value ? parseAction(value, { draft: false }) : null;
  const problem = value ? (checked && !checked.ok ? checked.error : actionFitProblem(value, definition)) : null;

  return (
    <fieldset className="space-y-3 rounded-xl border border-line p-3.5" disabled={disabled}>
      <legend className="px-1 text-xs font-semibold text-paper/70">{legend}</legend>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="What it does">
          <Select value={value?.kind ?? ""} onChange={(e) => choose(e.target.value)}>
            {optional && <option value="">No button</option>}
            {kinds.map((k) => (
              <option key={k} value={k}>
                {ACTIONS[k].label}
              </option>
            ))}
          </Select>
        </Field>
        {value && (
          <Field label="Label" hint="Up to 32 characters.">
            <Input value={value.label} maxLength={32} onChange={(e) => onChange({ ...value, label: e.target.value })} />
          </Field>
        )}
      </div>
      {value && meta?.target === "feature" && (
        <Field label="Page it opens">
          <Select value={value.target ?? ""} onChange={(e) => onChange({ ...value, target: e.target.value || null })}>
            <option value="">Choose a page…</option>
            {Object.entries(NAV_TARGETS).map(([k, t]) => (
              <option key={k} value={k}>
                {t?.label}
              </option>
            ))}
          </Select>
        </Field>
      )}
      {value && meta?.target === "announcement" && (
        <Field label="Announcement" hint={linkable && !linkable.announcements.length ? "No published announcements to open yet." : undefined}>
          <Select value={value.target ?? ""} onChange={(e) => onChange({ ...value, target: e.target.value || null })}>
            <option value="">Choose an announcement…</option>
            {linkable?.announcements.map((a) => (
              <option key={a.id} value={a.id}>
                {a.title}
              </option>
            ))}
          </Select>
        </Field>
      )}
      {value && meta?.target === "changelog" && (
        <Field label="Changelog entry" hint={linkable && !linkable.changelog.length ? "No published changelog entries yet." : undefined}>
          <Select value={value.target ?? ""} onChange={(e) => onChange({ ...value, target: e.target.value || null })}>
            <option value="">Choose an entry…</option>
            {linkable?.changelog.map((c) => (
              <option key={c.id} value={c.slug}>
                {c.title}
              </option>
            ))}
          </Select>
        </Field>
      )}
      {value && meta?.target === "url" && (
        <Field label="Address" hint="https:// only. It opens in a new tab.">
          <Input
            value={value.target ?? ""}
            inputMode="url"
            placeholder="https://example.com/page"
            maxLength={500}
            onChange={(e) => onChange({ ...value, target: e.target.value || null })}
          />
        </Field>
      )}
      {meta && <p className="text-xs leading-relaxed text-paper/55">{meta.description}</p>}
      {problem && <p className="text-xs font-medium text-warning">{problem}</p>}
    </fieldset>
  );
}

/** An uploaded image, with the upload and removal. */
export function ImageField({
  value,
  onChange,
  label,
  hint,
  disabled,
}: {
  value: PopupMediaRef | null;
  onChange: (m: PopupMediaRef | null) => void;
  label: string;
  hint?: string;
  disabled?: boolean;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const url = popupMediaUrl(value?.path);

  async function pick(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      onChange(await uploadPopupImage(file));
    } catch (e) {
      setError(e instanceof UploadProblem || e instanceof Error ? e.message : "The image wasn't uploaded.");
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }

  return (
    <div className="space-y-2">
      <p className="text-[0.78rem] font-semibold text-paper/60">{label}</p>
      <div className="flex flex-wrap items-center gap-3">
        <div className="grid h-20 w-32 shrink-0 place-items-center overflow-hidden rounded-xl border border-line bg-paper/[0.03]">
          {url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={url} alt="" className="h-full w-full object-cover" />
          ) : (
            <ImagePlus className="h-5 w-5 text-paper/35" aria-hidden />
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="ghost" disabled={disabled || busy} aria-busy={busy || undefined} onClick={() => input.current?.click()}>
            {busy ? <ThreeBody size="inline" /> : <ImagePlus className="h-3.5 w-3.5" aria-hidden />}
            {busy ? "Uploading…" : value ? "Replace" : "Upload an image"}
          </Button>
          {value && (
            <Button size="sm" variant="subtle" disabled={disabled || busy} onClick={() => onChange(null)}>
              <Trash2 className="h-3.5 w-3.5" aria-hidden /> Remove
            </Button>
          )}
        </div>
        <input
          ref={input}
          type="file"
          accept={IMAGE_ACCEPT}
          className="sr-only"
          tabIndex={-1}
          aria-label={label}
          onChange={(e) => void pick(e.target.files?.[0])}
        />
      </div>
      <p className="text-[0.72rem] leading-relaxed text-paper/55">
        {value
          ? `${value.mime.replace("image/", "").toUpperCase()}${value.width && value.height ? `, ${value.width} × ${value.height} px` : ""}. `
          : ""}
        {hint ?? "PNG, JPEG, WebP or GIF. Photos are resized to 1600 px and saved as WebP, without camera or location details. GIFs up to 2 MB."}
      </p>
      {error && (
        <p role="alert" className="text-xs font-medium text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

/** A whole number within limits, kept as typed until it reads. */
export function NumberField({
  label,
  value,
  onChange,
  min,
  max,
  hint,
  disabled,
  suffix,
}: {
  label: string;
  value: number;
  onChange: (n: number) => void;
  min: number;
  max: number;
  hint?: string;
  disabled?: boolean;
  suffix?: string;
}) {
  const [text, setText] = useState(String(value));
  const [focused, setFocused] = useState(false);
  const shown = focused ? text : String(value);
  return (
    <Field label={label} hint={hint ?? `${min} to ${max}${suffix ? ` ${suffix}` : ""}.`}>
      <Input
        type="number"
        inputMode="numeric"
        min={min}
        max={max}
        step={1}
        value={shown}
        disabled={disabled}
        onFocus={() => {
          setText(String(value));
          setFocused(true);
        }}
        onBlur={() => setFocused(false)}
        onChange={(e) => {
          setText(e.target.value);
          const n = Number(e.target.value);
          if (Number.isInteger(n) && n >= min && n <= max) onChange(n);
        }}
      />
    </Field>
  );
}
