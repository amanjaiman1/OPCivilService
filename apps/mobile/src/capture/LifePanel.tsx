/*
 * Daily Capture's Life tab: the day's Life Dashboard readings, set out as
 * cards (src/components/life/life-form.tsx, `LifeFields` with
 * `variant="page"`), and the sheet that chooses which readings you track
 * (`TrackedFieldsDialog`).
 *
 * Only the tracked fields show. Every box starts empty unless the day
 * already has a reading, and an empty box is saved as "not recorded",
 * never as zero (lib/life-entry.ts). Sleep comes last on a phone.
 */
import { useMemo, useState, type ComponentType, type ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { Activity, BrainCircuit, Check, Droplets, Link2, Moon, SlidersHorizontal, X, type LucideProps } from "lucide-react-native";
import type { LifeField } from "@/lib/types";
import { useEditedSection } from "@/lib/entry-edit-outline";
import { LIFE_FIELDS, trackedFields } from "@/lib/life";
import { EXERCISE_TYPES, LIFE_INPUTS, inputDef, type LifeDraft, type LifeNumberKey } from "@/lib/life-entry";
import type { LifeEditor } from "@/lib/life-editor";
import { timeFormatOf } from "@/lib/sleep";
import { useChronicle } from "@/lib/store";
import { Button } from "~/components/Button";
import { EditOutline } from "~/components/EditOutline";
import { Field, FieldLabel, SelectField, TextField } from "~/components/Field";
import { Material } from "~/components/Material";
import { Sheet } from "~/components/Sheet";
import { Text } from "~/components/Text";
import { clearGlass, field, tintedGlass } from "~/design/materials";
import { accentText, line, paper, rgb, wash } from "~/design/tokens";
import { useTheme } from "~/theme/ThemeProvider";
import { SleepTimes } from "~/sleep/TimeField";

/** Which fields make up each part of the form. */
const GROUPS: { title: string; icon: ComponentType<LucideProps>; fields: LifeField[] }[] = [
  { title: "Sleep", icon: Moon, fields: ["sleep"] },
  { title: "Movement", icon: Activity, fields: ["exercise", "walk", "run"] },
  { title: "Habits and body", icon: Droplets, fields: ["water", "meditation", "screen", "weight"] },
  { title: "Focus", icon: BrainCircuit, fields: ["deepWork"] },
];

function FieldError({ children }: { children?: string }) {
  const t = useTheme();
  if (!children) return null;
  return (
    <Text size={11.52} leading={1.5} color={rgb(t, "--danger")} accessibilityRole="alert" style={styles.mt4}>
      {children}
    </Text>
  );
}

/** `fieldset.space-y-3` with its legend: the icon and the group's name. */
function Group({ icon: Icon, title, children }: { icon: ComponentType<LucideProps>; title: string; children: ReactNode }) {
  const t = useTheme();
  return (
    <View accessibilityLabel={title}>
      <View style={styles.legend}>
        <Icon size={16} color={accentText(t)} strokeWidth={2} />
        <Text size={12.48} weight={600} leading={1.5} trackingEm={-0.02} alpha={0.8} accessibilityRole="header">
          {title}
        </Text>
      </View>
      <View style={styles.groupBody}>{children}</View>
    </View>
  );
}

/** The browser's own marker on a `<summary>`: a small filled triangle, pointing down once open. */
function SummaryMarker({ open, colour }: { open: boolean; colour: string }) {
  return (
    <Svg width={8} height={8} viewBox="0 0 8 8">
      <Path d={open ? "M0 1.2 H8 L4 7.6 Z" : "M0.6 0 L7.4 4 L0.6 8 Z"} fill={colour} />
    </Svg>
  );
}

export function LifePanel({ editor, onChooseFields, outlineEnabled }: { editor: LifeEditor; onChooseFields: () => void; outlineEnabled: boolean }) {
  const t = useTheme();
  const lifeLog = useChronicle((s) => s.lifeLog);
  const profile = useChronicle((s) => s.profile);
  const files = useChronicle((s) => s.files);
  const { draft, setDraft, base, touched, errors, saved } = editor;
  const fields = useMemo(() => new Set(trackedFields(profile.lifeFields, lifeLog)), [profile.lifeFields, lifeLog]);
  const format = timeFormatOf(profile);
  const [notesOpen, setNotesOpen] = useState(false);

  const setNumber = (key: LifeNumberKey, value: string) => setDraft((d) => ({ ...d, numbers: { ...d.numbers, [key]: value } }));
  const setTime = (which: "bedtime" | "wakeTime", value: string) => setDraft((d) => ({ ...d, [which]: value }));
  const show = (k: LifeNumberKey) => (touched || draft.numbers[k] !== base.numbers[k] ? errors[k] : undefined);

  const groups = GROUPS.filter((g) => g.fields.some((f) => fields.has(f)));
  const groupValues = Object.fromEntries(
    groups.map((group) => [group.title, LIFE_INPUTS.filter((input) => group.fields.includes(input.field)).map((input) => draft.numbers[input.key])]),
  );
  const edited = useEditedSection(
    {
      ...groupValues,
      Sleep: [draft.bedtime, draft.wakeTime, draft.sleepQuality, draft.numbers.sleepHours],
      Movement: [...(groupValues.Movement ?? []), draft.exerciseType],
      note: [draft.note],
      files: saved?.fileIds ?? [],
    },
    base,
    outlineEnabled,
  );

  const numberInput = (key: LifeNumberKey) => {
    const d = inputDef(key);
    const err = show(key);
    return (
      <View key={key}>
        <Field label={`${d.label} (${d.unit})`}>
          <TextField
            keyboardType={d.integer ? "number-pad" : "decimal-pad"}
            value={draft.numbers[key]}
            onChangeText={(v) => setNumber(key, v)}
            placeholder="Not recorded"
            accessibilityLabel={`${d.label} (${d.unit})`}
            invalid={Boolean(err)}
          />
        </Field>
        <FieldError>{err}</FieldError>
      </View>
    );
  };

  const sleepBody = (
    <>
      <SleepTimes
        date={draft.date}
        bedtime={draft.bedtime}
        wakeTime={draft.wakeTime}
        onBedtime={(v) => setTime("bedtime", v)}
        onWakeTime={(v) => setTime("wakeTime", v)}
        format={format}
        target={profile.sleepTarget}
        timezone={saved?.sleepTimezone}
        compact
      />
      {touched && errors.sleepTimes ? <FieldError>{errors.sleepTimes}</FieldError> : null}
      <View style={styles.grid}>
        <View>
          {numberInput("sleepHours")}
          <Text size={11.2} leading={1.5} alpha={0.5} style={styles.mt4}>
            Leave empty to count bedtime to wake-up.
          </Text>
        </View>
        <View>
          <FieldLabel>How well you slept</FieldLabel>
          <View style={styles.quality}>
            {[1, 2, 3, 4, 5].map((v) => {
              const on = draft.sleepQuality != null && v <= draft.sleepQuality;
              return (
                <Pressable
                  key={v}
                  accessibilityRole="button"
                  accessibilityLabel={`Sleep quality ${v} of 5`}
                  accessibilityState={{ selected: draft.sleepQuality === v }}
                  onPress={() => setDraft((d) => ({ ...d, sleepQuality: d.sleepQuality === v ? undefined : v }))}
                  style={styles.flex}
                >
                  <Material spec={on ? { ...tintedGlass(t), borderColor: rgb(t, "--accent"), borderWidth: 1 } : field(t)} radius={16} style={styles.rating}>
                    <Text size={12} weight={600} leading={16 / 12} color={on ? rgb(t, "--accent-fg") : paper(t, 0.55)}>
                      {v}
                    </Text>
                  </Material>
                </Pressable>
              );
            })}
            {draft.sleepQuality != null ? (
              <Pressable accessibilityRole="button" accessibilityLabel="Clear sleep quality" onPress={() => setDraft((d) => ({ ...d, sleepQuality: undefined }))}>
                {({ pressed }) => (
                  <Material spec={clearGlass(t, { lit: pressed })} radius={16} style={styles.clearRating}>
                    <X size={14} color={pressed ? rgb(t, "--paper") : paper(t, 0.45)} strokeWidth={2} />
                  </Material>
                )}
              </Pressable>
            ) : null}
          </View>
          <Text size={11.2} leading={1.5} alpha={0.45} style={styles.mt4}>
            {draft.sleepQuality == null ? "Not rated" : "1 poor · 5 great. Tap again to clear."}
          </Text>
        </View>
      </View>
    </>
  );

  const numbersBody = (g: (typeof GROUPS)[number]) => (
    <View style={styles.grid}>
      {LIFE_INPUTS.filter((d) => g.fields.includes(d.field) && fields.has(d.field)).flatMap((d) =>
        d.key === "exerciseMinutes"
          ? [
              numberInput("exerciseMinutes"),
              <Field key="activity" label="Activity">
                <SelectField
                  value={draft.exerciseType}
                  label="Activity"
                  options={[{ value: "", label: "Not recorded" }, ...EXERCISE_TYPES.map((x) => ({ value: x, label: x }))]}
                  onChange={(v) => setDraft((x) => ({ ...x, exerciseType: v as LifeDraft["exerciseType"] }))}
                />
              </Field>,
            ]
          : [numberInput(d.key)],
      )}
    </View>
  );

  const linked = (saved?.fileIds ?? []).length;

  return (
    <View style={styles.stack}>
      <View style={[styles.tracking, { borderColor: line(t), backgroundColor: wash(t, 0.03) }]}>
        <Text size={12} leading={1.5} alpha={0.65} style={styles.flex}>
          Tracked fields
        </Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Choose fields" onPress={onChooseFields} hitSlop={8} style={styles.choose}>
          <SlidersHorizontal size={14} color={accentText(t)} strokeWidth={2} />
          <Text size={12} weight={600} leading={1.5} color={accentText(t)}>
            Choose fields
          </Text>
        </Pressable>
      </View>

      <View style={styles.cards}>
        {[...groups.filter((g) => g.title !== "Sleep"), ...groups.filter((g) => g.title === "Sleep")].map((g) => (
          <View key={g.title} style={[styles.card, { borderColor: line(t), backgroundColor: wash(t, 0.02) }]}>
            <Group icon={g.icon} title={g.title}>
              {g.title === "Sleep" ? sleepBody : numbersBody(g)}
            </Group>
            {edited === g.title ? <EditOutline /> : null}
          </View>
        ))}
      </View>

      <View style={[styles.details, { borderColor: line(t) }]}>
        <Pressable accessibilityRole="button" accessibilityState={{ expanded: notesOpen }} onPress={() => setNotesOpen((o) => !o)} style={styles.summary}>
          <SummaryMarker open={notesOpen} colour={rgb(t, "--paper")} />
          <Text size={14} weight={600} leading={20 / 14}>
            Notes and files
          </Text>
        </Pressable>
        {notesOpen ? (
          <View style={styles.detailsBody}>
            <View>
              <Field label="A line about the day" hint="Optional. Up to 280 characters.">
                <TextField value={draft.note} onChangeText={(note) => setDraft((d) => ({ ...d, note }))} maxLength={280} placeholder="e.g. Slept badly, short walk after lunch" accessibilityLabel="A line about the day" />
              </Field>
              {edited === "note" ? <EditOutline compact /> : null}
            </View>
            <View style={styles.gap8}>
              <Text size={12.48} weight={600} leading={1.5} trackingEm={-0.02} alpha={0.6}>
                Files from your journal
              </Text>
              <Text size={11.2} leading={1.5} alpha={0.5}>
                Links are saved straight away and never copy the file. Files from this day’s journal entry are listed first.
              </Text>
              <Text size={12} leading={1.5} alpha={0.5}>
                {linked ? `${linked} ${linked === 1 ? "file" : "files"} linked to this day.` : "No files linked to this day."}
              </Text>
              {/* Choosing from the journal's files comes with attachments (05F); the demo has none. */}
              <Button variant="outline" size="sm" icon={Link2} label={files.length ? "Link a file from the journal" : "No journal files yet"} disabled style={styles.start} />
              {!files.length ? (
                <Text size={11.2} leading={1.5} alpha={0.45}>
                  Attach files to a journal day first; they can then be linked here.
                </Text>
              ) : null}
              {edited === "files" ? <EditOutline compact /> : null}
            </View>
          </View>
        ) : null}
      </View>
    </View>
  );
}

/** Choose which measurements the form asks for and the dashboard reports on. */
export function TrackedFieldsSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  if (!open) return null;
  return <TrackedFieldsBody onClose={onClose} />;
}

function TrackedFieldsBody({ onClose }: { onClose: () => void }) {
  const t = useTheme();
  const profile = useChronicle((s) => s.profile);
  const lifeLog = useChronicle((s) => s.lifeLog);
  const updateProfile = useChronicle((s) => s.updateProfile);
  const [chosen, setChosen] = useState<Set<LifeField>>(() => new Set(trackedFields(profile.lifeFields, lifeLog)));
  const toggle = (f: LifeField) =>
    setChosen((prev) => {
      const next = new Set(prev);
      if (next.has(f)) next.delete(f);
      else next.add(f);
      return next;
    });

  return (
    <Sheet
      open
      onClose={onClose}
      title="What you track"
      description="The form asks only for these, and the reports cover only these. Readings you've already saved are kept either way."
      footer={
        <>
          <Button variant="ghost" label="Cancel" onPress={onClose} />
          <Button
            label="Save"
            disabled={chosen.size === 0}
            onPress={() => {
              updateProfile({ lifeFields: LIFE_FIELDS.map((f) => f.id).filter((id) => chosen.has(id)) });
              onClose();
            }}
          />
        </>
      }
    >
      <View style={styles.gap6}>
        {LIFE_FIELDS.map((f) => {
          const on = chosen.has(f.id);
          return (
            <Pressable
              key={f.id}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: on }}
              accessibilityLabel={`${f.label}, ${f.hint}`}
              onPress={() => toggle(f.id)}
              style={[styles.fieldRow, on ? { borderColor: rgb(t, "--accent", 0.45), backgroundColor: rgb(t, "--accent", 0.07) } : { borderColor: line(t) }]}
            >
              <View style={[styles.tick, on ? { backgroundColor: rgb(t, "--accent"), borderColor: rgb(t, "--accent") } : { borderColor: rgb(t, "--paper", 0.3) }]}>
                {on ? <Check size={12} color={rgb(t, "--accent-fg")} strokeWidth={2.5} /> : null}
              </View>
              <View style={styles.flex}>
                <Text size={14} weight={500} leading={20 / 14}>
                  {f.label}
                </Text>
                <Text size={11.2} leading={1.5} alpha={0.5}>
                  {f.hint}
                </Text>
              </View>
            </Pressable>
          );
        })}
      </View>
      {chosen.size === 0 ? (
        <Text size={12} leading={1.5} color={rgb(t, "--danger")} style={styles.mt12}>
          Choose at least one.
        </Text>
      ) : null}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  start: { alignSelf: "flex-start" },
  mt4: { marginTop: 4 },
  mt12: { marginTop: 12 },
  gap6: { gap: 6 },
  gap8: { gap: 8 },
  stack: { gap: 20 },
  tracking: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 8, borderWidth: 1, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 10 },
  choose: { flexDirection: "row", alignItems: "center", gap: 6 },
  cards: { gap: 12 },
  card: { minWidth: 0, borderWidth: 1, borderRadius: 20, padding: 16 },
  // The legend's `mb-1`, then `space-y-3`.
  legend: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 4 },
  groupBody: { marginTop: 12, gap: 12 },
  grid: { gap: 16 },
  quality: { flexDirection: "row", alignItems: "center", gap: 4 },
  rating: { height: 36, alignItems: "center", justifyContent: "center" },
  clearRating: { width: 32, height: 36, alignItems: "center", justifyContent: "center" },
  details: { borderWidth: 1, borderRadius: 16, paddingHorizontal: 16, paddingVertical: 12 },
  // The marker and its space take 15.8px before the text, as Chrome draws a summary's triangle.
  summary: { flexDirection: "row", alignItems: "center", gap: 7.8 },
  detailsBody: { marginTop: 16, gap: 16 },
  fieldRow: { flexDirection: "row", alignItems: "center", gap: 12, borderWidth: 1, borderRadius: 16, padding: 12 },
  tick: { width: 20, height: 20, borderRadius: 6, borderWidth: 1, alignItems: "center", justifyContent: "center" },
});
