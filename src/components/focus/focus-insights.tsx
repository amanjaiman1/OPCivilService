"use client";

import { useMemo } from "react";
import { BarChart } from "@/components/charts/bar-chart";
import { useNotificationPermission } from "@/components/notifications/use-notifications";
import { Field, Input, Select } from "@/components/ui/form";
import { Switch } from "@/components/ui/switch";
import { setFocusPreferences as setPrefs } from "@/lib/focus/actions";
import { playFocusChime, primeFocusAudio } from "@/lib/focus/alerts";
import { focusInsights, lastDays } from "@/lib/focus/analytics";
import { FOCUS_LIMITS } from "@/lib/focus/engine";
import { DEFAULT_FOCUS_PREFS, readFocusData } from "@/lib/focus/records";
import type { FocusPreferences } from "@/lib/focus/types";
import { useToday } from "@/lib/hooks";
import { useChronicle } from "@/lib/store";
import { cn } from "@/lib/utils";
import { DISTRACTION_WORDS, MODE_META } from "./focus-session";
import { minutesText } from "./focus-time";
import styles from "./focus.module.css";

/* ── insights ─────────────────────────────────────────────────── */

export function FocusInsightsView() {
  const focusData = useChronicle((s) => s.profile.focus);
  const journal = useChronicle((s) => s.journal);
  const subjects = useChronicle((s) => s.subjects);
  const today = useToday();
  const days = useMemo(() => lastDays(today, 7), [today]);
  const records = useMemo(() => readFocusData(focusData).sessions, [focusData]);
  const x = useMemo(() => focusInsights(records, journal, days, today), [records, journal, days, today]);
  const names = new Map(subjects.map((s) => [s.id, s.name]));
  const topSubject = Math.max(1, ...x.bySubject.map((s) => s.minutes));
  const topBucket = Math.max(1, ...x.distribution.map((d) => d.count));

  const cards: [string, string, string][] = [
    ["Today", minutesText(x.todayMin), "Timer-measured focus"],
    ["This week", minutesText(x.weekMin), "The last 7 days"],
    ["Sessions", String(x.sessions), "Completed, last 7 days"],
    ["Average", x.averageMin === null ? "—" : minutesText(x.averageMin), "Focus per session"],
  ];

  return (
    <div className="mx-auto grid w-full max-w-3xl gap-4 pb-2" data-testid="focus-insights">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {cards.map(([label, value, hint]) => (
          <div key={label} className={cn(styles.panel, "grid gap-0.5 p-3")}>
            <span className="text-[0.7rem] font-semibold uppercase tracking-[0.05em] text-paper/50">{label}</span>
            <span className="text-[1.15rem] font-semibold text-paper tabular">{value}</span>
            <span className="text-[0.7rem] text-paper/45">{hint}</span>
          </div>
        ))}
      </div>

      <section className={cn(styles.panel, "grid gap-2 p-4")}>
        <h4 className="text-[0.86rem] font-semibold text-paper">Focus each day</h4>
        <BarChart height={140} data={x.trend.map((d) => ({ label: d.date.slice(8), value: d.minutes || null, sublabel: d.date }))} formatValue={(v) => minutesText(v)} />
      </section>

      <div className="grid gap-3 sm:grid-cols-2">
        <section className={cn(styles.panel, "grid gap-2 p-4")}>
          <h4 className="text-[0.86rem] font-semibold text-paper">By subject</h4>
          {x.bySubject.length === 0 && <p className="text-[0.8rem] text-paper/55">No completed sessions this week.</p>}
          {x.bySubject.map((s) => (
            <div key={s.subjectId ?? "none"} className="grid gap-1">
              <div className="flex justify-between text-[0.8rem]">
                <span className="truncate text-paper">{s.subjectId ? (names.get(s.subjectId) ?? "A deleted subject") : "No subject"}</span>
                <span className="tabular text-paper/70">{minutesText(s.minutes)}</span>
              </div>
              <div className={styles.bar}>
                <div className={styles.barFill} style={{ width: `${(s.minutes / topSubject) * 100}%` }} />
              </div>
            </div>
          ))}
        </section>
        <section className={cn(styles.panel, "grid gap-2 p-4")}>
          <h4 className="text-[0.86rem] font-semibold text-paper">Session lengths</h4>
          {x.distribution.map((d) => (
            <div key={d.label} className="grid grid-cols-[7rem_1fr_2rem] items-center gap-2 text-[0.78rem]">
              <span className="text-paper/70">{d.label}</span>
              <div className={styles.bar}>
                <div className={styles.barFill} style={{ width: `${(d.count / topBucket) * 100}%` }} />
              </div>
              <span className="tabular text-right text-paper/70">{d.count}</span>
            </div>
          ))}
        </section>
      </div>

      <section className={cn(styles.panel, "grid gap-1 p-4 text-[0.82rem]")}>
        <h4 className="mb-1 text-[0.86rem] font-semibold text-paper">The week in detail</h4>
        <p className="flex justify-between"><span className="text-paper/70">Focus against breaks</span><span className="tabular text-paper">{minutesText(x.focusMin)} · {minutesText(x.breakMin)}</span></p>
        <p className="flex justify-between"><span className="text-paper/70">Planned against focused (countdown and deep work)</span><span className="tabular text-paper">{x.planned.sessions ? `${minutesText(x.planned.plannedMin)} · ${minutesText(x.planned.focusedMin)}` : "—"}</span></p>
        <p className="flex justify-between"><span className="text-paper/70">Distractions you noted</span><span className="text-paper">{x.distractions.length ? x.distractions.map((d) => `${d.category === "unspecified" ? "Other" : DISTRACTION_WORDS[d.category]} ${d.count}`).join(" · ") : "None"}</span></p>
        <p className="flex justify-between"><span className="text-paper/70">By mode</span><span className="text-paper">{(Object.keys(MODE_META) as (keyof typeof MODE_META)[]).filter((m) => x.byMode[m] > 0).map((m) => `${MODE_META[m].name} ${minutesText(x.byMode[m])}`).join(" · ") || "—"}</span></p>
        <p className="flex justify-between"><span className="text-paper/70">Focus not in your journal</span><span className="tabular text-paper">{minutesText(x.uncreditedMin)}</span></p>
        <div className="mt-2 rounded-xl bg-paper/[0.03] p-3 text-[0.78rem] text-paper/70">
          <p>
            <b className="text-paper">Journal study this week: {minutesText(x.journalMin)}</b>, of which Focus added {minutesText(x.creditedMin)}. The journal is the record of your study; it also holds what you write in yourself, so the two figures are shown apart and never added together.
          </p>
          <p className="mt-1">Focus time is what the timer measured. It can&rsquo;t tell whether you were concentrating, so there&rsquo;s no concentration score.</p>
        </div>
      </section>
    </div>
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
    <div className="mx-auto grid w-full max-w-2xl gap-4 pb-2" data-testid="focus-settings">
      <section className={cn(styles.panel, "grid gap-3 p-4")}>
        <h4 className="text-[0.9rem] font-semibold text-paper">Sound and alerts</h4>
        <div className="flex items-center justify-between gap-3">
          <span className="text-[0.84rem] text-paper/80">A soft chime when an interval or a break ends</span>
          <Switch checked={prefs.sound} onChange={(sound) => update({ sound })} label="Chime" />
        </div>
        <label className="flex items-center gap-3 text-[0.84rem] text-paper/80">
          <span className="w-16">Volume</span>
          <input
            type="range"
            min={0}
            max={100}
            step={5}
            value={prefs.volume}
            disabled={!prefs.sound}
            onChange={(e) => update({ volume: Number(e.target.value) })}
            className="flex-1 accent-[rgb(var(--accent))]"
            aria-label="Chime volume"
          />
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
          <span className="text-[0.84rem] text-paper/80">
            A notification when this tab is in the background
            {permission === "denied" && <span className="block text-[0.74rem] text-warning">Notifications are blocked for this site in the browser&rsquo;s settings.</span>}
            {permission === "unsupported" && <span className="block text-[0.74rem] text-paper/55">This browser doesn&rsquo;t show notifications.</span>}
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
        <p className="text-[0.72rem] text-paper/50">A browser asleep or closed can&rsquo;t chime or notify; the session still ends on time and shows what it measured when you&rsquo;re back. In a background tab an alert can come up to a minute late.</p>
      </section>

      <section className={cn(styles.panel, "grid gap-3 p-4")}>
        <h4 className="text-[0.9rem] font-semibold text-paper">Default lengths</h4>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <Field label="Pomodoro focus">{num("pomodoroMin", FOCUS_LIMITS.pomodoro)}</Field>
          <Field label="Short break">{num("shortBreakMin", FOCUS_LIMITS.shortBreak)}</Field>
          <Field label="Long break">{num("longBreakMin", FOCUS_LIMITS.longBreak)}</Field>
          <Field label="Long break after">{num("longEvery", FOCUS_LIMITS.longEvery)}</Field>
          <Field label="Deep work">{num("deepMin", FOCUS_LIMITS.deep)}</Field>
          <Field label="Countdown">{num("countdownMin", FOCUS_LIMITS.countdown)}</Field>
          <Field label="Pomodoro cycles">
            <Select value={prefs.cycles ?? "open"} onChange={(e) => update({ cycles: e.target.value === "open" ? null : Number(e.target.value) })}>
              {[1, 2, 3, 4, 6, 8, 10, 12].map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
              <option value="open">Until I finish</option>
            </Select>
          </Field>
        </div>
        <div className="flex items-center justify-between gap-3">
          <span className="text-[0.84rem] text-paper/80">Pomodoro breaks start by themselves</span>
          <Switch checked={prefs.autoBreak} onChange={(autoBreak) => update({ autoBreak })} label="Breaks start by themselves" />
        </div>
      </section>
      <div className="flex items-center justify-between gap-3">
        <p className="text-[0.74rem] text-paper/50">Kept with your account, on every device you use.</p>
        <button type="button" className={styles.chip} onClick={() => setPrefs({ ...DEFAULT_FOCUS_PREFS })} data-testid="focus-reset-prefs">
          Reset to defaults
        </button>
      </div>
    </div>
  );
}
