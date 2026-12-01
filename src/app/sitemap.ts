import type { MetadataRoute } from "next";
import { sitemapEntries } from "@/lib/seo/sitemap";
import { getAllPublicChangelog, getAllPublicReviews } from "@/lib/platform/public-content";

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
 * The published changelog and reviews are the only part that needs the
 * database. If it can't be read at all, the sitemap still lists every
 * other page, and the failure is logged for Vercel's logs rather than
 * turning the whole sitemap into an error.
 */
export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [changelog, reviews] = await Promise.all([getAllPublicChangelog(), getAllPublicReviews()]);
  for (const [name, list] of [["changelog", changelog], ["reviews", reviews]] as const) {
    if (list.state !== "ok" && list.reason !== "Supabase is not configured") {
      console.error(`[sitemap] ${name}: ${list.state} (${list.reason ?? "no reason"}); listed ${list.items.length} from it.`);
    }
  }
  return sitemapEntries({
    changelog: changelog.items,
    changelogKnownEmpty: changelog.state === "ok" && changelog.items.length === 0,
    reviews: reviews.items,
  });
}
