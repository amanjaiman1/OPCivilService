/**
 * Where to go after signing in, from a `next` query parameter: a path on this
 * site, or the dashboard.
 *
 * Checking the first characters is not enough. URL parsing removes ASCII tabs
 * and newlines and reads a backslash as a slash, so "/\t/evil.example" and
 * "/\\evil.example" both become "//evil.example", another site. The value is
 * resolved against a placeholder origin instead, and only kept when it is
 * still on that origin. Control characters and backslashes never belong in a
 * path the app builds, so they are refused outright.
 */
const PLACEHOLDER = "https://doordie.invalid";
const FALLBACK = "/dashboard";
const UNSAFE = /[\u0000-\u001f\u007f\\]/;

export function safeNext(raw: string | null | undefined): string {
  if (!raw || raw.length > 2048 || UNSAFE.test(raw)) return FALLBACK;
  if (!raw.startsWith("/") || raw.startsWith("//")) return FALLBACK;
  let url: URL;
  try {
    url = new URL(raw, PLACEHOLDER);
  } catch {
    return FALLBACK;
  }
  if (url.origin !== PLACEHOLDER) return FALLBACK;
  const path = `${url.pathname}${url.search}${url.hash}`;
  // The home page is the public site; after signing in, "home" means the app.
  return path === "/" ? FALLBACK : path;
}
