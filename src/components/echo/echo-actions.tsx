"use client";

import { useRouter } from "next/navigation";
import { useFocus } from "@/components/focus/focus-provider";
import type { EchoAction } from "@/lib/nexus/awareness";
import { prepareFocusPreset } from "@/lib/focus/preset";
import type { EchoController, EchoViewState } from "./controller";
import { useEchoInternals } from "./echo-runtime";

/* PROJECT NEXUS — what an answer's or a suggestion's action does: words into the composer
   (never sent by themselves), a page (Echo closes first), a Focus session prepared for the
   student to start (Focus opens once Echo has closed), or (ECHO CONTINUITY) the Learning Map
   inside Echo. None of them saves anything. */

/** Carries out an answer's or a suggestion's action: words into the composer, a page, or a prepared Focus session. */
export function useEchoAction(controller: EchoController, state: EchoViewState) {
  const { close } = useEchoInternals();
  const router = useRouter();
  const focus = useFocus();
  return {
    focusAvailable: focus.available,
    run(a: EchoAction, field?: HTMLTextAreaElement | null) {
      if (a.kind === "compose" && a.text !== undefined) {
        if (state.mode !== "typed") controller.choose("typed");
        controller.dismissAnswer();
        controller.edit(a.text);
        window.setTimeout(() => {
          const el = field?.isConnected ? field : (document.getElementById("echo-composer") as HTMLTextAreaElement | null);
          if (!el) return;
          el.focus();
          el.setSelectionRange(el.value.length, el.value.length);
        }, 30);
        return;
      }
      if (a.kind === "link" && a.href) {
        if (a.href.startsWith("#")) return;
        close();
        router.push(a.href);
        return;
      }
      if (a.kind === "focus" && a.focus) {
        prepareFocusPreset(a.focus);
        close();
        // Focus opens once Echo's dialog has gone: two dialogs are never open at once.
        window.setTimeout(() => focus.open(), 320);
        return;
      }
      // ECHO CONTINUITY: the Learning Map opens inside Echo, on the subject when there is one.
      if (a.kind === "map") {
        controller.dismissAnswer();
        controller.openPanel({ kind: "learning", subjectId: a.subjectId ?? null });
      }
    },
  };
}
