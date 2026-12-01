/*
 * Clock times for sleep (src/components/sleep/time-field.tsx and the
 * `SleepTimes` row of sleep-editor.tsx):
 *
 * - `TimeField`: one time, shown large on the field glass, with the day it
 *   falls on. A tap opens the picker.
 * - `TimeSheet`: the picker. Two taps, an hour then a minute, and it
 *   closes; ±5 nudges the minute; AM/PM is one switch that starts where
 *   that time usually is; the time can be typed too ("2330", "11:30 pm").
 * - `SleepTimes`: bedtime and wake-up side by side, and how long that is,
 *   worked out by the shared sleep rules as you pick.
 */
import { useMemo, useState, type ComponentType } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { ArrowRight, Minus, Moon, Plus, Sunrise, TriangleAlert, X, type LucideProps } from "lucide-react-native";
import {
  bedDateFor,
  checkSleep,
  clockDelta,
  clockMinutes,
  clockParts,
  formatClock,
  formatDuration,
  nightLabel,
  parseClock,
  shortDay,
  targetMinutes,
  toClock,
  type SleepCheck,
} from "@/lib/sleep";
import { shiftDay } from "@/lib/life";
import type { ISODate, SleepTarget, TimeFormat } from "@/lib/types";
import { Button } from "~/components/Button";
import { TextField } from "~/components/Field";
import { Material } from "~/components/Material";
import { Sheet } from "~/components/Sheet";
import { Text } from "~/components/Text";
import { field, nestedCard, tintedGlass } from "~/design/materials";
import { accentText, paper, paperBorder, rgb } from "~/design/tokens";
import { useTheme } from "~/theme/ThemeProvider";

/** `tracking-tightest`. */
const TIGHTEST = -0.045;

/** Toggle buttons in a grid of `columns`: the hours, the minutes. */
function OptionGrid({
  label,
  options,
  value,
  columns,
  onSelect,
}: {
  label: string;
  options: { value: number; text: string; aria: string }[];
  value: number | null;
  columns: number;
  onSelect: (v: number) => void;
}) {
  const t = useTheme();
  const rows: (typeof options)[] = [];
  for (let i = 0; i < options.length; i += columns) rows.push(options.slice(i, i + columns));
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={styles.grid}>
      {rows.map((row, r) => (
        <View key={r} style={styles.gridRow}>
          {row.map((o) => {
            const on = o.value === value;
            return (
              <Pressable
                key={o.value}
                accessibilityRole="button"
                accessibilityLabel={o.aria}
                accessibilityState={{ selected: on }}
                onPress={() => onSelect(o.value)}
                style={styles.flex}
              >
                <Material
                  spec={on ? { ...tintedGlass(t), borderColor: rgb(t, "--accent"), borderWidth: 1 } : field(t)}
                  radius={16}
                  style={styles.option}
                >
                  <Text size={14} weight={600} leading={20 / 14} tabular color={on ? rgb(t, "--accent-fg") : paper(t, 0.8)}>
                    {o.text}
                  </Text>
                </Material>
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}

/** The ±5 minute buttons: `field h-11 w-11 rounded-full`. */
function Nudge({ label, icon: Icon, disabled, onPress }: { label: string; icon: ComponentType<LucideProps>; disabled: boolean; onPress: () => void }) {
  const t = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled }} disabled={disabled} onPress={onPress} style={disabled && styles.disabled}>
      <Material spec={field(t)} radius={22} style={styles.nudge}>
        <Icon size={16} color={paper(t, 0.7)} strokeWidth={2} />
      </Material>
    </Pressable>
  );
}

export function TimeSheet({
  open,
  onClose,
  title,
  description,
  value,
  onChange,
  format,
  context,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  value: string;
  onChange: (hhmm: string) => void;
  format: TimeFormat;
  context?: "bed" | "wake";
}) {
  if (!open) return null;
  return <TimeSheetBody onClose={onClose} title={title} description={description} value={value} onChange={onChange} format={format} context={context} />;
}

/** Mounted on opening, so each opening starts from the field's value, as the web's reset on open does. */
function TimeSheetBody({
  onClose,
  title,
  description,
  value,
  onChange,
  format,
  context,
}: {
  onClose: () => void;
  title: string;
  description?: string;
  value: string;
  onChange: (hhmm: string) => void;
  format: TimeFormat;
  context?: "bed" | "wake";
}) {
  const t = useTheme();
  const [draft, setDraft] = useState<string>(value);
  const [pm, setPm] = useState(() => {
    const m = clockMinutes(value);
    return m != null ? m >= 720 : context !== "wake";
  });
  const [typed, setTyped] = useState("");
  const [typedError, setTypedError] = useState<string | null>(null);

  const minutes = clockMinutes(draft);
  const hour24 = minutes == null ? null : Math.floor(minutes / 60);
  const minute = minutes == null ? null : minutes % 60;

  const hourOptions = useMemo(() => {
    if (format === "24h") return Array.from({ length: 24 }, (_, h) => ({ value: h, text: String(h).padStart(2, "0"), aria: `${h} hours` }));
    return [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((h) => ({ value: (h % 12) + (pm ? 12 : 0), text: String(h), aria: `${h} ${pm ? "PM" : "AM"}` }));
  }, [format, pm]);
  const minuteOptions = useMemo(
    () => Array.from({ length: 12 }, (_, i) => ({ value: i * 5, text: `:${String(i * 5).padStart(2, "0")}`, aria: `${i * 5} minutes` })),
    [],
  );

  const commit = (hhmm: string) => {
    onChange(hhmm);
    onClose();
  };
  const pickHour = (h: number) => setDraft(toClock(h * 60 + (minute ?? 0)));
  const pickMinute = (m: number) => {
    if (hour24 != null) commit(toClock(hour24 * 60 + m));
  };
  const setMeridiem = (next: boolean) => {
    setPm(next);
    if (hour24 != null && minutes != null && next !== hour24 >= 12) setDraft(toClock(minutes + (next ? 720 : -720)));
  };
  const nudge = (delta: number) => {
    if (minutes == null) return;
    const next = toClock(minutes + delta);
    setDraft(next);
    setPm((clockMinutes(next) as number) >= 720);
  };
  const applyTyped = () => {
    const parsed = parseClock(typed, { format, context });
    if (!parsed) {
      setTypedError("Couldn't read that. Try 23:30, 2330 or 11:30 pm.");
      return;
    }
    commit(parsed);
  };
  const parts = clockParts(draft, format);

  return (
    <Sheet
      open
      onClose={onClose}
      title={title}
      description={description}
      footer={
        <>
          {value ? <Button variant="subtle" size="sm" label="Clear" icon={X} onPress={() => commit("")} style={styles.clear} /> : null}
          <Button variant="ghost" size="sm" label="Cancel" onPress={onClose} />
          <Button size="sm" label="Done" disabled={!draft} onPress={() => (draft ? commit(draft) : onClose())} />
        </>
      }
    >
      <View style={styles.sheetBody}>
        <View style={styles.readout}>
          <Nudge label="5 minutes earlier" icon={Minus} disabled={minutes == null} onPress={() => nudge(-5)} />
          <Text size={38.4} weight={700} leading={1} trackingEm={TIGHTEST} tabular accessibilityLiveRegion="polite" style={styles.centre}>
            {parts.main}
            {parts.suffix ? (
              <Text size={18} weight={600} leading={1} alpha={0.6}>
                {" "}
                {parts.suffix}
              </Text>
            ) : null}
          </Text>
          <Nudge label="5 minutes later" icon={Plus} disabled={minutes == null} onPress={() => nudge(5)} />
        </View>

        {format === "12h" ? (
          <Material spec={nestedCard(t, "soft")} radius={999} style={styles.meridiem} accessibilityRole="radiogroup" accessibilityLabel="AM or PM">
            {[
              { label: "AM", on: !pm, value: false },
              { label: "PM", on: pm, value: true },
            ].map((o) => (
              <Pressable key={o.label} accessibilityRole="button" accessibilityState={{ selected: o.on }} accessibilityLabel={o.label} onPress={() => setMeridiem(o.value)}>
                <Material spec={o.on ? tintedGlass(t) : {}} radius={999} style={styles.meridiemOption}>
                  <Text size={12} weight={600} leading={16 / 12} color={o.on ? rgb(t, "--accent-fg") : paper(t, 0.6)}>
                    {o.label}
                  </Text>
                </Material>
              </Pressable>
            ))}
          </Material>
        ) : null}

        <View>
          <Text variant="eyebrow" style={styles.mb8}>
            Hour
          </Text>
          <OptionGrid label="Hour" options={hourOptions} value={hour24} columns={6} onSelect={pickHour} />
        </View>
        <View>
          <Text variant="eyebrow" style={styles.mb8}>
            Minute
            {hour24 == null ? (
              <Text variant="eyebrow" alpha={0.45}>
                {" "}· pick an hour first
              </Text>
            ) : null}
          </Text>
          <OptionGrid label="Minute" options={minuteOptions} value={minute != null && minute % 5 === 0 ? minute : null} columns={6} onSelect={pickMinute} />
        </View>

        <View>
          <Text size={11.52} weight={600} leading={1.5} alpha={0.6} style={styles.mb6}>
            Or type it
          </Text>
          <View style={styles.typeRow}>
            <TextField
              value={typed}
              onChangeText={(s) => {
                setTyped(s);
                setTypedError(null);
              }}
              onSubmitEditing={applyTyped}
              returnKeyType="done"
              placeholder={format === "12h" ? "e.g. 11:30 pm or 2330" : "e.g. 23:30 or 2330"}
              autoComplete="off"
              autoCorrect={false}
              accessibilityLabel="Or type it"
              invalid={Boolean(typedError)}
              style={styles.flex}
            />
            <Button variant="ghost" label="Set" disabled={!typed.trim()} onPress={applyTyped} />
          </View>
          {typedError ? (
            <Text size={11.52} leading={1.5} color={rgb(t, "--danger")} accessibilityRole="alert" style={styles.mt4}>
              {typedError}
            </Text>
          ) : null}
        </View>
      </View>
    </Sheet>
  );
}

export function TimeField({
  label,
  icon: Icon,
  value,
  onChange,
  format,
  context,
  dayLabel,
  sheetDescription,
  size = "lg",
}: {
  label: string;
  icon?: ComponentType<LucideProps>;
  value: string;
  onChange: (hhmm: string) => void;
  format: TimeFormat;
  context?: "bed" | "wake";
  /** The calendar day this time falls on: "Sun 16 Nov". */
  dayLabel?: string;
  sheetDescription?: string;
  size?: "lg" | "md";
}) {
  const t = useTheme();
  const [open, setOpen] = useState(false);
  const parts = clockParts(value, format);
  const lg = size === "lg";
  return (
    <View style={styles.timeField}>
      <View style={styles.timeLabel}>
        {Icon ? <Icon size={14} color={accentText(t)} strokeWidth={2} /> : null}
        <Text size={12} weight={600} leading={1.5} alpha={0.65} style={styles.shrink}>
          {label}
        </Text>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={
          value
            ? `${label}: ${formatClock(value, format)}${dayLabel ? `, ${dayLabel}` : ""}. Change`
            : `${label}: not set. Set time${dayLabel ? `, ${dayLabel}` : ""}`
        }
        onPress={() => setOpen(true)}
      >
        <Material spec={field(t, open)} radius={20} style={lg ? styles.timeBoxLg : styles.timeBoxMd}>
          {value ? (
            <Text size={lg ? 27.2 : 20} weight={700} leading={1} trackingEm={TIGHTEST} tabular>
              {parts.main}
              {parts.suffix ? (
                <Text size={14} weight={600} leading={1} alpha={0.55}>
                  {" "}
                  {parts.suffix}
                </Text>
              ) : null}
            </Text>
          ) : (
            <Text size={lg ? 16 : 14} weight={600} leading={lg ? 1.5 : 20 / 14} alpha={0.45} style={lg ? styles.py4 : undefined}>
              Set time
            </Text>
          )}
          {dayLabel ? (
            <Text size={10.88} leading={1.5} alpha={0.5} style={styles.mt6}>
              {dayLabel}
            </Text>
          ) : null}
        </Material>
      </Pressable>
      <TimeSheet open={open} onClose={() => setOpen(false)} title={label} description={sheetDescription} value={value} onChange={onChange} format={format} context={context} />
    </View>
  );
}

/** The day a bedtime falls on, also while the wake-up is still blank. */
function bedDay(date: ISODate, bedtime: string, wakeTime: string): ISODate {
  if (bedtime && wakeTime) return bedDateFor(date, bedtime, wakeTime);
  // Without a wake-up, an evening bedtime is the night before and a small-hours one the same day.
  const m = clockMinutes(bedtime);
  return m != null && m < 12 * 60 ? date : shiftDay(date, -1);
}

/** How the night compares with the target, in plain words. */
function targetNote(check: SleepCheck, bedtime: string, target: SleepTarget | undefined, format: TimeFormat): string | null {
  if (!target) return null;
  const parts: string[] = [];
  const aim = targetMinutes(target);
  if (aim != null && check.ok) {
    const diff = check.minutes - aim;
    if (Math.abs(diff) <= 10) parts.push(`right on your ${formatDuration(aim)} aim`);
    else parts.push(`${formatDuration(Math.abs(diff))} ${diff < 0 ? "short of" : "over"} your ${formatDuration(aim)} aim`);
  }
  if (target.bedtime && bedtime) {
    const d = clockDelta(bedtime, target.bedtime);
    if (Math.abs(d) > 10) parts.push(`bed ${formatDuration(Math.abs(d))} ${d > 0 ? "later" : "earlier"} than ${formatClock(target.bedtime, format)}`);
  }
  return parts.length ? parts.join(" · ") : null;
}

export function SleepTimes({
  date,
  bedtime,
  wakeTime,
  onBedtime,
  onWakeTime,
  format,
  target,
  compact = false,
  timezone,
}: {
  date: ISODate;
  bedtime: string;
  wakeTime: string;
  onBedtime: (v: string) => void;
  onWakeTime: (v: string) => void;
  format: TimeFormat;
  target?: SleepTarget;
  compact?: boolean;
  timezone?: string;
}) {
  const t = useTheme();
  const check = checkSleep(date, bedtime, wakeTime, timezone);
  const note = targetNote(check, bedtime, target, format);
  const night = nightLabel(date);
  const tone = check.ok
    ? check.level === "ok"
      ? { borderColor: rgb(t, "--accent", 0.25), backgroundColor: rgb(t, "--accent", 0.06) }
      : { borderColor: rgb(t, "--warning", 0.3), backgroundColor: rgb(t, "--warning", 0.07) }
    : check.reason === "missing"
      ? { borderColor: paperBorder(t, 0.12), borderStyle: "dashed" as const }
      : { borderColor: rgb(t, "--danger", 0.3), backgroundColor: rgb(t, "--danger", 0.06) };

  return (
    <View style={compact ? styles.gap8 : styles.gap16}>
      <View style={styles.pair}>
        <View style={styles.flex}>
          <TimeField
            label="Went to bed"
            icon={Moon}
            context="bed"
            size={compact ? "md" : "lg"}
            value={bedtime}
            onChange={onBedtime}
            format={format}
            dayLabel={shortDay(bedDay(date, bedtime, wakeTime))}
            sheetDescription={`The night of ${night}`}
          />
        </View>
        <ArrowRight size={16} color={paper(t, 0.45)} strokeWidth={2} style={{ marginTop: compact ? 32 : 44 }} />
        <View style={styles.flex}>
          <TimeField
            label="Woke up"
            icon={Sunrise}
            context="wake"
            size={compact ? "md" : "lg"}
            value={wakeTime}
            onChange={onWakeTime}
            format={format}
            dayLabel={shortDay(date)}
            sheetDescription={`The night of ${night}`}
          />
        </View>
      </View>

      {!compact || bedtime || wakeTime ? (
        <View style={[compact ? styles.durationCompact : styles.duration, { borderWidth: 1 }, tone]} accessibilityLiveRegion="polite">
          {check.ok ? (
            <>
              <Text size={14} leading={20 / 14} alpha={0.75} style={!compact && styles.centre}>
                <Text size={20} weight={700} leading={28 / 20} trackingEm={TIGHTEST} tabular>
                  {formatDuration(check.minutes)}
                </Text>{" "}
                in bed
              </Text>
              {check.message ? (
                <View style={styles.inlineIcon}>
                  <TriangleAlert size={12} color={rgb(t, "--warning")} strokeWidth={2} />
                  <Text size={11.52} leading={1.5} color={rgb(t, "--warning")}>
                    {check.message}
                  </Text>
                </View>
              ) : null}
              {note ? (
                <Text size={11.52} leading={1.5} alpha={0.6} style={styles.mt2}>
                  {note}
                </Text>
              ) : null}
            </>
          ) : check.reason === "missing" ? (
            <Text size={12.48} leading={1.5} alpha={0.55}>
              {bedtime && !wakeTime
                ? `In bed from ${formatClock(bedtime, format)}. Add the wake-up when you're up.`
                : wakeTime && !bedtime
                  ? "Add your bedtime to calculate time in bed."
                  : check.message}
            </Text>
          ) : (
            <View style={styles.inlineIcon} accessibilityRole="alert">
              <TriangleAlert size={14} color={rgb(t, "--danger")} strokeWidth={2} />
              <Text size={12.48} weight={500} leading={1.5} color={rgb(t, "--danger")} style={styles.shrink}>
                {check.message}
              </Text>
            </View>
          )}
        </View>
      ) : null}
      {!check.ok && note ? (
        <Text size={12} leading={16 / 12} alpha={0.65}>
          {note}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  shrink: { flexShrink: 1, minWidth: 0 },
  centre: { textAlign: "center" },
  disabled: { opacity: 0.4 },
  mb6: { marginBottom: 6 },
  mb8: { marginBottom: 8 },
  mt2: { marginTop: 2 },
  mt4: { marginTop: 4 },
  mt6: { marginTop: 6 },
  py4: { paddingVertical: 4 },
  gap8: { gap: 8 },
  gap16: { gap: 16 },
  sheetBody: { gap: 20 },
  readout: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  nudge: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  meridiem: { alignSelf: "center", flexDirection: "row", gap: 4, padding: 4, borderWidth: 1 },
  meridiemOption: { paddingHorizontal: 20, paddingVertical: 6 },
  grid: { gap: 6 },
  gridRow: { flexDirection: "row", gap: 6 },
  option: { height: 44, alignItems: "center", justifyContent: "center" },
  typeRow: { flexDirection: "row", gap: 8, alignItems: "flex-start" },
  clear: { marginRight: "auto" },
  timeField: { minWidth: 0 },
  timeLabel: { flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 6 },
  timeBoxLg: { alignItems: "flex-start", paddingHorizontal: 16, paddingVertical: 12 },
  timeBoxMd: { alignItems: "flex-start", paddingHorizontal: 14, paddingVertical: 10 },
  pair: { flexDirection: "row", alignItems: "flex-start", gap: 8 },
  duration: { minHeight: 52, alignItems: "center", justifyContent: "center", borderRadius: 20, paddingHorizontal: 16, paddingVertical: 10 },
  durationCompact: { borderRadius: 16, paddingHorizontal: 12, paddingVertical: 8 },
  inlineIcon: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 2 },
});
