"use client";

import { useId, useState, type CSSProperties } from "react";
import type { EvidencePair } from "@/lib/discover/evidence";
import { cn } from "@/lib/utils";
import styles from "./discover.module.css";

/* ════════════════════════════════════════════════════════════════
   PROJECT DISCOVER — before and after
   Only the repository's own screenshots (evidence.ts): what a project
   captured of main before it changed something, and of its branch
   after. Two frames of one size compare under a slider (a real range
   input, so a keyboard, a switch or a screen reader moves it too);
   frames of different sizes stand side by side, stacked on a phone.
   Small WebP files, loaded only as they come into view. The app's
   image optimiser isn't used: these are already the size they show at.
   ════════════════════════════════════════════════════════════════ */

function Slider({ pair }: { pair: EvidencePair }) {
  const [split, setSplit] = useState(50);
  const id = useId();
  return (
    <figure className={styles.compare} data-evidence={pair.id}>
      <div className={styles.slider} style={{ "--split": `${split}%` } as CSSProperties}>
        {/* eslint-disable-next-line @next/next/no-img-element -- a pre-sized WebP from public/, shown as is */}
        <img src={pair.after.src} width={pair.after.width} height={pair.after.height} alt={pair.after.alt} loading="lazy" decoding="async" />
        <div className={styles.sliderTop}>
          {/* eslint-disable-next-line @next/next/no-img-element -- a pre-sized WebP from public/, shown as is */}
          <img src={pair.before.src} width={pair.before.width} height={pair.before.height} alt={pair.before.alt} loading="lazy" decoding="async" />
        </div>
        <span className={styles.sliderHandle} aria-hidden />
        <span className={cn(styles.sliderTag, styles.sliderTagBefore)} aria-hidden>
          {pair.before.label}
        </span>
        <span className={cn(styles.sliderTag, styles.sliderTagAfter)} aria-hidden>
          {pair.after.label}
        </span>
      </div>
      <label htmlFor={id} className={styles.rangeLabel}>
        <span>{pair.before.label}</span>
        <input
          id={id}
          type="range"
          min={0}
          max={100}
          step={1}
          value={split}
          onChange={(e) => setSplit(Number(e.target.value))}
          className={styles.range}
          aria-label={`Compare: ${pair.before.label} on the left, ${pair.after.label} on the right`}
          aria-valuetext={`${split}% ${pair.before.label}`}
          data-testid={`discover-compare-${pair.id}`}
        />
        <span>{pair.after.label}</span>
      </label>
      <figcaption className={styles.small}>
        {pair.caption} Screenshots from pull request #{pair.pr}.
      </figcaption>
    </figure>
  );
}

function Paired({ pair }: { pair: EvidencePair }) {
  return (
    <figure className={styles.compare} data-evidence={pair.id}>
      <div className={styles.pair}>
        {[pair.before, pair.after].map((img) => (
          <figure key={img.src}>
            <span className={styles.figLabel}>{img.label}</span>
            {/* eslint-disable-next-line @next/next/no-img-element -- a pre-sized WebP from public/, shown as is */}
            <img src={img.src} width={img.width} height={img.height} alt={img.alt} loading="lazy" decoding="async" />
          </figure>
        ))}
      </div>
      <figcaption className={styles.small}>
        {pair.caption} Screenshots from pull request #{pair.pr}.
      </figcaption>
    </figure>
  );
}

export function BeforeAfter({ pair }: { pair: EvidencePair }) {
  return pair.kind === "slider" ? <Slider pair={pair} /> : <Paired pair={pair} />;
}
