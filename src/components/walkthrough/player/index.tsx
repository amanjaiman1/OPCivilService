"use client";

import { useCallback, useMemo, useRef } from "react";
import type { LearningMode, WalkthroughId } from "@/lib/walkthroughs/types";
import { walkthroughMeta } from "@/lib/walkthroughs/registry";
import { REPLICAS } from "@/lib/walkthroughs/schema";
import { buildDefinition } from "@/lib/walkthroughs/definitions";
import { demoWorld } from "@/lib/walkthroughs/fixtures";
import { INTROS } from "@/lib/walkthroughs/lumen";
import { guideFor } from "@/lib/walkthroughs/guide";
import { useChronicle } from "@/lib/store";
import { timeFormatOf } from "@/lib/sleep";
import { toISODate } from "@/lib/utils";
import { useReducedMotion } from "@/components/tour/kit";
import type { LearningAvailability, OpenView } from "../walkthrough-context";
import { SandboxProvider } from "./sandbox";
import { Intro } from "./intro";
import { ShowMe } from "./show";
import { LetMeTry } from "./practice";
import { EchoPractice } from "./echo-practice";
import { FocusPractice } from "./focus-practice";
import { GuideCoach } from "./guide";

/* ════════════════════════════════════════════════════════════════
   PROJECT LUMEN — the lesson player's entry point
   Builds the example world and the chosen lesson from the person's own
   preferences (so dates and the clock read like their app) and what
   their account can use (Echo's voice, say), then shows the view asked
   for: the introduction, Show me, Let me try, or Guide me on the page.
   Loaded only when a lesson opens (walkthrough-provider.tsx), so no page
   carries any of it.

   The only thing read from the account is its preferences, here. The
   views below see nothing but the example world and the sandbox.
   ════════════════════════════════════════════════════════════════ */

export interface LumenProps {
  id: WalkthroughId;
  view: OpenView;
  /** Offered by itself on first use. */
  auto: boolean;
  resume: number;
  origin: { x: number; y: number };
  availability: LearningAvailability;
  /** A way to learn was chosen from the introduction or the end of another. */
  onChoose: (view: LearningMode) => void;
  /** Show me reached its end, the practice was finished, or the guide followed. */
  onComplete: (via: LearningMode) => void;
  onClose: (outcome: { completed: boolean; chapter: number; view: OpenView }) => void;
  /** The last step's main action (Create my goal, Start focusing). */
  onCta: () => void;
}

export default function Lumen({ id, view, auto, resume, availability, onChoose, onComplete, onClose, onCta }: LumenProps) {
  const weekStart = useChronicle((s) => s.profile.weekStart);
  const timeFormat = useChronicle((s) => timeFormatOf(s.profile));
  const reduce = useReducedMotion();
  const meta = walkthroughMeta(id);
  const schema = REPLICAS[id];
  const intro = INTROS[id];
  const guide = guideFor(id);
  const completed = useRef(false);

  const definition = useMemo(() => {
    const prefs = { today: toISODate(new Date()), timeFormat, weekStart: weekStart ?? 1, echo: availability.echo, voice: availability.voice };
    const world = demoWorld(prefs.today, prefs.weekStart);
    return buildDefinition(id, world, prefs);
    // Rebuilt only if the person, their account's offer or the lesson changes, not every render.
  }, [id, weekStart, timeFormat, availability.echo, availability.voice]);

  const complete = useCallback(
    (via: LearningMode) => {
      completed.current = true;
      onComplete(via);
    },
    [onComplete],
  );

  // Guide me is offered where the page has a guide and the person can reach that page.
  const route = meta.routes[0]?.path;
  const canGuide = Boolean(guide && route);

  if (view === "guide") {
    if (!guide) return null;
    return <GuideCoach meta={meta} guide={guide} reduce={reduce} onComplete={() => complete("guide")} onClose={() => onClose({ completed: completed.current, chapter: 0, view })} />;
  }

  if (view === "intro") {
    return (
      <Intro
        meta={meta}
        intro={intro}
        offer={auto}
        resume={resume}
        reduce={reduce}
        onShow={() => onChoose("show")}
        onTry={() => onChoose("try")}
        onLater={() => onClose({ completed: false, chapter: 0, view })}
      />
    );
  }

  if (view === "show") {
    return (
      <SandboxProvider key="show" initial={definition.initial}>
        <ShowMe
          meta={meta}
          intro={intro}
          schema={schema}
          def={definition}
          reduce={reduce}
          resume={resume}
          canTry
          canGuide={canGuide}
          onComplete={() => complete("show")}
          onClose={(o) => onClose({ completed: completed.current || o.completed, chapter: o.chapter, view })}
          onTry={() => onChoose("try")}
          onGuide={() => onChoose("guide")}
          onCta={onCta}
        />
      </SandboxProvider>
    );
  }

  const practice = definition.practice;
  const close = (o: { completed: boolean }) => onClose({ completed: completed.current || o.completed, chapter: 0, view });
  if (practice.custom === "echo") {
    return <EchoPractice meta={meta} intro={intro} voice={availability.voice} reduce={reduce} onComplete={() => complete("try")} onClose={close} onShow={() => onChoose("show")} onCta={onCta} />;
  }
  if (practice.custom === "focus") {
    return <FocusPractice meta={meta} intro={intro} reduce={reduce} onComplete={() => complete("try")} onClose={close} onShow={() => onChoose("show")} onCta={onCta} />;
  }
  return (
    <SandboxProvider key="try" initial={practice.initial}>
      <LetMeTry
        meta={meta}
        intro={intro}
        schema={schema}
        practice={practice}
        reduce={reduce}
        canGuide={canGuide}
        onComplete={() => complete("try")}
        onClose={close}
        onShow={() => onChoose("show")}
        onGuide={() => onChoose("guide")}
        onCta={onCta}
      />
    </SandboxProvider>
  );
}
