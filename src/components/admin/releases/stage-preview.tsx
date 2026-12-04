"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Monitor, Smartphone, Tablet } from "lucide-react";
import { DEFAULT_PREVIEW, PreviewControls, type PreviewOptions } from "@/components/admin/popups/preview";
import { Segmented } from "@/components/ui/misc";
import { LoadingState } from "@/components/ui/loaders";
import { adminApi } from "@/lib/platform/client";
import type { DiscoverRelease } from "@/lib/discover/schema";
import { STUDIO_STAGES } from "@/lib/discover/studio";
import type { CheckResponse } from "@/lib/discover/studio-api";
import type { DiscoverView } from "@/lib/discover/view";
import { StageHead, StageIssueList, type StageIssues } from "./fields";

/* Stage 05: the real Discover pages, drawn from this draft by the same
   components students get, in a frame (/release-preview) sized to a phone,
   a tablet or a desktop, in any of the four themes, with Reduce
   transparency and reduced motion. Samples run on made-up records; a
   button that would leave the page says where it goes. Previewing is what
   lets the release be published: the publication names this preview. */

const stage = STUDIO_STAGES[4];
const SIZE = { phone: { w: 390, h: 780, label: "Phone, 390 px" }, tablet: { w: 820, h: 1000, label: "Tablet, 820 px" }, desktop: { w: 1280, h: 820, label: "Desktop, 1280 px" } } as const;

function labelOf(path: string, view: DiscoverView): string {
  if (view.kind === "history") return "History";
  if (view.kind === "overview") return path === "/discover" ? "" : "Overview";
  if (view.kind === "chapter") return `${view.chapter.eyebrow ? `${view.chapter.eyebrow}: ` : ""}${view.chapter.title}`;
  if (view.kind === "all-changes") return "All changes";
  return "Closing";
}

export function PreviewStage({
  id,
  draft,
  issues,
  onPreviewed,
  surface = "student",
  heading = true,
}: {
  id: string;
  draft: DiscoverRelease;
  issues: StageIssues;
  onPreviewed: (fingerprint: string) => void;
  /** The student's Discover pages, or the public /whats-new page (Discover ONE). */
  surface?: "student" | "public";
  /** Creative Studio's stage heading; Express Studio has its own. */
  heading?: boolean;
}) {
  const [options, setOptions] = useState<PreviewOptions>({ ...DEFAULT_PREVIEW, device: "desktop" });
  const [viewer, setViewer] = useState<"student" | "demo">("student");
  const [answer, setAnswer] = useState<CheckResponse | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [path, setPath] = useState<string>("");
  const [said, setSaid] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const frame = useRef<HTMLIFrameElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);

  // The draft's pages, from the server: what students would read, exactly.
  useEffect(() => {
    let live = true;
    setFailed(null);
    const t = window.setTimeout(() => {
      adminApi
        .post<CheckResponse>(`releases/${id}/check`, { manifest: draft, views: true })
        .then((r) => {
          if (!live) return;
          setAnswer(r);
          if (r.views && r.check.fingerprint) onPreviewed(r.check.fingerprint);
          setPath((p) => (surface === "public" ? "/whats-new" : p && r.views?.[p] ? p : `/discover/${draft.id}`));
        })
        .catch((e: unknown) => live && setFailed(e instanceof Error ? e.message : "The preview couldn't be drawn."));
    }, 300);
    return () => {
      live = false;
      window.clearTimeout(t);
    };
  }, [id, draft, onPreviewed, surface]);

  useEffect(() => {
    const el = box.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => setWidth(el.clientWidth));
    ro.observe(el);
    setWidth(el.clientWidth);
    return () => ro.disconnect();
  }, []);

  const post = useCallback(() => {
    if (!answer?.views || !path) return;
    frame.current?.contentWindow?.postMessage(
      { type: "doordie:release-preview", views: answer.views, path, viewer, theme: options.theme, reducedTransparency: options.reducedTransparency, reducedMotion: options.reducedMotion, publicView: surface === "public" ? answer.publicView ?? null : null },
      window.location.origin,
    );
  }, [answer, path, viewer, options, surface]);

  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== window.location.origin || e.source !== frame.current?.contentWindow) return;
      const d = e.data as { type?: string; path?: string; what?: string };
      if (d?.type === "doordie:release-preview-ready") setReady(true);
      if (d?.type === "doordie:release-preview-event") {
        if (typeof d.path === "string") setPath(d.path);
        if (typeof d.what === "string") setSaid(d.what.slice(0, 240));
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, []);

  useEffect(() => {
    if (ready) post();
  }, [ready, post]);

  const size = SIZE[options.device];
  const scale = width ? Math.min(1, width / size.w) : 0;
  const views = answer?.views ?? null;
  const pages = views && surface === "student" ? Object.entries(views).filter(([p, v]) => labelOf(p, v)) : [];
  const publicOff = surface === "public" && answer?.views && !answer.publicView;
  const DeviceIcon = options.device === "phone" ? Smartphone : options.device === "tablet" ? Tablet : Monitor;

  return (
    <section className="space-y-4" aria-labelledby="stage-preview-title" data-testid="stage-preview">
      {heading ? <StageHead id="stage-preview-title" number={stage.number} title={stage.title} purpose={stage.purpose} /> : <h3 id="stage-preview-title" className="sr-only">Preview</h3>}
      <StageIssueList issues={issues} stage="preview" />
      <div className="flex flex-wrap items-center gap-2">
        <PreviewControls value={options} onChange={setOptions} compact />
        {surface === "student" && <Segmented label="Viewer" compact options={[{ value: "student", label: "A student" }, { value: "demo", label: "The demo" }]} value={viewer} onChange={setViewer} />}
      </div>
      {pages.length > 0 && (
        <label className="flex flex-wrap items-center gap-2 text-xs text-paper/70">
          <span className="font-semibold">Page</span>
          <select value={path} onChange={(e) => setPath(e.target.value)} className="field h-9 min-w-[14rem] rounded-full border border-line bg-paper/[0.03] px-3 text-xs text-paper" data-testid="preview-page">
            {pages.map(([p, v]) => (
              <option key={p} value={p}>
                {labelOf(p, v)}
              </option>
            ))}
          </select>
        </label>
      )}
      {failed ? (
        <p role="alert" className="rounded-xl border border-danger/30 bg-danger/[0.05] px-3 py-2 text-xs text-danger">
          {failed}
        </p>
      ) : publicOff ? (
        <p role="status" className="rounded-xl border border-line bg-paper/[0.03] px-3 py-2 text-xs text-paper/70" data-testid="preview-public-off">
          This release won&apos;t appear on the public website. Turn on Show on the public website when you publish, and only its public-safe improvements appear there.
        </p>
      ) : answer && !views ? (
        <p role="status" className="rounded-xl border border-warning/30 bg-warning/[0.06] px-3 py-2 text-xs text-paper/80" data-testid="preview-blocked">
          The preview appears once the release passes its checks: {answer.check.issues.length} thing{answer.check.issues.length === 1 ? "" : "s"} to fix in the other stages.
        </p>
      ) : null}
      <figure className="space-y-2">
        <figcaption className="flex items-center gap-1.5 text-xs text-paper/60">
          <DeviceIcon className="h-3.5 w-3.5" aria-hidden /> The real Discover pages · {size.label}
        </figcaption>
        <div ref={box} className="w-full">
          {!answer && !failed ? (
            <LoadingState scope="section" label="Drawing the preview" className="min-h-72" />
          ) : views && !publicOff ? (
            <div className="relative mx-auto overflow-hidden rounded-[1.4rem] border border-line bg-ink shadow-soft" style={{ width: size.w * scale, height: size.h * scale }}>
              {scale > 0 && (
                <iframe
                  ref={frame}
                  src="/release-preview"
                  title={surface === "public" ? `Preview of the public page on a ${options.device}` : `Preview of the release on a ${options.device}`}
                  className="absolute left-0 top-0 origin-top-left border-0"
                  style={{ width: size.w, height: size.h, transform: `scale(${scale})` }}
                  onLoad={() => setReady(true)}
                  data-testid="release-preview-frame"
                />
              )}
            </div>
          ) : null}
        </div>
        <p className="min-h-[1.25rem] text-[0.72rem] leading-relaxed text-paper/55" aria-live="polite">
          {said ?? "Buttons work here as a simulation: nothing is recorded and no account is touched."}
        </p>
      </figure>
    </section>
  );
}
