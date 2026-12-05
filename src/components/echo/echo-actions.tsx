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
        // From a panel (the comeback's "Record what you studied"), the words go to the composer, which the panel covers.
        controller.closePanel();
        controller.edit(a.text);
        // A sentence to finish ("Yesterday I studied ") keeps its last space, so the student types straight on.
        if (/\s$/.test(a.text)) controller.edit(a.text);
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
        return;
      }
      // ECHO CONTINUITY · HORIZON: the planner, what-if and the comeback open inside Echo too. None of them saves.
      // LUCID: "Plan my study" asks what to plan first (`choose`); a plan asked for in words goes straight to it.
      if (a.kind === "plan" && a.plan) {
        controller.dismissAnswer();
        controller.openPanel({ kind: "plan", ask: a.plan, ...(a.choose ? { choose: true } : {}) });
      }
      else if (a.kind === "foresight") {
        const { params, ...ask } = a.scenario ?? {};
        controller.openPanel({ kind: "foresight", ask, params: params ?? {} });
      } else if (a.kind === "comeback") controller.openPanel({ kind: "comeback", unrecorded: false });
      // ECHO CONTINUITY · ONE ECHO: a clarification's choice carries the request on; History opens Echo's saves.
      else if (a.kind === "resolve" && a.resolve) {
        controller.dismissAnswer();
        void controller.resolveConversation(a.resolve);
      } else if (a.kind === "history") controller.openPanel({ kind: "history" });
      // A question (the "What should I revise?" shortcut): answered from the records at once. Reading only.
      else if (a.kind === "ask" && a.text) {
        controller.closePanel();
        controller.ask(a.text);
      }
      // LUCID: a guided panel (recording, your progress, more things Echo can do). It prepares words or opens a view.
      else if (a.kind === "panel" && a.panel) {
        controller.dismissAnswer();
        controller.openPanel(a.panel);
      }
    },
  };
}
