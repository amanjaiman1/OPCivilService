/*
 * The navigation's icons as the native app draws them: the same Lucide
 * icons the web's lib/nav.ts maps, from lucide-react-native. The names come
 * from lib/nav-spec.ts, so a page added there without an icon here fails
 * the type check.
 */
import type { ComponentType } from "react";
import {
  BarChart3,
  BookLock,
  BookOpen,
  CalendarCheck,
  Flame,
  Footprints,
  HeartPulse,
  Layers,
  LayoutDashboard,
  ListChecks,
  Moon,
  Network,
  Newspaper,
  NotebookPen,
  Repeat,
  Route,
  Scale,
  Settings,
  Smartphone,
  Sparkles,
  Target,
  TriangleAlert,
  type LucideProps,
} from "lucide-react-native";
import type { NavIconName } from "@/lib/nav-spec";

export const NAV_ICONS: Record<NavIconName, ComponentType<LucideProps>> = {
  LayoutDashboard,
  NotebookPen,
  Route,
  Newspaper,
  Repeat,
  TriangleAlert,
  Flame,
  Layers,
  BarChart3,
  Network,
  CalendarCheck,
  BookLock,
  ListChecks,
  Target,
  BookOpen,
  Sparkles,
  HeartPulse,
  Moon,
  Footprints,
  Scale,
  Smartphone,
  Settings,
};
