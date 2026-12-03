import type { AccountMode } from "@/lib/account/session";

/* ════════════════════════════════════════════════════════════════
   PROJECT ECHO — where the workspace is offered
   Set at build time (next.config.mjs resolves NEXT_PUBLIC_ECHO_MODE):

     on    the interactive demo, and signed-in accounts whose runtime
           controls allow it (Admin Center → Platform settings → Echo:
           who sees it, typed, voice, saving; all off by default). The
           build makes Echo possible; the server decides who gets it.
     demo  the interactive demo only: the sample account in memory,
           with no account active, nothing stored and nothing synced.
           The default for a Vercel Preview and for local builds.
     off   nowhere. The default for production, and what anything
           other than "on" or "demo" means: an unknown or mistyped
           value fails closed rather than open.

   A local-only account (a build without accounts) never gets Echo:
   Echo saves to an account through the server (echo_commit), with
   receipts the server keeps, and a local-only account has neither.

   This is a build-time switch: changing it means a new deployment.
   The switches that stop Echo without one are the runtime controls
   (lib/runtime-features.ts) and the hosts' own checks
   (components/echo/demo-host.ts, account-host.ts); see
   docs/echo-focus-release/OWNER_GUIDE.md.
   ════════════════════════════════════════════════════════════════ */

export type EchoRollout = "on" | "demo" | "off";

export function echoRollout(raw: string | undefined = process.env.NEXT_PUBLIC_ECHO_MODE): EchoRollout {
  return raw === "on" || raw === "demo" ? raw : "off";
}

/** Whether this build offers the Echo workspace to an account in this mode (the runtime controls decide the rest). */
export function echoAvailable(mode: AccountMode, rollout: EchoRollout = echoRollout()): boolean {
  if (rollout === "demo") return mode === "demo";
  if (rollout === "on") return mode === "demo" || mode === "cloud";
  return false;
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
