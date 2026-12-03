"use client";

import { useMemo, useState } from "react";
import { BellRing, ChevronDown, Clock3, Coffee, RotateCcw } from "lucide-react";
import { BarChart } from "@/components/charts/bar-chart";
import { Panel, Reveal, Stage, StageHeading } from "@/components/flow/stage";
import { useNotificationPermission } from "@/components/notifications/use-notifications";
import { Field, Input, Select } from "@/components/ui/form";
import { Switch } from "@/components/ui/switch";
import { setFocusPreferences as setPrefs } from "@/lib/focus/actions";
import { playFocusChime, primeFocusAudio } from "@/lib/focus/alerts";
import { focusInsights, lastDays } from "@/lib/focus/analytics";
import { FOCUS_LIMITS } from "@/lib/focus/engine";
import { DEFAULT_FOCUS_PREFS, readFocusData } from "@/lib/focus/records";
import type { FocusPreferences } from "@/lib/focus/types";
import { FOCUS_MODES } from "@/lib/focus/types";
import { useToday } from "@/lib/hooks";
import { useChronicle } from "@/lib/store";
import { cn } from "@/lib/utils";
import { DISTRACTION_WORDS } from "./focus-meta";
import { minutesText } from "./focus-time";
import { MODE_CARDS } from "./presentation";
import styles from "./focus.module.css";

/* ════════════════════════════════════════════════════════════════
   PROJECT FLOW — insights and settings
   Insights lead with what matters most (focus today, the last seven
   days, sessions completed), then the daily trend and subjects, and
   keep every other figure a press away. Every number is what the
   timer measured, from finished sessions (lib/focus/analytics.ts):
   no concentration score, and journal study is shown beside Focus
   time, never added to it.
   ════════════════════════════════════════════════════════════════ */

export function FocusInsightsView() {
  const focusData = useChronicle((s) => s.profile.focus);
  const journal = useChronicle((s) => s.journal);
  const subjects = useChronicle((s) => s.subjects);
  const today = useToday();
  const days = useMemo(() => lastDays(today, 7), [today]);
  const records = useMemo(() => readFocusData(focusData).sessions, [focusData]);
  const x = useMemo(() => focusInsights(records, journal, days, today), [records, journal, days, today]);
  const [more, setMore] = useState(false);
  const names = new Map(subjects.map((s) => [s.id, s.name]));
  const topSubject = Math.max(1, ...x.bySubject.map((s) => s.minutes));
  const topBucket = Math.max(1, ...x.distribution.map((d) => d.count));

  return (
    <Stage stageKey="focus-insights" width="regular" testId="focus-insights">
      <StageHeading align="start" title="Your focus, measured" lede="What the timer recorded over the last seven days. It measures time, not concentration." />
      <div className={styles.heroStats}>
        <Panel tone="accent" className={styles.heroStat}>
          <span className={styles.heroLabel}>Focus today</span>
          <span className={styles.heroValue} data-testid="focus-insight-today">
            {minutesText(x.todayMin)}
          </span>
          <span className={styles.heroHint}>Timer-measured, finished sessions</span>
        </Panel>
        <Panel className={styles.heroStat}>
          <span className={styles.heroLabel}>Last 7 days</span>
          <span className={styles.heroValue}>{minutesText(x.weekMin)}</span>
          <span className={styles.heroHint}>Focus time</span>
        </Panel>
        <Panel className={styles.heroStat}>
          <span className={styles.heroLabel}>Sessions</span>
          <span className={styles.heroValue}>{x.sessions}</span>
          <span className={styles.heroHint}>Completed this week</span>
        </Panel>
      </div>

      <Panel className={styles.insightPanel}>
        <h4 className={styles.insightTitle}>Focus each day</h4>
        <BarChart height={150} data={x.trend.map((d) => ({ label: d.date.slice(8), value: d.minutes || null, sublabel: d.date }))} formatValue={(v) => minutesText(v)} />
      </Panel>

      <Panel className={styles.insightPanel}>
        <h4 className={styles.insightTitle}>By subject</h4>
        {x.bySubject.length === 0 && <p className="text-[0.82rem] text-paper/55">No completed sessions this week.</p>}
        <div className="grid gap-2.5">
          {x.bySubject.map((s) => (
            <div key={s.subjectId ?? "none"} className="grid gap-1">
              <div className="flex justify-between gap-3 text-[0.84rem]">
                <span className="truncate text-paper">{s.subjectId ? (names.get(s.subjectId) ?? "A deleted subject") : "No subject"}</span>
                <span className="tabular text-paper/70">{minutesText(s.minutes)}</span>
              </div>
              <div className={styles.bar}>
                <div className={styles.barFill} style={{ width: `${(s.minutes / topSubject) * 100}%` }} />
              </div>
            </div>
          ))}
        </div>
      </Panel>

      <div className={styles.detailsBlock}>
        <button type="button" className={styles.customiseToggle} aria-expanded={more} aria-controls="focus-insight-more" onClick={() => setMore((v) => !v)} data-testid="focus-insights-more">
          <span>More detail</span>
          <ChevronDown className={cn("ml-auto h-4 w-4 transition-transform duration-200", more && "rotate-180")} aria-hidden />
        </button>
        <Reveal open={more} id="focus-insight-more">
          <div className="grid gap-3 sm:grid-cols-2">
            <Panel className={styles.insightPanel}>
              <h4 className={styles.insightTitle}>Session lengths</h4>
              {x.distribution.map((d) => (
                <div key={d.label} className="grid grid-cols-[7rem_1fr_2rem] items-center gap-2 text-[0.8rem]">
                  <span className="text-paper/70">{d.label}</span>
                  <div className={styles.bar}>
                    <div className={styles.barFill} style={{ width: `${(d.count / topBucket) * 100}%` }} />
                  </div>
                  <span className="tabular text-right text-paper/70">{d.count}</span>
                </div>
              ))}
            </Panel>
            <Panel className={cn(styles.insightPanel, "text-[0.84rem]")}>
              <h4 className={styles.insightTitle}>The week in detail</h4>
              <p className={styles.kv}>
                <span>Average per session</span>
                <span className="tabular">{x.averageMin === null ? "—" : minutesText(x.averageMin)}</span>
              </p>
              <p className={styles.kv}>
                <span>Focus against breaks</span>
                <span className="tabular">
                  {minutesText(x.focusMin)} · {minutesText(x.breakMin)}
                </span>
              </p>
              <p className={styles.kv}>
                <span>Planned against focused (set times)</span>
                <span className="tabular">{x.planned.sessions ? `${minutesText(x.planned.plannedMin)} · ${minutesText(x.planned.focusedMin)}` : "—"}</span>
              </p>
              <p className={styles.kv}>
                <span>Distractions you noted</span>
                <span>{x.distractions.length ? x.distractions.map((d) => `${d.category === "unspecified" ? "Other" : DISTRACTION_WORDS[d.category]} ${d.count}`).join(" · ") : "None"}</span>
              </p>
              <p className={styles.kv}>
                <span>By way of studying</span>
                <span>
                  {FOCUS_MODES.filter((m) => x.byMode[m] > 0)
                    .map((m) => `${MODE_CARDS[m].title} ${minutesText(x.byMode[m])}`)
                    .join(" · ") || "—"}
                </span>
              </p>
              <p className={styles.kv}>
                <span>Focus not in your journal</span>
                <span className="tabular">{minutesText(x.uncreditedMin)}</span>
              </p>
            </Panel>
          </div>
        </Reveal>
      </div>

      <Panel tone="quiet" className={cn(styles.insightPanel, "text-[0.82rem] text-paper/70")}>
        <p>
          <b className="text-paper">Journal study this week: {minutesText(x.journalMin)}</b>, of which Focus added {minutesText(x.creditedMin)}. The journal is the record of your study; it also holds what you write in yourself, so the two figures are shown apart and never added together.
        </p>
        <p className="mt-1.5">Focus time is what the timer measured. It can&rsquo;t tell whether you were concentrating, so there&rsquo;s no concentration score.</p>
      </Panel>
    </Stage>
  );
}

/* ── settings ─────────────────────────────────────────────────── */

export function FocusSettingsView() {
  const focusData = useChronicle((s) => s.profile.focus);
  const prefs = useMemo(() => readFocusData(focusData).prefs, [focusData]);
  const { permission, request } = useNotificationPermission();
  const update = (patch: Partial<FocusPreferences>) => setPrefs({ ...prefs, ...patch });
  const num = (key: keyof FocusPreferences, range: { min: number; max: number }) => (
    <Input
      type="number"
      inputMode="numeric"
      min={range.min}
      max={range.max}
      value={prefs[key] as number}
      onChange={(e) => {
        const n = Math.round(Number(e.target.value));
        if (n >= range.min && n <= range.max) update({ [key]: n });
      }}
    />
  );

  return (
    <Stage stageKey="focus-settings" width="regular" testId="focus-settings">
      <StageHeading align="start" title="Focus settings" lede="Your preferred lengths and how Focus lets you know. Kept with your account, on every device you use." />

      <section className={styles.settingsSection} aria-labelledby="focus-set-sound">
        <h4 id="focus-set-sound" className={styles.sectionTitle}>
          <BellRing aria-hidden className="h-4 w-4" /> Sound and alerts
        </h4>
        <Panel className="grid gap-3 p-4">
          <div className="flex items-center justify-between gap-3">
            <span className="text-[0.86rem] text-paper/85">A soft chime when an interval or a break ends</span>
            <Switch checked={prefs.sound} onChange={(sound) => update({ sound })} label="Chime" />
          </div>
          <label className="flex items-center gap-3 text-[0.86rem] text-paper/80">
            <span className="w-16">Volume</span>
            <input type="range" min={0} max={100} step={5} value={prefs.volume} disabled={!prefs.sound} onChange={(e) => update({ volume: Number(e.target.value) })} className="flex-1 accent-[rgb(var(--accent))]" aria-label="Chime volume" />
            <button
              type="button"
              className={styles.chip}
              disabled={!prefs.sound}
              onClick={() => {
                primeFocusAudio();
                window.setTimeout(() => playFocusChime("focus_done", prefs.volume), 60);
              }}
            >
              Try it
            </button>
          </label>
          <div className="flex items-center justify-between gap-3">
            <span className="text-[0.86rem] text-paper/85">
              A notification when this tab is in the background
              {permission === "denied" && <span className="block text-[0.76rem] text-warning">Notifications are blocked for this site in the browser&rsquo;s settings.</span>}
              {permission === "unsupported" && <span className="block text-[0.76rem] text-paper/55">This browser doesn&rsquo;t show notifications.</span>}
            </span>
            <Switch
              checked={prefs.notify && permission === "granted"}
              disabled={permission === "denied" || permission === "unsupported"}
              onChange={async (on) => {
                if (!on) return update({ notify: false });
                const p = permission === "granted" ? "granted" : await request();
                update({ notify: p === "granted" });
              }}
              label="Notify in the background"
            />
          </div>
          <p className="text-[0.74rem] text-paper/55">A browser asleep or closed can&rsquo;t chime or notify; the session still ends on time and shows what it measured when you&rsquo;re back. In a background tab an alert can come up to a minute late.</p>
        </Panel>
      </section>

      <section className={styles.settingsSection} aria-labelledby="focus-set-lengths">
        <h4 id="focus-set-lengths" className={styles.sectionTitle}>
          <Clock3 aria-hidden className="h-4 w-4" /> Preferred session lengths
        </h4>
        <Panel className="grid grid-cols-2 gap-3 p-4 sm:grid-cols-3">
          <Field label="Quick focus (Pomodoro)" hint="Minutes per round">{num("pomodoroMin", FOCUS_LIMITS.pomodoro)}</Field>
          <Field label="Deep concentration (Deep Work)" hint="Minutes">{num("deepMin", FOCUS_LIMITS.deep)}</Field>
          <Field label="Set my own time (Countdown)" hint="Minutes">{num("countdownMin", FOCUS_LIMITS.countdown)}</Field>
          <Field label="Quick focus rounds" hint="Or until you finish">
            <Select value={prefs.cycles ?? "open"} onChange={(e) => update({ cycles: e.target.value === "open" ? null : Number(e.target.value) })}>
              {[1, 2, 3, 4, 6, 8, 10, 12].map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
              <option value="open">Until I finish</option>
            </Select>
          </Field>
        </Panel>
      </section>

      <section className={styles.settingsSection} aria-labelledby="focus-set-breaks">
        <h4 id="focus-set-breaks" className={styles.sectionTitle}>
          <Coffee aria-hidden className="h-4 w-4" /> Break preferences
        </h4>
        <Panel className="grid gap-3 p-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <Field label="Short break (min)">{num("shortBreakMin", FOCUS_LIMITS.shortBreak)}</Field>
            <Field label="Long break (min)">{num("longBreakMin", FOCUS_LIMITS.longBreak)}</Field>
            <Field label="Long break after (rounds)">{num("longEvery", FOCUS_LIMITS.longEvery)}</Field>
          </div>
          <div className="flex items-center justify-between gap-3">
            <span className="text-[0.86rem] text-paper/85">
              Start Quick focus breaks automatically
              <span className="block text-[0.76rem] text-paper/55">The next round always waits for you to start it.</span>
            </span>
            <Switch checked={prefs.autoBreak} onChange={(autoBreak) => update({ autoBreak })} label="Breaks start by themselves" />
          </div>
        </Panel>
      </section>

      <section className={styles.settingsSection} aria-labelledby="focus-set-other">
        <h4 id="focus-set-other" className={styles.sectionTitle}>
          Other
        </h4>
        <Panel className="flex flex-wrap items-center justify-between gap-3 p-4">
          <p className="text-[0.82rem] text-paper/65">Put every Focus setting back as it came. Your history isn&rsquo;t touched.</p>
          <button type="button" className={styles.chip} onClick={() => setPrefs({ ...DEFAULT_FOCUS_PREFS })} data-testid="focus-reset-prefs">
            <RotateCcw aria-hidden className="mr-1 inline h-3.5 w-3.5 align-[-2px]" /> Reset to defaults
          </button>
        </Panel>
      </section>
    </Stage>
  );
}
