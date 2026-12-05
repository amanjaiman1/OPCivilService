import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Check, GraduationCap } from "lucide-react";
import { pageMetadata } from "@/lib/seo/metadata";
import { PAGES } from "@/lib/seo/pages";
import { absoluteUrl } from "@/lib/seo/config";
import { creatorProfileGraph } from "@/lib/seo/schema";
import { CREATOR, CREATOR_PAGE } from "@/content/creator";
import { Breadcrumbs } from "@/components/seo/breadcrumbs";
import { JsonLd } from "@/components/seo/json-ld";
import { BrandMark } from "@/components/brand/brand-mark";
import { ButtonLink, Container, Screenshot } from "@/components/marketing/ui";
import { SAMPLE_NOTE, SHOTS } from "@/components/marketing/shots";
import { CreatorPortrait, SignaturePortrait } from "@/components/marketing/creator/portrait";
import { ProfileButtons, ProfileCards } from "@/components/marketing/creator/profile-links";
import { Journey } from "@/components/marketing/creator/journey";
import { EngineeringBento } from "@/components/marketing/creator/engineering";
import { RevealOnScroll } from "@/components/marketing/creator/reveal";
import styles from "@/components/marketing/creator/creator.module.css";
import { cn } from "@/lib/utils";

/* ════════════════════════════════════════════════════════════════
   THE CREATOR PAGE
   Aman Jaiman, the software engineer who created DoOrDie: who he is, why
   DoOrDie exists, the engineering behind it, and where to find him.

   A server component: the whole biography is in the HTML a crawler or a
   visitor without JavaScript receives. It reads nothing from Supabase, so
   it is built once, served from the edge and stays up whatever the
   database is doing. The only script of its own is the scroll reveal
   (reveal.tsx), which hides nothing until it runs.

   Facts and copy: content/creator.ts. Structured data: the ProfilePage
   and Person in lib/seo/schema.ts (creatorProfileGraph).
   ════════════════════════════════════════════════════════════════ */

const page = PAGES.creator;

export const metadata: Metadata = pageMetadata(page, {
  type: "profile",
  profile: { firstName: CREATOR.givenName, lastName: CREATOR.familyName },
  authors: [{ name: CREATOR.name, url: absoluteUrl(page.path) }],
});

type Vars = React.CSSProperties & Record<`--${string}`, string | number>;

/** Section numbers, in page order, so removing education renumbers the rest. */
const ORDER = ["engineer", ...(CREATOR.education ? ["education"] : []), "story", "engineering", "stack", "product", "philosophy", "letter", "connect"];
const pad = (n: number) => String(n).padStart(2, "0");

function Kicker({ section, children }: { section: string; children: React.ReactNode }) {
  return (
    <p className={styles.kicker}>
      <span className={styles.kickerNum} aria-hidden>
        {pad(ORDER.indexOf(section) + 1)}
      </span>
      <span className={styles.kickerRule} aria-hidden />
      {children}
    </p>
  );
}

/** `text` with `phrase` set in the accent, the words unchanged. */
function Highlight({ text, phrase }: { text: string; phrase: string }) {
  const at = text.indexOf(phrase);
  if (at < 0) return <>{text}</>;
  return (
    <>
      {text.slice(0, at)}
      <em>{phrase}</em>
      {text.slice(at + phrase.length)}
    </>
  );
}

export default function CreatorPage() {
  const { hero, engineer, education, story, engineering, stack, product, philosophy, letter, connect, closing } = CREATOR_PAGE;
  const [role, ofProduct] = CREATOR.designation.split(" & ");
  const facts: { term: string; value: React.ReactNode }[] = [
    { term: "Profession", value: CREATOR.jobTitle },
    {
      term: "Created",
      value: (
        <>
          <Link href="/">DoOrDie</Link>, a civil services preparation platform
        </>
      ),
    },
    ...(CREATOR.education
      ? [{ term: "Studied", value: `${CREATOR.education.field} at ${CREATOR.education.institution}` }]
      : []),
    {
      term: "Online",
      value: (
        <>
          <a href={CREATOR.linkedin.href} rel="me">
            LinkedIn
          </a>{" "}
          ·{" "}
          <a href={CREATOR.github.href} rel="me">
            GitHub @{CREATOR.handle}
          </a>
        </>
      ),
    },
  ];

  return (
    <div id="creator" className={styles.root}>
      <JsonLd data={creatorProfileGraph()} />

      {/* ── Hero ─────────────────────────────────────────────── */}
      <section aria-labelledby="creator-name" className={styles.hero}>
        <div className={styles.heroBackdrop} aria-hidden />
        <Container>
          <div className={styles.rise} style={{ "--i": 0 } as Vars}>
            <Breadcrumbs crumbs={[{ name: CREATOR.name, path: page.path }]} />
          </div>
          <div className={styles.heroGrid}>
            <div className={styles.heroText}>
              <div className={styles.heroHead}>
                <p className={cn(styles.heroEyebrow, styles.rise)} style={{ "--i": 1 } as Vars}>
                  <span className={styles.heroDot} aria-hidden />
                  {hero.eyebrow}
                </p>
                <hgroup>
                  <h1 id="creator-name" className={cn(styles.name, styles.rise)} style={{ "--i": 2 } as Vars}>
                    {CREATOR.name}
                  </h1>
                  <p className={cn(styles.designation, styles.rise)} style={{ "--i": 3 } as Vars}>
                    {role} <span className={styles.amp}>&amp;</span> {ofProduct}
                  </p>
                </hgroup>
              </div>
              <div className={styles.heroBody}>
                <p className={cn(styles.statement, styles.rise)} style={{ "--i": 4 } as Vars}>
                  <Highlight text={hero.statement} phrase="purpose" />
                </p>
                <div className={cn(styles.intro, styles.body, styles.rise)} style={{ "--i": 5 } as Vars}>
                  {hero.intro.map((p) => (
                    <p key={p}>{p}</p>
                  ))}
                </div>
                <div className={cn(styles.rise, "mt-8")} style={{ "--i": 6 } as Vars}>
                  <ProfileButtons />
                </div>
              </div>
            </div>
            <div className={styles.heroPortrait}>
              <CreatorPortrait />
            </div>
          </div>

          <dl className={cn(styles.facts, styles.rise)} style={{ "--i": 7, "--n": facts.length } as Vars}>
            {facts.map((f) => (
              <div key={f.term} className={styles.fact}>
                <dt className={styles.factTerm}>{f.term}</dt>
                <dd className={styles.factValue}>{f.value}</dd>
              </div>
            ))}
          </dl>
        </Container>
      </section>

      {/* ── The engineer ─────────────────────────────────────── */}
      <section aria-labelledby="engineer-title" className={styles.section}>
        <Container>
          <div data-reveal="">
            <Kicker section="engineer">{engineer.kicker}</Kicker>
            <h2 id="engineer-title" className={styles.title}>
              {engineer.title}
            </h2>
          </div>
          <div className={styles.engineerGrid}>
            <div className={styles.body} data-reveal="" style={{ "--d": "80ms" } as Vars}>
              <p className={styles.lede}>{engineer.body[0]}</p>
              {engineer.body.slice(1).map((p) => (
                <p key={p}>{p}</p>
              ))}
            </div>
            <div className={styles.focus} data-reveal="" style={{ "--d": "160ms" } as Vars}>
              <h3 className={styles.focusTitle}>{engineer.focusTitle}</h3>
              <p className={styles.focusIntro}>{engineer.focusIntro}</p>
              <ul className={styles.focusList}>
                {engineer.focus.map((f, i) => (
                  <li key={f.name} className={styles.focusItem}>
                    <span className={styles.focusIndex} aria-hidden>
                      {pad(i + 1)}
                    </span>
                    <span className={styles.focusName}>{f.name}</span>
                    <span className={styles.focusShown}>{f.shown}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </Container>
      </section>

      {/* ── Education: a supporting fact, kept compact ────────── */}
      {CREATOR.education && (
        <section aria-labelledby="education-title" className={cn(styles.section, styles.flushTop)}>
          <Container>
            <div data-reveal="">
              <Kicker section="education">{education.kicker}</Kicker>
              <div className={styles.credential}>
                <span className={styles.credentialMark} aria-hidden>
                  <GraduationCap className="h-6 w-6" />
                </span>
                <div className="min-w-0">
                  <h2 id="education-title" className={styles.credentialName}>
                    {CREATOR.education.institution}
                  </h2>
                  <p className={styles.credentialDegree}>
                    {CREATOR.education.degree} — {CREATOR.education.field}
                  </p>
                </div>
                <p className={styles.credentialYears}>
                  <span className="sr-only">From {CREATOR.education.years.replace("–", " to ")}</span>
                  <span aria-hidden>{CREATOR.education.years}</span>
                </p>
                <p className={styles.credentialNote}>{education.note}</p>
              </div>
            </div>
          </Container>
        </section>
      )}

      {/* ── Why DoOrDie exists ───────────────────────────────── */}
      <section aria-labelledby="story-title" className={cn(styles.section, styles.band)}>
        <Container>
          <div data-reveal="">
            <Kicker section="story">{story.kicker}</Kicker>
            <h2 id="story-title" className={cn(styles.title, styles.titleXL)}>
              {story.title}
            </h2>
          </div>
          <div className={styles.storyGrid}>
            <p className={styles.lede} data-reveal="">
              {story.lead}
            </p>
            <div className={styles.body} data-reveal="" style={{ "--d": "100ms" } as Vars}>
              {story.body.map((p) => (
                <p key={p}>{p}</p>
              ))}
              <p className={styles.pull}>{story.pull}</p>
              {story.after.map((p) => (
                <p key={p}>{p}</p>
              ))}
            </div>
          </div>
          <Journey />
        </Container>
      </section>

      {/* ── The engineering ──────────────────────────────────── */}
      <section aria-labelledby="engineering-title" className={styles.section}>
        <Container>
          <div className="max-w-3xl" data-reveal="">
            <Kicker section="engineering">{engineering.kicker}</Kicker>
            <h2 id="engineering-title" className={styles.title}>
              {engineering.title}
            </h2>
            <p className={cn(styles.lede, "mt-5")}>{engineering.intro}</p>
          </div>
          <EngineeringBento />
        </Container>
      </section>

      {/* ── The technology ───────────────────────────────────── */}
      <section aria-labelledby="stack-title" className={cn(styles.section, styles.band)}>
        <Container>
          <div className="max-w-3xl" data-reveal="">
            <Kicker section="stack">{stack.kicker}</Kicker>
            <h2 id="stack-title" className={styles.title}>
              {stack.title}
            </h2>
            <p className={cn(styles.lede, "mt-5")}>{stack.intro}</p>
          </div>
          <div className={styles.stackGrid}>
            {stack.groups.map((g, i) => (
              <div key={g.title} className={styles.stackGroup} data-reveal="" style={{ "--d": `${i * 80}ms` } as Vars}>
                <h3 className={styles.stackGroupTitle}>{g.title}</h3>
                <ul className={styles.techList}>
                  {g.items.map((t) => (
                    <li key={t.name} className={styles.tech}>
                      <span className={styles.techName}>{t.name}</span>
                      <p className={styles.techRole}>{t.role}</p>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </Container>
      </section>

      {/* ── The product ──────────────────────────────────────── */}
      <section aria-labelledby="product-title" className={styles.section}>
        <Container>
          <div className={styles.productGrid}>
            <div data-reveal="">
              <Kicker section="product">{product.kicker}</Kicker>
              <p className={cn(styles.productMark, "mt-7")}>
                <span className={styles.productLogo}>
                  <BrandMark className="h-8 w-8" size={32} lazy />
                </span>
                itsdoordie.site
              </p>
              <h2 id="product-title" className={cn(styles.title, styles.titleMd)}>
                {product.title}
              </h2>
              <p className={cn(styles.lede, "mt-5")}>{product.body}</p>
              <ul className={styles.highlights}>
                {product.highlights.map((h) => (
                  <li key={h}>
                    <span className={styles.highlightTick} aria-hidden>
                      <Check className="h-3 w-3" strokeWidth={3} />
                    </span>
                    <span>{h}</span>
                  </li>
                ))}
              </ul>
              <p className={styles.productFree}>{product.free}</p>
              <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
                <ButtonLink href="/" arrow track="creator_product_home">
                  Visit DoOrDie
                </ButtonLink>
                <ButtonLink href={PAGES.demo.path} variant="ghost" track="creator_product_demo">
                  Try the interactive demo
                </ButtonLink>
              </div>
              <Link href={PAGES.features.path} data-track="creator_product_features" className={cn(styles.textLink, "mt-5")}>
                See every feature <ArrowRight className="h-4 w-4" aria-hidden />
              </Link>
            </div>
            <div className={styles.showcase} data-reveal="" style={{ "--d": "120ms" } as Vars}>
              <div className={styles.showcaseFrame}>
                <Screenshot {...SHOTS.dashboard} sizes="(min-width: 1152px) 560px, (min-width: 1024px) 48vw, 100vw" />
                <div className={styles.showcasePhone}>
                  <Image
                    src={SHOTS.dashboardMobile.src}
                    width={SHOTS.dashboardMobile.width}
                    height={SHOTS.dashboardMobile.height}
                    alt={SHOTS.dashboardMobile.alt}
                    sizes="140px"
                    className="h-auto w-full"
                  />
                </div>
              </div>
              <p className={styles.showcaseCaption}>{SAMPLE_NOTE}</p>
            </div>
          </div>
        </Container>
      </section>

      {/* ── The philosophy ───────────────────────────────────── */}
      <section aria-labelledby="philosophy-title" className={cn(styles.section, styles.noir)}>
        <svg className={styles.noirMark} viewBox="0 0 32 32" fill="none" aria-hidden focusable="false">
          <circle cx="16" cy="16" r="12.5" stroke="#fff" strokeWidth="0.6" />
          <circle cx="16" cy="16" r="7" stroke="#fff" strokeWidth="0.6" />
          <line x1="16" y1="3.5" x2="16" y2="9" stroke="#ff546c" strokeWidth="0.6" strokeLinecap="round" />
          <circle cx="16" cy="3.5" r="1.6" fill="#ff546c" />
        </svg>
        <Container>
          <div data-reveal="">
            <Kicker section="philosophy">{philosophy.kicker}</Kicker>
            <h2 id="philosophy-title" className={styles.noirStatement}>
              <Highlight text={philosophy.statement} phrase={philosophy.highlight} />
            </h2>
          </div>
          <ol className={styles.principles}>
            {philosophy.principles.map((p, k) => (
              <li key={p.title} className={styles.principle} data-reveal="" style={{ "--d": `${k * 120}ms` } as Vars}>
                <span className={styles.principleNum} aria-hidden>
                  {pad(k + 1)}
                </span>
                <h3 className={styles.principleTitle}>{p.title}</h3>
                <p className={styles.principleBody}>{p.body}</p>
              </li>
            ))}
          </ol>
        </Container>
      </section>

      {/* ── The letter ───────────────────────────────────────── */}
      <section aria-labelledby="letter-title" className={cn(styles.section, styles.band)}>
        <Container>
          <article className={styles.letter} data-reveal="">
            <Kicker section="letter">{letter.kicker}</Kicker>
            <h2 id="letter-title" className={styles.letterTitle}>
              {letter.title}
            </h2>
            <div className={styles.letterBody}>
              {letter.body.map((p) => (
                <p key={p}>{p}</p>
              ))}
            </div>
            <footer className={styles.signature}>
              <SignaturePortrait />
              <div>
                <p className={styles.signatureName}>— {CREATOR.name}</p>
                <p className={styles.signatureRole}>{CREATOR.designation}</p>
              </div>
            </footer>
          </article>
        </Container>
      </section>

      {/* ── Connect, and the last word ───────────────────────── */}
      <section aria-labelledby="connect-title" className={styles.section}>
        <Container>
          <div data-reveal="">
            <Kicker section="connect">{connect.kicker}</Kicker>
            <h2 id="connect-title" className={styles.title}>
              {connect.title}
            </h2>
            <p className={cn(styles.lede, "mt-5 max-w-2xl")}>{connect.body}</p>
          </div>
          <ProfileCards />
          <p className={styles.connectNote} data-reveal="">
            {connect.contact.before}
            <Link href={PAGES.contact.path}>{connect.contact.link}</Link>
            {connect.contact.after}
          </p>

          <div className={styles.closing} data-reveal="group">
            <p>
              <span className={cn(styles.closingLine, styles.closingName)} style={{ "--k": 0 } as Vars}>
                {CREATOR.name}
              </span>
              <span className={cn(styles.closingLine, styles.closingRole)} style={{ "--k": 1 } as Vars}>
                {closing.role}
              </span>
              <span className={cn(styles.closingLine, styles.closingPurpose)} style={{ "--k": 2 } as Vars}>
                <Highlight text={closing.purpose} phrase="purpose" />
              </span>
            </p>
          </div>
        </Container>
      </section>

      <RevealOnScroll rootId="creator" />
    </div>
  );
}
