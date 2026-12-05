"use client";

/* ════════════════════════════════════════════════════════════════
   SIGNAL CONNECT — the dashboard's card
   A compact card at the top of the dashboard for a device that isn't
   connected yet, once the account has something worth being reminded
   of (lib/signal/connect.ts, connectCardDue). It sits in the page,
   blocks nothing, and asks the browser for permission only when "Turn
   on" is tapped. "Not now" waits as the invitation's "Maybe later" does
   (3 days, then 7, 14 and 30, on this device); "Don't show again" is
   for good, on every device. While it is on screen, the invitation
   sheet doesn't also ask (signal-live.tsx).

   Built from the theme's own surfaces and accent, like the team's
   banner above it, so it suits every look.
   ════════════════════════════════════════════════════════════════ */

import { useMemo, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { AlertTriangle, BellRing, CheckCircle2, RefreshCw, Share } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useNotificationPermission } from "@/components/notifications/use-notifications";
import { detectPlatform, isPushConfigured, isPushSupported, usePushSubscription } from "@/lib/push";
import { isStandalone } from "@/lib/pwa";
import { isCloudConfigured } from "@/lib/supabase";
import { useChronicle } from "@/lib/store";
import { cn } from "@/lib/utils";
import { connectCardDue, connectState, hasUsefulRecord, laterUntil } from "@/lib/signal/connect";
import { signalSettings } from "@/lib/signal/settings";
import { ConnectSheet } from "./connect-sheet";
import { useSignal, type SignalValue } from "./signal-provider";

/** The one page the card appears on. */
export const CONNECT_CARD_PATH = "/dashboard";

type Phase = "idle" | "working" | "connected" | "denied" | "failed";

export function ConnectCard() {
  const signal = useSignal();
  const pathname = usePathname();
  if (!signal?.enabled || pathname !== CONNECT_CARD_PATH) return null;
  return <CardHost signal={signal} />;
}

function CardHost({ signal }: { signal: SignalValue }) {
  const notify = useChronicle((s) => s.notify);
  const update = useChronicle((s) => s.updateNotifySettings);
  const useful = useChronicle((s) => hasUsefulRecord(s));
  const { permission, request } = useNotificationPermission();
  const push = usePushSubscription();
  const platform = useMemo(() => detectPlatform(), []);
  const standalone = useMemo(() => isStandalone(), []);
  const settings = useMemo(() => signalSettings(notify), [notify]);
  const [phase, setPhase] = useState<Phase>("idle");
  const [guide, setGuide] = useState(false);

  const state = connectState({ configured: isPushConfigured, cloud: isCloudConfigured, supported: isPushSupported(), platform, standalone, permission, subscribed: push.subscribed });
  const due =
    push.subscribed !== null &&
    connectCardDue({
      state,
      enabled: settings.enabled,
      declined: notify?.inviteDeclined === true,
      invite: signal.local.invite,
      now: Date.now(),
      useful,
      deliver: settings.deliver,
      disconnected: signal.local.disconnectedAt !== null,
    });
  // After a tap it stays to say how it went, until dismissed.
  const shown = due || phase !== "idle";

  /** Only here does the browser get asked, from the tap itself. */
  const turnOn = async () => {
    setPhase("working");
    const answer = permission === "granted" ? "granted" : await request();
    if (answer === "granted") {
      const ok = await push.enable(state === "repair" ? { renew: true } : undefined);
      if (ok) {
        update({ deliver: true });
        signal.setDisconnected(false);
      }
      setPhase(ok ? "connected" : "failed");
    } else if (answer === "denied") {
      setPhase("denied");
    } else {
      // The prompt was closed without an answer: nothing changed, the choice is still theirs.
      setPhase("idle");
    }
  };
  const notNow = () => {
    signal.setInvite(laterUntil(signal.local.invite, Date.now()));
    setPhase("idle");
  };
  const never = () => {
    update({ inviteDeclined: true });
    setPhase("idle");
  };
  const done = () => setPhase("idle");

  const words =
    phase === "connected"
      ? { title: "Notifications are on for this device", body: "DoOrDie will only interrupt when something is due. Change how often in Settings → Notifications." }
      : phase === "denied"
        ? { title: "Notifications are blocked here", body: "Your browser said no for this site. Only its settings can change that; reminders keep appearing in the app meanwhile." }
        : phase === "failed"
          ? { title: "This device couldn't be connected", body: "Check the connection and try again, or later from Settings → Notifications." }
          : state === "install"
            ? { title: "Get reminders on your iPhone", body: "Add DoOrDie to your Home Screen first: Apple allows notifications only for apps there." }
            : state === "repair"
              ? { title: "Reconnect this device", body: "Notifications are allowed here, but this device isn't registered any more. Reconnecting takes a moment." }
              : {
                  title: "Get reminders on this device",
                  body: `Revisions, goals and your plan, when they're due, even with DoOrDie closed. ${settings.summary ? "One summary a day" : `Up to ${settings.budget} a day`}, never in quiet hours.`,
                };
  const Icon = phase === "connected" ? CheckCircle2 : phase === "denied" || phase === "failed" ? AlertTriangle : state === "install" ? Share : state === "repair" ? RefreshCw : BellRing;
  const tone = phase === "connected" ? "bg-positive/10 text-positive" : phase === "denied" || phase === "failed" ? "bg-warning/10 text-warning" : "bg-accent/[0.12] text-accent";
  const working = phase === "working" || push.busy;

  return (
    <>
      <AnimatePresence initial={false}>
        {shown && (
          <motion.section
            key="signal-connect-card"
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, height: 0, marginBottom: 0 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            aria-label="Notifications on this device"
            data-signal-connect-card={phase === "idle" || phase === "working" ? state : phase}
            className="mb-4 overflow-hidden rounded-2xl border border-line bg-card shadow-soft lg:mb-6"
          >
            <div className="flex flex-col gap-3 px-3.5 py-3 sm:flex-row sm:items-center sm:gap-4 sm:px-4">
              <div className="flex min-w-0 flex-1 items-start gap-3">
                <span className={cn("grid h-9 w-9 shrink-0 place-items-center rounded-xl", tone)}>
                  <Icon className="h-4 w-4" aria-hidden />
                </span>
                <div className="min-w-0" aria-live="polite">
                  <p className="text-sm font-semibold text-paper">{words.title}</p>
                  <p className="mt-0.5 text-pretty text-xs leading-relaxed text-paper/60">{words.body}</p>
                </div>
              </div>
              <div className="flex shrink-0 flex-wrap items-center gap-1.5 pl-12 sm:pl-0">
                {phase === "connected" ? (
                  <Button size="sm" variant="outline" onClick={done}>
                    Done
                  </Button>
                ) : phase === "denied" ? (
                  <>
                    <Link href="/settings#notifications" onClick={done} className="inline-flex h-9 items-center rounded-full bg-accent px-3.5 text-xs font-semibold text-accent-fg shadow-accent">
                      How to allow them
                    </Link>
                    <Button size="sm" variant="ghost" onClick={done}>
                      Done
                    </Button>
                  </>
                ) : (
                  <>
                    {state === "install" ? (
                      <Button size="sm" onClick={() => setGuide(true)}>
                        Show me how
                      </Button>
                    ) : (
                      <Button size="sm" onClick={() => void turnOn()} busy={working} disabled={working}>
                        {phase === "failed" ? "Try again" : state === "repair" ? "Reconnect" : "Turn on"}
                      </Button>
                    )}
                    <Button size="sm" variant="ghost" onClick={notNow} disabled={working}>
                      Not now
                    </Button>
                    <button
                      type="button"
                      onClick={never}
                      disabled={working}
                      className="rounded-full px-2 py-1.5 text-[0.72rem] font-medium text-paper/45 underline-offset-4 transition-colors hover:text-paper/75 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/45 disabled:opacity-50"
                    >
                      Don&apos;t show again
                    </button>
                  </>
                )}
              </div>
            </div>
          </motion.section>
        )}
      </AnimatePresence>
      {guide && (
        <ConnectSheet
          open
          state="install"
          platform={platform}
          standalone={standalone}
          onLater={() => setGuide(false)}
          onDecline={() => {
            setGuide(false);
            never();
          }}
          onDone={() => setGuide(false)}
        />
      )}
    </>
  );
}
