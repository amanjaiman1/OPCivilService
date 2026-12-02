"use client";

import { useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { Archive, ArrowLeft, ArrowRight, BarChart3, CircleStop, Copy, FlaskConical, LayoutTemplate, Pause, Play, RefreshCw, RotateCcw, Save, Send, Trash2, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Segmented } from "@/components/ui/misc";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { useToast } from "@/components/ui/toast";
import { useAdminActor } from "@/components/admin/admin-context";
import { ErrorPanel, LoadingRows, When } from "@/components/admin/ui";
import { DEFAULT_PREVIEW, PopupPreview, PreviewControls, type PreviewOptions } from "@/components/admin/popups/preview";
import { useCampaignEditor, type CampaignEditor } from "@/components/admin/popups/use-editor";
import { previewProps } from "@/components/admin/popups/editor-state";
import { ContentSection } from "@/components/admin/popups/content-section";
import { MediaSection } from "@/components/admin/popups/media-section";
import { DesignSection } from "@/components/admin/popups/design-section";
import { ActionsSection } from "@/components/admin/popups/actions-section";
import { AudienceSection } from "@/components/admin/popups/audience-section";
import { DeliverySection } from "@/components/admin/popups/delivery-section";
import { ReviewSection, checklist } from "@/components/admin/popups/review-section";
import { LiveSaveDialog, PublishDialog, SaveTemplateDialog, TestSendDialog, requestKey } from "@/components/admin/popups/dialogs";
import { LinkButton, ModeBadge, PriorityBadge, StateBadge } from "@/components/admin/popups/common";
import { adminApi, useRefreshAt } from "@/lib/platform/client";
import { stableJson } from "@/components/admin/popups/editor-state";
import type { AdminCampaign, PopupDefinition } from "@/lib/popups/types";
import { cn } from "@/lib/utils";
import { ThreeBody } from "@/components/ui/loaders";

type Section = "content" | "media" | "design" | "buttons" | "audience" | "delivery" | "review";
const SECTIONS: { value: Section; label: string }[] = [
  { value: "content", label: "Content" },
  { value: "media", label: "Media" },
  { value: "design", label: "Design" },
  { value: "buttons", label: "Buttons" },
  { value: "audience", label: "Audience" },
  { value: "delivery", label: "Delivery" },
  { value: "review", label: "Review" },
];

const time = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit" });

export default function PopupEditorPage() {
  const { id } = useParams<{ id: string }>();
  const { can } = useAdminActor();
  const editor = useCampaignEditor(id, { canEdit: can("popups.manage"), canEditLive: can("popups.publish") });
  const data = editor.detail.data;
  useRefreshAt(data ? [data.startsAt, data.endsAt] : [], editor.detail.refresh);

  if (editor.detail.error && !data) {
    return (
      <div className="space-y-4">
        <BackLink />
        <ErrorPanel error={editor.detail.error} onRetry={editor.detail.reload} />
      </div>
    );
  }
  if (!data || !editor.draft) {
    return (
      <div className="space-y-4">
        <BackLink />
        <LoadingRows rows={3} />
      </div>
    );
  }
  return <Editor editor={editor} />;
}

function BackLink() {
  return (
    <Link href="/admin/popups" className="inline-flex items-center gap-1.5 text-xs font-semibold text-paper/65 hover:text-paper">
      <ArrowLeft className="h-3.5 w-3.5" aria-hidden /> Popup Studio
    </Link>
  );
}

function SaveStatus({ editor }: { editor: CampaignEditor }) {
  const { save, dirty, autosaves } = editor;
  let text: React.ReactNode = null;
  let tone = "text-paper/55";
  if (save.kind === "saving")
    text = (
      <>
        <ThreeBody size="inline" /> Saving…
      </>
    );
  else if (save.kind === "conflict") {
    text = "Not saved: someone else saved it first";
    tone = "text-danger";
  } else if (save.kind === "error" && dirty) {
    text = `Not saved: ${save.message}`;
    tone = "text-danger";
  } else if (save.kind === "limited" && dirty) {
    text = "Saving waits a minute: too many changes in a short time";
    tone = "text-warning";
  } else if (dirty) text = autosaves ? "Unsaved changes" : "Changes not saved yet";
  else if (save.kind === "saved") text = `Saved at ${time.format(new Date(save.at))}`;
  else if (autosaves) text = "Saves as you type";
  return (
    <p className={cn("flex min-h-[1.25rem] items-center gap-2 text-xs", tone)} aria-live="polite">
      {text}
      {save.kind === "error" && dirty && (
        <button type="button" className="font-semibold text-accent hover:underline" onClick={() => void editor.saveNow()}>
          Try again
        </button>
      )}
    </p>
  );
}

function Editor({ editor }: { editor: CampaignEditor }) {
  const router = useRouter();
  const toast = useToast();
  const confirm = useConfirm();
  const { actor, can } = useAdminActor();
  const data = editor.detail.data!;
  const draft = editor.draft!;
  const [section, setSection] = useState<Section>("content");
  const [pane, setPane] = useState<"edit" | "preview">("edit");
  const [options, setOptions] = useState<PreviewOptions>(DEFAULT_PREVIEW);
  const [publishing, setPublishing] = useState<"publish" | "redistribute" | null>(null);
  const [liveSave, setLiveSave] = useState(false);
  const [testing, setTesting] = useState(false);
  const [templating, setTemplating] = useState(false);
  const [busy, setBusy] = useState(false);

  const disabled = !editor.editable;
  const status = data.status;
  const canPublish = can("popups.publish");
  const canCritical = can("popups.critical.publish");
  const neverPublished = status === "draft" && !data.publishedAt;
  const { errors } = checklist(draft);
  const preview = previewProps(draft, data);
  const setDef = (update: (d: PopupDefinition) => PopupDefinition) => editor.setDraft((x) => ({ ...x, definition: update(x.definition) }));
  const knownEmails = Object.fromEntries(data.accounts.map((a) => [a.userId, a.email]));
  const savedAudience = stableJson(data.audience) === stableJson(draft.audience) && data.mode === draft.mode && stableJson(data.delivery) === stableJson(draft.delivery);
  const at = SECTIONS.findIndex((s) => s.value === section);

  async function act(action: "pause" | "resume" | "end" | "archive" | "restore") {
    if (action === "end") {
      const ok = await confirm({
        title: "End this campaign?",
        description: "It stops appearing straight away and keeps its figures. You can show it again later as a new version.",
        confirmLabel: "End campaign",
      });
      if (!ok) return;
    }
    if (action === "archive") {
      const ok = await confirm({
        title: "Archive this campaign?",
        description: "It stops appearing and leaves the list. Its figures and history stay, and you can restore it as a draft.",
        confirmLabel: "Archive",
      });
      if (!ok) return;
    }
    setBusy(true);
    try {
      const out = await adminApi.post<AdminCampaign>(`popups/${data.id}/action`, { action, key: requestKey() });
      editor.applyServer(out);
      toast({ title: { pause: "Paused", resume: "Resumed", end: "Ended", archive: "Archived", restore: "Restored as a draft" }[action], description: out.name });
    } catch (e) {
      toast({ title: "Not changed", description: e instanceof Error ? e.message : undefined, tone: "error" });
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    const ok = await confirm({ title: "Delete this draft?", description: `“${data.name}” was never published, so no student has seen it.`, confirmLabel: "Delete draft" });
    if (!ok) return;
    setBusy(true);
    try {
      await adminApi.del(`popups/${data.id}`);
      editor.revert();
      toast({ title: "Draft deleted" });
      router.push("/admin/popups");
    } catch (e) {
      toast({ title: "Not deleted", description: e instanceof Error ? e.message : undefined, tone: "error" });
      setBusy(false);
    }
  }

  async function duplicate() {
    setBusy(true);
    try {
      await editor.flush();
      const out = await adminApi.post<AdminCampaign>(`popups/${data.id}/duplicate`);
      toast({ title: "Duplicated as a draft", description: out.name });
      router.push(`/admin/popups/${out.id}`);
    } catch (e) {
      toast({ title: "Not duplicated", description: e instanceof Error ? e.message : undefined, tone: "error" });
    } finally {
      setBusy(false);
    }
  }

  async function saveLive(again: boolean, reason: string): Promise<string | null> {
    const saved = await editor.saveNow();
    if (!saved) return editor.lastSaveError() ?? "Not saved.";
    if (!again) {
      toast({ title: "Saved", description: "Students who haven't seen it yet get this version." });
      return null;
    }
    try {
      const out = await adminApi.post<AdminCampaign>(`popups/${data.id}/action`, {
        action: "redistribute",
        expectedRevision: saved.revision,
        key: requestKey(),
        reason: reason || null,
        endsAt: saved.endsAt && Date.parse(saved.endsAt) > Date.now() ? saved.endsAt : null,
      });
      editor.applyServer(out);
      toast({ title: `Saved and shown again as version ${out.deliveryVersion}` });
      return null;
    } catch (e) {
      return `Saved, but not shown again: ${e instanceof Error ? e.message : "it didn't work"}`;
    }
  }

  return (
    <div className="space-y-5">
      <BackLink />
      <header className="flex flex-col gap-3 xl:flex-row xl:items-start xl:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <StateBadge state={data.state} />
            <PriorityBadge priority={data.priority} />
            <ModeBadge mode={data.mode} />
            {data.deliveryVersion > 1 && <span className="text-xs text-paper/50">Version {data.deliveryVersion}</span>}
          </div>
          <h1 className="mt-2 truncate text-xl font-semibold tracking-[-0.02em] text-paper">{draft.name || "Untitled campaign"}</h1>
          <p className="mt-0.5 text-xs text-paper/55">
            Revision {data.revision} · edited <When at={data.updatedAt} />
            {data.updatedByEmail ? ` by ${data.updatedByEmail}` : ""}
          </p>
          <SaveStatus editor={editor} />
        </div>
        <div className="flex flex-wrap gap-2">
          {can("popups.analytics.read") && (data.publishedAt || data.mode === "test") && (
            <LinkButton href={`/admin/popups/${data.id}/results`}>
              <BarChart3 className="h-3.5 w-3.5" aria-hidden /> Results
            </LinkButton>
          )}
          {can("popups.manage") && status !== "archived" && (
            <Button size="sm" variant="ghost" disabled={busy} onClick={() => setTesting(true)}>
              <FlaskConical className="h-3.5 w-3.5" aria-hidden /> Send a test
            </Button>
          )}
          {!editor.autosaves && editor.editable && editor.dirty && (
            <>
              <Button size="sm" variant="subtle" disabled={busy} onClick={editor.revert}>
                <Undo2 className="h-3.5 w-3.5" aria-hidden /> Discard changes
              </Button>
              <Button size="sm" disabled={busy} onClick={() => setLiveSave(true)}>
                <Save className="h-3.5 w-3.5" aria-hidden /> Save changes…
              </Button>
            </>
          )}
          {canPublish && status === "draft" && (
            <Button size="sm" disabled={busy} onClick={() => setPublishing(data.publishedAt ? "redistribute" : "publish")}>
              <Send className="h-3.5 w-3.5" aria-hidden /> {data.publishedAt ? "Publish again…" : "Publish…"}
            </Button>
          )}
          {canPublish && (status === "published" || status === "paused" || status === "ended") && !editor.dirty && (
            <Button size="sm" variant="ghost" disabled={busy} onClick={() => setPublishing("redistribute")}>
              <RefreshCw className="h-3.5 w-3.5" aria-hidden /> Show it again…
            </Button>
          )}
          {canPublish && status === "published" && data.state !== "expired" && (
            <Button size="sm" variant="ghost" disabled={busy} onClick={() => void act("pause")}>
              <Pause className="h-3.5 w-3.5" aria-hidden /> Pause
            </Button>
          )}
          {canPublish && status === "paused" && data.state !== "expired" && (
            <Button size="sm" variant="ghost" disabled={busy} onClick={() => void act("resume")}>
              <Play className="h-3.5 w-3.5" aria-hidden /> Resume
            </Button>
          )}
          {canPublish && (status === "published" || status === "paused") && (
            <Button size="sm" variant="danger" disabled={busy} onClick={() => void act("end")}>
              <CircleStop className="h-3.5 w-3.5" aria-hidden /> End
            </Button>
          )}
          {canPublish && status === "archived" && (
            <Button size="sm" disabled={busy} onClick={() => void act("restore")}>
              <RotateCcw className="h-3.5 w-3.5" aria-hidden /> Restore as a draft
            </Button>
          )}
        </div>
      </header>

      {status === "archived" && <Note tone="neutral">Archived: it appears nowhere. Restore it as a draft to edit or publish it again.</Note>}
      {status !== "archived" && status !== "draft" && !can("popups.publish") && (
        <Note tone="neutral">It has been published, so changing it needs permission to publish. You can look, send a test and duplicate it.</Note>
      )}
      {data.state === "live" && editor.editable && (
        <Note tone="warning">It&apos;s live. Changes save only when you choose Save changes, and you choose then whether students see it again.</Note>
      )}
      {editor.recovery && (
        <Note tone="warning">
          This device kept changes that weren&apos;t saved, from <When at={editor.recovery.at} />
          {editor.recovery.revision !== data.revision ? `, made to revision ${editor.recovery.revision} (it's now at ${data.revision})` : ""}.{" "}
          <span className="mt-2 flex flex-wrap gap-2">
            <Button size="sm" onClick={editor.restoreRecovery}>
              Bring them back
            </Button>
            <Button size="sm" variant="ghost" onClick={editor.discardRecovery}>
              Discard them
            </Button>
          </span>
        </Note>
      )}
      {(editor.save.kind === "conflict" || (editor.incoming && editor.save.kind !== "saving")) && (
        <Note tone="danger">
          {editor.incoming
            ? `Someone saved a newer version (revision ${editor.incoming.revision}${editor.incoming.updatedByEmail ? `, by ${editor.incoming.updatedByEmail}` : ""}) while you were editing.`
            : editor.save.kind === "conflict"
              ? editor.save.message
              : null}{" "}
          Nothing has been overwritten.
          <span className="mt-2 flex flex-wrap gap-2">
            <Button size="sm" onClick={editor.takeIncoming}>
              Load their version
            </Button>
            <Button size="sm" variant="ghost" onClick={editor.saveOver}>
              Keep mine and save over it
            </Button>
          </span>
        </Note>
      )}

      <div className="lg:hidden">
        <Segmented
          label="Editor or preview"
          options={[
            { value: "edit", label: "Edit" },
            { value: "preview", label: "Preview" },
          ]}
          value={pane}
          onChange={setPane}
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,24rem)] xl:grid-cols-[minmax(0,1fr)_minmax(0,30rem)]">
        <div className={cn("min-w-0 space-y-4", pane === "preview" && "hidden lg:block")}>
          <Segmented
            label="Part of the campaign"
            compact
            options={SECTIONS.map((s) => ({ value: s.value, label: s.value === "review" && errors.length ? `Review · ${errors.length}` : s.label }))}
            value={section}
            onChange={setSection}
          />
          {section === "content" && (
            <ContentSection
              name={draft.name}
              onName={(name) => editor.setDraft((x) => ({ ...x, name }))}
              definition={draft.definition}
              onDefinition={setDef}
              linkable={data.linkable}
              disabled={disabled}
            />
          )}
          {section === "media" && <MediaSection definition={draft.definition} onDefinition={setDef} disabled={disabled} />}
          {section === "design" && <DesignSection definition={draft.definition} onDefinition={setDef} disabled={disabled} />}
          {section === "buttons" && <ActionsSection draft={draft} onDraft={editor.setDraft} linkable={data.linkable} disabled={disabled} />}
          {section === "audience" && (
            <AudienceSection
              audience={draft.audience}
              onAudience={(audience) => editor.setDraft((x) => ({ ...x, audience }))}
              testMode={draft.mode === "test"}
              welcomeMode={draft.mode === "welcome"}
              estimate={data.estimate ?? null}
              estimateCurrent={savedAudience}
              knownEmails={knownEmails}
              disabled={disabled}
            />
          )}
          {section === "delivery" && <DeliverySection draft={draft} onDraft={editor.setDraft} status={status} canCritical={canCritical} disabled={disabled} />}
          {section === "review" && <ReviewSection draft={draft} detail={data} />}

          <div className="flex items-center justify-between gap-2">
            <Button size="sm" variant="ghost" disabled={at <= 0} onClick={() => setSection(SECTIONS[Math.max(0, at - 1)].value)}>
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden /> {at > 0 ? SECTIONS[at - 1].label : "Back"}
            </Button>
            {at < SECTIONS.length - 1 && (
              <Button size="sm" variant="ghost" onClick={() => setSection(SECTIONS[at + 1].value)}>
                {SECTIONS[at + 1].label} <ArrowRight className="h-3.5 w-3.5" aria-hidden />
              </Button>
            )}
          </div>

          <Card className="flex flex-wrap items-center gap-2 p-4">
            <p className="mr-auto text-xs text-paper/55">More</p>
            {can("popups.manage") && (
              <Button size="sm" variant="subtle" disabled={busy} onClick={() => void duplicate()}>
                <Copy className="h-3.5 w-3.5" aria-hidden /> Duplicate
              </Button>
            )}
            {can("popups.manage") && (
              <Button size="sm" variant="subtle" disabled={busy} onClick={() => setTemplating(true)}>
                <LayoutTemplate className="h-3.5 w-3.5" aria-hidden /> Save as a template
              </Button>
            )}
            {canPublish && status !== "archived" && (
              <Button size="sm" variant="subtle" disabled={busy} onClick={() => void act("archive")}>
                <Archive className="h-3.5 w-3.5" aria-hidden /> Archive
              </Button>
            )}
            {can("popups.manage") && neverPublished && (
              <Button size="sm" variant="danger" disabled={busy} onClick={() => void remove()}>
                <Trash2 className="h-3.5 w-3.5" aria-hidden /> Delete draft
              </Button>
            )}
          </Card>
        </div>

        <aside className={cn("min-w-0 space-y-3 lg:sticky lg:top-4 lg:self-start", pane === "edit" && "hidden lg:block")} aria-label="Preview">
          <PreviewControls value={options} onChange={setOptions} compact />
          <PopupPreview {...preview} options={options} maxHeight={720} />
        </aside>
      </div>

      <PublishDialog
        open={publishing !== null}
        onClose={() => setPublishing(null)}
        action={publishing ?? "publish"}
        campaign={data}
        draft={draft}
        prepare={editor.flush}
        canCritical={canCritical}
        onDone={editor.applyServer}
      />
      <LiveSaveDialog open={liveSave} onClose={() => setLiveSave(false)} campaign={data} run={saveLive} />
      <TestSendDialog
        open={testing}
        onClose={() => setTesting(false)}
        campaign={data}
        me={{ userId: actor.userId, email: actor.email, role: actor.role }}
        prepare={editor.autosaves ? editor.flush : async () => editor.base?.revision ?? data.revision}
        check={editor.autosaves ? draft : undefined}
        note={!editor.autosaves && editor.dirty ? "Your changes aren't saved, so the test shows the campaign as it was last saved." : null}
        onSent={editor.detail.refresh}
      />
      <SaveTemplateDialog open={templating} onClose={() => setTemplating(false)} draft={draft} />
    </div>
  );
}

function Note({ tone, children }: { tone: "neutral" | "warning" | "danger"; children: React.ReactNode }) {
  return (
    <div
      role={tone === "danger" ? "alert" : "status"}
      className={cn(
        "rounded-2xl border px-4 py-3 text-sm text-paper",
        tone === "danger" ? "border-danger/40 bg-danger/10" : tone === "warning" ? "border-warning/40 bg-warning/10" : "border-line bg-paper/[0.03]",
      )}
    >
      {children}
    </div>
  );
}
