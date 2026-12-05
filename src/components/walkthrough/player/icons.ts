import {
  Activity,
  AudioLines,
  BarChart3,
  BookLock,
  BookOpen,
  BookOpenCheck,
  CalendarCheck,
  CircleCheck,
  Clock,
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
  Play,
  Repeat,
  Route,
  Sparkles,
  Star,
  Target,
  Timer,
  TriangleAlert,
  type LucideIcon,
} from "lucide-react";

/* ════════════════════════════════════════════════════════════════
   PROJECT LUMEN — icon keys
   Connections, sources and choices name their icon by a string (so the
   pure lib/walkthroughs layer carries no React). The player resolves it
   here.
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
  Clock,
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
  Play,
  Repeat,
  Route,
  Sparkles,
  Star,
  Target,
  Timer,
  TriangleAlert,
};

export function demoIcon(key: string): LucideIcon {
  return ICONS[key] ?? Sparkles;
}
