import { PageLoading } from "@/components/ui/loading";

/**
 * The page-to-page wait, when the next page's address is in but its code
 * isn't yet.
 *
 * Next shows this once a page change has committed and the page itself is
 * still loading, and takes it down when the page is ready to paint, so it
 * covers that gap however long the code takes. Three-Body, in the content
 * area, on phones and computers alike; the top bar's loader gives way to it
 * while it's up (`RouteProgressHold`, in `PageLoading`), so the wait shows
 * one loader, not two.
 *
 * It sits inside the shell's padded container, so it needs no layout of its own.
 */
export default function RouteLoading() {
  return <PageLoading />;
}
