"use client";

/* The pieces a campaign is made of, as the student app and the Admin
   Center's preview both draw them. Text becomes React text nodes; links
   only from addresses the parser accepted (lib/popups/text.ts). */

import { Fragment, useEffect, useId, useRef, useState } from "react";
import { useReducedMotion } from "framer-motion";
import { Angry, Check, Frown, ImageOff, Info, Laugh, Meh, Pause, Play, Smile, Star, ThumbsDown, ThumbsUp, TriangleAlert } from "lucide-react";
import { cn } from "@/lib/utils";
import { parseText, type Inline } from "@/lib/popups/text";
import type { ImageAspect, PollResults, PopupAnswer, PopupBlock, PopupMediaRef, PopupTone } from "@/lib/popups/types";
import { POPUP_ICON, TONE_CLASS, popupMediaUrl } from "./media";
import type { PopupIcon } from "@/lib/popups/types";
import { ThreeBody } from "@/components/ui/loaders";

/* ── text ─────────────────────────────────────────────────────── */

function Spans({ parts, onInternalLink }: { parts: Inline[]; onInternalLink?: (href: string) => void }) {
  return (
    <>
      {parts.map((p, i) => {
        if (p.kind === "strong") return <strong key={i} className="font-semibold text-paper">{p.text}</strong>;
        if (p.kind === "em") return <em key={i}>{p.text}</em>;
        if (p.kind === "link") {
          return p.external ? (
            <a key={i} href={p.href} target="_blank" rel="noopener noreferrer nofollow" className="font-semibold text-accent underline underline-offset-2">
              {p.text}
            </a>
          ) : (
            <button key={i} type="button" onClick={() => onInternalLink?.(p.href)} className="font-semibold text-accent underline underline-offset-2">
              {p.text}
            </button>
          );
        }
        return <Fragment key={i}>{p.text}</Fragment>;
      })}
    </>
  );
}

export function PopupText({ text, className, onInternalLink }: { text: string; className?: string; onInternalLink?: (href: string) => void }) {
  const blocks = parseText(text);
  if (!blocks.length) return null;
  return (
    <div className={cn("space-y-2.5 leading-relaxed", className)}>
      {blocks.map((b, i) => {
        if (b.kind === "p") {
          return (
            <p key={i} className="break-words">
              {b.lines.map((l, k) => (
                <Fragment key={k}>
                  {k > 0 && <br />}
                  <Spans parts={l} onInternalLink={onInternalLink} />
                </Fragment>
              ))}
            </p>
          );
        }
        const List = b.kind === "ul" ? "ul" : "ol";
        return (
          <List key={i} className={cn("space-y-1 pl-5", b.kind === "ul" ? "list-disc marker:text-accent/70" : "list-decimal marker:text-paper/50")}>
            {b.items.map((it, k) => (
              <li key={k} className="break-words">
                <Spans parts={it} onInternalLink={onInternalLink} />
              </li>
            ))}
          </List>
        );
      })}
    </div>
  );
}

/* ── media ────────────────────────────────────────────────────── */

const ASPECT: Record<Exclude<ImageAspect, "auto">, string> = { "16:9": "16 / 9", "4:3": "4 / 3", "1:1": "1 / 1", "3:4": "3 / 4" };

/**
 * An uploaded image or GIF. A GIF can be paused (WCAG 2.2.2), and starts
 * paused for anyone who asked their device for less motion.
 */
export function PopupImage({
  media,
  alt,
  aspect,
  className,
  rounded = true,
  priority = false,
}: {
  media: PopupMediaRef | null;
  alt: string;
  aspect: ImageAspect;
  className?: string;
  rounded?: boolean;
  priority?: boolean;
}) {
  const url = popupMediaUrl(media?.path);
  const reduced = useReducedMotion();
  const gif = media?.mime === "image/gif";
  const [failed, setFailed] = useState(false);
  const [paused, setPaused] = useState(false);
  const img = useRef<HTMLImageElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => setPaused(Boolean(reduced) && gif), [reduced, gif]);
  useEffect(() => {
    if (!paused || !img.current || !canvas.current) return;
    const draw = () => {
      const i = img.current;
      const c = canvas.current;
      if (!i || !c || !i.naturalWidth) return;
      c.width = i.naturalWidth;
      c.height = i.naturalHeight;
      c.getContext("2d")?.drawImage(i, 0, 0);
    };
    if (img.current.complete) draw();
    else img.current.addEventListener("load", draw, { once: true });
  }, [paused]);

  const ratio = aspect === "auto" ? (media?.width && media.height ? `${media.width} / ${media.height}` : undefined) : ASPECT[aspect];
  const frame = cn("relative w-full overflow-hidden bg-paper/[0.04]", rounded && "rounded-2xl", className);
  if (!url || failed) {
    return (
      <div className={cn(frame, "grid place-items-center")} style={{ aspectRatio: ratio ?? "16 / 9" }} role="img" aria-label={alt || "Image"}>
        <span className="flex flex-col items-center gap-1.5 px-4 text-center text-[0.72rem] text-paper/50">
          <ImageOff className="h-5 w-5" aria-hidden />
          {failed ? "The image couldn't load." : "No image yet."}
        </span>
      </div>
    );
  }
  return (
    <div className={frame} style={{ aspectRatio: ratio }}>
      {/* eslint-disable-next-line @next/next/no-img-element -- our own bucket's public address; sizes are capped at upload. */}
      <img
        ref={img}
        src={url}
        alt={alt}
        loading={priority ? "eager" : "lazy"}
        decoding="async"
        draggable={false}
        onError={() => setFailed(true)}
        className={cn("h-full w-full object-cover", paused && "invisible")}
      />
      {gif && (
        <>
          <canvas ref={canvas} aria-hidden className={cn("absolute inset-0 h-full w-full object-cover", !paused && "hidden")} />
          <button
            type="button"
            onClick={() => setPaused((p) => !p)}
            aria-label={paused ? "Play the animation" : "Pause the animation"}
            className="absolute bottom-2 right-2 grid h-9 w-9 place-items-center rounded-full bg-scrim/65 text-white backdrop-blur-sm"
          >
            {paused ? <Play className="ml-0.5 h-4 w-4 fill-current" aria-hidden /> : <Pause className="h-4 w-4" aria-hidden />}
          </button>
        </>
      )}
    </div>
  );
}

/** The built-in illustration: the theme's own colours around an icon, no download. */
export function PopupIllustration({ icon, tone, className, compact = false }: { icon: PopupIcon; tone: PopupTone; className?: string; compact?: boolean }) {
  const Icon = POPUP_ICON[icon];
  const t = TONE_CLASS[tone];
  return (
    <div
      aria-hidden
      className={cn("relative grid w-full place-items-center overflow-hidden", compact ? "h-28" : "h-36 sm:h-40", t.soft, className)}
      style={{
        backgroundImage: `radial-gradient(80% 120% at 15% 0%, rgb(${t.glow} / 0.28), transparent 60%), radial-gradient(70% 100% at 100% 100%, rgb(${t.glow} / 0.18), transparent 60%)`,
      }}
    >
      <span className={cn("absolute h-40 w-40 rounded-full border opacity-40", t.edge)} />
      <span className={cn("absolute h-60 w-60 rounded-full border opacity-25", t.edge)} />
      <span className={cn("relative grid h-16 w-16 place-items-center rounded-[1.4rem] border bg-card shadow-lift", t.edge, t.text)}>
        <Icon className="h-7 w-7" strokeWidth={1.8} />
      </span>
    </div>
  );
}

/* ── questions ────────────────────────────────────────────────── */

export interface QuestionState {
  /** What the student has picked, not yet sent. */
  draft: PopupAnswer | null;
  /** What the database holds for this account. */
  saved: PopupAnswer | null;
  results: PollResults | null;
  busy: boolean;
  error: string | null;
}

type Poll = Extract<PopupBlock, { type: "poll" }>;
type Rating = Extract<PopupBlock, { type: "rating" }>;

export function PollBlock({
  block,
  state,
  onDraft,
  onSend,
  ownButton,
  disabled,
  now,
}: {
  block: Poll;
  state: QuestionState;
  onDraft: (a: PopupAnswer | null) => void;
  onSend: () => void;
  /** Draw its own Send button (the campaign has no "Send the answers" button). */
  ownButton: boolean;
  disabled?: boolean;
  now: number;
}) {
  const legend = useId();
  const picked = new Set(state.draft && "choices" in state.draft ? state.draft.choices : []);
  const saved = state.saved && "choices" in state.saved ? new Set(state.saved.choices) : null;
  const closed = Boolean(block.closesAt && Date.parse(block.closesAt) <= now);
  const locked = disabled || closed || state.busy || (saved !== null && !block.allowChange);
  const showResults = saved !== null && block.results === "after_vote" && state.results;
  const total = state.results?.total ?? 0;
  const max = block.multiple ? block.maxSelections : 1;

  function toggle(id: string) {
    const next = new Set(picked);
    if (block.multiple) {
      if (next.has(id)) next.delete(id);
      else if (next.size < max) next.add(id);
    } else {
      next.clear();
      next.add(id);
    }
    onDraft(next.size ? { choices: [...next] } : null);
  }

  return (
    <fieldset className="space-y-2.5" aria-describedby={block.description ? `${legend}-d` : undefined} disabled={locked}>
      <legend id={legend} className="text-[0.92rem] font-semibold text-paper">
        {block.question}
      </legend>
      {block.description && (
        <p id={`${legend}-d`} className="-mt-1 text-[0.8rem] text-paper/60">
          {block.description}
        </p>
      )}
      <p className="text-[0.72rem] text-paper/50">
        {closed ? "This poll has closed." : block.multiple ? `Choose up to ${max}.` : "Choose one."}
        {saved && !block.allowChange ? " Your vote is in." : saved ? " You can change your vote." : ""}
      </p>
      <div className="space-y-2">
        {block.options.map((o) => {
          const on = picked.has(o.id) || (!state.draft && saved?.has(o.id));
          const count = state.results?.counts[o.id] ?? 0;
          const share = total ? Math.round((count / total) * 100) : 0;
          return (
            <label
              key={o.id}
              className={cn(
                "relative flex min-h-11 cursor-pointer items-center gap-3 overflow-hidden rounded-xl border px-3.5 py-2.5 text-sm transition-colors",
                on ? "border-accent/60 bg-accent/[0.08] text-paper" : "border-line text-paper/80 hover:border-paper/25",
                locked && "cursor-default",
              )}
            >
              {showResults && (
                <span aria-hidden className="absolute inset-y-0 left-0 bg-accent/[0.12] transition-[width] duration-500" style={{ width: `${share}%` }} />
              )}
              <input
                type={block.multiple ? "checkbox" : "radio"}
                name={`poll-${block.id}`}
                checked={Boolean(on)}
                onChange={() => toggle(o.id)}
                className="relative h-4 w-4 shrink-0 accent-[rgb(var(--accent))]"
              />
              <span className="relative min-w-0 flex-1 break-words">{o.label}</span>
              {showResults && (
                <span className="tabular relative shrink-0 text-xs font-semibold text-paper/70">
                  {share}%<span className="sr-only">, {count} {count === 1 ? "vote" : "votes"}</span>
                </span>
              )}
            </label>
          );
        })}
      </div>
      {showResults && (
        <p className="text-[0.72rem] text-paper/50" aria-live="polite">
          {total.toLocaleString("en-IN")} {total === 1 ? "person has" : "people have"} voted.
        </p>
      )}
      {state.error && (
        <p role="alert" className="text-[0.75rem] font-medium text-danger">
          {state.error}
        </p>
      )}
      {ownButton && !closed && (!saved || block.allowChange) && (
        <button
          type="button"
          onClick={onSend}
          disabled={!state.draft || state.busy}
          aria-busy={state.busy || undefined}
          className="lg-clear inline-flex h-10 items-center gap-2 rounded-full border border-line px-4 text-xs font-semibold text-paper transition-colors hover:border-paper/30 disabled:opacity-40"
        >
          {state.busy && <ThreeBody size="inline" />}
          {state.busy ? "Sending…" : saved ? "Change vote" : "Vote"}
        </button>
      )}
    </fieldset>
  );
}

const FACES = [
  { v: 1, Icon: Angry, label: "Very unhappy" },
  { v: 2, Icon: Frown, label: "Unhappy" },
  { v: 3, Icon: Meh, label: "Neutral" },
  { v: 4, Icon: Smile, label: "Happy" },
  { v: 5, Icon: Laugh, label: "Very happy" },
] as const;

export function RatingBlock({
  block,
  state,
  onDraft,
  onSend,
  ownButton,
  disabled,
}: {
  block: Rating;
  state: QuestionState;
  onDraft: (a: PopupAnswer | null) => void;
  onSend: () => void;
  ownButton: boolean;
  disabled?: boolean;
}) {
  const legend = useId();
  const current = (state.draft ?? state.saved) as { value?: number | "yes" | "no"; text?: string } | null;
  const value = current?.value ?? null;
  const text = current?.text ?? "";
  const done = state.saved !== null;
  const locked = disabled || done || state.busy;
  const set = (v: number | "yes" | "no" | null, t = text) => onDraft(v === null ? null : { value: v, ...(t.trim() ? { text: t } : {}) });

  return (
    <fieldset className="space-y-2.5" disabled={locked} aria-labelledby={legend}>
      <legend id={legend} className="text-[0.92rem] font-semibold text-paper">
        {block.question}
      </legend>
      {block.scale === "stars" && (
        <div role="radiogroup" aria-labelledby={legend} className="flex gap-1.5">
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              key={n}
              type="button"
              role="radio"
              aria-checked={value === n}
              aria-label={`${n} of 5`}
              onClick={() => set(n)}
              className="grid h-11 w-11 place-items-center rounded-xl border border-line transition-colors hover:border-paper/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/45"
            >
              <Star className={cn("h-5 w-5", typeof value === "number" && n <= value ? "fill-warning text-warning" : "text-paper/35")} aria-hidden />
            </button>
          ))}
        </div>
      )}
      {block.scale === "emoji" && (
        <div role="radiogroup" aria-labelledby={legend} className="flex flex-wrap gap-1.5">
          {FACES.map(({ v, Icon, label }) => (
            <button
              key={v}
              type="button"
              role="radio"
              aria-checked={value === v}
              aria-label={label}
              title={label}
              onClick={() => set(v)}
              className={cn(
                "grid h-11 w-11 place-items-center rounded-xl border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/45",
                value === v ? "border-accent/60 bg-accent/[0.1] text-accent" : "border-line text-paper/55 hover:border-paper/25",
              )}
            >
              <Icon className="h-5 w-5" aria-hidden />
            </button>
          ))}
        </div>
      )}
      {block.scale === "yesno" && (
        <div role="radiogroup" aria-labelledby={legend} className="flex gap-2">
          {(["yes", "no"] as const).map((v) => (
            <button
              key={v}
              type="button"
              role="radio"
              aria-checked={value === v}
              onClick={() => set(v)}
              className={cn(
                "inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-xl border text-sm font-semibold transition-colors",
                value === v ? "border-accent/60 bg-accent/[0.1] text-accent" : "border-line text-paper/70 hover:border-paper/25",
              )}
            >
              {v === "yes" ? <ThumbsUp className="h-4 w-4" aria-hidden /> : <ThumbsDown className="h-4 w-4" aria-hidden />}
              {v === "yes" ? "Yes" : "No"}
            </button>
          ))}
        </div>
      )}
      {block.followUp && value !== null && !done && (
        <label className="block space-y-1.5">
          <span className="text-[0.78rem] font-medium text-paper/70">
            {block.followUp.prompt} <span className="font-normal text-paper/45">Optional</span>
          </span>
          <textarea
            value={text}
            onChange={(e) => set(value, e.target.value.slice(0, block.followUp?.maxLength ?? 280))}
            maxLength={block.followUp.maxLength}
            rows={3}
            className="field w-full rounded-xl border border-line bg-paper/[0.03] px-3.5 py-2.5 text-sm text-paper placeholder:text-paper/35 focus:border-accent/60 focus:outline-none focus:ring-4 focus:ring-accent/10"
          />
          <span className="flex justify-between text-[0.68rem] text-paper/45">
            <span>Linked to your account; only the team reads it.</span>
            <span className="tabular">
              {text.length}/{block.followUp.maxLength}
            </span>
          </span>
        </label>
      )}
      {done && (
        <p className="inline-flex items-center gap-1.5 text-[0.78rem] font-medium text-positive" aria-live="polite">
          <Check className="h-3.5 w-3.5" aria-hidden /> Thanks, your answer is in.
        </p>
      )}
      {state.error && (
        <p role="alert" className="text-[0.75rem] font-medium text-danger">
          {state.error}
        </p>
      )}
      {ownButton && !done && (
        <button
          type="button"
          onClick={onSend}
          disabled={value === null || state.busy}
          aria-busy={state.busy || undefined}
          className="lg-clear inline-flex h-10 items-center gap-2 rounded-full border border-line px-4 text-xs font-semibold text-paper hover:border-paper/30 disabled:opacity-40"
        >
          {state.busy && <ThreeBody size="inline" />}
          {state.busy ? "Sending…" : "Send"}
        </button>
      )}
    </fieldset>
  );
}

/* ── the rest ─────────────────────────────────────────────────── */

export function Countdown({ label, target, endedText, offset }: { label: string; target: string; endedText: string; offset: number }) {
  const [now, setNow] = useState(() => Date.now() + offset);
  // Minutes, not seconds: nothing ticks away in the corner of anyone's eye.
  useEffect(() => {
    setNow(Date.now() + offset);
    const id = window.setInterval(() => setNow(Date.now() + offset), 30_000);
    return () => window.clearInterval(id);
  }, [offset]);
  const end = Date.parse(target);
  if (!Number.isFinite(end)) return null;
  const left = end - now;
  if (left <= 0) return <p className="rounded-2xl border border-line bg-paper/[0.03] px-4 py-3 text-sm font-semibold text-paper">{endedText}</p>;
  const d = Math.floor(left / 86_400_000);
  const h = Math.floor((left % 86_400_000) / 3_600_000);
  const m = Math.floor((left % 3_600_000) / 60_000);
  const parts: [number, string][] = [[d, d === 1 ? "day" : "days"], [h, h === 1 ? "hour" : "hours"], [m, m === 1 ? "minute" : "minutes"]];
  const when = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(new Date(end));
  return (
    <div className="rounded-2xl border border-line bg-paper/[0.03] px-4 py-3">
      <p className="text-[0.72rem] font-semibold text-paper/60">{label}</p>
      <p className="mt-1 flex flex-wrap items-baseline gap-x-3 gap-y-1" aria-label={`${d} days, ${h} hours and ${m} minutes`}>
        {parts.map(([n, unit]) => (
          <span key={unit} className="tabular">
            <span className="text-[1.45rem] font-semibold tracking-[-0.03em] text-paper">{n}</span>
            <span className="ml-1 text-[0.72rem] text-paper/55">{unit}</span>
          </span>
        ))}
      </p>
      <p className="mt-1 text-[0.7rem] text-paper/50">
        <time dateTime={new Date(end).toISOString()}>{when}</time>
      </p>
    </div>
  );
}

export function Callout({ tone, title, text, onInternalLink }: { tone: PopupTone; title: string | null; text: string; onInternalLink?: (href: string) => void }) {
  const t = TONE_CLASS[tone];
  const Icon = tone === "warning" || tone === "danger" ? TriangleAlert : Info;
  return (
    <div className={cn("flex gap-3 rounded-2xl border px-3.5 py-3", t.edge, t.soft)}>
      <Icon className={cn("mt-0.5 h-4 w-4 shrink-0", t.text)} aria-hidden />
      <div className="min-w-0 text-[0.84rem] text-paper/80">
        {title && <p className="mb-0.5 font-semibold text-paper">{title}</p>}
        <PopupText text={text} onInternalLink={onInternalLink} />
      </div>
    </div>
  );
}
