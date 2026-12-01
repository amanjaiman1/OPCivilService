/*
 * Topics completed (src/components/journal/topic-picker.tsx): the chosen
 * topics as chips, the subject to search, and a search box whose
 * suggestions open under it. Search the subject's syllabus first, then add
 * a new topic or an unassigned note. The search and its ranking are the
 * web's (lib/topics.ts).
 */
import { useDeferredValue, useMemo, useRef, useState, type ComponentRef } from "react";
import { Pressable, ScrollView, StyleSheet, TextInput, View } from "react-native";
import { BookMarked, History, Plus, Search, X } from "lucide-react-native";
import type { JournalEntry, Subject, TopicCompletion, TopicStatus } from "@/lib/types";
import { completionKey, normName, searchTopicOptions, type TopicOption } from "@/lib/topics";
import { STATUS_LABEL } from "@/lib/subjects";
import { formatDate, uid } from "@/lib/utils";
import { SelectField, TextField } from "~/components/Field";
import { Material } from "~/components/Material";
import { Text } from "~/components/Text";
import { overlay } from "~/design/materials";
import { accentText, line, paper, rgb, wash, type Tokens } from "~/design/tokens";
import { useTheme } from "~/theme/ThemeProvider";

function statusDot(t: Tokens, status: TopicStatus | undefined): string {
  if (status === "learning") return rgb(t, "--accent", 0.45);
  if (status === "revised") return rgb(t, "--accent", 0.75);
  if (status === "mastered") return rgb(t, "--accent");
  return rgb(t, "--paper", 0.25);
}

export function TopicPicker({
  value,
  onChange,
  subjects,
  journal,
  prefer,
  defaultSubjectId,
}: {
  value: TopicCompletion[];
  onChange: (next: TopicCompletion[]) => void;
  subjects: Subject[];
  journal: JournalEntry[];
  /** Subjects studied in this entry, whose topics are suggested first. */
  prefer?: string[];
  defaultSubjectId?: string;
}) {
  const t = useTheme();
  const [query, setQuery] = useState("");
  const [selection, setSelection] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const deferred = useDeferredValue(query);
  const inputRef = useRef<ComponentRef<typeof TextInput>>(null);

  const subjectName = useMemo(() => new Map(subjects.map((s) => [s.id, s.name])), [subjects]);
  const chosen = useMemo(() => new Set(value.map(completionKey)), [value]);
  const preferSet = useMemo(() => new Set((prefer ?? []).filter((id) => subjectName.has(id))), [prefer, subjectName]);
  const suggested = defaultSubjectId && subjectName.has(defaultSubjectId) ? defaultSubjectId : "";
  const subjectId = selection !== null && subjectName.has(selection) ? selection : selection === "" ? "" : suggested;

  const options = useMemo(
    () =>
      searchTopicOptions(deferred, subjects, journal, {
        subjectId: subjectId || undefined,
        exclude: new Set([...chosen].flatMap((key) => [key, `custom:${key}`])),
        limit: 12,
        prefer: subjectId ? undefined : preferSet,
      }),
    [deferred, subjects, journal, chosen, preferSet, subjectId],
  );
  const typed = query.trim().replace(/\s+/g, " ");
  const exact = subjects.find((subject) => subject.id === subjectId)?.topics.filter((topic) => normName(topic.name) === normName(typed)) ?? [];
  const showCustom = Boolean(typed && typed.length <= 160 && !exact.length && !chosen.has(completionKey({ id: "", name: typed, subjectId })));
  const total = options.length + Number(showCustom);

  const pick = (o: TopicOption) => {
    onChange([...value, { id: uid("tc"), name: o.name, ...(o.subjectId ? { subjectId: o.subjectId } : {}), ...(o.topicId ? { topicId: o.topicId } : {}) }]);
    setQuery("");
    inputRef.current?.focus();
  };
  const addCustom = () => {
    if (!typed) return;
    onChange([...value, { id: uid("tc"), name: typed, ...(subjectId ? { subjectId } : {}) }]);
    setQuery("");
  };
  // Return, as on the web with nothing highlighted: a new topic if one is offered, or the one exact match.
  const submit = () => {
    if (deferred !== query) return;
    if (showCustom) addCustom();
    else if (exact.length === 1) {
      const matched = options.find((option) => option.topicId === exact[0].id);
      if (matched) pick(matched);
    }
  };

  return (
    <View style={styles.stack}>
      {value.length > 0 ? (
        <View accessibilityLabel="Topics completed" style={styles.chips}>
          {value.map((c) => (
            <View key={c.id} style={[styles.chip, { borderColor: line(t), backgroundColor: wash(t, 0.04) }]}>
              {c.topicId ? (
                <BookMarked size={12} color={accentText(t)} strokeWidth={2} accessibilityLabel="From the syllabus" />
              ) : (
                <View style={[styles.chipDot, { backgroundColor: rgb(t, "--paper", 0.35) }]} />
              )}
              <Text size={12} weight={500} leading={16 / 12} alpha={0.85} numberOfLines={1} style={styles.shrink}>
                {c.name}
              </Text>
              {c.subjectId && !c.topicId ? (
                <Text size={12} weight={500} leading={16 / 12} color={accentText(t)}>
                  New
                </Text>
              ) : null}
              {c.subjectId && t.layout !== "phone" ? (
                <Text size={12} weight={500} leading={16 / 12} alpha={0.45}>
                  · {subjectName.get(c.subjectId) ?? ""}
                </Text>
              ) : null}
              <Pressable accessibilityRole="button" accessibilityLabel={`Remove ${c.name}`} onPress={() => onChange(value.filter((x) => x.id !== c.id))} hitSlop={8} style={styles.chipX}>
                <X size={12} color={paper(t, 0.45)} strokeWidth={2} />
              </Pressable>
            </View>
          ))}
        </View>
      ) : null}

      <View style={styles.gap4}>
        <Text size={12} leading={16 / 12} alpha={0.65}>
          Topic subject
        </Text>
        <SelectField
          value={subjectId}
          label="Topic subject"
          options={[{ value: "", label: "All subjects · new topics stay unassigned" }, ...subjects.map((s) => ({ value: s.id, label: s.name }))]}
          onChange={(v) => setSelection(v)}
        />
      </View>

      <TextField
        ref={inputRef}
        value={query}
        onChangeText={(s) => {
          setQuery(s);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        onSubmitEditing={submit}
        submitBehavior="submit"
        returnKeyType="done"
        accessibilityLabel="Search or enter a topic"
        placeholder="Search the syllabus or type a topic…"
        autoCorrect={false}
        leading={<Search size={16} color={paper(t, 0.35)} strokeWidth={2} />}
        style={styles.search}
      />

      {open && exact.length > 1 ? (
        <Text size={12} leading={16 / 12} color={rgb(t, "--warning")} accessibilityLiveRegion="polite">
          Several syllabus topics have this name. Choose the intended topic.
        </Text>
      ) : null}
      {open && typed.length > 160 ? (
        <Text size={12} leading={16 / 12} color={rgb(t, "--warning")} accessibilityLiveRegion="polite">
          Keep a new topic name to 160 characters.
        </Text>
      ) : null}
      {open && total > 0 ? (
        // `max-h-64 rounded-xl border border-line bg-card p-1 shadow-lift`: an overlay pane, in the flow under the box.
        <Material spec={overlay(t, true)} radius={16} style={styles.list}>
          <ScrollView nestedScrollEnabled keyboardShouldPersistTaps="handled" style={styles.listScroll}>
            {!typed ? (
              <Text size={11.52} weight={600} leading={1.5} alpha={0.45} style={styles.listHead}>
                {preferSet.size ? "From the subjects you studied" : "Recently finished"}
              </Text>
            ) : null}
            {options.map((o) => (
              <Pressable key={o.key} accessibilityRole="button" accessibilityLabel={o.name} onPress={() => pick(o)}>
                {({ pressed }) => (
                  <View style={[styles.option, pressed && { backgroundColor: rgb(t, "--accent", 0.1) }]}>
                    {o.source === "syllabus" ? (
                      <View style={[styles.optionDot, { backgroundColor: statusDot(t, o.status) }]} />
                    ) : (
                      <History size={14} color={paper(t, 0.45)} strokeWidth={2} accessibilityLabel="Saved earlier" />
                    )}
                    <View style={styles.flex}>
                      <Text size={14} leading={20 / 14} numberOfLines={1}>
                        {o.name}
                      </Text>
                      <Text size={10.88} leading={1.5} alpha={0.5} numberOfLines={1}>
                        {[
                          o.subjectName,
                          o.source === "saved" ? "saved earlier" : o.status ? STATUS_LABEL[o.status] : null,
                          o.timesDone ? `done ${o.timesDone}×${o.lastDone ? `, last ${formatDate(o.lastDone)}` : ""}` : null,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </Text>
                    </View>
                  </View>
                )}
              </Pressable>
            ))}
            {showCustom ? (
              <Pressable accessibilityRole="button" accessibilityLabel={`Add ${typed} ${subjectId ? `under ${subjectName.get(subjectId)}` : "without a subject"}`} onPress={addCustom}>
                {({ pressed }) => (
                  <View style={[styles.option, pressed && { backgroundColor: rgb(t, "--accent", 0.1) }]}>
                    <Plus size={14} color={accentText(t)} strokeWidth={2} />
                    <Text size={14} leading={20 / 14} numberOfLines={1} style={styles.shrink}>
                      Add “
                      <Text size={14} weight={500} leading={20 / 14}>
                        {typed}
                      </Text>
                      ” {subjectId ? `under ${subjectName.get(subjectId)}` : "without a subject"}
                    </Text>
                  </View>
                )}
              </Pressable>
            ) : null}
          </ScrollView>
        </Material>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  shrink: { flexShrink: 1, minWidth: 0 },
  stack: { gap: 10 },
  gap4: { gap: 4 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  chip: { flexDirection: "row", alignItems: "center", gap: 6, maxWidth: "100%", borderWidth: 1, borderRadius: 999, paddingVertical: 4, paddingLeft: 10, paddingRight: 4 },
  chipDot: { width: 6, height: 6, borderRadius: 3 },
  chipX: { width: 20, height: 20, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  // `py-2.5 pl-10 pr-3.5`, with no minimum height: 42px.
  search: { minHeight: 0 },
  list: { padding: 4, maxHeight: 256 },
  listScroll: { flexGrow: 0 },
  listHead: { paddingHorizontal: 10, paddingTop: 6, paddingBottom: 4 },
  option: { flexDirection: "row", alignItems: "center", gap: 10, borderRadius: 12, paddingHorizontal: 10, paddingVertical: 8 },
  optionDot: { width: 8, height: 8, borderRadius: 4 },
});
