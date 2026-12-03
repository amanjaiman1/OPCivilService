import type { AccountMode } from "@/lib/account/session";

/* ════════════════════════════════════════════════════════════════
   PROJECT ECHO — where the workspace is offered
   Set at build time (next.config.mjs resolves NEXT_PUBLIC_ECHO_MODE):

     demo  the interactive demo only: the sample account in memory,
           with no account active, nothing stored and nothing synced.
           The default for a Vercel Preview and for local builds.
     off   nowhere. The default for production, and what anything
           other than "demo" means: an unknown or mistyped value fails
           closed rather than open.

   There is no "on" in Phase 05. Echo's execution refuses every real
   account (ECHO_CONFIG.productionExecution is false, and the
   Distribution Agent accepts synthetic accounts only), so offering the
   workspace to a signed-in student would promise changes it can't
   make. Phase 06 decides that, after its security review.

   This is a build-time switch: changing it means a new deployment.
   The runtime checks that can stop Echo without one are the host's
   (components/echo/demo-host.ts); see docs/echo/FEATURE_AVAILABILITY.md.
   ════════════════════════════════════════════════════════════════ */

export type EchoRollout = "demo" | "off";

export function echoRollout(raw: string | undefined = process.env.NEXT_PUBLIC_ECHO_MODE): EchoRollout {
  return raw === "demo" ? "demo" : "off";
}

/** Whether the Echo workspace is offered to an account in this mode. */
export function echoAvailable(mode: AccountMode, rollout: EchoRollout = echoRollout()): boolean {
  return rollout === "demo" && mode === "demo";
}

/**
 * Whether this build offers Echo's voice (NEXT_PUBLIC_ECHO_VOICE, resolved by
 * scripts/echo-runtime.mjs): English speech or none. There is no value that
 * turns on Hindi or Hinglish speech. Typed entry doesn't depend on it.
 */
export function echoVoiceOffered(raw: string | undefined = process.env.NEXT_PUBLIC_ECHO_VOICE): boolean {
  return raw === "en";
}

/**
 * Where the speech runtime was built to (next.config.mjs), or "" when this
 * build has none: then voice is unavailable and typed entry still works.
 */
export function echoRuntimeBase(raw: string | undefined = process.env.NEXT_PUBLIC_ECHO_RUNTIME): string {
  return typeof raw === "string" && /^\/echo-runtime\/[0-9a-f]{12}$/.test(raw) ? raw : "";
}
