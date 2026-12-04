"use client";

import Link from "next/link";
import { HeartPulse, ListChecks, NotebookPen, Repeat, Route, Target, Timer, type LucideIcon } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { TodayRow } from "@/components/habits/habit-ui";
import { useFocus, focusButtonLabel } from "@/components/focus/focus-provider";
import { goalCapability, goalTypeOf, goalUnitWord } from "@/lib/intent/capabilities";
import type { GoalProgress } from "@/lib/goals";
import { cn, formatDayShort, formatHours } from "@/lib/utils";
import { countWord } from "@/lib/genesis/next-step";
import { StepActionControl } from "./step-action";
import type { HomeModel } from "./use-home-model";
import styles from "./genesis.module.css";

/* ════════════════════════════════════════════════════════════════
   ZONE 02 — Your Today
   The day at a glance, in sentences rather than charts: what's recorded,
   what's due, what's planned, the goals in motion, the habits still open
   and whether last night is written down. Only what means something today
   is shown. Each line belongs to the module that owns it and leads there;
   the one thing done here is a habit check-in, through My Habits' own row,
   and recording the day opens Daily Capture in place.

   Recorded is the word throughout: an unrecorded day isn't proof that no
   one studied, so Home never says it is.
   ════════════════════════════════════════════════════════════════ */

const SHOWN_HABITS = 4;

function Row({
  icon: Icon,
  label,
  value,
  note,
  progress,
  action,
  wide,
  id,
  kind,
  children,
}: {
  icon: LucideIcon;
  label: string;
  value: React.ReactNode;
  note?: React.ReactNode;
  progress?: { value: number; label: string; text: string; done?: boolean } | null;
  action?: React.ReactNode;
  wide?: boolean;
  id?: string;
  kind: string;
  children?: React.ReactNode;
}) {
  return (
    <li className={cn(styles.row, wide && styles.rowWide)} data-genesis-row={kind} id={id}>
      <div className={styles.rowHead}>
        <span className={styles.rowIcon} aria-hidden>
          <Icon className="h-[1.05rem] w-[1.05rem]" />
        </span>
        <div className={styles.rowMain}>
          <h3 className={styles.rowLabel} tabIndex={id ? -1 : undefined} data-genesis-focus={id ? "" : undefined}>
            {label}
          </h3>
          <p className={styles.rowValue}>{value}</p>
          {progress && <Progress value={progress.value} tone={progress.done ? "positive" : "accent"} label={progress.label} valueText={progress.text} className={styles.rowBar} />}
          {note && <p className={styles.rowNote}>{note}</p>}
        </div>
        {action && <div className={styles.rowAction}>{action}</div>}
      </div>
      {children}
    </li>
  );
}

function RowLink({ href, children, label }: { href: string; children: React.ReactNode; label?: string }) {
  return (
    <Link href={href} className={styles.rowLink} aria-label={label}>
      {children}
    </Link>
  );
}

/** "28 of 40 hours this week": the Goal Engine's figures, in the Goals page's own words. */
export function goalLine(p: GoalProgress): string {
  const cap = goalCapability(goalTypeOf(p.goal));
  if (cap.percent) return `${p.current ?? 0}% of ${p.target}% ${p.window.label}`;
  const unit = goalUnitWord(cap, p.target, p.goal.unit) || p.goal.unit || p.metric.unit;
  return `${p.current ?? 0} of ${p.target} ${unit} ${p.window.label}`.replace(/\s+/g, " ").trim();
}

const HEALTH: Record<string, string> = {
  achieved: "Target reached",
  onTrack: "On track",
  atRisk: "At risk",
  behind: "Behind",
  missed: "Missed",
  open: "Open",
  paused: "Paused",
  unmeasurable: "Needs a look",
};

function FocusButton() {
  const focus = useFocus();
  if (!focus.available) return null;
  return (
    <button type="button" className={styles.rowLinkButton} onClick={focus.open} onPointerEnter={focus.prepare} onFocus={focus.prepare} aria-label={focusButtonLabel(focus.status)} aria-haspopup="dialog">
      <Timer className="h-4 w-4" aria-hidden />
      <span>Focus</span>
    </button>
  );
}

export function GenesisToday({ model, compact }: { model: HomeModel; compact?: boolean }) {
  const { study, todaySubjects, revision, plan, goals, habits, habitList, life, can } = model;
  const h = study.todayHours;
  const target = study.target;
  const goalsShown = goals.active.slice(0, 2);
  const openHabits = habitList.slice(0, SHOWN_HABITS);

  // Only what means something today. Lines pair up on a wide screen; a last one alone takes the row.
  const show = {
    study: can("journal"),
    revision: !compact && can("revision") && revision.total > 0,
    plan: !compact && can("roadmap") && plan.usesRoadmap,
    goals: !compact && can("goals") && goalsShown.length > 0,
    habits: can("habits") && habits.hasHabits && (!compact || habits.due > 0),
    health: !compact && can("life"),
  };
  // Study and the habit checklist (last, as it's the longest) take a full row; the lines between pair up.
  const halves = (["revision", "plan", "goals", "health"] as const).filter((k) => show[k]);
  const alone = halves.length % 2 === 1 ? halves[halves.length - 1] : null;

  return (
    <section className={styles.zone} id="genesis-today" aria-labelledby="genesis-today-title">
      <header className={styles.zoneHead}>
        <h2 id="genesis-today-title" className={styles.zoneTitle} tabIndex={-1} data-genesis-focus="">
          Your Today
        </h2>
        <p className={styles.zoneLead}>{compact ? "Start with one entry. Everything else can wait." : "Today, from your own records."}</p>
      </header>

      <Card className={styles.ledger}>
        <ul className={styles.rows}>
          {show.study && (
            <Row
              kind="study"
              wide
              icon={NotebookPen}
              label="Study"
              value={h > 0 ? (target > 0 ? `${formatHours(h)} of ${formatHours(target)} recorded` : `${formatHours(h)} recorded`) : "Nothing recorded yet today"}
              progress={h > 0 && target > 0 ? { value: Math.min(100, (h / target) * 100), label: "Today's recorded study against your daily target", text: `${formatHours(h)} of ${formatHours(target)}`, done: h >= target } : null}
              note={
                h > 0
                  ? `${todaySubjects.map((x) => `${x.name} ${formatHours(x.hours)}`).join(" · ")}${target > 0 && h >= target ? ". Today's target is met." : ""}`
                  : compact
                    ? "Your first entry takes about a minute: subjects, hours and how the day went."
                    : `${target > 0 ? `Your daily target is ${formatHours(target)}. ` : ""}Studied already? Record it whenever suits you.`
              }
              action={
                // A new account's Home already leads with this, so the line doesn't repeat it.
                compact ? null : (
                  <>
                    <StepActionControl action={{ kind: "capture", label: h > 0 ? "Add to today" : "Record study" }} tone="quiet" />
                    <FocusButton />
                  </>
                )
              }
            />
          )}

          {show.revision && (
            <Row
              kind="revision"
              wide={alone === "revision"}
              icon={Repeat}
              label="Revision"
              value={revision.due > 0 ? `${revision.due} ${revision.due === 1 ? "topic" : "topics"} due` : "Nothing due today"}
              note={
                revision.due > 0
                  ? revision.overdue > 0
                    ? `${countWord(revision.overdue)} waited past ${revision.overdue === 1 ? "its" : "their"} day.`
                    : "Due today."
                  : revision.nextDue
                    ? `Next on ${formatDayShort(revision.nextDue)}.`
                    : null
              }
              action={<RowLink href="/revision">{revision.due > 0 ? "Revise" : "Queue"}</RowLink>}
            />
          )}

          {show.plan && (
            <Row
              kind="plan"
              wide={alone === "plan"}
              icon={Route}
              label="This week's plan"
              value={
                plan.week
                  ? plan.week.counts.total > 0
                    ? `${plan.week.counts.completed} of ${plan.week.counts.total} planned ${plan.week.counts.total === 1 ? "activity" : "activities"} completed`
                    : "No activities planned yet"
                  : "No plan for this week yet"
              }
              progress={
                plan.week && plan.week.counts.total > 0
                  ? {
                      value: plan.week.counts.pct ?? 0,
                      label: "Planned activities completed this week",
                      text: `${plan.week.counts.completed} of ${plan.week.counts.total}`,
                      done: plan.week.counts.completed === plan.week.counts.total,
                    }
                  : null
              }
              note={
                plan.dueToday.length > 0 ? (
                  <>
                    Today: <span className={styles.noteStrong}>{plan.dueToday[0].item.title}</span>
                    {plan.dueToday.length > 1 && ` and ${plan.dueToday.length - 1} more`}
                  </>
                ) : plan.week ? (
                  plan.week.name
                ) : null
              }
              action={
                plan.week ? (
                  <RowLink href={`/roadmap?plan=${encodeURIComponent(plan.week.id)}`} label={`Open ${plan.week.name}`}>
                    Open plan
                  </RowLink>
                ) : (
                  <RowLink href={`/roadmap?new=week&start=${plan.weekStartDate}`}>Plan this week</RowLink>
                )
              }
            />
          )}

          {show.goals && (
            <Row
              kind="goals"
              wide={alone === "goals"}
              icon={Target}
              label="Short Term Goals"
              value={goals.active.length === 1 ? "One goal in motion" : `${goals.active.length} goals in motion`}
              action={<RowLink href="/goals">All goals</RowLink>}
            >
              <ul className={styles.goalList}>
                {goalsShown.map((p) => (
                  <li key={p.goal.id} className={styles.goalItem}>
                    <div className={styles.goalTop}>
                      <Link href={`/goals?goal=${encodeURIComponent(p.goal.id)}`} className={styles.goalName}>
                        {p.goal.title}
                      </Link>
                      <span className={cn(styles.goalHealth)} data-health={p.health}>
                        {HEALTH[p.health] ?? ""}
                      </span>
                    </div>
                    <Progress value={p.pct ?? 0} tone={p.health === "achieved" ? "positive" : p.health === "behind" || p.health === "missed" ? "danger" : p.health === "atRisk" ? "warning" : "accent"} label={`${p.goal.title}: ${p.pct ?? 0}% of its target`} className={styles.rowBar} />
                    <p className={styles.rowNote}>{goalLine(p)}</p>
                  </li>
                ))}
              </ul>
            </Row>
          )}

          {show.health && (
            <Row
              kind="health"
              wide={alone === "health"}
              icon={HeartPulse}
              label="My Health"
              value={life.tracksSleep ? (life.sleepRecorded ? "Last night's sleep is recorded." : "Last night's sleep isn't recorded yet.") : "Your wellbeing records are in My Health."}
              note="Your health records stay in My Health; Home shows only whether they're there."
              action={
                life.tracksSleep && !life.sleepRecorded ? (
                  <StepActionControl action={{ kind: "capture", label: "Record sleep", section: "life" }} tone="quiet" />
                ) : (
                  <RowLink href="/wellbeing">My Health</RowLink>
                )
              }
            />
          )}

          {show.habits && (
            <Row
              kind="habits"
              wide
              id="genesis-today-habits"
              icon={ListChecks}
              label="My Habits"
              value={habits.due > 0 ? `${habits.done} of ${habits.due} ${habits.due === 1 ? "habit" : "habits"} completed` : "Nothing due today"}
              note={habits.due === 0 ? "Rest days never break a streak." : habits.done === habits.due ? "Everything due today is done." : null}
              action={<RowLink href="/habits">All habits</RowLink>}
            >
              {openHabits.length > 0 && (
                <ul className={styles.habitList} aria-label="Today's habits">
                  {openHabits.map((t) => (
                    <TodayRow key={t.habit.id} item={t} compact linked />
                  ))}
                </ul>
              )}
              {habitList.length > SHOWN_HABITS && (
                <Link href="/habits" className={styles.moreLink}>
                  {habitList.length - SHOWN_HABITS} more today
                </Link>
              )}
            </Row>
          )}

        </ul>
      </Card>
    </section>
  );
}
