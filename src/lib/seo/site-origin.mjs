/* ════════════════════════════════════════════════════════════════
   WHICH ADDRESS IS THE SITE, AND MAY THIS DEPLOYMENT BE INDEXED?
   One pure function, shared by next.config.mjs (host redirects, the
   noindex header, failing a misconfigured production build) and by
   lib/seo/config.ts (canonical links, the sitemap, robots.txt, social
   cards, JSON-LD). Plain JavaScript with JSDoc types so the Next config
   can import it without a TypeScript step.

   The rules, in order:
   1. NEXT_PUBLIC_SITE_URL, when it is a valid public origin, is the address.
   2. Otherwise a Vercel deployment (production or preview) uses
      PRODUCTION_ORIGIN, the one domain this project is published on.
      Vercel's own VERCEL_PROJECT_PRODUCTION_URL is deliberately not
      used: it is "the shortest custom domain", so adding another domain
      to the project could silently move every canonical link.
   3. Anything else (a laptop, a test run) is http://localhost:3000.

   Only a production deployment is indexable. On a production deployment
   a malformed, non-https or localhost NEXT_PUBLIC_SITE_URL is an error,
   and next.config.mjs stops the build rather than publish it.
   ════════════════════════════════════════════════════════════════ */

/** The site's public home. If the domain ever changes, change it here and in Vercel. */
export const PRODUCTION_ORIGIN = "https://itsdoordie.site";

const LOCAL_ORIGIN = "http://localhost:3000";
const LOCAL_HOST = /^(localhost|127(?:\.\d{1,3}){3}|0\.0\.0\.0|\[::1\])$/i;
const IP_HOST = /^(\d{1,3}(?:\.\d{1,3}){3}|\[[0-9a-f:]+\])$/i;

/**
 * @typedef {"production" | "preview" | "local"} Deployment
 *
 * @typedef {object} SiteResolution
 * @property {string} origin        e.g. "https://itsdoordie.site", with no trailing slash
 * @property {string} host          e.g. "itsdoordie.site"
 * @property {string | null} alias  The other spelling of the host (www or bare), to redirect to it; production only
 * @property {boolean} indexable    Whether search engines may index this deployment
 * @property {Deployment} deployment
 * @property {"NEXT_PUBLIC_SITE_URL" | "PRODUCTION_ORIGIN" | "localhost"} source
 * @property {string[]} errors      Problems that must stop a production build
 * @property {string[]} warnings    Problems worth printing, which stop nothing
 */

/** @param {string} host */
const isLocalHost = (host) => LOCAL_HOST.test(host);

/**
 * Reads an origin from a value with or without a scheme.
 * `notes` are harmless oddities; `fatal` would publish a wrong address.
 * @param {string | undefined} raw
 * @returns {{ origin: string, host: string, local: boolean, notes: string[], fatal: string[] } | null}
 */
export function parseOrigin(raw) {
  const value = typeof raw === "string" ? raw.trim() : "";
  if (!value) return null;
  const notes = [];
  const fatal = [];
  const hasScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(value);
  if (!hasScheme) notes.push(`"${value}" has no scheme, so https:// is assumed.`);
  let url;
  try {
    url = new URL(hasScheme ? value : `https://${value}`);
  } catch {
    return { origin: "", host: "", local: false, notes, fatal: [`"${value}" is not a valid URL.`] };
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") {
    return { origin: "", host: "", local: false, notes, fatal: [`"${value}" must start with https://.`] };
  }
  const host = url.hostname.toLowerCase();
  const local = isLocalHost(host);
  if (url.username || url.password) fatal.push(`"${value}" must not contain a user name or password.`);
  if (url.protocol === "http:" && !local) fatal.push(`"${value}" uses http://; the public site must use https://.`);
  if (host.endsWith(".")) fatal.push(`"${value}" ends its host name with a dot.`);
  if ((url.pathname && url.pathname !== "/") || url.search || url.hash) {
    notes.push(`"${value}" has a path, query or fragment; only ${url.origin} is used.`);
  }
  return { origin: url.origin, host, local, notes, fatal };
}

/**
 * The www or bare spelling of a public domain, which should redirect
 * permanently to the canonical one. None for local hosts, IP addresses,
 * vercel.app addresses or single-label names.
 * @param {string} host
 * @returns {string | null}
 */
export function aliasHost(host) {
  const h = host.toLowerCase();
  if (isLocalHost(h) || IP_HOST.test(h) || h.endsWith(".vercel.app") || !h.includes(".")) return null;
  if (h.startsWith("www.")) {
    const bare = h.slice(4);
    return bare.includes(".") ? bare : null;
  }
  return `www.${h}`;
}

/**
 * @param {Record<string, string | undefined>} env usually process.env
 * @returns {SiteResolution}
 */
export function resolveSite(env) {
  /** @type {string[]} */
  const errors = [];
  /** @type {string[]} */
  const warnings = [];
  const vercelEnv = (env.VERCEL_ENV ?? "").trim();
  const explicit = parseOrigin(env.NEXT_PUBLIC_SITE_URL);
  const explicitValid = Boolean(explicit && explicit.origin && explicit.fatal.length === 0);

  /** @type {Deployment} */
  let deployment = "local";
  if (vercelEnv === "production") deployment = "production";
  else if (vercelEnv === "preview" || vercelEnv === "development") deployment = "preview";
  // A self-hosted production build is production only when it names a public address.
  else if (!vercelEnv && env.NODE_ENV === "production" && explicitValid && !explicit?.local) deployment = "production";

  const production = deployment === "production";
  // On production a wrong address is an error; elsewhere it is only worth a mention.
  const problem = (/** @type {string} */ message) => (production ? errors : warnings).push(message);

  if (explicit) {
    for (const note of explicit.notes) warnings.push(`NEXT_PUBLIC_SITE_URL: ${note}`);
    for (const fatal of explicit.fatal) problem(`NEXT_PUBLIC_SITE_URL: ${fatal}`);
    if (explicitValid && explicit.local && production) {
      problem(`NEXT_PUBLIC_SITE_URL is ${explicit.origin}, a local address, on a production deployment.`);
    }
    if (explicitValid && explicit.host.endsWith(".vercel.app") && production) {
      warnings.push(`NEXT_PUBLIC_SITE_URL is a vercel.app address (${explicit.origin}). If the site has its own domain, use that.`);
    }
  }

  /** @type {SiteResolution["source"]} */
  let source = "localhost";
  let origin = LOCAL_ORIGIN;
  if (explicit && explicitValid && !(explicit.local && production)) {
    origin = explicit.origin;
    source = "NEXT_PUBLIC_SITE_URL";
  } else if (vercelEnv) {
    origin = PRODUCTION_ORIGIN;
    source = "PRODUCTION_ORIGIN";
    if (production && !explicit) warnings.push(`NEXT_PUBLIC_SITE_URL is not set; canonical links use ${PRODUCTION_ORIGIN}.`);
  }

  if (production && source !== "NEXT_PUBLIC_SITE_URL") {
    const reported = parseOrigin(env.VERCEL_PROJECT_PRODUCTION_URL);
    if (reported?.origin && reported.origin !== origin) {
      warnings.push(
        `Vercel reports ${reported.origin} as the production domain, but canonical links use ${origin}. Set NEXT_PUBLIC_SITE_URL to settle it.`,
      );
    }
  }

  const host = new URL(origin).hostname;
  return { origin, host, alias: production ? aliasHost(host) : null, indexable: production, deployment, source, errors, warnings };
}

/**
 * A host name as a Next.js `has` matcher. Next wraps the value in ^…$ and
 * reads it as a regular expression, so the dots must be escaped.
 * @param {string} host
 */
export function hostMatcher(host) {
  return host.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
