"use client";

import { useState } from "react";
import { ArrowDown, ArrowUp, ChevronDown, Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { DEFAULT_COMPLETION, type DiscoverAction, type DiscoverRelease } from "@/lib/discover/schema";
import { STUDIO_STAGES, editChapter, editExhibit, moveExhibit, removeExhibit, setActions, setCompletion, setDemonstration } from "@/lib/discover/studio";
import type { ReleaseReference } from "@/lib/discover/studio-api";
import { cn } from "@/lib/utils";
import { SelectField, StageHead, StageIssueList, TextField, issuesAt, type StageIssues } from "./fields";

/* Stage 03: how each chapter reads and looks. Only approved presets: a
   layout, drawn art and a motion profile from fixed lists, samples from
   the registry, buttons that name a destination, a surface or a
   walkthrough by id. No CSS, no script, no markup, no address anyone
   types: the workspace draws every preset itself. */

const stage = STUDIO_STAGES[2];
const KINDS: { value: DiscoverAction["kind"]; label: string }[] = [
  { value: "open", label: "Opens a page" },
  { value: "surface", label: "Opens Capture, Focus, Echo, Help or Appearance" },
  { value: "walkthrough", label: "Plays a walkthrough" },
  { value: "demonstration", label: "Starts a sample" },
  { value: "release-notes", label: "Opens All changes" },
];

function ActionEditor({ chapterId, actions, reference, editable, setDraft, issues, prefix }: { chapterId: string; actions: DiscoverAction[]; reference: ReleaseReference; editable: boolean; setDraft: (f: (d: DiscoverRelease) => DiscoverRelease) => void; issues: StageIssues; prefix: string }) {
  const update = (next: DiscoverAction[]) => setDraft((d) => setActions(d, chapterId, next));
  const targetOf = (a: DiscoverAction): string => (a.kind === "open" ? a.destination : a.kind === "surface" ? a.surface : a.kind === "walkthrough" ? a.walkthrough : a.kind === "demonstration" ? a.demonstration : "");
  const make = (kind: DiscoverAction["kind"], label: string, target: string): DiscoverAction => {
    switch (kind) {
      case "open":
        return { kind, label, destination: target || reference.destinations[0].id };
      case "surface":
        return { kind, label, surface: (target || reference.surfaces[0]) as Extract<DiscoverAction, { kind: "surface" }>["surface"] };
      case "walkthrough":
        return { kind, label, walkthrough: (target || reference.walkthroughs[0]) as Extract<DiscoverAction, { kind: "walkthrough" }>["walkthrough"] };
      case "demonstration":
        return { kind, label, demonstration: target || reference.demonstrations[0].id };
      case "release-notes":
        return { kind, label };
    }
  };
  const targets = (kind: DiscoverAction["kind"]) =>
    kind === "open"
      ? reference.destinations.map((d) => ({ value: d.id, label: `${d.describes} (${d.audience === "public" ? "public site" : "app"})` }))
      : kind === "surface"
        ? reference.surfaces.map((s) => ({ value: s, label: s }))
        : kind === "walkthrough"
          ? reference.walkthroughs.map((w) => ({ value: w, label: w }))
          : kind === "demonstration"
            ? reference.demonstrations.map((d) => ({ value: d.id, label: d.title }))
            : [];
  return (
    <div className="space-y-2">
      <p className="text-xs font-semibold text-paper/80">“Use it yourself” buttons ({actions.length}/4)</p>
      {actions.map((a, i) => (
        <div key={i} className="grid gap-2 rounded-xl border border-line p-3 md:grid-cols-[1fr_1fr_1fr_auto]">
          <TextField label="Label" value={a.label} max={reference.limits.label} onChange={(label) => update(actions.map((x, j) => (j === i ? { ...x, label } : x)))} disabled={!editable} issues={issuesAt(issues, `${prefix}.actions[${i}].label`)} />
          <SelectField<DiscoverAction["kind"]> label="What it does" value={a.kind} options={KINDS} onChange={(kind) => update(actions.map((x, j) => (j === i ? make(kind, x.label, "") : x)))} disabled={!editable} />
          {a.kind !== "release-notes" ? (
            <SelectField<string> label="Where" value={targetOf(a)} options={targets(a.kind)} onChange={(t) => update(actions.map((x, j) => (j === i ? make(x.kind, x.label, t) : x)))} disabled={!editable} />
          ) : (
            <p className="self-end pb-2 text-xs text-paper/55">This release&apos;s All changes</p>
          )}
          {editable && (
            <Button size="sm" variant="subtle" className="self-end" onClick={() => update(actions.filter((_, j) => j !== i))} aria-label={`Remove ${a.label || "this button"}`}>
              <X className="h-3.5 w-3.5" aria-hidden />
            </Button>
          )}
        </div>
      ))}
      {editable && actions.length < 4 && (
        <Button size="sm" variant="ghost" onClick={() => update([...actions, make("open", "Take a look", "")])}>
          <Plus className="h-3.5 w-3.5" aria-hidden /> Add a button
        </Button>
      )}
    </div>
  );
}

export function ExperienceStage({ draft, setDraft, editable, issues, reference }: { draft: DiscoverRelease; setDraft: (f: (d: DiscoverRelease) => DiscoverRelease) => void; editable: boolean; issues: StageIssues; reference: ReleaseReference }) {
  const [open, setOpen] = useState<string | null>(draft.chapters[0]?.id ?? null);
  const limits = reference.limits;
  const completion = draft.completion ?? DEFAULT_COMPLETION;
  return (
    <section className="space-y-5" aria-labelledby="stage-experience-title" data-testid="stage-experience">
      <StageHead id="stage-experience-title" number={stage.number} title={stage.title} purpose={stage.purpose} />
      <StageIssueList issues={issues} stage="experience" />

      <ol className="space-y-3">
        {draft.chapters.map((c, i) => {
          const prefix = `release.chapters[${i}]`;
          const mine = c.features.map((f) => f.feature);
          const demos = reference.demonstrations.filter((d) => d.features.some((f) => mine.includes(f)));
          const isOpen = open === c.id;
          return (
            <li key={c.id} className="rounded-2xl border border-line bg-card shadow-soft" data-chapter={c.id}>
              <button type="button" onClick={() => setOpen(isOpen ? null : c.id)} className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left" aria-expanded={isOpen}>
                <span className="min-w-0">
                  <span className="text-[0.7rem] font-semibold uppercase tracking-wide text-paper/45">{c.eyebrow ?? `Chapter ${i + 1}`}</span>
                  <span className="ml-2 text-sm font-semibold text-paper">{c.title}</span>
                  {issuesAt(issues, prefix).length > 0 && <span className="ml-2 text-[0.7rem] font-semibold text-danger">{issuesAt(issues, prefix).length} to fix</span>}
                </span>
                <ChevronDown className={cn("h-4 w-4 shrink-0 text-paper/45 transition-transform", isOpen && "rotate-180")} aria-hidden />
              </button>
              {isOpen && (
                <div className="space-y-4 border-t border-line px-4 py-4">
                  <div className="grid gap-4 md:grid-cols-2">
                    <TextField label="Eyebrow" value={c.eyebrow ?? ""} max={limits.eyebrow} onChange={(v) => setDraft((d) => editChapter(d, c.id, { eyebrow: v }))} disabled={!editable} issues={issuesAt(issues, `${prefix}.eyebrow`)} />
                    <TextField label="Chapter title" value={c.title} max={limits.chapterTitle} onChange={(v) => setDraft((d) => editChapter(d, c.id, { title: v }))} disabled={!editable} issues={issuesAt(issues, `${prefix}.title`)} testId={`chapter-${c.id}-title`} />
                    <div className="md:col-span-2">
                      <TextField label="Headline" value={c.headline} max={limits.headline} onChange={(v) => setDraft((d) => editChapter(d, c.id, { headline: v }))} disabled={!editable} issues={issuesAt(issues, `${prefix}.headline`)} testId={`chapter-${c.id}-headline`} />
                    </div>
                    <TextField label="What was introduced" value={c.introduced} max={limits.paragraph} multiline onChange={(v) => setDraft((d) => editChapter(d, c.id, { introduced: v }))} disabled={!editable} issues={issuesAt(issues, `${prefix}.introduced`)} />
                    <TextField label="Why it matters" value={c.matters} max={limits.paragraph} multiline onChange={(v) => setDraft((d) => editChapter(d, c.id, { matters: v }))} disabled={!editable} issues={issuesAt(issues, `${prefix}.matters`)} />
                  </div>
                  <div className="grid gap-4 md:grid-cols-3">
                    <SelectField label="Layout" value={c.presentation.layout} options={reference.layouts.map((v) => ({ value: v, label: v }))} onChange={(layout) => setDraft((d) => editChapter(d, c.id, { presentation: { ...c.presentation, layout: layout as typeof c.presentation.layout } }))} disabled={!editable} />
                    <SelectField label="Art" value={c.presentation.art} options={reference.arts.map((v) => ({ value: v, label: v }))} onChange={(art) => setDraft((d) => editChapter(d, c.id, { presentation: { ...c.presentation, art: art as typeof c.presentation.art } }))} disabled={!editable} />
                    <SelectField label="Motion" value={c.presentation.motion} options={reference.motions.map((v) => ({ value: v, label: v }))} onChange={(motion) => setDraft((d) => editChapter(d, c.id, { presentation: { ...c.presentation, motion: motion as typeof c.presentation.motion } }))} disabled={!editable} hint="Reduced motion always stills it." />
                  </div>
                  <div className="grid gap-4 md:grid-cols-2">
                    <SelectField<string>
                      label="The chapter's own sample"
                      value={c.demonstration?.id ?? ""}
                      options={[{ value: "", label: "None: its features' samples only" }, ...demos.map((d) => ({ value: d.id, label: d.title }))]}
                      onChange={(v) => setDraft((d) => setDemonstration(d, c.id, v || null))}
                      disabled={!editable}
                      hint="Only samples that show one of the chapter's own features."
                    />
                    <div className="flex items-center justify-between gap-3 self-end rounded-xl border border-line px-3 py-2.5">
                      <span className="text-xs text-paper/75">Show before-and-after evidence</span>
                      <Switch label="Show before-and-after evidence" checked={c.evidence !== false} onChange={(on) => setDraft((d) => editChapter(d, c.id, { evidence: on }))} disabled={!editable} />
                    </div>
                  </div>
                  <ActionEditor chapterId={c.id} actions={c.actions} reference={reference} editable={editable} setDraft={setDraft} issues={issues} prefix={prefix} />
                </div>
              )}
            </li>
          );
        })}
      </ol>

      {draft.gallery && draft.gallery.length > 0 && (
        <section aria-labelledby="experience-gallery" className="space-y-2">
          <h3 id="experience-gallery" className="text-sm font-semibold text-paper">
            The gallery, in order of prominence
          </h3>
          <ol className="space-y-2" data-testid="experience-gallery">
            {draft.gallery.map((x, i) => (
              <li key={x.id} className="grid gap-3 rounded-2xl border border-line p-3 md:grid-cols-[auto_1fr_1fr_auto]">
                <span className="flex gap-1 self-center">
                  <Button size="sm" variant="subtle" onClick={() => setDraft((d) => moveExhibit(d, x.id, -1))} disabled={!editable || i === 0} aria-label={`Move ${x.label} up`}>
                    <ArrowUp className="h-3 w-3" aria-hidden />
                  </Button>
                  <Button size="sm" variant="subtle" onClick={() => setDraft((d) => moveExhibit(d, x.id, 1))} disabled={!editable || i === draft.gallery!.length - 1} aria-label={`Move ${x.label} down`}>
                    <ArrowDown className="h-3 w-3" aria-hidden />
                  </Button>
                </span>
                <TextField label={`${x.label}: headline`} value={x.headline} max={limits.title} onChange={(headline) => setDraft((d) => editExhibit(d, x.id, { headline }))} disabled={!editable} issues={issuesAt(issues, `release.gallery[${i}].headline`)} />
                <TextField label="Statement" value={x.statement} max={limits.featureSentence} onChange={(statement) => setDraft((d) => editExhibit(d, x.id, { statement }))} disabled={!editable} issues={issuesAt(issues, `release.gallery[${i}].statement`)} />
                <span className="flex items-end gap-2">
                  <SelectField label="Size" value={x.size} options={reference.exhibitSizes.map((v) => ({ value: v, label: v }))} onChange={(size) => setDraft((d) => editExhibit(d, x.id, { size: size as typeof x.size }))} disabled={!editable} />
                  {editable && (
                    <Button size="sm" variant="subtle" onClick={() => setDraft((d) => removeExhibit(d, x.id))} aria-label={`Remove ${x.label} from the gallery`}>
                      <X className="h-3.5 w-3.5" aria-hidden />
                    </Button>
                  )}
                </span>
              </li>
            ))}
          </ol>
        </section>
      )}

      <section aria-labelledby="experience-completion" className="grid gap-4 rounded-2xl border border-line p-4 md:grid-cols-2">
        <h3 id="experience-completion" className="text-sm font-semibold text-paper md:col-span-2">
          The closing page
        </h3>
        <TextField label="Headline" value={completion.headline} max={limits.headline} onChange={(headline) => setDraft((d) => setCompletion(d, { ...completion, headline }))} disabled={!editable} issues={issuesAt(issues, "release.completion.headline")} testId="completion-headline" />
        <TextField label="Message" value={completion.message} max={limits.paragraph} onChange={(message) => setDraft((d) => setCompletion(d, { ...completion, message }))} disabled={!editable} issues={issuesAt(issues, "release.completion.message")} />
      </section>
    </section>
  );
}
