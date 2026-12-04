/**
 * Project DISCOVER's build switch (src/lib/discover/mode.ts), resolved for
 * next.config.mjs.
 *
 * Production (VERCEL_ENV=production): "off" unless NEXT_PUBLIC_DISCOVER_MODE
 * is exactly "live", which the owner sets in Vercel once Release Studio's
 * migration is applied (docs/discover/OWNER_DEPLOYMENT_GUIDE.md). The owner's
 * preview ("preview", the code catalog's draft) never reaches production:
 * it means off there, with a warning.
 *
 * Everywhere else (a Vercel Preview, development, local builds, the tests):
 * "preview" unless "live" or "off" is set.
 *
 * Anything set that isn't "preview", "live" or "off" means off, with a
 * warning: it fails closed, like Echo's and Focus's switches.
 *
 * @param {string | undefined} set     NEXT_PUBLIC_DISCOVER_MODE as configured
 * @param {string | undefined} vercelEnv VERCEL_ENV ("production", "preview", "development") or undefined locally
 * @returns {{ mode: "preview" | "live" | "off", warning: string | null }}
 */
export function resolveDiscoverMode(set, vercelEnv) {
  const known = set === "preview" || set === "live" || set === "off";
  if (set !== undefined && set !== "" && !known) {
    return { mode: "off", warning: `[discover] NEXT_PUBLIC_DISCOVER_MODE=${set} isn't "preview", "live" or "off": Discover is off.` };
  }
  if (vercelEnv === "production") {
    if (set === "live") return { mode: "live", warning: null };
    return {
      mode: "off",
      warning: set === "preview" ? `[discover] NEXT_PUBLIC_DISCOVER_MODE=preview is ignored in production: the owner's preview never reaches students. Discover is off; set "live" to turn it on.` : null,
    };
  }
  if (set === undefined || set === "") return { mode: "preview", warning: null };
  return { mode: set, warning: null };
}
