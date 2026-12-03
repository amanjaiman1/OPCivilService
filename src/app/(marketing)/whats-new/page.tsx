import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { WhatsNewView } from "@/components/marketing/whats-new";
import { loadWhatsNew } from "@/lib/release-studio/published";
import { INDEXABLE } from "@/lib/seo/config";
import { pageMetadata } from "@/lib/seo/metadata";
import { PAGES } from "@/lib/seo/pages";

const page = PAGES.whatsNew;
// Rebuilt at once when Release Studio publishes, rolls back or archives; otherwise once a day
// at most (DISCOVER_REVALIDATE_SECONDS in lib/release-studio/published.ts).
export const revalidate = 86400;

/**
 * The latest public release (Project DISCOVER). A 404 wherever Discover is
 * off. Kept out of search results while it has nothing published (the empty
 * shell) and always in the owner's preview, where it shows a draft; the
 * sitemap leaves it out then too (lib/seo/sitemap.ts).
 */
export async function generateMetadata(): Promise<Metadata> {
  const data = await loadWhatsNew();
  if (!data) return { title: { absolute: "Page not found | DoOrDie" }, robots: { index: false, follow: false } };
  const base = pageMetadata(page, data.view ? { type: "article", publishedTime: data.view.publishedAt ?? undefined, modifiedTime: data.view.revisedAt ?? undefined } : {});
  const hidden = data.source === "preview" || (data.known && !data.view);
  return hidden ? { ...base, robots: { index: false, follow: INDEXABLE } } : base;
}

export default async function WhatsNewPage() {
  const data = await loadWhatsNew();
  if (!data) notFound();
  return <WhatsNewView page={data} path={page.path} />;
}
