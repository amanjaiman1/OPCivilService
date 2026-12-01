/*
 * The notification centre's settings (the web's SettingsPane,
 * components/notifications/settings-pane.tsx): delivery, the categories and
 * each rule, in the account's synced notification settings, so muting a
 * rule on the phone mutes it on the web too.
 *
 * System notifications: the web asks the browser for permission at the top
 * of this pane, and offers push once it has it. The app shows no system
 * notifications yet (push is not built), so it says so there instead, in
 * the words the web uses where a browser can't show any.
 */
import type { ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { BellOff, Check, ChevronDown } from "lucide-react-native";
import { CATEGORY_LABEL, RULES, type Category, type NotifySettings, type RuleId } from "@/lib/notifications";
import { useChronicle } from "@/lib/store";
import { SelectField } from "~/components/Field";
import { Material } from "~/components/Material";
import { Switch } from "~/components/Switch";
import { Text } from "~/components/Text";
import { clearGlass, nestedCard, selectedChip } from "~/design/materials";
import { accentText, line, paper, rgb, wash } from "~/design/tokens";
import { useTheme } from "~/theme/ThemeProvider";

const HOURS = Array.from({ length: 24 }, (_, h) => ({ value: String(h), label: `${String(h).padStart(2, "0")}:00` }));
const PER_DAY = [1, 2, 3, 4, 6, 8, 12].map((n) => ({ value: String(n), label: String(n) }));

/** A setting: its name and line on the left, its control on the right (`py-2.5`, ruled between). */
function Row({ title, hint, first = false, children }: { title: string; hint?: string; first?: boolean; children: ReactNode }) {
  const t = useTheme();
  return (
    <View style={[styles.row, !first && { borderTopWidth: 1, borderTopColor: line(t) }]}>
      <View style={styles.shrink}>
        <Text size={14} leading={20 / 14}>
          {title}
        </Text>
        {hint ? (
          <Text size={12} leading={16 / 12} alpha={0.45} style={styles.mt2}>
            {hint}
          </Text>
        ) : null}
      </View>
      {children}
    </View>
  );
}

/**
 * A browser select in a pill (`h-9 rounded-full border border-line bg-card px-3 text-xs`): a card
 * surface inside the panel, the value and the browser's arrow. It opens the app's list of choices.
 */
function PillSelect({ value, options, onChange, label }: { value: number; options: { value: string; label: string }[]; onChange: (v: number) => void; label: string }) {
  const t = useTheme();
  return (
    <SelectField
      value={String(value)}
      options={options}
      onChange={(v) => onChange(Number(v))}
      label={label}
      accessibilityLabel={label}
      renderTrigger={(shown) => (
        <Material spec={nestedCard(t, "none")} radius={999} style={styles.pill}>
          <Text size={12} leading={16 / 12} tabular style={styles.pillText}>
            {shown}
          </Text>
          <ChevronDown size={14} color={paper(t)} strokeWidth={2.75} />
        </Material>
      )}
    />
  );
}

/** A category to hear about, or not: the accent's wash and a tick while it's on. */
function CategoryChip({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  const t = useTheme();
  return (
    <Pressable accessibilityRole="togglebutton" accessibilityLabel={label} accessibilityState={{ checked: on }} onPress={onPress}>
      {({ pressed }) => (
        <Material
          spec={on ? { ...selectedChip(t, { lit: pressed }), borderWidth: 1, borderColor: rgb(t, "--accent", 0.4) } : clearGlass(t, { bordered: true, lit: pressed })}
          radius={999}
          style={styles.chip}
        >
          {on ? <Check size={12} color={accentText(t)} strokeWidth={2} /> : null}
          <Text size={12} weight={500} leading={16 / 12} color={on ? paper(t) : pressed ? paper(t, 0.7) : paper(t, 0.4)}>
            {label}
          </Text>
        </Material>
      )}
    </Pressable>
  );
}

export function SettingsPane({ settings }: { settings: NotifySettings }) {
  const t = useTheme();
  const update = useChronicle((s) => s.updateNotifySettings);
  const toggleRule = (id: RuleId) =>
    update({ mutedRules: settings.mutedRules.includes(id) ? settings.mutedRules.filter((r) => r !== id) : [...settings.mutedRules, id] });
  const toggleCategory = (c: Category) =>
    update({ mutedCategories: settings.mutedCategories.includes(c) ? settings.mutedCategories.filter((x) => x !== c) : [...settings.mutedCategories, c] });
  const categories = [...new Set(RULES.map((r) => r.category))];

  return (
    <View style={styles.sections}>
      <View style={[styles.notice, { borderColor: line(t), backgroundColor: wash(t, 0.04) }]}>
        <BellOff size={16} color={paper(t, 0.45)} strokeWidth={2} style={styles.noticeIcon} />
        <Text size={12} leading={1.625} alpha={0.6} style={styles.shrink}>
          This app can&apos;t show system notifications yet. The list above still works — it&apos;s computed from your own data, not pushed to you.
        </Text>
      </View>

      <View>
        <Text variant="eyebrow" accessibilityRole="header" style={styles.mb4}>
          Delivery
        </Text>
        <Row first title="Daily digest" hint="One summary a day instead of a toast per thing.">
          <Switch label="Daily digest" checked={settings.digest} onChange={(v) => update({ digest: v })} />
        </Row>
        {settings.digest ? (
          <Row title="Digest time" hint="When the summary arrives.">
            <PillSelect label="Digest hour" value={settings.digestHour} options={HOURS} onChange={(v) => update({ digestHour: v })} />
          </Row>
        ) : (
          <>
            <Row title="Quiet hours" hint="Nothing is delivered inside this window. The list still fills up.">
              <View style={styles.between}>
                <PillSelect label="Quiet from" value={settings.quietFrom} options={HOURS} onChange={(v) => update({ quietFrom: v })} />
                <Text size={12} leading={16 / 12} alpha={0.4}>
                  to
                </Text>
                <PillSelect label="Quiet to" value={settings.quietTo} options={HOURS} onChange={(v) => update({ quietTo: v })} />
              </View>
            </Row>
            <Row title="Most per day" hint="Critical warnings ignore this limit.">
              <PillSelect label="Maximum per day" value={settings.maxPerDay} options={PER_DAY} onChange={(v) => update({ maxPerDay: v })} />
            </Row>
          </>
        )}
        <Row title="Remind me after" hint="When an unlogged day or an unticked habit becomes worth mentioning.">
          <PillSelect label="Reminder hour" value={settings.reminderHour} options={HOURS} onChange={(v) => update({ reminderHour: v })} />
        </Row>
      </View>

      <View>
        <Text variant="eyebrow" accessibilityRole="header" style={styles.mb10}>
          Categories
        </Text>
        <View style={styles.chips}>
          {categories.map((c) => (
            <CategoryChip key={c} label={CATEGORY_LABEL[c]} on={!settings.mutedCategories.includes(c)} onPress={() => toggleCategory(c)} />
          ))}
        </View>
      </View>

      <View>
        <Text variant="eyebrow" accessibilityRole="header" style={styles.mb4}>
          What to watch for
        </Text>
        {RULES.map((r, i) => {
          const categoryMuted = settings.mutedCategories.includes(r.category);
          return (
            <Row key={r.id} first={i === 0} title={r.label} hint={r.description}>
              <Switch label={r.label} disabled={categoryMuted} checked={!categoryMuted && !settings.mutedRules.includes(r.id)} onChange={() => toggleRule(r.id)} />
            </Row>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  shrink: { flexShrink: 1, minWidth: 0 },
  mt2: { marginTop: 2 },
  mb4: { marginBottom: 4 },
  mb10: { marginBottom: 10 },
  sections: { gap: 24 },
  row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 16, paddingVertical: 10 },
  between: { flexDirection: "row", alignItems: "center", gap: 6, flexShrink: 0 },
  pill: { height: 36, minWidth: 80, flexDirection: "row", alignItems: "center", gap: 10, paddingLeft: 16, paddingRight: 10 },
  pillText: { flexShrink: 0 },
  notice: { flexDirection: "row", gap: 12, borderWidth: 1, borderRadius: 20, padding: 14 },
  noticeIcon: { marginTop: 2 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  chip: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 12, paddingVertical: 6 },
});
