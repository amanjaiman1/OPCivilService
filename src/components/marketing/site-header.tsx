import Link from "next/link";
import { Logo } from "@/components/layout/logo";
import { PAGES } from "@/lib/seo/pages";
import { AccountLinks } from "./account-links";
import { InstallAppButton } from "./install-app";
import { MobileSiteMenu } from "./mobile-site-menu";
import { Container } from "./ui";

/** The header's links. The Creator page joins them where there is room for it (from 1280px) and in the menu. */
const NAV = [PAGES.features, PAGES.resources, PAGES.blog, PAGES.about].map(({ path, label }) => ({ path, label }));
const CREATOR_LINK = { path: PAGES.creator.path, label: "Creator" };

/**
 * Public site navigation: crawlable links, a quiet translucent bar that
 * stays on top while the page scrolls, and a native menu on phones.
 */
export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-line/70 bg-ink/75 backdrop-blur-xl backdrop-saturate-150 print:hidden">
      <Container className="flex h-16 items-center gap-2 sm:gap-4 lg:gap-6">
        <Link href="/" className="flex shrink-0 items-center gap-2.5 rounded-full" aria-label="DoOrDie home">
          <Logo className="h-7 w-7" />
          <span className="font-display text-lg font-bold tracking-tightest text-paper">DoOrDie</span>
        </Link>

        <nav aria-label="Main" className="hidden flex-1 justify-center lg:flex">
          <ul className="flex items-center gap-0.5">
            {[...NAV, CREATOR_LINK].map((p) => (
              <li key={p.path} className={p === CREATOR_LINK ? "hidden xl:block" : undefined}>
                <Link
                  href={p.path}
                  className="inline-flex h-9 items-center rounded-full px-3.5 text-[0.9rem] font-medium tracking-snugg text-paper/70 transition-colors duration-200 hover:bg-paper/[0.05] hover:text-paper"
                >
                  {p.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <div className="ml-auto flex shrink-0 items-center gap-2 lg:ml-0">
          <InstallAppButton />
          <div className="hidden lg:block">
            <AccountLinks />
          </div>
        </div>

        <MobileSiteMenu pages={[...NAV, CREATOR_LINK]} />
      </Container>
    </header>
  );
}
