"use client";

import { useState } from "react";
import { Megaphone, Send, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { adminApi } from "@/lib/platform/client";
import type { DiscoverRelease } from "@/lib/discover/schema";
import { STUDIO_STAGES, type PublicationKind } from "@/lib/discover/studio";
import type { ReleaseDetail } from "@/lib/discover/studio-api";
import type { ReleaseCheck } from "@/lib/discover/studio-check";
import { AnnouncementManager } from "./announcement-manager";
import { requestKey } from "./common";
import { StageHead, StageIssueList } from "./fields";
import { PublishPanel } from "./publish-panel";
import { FinalActions, HistoryList, RevisionsList } from "./release-records";

/* Creative Studio's stage 06: review, then the publication Express Studio
   shares ("Introduce your new release."), then the release's records.
   Publishing needs a release that passes every check, the preview of
   exactly what is saved, and the release's title typed to confirm; the
   server checks all of it again. The announcement is the release's own
   Popup Studio campaign, managed here once the release is published. */

const stage = STUDIO_STAGES[5];

export function PublicationStage({
  detail,
  draft,
  setDraft,
  editable,
  check,
  kinds,
  dirty,
  previewed,
  can,
  flush,
  onChanged,
  onPreview,
}: {
  detail: ReleaseDetail;
  draft: DiscoverRelease;
  setDraft: (f: (d: DiscoverRelease) => DiscoverRelease) => void;
  editable: boolean;
  check: ReleaseCheck | null;
  kinds: PublicationKind[];
  dirty: boolean;
  /** The fingerprint the owner last previewed, if any. */
  previewed: string | null;
  can: { manage: boolean; publish: boolean; popups: boolean; popupsPublish: boolean };
  flush: () => Promise<number | null>;
  onChanged: () => void;
  onPreview: () => void;
}) {
  const toast = useToast();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const passes = Boolean(check?.ok);
  const inReview = detail.workingState === "review";
  const issues = check?.issues ?? [];

  async function act(action: "submit" | "return") {
    setBusy(action);
    setError(null);
    try {
      const version = await flush();
      if (version === null) throw new Error("Save the changes first: they couldn't be saved.");
      await adminApi.post(`releases/${detail.id}/actions`, { action, expectedVersion: version, key: requestKey() });
      toast({ title: action === "submit" ? "Submitted for review" : "Back to draft", tone: "success" });
      onChanged();
    } catch (e) {
      const message = e instanceof Error ? e.message : "That didn't work.";
      setError(message);
      toast({ title: "Not done", description: message, tone: "error" });
    } finally {
      setBusy(null);
    }
  }

  return (
    <section className="space-y-6" aria-labelledby="stage-publication-title" data-testid="stage-publication">
      <StageHead id="stage-publication-title" number={stage.number} title={stage.title} purpose={stage.purpose} />
      <StageIssueList issues={issues} stage="publication" />

      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-line bg-card px-4 py-3 shadow-soft">
        <p className="min-w-0 flex-1 text-xs leading-relaxed text-paper/70">
          {inReview ? "In review: read-only until it's published or returned to draft." : "A draft. Submit it for review when every stage passes; publishing a draft submits it on the way."}
        </p>
        {!inReview && detail.status !== "archived" && can.manage && (
          <Button size="sm" onClick={() => void act("submit")} disabled={!passes || busy !== null} busy={busy === "submit"} data-testid="release-submit">
            <Send className="h-3.5 w-3.5" aria-hidden /> Submit for review
          </Button>
        )}
        {inReview && can.manage && (
          <Button size="sm" variant="ghost" onClick={() => void act("return")} disabled={busy !== null} busy={busy === "return"} data-testid="release-return">
            <Undo2 className="h-3.5 w-3.5" aria-hidden /> Return to draft
          </Button>
        )}
        {error && (
          <p role="alert" className="w-full text-xs text-danger">
            {error}
          </p>
        )}
      </div>

      {detail.status !== "archived" && (
        <PublishPanel
          detail={detail}
          draft={draft}
          setDraft={setDraft}
          editable={editable}
          dirty={dirty}
          flush={flush}
          check={check}
          kinds={kinds}
          previewed={previewed}
          can={{ manage: can.manage, publish: can.publish, popupsManage: can.popups, popupsPublish: can.popupsPublish }}
          onPreview={onPreview}
          onChanged={onChanged}
          showSubmit
        />
      )}

      {(detail.status === "published" || detail.popup) && (
        <section id="announcement" aria-labelledby="publication-announcement" className="space-y-3 rounded-2xl border border-line bg-card p-4 shadow-soft">
          <h3 id="publication-announcement" className="flex items-center gap-2 text-sm font-semibold text-paper">
            <Megaphone className="h-4 w-4 text-accent" aria-hidden /> Announcement
          </h3>
          <AnnouncementManager detail={detail} can={{ manage: can.manage, popupsManage: can.popups, popupsPublish: can.popupsPublish }} onChanged={onChanged} />
        </section>
      )}

      <RevisionsList detail={detail} canPublish={can.publish} onChanged={onChanged} />
      <HistoryList detail={detail} />
      <FinalActions detail={detail} can={{ manage: can.manage, publish: can.publish, popupsPublish: can.popupsPublish }} onChanged={onChanged} />
    </section>
  );
}
