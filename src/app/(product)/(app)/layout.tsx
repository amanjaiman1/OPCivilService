import { RequireAccount } from "@/components/account/require-account";
import { OnboardingGate } from "@/components/account/onboarding";
import { SleepGate } from "@/components/sleep/sleep-gate";
import { AppShell } from "@/components/layout/app-shell";
import { DiscoverSummaryProvider } from "@/components/discover/entry/summary-context";
import { loadDiscoverSummary } from "@/lib/release-studio/published";
// GENESIS styles load with the app to keep return navigation fast.
import "@/components/dashboard/genesis/genesis.module.css";
import "@/components/dashboard/genesis/living-horizon.module.css";

/**
 * Every page of the app sits behind these, in this order: a signed-in account
 * with its own data loaded, then first-run setup if it hasn't been done, then
 * the daily sleep check-in, then the shell.
 *
 * The published Discover releases (none where Discover is off) are read here
 * once, on the server, for every page's entry points (Home's card, Help,
 * Settings, the announcement), so none of them makes a request of its own.
 */
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const discover = await loadDiscoverSummary();
  return (
    <RequireAccount>
      <OnboardingGate>
        <SleepGate>
          <DiscoverSummaryProvider summary={discover}>
            <AppShell>{children}</AppShell>
          </DiscoverSummaryProvider>
        </SleepGate>
      </OnboardingGate>
    </RequireAccount>
  );
}
