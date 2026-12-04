"use client";

import { useCallback, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, ArrowRight, Download, LayoutDashboard, PencilRuler, RefreshCw, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Segmented } from "@/components/ui/misc";
import { useToast } from "@/components/ui/toast";
import { useAdminActor } from "@/components/admin/admin-context";
import { placedFeatures } from "@/lib/discover/studio";
import type { ReleaseDetail } from "@/lib/discover/studio-api";
import { cn } from "@/lib/utils";
import { LifecycleBadge, prRange } from "./common";
import { InvitationPreview, invitationFor } from "./invitation-editor";
import { StepRail } from "./one-ui";
import { PackageUpload } from "./package-upload";
import { PublishPanel } from "./publish-panel";
import { downloadPackage } from "./release-records";
import { PreviewStage } from "./stage-preview";
import type { ReleaseEditor } from "./use-release-editor";

/* Express Studio: one release in three steps, Upload → Preview → Publish.
   No chapters to build and no settings to learn: the package arranged the
   release, the preview is the real Discover pages, and publishing is the
   shared "Introduce your new release." Anything else is one click away in
   Creative Studio (Customize further), on the same release and the same
   saved state, and back. */

export type ExpressStep = "upload" | "preview" | "publish";
const STEPS: readonly { id: ExpressStep; number: string; title: string }[] = [
  { id: "upload", number: "01", title: "Upload" },
  { id: "preview", number: "02", title: "Preview" },
  { id: "publish", number: "03", title: "Publish" },
];
const isStep = (v: string | null): v is ExpressStep => v === "upload" || v === "preview" || v === "publish";

function PackageSummary({ detail, editor }: { detail: ReleaseDetail; editor: ReleaseEditor }) {
  const toast = useToast();
  const draft = editor.draft!;
  const defined = new Set((draft.definitions?.features ?? []).map((f) => f.id));
  const placed = placedFeatures(draft);
  return (
    <Card className="space-y-4 p-5" data-testid="express-package">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="eyebrow">The package</p>
          <p className="mt-1 break-words text-lg font-semibold text-paper">{draft.title}</p>
          <p className="mt-0.5 break-words text-xs text-paper/60">
            {draft.subtitle} · pull requests {prRange(draft.source.firstPr, draft.source.lastPr)}
          </p>
        </div>
        <Button size="sm" variant="ghost" onClick={() => void downloadPackage(detail).catch((e: unknown) => toast({ title: "Not downloaded", description: e instanceof Error ? e.message : "", tone: "error" }))} data-testid="express-download">
          <Download className="h-3.5 w-3.5" aria-hidden /> Download this package
        </Button>
      </div>
      <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {[
          ["Chapters", draft.chapters.length],
          ["Improvements", placed.length],
          ["Described by the package", placed.filter((id) => defined.has(id)).length],
          ["Release notes", draft.releaseNotes.length],
        ].map(([k, v]) => (
          <div key={String(k)} className="min-w-0 rounded-xl border border-line px-3 py-2">
            <dt className="truncate text-[0.68rem] text-paper/55">{k}</dt>
            <dd className="tabular text-sm font-semibold text-paper">{v}</dd>
          </div>
        ))}
      </dl>
      <ol className="space-y-1 text-xs text-paper/70">
        {draft.chapters.map((c, i) => (
          <li key={c.id} className="flex min-w-0 items-baseline gap-2">
            <span className="tabular text-paper/40">{String(i + 1).padStart(2, "0")}</span>
            <span className="min-w-0 break-words font-semibold text-paper/85">{c.title}</span>
            <span className="min-w-0 truncate text-paper/50">{c.headline}</span>
          </li>
        ))}
      </ol>
    </Card>
  );
}

export function ExpressView({
  id,
  editor,
  previewed,
  onPreviewed,
  switchTo,
}: {
  id: string;
  editor: ReleaseEditor;
  previewed: string | null;
  onPreviewed: (fingerprint: string) => void;
  switchTo: (view: "creative" | "manage", extra?: string) => void;
}) {
  const { can } = useAdminActor();
  const router = useRouter();
  const search = useSearchParams();
  const data = editor.detail.data!;
  const draft = editor.draft!;
  const check = editor.check;
  const [step, setStepState] = useState<ExpressStep>(() => (isStep(search.get("step")) ? (search.get("step") as ExpressStep) : check?.ok ? "preview" : "upload"));
  const [surface, setSurface] = useState<"student" | "public" | "announcement">("student");
  const [replacing, setReplacing] = useState(false);
  const fingerprint = check?.fingerprint ?? null;
  const isPreviewed = Boolean(fingerprint && previewed === fingerprint);

  const setStep = useCallback(
    (s: ExpressStep) => {
      setStepState(s);
      router.replace(`/admin/releases/${id}?view=express&step=${s}`, { scroll: false });
      window.scrollTo({ top: 0 });
    },
    [router, id],
  );

  const issues = check?.issues ?? [];
  const saveWords =
    editor.save.kind === "saving" ? "Saving…" : editor.save.kind === "conflict" || editor.save.kind === "error" ? "Not saved" : editor.dirty ? "Changes not saved yet" : editor.save.kind === "saved" ? "Saved" : null;

  return (
    <div className="space-y-6" data-testid="release-express" data-status={data.status} data-working={data.workingState} data-step={step}>
      <Link href="/admin/releases" className="inline-flex items-center gap-1.5 text-sm font-semibold text-paper/70 hover:text-paper">
        <ArrowLeft className="h-4 w-4" aria-hidden /> Release Studio
      </Link>
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 grow basis-64">
          <p className="eyebrow">Express Studio</p>
          <h1 className="mt-1 flex flex-wrap items-center gap-2 break-words font-display text-2xl font-semibold tracking-snugg text-paper sm:text-3xl">
            {draft.title}
            <LifecycleBadge status={data.status} workingState={data.workingState} />
          </h1>
          <p className="mt-1 break-words text-xs text-paper/55">
            {draft.subtitle}
            {data.currentRevision ? ` · students read revision ${data.currentRevision}` : " · never published"}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {saveWords && (
            <span className={cn("text-xs", editor.save.kind === "conflict" || editor.save.kind === "error" ? "text-danger" : "text-paper/55")} role="status" data-testid="express-save-state">
              {saveWords}
            </span>
          )}
          {data.currentRevision !== null && (
            <Button size="sm" variant="ghost" onClick={() => switchTo("manage")} data-testid="switch-manage">
              <LayoutDashboard className="h-3.5 w-3.5" aria-hidden /> Manage
            </Button>
          )}
          <Button size="sm" variant="ghost" onClick={() => switchTo("creative", step === "preview" ? "&stage=preview" : step === "publish" ? "&stage=publication" : "")} data-testid="switch-creative">
            <PencilRuler className="h-3.5 w-3.5" aria-hidden /> Customize further
          </Button>
        </div>
      </header>

      <StepRail label="Express Studio's steps" steps={STEPS} current={step} onStep={setStep} done={(s) => (s === "upload" ? Boolean(check?.ok) : s === "preview" ? isPreviewed : data.status === "published")} />

      {(editor.save.kind === "conflict" || editor.incoming) && (
        <Card className="flex flex-wrap items-center gap-3 border-warning/40 p-4" data-testid="release-conflict">
          <TriangleAlert className="h-4 w-4 shrink-0 text-warning" aria-hidden />
          <p className="min-w-0 flex-1 text-sm text-paper/80">Someone saved a newer version of this release while you were here. Nothing of yours has been overwritten.</p>
          <Button size="sm" variant="ghost" onClick={editor.takeIncoming}>
            Load their version
          </Button>
        </Card>
      )}

      {step === "upload" && (
        <section aria-labelledby="express-upload-title" className="space-y-4" data-testid="express-upload">
          <h2 id="express-upload-title" className="text-lg font-semibold text-paper">
            Your package
          </h2>
          {replacing ? (
            <PackageUpload
              target={{
                kind: "replace",
                id,
                version: data.version,
                onReplaced: (d) => {
                  setReplacing(false);
                  // The editor takes the server's new working copy by itself (use-release-editor.ts).
                  editor.detail.set(d);
                  setStep("preview");
                },
                onCancel: () => setReplacing(false),
              }}
            />
          ) : (
            <>
              <PackageSummary detail={data} editor={editor} />
              {issues.length > 0 && (
                <p className="rounded-2xl border border-warning/30 bg-warning/[0.06] px-4 py-3 text-xs leading-relaxed text-paper/80">
                  {issues.length} thing{issues.length === 1 ? "" : "s"} to fix before it can be previewed: {issues[0].message} Customize further to fix {issues.length === 1 ? "it" : "them"}, or replace the package.
                </p>
              )}
              <div className="flex flex-wrap gap-2">
                <Button onClick={() => setStep("preview")} disabled={!check?.ok} data-testid="express-to-preview">
                  Continue to preview <ArrowRight className="h-4 w-4" aria-hidden />
                </Button>
                {editor.editable && (
                  <Button variant="ghost" onClick={() => setReplacing(true)} data-testid="express-replace">
                    <RefreshCw className="h-4 w-4" aria-hidden /> Replace the package
                  </Button>
                )}
              </div>
              {!editor.editable && data.workingState === "review" && <p className="text-xs text-paper/60">It&apos;s in review, so the package can&apos;t be replaced until it&apos;s returned to draft.</p>}
            </>
          )}
        </section>
      )}

      {step === "preview" && (
        <section aria-labelledby="express-preview-title" className="space-y-4" data-testid="express-preview">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div className="min-w-0">
              <h2 id="express-preview-title" className="text-lg font-semibold text-paper">
                See it as students will
              </h2>
              <p className="mt-0.5 text-xs leading-relaxed text-paper/60">The real Discover pages, drawn from this release. Samples run on made-up records; nothing is recorded.</p>
            </div>
            <Segmented
              label="What to preview"
              options={[
                { value: "student", label: "Student experience" },
                { value: "public", label: "Public page" },
                { value: "announcement", label: "Announcement" },
              ]}
              value={surface}
              onChange={setSurface}
            />
          </div>
          {surface === "announcement" ? (
            <Card className="space-y-3 p-5" data-testid="express-announcement-preview">
              <p className="text-xs leading-relaxed text-paper/65">
                {draft.kind === "major" ? "This is what students who haven't explored the release would see. You can change the words when you publish." : "A minor release isn't announced by itself. This is how it would look."}
              </p>
              <InvitationPreview title={draft.title} words={invitationFor(draft.title, draft.announcement.invitation)} />
            </Card>
          ) : (
            <PreviewStage key={surface} id={id} draft={draft} issues={issues} onPreviewed={onPreviewed} surface={surface} heading={false} />
          )}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-card px-4 py-3">
            <p className="min-w-0 text-xs text-paper/65" aria-live="polite">
              {isPreviewed ? "Previewed exactly as it is now." : check?.ok ? "The preview is drawing; publishing names exactly what's shown here." : "Fix what's listed above first (Customize further)."}
            </p>
            <span className="flex flex-wrap gap-2">
              <Button variant="ghost" onClick={() => switchTo("creative", "&stage=experience")}>
                <PencilRuler className="h-4 w-4" aria-hidden /> Customize further
              </Button>
              <Button onClick={() => setStep("publish")} disabled={!isPreviewed} data-testid="express-to-publish">
                Continue to publish <ArrowRight className="h-4 w-4" aria-hidden />
              </Button>
            </span>
          </div>
        </section>
      )}

      {step === "publish" && (
        <PublishPanel
          detail={data}
          draft={draft}
          setDraft={editor.setDraft}
          editable={editor.editable}
          dirty={editor.dirty}
          flush={editor.flush}
          check={check}
          kinds={editor.kinds}
          previewed={previewed}
          can={{ manage: can("releases.manage"), publish: can("releases.publish"), popupsManage: can("popups.manage"), popupsPublish: can("popups.publish") }}
          onPreview={() => setStep("preview")}
          onChanged={editor.applyServer}
        />
      )}
    </div>
  );
}
