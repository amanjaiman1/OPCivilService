"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Archive, Download, History, RotateCcw, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { useToast } from "@/components/ui/toast";
import { ReasonDialog, When } from "@/components/admin/ui";
import { adminApi } from "@/lib/platform/client";
import { PUBLICATION_KIND_LABEL, STUDIO_AUDIT_LABEL, type StudioAuditAction } from "@/lib/discover/studio";
import type { AnnouncementOutcome, ReleaseDetail } from "@/lib/discover/studio-api";
import { requestKey } from "./common";
import { downloadJson } from "./one-ui";

/* A release's records, wherever they're shown (Creative Studio's
   Publication stage, the release's page): published revisions with their
   downloads and rollback, the complete package for a backup, the history,
   and the two final operations (archive, delete a draft), kept apart from
   everyday controls. */

/** The release as a complete package (a backup): what it describes itself, its announcement's words, and what students read now. */
export async function downloadPackage(detail: Pick<ReleaseDetail, "id" | "key">) {
  const pkg = await adminApi.get<unknown>(`releases/${detail.id}/package`);
  downloadJson(`${detail.key}.discover.json`, pkg);
}

export function RevisionsList({ detail, canPublish, onChanged }: { detail: ReleaseDetail; canPublish: boolean; onChanged: () => void }) {
  const toast = useToast();
  const [rollingBack, setRollingBack] = useState<number | null>(null);
  return (
    <section aria-labelledby="publication-revisions" className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 id="publication-revisions" className="text-sm font-semibold text-paper">
          Published revisions ({detail.revisions.length})
        </h3>
        <span className="flex flex-wrap gap-1">
          <Button size="sm" variant="subtle" onClick={() => void downloadPackage(detail).catch((e: unknown) => toast({ title: "Not downloaded", description: e instanceof Error ? e.message : "", tone: "error" }))} data-testid="release-download-package">
            <Download className="h-3.5 w-3.5" aria-hidden /> Download the complete package
          </Button>
          <Button size="sm" variant="subtle" onClick={() => downloadJson(`${detail.key}-working.json`, detail.working)}>
            <Download className="h-3.5 w-3.5" aria-hidden /> Download the working copy
          </Button>
        </span>
      </div>
      {detail.revisions.length ? (
        <ol className="space-y-2" data-testid="publication-revisions">
          {detail.revisions.map((r) => (
            <li key={r.revision} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line px-3 py-2 text-xs" data-revision={r.revision}>
              <span className="min-w-0">
                <span className="font-semibold text-paper">Revision {r.revision}</span> · {PUBLICATION_KIND_LABEL[r.kind]}
                {r.restoredFrom ? ` of revision ${r.restoredFrom}` : ""}
                {r.revision === detail.currentRevision && <span className="ml-2 rounded-full bg-positive/15 px-2 py-0.5 text-[0.62rem] font-semibold text-positive">What students read</span>}
                <span className="block break-words text-paper/55">
                  <When at={r.createdAt} /> · {r.actorEmail ?? "an account since deleted"} · <span className="font-mono">{r.fingerprint}</span>
                </span>
                {r.reason && <span className="block text-paper/65">“{r.reason}”</span>}
              </span>
              <span className="flex gap-1">
                <Button
                  size="sm"
                  variant="subtle"
                  onClick={() => void adminApi.get<{ manifest: unknown }>(`releases/${detail.id}/revision?n=${r.revision}`).then((x) => downloadJson(`${detail.key}-revision-${r.revision}.json`, x.manifest))}
                  aria-label={`Download revision ${r.revision}`}
                >
                  <Download className="h-3.5 w-3.5" aria-hidden />
                </Button>
                {canPublish && detail.status === "published" && detail.currentRevision !== null && r.revision < detail.currentRevision && (
                  <Button size="sm" variant="ghost" onClick={() => setRollingBack(r.revision)} data-testid={`release-rollback-${r.revision}`}>
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden /> Roll back to this
                  </Button>
                )}
              </span>
            </li>
          ))}
        </ol>
      ) : (
        <p className="text-xs text-paper/55">Nothing published yet.</p>
      )}
      <ReasonDialog
        open={rollingBack !== null}
        onClose={() => setRollingBack(null)}
        title={`Roll back to revision ${rollingBack ?? ""}?`}
        description="Its content becomes what students read again, as a new revision. Nobody is told again, and the working copy is kept."
        label="Why"
        confirmLabel="Roll back"
        onConfirm={async (reason) => {
          await adminApi.post(`releases/${detail.id}/rollback`, { toRevision: rollingBack, expectedVersion: detail.version, reason, key: requestKey() });
          toast({ title: `Revision ${rollingBack}'s content is published again`, tone: "success" });
          onChanged();
        }}
      />
    </section>
  );
}

export function HistoryList({ detail }: { detail: ReleaseDetail }) {
  return (
    <section aria-labelledby="publication-history" className="space-y-2">
      <h3 id="publication-history" className="flex items-center gap-2 text-sm font-semibold text-paper">
        <History className="h-4 w-4 text-paper/50" aria-hidden /> History
      </h3>
      <ol className="space-y-1.5" data-testid="publication-history">
        {detail.history.slice(0, 20).map((h) => (
          <li key={h.id} className="rounded-xl border border-line px-3 py-2 text-xs">
            <span className="font-semibold text-paper">{STUDIO_AUDIT_LABEL[h.action as StudioAuditAction] ?? h.action}</span>
            <span className="text-paper/55">
              {" "}
              · <When at={h.createdAt} /> · {h.actorEmail ?? "an account since deleted"}
            </span>
            {h.reason && <span className="block text-paper/65">“{h.reason}”</span>}
          </li>
        ))}
      </ol>
    </section>
  );
}

/** Archive (final) and delete a never-published draft: the two operations that can't be undone. */
export function FinalActions({ detail, can, onChanged }: { detail: ReleaseDetail; can: { manage: boolean; publish: boolean; popupsPublish: boolean }; onChanged: () => void }) {
  const router = useRouter();
  const toast = useToast();
  const confirm = useConfirm();
  const [archiving, setArchiving] = useState(false);
  const [endIt, setEndIt] = useState(true);
  const [busy, setBusy] = useState(false);
  const title = detail.working.title;
  const neverPublished = detail.currentRevision === null;
  const live = detail.popup && (detail.popup.status === "published" || detail.popup.status === "paused");
  return (
    <div className="space-y-3">
      {detail.status === "published" && can.publish && (
        <div>
          <Button variant="danger" size="sm" onClick={() => setArchiving(true)} disabled={busy} data-testid="release-archive-open">
            <Archive className="h-3.5 w-3.5" aria-hidden /> Archive the release
          </Button>
          <p className="mt-1.5 text-[0.72rem] text-paper/50">Takes it off every student page and /whats-new. Its revisions are kept. This is final.</p>
        </div>
      )}
      {neverPublished && can.manage && (
        <div>
          <Button
            variant="danger"
            size="sm"
            onClick={async () => {
              if (!(await confirm({ title: `Delete the draft “${title}”?`, description: "It was never published, so nothing of it reached anyone.", tone: "danger", confirmLabel: "Delete the draft" }))) return;
              setBusy(true);
              try {
                await adminApi.del(`releases/${detail.id}`);
                toast({ title: "Draft deleted", tone: "success" });
                router.push("/admin/releases");
              } catch (e) {
                toast({ title: "Not deleted", description: e instanceof Error ? e.message : "", tone: "error" });
                setBusy(false);
              }
            }}
            disabled={busy}
            data-testid="release-delete"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden /> Delete the draft
          </Button>
        </div>
      )}
      <ReasonDialog
        open={archiving}
        onClose={() => setArchiving(false)}
        title={`Archive ${title}?`}
        description="It goes from Home, Help, Settings, /discover and /whats-new. Students' progress stays in their own profiles. Its announcement, if live, is no longer shown. This is final: an archived release can't be published again, and no later release can include its pull requests. To hide it for a while, turn Discover off instead."
        label="Why"
        confirmLabel="Archive"
        onConfirm={async (reason) => {
          const out = await adminApi.post<{ announcement?: AnnouncementOutcome | null }>(`releases/${detail.id}/actions`, { action: "archive", expectedVersion: detail.version, reason, key: requestKey(), endAnnouncement: Boolean(live && endIt && can.popupsPublish) });
          toast({
            title: `${title} is archived`,
            description: out.announcement ? (out.announcement.state === "failed" ? `Its announcement couldn't be ended: ${out.announcement.message ?? ""} End it from Popup Studio.` : "Its announcement has ended too.") : undefined,
            tone: out.announcement?.state === "failed" ? "error" : "success",
          });
          onChanged();
        }}
      >
        {live && (
          <label className="flex cursor-pointer items-start gap-2 text-xs leading-relaxed text-paper/75">
            <input type="checkbox" checked={endIt && can.popupsPublish} disabled={!can.popupsPublish} onChange={(e) => setEndIt(e.target.checked)} className="mt-0.5 accent-[rgb(var(--accent))]" data-testid="archive-end-announcement" />
            <span>Also end its announcement in Popup Studio{can.popupsPublish ? "" : " (needs popups.publish)"}. Students aren&apos;t shown it either way; ending it keeps Popup Studio honest.</span>
          </label>
        )}
      </ReasonDialog>
    </div>
  );
}
