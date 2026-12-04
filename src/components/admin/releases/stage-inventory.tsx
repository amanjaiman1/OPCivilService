"use client";

import { useMemo, useState } from "react";
import { ArrowDown, ArrowUp, ChevronDown, Plus, RotateCcw, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FEATURE_COPY_FIELDS, type DiscoverRelease, type FeatureCopyField } from "@/lib/discover/schema";
import { STUDIO_STAGES, editCopy, moveChapter, moveFeatureWithin, placeFeature, placedFeatures, setExcluded, setNote, setRole, setSuperseded } from "@/lib/discover/studio";
import type { InventoryFact, ReleaseReference } from "@/lib/discover/studio-api";
import { cn } from "@/lib/utils";
import { prRange, requirementWords } from "./common";
import { StageHead, StageIssueList, TextField, issuesAt, type StageIssues } from "./fields";

/* Stage 02: which improvements the release tells, in whose words, and what
   stays out. The inventory keeps the facts of each improvement (what it
   is, where it lives, who can use it, its pull requests and files); the
   release may say it in its own words, and the inventory's words come
   back with "Use the inventory's words". Developer and administration
   detail, and anything not released, is left out by itself; nothing a
   pull request says is ever shown to students as it was written. */

const stage = STUDIO_STAGES[1];
/** The audit's own categories: never placed in a chapter, never listed for students (validate.ts AUDIT_ONLY_CATEGORIES). */
const AUDIT_ONLY = ["administration", "developer", "superseded"];
const LIMIT: Record<FeatureCopyField, keyof ReleaseReference["limits"]> = { name: "featureName", summary: "featureSentence", benefit: "featureSentence", detail: "featureDetail" };
const FIELD_LABEL: Record<FeatureCopyField, string> = { name: "Name", summary: "Summary", benefit: "What gets easier", detail: "Detail" };

const inRange = (f: InventoryFact, r: DiscoverRelease) => f.sourcePrs.some((n) => r.source.includedPrs.includes(n));
const offered = (f: InventoryFact) => f.status !== "removed" && f.availability.kind !== "unreleased" && f.availability.kind !== "archived";
const placeable = (f: InventoryFact) => offered(f) && !f.notesOnly && !AUDIT_ONLY.includes(f.category) && f.category !== "restricted";
const listable = (f: InventoryFact) => f.notesOnly && !AUDIT_ONLY.includes(f.category) && offered(f) && f.availability.kind !== "permission";

function Words({ fact, draft, setDraft, editable, limits, issues }: { fact: InventoryFact; draft: DiscoverRelease; setDraft: (f: (d: DiscoverRelease) => DiscoverRelease) => void; editable: boolean; limits: ReleaseReference["limits"]; issues: StageIssues }) {
  const own = draft.copy?.[fact.id] ?? {};
  return (
    <div className="mt-3 grid gap-3 rounded-xl border border-line bg-paper/[0.02] p-3 md:grid-cols-2">
      {FEATURE_COPY_FIELDS.map((field) => {
        const inventoryWords = fact[field];
        const value = own[field] ?? inventoryWords;
        return (
          <div key={field} className={cn(field === "detail" && "md:col-span-2")}>
            <TextField
              label={`${FIELD_LABEL[field]}${own[field] !== undefined ? " (this release's words)" : ""}`}
              value={value}
              max={limits[LIMIT[field]]}
              multiline={field !== "name"}
              rows={field === "detail" ? 3 : 2}
              onChange={(v) => setDraft((d) => editCopy(d, fact.id, field, v, inventoryWords))}
              disabled={!editable}
              issues={issuesAt(issues, `release.copy.${fact.id}.${field}`)}
              testId={`copy-${fact.id}-${field}`}
            />
            {own[field] !== undefined && editable && (
              <button type="button" onClick={() => setDraft((d) => editCopy(d, fact.id, field, null))} className="mt-1 inline-flex items-center gap-1 text-[0.7rem] font-semibold text-accent hover:underline">
                <RotateCcw className="h-3 w-3" aria-hidden /> Use the inventory&apos;s words
              </button>
            )}
          </div>
        );
      })}
      <dl className="grid gap-2 text-[0.7rem] text-paper/55 md:col-span-2 md:grid-cols-3">
        <div>
          <dt className="font-semibold text-paper/45">Project · category</dt>
          <dd>
            {fact.project} · {fact.category} · {fact.origin === "package" ? "described by the release's package" : fact.status}
          </dd>
        </div>
        <div>
          <dt className="font-semibold text-paper/45">Needs</dt>
          <dd>{requirementWords(fact.availability)}</dd>
        </div>
        <div>
          <dt className="font-semibold text-paper/45">Pull requests</dt>
          <dd>{fact.sourcePrs.map((n) => `#${n}`).join(", ")}</dd>
        </div>
        <div className="md:col-span-3">
          <dt className="font-semibold text-paper/45">Files</dt>
          <dd className="break-all font-mono">{fact.sourceFiles.join(", ")}</dd>
        </div>
      </dl>
    </div>
  );
}

export function InventoryStage({ draft, setDraft, editable, issues, reference }: { draft: DiscoverRelease; setDraft: (f: (d: DiscoverRelease) => DiscoverRelease) => void; editable: boolean; issues: StageIssues; reference: ReleaseReference }) {
  const facts = useMemo(() => new Map(reference.inventory.map((f) => [f.id, f])), [reference.inventory]);
  const [open, setOpen] = useState<string | null>(null);
  const [adding, setAdding] = useState<Record<string, string>>({});
  const placed = new Set(placedFeatures(draft));
  const range = reference.inventory.filter((f) => inRange(f, draft));
  const canPlace = range.filter((f) => placeable(f) && !placed.has(f.id));
  const listed = range.filter((f) => listable(f) && !placed.has(f.id));
  const automatic = range.filter((f) => !placed.has(f.id) && !listable(f) && !placeable(f));
  const notes = reference.notes.filter((n) => n.sourcePrs.some((p) => draft.source.includedPrs.includes(p)));
  const shownIds = [...placed, ...listed.filter((f) => !(draft.excluded ?? []).includes(f.id) && !draft.superseded?.[f.id]).map((f) => f.id)];

  return (
    <section className="space-y-5" aria-labelledby="stage-inventory-title" data-testid="stage-inventory">
      <StageHead id="stage-inventory-title" number={stage.number} title={stage.title} purpose={stage.purpose} />
      <StageIssueList issues={issues} stage="inventory" />
      <p className="text-xs leading-relaxed text-paper/60">
        {range.length} improvements in the inventory come from pull requests {prRange(draft.source.firstPr, draft.source.lastPr)}: {placed.size} have a place in a chapter, {listed.length} are listed under All changes, {automatic.length} are left out by themselves.
      </p>

      <ol className="space-y-4">
        {draft.chapters.map((c, ci) => (
          <li key={c.id} className="rounded-2xl border border-line bg-card p-4 shadow-soft" data-chapter={c.id}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="min-w-0">
                <span className="text-[0.7rem] font-semibold uppercase tracking-wide text-paper/45">{c.eyebrow ?? `Chapter ${ci + 1}`}</span>
                <span className="ml-2 text-sm font-semibold text-paper">{c.title}</span>
              </p>
              {editable && (
                <span className="flex gap-1">
                  <Button size="sm" variant="subtle" onClick={() => setDraft((d) => moveChapter(d, c.id, -1))} disabled={ci === 0} aria-label={`Move ${c.title} up`}>
                    <ArrowUp className="h-3.5 w-3.5" aria-hidden />
                  </Button>
                  <Button size="sm" variant="subtle" onClick={() => setDraft((d) => moveChapter(d, c.id, 1))} disabled={ci === draft.chapters.length - 1} aria-label={`Move ${c.title} down`}>
                    <ArrowDown className="h-3.5 w-3.5" aria-hidden />
                  </Button>
                </span>
              )}
            </div>
            <ul className="mt-3 space-y-2">
              {c.features.map((ref, fi) => {
                const fact = facts.get(ref.feature);
                const name = draft.copy?.[ref.feature]?.name ?? fact?.name ?? ref.feature;
                const key = `${c.id}:${ref.feature}`;
                return (
                  <li key={ref.feature} className="rounded-xl border border-line px-3 py-2.5" data-feature={ref.feature}>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <button type="button" onClick={() => setOpen(open === key ? null : key)} className="flex min-w-0 items-center gap-2 text-left" aria-expanded={open === key}>
                        <ChevronDown className={cn("h-3.5 w-3.5 shrink-0 text-paper/45 transition-transform", open === key && "rotate-180")} aria-hidden />
                        <span className="truncate text-[0.86rem] font-semibold text-paper">{name}</span>
                        {draft.copy?.[ref.feature] && <span className="rounded-full bg-accent/15 px-1.5 text-[0.6rem] font-semibold text-accent">own words</span>}
                        {fact?.origin === "package" && <span className="rounded-full bg-paper/[0.07] px-1.5 text-[0.6rem] font-semibold text-paper/65">from the package</span>}
                      </button>
                      <span className="flex flex-wrap items-center gap-1">
                        <select
                          aria-label={`${name}: its part in the chapter`}
                          value={ref.role}
                          onChange={(e) => setDraft((d) => setRole(d, ref.feature, e.target.value as "lead" | "supporting"))}
                          disabled={!editable}
                          className="field h-8 rounded-full border border-line bg-paper/[0.03] px-2 text-[0.72rem] text-paper"
                        >
                          <option value="lead">Leads the chapter</option>
                          <option value="supporting">Supporting</option>
                        </select>
                        <select
                          aria-label={`Move ${name} to another chapter`}
                          value={c.id}
                          onChange={(e) => setDraft((d) => placeFeature(d, ref.feature, e.target.value, ref.role))}
                          disabled={!editable}
                          className="field h-8 max-w-[10rem] rounded-full border border-line bg-paper/[0.03] px-2 text-[0.72rem] text-paper"
                        >
                          {draft.chapters.map((x) => (
                            <option key={x.id} value={x.id}>
                              {x.title}
                            </option>
                          ))}
                        </select>
                        {editable && (
                          <>
                            <Button size="sm" variant="subtle" onClick={() => setDraft((d) => moveFeatureWithin(d, c.id, ref.feature, -1))} disabled={fi === 0} aria-label={`Move ${name} up`}>
                              <ArrowUp className="h-3 w-3" aria-hidden />
                            </Button>
                            <Button size="sm" variant="subtle" onClick={() => setDraft((d) => placeFeature(d, ref.feature, null))} aria-label={`Take ${name} out of the chapter`}>
                              <X className="h-3 w-3" aria-hidden />
                            </Button>
                          </>
                        )}
                      </span>
                    </div>
                    {open === key && fact && <Words fact={fact} draft={draft} setDraft={setDraft} editable={editable} limits={reference.limits} issues={issues} />}
                  </li>
                );
              })}
            </ul>
            {editable && canPlace.length > 0 && (
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <select
                  aria-label={`Add an improvement to ${c.title}`}
                  value={adding[c.id] ?? ""}
                  onChange={(e) => setAdding((a) => ({ ...a, [c.id]: e.target.value }))}
                  className="field h-9 min-w-0 flex-1 rounded-full border border-line bg-paper/[0.03] px-3 text-xs text-paper"
                >
                  <option value="">Add an improvement from this range…</option>
                  {canPlace.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name} ({f.project})
                    </option>
                  ))}
                </select>
                <Button size="sm" variant="ghost" disabled={!adding[c.id]} onClick={() => { const id = adding[c.id]; if (id) setDraft((d) => placeFeature(d, id, c.id)); setAdding((a) => ({ ...a, [c.id]: "" })); }}>
                  <Plus className="h-3.5 w-3.5" aria-hidden /> Add
                </Button>
              </div>
            )}
          </li>
        ))}
      </ol>

      <section aria-labelledby="inventory-listed" className="space-y-2">
        <h3 id="inventory-listed" className="text-sm font-semibold text-paper">
          Also listed under All changes
        </h3>
        <p className="text-xs text-paper/55">Smaller improvements with no chapter of their own. Leave one out, or mark it as replaced by another improvement of this release.</p>
        <ul className="space-y-1.5" data-testid="inventory-listed">
          {listed.map((f) => {
            const excluded = (draft.excluded ?? []).includes(f.id);
            const by = draft.superseded?.[f.id] ?? "";
            const key = `listed:${f.id}`;
            return (
              <li key={f.id} className={cn("rounded-xl border border-line px-3 py-2", (excluded || by) && "opacity-60")} data-feature={f.id}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="flex min-w-0 items-center gap-2">
                    <input type="checkbox" checked={!excluded && !by} disabled={!editable || Boolean(by)} onChange={(e) => setDraft((d) => setExcluded(d, f.id, !e.target.checked))} className="accent-[rgb(var(--accent))]" />
                    <button type="button" onClick={() => setOpen(open === key ? null : key)} className="truncate text-left text-[0.82rem] text-paper">
                      {draft.copy?.[f.id]?.name ?? f.name}
                    </button>
                  </label>
                  <select
                    aria-label={`${f.name}: replaced by`}
                    value={by}
                    onChange={(e) => setDraft((d) => setSuperseded(d, f.id, e.target.value || null))}
                    disabled={!editable || excluded}
                    className="field h-8 max-w-[14rem] rounded-full border border-line bg-paper/[0.03] px-2 text-[0.72rem] text-paper"
                  >
                    <option value="">Not superseded</option>
                    {shownIds.filter((id) => id !== f.id).map((id) => (
                      <option key={id} value={id}>
                        Replaced by {facts.get(id)?.name ?? id}
                      </option>
                    ))}
                  </select>
                </div>
                {open === key && <Words fact={f} draft={draft} setDraft={setDraft} editable={editable && !excluded && !by} limits={reference.limits} issues={issues} />}
              </li>
            );
          })}
          {!listed.length && <li className="text-xs text-paper/50">None in this range.</li>}
        </ul>
      </section>

      <details className="rounded-2xl border border-line px-4 py-3">
        <summary className="cursor-pointer text-sm font-semibold text-paper">Left out by themselves ({automatic.length})</summary>
        <p className="mt-2 text-xs text-paper/55">Developer and administration detail, restricted work, and anything not released or retired: kept for the audit, never shown to students.</p>
        <ul className="mt-2 space-y-1 text-[0.76rem] text-paper/65">
          {automatic.map((f) => (
            <li key={f.id}>
              {f.name} · <span className="text-paper/45">{f.category}, {requirementWords(f.availability).toLowerCase()}</span>
            </li>
          ))}
        </ul>
      </details>

      <section aria-labelledby="inventory-notes" className="space-y-2">
        <h3 id="inventory-notes" className="text-sm font-semibold text-paper">
          Release notes ({draft.releaseNotes.length})
        </h3>
        <p className="text-xs text-paper/55">The smaller fixes All changes lists. Notes written for the team stay in the docs.</p>
        <ul className="grid gap-1.5 md:grid-cols-2" data-testid="inventory-notes">
          {notes.map((n) => (
            <li key={n.id}>
              <label className={cn("flex items-start gap-2 rounded-xl border border-line px-3 py-2 text-[0.8rem]", !n.studentVisible && "opacity-60")}>
                <input
                  type="checkbox"
                  checked={draft.releaseNotes.includes(n.id)}
                  disabled={!editable || !n.studentVisible}
                  onChange={(e) => setDraft((d) => setNote(d, n.id, e.target.checked, notes.map((x) => x.id)))}
                  className="mt-0.5 accent-[rgb(var(--accent))]"
                />
                <span className="min-w-0">
                  <span className="block font-semibold text-paper">{n.title}</span>
                  <span className="block text-[0.72rem] text-paper/55">{n.studentVisible ? n.detail : `For ${n.audience}: not shown to students.`}</span>
                </span>
              </label>
            </li>
          ))}
        </ul>
      </section>
    </section>
  );
}
