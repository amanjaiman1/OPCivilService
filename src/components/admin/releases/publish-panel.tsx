"use client";

import { useEffect, useMemo, useState } from "react";
import { ArrowRight, BookOpenText, CircleCheck, CircleDashed, Globe, HelpCircle, History, Home, Megaphone, RefreshCw, Settings2, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { Field, Input, Textarea } from "@/components/ui/form";
import { Switch } from "@/components/ui/switch";
import { adminApi, ApiError } from "@/lib/platform/client";
import { definesContent } from "@/lib/discover/definitions";
import type { AnnouncementInvitation, DiscoverRelease } from "@/lib/discover/schema";
import { PUBLICATION_KIND_HELP, PUBLICATION_KIND_LABEL, setAnnounced, setAudience, type PublicationKind } from "@/lib/discover/studio";
import type { AnnouncementOutcome, AnnouncementView, PublishAnswer, ReleaseDetail } from "@/lib/discover/studio-api";
import type { ReleaseCheck } from "@/lib/discover/studio-check";
import { cn } from "@/lib/utils";
import { requestKey } from "./common";
import { InvitationEditor, InvitationPreview, invitationFor, invitationProblem } from "./invitation-editor";
import { AnnouncementPill, LinkButton, campaignState } from "./one-ui";

/* "Introduce your new release." The one publication Express Studio and
   Creative Studio share. It says what will happen before it happens:
   where students meet the release, what the public website shows, and the
   announcement, with its words and a preview. Two outcomes: Publish
   release only, or Publish & announce. Underneath they are the same
   checked operations as ever (save, submit for review, publish the exact
   previewed version with the title typed, then Popup Studio's own
   campaign operations), each checked again by the server; they are two
   operations, and if the second doesn't complete the page says so, offers
   to retry only that, and shows what Popup Studio says the campaign is. */

export interface PublishCan {
  manage: boolean;
  publish: boolean;
  popupsManage: boolean;
  popupsPublish: boolean;
}

type Result = { revision: number | null; announce: boolean; announcement: AnnouncementOutcome | null; pending: boolean };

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

function Surface({ icon: Icon, title, children }: { icon: React.ElementType; title: string; children: React.ReactNode }) {
  return (
    <li className="flex items-start gap-3 rounded-xl border border-line px-3 py-2.5">
      <Icon className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden />
      <span className="min-w-0">
        <span className="block text-[0.82rem] font-semibold text-paper">{title}</span>
        <span className="block text-xs leading-relaxed text-paper/60">{children}</span>
      </span>
    </li>
  );
}

/** "Your release is live.": every state as the server reads it now. */
export function PublishedSummary({
  detail,
  result,
  onRetry,
  retrying,
  can,
  onDone,
}: {
  detail: ReleaseDetail;
  result: Result;
  onRetry: () => void;
  retrying: boolean;
  can: PublishCan;
  /** Back to the publication panel, for the next revision. */
  onDone?: () => void;
}) {
  const r = detail.current ?? detail.working;
  const announceState: AnnouncementOutcome["state"] | "pending" = result.pending ? "pending" : result.announcement?.state ?? campaignState(detail.popup);
  const failed = result.announce && result.announcement?.state === "failed";
  const row = (label: string, state: React.ReactNode, note?: React.ReactNode) => (
    <li className="flex flex-wrap items-center justify-between gap-2 py-2.5">
      <span className="text-sm text-paper/80">{label}</span>
      <span className="flex min-w-0 flex-wrap items-center justify-end gap-2 text-right">
        {state}
        {note && <span className="text-xs text-paper/55">{note}</span>}
      </span>
    </li>
  );
  const published = detail.status === "published";
  return (
    <div className="space-y-5 rounded-[1.6rem] border border-positive/30 bg-positive/[0.04] p-5 sm:p-7" data-testid="publish-success">
      <div>
        <span className="grid h-12 w-12 place-items-center rounded-2xl bg-positive/15 text-positive">
          <Sparkles className="h-5 w-5" aria-hidden />
        </span>
        <h3 className="mt-4 font-display text-2xl font-semibold tracking-snugg text-paper">{failed ? "Your release is published." : published ? "Your release is live." : "Checking where it stands…"}</h3>
        <p className="mt-1 text-sm leading-relaxed text-paper/70">
          {failed
            ? "The announcement couldn't be activated. The release itself is published, and nothing else changed."
            : published
              ? `Students can explore ${r.title} now${result.announce && announceState === "active" ? ", and the announcement is on its way to those who haven't." : "."}`
              : "Reading the release's state from the server."}
        </p>
      </div>
      <ul className="divide-y divide-line rounded-2xl border border-line bg-card px-4" data-testid="publish-states">
        {row("Discover", published ? <span className="rounded-full bg-positive/15 px-2.5 py-0.5 text-[0.7rem] font-semibold text-positive">Published</span> : <span className="text-xs text-paper/60">{detail.status}</span>, detail.currentRevision ? `revision ${detail.currentRevision}` : null)}
        {row("Student entry points", r.availability.students ? <span className="rounded-full bg-positive/15 px-2.5 py-0.5 text-[0.7rem] font-semibold text-positive">Published</span> : <span className="rounded-full bg-paper/[0.06] px-2.5 py-0.5 text-[0.7rem] font-semibold text-paper/65">Not enabled</span>, r.availability.students ? "Home, Help & feedback, Settings" : null)}
        {row("Public website", r.availability.public ? <span className="rounded-full bg-positive/15 px-2.5 py-0.5 text-[0.7rem] font-semibold text-positive">Published</span> : <span className="rounded-full bg-paper/[0.06] px-2.5 py-0.5 text-[0.7rem] font-semibold text-paper/65">Not enabled</span>, r.availability.public ? "/whats-new" : null)}
        {row("Announcement", <AnnouncementPill state={announceState} testId="publish-announcement-state" />, result.announce ? null : announceState === "none" ? "not sent" : null)}
        {row("Release history", <span className="rounded-full bg-positive/15 px-2.5 py-0.5 text-[0.7rem] font-semibold text-positive">Listed</span>, "Settings › Product updates")}
      </ul>
      {failed && (
        <div className="space-y-2 rounded-2xl border border-danger/30 bg-danger/[0.05] p-4" role="alert" data-testid="publish-partial">
          <p className="text-sm font-semibold text-paper">Your release is published. The announcement couldn&apos;t be activated.</p>
          <p className="text-xs leading-relaxed text-paper/70">{result.announcement?.message}</p>
          {can.popupsManage && (
            <Button size="sm" onClick={onRetry} busy={retrying} data-testid="publish-retry-announcement">
              <RefreshCw className="h-3.5 w-3.5" aria-hidden /> Retry announcement
            </Button>
          )}
          <p className="text-[0.72rem] text-paper/55">Retrying runs only the announcement: the release isn&apos;t published again, and an existing campaign is used, never a second one.</p>
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        <LinkButton href={`/discover/${r.slug}`} variant="primary" external testId="publish-view">
          View release <ArrowRight className="h-4 w-4" aria-hidden />
        </LinkButton>
        <LinkButton href={`/admin/releases/${detail.id}?view=manage#announcement`} testId="publish-manage-announcement">
          <Megaphone className="h-4 w-4" aria-hidden /> Manage announcement
        </LinkButton>
        <LinkButton href="/admin/releases" variant="subtle" testId="publish-return">
          Return to Release Studio
        </LinkButton>
        {onDone && (
          <button type="button" onClick={onDone} className="min-h-10 px-2 text-xs font-semibold text-paper/60 hover:text-paper" data-testid="publish-done">
            Done
          </button>
        )}
      </div>
    </div>
  );
}

export function PublishPanel({
  detail,
  draft,
  setDraft,
  editable,
  dirty,
  flush,
  check,
  kinds,
  previewed,
  can,
  onPreview,
  onChanged,
  showSubmit = false,
}: {
  detail: ReleaseDetail;
  draft: DiscoverRelease;
  setDraft: (f: (d: DiscoverRelease) => DiscoverRelease) => void;
  editable: boolean;
  dirty: boolean;
  flush: () => Promise<number | null>;
  check: ReleaseCheck | null;
  kinds: PublicationKind[];
  previewed: string | null;
  can: PublishCan;
  onPreview: () => void;
  onChanged: () => void;
  /** Creative Studio has its own Submit for review; Express Studio submits on the way to publishing. */
  showSubmit?: boolean;
}) {
  const [confirming, setConfirming] = useState<null | { announce: boolean }>(null);
  const [kind, setKind] = useState<PublicationKind>(kinds[0] ?? "release");
  const [typed, setTyped] = useState("");
  const [why, setWhy] = useState("");
  const [facts, setFacts] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [retrying, setRetrying] = useState(false);
  const title = draft.title;
  const announceable = draft.kind === "major";
  const [announce, setAnnounce] = useState(announceable && draft.announcement.enabled && !detail.popup);
  const [words, setWords] = useState<Required<AnnouncementInvitation>>(() => invitationFor(title, draft.announcement.invitation));
  useEffect(() => setKind(kinds[0] ?? "release"), [kinds]);

  const fingerprint = check?.fingerprint ?? null;
  const passes = Boolean(check?.ok);
  const isPreviewed = Boolean(fingerprint && previewed === fingerprint);
  const inReview = detail.workingState === "review";
  const describes = definesContent(draft);
  const publicFeatures = useMemo(() => (check?.availability ?? []).filter((r) => r.chapter && r.publicSafe), [check]);
  const wordsProblem = announce ? invitationProblem(words) : null;
  const readyToPublish = passes && isPreviewed && !busy && (!describes || facts);

  // The words are the release's own while it's a draft: they're kept with it (not what students read, so no new preview).
  const changeWords = (next: Required<AnnouncementInvitation>) => {
    setWords(next);
    if (editable) setDraft((d) => ({ ...d, announcement: { ...d.announcement, invitation: next } }));
  };

  async function settle(announced: boolean) {
    // An answer that was lost: what the server holds decides.
    const fresh = await adminApi.get<ReleaseDetail>(`releases/${detail.id}`).catch(() => null);
    const view = announced && fresh?.status === "published" ? await adminApi.get<AnnouncementView>(`releases/${detail.id}/announcement`).catch(() => null) : null;
    return { fresh, view };
  }

  async function publish() {
    if (!confirming || !fingerprint) return;
    const withAnnouncement = confirming.announce;
    setBusy(true);
    setError(null);
    const before = detail.currentRevision;
    try {
      let version = await flush();
      if (version === null) throw new Error("Your changes couldn't be saved, so nothing was published. Nothing is lost: try again.");
      const fresh = await adminApi.get<ReleaseDetail>(`releases/${detail.id}`);
      version = fresh.version;
      if (fresh.workingState === "draft") {
        const submitted = await adminApi.post<{ version: number }>(`releases/${detail.id}/actions`, { action: "submit", expectedVersion: version, key: requestKey() });
        version = submitted.version;
      }
      const answer = await adminApi.post<PublishAnswer>(`releases/${detail.id}/publish`, {
        kind,
        fingerprint,
        expectedVersion: version,
        confirm: typed,
        reason: why || undefined,
        key: requestKey(),
        factsConfirmed: describes ? facts : undefined,
        ...(withAnnouncement ? { announce: { invitation: words, key: requestKey() } } : {}),
      });
      setResult({ revision: answer.currentRevision, announce: withAnnouncement, announcement: answer.announcement, pending: false });
      setConfirming(null);
      onChanged();
    } catch (e) {
      const status = e instanceof ApiError ? e.status : 0;
      // A refusal (400, 403, 409) is an answer: nothing was published. Anything else may have published; look.
      if (status >= 400 && status < 500) {
        setError(e instanceof Error ? e.message : "It wasn't published.");
      } else {
        const { fresh, view } = await settle(withAnnouncement);
        if (fresh && fresh.currentRevision !== before && fresh.status === "published") {
          setResult({ revision: fresh.currentRevision, announce: withAnnouncement, announcement: view ? { state: view.campaign ? campaignState(view.campaign) : "none", campaign: view.campaign, failed: null, message: null } : null, pending: false });
          setConfirming(null);
          onChanged();
        } else {
          setError(e instanceof Error ? `${e.message} It wasn't published: check the release, then try again.` : "It wasn't published.");
        }
      }
    } finally {
      setBusy(false);
    }
  }

  async function retry() {
    setRetrying(true);
    try {
      const out = await adminApi.post<AnnouncementOutcome>(`releases/${detail.id}/announcement`, { activate: true, invitation: words, key: requestKey() });
      setResult((r) => (r ? { ...r, announcement: out } : r));
    } catch (e) {
      const { view } = await settle(true);
      setResult((r) => (r ? { ...r, announcement: { state: view?.campaign && campaignState(view.campaign) === "active" ? "active" : "failed", campaign: view?.campaign ?? null, failed: "activate", message: e instanceof Error ? e.message : "It still couldn't be activated." } } : r));
    } finally {
      setRetrying(false);
      onChanged();
    }
  }

  if (result) return <PublishedSummary detail={detail} result={result} onRetry={() => void retry()} retrying={retrying} can={can} onDone={() => setResult(null)} />;

  return (
    <section className="space-y-6" aria-labelledby="publish-title" data-testid="publish-panel">
      <div>
        <p className="eyebrow">Publish</p>
        <h3 id="publish-title" className="mt-1 font-display text-2xl font-semibold tracking-snugg text-paper sm:text-[1.7rem]">
          Introduce your new release.
        </h3>
        <p className="mt-1 text-sm leading-relaxed text-paper/65">Here&apos;s exactly what happens when you publish {detail.currentRevision ? `revision ${detail.currentRevision + 1} of ${title}` : title}.</p>
      </div>

      <ul className="space-y-1.5" data-testid="publication-checklist">
        <Check ok={!dirty}>Every change is saved</Check>
        <Check ok={passes}>It passes every check{check?.issues.length ? ` (${check.issues.length} to fix)` : ""}</Check>
        <Check ok={isPreviewed}>
          Previewed exactly as it is now{" "}
          {!isPreviewed && passes && (
            <button type="button" onClick={onPreview} className="font-semibold text-accent hover:underline" data-testid="publish-open-preview">
              Open the preview
            </button>
          )}
        </Check>
        <Check ok={inReview || (!showSubmit && can.publish)}>{inReview ? "In review" : !showSubmit && can.publish ? "Sent for review as it's published" : "Submitted for review"}</Check>
      </ul>

      <div className="grid gap-4 xl:grid-cols-2">
        <div className="space-y-3">
          <p className="text-sm font-semibold text-paper">Where students meet it</p>
          {draft.availability.students ? (
            <ul className="space-y-2" data-testid="publish-surfaces">
              <Surface icon={Home} title="Home">A card invites them to explore, then to continue, then to revisit.</Surface>
              <Surface icon={BookOpenText} title="Discover">The release itself, chapter by chapter, with its samples.</Surface>
              <Surface icon={HelpCircle} title="Help & feedback">What&apos;s new in DoOrDie, at the top.</Surface>
              <Surface icon={Settings2} title="Settings">Product updates lists it.</Surface>
              <Surface icon={History} title="Release history">Earlier releases stay there, newest first.</Surface>
            </ul>
          ) : (
            <p className="text-xs text-paper/60">Signed-in students won&apos;t see it: it&apos;s off for students in Availability{draft.availability.demo ? " (the demo shows it)" : ""}.</p>
          )}
          {draft.availability.demo && draft.availability.students && <p className="text-xs text-paper/55">The demo shows it too, on its sample account.</p>}
        </div>

        <div className="space-y-3">
          <div className="flex items-start justify-between gap-3 rounded-2xl border border-line bg-card p-4">
            <span className="min-w-0">
              <span className="flex items-center gap-2 text-sm font-semibold text-paper">
                <Globe className="h-4 w-4 text-accent" aria-hidden /> Show on the public website
              </span>
              <span className="mt-1 block text-xs leading-relaxed text-paper/60">
                {draft.availability.public
                  ? publicFeatures.length
                    ? `/whats-new shows only what's safe for anyone to read: ${publicFeatures.length} improvement${publicFeatures.length === 1 ? "" : "s"}, with links to public pages.`
                    : "Nothing in a chapter is marked safe for the public, so /whats-new would have nothing to show."
                  : "/whats-new won't list this release."}
                {!editable && " To change it, return the release to draft."}
              </span>
            </span>
            <Switch label="Show on the public website" checked={draft.availability.public} onChange={(v) => setDraft((d) => setAudience(d, { public: v }))} disabled={!editable || busy} />
          </div>
          {publicFeatures.length > 0 && draft.availability.public && (
            <ul className="flex flex-wrap gap-1.5" aria-label="What the public page shows">
              {publicFeatures.map((f) => (
                <li key={f.feature} className="rounded-full border border-line px-2.5 py-0.5 text-[0.7rem] text-paper/70">
                  {f.name}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <div className="space-y-4 rounded-2xl border border-line bg-card p-4 sm:p-5" data-testid="publish-announcement">
        <div className="flex items-start justify-between gap-3">
          <span className="min-w-0">
            <span className="flex items-center gap-2 text-sm font-semibold text-paper">
              <Megaphone className="h-4 w-4 text-accent" aria-hidden /> Announce this release to students
            </span>
            <span className="mt-1 block text-xs leading-relaxed text-paper/60">
              {!announceable
                ? "A minor release isn't announced by itself. Students meet it on Home and in Settings."
                : detail.popup && detail.popup.status !== "archived"
                  ? "It already has an announcement. Manage it after publishing, from the release's page."
                  : !can.popupsManage
                    ? "Announcing needs Popup Studio access (popups.manage)."
                    : "Once, at a quiet moment, only to students who haven't explored it. Never during Focus, Echo, writing or another dialog."}
            </span>
          </span>
          <Switch
            label="Announce this release to students"
            checked={announce}
            onChange={(v) => {
              setAnnounce(v);
              if (v && editable && !draft.announcement.enabled) setDraft((d) => setAnnounced(d, true));
            }}
            disabled={!announceable || busy || !can.popupsManage || Boolean(detail.popup && detail.popup.status !== "archived")}
          />
        </div>
        {announce && (
          <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.9fr)]">
            <div className="space-y-2">
              <InvitationEditor title={title} value={words} onChange={changeWords} disabled={busy} idPrefix="publish-invitation" />
              {wordsProblem && <p className="text-xs text-danger">{wordsProblem}</p>}
              {!can.popupsPublish && <p className="text-xs text-paper/55">You can prepare it; publishing it needs the popups.publish permission, so it will wait as a draft.</p>}
            </div>
            <InvitationPreview title={title} words={words} />
          </div>
        )}
      </div>

      {describes && (
        <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-warning/35 bg-warning/[0.05] px-4 py-3">
          <input type="checkbox" checked={facts} onChange={(e) => setFacts(e.target.checked)} className="mt-1 accent-[rgb(var(--accent))]" data-testid="publish-facts" />
          <span className="text-xs leading-relaxed text-paper/80">
            <b className="text-paper">I&apos;ve checked that every improvement this release describes is merged and live in DoOrDie.</b> Its words were prepared outside DoOrDie, and nothing here has compared them with the code.
          </span>
        </label>
      )}

      <div className="flex flex-wrap items-center gap-2 border-t border-line pt-4">
        {can.publish && showSubmit && !inReview ? (
          // Creative Studio keeps its two deliberate steps: review first (above), then publish.
          <p className="text-xs leading-relaxed text-paper/60" data-testid="publish-needs-review">
            Submit it for review above; then publish it here.
          </p>
        ) : can.publish ? (
          <>
            <Button
              variant={announce ? "ghost" : "primary"}
              onClick={() => {
                setTyped("");
                setWhy("");
                setError(null);
                setConfirming({ announce: false });
              }}
              disabled={!readyToPublish || dirty}
              data-testid="release-publish-open"
            >
              Publish release only
            </Button>
            {announceable && (
              <Button
                variant={announce ? "primary" : "ghost"}
                onClick={() => {
                  setTyped("");
                  setWhy("");
                  setError(null);
                  setConfirming({ announce: true });
                }}
                disabled={!readyToPublish || dirty || !announce || Boolean(wordsProblem) || !can.popupsManage}
                data-testid="release-publish-announce"
              >
                <Megaphone className="h-4 w-4" aria-hidden /> Publish &amp; announce
              </Button>
            )}
          </>
        ) : (
          <p className="text-xs leading-relaxed text-paper/60">
            {inReview ? "It's waiting for someone who can publish (a Super Admin)." : showSubmit ? "Submit it for review above; a Super Admin publishes it." : "Publishing needs the releases.publish permission (a Super Admin)."}
          </p>
        )}
        {!isPreviewed && passes && <span className="text-xs text-paper/55">Preview it first: publishing names exactly what you saw.</span>}
        {describes && !facts && isPreviewed && <span className="text-xs text-paper/55">Confirm the facts above first.</span>}
      </div>
      {error && !confirming && (
        <p role="alert" className="text-xs text-danger" data-testid="publication-error">
          {error}
        </p>
      )}

      <Modal
        open={confirming !== null}
        onClose={() => !busy && setConfirming(null)}
        title={confirming?.announce ? `Publish & announce ${title}` : `Publish ${title}`}
        description={
          confirming?.announce
            ? "Students can explore it as soon as it's published. Then the announcement is made live in Popup Studio: two steps, and you'll see how each went."
            : "Students can explore it as soon as it's published. Nothing is announced."
        }
        className="sm:max-w-lg"
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirming(null)} disabled={busy}>
              Cancel
            </Button>
            <Button onClick={() => void publish()} busy={busy} disabled={typed.trim().toLowerCase() !== title.trim().toLowerCase()} data-testid="release-publish-confirm">
              {confirming?.announce ? "Publish and announce now" : "Publish now"}
            </Button>
          </>
        }
      >
        <div className="space-y-4" data-testid="release-publish-dialog">
          {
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
              {detail.currentRevision !== null && kinds.length === 1 && <p className="text-[0.72rem] text-paper/55">Chapters, features or the gallery changed, so this can&apos;t be a correction.</p>}
            </fieldset>
          }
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
    </section>
  );
}
