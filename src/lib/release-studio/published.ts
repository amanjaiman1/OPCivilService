/* ════════════════════════════════════════════════════════════════
   PROJECT DISCOVER — what students and the public site read
   On the server only. Where Discover is live (lib/discover/mode.ts),
   published releases come from the database's platform_public_discover_*
   functions, which return published revisions and nothing else, read
   with the public anon key and cached by Next under one tag
   (PUBLIC_TAGS.discover), which Release Studio clears whenever it
   publishes, rolls back, archives or links an announcement. In the
   owner's preview they come from the code catalog's drafts, built on
   the spot and marked as such. Where Discover is off, there is nothing.

   The cache is kept for a day when nothing clears it. Every change a
   student could see clears the tag, so the day is only a safety net
   (a read that failed while the site was built heals by then). It is
   long on purpose: the app's layout reads the summary, so where
   Discover is live every app page is rebuilt when it expires, and each
   rebuild is a Vercel ISR write of about 110 KB (see
   docs/discover/PHASE_03_REPORT.md, "Performance and the free tier").

   Every answer is read strictly (summary.ts, snapshot.ts,
   public-view.ts): a malformed one is nothing, never a broken page.
   ════════════════════════════════════════════════════════════════ */

import { discoverMode } from "@/lib/discover/mode";
import type { DiscoverRoute } from "@/lib/discover/integration";
import { publicViewOf, readPublicView, type PublicReleaseView } from "@/lib/discover/public-view";
import { readSnapshot, type ReleaseSnapshot } from "@/lib/discover/snapshot";
import { briefOf, readSummary, type DiscoverSummary } from "@/lib/discover/summary";
import { catalogSnapshots, discoverView, historyFromBriefs, latestOf, runningInventory, type DiscoverView } from "@/lib/discover/view";
import { callPublicRpc, publicRpc, PUBLIC_TAGS, PublicContentUnavailable } from "@/lib/platform/public-content";

const building = () => process.env.NEXT_PHASE === "phase-production-build";

/**
 * How long a published answer is kept when nothing clears its tag: a day.
 * The /discover and /whats-new pages say the same (their `revalidate`,
 * which has to be written out there; tests/discover-studio.test.ts keeps
 * them equal).
 */
export const DISCOVER_REVALIDATE_SECONDS = 86_400;

/** The catalog's drafts, for the owner's preview: never archived ones. */
function previewSnapshots(): ReleaseSnapshot[] {
  return catalogSnapshots().filter((s) => s.release.status !== "archived");
}

type IndexRead = { summary: DiscoverSummary | null; state: "ok" | "off" | "absent" | "failed" };

async function readIndex(): Promise<IndexRead> {
  const mode = discoverMode();
  if (mode === "off") return { summary: null, state: "off" };
  if (mode === "preview") {
    const releases = previewSnapshots().map((s) => briefOf(s)).sort((a, b) => b.lastPr - a.lastPr);
    return { summary: { source: "preview", releases, retiredCampaigns: [] }, state: "ok" };
  }
  const out = await callPublicRpc<{ releases?: unknown; retiredCampaigns?: unknown }>("platform_public_discover_index", {}, PUBLIC_TAGS.discover, DISCOVER_REVALIDATE_SECONDS);
  if (out.state === "ok") {
    const summary = readSummary({ source: "published", releases: out.data?.releases ?? [], retiredCampaigns: out.data?.retiredCampaigns ?? [] });
    if (!summary) console.error("[discover] the published releases don't read back; entry points show nothing.");
    return { summary, state: summary ? "ok" : "absent" };
  }
  if (out.state !== "off") console.error(`[discover] the published releases couldn't be read (${out.state}: ${out.reason}); entry points show nothing.`);
  return { summary: null, state: out.state };
}

/**
 * The releases every entry point knows about, or null where there are none
 * to know (Discover off, Release Studio's migration not applied, or the
 * database can't be read: entry points then show nothing, and nothing breaks).
 */
export async function loadDiscoverSummary(): Promise<DiscoverSummary | null> {
  return (await readIndex()).summary;
}

/** One published release's frozen snapshot, by id or address; null when there is no such published release. */
async function publishedSnapshot(key: string): Promise<ReleaseSnapshot | null> {
  const out = await callPublicRpc<{ snapshot?: unknown } | null>("platform_public_discover_release", { p_key: key }, PUBLIC_TAGS.discover, DISCOVER_REVALIDATE_SECONDS);
  if (out.state === "ok") {
    if (!out.data) return null;
    const snap = readSnapshot(out.data.snapshot, { status: "published" });
    if (!snap) console.error(`[discover] the published snapshot of "${key}" doesn't read back; it isn't shown.`);
    return snap;
  }
  if (out.state === "failed" && !building()) throw new PublicContentUnavailable("platform_public_discover_release", out.reason);
  if (out.state !== "off") console.error(`[discover] "${key}" couldn't be read (${out.state}); showing nothing.`);
  return null;
}

/**
 * The page a /discover address shows, or null for a 404. Live: published
 * revisions only, each feature's availability as the running version has
 * it. Preview: the catalog's drafts.
 */
export async function loadDiscoverView(route: DiscoverRoute): Promise<DiscoverView | null> {
  const mode = discoverMode();
  if (mode === "off") return null;
  if (mode === "preview") return discoverView(route, { releases: previewSnapshots() });
  const { summary, state } = await readIndex();
  if (!summary) {
    // A passing failure keeps the last good page; nothing is cached as "no release". A
    // missing migration (or no Supabase here) won't pass by waiting: there is no release.
    if (state === "failed" && !building()) throw new PublicContentUnavailable("platform_public_discover_index", "unreadable");
    return null;
  }
  if (route.kind === "history") return summary.releases.length ? historyFromBriefs(summary.releases) : null;
  const key = route.kind === "latest" ? summary.releases[0]?.id : route.release;
  if (!key) return null;
  const known = summary.releases.find((b) => b.id === key || b.slug === key);
  if (!known) return null;
  const snap = await publishedSnapshot(known.id);
  if (!snap) return null;
  return discoverView(route.kind === "latest" ? { kind: "release", release: snap.release.id } : route, { releases: [snap], inventory: runningInventory() });
}

export interface WhatsNewPage {
  source: "preview" | "published";
  /** Every release with a public page, newest first. */
  releases: { key: string; slug: string; title: string; subtitle: string; publishedAt: string | null; revisedAt: string | null }[];
  /** The one asked for (the newest when none is named), or null. */
  view: (PublicReleaseView & { revisedAt: string | null }) | null;
  /** The database answered (or this is the preview): "nothing" is then known, and the page may say so to crawlers. */
  known: boolean;
}

/** What /whats-new shows. A passing failure throws while the site runs, like the rest of the public site. */
export async function loadWhatsNew(key?: string): Promise<WhatsNewPage | null> {
  const mode = discoverMode();
  if (mode === "off") return null;
  if (mode === "preview") {
    const snaps = previewSnapshots();
    const views = snaps.map((s) => publicViewOf(s)).filter((v): v is PublicReleaseView => v !== null).sort((a, b) => b.lastPr - a.lastPr);
    const pick = key ? views.find((v) => v.id === key || v.slug === key) : views[0];
    return {
      source: "preview",
      releases: views.map((v) => ({ key: v.id, slug: v.slug, title: v.title, subtitle: v.subtitle, publishedAt: v.publishedAt, revisedAt: null })),
      view: pick ? { ...pick, revisedAt: null } : null,
      known: true,
    };
  }
  const data = await publicRpc<{ releases?: unknown; view?: unknown }>("platform_public_discover_page", key ? { p_key: key } : {}, PUBLIC_TAGS.discover, DISCOVER_REVALIDATE_SECONDS);
  if (!data) return { source: "published", releases: [], view: null, known: false };
  const releases = (Array.isArray(data.releases) ? data.releases : []).flatMap((r) => {
    const x = r as Record<string, unknown>;
    return typeof x?.key === "string" && typeof x.slug === "string" && typeof x.title === "string" && typeof x.subtitle === "string"
      ? [{ key: x.key, slug: x.slug, title: x.title, subtitle: x.subtitle, publishedAt: typeof x.publishedAt === "string" ? x.publishedAt : null, revisedAt: typeof x.revisedAt === "string" ? x.revisedAt : null }]
      : [];
  });
  const view = readPublicView(data.view);
  const revisedAt = typeof (data.view as Record<string, unknown> | null)?.revisedAt === "string" ? ((data.view as Record<string, unknown>).revisedAt as string) : null;
  return { source: "published", releases, view: view ? { ...view, revisedAt } : null, known: true };
}

/** The newest release in the owner's preview, for words that name it. */
export function previewLatestTitle(): string | null {
  return latestOf(previewSnapshots())?.release.title ?? null;
}
