import {
  Activity,
  AudioLines,
  BarChart3,
  BookLock,
  BookOpen,
  BookOpenCheck,
  CalendarCheck,
  CircleCheck,
  GraduationCap,
  HeartPulse,
  Layers,
  LayoutDashboard,
  ListChecks,
  MessageCircleQuestion,
  Moon,
  Network,
  Newspaper,
  NotebookPen,
  PenSquare,
  Repeat,
  Route,
  Sparkles,
  Star,
  Target,
  TriangleAlert,
  type LucideIcon,
} from "lucide-react";

/* ════════════════════════════════════════════════════════════════
   INTERACTIVE WALKTHROUGHS — icon keys
   Connections and sources name their icon by a string (so the pure
   lib/walkthroughs layer carries no React). The player resolves it here.
   ════════════════════════════════════════════════════════════════ */

const ICONS: Record<string, LucideIcon> = {
  Activity,
  AudioLines,
  BarChart3,
  BookLock,
  BookOpen,
  BookOpenCheck,
  CalendarCheck,
  CircleCheck,
  GraduationCap,
  HeartPulse,
  Layers,
  LayoutDashboard,
  ListChecks,
  MessageCircleQuestion,
  Moon,
  Network,
  Newspaper,
  NotebookPen,
  PenSquare,
  Repeat,
  Route,
  Sparkles,
  Star,
  Target,
  TriangleAlert,
};

export function demoIcon(key: string): LucideIcon {
  return ICONS[key] ?? Sparkles;
}
