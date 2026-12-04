"use client";

import { useEffect, useMemo, useState } from "react";
import { MotionConfig } from "framer-motion";
import { Modal } from "@/components/ui/modal";
import { PopupCard, popupWidthClass, type RespondResult } from "@/components/popups/popup-card";
import { parseDefinition } from "@/lib/popups/schema";
import { applyThemeMode, applyTransparency, isThemeMode, type ThemeMode } from "@/lib/theme";
import { watchUrl } from "@/lib/popups/youtube";
import type { PopupAnswer, PopupDefinition, PopupPriority } from "@/lib/popups/types";

/** What the editor posts. */
export interface PreviewMessage {
  type: "doordie:popup-preview";
  definition: unknown;
  priority: PopupPriority;
  theme: ThemeMode;
  reducedTransparency: boolean;
  reducedMotion: boolean;
  linkedAnnouncementId: string | null;
  linkedChangelogSlug: string | null;
  test: boolean;
}

/** What the frame says back: what a button would do, for the editor to explain. */
export interface PreviewEvent {
  type: "doordie:popup-preview-event";
  what: string;
}

function tell(what: string) {
  window.parent.postMessage({ type: "doordie:popup-preview-event", what } satisfies PreviewEvent, window.location.origin);
}

export function PreviewFrame() {
  const [msg, setMsg] = useState<PreviewMessage | null>(null);
  const [open, setOpen] = useState(true);
  const [nonce, setNonce] = useState(0);

  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      // Only the editor on this site, in the page that framed this one.
      if (e.origin !== window.location.origin || e.source !== window.parent) return;
      const m = e.data as Partial<PreviewMessage> | null;
      if (!m || m.type !== "doordie:popup-preview") return;
      setMsg(m as PreviewMessage);
      if ((m as { reopen?: boolean }).reopen) {
        setOpen(true);
        setNonce((n) => n + 1);
      }
    };
    window.addEventListener("message", onMessage);
    window.parent.postMessage({ type: "doordie:popup-preview-ready" }, window.location.origin);
    return () => window.removeEventListener("message", onMessage);
  }, []);

  useEffect(() => {
    if (!msg) return;
    applyThemeMode(isThemeMode(msg.theme) ? msg.theme : "lavender");
    applyTransparency(msg.reducedTransparency);
  }, [msg]);

  const def = useMemo<PopupDefinition | null>(() => {
    if (!msg) return null;
    const r = parseDefinition(msg.definition, { draft: true });
    return r.ok ? r.value : null;
  }, [msg]);
  const media = def?.content.media;

  return (
    <div className="min-h-[100dvh]">
      <div aria-hidden className="app-backdrop pointer-events-none fixed inset-0 -z-10" />
      <div className="p-6 text-sm text-paper/60">
        <p className="font-semibold text-paper">The app, under the popup</p>
        <p className="mt-1">Students see the campaign over whichever page they opened.</p>
        {!open && (
          <button type="button" onClick={() => { setOpen(true); setNonce((n) => n + 1); }} className="mt-4 rounded-full border border-line px-4 py-2 text-xs font-semibold text-paper">
            Show it again
          </button>
        )}
      </div>
      {def && msg && (
        <MotionConfig reducedMotion={msg.reducedMotion ? "always" : "user"}>
          <Modal open={open} onClose={() => { setOpen(false); tell("Closed. In the app it comes back only if its delivery mode brings it back."); }} ariaLabel={def.content.headline || "Popup"} className={popupWidthClass(def)} bodyClassName="p-0">
            <PopupCard
              key={nonce}
              campaign={{
                id: "preview",
                definition: def,
                priority: msg.priority,
                linkedAnnouncementId: msg.linkedAnnouncementId,
                linkedChangelogSlug: msg.linkedChangelogSlug,
                responses: {},
                results: {},
                test: msg.test,
              }}
              mode="preview"
              consentScope="admin-preview"
              planContext={{
                videoUrl: media?.kind === "youtube" && media.video ? watchUrl(media.video) : null,
                canOpen: () => true,
                helpAvailable: true,
                captureAvailable: true,
                discoverAvailable: true,
              }}
              onClose={() => { setOpen(false); tell("Closed with ×. In the app it comes back only if its delivery mode brings it back."); }}
              onButton={(a) => tell(`“${a.label || a.kind}” pressed: in the app this ${describe(a.kind, a.target)}.`)}
              onLink={(a) => tell(`“${a.label || a.kind}” opens ${a.kind === "youtube" ? "the video on YouTube" : a.target ?? "a page"} in a new tab.`)}
              onDismiss={(o) => tell(`“${o.replace(/_/g, " ")}” pressed. In the app this is recorded and the popup closes.`)}
              onRespond={async (_block: string, answer: PopupAnswer): Promise<RespondResult> => {
                tell("Preview: answers aren't saved, and no one else's are shown.");
                return {
                  ok: true,
                  answer,
                  results: "choices" in answer ? { total: 1, counts: Object.fromEntries(answer.choices.map((c) => [c, 1])) } : null,
                };
              }}
              onVideo={(e) => e.type === "failed" && tell(`YouTube refused to play it here (error ${e.code ?? "unknown"}).`)}
              onInternalLink={(href) => tell(`The link opens ${href} in the app.`)}
            />
          </Modal>
        </MotionConfig>
      )}
    </div>
  );
}

function describe(kind: string, target: string | null): string {
  switch (kind) {
    case "acknowledge":
      return "records Got it and closes";
    case "close":
      return "closes";
    case "navigate":
      return `opens ${target ?? "a page"}`;
    case "open_appearance":
      return "opens Appearance";
    case "open_capture":
      return "opens Daily Capture";
    case "open_help":
      return "opens Help & feedback";
    case "open_announcement":
      return "opens the announcement";
    case "submit":
      return "sends the answers";
    case "remind_later":
    case "remind_tomorrow":
    case "watch_later":
      return "snoozes it";
    case "dismiss_forever":
      return "stops it for good for that student";
    default:
      return "acts";
  }
}
