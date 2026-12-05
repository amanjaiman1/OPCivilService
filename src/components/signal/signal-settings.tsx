"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { AlertTriangle, BellRing, Check, CheckCircle2, ChevronDown, CircleSlash, Info, Laptop, RefreshCw, Smartphone, Sparkles, XCircle } from "lucide-react";
import { useChronicle } from "@/lib/store";
import { cn } from "@/lib/utils";
import { CATEGORY_LABEL, RULES, type Category, type NotifySettings, type RuleId } from "@/lib/notifications";
import { useNotificationPermission } from "@/components/notifications/use-notifications";
import { useAccount } from "@/components/account/account-session";
import { Switch } from "@/components/ui/switch";
import { ThreeBody } from "@/components/ui/loaders";
import { confirmTestPush, detectPlatform, isPushConfigured, isPushSupported, sendTestPush, usePushSubscription } from "@/lib/push";
import { isStandalone } from "@/lib/pwa";
import { isCloudConfigured } from "@/lib/supabase";
import { PERSONALITIES, PERSONALITY_IDS, type Personality } from "@/lib/signal/personality";
import { choosePersonality, signalSettings } from "@/lib/signal/settings";
import { IOS_INSTALL_GUIDE, connectState, deniedGuide, notArrivedChecks, platformLabel, type Guide } from "@/lib/signal/connect";
import { diagnose, failureWords, firstFix, type Check as GuardCheck, type MyDevice } from "@/lib/signal/guard";
import { endpointHash, fetchDevices, forgetDevice } from "@/lib/signal/client";
import { upgradeOffer } from "@/lib/signal/upgrade";
import { useSignal } from "./signal-provider";

/* ════════════════════════════════════════════════════════════════
   SIGNAL — Settings → Notifications
   The few choices most people want, in plain words: notifications on
   or off, this device, how often, banners in the app, quiet hours and
   the lock screen. Everything finer (the evening reminder hour, the
   gap between reminders, each kind of reminder) waits behind "More
   controls". The checks, the test and the list of devices are here too,
   so "why didn't I get it?" has an answer on the same page.
   ════════════════════════════════════════════════════════════════ */

function Row({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 py-3">
      <div className="min-w-0">
        <p className="text-sm text-paper">{title}</p>
        {hint && <p className="mt-0.5 text-xs leading-relaxed text-paper/50">{hint}</p>}
      </div>
      {children}
    </div>
  );
}

function HourSelect({ value, onChange, label }: { value: number; onChange: (v: number) => void; label: string }) {
  return (
    <select
      aria-label={label}
      value={value}
      onChange={(e) => onChange(Number(e.target.value))}
      className="tabular h-9 shrink-0 rounded-full border border-line bg-card px-3 text-xs text-paper focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/45"
    >
      {Array.from({ length: 24 }, (_, h) => (
        <option key={h} value={h}>
          {String(h).padStart(2, "0")}:00
        </option>
      ))}
    </select>
  );
}

function Section({ title, children, className }: { title: string; children: React.ReactNode; className?: string }) {
  return (
    <section className={className}>
      <p className="eyebrow mb-1.5">{title}</p>
      {children}
    </section>
  );
}

const STATUS_ICON = { ok: CheckCircle2, warn: AlertTriangle, fail: XCircle, info: Info } as const;
const STATUS_TONE = { ok: "text-positive", warn: "text-warning", fail: "text-danger", info: "text-paper/45" } as const;

export function SignalSettingsPane({ settings: stored }: { settings: NotifySettings }) {
  const update = useChronicle((s) => s.updateNotifySettings);
  const { mode } = useAccount();
  const s = useMemo(() => signalSettings(stored), [stored]);
  const offer = useMemo(() => upgradeOffer(s), [s]);
  const [more, setMore] = useState(false);

  return (
    <div className="space-y-6" data-signal-settings>
      <div className="rounded-2xl border border-line bg-paper/[0.03] px-4">
        <Row title="Notifications" hint={s.enabled ? "DoOrDie tells you what's due, a few times a day at most." : "Nothing is shown in the app or sent to your devices."}>
          <Switch label="Notifications" checked={s.enabled} onChange={(v) => update({ enabled: v })} />
        </Row>
      </div>

      {s.enabled && (
        <>
          {mode === "cloud" ? <ThisDevice deliver={s.deliver} /> : <p className="text-xs leading-relaxed text-paper/50">Device notifications need a signed-in account. Reminders still appear inside the app.</p>}

          {offer && (
            <div className="flex flex-col gap-3 rounded-2xl border border-accent/30 bg-accent/[0.07] p-4 sm:flex-row sm:items-center" data-signal-legacy>
              <div className="flex min-w-0 flex-1 items-start gap-3">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-accent/[0.14] text-accent">
                  <Sparkles className="h-4 w-4" aria-hidden />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-paper">You&apos;re on your earlier notification settings</p>
                  <p className="mt-0.5 text-xs leading-relaxed text-paper/60">
                    Now: {offer.now.charAt(0).toLowerCase() + offer.now.slice(1)}. Smart mode: {offer.smart.charAt(0).toLowerCase() + offer.smart.slice(1)}. Nothing changes unless you switch.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => update(choosePersonality("smart"))}
                className="ml-12 inline-flex shrink-0 items-center gap-1.5 self-start rounded-full bg-accent px-3.5 py-2 text-xs font-semibold text-accent-fg shadow-accent sm:ml-0 sm:self-center"
              >
                Switch to Smart mode
              </button>
            </div>
          )}

          <Section title="How often">
            <div role="radiogroup" aria-label="How often" className="grid gap-2">
              {PERSONALITY_IDS.map((id) => (
                <PersonalityCard key={id} id={id} selected={!s.summary && s.personality === id} onSelect={() => update(choosePersonality(id))} />
              ))}
            </div>
            <div className="mt-2 divide-y divide-line">
              <Row title="One summary a day instead" hint="A single notification with everything that's due, plus any reminders you set for a time.">
                <Switch label="One summary a day" checked={s.summary} onChange={(v) => update({ summary: v, version: 1 })} />
              </Row>
              {s.summary && (
                <Row title="Summary time">
                  <HourSelect label="Summary hour" value={s.summaryHour} onChange={(v) => update({ digestHour: v })} />
                </Row>
              )}
            </div>
          </Section>

          <Section title="When and where">
            <div className="divide-y divide-line">
              <Row title="Banners in the app" hint="While DoOrDie is open. They never cover a dialog or something you're typing.">
                <Switch label="Banners in the app" checked={s.inApp} onChange={(v) => update({ inApp: v })} />
              </Row>
              <Row title="Quiet hours" hint="Nothing interrupts in this window. The bell still fills up.">
                <div className="flex shrink-0 items-center gap-1.5">
                  <HourSelect label="Quiet from" value={s.quietFrom} onChange={(v) => update({ quietFrom: v })} />
                  <span className="text-xs text-paper/40">to</span>
                  <HourSelect label="Quiet to" value={s.quietTo} onChange={(v) => update({ quietTo: v })} />
                </div>
              </Row>
              <Row title="Details on the lock screen" hint="Off: a notification says what kind of thing is waiting, never a goal's or habit's name. Health and your diary stay private either way.">
                <Switch label="Details on the lock screen" checked={s.details} onChange={(v) => update({ details: v })} />
              </Row>
            </div>
          </Section>

          <div>
            <button
              type="button"
              onClick={() => setMore((m) => !m)}
              aria-expanded={more}
              className="flex w-full items-center justify-between rounded-2xl border border-line px-4 py-3 text-left text-sm font-medium text-paper transition-colors hover:bg-paper/[0.04]"
            >
              More controls
              <ChevronDown className={cn("h-4 w-4 text-paper/50 transition-transform", more && "rotate-180")} aria-hidden />
            </button>
            {more && <MoreControls settings={stored} />}
          </div>
        </>
      )}
    </div>
  );
}

function PersonalityCard({ id, selected, onSelect }: { id: Personality; selected: boolean; onSelect: () => void }) {
  const p = PERSONALITIES[id];
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={onSelect}
      className={cn(
        "flex items-start gap-3 rounded-2xl border px-3.5 py-3 text-left transition-colors",
        selected ? "border-accent/50 bg-accent/10" : "border-line hover:bg-paper/[0.04]",
      )}
    >
      <span className={cn("mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full border", selected ? "border-accent bg-accent text-accent-fg" : "border-paper/30")} aria-hidden>
        {selected && <Check className="h-3 w-3" />}
      </span>
      <span className="min-w-0">
        <span className="flex items-center gap-2 text-sm font-semibold text-paper">
          {p.label}
          {id === "smart" && <span className="rounded-full bg-accent/[0.14] px-2 py-0.5 text-[0.62rem] font-semibold text-accent">Recommended</span>}
          <span className="tabular text-xs font-normal text-paper/45">up to {p.budget} a day</span>
        </span>
        <span className="mt-0.5 block text-xs leading-relaxed text-paper/55">{p.summary}</span>
      </span>
    </button>
  );
}

function MoreControls({ settings }: { settings: NotifySettings }) {
  const update = useChronicle((s) => s.updateNotifySettings);
  const categories = [...new Set(RULES.map((r) => r.category))];
  const muted = settings.mutedCategories as (Category | "updates")[];
  const toggleCategory = (c: Category | "updates") => update({ mutedCategories: muted.includes(c) ? muted.filter((x) => x !== c) : [...muted, c] });
  const toggleRule = (id: RuleId) => update({ mutedRules: settings.mutedRules.includes(id) ? settings.mutedRules.filter((r) => r !== id) : [...settings.mutedRules, id] });
  return (
    <div className="mt-3 space-y-6">
      <div className="divide-y divide-line">
        <Row title="Evening reminders after" hint="When an unlogged day or open habits become worth mentioning.">
          <HourSelect label="Reminder hour" value={settings.reminderHour} onChange={(v) => update({ reminderHour: v })} />
        </Row>
        <Row title="At least this long between reminders" hint="Something urgent may come sooner, never within 15 minutes.">
          <select
            aria-label="Minimum gap"
            value={settings.minGapMinutes}
            onChange={(e) => update({ minGapMinutes: Number(e.target.value) })}
            className="tabular h-9 shrink-0 rounded-full border border-line bg-card px-3 text-xs text-paper focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/45"
          >
            {[30, 45, 60, 90, 120, 180].map((m) => (
              <option key={m} value={m}>
                {m < 60 ? `${m} min` : `${m / 60} h${m % 60 ? " 30" : ""}`}
              </option>
            ))}
          </select>
        </Row>
      </div>
      <Section title="What to hear about">
        <div className="flex flex-wrap gap-1.5">
          {[...categories, "updates" as const].map((c) => {
            const on = !muted.includes(c);
            return (
              <button
                key={c}
                type="button"
                onClick={() => toggleCategory(c)}
                aria-pressed={on}
                className={cn(
                  "flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors",
                  on ? "border-accent/40 bg-accent/10 text-paper" : "border-line text-paper/40 hover:text-paper/70",
                )}
              >
                {on && <Check className="h-3 w-3 text-accent" aria-hidden />}
                {c === "updates" ? "From the team" : CATEGORY_LABEL[c]}
              </button>
            );
          })}
        </div>
      </Section>
      <Section title="Each kind of reminder">
        <div className="divide-y divide-line">
          {RULES.map((r) => {
            const off = settings.mutedCategories.includes(r.category);
            return (
              <Row key={r.id} title={r.label} hint={r.description}>
                <Switch label={r.label} disabled={off} checked={!off && !settings.mutedRules.includes(r.id)} onChange={() => toggleRule(r.id)} />
              </Row>
            );
          })}
        </div>
      </Section>
    </div>
  );
}

/* ── this device, its checks, and the test ─────────────────────── */

type TestState =
  | { kind: "idle" }
  | { kind: "sending" }
  | { kind: "ask"; key?: string }
  | { kind: "confirmed" }
  | { kind: "not-arrived" }
  | { kind: "error"; message: string };

function ThisDevice({ deliver }: { deliver: boolean }) {
  const settings = useChronicle((st) => st.notify);
  const update = useChronicle((st) => st.updateNotifySettings);
  const signal = useSignal();
  const { permission, request } = useNotificationPermission();
  const push = usePushSubscription();
  const platform = useMemo(() => detectPlatform(), []);
  const standalone = useMemo(() => isStandalone(), []);
  const [devices, setDevices] = useState<MyDevice[] | null>(null);
  const [hash, setHash] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const [test, setTest] = useState<TestState>({ kind: "idle" });

  const load = useCallback(async () => {
    setDevices(await fetchDevices());
    try {
      const reg = await navigator.serviceWorker?.getRegistration();
      const sub = await reg?.pushManager?.getSubscription();
      setHash(sub ? await endpointHash(sub.endpoint) : null);
    } catch {
      setHash(null);
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load, push.subscribed]);

  const input = { configured: isPushConfigured, cloud: isCloudConfigured, supported: isPushSupported(), platform, standalone, permission, subscribed: push.subscribed };
  const checks = diagnose({ ...input, settings: signalSettings(settings), endpointHash: hash, devices, now: new Date() });
  const state = connectState({ ...input, registered: devices && hash ? devices.some((d) => d.endpointHash === hash && !d.retiredAt) : undefined });
  const fix = firstFix(checks);

  /** `renew`: repairing, so a new subscription replaces the one that stopped working. */
  const connect = async (renew = false) => {
    const answer = permission === "granted" ? "granted" : await request();
    if (answer !== "granted") return;
    if (await push.enable({ renew })) {
      update({ deliver: true });
      signal?.setDisconnected(false);
    }
    await load();
  };
  /** On purpose, here: the dashboard won't ask to reconnect it. */
  const disconnect = async () => {
    signal?.setDisconnected(true);
    await push.disable();
    await load();
  };
  const runFix = async () => {
    if (fix === "turn-on") update({ enabled: true });
    else if (fix === "allow-device") update({ deliver: true });
    else if (fix === "connect" || fix === "reconnect") {
      setChecking(true);
      try {
        await connect(fix === "reconnect");
      } finally {
        setChecking(false);
      }
    } else if (fix === "test") void sendTest();
  };
  const sendTest = async () => {
    setTest({ kind: "sending" });
    const r = await sendTestPush("this");
    setTest(r.ok ? { kind: "ask", key: r.key } : { kind: "error", message: r.error });
    void load();
  };

  const guide: Guide | null = state === "install" ? IOS_INSTALL_GUIDE : state === "denied" ? deniedGuide(platform, standalone) : null;
  const headline =
    state === "connected" ? "Connected" : state === "repair" ? "Needs reconnecting" : state === "denied" ? "Blocked in this browser" : state === "install" ? "Add to your Home Screen first" : state === "ask" ? "Not connected" : state === "unsupported" ? "Not supported in this browser" : "Not available";

  return (
    <Section title="This device">
      <div className="rounded-2xl border border-line p-4" data-signal-device={state}>
        <div className="flex items-start gap-3">
          <span className={cn("grid h-9 w-9 shrink-0 place-items-center rounded-xl", state === "connected" ? "bg-positive/10 text-positive" : state === "denied" || state === "repair" ? "bg-warning/10 text-warning" : "bg-paper/[0.06] text-paper/60")}>
            {state === "connected" ? <CheckCircle2 className="h-4 w-4" aria-hidden /> : state === "unsupported" || state === "unavailable" ? <CircleSlash className="h-4 w-4" aria-hidden /> : <BellRing className="h-4 w-4" aria-hidden />}
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-paper">{headline}</p>
            <p className="mt-0.5 text-xs leading-relaxed text-paper/55">
              {state === "connected"
                ? deliver
                  ? "Reminders reach this device even when DoOrDie is closed."
                  : "Connected, but device notifications are switched off below."
                : state === "ask"
                  ? "Turn on notifications here to get reminders when DoOrDie is closed."
                  : state === "repair"
                    ? "This device's registration went missing. Reconnecting fixes it."
                    : state === "unsupported" || state === "unavailable"
                      ? "Reminders still appear inside the app."
                      : "Follow the steps below."}
            </p>
          </div>
        </div>
        {guide && <GuideBox guide={guide} />}
        <div className="mt-3 flex flex-wrap gap-2">
          {(state === "ask" || state === "repair") && (
            <button type="button" onClick={() => void runFix()} disabled={checking || push.busy} className="inline-flex items-center gap-1.5 rounded-full bg-accent px-3.5 py-2 text-xs font-semibold text-accent-fg shadow-accent disabled:opacity-50">
              {(checking || push.busy) && <ThreeBody size="inline" tone="current" />}
              {state === "ask" ? "Enable smart notifications" : "Reconnect this device"}
            </button>
          )}
          {state === "connected" && (
            <button type="button" onClick={() => void sendTest()} disabled={test.kind === "sending"} className="lg-clear inline-flex items-center gap-1.5 rounded-full border border-line px-3.5 py-2 text-xs font-semibold text-paper disabled:opacity-50">
              {test.kind === "sending" && <ThreeBody size="inline" />}
              {test.kind === "sending" ? "Sending…" : "Send a test"}
            </button>
          )}
          {state === "connected" && (
            <button type="button" onClick={() => void disconnect()} disabled={push.busy} className="lg-clear inline-flex items-center rounded-full px-3.5 py-2 text-xs font-semibold text-paper/60 hover:text-paper disabled:opacity-50">
              Disconnect this device
            </button>
          )}
        </div>
        <TestResult state={test} platform={platform} onConfirm={async (key) => setTest((await confirmTestPush(key)) ? { kind: "confirmed" } : { kind: "error", message: "Couldn't save that. Try again." })} onNo={() => setTest({ kind: "not-arrived" })} />
        {state === "connected" && (
          <div className="mt-3 border-t border-line pt-1">
            <Row title="Notifications on my devices" hint="Off pauses them on every device, without disconnecting any.">
              <Switch label="Notifications on my devices" checked={deliver} onChange={(v) => update({ deliver: v })} />
            </Row>
          </div>
        )}
      </div>
      <Checks checks={checks} fix={fix} onFix={() => void runFix()} busy={checking} />
      <Devices devices={devices} thisHash={hash} onForget={async (id) => {
        if (await forgetDevice(id)) await load();
      }} />
    </Section>
  );
}

function GuideBox({ guide }: { guide: Guide }) {
  return (
    <div className="mt-3 rounded-xl bg-paper/[0.04] p-3">
      <p className="text-xs font-semibold text-paper">{guide.title}</p>
      <ol className="mt-1.5 list-decimal space-y-1 pl-4 text-xs leading-relaxed text-paper/65">
        {guide.steps.map((step) => (
          <li key={step}>{step}</li>
        ))}
      </ol>
      {guide.note && <p className="mt-2 text-[0.7rem] leading-relaxed text-paper/45">{guide.note}</p>}
    </div>
  );
}

function TestResult({ state, platform, onConfirm, onNo }: { state: TestState; platform: string | null; onConfirm: (key: string) => void; onNo: () => void }) {
  if (state.kind === "ask") {
    return (
      <div className="mt-3 rounded-xl bg-paper/[0.04] p-3" role="status">
        <p className="text-xs font-semibold text-paper">Sent. Did you receive it?</p>
        <div className="mt-2 flex gap-2">
          <button type="button" onClick={() => state.key && onConfirm(state.key)} disabled={!state.key} className="rounded-full bg-accent px-3 py-1.5 text-xs font-semibold text-accent-fg disabled:opacity-50">
            Yes, it arrived
          </button>
          <button type="button" onClick={onNo} className="lg-clear rounded-full border border-line px-3 py-1.5 text-xs font-semibold text-paper">
            No
          </button>
        </div>
      </div>
    );
  }
  if (state.kind === "confirmed") {
    return (
      <p className="mt-3 flex items-center gap-1.5 text-xs text-positive" role="status">
        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden /> This device is confirmed working.
      </p>
    );
  }
  if (state.kind === "not-arrived") {
    return (
      <div className="mt-3 rounded-xl bg-warning/10 p-3" role="status">
        <p className="text-xs font-semibold text-paper">It was sent. Things to check on this device:</p>
        <ul className="mt-1.5 list-disc space-y-1 pl-4 text-xs leading-relaxed text-paper/70">
          {notArrivedChecks(platform).map((c) => (
            <li key={c}>{c}</li>
          ))}
        </ul>
      </div>
    );
  }
  if (state.kind === "error") {
    return (
      <p className="mt-3 text-xs leading-relaxed text-warning" role="alert">
        {state.message}
      </p>
    );
  }
  return null;
}

function Checks({ checks, fix, onFix, busy }: { checks: GuardCheck[]; fix: ReturnType<typeof firstFix>; onFix: () => void; busy: boolean }) {
  const [open, setOpen] = useState(false);
  const problems = checks.filter((c) => c.status === "fail" || c.status === "warn").length;
  return (
    <div className="mt-2">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="flex items-center gap-1.5 py-2 text-xs font-semibold text-paper/65 hover:text-paper">
        <RefreshCw className="h-3.5 w-3.5" aria-hidden />
        Check notifications{problems ? ` · ${problems} to look at` : ""}
      </button>
      {open && (
        <ul className="space-y-1.5" aria-label="Notification checks">
          {checks.map((c) => {
            const Icon = STATUS_ICON[c.status];
            return (
              <li key={c.id} className="flex items-start gap-2.5 rounded-xl border border-line/70 px-3 py-2">
                <Icon className={cn("mt-0.5 h-3.5 w-3.5 shrink-0", STATUS_TONE[c.status])} aria-hidden />
                <span className="min-w-0">
                  <span className="block text-xs font-semibold text-paper">{c.label}</span>
                  <span className="block text-[0.7rem] leading-relaxed text-paper/55">{c.detail}</span>
                </span>
              </li>
            );
          })}
          {fix && fix !== "install" && fix !== "browser-settings" && (
            <li>
              <button type="button" onClick={onFix} disabled={busy} className="mt-1 rounded-full bg-accent px-3.5 py-1.5 text-xs font-semibold text-accent-fg disabled:opacity-50">
                {fix === "test" ? "Send a test" : fix === "turn-on" ? "Turn notifications on" : fix === "allow-device" ? "Turn device notifications on" : "Repair"}
              </button>
            </li>
          )}
        </ul>
      )}
    </div>
  );
}

function Devices({ devices, thisHash, onForget }: { devices: MyDevice[] | null; thisHash: string | null; onForget: (id: string) => void }) {
  if (!devices || devices.length === 0) return null;
  return (
    <div className="mt-3">
      <p className="mb-1.5 text-xs font-semibold text-paper/65">Your connected devices</p>
      <ul className="space-y-1.5">
        {devices.map((d) => {
          const mobile = d.platform === "android" || d.platform === "ios";
          const Icon = mobile ? Smartphone : Laptop;
          const mine = d.endpointHash === thisHash;
          const last = d.lastSuccessAt ? `Last delivered ${new Date(d.lastSuccessAt).toLocaleDateString([], { day: "numeric", month: "short" })}` : "Nothing delivered yet";
          const failing = d.lastFailureAt && (!d.lastSuccessAt || Date.parse(d.lastFailureAt) > Date.parse(d.lastSuccessAt));
          return (
            <li key={d.id} className="flex items-center gap-3 rounded-xl border border-line/70 px-3 py-2" data-device-retired={d.retiredAt ? "true" : undefined}>
              <Icon className="h-4 w-4 shrink-0 text-paper/50" aria-hidden />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-xs font-semibold text-paper">
                  {platformLabel(d.platform, d.installed)}
                  {mine && <span className="ml-1.5 rounded-full bg-accent/[0.14] px-1.5 py-0.5 text-[0.6rem] text-accent">This device</span>}
                  {d.verifiedAt && <span className="ml-1.5 text-[0.62rem] font-normal text-positive">Confirmed</span>}
                </span>
                <span className={cn("block truncate text-[0.7rem]", d.retiredAt || failing ? "text-warning" : "text-paper/45")}>
                  {d.retiredAt ? "Disconnected by the browser" : failing ? failureWords(d.lastFailureClass) : last}
                </span>
              </span>
              {!d.retiredAt && (
                <button type="button" onClick={() => onForget(d.id)} className="lg-clear shrink-0 rounded-full px-2.5 py-1 text-[0.7rem] font-semibold text-paper/55 hover:text-paper">
                  Remove
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
