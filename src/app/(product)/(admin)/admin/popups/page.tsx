"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { BarChart3, CalendarClock, Copy, Pencil, Plus, SquareStack, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Select } from "@/components/ui/form";
import { EmptyState, Segmented } from "@/components/ui/misc";
import { MetricCard } from "@/components/ui/panel";
import { useToast } from "@/components/ui/toast";
import { useAdminActor } from "@/components/admin/admin-context";
import { AdminHeader, ErrorPanel, LoadingRows, Pager, SearchBox, When, actionLabel, actorLine, ago } from "@/components/admin/ui";
import { EmergencyCard, TemplatesPanel, TestAccountsPanel } from "@/components/admin/popups/studio-panels";
import { NewCampaignDialog } from "@/components/admin/popups/dialogs";
import { LinkButton, ModeBadge, PriorityBadge, StateBadge, n } from "@/components/admin/popups/common";
import { adminApi, useAdmin, useRefreshAt } from "@/lib/platform/client";
import { AUDIENCE, CATEGORY_LABEL, PRIORITY } from "@/lib/popups/content";
import { PRIORITIES, type AdminCampaign, type AttentionItem, type CampaignBrief, type PopupPriority, type PopupStudioList, type PopupTemplateRecord } from "@/lib/popups/types";

type Tab = "campaigns" | "templates" | "tests";
type StateFilter = "all" | "live" | "scheduled" | "draft" | "paused" | "ended" | "archived";
const LIMIT = 20;

export default function PopupStudioPage() {
  const { can } = useAdminActor();
  const [tab, setTab] = useState<Tab>("campaigns");
  const [state, setState] = useState<StateFilter>("all");
  const [priority, setPriority] = useState<PopupPriority | "">("");
  const [q, setQ] = useState("");
  const [offset, setOffset] = useState(0);
  const [creating, setCreating] = useState(false);
  const params = new URLSearchParams({ state, priority, q, limit: String(LIMIT), offset: String(offset) });
  const list = useAdmin<PopupStudioList>(`popups?${params.toString()}`);
  const templates = useAdmin<PopupTemplateRecord[]>(creating ? "popups/templates" : null);
  const data = list.data;
  // Scheduled campaigns go live, and live ones end, on time on this page too.
  useRefreshAt(data ? [...data.items.flatMap((c) => [c.startsAt, c.endsAt]), ...data.upcoming.map((u) => u.startsAt)] : [], list.refresh);

  useEffect(() => {
    const t = new URLSearchParams(window.location.search).get("tab");
    if (t === "templates" || t === "tests") setTab(t);
  }, []);

  const filter = (s: StateFilter) => {
    setState(s);
    setOffset(0);
  };
  const count = (s: StateFilter) => {
    const c = data?.counts ?? {};
    if (s === "all") return Object.entries(c).reduce((sum, [k, v]) => (k === "archived" ? sum : sum + (v ?? 0)), 0);
    if (s === "ended") return (c.ended ?? 0) + (c.expired ?? 0);
    return c[s] ?? 0;
  };

  return (
    <div className="space-y-6">
      <AdminHeader
        icon={SquareStack}
        title="Popup Studio"
        description="Designed popups in the app: a new feature, a poll, a video, a maintenance notice. Each student gets at most one per opening of the app, at a moment that doesn't interrupt them."
        actions={
          can("popups.manage") && (
            <Button onClick={() => setCreating(true)}>
              <Plus className="h-4 w-4" aria-hidden /> New campaign
            </Button>
          )
        }
      />
      <Segmented
        label="Popup Studio"
        options={[
          { value: "campaigns", label: "Campaigns" },
          { value: "templates", label: "Templates" },
          { value: "tests", label: "Test accounts" },
        ]}
        value={tab}
        onChange={setTab}
      />

      {tab === "templates" && <TemplatesPanel />}
      {tab === "tests" && <TestAccountsPanel />}
      {tab === "campaigns" && (
        <>
          <ErrorPanel error={list.error} onRetry={list.reload} />
          {data?.config.paused && (
            <p role="status" className="flex items-start gap-2 rounded-2xl border border-danger/40 bg-danger/10 px-4 py-3 text-sm text-paper">
              <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0 text-danger" aria-hidden />
              Every popup is paused{data.config.pauseReason ? `: “${data.config.pauseReason}”` : ""}. Nothing appears in the app until a Super Admin resumes them.
            </p>
          )}
          {data && <Summary list={data} />}
          {data && (data.attention.length > 0 || data.upcoming.length > 0) && <Attention list={data} />}
          {data && (
            <EmergencyCard
              config={data.config}
              canManage={can("popups.emergency.manage")}
              onChanged={(config) => {
                list.set({ ...data, config });
                list.refresh();
              }}
            />
          )}

          <section aria-labelledby="campaigns-h" className="space-y-3">
            <h2 id="campaigns-h" className="sr-only">
              Campaigns
            </h2>
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
              <Segmented
                label="Show"
                compact
                options={(["all", "live", "scheduled", "draft", "paused", "ended", "archived"] as StateFilter[]).map((s) => ({
                  value: s,
                  label: `${s === "all" ? "All" : s === "draft" ? "Drafts" : s[0].toUpperCase() + s.slice(1)}${data && s !== "archived" ? ` ${count(s)}` : ""}`,
                }))}
                value={state}
                onChange={filter}
              />
              <div className="flex min-w-0 flex-1 gap-2">
                <SearchBox
                  value={q}
                  onChange={(v) => {
                    setQ(v);
                    setOffset(0);
                  }}
                  placeholder="Search names and headlines"
                  label="Search campaigns"
                />
                <label className="sr-only" htmlFor="popup-priority">
                  Priority
                </label>
                <Select
                  id="popup-priority"
                  value={priority}
                  onChange={(e) => {
                    setPriority(e.target.value as PopupPriority | "");
                    setOffset(0);
                  }}
                  className="w-auto min-w-[9rem]"
                >
                  <option value="">Any priority</option>
                  {PRIORITIES.map((p) => (
                    <option key={p} value={p}>
                      {PRIORITY[p].label}
                    </option>
                  ))}
                </Select>
              </div>
            </div>
            {list.loading && !data ? (
              <LoadingRows />
            ) : data && !data.items.length ? (
              <EmptyState
                icon={<SquareStack className="h-5 w-5" aria-hidden />}
                title={q || priority || state !== "all" ? "Nothing matches" : "No campaigns yet"}
                description={q || priority || state !== "all" ? "Try another filter or search." : "Start from a template: a feature reveal, a poll, a video or a maintenance notice."}
                action={
                  !q && !priority && state === "all" && can("popups.manage") ? (
                    <Button onClick={() => setCreating(true)}>
                      <Plus className="h-4 w-4" aria-hidden /> New campaign
                    </Button>
                  ) : undefined
                }
              />
            ) : (
              <ul className="space-y-3">
                {data?.items.map((c) => (
                  <CampaignRow key={c.id} item={c} canAnalytics={can("popups.analytics.read")} onChanged={list.reload} />
                ))}
              </ul>
            )}
            {data && <Pager total={data.total} limit={data.limit} offset={data.offset} onChange={setOffset} />}
          </section>

          {data && data.activity.length > 0 && (
            <section aria-labelledby="activity-h" className="space-y-3">
              <h2 id="activity-h" className="text-sm font-semibold text-paper">
                Recent activity
              </h2>
              <Card className="p-4">
                <ol className="space-y-2.5">
                  {data.activity.map((e) => (
                    <li key={e.id} className="text-xs">
                      <p className="flex flex-wrap items-center gap-x-2">
                        <span className="font-semibold text-paper">{actionLabel(e.action)}</span>
                        {typeof e.metadata?.name === "string" && e.targetType === "popup" && e.targetId ? (
                          <Link href={`/admin/popups/${e.targetId}`} className="text-accent hover:underline">
                            {e.metadata.name}
                          </Link>
                        ) : typeof e.metadata?.name === "string" ? (
                          <span className="text-paper/75">{e.metadata.name}</span>
                        ) : null}
                        <span className="text-paper/50">
                          <When at={e.createdAt} />
                        </span>
                      </p>
                      <p className="text-paper/55">
                        {actorLine({ actorEmail: e.actorEmail, actorRole: e.actorRole as never, metadata: e.metadata })}
                        {e.reason ? ` · “${e.reason}”` : ""}
                      </p>
                    </li>
                  ))}
                </ol>
                {can("audit.read") && (
                  <Link href="/admin/audit" className="mt-3 inline-block text-xs font-semibold text-accent hover:underline">
                    The whole audit log
                  </Link>
                )}
              </Card>
            </section>
          )}
        </>
      )}
      <NewCampaignDialog open={creating} onClose={() => setCreating(false)} templates={templates.data} />
    </div>
  );
}

function Summary({ list }: { list: PopupStudioList }) {
  const s = list.summary;
  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <MetricCard label="Live now" value={n(list.counts.live)} hint={`${n(list.counts.scheduled)} scheduled · ${n(s.campaigns)} not archived`} />
      <MetricCard label="Accounts reached" value={n(s.reached)} hint={`${n(s.reached30)} in the last 30 days`} />
      <MetricCard label="Shown, 7 days" value={n(s.shown7)} hint={`${n(s.clicked7)} pressed a button`} />
      <MetricCard label="Answers, 7 days" value={n(s.responses7)} hint={`${n(s.dismissed7)} chose Don't show again`} />
    </div>
  );
}

const ATTENTION: Record<AttentionItem["kind"], (a: AttentionItem) => string> = {
  paused_all: () => "Every popup is paused.",
  critical_live: (a) => `A critical campaign is live: ${a.name}.`,
  video_failing: (a) => `The video in ${a.name} couldn't play for ${n(a.count)} accounts.`,
  ending_soon: (a) => `${a.name} ends ${a.at ? ago(a.at) : "soon"}.`,
  paused_long: (a) => `${a.name} has been paused since ${a.at ? new Date(a.at).toLocaleDateString("en-GB", { day: "numeric", month: "short" }) : "a while"}.`,
};

function Attention({ list }: { list: PopupStudioList }) {
  return (
    <div className="grid gap-3 lg:grid-cols-2">
      {list.attention.length > 0 && (
        <Card className="p-4">
          <h2 className="mb-2 flex items-center gap-1.5 text-sm font-semibold text-paper">
            <TriangleAlert className="h-4 w-4 text-warning" aria-hidden /> Needs a look
          </h2>
          <ul className="space-y-1.5 text-sm text-paper/80">
            {list.attention.map((a, i) => (
              <li key={`${a.kind}-${a.id ?? i}`}>
                {a.id ? (
                  <Link href={`/admin/popups/${a.id}${a.kind === "video_failing" ? "/results" : ""}`} className="hover:underline">
                    {ATTENTION[a.kind](a)}
                  </Link>
                ) : (
                  ATTENTION[a.kind](a)
                )}
              </li>
            ))}
          </ul>
        </Card>
      )}
      {list.upcoming.length > 0 && (
        <Card className="p-4">
          <h2 className="mb-2 flex items-center gap-1.5 text-sm font-semibold text-paper">
            <CalendarClock className="h-4 w-4 text-paper/60" aria-hidden /> Coming up
          </h2>
          <ul className="space-y-1.5 text-sm">
            {list.upcoming.map((u) => (
              <li key={u.id} className="flex flex-wrap items-center justify-between gap-2">
                <Link href={`/admin/popups/${u.id}`} className="min-w-0 truncate text-paper hover:underline">
                  {u.name}
                </Link>
                <span className="text-xs text-paper/60">
                  <When at={u.startsAt} />
                </span>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}

function CampaignRow({ item: c, canAnalytics, onChanged }: { item: CampaignBrief; canAnalytics: boolean; onChanged: () => void }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const f = c.figures;

  async function duplicate() {
    setBusy(true);
    try {
      const out = await adminApi.post<AdminCampaign>(`popups/${c.id}/duplicate`);
      toast({ title: "Duplicated as a draft", description: out.name });
      onChanged();
    } catch (e) {
      toast({ title: "Not duplicated", description: e instanceof Error ? e.message : undefined, tone: "error" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <li>
      <Card className="p-4 sm:p-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <StateBadge state={c.state} />
              <PriorityBadge priority={c.priority} />
              <ModeBadge mode={c.mode} />
              {c.category && <span className="text-xs text-paper/50">{CATEGORY_LABEL[c.category]}</span>}
            </div>
            <Link href={`/admin/popups/${c.id}`} className="mt-2 block truncate text-[0.98rem] font-semibold text-paper hover:underline">
              {c.name}
            </Link>
            <p className="mt-0.5 truncate text-sm text-paper/65">{c.headline || "No headline yet"}</p>
            <p className="mt-1 text-xs text-paper/50">
              {AUDIENCE[c.audienceType]?.label ?? c.audienceType}
              {" · "}
              {c.startsAt ? (
                <>
                  {c.state === "scheduled" ? "starts" : "started"} <When at={c.startsAt} />
                </>
              ) : (
                <>
                  edited <When at={c.updatedAt} />
                </>
              )}
              {c.endsAt && (
                <>
                  {" · "}
                  {c.state === "ended" || c.state === "expired" ? "ended" : "ends"} <When at={c.endsAt} />
                </>
              )}
              {c.deliveryVersion > 1 && ` · version ${c.deliveryVersion}`}
            </p>
          </div>
          {f && (
            <dl className="tabular grid shrink-0 grid-cols-3 gap-4 text-right text-xs lg:w-72">
              <div>
                <dt className="text-paper/50">Reached</dt>
                <dd className="text-base font-semibold text-paper">{n(f.reached)}</dd>
              </div>
              <div>
                <dt className="text-paper/50">Main button</dt>
                <dd className="text-base font-semibold text-paper">{n(f.primary)}</dd>
              </div>
              <div>
                <dt className="text-paper/50">Don&apos;t show</dt>
                <dd className="text-base font-semibold text-paper">{n(f.dismissed)}</dd>
              </div>
            </dl>
          )}
        </div>
        <div className="mt-4 flex flex-wrap gap-2 border-t border-line pt-3">
          <LinkButton href={`/admin/popups/${c.id}`}>
            <Pencil className="h-3.5 w-3.5" aria-hidden /> {c.state === "archived" ? "Open" : "Edit"}
          </LinkButton>
          {canAnalytics && (c.publishedAt || c.mode === "test") && (
            <LinkButton href={`/admin/popups/${c.id}/results`}>
              <BarChart3 className="h-3.5 w-3.5" aria-hidden /> Results
            </LinkButton>
          )}
          <Button size="sm" variant="subtle" disabled={busy} onClick={() => void duplicate()}>
            <Copy className="h-3.5 w-3.5" aria-hidden /> Duplicate
          </Button>
        </div>
      </Card>
    </li>
  );
}
