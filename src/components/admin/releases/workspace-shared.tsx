import type { DiscoverRelease } from "@/lib/discover/schema";
import type { InventoryFact, ReleaseReference } from "@/lib/discover/studio-api";

/* What every view of one release shares: the reference this version
   offers, with what the release describes itself (a Discover package)
   listed beside the code's own facts, so Creative Studio edits a
   package's improvements like any other. Pure. */

export function withDefinitions(reference: ReleaseReference, draft: DiscoverRelease): ReleaseReference {
  const d = draft.definitions;
  if (!d || (!d.features?.length && !d.notes?.length)) return reference;
  const known = new Set(reference.inventory.map((f) => f.id));
  const knownNotes = new Set(reference.notes.map((n) => n.id));
  const facts: InventoryFact[] = (d.features ?? [])
    .filter((f) => !known.has(f.id))
    .map((f) => ({
      id: f.id,
      project: f.project,
      name: f.name,
      summary: f.summary,
      benefit: f.benefit,
      detail: f.detail,
      category: f.category,
      status: "shipped",
      availability: f.availability,
      reach: f.reach,
      publicSafe: f.publicSafe,
      notesOnly: f.notesOnly,
      sourcePrs: [...f.sourcePrs],
      sourceFiles: [...f.sourceFiles],
      limitations: [...f.limitations],
      demonstration: f.demonstration ?? null,
      supersededBy: null,
      origin: "package",
    }));
  const notes = (d.notes ?? [])
    .filter((n) => !knownNotes.has(n.id))
    .map((n) => ({ id: n.id, title: n.title, detail: n.detail, category: n.category, audience: "students" as const, sourcePrs: [...n.sourcePrs], studentVisible: true }));
  return { ...reference, inventory: [...reference.inventory, ...facts], notes: [...reference.notes, ...notes] };
}

export type WorkspaceView = "manage" | "express" | "creative";
export const isView = (v: string | null): v is WorkspaceView => v === "manage" || v === "express" || v === "creative";

/** The view a release opens in when none is asked for: its page once published; else the mode it was last edited in, or Express for a package. */
export function defaultView(release: { id: string; status: string; currentRevision: number | null; working: DiscoverRelease }, remembered: WorkspaceView | null): WorkspaceView {
  if (release.status === "published" || release.status === "archived") return "manage";
  if (remembered === "express" || remembered === "creative") return remembered;
  return release.working.definitions ? "express" : "creative";
}
