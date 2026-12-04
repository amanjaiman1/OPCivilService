"use client";

import { useCallback, useEffect, useState } from "react";
import { MotionConfig } from "framer-motion";
import { PreviewDiscoverEnv, type PreviewViewer } from "@/components/discover/preview-env";
import { Workspace } from "@/components/discover/workspace";
import { WhatsNewView } from "@/components/marketing/whats-new";
import type { PublicReleaseView } from "@/lib/discover/public-view";
import type { DiscoverView } from "@/lib/discover/view";
import { applyThemeMode, applyTransparency, isThemeMode, type ThemeMode } from "@/lib/theme";

/** What Release Studio posts: every page of the draft, by address, and how to show them. */
export interface ReleasePreviewMessage {
  type: "doordie:release-preview";
  views: Record<string, DiscoverView>;
  path: string;
  viewer: PreviewViewer;
  theme: ThemeMode;
  reducedTransparency: boolean;
  reducedMotion: boolean;
  /** The public page's view, for "/whats-new" (Discover ONE's public preview). */
  publicView?: PublicReleaseView | null;
}

/** What the frame says back: the page it moved to, or what a button would do. */
export interface ReleasePreviewEvent {
  type: "doordie:release-preview-event";
  path?: string;
  what?: string;
}

function tell(event: Omit<ReleasePreviewEvent, "type">) {
  window.parent.postMessage({ type: "doordie:release-preview-event", ...event } satisfies ReleasePreviewEvent, window.location.origin);
}

/** Views are the server's own answer, relayed by the Studio; anything else isn't drawn. */
const isView = (v: unknown): v is DiscoverView =>
  Boolean(v && typeof v === "object" && ["overview", "chapter", "all-changes", "complete", "history"].includes((v as { kind?: unknown }).kind as string));

export function ReleasePreviewFrame() {
  const [msg, setMsg] = useState<ReleasePreviewMessage | null>(null);
  const [path, setPath] = useState<string>("/discover");

  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      // Only the Studio on this site, in the page that framed this one.
      if (e.origin !== window.location.origin || e.source !== window.parent) return;
      const m = e.data as Partial<ReleasePreviewMessage> | null;
      if (!m || m.type !== "doordie:release-preview" || !m.views || typeof m.views !== "object" || typeof m.path !== "string") return;
      setMsg(m as ReleasePreviewMessage);
      setPath(m.path);
    };
    window.addEventListener("message", onMessage);
    window.parent.postMessage({ type: "doordie:release-preview-ready" }, window.location.origin);
    return () => window.removeEventListener("message", onMessage);
  }, []);

  useEffect(() => {
    if (!msg) return;
    applyThemeMode(isThemeMode(msg.theme) ? msg.theme : "lavender");
    applyTransparency(msg.reducedTransparency);
    if (msg.reducedMotion) document.documentElement.dataset.motion = "reduced";
    else delete document.documentElement.dataset.motion;
  }, [msg]);

  const navigate = useCallback(
    (href: string) => {
      const clean = href.split(/[?#]/)[0].replace(/\/+$/, "") || "/";
      if (msg?.views[clean]) {
        setPath(clean);
        window.scrollTo({ top: 0 });
        tell({ path: clean });
        return;
      }
      tell({ what: `In the app, this opens ${href}.` });
    },
    [msg],
  );
  const say = useCallback((what: string) => tell({ what }), []);

  const view = msg ? msg.views[path] : undefined;
  const pub = msg?.publicView && path === "/whats-new" && typeof msg.publicView === "object" && msg.publicView.format === 1 ? msg.publicView : null;
  return (
    <div className="min-h-[100dvh]">
      <div aria-hidden className="app-backdrop pointer-events-none fixed inset-0 -z-10" />
      <div className="mx-auto w-full max-w-[1480px] px-4 pb-10 pt-4 sm:px-6 lg:px-8 lg:pt-8">
        {!msg ? (
          <p className="p-6 text-sm text-paper/60">Waiting for the draft…</p>
        ) : pub ? (
          <div data-testid="release-preview-public">
            <WhatsNewView
              page={{ source: "preview", releases: [{ key: pub.id, slug: pub.slug, title: pub.title, subtitle: pub.subtitle, publishedAt: pub.publishedAt, revisedAt: null }], view: { ...pub, revisedAt: null }, known: true }}
              path="/whats-new"
            />
          </div>
        ) : !isView(view) ? (
          <p className="p-6 text-sm text-paper/60">This address isn&apos;t part of the preview.</p>
        ) : (
          <MotionConfig reducedMotion={msg.reducedMotion ? "always" : "user"}>
            <PreviewDiscoverEnv viewer={msg.viewer} pathname={path} onNavigate={navigate} onSay={say} reducedMotion={msg.reducedMotion}>
              <Workspace key={`${msg.viewer}:${path}`} view={view} />
            </PreviewDiscoverEnv>
          </MotionConfig>
        )}
      </div>
    </div>
  );
}
