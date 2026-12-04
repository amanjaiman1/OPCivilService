import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { PageHero } from "@/components/marketing/page-hero";
import { Band, Container, CtaBanner } from "@/components/marketing/ui";
import { PAGES } from "@/lib/seo/pages";
import type { WhatsNewPage } from "@/lib/release-studio/published";

/* ════════════════════════════════════════════════════════════════
   /whats-new — a release, for anyone
   A marketing page drawn entirely on the server: no app code, no
   account, no progress, nothing about the team, and the public site's
   own analytics rules (lib/analytics-isolation.ts). Only what the
   release's public view holds (lib/discover/public-view.ts): its
   public-safe features and links to public pages. Students explore
   the full release, with its samples, in the app (/discover).
   ════════════════════════════════════════════════════════════════ */

const date = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" }) : null);

export function WhatsNewView({ page, path }: { page: WhatsNewPage; path: string }) {
  const view = page.view;
  if (!view) {
    return (
      <>
        <PageHero
          crumbs={[{ name: PAGES.whatsNew.label, path: PAGES.whatsNew.path }]}
          eyebrow="What's new"
          title="What's new in DoOrDie"
          intro={<p>The story of each release of DoOrDie: what changed, why it helps your preparation and how to start using it.</p>}
        />
        <Band className="pt-0 sm:pt-0">
          <Container className="max-w-3xl">
            <div className="rounded-2xl border border-dashed border-line bg-paper/[0.02] px-6 py-14 text-center" data-testid="whats-new-empty">
              <p className="text-base font-semibold text-paper">Nothing here yet</p>
              <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-paper/60">
                The first release appears here when it&apos;s published. Every update so far is in the{" "}
                <Link href={PAGES.changelog.path} className="font-semibold text-accent hover:underline">
                  changelog
                </Link>
                .
              </p>
            </div>
          </Container>
        </Band>
        <CtaBanner track="cta_whats_new_footer" />
      </>
    );
  }
  const published = date(view.publishedAt);
  const revised = date(view.revisedAt);
  const earlier = page.releases.filter((r) => r.key !== view.id);
  return (
    <>
      <PageHero
        crumbs={[{ name: PAGES.whatsNew.label, path: PAGES.whatsNew.path }, ...(path !== PAGES.whatsNew.path ? [{ name: view.title, path }] : [])]}
        eyebrow="What's new"
        title={view.title}
        intro={
          <>
            <p>{view.summary}</p>
            {(published || page.source === "preview") && (
              <p className="mt-3 text-sm text-paper/55" data-testid="whats-new-dates">
                {page.source === "preview" ? "Preview · not published" : `Published ${published}${revised && revised !== published ? ` · updated ${revised}` : ""}`}
              </p>
            )}
          </>
        }
        cta="cta_whats_new_hero"
      />
      <Band className="pt-0 sm:pt-0" labelledBy="whats-new-chapters">
        <Container className="max-w-3xl">
          <h2 id="whats-new-chapters" className="sr-only">
            What changed
          </h2>
          <ol className="space-y-12" data-testid="whats-new-chapters">
            {view.chapters.map((c) => (
              <li key={c.id} data-chapter={c.id}>
                <article aria-labelledby={`chapter-${c.id}`}>
                  {c.eyebrow && <p className="eyebrow">{c.eyebrow}</p>}
                  <h3 id={`chapter-${c.id}`} className="mt-1 font-display text-2xl font-bold tracking-tightest text-paper">
                    {c.title}
                  </h3>
                  <p className="mt-1 text-lg font-semibold text-paper/85">{c.headline}</p>
                  <p className="mt-3 text-[0.95rem] leading-relaxed text-paper/70">{c.introduced}</p>
                  <p className="mt-2 text-[0.95rem] leading-relaxed text-paper/70">{c.matters}</p>
                  <ul className="mt-5 grid gap-3 sm:grid-cols-2">
                    {c.features.map((f) => (
                      <li key={f.id} className="rounded-2xl border border-line bg-card p-4 shadow-soft">
                        <p className="text-[0.95rem] font-semibold text-paper">{f.name}</p>
                        <p className="mt-1 text-sm leading-relaxed text-paper/65">{f.summary}</p>
                        <p className="mt-2 text-sm leading-relaxed text-paper/80">{f.benefit}</p>
                      </li>
                    ))}
                  </ul>
                  {c.links.length > 0 && (
                    <p className="mt-4 flex flex-wrap gap-x-5 gap-y-2">
                      {c.links.map((l) => (
                        <Link key={l.href} href={l.href} className="inline-flex items-center gap-1.5 text-sm font-semibold text-accent hover:underline">
                          {l.label} <ArrowRight className="h-4 w-4" aria-hidden />
                        </Link>
                      ))}
                    </p>
                  )}
                </article>
              </li>
            ))}
          </ol>

          {view.more.length > 0 && (
            <section className="mt-14" aria-labelledby="whats-new-more">
              <h2 id="whats-new-more" className="font-display text-xl font-bold tracking-tightest text-paper">
                Also in this release
              </h2>
              <ul className="mt-4 space-y-3">
                {view.more.map((f) => (
                  <li key={f.id}>
                    <p className="text-[0.95rem] font-semibold text-paper">{f.name}</p>
                    <p className="text-sm leading-relaxed text-paper/65">{f.summary}</p>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {view.notes.length > 0 && (
            <section className="mt-14" aria-labelledby="whats-new-notes">
              <h2 id="whats-new-notes" className="font-display text-xl font-bold tracking-tightest text-paper">
                Smaller fixes
              </h2>
              <ul className="mt-4 space-y-3">
                {view.notes.map((n) => (
                  <li key={n.id}>
                    <p className="text-[0.95rem] font-semibold text-paper">{n.title}</p>
                    <p className="text-sm leading-relaxed text-paper/65">{n.detail}</p>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <p className="mt-14 text-sm leading-relaxed text-paper/60">
            Already preparing with DoOrDie? Open <span className="font-semibold text-paper">Help &amp; feedback</span> or{" "}
            <span className="font-semibold text-paper">Settings</span> in the app to explore this release with samples you can try. Every change is also in the{" "}
            <Link href={PAGES.changelog.path} className="font-semibold text-accent hover:underline">
              changelog
            </Link>
            .
          </p>

          {earlier.length > 0 && (
            <section className="mt-14" aria-labelledby="whats-new-earlier">
              <h2 id="whats-new-earlier" className="font-display text-xl font-bold tracking-tightest text-paper">
                Earlier releases
              </h2>
              <ul className="mt-4 space-y-2">
                {earlier.map((r) => (
                  <li key={r.key}>
                    <Link href={`${PAGES.whatsNew.path}/${r.slug}`} className="text-[0.95rem] font-semibold text-accent hover:underline">
                      {r.title}
                    </Link>
                    <span className="text-sm text-paper/55"> · {r.subtitle}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </Container>
      </Band>
      <CtaBanner track="cta_whats_new_footer" />
    </>
  );
}
