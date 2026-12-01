/*
 * Daily Capture's own pieces (src/components/capture/capture-workspace.tsx,
 * src/components/tour/entry-guide-button.tsx and guide-example.tsx):
 *
 * - `WeekStrip`: seven days around the one shown, each marked when it's
 *   logged or has unsaved edits, the arrows, and the date box
 * - `SaveStatus`: the line under the week (lib/capture-workspace.ts words it)
 * - `EntryGuideButton`, `CaptureTabs`, `Notice`, `PanelIntro`, `AccentLink`
 * - `SectionGuide`: the example entry and what saving does, folded away
 * - `Section`: a titled block of fields ("Wins", "Books")
 */
import { Fragment, useState, type ComponentType, type ReactNode } from "react";
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import {
  Activity,
  ArrowRight,
  ArrowUpRight,
  Check,
  ChevronLeft,
  ChevronRight,
  CircleCheck,
  CircleHelp,
  CloudOff,
  Info,
  NotebookPen,
  RotateCcw,
  Target,
  TriangleAlert,
  type LucideProps,
} from "lucide-react-native";
import { format } from "date-fns";
import { CAPTURE_TABS, type SaveStatusIcon, type SaveStatusTone, type SectionState, type SectionView } from "@/lib/capture-workspace";
import { parseCaptureDate, type CaptureSection } from "@/lib/daily-capture";
import { EFFECT_LABEL, entryGuideForSection, type EntryGuide, type GuideEffectKind } from "@/lib/entry-guides";
import { shiftDay } from "@/lib/life";
import type { ISODate } from "@/lib/types";
import { fromISODate } from "@/lib/utils";
import { Badge, type BadgeTone } from "~/components/Badge";
import { Disclosure } from "~/components/Controls";
import { DateField } from "~/components/DateField";
import { EditOutline } from "~/components/EditOutline";
import { Material } from "~/components/Material";
import { Spinner } from "~/components/Spinner";
import { Text } from "~/components/Text";
import { clearGlass, nestedCard, tintedGlass } from "~/design/materials";
import { accentText, line, paper, paperBorder, rgb, wash } from "~/design/tokens";
import { useTheme } from "~/theme/ThemeProvider";

/* ── the week ─────────────────────────────────────────────────────── */

/** `grid min-h-11 w-8 place-items-center rounded-lg text-paper/60`: a quiet icon button, so clear glass. */
function DayArrow({ label, icon: Icon, disabled, onPress }: { label: string; icon: ComponentType<LucideProps>; disabled?: boolean; onPress: () => void }) {
  const t = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: Boolean(disabled) }} disabled={disabled} onPress={onPress} style={disabled && styles.faded}>
      {({ pressed }) => (
        <Material spec={clearGlass(t, { lit: pressed })} radius={12} style={styles.arrow}>
          <Icon size={16} color={pressed ? rgb(t, "--paper") : paper(t, 0.6)} strokeWidth={2} />
        </Material>
      )}
    </Pressable>
  );
}

export function WeekStrip({
  date,
  today,
  logged,
  waiting,
  onPick,
}: {
  date: ISODate;
  today: ISODate;
  logged: Set<ISODate>;
  waiting: Set<ISODate>;
  onPick: (d: ISODate) => void;
}) {
  const t = useTheme();
  // Today reads "Today" from 640px, and its weekday on a phone (the web's `sm:` classes).
  const wide = t.layout !== "phone";
  const end = shiftDay(date, 3) < today ? shiftDay(date, 3) : today;
  const days = Array.from({ length: 7 }, (_, i) => shiftDay(end, i - 6));
  return (
    <View style={styles.week}>
      <View style={styles.weekRow}>
        <DayArrow label="Previous day" icon={ChevronLeft} onPress={() => onPick(shiftDay(date, -1))} />
        <View style={styles.days}>
          {days.map((d) => {
            const on = d === date;
            const day = fromISODate(d);
            const state = waiting.has(d) ? ", unsaved changes" : logged.has(d) ? ", logged" : "";
            const shown = d === today && wide ? "Today" : format(day, "EEE");
            const name = `${shown} ${format(day, "d MMMM yyyy")}${d === today && !wide ? ", today" : ""}${state}`;
            const dot = waiting.has(d) ? rgb(t, "--warning") : logged.has(d) ? (on ? rgb(t, "--accent-fg") : rgb(t, "--positive")) : "transparent";
            return (
              <Pressable key={d} accessibilityRole="button" accessibilityLabel={name} accessibilityState={{ selected: on }} onPress={() => onPick(d)} style={styles.dayCell}>
                <Material spec={on ? tintedGlass(t) : {}} radius={16} style={styles.day}>
                  <Text size={9.6} weight={600} leading={1.5} trackingEm={0.08} color={on ? rgb(t, "--accent-fg", 0.85) : paper(t, 0.45)} style={styles.upper} numberOfLines={1}>
                    {shown}
                  </Text>
                  <Text size={15.04} weight={600} leading={1.25} tabular color={on ? rgb(t, "--accent-fg") : paper(t, 0.75)}>
                    {format(day, "d")}
                  </Text>
                  <View style={[styles.dayDot, { backgroundColor: dot }]} />
                </Material>
              </Pressable>
            );
          })}
        </View>
        <DayArrow label="Next day" icon={ChevronRight} disabled={date >= today} onPress={() => onPick(shiftDay(date, 1))} />
      </View>
      <View style={styles.dateRow}>
        <Text size={12} weight={500} leading={16 / 12} alpha={0.65}>
          Date
        </Text>
        <DateField value={date} max={today} onChange={(v) => onPick(parseCaptureDate(v, today))} accessibilityLabel="Date" />
      </View>
    </View>
  );
}

/* ── the status line and the guide ────────────────────────────────── */

export function SaveStatus({ status, onRetry }: { status: { tone: SaveStatusTone; icon: SaveStatusIcon; text: string; retry: boolean }; onRetry: () => void }) {
  const t = useTheme();
  const colour = {
    quiet: paper(t, 0.6),
    danger: rgb(t, "--danger"),
    accent: accentText(t),
    positive: rgb(t, "--positive"),
    warning: rgb(t, "--warning"),
  }[status.tone];
  const icon =
    status.icon === "check" ? <Check size={14} color={colour} strokeWidth={2} />
    : status.icon === "spinner" ? <Spinner size={14} color={colour} />
    : status.icon === "alert" ? <TriangleAlert size={14} color={colour} strokeWidth={2} />
    : status.icon === "cloud-off" ? <CloudOff size={14} color={colour} strokeWidth={2} />
    : <View style={[styles.statusDot, { backgroundColor: rgb(t, "--accent") }]} />;
  return (
    <View style={styles.status} accessibilityLiveRegion="polite">
      {icon}
      <Text size={12.16} weight={500} leading={1.5} color={colour}>
        {status.text}
      </Text>
      {status.retry ? (
        <Pressable accessibilityRole="button" accessibilityLabel="Retry" onPress={onRetry} hitSlop={8} style={styles.retry}>
          <RotateCcw size={12} color={accentText(t)} strokeWidth={2} />
          <Text size={12.16} weight={600} leading={1.5} color={accentText(t)}>
            Retry
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/** `inline-flex min-h-11 gap-1.5 rounded-xl px-2 text-xs font-semibold text-paper/75`, with the guide's name for screen readers. */
export function EntryGuideButton({ guide, onPress }: { guide: EntryGuide; onPress?: () => void }) {
  const t = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`Entry guide · ${guide.title}`} onPress={onPress} style={styles.guideButton}>
      <CircleHelp size={20} color={paper(t, 0.75)} strokeWidth={2} />
      <Text size={12} weight={600} leading={16 / 12} alpha={0.75}>
        Entry guide
      </Text>
    </Pressable>
  );
}

/* ── the tabs ─────────────────────────────────────────────────────── */

const FIGURE: Record<SectionState, { tone: "paper" | "warning" | "positive" | "accent" | "danger"; alpha?: number }> = {
  empty: { tone: "paper", alpha: 0.5 },
  progress: { tone: "warning" },
  complete: { tone: "positive" },
  unsaved: { tone: "accent" },
  error: { tone: "danger" },
  na: { tone: "paper", alpha: 0.4 },
};

/**
 * `grid grid-cols-4 gap-1 rounded-xl border border-line bg-paper/[0.03] p-1`.
 * The chosen tab is a card (`bg-card shadow-soft ring-1 ring-line`); from
 * 640px each tab has its icon and its mark, and from 1024px its figure.
 */
export function CaptureTabs({ section, onSelect, views }: { section: CaptureSection; onSelect: (s: CaptureSection) => void; views: Record<CaptureSection, SectionView> }) {
  const t = useTheme();
  const roomy = t.layout !== "phone";
  const chosen = nestedCard(t, "soft", false);
  const chosenSpec = { ...chosen, boxShadow: `${chosen.boxShadow}, 0 0 0 1px ${line(t)}` };
  return (
    <View accessibilityRole="tablist" accessibilityLabel="Daily Capture sections" style={[styles.tabs, { borderColor: line(t), backgroundColor: wash(t, 0.03) }]}>
      {CAPTURE_TABS.map((s) => {
        const active = section === s.id;
        const v = views[s.id];
        const figure = FIGURE[v.state];
        return (
          <Pressable key={s.id} accessibilityRole="tab" accessibilityLabel={`${s.label}, ${v.text}`} accessibilityState={{ selected: active }} onPress={() => onSelect(s.id)} style={styles.tabCell}>
            <Material spec={active ? chosenSpec : {}} radius={12} style={styles.tab}>
              {roomy ? <TabIcon id={s.id} active={active} state={v.state} /> : null}
              <View style={styles.tabLabel}>
                <Text size={roomy ? 12.48 : 10.56} weight={600} leading={1.25} trackingEm={-0.02} numberOfLines={1} color={active ? rgb(t, "--paper") : paper(t, 0.65)} style={styles.shrink}>
                  {s.label}
                </Text>
                {t.layout === "wide" ? (
                  <Text size={10.56} weight={500} leading={1.25} tabular tone={figure.tone} alpha={figure.alpha}>
                    {v.badge}
                  </Text>
                ) : null}
              </View>
            </Material>
          </Pressable>
        );
      })}
    </View>
  );
}

const TAB_ICONS: Record<(typeof CAPTURE_TABS)[number]["icon"], ComponentType<LucideProps>> = { NotebookPen, Activity, Target, CircleCheck };

function TabIcon({ id, active, state }: { id: CaptureSection; active: boolean; state: SectionState }) {
  const t = useTheme();
  const Icon = TAB_ICONS[CAPTURE_TABS.find((s) => s.id === id)?.icon ?? "NotebookPen"];
  const card = rgb(t, "--card");
  return (
    <View style={styles.tabIcon}>
      <Icon size={16} color={active ? accentText(t) : paper(t, 0.65)} strokeWidth={active ? 2.2 : 1.9} />
      {state === "complete" ? (
        <View style={[styles.tabDone, { backgroundColor: rgb(t, "--positive"), boxShadow: `0 0 0 2px ${card}` } as ViewStyle]}>
          <Check size={7.2} color={card} strokeWidth={4.5} />
        </View>
      ) : state === "unsaved" || state === "error" ? (
        <View style={[styles.tabMark, { backgroundColor: state === "error" ? rgb(t, "--danger") : rgb(t, "--accent"), boxShadow: `0 0 0 2px ${card}` } as ViewStyle]} />
      ) : null}
    </View>
  );
}

/* ── notices and headings ─────────────────────────────────────────── */

/** `rounded-xl border px-3.5 py-2.5 text-[0.78rem]`, quiet or danger. */
export function Notice({ children, tone, action }: { children: ReactNode; tone?: "danger"; action?: ReactNode }) {
  const t = useTheme();
  const danger = tone === "danger";
  return (
    <View
      accessibilityRole={danger ? "alert" : undefined}
      style={[styles.notice, danger ? { borderColor: rgb(t, "--danger", 0.35), backgroundColor: rgb(t, "--danger", 0.1) } : { borderColor: line(t), backgroundColor: wash(t, 0.03) }]}
    >
      {danger ? <TriangleAlert size={14} color={rgb(t, "--danger")} strokeWidth={2} style={styles.noticeIcon} /> : null}
      <Text size={12.48} leading={1.5} alpha={danger ? 0.85 : 0.7} style={styles.flex}>
        {children}
      </Text>
      {action}
    </View>
  );
}

/** An accent text link with the arrow out: "My Health ↗", "Manage goals ↗". */
export function AccentLink({ label, onPress, size = 12.48, style }: { label: string; onPress: () => void; size?: number; style?: StyleProp<ViewStyle> }) {
  const t = useTheme();
  return (
    <Pressable accessibilityRole="link" accessibilityLabel={label} onPress={onPress} hitSlop={8} style={[styles.link, style]}>
      <Text size={size} weight={600} leading={1.5} color={accentText(t)}>
        {label}
      </Text>
      <ArrowUpRight size={14} color={accentText(t)} strokeWidth={2} />
    </Pressable>
  );
}

/** A tab's heading: `text-[1.02rem]` title, a line, and a link. */
export function PanelIntro({ title, text, link }: { title: string; text: string; link?: { label: string; onPress: () => void } }) {
  return (
    <View style={styles.intro}>
      <View style={styles.shrink}>
        <Text size={16.32} weight={600} leading={1.5} trackingEm={-0.02} accessibilityRole="header">
          {title}
        </Text>
        <Text size={12.8} leading={1.5} alpha={0.6} style={styles.mt2}>
          {text}
        </Text>
      </View>
      {link ? <AccentLink label={link.label} onPress={link.onPress} /> : null}
    </View>
  );
}

/** A titled block of fields (journal-editor.tsx, `Section`): `space-y-2.5`, the heading at 0.78rem. */
export function Section({ title, aside, hint, children, edited }: { title: string; aside?: string; hint?: string; children: ReactNode; edited?: boolean }) {
  return (
    <View style={styles.section}>
      <View style={styles.sectionHead}>
        <Text size={12.48} weight={600} leading={1.5} trackingEm={-0.02} alpha={0.8} accessibilityRole="header">
          {title}
        </Text>
        {aside ? (
          <Text size={12} leading={16 / 12} alpha={0.55}>
            {aside}
          </Text>
        ) : null}
      </View>
      {hint ? (
        <Text size={11.2} leading={1.5} alpha={0.45} style={styles.hint}>
          {hint}
        </Text>
      ) : null}
      {children}
      {edited ? <EditOutline compact /> : null}
    </View>
  );
}

/* ── the example under each tab ───────────────────────────────────── */

const EFFECT_TONE: Record<GuideEffectKind, BadgeTone> = { automatic: "accent", optional: "outline", next: "default" };

/** What a useful entry looks like, and what saving it does elsewhere. Words only: never a record. */
export function GuideExample({ guide }: { guide: EntryGuide }) {
  const t = useTheme();
  return (
    <View style={styles.example}>
      <View accessibilityLabel={`Example: ${guide.example.title}`} style={[styles.exampleCard, { borderColor: line(t), backgroundColor: wash(t, 0.03) }]}>
        <View style={styles.exampleHead}>
          <Text size={13.12} weight={600} leading={1.5} trackingEm={-0.025} accessibilityRole="header">
            {guide.example.title}
          </Text>
          <Text size={10.88} weight={600} leading={1.5} trackingEm={0.08} alpha={0.5} style={styles.upper}>
            Example · not saved
          </Text>
        </View>
        <View style={styles.exampleFields}>
          {guide.example.fields.map(([label, value]) => (
            <Fragment key={label}>
              <Text size={12.8} leading={1.5} alpha={0.55}>
                {label}
              </Text>
              <Text size={12.8} weight={500} leading={1.5}>
                {value}
              </Text>
            </Fragment>
          ))}
        </View>
      </View>

      <View accessibilityLabel="When you save">
        <Text size={13.12} weight={600} leading={1.5} trackingEm={-0.025} accessibilityRole="header">
          When you save
        </Text>
        <View style={styles.effects}>
          {guide.effects.map((e) => (
            <View key={`${e.module}:${e.text}`} style={styles.effect}>
              <ArrowRight size={14} color={accentText(t)} strokeWidth={2} style={styles.effectArrow} />
              <View style={styles.flex}>
                <View style={styles.effectHead}>
                  <Text size={12.8} weight={600} leading={1.625}>
                    {e.module}
                  </Text>
                  <Badge label={EFFECT_LABEL[e.kind]} tone={EFFECT_TONE[e.kind]} />
                </View>
                <Text size={12.8} leading={1.625} alpha={0.75}>
                  {e.text}
                </Text>
              </View>
            </View>
          ))}
        </View>
        {guide.note ? (
          <View style={styles.note}>
            <Info size={14} color={paper(t, 0.6)} strokeWidth={2} style={styles.noteIcon} />
            <Text size={12.48} leading={1.625} alpha={0.6} style={styles.flex}>
              {guide.note}
            </Text>
          </View>
        ) : null}
      </View>
    </View>
  );
}

/** `details.mt-5 rounded-2xl border border-line bg-paper/[0.02] px-4 py-3`, closed until asked for. */
export function SectionGuide({ section }: { section: CaptureSection }) {
  const t = useTheme();
  const [open, setOpen] = useState(false);
  return (
    <View style={[styles.guide, { borderColor: line(t), backgroundColor: wash(t, 0.02) }]}>
      <Disclosure chevron="right" title="Example entry and what saving does" open={open} onToggle={() => setOpen((o) => !o)} bodyStyle={styles.guideBody}>
        <GuideExample guide={entryGuideForSection(section)} />
      </Disclosure>
    </View>
  );
}

/** A hairline between the bays of a sheet (`divide-y divide-line`, `border-t border-line`). */
export function Rule() {
  const t = useTheme();
  return <View style={[styles.rule, { backgroundColor: line(t) }]} />;
}

/** A dashed hairline box: the empty states ("Nothing on the revision queue…", the demo's files). */
export function dashedBox(t: ReturnType<typeof useTheme>): ViewStyle {
  return { borderWidth: 1, borderStyle: "dashed", borderColor: paperBorder(t, 0.12), borderRadius: 16 };
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  shrink: { flexShrink: 1, minWidth: 0 },
  faded: { opacity: 0.35 },
  upper: { textTransform: "uppercase" },
  mt2: { marginTop: 2 },
  week: { gap: 8 },
  weekRow: { flexDirection: "row", alignItems: "center", gap: 4, minWidth: 0 },
  arrow: { width: 32, minHeight: 44, alignItems: "center", justifyContent: "center" },
  days: { flex: 1, minWidth: 0, flexDirection: "row", gap: 4 },
  dayCell: { flex: 1, minWidth: 0 },
  day: { alignItems: "center", gap: 2, paddingVertical: 6 },
  dayDot: { width: 6, height: 6, borderRadius: 3 },
  dateRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  status: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 6, minHeight: 20, flexShrink: 1 },
  statusDot: { width: 8, height: 8, borderRadius: 4 },
  retry: { flexDirection: "row", alignItems: "center", gap: 4 },
  guideButton: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, minHeight: 44, paddingHorizontal: 8, borderRadius: 16, flexShrink: 0 },
  tabs: { flexDirection: "row", gap: 4, padding: 4, borderWidth: 1, borderRadius: 16 },
  tabCell: { flex: 1, minWidth: 0 },
  tab: { minHeight: 44, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, paddingHorizontal: 4, paddingVertical: 8 },
  tabLabel: { flexDirection: "row", alignItems: "baseline", justifyContent: "center", gap: 6, minWidth: 0, maxWidth: "100%" },
  tabIcon: { width: 24, height: 24, alignItems: "center", justifyContent: "center", flexShrink: 0 },
  tabDone: { position: "absolute", right: -4, top: -4, width: 12, height: 12, borderRadius: 6, alignItems: "center", justifyContent: "center" },
  tabMark: { position: "absolute", right: -2, top: -2, width: 8, height: 8, borderRadius: 4 },
  notice: { flexDirection: "row", flexWrap: "wrap", alignItems: "flex-start", columnGap: 12, rowGap: 4, borderWidth: 1, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 10 },
  noticeIcon: { marginTop: 2 },
  link: { flexDirection: "row", alignItems: "center", gap: 4 },
  intro: { flexDirection: "row", flexWrap: "wrap", alignItems: "flex-end", justifyContent: "space-between", gap: 8, paddingHorizontal: 4 },
  section: { gap: 10 },
  sectionHead: { flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", gap: 12 },
  hint: { marginTop: -6 },
  example: { gap: 16 },
  exampleCard: { borderWidth: 1, borderStyle: "dashed", borderRadius: 20, padding: 16 },
  exampleHead: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 8 },
  exampleFields: { marginTop: 12, gap: 8 },
  effects: { marginTop: 8, gap: 8 },
  effect: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
  effectArrow: { marginTop: 4 },
  effectHead: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: 8 },
  note: { marginTop: 12, flexDirection: "row", alignItems: "flex-start", gap: 8 },
  noteIcon: { marginTop: 2 },
  guide: { marginTop: 20, borderWidth: 1, borderRadius: 20, paddingHorizontal: 16, paddingVertical: 12 },
  guideBody: { paddingTop: 12, paddingBottom: 4 },
  rule: { height: 1 },
});
