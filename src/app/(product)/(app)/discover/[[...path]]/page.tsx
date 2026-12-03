import { notFound } from "next/navigation";
import { DiscoverWorkspace } from "@/components/discover/discover-page";
import { RELEASE_CATALOG } from "@/lib/discover/catalog";
import { discoverPaths, parseDiscoverPath } from "@/lib/discover/integration";
import { discoverMode } from "@/lib/discover/mode";
import { discoverView } from "@/lib/discover/view";

/* ════════════════════════════════════════════════════════════════
   PROJECT DISCOVER — /discover
   Every address the workspace answers is built here at build time
   (generateStaticParams), and nothing else is a page: an unknown
   release, chapter or word is a 404 (dynamicParams = false). Each page
   is drawn from the catalog on the server, so the browser gets the
   words it shows and none of the catalog, the inventory or the
   validator.

   Only where Discover is a preview (lib/discover/mode.ts: a Vercel
   Preview, local builds, the tests). In production there are no
   addresses at all, so /discover is a 404 there whatever is set.
   Like every app page it sits behind the account gate, with noindex.
   ════════════════════════════════════════════════════════════════ */

export const dynamicParams = false;

export function generateStaticParams(): { path: string[] }[] {
  if (discoverMode() !== "preview") return [];
  return discoverPaths(RELEASE_CATALOG).map((path) => ({ path }));
}

export default async function DiscoverRoutePage({ params }: { params: Promise<{ path?: string[] }> }) {
  if (discoverMode() !== "preview") notFound();
  const { path = [] } = await params;
  const parsed = parseDiscoverPath(`/discover/${path.map((p) => decodeURIComponent(p)).join("/")}`);
  if (!parsed || parsed.base !== "/discover") notFound();
  const view = discoverView(parsed.route);
  if (!view) notFound();
  return <DiscoverWorkspace view={view} />;
}
