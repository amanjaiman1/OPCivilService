import { DEFAULT_CONTEXT, RELEASE_CATALOG } from "./catalog";
import { contextWith } from "./definitions";
import { discoverHref, type DiscoverRoute } from "./integration";
import { publicViewOf, type PublicReleaseView } from "./public-view";
import type { AccountReach, AvailabilityRequirement, DiscoverRelease, FeatureEntry, ImplementationStatus } from "./schema";
import { contentFingerprint, MAX_SNAPSHOT_BYTES, readSnapshot, snapshotBytes, snapshotRelease, type ReleaseSnapshot } from "./snapshot";
import { STUDIO_STAGES, announces, stageOfIssue, type PublicationKind, type ReleaseLifecycle, type StageId, type WorkingState } from "./studio";
import { briefOf, type ReleaseBrief } from "./summary";
import { listedInAllChanges, validateRelease, type Issue, type ValidationContext } from "./validate";
import { discoverView, runningInventory, type DiscoverView } from "./view";

/* ════════════════════════════════════════════════════════════════
   PROJECT DISCOVER — Release Studio's checks (on the server)
   Everything that needs the catalog, the inventory and the validator:
   reading an imported manifest at the trust boundary, checking a
   working copy stage by stage, reviewing what each feature really
   needs, building the preview, and planning a publication or a
   rollback before anything is written. The Admin API runs these
   (lib/release-studio/admin-routes.ts); the database checks the
   actor, the version and the lifecycle again and audits in the same
   transaction. Nothing here writes.
   ════════════════════════════════════════════════════════════════ */

/** Another release in the Studio, for the order of releases and their ranges. */
export interface OtherRelease {
  key: string;
  status: ReleaseLifecycle;
  firstPr: number;
  lastPr: number;
}

/** The facts of a release's row that decide what may happen to it. */
export interface StudioRow {
  status: ReleaseLifecycle;
  workingState: WorkingState;
  version: number;
  currentRevision: number | null;
  announceRevision: number | null;
  /** When it was first published. */
  publishedAt: string | null;
}

export type Plan<T> = { ok: true; value: T } | { ok: false; status: 400 | 404 | 409; code: "invalid" | "conflict" | "not_found"; reason: string };
const refuse = (status: 400 | 404 | 409, reason: string): Plan<never> => ({ ok: false, status, code: status === 409 ? "conflict" : status === 404 ? "not_found" : "invalid", reason });

/* ── importing ───────────────────────────────────────────────── */

/**
 * A manifest someone imported (pasted, uploaded, or a catalog seed):
 * accepted only as a complete, valid draft at revision 1. A manifest
 * claiming to be published is refused: publishing happens in the Studio,
 * by a person, never by importing. Nothing is coerced.
 */
export function parseImport(raw: unknown, ctx: ValidationContext = DEFAULT_CONTEXT): { ok: true; value: DiscoverRelease } | { ok: false; issues: Issue[] } {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return { ok: false, issues: [{ path: "release", code: "shape", message: "Expected a release manifest (a JSON object)." }] };
  const r = raw as Record<string, unknown>;
  const early: Issue[] = [];
  if (r.status !== "draft") early.push({ path: "release.status", code: "status", message: "Import a draft. Publishing happens in Release Studio." });
  if (r.publishedAt !== undefined) early.push({ path: "release.publishedAt", code: "status", message: "An imported release can't say when it was published." });
  if (r.revision !== 1) early.push({ path: "release.revision", code: "status", message: "An imported release starts at revision 1." });
  const a = r.announcement as Record<string, unknown> | undefined;
  if (a && typeof a === "object" && "popupCampaignId" in a) early.push({ path: "release.announcement.popupCampaignId", code: "reference", message: "Link the announcement in Release Studio, after publishing." });
  if (early.length) return { ok: false, issues: early };
  const v = validateRelease(raw, ctx, { published: {} });
  return v.ok ? { ok: true, value: v.value } : { ok: false, issues: v.issues };
}

/** The catalog's seeds a Studio may import, by id. */
export function catalogSeeds(): { id: string; title: string; subtitle: string; firstPr: number; lastPr: number; chapters: number }[] {
  return RELEASE_CATALOG.map((r) => ({ id: r.id, title: r.title, subtitle: r.subtitle, firstPr: r.source.firstPr, lastPr: r.source.lastPr, chapters: r.chapters.length }));
}

/**
 * The working copy as the server keeps it: always a draft, carrying the
 * revision it would publish as; announcement revision within bounds; no
 * publication time and no campaign (the release's row holds that).
 */
export function normaliseWorking(m: DiscoverRelease, row: Pick<StudioRow, "currentRevision" | "announceRevision">): DiscoverRelease {
  const revision = (row.currentRevision ?? 0) + 1;
  const { publishedAt: _p, ...rest } = m;
  return {
    ...rest,
    status: "draft",
    revision,
    announcement: {
      enabled: m.kind === "major" && m.announcement.enabled,
      announceRevision: Math.min(Math.max(row.announceRevision ?? 1, 1), revision),
      // The announcement the release proposes stays with the working copy (Discover ONE); it isn't what students read.
      ...(m.announcement.invitation ? { invitation: m.announcement.invitation } : {}),
    },
  };
}

/* ── checking a working copy ─────────────────────────────────── */

export interface AvailabilityRow {
  feature: string;
  name: string;
  /** The chapter it's in, or null when All changes lists it. */
  chapter: string | null;
  requirement: AvailabilityRequirement;
  /** What the requirement means, in a few words. */
  need: string;
  reach: AccountReach;
  status: ImplementationStatus;
  publicSafe: boolean;
  /** What else limits it: build switches, the team's runtime controls, the device. */
  restrictions: string[];
  limitations: string[];
}

export interface AvailabilityConflict {
  path: string;
  feature?: string;
  severity: "blocking" | "warning";
  message: string;
}

const NEED: Record<AvailabilityRequirement["kind"], string> = {
  feature: "Anyone whose account has the feature",
  background: "Works by itself, nothing to open",
  public: "The public website",
  echo: "Echo",
  focus: "Focus Mode",
  permission: "The DoOrDie team only",
  unreleased: "Not released to anyone",
  archived: "Retired",
};

function restrictionsOf(req: AvailabilityRequirement): string[] {
  switch (req.kind) {
    case "echo":
      return [
        "Built only where Echo is switched on for this deployment.",
        "The team can switch it off for everyone or one account (runtime controls).",
        ...(req.input === "voice" ? ["Speech needs a supported device and browser, and English only."] : []),
      ];
    case "focus":
      return ["Built only where Focus Mode is switched on.", "The team can switch it off (runtime controls).", "Not on accounts kept only in this browser."];
    case "feature":
      return [`Needs the "${req.feature}" feature on the account.`];
    case "permission":
      return [`Needs the ${req.permission} permission in the Admin Center.`];
    case "unreleased":
      return [req.reason];
    default:
      return [];
  }
}

/** Words that promise a feature to everyone. */
const UNIVERSAL = /\b(everyone|every student|all students|available to all|for all students|anyone can)\b/i;

/** What each feature of a release needs, and where the release says more than the code allows. */
export function availabilityReview(r: DiscoverRelease, base: Pick<ValidationContext, "inventory" | "notes"> = DEFAULT_CONTEXT): { rows: AvailabilityRow[]; conflicts: AvailabilityConflict[] } {
  const ctx = contextWith(r, base);
  const inventory = new Map(ctx.inventory.map((f) => [f.id, f]));
  const rows: AvailabilityRow[] = [];
  const conflicts: AvailabilityConflict[] = [];
  const row = (f: FeatureEntry, chapter: string | null) => {
    const words = r.copy?.[f.id] ?? {};
    rows.push({
      feature: f.id,
      name: words.name ?? f.name,
      chapter,
      requirement: f.availability,
      need: f.availability.kind === "echo" ? `Echo (${f.availability.input})` : NEED[f.availability.kind],
      reach: f.reach,
      status: f.status,
      publicSafe: f.publicSafe,
      restrictions: restrictionsOf(f.availability),
      limitations: [...f.limitations],
    });
    const said = [words.name, words.summary, words.benefit, words.detail].filter(Boolean).join(" ");
    if (said && UNIVERSAL.test(said) && ["echo", "focus", "permission", "unreleased", "archived"].includes(f.availability.kind)) {
      conflicts.push({ path: `release.copy.${f.id}`, feature: f.id, severity: "warning", message: `"${words.name ?? f.name}" is described as for everyone, but it needs ${NEED[f.availability.kind].toLowerCase()}.` });
    }
  };
  for (const c of r.chapters) for (const ref of c.features) {
    const f = inventory.get(ref.feature);
    if (f) row(f, c.title);
  }
  if (Array.isArray(r.source?.includedPrs)) for (const f of ctx.inventory) if (listedInAllChanges(f, r) && !rows.some((x) => x.feature === f.id)) row(f, null);

  const a = r.availability;
  if (!a.students && !a.demo && !a.public) conflicts.push({ path: "release.availability", severity: "blocking", message: "Nobody would see it: choose students, the demo or the public page." });
  if (r.announcement.enabled && !a.students) conflicts.push({ path: "release.announcement.enabled", severity: "warning", message: "It's announced, but not shown to signed-in students." });
  if (a.public && !rows.some((x) => x.chapter && x.publicSafe)) conflicts.push({ path: "release.availability.public", severity: "warning", message: "No feature in a chapter is public-safe, so /whats-new would have nothing to show." });
  if (a.demo) {
    for (const c of r.chapters) {
      const leads = c.features.filter((x) => x.role === "lead").map((x) => inventory.get(x.feature)).filter((f): f is FeatureEntry => Boolean(f));
      if (leads.length && leads.every((f) => f.reach === "cloud" || f.reach === "staff")) {
        conflicts.push({ path: "release.chapters", severity: "warning", message: `In the demo, nothing in "${c.title}" can be used: its lead features need a signed-in account.` });
      }
    }
  }
  return { rows, conflicts };
}

/** Where the release's range sits among the others: overlaps, and the release before it. */
export function sequenceIssues(r: DiscoverRelease, others: readonly OtherRelease[], self?: string): Issue[] {
  const issues: Issue[] = [];
  for (const o of others) {
    if (o.key === (self ?? r.id)) continue;
    if (o.key === r.id) issues.push({ path: "release.id", code: "duplicate", message: `Release Studio already has a release "${o.key}".` });
    const overlaps = r.source.firstPr <= o.lastPr && o.firstPr <= r.source.lastPr;
    if (overlaps && (o.status === "published" || o.status === "archived")) {
      issues.push({ path: "release.source", code: "source", message: `Its pull requests (#${r.source.firstPr} to #${r.source.lastPr}) overlap "${o.key}" (#${o.firstPr} to #${o.lastPr}), which has been published. Later pull requests belong to a new release.` });
    }
  }
  if (r.previousReleaseId) {
    const prev = others.find((o) => o.key === r.previousReleaseId);
    if (!prev || (prev.status !== "published" && prev.status !== "archived")) issues.push({ path: "release.previousReleaseId", code: "reference", message: `"${r.previousReleaseId}" isn't a published release in Release Studio.` });
    else if (prev.lastPr >= r.source.firstPr) issues.push({ path: "release.previousReleaseId", code: "source", message: "The previous release's range must end before this one starts." });
  }
  return issues;
}

export interface StageState {
  id: StageId;
  issues: number;
  /** Every issue in the stage is fixed (Preview and Publication are judged by the others). */
  complete: boolean;
}

export interface ReleaseCheck {
  ok: boolean;
  issues: (Issue & { stage: StageId })[];
  stages: StageState[];
  /** The fingerprint of what students would read, once the release is valid. */
  fingerprint: string | null;
  /** How big the snapshot would be, in bytes. */
  bytes: number | null;
  availability: AvailabilityRow[];
  conflicts: AvailabilityConflict[];
}

/** A working copy, checked. With it, the snapshot students would read (when it's valid). */
export function checkRelease(manifest: unknown, input: { others: readonly OtherRelease[]; self?: string }, ctx: ValidationContext = DEFAULT_CONTEXT): { check: ReleaseCheck; snapshot: ReleaseSnapshot | null } {
  const v = validateRelease(manifest, ctx, { published: {} });
  const issues: (Issue & { stage: StageId })[] = [];
  let snapshot: ReleaseSnapshot | null = null;
  let review: { rows: AvailabilityRow[]; conflicts: AvailabilityConflict[] } = { rows: [], conflicts: [] };
  if (v.ok) {
    for (const i of sequenceIssues(v.value, input.others, input.self)) issues.push({ ...i, stage: stageOfIssue(i.path, i.code) });
    review = availabilityReview(v.value, ctx);
    for (const c of review.conflicts) if (c.severity === "blocking") issues.push({ path: c.path, code: "availability", message: c.message, stage: "availability" });
    snapshot = snapshotRelease(v.value, ctx);
    if (snapshotBytes(snapshot) > MAX_SNAPSHOT_BYTES) issues.push({ path: "release", code: "shape", message: `Too large to publish (over ${Math.round(MAX_SNAPSHOT_BYTES / 1000)} KB).`, stage: "publication" });
  } else {
    for (const i of v.issues) issues.push({ ...i, stage: stageOfIssue(i.path, i.code) });
  }
  const ok = issues.length === 0;
  const count = (id: StageId) => issues.filter((i) => i.stage === id).length;
  const stages = STUDIO_STAGES.map((s): StageState => {
    if (s.id === "preview") return { id: s.id, issues: 0, complete: Boolean(snapshot) };
    if (s.id === "publication") return { id: s.id, issues: count("publication"), complete: ok };
    return { id: s.id, issues: count(s.id), complete: count(s.id) === 0 };
  });
  return {
    check: {
      ok,
      issues,
      stages,
      fingerprint: snapshot && ok ? contentFingerprint(snapshot) : null,
      bytes: snapshot ? snapshotBytes(snapshot) : null,
      availability: review.rows,
      conflicts: review.conflicts,
    },
    snapshot: ok ? snapshot : null,
  };
}

/** Every page of a release's preview, by its address: the same view model the student pages get. */
export function previewViews(snapshot: ReleaseSnapshot): Record<string, DiscoverView> {
  const id = snapshot.release.id;
  const source = { releases: [snapshot], inventory: runningInventory() };
  const routes: DiscoverRoute[] = [
    { kind: "release", release: id },
    ...snapshot.release.chapters.map((c): DiscoverRoute => ({ kind: "chapter", release: id, chapter: c.id })),
    { kind: "all-changes", release: id },
    { kind: "complete", release: id },
    { kind: "history" },
  ];
  const out: Record<string, DiscoverView> = {};
  for (const route of routes) {
    const view = discoverView(route, source);
    if (view) out[discoverHref(route)] = view;
  }
  out["/discover"] = out[discoverHref({ kind: "release", release: id })];
  return out;
}

/* ── publishing ──────────────────────────────────────────────── */

/** What decides whether a change is a correction: the chapters, their features and roles, and the gallery's exhibits. */
export function structureKey(r: Pick<DiscoverRelease, "chapters" | "gallery" | "releaseNotes">): string {
  return JSON.stringify({
    chapters: r.chapters.map((c) => ({ id: c.id, features: c.features.map((f) => `${f.feature}:${f.role}`), layout: c.presentation.layout, demo: c.demonstration?.id ?? null })),
    gallery: (r.gallery ?? []).map((x) => `${x.id}:${x.feature}:${x.size}`),
    notes: [...r.releaseNotes].sort(),
  });
}

/** How the working copy may be published: the first time as a release; later as a correction only if the structure is unchanged. */
export function allowedKinds(current: DiscoverRelease | null, next: DiscoverRelease): PublicationKind[] {
  if (!current) return ["release"];
  return structureKey(current) === structureKey(next) ? ["correction", "experience"] : ["experience"];
}

export interface PublicationRequest {
  kind: PublicationKind;
  /** The fingerprint of what the owner previewed. */
  fingerprint: string;
  expectedVersion: number;
  /** The release's title, typed to confirm. */
  confirm: string;
}

export interface PublicationPlan {
  kind: PublicationKind;
  revision: number;
  announceRevision: number;
  manifest: DiscoverRelease;
  snapshot: ReleaseSnapshot;
  publicView: PublicReleaseView | null;
  brief: ReleaseBrief;
  fingerprint: string;
}

const sameTitle = (a: string, b: string) => a.replace(/\s+/g, " ").trim().toLowerCase() === b.replace(/\s+/g, " ").trim().toLowerCase();

/** What publishing the working copy would write, or why it can't happen. Decided before anything is written. */
export function planPublication(
  input: { row: StudioRow; working: unknown; current: DiscoverRelease | null; request: PublicationRequest; others: readonly OtherRelease[]; self: string; now: string },
  ctx: ValidationContext = DEFAULT_CONTEXT,
): Plan<PublicationPlan> {
  const { row, request } = input;
  if (row.status === "archived") return refuse(409, "An archived release can't be published again. Create a new release instead.");
  if (row.workingState !== "review") return refuse(409, "Submit it for review first: only a release in review can be published.");
  if (request.expectedVersion !== row.version) return refuse(409, `The release changed after you opened it (it is now at version ${row.version}). Look at it again first.`);
  const { check, snapshot } = checkRelease(input.working, { others: input.others, self: input.self }, ctx);
  if (!check.ok || !snapshot) return refuse(400, `It doesn't pass its checks (${check.issues.length} issue${check.issues.length === 1 ? "" : "s"}): ${check.issues[0]?.message ?? "unknown"}`);
  const working = snapshot.release;
  if (!sameTitle(request.confirm, working.title)) return refuse(400, `Type the release's title, "${working.title}", to confirm.`);
  if (check.fingerprint !== request.fingerprint) return refuse(409, "The release changed since it was previewed. Preview it again, then publish.");
  const kinds = allowedKinds(input.current, working);
  if (!kinds.includes(request.kind)) {
    return refuse(400, input.current ? (kinds.length === 1 ? "Chapters, features or the gallery changed, so this is a new experience revision, not a correction." : "Choose a content correction or a new experience revision.") : "The first publication is a new release.");
  }
  const revision = (row.currentRevision ?? 0) + 1;
  const announceRevision = announces(request.kind) ? revision : Math.min(row.announceRevision ?? revision, revision);
  const manifest: DiscoverRelease = { ...working, status: "published", revision, publishedAt: row.publishedAt ?? input.now, announcement: { enabled: working.announcement.enabled, announceRevision } };
  const published: ReleaseSnapshot = { ...snapshot, release: manifest };
  return {
    ok: true,
    value: {
      kind: request.kind,
      revision,
      announceRevision,
      manifest,
      snapshot: published,
      publicView: publicViewOf(published),
      brief: briefOf(published, { revisedAt: revision > 1 ? input.now : null }),
      fingerprint: contentFingerprint(published),
    },
  };
}

/* ── rolling back ────────────────────────────────────────────── */

export interface StoredRevision {
  revision: number;
  manifest: unknown;
  snapshot: unknown;
  fingerprint: string;
}

/**
 * Publishing an earlier revision's content again, as the newest revision.
 * Only a published release, only an earlier revision, and only one that
 * still checks out against this version of DoOrDie: a revision whose
 * features have since been retired can't come back. Its words come back
 * exactly as students read them then (the frozen snapshot); nobody is
 * told again.
 */
export function planRollback(
  input: { row: StudioRow; target: StoredRevision | null; request: { toRevision: number; expectedVersion: number; reason: string }; now: string },
  ctx: ValidationContext = DEFAULT_CONTEXT,
): Plan<PublicationPlan> {
  const { row, target, request } = input;
  if (row.status !== "published" || !row.currentRevision) return refuse(409, "Only a published release can be rolled back.");
  if (request.expectedVersion !== row.version) return refuse(409, `The release changed after you opened it (it is now at version ${row.version}). Look at it again first.`);
  if (request.reason.trim().length < 5) return refuse(400, "Say why, in at least 5 characters. It's kept in the audit log.");
  if (!target || target.revision !== request.toRevision) return refuse(404, "That revision doesn't exist.");
  if (target.revision >= row.currentRevision) return refuse(400, "Choose an earlier revision than the one published.");
  const read = readSnapshot(target.snapshot, { status: "published" });
  if (!read || !target.manifest || typeof target.manifest !== "object") return refuse(409, `Revision ${target.revision} can't be read back, so it can't be published again.`);
  const revision = row.currentRevision + 1;
  const announceRevision = Math.min(row.announceRevision ?? revision, revision);
  const stored = target.manifest as DiscoverRelease;
  const asDraft = { ...stored, status: "draft" as const, revision, announcement: { enabled: stored.announcement?.enabled ?? false, announceRevision } };
  delete (asDraft as Partial<DiscoverRelease>).publishedAt;
  const v = validateRelease(asDraft, ctx, { published: {} });
  if (!v.ok) return refuse(409, `Revision ${target.revision} no longer checks out against this version of DoOrDie (${v.issues.length} issue${v.issues.length === 1 ? "" : "s"}: ${v.issues[0].message}).`);
  const publishedAt = row.publishedAt ?? input.now;
  const manifest: DiscoverRelease = { ...stored, status: "published", revision, publishedAt, announcement: { enabled: stored.announcement.enabled, announceRevision } };
  const raw = target.snapshot as ReleaseSnapshot;
  const snapshot: ReleaseSnapshot = { ...raw, release: { ...raw.release, status: "published", revision, publishedAt, announcement: { ...raw.release.announcement, announceRevision } } };
  const fp = contentFingerprint(snapshot);
  if (fp !== target.fingerprint) return refuse(409, `Revision ${target.revision}'s stored content doesn't match its fingerprint, so it can't be trusted to publish again.`);
  return {
    ok: true,
    value: { kind: "rollback", revision, announceRevision, manifest, snapshot, publicView: publicViewOf(snapshot), brief: briefOf(snapshot, { revisedAt: input.now }), fingerprint: fp },
  };
}
