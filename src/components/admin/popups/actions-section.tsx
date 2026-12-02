"use client";

/* The campaign's buttons, the ways to close it, and what it links to. */

import { Field, Select } from "@/components/ui/form";
import { ACTION_KINDS, DISMISS_OPTIONS, type ActionKind, type DismissOption, type PopupDefinition } from "@/lib/popups/types";
import { DISMISS_LABEL, DISMISS_MEANING } from "@/lib/popups/content";
import { LIMITS } from "@/lib/popups/schema";
import type { Draft } from "./editor-state";
import { ActionEditor, Check, EditorSection, NumberField, type Linkable } from "./fields";

const AFTER_VIDEO_KINDS: readonly ActionKind[] = [
  "acknowledge",
  "close",
  "navigate",
  "open_appearance",
  "open_capture",
  "open_help",
  "open_announcement",
  "open_changelog",
  "external",
];

export function ActionsSection({
  draft,
  onDraft,
  linkable,
  disabled,
}: {
  draft: Draft;
  onDraft: (update: (d: Draft) => Draft) => void;
  linkable: Linkable | null;
  disabled: boolean;
}) {
  const def = draft.definition;
  const setDef = (update: (d: PopupDefinition) => PopupDefinition) => onDraft((x) => ({ ...x, definition: update(x.definition) }));
  const setAction = (slot: keyof PopupDefinition["actions"]) => (a: PopupDefinition["actions"]["primary"]) =>
    setDef((d) => ({ ...d, actions: { ...d.actions, [slot]: a } }));
  const video = def.content.media?.kind === "youtube" ? def.content.media : null;
  const options = def.dismissal.options;
  const toggle = (o: DismissOption, on: boolean) =>
    setDef((d) => {
      const rest = d.dismissal.options.filter((x) => x !== o);
      const media = d.content.media;
      return {
        ...d,
        dismissal: { ...d.dismissal, options: on ? DISMISS_OPTIONS.filter((x) => x === o || rest.includes(x)) : rest },
        // Watch later is a setting of the video too.
        content: o === "watch_later" && media?.kind === "youtube" ? { ...d.content, media: { ...media, watchLater: on } } : d.content,
      };
    });
  const snoozes = options.includes("remind_later") || [def.actions.primary, def.actions.secondary].some((a) => a?.kind === "remind_later");

  return (
    <div className="space-y-4">
      <EditorSection title="Buttons" description="At most two at the bottom. A button that can't work for a student (a page their account can't open) isn't shown to them.">
        <ActionEditor legend="Main button" value={def.actions.primary} onChange={setAction("primary")} kinds={ACTION_KINDS} definition={def} linkable={linkable} optional disabled={disabled} />
        <ActionEditor legend="Second button" value={def.actions.secondary} onChange={setAction("secondary")} kinds={ACTION_KINDS} definition={def} linkable={linkable} optional disabled={disabled} />
        {video && (
          <ActionEditor
            legend="After the video ends"
            value={def.actions.postVideo}
            onChange={setAction("postVideo")}
            kinds={AFTER_VIDEO_KINDS}
            definition={def}
            linkable={linkable}
            optional
            disabled={disabled}
          />
        )}
      </EditorSection>

      <EditorSection title="Ways to close it" description={DISMISS_MEANING.close}>
        <div className="space-y-3">
          {DISMISS_OPTIONS.filter((o) => o !== "watch_later" || video).map((o) => (
            <Check
              key={o}
              checked={options.includes(o) && (o !== "watch_later" || Boolean(video?.watchLater))}
              disabled={disabled}
              onChange={(on) => toggle(o, on)}
              label={DISMISS_LABEL[o]}
              description={DISMISS_MEANING[o].replace(/^[^:]+:\s*/, "")}
            />
          ))}
        </div>
        {snoozes && (
          <NumberField
            label="Remind me later waits"
            value={def.dismissal.snoozeHours}
            min={LIMITS.snoozeHours[0]}
            max={LIMITS.snoozeHours[1]}
            suffix="hours"
            disabled={disabled}
            onChange={(snoozeHours) => setDef((d) => ({ ...d, dismissal: { ...d.dismissal, snoozeHours } }))}
          />
        )}
      </EditorSection>

      <EditorSection title="Links under the text" description="An announcement or changelog entry with the full story, linked in the popup's footer.">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Announcement" optional hint={linkable && !linkable.announcements.length ? "No published announcements yet." : "Opens on the Announcements page."}>
            <Select
              value={draft.linkedAnnouncementId ?? ""}
              disabled={disabled}
              onChange={(e) => onDraft((x) => ({ ...x, linkedAnnouncementId: e.target.value || null }))}
            >
              <option value="">None</option>
              {linkable?.announcements.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.title}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Changelog entry" optional hint={linkable && !linkable.changelog.length ? "No published changelog entries yet." : "Opens the public changelog in a new tab."}>
            <Select value={draft.linkedChangelogId ?? ""} disabled={disabled} onChange={(e) => onDraft((x) => ({ ...x, linkedChangelogId: e.target.value || null }))}>
              <option value="">None</option>
              {linkable?.changelog.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title}
                </option>
              ))}
            </Select>
          </Field>
        </div>
      </EditorSection>
    </div>
  );
}
