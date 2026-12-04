import { RequireAccount } from "@/components/account/require-account";
import { OnboardingGate } from "@/components/account/onboarding";
import { SleepGate } from "@/components/sleep/sleep-gate";
import { AppShell } from "@/components/layout/app-shell";
// Home's look (Project GENESIS), loaded with the app rather than with the page: Home is where
// every visit starts, and a stylesheet of its own made each return to Home wait for it
// (about 0.75 s more; docs/genesis/PERFORMANCE_REPORT.md).
import "@/components/dashboard/genesis/genesis.module.css";
import "@/components/dashboard/genesis/living-horizon.module.css";

/**
 * Every page of the app sits behind these, in this order: a signed-in account
 * with its own data loaded, then first-run setup if it hasn't been done, then
 * the daily sleep check-in, then the shell.
 */
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <RequireAccount>
      <OnboardingGate>
        <SleepGate>
          <AppShell>{children}</AppShell>
        </SleepGate>
      </OnboardingGate>
    </RequireAccount>
  );
}
