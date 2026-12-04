"use client";

import Link from "next/link";
import { Compass, Target } from "lucide-react";
import { Card } from "@/components/ui/card";
import { HowToFillButton } from "@/components/walkthrough/walkthrough-button";
import { ExamCountdown } from "@/components/dashboard/exam-countdown";
import { cn, dateFormat, formatDate, fromISODate } from "@/lib/utils";
import { firstNameOf, greetingFor, taglineFor } from "@/lib/genesis/day-atmosphere";
import type { NextStep } from "@/lib/genesis/next-step";
import { LivingHorizon } from "./living-horizon";
import { GenesisNextStep } from "./genesis-next-step";
import { StepActionControl, goToPart } from "./step-action";
import type { HomeModel } from "./use-home-model";
import styles from "./genesis.module.css";

/* ════════════════════════════════════════════════════════════════
   ZONE 01 — Your World
   Who, which day, what it's all for, how long is left, and the one next
   step, beside the Living Horizon. The greeting and the step lead; the
   landscape sits to the right on a wide screen and becomes a short strip
   above the greeting on a phone, so the first screen always holds the
   greeting and the action. A new account sees a beginning instead:
   one step, and the rest of DoOrDie to explore when it likes.
   ════════════════════════════════════════════════════════════════ */

const weekdayOf = (iso: string) => dateFormat("gb-weekday-long", "en-GB", { weekday: "long" }).format(fromISODate(iso));
const dayMonthOf = (iso: string) => dateFormat("gb-day-month-long", "en-GB", { day: "numeric", month: "long" }).format(fromISODate(iso));

export function GenesisWorld({ model, arrive, onPutOff }: { model: HomeModel; arrive: boolean; onPutOff: (step: NextStep) => void }) {
  const { phase, stage, study, steps, exam, profile, today } = model;
  const beginning = stage === "beginning";
  const name = firstNameOf(profile.name);
  const greeting = `${greetingFor(phase)}, ${name}.`;
  // A long first name gets a smaller greeting, so it stays whole on a phone.
  const long = name.length > 11 ? "" : undefined;
  const examName = profile.targetExam?.trim() || "your exam";
  const tagline = exam.kind === "today" ? "Today is the day. Trust the preparation you've done." : taglineFor(phase);
  const first = steps.primary;

  return (
    <section className={styles.world} aria-labelledby="genesis-world-title" data-phase={phase}>
      <Card className={styles.worldCard}>
        <div className={styles.worldArt} aria-hidden="true">
          <LivingHorizon phase={phase} week={study.week} arrive={arrive} />
        </div>

        <div className={styles.worldBody}>
          <div className={styles.worldMeta}>
            <h1 className={styles.homeTitle}>Home</h1>
            <span aria-hidden className={styles.metaDot} />
            <time dateTime={today} className={styles.metaDate}>
              <span className={styles.weekday}>{weekdayOf(today)} </span>
              {dayMonthOf(today)}
            </time>
            <HowToFillButton className={styles.htf} />
          </div>
          <h2 id="genesis-world-title" className="sr-only">
            Your World
          </h2>

          {beginning ? (
            <>
              <p className={styles.greetingLead}>{greeting}</p>
              <p className={styles.greeting}>Your journey begins today.</p>
              <p className={styles.tagline}>You don&apos;t have to figure everything out right now.</p>
            </>
          ) : (
            <>
              <p className={styles.greeting} data-long={long}>
                {greeting}
              </p>
              <p className={styles.tagline}>{tagline}</p>
            </>
          )}

          <Ambition model={model} examName={examName} />

          {beginning && first?.id === "first-entry" ? (
            <div className={styles.beginActions}>
              <StepActionControl action={first.action} tone="accent" primary />
              <button type="button" className={cn("glass-ghost", styles.ctaQuiet)} onClick={() => goToPart("explore")}>
                <Compass className="h-4 w-4 shrink-0" aria-hidden />
                <span>Explore DoOrDie</span>
              </button>
            </div>
          ) : (
            <GenesisNextStep
              steps={steps}
              phase={phase}
              todayHours={study.todayHours}
              hasStudy={study.hasStudyEvidence}
              canCoach={model.can("coach")}
              onPutOff={onPutOff}
            />
          )}

          {exam.kind === "ahead" && (
            <div className={styles.countdown} data-settled={arrive ? undefined : ""}>
              <ExamCountdown daysLeft={exam.days} examDate={profile.examDate} exam={examName} />
            </div>
          )}
        </div>
      </Card>
    </section>
  );
}

/** What it's all for, in one sentence: the day of the journey and the exam, then the mission. */
function Ambition({ model, examName }: { model: HomeModel; examName: string }) {
  const { exam, profile } = model;
  const day = profile.journeyDay;
  const lead = day !== null ? <span className={styles.ambitionDay}>Day {day}</span> : null;
  return (
    <div className={styles.ambition}>
      <p className={styles.ambitionLine}>
        {exam.kind === "ahead" && (
          <>
            {lead ? <>{lead} of your preparation for </> : "Preparing for "}
            {examName}, on <span className="tabular">{formatDate(profile.examDate)}</span>.
          </>
        )}
        {exam.kind === "today" && (
          <>
            {lead && <>{lead} · </>}
            <span className={styles.examDay}>{examName} is today.</span>
          </>
        )}
        {exam.kind === "passed" && (
          <>
            {examName} was on {formatDate(profile.examDate)}.{" "}
            <Link href="/settings#profile" className={styles.inlineLink}>
              Update your exam date
            </Link>
          </>
        )}
        {exam.kind === "none" && (
          <>
            {lead ? <>{lead} of your preparation for </> : "Preparing for "}
            {examName}.{" "}
            <Link href="/settings#profile" className={styles.inlineLink}>
              Add your exam date
            </Link>
          </>
        )}
      </p>
      {profile.mission?.trim() && (
        <p className={cn(styles.mission)}>
          <Target className="mt-[0.2rem] h-3.5 w-3.5 shrink-0 text-accent" aria-hidden />
          <span>
            <span className="sr-only">Your mission: </span>
            {profile.mission.trim()}
          </span>
        </p>
      )}
    </div>
  );
}
