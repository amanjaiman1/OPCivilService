/**
 * Project DISCOVER's build switch (src/lib/discover/mode.ts), resolved for
 * next.config.mjs: "preview" on a Vercel Preview, in development, local
 * builds and the tests unless "live" or "off" is set; "off" in production
 * whatever is set, until Phase 04 activates Discover there
 * (docs/discover/PHASE_04_INTEGRATION_GUIDE.md). Anything set that isn't
 * "preview", "live" or "off" means off, with a warning: it fails closed,
 * like Echo's and Focus's.
 *
 * @param {string | undefined} set     NEXT_PUBLIC_DISCOVER_MODE as configured
 * @param {string | undefined} vercelEnv VERCEL_ENV ("production", "preview", "development") or undefined locally
 * @returns {{ mode: "preview" | "live" | "off", warning: string | null }}
 */
export function resolveDiscoverMode(set, vercelEnv) {
  if (vercelEnv === "production") {
    return {
      mode: "off",
      warning: set && set !== "off" ? `[discover] NEXT_PUBLIC_DISCOVER_MODE=${set} is ignored in production: Discover stays off until Phase 04 activates it.` : null,
    };
  }
  if (set === undefined || set === "") return { mode: "preview", warning: null };
  if (set === "preview" || set === "live" || set === "off") return { mode: set, warning: null };
  return { mode: "off", warning: `[discover] NEXT_PUBLIC_DISCOVER_MODE=${set} isn't "preview", "live" or "off": Discover is off.` };
}
