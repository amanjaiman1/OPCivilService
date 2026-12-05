"use client";

import { useMemo, useState } from "react";
import { ArrowLeft, Lock, Mic, ShieldCheck, Trash2 } from "lucide-react";
import { Panel, Stage, StageHeading } from "@/components/flow/stage";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { LearnButton } from "@/components/walkthrough/walkthrough-button";
import type { EchoController, EchoViewState } from "./controller";
import { echoVoiceOffered } from "./availability";
import { useEchoInternals, useEchoRecords } from "./echo-runtime";
import { ModelSettings } from "./echo-model";
import { echoExamples } from "./examples";
import styles from "./echo.module.css";

/* ════════════════════════════════════════════════════════════════
   PROJECT FLOW — Echo's settings, as a secondary workspace
   Every setting the old view had, in four places: voice and language,
   personal words, privacy and this sitting's permissions, and help.
   The permissions are this sitting's only and start off; they turn
   off again when Echo closes (controller.closed), as before.
   ════════════════════════════════════════════════════════════════ */

const PERMISSIONS = [
  ["health", "Health readings", "Water, sleep, exercise and your other readings. Off until you allow it."],
  ["diary", "Diary", "A diary entry you ask for, shown word for word before it's saved. Echo never reads your diary."],
] as const;

export function EchoSettings({
  state,
  controller,
  onBack,
  onSetUpVoice,
  voiceOffered,
  account = false,
}: {
  state: EchoViewState;
  controller: EchoController;
  onBack: () => void;
  onSetUpVoice: () => void;
  voiceOffered: boolean;
  /** A signed-in account: what saving sends is said, and voice may be off for it rather than for the build. */
  account?: boolean;
}) {
  const { sample } = useEchoInternals();
  // Re-read whenever the account's personal words change.
  useEchoRecords((s) => s.profile.echo?.aliases);
  const words = controller.aliases();
  const [confirmAll, setConfirmAll] = useState(false);
  const subjects = useEchoRecords((s) => s.subjects);
  const books = useEchoRecords((s) => s.books);
  const examples = useMemo(() => echoExamples({ subjects, books }), [subjects, books]);
  return (
    <Stage stageKey="settings" width="regular" testId="echo-settings">
      <div className={styles.settingsHead}>
        <Button variant="subtle" size="sm" onClick={onBack} className="-ml-2" data-testid="echo-settings-back">
          <ArrowLeft className="h-4 w-4" aria-hidden /> Back
        </Button>
      </div>
      <StageHeading align="start" title="Echo settings" lede="Voice, the words Echo has learned for you, privacy and help. Nothing here records anything." />

      <section className={styles.settingsSection} aria-labelledby="echo-set-voice">
        <h4 id="echo-set-voice" className={styles.sectionTitle}>
          <Mic className="h-4 w-4" aria-hidden /> Voice and language
        </h4>
        {voiceOffered ? (
          <ModelSettings engine={state.engine} controller={controller} onSetUp={onSetUpVoice} />
        ) : (
          <Panel className="p-4 text-[0.84rem] text-paper/70">
            {account && echoVoiceOffered() ? "Voice isn't switched on for your account yet." : "Voice isn't offered in this version."} Typing works in English, Hindi or Hinglish.
          </Panel>
        )}
      </section>

      <section className={styles.settingsSection} aria-labelledby="echo-set-words" data-testid="echo-personal-words">
        <h4 id="echo-set-words" className={styles.sectionTitle}>
          Personal words
        </h4>
        {words.length === 0 ? (
          <p className="text-[0.84rem] leading-relaxed text-paper/60">
            None yet. When you pick one of your records for a name Echo didn&apos;t know, it can remember the name for this account, so it understands you next time.
          </p>
        ) : (
          <>
            <ul className="space-y-2">
              {words.map((w) => (
                <li key={w.id}>
                  <Panel className="flex items-center justify-between gap-3 px-4 py-2.5">
                    <span className="min-w-0 text-[0.86rem] text-paper">
                      “{w.phrase}” <span className="text-paper/55">means</span> {w.label}
                    </span>
                    <Button size="sm" variant="subtle" onClick={() => controller.removeAlias(w.id)} aria-label={`Remove “${w.phrase}”`}>
                      <Trash2 className="h-4 w-4" aria-hidden /> Remove
                    </Button>
                  </Panel>
                </li>
              ))}
            </ul>
            {confirmAll ? (
              <div className="mt-2 flex flex-wrap items-center gap-2 text-[0.82rem]" role="group" aria-label="Remove every personal word">
                <span className="text-paper/75">Remove every personal word for this account?</span>
                <Button
                  size="sm"
                  variant="danger"
                  onClick={() => {
                    controller.removeAlias(null);
                    setConfirmAll(false);
                  }}
                  data-testid="echo-words-reset-confirm"
                >
                  Remove all
                </Button>
                <Button size="sm" variant="subtle" onClick={() => setConfirmAll(false)}>
                  Keep them
                </Button>
              </div>
            ) : (
              <Button size="sm" variant="outline" className="mt-2" onClick={() => setConfirmAll(true)} data-testid="echo-words-reset">
                Reset personal words
              </Button>
            )}
          </>
        )}
      </section>

      <section className={styles.settingsSection} aria-labelledby="echo-set-privacy">
        <h4 id="echo-set-privacy" className={styles.sectionTitle}>
          <Lock className="h-4 w-4" aria-hidden /> Privacy and permissions
        </h4>
        <p className="text-[0.8rem] text-paper/60">Allowed for this sitting only. Each turns off again when Echo closes, and Echo asks when a change needs one.</p>
        <div className="mt-2 grid gap-2">
          {PERMISSIONS.map(([k, label, body]) => (
            <Panel key={k} className="flex items-start justify-between gap-3 p-4">
              <div className="min-w-0">
                <p className="text-[0.88rem] font-semibold text-paper" id={`echo-perm-${k}`}>
                  {label}
                </p>
                <p className="mt-0.5 text-[0.78rem] leading-relaxed text-paper/60">{body} Turns off again when Echo closes.</p>
              </div>
              <Switch checked={state.permissions[k]} onChange={(on) => void controller.setPermission(k, on)} label={`Allow ${label.toLowerCase()} for this sitting`} describedBy={`echo-perm-${k}`} />
            </Panel>
          ))}
        </div>
        <ul className={styles.factList}>
          <li>
            <ShieldCheck className="h-4 w-4 shrink-0 text-accent" aria-hidden /> Speech is recognised in this browser by an open model. No recording, transcript or proposal is sent anywhere, and no paid service is used.
          </li>
          <li>
            <ShieldCheck className="h-4 w-4 shrink-0 text-accent" aria-hidden /> Audio is held in memory only while recording, and dropped as soon as it&apos;s written out. It&apos;s never stored.
          </li>
          <li>
            <ShieldCheck className="h-4 w-4 shrink-0 text-accent" aria-hidden /> The words and what Echo proposes stay in this tab&apos;s memory, and are gone when you sign out or reload.
          </li>
          <li>
            <ShieldCheck className="h-4 w-4 shrink-0 text-accent" aria-hidden /> The microphone is on only while the orb is lit. Closing Echo, opening another page, or hiding the page turns it off.
          </li>
          {account && (
            <li data-testid="echo-account-privacy">
              <ShieldCheck className="h-4 w-4 shrink-0 text-accent" aria-hidden /> When you confirm, the changes go to your account like any edit you make in the app, with a receipt of ids so a retry never saves them twice. Your words don&apos;t go with them.
            </li>
          )}
        </ul>
      </section>

      <section className={styles.settingsSection} aria-labelledby="echo-set-help">
        <h4 id="echo-set-help" className={styles.sectionTitle}>
          Help
        </h4>
        <Panel className="grid gap-3 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-[0.84rem] text-paper/75">A short lesson on example records, then try it yourself. Nothing listens and nothing is saved.</p>
            {!sample && <LearnButton id="echo" label="Show me how Echo works" />}
          </div>
          {examples.length > 0 && (
            <div>
              <p className="text-[0.78rem] font-semibold text-paper/70">Things Echo understands, from your own records</p>
              <ul className="mt-1 space-y-0.5 text-[0.8rem] text-paper/65">
                {examples.map((x) => (
                  <li key={x}>“{x}”</li>
                ))}
              </ul>
            </div>
          )}
          <div>
            <p className="text-[0.78rem] font-semibold text-paper/70">Good to know</p>
            <ul className="mt-1 space-y-0.5 text-[0.8rem] text-paper/65">
              <li>Voice understands English. Hindi and Hinglish work when typed.</li>
              <li>A recording stops by itself at two minutes; say more in a second go.</li>
              <li>Echo never deletes or clears records, and changes one thing at a time.</li>
              <li>A review is good for fifteen minutes; after that it&apos;s worked out again before saving.</li>
            </ul>
          </div>
        </Panel>
      </section>
    </Stage>
  );
}
