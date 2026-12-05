"use client";

import { useCallback, useId, useRef, useState } from "react";
import { ArrowRight, Check, HeartPulse, Mic, ShieldCheck, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/form";
import { cn } from "@/lib/utils";
import type { WalkthroughMeta } from "@/lib/walkthroughs/registry";
import type { LessonIntro } from "@/lib/walkthroughs/lumen";
import type { Connection, PracticeResult } from "@/lib/walkthroughs/types";
import { ECHO_EXAMPLES, HEALTH_PERMISSION, sameWords, type EchoChange, type EchoExample, type EchoValue } from "@/lib/walkthroughs/lessons/echo-data";
import { PracticeDone, PracticeLayout } from "./practice";
import { useLessonKeys } from "./shell";

/* ════════════════════════════════════════════════════════════════
   PROJECT LUMEN — Let me try, Echo
   Echo's own order, practised: tell it, give any permission a private
   reading needs, answer its one question, check every change, confirm
   once. It works from what Echo's engine proposes for two example
   sentences on the lesson's example records (lessons/echo-data.ts, held
   to the real engine by tests/lumen-echo.test.ts), so it answers as Echo
   would. It never opens Echo, never listens, never downloads anything
   and never saves: confirming here only shows what would have happened.
   ════════════════════════════════════════════════════════════════ */

type Stage = "tell" | "permission" | "question" | "changes";

const MODULE_ICON: Record<EchoChange["module"], string> = { "Daily Journal": "NotebookPen", "My Health": "HeartPulse" };

export function EchoPractice({
  meta,
  intro,
  voice,
  reduce,
  onComplete,
  onClose,
  onShow,
  onCta,
}: {
  meta: WalkthroughMeta;
  intro: LessonIntro;
  voice: boolean;
  reduce: boolean;
  onComplete: () => void;
  onClose: (outcome: { completed: boolean }) => void;
  onShow: () => void;
  onCta: () => void;
}) {
  const titleId = useId();
  const [stage, setStage] = useState<Stage>("tell");
  const [text, setText] = useState("");
  const [example, setExample] = useState<EchoExample | null>(null);
  const [health, setHealth] = useState<boolean | null>(null);
  const [answer, setAnswer] = useState<number | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [problem, setProblem] = useState<string | null>(null);
  const [result, setResult] = useState<PracticeResult | null>(null);
  const done = useRef(false);

  const close = useCallback(() => onClose({ completed: done.current }), [onClose]);
  useLessonKeys({ close });

  const restart = useCallback(() => {
    setStage("tell");
    setText("");
    setExample(null);
    setHealth(null);
    setAnswer(null);
    setSelected(new Set());
    setProblem(null);
    setResult(null);
  }, []);

  /** Echo's order: permissions first, then its question, then the changes. */
  const nextStage = (ex: EchoExample, h: boolean | null, a: number | null): Stage => {
    if (ex.permission && h === null) return "permission";
    if (a === null) return "question";
    return "changes";
  };

  /** A change as it stands: ready, with its values, or left out and why. */
  const view = (c: EchoChange): { ready: boolean; badge: string; values: EchoValue[]; why?: string } => {
    if (c.needs === "answer") {
      if (answer === null || answer < 0) return { ready: false, badge: "Left out", values: [], why: "You left this change out." };
      const o = example!.question.options[answer];
      return { ready: true, badge: o.badge, values: o.values };
    }
    if (c.needs === "permission" && !health) return { ready: false, badge: "Needs your permission", values: [], why: "Health readings need your permission." };
    return { ready: true, badge: c.badge, values: c.values };
  };

  const review = () => {
    const ex = ECHO_EXAMPLES.find((e) => sameWords(e.text, text));
    if (!text.trim()) return setProblem("Tell Echo what you did, or tap one of the examples.");
    if (!ex) return setProblem("This practice reads its two example sentences. Tap one, or type it as it is. The real Echo reads your own words.");
    setProblem(null);
    setExample(ex);
    setHealth(null);
    setAnswer(null);
    setStage(nextStage(ex, null, null));
  };

  const toChanges = (ex: EchoExample, h: boolean | null, a: number | null) => {
    const ready = new Set<string>();
    for (const c of ex.changes) {
      const ok = c.needs === "answer" ? a !== null && a >= 0 : c.needs === "permission" ? Boolean(h) : true;
      if (ok) ready.add(c.key);
    }
    setSelected(ready);
    setStage("changes");
  };

  const confirm = () => {
    if (!example || selected.size === 0) return;
    const links: Connection[] = [];
    for (const c of example.changes) {
      if (!selected.has(c.key)) continue;
      const v = view(c);
      const before = v.values.find((x) => x.label === "Before")?.value;
      const after = v.values.find((x) => x.label === "After" || x.label === "New" || x.label === "Adding")?.value ?? "";
      links.push({
        module: c.module,
        icon: c.field === "Revision sessions" ? "Repeat" : MODULE_ICON[c.module],
        kind: "automatic",
        ...(before ? { before: `${c.record ?? c.field} · ${before}` } : {}),
        after: c.field === "Revision sessions" ? `${after} · revised today` : `${c.record ? `${c.record} · ` : `${c.field} · `}${after}`,
        detail: c.module === "My Health" ? "Today's reading changes, because you allowed health readings." : c.field === "Study time" ? "The study time goes to today's journal, as the journal form would save it." : "The revision is kept on today's journal entry.",
      });
    }
    if (selected.has("c0.0")) links.push({ module: "Short Term Goals", icon: "Target", kind: "derived", after: "Goals counted in study hours recount", detail: "They read the journal, so nothing is entered twice." });
    const n = selected.size;
    setResult({ title: "Tell. Review. Done.", text: `${n} ${n === 1 ? "change" : "changes"} confirmed, in practice. On your account, Echo saves exactly these, and nothing else.`, links });
    if (!done.current) {
      done.current = true;
      onComplete();
    }
  };

  if (result) {
    const v = PracticeDone({ meta, intro, result, titleId, reduce, canShow: true, canGuide: false, onAgain: restart, onShow, onGuide: () => {}, onCta, onClose: close });
    return <PracticeLayout meta={meta} titleId={titleId} onClose={close} onRestart={restart} stage={v.stage} rail={v.rail} view="done" />;
  }

  const stepNo = { tell: 1, permission: 2, question: 2, changes: 3 }[stage];
  let stageView: React.ReactNode;
  let rail: React.ReactNode;

  if (stage === "tell") {
    stageView = (
      <div className="mx-auto w-full max-w-xl space-y-3">
        <div className="rounded-2xl border border-line bg-card px-4 py-4 shadow-soft sm:px-5">
          <label htmlFor={`${titleId}-words`} className="text-[0.95rem] font-semibold text-paper">
            Tell Echo, or ask it
          </label>
          <Textarea
            id={`${titleId}-words`}
            autoFocus
            value={text}
            onChange={(e) => (setText(e.target.value), setProblem(null))}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                review();
              }
            }}
            placeholder="For example: I studied Polity for two hours and revised Parliament."
            className={cn("mt-2 min-h-[4.25rem] text-[0.98rem] sm:min-h-[5.5rem]", "lumen-spot")}
            data-demo="echo.text"
          />
          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
            <p className="text-[0.74rem] text-paper/60">Type in English, Hindi or Hinglish · Enter to review</p>
            {voice && (
              <span className="inline-flex items-center gap-1.5 text-[0.74rem] font-semibold text-paper/55" title="Voice works in the real Echo, after you allow the microphone there. This practice is typed.">
                <Mic className="h-3.5 w-3.5" aria-hidden /> Voice: in the real Echo
              </span>
            )}
          </div>
          {problem && <p role="alert" className="mt-2 text-[0.8rem] font-medium text-warning">{problem}</p>}
        </div>
        <div>
          <p className="mb-1.5 px-1 text-[0.72rem] font-semibold uppercase tracking-[0.08em] text-paper/55">Example sentences</p>
          <div className="flex flex-col gap-2">
            {ECHO_EXAMPLES.map((ex) => (
              <button
                key={ex.id}
                type="button"
                onClick={() => (setText(ex.text), setProblem(null))}
                className="rounded-2xl border border-dashed border-accent/40 bg-card/60 px-4 py-2.5 text-left text-[0.86rem] font-medium text-paper/85 hover:border-accent hover:text-paper focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/45"
              >
                “{ex.text}”
              </button>
            ))}
          </div>
          <p className="mt-2 px-1 text-[0.74rem] text-paper/60">Choosing one puts it in the box for you. Nothing is read until you review it.</p>
        </div>
      </div>
    );
    rail = (
      <RailText
        id={titleId}
        step={`Step ${stepNo} of 3 · Tell`}
        title="What did you accomplish?"
        text="Say it the way you'd tell a friend. Tap an example to start."
        action={
          <Button onClick={review} className="h-11 w-full" data-testid="lumen-echo-review">
            Review <ArrowRight className="h-4 w-4" aria-hidden />
          </Button>
        }
      />
    );
  } else if (stage === "permission" && example?.permission) {
    stageView = (
      <div className="mx-auto w-full max-w-xl">
        <div className="rounded-2xl border border-line bg-card px-4 py-4 shadow-soft sm:px-5">
          <p className="text-[0.7rem] font-semibold uppercase tracking-[0.08em] text-accent">1 thing to check before saving</p>
          <p className="mt-1 flex items-center gap-2 text-[1.1rem] font-semibold text-paper">
            <HeartPulse className="h-5 w-5 text-accent" aria-hidden /> {HEALTH_PERMISSION.title}
          </p>
          <p className="mt-1 text-[0.84rem] text-paper/70">You mentioned “{example.permission.said}”.</p>
          <dl className="mt-3 space-y-2 text-[0.82rem]">
            <div>
              <dt className="font-semibold text-paper">Why it asks</dt>
              <dd className="text-paper/70">Your health readings are private. Echo reads or changes them only with your permission.</dd>
            </div>
            <div>
              <dt className="font-semibold text-paper">How long it lasts</dt>
              <dd className="text-paper/70">{HEALTH_PERMISSION.lasts}</dd>
            </div>
            <div>
              <dt className="font-semibold text-paper">If you say not now</dt>
              <dd className="text-paper/70">The water stays out of this save. Nothing else changes.</dd>
            </div>
          </dl>
        </div>
      </div>
    );
    rail = (
      <RailText
        id={titleId}
        step={`Step ${stepNo} of 3 · Review`}
        title="Private readings, asked first"
        text="Echo asks before it touches your health readings, and says why."
        action={
          <div className="flex flex-col gap-2">
            <Button onClick={() => (setHealth(true), setStage(nextStage(example, true, answer)))} className="h-11 w-full">
              <ShieldCheck className="h-4 w-4" aria-hidden /> {HEALTH_PERMISSION.allow}
            </Button>
            <Button variant="ghost" onClick={() => (setHealth(false), setStage(nextStage(example, false, answer)))} className="h-11 w-full">
              Not now
            </Button>
          </div>
        }
      />
    );
  } else if (stage === "question" && example) {
    const q = example.question;
    stageView = (
      <div className="mx-auto w-full max-w-xl">
        <div className="rounded-2xl border border-line bg-card px-4 py-4 shadow-soft sm:px-5">
          <p className="text-[0.7rem] font-semibold uppercase tracking-[0.08em] text-accent">Echo needs one more detail</p>
          <p className="mt-1 text-[1.15rem] font-semibold leading-snug text-paper" id={`${titleId}-q`}>
            {q.text}
          </p>
          <p className="mt-1 text-[0.84rem] text-paper/70">You said “{example.changes.find((c) => c.key === q.key)?.said}”. This morning, 1 h 30 min of Polity was already recorded.</p>
          <div className="mt-3 space-y-2" role="group" aria-labelledby={`${titleId}-q`}>
            {q.options.map((o, i) => (
              <button
                key={o.label}
                type="button"
                onClick={() => (setAnswer(i), toChanges(example, health, i))}
                className="flex min-h-11 w-full items-center gap-2.5 rounded-xl border border-line px-3.5 py-2.5 text-left text-[0.86rem] font-medium text-paper hover:border-accent/50 hover:bg-accent/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/45"
              >
                <span className="h-4 w-4 shrink-0 rounded-full border-2 border-paper/30" aria-hidden />
                {o.label}
              </button>
            ))}
          </div>
          <button type="button" onClick={() => (setAnswer(-1), toChanges(example, health, -1))} className="mt-3 min-h-10 rounded-full px-2 text-[0.8rem] font-semibold text-paper/65 hover:text-paper">
            Leave this change out
          </button>
        </div>
      </div>
    );
    rail = <RailText id={titleId} step={`Step ${stepNo} of 3 · Review`} title="Answer, and Echo carries on" text="The choices come from your own records. Echo never guesses one for you." />;
  } else if (example) {
    const cards = example.changes.map((c) => ({ c, v: view(c) }));
    const ready = cards.filter((x) => x.v.ready);
    const out = cards.filter((x) => !x.v.ready);
    const n = [...selected].filter((k) => ready.some((x) => x.c.key === k)).length;
    stageView = (
      <div className="mx-auto w-full max-w-xl space-y-3">
        <div className="rounded-2xl border border-line bg-card px-4 py-4 shadow-soft sm:px-5">
          <p className="text-[1.05rem] font-semibold text-paper">Here&apos;s what I&apos;ll update</p>
          <p className="text-[0.78rem] text-paper/60">
            {ready.length} {ready.length === 1 ? "change" : "changes"} · {Array.from(new Set(ready.map((x) => x.c.module))).join(", ")}
          </p>
          <ul className="mt-3 space-y-2">
            {ready.map(({ c, v }) => {
              const on = selected.has(c.key);
              return (
                <li key={c.key}>
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={on}
                    onClick={() => setSelected((s) => {
                      const nx = new Set(s);
                      if (nx.has(c.key)) nx.delete(c.key);
                      else nx.add(c.key);
                      return nx;
                    })}
                    className={cn("flex w-full items-start gap-2.5 rounded-xl border px-3.5 py-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/45", on ? "border-accent/45 bg-accent/[0.05]" : "border-line opacity-70")}
                  >
                    <span className={cn("mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded border", on ? "border-accent bg-accent text-accent-fg" : "border-paper/30")}>
                      {on && <Check className="h-3 w-3" strokeWidth={3} aria-hidden />}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-2">
                        <span className="text-[0.9rem] font-semibold text-paper">{c.field}</span>
                        <span className="rounded-full bg-accent/10 px-2 py-0.5 text-[0.64rem] font-semibold text-paper/80">{v.badge}</span>
                      </span>
                      <span className="block text-[0.76rem] text-paper/60">
                        {c.record ? `${c.record} · ` : ""}Today · {c.module}
                      </span>
                      <span className="mt-1.5 flex flex-wrap gap-1.5 text-[0.78rem]">
                        {v.values.map((x) => (
                          <span key={x.label} className={cn("rounded-lg px-2 py-0.5", x.label === "After" || x.label === "New" ? "bg-positive/10 font-semibold text-positive" : "bg-paper/[0.05] text-paper/65")}>
                            {x.label}: {x.value}
                          </span>
                        ))}
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
          {out.length > 0 && (
            <div className="mt-3 border-t border-line pt-3">
              <p className="text-[0.78rem] font-semibold text-paper/70">Not included</p>
              <p className="text-[0.74rem] text-paper/55">These stay out of this save. Nothing about them is changed.</p>
              <ul className="mt-1.5 space-y-1">
                {out.map(({ c, v }) => (
                  <li key={c.key} className="text-[0.8rem] text-paper/65">
                    {c.field} · {v.why}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
    );
    rail = (
      <RailText
        id={titleId}
        step={`Step ${stepNo} of 3 · Done`}
        title="Check every change"
        text="Untick anything that's wrong. Nothing is saved until you confirm, and nothing you say can confirm for you."
        action={
          <div className="flex flex-col gap-1.5">
            <p className="text-[0.74rem] text-paper/60">
              {n} of {ready.length} selected
            </p>
            <Button onClick={confirm} disabled={n === 0} className="h-11 w-full" data-testid="lumen-echo-confirm">
              {n === 0 ? "Select a change to save" : `Confirm and save ${n} ${n === 1 ? "change" : "changes"}`}
            </Button>
          </div>
        }
      />
    );
  }

  return <PracticeLayout meta={meta} titleId={titleId} onClose={close} onRestart={restart} stage={stageView} rail={rail} view={stage} />;
}

function RailText({ id, step, title, text, action }: { id: string; step: string; title: string; text: string; action?: React.ReactNode }) {
  return (
    <>
      <div className="min-h-0 flex-1">
        <p className="text-[0.72rem] font-semibold text-paper/55">{step}</p>
        <h2 id={id} className="mt-1 text-balance font-display text-[1.3rem] font-bold leading-tight tracking-tightest text-paper sm:text-[1.45rem]">
          {title}
        </h2>
        <p className="mt-1.5 text-pretty text-[0.92rem] leading-relaxed text-paper/75">{text}</p>
        {/* On a phone the header's practice notice says this already, and the stage needs the room. */}
        <p className="mt-3 hidden items-center gap-1.5 text-[0.76rem] text-paper/60 sm:flex">
          <Sparkles className="h-3.5 w-3.5 text-accent" aria-hidden /> Echo isn&apos;t opened. Nothing listens, nothing is saved.
        </p>
      </div>
      {action && <div className="mt-3 shrink-0">{action}</div>}
    </>
  );
}
