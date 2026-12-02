"use client";

/* The Admin Center's view of a campaign as students get it: the real
   dialog and renderer in a frame (/popup-preview) sized to a phone, a
   tablet or a desktop, in any theme, with Reduce transparency and reduced
   motion. Interactions are simulated there; nothing is sent. */

import { useCallback, useEffect, useRef, useState } from "react";
import { Monitor, RotateCcw, Smartphone, Tablet } from "lucide-react";
import { Segmented } from "@/components/ui/misc";
import { Switch } from "@/components/ui/switch";
import { THEME_MODES, type ThemeMode } from "@/lib/theme";
import { cn } from "@/lib/utils";
import type { PopupDefinition, PopupPriority } from "@/lib/popups/types";

export type Device = "phone" | "tablet" | "desktop";
const SIZE: Record<Device, { w: number; h: number; label: string }> = {
  phone: { w: 390, h: 780, label: "Phone, 390 px" },
  tablet: { w: 820, h: 1000, label: "Tablet, 820 px" },
  desktop: { w: 1280, h: 800, label: "Desktop, 1280 px" },
};

export interface PreviewOptions {
  device: Device;
  theme: ThemeMode;
  reducedTransparency: boolean;
  reducedMotion: boolean;
}

export const DEFAULT_PREVIEW: PreviewOptions = { device: "phone", theme: "lavender", reducedTransparency: false, reducedMotion: false };

export function PreviewControls({ value, onChange, compact = false }: { value: PreviewOptions; onChange: (v: PreviewOptions) => void; compact?: boolean }) {
  return (
    <div className={cn("flex flex-wrap items-center gap-2", compact && "gap-1.5")}>
      <Segmented
        label="Device"
        compact
        options={[
          { value: "phone", label: "Phone" },
          { value: "tablet", label: "Tablet" },
          { value: "desktop", label: "Desktop" },
        ]}
        value={value.device}
        onChange={(device) => onChange({ ...value, device })}
      />
      <label className="sr-only" htmlFor="preview-theme">
        Theme
      </label>
      <select
        id="preview-theme"
        value={value.theme}
        onChange={(e) => onChange({ ...value, theme: e.target.value as ThemeMode })}
        className="field h-9 rounded-full border border-line bg-paper/[0.03] px-3 text-xs font-semibold text-paper"
      >
        {THEME_MODES.map((m) => (
          <option key={m.id} value={m.id}>
            {m.label}
          </option>
        ))}
      </select>
      <span className="inline-flex items-center gap-2 text-xs text-paper/65">
        <Switch label="Reduce transparency" checked={value.reducedTransparency} onChange={(reducedTransparency) => onChange({ ...value, reducedTransparency })} />
        <span aria-hidden>Solid</span>
      </span>
      <span className="inline-flex items-center gap-2 text-xs text-paper/65">
        <Switch label="Reduce motion" checked={value.reducedMotion} onChange={(reducedMotion) => onChange({ ...value, reducedMotion })} />
        <span aria-hidden>Still</span>
      </span>
    </div>
  );
}

export function PopupPreview({
  definition,
  priority,
  linkedAnnouncementId,
  linkedChangelogSlug,
  test = false,
  options,
  maxHeight = 640,
  className,
  title = "Live preview",
}: {
  definition: PopupDefinition;
  priority: PopupPriority;
  linkedAnnouncementId: string | null;
  linkedChangelogSlug: string | null;
  test?: boolean;
  options: PreviewOptions;
  maxHeight?: number;
  className?: string;
  title?: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const [width, setWidth] = useState(0);
  const [ready, setReady] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  const size = SIZE[options.device];
  const scale = width ? Math.min(1, width / size.w, maxHeight / size.h) : 0;

  useEffect(() => {
    const el = box.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => setWidth(el.clientWidth));
    ro.observe(el);
    setWidth(el.clientWidth);
    return () => ro.disconnect();
  }, []);

  const post = useCallback(
    (reopen = false) => {
      frame.current?.contentWindow?.postMessage(
        {
          type: "doordie:popup-preview",
          definition,
          priority,
          theme: options.theme,
          reducedTransparency: options.reducedTransparency,
          reducedMotion: options.reducedMotion,
          linkedAnnouncementId,
          linkedChangelogSlug,
          test,
          reopen,
        },
        window.location.origin,
      );
    },
    [definition, priority, options.theme, options.reducedTransparency, options.reducedMotion, linkedAnnouncementId, linkedChangelogSlug, test],
  );

  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== window.location.origin || e.source !== frame.current?.contentWindow) return;
      const d = e.data as { type?: string; what?: string };
      if (d?.type === "doordie:popup-preview-ready") setReady(true);
      if (d?.type === "doordie:popup-preview-event" && typeof d.what === "string") setSaid(d.what.slice(0, 240));
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, []);

  useEffect(() => {
    if (!ready) return;
    const id = window.setTimeout(() => post(), 120);
    return () => window.clearTimeout(id);
  }, [ready, post]);

  const DeviceIcon = options.device === "phone" ? Smartphone : options.device === "tablet" ? Tablet : Monitor;
  return (
    <figure className={cn("space-y-2", className)}>
      <figcaption className="flex items-center justify-between gap-2 text-xs text-paper/60">
        <span className="inline-flex items-center gap-1.5">
          <DeviceIcon className="h-3.5 w-3.5" aria-hidden /> {title} · {size.label}
        </span>
        <button
          type="button"
          onClick={() => post(true)}
          className="inline-flex items-center gap-1 rounded-full px-2 py-1 font-semibold text-paper/70 hover:bg-[var(--nav-hover)] hover:text-paper"
        >
          <RotateCcw className="h-3 w-3" aria-hidden /> Show again
        </button>
      </figcaption>
      <div ref={box} className="w-full">
        <div
          className="relative mx-auto overflow-hidden rounded-[1.4rem] border border-line bg-ink shadow-soft"
          style={{ width: size.w * scale, height: size.h * scale }}
        >
          {scale > 0 && (
            <iframe
              ref={frame}
              src="/popup-preview"
              title={`Preview of the campaign on a ${options.device}`}
              className="absolute left-0 top-0 origin-top-left border-0"
              style={{ width: size.w, height: size.h, transform: `scale(${scale})` }}
              onLoad={() => setReady(true)}
              data-testid="popup-preview-frame"
            />
          )}
        </div>
      </div>
      <p className="min-h-[1.25rem] text-[0.72rem] leading-relaxed text-paper/55" aria-live="polite">
        {said ?? "Buttons work here as a simulation: nothing is recorded and no answer is saved."}
      </p>
    </figure>
  );
}
