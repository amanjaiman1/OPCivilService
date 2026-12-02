"use client";

import { useEffect, useRef, useState } from "react";
import { FILM } from "@/lib/film";
import styles from "./home.module.css";

/* ════════════════════════════════════════════════════════════════
   THE FILM, WHEN IT IS ASKED FOR
   A cover and a play button until someone presses it, on every device.
   Until then nothing of the film is fetched: the <video> has no source
   at all (not just preload="none", which some browsers read loosely),
   only the cover, which loads lazily like any picture below the fold.

   Pressing play is the gesture, so the film starts with sound. If a
   browser still refuses sound (an iPhone in Low Power Mode, say), it
   plays silently with captions on and says so, with a button to turn
   the sound on. Nothing else on the page can turn the sound on: there
   are no listeners outside the film.

   - The file fits the frame: the 720p cut unless the frame is wider
     than 1280 device pixels, and always on Save-Data or a 2G/3G
     connection.
   - Captions are the page's own, drawn in a box that never moves (the
     browser's caption box resizes with each line, which counts as layout
     shift), at a size set by the frame's width. They can be switched on
     whether or not the sound is on, and the browser's own captions menu
     still works; when it's used, the page's box steps aside.
   - It pauses when scrolled mostly out of view or when the tab goes to
     the background, and stays paused: it never starts again by itself.
   - At the end the cover returns with what to do next.
   ════════════════════════════════════════════════════════════════ */

type Phase = "idle" | "loading" | "playing" | "paused" | "ended" | "error";

const CAPTIONS_KEY = "doordie-film-captions";
const length = `${Math.floor(FILM.seconds / 60)}:${String(FILM.seconds % 60).padStart(2, "0")}`;

type Connection = { saveData?: boolean; effectiveType?: string };

function readCaptionsChoice(): boolean | null {
  try {
    const v = window.localStorage.getItem(CAPTIONS_KEY);
    return v === "on" ? true : v === "off" ? false : null;
  } catch {
    return null;
  }
}

function rememberCaptions(on: boolean) {
  try {
    window.localStorage.setItem(CAPTIONS_KEY, on ? "on" : "off");
  } catch {
    // Storage is blocked: the choice lasts for this visit.
  }
}

export interface FilmPoster {
  src: string;
  srcSet?: string;
  sizes?: string;
  width: number;
  height: number;
}

export function FilmPlayer({ poster }: { poster: FilmPoster }) {
  const root = useRef<HTMLDivElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const replayButton = useRef<HTMLButtonElement>(null);
  const [phase, setPhase] = useState<Phase>("idle");
  /** The film has a source, controls and its captions track. */
  const [started, setStarted] = useState(false);
  const [captions, setCaptions] = useState(false);
  /** The browser's own captions are showing, so the page's box steps aside. */
  const [nativeCaptions, setNativeCaptions] = useState(false);
  const [cue, setCue] = useState("");
  const [muted, setMuted] = useState(false);

  /** The 720p file unless the frame needs more, or the connection asks for less. */
  function source(): string {
    const width = root.current?.getBoundingClientRect().width ?? 720;
    const conn = (navigator as Navigator & { connection?: Connection }).connection;
    const lean = conn?.saveData === true || /(^|-)(2g|3g)$/.test(conn?.effectiveType ?? "");
    return lean || width * (window.devicePixelRatio || 1) <= 1280 ? FILM.srcSmall : FILM.src;
  }

  /** Called from the button's click, so the browser counts it as the visitor's choice to play with sound. */
  function play() {
    const v = video.current;
    if (!v) return;
    if (!v.getAttribute("src")) v.src = source();
    v.muted = false;
    const chosen = readCaptionsChoice();
    if (chosen !== null) setCaptions(chosen);
    setStarted(true);
    setPhase("loading");
    // The button goes once it plays; keyboard focus moves to the player, whose controls take over.
    window.setTimeout(() => v.focus({ preventScroll: true }), 0);
    v.play().catch((e: unknown) => {
      const name = e instanceof DOMException ? e.name : "";
      if (name === "AbortError") return;
      if (name === "NotAllowedError") {
        // Sound refused even after a press: play silently, with captions, and offer the sound.
        v.muted = true;
        setCaptions(true);
        v.play().catch(() => setPhase("error"));
        return;
      }
      setPhase("error");
    });
  }

  function replay() {
    const v = video.current;
    if (!v) return;
    v.currentTime = 0;
    play();
  }

  function toggleCaptions() {
    const v = video.current;
    const track = v?.textTracks[0];
    // Back to the page's box, even if the browser's captions were on.
    if (track && track.mode !== "hidden") track.mode = "hidden";
    setNativeCaptions(false);
    const next = !captions;
    setCaptions(next);
    rememberCaptions(next);
  }

  function soundOn() {
    const v = video.current;
    if (!v) return;
    v.muted = false;
    void v.play().catch(() => {});
  }

  // The player's own events: what it is doing, and when it ends.
  useEffect(() => {
    const v = video.current;
    if (!v) return;
    const onPlaying = () => setPhase("playing");
    const onPause = () => {
      if (!v.ended) setPhase((p) => (p === "loading" || p === "playing" ? "paused" : p));
    };
    const onEnded = () => {
      setPhase("ended");
      // Keyboard users were on the film; take them to what comes next.
      if (document.activeElement === v) window.setTimeout(() => replayButton.current?.focus(), 0);
    };
    const onError = () => {
      if (v.getAttribute("src")) setPhase("error");
    };
    const onVolume = () => setMuted(v.muted);
    v.addEventListener("playing", onPlaying);
    v.addEventListener("pause", onPause);
    v.addEventListener("ended", onEnded);
    v.addEventListener("error", onError);
    v.addEventListener("volumechange", onVolume);
    return () => {
      v.removeEventListener("playing", onPlaying);
      v.removeEventListener("pause", onPause);
      v.removeEventListener("ended", onEnded);
      v.removeEventListener("error", onError);
      v.removeEventListener("volumechange", onVolume);
    };
  }, []);

  // The captions track, once it exists: cues for the page's box, and the browser's menu.
  useEffect(() => {
    if (!started) return;
    const v = video.current;
    const track = v?.textTracks[0];
    if (!v || !track) return;
    if (track.mode === "disabled") track.mode = "hidden";
    const onCue = () => {
      const lines: string[] = [];
      const cues = track.activeCues;
      for (let i = 0; cues && i < cues.length; i++) lines.push((cues[i] as VTTCue).text);
      setCue(lines.join("\n"));
    };
    const onChange = () => setNativeCaptions(track.mode === "showing");
    track.addEventListener("cuechange", onCue);
    v.textTracks.addEventListener?.("change", onChange);
    return () => {
      track.removeEventListener("cuechange", onCue);
      v.textTracks.removeEventListener?.("change", onChange);
    };
  }, [started]);

  // Out of view or in a background tab: pause, and stay paused until asked.
  useEffect(() => {
    const v = video.current;
    const el = root.current;
    if (!v || !el) return;
    const pause = () => {
      if (!v.paused && !v.ended) v.pause();
    };
    const io =
      typeof IntersectionObserver === "undefined"
        ? null
        : new IntersectionObserver(([entry]) => entry.intersectionRatio < 0.25 && pause(), { threshold: [0, 0.25, 0.5] });
    io?.observe(el);
    const onVisibility = () => document.visibilityState === "hidden" && pause();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      io?.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  const covered = phase === "idle" || phase === "loading" || phase === "ended" || phase === "error";
  const showCaptions = started && captions && !nativeCaptions && (phase === "playing" || phase === "paused");

  return (
    <div ref={root} className={styles.filmPlayer} data-film-enhanced="" data-phase={phase}>
      <video
        ref={video}
        className={styles.filmVideo}
        controls={started}
        playsInline
        preload="none"
        width={1920}
        height={1080}
        tabIndex={started ? 0 : -1}
        aria-label={`DoOrDie, a UPSC preparation tracker, in a ${FILM.seconds}-second film`}
      >
        {started && <track kind="captions" src={FILM.captions} srcLang="en" label="English" />}
      </video>

      {/* The cover: the film's end card. It fades out as the film starts and returns at the end. */}
      <div className={styles.filmCover} data-shown={covered ? "" : undefined} aria-hidden>
        {/* eslint-disable-next-line @next/next/no-img-element -- next/image's props from the server (getImageProps), lazily */}
        <img {...poster} alt="" loading="lazy" decoding="async" className={styles.filmPosterImg} />
      </div>

      {showCaptions && (
        <p className={styles.filmCaption} aria-hidden>
          {cue}
        </p>
      )}

      {(phase === "idle" || phase === "loading") && (
        <div className={styles.filmSlot}>
          <button
            type="button"
            onClick={play}
            disabled={phase === "loading"}
            data-track="film_play"
            aria-label={`Watch the film, ${FILM.seconds} seconds, with sound`}
            className={styles.filmPlay}
          >
            <span className={styles.filmPlayDisc} aria-hidden>
              {phase === "loading" ? (
                <span className={styles.filmSpinner} />
              ) : (
                <svg viewBox="0 0 16 16">
                  <path d="M5.2 3.4v9.2c0 .5.55.8.97.53l7.1-4.6a.62.62 0 0 0 0-1.06l-7.1-4.6a.62.62 0 0 0-.97.53Z" fill="currentColor" />
                </svg>
              )}
            </span>
            <span className={styles.filmPlayText} aria-hidden>
              {phase === "loading" ? "Loading the film" : "Watch the film"}
            </span>
            <span className={styles.filmPlayTime} aria-hidden>
              {length}
            </span>
          </button>
        </div>
      )}

      {started && (phase === "playing" || phase === "paused") && (
        <div className={styles.filmTools}>
          {muted && (
            <button type="button" onClick={soundOn} className={styles.filmTool}>
              Sound is off · Turn it on
            </button>
          )}
          <button type="button" onClick={toggleCaptions} aria-pressed={captions && !nativeCaptions} className={styles.filmTool}>
            <svg viewBox="0 0 20 20" aria-hidden className={styles.filmToolIcon}>
              <rect x="2.5" y="4.5" width="15" height="11" rx="2.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
              <path d="M8.6 8.4a1.9 1.9 0 1 0 0 3.2M14 8.4a1.9 1.9 0 1 0 0 3.2" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
            </svg>
            Captions
          </button>
        </div>
      )}

      {phase === "ended" && (
        <div className={styles.filmSlot}>
          <div className={styles.filmEnd}>
            <a href="/signup" data-track="cta_film" className={styles.filmEndPrimary}>
              Start for free
            </a>
            <a href="#features" data-track="film_explore" className={styles.filmEndSecondary}>
              Explore DoOrDie
            </a>
            <button ref={replayButton} type="button" onClick={replay} data-track="film_replay" className={styles.filmEndSecondary}>
              <svg viewBox="0 0 16 16" aria-hidden className={styles.filmToolIcon}>
                <path d="M3.2 8a4.8 4.8 0 1 0 1.5-3.5M3 2.8v2.6h2.6" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              Watch again
            </button>
          </div>
        </div>
      )}

      {phase === "error" && (
        <div className={styles.filmSlot}>
          <p className={styles.filmError} role="status">
            The film couldn&apos;t play here.{" "}
            <a href={FILM.srcSmall} className={styles.filmErrorLink}>
              Open the film file
            </a>
          </p>
        </div>
      )}

      <p className="sr-only" role="status" aria-live="polite">
        {phase === "loading" ? "Loading the film." : phase === "ended" ? "The film has ended." : ""}
      </p>
    </div>
  );
}
