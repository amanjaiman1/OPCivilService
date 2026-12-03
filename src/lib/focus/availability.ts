import type { AccountMode } from "../account/session";

/* ════════════════════════════════════════════════════════════════
   PROJECT FOCUS — where it's switched on
   Set at build time (next.config.mjs resolves NEXT_PUBLIC_FOCUS_MODE):

     on    every account (development, tests, local builds; production
           only when the owner sets NEXT_PUBLIC_FOCUS_MODE=on)
     demo  the interactive demo and builds without accounts only, which
           write nowhere or only to this browser. A Vercel Preview gets
           this unless told otherwise, because a preview may share the
           production database: Focus there must not write to real
           students' records
     off   nowhere (a production deployment, until it's switched on)

   Anything else the owner sets ("OFF", "false", "disabled", a typo) is
   off, as Echo's switches are: a mistyped switch fails closed, so an
   owner turning Focus off in a hurry can't turn it on everywhere.
   ════════════════════════════════════════════════════════════════ */

export type FocusRollout = "on" | "demo" | "off";

/**
 * The rollout this build resolved. Unset is "on": that is the unit tests and
 * anything run outside a Next build, since next.config.mjs always resolves a
 * value for a build. A value that isn't one of the three is "off".
 */
export function focusRollout(raw: string | undefined = process.env.NEXT_PUBLIC_FOCUS_MODE): FocusRollout {
  if (raw === undefined || raw === "") return "on";
  return raw === "on" || raw === "demo" || raw === "off" ? raw : "off";
}

/** Whether Focus Mode is offered to an account in this mode. */
export function focusAvailable(mode: AccountMode, rollout: FocusRollout = focusRollout()): boolean {
  if (rollout === "off") return false;
  if (rollout === "demo") return mode !== "cloud";
  return true;
}
