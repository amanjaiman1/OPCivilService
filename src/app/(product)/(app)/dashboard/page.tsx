"use client";

import { useHasHydrated } from "@/lib/store";
import { Loading } from "@/components/ui/loading";
import { GenesisHome } from "@/components/dashboard/genesis/genesis-home";

/**
 * Home (Project GENESIS): Your World, Your Today and Your Growth, in one
 * composition (components/dashboard/genesis). It waits for the account's
 * records to load on the device, then draws everything from them; nothing
 * on Home is stored by Home.
 */
export default function HomePage() {
  const hydrated = useHasHydrated();
  if (!hydrated) return <Loading />;
  return <GenesisHome />;
}
