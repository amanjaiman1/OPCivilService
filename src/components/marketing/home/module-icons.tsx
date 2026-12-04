import {
  AudioLines,
  BarChart3,
  BookLock,
  BookOpen,
  CalendarCheck,
  Flame,
  HeartPulse,
  Layers,
  LayoutDashboard,
  ListChecks,
  Network,
  Newspaper,
  NotebookPen,
  Repeat,
  Route,
  Sparkles,
  Target,
  Timer,
  TriangleAlert,
  type LucideIcon,
} from "lucide-react";
import type { FeatureKey } from "@/lib/features";

/** Each module's icon, as the app's own navigation draws it (lib/nav.ts; Echo and Focus Mode as the dock's wheel does, lib/radial-actions.ts). */
export const MODULE_ICON: Partial<Record<FeatureKey, LucideIcon>> = {
  echo: AudioLines,
  focus: Timer,
  dashboard: LayoutDashboard,
  roadmap: Route,
  goals: Target,
  habits: ListChecks,
  life: HeartPulse,
  journal: NotebookPen,
  mocks: BarChart3,
  mistakes: TriangleAlert,
  currentAffairs: Newspaper,
  coach: Sparkles,
  revision: Repeat,
  subjects: Layers,
  library: BookOpen,
  knowledgeGraph: Network,
  diary: BookLock,
  heatmap: Flame,
  performanceReview: CalendarCheck,
};

export function ModuleIcon({ feature, className }: { feature: FeatureKey; className?: string }) {
  const Icon = MODULE_ICON[feature] ?? LayoutDashboard;
  return <Icon className={className} aria-hidden strokeWidth={1.75} />;
}
