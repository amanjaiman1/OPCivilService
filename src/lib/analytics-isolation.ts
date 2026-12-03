/* ════════════════════════════════════════════════════════════════
   GOOGLE TAGS STAY ON THE PUBLIC SITE
   Tag Manager is loaded only by the public site's layout, and only
   after the visitor agrees (components/marketing/analytics.tsx). Once
   loaded it lives as long as the page does, and Next.js moves between
   pages without a new one: a click from a public page into the app
   would carry the container, and whatever its tags listen to (history
   changes, clicks, page titles), into the app. Direct GA4 has an
   opt-out flag the app sets; a Tag Manager container has no such flag.

   So the two never share a page:

     leaving   while Tag Manager is loaded, a link from the public site
               to a private page (the app, the sign-in screens, the
               Admin Center) opens it with a full page load
               (`interceptPrivateLinks`), so the container goes with
               the public page and never sees the private address
     arriving  the private side's layout looks for a container before
               anything of the app runs (`googleTagsLoaded`); if one is
               there anyway, it renders nothing and loads the page again,
               without it (components/analytics/private-document.tsx)

   The private side itself never loads Tag Manager.
   ════════════════════════════════════════════════════════════════ */

/** The public site's Tag Manager container. */
export const GTM_ID = "GTM-WMRWPLMS";

/**
 * Every private page, by its first path segment: the app ((product)/(app)),
 * the sign-in screens ((product)/(auth), and /auth/confirm) and the Admin
 * Center. tests/analytics-isolation.test.ts checks it against the app's
 * folders, so a new private page can't be missed.
 */
export const PRIVATE_SEGMENTS = [
  "dashboard",
  "journal",
  "subjects",
  "revision",
  "roadmap",
  "goals",
  "habits",
  "wellbeing",
  "mocks",
  "mistakes",
  "current-affairs",
  "books",
  "diary",
  "performance-review",
  "knowledge-graph",
  "coach",
  "heatmap",
  "announcements",
  "settings",
  "discover",
  "admin",
  "login",
  "signup",
  "welcome",
  "auth",
  "forgot-password",
  "reset-password",
] as const;

const PRIVATE = new Set<string>(PRIVATE_SEGMENTS);

/** Whether a path is on the private side. */
export function isPrivatePath(pathname: string): boolean {
  const first = pathname.split("/").filter(Boolean)[0] ?? "";
  return PRIVATE.has(first);
}

/** Whether a Tag Manager container (or Google's tag library carrying one) is in this page. */
export function googleTagsLoaded(doc: Document = document, win: Window = window): boolean {
  if (doc.getElementById(GTM_ID)) return true;
  if ((win as unknown as { google_tag_manager?: unknown }).google_tag_manager) return true;
  return Boolean(doc.querySelector('script[src*="googletagmanager.com/gtm.js"]'));
}

/**
 * While Tag Manager is in the page: a click on a link to a private page
 * becomes a full page load. Runs before React's own handler (the capture
 * phase, on the document), so Next.js never moves there in this page.
 * Returns the way to stop.
 */
export function interceptPrivateLinks(doc: Document = document, win: Window = window): () => void {
  const onClick = (e: MouseEvent) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
    if (!a || (a.target && a.target !== "_self") || a.hasAttribute("download")) return;
    let url: URL;
    try {
      url = new URL(a.href, win.location.href);
    } catch {
      return;
    }
    if (url.origin !== win.location.origin || !isPrivatePath(url.pathname)) return;
    if (!googleTagsLoaded(doc, win)) return;
    e.preventDefault();
    e.stopPropagation();
    win.location.assign(url.href);
  };
  doc.addEventListener("click", onClick, true);
  return () => doc.removeEventListener("click", onClick, true);
}

/** A reload for this reason at most once a minute per page address, so nothing can loop. */
export const PRIVATE_RELOAD_KEY = "doordie-private-reload";
