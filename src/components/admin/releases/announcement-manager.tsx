"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ExternalLink, Megaphone, Pause, Play, RefreshCw, Send, Square } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Disclosure } from "@/components/ui/misc";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { useToast } from "@/components/ui/toast";
import { When } from "@/components/admin/ui";
import { adminApi, useAdmin } from "@/lib/platform/client";
import type { AnnouncementInvitation } from "@/lib/discover/schema";
import type { AnnouncementOutcome, AnnouncementView, ReleaseDetail } from "@/lib/discover/studio-api";
import { requestKey } from "./common";
import { InvitationEditor, InvitationPreview, invitationFor, invitationProblem } from "./invitation-editor";
import { AnnouncementPill, campaignState } from "./one-ui";

/* A published release's announcement, managed where the release is: create
   it, change its words, publish, pause, resume, end or show it again. Each
   button is Popup Studio's own operation on the release's own linked
   campaign (lib/release-studio/announcement.ts), offered only to roles
   that may perform it; Popup Studio remains for everything else. The state
   shown is always the one the server read back. */

export interface AnnouncementCan {
  manage: boolean;
  popupsManage: boolean;
  popupsPublish: boolean;
}

export function AnnouncementManager({ detail, can, onChanged }: { detail: ReleaseDetail; can: AnnouncementCan; onChanged: () => void }) {
  const toast = useToast();
  const confirm = useConfirm();
  const view = useAdmin<AnnouncementView>(detail.status === "published" || detail.popup ? `releases/${detail.id}/announcement` : null);
  const [busy, setBusy] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<AnnouncementOutcome | null>(null);
  const title = detail.current?.title ?? detail.working.title;
  const announced = (detail.current ?? detail.working).kind === "major" && (detail.current ?? detail.working).announcement.enabled;
  const v = view.data;
  const [words, setWords] = useState<Required<AnnouncementInvitation> | null>(null);
  useEffect(() => {
    if (v && !words) setWords(invitationFor(title, v.invitation));
  }, [v, words, title]);

  const state: AnnouncementOutcome["state"] = outcome?.state === "failed" ? "failed" : v?.campaign ? campaignState(v.campaign) : campaignState(detail.popup);
  const campaign = v?.campaign ?? null;

  async function run(label: string, work: () => Promise<AnnouncementOutcome>, done: string) {
    setBusy(label);
    try {
      const out = await work();
      setOutcome(out);
      if (out.state === "failed") toast({ title: "Not done", description: out.message ?? "Popup Studio didn't accept it.", tone: "error" });
      else toast({ title: done, tone: "success" });
    } catch (e) {
      const message = e instanceof Error ? e.message : "That didn't work.";
      setOutcome({ state: "failed", campaign, failed: null, message });
      toast({ title: "Not done", description: message, tone: "error" });
    } finally {
      setBusy(null);
      view.reload();
      onChanged();
    }
  }

  const create = (activate: boolean) =>
    run(activate ? "publish" : "create", () => adminApi.post<AnnouncementOutcome>(`releases/${detail.id}/announcement`, { activate, invitation: words ?? undefined, key: requestKey() }), activate ? "The announcement is live" : "The announcement is ready as a draft");
  const act = (action: "pause" | "resume" | "end" | "redistribute", done: string) => run(action, () => adminApi.post<AnnouncementOutcome>(`releases/${detail.id}/announcement/action`, { action, key: requestKey() }), done);

  if (detail.status !== "published" && !detail.popup) {
    return <p className="text-xs leading-relaxed text-paper/60">Once the release is published, its announcement is created and managed here. Publishing the release never sends one by itself.</p>;
  }
  if (!announced && !detail.popup) {
    return <p className="text-xs leading-relaxed text-paper/65">This release isn&apos;t announced: it&apos;s a minor release, or announcements are off for it.</p>;
  }
  const problem = words ? invitationProblem(words) : null;
  return (
    <div className="space-y-4" data-testid="announcement-manager">
      <div className="flex flex-wrap items-center gap-2">
        <AnnouncementPill state={state} testId="announcement-state" />
        {campaign ? (
          <p className="min-w-0 text-xs leading-relaxed text-paper/70" data-testid="release-announcement">
            {campaign.name}
            {campaign.publishedAt ? (
              <>
                {" "}
                · first published <When at={campaign.publishedAt} />
              </>
            ) : null}
            . Shown once, at a quiet moment, to students who haven&apos;t explored the release.
          </p>
        ) : (
          <p className="text-xs text-paper/60">No announcement yet.</p>
        )}
      </div>
      {outcome?.state === "failed" && (
        <p role="alert" className="rounded-xl border border-danger/30 bg-danger/[0.06] px-3 py-2 text-xs leading-relaxed text-danger" data-testid="announcement-error">
          {outcome.message}
        </p>
      )}

      <div className="flex flex-wrap gap-2">
        {!campaign && can.popupsManage && (
          <Button variant="ghost" onClick={() => void create(false)} disabled={busy !== null || Boolean(problem)} busy={busy === "create"} data-testid="release-announce">
            <Megaphone className="h-4 w-4" aria-hidden /> Create the announcement
          </Button>
        )}
        {(!campaign || campaign.status === "draft") && can.popupsManage && can.popupsPublish && (
          <Button onClick={() => void create(true)} disabled={busy !== null || Boolean(problem)} busy={busy === "publish"} data-testid="announcement-publish">
            <Send className="h-4 w-4" aria-hidden /> {campaign ? "Publish the announcement" : "Create and publish"}
          </Button>
        )}
        {campaign?.status === "published" && can.popupsPublish && (
          <Button variant="ghost" onClick={() => void act("pause", "The announcement is paused")} disabled={busy !== null} busy={busy === "pause"} data-testid="announcement-pause">
            <Pause className="h-4 w-4" aria-hidden /> Pause
          </Button>
        )}
        {campaign?.status === "paused" && can.popupsPublish && (
          <Button variant="ghost" onClick={() => void act("resume", "The announcement is live again")} disabled={busy !== null} busy={busy === "resume"} data-testid="announcement-resume">
            <Play className="h-4 w-4" aria-hidden /> Resume
          </Button>
        )}
        {(campaign?.status === "published" || campaign?.status === "paused") && can.popupsPublish && (
          <Button
            variant="danger"
            onClick={async () => {
              if (!(await confirm({ title: "End the announcement?", description: "Nobody is shown it any more. You can show it again later as a new version.", tone: "danger", confirmLabel: "End it" }))) return;
              void act("end", "The announcement has ended");
            }}
            disabled={busy !== null}
            busy={busy === "end"}
            data-testid="announcement-end"
          >
            <Square className="h-4 w-4" aria-hidden /> End
          </Button>
        )}
        {campaign?.status === "ended" && can.popupsPublish && (
          <Button variant="ghost" onClick={() => void act("redistribute", "The announcement is shown again")} disabled={busy !== null} busy={busy === "redistribute"} data-testid="announcement-again">
            <RefreshCw className="h-4 w-4" aria-hidden /> Show it again
          </Button>
        )}
        {campaign && can.popupsManage && (
          <Link href={`/admin/popups/${campaign.id}`} className="inline-flex min-h-10 items-center gap-1.5 px-2 text-xs font-semibold text-accent hover:underline">
            Advanced settings in Popup Studio <ExternalLink className="h-3.5 w-3.5" aria-hidden />
          </Link>
        )}
      </div>
      {!can.popupsManage && <p className="text-xs text-paper/55">Creating or changing the announcement needs Popup Studio access (popups.manage).</p>}
      {can.popupsManage && !can.popupsPublish && <p className="text-xs text-paper/55">Publishing, pausing or ending it needs the popups.publish permission.</p>}

      {words && can.popupsManage && campaign?.status !== "archived" && (
        <Disclosure summary={campaign ? "Change the words" : "The words it will use"} defaultOpen={!campaign}>
          <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.9fr)]">
            <div className="space-y-3">
              <InvitationEditor title={title} value={words} onChange={setWords} disabled={busy !== null || (campaign !== null && campaign.status !== "draft" && !can.popupsPublish)} idPrefix="announcement" />
              {problem && <p className="text-xs text-danger">{problem}</p>}
              {campaign && (
                <Button
                  size="sm"
                  onClick={() => void run("words", () => adminApi.post<AnnouncementOutcome>(`releases/${detail.id}/announcement`, { activate: false, invitation: words, key: requestKey() }), "The announcement's words are saved")}
                  disabled={busy !== null || Boolean(problem) || (campaign.status !== "draft" && !can.popupsPublish)}
                  busy={busy === "words"}
                  data-testid="announcement-save-words"
                >
                  Save the words
                </Button>
              )}
              {campaign && campaign.status !== "draft" && <p className="text-[0.72rem] text-paper/50">It&apos;s been published: new words reach students who haven&apos;t seen it yet. To show it again to everyone, end it and choose Show it again.</p>}
            </div>
            <InvitationPreview title={title} words={words} />
          </div>
        </Disclosure>
      )}
    </div>
  );
}
