"use client";

import Link from "next/link";
import { useRef, useState, type KeyboardEvent } from "react";
import styles from "./home.module.css";

/* ════════════════════════════════════════════════════════════════
   A CLOSER LOOK: SIX SCREENS
   Tabs for the screens used most days, each with the real screenshot
   and what to look at on it. Every panel is in the page's HTML, text,
   links and pictures alike, so nothing depends on clicking a tab to be
   read or crawled; the tabs only choose which one is shown.

   The panels share one grid cell, so the section keeps its height as
   they change, and cross-fade. It never changes tab by itself. Arrow
   keys, Home and End move between tabs (the ARIA tabs pattern, with
   selection following focus). Without JavaScript every panel is shown
   in turn and the tabs are hidden (the <noscript> rule beside this).

   A panel's pictures load only once it is wanted: shown, or its tab
   pointed at or focused, which usually gives the file a head start
   before the click. Until then the picture isn't displayed, so the
   browser's lazy loading leaves it alone.
   ════════════════════════════════════════════════════════════════ */

export interface ExplorerImage {
  src: string;
  srcSet?: string;
  sizes?: string;
  width: number;
  height: number;
  alt: string;
}

export interface ExplorerItem {
  id: string;
  tab: string;
  title: string;
  summary: string;
  points: string[];
  link: { href: string; label: string };
  /** Drawn on the server, so the icons cost this component nothing. */
  icon: React.ReactNode;
  desktop: ExplorerImage;
  phone: ExplorerImage;
}

export function ProductExplorer({ items }: { items: ExplorerItem[] }) {
  const [active, setActive] = useState(0);
  /**
   * Panels whose pictures may load: the one shown, and any whose tab has
   * been pointed at, focused or chosen. The others keep their place but
   * fetch nothing (home.module.css, .panel:not([data-load])), so reading
   * past the section costs one screenshot, not six.
   */
  const [wanted, setWanted] = useState<ReadonlySet<number>>(() => new Set([0]));
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);

  function want(i: number) {
    setWanted((s) => (s.has(i) ? s : new Set(s).add(i)));
  }

  function choose(i: number) {
    want(i);
    setActive(i);
  }

  function onKey(e: KeyboardEvent<HTMLButtonElement>, i: number) {
    const last = items.length - 1;
    const to: Record<string, number> = { ArrowRight: i + 1, ArrowDown: i + 1, ArrowLeft: i - 1, ArrowUp: i - 1, Home: 0, End: last };
    if (!(e.key in to)) return;
    e.preventDefault();
    const next = (to[e.key] + items.length) % items.length;
    choose(next);
    tabs.current[next]?.focus();
  }

  return (
    <div className={styles.explorer} data-explorer="">
      <div role="tablist" aria-label="Screens in DoOrDie" className={styles.tabs}>
        {items.map((p, i) => (
          <button
            key={p.id}
            ref={(el) => {
              tabs.current[i] = el;
            }}
            type="button"
            role="tab"
            id={`explore-tab-${p.id}`}
            aria-controls={`explore-panel-${p.id}`}
            aria-selected={i === active}
            tabIndex={i === active ? 0 : -1}
            data-track={`home_explore_${p.id}`}
            onClick={() => choose(i)}
            onKeyDown={(e) => onKey(e, i)}
            onPointerEnter={() => want(i)}
            onFocus={() => want(i)}
            className={styles.tab}
          >
            <span className={styles.tabIcon} aria-hidden>
              {p.icon}
            </span>
            <span className={styles.tabText}>
              <span className={styles.tabName}>{p.tab}</span>{" "}
              <span className={styles.tabSummary}>{p.summary}</span>
            </span>
          </button>
        ))}
      </div>

      <div className={styles.panels}>
        {items.map((p, i) => (
          <div
            key={p.id}
            role="tabpanel"
            id={`explore-panel-${p.id}`}
            aria-labelledby={`explore-tab-${p.id}`}
            data-active={i === active ? "" : undefined}
            data-load={wanted.has(i) ? "" : undefined}
            className={styles.panel}
          >
            <figure className={styles.panelWindow}>
              <div className={styles.windowBar} aria-hidden>
                <span className={styles.windowDots}>
                  <i />
                  <i />
                  <i />
                </span>
              </div>
              {/* The picture's box holds its shape while the picture isn't loaded. */}
              <div className={styles.panelShot} style={{ aspectRatio: `${p.desktop.width} / ${p.desktop.height}` }}>
                {/* eslint-disable-next-line @next/next/no-img-element -- next/image's props, from the server (getImageProps) */}
                <img {...p.desktop} alt={p.desktop.alt} loading="lazy" decoding="async" className={styles.panelImg} />
              </div>
            </figure>
            <figure className={styles.panelPhone}>
              <div className={styles.phoneScreen}>
                <div className={styles.panelShot} style={{ aspectRatio: `${p.phone.width} / ${p.phone.height}` }}>
                  {/* eslint-disable-next-line @next/next/no-img-element -- next/image's props, from the server (getImageProps) */}
                  <img {...p.phone} alt={p.phone.alt} loading="lazy" decoding="async" className={styles.phoneImg} />
                </div>
              </div>
            </figure>
            <div className={styles.panelText}>
              <h3 className={styles.panelTitle}>{p.title}</h3>
              <ul className={styles.panelPoints}>
                {p.points.map((pt) => (
                  <li key={pt}>{pt}</li>
                ))}
              </ul>
              <Link href={p.link.href} className={styles.arrowLink}>
                <span>{p.link.label}</span>
                <svg viewBox="0 0 16 16" aria-hidden className={styles.arrowGlyph}>
                  <path d="M3 8h9m-3.5-4L12 8l-3.5 4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </Link>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
