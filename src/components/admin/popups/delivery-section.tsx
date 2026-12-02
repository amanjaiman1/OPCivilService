"use client";

/* When the campaign appears: its priority against other campaigns, its
   delivery mode, and its dates. Every student gets at most one popup per
   opening of the app, and the daily limits in the emergency controls. */

import { Field, Input, Select } from "@/components/ui/form";
import { Chip } from "@/components/ui/misc";
import { When, fromLocalInput, toLocalInput } from "@/components/admin/ui";
import { NAV_TARGETS } from "@/lib/popups/actions";
import { MODE, PRIORITY } from "@/lib/popups/content";
import { DELIVERY_MODES, PRIORITIES, type CampaignStatus, type DeliveryMode, type PopupDelivery, type PopupPriority } from "@/lib/popups/types";
import { cn } from "@/lib/utils";
import type { Draft } from "./editor-state";
import { EditorSection, NumberField } from "./fields";

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** The settings a mode starts with. */
function deliveryFor(mode: DeliveryMode, prev: PopupDelivery): PopupDelivery {
  const keep: PopupDelivery = prev.interrupt ? { interrupt: prev.interrupt } : {};
  switch (mode) {
    case "until_ack":
      return { ...keep, reofferHours: prev.reofferHours ?? 20, maxShows: prev.maxShows ?? 5 };
    case "welcome":
      return { ...keep, minAccountAgeDays: prev.minAccountAgeDays ?? 0, maxAccountAgeDays: prev.maxAccountAgeDays ?? 7 };
    case "window":
      return { ...keep, window: prev.window ?? { from: "18:00", to: "21:00", days: [] } };
    case "contextual":
      return { ...keep, sections: prev.sections ?? [], repeat: prev.repeat ?? "once" };
    default:
      return keep;
  }
}

export function DeliverySection({
  draft,
  onDraft,
  status,
  canCritical,
  disabled,
}: {
  draft: Draft;
  onDraft: (update: (d: Draft) => Draft) => void;
  status: CampaignStatus;
  canCritical: boolean;
  disabled: boolean;
}) {
  const d = draft.delivery;
  const setDelivery = (patch: Partial<PopupDelivery>) => onDraft((x) => ({ ...x, delivery: { ...x.delivery, ...patch } }));
  const started = Boolean(draft.startsAt && status !== "draft" && Date.parse(draft.startsAt) <= Date.now());
  const interruptDefault = draft.priority === "critical" ? "safe_moment" : "next_opening";

  return (
    <div className="space-y-4">
      <EditorSection title="Priority" description="When several campaigns could appear, the higher priority goes first; between equals, the one that started first.">
        <div role="radiogroup" aria-label="Priority" className="grid gap-2 sm:grid-cols-2">
          {PRIORITIES.map((p: PopupPriority) => {
            const on = draft.priority === p;
            return (
              <button
                key={p}
                type="button"
                role="radio"
                aria-checked={on}
                disabled={disabled}
                onClick={() => onDraft((x) => ({ ...x, priority: p }))}
                className={cn("rounded-xl border p-3 text-left transition-colors", on ? "border-accent/50 bg-accent/10" : "border-line hover:border-paper/25", disabled && "opacity-60")}
              >
                <span className={cn("block text-sm font-semibold", on ? "text-accent" : "text-paper")}>{PRIORITY[p].label}</span>
                <span className="mt-0.5 block text-xs leading-relaxed text-paper/60">{PRIORITY[p].description}</span>
              </button>
            );
          })}
        </div>
        {draft.priority === "critical" && !canCritical && (
          <p className="text-xs font-medium text-warning">Only a Super Admin can publish a critical campaign. You can prepare it and send yourself a test.</p>
        )}
      </EditorSection>

      <EditorSection title="Delivery mode" description="How often each student may see it. Nothing appears during sign-in, the walkthrough, Daily Capture, or while a student is typing.">
        <div role="radiogroup" aria-label="Delivery mode" className="grid gap-2 sm:grid-cols-2">
          {DELIVERY_MODES.map((m) => {
            const on = draft.mode === m;
            return (
              <button
                key={m}
                type="button"
                role="radio"
                aria-checked={on}
                disabled={disabled}
                onClick={() =>
                  onDraft((x) => ({
                    ...x,
                    mode: m,
                    delivery: deliveryFor(m, x.delivery),
                    audience: m === "test" ? { type: "test_accounts" } : x.audience.type === "test_accounts" ? { type: "all" } : x.audience,
                  }))
                }
                className={cn("rounded-xl border p-3 text-left transition-colors", on ? "border-accent/50 bg-accent/10" : "border-line hover:border-paper/25", disabled && "opacity-60")}
              >
                <span className={cn("block text-sm font-semibold", on ? "text-accent" : "text-paper")}>{MODE[m].label}</span>
                <span className="mt-0.5 block text-xs leading-relaxed text-paper/60">{MODE[m].description}</span>
              </button>
            );
          })}
        </div>

        {draft.mode === "until_ack" && (
          <div className="grid gap-3 sm:grid-cols-2">
            <NumberField label="Waits between showings" value={d.reofferHours ?? 20} min={4} max={168} suffix="hours" disabled={disabled} onChange={(reofferHours) => setDelivery({ reofferHours })} />
            <NumberField label="Shown at most" value={d.maxShows ?? 5} min={2} max={10} suffix="times per student" disabled={disabled} onChange={(maxShows) => setDelivery({ maxShows })} />
          </div>
        )}
        {draft.mode === "welcome" && (
          <div className="grid gap-3 sm:grid-cols-2">
            <NumberField label="Accounts at least" value={d.minAccountAgeDays ?? 0} min={0} max={59} suffix="days old" disabled={disabled} onChange={(minAccountAgeDays) => setDelivery({ minAccountAgeDays })} />
            <NumberField label="And at most" value={d.maxAccountAgeDays ?? 7} min={1} max={60} suffix="days old" disabled={disabled} onChange={(maxAccountAgeDays) => setDelivery({ maxAccountAgeDays })} />
          </div>
        )}
        {draft.mode === "window" && (
          <div className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="From" hint="In each student's own time zone.">
                <Input type="time" value={d.window?.from ?? ""} disabled={disabled} onChange={(e) => setDelivery({ window: { from: e.target.value, to: d.window?.to ?? "", days: d.window?.days ?? [] } })} />
              </Field>
              <Field label="Until" hint="A window past midnight, like 22:00 to 01:00, works too.">
                <Input type="time" value={d.window?.to ?? ""} disabled={disabled} onChange={(e) => setDelivery({ window: { from: d.window?.from ?? "", to: e.target.value, days: d.window?.days ?? [] } })} />
              </Field>
            </div>
            <fieldset disabled={disabled}>
              <legend className="mb-2 text-[0.78rem] font-semibold text-paper/60">On</legend>
              <div className="flex flex-wrap gap-1.5">
                {DAYS.map((label, i) => {
                  const days = d.window?.days ?? [];
                  const on = days.includes(i);
                  return (
                    <Chip
                      key={label}
                      type="button"
                      active={on}
                      aria-pressed={on}
                      onClick={() =>
                        setDelivery({ window: { from: d.window?.from ?? "", to: d.window?.to ?? "", days: on ? days.filter((x) => x !== i) : [...days, i].sort() } })
                      }
                    >
                      {label}
                    </Chip>
                  );
                })}
              </div>
              <p className="mt-1.5 text-[0.72rem] text-paper/55">None chosen means every day.</p>
            </fieldset>
          </div>
        )}
        {draft.mode === "contextual" && (
          <div className="space-y-3">
            <fieldset disabled={disabled}>
              <legend className="mb-2 text-[0.78rem] font-semibold text-paper/60">When the student opens</legend>
              <div className="flex flex-wrap gap-1.5">
                {Object.entries(NAV_TARGETS).map(([key, t]) => {
                  const sections = d.sections ?? [];
                  const on = sections.includes(key);
                  return (
                    <Chip
                      key={key}
                      type="button"
                      active={on}
                      aria-pressed={on}
                      disabled={!on && sections.length >= 5}
                      onClick={() => setDelivery({ sections: on ? sections.filter((x) => x !== key) : [...sections, key] })}
                    >
                      {t?.label}
                    </Chip>
                  );
                })}
              </div>
              <p className="mt-1.5 text-[0.72rem] text-paper/55">Up to 5. It waits until the page has settled, and never covers a form being filled in.</p>
            </fieldset>
            <Field label="Repeat">
              <Select value={d.repeat ?? "once"} disabled={disabled} onChange={(e) => setDelivery({ repeat: e.target.value === "daily" ? "daily" : "once" })}>
                <option value="once">Once per student</option>
                <option value="daily">At most once a day per student</option>
              </Select>
            </Field>
          </div>
        )}

        {draft.mode !== "test" && (
          <Field
            label="If the app is already open"
            hint={
              (d.interrupt ?? interruptDefault) === "safe_moment"
                ? "It appears at the next calm moment: no dialog open, nothing being typed, and no other popup or invitation in the last 10 minutes."
                : "It waits until the student next opens the app (or comes back after 15 minutes away)."
            }
          >
            <Select
              value={d.interrupt ?? ""}
              disabled={disabled}
              onChange={(e) => setDelivery({ interrupt: (e.target.value || undefined) as PopupDelivery["interrupt"] })}
            >
              <option value="">{interruptDefault === "safe_moment" ? "Default for critical: at a safe moment" : "Default: at the next opening"}</option>
              <option value="next_opening">Wait for the next opening</option>
              <option value="safe_moment">At a safe moment while it&apos;s open</option>
            </Select>
          </Field>
        )}
      </EditorSection>

      <EditorSection title="Dates" description="In your time zone. Students' apps use the server's clock, so a wrong clock on a phone doesn't move them.">
        <div className="grid gap-3 sm:grid-cols-2">
          {started ? (
            <div>
              <p className="mb-2 text-[0.78rem] font-semibold text-paper/60">Started</p>
              <p className="text-sm text-paper">
                <When at={draft.startsAt} />
              </p>
              <p className="mt-1 text-[0.72rem] text-paper/55">A start that has passed can&apos;t move.</p>
            </div>
          ) : (
            <Field label="Starts" optional hint={status === "draft" ? "Offered when you publish. Empty means as soon as it's published." : "It can move, but not into the past."}>
              <Input type="datetime-local" value={toLocalInput(draft.startsAt)} disabled={disabled} onChange={(e) => onDraft((x) => ({ ...x, startsAt: fromLocalInput(e.target.value) }))} />
            </Field>
          )}
          <Field label="Ends" optional hint="After this it stops appearing. Its figures stay.">
            <Input type="datetime-local" value={toLocalInput(draft.endsAt)} disabled={disabled} onChange={(e) => onDraft((x) => ({ ...x, endsAt: fromLocalInput(e.target.value) }))} />
          </Field>
        </div>
      </EditorSection>
    </div>
  );
}
