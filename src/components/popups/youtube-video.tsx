"use client";

/* ════════════════════════════════════════════════════════════════
   A YOUTUBE VIDEO IN A CAMPAIGN
   Nothing is asked of YouTube until the student presses play and agrees
   that the video plays from YouTube (they can ask not to be asked again
   on this device). Before that the poster is the app's own placeholder,
   an image uploaded in Popup Studio, or, only if the campaign says so,
   YouTube's thumbnail.

   Then YouTube's own embedded player loads from the privacy-enhanced
   www.youtube-nocookie.com, with its branding and controls untouched,
   and YouTube's IFrame Player API attaches to it to hear when playback
   starts, ends or fails. Without the API (a blocker, a slow network) the
   video still plays; only those three events go unreported.

   The iframe sends the site's origin as its referrer even where the page
   sends none (the Admin Center), which YouTube needs to identify the
   embedding site (otherwise error 153). It never carries anything about
   the student. It is removed when the popup closes, which stops it, and
   paused when the app goes off screen.
   ════════════════════════════════════════════════════════════════ */

import { useCallback, useEffect, useRef, useState } from "react";
import { ExternalLink, Play, RotateCcw, WifiOff } from "lucide-react";
import { cn } from "@/lib/utils";
import { PLAYER_API_URL, PLAYER_STATE, embedUrl, playerErrorText, thumbnailUrl, watchUrl } from "@/lib/popups/youtube";
import type { PopupTone, YouTubeRef } from "@/lib/popups/types";
import { TONE_CLASS } from "./media";
import { ThreeBody } from "@/components/ui/loaders";

export type VideoEvent = { type: "requested" | "started" | "ended" | "external" | "failed"; code?: number };

interface YT {
  Player: new (el: HTMLIFrameElement, opts: { events: Record<string, (e: { data: number }) => void> }) => {
    pauseVideo?: () => void;
    stopVideo?: () => void;
    getPlayerState?: () => number;
  };
}

let api: Promise<YT | null> | null = null;

/** YouTube's IFrame Player API, loaded once per page and only when a video is played. Null if it can't load. */
export function loadPlayerApi(timeoutMs = 10_000): Promise<YT | null> {
  if (typeof window === "undefined") return Promise.resolve(null);
  const w = window as unknown as { YT?: YT & { loaded?: number }; onYouTubeIframeAPIReady?: () => void };
  if (w.YT?.Player) return Promise.resolve(w.YT);
  if (api) return api;
  api = new Promise<YT | null>((resolve) => {
    const before = w.onYouTubeIframeAPIReady;
    const timer = window.setTimeout(() => resolve(null), timeoutMs);
    w.onYouTubeIframeAPIReady = () => {
      window.clearTimeout(timer);
      try {
        before?.();
      } catch {
        // Someone else's handler; not ours to fail on.
      }
      resolve(w.YT ?? null);
    };
    const s = document.createElement("script");
    s.src = PLAYER_API_URL;
    s.async = true;
    s.onerror = () => {
      window.clearTimeout(timer);
      api = null;
      resolve(null);
    };
    document.head.appendChild(s);
  });
  return api;
}

const consentKey = (scope: string) => `doordie:popups:youtube-ok:${scope}`;
function remembered(scope: string): boolean {
  try {
    return window.localStorage.getItem(consentKey(scope)) === "1";
  } catch {
    return false;
  }
}
function remember(scope: string) {
  try {
    window.localStorage.setItem(consentKey(scope), "1");
  } catch {
    // Storage blocked: it asks again next time.
  }
}

type Stage = "poster" | "consent" | "offline" | "loading" | "playing" | "paused" | "ended" | "error";

export function YouTubeVideo({
  video,
  title,
  aspect,
  poster,
  posterUrl,
  fullscreen,
  externalLink,
  consentScope,
  tone = "accent",
  preview = false,
  stopped = false,
  className,
  onEvent,
}: {
  video: YouTubeRef;
  title: string | null;
  aspect: "landscape" | "portrait" | "auto";
  poster: "placeholder" | "youtube" | "media";
  posterUrl: string | null;
  fullscreen: boolean;
  externalLink: boolean;
  /** Whose "don't ask again" this is: the account, or the Admin Center on this device. */
  consentScope: string;
  tone?: PopupTone;
  preview?: boolean;
  /** Its popup is closing: unload the player now, not after the animation. */
  stopped?: boolean;
  className?: string;
  onEvent?: (e: VideoEvent) => void;
}) {
  const [stage, setStage] = useState<Stage>("poster");
  const [errorCode, setErrorCode] = useState<number | null>(null);
  const [eventsLost, setEventsLost] = useState(false);
  const [keep, setKeep] = useState(false);
  const [attempt, setAttempt] = useState(0);
  /** The player answered (or its iframe loaded without the API): no spinner over YouTube's own controls. */
  const [ready, setReady] = useState(false);
  const frame = useRef<HTMLIFrameElement>(null);
  const player = useRef<{ pauseVideo?: () => void; stopVideo?: () => void } | null>(null);
  const started = useRef(false);
  const emit = useRef(onEvent);
  emit.current = onEvent;

  const portrait = aspect === "portrait" || (aspect === "auto" && video.short);
  const watch = watchUrl(video);
  const label = title?.trim() || "the video";
  const thumb = poster === "youtube" ? thumbnailUrl(video.id) : poster === "media" ? posterUrl : null;

  const load = useCallback(() => {
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      setStage("offline");
      return;
    }
    setErrorCode(null);
    setReady(false);
    setStage("loading");
    setAttempt((a) => a + 1);
  }, []);

  function press() {
    emit.current?.({ type: "requested" });
    if (remembered(consentScope)) load();
    else setStage("consent");
  }

  // The player, once its iframe exists: events through the IFrame Player API, if it loads.
  useEffect(() => {
    if (stage !== "loading" || !frame.current) return;
    let cancelled = false;
    const el = frame.current;
    void loadPlayerApi().then((YTApi) => {
      if (cancelled || frame.current !== el) return;
      if (!YTApi) {
        setEventsLost(true);
        return;
      }
      try {
        player.current = new YTApi.Player(el, {
          events: {
            onReady: () => setReady(true),
            onStateChange: (e) => {
              if (e.data === PLAYER_STATE.playing) {
                setStage("playing");
                if (!started.current) {
                  started.current = true;
                  emit.current?.({ type: "started" });
                }
              } else if (e.data === PLAYER_STATE.paused) {
                setStage("paused");
              } else if (e.data === PLAYER_STATE.ended) {
                setStage("ended");
                emit.current?.({ type: "ended" });
              }
            },
            onError: (e) => {
              setErrorCode(typeof e.data === "number" ? e.data : null);
              setStage("error");
              emit.current?.({ type: "failed", code: typeof e.data === "number" ? e.data : undefined });
            },
          },
        });
      } catch {
        setEventsLost(true);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [stage, attempt]);

  useEffect(() => {
    if (!stopped) return;
    try {
      player.current?.stopVideo?.();
    } catch {
      // Already stopped.
    }
    player.current = null;
    setStage((st) => (st === "poster" ? st : "poster"));
  }, [stopped]);

  // Off screen: pause. Removed (the popup closed): the iframe goes, and the sound with it.
  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === "hidden") {
        try {
          player.current?.pauseVideo?.();
        } catch {
          // The player is gone already.
        }
      }
    };
    document.addEventListener("visibilitychange", onHide);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      try {
        player.current?.stopVideo?.();
      } catch {
        // Already stopped.
      }
      player.current = null;
    };
  }, []);

  const showFrame = stage === "loading" || stage === "playing" || stage === "paused" || stage === "ended";
  const t = TONE_CLASS[tone];

  return (
    <div className={cn("w-full", className)} data-video-stage={stage}>
      <div
        className={cn("relative mx-auto overflow-hidden rounded-2xl border border-line bg-ink", portrait ? "max-w-full" : "w-full")}
        style={portrait ? { aspectRatio: "9 / 16", width: "min(100%, calc(min(62dvh, 560px) * 9 / 16))" } : { aspectRatio: "16 / 9" }}
      >
        {showFrame ? (
          <>
            <iframe
              key={attempt}
              ref={frame}
              src={embedUrl(video, typeof window === "undefined" ? "" : window.location.origin, { autoplay: true })}
              title={`YouTube video player: ${label}`}
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
              allowFullScreen={fullscreen}
              referrerPolicy="strict-origin-when-cross-origin"
              sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-presentation"
              className="absolute inset-0 h-full w-full border-0"
              data-testid="youtube-player"
              onLoad={() => window.setTimeout(() => setReady(true), 1_500)}
            />
            {stage === "loading" && !ready && (
              <span className="pointer-events-none absolute right-3 top-3 grid h-8 w-8 place-items-center rounded-full bg-scrim/60 text-white" aria-hidden>
                <ThreeBody size="inline" tone="current" />
              </span>
            )}
          </>
        ) : (
          <div className="absolute inset-0">
            {thumb ? (
              // eslint-disable-next-line @next/next/no-img-element -- a fixed host (i.ytimg.com) or our own bucket; no optimiser in between.
              <img src={thumb} alt="" referrerPolicy="no-referrer" className="h-full w-full object-cover" draggable={false} />
            ) : (
              <span
                aria-hidden
                className={cn("block h-full w-full", t.soft)}
                style={{
                  backgroundImage: `radial-gradient(120% 90% at 20% 10%, rgb(${t.glow} / 0.35), transparent 60%), radial-gradient(90% 80% at 90% 100%, rgb(${t.glow} / 0.22), transparent 65%)`,
                }}
              />
            )}
            {stage === "poster" && (
              <button
                type="button"
                onClick={press}
                aria-label={`Play ${label}. It plays from YouTube.`}
                className="group absolute inset-0 grid place-items-center focus-visible:outline-none"
                data-testid="youtube-play"
              >
                <span className="grid h-16 w-16 place-items-center rounded-full bg-scrim/70 text-white shadow-lift ring-1 ring-white/30 backdrop-blur-sm transition-transform duration-200 group-hover:scale-105 group-focus-visible:ring-4 group-focus-visible:ring-accent/60">
                  <Play className="ml-1 h-7 w-7 fill-current" aria-hidden />
                </span>
                <span className="absolute bottom-3 left-3 rounded-full bg-scrim/70 px-2.5 py-1 text-[0.68rem] font-semibold text-white">
                  Plays from YouTube
                </span>
              </button>
            )}
            {stage === "consent" && (
              <div
                role="group"
                aria-label="Before the video plays"
                className="absolute inset-0 flex flex-col items-center justify-center gap-3 overflow-y-auto bg-scrim/80 p-4 text-center text-white backdrop-blur-sm"
                data-testid="youtube-consent"
              >
                <p className="max-w-sm text-[0.8rem] leading-relaxed">
                  This video plays from YouTube. Playing it connects your browser to YouTube (Google), which may set cookies and
                  note that you watched it. DoOrDie sends YouTube nothing about you or your account.
                </p>
                <div className="flex flex-wrap justify-center gap-2">
                  <button
                    type="button"
                    data-autofocus
                    onClick={() => {
                      if (keep) remember(consentScope);
                      load();
                    }}
                    className="inline-flex h-10 items-center gap-2 rounded-full bg-white px-4 text-xs font-semibold text-black focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white/40"
                  >
                    <Play className="h-3.5 w-3.5 fill-current" aria-hidden /> Play the video
                  </button>
                  <a
                    href={watch}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => emit.current?.({ type: "external" })}
                    className="inline-flex h-10 items-center gap-2 rounded-full border border-white/40 px-4 text-xs font-semibold text-white hover:bg-white/10"
                  >
                    Open on YouTube <ExternalLink className="h-3.5 w-3.5" aria-hidden />
                  </a>
                </div>
                <label className="flex items-center gap-2 text-[0.72rem] text-white/85">
                  <input type="checkbox" checked={keep} onChange={(e) => setKeep(e.target.checked)} className="h-4 w-4 accent-white" />
                  Don&apos;t ask again on this device
                </label>
              </div>
            )}
            {(stage === "error" || stage === "offline") && (
              <div role="alert" className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-scrim/85 p-4 text-center text-white">
                {stage === "offline" && <WifiOff className="h-5 w-5" aria-hidden />}
                <p className="max-w-sm text-[0.8rem] leading-relaxed">
                  {stage === "offline" ? "You're offline. The video plays from YouTube once you're back online." : playerErrorText(errorCode)}
                </p>
                <div className="flex flex-wrap justify-center gap-2">
                  <a
                    href={watch}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => emit.current?.({ type: "external" })}
                    className="inline-flex h-10 items-center gap-2 rounded-full bg-white px-4 text-xs font-semibold text-black"
                  >
                    Watch on YouTube <ExternalLink className="h-3.5 w-3.5" aria-hidden />
                  </a>
                  {(stage === "offline" || errorCode === 5 || errorCode === null) && (
                    <button type="button" onClick={load} className="inline-flex h-10 items-center gap-2 rounded-full border border-white/40 px-4 text-xs font-semibold">
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden /> Try again
                    </button>
                  )}
                </div>
                {preview && errorCode !== null && <p className="text-[0.68rem] text-white/70">YouTube error {errorCode}</p>}
              </div>
            )}
          </div>
        )}
      </div>
      {(externalLink || eventsLost) && (
        <div className="mt-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[0.72rem] text-paper/55">
          {externalLink ? (
            <a
              href={watch}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => emit.current?.({ type: "external" })}
              className="inline-flex items-center gap-1 font-semibold text-paper/70 hover:text-paper hover:underline"
            >
              Watch on YouTube <ExternalLink className="h-3 w-3" aria-hidden />
            </a>
          ) : (
            <span />
          )}
          {eventsLost && preview && <span>The player API didn&apos;t load here: it plays, but its events aren&apos;t reported.</span>}
        </div>
      )}
    </div>
  );
}
