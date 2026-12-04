"use client";

import { useCallback, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, LayoutDashboard, Save, Sparkles, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useAdminActor } from "@/components/admin/admin-context";
import { STUDIO_STAGES, type StageId } from "@/lib/discover/studio";
import type { ReleaseReference } from "@/lib/discover/studio-api";
import { cn } from "@/lib/utils";
import { LifecycleBadge, StageMark } from "./common";
import { AvailabilityStage } from "./stage-availability";
import { ExperienceStage } from "./stage-experience";
import { IdentityStage } from "./stage-identity";
import { InventoryStage } from "./stage-inventory";
import { PreviewStage } from "./stage-preview";
import { PublicationStage } from "./stage-publication";
import type { ReleaseEditor } from "./use-release-editor";
import { withDefinitions } from "./workspace-shared";

/* Creative Studio: one release in six stages. The working copy saves
   itself while it's a draft; a stage that has something to fix says so,
   and so does the rail. A release in review, or archived, is read-only
   here; one in review goes back to draft from Publication. The same
   release, the same saved state, opens in Express Studio at any time
   (Switch to Express view): the workspace saves first. */

const time = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit" });
const isStage = (v: string | null): v is StageId => STUDIO_STAGES.some((s) => s.id === v);

function BackLink() {
  return (
    <Link href="/admin/releases" className="inline-flex items-center gap-1.5 text-sm font-semibold text-paper/70 hover:text-paper">
      <ArrowLeft className="h-4 w-4" aria-hidden /> Release Studio
    </Link>
  );
}

export function CreativeView({
  id,
  editor,
  reference: baseReference,
  previewed,
  onPreviewed,
  switchTo,
}: {
  id: string;
  editor: ReleaseEditor;
  reference: ReleaseReference;
  previewed: string | null;
  onPreviewed: (fingerprint: string) => void;
  switchTo: (view: "express" | "manage", extra?: string) => void;
}) {
  const { can } = useAdminActor();
  const router = useRouter();
  const search = useSearchParams();
  const [stage, setStageState] = useState<StageId>(() => (isStage(search.get("stage")) ? (search.get("stage") as StageId) : "identity"));
  const data = editor.detail.data!;

  const setStage = useCallback(
    (s: StageId) => {
      setStageState(s);
      router.replace(`/admin/releases/${id}?view=creative&stage=${s}`, { scroll: false });
    },
    [router, id],
  );

  const draft = editor.draft!;
  // What the release describes itself (a package) is listed with this version's inventory, for this release.
  const reference = withDefinitions(baseReference, draft);
  const check = editor.check;
  const issues = check?.issues ?? [];
  const stageState = (s: StageId) => check?.stages.find((x) => x.id === s) ?? { id: s, issues: 0, complete: false };
  const saveWords =
    editor.save.kind === "saving"
      ? "Saving…"
      : editor.save.kind === "conflict"
        ? "Not saved: someone else saved first"
        : editor.save.kind === "error"
          ? `Not saved: ${editor.save.message}`
          : editor.save.kind === "limited"
            ? "Not saved yet: too many changes in a short time"
            : editor.dirty
              ? "Changes not saved yet"
              : editor.save.kind === "saved"
                ? `Saved ${time.format(new Date(editor.save.at))}`
                : `Version ${data.version}`;

  return (
    <div className="space-y-5" data-testid="release-editor" data-status={data.status} data-working={data.workingState}>
      <BackLink />
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="eyebrow">Creative Studio</p>
          <h1 className="mt-0.5 flex flex-wrap items-center gap-2 text-xl font-semibold tracking-snugg text-paper">
            {draft.title}
            <LifecycleBadge status={data.status} workingState={data.workingState} />
          </h1>
          <p className="mt-0.5 text-xs text-paper/55">
            {draft.name ?? draft.subtitle}
            {data.currentRevision ? ` · students read revision ${data.currentRevision}` : " · never published"}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className={cn("text-xs", editor.save.kind === "conflict" || editor.save.kind === "error" ? "text-danger" : "text-paper/55")} role="status" data-testid="release-save-state">
            {saveWords}
          </span>
          {editor.editable && (
            <Button size="sm" variant="ghost" onClick={() => void editor.saveNow()} disabled={!editor.dirty || editor.save.kind === "saving"} data-testid="release-save">
              <Save className="h-3.5 w-3.5" aria-hidden /> Save
            </Button>
          )}
          {data.currentRevision !== null && (
            <Button size="sm" variant="ghost" onClick={() => switchTo("manage")} data-testid="switch-manage">
              <LayoutDashboard className="h-3.5 w-3.5" aria-hidden /> Manage
            </Button>
          )}
          <Button size="sm" variant="ghost" onClick={() => switchTo("express", stage === "preview" ? "&step=preview" : stage === "publication" ? "&step=publish" : "")} data-testid="switch-express">
            <Sparkles className="h-3.5 w-3.5" aria-hidden /> Switch to Express view
          </Button>
        </div>
      </header>

      {(editor.save.kind === "conflict" || editor.incoming) && (
        <Card className="flex flex-wrap items-center gap-3 border-warning/40 p-4" data-testid="release-conflict">
          <TriangleAlert className="h-4 w-4 shrink-0 text-warning" aria-hidden />
          <p className="min-w-0 flex-1 text-sm text-paper/80">
            {editor.save.kind === "conflict" ? editor.save.message : "Someone saved a newer version of this release while you were editing."} Nothing of yours has been overwritten.
          </p>
          <span className="flex flex-wrap gap-2">
            <Button size="sm" variant="ghost" onClick={editor.takeIncoming} data-testid="release-conflict-take">
              Load their version
            </Button>
            {editor.editable && (
              <Button size="sm" onClick={editor.saveOver} data-testid="release-conflict-over">
                Save mine over it
              </Button>
            )}
          </span>
        </Card>
      )}
      {!editor.editable && (
        <p className="rounded-2xl border border-line bg-paper/[0.03] px-4 py-3 text-xs leading-relaxed text-paper/70" data-testid="release-readonly">
          {data.status === "archived"
            ? "Archived: kept as it was, and read-only."
            : data.workingState === "review"
              ? "Waiting for review, so it's read-only. Return it to draft in Publication to change it."
              : "Your role can look, but not change it."}
        </p>
      )}

      <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[14rem_minmax(0,1fr)]">
        <nav aria-label="Stages" className="min-w-0 lg:sticky lg:top-4 lg:self-start">
          <ol className="no-scrollbar flex gap-2 overflow-x-auto lg:flex-col" data-testid="release-stages">
            {STUDIO_STAGES.map((s) => {
              const st = stageState(s.id);
              const current = stage === s.id;
              return (
                <li key={s.id} className="shrink-0">
                  <button
                    type="button"
                    onClick={() => setStage(s.id)}
                    aria-current={current ? "step" : undefined}
                    className={cn(
                      "flex w-full items-center gap-3 rounded-2xl border px-3 py-2.5 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/45",
                      current ? "border-accent/50 bg-accent/[0.07]" : "border-line hover:border-paper/25",
                    )}
                    data-testid={`stage-tab-${s.id}`}
                  >
                    <span className="tabular text-[0.7rem] font-semibold text-paper/45">{s.number}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-semibold text-paper">{s.title}</span>
                      <span className="hidden text-[0.68rem] text-paper/45 lg:block">{s.journey}</span>
                    </span>
                    <StageMark complete={st.complete} issues={st.issues} />
                  </button>
                </li>
              );
            })}
          </ol>
        </nav>

        <div className="min-w-0">
          {stage === "identity" && <IdentityStage draft={draft} setDraft={editor.setDraft} editable={editor.editable} issues={issues} detail={data} reference={reference} />}
          {stage === "inventory" && <InventoryStage draft={draft} setDraft={editor.setDraft} editable={editor.editable} issues={issues} reference={reference} />}
          {stage === "experience" && <ExperienceStage draft={draft} setDraft={editor.setDraft} editable={editor.editable} issues={issues} reference={reference} />}
          {stage === "availability" && <AvailabilityStage draft={draft} setDraft={editor.setDraft} editable={editor.editable} issues={issues} check={check} />}
          {stage === "preview" && <PreviewStage id={id} draft={draft} issues={issues} onPreviewed={onPreviewed} />}
          {stage === "publication" && (
            <PublicationStage
              detail={data}
              draft={draft}
              setDraft={editor.setDraft}
              editable={editor.editable}
              check={check}
              kinds={editor.kinds}
              dirty={editor.dirty}
              previewed={previewed}
              can={{ manage: can("releases.manage"), publish: can("releases.publish"), popups: can("popups.manage"), popupsPublish: can("popups.publish") }}
              flush={editor.flush}
              onChanged={editor.applyServer}
              onPreview={() => setStage("preview")}
            />
          )}
          <div className="mt-6 flex flex-wrap justify-between gap-2 border-t border-line pt-4">
            {STUDIO_STAGES.findIndex((s) => s.id === stage) > 0 ? (
              <Button variant="ghost" onClick={() => setStage(STUDIO_STAGES[STUDIO_STAGES.findIndex((s) => s.id === stage) - 1].id)}>
                Back
              </Button>
            ) : (
              <span />
            )}
            {STUDIO_STAGES.findIndex((s) => s.id === stage) < STUDIO_STAGES.length - 1 && (
              <Button variant="ghost" onClick={() => setStage(STUDIO_STAGES[STUDIO_STAGES.findIndex((s) => s.id === stage) + 1].id)} data-testid="stage-next">
                Next: {STUDIO_STAGES[STUDIO_STAGES.findIndex((s) => s.id === stage) + 1].title}
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
