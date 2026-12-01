/*
 * Appearance (the web's AppearanceModal and AppearanceControls,
 * components/layout/appearance.tsx), as a phone shows it: a sheet with the
 * three themes as cards, each a miniature of the theme in its own colours
 * and glass, then Reduce transparency, the clock, installing, and the way
 * to Settings. Every choice is the account's, in the shared store, so it
 * syncs with the web.
 *
 * Installing: the web offers to install itself as an app, and once
 * installed says so. This is the app, so it says so here.
 */
import type { ComponentType, ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { ArrowRight, Check, Clock, Flower2, Moon, Sun, type LucideProps } from "lucide-react-native";
import { deviceTimeFormat } from "@/lib/sleep";
import { useChronicle } from "@/lib/store";
import { THEME_MODES } from "@/lib/theme";
import type { ThemeMode, TimeFormat } from "@/lib/types";
import { Material } from "~/components/Material";
import { Sheet } from "~/components/Sheet";
import { Switch } from "~/components/Switch";
import { Text } from "~/components/Text";
import { accentFill, backdrop, clearGlass, nestedCard, selectedChip } from "~/design/materials";
import { accentText, line, paper, paperBorder, rgb } from "~/design/tokens";
import { ThemeProvider, useTheme } from "~/theme/ThemeProvider";

const MODE_ICON: Record<ThemeMode, ComponentType<LucideProps>> = { light: Sun, dark: Moon, lavender: Flower2 };

const REDUCE_HINT =
  "Nearly solid panels and no blur, in any theme, for easier reading. Devices that ask for less transparency get this automatically.";

/** A small heading for a group of settings (`mb-3 text-sm font-semibold`). */
function GroupTitle({ children }: { children: ReactNode }) {
  return (
    <Text size={14} weight={600} leading={20 / 14} trackingEm={-0.025} accessibilityRole="header" style={styles.groupTitle}>
      {children}
    </Text>
  );
}

/**
 * A miniature of a theme in its own colours and glass: the backdrop, a
 * sidebar and a page pane, a line of text and the accent. It follows
 * Reduce transparency too, so it shows what you'll get.
 */
function ThemePreview({ mode, reduced }: { mode: ThemeMode; reduced: boolean }) {
  return (
    <ThemeProvider savedTheme={mode} reduceTransparency={reduced}>
      <PreviewBody />
    </ThemeProvider>
  );
}

function PreviewBody() {
  const p = useTheme();
  const quiet = rgb(p, "--paper", 0.3);
  return (
    <View
      style={[styles.preview, { borderColor: line(p), backgroundColor: rgb(p, "--ink") }]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Material spec={backdrop(p)} style={StyleSheet.absoluteFill} />
      <Material spec={nestedCard(p, "none")} radius={12} style={styles.rail}>
        <Material spec={accentFill(p)} radius={4} style={styles.railDot} />
        <View style={[styles.railLine, { backgroundColor: quiet }]} />
        <View style={[styles.railLine, { backgroundColor: quiet }]} />
      </Material>
      <Material spec={nestedCard(p, "soft")} radius={12} style={styles.pane}>
        <View style={[styles.paneTitle, { backgroundColor: rgb(p, "--paper", 0.7) }]} />
        <View style={[styles.paneLine, { backgroundColor: quiet }]} />
        <Material spec={accentFill(p)} radius={5} style={styles.paneButton} />
      </Material>
    </View>
  );
}

/** A theme to choose: its preview and its name, ringed in the accent when it's the one in use. */
function ThemeCard({ mode, label, active, reduced, onPress }: { mode: ThemeMode; label: string; active: boolean; reduced: boolean; onPress: () => void }) {
  const t = useTheme();
  const Icon = MODE_ICON[mode];
  return (
    <Pressable accessibilityRole="radio" accessibilityLabel={label} accessibilityState={{ checked: active }} onPress={onPress} style={styles.cell}>
      {({ pressed }) => (
        <View
          style={[
            styles.card,
            { borderColor: active ? rgb(t, "--accent") : pressed ? paperBorder(t, 0.3) : line(t) },
            active && { boxShadow: `0 0 0 1px ${rgb(t, "--accent", 0.4)}` },
          ]}
        >
          <ThemePreview mode={mode} reduced={reduced} />
          <View style={styles.cardLabel}>
            <Icon size={14} color={paper(t)} strokeWidth={2} />
            <Text size={12.8} weight={600} leading={1.5}>
              {label}
            </Text>
          </View>
          {active ? (
            <Material spec={accentFill(t)} radius={10} style={styles.check}>
              <Check size={12} color={rgb(t, "--accent-fg")} strokeWidth={2} />
            </Material>
          ) : null}
        </View>
      )}
    </Pressable>
  );
}

/**
 * A clock choice: a clear glass pill, or the accent's wash with the clock
 * when chosen. Without the web's backdrop blur, as for the switch: over the
 * sheet's own glass it shows nothing.
 */
function ClockChip({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  const t = useTheme();
  return (
    <Pressable accessibilityRole="radio" accessibilityLabel={label} accessibilityState={{ checked: on }} onPress={onPress}>
      {({ pressed }) => (
        <Material
          spec={
            on
              ? { ...selectedChip(t, { lit: pressed }), borderWidth: 1, borderColor: rgb(t, "--accent", 0.4) }
              : clearGlass(t, { bordered: true, lit: pressed })
          }
          radius={999}
          style={styles.chip}
        >
          {on ? <Clock size={12} color={accentText(t)} strokeWidth={2} /> : null}
          <Text size={12} weight={600} leading={16 / 12} color={on ? accentText(t) : pressed ? paper(t) : paper(t, 0.65)}>
            {label}
          </Text>
        </Material>
      )}
    </Pressable>
  );
}

/** The theme cards, two to a row as on a phone, the switch and the clock. */
function AppearanceControls() {
  const t = useTheme();
  const mode = useChronicle((s) => s.themeMode);
  const setThemeMode = useChronicle((s) => s.setThemeMode);
  const reduced = useChronicle((s) => s.reduceTransparency) === true;
  const setReduced = useChronicle((s) => s.setReduceTransparency);
  const timeFormat = useChronicle((s) => s.profile.timeFormat);
  const updateProfile = useChronicle((s) => s.updateProfile);
  const device = deviceTimeFormat();
  const clocks: { id: TimeFormat | undefined; label: string }[] = [
    { id: undefined, label: `Device · ${device === "12h" ? "11:30 PM" : "23:30"}` },
    { id: "12h", label: "12-hour · 11:30 PM" },
    { id: "24h", label: "24-hour · 23:30" },
  ];
  const rows = [THEME_MODES.slice(0, 2), THEME_MODES.slice(2)];

  return (
    <>
      <View>
        <GroupTitle>Theme</GroupTitle>
        <View accessibilityRole="radiogroup" accessibilityLabel="Theme" style={styles.grid}>
          {rows.map((row, r) => (
            <View key={r} style={styles.row}>
              {row.map((m) => (
                <ThemeCard key={m.id} mode={m.id} label={m.label} active={mode === m.id} reduced={reduced} onPress={() => setThemeMode(m.id)} />
              ))}
              {row.length === 1 ? <View style={styles.cell} /> : null}
            </View>
          ))}
        </View>
      </View>

      <View style={[styles.reduce, { borderColor: line(t) }]}>
        <View style={styles.flex}>
          <Text size={14} weight={600} leading={20 / 14}>
            Reduce transparency
          </Text>
          <Text size={12} leading={1.625} alpha={0.6} style={styles.mt2}>
            {REDUCE_HINT}
          </Text>
        </View>
        <Switch checked={reduced} onChange={setReduced} label="Reduce transparency" hint={REDUCE_HINT} />
      </View>

      <View>
        <GroupTitle>Clock</GroupTitle>
        <View accessibilityRole="radiogroup" accessibilityLabel="Clock" style={styles.chips}>
          {clocks.map((o) => (
            <ClockChip key={o.label} label={o.label} on={timeFormat === o.id} onPress={() => updateProfile({ timeFormat: o.id })} />
          ))}
        </View>
      </View>
    </>
  );
}

/** Installing as an app: on the web it offers to; here it is the app, as the installed web app says. */
function Installed() {
  const t = useTheme();
  return (
    <View style={[styles.install, { borderTopColor: line(t) }]}>
      <Text variant="eyebrow" style={styles.mb4}>
        Install as an app
      </Text>
      <Text size={12} leading={1.625} alpha={0.45} style={styles.mb12}>
        Add DoOrDie to your home screen or desktop for a full-screen, offline-capable app — your data stays on the device and syncs when you&apos;re back online.
      </Text>
      <View style={[styles.installed, { borderColor: rgb(t, "--accent", 0.3), backgroundColor: rgb(t, "--accent", 0.1) }]}>
        <Check size={14} color={accentText(t)} strokeWidth={2} />
        <Text size={12} leading={16 / 12} alpha={0.8} style={styles.flex}>
          You&apos;re using DoOrDie as an installed app.
        </Text>
      </View>
    </View>
  );
}

export function AppearanceSheet({ open, onClose, onNavigate }: { open: boolean; onClose: () => void; onNavigate: (href: string) => void }) {
  return (
    <Sheet open={open} onClose={onClose} title="Appearance" description="Personalise how your chronicle looks. Saved with your account.">
      <AppearanceBody onClose={onClose} onNavigate={onNavigate} />
    </Sheet>
  );
}

function AppearanceBody({ onClose, onNavigate }: { onClose: () => void; onNavigate: (href: string) => void }) {
  const t = useTheme();
  const label = "Profile, notifications, backups and your account";
  return (
    <View style={styles.body}>
      <AppearanceControls />
      <Installed />
      <Pressable
        accessibilityRole="link"
        accessibilityLabel={label}
        onPress={() => {
          onClose();
          onNavigate("/settings");
        }}
      >
        {({ pressed }) => (
          <View style={[styles.settings, { borderColor: pressed ? paperBorder(t, 0.25) : line(t) }]}>
            <Text size={14} weight={500} leading={20 / 14} color={pressed ? paper(t) : paper(t, 0.75)} style={styles.shrink}>
              {label}
            </Text>
            <ArrowRight size={16} color={pressed ? paper(t) : paper(t, 0.75)} strokeWidth={2} />
          </View>
        )}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  shrink: { flexShrink: 1, minWidth: 0 },
  mt2: { marginTop: 2 },
  mb4: { marginBottom: 4 },
  mb12: { marginBottom: 12 },
  body: { gap: 28 },
  groupTitle: { marginBottom: 12 },
  grid: { gap: 8 },
  row: { flexDirection: "row", gap: 8 },
  cell: { flex: 1, minWidth: 0 },
  card: { alignItems: "flex-start", gap: 8, borderWidth: 1, borderRadius: 20, padding: 8 },
  cardLabel: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 2, minWidth: 0 },
  check: { position: "absolute", top: 12, right: 12, width: 20, height: 20, alignItems: "center", justifyContent: "center" },
  preview: { alignSelf: "stretch", height: 80, flexDirection: "row", gap: 6, overflow: "hidden", borderWidth: 1, borderRadius: 16, padding: 8 },
  rail: { width: 28, alignItems: "center", gap: 6, paddingVertical: 8 },
  railDot: { width: 8, height: 8 },
  railLine: { width: 12, height: 4, borderRadius: 2 },
  pane: { flex: 1, justifyContent: "space-between", padding: 8 },
  paneTitle: { width: 56, maxWidth: "100%", height: 6, borderRadius: 3 },
  paneLine: { width: 80, maxWidth: "100%", height: 4, borderRadius: 2 },
  paneButton: { width: 40, maxWidth: "100%", height: 10 },
  reduce: { flexDirection: "row", alignItems: "flex-start", gap: 16, borderWidth: 1, borderRadius: 20, padding: 16 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  chip: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 14, paddingVertical: 6 },
  install: { borderTopWidth: 1, paddingTop: 24 },
  installed: { flexDirection: "row", alignItems: "center", gap: 8, borderWidth: 1, borderRadius: 16, paddingHorizontal: 12, paddingVertical: 10 },
  settings: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 0, borderWidth: 1, borderRadius: 20, paddingHorizontal: 16, paddingVertical: 12 },
});
