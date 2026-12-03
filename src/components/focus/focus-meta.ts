import { Hourglass, Mountain, Repeat, Watch, type LucideIcon } from "lucide-react";
import type { DistractionCategory, FocusMode } from "@/lib/focus/types";

/* PROJECT FOCUS — what each mode looks like, and what a noted distraction is called.
   Shared by the setup, the session, the summary, the history and the insights. */

export const MODE_ICON: Record<FocusMode, LucideIcon> = {
  pomodoro: Repeat,
  deep: Mountain,
  countdown: Hourglass,
  stopwatch: Watch,
};

/** What the person notes, and nothing else: the app never watches for distractions. */
export const DISTRACTION_WORDS: Record<DistractionCategory, string> = {
  phone: "Phone",
  social: "Social media",
  interruption: "Interruption",
  concentration: "Lost focus",
  other: "Other",
};
