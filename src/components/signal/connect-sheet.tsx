"use client";

import { useState } from "react";
import { BellRing, Check, Share, ShieldCheck } from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { useNotificationPermission } from "@/components/notifications/use-notifications";
import { usePushSubscription } from "@/lib/push";
import { useChronicle } from "@/lib/store";
import { IOS_INSTALL_GUIDE, deniedGuide, type ConnectState, type Guide } from "@/lib/signal/connect";
import { useSignal } from "./signal-provider";

/* ════════════════════════════════════════════════════════════════
   SIGNAL CONNECT — the invitation
   Asked rarely (lib/signal/connect.ts decides when), in plain words,
   with a real choice: "Maybe later" asks again in a few days, "Don't
   ask again" never does. The browser's own prompt appears only after
   the student chooses to enable, so its one chance isn't spent on
   someone who hasn't decided.
   ════════════════════════════════════════════════════════════════ */

const BENEFITS = ["Never miss important deadlines.", "Stay consistent with your preparation.", "Receive reminders at the right time."];

type Phase = "invite" | "working" | "connected" | "denied" | "failed";

export function ConnectSheet({
  open,
  state,
  platform,
  standalone,
  onLater,
  onDecline,
  onDone,
}: {
  open: boolean;
  state: ConnectState;
  platform: string | null;
  standalone: boolean;
  /** "Maybe later", or closed without choosing. */
  onLater: () => void;
  /** "Don't ask again". */
  onDecline: () => void;
  /** Connected, or the student finished reading the guidance. */
  onDone: () => void;
}) {
  const [phase, setPhase] = useState<Phase>("invite");
  const { request } = useNotificationPermission();
  const push = usePushSubscription();
  const update = useChronicle((s) => s.updateNotifySettings);
  const signal = useSignal();

  const enable = async () => {
    setPhase("working");
    const answer = await request();
    if (answer === "granted") {
      const ok = await push.enable();
      if (ok) {
        update({ deliver: true });
        signal?.setDisconnected(false);
      }
      setPhase(ok ? "connected" : "failed");
    } else if (answer === "denied") {
      setPhase("denied");
    } else {
      // The prompt was closed without an answer: nothing changed, the choice is still theirs.
      setPhase("invite");
    }
  };

  const install = state === "install";
  return (
    <Modal open={open} onClose={phase === "connected" ? onDone : onLater} ariaLabel="Stay connected to your preparation" className="sm:max-w-[27rem]">
      <div className="flex flex-col items-center text-center" data-signal-connect={install ? "install" : phase}>
        <ConnectArt connected={phase === "connected"} />
        {phase === "connected" ? (
          <>
            <h2 className="mt-5 font-display text-xl font-semibold tracking-snugg text-paper">You&apos;re connected.</h2>
            <p className="mt-2 max-w-[22rem] text-sm leading-relaxed text-paper/65">
              This device will hear from DoOrDie only when something is genuinely due. Change how often in Settings → Notifications.
            </p>
            <Button className="mt-6 w-full" onClick={onDone}>
              Done
            </Button>
          </>
        ) : phase === "denied" ? (
          <>
            <h2 className="mt-5 font-display text-xl font-semibold tracking-snugg text-paper">Notifications are blocked here</h2>
            <p className="mt-2 max-w-[22rem] text-sm leading-relaxed text-paper/65">
              Your browser said no for this site. Only its settings can change that; reminders keep appearing inside the app meanwhile.
            </p>
            <GuideSteps guide={deniedGuide(platform, standalone)} />
            <Button className="mt-6 w-full" variant="outline" onClick={onDone}>
              Got it
            </Button>
          </>
        ) : (
          <>
            <h2 className="mt-5 font-display text-[1.35rem] font-semibold leading-tight tracking-snugg text-paper">Stay connected to your preparation.</h2>
            <p className="mt-2 max-w-[22rem] text-sm leading-relaxed text-paper/65">
              Get helpful reminders about your goals, study plans and daily progress — even when DoOrDie is closed.
            </p>
            {install ? (
              <GuideSteps guide={IOS_INSTALL_GUIDE} icon={Share} />
            ) : (
              <ul className="mt-5 w-full space-y-2 text-left">
                {BENEFITS.map((b) => (
                  <li key={b} className="flex items-center gap-2.5 rounded-2xl border border-line bg-paper/[0.03] px-3.5 py-2.5 text-sm text-paper">
                    <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-accent/[0.14] text-accent">
                      <Check className="h-3.5 w-3.5" aria-hidden />
                    </span>
                    {b}
                  </li>
                ))}
              </ul>
            )}
            {phase === "failed" && (
              <p role="alert" className="mt-4 text-xs leading-relaxed text-warning">
                This device couldn&apos;t be connected just now. Check the connection and try again, or later from Settings.
              </p>
            )}
            <div className="mt-6 flex w-full flex-col gap-2">
              {!install && (
                <Button onClick={() => void enable()} busy={phase === "working"} disabled={phase === "working"} className="w-full">
                  <BellRing className="h-4 w-4" aria-hidden />
                  Enable smart notifications
                </Button>
              )}
              <Button variant="ghost" onClick={onLater} disabled={phase === "working"} className="w-full">
                Maybe later
              </Button>
            </div>
            <p className="mt-4 flex items-center gap-1.5 text-xs text-paper/50">
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden />
              You&apos;re always in control.
            </p>
            <button
              type="button"
              onClick={onDecline}
              className="mt-2 text-[0.72rem] font-medium text-paper/40 underline-offset-4 transition-colors hover:text-paper/70 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/45"
            >
              Don&apos;t ask again
            </button>
          </>
        )}
      </div>
    </Modal>
  );
}

function GuideSteps({ guide, icon: Icon }: { guide: Guide; icon?: typeof Share }) {
  return (
    <div className="mt-5 w-full rounded-2xl border border-line bg-paper/[0.03] p-4 text-left">
      <p className="flex items-center gap-2 text-sm font-semibold text-paper">
        {Icon && <Icon className="h-4 w-4 text-accent" aria-hidden />}
        {guide.title}
      </p>
      <ol className="mt-2.5 space-y-2">
        {guide.steps.map((step, i) => (
          <li key={step} className="flex gap-2.5 text-xs leading-relaxed text-paper/70">
            <span className="tabular grid h-5 w-5 shrink-0 place-items-center rounded-full bg-accent/[0.14] text-[0.65rem] font-bold text-accent">{i + 1}</span>
            {step}
          </li>
        ))}
      </ol>
      {guide.note && <p className="mt-3 text-[0.7rem] leading-relaxed text-paper/45">{guide.note}</p>}
    </div>
  );
}

/** A phone with a notification arriving: drawn from the theme's own colours, so it suits every look. */
function ConnectArt({ connected }: { connected: boolean }) {
  return (
    <svg viewBox="0 0 160 112" className="h-28 w-40" role="img" aria-label={connected ? "A phone with notifications on" : "A phone receiving a reminder"}>
      <defs>
        <radialGradient id="signal-glow" cx="50%" cy="45%" r="55%">
          <stop offset="0%" className="[stop-color:rgb(var(--accent))]" stopOpacity="0.28" />
          <stop offset="100%" className="[stop-color:rgb(var(--accent))]" stopOpacity="0" />
        </radialGradient>
      </defs>
      <ellipse cx="80" cy="56" rx="78" ry="54" fill="url(#signal-glow)" />
      <rect x="52" y="8" width="56" height="98" rx="13" className="fill-card stroke-paper/25" strokeWidth="2" />
      <rect x="70" y="13" width="20" height="4" rx="2" className="fill-paper/20" />
      <rect x="58" y="30" width="44" height="22" rx="7" className="fill-accent/15 stroke-accent/50" strokeWidth="1.5" />
      <circle cx="66" cy="41" r="4" className="fill-accent" />
      <rect x="73" y="36" width="23" height="3.5" rx="1.75" className="fill-paper/60" />
      <rect x="73" y="42.5" width="16" height="3" rx="1.5" className="fill-paper/30" />
      <rect x="58" y="58" width="44" height="6" rx="3" className="fill-paper/10" />
      <rect x="58" y="68" width="34" height="6" rx="3" className="fill-paper/10" />
      {connected ? (
        <g>
          <circle cx="118" cy="24" r="12" className="fill-positive" />
          <path d="M112.5 24.5l4 4 7.5-8" fill="none" className="stroke-ink" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
        </g>
      ) : (
        <g className="text-accent">
          <path d="M116 14c5 3 8 8 8 14" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" opacity="0.7" />
          <path d="M121 8c7 4 11 11 11 20" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" opacity="0.4" />
        </g>
      )}
    </svg>
  );
}
