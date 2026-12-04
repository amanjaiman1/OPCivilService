import type { DiscoverRelease, FeatureEntry, PackageFeature, PackageNote, ReleaseNote } from "./schema";
import type { ValidationContext } from "./validate";

/* ════════════════════════════════════════════════════════════════
   PROJECT DISCOVER ONE — what a release describes itself
   A release prepared as a package (package.ts) may describe
   improvements and notes this version's code inventory doesn't know:
   `release.definitions`. Once validate.ts has checked them, they join
   the inventory for that one release only, so every rule that holds
   for the code's facts (placement, availability, public-safe, the
   release's own pull requests) holds for them too, and the snapshot
   freezes their words like any other.

   A definition never replaces the code's own description: an id the
   inventory already has is refused by the validator, and ignored here.
   Pure: no imports with side effects.
   ════════════════════════════════════════════════════════════════ */

type WithDefinitions = Pick<DiscoverRelease, "definitions">;

/** A package-defined improvement, as an inventory entry. Commits and the preparer's evidence stay in the definition. */
export function definedFeature(f: PackageFeature): FeatureEntry {
  const entry: FeatureEntry = {
    id: f.id,
    project: f.project,
    name: f.name,
    summary: f.summary,
    detail: f.detail,
    problem: f.problem,
    benefit: f.benefit,
    sourcePrs: [...f.sourcePrs],
    sourceFiles: [...f.sourceFiles],
    category: f.category,
    status: "shipped",
    availability: f.availability,
    reach: f.reach,
    limitations: [...f.limitations],
    visual: f.visual,
    publicSafe: f.publicSafe,
    notesOnly: f.notesOnly,
  };
  if (f.destination) entry.destination = f.destination;
  if (f.demonstration) entry.demonstration = f.demonstration;
  if (f.walkthrough) entry.walkthrough = f.walkthrough;
  if (f.steps?.length) entry.steps = [...f.steps];
  return entry;
}

/** A package-defined note, as a release note: always for students. */
export function definedNote(n: PackageNote): ReleaseNote {
  return {
    id: n.id,
    title: n.title,
    detail: n.detail,
    category: n.category,
    audience: "students",
    sourcePrs: [...n.sourcePrs],
    sourceFiles: [...(n.sourceFiles ?? [])],
    studentVisible: true,
  };
}

/** The ids a release defines itself. */
export function definedIds(release: WithDefinitions): { features: Set<string>; notes: Set<string> } {
  const d = release.definitions;
  return {
    features: new Set(Array.isArray(d?.features) ? d.features.map((f) => f.id) : []),
    notes: new Set(Array.isArray(d?.notes) ? d.notes.map((n) => n.id) : []),
  };
}

/**
 * The context one release is read in: the code's inventory and notes,
 * then the release's own definitions under ids the code doesn't use.
 * Unchanged (the same object) for a release that defines nothing.
 */
export function contextWith<C extends Pick<ValidationContext, "inventory" | "notes">>(release: WithDefinitions, ctx: C): C {
  const d = release.definitions;
  if (!d || (!d.features?.length && !d.notes?.length)) return ctx;
  const known = new Set(ctx.inventory.map((f) => f.id));
  const knownNotes = new Set(ctx.notes.map((n) => n.id));
  const features = (Array.isArray(d.features) ? d.features : []).filter((f) => f && typeof f.id === "string" && !known.has(f.id)).map(definedFeature);
  const notes = (Array.isArray(d.notes) ? d.notes : []).filter((n) => n && typeof n.id === "string" && !knownNotes.has(n.id)).map(definedNote);
  if (!features.length && !notes.length) return ctx;
  return { ...ctx, inventory: [...ctx.inventory, ...features], notes: [...ctx.notes, ...notes] };
}

/** Whether the release describes anything itself. */
export const definesContent = (release: WithDefinitions): boolean => Boolean(release.definitions && (release.definitions.features?.length || release.definitions.notes?.length));
