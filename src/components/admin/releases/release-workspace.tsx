"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { useToast } from "@/components/ui/toast";
import { useAdminActor } from "@/components/admin/admin-context";
import { ErrorPanel, LoadingRows } from "@/components/admin/ui";
import { useReference } from "./common";
import { CreativeView } from "./editor";
import { ExpressView } from "./express";
import { ManageView } from "./manage";
import { useReleaseEditor } from "./use-release-editor";
import { defaultView, isView, type WorkspaceView } from "./workspace-shared";

/* One release, in any of its three views: its page (manage), Express
   Studio, or Creative Studio. They share one editor (the same working
   copy, the same saving, the same checks) and one preview: whatever was
   previewed in one view counts in the other, for exactly that version.
   Moving between them saves first; if saving fails, nothing moves and
   nothing is lost. */

const remembered = (id: string): WorkspaceView | null => {
  try {
    const v = window.localStorage.getItem(`doordie:release-view:${id}`);
    return isView(v) ? v : null;
  } catch {
    return null;
  }
};
const remember = (id: string, v: WorkspaceView) => {
  try {
    if (v !== "manage") window.localStorage.setItem(`doordie:release-view:${id}`, v);
  } catch {
    /* private browsing: it's only a preference */
  }
};

function BackLink() {
  return (
    <Link href="/admin/releases" className="inline-flex items-center gap-1.5 text-sm font-semibold text-paper/70 hover:text-paper">
      <ArrowLeft className="h-4 w-4" aria-hidden /> Release Studio
    </Link>
  );
}

export function ReleaseWorkspace({ id }: { id: string }) {
  const { can } = useAdminActor();
  const router = useRouter();
  const search = useSearchParams();
  const toast = useToast();
  const editor = useReleaseEditor(id, { canEdit: can("releases.manage") });
  const reference = useReference();
  const [previewed, setPreviewed] = useState<string | null>(null);
  const data = editor.detail.data;
  const onPreviewed = useCallback((fp: string) => setPreviewed(fp), []);

  // Anything new from the server (someone else, or this page's own action) is a different release from what was previewed.
  useEffect(() => {
    if (data && editor.check?.fingerprint && previewed && previewed !== editor.check.fingerprint) setPreviewed(null);
  }, [data, editor.check?.fingerprint, previewed]);

  const asked = search.get("view");
  // Addresses from before Discover ONE (?stage=…) open Creative Studio, where stages are.
  const view: WorkspaceView | null = isView(asked) ? asked : search.get("stage") ? "creative" : data ? defaultView(data, remembered(id)) : null;

  const switchTo = useCallback(
    async (next: WorkspaceView, extra = "") => {
      if (editor.dirty) {
        const saved = await editor.flush();
        if (saved === null) {
          toast({ title: "Still here", description: "Your changes couldn't be saved, so the view didn't change. Nothing is lost: try again, or save first.", tone: "error" });
          return;
        }
        toast({ title: "Saved", description: `Your changes are saved, and the ${next === "express" ? "Express" : next === "creative" ? "Creative Studio" : "release's"} view shows them.` });
      }
      remember(id, next);
      router.replace(`/admin/releases/${id}?view=${next}${extra}`, { scroll: false });
      window.scrollTo({ top: 0 });
    },
    [editor, id, router, toast],
  );

  if ((editor.detail.error && !data) || (reference.error && !reference.data)) {
    return (
      <div className="space-y-4">
        <BackLink />
        <ErrorPanel error={editor.detail.error ?? reference.error} onRetry={() => (editor.detail.error ? editor.detail.reload() : reference.reload())} />
      </div>
    );
  }
  if (!data || !editor.draft || !reference.data || !view) {
    return (
      <div className="space-y-4">
        <BackLink />
        <LoadingRows rows={5} />
      </div>
    );
  }
  if (view === "manage") return <ManageView editor={editor} switchTo={(v, extra) => void switchTo(v, extra)} />;
  if (view === "express") return <ExpressView key={id} id={id} editor={editor} previewed={previewed} onPreviewed={onPreviewed} switchTo={(v, extra) => void switchTo(v, extra)} />;
  return <CreativeView key={id} id={id} editor={editor} reference={reference.data} previewed={previewed} onPreviewed={onPreviewed} switchTo={(v, extra) => void switchTo(v, extra)} />;
}
