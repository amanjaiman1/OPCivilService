/* ════════════════════════════════════════════════════════════════
   THE ICONS A HABIT CAN WEAR
   Named as Lucide names them, so the web (components/habits/habit-ui.tsx,
   lucide-react) and the native app (lucide-react-native) draw the same
   icon from one table. Each side maps every name to a component, and the
   type checker fails either one that misses a name.
   ════════════════════════════════════════════════════════════════ */

import type { Habit, HabitSource } from "./types";

export type HabitIconName =
  | "CircleCheck"
  | "BookOpen"
  | "Newspaper"
  | "PenLine"
  | "Repeat"
  | "Target"
  | "Route"
  | "Moon"
  | "Sunrise"
  | "Dumbbell"
  | "Footprints"
  | "Droplets"
  | "Flower2"
  | "Brain"
  | "HeartPulse"
  | "ShieldCheck"
  | "Smartphone"
  | "Flame";

/** The choices the habit form offers, in its order: the stored id, the icon and its name. */
export const HABIT_ICON_CHOICES: readonly { id: string; icon: HabitIconName; label: string }[] = [
  { id: "check", icon: "CircleCheck", label: "Tick" },
  { id: "book", icon: "BookOpen", label: "Book" },
  { id: "newspaper", icon: "Newspaper", label: "Newspaper" },
  { id: "pen", icon: "PenLine", label: "Pen" },
  { id: "repeat", icon: "Repeat", label: "Revision" },
  { id: "target", icon: "Target", label: "Target" },
  { id: "route", icon: "Route", label: "Plan" },
  { id: "moon", icon: "Moon", label: "Moon" },
  { id: "sunrise", icon: "Sunrise", label: "Sunrise" },
  { id: "dumbbell", icon: "Dumbbell", label: "Exercise" },
  { id: "footprints", icon: "Footprints", label: "Walk" },
  { id: "droplets", icon: "Droplets", label: "Water" },
  { id: "lotus", icon: "Flower2", label: "Meditation" },
  { id: "brain", icon: "Brain", label: "Mind" },
  { id: "heart", icon: "HeartPulse", label: "Health" },
  { id: "shield", icon: "ShieldCheck", label: "Shield" },
  { id: "smartphone", icon: "Smartphone", label: "Phone" },
  { id: "flame", icon: "Flame", label: "Flame" },
];

/** The icon for each source, for a habit that hasn't picked one. */
export const SOURCE_ICON_NAMES: Record<HabitSource, HabitIconName> = {
  manual: "CircleCheck",
  journal: "BookOpen",
  life: "HeartPulse",
  revision: "Repeat",
  roadmap: "Route",
};

const BY_ID = new Map(HABIT_ICON_CHOICES.map((c) => [c.id, c.icon]));

/** The habit's own icon, else its source's, else the tick. */
export function habitIconName(h: Pick<Habit, "icon" | "source">): HabitIconName {
  return (h.icon && BY_ID.get(h.icon)) || SOURCE_ICON_NAMES[h.source ?? "manual"] || "CircleCheck";
}
