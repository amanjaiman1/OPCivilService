"use client";

import { useMemo, useState } from "react";
import { DEFAULT_PREVIEW, PopupPreview, type PreviewOptions } from "@/components/admin/popups/preview";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { Segmented } from "@/components/ui/misc";
import { DEFAULT_INVITATION, INVITATION_LIMITS, type AnnouncementInvitation } from "@/lib/discover/schema";
import { RELEASE_APPEARANCES, releaseAnnouncement } from "@/lib/popups/templates";
import { Count } from "./common";

/* The announcement's words and look, as Release Studio lets the owner set
   them: a headline, one sentence, the button's words, one of three
   approved looks, who it's offered to and when in a visit it may appear.
   Everything else is Popup Studio's What's new template, unchanged, and
   the preview is Popup Studio's own popup, drawn with these words. */

/** The words a release proposes, or the template's, with the release's title above. */
export function invitationFor(title: string, own: AnnouncementInvitation | undefined): Required<AnnouncementInvitation> {
  return {
    eyebrow: own?.eyebrow ?? title.toUpperCase().slice(0, INVITATION_LIMITS.eyebrow),
    headline: own?.headline ?? DEFAULT_INVITATION.headline,
    message: own?.message ?? DEFAULT_INVITATION.message,
    action: own?.action ?? DEFAULT_INVITATION.action,
    appearance: own?.appearance ?? DEFAULT_INVITATION.appearance ?? "spotlight",
    audience: own?.audience ?? DEFAULT_INVITATION.audience ?? "everyone",
    timing: own?.timing ?? DEFAULT_INVITATION.timing ?? "next_opening",
  };
}

/** Whether the words are within Popup Studio's limits (the server checks again). */
export function invitationProblem(w: AnnouncementInvitation): string | null {
  if (w.headline.trim().length < 3) return "Give the announcement a headline of at least 3 characters.";
  if (w.headline.length > INVITATION_LIMITS.headline) return `Keep the headline to ${INVITATION_LIMITS.headline} characters.`;
  if (!w.message.trim()) return "Give the announcement a sentence under its headline.";
  if (w.message.length > INVITATION_LIMITS.message) return `Keep the message to ${INVITATION_LIMITS.message} characters.`;
  if (!w.action.trim() || w.action.length > INVITATION_LIMITS.action) return `Give the button words of up to ${INVITATION_LIMITS.action} characters.`;
  if ((w.eyebrow ?? "").length > INVITATION_LIMITS.eyebrow) return `Keep the small line to ${INVITATION_LIMITS.eyebrow} characters.`;
  if (/[<>`]|https?:\/\//i.test([w.eyebrow, w.headline, w.message, w.action].join(" "))) return "Use plain words: no markup or links.";
  return null;
}

export function InvitationPreview({ title, words, device = "phone" }: { title: string; words: AnnouncementInvitation; device?: PreviewOptions["device"] }) {
  const definition = useMemo(() => releaseAnnouncement(title, words), [title, words]);
  const [options, setOptions] = useState<PreviewOptions>({ ...DEFAULT_PREVIEW, device });
  return (
    <div className="space-y-2" data-testid="invitation-preview">
      <Segmented
        label="Preview on"
        compact
        options={[
          { value: "phone", label: "Phone" },
          { value: "desktop", label: "Desktop" },
        ]}
        value={options.device === "desktop" ? "desktop" : "phone"}
        onChange={(d) => setOptions({ ...options, device: d })}
      />
      <PopupPreview definition={definition} priority="normal" linkedAnnouncementId={null} linkedChangelogSlug={null} options={options} maxHeight={520} title="The announcement, as students see it" />
    </div>
  );
}

export function InvitationEditor({
  title,
  value,
  onChange,
  disabled,
  idPrefix = "invitation",
}: {
  title: string;
  value: Required<AnnouncementInvitation>;
  onChange: (next: Required<AnnouncementInvitation>) => void;
  disabled?: boolean;
  idPrefix?: string;
}) {
  const set = <K extends keyof AnnouncementInvitation>(k: K, v: Required<AnnouncementInvitation>[K]) => onChange({ ...value, [k]: v });
  return (
    <div className="space-y-3" data-testid={`${idPrefix}-editor`}>
      <Field label="Headline" hint={<Count value={value.headline} max={INVITATION_LIMITS.headline} />}>
        <Input value={value.headline} onChange={(e) => set("headline", e.target.value.slice(0, INVITATION_LIMITS.headline + 20))} disabled={disabled} data-testid={`${idPrefix}-headline`} />
      </Field>
      <Field label="Message" hint={<Count value={value.message} max={INVITATION_LIMITS.message} />}>
        <Textarea value={value.message} onChange={(e) => set("message", e.target.value.slice(0, INVITATION_LIMITS.message + 40))} rows={2} disabled={disabled} data-testid={`${idPrefix}-message`} />
      </Field>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Button" hint={<Count value={value.action} max={INVITATION_LIMITS.action} />}>
          <Input value={value.action} onChange={(e) => set("action", e.target.value.slice(0, INVITATION_LIMITS.action + 10))} disabled={disabled} data-testid={`${idPrefix}-action`} />
        </Field>
        <Field label="Small line above" hint={<Count value={value.eyebrow} max={INVITATION_LIMITS.eyebrow} />}>
          <Input value={value.eyebrow} placeholder={title.toUpperCase()} onChange={(e) => set("eyebrow", e.target.value.slice(0, INVITATION_LIMITS.eyebrow + 10))} disabled={disabled} />
        </Field>
      </div>
      <div className="space-y-1.5">
        <p className="text-xs font-semibold text-paper/80" aria-hidden>
          Look
        </p>
        <Segmented
          label="The announcement's look"
          compact
          options={(Object.keys(RELEASE_APPEARANCES) as (keyof typeof RELEASE_APPEARANCES)[]).map((k) => ({ value: k, label: RELEASE_APPEARANCES[k].label }))}
          value={value.appearance}
          onChange={(v) => !disabled && set("appearance", v)}
        />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Who it's offered to" hint="Students who have explored the release never see it.">
          <Select value={value.audience} onChange={(e) => set("audience", e.target.value as "everyone" | "active")} disabled={disabled} data-testid={`${idPrefix}-audience`}>
            <option value="everyone">Every student</option>
            <option value="active">Students active in the last 30 days</option>
          </Select>
        </Field>
        <Field label="When it may appear" hint="Never during Focus, Echo, writing, unsaved work or another dialog.">
          <Select value={value.timing} onChange={(e) => set("timing", e.target.value as "next_opening" | "safe_moment")} disabled={disabled} data-testid={`${idPrefix}-timing`}>
            <option value="next_opening">At the start of their next visit</option>
            <option value="safe_moment">At a quiet moment during a visit</option>
          </Select>
        </Field>
      </div>
    </div>
  );
}
