"use client";

/* ════════════════════════════════════════════════════════════════
   A CAMPAIGN, DRAWN
   The one renderer: the student app puts it in a dialog, the Admin
   Center's preview puts it in a device frame, so what an administrator
   previews is what students get. It draws only from the definition the
   shared parser accepted, in the theme's own tokens, so it reads in
   every theme, with Reduce transparency and with reduced motion.

   It decides nothing about delivery and calls no server itself: the
   host passes what each button, answer and video event should do.
   ════════════════════════════════════════════════════════════════ */

import { useEffect, useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";
import { ArrowRight, ExternalLink, FlaskConical, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { ACTIONS, DISMISS_ACTION, planAction, type PlanContext } from "@/lib/popups/actions";
import { DISMISS_LABEL } from "@/lib/popups/content";
import type {
  DismissOption,
  PollResults,
  PopupAction,
  PopupAnswer,
  PopupDefinition,
  PopupLayout,
  StudentCampaign,
} from "@/lib/popups/types";
import { Callout, Countdown, PollBlock, PopupIllustration, PopupImage, PopupText, RatingBlock, type QuestionState } from "./popup-blocks";
import { POPUP_ICON, TONE_CLASS, popupMediaUrl } from "./media";
import { YouTubeVideo, type VideoEvent } from "./youtube-video";

export type Slot = "primary" | "secondary" | "postVideo" | "block";

export interface RespondResult {
  ok: boolean;
  reason?: string;
  answer?: PopupAnswer | null;
  results?: PollResults | null;
}

export interface PopupCardProps {
  campaign: Pick<StudentCampaign, "id" | "definition" | "priority" | "linkedAnnouncementId" | "linkedChangelogSlug" | "responses" | "results" | "test">;
  mode: "live" | "preview";
  /** The dialog is on its way out: stop any video now. */
  closing?: boolean;
  /** Whose "don't ask again" for videos this is. */
  consentScope: string;
  /** The server's clock minus this device's, for countdowns. */
  clockOffset?: number;
  planContext: PlanContext;
  /** The dialog's heading id, for aria-labelledby. */
  headingId?: string;
  onClose: () => void;
  /** A button that isn't a link was pressed. */
  onButton: (action: PopupAction, slot: Slot) => void;
  /** A link button was pressed; the browser opens it in a new tab itself. */
  onLink: (action: PopupAction, slot: Slot) => void;
  onDismiss: (option: DismissOption) => void;
  onRespond: (block: string, answer: PopupAnswer) => Promise<RespondResult>;
  onVideo: (e: VideoEvent) => void;
  onInternalLink: (href: string) => void;
}

/** How wide the dialog is for a design: the host passes it to the Modal. */
export function popupWidthClass(def: Pick<PopupDefinition, "design" | "content">): string {
  const portraitVideo = def.content.media?.kind === "youtube" && (def.content.media.aspect === "portrait" || (def.content.media.aspect === "auto" && def.content.media.video?.short));
  const byLayout: Record<PopupLayout, string> = {
    compact: "sm:max-w-sm",
    minimal: "sm:max-w-sm",
    standard: "sm:max-w-md",
    celebration: "sm:max-w-md",
    urgent: "sm:max-w-md",
    media: "sm:max-w-lg",
    large: def.design.mediaPlacement === "side" && def.content.media ? "sm:max-w-lg md:max-w-3xl" : "sm:max-w-xl",
    video: portraitVideo ? "sm:max-w-md" : "sm:max-w-xl",
  };
  const radius = { md: "sm:rounded-2xl", lg: "sm:rounded-3xl", xl: "sm:rounded-[2.25rem]" }[def.design.radius];
  return cn(byLayout[def.design.layout], radius);
}

const ENTRANCE = {
  rise: { initial: { opacity: 0, y: 14 }, animate: { opacity: 1, y: 0 } },
  fade: { initial: { opacity: 0 }, animate: { opacity: 1 } },
  scale: { initial: { opacity: 0, scale: 0.94 }, animate: { opacity: 1, scale: 1 } },
  none: { initial: false as const, animate: {} },
};

const isQuestion = (b: PopupDefinition["content"]["blocks"][number]) => b.type === "poll" || b.type === "rating";

export function PopupCard({
  campaign,
  mode,
  closing = false,
  consentScope,
  clockOffset = 0,
  planContext,
  headingId,
  onClose,
  onButton,
  onLink,
  onDismiss,
  onRespond,
  onVideo,
  onInternalLink,
}: PopupCardProps) {
  const d = campaign.definition;
  const { design, content } = d;
  const tone = TONE_CLASS[design.accent];
  const media = design.layout === "minimal" ? null : content.media;
  const side = Boolean(media) && design.mediaPlacement === "side" && (design.layout === "large" || design.layout === "media");
  const edgeToEdge = Boolean(media) && !side && (design.layout === "media" || design.layout === "large" || design.layout === "celebration" || media?.kind === "illustration");
  const center = design.align === "center" || design.layout === "celebration";
  const Icon = design.icon && design.layout !== "minimal" ? POPUP_ICON[design.icon] : null;
  const video = media?.kind === "youtube" && media.video ? media : null;
  const [videoEnded, setVideoEnded] = useState(false);
  const now = Date.now() + clockOffset;

  const questions = useMemo(() => content.blocks.filter(isQuestion), [content.blocks]);
  const [answers, setAnswers] = useState<Record<string, QuestionState>>(() =>
    Object.fromEntries(
      questions.map((q) => [q.id, { draft: null, saved: campaign.responses?.[q.id] ?? null, results: campaign.results?.[q.id] ?? null, busy: false, error: null }]),
    ),
  );
  // A preview edited while open: new questions get a state, removed ones go.
  useEffect(() => {
    setAnswers((prev) =>
      Object.fromEntries(questions.map((q) => [q.id, prev[q.id] ?? { draft: null, saved: null, results: null, busy: false, error: null }])),
    );
  }, [questions]);
  const submitPrimary = d.actions.primary?.kind === "submit" || d.actions.secondary?.kind === "submit";

  const sending = useRef(false);
  async function send(ids: string[]): Promise<boolean> {
    if (sending.current) return false;
    sending.current = true;
    let allOk = true;
    try {
      for (const id of ids) {
        const q = answers[id];
        if (!q?.draft) continue;
        setAnswers((a) => ({ ...a, [id]: { ...a[id], busy: true, error: null } }));
        const r = await onRespond(id, q.draft).catch(() => ({ ok: false, reason: "offline" }) as RespondResult);
        const message =
          r.ok ? null
          : r.reason === "answered" ? "You've answered this already."
          : r.reason === "closed" || r.reason === "poll_closed" ? "This has closed, so answers aren't taken any more."
          : r.reason === "offline" ? "Couldn't send it. Check your connection and try again."
          : "That answer couldn't be sent.";
        if (!r.ok) allOk = false;
        setAnswers((a) => ({
          ...a,
          [id]: {
            ...a[id],
            busy: false,
            error: message,
            draft: r.ok || r.reason === "answered" ? null : a[id].draft,
            saved: r.answer ?? (r.ok ? q.draft : a[id].saved),
            results: r.results ?? a[id].results,
          },
        }));
      }
    } finally {
      sending.current = false;
    }
    return allOk;
  }
  const unanswered = questions.filter((q) => !answers[q.id]?.saved);
  const anyDraft = questions.some((q) => answers[q.id]?.draft);

  /** One button, as a link or a button, or nothing when it can't work here. */
  function renderAction(action: PopupAction | null, slot: Slot, variant: "primary" | "ghost" | "subtle" = "primary") {
    if (!action) return null;
    const plan = planAction(action, planContext);
    if (plan.type === "unavailable") return null;
    const label = action.label || ACTIONS[action.kind].defaultLabel;
    if (plan.type === "link") {
      return (
        <a
          key={`${slot}-${action.kind}`}
          href={plan.href}
          target="_blank"
          rel="noopener noreferrer nofollow"
          onClick={(e) => {
            if (mode === "preview") e.preventDefault();
            onLink(action, slot);
          }}
          className={cn(
            "inline-flex h-11 items-center justify-center gap-2 rounded-full px-5 text-sm font-semibold tracking-snugg transition-all",
            variant === "primary" ? "bg-accent text-accent-fg shadow-accent hover:brightness-[1.06]" : "lg-clear border border-line text-paper hover:border-paper/30",
          )}
        >
          {label}
          <ExternalLink className="h-3.5 w-3.5" aria-hidden />
        </a>
      );
    }
    if (plan.type === "submit") {
      const done = unanswered.length === 0 && questions.length > 0;
      return (
        <Button
          key={`${slot}-submit`}
          variant={variant}
          size="lg"
          className="h-11"
          disabled={!done && !anyDraft}
          onClick={async () => {
            if (done) {
              onButton({ kind: "close", label: "Done", target: null }, slot);
              return;
            }
            const ok = await send(questions.map((q) => q.id));
            if (ok) onButton(action, slot);
          }}
        >
          {done ? "Done" : label}
        </Button>
      );
    }
    return (
      <Button key={`${slot}-${action.kind}`} variant={variant} size="lg" className="h-11" onClick={() => onButton(action, slot)}>
        {label}
        {plan.type === "route" && variant === "primary" && <ArrowRight className="h-4 w-4" aria-hidden />}
      </Button>
    );
  }

  const dismissals = d.dismissal.options.filter((o) => o !== "watch_later" || (video && media?.kind === "youtube" && media.watchLater));
  const primary = videoEnded && d.actions.postVideo ? d.actions.postVideo : d.actions.primary;
  const primarySlot: Slot = videoEnded && d.actions.postVideo ? "postVideo" : "primary";
  const buttons = [renderAction(primary, primarySlot, "primary"), renderAction(d.actions.secondary, "secondary", "ghost")].filter(Boolean);
  const entrance = ENTRANCE[design.animation];

  const heroNode = media ? (
    media.kind === "illustration" ? (
      <PopupIllustration icon={media.icon} tone={media.tone} compact={design.layout === "compact"} className={cn(side && "h-full min-h-[14rem]")} />
    ) : media.kind === "youtube" ? (
      media.video ? (
        <div className="px-4 pt-4 sm:px-5 sm:pt-5">
          {media.title && <p className="mb-2 px-1 text-[0.8rem] font-semibold text-paper/80">{media.title}</p>}
          <YouTubeVideo
            video={media.video}
            title={media.title ?? content.headline}
            aspect={media.aspect}
            poster={media.poster}
            posterUrl={popupMediaUrl(media.posterMedia?.path)}
            fullscreen={media.fullscreen}
            externalLink={media.externalLink}
            consentScope={consentScope}
            tone={design.accent}
            preview={mode === "preview"}
            stopped={closing}
            onEvent={(e) => {
              if (e.type === "ended") setVideoEnded(true);
              onVideo(e);
            }}
          />
          {media.description && <p className="mt-2 px-1 text-[0.78rem] leading-relaxed text-paper/60">{media.description}</p>}
        </div>
      ) : (
        <div className="m-4 grid aspect-video place-items-center rounded-2xl border border-dashed border-line text-xs text-paper/50">Add a YouTube link</div>
      )
    ) : (
      <PopupImage media={media.media} alt={media.alt} aspect={media.aspect} rounded={!edgeToEdge && !side} priority className={cn(side && "h-full")} />
    )
  ) : null;

  return (
    <motion.div
      initial={entrance.initial}
      animate={entrance.animate}
      transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
      className={cn("relative", design.layout === "celebration" && "overflow-hidden")}
      data-popup-layout={design.layout}
      data-testid="popup-card"
    >
      {design.layout === "celebration" && (
        <span
          aria-hidden
          className="pointer-events-none absolute inset-x-0 top-0 h-48"
          style={{ backgroundImage: `radial-gradient(60% 100% at 50% 0%, rgb(${tone.glow} / 0.22), transparent 70%)` }}
        />
      )}
      {design.layout === "urgent" && <span aria-hidden className={cn("absolute inset-x-0 top-0 z-10 h-1", design.accent === "accent" ? "bg-danger" : tone.bar)} />}

      <button
        type="button"
        onClick={onClose}
        aria-label="Close"
        data-testid="popup-close"
        className="absolute right-3 top-3 z-20 grid h-11 w-11 place-items-center rounded-full border border-line bg-card/85 text-paper/70 shadow-soft backdrop-blur-md transition-colors hover:text-paper focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/45"
      >
        <X className="h-4 w-4" aria-hidden />
      </button>

      <div className={cn(side && "md:grid md:grid-cols-[minmax(0,0.92fr)_minmax(0,1.08fr)] md:items-stretch")}>
        {heroNode && (
          <div className={cn(side && "md:min-h-full", (media?.kind === "image" || media?.kind === "gif") && !edgeToEdge && !side && "px-5 pt-5 sm:px-6 sm:pt-6")}>
            {heroNode}
          </div>
        )}

        <div className={cn("relative px-5 pb-5 sm:px-6 sm:pb-6", heroNode ? "pt-4 sm:pt-5" : "pt-5 sm:pt-6", design.layout === "compact" && "sm:px-5 sm:pb-5", center && "text-center")}>
          {campaign.test && (
            <p className="mb-3 inline-flex items-center gap-1.5 rounded-full border border-warning/30 bg-warning/10 px-2.5 py-1 text-[0.68rem] font-semibold text-warning">
              <FlaskConical className="h-3 w-3" aria-hidden /> Test: only test accounts see this, and nothing is counted
            </p>
          )}
          <div className={cn("flex gap-3.5 pr-10", center ? "flex-col items-center pr-0" : "items-start")}>
            {Icon && !heroNode && (
              <span className={cn("grid h-11 w-11 shrink-0 place-items-center rounded-2xl", tone.chip)}>
                <Icon className="h-5 w-5" aria-hidden />
              </span>
            )}
            <div className={cn("min-w-0 flex-1", center && "w-full")}>
              {design.banner && (
                <span className={cn("mb-2 inline-flex rounded-full px-2.5 py-0.5 text-[0.68rem] font-semibold", TONE_CLASS[design.banner.tone].chip)}>
                  {design.banner.text}
                </span>
              )}
              {content.eyebrow && <p className={cn("text-[0.72rem] font-semibold", tone.text)}>{content.eyebrow}</p>}
              <h2 id={headingId} className={cn("text-[1.12rem] font-semibold leading-snug tracking-[-0.02em] text-paper sm:text-[1.2rem]", content.eyebrow && "mt-0.5")}>
                {content.headline || "Untitled campaign"}
              </h2>
              {content.subtitle && <p className="mt-1 text-[0.86rem] leading-relaxed text-paper/65">{content.subtitle}</p>}
            </div>
          </div>

          {(content.blocks.length > 0 || (video && content.summary)) && (
            <div className={cn("mt-4 space-y-4 text-[0.88rem] text-paper/80", center && "text-center")}>
              {video && content.summary && (
                <p className="rounded-2xl bg-paper/[0.03] px-3.5 py-2.5 text-[0.84rem] leading-relaxed text-paper/75">
                  <span className="font-semibold text-paper">In short: </span>
                  {content.summary}
                </p>
              )}
              {content.blocks.map((b) => {
                switch (b.type) {
                  case "heading":
                    return <h3 key={b.id} className="pt-1 text-[0.95rem] font-semibold text-paper">{b.text}</h3>;
                  case "paragraph":
                    return <PopupText key={b.id} text={b.text} onInternalLink={onInternalLink} />;
                  case "list": {
                    const List = b.ordered ? "ol" : "ul";
                    return (
                      <List key={b.id} className={cn("space-y-1.5 text-left", b.ordered ? "list-decimal pl-5 marker:text-paper/50" : "list-disc pl-5 marker:text-accent/70", center && "mx-auto inline-block")}>
                        {b.items.map((it, i) => (
                          <li key={i}>
                            <PopupText text={it} onInternalLink={onInternalLink} />
                          </li>
                        ))}
                      </List>
                    );
                  }
                  case "callout":
                    return <Callout key={b.id} tone={b.tone} title={b.title} text={b.text} onInternalLink={onInternalLink} />;
                  case "divider":
                    return <hr key={b.id} className="border-line" />;
                  case "image":
                    return (
                      <figure key={b.id}>
                        <PopupImage media={b.media} alt={b.alt} aspect={b.aspect} />
                        {b.caption && <figcaption className="mt-1.5 text-[0.72rem] text-paper/55">{b.caption}</figcaption>}
                      </figure>
                    );
                  case "countdown":
                    return b.target ? <Countdown key={b.id} label={b.label} target={b.target} endedText={b.endedText} offset={clockOffset} /> : null;
                  case "button":
                    return <div key={b.id} className={cn(center && "flex justify-center")}>{renderAction(b.action, "block", "ghost")}</div>;
                  case "poll":
                    return (
                      <div key={b.id} className="text-left">
                        <PollBlock
                          block={b}
                          now={now}
                          state={answers[b.id] ?? { draft: null, saved: null, results: null, busy: false, error: null }}
                          onDraft={(a) => setAnswers((s) => ({ ...s, [b.id]: { ...s[b.id], draft: a, error: null } }))}
                          onSend={() => void send([b.id])}
                          ownButton={!submitPrimary}
                        />
                      </div>
                    );
                  case "rating":
                    return (
                      <div key={b.id} className="text-left">
                        <RatingBlock
                          block={b}
                          state={answers[b.id] ?? { draft: null, saved: null, results: null, busy: false, error: null }}
                          onDraft={(a) => setAnswers((s) => ({ ...s, [b.id]: { ...s[b.id], draft: a, error: null } }))}
                          onSend={() => void send([b.id])}
                          ownButton={!submitPrimary}
                        />
                      </div>
                    );
                }
              })}
            </div>
          )}

          {(content.footer || content.attribution || campaign.linkedAnnouncementId || campaign.linkedChangelogSlug) && (
            <div className={cn("mt-4 space-y-1.5 text-[0.75rem] leading-relaxed text-paper/55", center && "text-center")}>
              {content.footer && <PopupText text={content.footer} onInternalLink={onInternalLink} />}
              {(campaign.linkedAnnouncementId || campaign.linkedChangelogSlug) && (
                <p className={cn("flex flex-wrap gap-x-4 gap-y-1", center && "justify-center")}>
                  {campaign.linkedAnnouncementId && (
                    <button type="button" onClick={() => onInternalLink(`/announcements#${campaign.linkedAnnouncementId}`)} className="font-semibold text-accent hover:underline">
                      Read the announcement
                    </button>
                  )}
                  {campaign.linkedChangelogSlug && (
                    <a href={`/changelog/${campaign.linkedChangelogSlug}`} target="_blank" rel="noopener" className="inline-flex items-center gap-1 font-semibold text-accent hover:underline" onClick={(e) => mode === "preview" && e.preventDefault()}>
                      What changed <ExternalLink className="h-3 w-3" aria-hidden />
                    </a>
                  )}
                </p>
              )}
              {content.attribution && <p className="text-paper/45">{content.attribution}</p>}
            </div>
          )}

          <div className={cn("mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:items-center", center ? "sm:justify-center" : "sm:justify-end")}>
            {buttons.length ? buttons : <Button variant="ghost" size="lg" className="h-11" onClick={onClose}>Close</Button>}
          </div>
          {dismissals.length > 0 && (
            <p className={cn("mt-3 flex flex-wrap items-center gap-x-1 gap-y-1 text-[0.75rem] text-paper/55", center ? "justify-center" : "sm:justify-end")}>
              {dismissals.map((o, i) => (
                <span key={o} className="inline-flex items-center">
                  {i > 0 && <span aria-hidden className="mx-1.5 text-paper/30">·</span>}
                  <button
                    type="button"
                    onClick={() => onDismiss(o)}
                    className="min-h-[1.75rem] rounded-md px-1 font-medium underline-offset-2 hover:text-paper hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/45"
                    data-dismiss={DISMISS_ACTION[o]}
                  >
                    {DISMISS_LABEL[o]}
                  </button>
                </span>
              ))}
            </p>
          )}
        </div>
      </div>
    </motion.div>
  );
}
