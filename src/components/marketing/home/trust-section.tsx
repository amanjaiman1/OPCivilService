import Link from "next/link";
import { CloudOff, Download, Info, Lock, MonitorSmartphone, Trash2, type LucideIcon } from "lucide-react";
import { TRUST, type TrustPoint } from "@/content/home";
import { PAGES } from "@/lib/seo/pages";
import { Container } from "@/components/marketing/ui";
import { InstallAppInline } from "@/components/marketing/install-app-inline";
import { ArrowGlyph, Eyebrow, HomeSection, Lines } from "./section";
import styles from "./home.module.css";

/* ════════════════════════════════════════════════════════════════
   PRIVACY AND RELIABILITY
   The page's one dark panel: how a long preparation's records are kept.
   Each statement is what the product does today, worded as the Trust
   Center and the privacy policy word it, with no absolute promises; the
   links lead to the full account. Install the app appears where the
   browser can install it, under the line about devices.
   ════════════════════════════════════════════════════════════════ */

const ICON: Record<TrustPoint["id"], LucideIcon> = {
  private: Lock,
  export: Download,
  delete: Trash2,
  offline: CloudOff,
  devices: MonitorSmartphone,
  independent: Info,
};

export function TrustSection() {
  const [primary, ...others] = TRUST.links;
  return (
    <HomeSection id="trust" section="trust" labelledBy="trust-title" className={styles.trustSection}>
      <Container>
        <div className={styles.trust} data-reveal="">
          <div className={styles.trustGlow} aria-hidden />
          <div className={styles.trustHead}>
            <Eyebrow>{TRUST.eyebrow}</Eyebrow>
            <h2 id="trust-title" className={styles.h2}>
              <Lines lines={TRUST.title} />
            </h2>
            <p className={styles.introBody}>{TRUST.intro}</p>
          </div>

          <ul className={styles.trustPoints}>
            {TRUST.points.map((p) => {
              const Icon = ICON[p.id];
              return (
                <li key={p.id} className={styles.trustPoint}>
                  <span className={styles.trustIcon} aria-hidden>
                    <Icon className={styles.trustIconSvg} strokeWidth={1.75} />
                  </span>
                  <h3 className={styles.trustTitle}>{p.title}</h3>
                  <p className={styles.trustBody}>
                    {p.body}
                    {p.id === "independent" && (
                      <>
                        {" "}
                        <Link href={PAGES.disclaimer.path} className={styles.trustInline}>
                          Read the disclaimer
                        </Link>
                        .
                      </>
                    )}
                  </p>
                  {p.id === "devices" && <InstallAppInline />}
                </li>
              );
            })}
          </ul>

          <nav aria-label="Trust and policies" className={styles.trustLinks}>
            <Link href={primary.href} className={styles.trustPrimary}>
              {primary.label}
              <ArrowGlyph />
            </Link>
            <ul className={styles.trustOther}>
              {others.map((l) => (
                <li key={l.href}>
                  <Link href={l.href} className={styles.trustLink}>
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </div>
      </Container>
    </HomeSection>
  );
}
