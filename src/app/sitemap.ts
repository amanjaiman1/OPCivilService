import type { MetadataRoute } from "next";
import { sitemapEntries, type SitemapRelease } from "@/lib/seo/sitemap";
import { getAllPublicChangelog, getAllPublicReviews } from "@/lib/platform/public-content";
import { discoverMode } from "@/lib/discover/mode";
import { loadWhatsNew } from "@/lib/release-studio/published";

/**
 * Every public, indexable page, at its canonical address, with the date its
 * content last changed (the rules are in lib/seo/sitemap.ts). The app, the
 * sign-in screens, the Admin Center and the API are never listed.
 *
 * Built on each request rather than stored, so a newly published entry is
 * listed at once. The database answers it uses are cached and tagged
 * (lib/platform/public-content.ts): a sitemap request costs at most one
 * call per page of results every five minutes, and while the database is
 * unreachable Next keeps answering with the last results it had.
 *
 * The published changelog, reviews and (where Discover is live) public
 * releases are the only parts that need the database. If one can't be read
 * at all, the sitemap still lists every other page, and the failure is
 * logged for Vercel's logs rather than turning the whole sitemap into an
 * error. A release is never listed from the owner's preview.
 */
export const dynamic = "force-dynamic";

async function publicReleases(): Promise<SitemapRelease[]> {
  if (discoverMode() !== "live") return [];
  try {
    const page = await loadWhatsNew();
    return (page?.releases ?? []).map((r) => ({ slug: r.slug, publishedAt: r.publishedAt, revisedAt: r.revisedAt }));
  } catch (e) {
    console.error(`[sitemap] whats-new: ${e instanceof Error ? e.message : "unavailable"}; listed none.`);
    return [];
  }
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [changelog, reviews, whatsNew] = await Promise.all([getAllPublicChangelog(), getAllPublicReviews(), publicReleases()]);
  for (const [name, list] of [["changelog", changelog], ["reviews", reviews]] as const) {
    if (list.state !== "ok" && list.reason !== "Supabase is not configured") {
      console.error(`[sitemap] ${name}: ${list.state} (${list.reason ?? "no reason"}); listed ${list.items.length} from it.`);
    }
  }
  return sitemapEntries({
    changelog: changelog.items,
    changelogKnownEmpty: changelog.state === "ok" && changelog.items.length === 0,
    reviews: reviews.items,
    whatsNew,
  });
}
