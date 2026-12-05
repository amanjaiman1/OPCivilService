"use client";

import { useState } from "react";
import { Check, Layers, MoonStar, Sparkles, TrendingDown, X } from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import type { UpgradeOffer } from "@/lib/signal/upgrade";

/* ════════════════════════════════════════════════════════════════
   SIGNAL — the invitation to Smart mode
   For an account still on its earlier settings (lib/signal/upgrade.ts
   decides when). What they have now beside what Smart does, three
   promises that hold, and a real choice: switch, keep what they have
   (for good, on every device), or not now. Nothing changes until they
   tap "Switch to Smart mode".
   ════════════════════════════════════════════════════════════════ */

const PROMISES = [
  { icon: MoonStar, text: "Quiet hours and Focus sessions are always respected." },
  { icon: Layers, text: "Several things due at once arrive together, as one." },
  { icon: TrendingDown, text: "A reminder you keep ignoring comes less often, never more." },
] as const;

type Phase = "offer" | "switched";

export function UpgradeSheet({
  open,
  offer,
  onSwitch,
  onKeep,
  onLater,
  onDone,
}: {
  open: boolean;
  offer: UpgradeOffer;
  /** "Switch to Smart mode": writes the choice. */
  onSwitch: () => void;
  /** "Keep my daily summary": an answer, kept. */
  onKeep: () => void;
  /** "Not now", or closed without choosing. */
  onLater: () => void;
  /** Closed after switching. */
  onDone: () => void;
}) {
  const [phase, setPhase] = useState<Phase>("offer");
  const switched = phase === "switched";

  return (
    <Modal open={open} onClose={switched ? onDone : onLater} ariaLabel={switched ? "You're on Smart mode" : "Meet Smart notifications"} className="sm:max-w-[28rem]">
      <div className="relative flex flex-col items-center text-center" data-signal-upgrade={phase}>
        {!switched && (
          <button
            type="button"
            onClick={onLater}
            aria-label="Close"
            className="lg-clear absolute -right-1 -top-1 grid h-10 w-10 place-items-center rounded-full text-paper/45 transition-colors hover:bg-paper/[0.06] hover:text-paper focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/45"
          >
            <X className="h-4 w-4" aria-hidden />
          </button>
        )}
        <RhythmArt switched={switched} summary={offer.summary} />
        {switched ? (
          <>
            <h2 className="mt-4 font-display text-xl font-semibold tracking-snugg text-paper">You&apos;re on Smart mode.</h2>
            <p className="mt-2 max-w-[22rem] text-sm leading-relaxed text-paper/65">
              Up to five a day, each one when something is genuinely due. Your quiet hours and everything you muted stay as they were. Change it any time in Settings → Notifications.
            </p>
            <Button className="mt-6 w-full" onClick={onDone}>
              Done
            </Button>
          </>
        ) : (
          <>
            <p className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-accent/[0.12] px-2.5 py-1 text-[0.68rem] font-semibold uppercase tracking-[0.08em] text-accent">
              <Sparkles className="h-3 w-3" aria-hidden /> New in DoOrDie
            </p>
            <h2 className="mt-3 font-display text-[1.4rem] font-semibold leading-tight tracking-snugg text-paper">Meet Smart notifications.</h2>
            <p className="mt-2 max-w-[23rem] text-sm leading-relaxed text-paper/65">
              {offer.summary
                ? "Instead of one summary in the morning, each thing when it matters: revisions in the morning, your day's log in the evening."
                : "Timed to your day: revisions in the morning, your day's log in the evening, and grouped when several are due."}
            </p>

            <dl className="mt-5 w-full overflow-hidden rounded-2xl border border-line text-left">
              <div className="flex items-baseline gap-3 bg-paper/[0.03] px-4 py-3">
                <dt className="w-12 shrink-0 text-[0.66rem] font-semibold uppercase tracking-[0.08em] text-paper/45">Now</dt>
                <dd className="text-sm text-paper/75" data-upgrade-now>
                  {offer.now}
                </dd>
              </div>
              <div className="flex items-baseline gap-3 border-t border-line bg-accent/[0.08] px-4 py-3">
                <dt className="w-12 shrink-0 text-[0.66rem] font-semibold uppercase tracking-[0.08em] text-accent">Smart</dt>
                <dd className="text-sm font-medium text-paper">{offer.smart}</dd>
              </div>
            </dl>

            <ul className="mt-4 w-full space-y-2 text-left">
              {PROMISES.map(({ icon: Icon, text }) => (
                <li key={text} className="flex items-start gap-2.5 text-[0.82rem] leading-relaxed text-paper/75">
                  <span className="mt-px grid h-6 w-6 shrink-0 place-items-center rounded-full bg-accent/[0.14] text-accent">
                    <Icon className="h-3.5 w-3.5" aria-hidden />
                  </span>
                  {text}
                </li>
              ))}
            </ul>

            <div className="mt-6 flex w-full flex-col gap-2">
              <Button
                className="w-full"
                onClick={() => {
                  onSwitch();
                  setPhase("switched");
                }}
              >
                <Check className="h-4 w-4" aria-hidden />
                Switch to Smart mode
              </Button>
              <Button variant="outline" className="w-full" onClick={onKeep}>
                {offer.keep}
              </Button>
              <button
                type="button"
                onClick={onLater}
                className="mx-auto mt-1 rounded-full px-3 py-1.5 text-xs font-medium text-paper/50 transition-colors hover:text-paper focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/45"
              >
                Not now
              </button>
            </div>
            <p className="mt-3 max-w-[22rem] text-[0.72rem] leading-relaxed text-paper/45">
              Nothing changes unless you choose. You can switch back any time in Settings → Notifications.
            </p>
          </>
        )}
      </div>
    </Modal>
  );
}

/* The day as a line from morning to night: today's single summary on top, Smart's five moments below. */
const DAY_START = 6;
const DAY_END = 23;
const x = (hour: number) => 34 + ((hour - DAY_START) / (DAY_END - DAY_START)) * 172;
const SMART_AT = [7.5, 11, 15, 18.5, 21];

function RhythmArt({ switched, summary }: { switched: boolean; summary: boolean }) {
  return (
    <svg
      viewBox="0 0 240 108"
      className="h-[6.75rem] w-[15rem]"
      role="img"
      aria-label={summary ? "Your day: one summary in the morning now, or up to five well-timed reminders with Smart" : "Your day with Smart: up to five well-timed reminders"}
    >
      <defs>
        <radialGradient id="signal-upgrade-glow" cx="50%" cy="62%" r="60%">
          <stop offset="0%" className="[stop-color:rgb(var(--accent))]" stopOpacity="0.24" />
          <stop offset="100%" className="[stop-color:rgb(var(--accent))]" stopOpacity="0" />
        </radialGradient>
      </defs>
      <ellipse cx="120" cy="60" rx="118" ry="48" fill="url(#signal-upgrade-glow)" />

      {/* Morning on the left, night on the right. */}
      <g className="text-paper/35">
        <circle cx="36" cy="12" r="3.6" fill="currentColor" />
        {[0, 60, 120, 180, 240, 300].map((a) => (
          <line
            key={a}
            x1={36 + 6 * Math.cos((a * Math.PI) / 180)}
            y1={12 + 6 * Math.sin((a * Math.PI) / 180)}
            x2={36 + 8 * Math.cos((a * Math.PI) / 180)}
            y2={12 + 8 * Math.sin((a * Math.PI) / 180)}
            stroke="currentColor"
            strokeWidth="1.4"
            strokeLinecap="round"
          />
        ))}
        <path d="M204 6.5a6 6 0 1 0 5.5 8.2 4.6 4.6 0 0 1-5.5-8.2z" fill="currentColor" />
      </g>

      {/* Now: one summary (or the earlier "most a day", whenever). */}
      <g opacity={switched ? 0.35 : 1}>
        <text x="30" y="35" className="fill-paper/45" fontSize="7.5" fontWeight="600" letterSpacing="0.8">
          NOW
        </text>
        <rect x="30" y="40" width="180" height="12" rx="6" className="fill-paper/10" />
        {summary ? (
          <g>
            <circle cx={x(7)} cy="46" r="8" className="fill-paper/20" />
            <circle cx={x(7)} cy="46" r="4.5" className="fill-paper/60" />
          </g>
        ) : (
          [8, 12, 16, 20].map((h) => <circle key={h} cx={x(h)} cy="46" r="3.5" className="fill-paper/45" />)
        )}
      </g>

      {/* Smart: five moments, each used only when something is due. */}
      <g>
        <text x="30" y="75" className="fill-accent" fontSize="7.5" fontWeight="700" letterSpacing="0.8">
          SMART
        </text>
        <rect x="30" y="80" width="180" height="12" rx="6" className="fill-accent/15" />
        {SMART_AT.map((h) => (
          <g key={h}>
            <circle cx={x(h)} cy="86" r="8" className="fill-accent/20" />
            <circle cx={x(h)} cy="86" r="4.5" className="fill-accent" />
          </g>
        ))}
      </g>

      {switched && (
        <g>
          <circle cx="202" cy="71" r="9" className="fill-positive" />
          <path d="M197.8 71.4l3 3 5.4-6" fill="none" className="stroke-ink" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </g>
      )}
    </svg>
  );
}
