"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Bell, Database, Palette, Smartphone, Star } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useChronicle, useHasHydrated } from "@/lib/store";
import { withDefaults } from "@/lib/notifications";
import { PageHeader } from "@/components/ui/page-header";
import { Loading } from "@/components/ui/loading";
import { AppearanceControls } from "@/components/layout/appearance";
import { SettingsPane } from "@/components/notifications/settings-pane";
import { useAccount } from "@/components/account/account-session";
import { SettingsSection } from "@/components/settings/section";
import { ProfileSettings } from "@/components/settings/profile-settings";
import { AccountSecurity, DangerZone } from "@/components/settings/account-settings";
import { DataSettings } from "@/components/settings/data-settings";
import { ReviewSettings } from "@/components/settings/review-settings";
import { InstallCard } from "@/components/pwa/install-prompt";
import { WalkthroughLibrary } from "@/components/settings/walkthrough-library";
import { HtfMark } from "@/components/walkthrough/htf-glyph";
// Project DISCOVER's Product updates: nothing where Discover is off, and no code of it in that build.
import { ProductUpdates, useHasProductUpdates } from "@/components/discover/entry/gate";
import { useDiscoverSummary } from "@/components/discover/entry/summary-context";

const JUMPS = [
  { id: "profile", label: "Profile & exam" },
  { id: "account", label: "Account", cloudOnly: true },
  { id: "appearance", label: "Appearance" },
  { id: "notifications", label: "Notifications" },
  { id: "app", label: "App" },
  { id: "walkthroughs", label: "Walkthroughs" },
  { id: "updates", label: "Product updates", releasesOnly: true },
  { id: "review", label: "Review DoOrDie", cloudOnly: true },
  { id: "data", label: "Data" },
  { id: "danger", label: "Delete" },
];

/**
 * Recovery and reviews do real work when mounted (including account snapshot
 * serialization and cloud reads). On a small/touch screen defer that work
 * until the section is approached or explicitly opened. Keep it mounted
 * afterwards so scrolling never discards a form or an in-flight operation.
 * The placeholder has the same anchor as the real section, including on a
 * cold /settings#data or /settings#review link.
 */
function DeferredSettingsSection({
  id,
  title,
  children,
}: {
  id: "data" | "review";
  title: string;
  children: ReactNode;
}) {
  const [opened, setOpened] = useState(false);
  const anchor = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (opened) return;
    const smallOrTouch = window.matchMedia("(max-width: 767px), (pointer: coarse)").matches;
    if (!smallOrTouch || window.location.hash === `#${id}` || typeof IntersectionObserver === "undefined") {
      setOpened(true);
      return;
    }
    const element = anchor.current;
    if (!element) return;
    const openFromHash = () => {
      if (window.location.hash === `#${id}`) setOpened(true);
    };
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) setOpened(true);
      },
      { root: element.closest("main"), rootMargin: "120px 0px" },
    );
    observer.observe(element);
    window.addEventListener("hashchange", openFromHash);
    return () => {
      observer.disconnect();
      window.removeEventListener("hashchange", openFromHash);
    };
  }, [id, opened]);

  return (
    <div ref={anchor} data-settings-deferred={id} data-opened={opened ? "true" : "false"}>
      {opened ? children : (
        <SettingsSection id={id} title={title} icon={id === "data" ? Database : Star}>
          <Button type="button" variant="ghost" className="min-h-11 w-full sm:w-auto" onClick={() => setOpened(true)}>
            Open {title}
          </Button>
        </SettingsSection>
      )}
    </div>
  );
}

export default function SettingsPage() {
  const hydrated = useHasHydrated();
  const notify = useChronicle((s) => s.notify);
  const { mode } = useAccount();
  const discover = useDiscoverSummary();
  const hasReleases = useHasProductUpdates(discover);
  // A cold deep link may arrive before the account has hydrated and its
  // anchor exists. Scroll inside the actual application stage once it does.
  useEffect(() => {
    if (!hydrated) return;
    const id = window.location.hash.slice(1);
    if (!JUMPS.some((item) => item.id === id)) return;
    const frame = requestAnimationFrame(() => {
      document.getElementById(id)?.scrollIntoView({ block: "start", behavior: "instant" });
    });
    return () => cancelAnimationFrame(frame);
  }, [hydrated]);

  if (!hydrated) return <Loading />;

  return (
    <div className="settings-page min-w-0 space-y-5 sm:space-y-6">
      <PageHeader
        title="Settings"
        tagline="Your chronicle, your way."
        description="Your profile, your look, your notifications and your data. All of it belongs to your account alone."
      />

      <nav aria-label="Settings sections" className="flex flex-wrap gap-2">
        {JUMPS.filter((j) => (mode === "cloud" || !j.cloudOnly) && (hasReleases || !j.releasesOnly)).map((j) => (
          <a
            key={j.id}
            href={`#${j.id}`}
            className="inline-flex min-h-11 items-center rounded-full border border-line bg-card px-3 py-1.5 text-xs font-medium text-paper/75 transition-colors hover:border-paper/25 hover:text-paper focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent sm:min-h-0 sm:px-3.5"
          >
            {j.label}
          </a>
        ))}
      </nav>

      <ProfileSettings />
      {mode === "cloud" && <AccountSecurity />}

      <SettingsSection id="appearance" icon={Palette} title="Appearance" description="Saved with your account, so it follows you to every device.">
        <AppearanceControls />
      </SettingsSection>

      <SettingsSection
        id="notifications"
        icon={Bell}
        title="Notifications"
        description="What's worth telling you, and when. Preferences are per account."
      >
        <SettingsPane settings={withDefaults(notify)} />
      </SettingsSection>

      <SettingsSection
        id="app"
        icon={Smartphone}
        title="Install the app"
        description="One tap away on your phone or computer, full screen, and it keeps working offline. Your data syncs when you're back online."
      >
        <InstallCard bare />
      </SettingsSection>

      <SettingsSection
        id="walkthroughs"
        icon={HtfMark}
        title="Interactive walkthroughs"
        description="A guided demonstration for each entry form: the real form filling itself in, a simulated save, and where the entry flows. Replay any of them."
      >
        <WalkthroughLibrary />
      </SettingsSection>

      {hasReleases && discover && <ProductUpdates summary={discover} />}

      {mode === "cloud" && (
        <DeferredSettingsSection id="review" title="Review DoOrDie">
          <ReviewSettings />
        </DeferredSettingsSection>
      )}
      <DeferredSettingsSection id="data" title="Data & privacy">
        <DataSettings />
      </DeferredSettingsSection>
      <DangerZone />
    </div>
  );
}
