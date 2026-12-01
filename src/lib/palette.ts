/*
 * What the search palette offers and how it matches a search: every page
 * the account may open (lib/nav-spec.ts, so the menu and the palette list
 * the same pages), then the feature tour. Shared by the web's command
 * palette and the native app's, which draw the icons from their own Lucide
 * packages by these names.
 */
import { canAccessFeature, featureForPath, type FeatureAccess } from "./features";
import { searchableNavSpecs, type NavIconName } from "./nav-spec";

/** A page to go to, or the feature tour. */
export interface PaletteEntry {
  key: string;
  label: string;
  short: string;
  /** A page's icon from nav-spec, or the tour's compass. */
  icon: NavIconName | "Compass";
  /** What a search is matched against, each in lower case. */
  terms: string[];
  /** The page. The feature tour has none. */
  href?: string;
}

export const PALETTE_ENTRIES: PaletteEntry[] = [
  ...searchableNavSpecs.map((i) => ({
    key: i.href,
    label: i.label,
    short: i.short,
    icon: i.icon,
    terms: [i.label, i.short, i.href].map((t) => t.toLowerCase()),
    href: i.href,
  })),
  {
    key: "tour",
    label: "Feature tour",
    short: "A short look at what every page does",
    icon: "Compass",
    terms: ["feature tour", "a short look at what every page does", "help", "guide", "tutorial", "walkthrough", "what's new"],
  },
];

/** The entries for a search, in the palette's order: pages the account may open, and the tour. */
export function paletteResults(query: string, access: FeatureAccess): PaletteEntry[] {
  // Entries without an address (the tour) aren't pages, so they always stay.
  const items = PALETTE_ENTRIES.filter((i) => {
    if (!i.href) return true;
    const feature = featureForPath(i.href);
    return !feature || canAccessFeature(access, feature);
  });
  const q = query.trim().toLowerCase();
  if (!q) return items;
  return items.filter((i) => i.terms.some((t) => t.includes(q)));
}
