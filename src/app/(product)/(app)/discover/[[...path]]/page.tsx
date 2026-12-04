import { notFound } from "next/navigation";
import { DiscoverWorkspace } from "@/components/discover/discover-page";
import { RELEASE_CATALOG } from "@/lib/discover/catalog";
import { discoverPaths, parseDiscoverPath } from "@/lib/discover/integration";
import { discoverMode } from "@/lib/discover/mode";
import { loadDiscoverView } from "@/lib/release-studio/published";

/* ════════════════════════════════════════════════════════════════
   PROJECT DISCOVER — /discover
   Each page is drawn on the server, so the browser gets the words it
   shows and none of the catalog, the inventory or the validator. An
   address that isn't a release, chapter or word of the workspace is a
   404; nothing is guessed.

     preview  the code catalog's drafts, every address built ahead
     live     only revisions published in Release Studio, built the
              first time someone opens them, then kept until the next
              publication, rollback or archive clears them, or a day
     off      no addresses at all (production, unless set to live)

   An unknown address is the not-found page. It is resolved inside the
   app's loading boundary, where Next has already answered 200, so its
   status is 200 (as /journal/<not-a-date>'s is); it says noindex and
   draws nothing of the workspace. Addresses aren't listed ahead
   (dynamicParams = false) because a release published in Release Studio
   has to be readable without a new build.

   Like every app page it sits behind the account gate, with noindex.
   ════════════════════════════════════════════════════════════════ */

// Rebuilt at once when Release Studio publishes, rolls back or archives; otherwise once a day at
// most (DISCOVER_REVALIDATE_SECONDS in lib/release-studio/published.ts).
export const revalidate = 86400;

export function generateStaticParams(): { path: string[] }[] {
  if (discoverMode() !== "preview") return [];
  return discoverPaths(RELEASE_CATALOG).map((path) => ({ path }));
}

export default async function DiscoverRoutePage({ params }: { params: Promise<{ path?: string[] }> }) {
  if (discoverMode() === "off") notFound();
  const { path = [] } = await params;
  const parsed = parseDiscoverPath(`/discover/${path.map((p) => decodeURIComponent(p)).join("/")}`);
  if (!parsed || parsed.base !== "/discover") notFound();
  const view = await loadDiscoverView(parsed.route);
  if (!view) notFound();
  return <DiscoverWorkspace view={view} />;
}
