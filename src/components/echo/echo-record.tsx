"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { BookCheck, Clock, MessageSquareText, NotebookPen, Repeat, type LucideIcon } from "lucide-react";
import type { RecordWhat } from "@/lib/continuity/types";
import { recordSentence, spokenName } from "@/lib/continuity/guided";
import { discoverCatalogue, EXAMPLE_EFFECT, exampleNames } from "@/lib/nexus/suggestions";
import { MinutesInput } from "@/components/continuity/horizon";
import horizon from "@/components/continuity/horizon.module.css";
import continuityStyles from "@/components/continuity/continuity.module.css";
import { formatMinutes } from "@/lib/continuity/quantity";
import type { EchoController, EchoViewState } from "./controller";
import { useEchoAction } from "./echo-actions";
import { PanelBack } from "./echo-back";
import { useAwareness } from "./echo-home";
import { useContinuity } from "./use-continuity";
import lucid from "./lucid.module.css";

/* ════════════════════════════════════════════════════════════════
   ECHO CONTINUITY · LUCID — "Record my day", without a command
   One question at a time: what (study time, a finished topic, a
   revision, something else), then which subject or topic, then how
   long. The answers become the sentence a student would type
   ("Today I studied Polity & Governance for 2 hours"), shown before
   anything happens, and Review sends it through Echo's own reading
   and review, exactly as typed words go. Nothing here writes, and
   nothing is guessed: the subjects and topics are the account's own,
   the time is the student's choice.
   ════════════════════════════════════════════════════════════════ */

const WHAT: { id: Exclude<RecordWhat, "health">; label: string; hint: string; icon: LucideIcon }[] = [
  { id: "study", label: "Study time", hint: "A subject, and how long", icon: Clock },
  { id: "topic", label: "A topic I finished", hint: "Credits the syllabus", icon: BookCheck },
  { id: "revision", label: "A revision I did", hint: "Moves the revision queue on", icon: Repeat },
  { id: "other", label: "Something else", hint: "A mock, a book, your health…", icon: MessageSquareText },
];
const DURATIONS = [30, 45, 60, 90, 120, 180];
const MAX_CHOICES = 8;

export function EchoRecordPanel({ state, controller, what: initial }: { state: EchoViewState; controller: EchoController; what?: RecordWhat }) {
  const { ctx } = useContinuity(state, controller);
  const records = useAwareness();
  const action = useEchoAction(controller, state);
  const [what, setWhat] = useState<RecordWhat | null>(initial ?? null);
  const [subjectId, setSubjectId] = useState<string | null>(null);
  const [topicId, setTopicId] = useState<string | null>(null);
  const [revision, setRevision] = useState<string | null>(null);
  const [minutes, setMinutes] = useState<number | null>(null);
  const [custom, setCustom] = useState(false);
  const [day, setDay] = useState<"today" | "yesterday">("today");
  const [all, setAll] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const today = ctx.day.today;

  // Subjects studied lately first (the journal's last fortnight), then the rest of the syllabus.
  const subjects = useMemo(() => {
    const recent: string[] = [];
    const since = ctx.day.today;
    for (const e of [...ctx.records.journal].filter((j) => j.date <= since).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 14)) for (const b of e.blocks ?? []) if (b?.subjectId && !recent.includes(b.subjectId)) recent.push(b.subjectId);
    const byId = new Map(ctx.records.subjects.map((s) => [s.id, s] as const));
    return [...recent.map((id) => byId.get(id)).filter((s): s is NonNullable<typeof s> => Boolean(s)), ...ctx.records.subjects.filter((s) => !recent.includes(s.id))];
  }, [ctx]);
  const subject = subjects.find((s) => s.id === subjectId) ?? null;
  // Topics not finished yet, those being learnt first.
  const topics = useMemo(() => (subject ? [...subject.topics.filter((t) => t.status === "learning"), ...subject.topics.filter((t) => t.status === "untouched")] : []), [subject]);
  const topic = topics.find((t) => t.id === topicId) ?? null;
  // Revisions, the ones due first.
  const queue = useMemo(() => [...ctx.records.revisions].sort((a, b) => a.nextDue.localeCompare(b.nextDue)), [ctx]);
  const names = useMemo(() => exampleNames(records, today), [records, today]);
  const others = useMemo(() => {
    const cats = discoverCatalogue(names);
    const pick = (id: string) => cats.find((c) => c.id === id)?.examples ?? [];
    return what === "health" ? pick("more").filter((e) => /\b(?:ran|drank|meditated|slept|walked)\b/.test(e.text)).concat(pick("record").filter((e) => /\bran\b/.test(e.text))) : [...pick("record").filter((e) => /mock|ran\b/.test(e.text)), ...pick("more").slice(0, 4)];
  }, [names, what]);

  // Names as a student says them ("Ethics", not "Ethics (GS4)"), so Echo's reading takes them as one name.
  const subjectWords = subject ? spokenName(subject.name, subjects.map((s) => s.name)) : "";
  const sentence =
    what === "study" && subject && minutes
      ? recordSentence({ what: "study", subject: subjectWords, minutes, day })
      : what === "topic" && subject && topic
        ? recordSentence({ what: "topic", subject: subjectWords, topic: spokenName(topic.name, subject.topics.map((t) => t.name)), day })
        : what === "revision" && revision
          ? recordSentence({ what: "revision", topic: revision, day })
          : null;

  const step = !what ? "what" : what === "health" || what === "other" ? "examples" : sentence ? "ready" : what === "revision" ? "revision" : !subject ? "subject" : what === "study" ? "minutes" : "topic";
  // Each new question takes the focus, so a keyboard or a screen reader is at the question, not behind it.
  useEffect(() => {
    const id = window.setTimeout(() => heading.current?.focus({ preventScroll: true }), 30);
    return () => window.clearTimeout(id);
  }, [step]);

  const QUESTION: Record<typeof step, string> = {
    what: "What would you like to record?",
    subject: what === "topic" ? "Which subject is the topic in?" : "Which subject did you study?",
    minutes: "For how long?",
    topic: "Which topic did you finish?",
    revision: "Which topic did you revise?",
    examples: what === "health" ? "What would you like to record about your health?" : "Say it in your own words",
    ready: "Here's what Echo will read",
  };
  const choose = (w: RecordWhat) => {
    setWhat(w);
    setAll(false);
  };
  const reset = (to: "what" | "subject") => {
    if (to === "what") {
      setWhat(null);
      setSubjectId(null);
    }
    setTopicId(null);
    setRevision(null);
    setMinutes(null);
    setCustom(false);
    setAll(false);
    if (to === "subject") setSubjectId(null);
  };
  // Words to finish in the composer: the panel closes and the composer has them, the caret at the end (the same as any "compose" action).
  const toComposer = (text: string) => action.run({ id: "record-words", label: "Change the words", kind: "compose", text });

  const shownSubjects = all ? subjects : subjects.slice(0, MAX_CHOICES);
  const shownTopics = all ? topics : topics.slice(0, MAX_CHOICES);
  const shownQueue = all ? queue : queue.slice(0, MAX_CHOICES);

  return (
    <section className={`${horizon.panel} ${continuityStyles.scope}`} aria-labelledby="echo-record-title" data-testid="echo-record" data-step={step} data-what={what ?? ""}>
      <div className={horizon.head}>
        <div className="min-w-0">
          <p className={horizon.eyebrow}>
            <NotebookPen className="mr-1 inline h-3.5 w-3.5 align-[-2px]" aria-hidden />
            Record my day
          </p>
          <h3 id="echo-record-title" ref={heading} tabIndex={-1} data-stage-heading="" className={horizon.title}>
            {QUESTION[step]}
          </h3>
          <p className={horizon.lead}>Nothing is saved until you check it and confirm.</p>
        </div>
        <PanelBack panel={state.panel} onBack={() => controller.backPanel()} />
      </div>

      {/* What was chosen so far, each a way back to that question. */}
      {what && (
        <div className={lucid.trail} aria-label="Your answers so far">
          <button type="button" className={lucid.trailItem} onClick={() => reset("what")} data-testid="echo-record-change-what">
            {what === "health" ? "Health" : WHAT.find((w) => w.id === what)?.label}
          </button>
          {subject && (
            <button type="button" className={lucid.trailItem} onClick={() => reset("subject")} data-testid="echo-record-change-subject">
              {subject.name}
            </button>
          )}
          {topic && (
            <button type="button" className={lucid.trailItem} onClick={() => setTopicId(null)}>
              {topic.name}
            </button>
          )}
          {revision && (
            <button type="button" className={lucid.trailItem} onClick={() => setRevision(null)}>
              {revision}
            </button>
          )}
          {minutes && (
            <button type="button" className={lucid.trailItem} onClick={() => setMinutes(null)}>
              {formatMinutes(minutes)}
            </button>
          )}
        </div>
      )}

      {step === "what" && (
        <div className={lucid.choices} role="group" aria-labelledby="echo-record-title">
          {WHAT.map((w) => (
            <button key={w.id} type="button" className={lucid.choice} onClick={() => choose(w.id)} data-testid="echo-record-what" data-what={w.id}>
              <w.icon className="h-4 w-4" aria-hidden />
              <span className={lucid.choiceLabel}>{w.label}</span>
              <span className={lucid.choiceHint}>{w.hint}</span>
            </button>
          ))}
        </div>
      )}

      {step === "subject" && (
        <>
          {subjects.length ? (
            <div className={lucid.chips} role="group" aria-labelledby="echo-record-title">
              {shownSubjects.map((s) => (
                <button key={s.id} type="button" className={lucid.chip} onClick={() => setSubjectId(s.id)} data-testid="echo-record-subject" data-subject={s.id}>
                  {s.name}
                </button>
              ))}
              {!all && subjects.length > MAX_CHOICES && (
                <button type="button" className={continuityStyles.quiet} onClick={() => setAll(true)} data-testid="echo-record-all">
                  All {subjects.length} subjects
                </button>
              )}
            </div>
          ) : (
            <p className={horizon.cardText}>Your syllabus has no subjects yet. Add them in Subject Progress, or say what you studied in your own words.</p>
          )}
        </>
      )}

      {step === "minutes" && (
        <div className="grid gap-3">
          <div className={lucid.chips} role="group" aria-label="How long">
            {DURATIONS.map((m) => (
              <button key={m} type="button" className={lucid.chip} onClick={() => setMinutes(m)} data-testid="echo-record-minutes" data-minutes={m}>
                {formatMinutes(m)}
              </button>
            ))}
            <button type="button" className={lucid.chip} aria-pressed={custom} onClick={() => setCustom((c) => !c)} data-testid="echo-record-minutes-custom">
              Another time
            </button>
          </div>
          {custom && <MinutesInput label="How long you studied" value={undefined} onChange={(m) => m && m > 0 && setMinutes(m)} testId="echo-record-minutes-input" />}
        </div>
      )}

      {step === "topic" && (
        <div className={lucid.chips} role="group" aria-labelledby="echo-record-title">
          {topics.length ? (
            shownTopics.map((t) => (
              <button key={t.id} type="button" className={lucid.chip} onClick={() => setTopicId(t.id)} data-testid="echo-record-topic" data-topic={t.id}>
                {t.name}
                {t.status === "learning" && <span className={lucid.chipTag}>in progress</span>}
              </button>
            ))
          ) : (
            <p className={horizon.cardText}>Every topic in {subject?.name} is already completed. Echo can record a revision of one instead.</p>
          )}
          {!all && topics.length > MAX_CHOICES && (
            <button type="button" className={continuityStyles.quiet} onClick={() => setAll(true)}>
              All {topics.length} topics
            </button>
          )}
        </div>
      )}

      {step === "revision" && (
        <div className={lucid.chips} role="group" aria-labelledby="echo-record-title">
          {queue.length ? (
            shownQueue.map((r) => (
              <button key={r.id} type="button" className={lucid.chip} onClick={() => setRevision(r.topic)} data-testid="echo-record-revision" data-topic={r.topic}>
                {r.topic}
                {r.nextDue <= today && <span className={lucid.chipTag}>{r.nextDue < today ? "overdue" : "due"}</span>}
              </button>
            ))
          ) : (
            <p className={horizon.cardText}>Your revision queue is empty. Say which topic you revised in your own words.</p>
          )}
          {!all && queue.length > MAX_CHOICES && (
            <button type="button" className={continuityStyles.quiet} onClick={() => setAll(true)}>
              All {queue.length} topics
            </button>
          )}
        </div>
      )}

      {(step === "minutes" || step === "topic" || step === "revision" || step === "ready") && what !== "health" && what !== "other" && (
        <div className={lucid.segmented} role="group" aria-label="Which day">
          {(["today", "yesterday"] as const).map((d) => (
            <button key={d} type="button" className={lucid.segment} aria-pressed={day === d} onClick={() => setDay(d)} data-testid="echo-record-day" data-day={d}>
              {d === "today" ? "Today" : "Yesterday"}
            </button>
          ))}
        </div>
      )}

      {step === "ready" && sentence && (
        <div className={horizon.card} data-tone="primary" data-testid="echo-record-ready">
          <p className={lucid.sentence} data-testid="echo-record-sentence">
            “{sentence}”
          </p>
          <p className={horizon.fine}>Echo reads it as if you&apos;d typed it, and shows you every change before anything is saved.</p>
          <div className={horizon.footer}>
            <button type="button" className={continuityStyles.action} data-primary="true" onClick={() => void controller.proposeWords(sentence)} data-testid="echo-record-review">
              Review this
            </button>
            <button type="button" className={continuityStyles.quiet} onClick={() => toComposer(sentence)} data-testid="echo-record-edit">
              Change the words
            </button>
          </div>
        </div>
      )}

      {step === "examples" && (
        <div className="grid gap-2">
          <ul className={lucid.examples}>
            {others.map((ex) => (
              <li key={ex.text}>
                <button type="button" className={lucid.example} onClick={() => toComposer(ex.text)} data-testid="echo-example" data-kind={ex.kind}>
                  <span className={lucid.exampleText}>{ex.text}</span>
                  <span className={lucid.exampleDoes}>
                        {ex.does}
                        <span className={lucid.exampleKind}>{EXAMPLE_EFFECT[ex.kind]}</span>
                      </span>
                </button>
              </li>
            ))}
          </ul>
          <button type="button" className={continuityStyles.quiet} onClick={() => toComposer("")} data-testid="echo-record-type">
            Type it myself
          </button>
          {what === "health" && <p className={horizon.fine}>Health readings are private: Echo asks before it reads or writes them.</p>}
        </div>
      )}
    </section>
  );
}
