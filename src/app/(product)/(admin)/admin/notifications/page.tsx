"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Activity, BellRing, CalendarClock, CircleAlert, Pencil, Plus, Send, Smartphone, TestTube2, Undo2, XCircle } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { Segmented } from "@/components/ui/misc";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/components/ui/toast";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { AdminHeader, ErrorPanel, LoadingRows, When, fromLocalInput, toLocalInput } from "@/components/admin/ui";
import { useAdminActor } from "@/components/admin/admin-context";
import { adminApi, useAdmin } from "@/lib/platform/client";
import { cn } from "@/lib/utils";
import type { SignalAudience } from "@/lib/platform/validate";
import { APP_DESTINATIONS } from "@/lib/signal/model";
import {
  CAMPAIGN_CATEGORY_LABEL,
  CONFIRM_ABOVE,
  FAILURE_LABEL,
  SCHEDULER_LABEL,
  STOP_LABEL,
  acceptanceRate,
  audienceSummary,
  estimateWords,
  formatSeconds,
  schedulerHealth,
  schedulers,
  type CampaignEstimate,
  type SignalCampaign,
  type SignalOverview,
} from "@/lib/signal/admin";

/* ════════════════════════════════════════════════════════════════
   ADMIN → NOTIFICATIONS
   SIGNAL's Control Room: whether the schedulers are running, what is
   waiting, what the push services accepted and refused this week, how
   long delivery takes, and the account's devices in aggregate. Then the
   team's own notifications: written, previewed, tested on your own
   devices, estimated, sent or scheduled, and withdrawn. Every figure is
   counted from the database's records; nothing is estimated except the
   audience size, which is counted too.
   ════════════════════════════════════════════════════════════════ */

const MODE_WORDS: Record<string, string> = { off: "Nobody", staff: "Staff only", everyone: "Everyone" };
/** Where an event reached the student. "none": only in the notification centre (a device's own note, say). */
const CHANNEL_WORDS: Record<string, string> = { push: "device notification", banner: "banner", page: "page notification", none: "notification centre only" };
const STATUS_TONE: Record<SignalCampaign["status"], "ghost" | "warning" | "positive" | "outline"> = { draft: "ghost", scheduled: "warning", sent: "positive", cancelled: "outline" };

export default function AdminNotificationsPage() {
  const { can } = useAdminActor();
  const overview = useAdmin<SignalOverview>("signal");
  const campaigns = useAdmin<SignalCampaign[]>(can("announcements.manage") ? "signal/campaigns" : null);
  const [editing, setEditing] = useState<SignalCampaign | "new" | null>(null);
  const [sending, setSending] = useState<SignalCampaign | null>(null);

  return (
    <div className="space-y-6">
      <AdminHeader
        icon={BellRing}
        title="Notifications"
        description="Project SIGNAL's Control Room, and notifications from the team. Every figure is counted from the database's own records; an empty one means nothing has happened yet."
        actions={
          can("announcements.manage") ? (
            <Button onClick={() => setEditing("new")}>
              <Plus className="h-4 w-4" aria-hidden /> New notification
            </Button>
          ) : undefined
        }
      />
      <ErrorPanel error={overview.error} onRetry={overview.reload} />
      {overview.loading && !overview.data ? <LoadingRows rows={3} /> : overview.data && <ControlRoom o={overview.data} />}

      {can("announcements.manage") && (
        <section aria-labelledby="team-notifications" className="space-y-3">
          <h2 id="team-notifications" className="font-display text-lg font-semibold tracking-snugg text-paper">
            From the team
          </h2>
          <ErrorPanel error={campaigns.error} onRetry={campaigns.reload} />
          {campaigns.loading && !campaigns.data ? (
            <LoadingRows />
          ) : campaigns.data && !campaigns.data.length ? (
            <Card className="p-8 text-center">
              <p className="text-sm font-medium text-paper">No notifications from the team yet.</p>
              <p className="mt-1 text-xs text-paper/55">Write one for a new feature, a maintenance window or anything students should hear about now.</p>
            </Card>
          ) : (
            <ul className="space-y-3">
              {campaigns.data?.map((c) => (
                <CampaignRow key={c.id} c={c} onEdit={() => setEditing(c)} onSend={() => setSending(c)} onChanged={campaigns.reload} />
              ))}
            </ul>
          )}
        </section>
      )}

      {editing !== null && (
        <Composer
          item={editing === "new" ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={(c, send) => {
            setEditing(null);
            campaigns.reload();
            if (send) setSending(c);
          }}
        />
      )}
      {sending && <SendDialog c={sending} onClose={() => setSending(null)} onDone={() => { campaigns.reload(); overview.refresh(); }} />}
    </div>
  );
}

/* ── the Control Room ─────────────────────────────────────────── */

function Stat({ label, value, hint, tone }: { label: string; value: string | number; hint?: string; tone?: "warning" | "danger" | "positive" }) {
  return (
    <div className="rounded-2xl border border-line px-3.5 py-3">
      <p className="text-[0.68rem] font-semibold uppercase tracking-[0.08em] text-paper/45">{label}</p>
      <p className={cn("tabular mt-1 text-xl font-semibold text-paper", tone === "warning" && "text-warning", tone === "danger" && "text-danger", tone === "positive" && "text-positive")}>{value}</p>
      {hint && <p className="mt-0.5 text-xs leading-relaxed text-paper/50">{hint}</p>}
    </div>
  );
}

function ControlRoom({ o }: { o: SignalOverview }) {
  const now = Date.parse(o.generatedAt) || Date.now();
  const rate = acceptanceRate(o.deliveries.week);
  const finished = o.deliveries.week.accepted + o.deliveries.week.failed + o.deliveries.week.expired;
  const pendingAge = o.deliveries.oldestPendingAt ? Math.round((now - Date.parse(o.deliveries.oldestPendingAt)) / 60_000) : null;
  const dueAge = o.accounts.oldestDueAt ? Math.round((now - Date.parse(o.accounts.oldestDueAt)) / 60_000) : null;
  const classes = Object.entries(o.deliveries.failureClasses).sort((a, b) => b[1] - a[1]);
  const stops = Object.entries(o.deliveries.stopped7d ?? {}).sort((a, b) => b[1] - a[1]);
  const peak = Math.max(1, ...o.deliveries.trend.map((t) => t.accepted + t.failed));
  const list = schedulers(o.heartbeats);
  const running = list.some((s) => schedulerHealth(s.heartbeat, now) === "ok");

  return (
    <div className="space-y-4" data-control-room>
      <Card className="p-5">
        <div className="flex flex-wrap items-start gap-4">
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-paper">Rollout</p>
            <p className="mt-1 text-xs leading-relaxed text-paper/60" data-rollout={o.relay}>
              SIGNAL serves: <strong className="text-paper">{MODE_WORDS[o.relay] ?? o.relay}</strong>
              {o.relay === "off"
                ? ". Every account has the earlier notifications."
                : o.relay === "staff"
                  ? ", in the app and on their devices. Everyone else keeps the earlier notifications."
                  : ", in the app and on their devices."}
            </p>
          </div>
          <Link href="/admin/settings" className="lg-clear rounded-full border border-line px-3 py-1.5 text-xs font-semibold text-paper">
            Change in Platform settings
          </Link>
        </div>
        {!running && o.relay !== "off" && (
          <p className="mt-3 flex items-start gap-2 rounded-xl bg-warning/10 px-3 py-2 text-xs leading-relaxed text-paper/80" role="alert">
            <CircleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warning" aria-hidden />
            No scheduler has called recently, so nothing is being sent. See docs/signal/ACTIVATION.md, step 3.
          </p>
        )}
      </Card>

      <Card className="p-5">
        <p className="mb-3 flex items-center gap-2 text-sm font-semibold text-paper">
          <Activity className="h-4 w-4 text-accent" aria-hidden /> Schedulers
        </p>
        <ul className="grid gap-2 md:grid-cols-3">
          {list.map(({ source, heartbeat }) => {
            const health = schedulerHealth(heartbeat, now);
            const r = heartbeat?.result as { signal?: { accepted?: number; failed?: number }; legacy?: { sent?: number; skipped?: string }; ok?: boolean; error?: unknown; mode?: unknown } | undefined;
            return (
              <li key={source} className="rounded-2xl border border-line px-3.5 py-3" data-scheduler={source} data-health={health}>
                <p className="flex items-center justify-between gap-2 text-xs font-semibold text-paper">
                  {SCHEDULER_LABEL[source] ?? source}
                  <Badge tone={health === "ok" ? "positive" : health === "late" ? "warning" : health === "stale" ? "danger" : "ghost"}>
                    {health === "ok" ? "Running" : health === "late" ? "Late" : health === "stale" ? "Stopped" : "Not set up"}
                  </Badge>
                </p>
                <p className="mt-1 text-xs text-paper/55">
                  {heartbeat ? (
                    <>
                      Last run <When at={heartbeat.lastRunAt} seconds /> · {heartbeat.runs} runs
                    </>
                  ) : (
                    "Hasn't called yet."
                  )}
                </p>
                {r && (
                  <p className={cn("mt-0.5 text-[0.7rem]", r.ok === false ? "text-warning" : "text-paper/45")} data-run-problem={r.ok === false ? "true" : undefined}>
                    {r.ok === false ? (typeof r.error === "string" && r.error ? `Last run: ${r.error} ` : "Last run reported a problem. ") : ""}
                    {r.signal ? `SIGNAL ${r.signal.accepted ?? 0} accepted, ${r.signal.failed ?? 0} failed` : r.mode === "unknown" ? "" : "SIGNAL idle"}
                    {r.legacy ? (r.legacy.skipped ? ` · earlier dispatcher: ${r.legacy.skipped}` : ` · earlier dispatcher sent ${r.legacy.sent ?? 0}`) : ""}
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      </Card>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Waiting to send" value={o.deliveries.queued} hint={pendingAge !== null ? `Oldest waiting ${pendingAge} min` : "Nothing waiting"} tone={pendingAge !== null && pendingAge > 15 ? "warning" : undefined} />
        <Stat label="Being retried" value={o.deliveries.retrying} hint="Each device's own retries" />
        <Stat label="Accepted this week" value={rate === null ? "none yet" : `${Math.round(rate * 100)}%`} hint={finished ? `${o.deliveries.week.accepted} of ${finished} finished pushes` : "No pushes finished in 7 days"} tone={rate !== null && rate < 0.9 ? "warning" : rate !== null ? "positive" : undefined} />
        <Stat label="Time to accepted (24 h)" value={formatSeconds(o.deliveries.latency.p50)} hint={o.deliveries.latency.count ? `95% within ${formatSeconds(o.deliveries.latency.p95)}, ${o.deliveries.latency.count} pushes` : "No pushes in a day"} />
        <Stat label="Accounts due now" value={o.accounts.due} hint={dueAge !== null ? `Oldest due ${dueAge} min ago` : `${o.accounts.scheduled} scheduled`} tone={dueAge !== null && dueAge > 15 ? "warning" : undefined} />
        <Stat label="Accounts with a device" value={o.accounts.withDevices} hint={`of ${o.accounts.eligible} active accounts`} />
        <Stat label="Devices" value={o.devices.active} hint={`${o.devices.installed} installed app · ${o.devices.failing} failing · ${o.devices.retired30d} retired in 30 days`} tone={o.devices.failing ? "warning" : undefined} />
        <Stat label="Shown and opened (7 days)" value={o.deliveries.week.displayed} hint={`${o.deliveries.week.opened} opened · ${o.deliveries.week.cancelled} stopped before sending`} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="p-5">
          <p className="text-sm font-semibold text-paper">The last 7 days</p>
          <div className="mt-3 flex h-28 gap-2" role="img" aria-label={o.deliveries.trend.map((t) => `${t.day}: ${t.accepted} accepted, ${t.failed} failed`).join("; ")}>
            {o.deliveries.trend.map((t) => (
              <div key={t.day} className="flex flex-1 flex-col items-center gap-1">
                <div className="flex w-full flex-1 flex-col justify-end overflow-hidden rounded-lg bg-paper/[0.04]">
                  <div className="bg-danger/60" style={{ height: `${(t.failed / peak) * 100}%` }} />
                  <div className="bg-accent/70" style={{ height: `${(t.accepted / peak) * 100}%` }} />
                </div>
                <span className="tabular text-[0.62rem] text-paper/45">{t.day.slice(8)}</span>
              </div>
            ))}
          </div>
          <p className="mt-2 text-[0.7rem] text-paper/45">Accepted by the push service (accent) and failed or expired (red), by day.</p>
        </Card>
        <Card className="p-5">
          <p className="text-sm font-semibold text-paper">Why pushes didn&apos;t go (7 days)</p>
          {classes.length === 0 ? (
            <p className="mt-2 text-xs text-paper/55">No failures recorded.</p>
          ) : (
            <ul className="mt-2 space-y-1.5">
              {classes.map(([cls, n]) => (
                <li key={cls} className="flex items-center justify-between gap-3 text-xs">
                  <span className="text-paper/70">{FAILURE_LABEL[cls] ?? cls}</span>
                  <span className="tabular font-semibold text-paper">{n}</span>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-4 text-sm font-semibold text-paper">Stopped before sending (7 days)</p>
          <p className="mt-0.5 text-[0.7rem] leading-relaxed text-paper/45">Checked again just before each send. Not failures: these were no longer wanted.</p>
          {stops.length === 0 ? (
            <p className="mt-2 text-xs text-paper/55">Nothing stopped.</p>
          ) : (
            <ul className="mt-2 space-y-1.5" data-stopped>
              {stops.map(([cls, n]) => (
                <li key={cls} className="flex items-center justify-between gap-3 text-xs" data-stop={cls}>
                  <span className="text-paper/70">{STOP_LABEL[cls] ?? cls}</span>
                  <span className="tabular font-semibold text-paper">{n}</span>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-4 text-sm font-semibold text-paper">Devices by platform</p>
          <p className="mt-1 text-xs text-paper/60">
            {Object.entries(o.devices.byPlatform).length
              ? Object.entries(o.devices.byPlatform)
                  .sort((a, b) => b[1] - a[1])
                  .map(([p, n]) => `${p} ${n}`)
                  .join(" · ")
              : "No devices yet."}
          </p>
          <p className="mt-4 text-sm font-semibold text-paper">Events</p>
          <p className="mt-1 text-xs text-paper/60">
            {o.events.day} today · {o.events.week} this week · {o.events.read7d} read · shown by{" "}
            {Object.entries(o.events.byChannel7d).map(([c, n]) => `${CHANNEL_WORDS[c] ?? c} ${n}`).join(", ") || "nothing yet"} · {o.accounts.focusing} in Focus now
          </p>
        </Card>
      </div>
    </div>
  );
}

/* ── the team's notifications ─────────────────────────────────── */

function CampaignRow({ c, onEdit, onSend, onChanged }: { c: SignalCampaign; onEdit: () => void; onSend: () => void; onChanged: () => void }) {
  const toast = useToast();
  const confirm = useConfirm();
  const [busy, setBusy] = useState(false);
  const act = async (action: "unschedule" | "cancel") => {
    if (action === "cancel") {
      const ok = await confirm({
        title: "Withdraw this notification?",
        description: "Anyone who hasn't seen it yet won't, and device notifications still waiting are stopped. Those who saw it keep it in their history.",
        confirmLabel: "Withdraw",
      });
      if (!ok) return;
    }
    setBusy(true);
    try {
      await adminApi.post(`signal/campaigns/${c.id}/action`, { action });
      toast({ title: action === "cancel" ? "Withdrawn" : "Back to draft" });
      onChanged();
    } catch (e) {
      toast({ title: "Not changed", description: e instanceof Error ? e.message : undefined, tone: "error" });
    } finally {
      setBusy(false);
    }
  };
  const test = async () => {
    setBusy(true);
    try {
      const r = await adminApi.post<{ devices: number; served?: boolean }>(`signal/campaigns/${c.id}/test`);
      toast(
        r.served === false
          ? { title: "Test saved, not sent", description: "SIGNAL doesn't serve your account yet (Platform settings → Notifications), so it waits in your notifications until it does, and no device gets it." }
          : { title: "Test sent to you", description: r.devices ? `In your notifications, and to ${r.devices} of your devices within a couple of minutes.` : "In your notifications. Turn on device notifications to see it on a device too." },
      );
    } catch (e) {
      toast({ title: "Not sent", description: e instanceof Error ? e.message : undefined, tone: "error" });
    } finally {
      setBusy(false);
    }
  };
  return (
    <li>
      <Card className="p-4 sm:p-5" data-campaign={c.status}>
        <div className="flex flex-wrap items-start gap-3">
          <div className="min-w-0 flex-1">
            <p className="flex flex-wrap items-center gap-2 text-sm font-semibold text-paper">
              {c.title}
              <Badge tone={STATUS_TONE[c.status]}>{c.status === "sent" ? "Sent" : c.status === "scheduled" ? "Scheduled" : c.status === "cancelled" ? "Withdrawn" : "Draft"}</Badge>
              {c.push && (
                <Badge tone="accent">
                  <Smartphone className="mr-1 h-3 w-3" aria-hidden /> Device too
                </Badge>
              )}
            </p>
            <p className="mt-1 text-xs leading-relaxed text-paper/60">{c.body}</p>
            <p className="mt-2 text-[0.7rem] text-paper/45">
              {CAMPAIGN_CATEGORY_LABEL[c.category]} · {audienceSummary(c.audience)} · opens {c.href}
              {c.status === "scheduled" && c.scheduledFor && (
                <>
                  {" "}· goes out <When at={c.scheduledFor} />
                </>
              )}
              {c.publishedAt && (
                <>
                  {" "}· sent <When at={c.publishedAt} /> to {c.recipients} accounts{c.push ? `, ${c.pushDevices} devices` : ""}
                </>
              )}
            </p>
            {c.stats && (
              <p className="tabular mt-1 text-[0.7rem] text-paper/55">
                Seen by {c.stats.surfaced} · read by {c.stats.read}
                {c.push ? ` · pushes accepted ${c.stats.accepted}, failed ${c.stats.failed}` : ""}
              </p>
            )}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {c.status === "draft" && (
              <Button size="sm" variant="outline" onClick={onEdit} disabled={busy}>
                <Pencil className="h-3.5 w-3.5" aria-hidden /> Edit
              </Button>
            )}
            {(c.status === "draft" || c.status === "scheduled") && (
              <Button size="sm" variant="outline" onClick={() => void test()} disabled={busy}>
                <TestTube2 className="h-3.5 w-3.5" aria-hidden /> Send me a test
              </Button>
            )}
            {c.status === "draft" && (
              <Button size="sm" onClick={onSend} disabled={busy}>
                <Send className="h-3.5 w-3.5" aria-hidden /> Send or schedule
              </Button>
            )}
            {c.status === "scheduled" && (
              <Button size="sm" variant="outline" onClick={() => void act("unschedule")} disabled={busy}>
                <Undo2 className="h-3.5 w-3.5" aria-hidden /> Unschedule
              </Button>
            )}
            {(c.status === "sent" || c.status === "scheduled") && (
              <Button size="sm" variant="danger" onClick={() => void act("cancel")} disabled={busy}>
                <XCircle className="h-3.5 w-3.5" aria-hidden /> Withdraw
              </Button>
            )}
          </div>
        </div>
      </Card>
    </li>
  );
}

type AudienceKind = SignalAudience["kind"];
const PLATFORM_OPTIONS = [
  { id: "android", label: "Android" },
  { id: "ios", label: "iPhone/iPad" },
  { id: "macos", label: "Mac" },
  { id: "windows", label: "Windows" },
  { id: "linux", label: "Linux" },
] as const;

function Composer({ item, onClose, onSaved }: { item: SignalCampaign | null; onClose: () => void; onSaved: (c: SignalCampaign, send: boolean) => void }) {
  const toast = useToast();
  const [title, setTitle] = useState(item?.title ?? "");
  const [body, setBody] = useState(item?.body ?? "");
  const [actionLabel, setActionLabel] = useState(item?.actionLabel ?? "Open");
  const [href, setHref] = useState(item?.href ?? "/dashboard");
  const [category, setCategory] = useState<SignalCampaign["category"]>(item?.category ?? "general");
  const [kind, setKind] = useState<AudienceKind>(item?.audience.kind ?? "everyone");
  const [days, setDays] = useState(item?.audience.kind === "active" ? item.audience.days : 14);
  const [platforms, setPlatforms] = useState<string[]>(item?.audience.kind === "platform" ? item.audience.platforms : ["android"]);
  const [users, setUsers] = useState<string[]>(item?.audience.kind === "selected" ? item.audience.users : []);
  const [emails, setEmails] = useState("");
  const [unknown, setUnknown] = useState<string[]>([]);
  const [push, setPush] = useState(item?.push ?? false);
  const [expiresDays, setExpiresDays] = useState(item?.expiresDays ?? 7);
  const [estimate, setEstimate] = useState<CampaignEstimate | null>(null);
  const [busy, setBusy] = useState(false);

  const audience: SignalAudience | null = useMemo(() => {
    if (kind === "everyone" || kind === "staff") return { kind };
    if (kind === "active") return { kind, days };
    if (kind === "platform") return platforms.length ? { kind, platforms: platforms as never } : null;
    return users.length ? { kind: "selected", users } : null;
  }, [kind, days, platforms, users]);

  useEffect(() => {
    if (!audience) {
      setEstimate(null);
      return;
    }
    const id = window.setTimeout(() => {
      void adminApi.post<CampaignEstimate>("signal/estimate", { audience, push }).then(setEstimate, () => setEstimate(null));
    }, 350);
    return () => window.clearTimeout(id);
  }, [audience, push]);

  const resolve = async () => {
    try {
      const found = await adminApi.post<{ email: string; id: string | null }[]>("signal/resolve", { emails });
      setUsers((u) => [...new Set([...u, ...found.filter((f) => f.id).map((f) => f.id as string)])]);
      setUnknown(found.filter((f) => !f.id).map((f) => f.email));
      setEmails("");
    } catch (e) {
      toast({ title: "Couldn't look those up", description: e instanceof Error ? e.message : undefined, tone: "error" });
    }
  };

  const save = async (send: boolean) => {
    if (!audience) return;
    setBusy(true);
    try {
      const fields = { title, body, actionLabel, href, category, audience, push, expiresDays };
      const saved = item ? await adminApi.patch<SignalCampaign>(`signal/campaigns/${item.id}`, fields) : await adminApi.post<SignalCampaign>("signal/campaigns", fields);
      toast({ title: "Saved as a draft" });
      onSaved(saved, send);
    } catch (e) {
      toast({ title: "Not saved", description: e instanceof Error ? e.message : undefined, tone: "error" });
    } finally {
      setBusy(false);
    }
  };

  const valid = title.trim().length >= 3 && body.trim().length >= 3 && actionLabel.trim().length >= 2 && audience !== null;
  return (
    <Modal open onClose={onClose} title={item ? "Edit notification" : "New notification"} className="sm:max-w-3xl">
      <div className="grid gap-6 md:grid-cols-[1fr_17rem]">
        <div className="space-y-4">
          <Field label="Title" hint={`${title.trim().length}/80`}>
            <Input value={title} maxLength={80} onChange={(e) => setTitle(e.target.value)} placeholder="New: Focus Mode" />
          </Field>
          <Field label="Message" hint={`${body.trim().length}/240. Kind and specific; no pressure.`}>
            <Textarea value={body} maxLength={240} rows={3} onChange={(e) => setBody(e.target.value)} placeholder="Choose a task, set a timer and study without distractions." />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Button">
              <Input value={actionLabel} maxLength={24} onChange={(e) => setActionLabel(e.target.value)} />
            </Field>
            <Field label="Opens">
              <Select value={href} onChange={(e) => setHref(e.target.value)}>
                {APP_DESTINATIONS.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Category">
              <Select value={category} onChange={(e) => setCategory(e.target.value as SignalCampaign["category"])}>
                {Object.entries(CAMPAIGN_CATEGORY_LABEL).map(([id, l]) => (
                  <option key={id} value={id}>
                    {l}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Stays in their notifications for">
              <Select value={String(expiresDays)} onChange={(e) => setExpiresDays(Number(e.target.value))}>
                {[1, 3, 7, 14, 30].map((d) => (
                  <option key={d} value={d}>
                    {d === 1 ? "1 day" : `${d} days`}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <Field label="Who it's for">
            <Segmented
              label="Audience"
              compact
              value={kind}
              onChange={setKind}
              options={[
                { value: "everyone", label: "Everyone" },
                { value: "active", label: "Active" },
                { value: "platform", label: "Platform" },
                { value: "selected", label: "Selected" },
                { value: "staff", label: "Staff" },
              ]}
            />
          </Field>
          {kind === "active" && (
            <Field label="Used the app in the last">
              <Select value={String(days)} onChange={(e) => setDays(Number(e.target.value))}>
                {[1, 3, 7, 14, 30, 60, 90].map((d) => (
                  <option key={d} value={d}>
                    {d === 1 ? "day" : `${d} days`}
                  </option>
                ))}
              </Select>
            </Field>
          )}
          {kind === "platform" && (
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Platforms">
              {PLATFORM_OPTIONS.map((p) => {
                const on = platforms.includes(p.id);
                return (
                  <button
                    key={p.id}
                    type="button"
                    aria-pressed={on}
                    onClick={() => setPlatforms((list) => (on ? list.filter((x) => x !== p.id) : [...list, p.id]))}
                    className={cn("rounded-full border px-3 py-1.5 text-xs font-medium", on ? "border-accent/40 bg-accent/10 text-paper" : "border-line text-paper/50")}
                  >
                    {p.label}
                  </button>
                );
              })}
            </div>
          )}
          {kind === "selected" && (
            <div className="space-y-2">
              <Field label="Accounts by email" hint={users.length ? `${users.length} chosen. Paste more to add them.` : "Paste addresses, separated by commas or new lines."}>
                <Textarea value={emails} rows={2} onChange={(e) => setEmails(e.target.value)} placeholder="student@example.com" />
              </Field>
              <div className="flex gap-2">
                <Button size="sm" variant="outline" onClick={() => void resolve()} disabled={!emails.trim()}>
                  Add accounts
                </Button>
                {users.length > 0 && (
                  <Button size="sm" variant="subtle" onClick={() => setUsers([])}>
                    Clear
                  </Button>
                )}
              </div>
              {unknown.length > 0 && <p className="text-xs text-warning">No account for: {unknown.join(", ")}</p>}
            </div>
          )}
          <div className="rounded-2xl border border-line px-4">
            <div className="flex items-center justify-between gap-4 py-3">
              <div>
                <p className="text-sm text-paper">Also as a device notification</p>
                <p className="mt-0.5 text-xs leading-relaxed text-paper/50">Only to accounts that turned on device notifications and haven&apos;t muted the team&apos;s. Six a day at most, across the team.</p>
              </div>
              <Switch label="Also as a device notification" checked={push} onChange={setPush} />
            </div>
          </div>
          <p className={cn("tabular text-xs", estimate?.relay === "off" ? "text-warning" : "text-paper/60")} aria-live="polite" data-estimate data-rollout={estimate?.relay}>
            {estimate ? estimateWords(estimate, push) : audience ? "Counting…" : "Choose who it's for."}
            {estimate && estimate.users > CONFIRM_ABOVE ? " You'll be asked to type the number to confirm." : ""}
          </p>
        </div>
        <Preview title={title} body={body} actionLabel={actionLabel} />
      </div>
      <div className="mt-6 flex flex-wrap justify-end gap-2">
        <Button variant="ghost" onClick={onClose}>
          Cancel
        </Button>
        <Button variant="outline" onClick={() => void save(false)} disabled={!valid || busy}>
          Save draft
        </Button>
        <Button onClick={() => void save(true)} disabled={!valid || busy} busy={busy}>
          Save and send…
        </Button>
      </div>
    </Modal>
  );
}

/** How it will look: as a banner in the app, and on a lock screen. */
function Preview({ title, body, actionLabel }: { title: string; body: string; actionLabel: string }) {
  return (
    <div className="space-y-3" aria-label="Preview">
      <p className="eyebrow">In the app</p>
      <div className="glass-overlay rounded-[1.4rem] border border-line p-3 shadow-lift">
        <p className="text-[0.62rem] font-semibold uppercase tracking-[0.08em] text-paper/45">DoOrDie · From the team · now</p>
        <p className="mt-0.5 text-sm font-semibold text-paper">{title || "Title"}</p>
        <p className="mt-0.5 line-clamp-3 text-xs text-paper/60">{body || "Message"}</p>
        <span className="mt-2 inline-block rounded-full bg-accent px-3 py-1 text-[0.68rem] font-semibold text-accent-fg">{actionLabel || "Open"}</span>
      </div>
      <p className="eyebrow pt-1">On a lock screen</p>
      <div className="rounded-2xl bg-scrim/80 p-3 text-white">
        <p className="text-[0.62rem] font-semibold uppercase tracking-[0.08em] opacity-70">DoOrDie · now</p>
        <p className="mt-0.5 text-sm font-semibold">{title || "Title"}</p>
        <p className="mt-0.5 line-clamp-2 text-xs opacity-80">{body || "Message"}</p>
      </div>
      <p className="text-[0.7rem] leading-relaxed text-paper/45">The team&apos;s notifications show their own words everywhere: write nothing private.</p>
    </div>
  );
}

function SendDialog({ c, onClose, onDone }: { c: SignalCampaign; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const [estimate, setEstimate] = useState<CampaignEstimate | null>(null);
  const [when, setWhen] = useState<"now" | "later">("now");
  const [at, setAt] = useState(toLocalInput(new Date(Date.now() + 60 * 60_000).toISOString()));
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    void adminApi.post<CampaignEstimate>("signal/estimate", { audience: c.audience, push: c.push }).then(setEstimate, () => setEstimate(null));
  }, [c]);
  const big = (estimate?.users ?? 0) > CONFIRM_ABOVE;
  const confirmed = !big || Number(typed) === estimate?.users;
  const go = async () => {
    setBusy(true);
    try {
      await adminApi.post(`signal/campaigns/${c.id}/action`, {
        action: when === "now" ? "publish" : "schedule",
        at: when === "later" ? fromLocalInput(at) : null,
        confirm: big ? Number(typed) : null,
      });
      toast({ title: when === "now" ? "Sent" : "Scheduled" });
      onDone();
      onClose();
    } catch (e) {
      toast({ title: "Not sent", description: e instanceof Error ? e.message : undefined, tone: "error" });
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal open onClose={onClose} title="Send this notification?" className="sm:max-w-md">
      <div className="space-y-4">
        <p className="text-sm text-paper/70">
          <strong className="text-paper">{c.title}</strong> to {audienceSummary(c.audience).toLowerCase()}.
        </p>
        <p className={cn("tabular rounded-xl px-3 py-2 text-xs", estimate?.relay === "off" ? "bg-warning/10 text-paper/80" : "bg-paper/[0.04] text-paper/70")} data-estimate data-rollout={estimate?.relay}>
          {estimate ? `${estimateWords(estimate, c.push)}${c.push ? "" : " No device notifications."}` : "Counting…"}
        </p>
        <Segmented
          label="When"
          value={when}
          onChange={setWhen}
          options={[
            { value: "now", label: "Now" },
            { value: "later", label: "Schedule" },
          ]}
        />
        {when === "later" && (
          <Field label="Goes out at" hint="Your time zone. Between a minute and 60 days ahead.">
            <Input type="datetime-local" value={at} onChange={(e) => setAt(e.target.value)} />
          </Field>
        )}
        {big && estimate && (
          <Field label={`Type ${estimate.users} to confirm`} hint="A broadcast this large is confirmed by its size.">
            <Input inputMode="numeric" value={typed} onChange={(e) => setTyped(e.target.value)} />
          </Field>
        )}
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => void go()} disabled={!estimate || !confirmed || busy} busy={busy}>
            {when === "now" ? <Send className="h-4 w-4" aria-hidden /> : <CalendarClock className="h-4 w-4" aria-hidden />}
            {when === "now" ? "Send now" : "Schedule"}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
