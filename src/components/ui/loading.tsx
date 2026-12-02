import { LoadingState } from "@/components/ui/loaders";
import { RouteProgressHold } from "@/components/layout/route-transition";

/**
 * The two stand-ins for a page inside the app shell. Both are Three-Body
 * (Project FLUID): the shell is already there, so this is a wait inside
 * the app, not a start-up (that is BootScreen's Liquid Ripple).
 *
 * Both render `RouteProgressHold`: during a page change, the top bar's
 * loader gives way to this one while it's up, so the same wait never shows
 * two loaders, and the change is over once it has gone.
 *
 * Both appear only after 120ms, so a page that is ready a moment later
 * shows nothing in between; one that follows the top bar's loader takes
 * over from it at once. On phones as on computers: there is no bar along
 * the top any more to say "on its way".
 */

/** A page waiting for this device's records (the store), in the content area. */
export function Loading() {
  return (
    <>
      <LoadingState scope="page" srLabel="Loading your records" late="Still loading your records…" />
      <RouteProgressHold />
    </>
  );
}

/**
 * Page to page, when the next page's code or data isn't in yet
 * (`app/(product)/(app)/loading.tsx`).
 */
export function PageLoading() {
  return (
    <>
      <LoadingState scope="page" srLabel="Loading page" late="Still loading the page…" />
      <RouteProgressHold />
    </>
  );
}
