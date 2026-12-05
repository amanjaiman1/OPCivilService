"use client";

/* ════════════════════════════════════════════════════════════════
   HELP IN THE DEMO
   The interactive demo's bottom sector of the dock's wheel: the same
   place Help & feedback has for a signed-in account, with what the demo
   can safely offer. How DoOrDie works, the walkthroughs that show Echo,
   Focus Mode and Daily Capture on the sample records, and an invitation
   to sign in or create an account.

   Nothing in it talks to the team or the cloud: no feedback form, no
   messages, no counts (the wheel shows none), no request of any kind.
   A visitor of the demo isn't anyone the team could answer, and the
   demo writes nowhere.
   ════════════════════════════════════════════════════════════════ */

import { useCallback, useMemo, useState } from "react";
import { ArrowRight, AudioLines, LogIn, PenSquare, Timer, UserPlus, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { useOptionalWalkthrough } from "@/components/walkthrough/walkthrough-context";
import { leaveDemo } from "@/lib/demo/mode";
import { isCloudConfigured } from "@/lib/supabase";
import type { WalkthroughId } from "@/lib/walkthroughs/types";
import { WhatsNewHelpEntry } from "@/components/discover/entry/gate";
import { HelpContext, type HelpValue } from "./help-context";

const WALKS: { id: WalkthroughId; title: string; body: string; icon: LucideIcon }[] = [
  { id: "daily-capture", title: "Daily Capture", body: "The centre of the dock: a whole day in one form, study, life, goals and habits together.", icon: PenSquare },
  { id: "echo", title: "Echo", body: "The left of the dock: say or type what you did, check each change, then save it with one press.", icon: AudioLines },
  { id: "focus", title: "Focus Mode", body: "The right of the dock: time a study session and add its minutes to your journal when you confirm.", icon: Timer },
];

const BASICS = [
  "DoOrDie keeps the record of your preparation: what you studied, revised and practised, day by day, and how you lived around it.",
  "Everything else reads from that record: subject progress, revision that comes due, goals, habits and the weekly review.",
  "In this demo the records are a sample, and nothing you change is kept. Your own account keeps your records and syncs them across your devices.",
];

/** Where a visitor goes to keep their own records: a full load with the demo switched off, as the demo bar does. */
function go(path: "/signup" | "/login") {
  leaveDemo();
  window.location.assign(path);
}

export function DemoHelp({ children }: { children: React.ReactNode }) {
  const [isOpen, setOpen] = useState(false);
  const walkthrough = useOptionalWalkthrough();
  const open = useCallback(() => setOpen(true), []);
  // No messages in the demo, so nothing is ever unread.
  const value = useMemo<HelpValue>(() => ({ open, isOpen, unseen: 0 }), [open, isOpen]);

  const watch = (id: WalkthroughId) => {
    setOpen(false);
    // After the panel has closed, so the walkthrough opens over the page.
    window.setTimeout(() => walkthrough?.open(id), 0);
  };

  return (
    <HelpContext.Provider value={value}>
      {children}
      <Modal open={isOpen} onClose={() => setOpen(false)} title="Help" description="How DoOrDie works, shown on the sample records." placement="corner" className="sm:max-w-md">
        <div className="space-y-5" data-testid="demo-help">
          <WhatsNewHelpEntry onOpen={() => setOpen(false)} />
          <section aria-labelledby="demo-help-basics" className="space-y-1.5">
            <h3 id="demo-help-basics" className="text-sm font-semibold text-paper">
              How DoOrDie works
            </h3>
            <ul className="space-y-1.5 text-xs leading-relaxed text-paper/70">
              {BASICS.map((t) => (
                <li key={t}>· {t}</li>
              ))}
            </ul>
          </section>

          <section aria-labelledby="demo-help-walks" className="space-y-2">
            <h3 id="demo-help-walks" className="text-sm font-semibold text-paper">
              Show me how it&apos;s done
            </h3>
            <ul className="space-y-2">
              {WALKS.map((w) => (
                <li key={w.id}>
                  <button
                    type="button"
                    onClick={() => watch(w.id)}
                    onPointerEnter={walkthrough?.prepare}
                    onFocus={walkthrough?.prepare}
                    disabled={!walkthrough}
                    className="flex w-full items-start gap-3 rounded-2xl border border-line px-3 py-2.5 text-left transition-colors hover:border-paper/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/45"
                    data-testid={`demo-help-walk-${w.id}`}
                  >
                    <w.icon className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden />
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-semibold text-paper">Show me how {w.title} works</span>
                      <span className="mt-0.5 block text-xs leading-relaxed text-paper/60">{w.body}</span>
                    </span>
                    <ArrowRight className="mt-0.5 h-4 w-4 shrink-0 text-paper/40" aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
            <p className="text-[0.72rem] leading-relaxed text-paper/50">Each one plays on the sample records. Nothing is saved.</p>
          </section>

          <section aria-labelledby="demo-help-account" className="space-y-2 border-t border-line pt-4">
            <h3 id="demo-help-account" className="text-sm font-semibold text-paper">
              Keep your own records
            </h3>
            {isCloudConfigured ? (
              <>
                <p className="text-xs leading-relaxed text-paper/70">
                  With an account, what you record is yours: kept, synced across your devices, and with Help &amp; feedback here to reach the team.
                </p>
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" onClick={() => go("/signup")} data-testid="demo-help-signup">
                    <UserPlus className="h-3.5 w-3.5" aria-hidden /> Create free account
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => go("/login")} data-testid="demo-help-signin">
                    <LogIn className="h-3.5 w-3.5" aria-hidden /> Sign in
                  </Button>
                </div>
              </>
            ) : (
              <p className="text-xs leading-relaxed text-paper/70">This copy of DoOrDie has no accounts: outside the demo, it keeps records in this browser only.</p>
            )}
          </section>
        </div>
      </Modal>
    </HelpContext.Provider>
  );
}
