import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { discoverEnabled } from "@/lib/discover/mode";
import { ReleasePreviewFrame } from "./preview-frame";

/**
 * Release Studio's preview: the real Discover workspace, drawn from a draft,
 * in a frame the Studio sizes to a phone, a tablet or a desktop, so every
 * page responds to that width exactly as it will in the app. It shows only
 * what the Studio on this site posts to it (checked by origin), fetches
 * nothing, and can't be framed by any other site (frame-ancestors 'self').
 * A 404 wherever Discover is off.
 */
export const metadata: Metadata = {
  title: { absolute: "Release preview · DoOrDie" },
  robots: { index: false, follow: false, nocache: true, googleBot: { index: false, follow: false } },
};

export default function ReleasePreviewPage() {
  if (!discoverEnabled()) notFound();
  return <ReleasePreviewFrame />;
}
