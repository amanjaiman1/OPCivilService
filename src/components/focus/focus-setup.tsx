"use client";

import { useMemo, useRef, useState } from "react";
import { ArrowRight, Check, ChevronDown, Play, SlidersHorizontal } from "lucide-react";
import { Panel, Reveal, Stage, StageHeading } from "@/components/flow/stage";
import { Field, Input, Select } from "@/components/ui/form";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/components/ui/toast";
import { setFocusPreferences } from "@/lib/focus/actions";
import { primeFocusAudio } from "@/lib/focus/alerts";
import { deviceZone } from "@/lib/focus/days";
import { checkPlan, FOCUS_LIMITS, FocusError } from "@/lib/focus/engine";
import { readFocusData } from "@/lib/focus/records";
import type { FocusMode, FocusPlan } from "@/lib/focus/types";
import { FOCUS_MODES } from "@/lib/focus/types";
import { useToday } from "@/lib/hooks";
import { useChronicle } from "@/lib/store";
import { cn } from "@/lib/utils";
import { MODE_ICON } from "./focus-meta";
import { useFocusInternals } from "./focus-runtime";
import { breakRule, lengthText, MODE_CARDS, modeSetting, planSummary, planTimeline, problemField, type PlanField } from "./presentation";
import styles from "./focus.module.css";
import { takeFocusPreset } from "@/lib/focus/preset";

/* ════════════════════════════════════════════════════════════════
   PROJECT FLOW — Choose: make this moment count
   Four ways to study, named for what they're for, each showing the
   student's own setting; the subject (optional until the time goes to
   the journal); and one Start. Everything else the engine accepts is
   under Customise session, showing only what the chosen mode uses.
   The plan is checked by the engine's own checkPlan() on every
   change: a setting that's out of range opens Customise at that
   setting and Start waits, so a collapsed panel can't hide a problem.
   ════════════════════════════════════════════════════════════════ */

const PRESETS: Record<Exclude<FocusMode, "stopwatch">, number[]> = { pomodoro: [25, 50], deep: [45, 60, 90, 120], countdown: [15, 30, 45, 60] };

/** A whole number from a number field, or NaN while it's empty (checkPlan then says what it needs). */
const whole = (raw: string) => (raw.trim() === "" ? Number.NaN : Math.round(Number(raw)));

function Timeline({ mode, plan }: { mode: FocusMode; plan: FocusPlan }) {
  const t = planTimeline(mode, plan);
  if (mode !== "pomodoro" || !t.segments.length) return null;
  const total = t.segments.reduce((a, s) => a + s.minutes, 0);
  return (
    <figure className={styles.timeline} aria-label="How the session runs" data-testid="focus-timeline">
      <div className={styles.timelineTrack} aria-hidden>
        {t.segments.map((s, i) => (
          <span key={i} className={styles.timelineSeg} data-kind={s.kind} style={{ flexGrow: s.minutes / total }} title={`${s.kind === "focus" ? `Round ${s.round}: focus` : s.kind === "long" ? "Long break" : "Short break"}, ${lengthText(s.minutes)}`} />
        ))}
        {t.openEnded && <span className={styles.timelineMore} />}
      </div>
      <figcaption className={styles.timelineCaption}>
        <span className={styles.timelineFlow}>
          {lengthText(plan.focusMin ?? 0)} focus <ArrowRight aria-label="then" className="inline h-3 w-3" /> {lengthText(plan.shortBreakMin)} break <ArrowRight aria-label="then" className="inline h-3 w-3" /> next round
          {t.openEnded ? " · repeats until you finish" : ""}
        </span>
        <span>{breakRule(plan)}</span>
      </figcaption>
    </figure>
  );
}

export function FocusSetup() {
  const { controller } = useFocusInternals();
  const subjects = useChronicle((s) => s.subjects);
  const plans = useChronicle((s) => s.plans);
  const focusData = useChronicle((s) => s.profile.focus);
  const today = useToday();
  const toast = useToast();
  const prefs = useMemo(() => readFocusData(focusData).prefs, [focusData]);
  // PROJECT NEXUS: a session Echo prepared ("Focus on Parliament for 25 minutes"), shown here to start or change.
  const [preset] = useState(() => takeFocusPreset());
  const [mode, setMode] = useState<FocusMode>(preset ? "countdown" : prefs.mode);
  const [minutes, setMinutes] = useState<Record<Exclude<FocusMode, "stopwatch">, number>>({ pomodoro: prefs.pomodoroMin, deep: prefs.deepMin, countdown: preset?.minutes ?? prefs.countdownMin });
  const [shortBreak, setShortBreak] = useState(prefs.shortBreakMin);
  const [longBreak, setLongBreak] = useState(prefs.longBreakMin);
  const [longEvery, setLongEvery] = useState(prefs.longEvery);
  const [cycles, setCycles] = useState<number | null>(prefs.cycles);
  const [autoBreak, setAutoBreak] = useState(prefs.autoBreak);
  // Last time's subject, if it's still there.
  const [subjectId, setSubjectId] = useState<string>(() =>
    preset?.subjectId && subjects.some((s) => s.id === preset.subjectId) ? preset.subjectId : prefs.lastSubjectId && subjects.some((s) => s.id === prefs.lastSubjectId) ? prefs.lastSubjectId : "",
  );
  const [topicId, setTopicId] = useState(() => (preset?.topicId && subjects.some((s) => s.topics.some((t) => t.id === preset.topicId)) ? preset.topicId : ""));
  const [roadmap, setRoadmap] = useState("");
  const [objective, setObjective] = useState(preset?.objective ?? "");
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);
  const fields = useRef<Partial<Record<Exclude<PlanField, null>, HTMLElement | null>>>({});
  const subject = subjects.find((s) => s.id === subjectId);
  const activities = useMemo(
    () =>
      plans
        .filter((p) => !p.archivedAt && p.start <= today && p.end >= today)
        .flatMap((p) => (p.items ?? []).filter((i) => i.status === "notStarted" || i.status === "inProgress").map((i) => ({ value: `${p.id}::${i.id}`, label: i.title }))),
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
  const field = problemField(problem);
  // A problem in a setting under Customise opens it: nothing out of range hides behind a fold.
  const showCustom = open || (field !== null && !(mode === "countdown" && field === "focus"));
  const values = { pomodoroMin: minutes.pomodoro, shortBreakMin: shortBreak, deepMin: minutes.deep, countdownMin: minutes.countdown };

  const start = () => {
    if (problem) {
      setOpen(true);
      window.setTimeout(() => (field ? fields.current[field]?.focus() : undefined), 320);
      return setError(problem);
    }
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
  const lengthControl = (where: "main" | "custom") =>
    mode !== "stopwatch" &&
    range && (
      <div className={styles.lengthRow}>
        <div className={styles.presets} role="group" aria-label="Preset lengths">
          {PRESETS[mode].map((n) => (
            <button key={n} type="button" aria-pressed={minutes[mode] === n} onClick={() => setMinutes((v) => ({ ...v, [mode]: n }))} className={styles.preset}>
              {lengthText(n)}
            </button>
          ))}
        </div>
        <label className={styles.minutesField}>
          <span>Minutes</span>
          <Input
            ref={(el) => {
              if (where === (mode === "countdown" ? "main" : "custom")) fields.current.focus = el;
            }}
            type="number"
            inputMode="numeric"
            min={range.min}
            max={range.max}
            value={Number.isFinite(minutes[mode]) ? minutes[mode] : ""}
            onChange={(e) => setMinutes((v) => ({ ...v, [mode]: whole(e.target.value) }))}
            className="h-11 w-24"
            aria-label="Focus minutes"
            aria-invalid={field === "focus" || undefined}
            data-testid="focus-minutes"
          />
        </label>
      </div>
    );

  const footer = (
    <div className={styles.startBar}>
      {(error || problem) && (
        <p role="alert" className={styles.startProblem} data-testid="focus-plan-problem">
          {problem ?? error}
        </p>
      )}
      <button type="button" onClick={start} disabled={Boolean(problem)} className={cn(styles.primary, styles.startButton)} data-testid="focus-start">
        <Play aria-hidden className="h-5 w-5" />
        Start focusing
      </button>
      <p className={styles.startNote}>The time goes into your journal only if you choose to add it at the end.</p>
    </div>
  );

  return (
    <Stage stageKey="focus-choose" width="wide" testId="focus-setup" footer={footer}>
      <StageHeading title="Make this moment count." lede={preset ? `Echo prepared this: ${preset.objective}, ${preset.minutes} minutes. Change anything, then start.` : "How would you like to study?"} />
      <div role="radiogroup" aria-label="Session mode" className={styles.modes}>
        {FOCUS_MODES.map((m) => {
          const card = MODE_CARDS[m];
          const Icon = MODE_ICON[m];
          const on = mode === m;
          return (
            <button key={m} type="button" role="radio" aria-checked={on} onClick={() => setMode(m)} className={styles.mode} data-testid={`focus-mode-${m}`}>
              <span className={styles.modeTop}>
                <span className={styles.modeIcon} aria-hidden>
                  <Icon className="h-5 w-5" />
                </span>
                <span className={styles.modeCheck} aria-hidden>
                  {on && <Check className="h-3.5 w-3.5" strokeWidth={3} />}
                </span>
              </span>
              <span className={styles.modeName}>{card.title}</span>
              <span className={styles.modeHint}>{card.description}</span>
              <span className={styles.modeFoot}>
                <span className={styles.modeSetting}>{modeSetting(m, values)}</span>
                <span className={styles.modeTech}>{card.technical}</span>
              </span>
            </button>
          );
        })}
      </div>

      <Panel tone="quiet" className={styles.planPanel}>
        <p className={styles.planSummary} data-testid="focus-plan-summary">
          {problem ? "Check the setting below to see how the session would run." : planSummary(mode, plan)}
        </p>
        {mode === "countdown" && (
          <div className="mt-3">
            <p className={styles.fieldLabel}>How long?</p>
            {lengthControl("main")}
            {field === "focus" && <p className={styles.fieldError}>{problem}</p>}
          </div>
        )}
        {!problem && <Timeline mode={mode} plan={plan} />}
        <div className={styles.subjectRow}>
          <Field label="What are you studying?" optional hint={subjectId ? undefined : "You'll need a subject to add the time to your Daily Journal; you can choose it at the end."}>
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
        </div>
      </Panel>

      <div className={styles.customise}>
        <button
          ref={toggle}
          type="button"
          className={styles.customiseToggle}
          aria-expanded={showCustom}
          aria-controls="focus-customise"
          onClick={() => {
            const opening = !showCustom;
            setOpen(opening);
            // Opening it brings what it holds into view: the footer would otherwise cover it.
            if (opening) window.setTimeout(() => toggle.current?.scrollIntoView({ block: "start", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }), 40);
          }}
          data-testid="focus-customise"
        >
          <SlidersHorizontal className="h-4 w-4" aria-hidden />
          <span>Customise session</span>
          <ChevronDown className={cn("ml-auto h-4 w-4 transition-transform duration-200", showCustom && "rotate-180")} aria-hidden />
        </button>
        <Reveal open={showCustom} id="focus-customise">
          <div className={styles.customGrid}>
            {mode !== "stopwatch" && mode !== "countdown" && (
              <div className={styles.customWide}>
                <p className={styles.fieldLabel}>{mode === "pomodoro" ? "Focus per round" : "Focus for"}</p>
                {lengthControl("custom")}
                {field === "focus" && <p className={styles.fieldError}>{problem}</p>}
              </div>
            )}
            {mode === "pomodoro" && (
              <>
                <Field label="Short break (min)" error={field === "shortBreak" ? problem : null}>
                  <Input ref={(el) => void (fields.current.shortBreak = el)} type="number" inputMode="numeric" min={FOCUS_LIMITS.shortBreak.min} max={FOCUS_LIMITS.shortBreak.max} value={Number.isFinite(shortBreak) ? shortBreak : ""} onChange={(e) => setShortBreak(whole(e.target.value))} />
                </Field>
                <Field label="Long break (min)" error={field === "longBreak" ? problem : null}>
                  <Input ref={(el) => void (fields.current.longBreak = el)} type="number" inputMode="numeric" min={FOCUS_LIMITS.longBreak.min} max={FOCUS_LIMITS.longBreak.max} value={Number.isFinite(longBreak) ? longBreak : ""} onChange={(e) => setLongBreak(whole(e.target.value))} />
                </Field>
                <Field label="Long break after" error={field === "longEvery" ? problem : null}>
                  <Select ref={(el) => void (fields.current.longEvery = el)} value={longEvery} onChange={(e) => setLongEvery(Number(e.target.value))}>
                    {[2, 3, 4, 5, 6, 8].map((n) => (
                      <option key={n} value={n}>
                        {n} rounds
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="Rounds" error={field === "cycles" ? problem : null}>
                  <Select ref={(el) => void (fields.current.cycles = el)} value={cycles ?? "open"} onChange={(e) => setCycles(e.target.value === "open" ? null : Number(e.target.value))} data-testid="focus-cycles">
                    {[1, 2, 3, 4, 6, 8, 10, 12].map((n) => (
                      <option key={n} value={n}>
                        {n}
                      </option>
                    ))}
                    <option value="open">Until I finish</option>
                  </Select>
                </Field>
                <div className={cn(styles.customWide, styles.switchRow)}>
                  <span>
                    <span className="block text-[0.86rem] font-semibold text-paper">Start breaks automatically</span>
                    <span className="block text-[0.76rem] text-paper/60">The next round always waits for you to start it.</span>
                  </span>
                  <Switch checked={autoBreak} onChange={setAutoBreak} label="Start breaks automatically" />
                </div>
              </>
            )}
            {mode === "stopwatch" && <p className={cn(styles.customWide, "text-[0.82rem] text-paper/65")}>A stopwatch has no set length: it counts up until you finish, and stops by itself at {lengthText(FOCUS_LIMITS.stopwatchMax)}.</p>}
            <Field label="Topic" optional>
              <Select value={topicId} onChange={(e) => setTopicId(e.target.value)} disabled={!subject?.topics.length} data-testid="focus-topic">
                <option value="">{subject ? "Any topic" : "Choose a subject first"}</option>
                {subject?.topics.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </Select>
            </Field>
            {activities.length > 0 && (
              <Field label="Roadmap activity" optional hint="Linked to the session. Finishing the timer never marks it done.">
                <Select value={roadmap} onChange={(e) => setRoadmap(e.target.value)} data-testid="focus-roadmap">
                  <option value="">None</option>
                  {activities.map((a) => (
                    <option key={a.value} value={a.value}>
                      {a.label}
                    </option>
                  ))}
                </Select>
              </Field>
            )}
            <Field label="Session objective" optional className={activities.length ? styles.customWide : ""}>
              <Input value={objective} maxLength={FOCUS_LIMITS.objective} onChange={(e) => setObjective(e.target.value)} placeholder="Revise Fundamental Rights" data-testid="focus-objective" />
            </Field>
          </div>
        </Reveal>
      </div>
    </Stage>
  );
}
