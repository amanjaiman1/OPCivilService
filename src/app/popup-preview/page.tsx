import type { Metadata } from "next";
import { PreviewFrame } from "./preview-frame";

/**
 * Popup Studio's preview: the real dialog and the real campaign renderer,
 * in a frame the editor sizes to a phone, a tablet or a desktop, so the
 * layout responds to that width exactly as it will in the app. It shows
 * only what the editor on this site posts to it (checked by origin and
 * parsed like any campaign), fetches nothing, and can't be framed by any
 * other site (frame-ancestors 'self').
 */
export const metadata: Metadata = {
  title: { absolute: "Popup preview · DoOrDie" },
  robots: { index: false, follow: false, nocache: true, googleBot: { index: false, follow: false } },
};

export default function PopupPreviewPage() {
  return <PreviewFrame />;
}
