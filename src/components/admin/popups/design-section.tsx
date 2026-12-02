"use client";

/* How the popup looks: one of the app's own layouts, in the theme's
   colours. Nothing here sets a colour of its own, so every theme, light or
   dark, with or without transparency, stays readable. */

import { Field, Input, Select } from "@/components/ui/form";
import { LAYOUT } from "@/lib/popups/content";
import { LIMITS } from "@/lib/popups/schema";
import { POPUP_LAYOUTS, type PopupDefinition, type PopupDesign, type PopupLayout } from "@/lib/popups/types";
import { cn } from "@/lib/utils";
import { Check, EditorSection, IconSelect, ToneSelect } from "./fields";

export function DesignSection({
  definition,
  onDefinition,
  disabled,
}: {
  definition: PopupDefinition;
  onDefinition: (update: (d: PopupDefinition) => PopupDefinition) => void;
  disabled: boolean;
}) {
  const g = definition.design;
  const set = (patch: Partial<PopupDesign>) => onDefinition((d) => ({ ...d, design: { ...d.design, ...patch } }));
  const media = definition.content.media;

  return (
    <div className="space-y-4">
      <EditorSection title="Layout" description="The preview shows each one at the size students get, on a phone, a tablet or a computer.">
        <div role="radiogroup" aria-label="Layout" className="grid gap-2 sm:grid-cols-2">
          {POPUP_LAYOUTS.map((l: PopupLayout) => {
            const on = g.layout === l;
            return (
              <button
                key={l}
                type="button"
                role="radio"
                aria-checked={on}
                disabled={disabled}
                onClick={() => set({ layout: l })}
                className={cn(
                  "rounded-xl border p-3 text-left transition-colors",
                  on ? "border-accent/50 bg-accent/10" : "border-line hover:border-paper/25 hover:bg-paper/[0.03]",
                  disabled && "opacity-60",
                )}
              >
                <span className={cn("block text-sm font-semibold", on ? "text-accent" : "text-paper")}>{LAYOUT[l].label}</span>
                <span className="mt-0.5 block text-xs leading-relaxed text-paper/60">{LAYOUT[l].description}</span>
              </button>
            );
          })}
        </div>
        {g.layout === "minimal" && media && <p className="text-xs text-warning">The minimal layout leaves out the main media. Choose another layout to show it.</p>}
      </EditorSection>

      <EditorSection title="Details">
        <div className="grid gap-3 sm:grid-cols-2">
          <ToneSelect label="Accent" value={g.accent} disabled={disabled} onChange={(accent) => set({ accent })} />
          <IconSelect label="Icon beside the headline" allowNone value={g.icon} disabled={disabled} onChange={(icon) => set({ icon })} />
          <Field label="Corners">
            <Select value={g.radius} disabled={disabled} onChange={(e) => set({ radius: e.target.value as PopupDesign["radius"] })}>
              <option value="md">Slightly rounded</option>
              <option value="lg">Rounded</option>
              <option value="xl">Very rounded</option>
            </Select>
          </Field>
          <Field label="Text alignment">
            <Select value={g.align} disabled={disabled} onChange={(e) => set({ align: e.target.value as PopupDesign["align"] })}>
              <option value="start">Left</option>
              <option value="center">Centred</option>
            </Select>
          </Field>
          <Field label="Entrance" hint="Students who ask for reduced motion see it appear without movement.">
            <Select value={g.animation} disabled={disabled} onChange={(e) => set({ animation: e.target.value as PopupDesign["animation"] })}>
              <option value="rise">Rises into place</option>
              <option value="fade">Fades in</option>
              <option value="scale">Grows into place</option>
              <option value="none">Appears</option>
            </Select>
          </Field>
          {(g.layout === "large" || g.layout === "media") && media && (
            <Field label="Media" hint="Beside the text needs a wide screen; on a phone it's always above.">
              <Select value={g.mediaPlacement} disabled={disabled} onChange={(e) => set({ mediaPlacement: e.target.value as PopupDesign["mediaPlacement"] })}>
                <option value="top">Above the text</option>
                <option value="side">Beside the text</option>
              </Select>
            </Field>
          )}
        </div>
      </EditorSection>

      <EditorSection title="Banner" description="A small coloured label above the headline, for a word like “Maintenance” or “Today only”.">
        <Check
          checked={Boolean(g.banner)}
          disabled={disabled}
          onChange={(on) => set({ banner: on ? { text: "Today only", tone: "accent" } : null })}
          label="Show a banner"
        />
        {g.banner && (
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Banner text" hint={`Up to ${LIMITS.banner} characters.`}>
              <Input value={g.banner.text} maxLength={LIMITS.banner} disabled={disabled} onChange={(e) => set({ banner: { ...g.banner!, text: e.target.value } })} />
            </Field>
            <ToneSelect label="Banner colour" value={g.banner.tone} disabled={disabled} onChange={(tone) => set({ banner: { ...g.banner!, tone } })} />
          </div>
        )}
      </EditorSection>
    </div>
  );
}
