/*
 * Daily Capture's Study tab: the journal form laid out as a writing page
 * (src/components/journal/journal-editor.tsx, `JournalFields` with
 * `variant="page"`). One sheet of bays, top to bottom on a phone:
 *
 *   Study         hours by subject against the daily target
 *   Topics        what was finished, from the syllabus or new
 *   Weekly targets (when a weekly plan covers the day)
 *   Revision      the queue due by the day
 *   How the day felt
 *   Reflection    one line, then as much as you like
 *   Files         (the demo has none; attachments come with 05F)
 *   Morning check-in, from the Life tab
 *   More details  wins, setbacks, lessons, books, current affairs, mocks, tags
 *
 * The editor (lib/journal-editor.ts) holds the draft; nothing here saves.
 */
import { useMemo, useState, type ComponentType, type ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import {
  BookOpenCheck,
  CloudOff,
  GraduationCap,
  Moon,
  Paperclip,
  PenLine,
  Plus,
  RotateCcw,
  Smile,
  Sunrise,
  Trash2,
  type LucideProps,
} from "lucide-react-native";
import type { JournalEntry, StudyBlock, Subject } from "@/lib/types";
import type { AccountMode } from "@/lib/account/session";
import { useEditedSection } from "@/lib/entry-edit-outline";
import { mergeByKey } from "@/lib/journal-draft";
import { recordedSleepFor, type JournalEditor } from "@/lib/journal-editor";
import { formatClock, timeFormatOf } from "@/lib/sleep";
import { useChronicle } from "@/lib/store";
import { formatHours, round } from "@/lib/utils";
import { Checkbox, Disclosure, ListEditor, Stepper, TextLink } from "~/components/Controls";
import { EditOutline } from "~/components/EditOutline";
import { SelectField, TextField } from "~/components/Field";
import { Material } from "~/components/Material";
import { RadialProgress } from "~/components/RadialProgress";
import { Text } from "~/components/Text";
import { clearGlass, nestedCard } from "~/design/materials";
import { fontFamily } from "~/design/typography";
import { accentText, line, paper, rgb } from "~/design/tokens";
import { useTheme } from "~/theme/ThemeProvider";
import { FeelingSliders } from "./FeelingSlider";
import { RevisionPicker } from "./RevisionPicker";
import { TopicPicker } from "./TopicPicker";
import { WeeklyTargets } from "./WeeklyTargets";
import { Rule, Section, dashedBox } from "./parts";

const MEDIUM = { fontFamily: fontFamily("text", 500) };

/** The two things a day is mostly about: an icon tile, a title and a line, and a figure aside. */
function HeroCard({ icon: Icon, title, hint, aside, children, edited }: { icon: ComponentType<LucideProps>; title: string; hint: string; aside?: ReactNode; children: ReactNode; edited?: boolean }) {
  const t = useTheme();
  return (
    <View style={styles.bay}>
      <View style={styles.heroHead}>
        <View style={styles.heroTitle}>
          {/* `h-11 w-11 rounded-2xl bg-accent/15 ring-1 ring-accent/20`. */}
          <View style={[styles.heroTile, { backgroundColor: rgb(t, "--accent", 0.15), boxShadow: `0 0 0 1px ${rgb(t, "--accent", 0.2)}` }]}>
            <Icon size={20} color={accentText(t)} strokeWidth={2} />
          </View>
          <View style={styles.shrink}>
            <Text size={17.28} weight={600} leading={1.5} trackingEm={-0.02} accessibilityRole="header">
              {title}
            </Text>
            <Text size={12.16} leading={1.5} alpha={0.55}>
              {hint}
            </Text>
          </View>
        </View>
        {aside}
      </View>
      <View style={styles.gap16}>{children}</View>
      {edited ? <EditOutline /> : null}
    </View>
  );
}

/** Everything else: a quieter bay with a small heading. */
function PlainCard({ icon: Icon, title, aside, children, edited }: { icon: ComponentType<LucideProps>; title: string; aside?: string; children: ReactNode; edited?: boolean }) {
  const t = useTheme();
  return (
    <View style={styles.bay}>
      <View style={styles.plainHead}>
        <View style={styles.plainTitle}>
          <Icon size={16} color={accentText(t)} strokeWidth={2} />
          <Text size={14.08} weight={600} leading={1.5} trackingEm={-0.02} accessibilityRole="header">
            {title}
          </Text>
        </View>
        {aside ? (
          <Text size={11.52} leading={1.5} alpha={0.55}>
            {aside}
          </Text>
        ) : null}
      </View>
      {children}
      {edited ? <EditOutline /> : null}
    </View>
  );
}

/** Shades of the accent for each subject's share of the day, in row order. */
const SHADES = [1, 0.7, 0.5, 0.35, 0.25, 0.15];

function StudyCard({
  draft,
  patch,
  subjects,
  target,
  onStudySubject,
  edited,
}: {
  draft: JournalEntry;
  patch: (p: Partial<JournalEntry>) => void;
  subjects: Subject[];
  target: number;
  onStudySubject: (id: string) => void;
  edited: boolean;
}) {
  const t = useTheme();
  const blocks = draft.blocks;
  const total = round(blocks.reduce((a, b) => a + (Number(b.hours) || 0), 0), 2);
  const counted = blocks.filter((b) => b.subjectId && Number(b.hours) > 0);
  const setBlock = (i: number, p: Partial<StudyBlock>) => {
    const next = [...blocks];
    next[i] = { ...next[i], ...p };
    patch({ blocks: next });
  };
  const pct = target > 0 ? Math.min(100, Math.round((total / target) * 100)) : null;
  const left = target > 0 ? round(target - total, 2) : 0;
  const options = useMemo(() => [{ value: "", label: "Choose a subject…" }, ...subjects.map((s) => ({ value: s.id, label: s.name }))], [subjects]);
  const status =
    total > 24
      ? "More than 24 hours. Check the rows below."
      : target > 0
        ? left > 0
          ? `${formatHours(left)} to your ${formatHours(target)} target`
          : `Daily target of ${formatHours(target)} reached`
        : `${counted.length} ${counted.length === 1 ? "subject" : "subjects"}`;

  return (
    <HeroCard
      icon={GraduationCap}
      title="Study"
      hint="What you studied today, and for how long."
      edited={edited}
      aside={
        pct != null ? (
          <RadialProgress
            value={pct}
            tone={pct >= 100 ? "positive" : "accent"}
            accessibilityLabel="Study hours against your daily target"
            size={58}
            stroke={5}
            label={
              <Text size={11.52} weight={600} leading={1.5} tabular>
                {pct}%
              </Text>
            }
          />
        ) : undefined
      }
    >
      <View style={styles.totalRow}>
        <Text size={20} weight={600} leading={1} trackingEm={-0.03} tabular>
          {formatHours(total)}
        </Text>
        <Text
          size={12.48}
          leading={1.5}
          weight={total > 24 || (left <= 0 && target > 0) ? 600 : 400}
          color={total > 24 ? rgb(t, "--danger") : left <= 0 && target > 0 ? rgb(t, "--positive") : paper(t, 0.6)}
          style={styles.pb4}
        >
          {status}
        </Text>
      </View>

      {total > 0 ? (
        <View style={[styles.shares, { backgroundColor: rgb(t, "--paper", 0.06) }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {blocks.map((b, i) =>
            Number(b.hours) > 0 && b.subjectId ? (
              <View key={i} style={{ width: `${(Number(b.hours) / Math.max(total, target || 0)) * 100}%`, backgroundColor: rgb(t, "--accent", SHADES[i % SHADES.length]) }} />
            ) : null,
          )}
        </View>
      ) : null}

      <View accessibilityLabel="Study by subject" style={styles.gap8}>
        {blocks.map((b, i) => (
          <View key={i} style={styles.blockRow}>
            {t.layout !== "phone" ? <View style={[styles.blockDot, { backgroundColor: b.subjectId ? rgb(t, "--accent", SHADES[i % SHADES.length]) : rgb(t, "--paper", 0.2) }]} /> : null}
            <SelectField
              value={b.subjectId}
              options={options}
              label="Subject"
              accessibilityLabel={`Subject ${i + 1}`}
              placeholder="Choose a subject…"
              onChange={(subjectId) => {
                setBlock(i, { subjectId });
                onStudySubject(subjectId);
              }}
              textStyle={MEDIUM}
              style={styles.flex}
            />
            <Stepper value={Number(b.hours) || 0} onChange={(hours) => setBlock(i, { hours })} label={`subject ${i + 1}`} />
            {/* `grid h-10 w-8 place-items-center rounded-xl text-paper/40`: a quiet icon button, so clear glass. */}
            <Pressable accessibilityRole="button" accessibilityLabel={`Remove subject ${i + 1}`} onPress={() => patch({ blocks: blocks.filter((_, bi) => bi !== i) })}>
              {({ pressed }) => (
                <Material spec={clearGlass(t, { lit: pressed })} radius={16} style={styles.remove}>
                  <Trash2 size={16} color={pressed ? rgb(t, "--paper") : paper(t, 0.4)} strokeWidth={2} />
                </Material>
              )}
            </Pressable>
          </View>
        ))}
      </View>

      {/* An inline button in a block on the web: its line keeps the page's 24px strut, 6px below the button. */}
      <View style={styles.inlineLine}>
        <TextLink label="Add a subject" icon={Plus} onPress={() => patch({ blocks: [...blocks, { subjectId: "", hours: 1 }] })} />
      </View>
    </HeroCard>
  );
}

export function StudyPanel({ editor, outlineEnabled, mode }: { editor: JournalEditor; outlineEnabled: boolean; mode: AccountMode }) {
  const t = useTheme();
  const subjects = useChronicle((s) => s.subjects);
  const journal = useChronicle((s) => s.journal);
  const lifeLog = useChronicle((s) => s.lifeLog);
  const profile = useChronicle((s) => s.profile);
  const clock = timeFormatOf(profile);
  const { draft, patch, base, goalIds, more, setMore } = editor;
  const edited = useEditedSection(
    {
      date: [draft.date],
      study: [draft.blocks],
      topics: [draft.completedTopics, editor.scheduleRevision],
      revision: [draft.revisionSessions],
      feelings: [draft.mood, draft.energy, draft.motivation, draft.focus],
      notes: [draft.highlights, draft.reflection],
      files: draft.fileIds ?? [],
      goals: goalIds,
      weekly: [editor.weeklyTargets],
      wins: [draft.wins],
      setbacks: [draft.failures],
      lessons: [draft.lessons],
      books: [draft.booksStudied],
      affairs: [draft.currentAffairs],
      mocks: [draft.mocksAttempted],
      tags: [draft.tags],
    },
    base,
    outlineEnabled,
  );

  const recordedSleep = useMemo(() => recordedSleepFor(draft.date, journal, lifeLog), [journal, lifeLog, draft.date]);
  const [lastSelection, setLastSelection] = useState<{ base: JournalEntry; id: string; revision: number } | null>(null);
  const studiedSubjects = useMemo(() => draft.blocks.map((block) => block.subjectId).filter(Boolean), [draft.blocks]);
  const lastStudySubject = lastSelection?.base === base && studiedSubjects.includes(lastSelection.id) ? lastSelection.id : (studiedSubjects.at(-1) ?? "");
  const topicPickerKey = `${base.date}:${lastStudySubject}:${lastSelection?.base === base ? lastSelection.revision : 0}`;
  const selectStudySubject = (id: string) => {
    if (id) setLastSelection((previous) => ({ base, id, revision: (previous?.revision ?? 0) + 1 }));
  };
  const newSyllabusTopics = useMemo(() => {
    const before = new Set((journal.find((j) => j.date === base.date)?.completedTopics ?? []).map((c) => c.topicId).filter(Boolean));
    return (draft.completedTopics ?? []).filter((c) => (c.topicId ? !before.has(c.topicId) : Boolean(c.subjectId))).length;
  }, [draft.completedTopics, journal, base.date]);
  const topicCount = draft.completedTopics?.length ?? 0;
  const quiet = paper(t, 0.45);

  return (
    <Material spec={nestedCard(t, "none", true)} radius={20}>
      <StudyCard draft={draft} patch={patch} subjects={subjects} target={profile.dailyHourTarget} onStudySubject={selectStudySubject} edited={edited === "study"} />
      <Rule />
      <HeroCard
        icon={BookOpenCheck}
        title="Topics completed"
        hint="Choose a subject, then find or add a topic."
        edited={edited === "topics"}
        aside={
          <View style={styles.count}>
            <Text size={20} weight={600} leading={1} trackingEm={-0.03} tabular>
              {topicCount}
            </Text>
            <Text size={11.2} leading={1.5} alpha={0.55}>
              {topicCount === 1 ? "topic" : "topics"}
            </Text>
          </View>
        }
      >
        <TopicPicker
          key={topicPickerKey}
          value={draft.completedTopics ?? []}
          onChange={(completedTopics) => patch({ completedTopics })}
          subjects={subjects}
          journal={journal}
          prefer={studiedSubjects}
          defaultSubjectId={lastStudySubject}
        />
        {newSyllabusTopics > 0 ? (
          <Pressable
            accessibilityRole="checkbox"
            accessibilityState={{ checked: editor.scheduleRevision }}
            onPress={() => editor.setScheduleRevision(!editor.scheduleRevision)}
            style={[styles.schedule, { backgroundColor: rgb(t, "--accent", 0.07) }]}
          >
            <View style={styles.mt2}>
              <Checkbox checked={editor.scheduleRevision} size={16} />
            </View>
            <Text size={12} leading={16 / 12} alpha={0.75} style={styles.flex}>
              Put {newSyllabusTopics === 1 ? "this topic" : `these ${newSyllabusTopics} topics`} on the revision queue.
            </Text>
          </Pressable>
        ) : null}
      </HeroCard>

      <WeeklyTargets
        entry={draft}
        changes={editor.weeklyTargets}
        onChange={editor.setWeeklyTargets}
        frame={(body) => (
          <>
            <Rule />
            <View style={styles.bay}>
              {body}
              {edited === "weekly" ? <EditOutline /> : null}
            </View>
          </>
        )}
      />

      <Rule />
      <PlainCard icon={RotateCcw} title="Revision" aside={draft.revisionSessions?.length ? `${draft.revisionSessions.length} done` : undefined} edited={edited === "revision"}>
        <RevisionPicker date={draft.date} sessions={draft.revisionSessions ?? []} onChange={(revisionSessions) => patch({ revisionSessions })} />
      </PlainCard>
      <Rule />
      <PlainCard icon={Smile} title="How the day felt" edited={edited === "feelings"}>
        <FeelingSliders values={draft} onChange={patch} />
      </PlainCard>

      <Rule />
      <PlainCard icon={PenLine} title="Reflection" edited={edited === "notes"}>
        <View style={styles.gap10}>
          <TextField
            value={draft.highlights ?? ""}
            onChangeText={(highlights) => patch({ highlights })}
            placeholder="One line that captures the day"
            accessibilityLabel="Highlight of the day"
            maxLength={200}
            textStyle={MEDIUM}
          />
          {/* A textarea sits on its line's baseline by its bottom edge, so the line's 7px descent shows below it. */}
          <TextField
            multiline
            minHeight={140}
            value={draft.reflection ?? ""}
            onChangeText={(reflection) => patch({ reflection })}
            placeholder="How did today really go?"
            accessibilityLabel="Reflection"
            style={styles.textareaLine}
          />
        </View>
      </PlainCard>

      <Rule />
      <PlainCard icon={Paperclip} title="Files" aside={draft.fileIds?.length ? `${draft.fileIds.length}` : undefined} edited={edited === "files"}>
        <View style={[dashedBox(t), styles.files]}>
          <CloudOff size={16} color={paper(t, 0.55)} strokeWidth={2} />
          <Text size={12.8} leading={1.5} alpha={0.55} style={styles.flex}>
            {mode === "demo"
              ? "In your own account you can attach notes, photos and PDFs here. The demo saves nothing, so it has no files."
              : "Attachments are stored in your account's cloud space, which this build doesn't have."}
          </Text>
        </View>
      </PlainCard>
      <Rule />
      <PlainCard icon={Sunrise} title="Morning check-in">
        <View style={styles.sleepLine} accessibilityLabel="From your morning check-in">
          <View style={styles.inline}>
            <Sunrise size={14} color={quiet} strokeWidth={2} />
            <Text size={12} leading={16 / 12} alpha={0.6} accessibilityLabel={`Woke at ${recordedSleep.wakeTime ? formatClock(recordedSleep.wakeTime, clock) : "not recorded"}`}>
              {recordedSleep.wakeTime ? formatClock(recordedSleep.wakeTime, clock) : "—"}
            </Text>
          </View>
          <View style={styles.inline}>
            <Moon size={14} color={quiet} strokeWidth={2} />
            <Text size={12} leading={16 / 12} alpha={0.6} accessibilityLabel={`Went to bed at ${recordedSleep.sleepTime ? formatClock(recordedSleep.sleepTime, clock) : "not recorded"}`}>
              {recordedSleep.sleepTime ? formatClock(recordedSleep.sleepTime, clock) : "—"}
            </Text>
          </View>
          <Text size={12} leading={16 / 12} alpha={0.45}>
            from the morning check-in
          </Text>
        </View>
        <Text size={11.2} leading={1.5} alpha={0.45} style={styles.mt8}>
          Wake-up and bedtime are recorded in the Life tab.
        </Text>
      </PlainCard>

      <Rule />
      <Disclosure
        title="More details"
        subtitle="Wins, setbacks, lessons, books, current affairs, mocks and tags"
        open={more}
        onToggle={() => setMore((m) => !m)}
        headerStyle={styles.moreHead}
        bodyStyle={[styles.moreBody, { borderTopColor: line(t) }]}
      >
        <Section title="Wins" edited={edited === "wins"}>
          <ListEditor items={draft.wins ?? []} onChange={(wins) => patch({ wins })} placeholder="What went well?" />
        </Section>
        <Section title="Setbacks" edited={edited === "setbacks"}>
          <ListEditor items={draft.failures ?? []} onChange={(failures) => patch({ failures })} placeholder="What slipped?" />
        </Section>
        <Section title="Lessons" edited={edited === "lessons"}>
          <ListEditor items={draft.lessons ?? []} onChange={(lessons) => patch({ lessons })} placeholder="What will you carry into tomorrow?" />
        </Section>
        <Section title="Books" edited={edited === "books"}>
          <ListEditor
            variant="chips"
            items={(draft.booksStudied ?? []).map((b) => b.title)}
            onChange={(items) => patch({ booksStudied: mergeByKey(items, draft.booksStudied ?? [], "title") })}
            placeholder="Book title"
          />
        </Section>
        <Section title="Current affairs" edited={edited === "affairs"}>
          <ListEditor
            variant="chips"
            items={(draft.currentAffairs ?? []).map((c) => c.title)}
            onChange={(items) => patch({ currentAffairs: mergeByKey(items, draft.currentAffairs ?? [], "title") })}
            placeholder="Headline or topic"
          />
        </Section>
        <Section title="Mocks attempted" edited={edited === "mocks"}>
          <ListEditor
            variant="chips"
            items={(draft.mocksAttempted ?? []).map((m) => m.name)}
            onChange={(items) => patch({ mocksAttempted: mergeByKey(items, draft.mocksAttempted ?? [], "name") })}
            placeholder="Mock name"
          />
        </Section>
        <Section title="Tags" edited={edited === "tags"}>
          <ListEditor variant="chips" items={draft.tags ?? []} onChange={(tags) => patch({ tags })} placeholder="deep-work, revision…" />
        </Section>
      </Disclosure>
    </Material>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  shrink: { flexShrink: 1, minWidth: 0 },
  gap8: { gap: 8 },
  gap10: { gap: 10 },
  gap16: { gap: 16 },
  mt2: { marginTop: 2 },
  mt8: { marginTop: 8 },
  pb4: { paddingBottom: 4 },
  bay: { padding: 16 },
  heroHead: { flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: 16, marginBottom: 20 },
  heroTitle: { flexDirection: "row", alignItems: "center", gap: 12, flexShrink: 1, minWidth: 0 },
  heroTile: { width: 44, height: 44, borderRadius: 20, alignItems: "center", justifyContent: "center", flexShrink: 0 },
  plainHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12, marginBottom: 14 },
  plainTitle: { flexDirection: "row", alignItems: "center", gap: 8 },
  totalRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "flex-end", justifyContent: "space-between", columnGap: 16, rowGap: 4 },
  shares: { flexDirection: "row", gap: 2, height: 8, borderRadius: 999, overflow: "hidden" },
  blockRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  blockDot: { width: 10, height: 10, borderRadius: 5 },
  remove: { width: 32, height: 40, alignItems: "center", justifyContent: "center" },
  // The page's line (Poppins at 16px on a 24px line, as Chrome lays it out) keeps 7px below its baseline;
  // the link's icon puts its own baseline 1px above its bottom.
  inlineLine: { marginBottom: 6 },
  textareaLine: { marginBottom: 7 },
  count: { alignItems: "flex-end" },
  schedule: { flexDirection: "row", alignItems: "flex-start", gap: 10, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 12 },
  files: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 16, paddingVertical: 12 },
  sleepLine: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 12 },
  inline: { flexDirection: "row", alignItems: "center", gap: 4 },
  moreHead: { paddingHorizontal: 16, paddingVertical: 16 },
  moreBody: { gap: 24, borderTopWidth: 1, paddingHorizontal: 16, paddingTop: 20, paddingBottom: 24 },
});
