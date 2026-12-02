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
   ════════════════════════════════════════════════════════════════ */

export type FocusRollout = "on" | "demo" | "off";

export function focusRollout(raw: string | undefined = process.env.NEXT_PUBLIC_FOCUS_MODE): FocusRollout {
  return raw === "on" || raw === "demo" || raw === "off" ? raw : "on";
}

/** Whether Focus Mode is offered to an account in this mode. */
export function focusAvailable(mode: AccountMode, rollout: FocusRollout = focusRollout()): boolean {
  if (rollout === "off") return false;
  if (rollout === "demo") return mode !== "cloud";
  return true;
}
