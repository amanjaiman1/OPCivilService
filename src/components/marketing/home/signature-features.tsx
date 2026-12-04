import { getImageProps } from "next/image";
import { FEATURES } from "@/lib/features";
import { ECHO_FEATURE, FOCUS_FEATURE, SIGNATURE } from "@/content/home";
import { Container } from "@/components/marketing/ui";
import { SAMPLE_NOTE, SHOTS } from "@/components/marketing/shots";
import { ModuleIcon } from "./module-icons";
import { ArrowLink, HomeSection, SectionIntro } from "./section";
import { offeredNames, signatureOffer, type SignatureOffer } from "./signature";
import styles from "./home.module.css";

/* ════════════════════════════════════════════════════════════════
   NEW IN DOORDIE 2.0: ECHO AND FOCUS MODE
   The two signature tools, each with what it does, in the app's own
   words, and the real screen on a phone: Echo at its review, before
   anything is saved; Focus Mode four minutes into a session. Beside
   them, drawn here in CSS and SVG, the sentence the sample aspirant
   told Echo, and a Focus timer. Nothing of Echo or Focus Mode runs on
   this page: no microphone, no speech model, no timer engine.

   Only the tools this build offers are shown (signature.ts), with the
   honest state of things under them: the team switches them on for
   accounts in stages, and both are in the interactive demo.
   ════════════════════════════════════════════════════════════════ */

/** The phone is min(52vw, 12.5rem) wide, 14.5rem from 1024px, less its 0.42rem bezel each side. */
const PHONE_SIZES = "(min-width: 1024px) 219px, (min-width: 385px) 187px, calc(52vw - 14px)";

function Phone({ shot }: { shot: "echoMobile" | "focusMobile" }) {
  const s = SHOTS[shot];
  const { props } = getImageProps({ src: s.src, alt: s.alt, width: s.width, height: s.height, sizes: PHONE_SIZES, quality: 80 });
  return (
    <figure className={styles.featurePhone}>
      <div className={styles.phoneScreen}>
        {/* eslint-disable-next-line @next/next/no-img-element -- next/image's props (getImageProps), lazily */}
        <img {...props} alt={props.alt} loading="lazy" decoding="async" className={styles.phoneImg} />
      </div>
    </figure>
  );
}

/** A voice, drawn: bars of fixed heights that move a few times as the section arrives, then rest. */
const WAVE = [0.35, 0.6, 0.9, 0.55, 0.75, 1, 0.65, 0.4, 0.8, 0.5, 0.95, 0.6, 0.35, 0.7];

function EchoFeature() {
  return (
    <article id="echo" className={styles.feature} data-feature="echo" aria-labelledby="echo-title" data-reveal="">
      <div className={styles.featureText}>
        <p className={styles.featureKicker}>
          <ModuleIcon feature="echo" className={styles.featureKickerIcon} />
          {FEATURES.echo.label}
        </p>
        <h3 id="echo-title" className={styles.featureTitle}>
          {ECHO_FEATURE.title}
        </h3>
        <p className={styles.featureBody}>{ECHO_FEATURE.body}</p>
        <ol className={styles.featureSteps}>
          {ECHO_FEATURE.steps.map((s, i) => (
            <li key={s.name} className={styles.featureStep}>
              <span className={styles.featureStepNum} aria-hidden>
                {i + 1}
              </span>
              <span>
                <span className={styles.featureStepName}>{s.name}</span> <span className={styles.featureStepBody}>{s.body}</span>
              </span>
            </li>
          ))}
        </ol>
        <p className={styles.featureNote}>{ECHO_FEATURE.note}</p>
      </div>
      <div className={styles.featureVisual}>
        <div className={styles.featureRings} aria-hidden />
        <div className={styles.featureDevice}>
          <Phone shot="echoMobile" />
          <div className={styles.echoSay}>
            <span className={styles.echoWave} aria-hidden>
              {WAVE.map((h, i) => (
                <i key={i} style={{ "--h": h, "--i": i } as React.CSSProperties} />
              ))}
            </span>
            <p className={styles.echoWords}>
              <span className="sr-only">For example, the sample account told Echo: </span>“{ECHO_FEATURE.example}”
            </p>
          </div>
        </div>
      </div>
    </article>
  );
}

/** A Focus timer, drawn: a ring that fills once as the section arrives. Focus Mode's default round is 25 minutes. */
function FocusTimer() {
  return (
    <div className={styles.focusTimer} aria-hidden>
      <svg viewBox="0 0 48 48" className={styles.focusRing}>
        <circle cx="24" cy="24" r="20" className={styles.focusTrack} />
        <circle cx="24" cy="24" r="20" pathLength={100} className={styles.focusArc} transform="rotate(-90 24 24)" />
      </svg>
      <span className={styles.focusTimerText}>
        <span className={styles.focusTimerTime}>25:00</span>
        <span className={styles.focusTimerMode}>
          {FOCUS_FEATURE.modes[0].name} · {FOCUS_FEATURE.modes[0].detail}
        </span>
      </span>
    </div>
  );
}

function FocusFeature() {
  return (
    <article id="focus-mode" className={styles.feature} data-feature="focus" aria-labelledby="focus-title" data-reveal="">
      <div className={styles.featureText}>
        <p className={styles.featureKicker}>
          <ModuleIcon feature="focus" className={styles.featureKickerIcon} />
          {FEATURES.focus.label}
        </p>
        <h3 id="focus-title" className={styles.featureTitle}>
          {FOCUS_FEATURE.title}
        </h3>
        <p className={styles.featureBody}>{FOCUS_FEATURE.body}</p>
        <ul className={styles.featureModes} aria-label="Four ways to focus">
          {FOCUS_FEATURE.modes.map((m) => (
            <li key={m.name} className={styles.featureMode}>
              <span className={styles.featureModeName}>{m.name}</span>
              <span className={styles.featureModeDetail}>{m.detail}</span>
            </li>
          ))}
        </ul>
        <ul className={styles.featurePoints}>
          {FOCUS_FEATURE.points.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      </div>
      <div className={styles.featureVisual}>
        <div className={styles.featureRings} aria-hidden />
        <div className={styles.featureDevice}>
          <Phone shot="focusMobile" />
          <FocusTimer />
        </div>
      </div>
    </article>
  );
}

export function SignatureFeatures({ offer = signatureOffer() }: { offer?: SignatureOffer }) {
  const names = offeredNames(offer);
  if (!names.length) return null;
  return (
    <HomeSection id="new-in-2" section="signature" labelledBy="signature-title" className={styles.signature}>
      <Container>
        <SectionIntro
          id="signature-title"
          eyebrow={SIGNATURE.eyebrow}
          title={SIGNATURE.title}
          intro={names.length > 1 ? SIGNATURE.intro : undefined}
          align="center"
        />
        <div className={styles.features}>
          {offer.echo && <EchoFeature />}
          {offer.focus && <FocusFeature />}
        </div>
        <div className={styles.signatureFoot} data-reveal="">
          <p className={styles.signatureNote}>{SIGNATURE.availability(names)}</p>
          <ArrowLink href={SIGNATURE.demo.href} track={SIGNATURE.demo.track}>
            {SIGNATURE.demo.label(names)}
          </ArrowLink>
          <p className={styles.signatureSample}>{SAMPLE_NOTE}</p>
        </div>
      </Container>
    </HomeSection>
  );
}
