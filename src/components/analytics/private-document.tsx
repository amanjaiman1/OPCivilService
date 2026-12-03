"use client";

import { useEffect, useState } from "react";
import { googleTagsLoaded, PRIVATE_RELOAD_KEY } from "@/lib/analytics-isolation";

/* The private side's guard (lib/analytics-isolation.ts). Arriving from the
   public site in a page that already has Tag Manager in it, nothing of the
   app renders or runs: the page loads again at the same address, and the
   new page has no container. A full page load never has one, so on every
   ordinary visit this renders its children and does nothing else. */

function reloadedJustNow(href: string): boolean {
  try {
    const last = JSON.parse(window.sessionStorage.getItem(PRIVATE_RELOAD_KEY) ?? "null") as { href?: string; at?: number } | null;
    return Boolean(last && last.href === href && typeof last.at === "number" && Date.now() - last.at < 60_000);
  } catch {
    return false;
  }
}

export function PrivateDocument({ children }: { children: React.ReactNode }) {
  // Read once, on the client, before the first render of anything below.
  const [tainted] = useState(() => typeof window !== "undefined" && googleTagsLoaded() && !reloadedJustNow(window.location.href));
  useEffect(() => {
    if (!tainted) return;
    try {
      window.sessionStorage.setItem(PRIVATE_RELOAD_KEY, JSON.stringify({ href: window.location.href, at: Date.now() }));
    } catch {
      /* storage blocked: the reload still happens once */
    }
    window.location.replace(window.location.href);
  }, [tainted]);
  if (tainted) return null;
  return <>{children}</>;
}
