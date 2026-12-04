"use client";

import { RELEASE_CATEGORY_LABEL, type DiscoverRelease, type ReleaseCategory } from "@/lib/discover/schema";
import { STUDIO_STAGES, editIdentity } from "@/lib/discover/studio";
import type { ReleaseDetail, ReleaseReference } from "@/lib/discover/studio-api";
import { prRange } from "./common";
import { Fact, SelectField, StageHead, StageIssueList, TextField, issuesAt, type StageIssues } from "./fields";

/* Stage 01: what the release is called, what kind it is, what it covers
   and what came before it. The source range comes from the release tools
   (npm run discover:intel) and isn't edited here: a published release's
   range can't be taken by a later one, and pull requests merged after a
   release's target belong to the next release. Release Studio never
   changes the app's own version number. */

const stage = STUDIO_STAGES[0];

export function IdentityStage({
  draft,
  setDraft,
  editable,
  issues,
  detail,
  reference,
}: {
  draft: DiscoverRelease;
  setDraft: (f: (d: DiscoverRelease) => DiscoverRelease) => void;
  editable: boolean;
  issues: StageIssues;
  detail: ReleaseDetail;
  reference: ReleaseReference;
}) {
  const limits = reference.limits;
  const edit = (patch: Parameters<typeof editIdentity>[1]) => setDraft((d) => editIdentity(d, patch));
  const previous = detail.others.filter((o) => o.status === "published" || o.status === "archived");
  const s = draft.source;
  const pastBoundary = draft.id === "the-next-chapter" && s.lastPr !== reference.boundary.lastPr;
  return (
    <section className="space-y-5" aria-labelledby="stage-identity-title" data-testid="stage-identity">
      <StageHead id="stage-identity-title" number={stage.number} title={stage.title} purpose={stage.purpose} />
      <StageIssueList issues={issues} stage="identity" />
      <div className="grid gap-4 md:grid-cols-2">
        <TextField label="Release name (only the team sees it)" value={draft.name ?? ""} max={limits.featureName} onChange={(v) => edit({ name: v })} disabled={!editable} issues={issuesAt(issues, "release.name")} testId="identity-name" hint="How the team refers to it: “December 2026 release”." />
        <TextField label="Campaign title" value={draft.title} max={limits.title} onChange={(v) => edit({ title: v })} disabled={!editable} issues={issuesAt(issues, "release.title")} testId="identity-title" hint="What students read: “The Next Chapter”." />
        <TextField label="Subtitle" value={draft.subtitle} max={limits.subtitle} onChange={(v) => edit({ subtitle: v })} disabled={!editable} issues={issuesAt(issues, "release.subtitle")} testId="identity-subtitle" />
        <SelectField<ReleaseCategory>
          label="Category"
          value={draft.category ?? (draft.kind === "major" ? "major-release" : "feature-update")}
          options={Object.entries(RELEASE_CATEGORY_LABEL).map(([value, label]) => ({ value: value as ReleaseCategory, label }))}
          onChange={(category) => edit({ category })}
          disabled={!editable}
          testId="identity-category"
          hint="Only a major release opens with a welcome and may be announced."
        />
        <div className="md:col-span-2">
          <TextField label="Summary" value={draft.summary} max={limits.summary} onChange={(v) => edit({ summary: v })} multiline rows={3} disabled={!editable} issues={issuesAt(issues, "release.summary")} testId="identity-summary" />
        </div>
        <SelectField<string>
          label="Previous release"
          value={draft.previousReleaseId ?? ""}
          options={[{ value: "", label: "None: the first release" }, ...previous.map((o) => ({ value: o.key, label: `${o.key} (${prRange(o.firstPr, o.lastPr)})` }))]}
          onChange={(v) => edit({ previousReleaseId: v || null })}
          disabled={!editable}
          testId="identity-previous"
          hint={issuesAt(issues, "release.previousReleaseId")[0]?.message ?? "History reads from one release to the next."}
        />
      </div>

      <div className="rounded-2xl border border-line bg-paper/[0.02] p-4">
        <p className="text-xs font-semibold text-paper/80">What it covers</p>
        <dl className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <Fact label="Release id and address">
            {draft.id} · /discover/{draft.slug}
          </Fact>
          <Fact label="Pull requests">
            {prRange(s.firstPr, s.lastPr)} · {s.includedPrs.length} included, {s.excludedPrs.length} left out
          </Fact>
          <Fact label="Repository">{s.repository}</Fact>
          <Fact label="Baseline commit" mono>
            {s.baseCommit.slice(0, 12)}
          </Fact>
          <Fact label="Target commit" mono>
            {s.targetCommit.slice(0, 12)}
          </Fact>
          <Fact label="Audited">{new Date(s.auditedAt).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })}</Fact>
        </dl>
        <p className="mt-3 text-[0.72rem] leading-relaxed text-paper/50">
          The range comes from the release tools and the inventory, and is checked against every published release. Pull requests merged after {draft.id === "the-next-chapter" ? `#${reference.boundary.lastPr}` : "a release's target"} belong to a later release. The app&apos;s own version number is never changed here.
          {pastBoundary && <span className="text-danger"> This range no longer ends at #{reference.boundary.lastPr}.</span>}
        </p>
        {issuesAt(issues, "release.source").map((i, n) => (
          <p key={n} className="mt-1 text-[0.72rem] text-danger">
            {i.message}
          </p>
        ))}
      </div>
    </section>
  );
}
