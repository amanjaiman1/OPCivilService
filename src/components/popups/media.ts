import {
  AlarmClock,
  CalendarClock,
  Compass,
  GraduationCap,
  Info,
  Megaphone,
  PartyPopper,
  Rocket,
  Sparkles,
  Star,
  TriangleAlert,
  Trophy,
  Video,
  Vote,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import { MEDIA_PATH } from "@/lib/popups/schema";
import type { PopupIcon, PopupTone } from "@/lib/popups/types";

/** The public address of an image uploaded in Popup Studio; null for anything that isn't one. */
export function popupMediaUrl(path: string | null | undefined): string | null {
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!base || !path || !MEDIA_PATH.test(path)) return null;
  return `${base.replace(/\/+$/, "")}/storage/v1/object/public/platform-popup-media/${path}`;
}

/** Each icon name a campaign may use, drawn with the app's own icon set. */
export const POPUP_ICON: Record<PopupIcon, LucideIcon> = {
  sparkles: Sparkles,
  megaphone: Megaphone,
  wrench: Wrench,
  party: PartyPopper,
  calendar: CalendarClock,
  video: Video,
  vote: Vote,
  star: Star,
  rocket: Rocket,
  info: Info,
  alert: TriangleAlert,
  graduation: GraduationCap,
  compass: Compass,
  trophy: Trophy,
  clock: AlarmClock,
};

/** A tone as the app's colour tokens: never a colour of its own, so every theme stays readable. */
export const TONE_CLASS: Record<PopupTone, { chip: string; text: string; soft: string; edge: string; bar: string; glow: string }> = {
  accent: { chip: "bg-accent/15 text-accent", text: "text-accent", soft: "bg-accent/10", edge: "border-accent/35", bar: "bg-accent", glow: "var(--accent)" },
  positive: { chip: "bg-positive/15 text-positive", text: "text-positive", soft: "bg-positive/10", edge: "border-positive/35", bar: "bg-positive", glow: "var(--positive)" },
  warning: { chip: "bg-warning/15 text-warning", text: "text-warning", soft: "bg-warning/10", edge: "border-warning/40", bar: "bg-warning", glow: "var(--warning)" },
  danger: { chip: "bg-danger/15 text-danger", text: "text-danger", soft: "bg-danger/10", edge: "border-danger/40", bar: "bg-danger", glow: "var(--danger)" },
  info: { chip: "bg-info/15 text-info", text: "text-info", soft: "bg-info/10", edge: "border-info/35", bar: "bg-info", glow: "var(--info)" },
};
