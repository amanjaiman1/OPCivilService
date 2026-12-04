"use client";

/* ════════════════════════════════════════════════════════════════
   THE FILM, WHEN IT IS ASKED FOR
   Until someone presses play this is a button over the film's thumbnail
   (a copy served from this site, drawn by hero.tsx under it). Nothing is
   asked of YouTube before the press: no frame, no script, no preconnect,
   not even on hover. The button says where the film plays from.

   Pressed, YouTube's privacy-enhanced player (www.youtube-nocookie.com)
   takes the same 16:9 frame, so nothing on the page moves, and starts at
   once: the press is the visitor's choice to play, so only then does the
   player's address ask to start (lib/popups/youtube.ts, embedUrl). Focus
   moves into the player, whose own controls take over.

   YouTube's IFrame Player API then attaches to it, to hear whether the
   film plays or fails; a failure says why, in words, with Watch on
   YouTube. Without the API (a blocker, a slow network) the film still
   plays. It pauses when the tab goes to the background and never starts
   again by itself. Offline, it says so and waits to be asked again.
   ════════════════════════════════════════════════════════════════ */

import { useEffect, useRef, useState } from "react";
import { ExternalLink, RotateCcw, WifiOff } from "lucide-react";
import { ThreeBody } from "@/components/ui/loaders";
import { FILM, filmLength, filmSpokenLength } from "@/lib/film";
import { PLAYER_API_URL, PLAYER_STATE, embedUrl, playerErrorText } from "@/lib/popups/youtube";
import type { FILM_FRAME } from "@/content/home";
import styles from "./home.module.css";

type Stage = "poster" | "loading" | "playing" | "paused" | "ended" | "error" | "offline";

interface Player {
  pauseVideo?: () => void;
  destroy?: () => void;
}
interface PlayerApi {
  Player: new (el: HTMLIFrameElement, opts: { events: Record<string, (e: { data: number }) => void> }) => Player;
}

let api: Promise<PlayerApi | null> | null = null;

/** YouTube's IFrame Player API, fetched once per page, and only after play is pressed. Null if it can't load. */
function loadPlayerApi(timeoutMs = 10_000): Promise<PlayerApi | null> {
  const w = window as unknown as { YT?: PlayerApi; onYouTubeIframeAPIReady?: () => void };
  if (w.YT?.Player) return Promise.resolve(w.YT);
  if (api) return api;
  api = new Promise<PlayerApi | null>((resolve) => {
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

export function FilmFacade({ text }: { text: typeof FILM_FRAME }) {
  const [stage, setStage] = useState<Stage>("poster");
  const [errorCode, setErrorCode] = useState<number | null>(null);
  const [attempt, setAttempt] = useState(0);
  /** The player answered (or its frame loaded without the API): the loading sign goes. */
  const [ready, setReady] = useState(false);
  const frame = useRef<HTMLIFrameElement>(null);
  const player = useRef<Player | null>(null);
  const watchLink = useRef<HTMLAnchorElement>(null);

  function play() {
    player.current = null;
    if (navigator.onLine === false) {
      setStage("offline");
      return;
    }
    setErrorCode(null);
    setReady(false);
    setStage("loading");
    setAttempt((a) => a + 1);
  }

  // The player's frame, once it exists: focus goes into it, and its events come through the API if it loads.
  useEffect(() => {
    if (attempt === 0) return;
    const el = frame.current;
    if (!el) return;
    el.focus({ preventScroll: true });
    let cancelled = false;
    void loadPlayerApi().then((YT) => {
      if (cancelled || frame.current !== el || !YT) return;
      try {
        player.current = new YT.Player(el, {
          events: {
            onReady: () => setReady(true),
            onStateChange: (e) => {
              if (e.data === PLAYER_STATE.playing) {
                setReady(true);
                setStage("playing");
              } else if (e.data === PLAYER_STATE.paused) setStage("paused");
              else if (e.data === PLAYER_STATE.ended) setStage("ended");
            },
            onError: (e) => {
              setErrorCode(typeof e.data === "number" ? e.data : null);
              setStage("error");
            },
          },
        });
      } catch {
        // The film plays without its events.
      }
    });
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  // A failure takes keyboard focus to the way round it.
  useEffect(() => {
    if (stage === "error" || stage === "offline") watchLink.current?.focus({ preventScroll: true });
  }, [stage]);

  // A tab in the background: pause, and stay paused until asked.
  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState !== "hidden") return;
      try {
        player.current?.pauseVideo?.();
      } catch {
        // The player is gone already.
      }
    };
    document.addEventListener("visibilitychange", onHide);
    return () => document.removeEventListener("visibilitychange", onHide);
  }, []);

  const showFrame = stage === "loading" || stage === "playing" || stage === "paused" || stage === "ended";
  const failed = stage === "error" || stage === "offline";
  const canRetry = stage === "offline" || errorCode === null || errorCode === 5;

  return (
    <div className={styles.filmFacade} data-film-enhanced="" data-film-stage={stage}>
      {stage === "poster" && (
        <button
          type="button"
          onClick={play}
          data-track="film_play"
          // Starts with the words on the button, then which film, how long, and where it plays from.
          aria-label={`${text.playLabel}: ${text.name}, ${filmSpokenLength()}. It plays from YouTube.`}
          className={styles.filmPlay}
        >
          <span className={styles.filmPlayDisc} aria-hidden>
            <svg viewBox="0 0 16 16">
              <path d="M5.2 3.4v9.2c0 .5.55.8.97.53l7.1-4.6a.62.62 0 0 0 0-1.06l-7.1-4.6a.62.62 0 0 0-.97.53Z" fill="currentColor" />
            </svg>
          </span>
          <span className={styles.filmPlayLabel} aria-hidden>
            <span className={styles.filmPlayText}>{text.playLabel}</span>
            <span className={styles.filmPlayTime}>{filmLength()}</span>
          </span>
          <span className={styles.filmSource} aria-hidden>
            {text.source}
          </span>
        </button>
      )}

      {showFrame && (
        <>
          <iframe
            key={attempt}
            ref={frame}
            src={embedUrl({ id: FILM.id, start: 0, short: false }, window.location.origin, { autoplay: true })}
            title={text.frameTitle}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
            sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-presentation"
            className={styles.filmIframe}
            data-testid="film-player"
            onLoad={() => window.setTimeout(() => setReady(true), 1_500)}
          />
          {stage === "loading" && !ready && (
            <span className={styles.filmLoading} aria-hidden>
              <ThreeBody size="small" tone="current" />
            </span>
          )}
        </>
      )}

      {failed && (
        <div className={styles.filmFailed}>
          {stage === "offline" && <WifiOff className={styles.filmFailedIcon} aria-hidden />}
          <p role="alert" className={styles.filmFailedText}>
            {stage === "offline" ? text.offline : playerErrorText(errorCode)}
          </p>
          <div className={styles.filmFailedActions}>
            <a ref={watchLink} href={FILM.watchUrl} target="_blank" rel="noopener noreferrer" data-track="film_youtube" className={styles.filmFailedPrimary}>
              {text.watch}
              <ExternalLink className={styles.filmFailedGlyph} aria-hidden />
              <span className="sr-only"> (opens in a new tab)</span>
            </a>
            {canRetry && (
              <button type="button" onClick={play} className={styles.filmFailedSecondary}>
                <RotateCcw className={styles.filmFailedGlyph} aria-hidden />
                {text.retry}
              </button>
            )}
          </div>
        </div>
      )}

      <p className="sr-only" role="status" aria-live="polite">
        {stage === "loading" ? text.loading : ""}
      </p>
    </div>
  );
}
