"use client";

import { useHasHydrated } from "@/lib/store";
import { Loading } from "@/components/ui/loading";
import { GenesisHome } from "@/components/dashboard/genesis/genesis-home";
import { HomeCard } from "@/components/discover/entry/gate";
import { useDiscoverSummary } from "@/components/discover/entry/summary-context";

/**
 * Home (Project GENESIS): Your World, Your Today and Your Growth, in one
 * composition (components/dashboard/genesis). It waits for the account's
 * records to load on the device, then draws everything from them; nothing
 * on Home is stored by Home.
 */
export default function HomePage() {
  const hydrated = useHasHydrated();
  const summary = useDiscoverSummary();
  if (!hydrated) return <Loading />;
  // Keep DISCOVER behind its existing gate; its provider already supplies the release list.
  return <GenesisHome whatsNew={summary ? <HomeCard summary={summary} /> : null} />;
}
