/** The pages built natively so far, by web path. Links to any other page do nothing in development builds. */
export const NATIVE_PAGES: ReadonlySet<string> = new Set(["/dashboard", "/design"]);

/** The page a web link points at: "/goals?goal=g1" is "/goals". */
export function pathOf(href: string): string {
  return href.split(/[?#]/)[0] || "/";
}
