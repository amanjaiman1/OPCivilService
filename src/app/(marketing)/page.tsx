import Link from "next/link";
import {
  ArrowRight,
  Download,
  Layers,
  Lock,
  Smartphone,
} from "lucide-react";
import { pageMetadata } from "@/lib/seo/metadata";
import { PAGES, RESOURCE_PAGES } from "@/lib/seo/pages";
import { filmVideo, softwareApplication } from "@/lib/seo/schema";
import { InstallAppInline } from "@/components/marketing/install-app-inline";
import { TestimonialStrip } from "@/components/marketing/testimonials";
import { DemoInvite, ProductStatusBand, RecentImprovements } from "@/components/marketing/home-sections";
import { Hero } from "@/components/marketing/home/hero";
import { ConnectedSystem } from "@/components/marketing/home/connected-system";
import { CreatorIntroduction } from "@/components/marketing/home/creator-introduction";
import { FilmSection } from "@/components/marketing/home/film-section";
import { EcosystemBento } from "@/components/marketing/home/ecosystem-bento";
import { ExplorerSection } from "@/components/marketing/home/explorer-section";
import { RevealOnScroll } from "@/components/marketing/creator/reveal";
import styles from "@/components/marketing/home/home.module.css";
import { FEATURE_LIST } from "@/content/home";
import { getPublicChangelog, getYouAsked } from "@/lib/platform/public-content";
import { JsonLd } from "@/components/seo/json-ld";
import {
  Band,
  Container,
  CtaBanner,
  Faq,
  FeatureCard,
  SectionHeading,
  type FaqItem,
} from "@/components/marketing/ui";
import { POSTS, postPath } from "@/content/blog";
import { SIGNING_OUT_KEY } from "@/lib/sign-out-marker";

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
const FILM_SCHEMA = filmVideo();

// An account whose sign-out is still finishing on this device (lib/sign-out-marker.ts) isn't signed in.
const HOME_REDIRECTS = `try{var h=location.hash;if(/(^|[#&])(access_token|error_description|error_code)=/.test(h)){location.replace((/(^|[#&])type=recovery(&|$)/.test(h)?'/reset-password':'/auth/callback')+h)}else{var s=JSON.parse(localStorage.getItem('upsc-chronicle-auth')||'null');if(s&&s.user&&s.user.id&&s.user.id!==localStorage.getItem('${SIGNING_OUT_KEY}'))location.replace('/dashboard')}}catch(e){}`;

const FAQS: FaqItem[] = [
  {
    q: "What is a UPSC preparation tracker?",
    a: (
      <>
        A place to record your preparation and see what it adds up to: what you studied each day and for how long, how
        much of the syllabus you have covered, what is due for revision, and how your mock tests are going. In DoOrDie
        these live in one account and feed each other: a day&apos;s entry counts toward your streak, goals and weekly
        review, and a revision you log moves both its schedule and the topic&apos;s confidence.
      </>
    ),
  },
  {
    q: "How do I track UPSC syllabus completion?",
    a: (
      <>
        Each subject is split into topics. You mark every topic as untouched, learning, revised or mastered and can set
        your confidence in it. The{" "}
        <Link href={PAGES.syllabus.path} className="font-semibold text-accent hover:underline">
          syllabus tracker
        </Link>{" "}
        then shows how much of the syllabus is at each stage, paper by paper, and points out topics you have not touched
        for 45 days or more.
      </>
    ),
  },
  {
    q: "Can I track Prelims and Mains preparation separately?",
    a: (
      <>
        Partly. Subjects are organised by paper (GS I to IV, Essay, CSAT, your optional and current affairs), so you can
        see coverage for each one. Mocks are logged by type (Prelims GS, CSAT, Mains GS, Essay, Optional or sectional)
        and analysed separately. There is no separate Prelims mode for the syllabus, because Prelims GS draws on the same
        subjects.
      </>
    ),
  },
  {
    q: "Can I keep a daily study log?",
    a: (
      <>
        Yes. The{" "}
        <Link href={PAGES.daily.path} className="font-semibold text-accent hover:underline">
          daily journal
        </Link>{" "}
        has one entry per day: hours per subject, topics completed, revisions, books, mocks, current affairs, your mood,
        energy and focus, and the day&apos;s wins, failures and lessons. Every past day stays searchable.
      </>
    ),
  },
  {
    q: "Can I track revisions?",
    a: (
      <>
        Yes. Anything you add to the revision queue comes back at growing gaps of 1, 3, 7, 14, 30 and 60 days. Mark it
        remembered and the next gap is longer; forget it and it starts again. You can tick revisions off in the{" "}
        <Link href={PAGES.revision.path} className="font-semibold text-accent hover:underline">
          revision tracker
        </Link>{" "}
        or in the day&apos;s journal entry. Mistakes from mocks get their own review schedule too.
      </>
    ),
  },
  {
    q: "Can I see how my preparation is progressing?",
    a: (
      <>
        Yes. The dashboard and study heatmap show hours, streaks and consistency. Mock analytics show score and accuracy
        trends. Goals and habits track themselves from your data, and weekly, monthly and custom reviews are measured for
        you, so you only add what the numbers meant. See the{" "}
        <Link href={PAGES.progress.path} className="font-semibold text-accent hover:underline">
          progress tracker
        </Link>
        .
      </>
    ),
  },
  {
    q: "Can I use it on more than one device?",
    a: (
      <>
        Yes. Sign in on any phone, tablet or computer with a modern browser and your data follows your account. You can
        also install it as an app from the browser. It keeps working offline and syncs when you are back online.
      </>
    ),
  },
  {
    q: "How is DoOrDie different from a general study planner or to-do app?",
    a: (
      <>
        It is built around the Civil Services Examination rather than tasks in general. The syllabus is already split
        by paper (GS I to IV, Essay, CSAT, your optional and current affairs), Prelims mocks are scored with UPSC&apos;s
        negative marking, revision follows a spaced schedule, and mistakes from mocks come back for review. Those parts
        are connected: one journal entry moves your hours, streak, goals, habits and weekly review at once, which a
        to-do list or a general planner leaves you to work out by hand.
      </>
    ),
  },
  {
    q: "Is DoOrDie free?",
    a: (
      <>
        Yes. DoOrDie is a free UPSC tracker, and all of it is free: the syllabus tracker, daily study journal, spaced
        revision, mock analytics, mistake notebook, goals, habits, Roadmap, reviews, Personal Diary and Study Coach.
        There is no paid plan, no trial and there are no ads.
      </>
    ),
  },
  {
    q: "Do I need to register?",
    a: (
      <>
        To keep a tracker, yes. An account keeps your data private to you and lets it sync between devices. You need an
        email address and a password. The{" "}
        <Link href={PAGES.resources.path} className="font-semibold text-accent hover:underline">
          free tools
        </Link>{" "}
        on this site work without an account.
      </>
    ),
  },
];

/**
 * The order is the case for DoOrDie, made honestly: what it is, the product
 * itself (screens, then the demo), what students say (or that none have yet),
 * how it works, how data is handled, what changed lately, what's available,
 * and the way in.
 */
export default async function HomePage() {
  const guides = POSTS.slice(0, 3);
  const [changelog, asked] = await Promise.all([getPublicChangelog(3), getYouAsked(3)]);
  return (
    <div id="home" className={styles.home}>
      <script dangerouslySetInnerHTML={{ __html: HOME_REDIRECTS }} />
      <JsonLd data={softwareApplication(FEATURE_LIST)} />

      <Hero />
      <ConnectedSystem />
      <CreatorIntroduction />
      <JsonLd data={FILM_SCHEMA} />
      <FilmSection />

      <EcosystemBento />
      <ExplorerSection />

      {/* ── Try it: the demo ────────────────────────────────── */}
      <DemoInvite />

      {/* ── Student experiences: published reviews, or the honest "none yet" ── */}
      <TestimonialStrip placement="home" tone="raised" />

      {/* ── Trust ────────────────────────────────────────────── */}
      <Band labelledBy="trust-title">
        <Container>
          <SectionHeading
            id="trust-title"
            eyebrow="Your data"
            title="Built for a long and private preparation"
          />
          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <FeatureCard icon={Lock} title="Private to your account">
              Each account&apos;s data is kept separate by the database itself, not only by the app. Other users can
              never read your journal.
            </FeatureCard>
            <FeatureCard icon={Download} title="Export or delete any time">
              Download all of your data as a file from Settings. Delete your account and everything in it whenever you
              choose.
            </FeatureCard>
            <FeatureCard icon={Smartphone} title="Works on any device">
              Use it in the browser on a phone or laptop, or install it as an app. It works offline and syncs when you
              reconnect.
              <InstallAppInline />
            </FeatureCard>
            <FeatureCard icon={Layers} title="Independent">
              DoOrDie is a preparation tool, not affiliated with or endorsed by UPSC.{" "}
              <Link href={PAGES.disclaimer.path} className="font-semibold text-accent hover:underline">
                Read the disclaimer
              </Link>
              .
            </FeatureCard>
          </div>
          <Link href={PAGES.trust.path} className="mt-6 inline-flex items-center gap-1.5 text-sm font-semibold text-accent hover:underline">
            How DoOrDie handles your data, in the Trust Center <ArrowRight className="h-4 w-4" aria-hidden />
          </Link>
        </Container>
      </Band>

      {/* ── Recent improvements, then what's available ───────── */}
      <RecentImprovements changelog={changelog} asked={asked} />
      <ProductStatusBand />

      {/* ── FAQ ──────────────────────────────────────────────── */}
      <Band tone="raised" labelledBy="faq-title">
        <Container className="max-w-3xl">
          <SectionHeading id="faq-title" eyebrow="Questions" title="Frequently asked questions" />
          <div className="mt-8">
            <Faq items={FAQS} />
          </div>
        </Container>
      </Band>

      {/* ── Guides and tools ─────────────────────────────────── */}
      <Band labelledBy="guides-title">
        <Container>
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <SectionHeading
              id="guides-title"
              eyebrow="Guides and free tools"
              title="Practical help for running your preparation"
            />
            <Link href={PAGES.blog.path} className="inline-flex items-center gap-1.5 text-sm font-semibold text-accent hover:underline">
              All guides <ArrowRight className="h-4 w-4" aria-hidden />
            </Link>
          </div>
          <ul className="mt-8 grid gap-4 md:grid-cols-3">
            {guides.map((p) => (
              <li key={p.slug}>
                <Link
                  href={postPath(p.slug)}
                  className="group flex h-full flex-col rounded-2xl border border-line bg-card p-6 shadow-soft transition-all hover:-translate-y-0.5 hover:border-accent/35"
                >
                  <span className="eyebrow">{p.topic}</span>
                  <span className="mt-2 font-display text-lg font-bold leading-snug tracking-snugg text-paper group-hover:text-accent">
                    {p.title}
                  </span>
                  <span className="mt-2 flex-1 text-sm leading-relaxed text-paper/60">{p.excerpt}</span>
                  <span className="mt-4 text-xs text-paper/50">{p.readingMinutes} min read</span>
                </Link>
              </li>
            ))}
          </ul>
          <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {RESOURCE_PAGES.map((r) => (
              <Link
                key={r.path}
                href={r.path}
                className="flex items-center justify-between gap-3 rounded-2xl border border-line bg-paper/[0.03] px-5 py-4 text-sm font-semibold text-paper transition-colors hover:border-accent/35 hover:text-accent"
              >
                {r.label}
                <ArrowRight className="h-4 w-4 shrink-0" aria-hidden />
              </Link>
            ))}
          </div>
        </Container>
      </Band>

      <CtaBanner />
      <RevealOnScroll rootId="home" />
    </div>
  );
}
