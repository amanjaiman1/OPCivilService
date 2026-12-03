"use client";

import { useMemo, useState } from "react";
import { AlertTriangle, Coffee, Hourglass, Mountain, Pause, Play, Plus, Repeat, SkipForward, Square, Timer, Watch, X } from "lucide-react";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { Field, Input, Select } from "@/components/ui/form";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/components/ui/toast";
import { setFocusPreferences } from "@/lib/focus/actions";
import { primeFocusAudio } from "@/lib/focus/alerts";
import { deviceZone } from "@/lib/focus/days";
import { allowedActions, checkPlan, FOCUS_LIMITS, FocusError, measure } from "@/lib/focus/engine";
import { readFocusData } from "@/lib/focus/records";
import type { DistractionCategory, FocusMode, FocusPlan, FocusSession } from "@/lib/focus/types";
import { useToday } from "@/lib/hooks";
import { useChronicle } from "@/lib/store";
import { cn } from "@/lib/utils";
import { useFocusInternals } from "./focus-runtime";
import { clockText, minutesText, msText, timeOfDay, useNow } from "./focus-time";
import styles from "./focus.module.css";

/* ── what each mode is ─────────────────────────────────────────── */

export const MODE_META: Record<FocusMode, { name: string; hint: string; icon: typeof Timer }> = {
  pomodoro: { name: "Pomodoro", hint: "Focus in cycles with short breaks, and a long one after a few.", icon: Repeat },
  deep: { name: "Deep Work", hint: "One long block for hard material. Breaks if you want them.", icon: Mountain },
  countdown: { name: "Countdown", hint: "Your own length. Extend it, or finish early.", icon: Hourglass },
  stopwatch: { name: "Stopwatch", hint: "Counts up until you finish. Stops itself at 4 hours.", icon: Watch },
};

export const DISTRACTION_WORDS: Record<DistractionCategory, string> = {
  phone: "Phone",
  social: "Social media",
  interruption: "Interrupted",
  concentration: "Lost focus",
  other: "Other",
};

const presets: Record<Exclude<FocusMode, "stopwatch">, number[]> = { pomodoro: [25, 50], deep: [45, 60, 90, 120], countdown: [15, 30, 45, 60] };

export function FocusSessionView({ session }: { session: FocusSession | null }) {
  return session ? <LiveSession session={session} /> : <Setup />;
}

/* ── setting a session up ───────────────────────────────────────── */

function Setup() {
  const { controller } = useFocusInternals();
  const subjects = useChronicle((s) => s.subjects);
  const plans = useChronicle((s) => s.plans);
  const focusData = useChronicle((s) => s.profile.focus);
  const today = useToday();
  const toast = useToast();
  const prefs = useMemo(() => readFocusData(focusData).prefs, [focusData]);
  const [mode, setMode] = useState<FocusMode>(prefs.mode);
  const [minutes, setMinutes] = useState<Record<Exclude<FocusMode, "stopwatch">, number>>({ pomodoro: prefs.pomodoroMin, deep: prefs.deepMin, countdown: prefs.countdownMin });
  const [shortBreak, setShortBreak] = useState(prefs.shortBreakMin);
  const [longBreak, setLongBreak] = useState(prefs.longBreakMin);
  const [longEvery, setLongEvery] = useState(prefs.longEvery);
  const [cycles, setCycles] = useState<number | null>(prefs.cycles);
  const [autoBreak, setAutoBreak] = useState(prefs.autoBreak);
  // Last time's subject, if it's still there.
  const [subjectId, setSubjectId] = useState<string>(() => (prefs.lastSubjectId && subjects.some((s) => s.id === prefs.lastSubjectId) ? prefs.lastSubjectId : ""));
  const [topicId, setTopicId] = useState("");
  const [roadmap, setRoadmap] = useState("");
  const [objective, setObjective] = useState("");
  const [error, setError] = useState<string | null>(null);
  const subject = subjects.find((s) => s.id === subjectId);
  const activities = useMemo(
    () =>
      plans
        .filter((p) => !p.archivedAt && p.start <= today && p.end >= today)
        .flatMap((p) => (p.items ?? []).filter((i) => i.status === "notStarted" || i.status === "inProgress").map((i) => ({ value: `${p.id}::${i.id}`, label: i.title, subjectId: i.subjectId }))),
    [plans, today],
  );

  const plan: FocusPlan = {
    focusMin: mode === "stopwatch" ? null : minutes[mode],
    shortBreakMin: shortBreak,
    longBreakMin: longBreak,
    longEvery,
    cycles: mode === "pomodoro" ? cycles : null,
    autoBreak: mode === "pomodoro" ? autoBreak : false,
  };
  const problem = checkPlan(mode, plan);

  const start = () => {
    if (problem) return setError(problem);
    primeFocusAudio();
    const [planId, itemId] = roadmap ? roadmap.split("::") : [];
    try {
      controller.start({
        id: `fs_${crypto.randomUUID()}`,
        mode,
        plan,
        subjectId: subjectId || null,
        topicId: topicId || null,
        roadmap: planId && itemId ? { planId, itemId } : null,
        objective,
        zone: deviceZone(),
      });
      setFocusPreferences({
        ...prefs,
        mode,
        ...(mode === "pomodoro" ? { pomodoroMin: minutes.pomodoro, shortBreakMin: shortBreak, longBreakMin: longBreak, longEvery, cycles, autoBreak } : {}),
        ...(mode === "deep" ? { deepMin: minutes.deep } : {}),
        ...(mode === "countdown" ? { countdownMin: minutes.countdown } : {}),
        lastSubjectId: subjectId || prefs.lastSubjectId,
      });
    } catch (e) {
      const message = e instanceof FocusError ? e.message : "Couldn't start the session.";
      setError(message);
      toast({ title: "Not started", description: message, tone: "error" });
    }
  };

  const range = mode === "stopwatch" ? null : FOCUS_LIMITS[mode];
  return (
    <div className="mx-auto grid w-full max-w-3xl gap-5 pb-2" data-testid="focus-setup">
      <div role="radiogroup" aria-label="Session mode" className={styles.modes}>
        {(Object.keys(MODE_META) as FocusMode[]).map((m) => {
          const meta = MODE_META[m];
          return (
            <button key={m} type="button" role="radio" aria-checked={mode === m} onClick={() => setMode(m)} className={styles.mode} data-testid={`focus-mode-${m}`}>
              <meta.icon aria-hidden className={styles.modeIcon} />
              <span className={styles.modeName}>{meta.name}</span>
              <span className={styles.modeHint}>{meta.hint}</span>
            </button>
          );
        })}
      </div>

      {mode !== "stopwatch" && range && (
        <div className="grid gap-2">
          <p className="text-[0.82rem] font-semibold text-paper">{mode === "pomodoro" ? "Focus per cycle" : "Focus for"}</p>
          <div className="flex flex-wrap items-center gap-2">
            <div className={styles.chips} role="group" aria-label="Preset lengths">
              {presets[mode].map((n) => (
                <button key={n} type="button" aria-pressed={minutes[mode] === n} onClick={() => setMinutes((v) => ({ ...v, [mode]: n }))} className={styles.chip}>
                  {minutesText(n)}
                </button>
              ))}
            </div>
            <label className="flex items-center gap-2 text-[0.8rem] text-paper/70">
              <span>Minutes</span>
              <Input type="number" inputMode="numeric" min={range.min} max={range.max} value={minutes[mode]} onChange={(e) => setMinutes((v) => ({ ...v, [mode]: Math.round(Number(e.target.value)) }))} className="h-10 w-20" aria-label="Focus minutes" data-testid="focus-minutes" />
            </label>
          </div>
        </div>
      )}

      {mode === "pomodoro" && (
        <div className="grid gap-3 sm:grid-cols-4">
          <Field label="Short break">
            <Input type="number" min={FOCUS_LIMITS.shortBreak.min} max={FOCUS_LIMITS.shortBreak.max} value={shortBreak} onChange={(e) => setShortBreak(Math.round(Number(e.target.value)))} />
          </Field>
          <Field label="Long break">
            <Input type="number" min={FOCUS_LIMITS.longBreak.min} max={FOCUS_LIMITS.longBreak.max} value={longBreak} onChange={(e) => setLongBreak(Math.round(Number(e.target.value)))} />
          </Field>
          <Field label="Long break after">
            <Select value={longEvery} onChange={(e) => setLongEvery(Number(e.target.value))}>
              {[2, 3, 4, 5, 6, 8].map((n) => (
                <option key={n} value={n}>
                  {n} cycles
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Cycles">
            <Select value={cycles ?? "open"} onChange={(e) => setCycles(e.target.value === "open" ? null : Number(e.target.value))}>
              {[1, 2, 3, 4, 6, 8, 10, 12].map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
              <option value="open">Until I finish</option>
            </Select>
          </Field>
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-line px-3 py-2 sm:col-span-4">
            <span className="text-[0.8rem] text-paper/75">Start breaks by themselves. The next cycle always waits for you.</span>
            <Switch checked={autoBreak} onChange={setAutoBreak} label="Start breaks by themselves" />
          </div>
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Subject" hint={subjectId ? undefined : "You can choose it at the end, before adding the time to your journal."}>
          <Select
            value={subjectId}
            onChange={(e) => {
              setSubjectId(e.target.value);
              setTopicId("");
            }}
            data-testid="focus-subject"
          >
            <option value="">No subject yet</option>
            {subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Topic" optional>
          <Select value={topicId} onChange={(e) => setTopicId(e.target.value)} disabled={!subject?.topics.length} data-testid="focus-topic">
            <option value="">Any topic</option>
            {subject?.topics.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </Select>
        </Field>
        {activities.length > 0 && (
          <Field label="Roadmap activity" optional hint="Linked to the session; finishing the timer never marks it done.">
            <Select value={roadmap} onChange={(e) => setRoadmap(e.target.value)}>
              <option value="">None</option>
              {activities.map((a) => (
                <option key={a.value} value={a.value}>
                  {a.label}
                </option>
              ))}
            </Select>
          </Field>
        )}
        <Field label="Objective" optional className={activities.length ? "" : "sm:col-span-2"}>
          <Input value={objective} maxLength={FOCUS_LIMITS.objective} onChange={(e) => setObjective(e.target.value)} placeholder="Revise Fundamental Rights" data-testid="focus-objective" />
        </Field>
      </div>

      {(error || problem) && (
        <p role="alert" className="text-[0.82rem] font-medium text-danger">
          {error ?? problem}
        </p>
      )}
      <div className="flex flex-col items-center gap-2 pt-1">
        <button type="button" onClick={start} disabled={Boolean(problem)} className={cn(styles.primary, "disabled:opacity-50")} data-testid="focus-start">
          <Play aria-hidden className="h-5 w-5" />
          Start focusing
        </button>
        <p className="text-center text-[0.74rem] text-paper/50">The time is added to your journal only when you confirm it at the end.</p>
      </div>
    </div>
  );
}

/* ── a session in progress ──────────────────────────────────────── */

const PHASE_WORDS: Record<string, string> = {
  running: "Focus",
  paused: "Paused",
  break_running: "Break",
  break_paused: "Break paused",
  awaiting_break: "Time's up",
  awaiting_next_cycle: "Ready for the next one",
  interrupted: "Interrupted",
};

function LiveSession({ session }: { session: FocusSession }) {
  const { controller } = useFocusInternals();
  const confirm = useConfirm();
  const subjects = useChronicle((s) => s.subjects);
  const timeFormat = useChronicle((s) => s.profile.timeFormat) ?? "24h";
  const counting = session.state === "running" || session.state === "break_running";
  const now = useNow(counting);
  const m = measure(session, now);
  const can = allowedActions(session);
  const [distracting, setDistracting] = useState(false);
  const [note, setNote] = useState("");
  const subject = subjects.find((s) => s.id === session.subjectId);
  const topic = subject?.topics.find((t) => t.id === session.topicId);
  const meta = MODE_META[session.mode];
  const onBreak = m.phase === "break" || session.state === "break_paused";
  const stopwatch = session.mode === "stopwatch" && !onBreak;
  const digits = stopwatch ? clockText(m.focusMs) : clockText(m.remainingMs);
  const r = 46;
  const c = 2 * Math.PI * r;
  const progress = stopwatch ? (m.focusMs % 3_600_000) / 3_600_000 : (m.progress ?? 0);
  const goal = session.mode === "pomodoro" && session.plan.cycles !== null;
  const cycleText = session.mode === "pomodoro" ? `Cycle ${Math.min(session.cycle, goal ? session.plan.cycles! : session.cycle)}${goal ? ` of ${session.plan.cycles}` : ""}` : meta.name;
  const run = (cmd: Parameters<typeof controller.run>[0]) => {
    primeFocusAudio();
    controller.run(cmd);
  };

  const cancelSession = async () => {
    const ok = await confirm({
      title: "Discard this session?",
      description: m.focusMs >= 60_000 ? `${msText(m.focusMs)} focused won't be added to your journal. The session stays in your history as cancelled.` : "Nothing was measured yet. It stays in your history as cancelled.",
      confirmLabel: "Discard session",
      cancelLabel: "Keep going",
      tone: "danger",
    });
    if (ok) controller.run({ do: "cancel" });
  };

  return (
    <div className={styles.stage} data-testid="focus-live" data-state={session.state}>
      <div className="text-center">
        <p className="text-[0.92rem] font-semibold text-paper" data-testid="focus-subject-line">
          {subject?.name ?? "No subject yet"}
          {topic ? <span className="font-normal text-paper/60"> · {topic.name}</span> : null}
        </p>
        {session.objective && <p className="mt-0.5 text-[0.8rem] italic text-paper/60">{session.objective}</p>}
      </div>

      <div className={styles.timer} role="timer" aria-label={`${PHASE_WORDS[session.state] ?? "Focus"}: ${digits} ${stopwatch ? "focused" : "left"}`}>
        <svg aria-hidden viewBox="0 0 100 100" className={styles.timerSvg}>
          <circle cx="50" cy="50" r={r} className={styles.track} />
          <circle cx="50" cy="50" r={r} className={cn(styles.arc, onBreak && styles.arcBreak, !counting && styles.arcIdle)} strokeDasharray={c} strokeDashoffset={c * (1 - Math.min(1, Math.max(0, progress)))} />
        </svg>
        <div className={styles.face} aria-hidden>
          <span className={cn(styles.phase, !counting && styles.phaseQuiet)}>{PHASE_WORDS[session.state] ?? "Focus"}</span>
          <span className={styles.digits} data-testid="focus-digits">
            {digits}
          </span>
          <span className={styles.sub}>{onBreak ? (session.open?.long || session.held?.long ? "Long break" : "Short break") : cycleText}</span>
        </div>
      </div>

      <div className={styles.stats}>
        <div className={styles.stat}>
          <span className={styles.statValue} data-testid="focus-focused">{msText(m.focusMs)}</span>
          <span className={styles.statLabel}>Focused</span>
        </div>
        <div className={styles.stat}>
          <span className={styles.statValue}>{msText(m.breakMs)}</span>
          <span className={styles.statLabel}>Break</span>
        </div>
        <div className={styles.stat}>
          <span className={styles.statValue}>{session.distractions.length}</span>
          <span className={styles.statLabel}>Distractions</span>
        </div>
      </div>

      {session.state === "interrupted" && session.interruption && (
        <Interrupted session={session} timeFormat={timeFormat} />
      )}

      {session.state !== "interrupted" && (
        <div className={styles.controls}>
          {can.has("pause") && (
            <button type="button" className={styles.primary} onClick={() => run({ do: "pause" })} data-testid="focus-pause">
              <Pause aria-hidden className="h-5 w-5" /> Pause
            </button>
          )}
          {can.has("resume") && (
            <button type="button" className={styles.primary} onClick={() => run({ do: "resume" })} data-testid="focus-resume">
              <Play aria-hidden className="h-5 w-5" /> Resume
            </button>
          )}
          {can.has("continue") && (
            <button type="button" className={styles.primary} onClick={() => run({ do: "continue" })} data-testid="focus-continue">
              <Play aria-hidden className="h-5 w-5" /> {session.mode === "pomodoro" ? "Next cycle" : "Back to focus"}
            </button>
          )}
          {session.state === "awaiting_break" && can.has("break") && (
            <button type="button" className={styles.primary} onClick={() => run({ do: "break" })} data-testid="focus-break">
              <Coffee aria-hidden className="h-5 w-5" /> Take a break
            </button>
          )}
          {can.has("skip_break") && (
            <button type="button" className="inline-flex h-11 items-center gap-1.5 rounded-full border border-line px-4 text-[0.85rem] font-semibold text-paper/85 hover:bg-paper/[0.05]" onClick={() => run({ do: "skip_break" })} data-testid="focus-skip-break">
              <SkipForward aria-hidden className="h-4 w-4" /> {session.state === "awaiting_break" ? (session.mode === "pomodoro" ? "Skip the break" : "Another interval") : "End the break"}
            </button>
          )}
          {session.state !== "awaiting_break" && can.has("break") && (
            <button type="button" className="inline-flex h-11 items-center gap-1.5 rounded-full border border-line px-4 text-[0.85rem] font-semibold text-paper/85 hover:bg-paper/[0.05]" onClick={() => run({ do: "break", minutes: session.plan.shortBreakMin })}>
              <Coffee aria-hidden className="h-4 w-4" /> Break {session.plan.shortBreakMin} min
            </button>
          )}
        </div>
      )}

      {can.has("extend") && session.state !== "interrupted" && (
        <div className="flex flex-wrap items-center justify-center gap-2" role="group" aria-label="Extend">
          <span className="text-[0.76rem] text-paper/55">Extend</span>
          {[5, 10, 15].map((n) => (
            <button key={n} type="button" className={styles.chip} onClick={() => run({ do: "extend", minutes: n })} data-testid={`focus-extend-${n}`}>
              <Plus aria-hidden className="mr-0.5 inline h-3 w-3" />
              {n} min
            </button>
          ))}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-center gap-2">
        {can.has("distraction") && (
          <button type="button" className={styles.chip} aria-expanded={distracting} onClick={() => setDistracting((v) => !v)} data-testid="focus-distraction">
            Note a distraction
          </button>
        )}
        {can.has("finish") && (
          <button type="button" className="inline-flex h-11 items-center gap-1.5 rounded-full border border-line px-4 text-[0.85rem] font-semibold text-paper hover:bg-paper/[0.05]" onClick={() => controller.run({ do: "finish" })} data-testid="focus-finish">
            <Square aria-hidden className="h-4 w-4" /> Finish
          </button>
        )}
        {can.has("cancel") && (
          <button type="button" className="inline-flex h-11 items-center gap-1.5 rounded-full px-3 text-[0.82rem] font-semibold text-danger/90 hover:bg-danger/10" onClick={() => void cancelSession()} data-testid="focus-cancel">
            <X aria-hidden className="h-4 w-4" /> Discard
          </button>
        )}
      </div>

      {distracting && (
        <div className={cn(styles.panel, "grid w-full max-w-md gap-2 p-3")} data-testid="focus-distraction-panel">
          <p className="text-[0.78rem] text-paper/65">What pulled you away? Only what you note here is kept; nothing is watched.</p>
          <div className={styles.chips}>
            {(Object.keys(DISTRACTION_WORDS) as DistractionCategory[]).map((cat) => (
              <button
                key={cat}
                type="button"
                className={styles.chip}
                onClick={() => {
                  controller.run({ do: "distraction", category: cat, note });
                  setNote("");
                  setDistracting(false);
                }}
              >
                {DISTRACTION_WORDS[cat]}
              </button>
            ))}
          </div>
          <Input value={note} maxLength={FOCUS_LIMITS.distractionNote} onChange={(e) => setNote(e.target.value)} placeholder="A note, if you want one" aria-label="Distraction note" />
        </div>
      )}
      <p className="text-center text-[0.72rem] text-paper/45">
        Started {timeOfDay(session.createdAt, timeFormat)} · {session.state === "running" && session.open && !stopwatch ? `ends ${timeOfDay(session.open.deadline, timeFormat)}` : "paused time never counts"}
      </p>
    </div>
  );
}

function Interrupted({ session, timeFormat }: { session: FocusSession; timeFormat: "12h" | "24h" }) {
  const { controller } = useFocusInternals();
  const i = session.interruption!;
  const at = timeOfDay(i.at, timeFormat);
  const gap = Math.max(0, i.detectedAt - i.at);
  const text =
    i.reason === "clock_changed"
      ? `This device's clock changed, so the time after ${at} can't be measured. Nothing after it counts.`
      : i.reason === "unattended"
        ? `This stopwatch wasn't seen for ${msText(gap)} (the screen slept or the page was closed). It stopped at ${at}.`
        : `This session was last seen ${msText(gap)} ago, at ${at}. Nothing after that counts.`;
  return (
    <div className={cn(styles.panel, "grid w-full max-w-lg gap-3 p-4")} role="alert" data-testid="focus-interrupted">
      <p className="flex items-start gap-2 text-[0.86rem] text-paper">
        <AlertTriangle aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
        {text}
      </p>
      <div className="flex flex-wrap gap-2">
        <button type="button" className={styles.primary} onClick={() => controller.run({ do: "resolve", choice: "resume" })} data-testid="focus-interrupted-resume">
          <Play aria-hidden className="h-5 w-5" /> Carry on from now
        </button>
        <button type="button" className="inline-flex h-11 items-center rounded-full border border-line px-4 text-[0.85rem] font-semibold text-paper hover:bg-paper/[0.05]" onClick={() => controller.run({ do: "resolve", choice: "finish" })} data-testid="focus-interrupted-finish">
          Finish with what was measured
        </button>
        {i.reason === "unattended" && i.was === "focus" && session.mode === "stopwatch" && (
          <button type="button" className="inline-flex h-11 items-center rounded-full px-4 text-[0.85rem] font-semibold text-accent hover:bg-accent/10" onClick={() => controller.run({ do: "resolve", choice: "keep" })} data-testid="focus-interrupted-keep">
            I was studying: keep the {msText(gap)}
          </button>
        )}
      </div>
    </div>
  );
}
