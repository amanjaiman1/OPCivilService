import { pageMetadata } from "@/lib/seo/metadata";
import { PAGES } from "@/lib/seo/pages";
import { filmVideo, softwareApplication } from "@/lib/seo/schema";
import { getPublicChangelog, getYouAsked } from "@/lib/platform/public-content";
import { SIGNING_OUT_KEY } from "@/lib/sign-out-marker";
import { JsonLd } from "@/components/seo/json-ld";
import { RevealOnScroll } from "@/components/marketing/creator/reveal";
import { DemoInvite, ProductEvolution } from "@/components/marketing/home-sections";
import { Hero } from "@/components/marketing/home/hero";
import { SignatureFeatures } from "@/components/marketing/home/signature-features";
import { homeFeatureList } from "@/components/marketing/home/signature";
import { ConnectedSystem } from "@/components/marketing/home/connected-system";
import { CreatorIntroduction } from "@/components/marketing/home/creator-introduction";
import { EcosystemBento } from "@/components/marketing/home/ecosystem-bento";
import { ExplorerSection } from "@/components/marketing/home/explorer-section";
import { HomeReviews } from "@/components/marketing/home/home-reviews";
import { TrustSection } from "@/components/marketing/home/trust-section";
import { ResourceSection } from "@/components/marketing/home/resource-section";
import { FaqSection } from "@/components/marketing/home/faq-section";
import { ClosingCta } from "@/components/marketing/home/closing-cta";
import styles from "@/components/marketing/home/home.module.css";

export const metadata = pageMetadata(PAGES.home);
// Reviews and the changelog come from the database: refreshed every five minutes at most.
export const revalidate = 300;

/**
 * Runs only on a full page load of "/" (typing the address, an old bookmark or
 * an installed app); following a link to the home page from elsewhere on the
 * site runs nothing. Crawlers carry neither a session nor an email link, so
 * they always get the page below.
 *
 * 1. An email link that landed here: Supabase falls back to the Site URL when
 *    a link's own destination isn't in its Redirect URLs list. This page has
 *    no account code, so the link's tokens (in the #fragment) are handed to
 *    the page that does: the password-reset screen for a reset link, the
 *    confirmation screen for anything else.
 * 2. Someone already signed in on this browser came for their dashboard, not
 *    the brochure.
 */
// An account whose sign-out is still finishing on this device (lib/sign-out-marker.ts) isn't signed in.
const HOME_REDIRECTS = `try{var h=location.hash;if(/(^|[#&])(access_token|error_description|error_code)=/.test(h)){location.replace((/(^|[#&])type=recovery(&|$)/.test(h)?'/reset-password':'/auth/callback')+h)}else{var s=JSON.parse(localStorage.getItem('upsc-chronicle-auth')||'null');if(s&&s.user&&s.user.id&&s.user.id!==localStorage.getItem('${SIGNING_OUT_KEY}'))location.replace('/dashboard')}}catch(e){}`;

const FILM_SCHEMA = filmVideo();

/**
 * One story, in the order content/home.ts sets out (HOME_SECTIONS): DoOrDie
 * 2.0 and its film, the two signature tools (Echo and Focus Mode, where the
 * build offers them), how the parts fit together, the person who built it,
 * the product (everything in it, then six screens up close), the demo, what
 * students say (or that none have yet), how data is handled, what changed
 * and what's available, guides and tools, questions, and the way in. Every
 * section is a server component; the only scripts of its own are the film's
 * play button, the screen tabs and the scroll reveal.
 */
export default async function HomePage() {
  const [changelog, asked] = await Promise.all([getPublicChangelog(3), getYouAsked(3)]);
  return (
    <div id="home" className={styles.home}>
      <script dangerouslySetInnerHTML={{ __html: HOME_REDIRECTS }} />
      <JsonLd data={softwareApplication(homeFeatureList())} />
      <JsonLd data={FILM_SCHEMA} />

      <Hero />
      <SignatureFeatures />
      <ConnectedSystem />
      <CreatorIntroduction />
      <EcosystemBento />
      <ExplorerSection />
      <DemoInvite />
      <HomeReviews />
      <TrustSection />
      <ProductEvolution changelog={changelog} asked={asked} />
      <ResourceSection />
      <FaqSection />
      <ClosingCta />

      <RevealOnScroll rootId="home" />
    </div>
  );
}
