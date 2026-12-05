"use client";

import { useEffect } from "react";
import { useAccount } from "@/components/account/account-session";
import { useFocus } from "@/components/focus/focus-provider";
import { useHelpFeedback } from "@/components/help/help-feedback";
import { useEchoForLessons } from "@/components/layout/use-radial-actions";
import { useWalkthrough } from "./walkthrough-context";

/* ════════════════════════════════════════════════════════════════
   PROJECT LUMEN — what the app tells its lessons
   The lesson provider sits above Focus Mode, Echo and Help, so it can't
   ask them itself. This tells it, from inside the shell: whether this
   account can use Echo (with voice, or typing only), Focus Mode, Help &
   feedback and reviews, so a lesson never teaches something the account
   can't use; and how to open Echo and Focus Mode, so a lesson's last
   step ("Start focusing") opens the real workspace. Opening starts
   nothing in either: no session, no microphone, no download.
   ════════════════════════════════════════════════════════════════ */

export function LumenBridge() {
  const { connect } = useWalkthrough();
  const { mode } = useAccount();
  const focus = useFocus();
  const echo = useEchoForLessons();
  const help = useHelpFeedback();

  const helpOn = Boolean(help);
  useEffect(() => {
    connect(
      { echo: echo.available, voice: echo.voice, focus: focus.available, help: helpOn, account: mode === "cloud" },
      { echo: echo.available ? echo.open : undefined, focus: focus.available ? focus.open : undefined },
    );
  }, [connect, echo.available, echo.voice, echo.open, focus.available, focus.open, helpOn, mode]);

  return null;
}
