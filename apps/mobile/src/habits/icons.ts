/*
 * A habit's icon as the native app draws it: the same Lucide icon the web
 * draws (components/habits/habit-ui.tsx), from the shared table in
 * lib/habit-icons.ts. A name added there without a component here fails
 * the type check.
 */
import type { ComponentType } from "react";
import {
  BookOpen,
  Brain,
  CircleCheck,
  Droplets,
  Dumbbell,
  Flame,
  Flower2,
  Footprints,
  HeartPulse,
  Moon,
  Newspaper,
  PenLine,
  Repeat,
  Route,
  ShieldCheck,
  Smartphone,
  Sunrise,
  Target,
  type LucideProps,
} from "lucide-react-native";
import { habitIconName, type HabitIconName } from "@/lib/habit-icons";
import type { Habit } from "@/lib/types";

export const HABIT_ICON_COMPONENTS: Record<HabitIconName, ComponentType<LucideProps>> = {
  CircleCheck,
  BookOpen,
  Newspaper,
  PenLine,
  Repeat,
  Target,
  Route,
  Moon,
  Sunrise,
  Dumbbell,
  Footprints,
  Droplets,
  Flower2,
  Brain,
  HeartPulse,
  ShieldCheck,
  Smartphone,
  Flame,
};

export function habitIcon(h: Pick<Habit, "icon" | "source">): ComponentType<LucideProps> {
  return HABIT_ICON_COMPONENTS[habitIconName(h)];
}
