"use client";

/* The campaign's one piece of hero media: an uploaded image or GIF, an
   illustration from the app's icons, or a YouTube video. */

import { useEffect, useState } from "react";
import { CircleCheck, CircleHelp, CircleX, ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { Segmented } from "@/components/ui/misc";
import { adminApi } from "@/lib/platform/client";
import { LIMITS } from "@/lib/popups/schema";
import { formatStartTime, parseYouTubeUrl, readStartInput, watchUrl } from "@/lib/popups/youtube";
import { IMAGE_ASPECTS, type PopupContent, type PopupDefinition, type PopupMedia, type YouTubeCheck } from "@/lib/popups/types";
import { ASPECT_LABEL } from "./content-section";
import { Check, EditorSection, IconSelect, ImageField, ToneSelect } from "./fields";
import { ThreeBody } from "@/components/ui/loaders";

type Kind = "none" | "image" | "illustration" | "youtube";
type YouTubeMedia = Extract<PopupMedia, { kind: "youtube" }>;

const kindOf = (m: PopupMedia | null): Kind => (!m ? "none" : m.kind === "gif" ? "image" : m.kind);

function fresh(kind: Kind): PopupMedia | null {
  switch (kind) {
    case "none":
      return null;
    case "image":
      return { kind: "image", media: null, alt: "", aspect: "16:9" };
    case "illustration":
      return { kind: "illustration", icon: "sparkles", tone: "accent" };
    case "youtube":
      return {
        kind: "youtube",
        video: null,
        title: null,
        description: null,
        aspect: "auto",
        poster: "placeholder",
        posterMedia: null,
        fullscreen: true,
        externalLink: true,
        watchLater: false,
      };
  }
}

export function MediaSection({
  definition,
  onDefinition,
  disabled,
}: {
  definition: PopupDefinition;
  onDefinition: (update: (d: PopupDefinition) => PopupDefinition) => void;
  disabled: boolean;
}) {
  const media = definition.content.media;
  const setContent = (patch: Partial<PopupContent>) => onDefinition((d) => ({ ...d, content: { ...d.content, ...patch } }));
  const setMedia = (m: PopupMedia | null) => setContent({ media: m });
  const kind = kindOf(media);
  // "Watch later" is both a setting of the video and one of the ways to close: one tick sets both.
  const setWatchLater = (on: boolean) =>
    onDefinition((d) => {
      const m = d.content.media;
      if (m?.kind !== "youtube") return d;
      const options = d.dismissal.options.filter((o) => o !== "watch_later");
      return {
        ...d,
        content: { ...d.content, media: { ...m, watchLater: on } },
        dismissal: { ...d.dismissal, options: on ? [...options, "watch_later"] : options },
      };
    });

  return (
    <div className="space-y-4">
      <EditorSection title="Main media" description="One image, illustration or video at the top of the popup. Leave it out for a message that's only words.">
        <Segmented
          label="Kind of media"
          compact
          options={[
            { value: "none", label: "None" },
            { value: "image", label: "Image or GIF" },
            { value: "illustration", label: "Illustration" },
            { value: "youtube", label: "YouTube video" },
          ]}
          value={kind}
          onChange={(k) => !disabled && setMedia(k === kind ? media : fresh(k))}
        />
        {media && (media.kind === "image" || media.kind === "gif") && (
          <div className="space-y-3">
            <ImageField
              label={media.kind === "gif" ? "GIF" : "Image"}
              value={media.media}
              disabled={disabled}
              onChange={(m) => setMedia({ ...media, kind: m?.mime === "image/gif" ? "gif" : "image", media: m })}
            />
            <Field label="Description for screen readers" hint="What it shows, in a sentence. Required to publish.">
              <Input value={media.alt} maxLength={LIMITS.imageAlt} disabled={disabled} onChange={(e) => setMedia({ ...media, alt: e.target.value })} />
            </Field>
            <Field label="Shape">
              <Select value={media.aspect} disabled={disabled} onChange={(e) => setMedia({ ...media, aspect: e.target.value as typeof media.aspect })}>
                {IMAGE_ASPECTS.map((a) => (
                  <option key={a} value={a}>
                    {ASPECT_LABEL[a]}
                  </option>
                ))}
              </Select>
            </Field>
            {media.kind === "gif" && <p className="text-xs text-paper/55">GIFs play once the popup opens and have a pause button. With reduced motion they start paused.</p>}
          </div>
        )}
        {media?.kind === "illustration" && (
          <div className="grid gap-3 sm:grid-cols-2">
            <IconSelect value={media.icon} disabled={disabled} onChange={(icon) => icon && setMedia({ ...media, icon })} />
            <ToneSelect value={media.tone} disabled={disabled} onChange={(tone) => setMedia({ ...media, tone })} />
          </div>
        )}
        {media?.kind === "youtube" && (
          <YouTubeEditor
            media={media}
            onChange={setMedia}
            watchLater={media.watchLater && definition.dismissal.options.includes("watch_later")}
            onWatchLater={setWatchLater}
            disabled={disabled}
          />
        )}
      </EditorSection>

      {media?.kind === "youtube" && (
        <EditorSection title="For anyone who doesn't play it" description="Many students won't press play, and some can't. Say what the video says.">
          <Field label="Summary" hint={`A few sentences, up to ${LIMITS.summary}. Shown under the video.`}>
            <Textarea
              value={definition.content.summary ?? ""}
              maxLength={LIMITS.summary}
              disabled={disabled}
              onChange={(e) => setContent({ summary: e.target.value || null })}
              className="min-h-[88px]"
            />
          </Field>
        </EditorSection>
      )}
    </div>
  );
}

function YouTubeEditor({
  media,
  onChange,
  watchLater,
  onWatchLater,
  disabled,
}: {
  media: YouTubeMedia;
  onChange: (m: YouTubeMedia) => void;
  watchLater: boolean;
  onWatchLater: (on: boolean) => void;
  disabled: boolean;
}) {
  const [link, setLink] = useState(media.video ? watchUrl(media.video) : "");
  const [problem, setProblem] = useState<string | null>(null);
  const [notes, setNotes] = useState<string[]>([]);
  const [start, setStart] = useState(media.video ? formatStartTime(media.video.start) : "0:00");
  const [check, setCheck] = useState<{ id: string; result: YouTubeCheck | null; error: string | null } | null>(null);
  const id = media.video?.id ?? null;

  // What YouTube says about the video, once per video.
  useEffect(() => {
    if (!id || check?.id === id) return;
    let live = true;
    setCheck({ id, result: null, error: null });
    adminApi
      .get<YouTubeCheck>(`popups/youtube?id=${encodeURIComponent(id)}`)
      .then((result) => live && setCheck({ id, result, error: null }))
      .catch((e: unknown) => live && setCheck({ id, result: null, error: e instanceof Error ? e.message : "Couldn't ask YouTube." }));
    return () => {
      live = false;
    };
  }, [id, check?.id]);

  function readLink(v: string) {
    setLink(v);
    if (!v.trim()) {
      setProblem(null);
      setNotes([]);
      onChange({ ...media, video: null });
      return;
    }
    const p = parseYouTubeUrl(v);
    if (!p.ok) {
      setProblem(p.error);
      setNotes([]);
      return;
    }
    setProblem(null);
    setNotes(p.notes);
    setStart(formatStartTime(p.video.start));
    onChange({ ...media, video: p.video });
  }

  const result = check?.id === id ? check.result : null;
  return (
    <div className="space-y-3">
      <Field label="Video link" hint="A youtube.com or youtu.be link to one video, Shorts included. A ?t= start time in the link is kept." error={problem}>
        <Input value={link} inputMode="url" disabled={disabled} maxLength={500} placeholder="https://www.youtube.com/watch?v=…" onChange={(e) => readLink(e.target.value)} />
      </Field>
      {notes.map((n) => (
        <p key={n} className="text-xs text-paper/60">
          {n}
        </p>
      ))}
      {id && (
        <div className="rounded-xl border border-line bg-paper/[0.02] p-3 text-xs" aria-live="polite">
          {!check || (check.id === id && !check.result && !check.error) ? (
            <p className="inline-flex items-center gap-1.5 text-paper/60">
              <ThreeBody size="inline" /> Asking YouTube about the video…
            </p>
          ) : check.error ? (
            <p className="inline-flex items-center gap-1.5 text-paper/60">
              <CircleHelp className="h-3.5 w-3.5" aria-hidden /> {check.error}
            </p>
          ) : result?.status === "ok" ? (
            <div className="space-y-1.5">
              <p className="inline-flex items-center gap-1.5 font-semibold text-positive">
                <CircleCheck className="h-3.5 w-3.5" aria-hidden /> YouTube knows this video
              </p>
              <p className="text-paper/75">
                “{result.title}”{result.author ? ` from ${result.author}` : ""}
              </p>
              {!media.title && result.title && (
                <Button size="sm" variant="ghost" disabled={disabled} onClick={() => onChange({ ...media, title: result.title!.slice(0, LIMITS.videoTitle) })}>
                  Use its title as the heading
                </Button>
              )}
              <p className="text-paper/50">This doesn&apos;t prove it plays everywhere: its owner can still limit where.</p>
            </div>
          ) : result?.status === "not_embeddable" ? (
            <p className="inline-flex items-start gap-1.5 text-warning">
              <CircleX className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden /> Its owner doesn&apos;t let it play on other sites. Students would see a link to YouTube instead of the player.
            </p>
          ) : result?.status === "unavailable" ? (
            <p className="inline-flex items-start gap-1.5 text-danger">
              <CircleX className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden /> YouTube has no public video with this id: it was removed, is private, or never existed.
            </p>
          ) : (
            <p className="inline-flex items-center gap-1.5 text-paper/60">
              <CircleHelp className="h-3.5 w-3.5" aria-hidden /> YouTube didn&apos;t say whether it can be embedded. Send yourself a test to see it play.
            </p>
          )}
          {media.video && (
            <a href={watchUrl(media.video)} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex items-center gap-1 font-semibold text-accent hover:underline">
              Open it on YouTube <ExternalLink className="h-3 w-3" aria-hidden />
            </a>
          )}
        </div>
      )}
      {media.video && (
        <Field label="Start at" hint="Minutes and seconds, like 1:30. 0:00 is the beginning.">
          <Input
            value={start}
            disabled={disabled}
            onChange={(e) => {
              setStart(e.target.value);
              const s = readStartInput(e.target.value);
              if (s !== null && media.video) onChange({ ...media, video: { ...media.video, start: s } });
            }}
            onBlur={() => media.video && setStart(formatStartTime(media.video.start))}
          />
        </Field>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Heading over the video" optional>
          <Input value={media.title ?? ""} maxLength={LIMITS.videoTitle} disabled={disabled} onChange={(e) => onChange({ ...media, title: e.target.value || null })} />
        </Field>
        <Field label="Shape">
          <Select value={media.aspect} disabled={disabled} onChange={(e) => onChange({ ...media, aspect: e.target.value as YouTubeMedia["aspect"] })}>
            <option value="auto">Automatic: tall for Shorts</option>
            <option value="landscape">Wide (16:9)</option>
            <option value="portrait">Tall (9:16)</option>
          </Select>
        </Field>
      </div>
      <Field label="Under the heading" optional>
        <Textarea
          value={media.description ?? ""}
          maxLength={LIMITS.videoDescription}
          disabled={disabled}
          onChange={(e) => onChange({ ...media, description: e.target.value || null })}
          className="min-h-[64px]"
        />
      </Field>
      <Field
        label="Before it plays"
        hint={
          media.poster === "youtube"
            ? "The thumbnail loads from YouTube's servers when the popup opens, before the student chooses to play."
            : "Nothing loads from YouTube until the student presses play."
        }
      >
        <Select value={media.poster} disabled={disabled} onChange={(e) => onChange({ ...media, poster: e.target.value as YouTubeMedia["poster"] })}>
          <option value="placeholder">A plain poster in the theme&apos;s colours</option>
          <option value="youtube">The video&apos;s YouTube thumbnail</option>
          <option value="media">An image you upload</option>
        </Select>
      </Field>
      {media.poster === "media" && <ImageField label="Poster image" value={media.posterMedia} disabled={disabled} onChange={(posterMedia) => onChange({ ...media, posterMedia })} />}
      <div className="space-y-2.5">
        <Check checked={media.fullscreen} disabled={disabled} onChange={(fullscreen) => onChange({ ...media, fullscreen })} label="Allow full screen" />
        <Check
          checked={media.externalLink}
          disabled={disabled}
          onChange={(externalLink) => onChange({ ...media, externalLink })}
          label="Show “Watch on YouTube” under the player"
          description="It's always offered if the video can't play."
        />
        <Check
          checked={watchLater}
          disabled={disabled}
          onChange={onWatchLater}
          label="Offer “Watch later”"
          description="Shows the campaign again on the student's next day."
        />
      </div>
    </div>
  );
}
