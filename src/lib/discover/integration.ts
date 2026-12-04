import { resolveAvailability, type Availability, type AvailabilityContext } from "./availability";
import type { ResolvedRelease } from "./catalog";
import { DESTINATIONS, isDestinationId } from "./destinations";
import type { DiscoverRecord } from "./progress";
import type { AvailabilityRequirement, DiscoverAction, DiscoverSurface } from "./schema";
import { isDiscoverId } from "./schema";

/* ════════════════════════════════════════════════════════════════
   PROJECT DISCOVER — where Discover meets the rest of DoOrDie
   The rules the entry points follow. Every entry point exists only
   where Discover does (mode.ts): in production only once it is set to live.

   Entry points (Phase 03):
     home-card          a compact card on Home: "Explore what's new",
                        "Continue exploring" or "Revisit the update";
                        quieter once the release is explored
     help-feedback      a "What's new in DoOrDie" row in Help & feedback,
                        and in the demo's help
     settings-history   "Product updates" in Settings: the latest and
                        every earlier published release
     popup-announcement the release's Popup Studio campaign, created from
                        a published release and published by the owner in
                        Popup Studio, under Popup Studio's own rules
     public-whats-new   /whats-new on the public site, public-safe only
     workspace          /discover itself, opened from any of the above

   The dock is unchanged and gets no entry. Discover adds no menu item:
   the sidebar stays as it is.

   Routes are real URLs, so direct links, refresh, bookmarks and the
   phone's back gesture all work:
     /discover                         the latest release (signed in or demo)
     /discover/<release>               one release
     /discover/<release>/<chapter>     one chapter
     /discover/<release>/all-changes   All changes
     /whats-new, /whats-new/<release>  the public page
   ════════════════════════════════════════════════════════════════ */

export type DiscoverEntryPoint = "home-card" | "help-feedback" | "settings-history" | "popup-announcement" | "public-whats-new" | "workspace";

/** The app surfaces an action can open, and what each needs. Each maps to an opener that already exists. */
export const SURFACE_REQUIREMENTS: Readonly<Record<DiscoverSurface, AvailabilityRequirement>> = Object.freeze({
  /** useCapture().open, the dock's centre. */
  capture: { kind: "feature", feature: "journal" },
  /** useFocus().open. */
  focus: { kind: "focus" },
  /** useEcho().open. */
  echo: { kind: "echo", input: "workspace" },
  /** useHelpFeedback().open. */
  help: { kind: "background" },
  /** loadAppearance(), the Appearance sheet. */
  appearance: { kind: "feature", feature: "settings" },
});

/** Whether an action's button may be offered to this viewer: the same states as features, never more. */
export function actionAvailability(action: DiscoverAction, ctx: AvailabilityContext): Availability {
  switch (action.kind) {
    case "open": {
      if (!isDestinationId(action.destination)) return { state: "unreleased" };
      const d = DESTINATIONS[action.destination];
      if (d.audience === "public") return resolveAvailability({ kind: "public" }, ctx);
      return "feature" in d && d.feature ? resolveAvailability({ kind: "feature", feature: d.feature }, ctx) : resolveAvailability({ kind: "background" }, ctx);
    }
    case "surface":
      return resolveAvailability(SURFACE_REQUIREMENTS[action.surface] ?? { kind: "unreleased", reason: "Unknown surface." }, ctx);
    case "walkthrough":
      // A walkthrough is synthetic; Phase 02 also checks its own feature (walkthroughMeta(id).feature).
      return ctx.viewer === "public" ? { state: "eligible-accounts", need: "sign-in" } : { state: "available", actionable: true };
    case "demonstration":
    case "release-notes":
      return { state: "available", actionable: true };
    default:
      return { state: "unreleased" };
  }
}

/* ── routes ──────────────────────────────────────────────────── */

export const ALL_CHANGES = "all-changes";
export const COMPLETE = "complete";
export const HISTORY = "history";
export { RESERVED_CHAPTER_IDS, RESERVED_RELEASE_IDS } from "./schema";

export type DiscoverRoute =
  | { kind: "latest" }
  | { kind: "history" }
  | { kind: "release"; release: string }
  | { kind: "chapter"; release: string; chapter: string }
  | { kind: "all-changes"; release: string }
  | { kind: "complete"; release: string };

export function discoverHref(route: DiscoverRoute, base: "/discover" | "/whats-new" = "/discover"): string {
  switch (route.kind) {
    case "latest":
      return base;
    case "history":
      return `${base}/${HISTORY}`;
    case "release":
      return `${base}/${route.release}`;
    case "chapter":
      return `${base}/${route.release}/${route.chapter}`;
    case "all-changes":
      return `${base}/${route.release}/${ALL_CHANGES}`;
    case "complete":
      return `${base}/${route.release}/${COMPLETE}`;
  }
}

/** Reads a Discover path. Anything that isn't one of the shapes above is null (a 404), never guessed. */
export function parseDiscoverPath(pathname: string): { base: "/discover" | "/whats-new"; route: DiscoverRoute } | null {
  const clean = pathname.split(/[?#]/)[0].replace(/\/+$/, "");
  const parts = clean.split("/").filter(Boolean);
  const base = parts[0] === "discover" ? "/discover" : parts[0] === "whats-new" ? "/whats-new" : null;
  if (!base) return null;
  const [, release, chapter, ...rest] = parts;
  if (rest.length) return null;
  if (release === undefined) return { base, route: { kind: "latest" } };
  if (release === HISTORY) return chapter === undefined ? { base, route: { kind: "history" } } : null;
  if (!isDiscoverId(release)) return null;
  if (chapter === undefined) return { base, route: { kind: "release", release } };
  if (chapter === ALL_CHANGES) return { base, route: { kind: "all-changes", release } };
  // The public page has no chapter or completion routes: it is one page per release.
  if (base === "/whats-new") return null;
  if (chapter === COMPLETE) return { base, route: { kind: "complete", release } };
  if (!isDiscoverId(chapter)) return null;
  return { base, route: { kind: "chapter", release, chapter } };
}

/** Every path the workspace answers for a catalog, for static generation: nothing else is ever a page. */
export function discoverPaths(releases: readonly { id: string; chapters: readonly { id: string }[] }[]): string[][] {
  const out: string[][] = [[], [HISTORY]];
  for (const r of releases) {
    out.push([r.id], [r.id, ALL_CHANGES], [r.id, COMPLETE]);
    for (const c of r.chapters) out.push([r.id, c.id]);
  }
  return out;
}

/* ── the public page ─────────────────────────────────────────── */

/**
 * The release as /whats-new may show it: public-safe features only,
 * chapters without one dropped, only public destinations as actions,
 * no demonstrations (the public page has no demo session), and no
 * availability beyond "with a free account". Phase 03 builds it from a
 * published revision's snapshot (public-view.ts, publicViewOf) and stores
 * it with the revision; this is the same rule over a resolved release.
 */
export function publicReleaseView(release: ResolvedRelease): ResolvedRelease | null {
  if (!release.availability.public || release.status !== "published") return null;
  const chapters = release.chapters
    .map((c) => ({
      ...c,
      demonstration: undefined,
      features: c.features.filter((f) => f.publicSafe),
      actions: c.actions.filter((a) => a.kind === "open" && isDestinationId(a.destination) && DESTINATIONS[a.destination].audience === "public"),
    }))
    .filter((c) => c.features.length > 0)
    .map(({ demonstration: _d, ...c }) => c);
  return { ...release, chapters, allChanges: { features: release.allChanges.features.filter((f) => f.publicSafe), notes: release.allChanges.notes } };
}

/* ── entry points ────────────────────────────────────────────── */

export interface EntryPointInput {
  entry: DiscoverEntryPoint;
  /** The latest published release this viewer may open, or null: then no entry point shows anything. */
  latest: { id: string; status: "published" } | null;
  record: DiscoverRecord | undefined;
  viewer: "student" | "demo" | "public";
}

/**
 * Whether an entry point shows, before any interruption rule. Manual
 * entry points always do once a release is live; Home's card stays too,
 * stepping back once the release is explored (summary.ts entryAction).
 */
export function entryPointVisible(input: EntryPointInput): boolean {
  if (!input.latest) return false;
  switch (input.entry) {
    case "help-feedback":
    case "settings-history":
    case "workspace":
    case "home-card":
      return input.viewer !== "public";
    case "popup-announcement":
      // Decided by eligibility.ts announcementDecision, then by Popup Studio.
      return input.viewer === "student";
    case "public-whats-new":
      return true;
  }
}
