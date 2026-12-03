import type { Metadata } from "next";
import { AuthProvider } from "@/components/auth/auth-provider";
import { ConfirmProvider } from "@/components/ui/confirm-dialog";
import { ToastProvider } from "@/components/ui/toast";
import { PwaLayer } from "@/components/pwa/pwa-layer";
import { CrashReporter } from "@/components/feedback/crash-reporter";
import { PresenceReporter } from "@/components/platform/presence";
import { OpticsFilter } from "@/components/layout/optics";
import { PrivateDocument } from "@/components/analytics/private-document";

/**
 * The private side: the app (`(app)`) and its sign-in screens (`(auth)`).
 *
 * Kept out of search results with noindex. That is only about search results;
 * privacy is enforced by the account gate and the database's row-level
 * security, never by this tag or robots.txt.
 *
 * The account provider lives here rather than in the root layout, so the
 * public pages never download Supabase or the app's state. Both groups share
 * this layout, which keeps one provider mounted from sign-in through to the
 * dashboard. So does the presence reporter ("Last visit" in Admin → Users):
 * moving between the app and the Admin Center is one visit.
 */
export const metadata: Metadata = {
  title: { absolute: "DoOrDie — Your Preparation, Documented" },
  robots: { index: false, follow: false },
};

export default function ProductLayout({ children }: { children: React.ReactNode }) {
  return (
    // Never in a page that has the public site's Tag Manager in it (lib/analytics-isolation.ts).
    <PrivateDocument>
    <AuthProvider>
      <ConfirmProvider>
        <ToastProvider>
          {children}
          <PwaLayer />
          <CrashReporter />
          <PresenceReporter />
          {/* The lens Crimson Liquid Glass's toasts and menus refract through. */}
          <OpticsFilter />
        </ToastProvider>
      </ConfirmProvider>
    </AuthProvider>
    </PrivateDocument>
  );
}
