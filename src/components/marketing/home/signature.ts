/* Which of DoOrDie 2.0's signature tools this build offers, so the home
   page presents only what a visitor can try. Echo where
   NEXT_PUBLIC_ECHO_MODE offers it ("on": the interactive demo and the
   accounts the team switches on; "demo": the demo only), Focus Mode where
   NEXT_PUBLIC_FOCUS_MODE does, each read the way the app reads it
   (components/echo/availability.ts, lib/focus/availability.ts). A tool
   this build leaves off is named nowhere on the page: not in its own
   section, the connected system or the structured data. */

import { focusRollout } from "@/lib/focus/availability";
import { FEATURE_LIST, SIGNATURE_FEATURE_LIST } from "@/content/home";
import { FEATURES, type FeatureKey } from "@/lib/features";

export interface SignatureOffer {
  echo: boolean;
  focus: boolean;
}

/**
 * Echo's build switch, read as components/echo/availability.ts reads it
 * (echoRollout): "on" or "demo" offers it, anything else is off. Read here
 * rather than imported, because nothing outside the app shell reaches into
 * Echo (tests/echo-isolation.test.ts); tests/home.test.ts holds the two
 * readings together.
 */
const echoBuilt = (raw: string | undefined): boolean => raw === "on" || raw === "demo";

export function signatureOffer(echo: string | undefined = process.env.NEXT_PUBLIC_ECHO_MODE, focus: string | undefined = process.env.NEXT_PUBLIC_FOCUS_MODE): SignatureOffer {
  return { echo: echoBuilt(echo), focus: focusRollout(focus) !== "off" };
}

/** Whether the page may name this module: every module, except a signature tool this build doesn't offer. */
export function offered(feature: FeatureKey, offer: SignatureOffer = signatureOffer()): boolean {
  if (feature === "echo") return offer.echo;
  if (feature === "focus") return offer.focus;
  return true;
}

/** The offered tools' names, as the app shows them: ["Echo", "Focus Mode"]. */
export function offeredNames(offer: SignatureOffer = signatureOffer()): string[] {
  return (["echo", "focus"] as const).filter((f) => offer[f]).map((f) => FEATURES[f].label);
}

/** The WebApplication's featureList: the signature tools this build offers, then everything else. */
export function homeFeatureList(offer: SignatureOffer = signatureOffer()): string[] {
  return [...(offer.echo ? [SIGNATURE_FEATURE_LIST.echo] : []), ...(offer.focus ? [SIGNATURE_FEATURE_LIST.focus] : []), ...FEATURE_LIST];
}
