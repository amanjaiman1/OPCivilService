"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Archive, CircleCheck, CircleDashed, Download, History, Megaphone, RotateCcw, Send, Trash2, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { Field, Input, Textarea } from "@/components/ui/form";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { useToast } from "@/components/ui/toast";
import { ReasonDialog, When } from "@/components/admin/ui";
import { adminApi } from "@/lib/platform/client";
import { PUBLICATION_KIND_HELP, PUBLICATION_KIND_LABEL, STUDIO_AUDIT_LABEL, STUDIO_STAGES, type PublicationKind, type StudioAuditAction } from "@/lib/discover/studio";
import type { ReleaseDetail } from "@/lib/discover/studio-api";
import type { ReleaseCheck } from "@/lib/discover/studio-check";
import { cn } from "@/lib/utils";
import { requestKey } from "./common";
import { StageHead, StageIssueList } from "./fields";

/* Stage 06: a last look, then publishing on purpose. Publishing needs a
   release in review, every check passing, the preview of exactly what is
   saved, the kind of publication, and the release's title typed to
   confirm; the server checks all of it again. Publishing never sends an
   announcement: that is a Popup Studio draft made from the published
   release, reviewed and published there. */

const stage = STUDIO_STAGES[5];

function download(name: string, value: unknown) {
  const blob = new Blob([`${JSON.stringify(value, null, 2)}\n`], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function Check({ ok, children }: { ok: boolean; children: React.ReactNode }) {
  return (
    <li className="flex items-start gap-2 text-xs">
      {ok ? <CircleCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-positive" aria-hidden /> : <CircleDashed className="mt-0.5 h-3.5 w-3.5 shrink-0 text-paper/40" aria-hidden />}
      <span className={ok ? "text-paper/80" : "text-paper/60"}>
        {children}
        <span className="sr-only">{ok ? " (done)" : " (not yet)"}</span>
      </span>
    </li>
  );
}

export function PublicationStage({
  detail,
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
  check: ReleaseCheck | null;
  kinds: PublicationKind[];
  dirty: boolean;
  /** The fingerprint the owner last previewed, if any. */
  previewed: string | null;
  can: { manage: boolean; publish: boolean; popups: boolean };
  flush: () => Promise<number | null>;
  onChanged: () => void;
  onPreview: () => void;
}) {
  const router = useRouter();
  const toast = useToast();
  const confirm = useConfirm();
  const [busy, setBusy] = useState<string | null>(null);
  const [publishing, setPublishing] = useState(false);
  const [kind, setKind] = useState<PublicationKind>(kinds[0] ?? "release");
  const [typed, setTyped] = useState("");
  const [why, setWhy] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [archiving, setArchiving] = useState(false);
  const [rollingBack, setRollingBack] = useState<number | null>(null);

  const passes = Boolean(check?.ok);
  const fingerprint = check?.fingerprint ?? null;
  const isPreviewed = Boolean(fingerprint && previewed === fingerprint);
  const inReview = detail.workingState === "review";
  const neverPublished = detail.currentRevision === null;
  const title = detail.working.title;

  async function run(label: string, work: () => Promise<unknown>, done: string) {
    setBusy(label);
    setError(null);
    try {
      await work();
      toast({ title: done, tone: "success" });
      onChanged();
    } catch (e) {
      const message = e instanceof Error ? e.message : "That didn't work.";
      setError(message);
      toast({ title: "Not done", description: message, tone: "error" });
    } finally {
      setBusy(null);
    }
  }

  const act = (action: "submit" | "return") =>
    run(
      action,
      async () => {
        const version = await flush();
        if (version === null) throw new Error("Save the changes first: they couldn't be saved.");
        await adminApi.post(`releases/${detail.id}/actions`, { action, expectedVersion: version, key: requestKey() });
      },
      action === "submit" ? "Submitted for review" : "Back to draft",
    );

  async function publish() {
    if (!fingerprint) return;
    setBusy("publish");
    setError(null);
    try {
      await adminApi.post(`releases/${detail.id}/publish`, { kind, fingerprint, expectedVersion: detail.version, confirm: typed, reason: why || undefined, key: requestKey() });
      setPublishing(false);
      toast({ title: `${title} is published`, description: "Students see it now where Discover is live. No announcement was sent.", tone: "success" });
      onChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : "It wasn't published.");
    } finally {
      setBusy(null);
    }
  }

  const issues = check?.issues ?? [];
  return (
    <section className="space-y-5" aria-labelledby="stage-publication-title" data-testid="stage-publication">
      <StageHead id="stage-publication-title" number={stage.number} title={stage.title} purpose={stage.purpose} />
      <StageIssueList issues={issues} stage="publication" />

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="space-y-3 rounded-2xl border border-line bg-card p-4 shadow-soft">
          <p className="text-sm font-semibold text-paper">{neverPublished ? "Before it's published" : `Revision ${(detail.currentRevision ?? 0) + 1}, before it's published`}</p>
          <ul className="space-y-1.5" data-testid="publication-checklist">
            <Check ok={!dirty}>Every change is saved</Check>
            <Check ok={passes}>Every stage passes its checks{issues.length ? ` (${issues.length} to fix)` : ""}</Check>
            <Check ok={isPreviewed}>
              Previewed as it is now{" "}
              {!isPreviewed && passes && (
                <button type="button" onClick={onPreview} className="font-semibold text-accent hover:underline">
                  Open the preview
                </button>
              )}
            </Check>
            <Check ok={inReview}>In review</Check>
          </ul>
          <div className="flex flex-wrap gap-2 pt-1">
            {!inReview && detail.status !== "archived" && can.manage && (
              <Button onClick={() => void act("submit")} disabled={!passes || busy !== null} busy={busy === "submit"} data-testid="release-submit">
                <Send className="h-4 w-4" aria-hidden /> Submit for review
              </Button>
            )}
            {inReview && can.manage && (
              <Button variant="ghost" onClick={() => void act("return")} disabled={busy !== null} busy={busy === "return"} data-testid="release-return">
                <Undo2 className="h-4 w-4" aria-hidden /> Return to draft
              </Button>
            )}
            {inReview &&
              (can.publish ? (
                <Button
                  onClick={() => {
                    setKind(kinds[0] ?? "release");
                    setTyped("");
                    setWhy("");
                    setError(null);
                    setPublishing(true);
                  }}
                  disabled={!passes || !isPreviewed || dirty || busy !== null}
                  data-testid="release-publish-open"
                >
                  Publish…
                </Button>
              ) : (
                <p className="text-xs leading-relaxed text-paper/60">Publishing needs the releases.publish permission (Super Admin). It&apos;s ready for them.</p>
              ))}
          </div>
          {error && !publishing && (
            <p role="alert" className="text-xs text-danger" data-testid="publication-error">
              {error}
            </p>
          )}
        </div>

        <div className="space-y-3 rounded-2xl border border-line bg-card p-4 shadow-soft">
          <p className="flex items-center gap-2 text-sm font-semibold text-paper">
            <Megaphone className="h-4 w-4 text-accent" aria-hidden /> Announcement
          </p>
          {detail.popup ? (
            <p className="text-xs leading-relaxed text-paper/70" data-testid="release-announcement">
              <Link href={`/admin/popups/${detail.popup.id}`} className="font-semibold text-accent hover:underline">
                {detail.popup.name}
              </Link>{" "}
              is {detail.popup.state} in Popup Studio. Review and publish it there; it shows once, at the start of a visit, to students who haven&apos;t explored the release.
            </p>
          ) : detail.status === "published" ? (
            <>
              <p className="text-xs leading-relaxed text-paper/65">
                {detail.working.kind === "major" && detail.working.announcement.enabled
                  ? "Create the “A lot has changed.” campaign as a Popup Studio draft, linked to this release. Nothing is sent until it's published there."
                  : "This release isn't announced (a minor release, or announcements are off in Availability)."}
              </p>
              {detail.working.kind === "major" && detail.working.announcement.enabled && (
                <Button
                  variant="ghost"
                  onClick={() => void run("announce", () => adminApi.post(`releases/${detail.id}/announcement`, { expectedVersion: detail.version }), "Announcement drafted in Popup Studio")}
                  disabled={!can.manage || !can.popups || busy !== null}
                  busy={busy === "announce"}
                  data-testid="release-announce"
                >
                  <Megaphone className="h-4 w-4" aria-hidden /> Create the announcement
                </Button>
              )}
              {!can.popups && <p className="text-xs text-paper/55">Creating it also needs Popup Studio (popups.manage).</p>}
            </>
          ) : (
            <p className="text-xs leading-relaxed text-paper/60">Once the release is published, its announcement can be created here as a Popup Studio draft. Publishing the release never sends one.</p>
          )}
          {detail.status === "published" && can.publish && (
            <div className="border-t border-line pt-3">
              <Button variant="danger" size="sm" onClick={() => setArchiving(true)} disabled={busy !== null} data-testid="release-archive-open">
                <Archive className="h-3.5 w-3.5" aria-hidden /> Archive the release
              </Button>
              <p className="mt-1.5 text-[0.72rem] text-paper/50">Takes it off every student page and /whats-new. Its revisions are kept.</p>
            </div>
          )}
          {neverPublished && can.manage && (
            <div className="border-t border-line pt-3">
              <Button
                variant="danger"
                size="sm"
                onClick={async () => {
                  if (!(await confirm({ title: `Delete the draft “${title}”?`, description: "It was never published, so nothing of it reached anyone.", tone: "danger", confirmLabel: "Delete the draft" }))) return;
                  await run("delete", () => adminApi.del(`releases/${detail.id}`), "Draft deleted");
                  router.push("/admin/releases");
                }}
                disabled={busy !== null}
                data-testid="release-delete"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden /> Delete the draft
              </Button>
            </div>
          )}
        </div>
      </div>

      <section aria-labelledby="publication-revisions" className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 id="publication-revisions" className="text-sm font-semibold text-paper">
            Published revisions ({detail.revisions.length})
          </h3>
          <Button size="sm" variant="subtle" onClick={() => download(`${detail.key}-working.json`, detail.working)}>
            <Download className="h-3.5 w-3.5" aria-hidden /> Download the working copy
          </Button>
        </div>
        {detail.revisions.length ? (
          <ol className="space-y-2" data-testid="publication-revisions">
            {detail.revisions.map((r) => (
              <li key={r.revision} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line px-3 py-2 text-xs" data-revision={r.revision}>
                <span className="min-w-0">
                  <span className="font-semibold text-paper">Revision {r.revision}</span> · {PUBLICATION_KIND_LABEL[r.kind]}
                  {r.restoredFrom ? ` of revision ${r.restoredFrom}` : ""}
                  {r.revision === detail.currentRevision && <span className="ml-2 rounded-full bg-positive/15 px-2 py-0.5 text-[0.62rem] font-semibold text-positive">What students read</span>}
                  <span className="block text-paper/55">
                    <When at={r.createdAt} /> · {r.actorEmail ?? "an account since deleted"} · <span className="font-mono">{r.fingerprint}</span>
                  </span>
                  {r.reason && <span className="block text-paper/65">“{r.reason}”</span>}
                </span>
                <span className="flex gap-1">
                  <Button
                    size="sm"
                    variant="subtle"
                    onClick={() => void adminApi.get<{ manifest: unknown }>(`releases/${detail.id}/revision?n=${r.revision}`).then((x) => download(`${detail.key}-revision-${r.revision}.json`, x.manifest))}
                    aria-label={`Download revision ${r.revision}`}
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden />
                  </Button>
                  {can.publish && detail.status === "published" && detail.currentRevision !== null && r.revision < detail.currentRevision && (
                    <Button size="sm" variant="ghost" onClick={() => setRollingBack(r.revision)} disabled={busy !== null} data-testid={`release-rollback-${r.revision}`}>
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
      </section>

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

      <Modal
        open={publishing}
        onClose={() => busy === null && setPublishing(false)}
        title={`Publish ${title}`}
        description="Students read it as soon as it's published, where Discover is live. Nothing is announced: the announcement is a separate Popup Studio campaign."
        className="sm:max-w-lg"
        footer={
          <>
            <Button variant="ghost" onClick={() => setPublishing(false)} disabled={busy !== null}>
              Cancel
            </Button>
            <Button onClick={() => void publish()} busy={busy === "publish"} disabled={typed.trim().toLowerCase() !== title.trim().toLowerCase()} data-testid="release-publish-confirm">
              Publish now
            </Button>
          </>
        }
      >
        <div className="space-y-4" data-testid="release-publish-dialog">
          <fieldset className="space-y-2">
            <legend className="text-xs font-semibold text-paper/80">How it&apos;s published</legend>
            {(kinds.length ? kinds : (["release"] as PublicationKind[])).map((k) => (
              <label key={k} className={cn("flex cursor-pointer items-start gap-3 rounded-2xl border border-line px-3.5 py-3", kind === k && "border-accent/50 bg-accent/[0.05]")}>
                <input type="radio" name="kind" value={k} checked={kind === k} onChange={() => setKind(k)} className="mt-1 accent-[rgb(var(--accent))]" />
                <span>
                  <span className="block text-sm font-semibold text-paper">{PUBLICATION_KIND_LABEL[k]}</span>
                  <span className="block text-xs leading-relaxed text-paper/60">{PUBLICATION_KIND_HELP[k]}</span>
                </span>
              </label>
            ))}
            {!neverPublished && kinds.length === 1 && <p className="text-[0.72rem] text-paper/55">Chapters, features or the gallery changed, so this can&apos;t be a correction.</p>}
          </fieldset>
          <Field label="Note for the history (optional)">
            <Textarea value={why} onChange={(e) => setWhy(e.target.value.slice(0, 500))} rows={2} />
          </Field>
          <Field label={`Type the title, “${title}”, to confirm`}>
            <Input value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" data-testid="release-publish-title" data-autofocus />
          </Field>
          <p className="text-[0.72rem] text-paper/50">
            It publishes exactly what you previewed (fingerprint <span className="font-mono">{fingerprint}</span>). If anyone changed it since, nothing is published.
          </p>
          {error && (
            <p role="alert" className="rounded-xl border border-danger/30 bg-danger/[0.06] px-3 py-2 text-xs text-danger" data-testid="release-publish-error">
              {error}
            </p>
          )}
        </div>
      </Modal>

      <ReasonDialog
        open={archiving}
        onClose={() => setArchiving(false)}
        title={`Archive ${title}?`}
        description="It goes from Home, Help, Settings, /discover and /whats-new. Students' progress stays in their own profiles. Its announcement, if live, is no longer shown. This is final: an archived release can't be published again, and no later release can include its pull requests. To hide it for a while, turn Discover off instead."
        label="Why"
        confirmLabel="Archive"
        onConfirm={async (reason) => {
          await adminApi.post(`releases/${detail.id}/actions`, { action: "archive", expectedVersion: detail.version, reason, key: requestKey() });
          toast({ title: `${title} is archived`, tone: "success" });
          onChanged();
        }}
      />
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
