/*
 * Home's panels, as the web draws them on a phone
 * (src/components/dashboard/widgets.tsx, roadmap/dashboard-card.tsx and
 * habits/habits-panel.tsx). Every figure comes from lib/home.ts, the same
 * functions the web dashboard calls, on the app's clock.
 */
import { useMemo, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import Svg, { Defs, RadialGradient, Rect, Stop } from "react-native-svg";
import {
  ArrowRight,
  ArrowUpRight,
  CalendarCheck,
  Check,
  ClipboardList,
  Clock,
  Flame,
  LineChart,
  ListChecks,
  NotebookPen,
  PieChart,
  Plus,
  Repeat,
  Route,
  Smile,
  Sparkles,
  Target,
  TrendingUp,
} from "lucide-react-native";
import type { GoalData } from "@/lib/goals";
import { habitContext } from "@/lib/habit-engine";
import {
  GOAL_HEALTH,
  HABITS_SHOWN,
  MOOD_LABELS,
  activityFigures,
  activityStats,
  coachIdleLine,
  coachTop,
  focusFigures,
  goalProgressLine,
  goalTone,
  goalsFigures,
  greetingFor,
  habitsFigures,
  metricFigures,
  mockFigures,
  moodHint,
  revisionFigures,
  roadmapWeekFigures,
  todayFigures,
  trendFigures,
  welcomeFigures,
} from "@/lib/home";
import { formatDayShort, isOverdue, planName, weekStartOf, normalizeWeekStart } from "@/lib/roadmap";
import { useChronicle } from "@/lib/store";
import { formatHours, fromISODate, relativeDay } from "@/lib/utils";
import { BarChart } from "~/charts/BarChart";
import { Donut } from "~/charts/Donut";
import { Heatmap } from "~/charts/Heatmap";
import { Sparkline } from "~/charts/Sparkline";
import { Avatar } from "~/components/Avatar";
import { Badge } from "~/components/Badge";
import { Button } from "~/components/Button";
import { CARD_RADIUS, Card, MetricCard, Panel, PanelLink } from "~/components/Card";
import { Material } from "~/components/Material";
import { Progress } from "~/components/Progress";
import { Text } from "~/components/Text";
import { accentFill, accentGlow, innerPanel } from "~/design/materials";
import { accentText, line, paper, rgb, wash } from "~/design/tokens";
import { HabitRow } from "~/habits/HabitRow";
import { useClock } from "~/lib/clock";
import { useShell } from "~/shell/ShellContext";
import { useTheme } from "~/theme/ThemeProvider";
import { ExamCountdown } from "./ExamCountdown";

/** The capture buttons' height: `min-h-11` on CaptureSectionButton. */
const CAPTURE_BUTTON_H = 44;

/* ── Welcome ──────────────────────────────────────────────────────── */

/**
 * A CSS `radial-gradient(<rx>% <ry>% at <x>% <y>%, colour <alpha>, transparent <stop>%)`
 * as an SVG gradient on a box of this size: a circle of radius rx, squashed
 * to the ellipse, in the box's own pixels.
 */
function EllipsePool({ id, w, h, rx, ry, x, y, colour, alpha, stop }: { id: string; w: number; h: number; rx: number; ry: number; x: number; y: number; colour: string; alpha: number; stop: number }) {
  const cx = x * w;
  const cy = y * h;
  const r = rx * w;
  return (
    <RadialGradient id={id} gradientUnits="userSpaceOnUse" cx={cx} cy={cy} r={r} fx={cx} fy={cy} gradientTransform={`translate(${cx} ${cy}) scale(1 ${(ry * h) / r}) translate(${-cx} ${-cy})`}>
      <Stop offset="0" stopColor={colour} stopOpacity={alpha} />
      <Stop offset={stop} stopColor={colour} stopOpacity={0} />
    </RadialGradient>
  );
}

/**
 * The soft pools of light in the greeting's corners:
 * `radial-gradient(110% 75% at 100% 0%, rgb(var(--accent) / 0.13), transparent 62%)`
 * and `radial-gradient(80% 70% at 0% 100%, rgb(var(--aura-2) / 0.09), transparent 62%)`.
 */
function WelcomeLight() {
  const t = useTheme();
  const [size, setSize] = useState({ w: 0, h: 0 });
  return (
    <View pointerEvents="none" style={styles.decoration} onLayout={(e) => setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
      {size.w > 0 ? (
        <Svg width={size.w} height={size.h}>
          <Defs>
            <EllipsePool id="welcome-a" w={size.w} h={size.h} rx={1.1} ry={0.75} x={1} y={0} colour={rgb(t, "--accent")} alpha={0.13} stop={0.62} />
            <EllipsePool id="welcome-b" w={size.w} h={size.h} rx={0.8} ry={0.7} x={0} y={1} colour={rgb(t, "--aura-2")} alpha={0.09} stop={0.62} />
          </Defs>
          {/* The first CSS layer is on top. */}
          <Rect width={size.w} height={size.h} fill="url(#welcome-b)" />
          <Rect width={size.w} height={size.h} fill="url(#welcome-a)" />
        </Svg>
      ) : null}
    </View>
  );
}

/**
 * The coach card's glow: a 160px disc of the accent at 8%, blurred by 40px
 * (`bg-accent/[0.08] blur-2xl`), drawn as the blurred disc's own falloff.
 */
function CoachGlow() {
  const t = useTheme();
  const accent = rgb(t, "--accent");
  // A disc of radius 80 under a 40px Gaussian: about 87% at its centre, half at its edge, nothing 80px beyond.
  const stops = [
    [0, 0.865],
    [0.25, 0.79],
    [0.5, 0.5],
    [0.625, 0.31],
    [0.75, 0.16],
    [0.875, 0.06],
    [1, 0],
  ] as const;
  return (
    <View pointerEvents="none" style={styles.decoration}>
      <Svg width={320} height={320} style={styles.coachGlow}>
        <Defs>
          <RadialGradient id="coach-glow" cx="50%" cy="50%" r="50%">
            {stops.map(([at, k]) => (
              <Stop key={at} offset={at} stopColor={accent} stopOpacity={0.08 * k} />
            ))}
          </RadialGradient>
        </Defs>
        <Rect width={320} height={320} fill="url(#coach-glow)" />
      </Svg>
    </View>
  );
}

export function WelcomePanel() {
  const t = useTheme();
  const clock = useClock();
  const { navigate, openCapture } = useShell();
  const profile = useChronicle((s) => s.profile);
  const now = clock.now();
  const w = welcomeFigures(profile, now);
  const dateLine = fromISODate(clock.today).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });

  return (
    <Card style={styles.welcome}>
      <WelcomeLight />
      <View style={styles.welcomeTop}>
        <View style={styles.who}>
          <Avatar name={profile.name || "You"} size="lg" />
          <View style={styles.shrink}>
            <Text size={13.12} weight={600} leading={1.25} numberOfLines={1}>
              {profile.name || "Your chronicle"}
            </Text>
            <Text size={11.52} leading={1.25} alpha={0.6} numberOfLines={1}>
              {dateLine}
            </Text>
          </View>
        </View>
        <ExamCountdown daysLeft={w.daysLeft} examDate={profile.examDate} exam={profile.targetExam} />
      </View>

      <Text size={12} weight={600} leading={1.333} trackingEm={-0.025} alpha={0.65} accessibilityRole="header" style={styles.homeLabel}>
        Home
      </Text>
      <Text size={27.2} weight={600} leading={1.15} trackingEm={-0.035} style={styles.greeting}>
        {greetingFor(now.getHours())}, {w.firstName}.
      </Text>
      <Text size={14.08} leading={1.5} alpha={0.65} style={styles.dayLine}>
        Day{" "}
        <Text size={14.08} leading={1.5} weight={600} tabular>
          {w.journeyDay}
        </Text>{" "}
        of your preparation for {profile.targetExam}.
      </Text>
      {profile.mission ? (
        <View style={styles.mission}>
          <Target size={16} color={accentText(t)} strokeWidth={2} style={styles.missionIcon} />
          <Text size={13.6} leading={1.625} alpha={0.75} style={styles.shrink}>
            <Text size={13.6} leading={1.625} weight={500}>
              Mission:
            </Text>{" "}
            {profile.mission}
          </Text>
        </View>
      ) : (
        <Text size={13.6} leading={1.625} italic alpha={0.6} style={styles.quote}>
          “{w.quote}”
        </Text>
      )}

      <View style={styles.welcomeActions}>
        {openCapture ? (
          <Button label="Log today's study" icon={Plus} height={CAPTURE_BUTTON_H} onPress={() => openCapture({})} accessibilityHint="Opens Daily Capture" />
        ) : null}
        <Button
          label="Journal"
          variant="outline"
          iconAfter={ArrowUpRight}
          iconAfterColor={paper(t, 0.6)}
          gap={6}
          height={42}
          accessibilityRole="link"
          onPress={() => navigate("/journal")}
        />
      </View>
    </Card>
  );
}

/* ── Headline numbers ─────────────────────────────────────────────── */

/** Fourteen small dots, one per day, filled where something was studied (shown from 640px). */
function DayDots({ days }: { days: { date: string; hours: number }[] }) {
  const t = useTheme();
  return (
    <View style={styles.dots} accessible accessibilityRole="image" accessibilityLabel={`Studied on ${days.filter((d) => d.hours > 0).length} of the last ${days.length} days`}>
      {days.map((d) => (
        <View key={d.date} style={[styles.dot, { backgroundColor: d.hours > 0 ? rgb(t, "--bloom-1") : paper(t, 0.15) }]} />
      ))}
    </View>
  );
}

export function MetricGrid() {
  const clock = useClock();
  const { navigate } = useShell();
  const journal = useChronicle((s) => s.journal);
  // Recomputed when the records or the day change, as the web's is when the records do.
  const m = useMemo(() => metricFigures(journal, clock.now()), [journal, clock]);

  return (
    <View style={styles.metrics}>
      <View style={styles.metricRow}>
        <MetricCard
          label="Study streak"
          icon={Flame}
          value={m.streak}
          unit={m.streak === 1 ? "day" : "days"}
          hint={`Best ${m.longest} ${m.longest === 1 ? "day" : "days"}`}
          chart={<DayDots days={m.days14} />}
          style={styles.metricCell}
        />
        <MetricCard
          label="Total hours"
          icon={Clock}
          value={m.total}
          unit="h"
          hint={`${formatHours(m.last7)} in the last 7 days`}
          chart={m.days14.some((d) => d.hours > 0) ? <Sparkline values={m.days14.map((d) => d.hours)} width={96} height={34} label="Hours per day, last 14 days" /> : undefined}
          delta={
            m.change !== null
              ? { text: `${m.change > 0 ? "+" : ""}${m.change}%`, tone: m.change > 0 ? "up" : m.change < 0 ? "down" : "neutral", label: "against the 7 days before" }
              : undefined
          }
          onPress={() => navigate("/heatmap")}
          style={styles.metricCell}
        />
      </View>
      <View style={styles.metricRow}>
        <MetricCard label="Days studied" icon={CalendarCheck} value={m.days} hint={`${m.active30} of the last 30 days`} style={styles.metricCell} />
        <MetricCard
          label="Average mood"
          icon={Smile}
          value={m.mood ? m.mood : "—"}
          unit={m.mood ? "/ 5" : undefined}
          hint={moodHint(m.mood)}
          chart={m.moods.length >= 2 ? <Sparkline values={m.moods} width={96} height={34} label="Mood, last 14 days" /> : undefined}
          style={styles.metricCell}
        />
      </View>
    </View>
  );
}

/* ── Today ────────────────────────────────────────────────────────── */

export function TodayPanel() {
  const t = useTheme();
  const clock = useClock();
  const { navigate, openCapture } = useShell();
  const journal = useChronicle((s) => s.journal);
  const subjects = useChronicle((s) => s.subjects);
  const accomplished = useChronicle((s) => s.accomplished);
  const target = useChronicle((s) => s.profile.dailyHourTarget);
  const plans = useChronicle((s) => s.plans);
  const today = clock.today;
  const f = useMemo(() => todayFigures({ journal, accomplished, target, plans }, today), [journal, accomplished, target, plans, today]);
  const name = (id: string) => subjects.find((s) => s.id === id)?.name ?? id;
  const entry = f.entry;

  return (
    <Panel
      eyebrow="Today"
      title={entry ? `${formatHours(f.hours)} logged` : "Nothing logged yet"}
      description={target ? `Daily target ${formatHours(target)}` : undefined}
      action={f.done ? <Badge tone="positive" icon={Check} label="Accomplished" /> : undefined}
    >
      <Progress value={f.pct} height={8} tone={f.pct >= 100 ? "positive" : "accent"} label="Today's hours against the daily target" />
      <Text size={11.52} leading={1.5} alpha={0.6} tabular style={styles.mt6}>
        {target ? `${Math.round(f.pct)}% of today's target` : "Set a daily target in Settings"}
      </Text>

      {entry && entry.blocks.length > 0 ? (
        <View style={styles.blocks}>
          {entry.blocks.slice(0, 4).map((b, i) => (
            <View key={i} style={styles.block}>
              <Text size={13.12} leading={1.5} alpha={0.8} numberOfLines={1} style={styles.flex}>
                {name(b.subjectId)}
              </Text>
              <Progress value={entry.totalHours ? (b.hours / entry.totalHours) * 100 : 0} style={styles.blockBar} />
              <Text size={12} leading={1.5} alpha={0.65} tabular style={styles.blockHours}>
                {formatHours(b.hours)}
              </Text>
            </View>
          ))}
        </View>
      ) : (
        <Text size={13.12} leading={1.625} alpha={0.65} style={styles.mt16}>
          One entry keeps the streak alive. It takes a minute: subjects, hours and how the day went.
        </Text>
      )}

      {entry ? (
        <View style={styles.badges}>
          {entry.mood > 0 ? <Badge label={`Mood: ${MOOD_LABELS[entry.mood]}`} /> : null}
          {entry.focus > 0 ? <Badge label={`Focus ${entry.focus}/5`} /> : null}
        </View>
      ) : null}

      {f.planned.length > 0 ? (
        <View style={[styles.planned, { borderTopColor: line(t) }]}>
          <Text variant="eyebrow" style={styles.mb8}>
            Planned for today
          </Text>
          <View style={styles.gap6}>
            {f.planned.map(({ plan, item }) => (
              <Pressable
                key={item.id}
                accessibilityRole="link"
                onPress={() => navigate(`/roadmap?plan=${encodeURIComponent(plan.id)}&item=${encodeURIComponent(item.id)}`)}
              >
                {({ pressed }) => (
                  <View style={[styles.plannedRow, pressed && { backgroundColor: rgb(t, "--paper", 0.05) }]}>
                    <ClipboardList size={14} color={accentText(t)} strokeWidth={2} />
                    <Text size={12.8} leading={1.5} alpha={0.8} numberOfLines={1} style={styles.flex}>
                      {item.title}
                    </Text>
                    <Text size={10.88} leading={1.5} alpha={0.55} numberOfLines={1} style={styles.planName}>
                      {planName(plan)}
                    </Text>
                  </View>
                )}
              </Pressable>
            ))}
          </View>
        </View>
      ) : null}

      {openCapture ? (
        <View style={styles.todayAction}>
          <Button
            label={entry ? "Update today's entry" : "Log today's study"}
            icon={NotebookPen}
            variant={entry ? "outline" : "primary"}
            height={CAPTURE_BUTTON_H}
            onPress={() => openCapture({})}
            style={styles.stretch}
          />
        </View>
      ) : null}
    </Panel>
  );
}

/* ── Revision ─────────────────────────────────────────────────────── */

export function RevisionPanel() {
  const t = useTheme();
  const clock = useClock();
  const { navigate } = useShell();
  const revisions = useChronicle((s) => s.revisions);
  const subjects = useChronicle((s) => s.subjects);
  const today = clock.today;
  const r = useMemo(() => revisionFigures(revisions, today), [revisions, today]);
  const name = (id: string) => subjects.find((s) => s.id === id)?.name ?? id;

  return (
    <Panel eyebrow="Revision" title={r.title} description={r.description} icon={Repeat} action={<PanelLink label="Queue" onPress={() => navigate("/revision")} />}>
      {r.due.length === 0 ? (
        <Text size={13.12} leading={1.625} alpha={0.65}>
          Every topic is on schedule. New revisions appear here on the day they come back.
        </Text>
      ) : (
        <View style={styles.gap8}>
          {r.due.map((item) => (
            <Material key={item.id} spec={innerPanel(t)} radius={16} style={styles.revision}>
              <View style={[styles.repTile, { backgroundColor: rgb(t, "--accent", 0.1) }]}>
                <Text size={9.92} weight={600} leading={1.5} tabular color={accentText(t)}>
                  R{item.repetitions}
                </Text>
              </View>
              <View style={styles.flex}>
                <Text size={13.12} weight={500} leading={1.5} numberOfLines={1}>
                  {item.topic}
                </Text>
                <Text size={11.2} leading={1.5} alpha={0.6} numberOfLines={1}>
                  {name(item.subjectId)}
                </Text>
              </View>
              {item.nextDue < today ? (
                <Text size={10.56} weight={600} leading={1.5} color={rgb(t, "--danger")}>
                  Overdue
                </Text>
              ) : null}
            </Material>
          ))}
        </View>
      )}
    </Panel>
  );
}

/* ── Study activity ───────────────────────────────────────────────── */

export function ActivityPanel() {
  const t = useTheme();
  const clock = useClock();
  const { navigate } = useShell();
  const journal = useChronicle((s) => s.journal);
  const a = useMemo(() => activityFigures(journal, clock.now()), [journal, clock]);

  return (
    <Panel eyebrow="Study activity" title="A year of preparation, day by day" action={<PanelLink label="Full view" onPress={() => navigate("/heatmap")} />}>
      <Heatmap cells={a.cells} label="Study hours by day" />
      <View style={styles.statGrid}>
        {activityStats(a).map((s) => (
          <Material key={s.k} spec={innerPanel(t)} radius={16} style={styles.stat}>
            <Text size={11.2} leading={1.5} alpha={0.6}>
              {s.k}
            </Text>
            <Text size={16.8} weight={600} leading={1.5} trackingEm={-0.02} tabular style={styles.mt4}>
              {String(s.v)}
            </Text>
          </Material>
        ))}
      </View>
    </Panel>
  );
}

/* ── Study performance ────────────────────────────────────────────── */

export function TrendPanel() {
  const clock = useClock();
  const journal = useChronicle((s) => s.journal);
  const target = useChronicle((s) => s.profile.dailyHourTarget);
  const f = useMemo(() => trendFigures(journal, clock.now()), [journal, clock]);
  const t = useTheme();

  return (
    <Panel
      eyebrow="Last 14 days"
      title="Study hours per day"
      icon={LineChart}
      action={
        target ? (
          <View style={[styles.goalChip, { backgroundColor: wash(t, 0.05) }]}>
            <Text size={11.2} weight={500} leading={1.5} alpha={0.65}>
              Goal {target}h
            </Text>
          </View>
        ) : undefined
      }
    >
      <Text size={12.48} leading={1.5} alpha={0.65} tabular style={styles.trendLine}>
        <Text size={12.48} leading={1.5} weight={600}>
          {formatHours(f.total)}
        </Text>{" "}
        in total,{" "}
        <Text size={12.48} leading={1.5} weight={600}>
          {formatHours(f.average)}
        </Text>{" "}
        a day on average
      </Text>
      <BarChart data={f.data} target={target || undefined} formatValue={(v) => `${v}h`} height={150} />
    </Panel>
  );
}

export function FocusPanel() {
  const clock = useClock();
  const { navigate } = useShell();
  const journal = useChronicle((s) => s.journal);
  const subjects = useChronicle((s) => s.subjects);
  const f = useMemo(() => focusFigures(journal, subjects, clock.now()), [journal, subjects, clock]);

  return (
    <Panel eyebrow="Last 30 days" title="Where the hours went" icon={PieChart} action={<PanelLink label="Subjects" onPress={() => navigate("/subjects")} />}>
      {f.data.length ? (
        <Donut segments={f.data} size={132} thickness={15} centerLabel={`${f.total}h`} centerSub="total" />
      ) : (
        <Text size={13.12} leading={1.5} alpha={0.6} style={styles.empty}>
          Log study hours to see the subject split.
        </Text>
      )}
    </Panel>
  );
}

/* ── Mock performance ─────────────────────────────────────────────── */

export function MockPanel() {
  const t = useTheme();
  const clock = useClock();
  const { navigate } = useShell();
  const mocks = useChronicle((s) => s.mocks);
  const m = useMemo(() => mockFigures(mocks), [mocks]);
  const delta = m.delta;

  return (
    <Panel eyebrow="Mock performance" title={m.title} icon={TrendingUp} action={<PanelLink label="Analytics" onPress={() => navigate("/mocks")} />}>
      {!m.latest ? (
        <Text size={13.12} leading={1.625} alpha={0.65}>
          Log a mock test to see your scores over time, your best and the section that needs the most work.
        </Text>
      ) : (
        <View style={styles.gap16}>
          <View style={styles.mockTop}>
            <View>
              <Text size={32} weight={600} leading={1} trackingEm={-0.04} tabular>
                {m.latest.pct}%
              </Text>
              <Text size={12} leading={1.5} alpha={0.65} style={styles.mt6}>
                Latest · {relativeDay(m.latest.date, clock.today)}
                {delta !== null && delta !== 0 ? (
                  <Text size={12} leading={1.5} weight={600} color={rgb(t, delta > 0 ? "--positive" : "--danger")}>
                    {"  "}
                    {delta > 0 ? "+" : ""}
                    {delta} pts
                  </Text>
                ) : null}
              </Text>
            </View>
            {m.series.length >= 2 ? (
              <Sparkline values={m.series.slice(-10).map((s) => s.pct)} width={128} height={46} tone={delta !== null && delta < 0 ? "down" : "up"} label="Mock scores, most recent ten" />
            ) : null}
          </View>
          <View style={styles.mockStats}>
            {[
              { k: "Mocks", v: m.series.length },
              { k: "Best", v: `${m.best}%` },
              { k: "Average", v: `${m.avg}%` },
            ].map((s) => (
              <Material key={s.k} spec={innerPanel(t)} radius={16} style={styles.mockStat}>
                <Text size={10.88} leading={1.5} alpha={0.6}>
                  {s.k}
                </Text>
                <Text size={15.2} weight={600} leading={1.5} tabular style={styles.mt2}>
                  {String(s.v)}
                </Text>
              </Material>
            ))}
          </View>
          {m.weakest || m.areas.length > 0 ? (
            <View>
              <Text variant="eyebrow" style={styles.mb6}>
                To work on
              </Text>
              <View style={styles.badges0}>
                {m.weakest ? <Badge tone="warning" label={`${m.weakest.name} · ${m.weakest.pct}%`} /> : null}
                {m.areas.slice(0, 3).map((a) => (
                  <Badge key={a} label={a} />
                ))}
              </View>
            </View>
          ) : null}
        </View>
      )}
    </Panel>
  );
}

/* ── Goals ────────────────────────────────────────────────────────── */

export function GoalsPanel() {
  const t = useTheme();
  const clock = useClock();
  const { navigate } = useShell();
  const goals = useChronicle((s) => s.goals);
  const journal = useChronicle((s) => s.journal);
  const subjects = useChronicle((s) => s.subjects);
  const mocks = useChronicle((s) => s.mocks);
  const revisions = useChronicle((s) => s.revisions);
  const books = useChronicle((s) => s.books);
  const currentAffairs = useChronicle((s) => s.currentAffairs);
  const reflections = useChronicle((s) => s.reflections);
  const mistakes = useChronicle((s) => s.mistakes);
  const lifeLog = useChronicle((s) => s.lifeLog);
  const today = clock.today;
  const g = useMemo(() => {
    const data: GoalData = { journal, subjects, mocks, revisions, books, currentAffairs, reflections, mistakes, lifeLog };
    return goalsFigures(goals, data, today);
  }, [goals, journal, subjects, mocks, revisions, books, currentAffairs, reflections, mistakes, lifeLog, today]);

  return (
    <Panel eyebrow="Short Term Goals" title={g.title} icon={Target} action={<PanelLink label="All goals" onPress={() => navigate("/goals")} />}>
      {g.active.length === 0 ? (
        <Text size={13.12} leading={1.625} alpha={0.65}>
          Set a goal with a target, such as hours this week or a subject&apos;s mastery, and its progress will show here.
        </Text>
      ) : (
        <View style={styles.gap16}>
          {g.active.map((p) => {
            const h = GOAL_HEALTH[p.health];
            return (
              <View key={p.goal.id}>
                <View style={styles.goalTop}>
                  <Pressable accessibilityRole="link" onPress={() => navigate(`/goals?goal=${encodeURIComponent(p.goal.id)}`)} style={styles.shrink}>
                    {({ pressed }) => (
                      <Text size={13.44} weight={500} leading={1.5} numberOfLines={1} color={pressed ? accentText(t) : undefined}>
                        {p.goal.title}
                      </Text>
                    )}
                  </Pressable>
                  {h ? <Badge tone={h.tone} label={h.label} /> : null}
                </View>
                <Progress value={p.pct ?? 0} height={8} label={`${p.goal.title}: ${p.pct ?? 0}% of target`} tone={goalTone(p.health)} />
                <Text size={11.2} leading={1.5} alpha={0.6} tabular style={styles.mt4}>
                  {goalProgressLine(p)}
                </Text>
              </View>
            );
          })}
        </View>
      )}
    </Panel>
  );
}

/* ── This week's plan ─────────────────────────────────────────────── */

export function RoadmapWeekCard() {
  const t = useTheme();
  const clock = useClock();
  const { navigate } = useShell();
  const plans = useChronicle((s) => s.plans);
  const weekStart = useChronicle((s) => normalizeWeekStart(s.profile.weekStart));
  const today = clock.today;
  const f = useMemo(() => roadmapWeekFigures(plans, today), [plans, today]);
  if (!f) return null;
  const { week, counts, open } = f;

  return (
    <Card style={styles.roadmap}>
      <View style={styles.roadmapHead}>
        <View style={styles.roadmapTitle}>
          <Route size={16} color={accentText(t)} strokeWidth={2} />
          <Text size={16} weight={600} leading={1.5} trackingEm={-0.025} accessibilityRole="header">
            This week&apos;s plan
          </Text>
        </View>
        <Pressable accessibilityRole="link" accessibilityLabel="Roadmap" onPress={() => navigate("/roadmap")} hitSlop={8} style={styles.roadmapLink}>
          <Text size={12} leading={1.333} alpha={0.6}>
            Roadmap
          </Text>
          <ArrowRight size={14} color={paper(t, 0.6)} strokeWidth={2} />
        </Pressable>
      </View>
      {week && counts ? (
        <View style={styles.gap12}>
          <View>
            {/* An inline link in a block of body text: its line is the body's 24px. */}
            <Pressable accessibilityRole="link" onPress={() => navigate(`/roadmap?plan=${encodeURIComponent(week.id)}`)}>
              <Text size={14} weight={600} leading={24 / 14}>
                {planName(week)}
              </Text>
            </Pressable>
            {week.focus ? (
              <Text size={12} leading={1.333} alpha={0.65} numberOfLines={2} style={styles.mt2}>
                {week.focus}
              </Text>
            ) : null}
          </View>
          <View>
            <View style={styles.execHead}>
              <Text size={11.52} weight={600} leading={1.5} alpha={0.7}>
                Planned work done
              </Text>
              <Text size={11.52} leading={1.5} alpha={0.6} tabular>
                {counts.total ? `${counts.completed} of ${counts.total} · ${counts.pct ?? 0}%` : "Nothing planned yet"}
              </Text>
            </View>
            <Progress
              value={counts.pct ?? 0}
              tone={counts.total > 0 && (counts.pct ?? 0) >= 100 ? "positive" : "accent"}
              label="Planned work done"
              valueText={counts.total ? `${counts.completed} of ${counts.total} done` : "Nothing planned yet"}
            />
          </View>
          {open.length > 0 ? (
            <View style={styles.gap6}>
              {open.map((it) => (
                <View key={it.id} style={styles.openItem}>
                  <View style={[styles.bullet, { backgroundColor: rgb(t, "--accent") }]} />
                  <Text size={12} leading={1.333} alpha={0.75} style={styles.flex}>
                    {it.title}
                  </Text>
                  {it.targetDate ? (
                    <Text
                      size={12}
                      leading={1.333}
                      weight={isOverdue(it, week, today) ? 600 : 400}
                      color={isOverdue(it, week, today) ? rgb(t, "--danger") : paper(t, 0.55)}
                    >
                      {formatDayShort(it.targetDate)}
                    </Text>
                  ) : null}
                </View>
              ))}
            </View>
          ) : null}
          {counts.overdue > 0 ? (
            <Text size={11.52} weight={600} leading={1.5} color={rgb(t, "--danger")}>
              {counts.overdue} overdue
            </Text>
          ) : null}
        </View>
      ) : (
        <View style={styles.gap12}>
          <Text size={14} leading={1.428} alpha={0.7}>
            No plan for this week yet.
          </Text>
          <Button
            label="Plan this week"
            icon={Plus}
            variant="outline"
            size="sm"
            onPress={() => navigate(`/roadmap?new=week&start=${weekStartOf(today, weekStart)}`)}
            style={styles.alignStart}
          />
        </View>
      )}
    </Card>
  );
}

/* ── Habits ───────────────────────────────────────────────────────── */

export function HabitsPanel() {
  const clock = useClock();
  const { navigate } = useShell();
  const habits = useChronicle((s) => s.habits);
  const journal = useChronicle((s) => s.journal);
  const lifeLog = useChronicle((s) => s.lifeLog);
  const revisions = useChronicle((s) => s.revisions);
  const plans = useChronicle((s) => s.plans);
  const subjects = useChronicle((s) => s.subjects);
  const weekStart = useChronicle((s) => s.profile.weekStart);
  const today = clock.today;
  const ctx = useMemo(
    () => habitContext({ journal, lifeLog, revisions, plans, subjects, profile: { weekStart } }, today),
    [journal, lifeLog, revisions, plans, subjects, weekStart, today],
  );
  const f = useMemo(() => habitsFigures(habits, ctx), [habits, ctx]);

  return (
    <Panel eyebrow="My Habits" title={f.title} description={f.description} icon={ListChecks} action={<PanelLink label="View all habits" onPress={() => navigate("/habits")} />}>
      {!f.hasHabits ? (
        <View style={styles.gap12}>
          <Text size={13.12} leading={1.625} alpha={0.65}>
            Connect a habit to your journal, sleep or revision and it fills in from what you record there.
          </Text>
          <Button label="Create a habit" icon={Plus} variant="outline" size="sm" onPress={() => navigate("/habits?new=1")} style={styles.alignStart} />
        </View>
      ) : f.list.length === 0 ? (
        <Text size={13.12} leading={1.625} alpha={0.65}>
          None of your habits is due today. Enjoy the rest day.
        </Text>
      ) : (
        <View>
          <View style={styles.habitList} accessibilityLabel="Today's habits">
            {f.list.slice(0, HABITS_SHOWN).map((item, i) => (
              <HabitRow
                key={item.habit.id}
                item={item}
                first={i === 0}
                onOpen={() => navigate(`/habits?habit=${encodeURIComponent(item.habit.id)}`)}
                onRecord={navigate}
              />
            ))}
          </View>
          {f.list.length > HABITS_SHOWN ? (
            <Pressable accessibilityRole="link" onPress={() => navigate("/habits")} style={styles.mt8}>
              <Text size={12.16} weight={600} leading={1.5} tone="accent">
                {f.list.length - HABITS_SHOWN} more today
              </Text>
            </Pressable>
          ) : null}
        </View>
      )}
    </Panel>
  );
}

/* ── Coach ────────────────────────────────────────────────────────── */

export function CoachNudge() {
  const t = useTheme();
  const clock = useClock();
  const { navigate } = useShell();
  const profile = useChronicle((s) => s.profile);
  const journal = useChronicle((s) => s.journal);
  const subjects = useChronicle((s) => s.subjects);
  const revisions = useChronicle((s) => s.revisions);
  const plans = useChronicle((s) => s.plans);
  const habits = useChronicle((s) => s.habits);
  const goals = useChronicle((s) => s.goals);
  const mocks = useChronicle((s) => s.mocks);
  const lifeLog = useChronicle((s) => s.lifeLog);
  const books = useChronicle((s) => s.books);
  const currentAffairs = useChronicle((s) => s.currentAffairs);
  const mistakes = useChronicle((s) => s.mistakes);
  const log = useChronicle((s) => s.coach);
  const today = clock.today;
  const top = useMemo(
    () => coachTop({ profile, journal, subjects, revisions, plans, habits, goals, mocks, lifeLog, books, currentAffairs, mistakes }, log, today),
    [profile, journal, subjects, revisions, plans, habits, goals, mocks, lifeLog, books, currentAffairs, mistakes, log, today],
  );

  return (
    <Card style={styles.coach}>
      <CoachGlow />
      <View style={styles.coachHead}>
        <Material spec={{ ...accentFill(t), boxShadow: `${accentFill(t).boxShadow}, ${accentGlow(t)}` }} radius={20} style={styles.coachTile}>
          <Sparkles size={17.6} color={rgb(t, "--accent-fg")} strokeWidth={2} />
        </Material>
        <Text variant="eyebrow">Coach&apos;s read</Text>
      </View>
      {top ? (
        <>
          <Text size={14.72} weight={600} leading={1.375} style={styles.mt16}>
            {top.title}
          </Text>
          <Text size={13.12} leading={1.625} alpha={0.7} style={styles.mt4}>
            {top.why}
          </Text>
          {top.evidence[0] ? (
            <Text size={11.84} leading={1.625} alpha={0.55} style={styles.mt8}>
              {top.evidence[0].text}
            </Text>
          ) : null}
        </>
      ) : (
        <Text size={14.4} leading={1.625} alpha={0.8} style={styles.mt16}>
          {coachIdleLine(journal.length > 0)}
        </Text>
      )}
      <View style={styles.coachActions}>
        {top ? <Button label={top.action.label} size="sm" height={36} onPress={() => navigate(top.action.href)} accessibilityRole="link" /> : null}
        <Button
          label={top ? "All suggestions" : "Open the coach"}
          variant="outline"
          size="sm"
          height={36}
          iconAfter={ArrowUpRight}
          iconAfterColor={paper(t, 0.6)}
          gap={6}
          accessibilityRole="link"
          onPress={() => navigate("/coach?tab=suggestions")}
        />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  shrink: { flexShrink: 1, minWidth: 0 },
  stretch: { alignSelf: "stretch" },
  alignStart: { alignSelf: "flex-start" },
  mt2: { marginTop: 2 },
  mt4: { marginTop: 4 },
  mt6: { marginTop: 6 },
  mt8: { marginTop: 8 },
  mt16: { marginTop: 16 },
  mb6: { marginBottom: 6 },
  mb8: { marginBottom: 8 },
  gap6: { gap: 6 },
  gap8: { gap: 8 },
  gap12: { gap: 12 },
  gap16: { gap: 16 },

  // The card clips its decorations (`overflow-hidden`), inside its 1px edge; its shadow stays outside.
  decoration: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, borderRadius: CARD_RADIUS - 1, overflow: "hidden" },
  welcome: { padding: 24 },
  welcomeTop: { flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: 16 },
  who: { flexDirection: "row", alignItems: "center", gap: 12, flexShrink: 1, minWidth: 0 },
  homeLabel: { marginTop: 20 },
  greeting: { marginTop: 4 },
  dayLine: { marginTop: 6 },
  mission: { marginTop: 12, flexDirection: "row", alignItems: "flex-start", gap: 8 },
  missionIcon: { marginTop: 2 },
  quote: { marginTop: 12, maxWidth: 448 },
  welcomeActions: { flexDirection: "row", flexWrap: "wrap", gap: 8, paddingTop: 24 },

  metrics: { gap: 12 },
  metricRow: { flexDirection: "row", gap: 12 },
  metricCell: { flex: 1 },
  dots: { flexDirection: "row", flexWrap: "wrap", width: 7 * 8 + 6 * 4, gap: 4 },
  dot: { width: 8, height: 8, borderRadius: 4 },

  blocks: { marginTop: 16, gap: 10 },
  block: { flexDirection: "row", alignItems: "center", gap: 12 },
  blockBar: { width: 64 },
  blockHours: { width: 48, textAlign: "right" },
  badges: { marginTop: 16, flexDirection: "row", flexWrap: "wrap", gap: 6 },
  badges0: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  planned: { marginTop: 20, borderTopWidth: 1, paddingTop: 16 },
  plannedRow: { flexDirection: "row", alignItems: "center", gap: 8, borderRadius: 12, paddingHorizontal: 4, paddingVertical: 4 },
  planName: { maxWidth: 96, flexShrink: 0 },
  todayAction: { paddingTop: 20 },

  revision: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 12, paddingVertical: 10 },
  repTile: { width: 28, height: 28, borderRadius: 12, alignItems: "center", justifyContent: "center" },

  statGrid: { marginTop: 24, flexDirection: "row", flexWrap: "wrap", gap: 12 },
  stat: { flexBasis: "45%", flexGrow: 1, paddingHorizontal: 14, paddingVertical: 12 },

  goalChip: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  trendLine: { marginTop: -4, marginBottom: 16 },
  empty: { paddingVertical: 24, textAlign: "center" },

  mockTop: { flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between", gap: 12 },
  mockStats: { flexDirection: "row", gap: 8 },
  mockStat: { flex: 1, paddingHorizontal: 12, paddingVertical: 10 },

  goalTop: { marginBottom: 6, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },

  roadmap: { padding: 20 },
  roadmapHead: { marginBottom: 12, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  roadmapTitle: { flexDirection: "row", alignItems: "center", gap: 8, flexShrink: 1 },
  roadmapLink: { flexDirection: "row", alignItems: "center", gap: 4 },
  execHead: { marginBottom: 6, flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", gap: 12 },
  openItem: { flexDirection: "row", alignItems: "flex-start", gap: 8 },
  bullet: { marginTop: 6, width: 4, height: 4, borderRadius: 2 },

  habitList: { marginVertical: -4 },

  coach: { padding: 20 },
  // The disc is 160px at -right-10 -top-12; its blur reaches 80px further.
  coachGlow: { position: "absolute", right: -40 - 80, top: -48 - 80 },
  coachHead: { flexDirection: "row", alignItems: "center", gap: 12 },
  coachTile: { width: 40, height: 40, alignItems: "center", justifyContent: "center" },
  coachActions: { marginTop: "auto", paddingTop: 20, flexDirection: "row", flexWrap: "wrap", gap: 8 },
});
