import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { WhatsNewView } from "@/components/marketing/whats-new";
import { isDiscoverId } from "@/lib/discover/schema";
import { loadWhatsNew } from "@/lib/release-studio/published";
import { INDEXABLE, SITE } from "@/lib/seo/config";
import { pageMetadata } from "@/lib/seo/metadata";
import { PAGES } from "@/lib/seo/pages";

// Built the first time someone opens it, then kept until Release Studio publishes, rolls back or
// archives, or a day has passed (DISCOVER_REVALIDATE_SECONDS in lib/release-studio/published.ts).
export const revalidate = 86400;
export const dynamicParams = true;
export function generateStaticParams(): { release: string }[] {
  return [];
}

const pathOf = (slug: string) => `${PAGES.whatsNew.path}/${slug}`;

async function read(slug: string) {
  if (!isDiscoverId(slug)) return null;
  const data = await loadWhatsNew(slug);
  return data?.view && (data.view.slug === slug || data.view.id === slug) ? data : null;
}

/**
 * One public release at its own address. The newest one's page is
 * /whats-new itself, so this address names that as its canonical; an
 * earlier release is canonical here.
 */
export async function generateMetadata({ params }: { params: Promise<{ release: string }> }): Promise<Metadata> {
  const { release } = await params;
  const data = await read(release);
  if (!data?.view) return { title: { absolute: `Release not found | ${SITE.name}` }, robots: { index: false, follow: true } };
  const view = data.view;
  const latest = data.releases[0]?.key === view.id;
  const base = pageMetadata(
    { path: latest ? PAGES.whatsNew.path : pathOf(view.slug), title: `${view.title}: What's New in DoOrDie`, description: view.summary },
    { type: "article", publishedTime: view.publishedAt ?? undefined, modifiedTime: view.revisedAt ?? undefined },
  );
  return data.source === "preview" ? { ...base, robots: { index: false, follow: INDEXABLE } } : base;
}

export default async function WhatsNewReleasePage({ params }: { params: Promise<{ release: string }> }) {
  const { release } = await params;
  const data = await read(release);
  if (!data) notFound();
  return <WhatsNewView page={data} path={pathOf(release)} />;
}
