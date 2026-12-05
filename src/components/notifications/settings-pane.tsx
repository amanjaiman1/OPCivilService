"use client";

import { useState } from "react";
import { AlertTriangle, BellOff, Check } from "lucide-react";
import { useChronicle } from "@/lib/store";
import { cn } from "@/lib/utils";
import {
  CATEGORY_LABEL,
  RULES,
  type Category,
  type NotifySettings,
  type RuleId,
} from "@/lib/notifications";
import {
  useNotificationPermission,
  type PermissionState,
} from "./use-notifications";
import { usePushSubscription, sendTestPush } from "@/lib/push";
import { useAccount } from "@/components/account/account-session";
import { Switch } from "@/components/ui/switch";
import { ThreeBody } from "@/components/ui/loaders";
import { useSignalEnabled } from "@/components/signal/signal-provider";
import { SignalSettingsPane } from "@/components/signal/signal-settings";

function Row({
  title,
  hint,
  children,
}: {
  title: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-center justify-between gap-4 py-2.5">
      <div className="min-w-0">
        <p className="text-sm text-paper">{title}</p>
        {hint && <p className="mt-0.5 text-xs text-paper/45">{hint}</p>}
      </div>
      {children}
    </div>
  );
}

function HourSelect({
  value,
  onChange,
  label,
}: {
  value: number;
  onChange: (v: number) => void;
  label: string;
}) {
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

/** The permission block — the only place the browser prompt is ever raised. */
function PermissionBlock({
  permission,
  request,
  settings,
  update,
}: {
  permission: PermissionState;
  request: () => Promise<PermissionState>;
  settings: NotifySettings;
  update: (patch: Partial<NotifySettings>) => void;
}) {
  if (permission === "unsupported") {
    return (
      <div className="flex gap-3 rounded-2xl border border-line bg-paper/[0.04] p-3.5">
        <BellOff className="mt-0.5 h-4 w-4 shrink-0 text-paper/45" />
        <p className="text-xs leading-relaxed text-paper/60">
          This browser can&apos;t show system notifications. The list above still
          works — it&apos;s computed from your own data, not pushed to you.
        </p>
      </div>
    );
  }

  if (permission === "denied") {
    return (
      <div className="flex gap-3 rounded-2xl border border-warning/30 bg-warning/10 p-3.5">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
        <p className="text-xs leading-relaxed text-paper/70">
          Notifications are blocked for this site. A page can&apos;t ask again
          once that&apos;s set — you&apos;ll need to allow it in your
          browser&apos;s site settings (the icon beside the address bar).
        </p>
      </div>
    );
  }

  if (permission === "default") {
    return (
      <button
        onClick={async () => {
          const result = await request();
          /* Only turn delivery on if the ask actually succeeded. */
          if (result === "granted") update({ deliver: true });
        }}
        className="w-full rounded-2xl border border-accent/40 bg-accent/10 p-3.5 text-left transition-colors hover:bg-accent/15"
      >
        <p className="text-sm font-semibold text-paper">
          Enable system notifications
        </p>
        <p className="mt-0.5 text-xs leading-relaxed text-paper/55">
          Your browser will ask for permission. Without it, everything above
          still works — you just have to open the bell to see it.
        </p>
      </button>
    );
  }

  return (
    <div className="divide-y divide-line">
      <Row
        title="System notifications"
        hint="Permission granted. Turn this off to keep everything inside the app."
      >
        <Switch
          label="System notifications"
          checked={settings.deliver}
          onChange={(v) => update({ deliver: v })}
        />
      </Row>
      {settings.deliver && <BackgroundPushRow />}
    </div>
  );
}

/**
 * The "even when the app is closed" switch.
 *
 * This is the one setting that is genuinely per-device, so it is read from the
 * browser's own subscription rather than from the synced settings: your Mac
 * being subscribed says nothing about your phone, and a stored flag could
 * disagree with reality after the browser silently drops a subscription — which
 * it does.
 *
 * It only offers the switch when every precondition actually holds, and says
 * which one is missing otherwise. Silently showing a dead toggle is how you end
 * up believing notifications are on when nothing can ever arrive.
 */
function BackgroundPushRow() {
  const { mode } = useAccount();
  if (mode === "demo") {
    return (
      <Note>
        In your own account, reminders can arrive even when the app is closed. The demo doesn&apos;t send any, and leaves this
        browser&apos;s notification settings as they are.
      </Note>
    );
  }
  return <BackgroundPushControls />;
}

function BackgroundPushControls() {
  const {
    subscribed,
    busy,
    error,
    enable,
    disable,
    supported,
    configured,
    cloudConfigured,
  } = usePushSubscription();

  if (!supported) {
    return (
      <Note>
        This browser can&apos;t receive push. On a Mac, Safari needs the app added
        to the Dock; Chrome and Edge support it once installed.
      </Note>
    );
  }
  if (!configured) {
    return (
      <Note>
        Background push isn&apos;t set up for this build — it needs a VAPID key.
        See <code className="text-paper/70">docs/notifications.md</code>.
      </Note>
    );
  }
  if (!cloudConfigured) {
    return (
      <Note>
        Background push needs cloud sync switched on. The server sends these, and
        with a local-only install your data never leaves this device — so there is
        nothing for it to read.
      </Note>
    );
  }

  return (
    <>
      <Row
        title="Even when the app is closed"
        hint="Sends from the server, so you're told without opening anything."
      >
        <Switch
          label="Push when the app is closed"
          disabled={busy || subscribed === null}
          checked={subscribed === true}
          onChange={(v) => void (v ? enable() : disable())}
        />
      </Row>
      {error && (
        <Note tone="warning">
          {error === "not-signed-in"
            ? "Sign in first — a push subscription belongs to an account."
            : error === "denied"
              ? "The browser blocked it. Allow notifications for this site, then try again."
              : "Couldn't register this device. Check the connection and try again."}
        </Note>
      )}
      {subscribed === true && <TestPushRow />}
    </>
  );
}

/**
 * A "send one now" button.
 *
 * Worth its own control because the real path is deliberately quiet: quiet hours,
 * the digest hour, the per-day cap and the per-subject cooldown mean that most of
 * the time the correct behaviour is to send nothing — which is indistinguishable
 * from a broken setup. This proves the pipe without waiting until morning.
 */
function TestPushRow() {
  const [state, setState] = useState<
    { kind: "idle" } | { kind: "sending" } | { kind: "sent"; devices: number } | { kind: "error"; message: string }
  >({ kind: "idle" });

  return (
    <>
      <Row
        title="Send a test notification"
        hint="Goes through the server and ignores your schedule, so it always arrives."
      >
        <button
          onClick={async () => {
            setState({ kind: "sending" });
            const result = await sendTestPush();
            setState(
              result.ok
                ? { kind: "sent", devices: result.devices }
                : { kind: "error", message: result.error },
            );
          }}
          disabled={state.kind === "sending"}
          aria-busy={state.kind === "sending" || undefined}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-line px-3 py-1.5 text-xs font-semibold text-paper transition-colors hover:bg-paper/[0.06] disabled:opacity-40"
        >
          {state.kind === "sending" && <ThreeBody size="inline" />}
          {state.kind === "sending" ? "Sending…" : "Send"}
        </button>
      </Row>
      {state.kind === "sent" && (
        <Note>
          Sent to {state.devices} {state.devices === 1 ? "device" : "devices"}. If
          nothing appears, check this site is allowed in your system notification
          settings — and that Do Not Disturb or Focus isn&apos;t on.
        </Note>
      )}
      {state.kind === "error" && <Note tone="warning">{state.message}</Note>}
    </>
  );
}

/** A small explanatory line, used where a switch would be a dead end. */
function Note({
  children,
  tone = "muted",
}: {
  children: React.ReactNode;
  tone?: "muted" | "warning";
}) {
  return (
    <p
      className={cn(
        "py-2.5 text-xs leading-relaxed",
        tone === "warning" ? "text-warning" : "text-paper/45",
      )}
    >
      {children}
    </p>
  );
}

/** With Project SIGNAL on for this account, its settings; otherwise these, exactly as before. */
export function SettingsPane({ settings }: { settings: NotifySettings }) {
  const signalOn = useSignalEnabled();
  return signalOn ? <SignalSettingsPane settings={settings} /> : <LegacySettingsPane settings={settings} />;
}

function LegacySettingsPane({ settings }: { settings: NotifySettings }) {
  const update = useChronicle((s) => s.updateNotifySettings);
  const { permission, request } = useNotificationPermission();

  const toggleRule = (id: RuleId) =>
    update({
      mutedRules: settings.mutedRules.includes(id)
        ? settings.mutedRules.filter((r) => r !== id)
        : [...settings.mutedRules, id],
    });

  const toggleCategory = (c: Category) =>
    update({
      mutedCategories: settings.mutedCategories.includes(c)
        ? settings.mutedCategories.filter((x) => x !== c)
        : [...settings.mutedCategories, c],
    });

  // The rules that exist without Project SIGNAL (its own are listed in its settings).
  const rules = RULES.filter((r) => !r.signalOnly);
  const categories = [...new Set(rules.map((r) => r.category))];

  return (
    <div className="space-y-6">
      <PermissionBlock
        permission={permission}
        request={request}
        settings={settings}
        update={update}
      />

      {/* ── delivery ─────────────────────────────────────────── */}
      <section>
        <p className="eyebrow mb-1">Delivery</p>
        <div className="divide-y divide-line">
          <Row
            title="Daily digest"
            hint="One summary a day instead of a toast per thing."
          >
            <Switch
              label="Daily digest"
              checked={settings.digest}
              onChange={(v) => update({ digest: v })}
            />
          </Row>

          {settings.digest ? (
            <Row title="Digest time" hint="When the summary arrives.">
              <HourSelect
                label="Digest hour"
                value={settings.digestHour}
                onChange={(v) => update({ digestHour: v })}
              />
            </Row>
          ) : (
            <>
              <Row
                title="Quiet hours"
                hint="Nothing is delivered inside this window. The list still fills up."
              >
                <div className="flex shrink-0 items-center gap-1.5">
                  <HourSelect
                    label="Quiet from"
                    value={settings.quietFrom}
                    onChange={(v) => update({ quietFrom: v })}
                  />
                  <span className="text-xs text-paper/40">to</span>
                  <HourSelect
                    label="Quiet to"
                    value={settings.quietTo}
                    onChange={(v) => update({ quietTo: v })}
                  />
                </div>
              </Row>
              <Row
                title="Most per day"
                hint="Critical warnings ignore this limit."
              >
                <select
                  aria-label="Maximum per day"
                  value={settings.maxPerDay}
                  onChange={(e) => update({ maxPerDay: Number(e.target.value) })}
                  className="tabular h-9 shrink-0 rounded-full border border-line bg-card px-3 text-xs text-paper focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/45"
                >
                  {[1, 2, 3, 4, 6, 8, 12].map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </select>
              </Row>
            </>
          )}

          <Row
            title="Remind me after"
            hint="When an unlogged day or an unticked habit becomes worth mentioning."
          >
            <HourSelect
              label="Reminder hour"
              value={settings.reminderHour}
              onChange={(v) => update({ reminderHour: v })}
            />
          </Row>
        </div>
      </section>

      {/* ── categories ───────────────────────────────────────── */}
      <section>
        <p className="eyebrow mb-2.5">Categories</p>
        <div className="flex flex-wrap gap-1.5">
          {categories.map((c) => {
            const on = !settings.mutedCategories.includes(c);
            return (
              <button
                key={c}
                onClick={() => toggleCategory(c)}
                aria-pressed={on}
                className={cn(
                  "flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors",
                  on
                    ? "border-accent/40 bg-accent/10 text-paper"
                    : "border-line text-paper/40 hover:text-paper/70",
                )}
              >
                {on && <Check className="h-3 w-3 text-accent" />}
                {CATEGORY_LABEL[c]}
              </button>
            );
          })}
        </div>
      </section>

      {/* ── individual rules ─────────────────────────────────── */}
      <section>
        <p className="eyebrow mb-1">What to watch for</p>
        <div className="divide-y divide-line">
          {rules.map((r) => {
            const categoryMuted = settings.mutedCategories.includes(r.category);
            return (
              <Row key={r.id} title={r.label} hint={r.description}>
                <Switch
                  label={r.label}
                  disabled={categoryMuted}
                  checked={!categoryMuted && !settings.mutedRules.includes(r.id)}
                  onChange={() => toggleRule(r.id)}
                />
              </Row>
            );
          })}
        </div>
      </section>
    </div>
  );
}
