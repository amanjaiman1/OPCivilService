import Link from "next/link";
import { FAQ, FAQ_GROUPS, type Rich } from "@/content/home";
import { Container } from "@/components/marketing/ui";
import { Eyebrow, HomeSection } from "./section";
import styles from "./home.module.css";

/* ════════════════════════════════════════════════════════════════
   QUESTIONS
   Grouped, as native disclosure widgets: keyboard and screen readers
   work without a script, and every answer is in the HTML whether it is
   open or not. No FAQPage markup (lib/seo/schema.ts says why).
   ════════════════════════════════════════════════════════════════ */

function Answer({ parts }: { parts: Rich }) {
  return (
    <>
      {parts.map((p, i) =>
        typeof p === "string" ? (
          <span key={i}>{p}</span>
        ) : (
          <Link key={i} href={p.href} className={styles.faqLink}>
            {p.label}
          </Link>
        ),
      )}
    </>
  );
}

export function FaqSection() {
  return (
    <HomeSection id="faq" section="faq" labelledBy="faq-title">
      <Container>
        <div className={styles.faq}>
          <div className={styles.faqHead} data-reveal="">
            <Eyebrow>{FAQ.eyebrow}</Eyebrow>
            <h2 id="faq-title" className={styles.h2}>
              {FAQ.title}
            </h2>
            <p className={styles.introBody}>{FAQ.intro}</p>
            <p className={styles.faqContact}>
              {FAQ.contact.before}
              <Link href={FAQ.contact.link.href} className={styles.faqLink}>
                {FAQ.contact.link.label}
              </Link>
              {FAQ.contact.after}
            </p>
          </div>
          <div className={styles.faqGroups}>
            {FAQ_GROUPS.map((g) => (
              <div key={g.title} className={styles.faqGroup} data-reveal="">
                <h3 className={styles.faqGroupTitle}>{g.title}</h3>
                <div className={styles.faqList}>
                  {g.items.map((item) => (
                    <details key={item.q} className={styles.faqItem}>
                      <summary className={styles.faqQuestion}>
                        <span>{item.q}</span>
                        <span className={styles.faqToggle} aria-hidden />
                      </summary>
                      <div className={styles.faqAnswer}>
                        <Answer parts={item.a} />
                      </div>
                    </details>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      </Container>
    </HomeSection>
  );
}
