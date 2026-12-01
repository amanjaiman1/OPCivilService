/*
 * Development only: the app shell (top bar, drawer and dock) around the
 * design gallery, with the demo's sample account on the web references'
 * clock, so both can be compared with docs/mobile-revised/evidence/web/.
 * The drawer moves the highlight; buttons for screens that aren't built
 * natively yet do nothing. Not part of the product.
 */
import { useCallback, useState } from "react";
import { revisionsDue } from "@/lib/shell-figures";
import { DesignGallery } from "~/dev/DesignGallery";
import { PREVIEW_TODAY, previewSample } from "~/dev/preview-data";
import { AppShell } from "~/shell/AppShell";

export default function DesignScreen() {
  const [pathname, setPathname] = useState("/dashboard");
  const sample = previewSample();
  const notBuiltYet = useCallback(() => {}, []);
  return (
    <AppShell
      pathname={pathname}
      onNavigate={(href) => setPathname(href.split("#")[0])}
      account={{ name: sample.profile.name, signedIn: false, status: "Sample account, nothing is saved", tone: "muted" }}
      profile={sample.profile}
      today={PREVIEW_TODAY}
      revisionsDue={revisionsDue(sample.revisions, PREVIEW_TODAY)}
      actions={{ onCapture: notBuiltYet, onHelp: notBuiltYet }}
    >
      <DesignGallery />
    </AppShell>
  );
}
