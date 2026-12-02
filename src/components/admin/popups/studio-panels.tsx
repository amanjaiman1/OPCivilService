"use client";

/* Popup Studio's other panels: the emergency controls, the team's saved
   templates and the test list. */

import { useEffect, useState } from "react";
import { FlaskConical, LayoutTemplate, OctagonPause, Pencil, Play, Plus, ShieldAlert, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Field, Input } from "@/components/ui/form";
import { EmptyState } from "@/components/ui/misc";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { useToast } from "@/components/ui/toast";
import { ErrorPanel, LoadingRows, ReasonDialog, When } from "@/components/admin/ui";
import { adminApi, useAdmin } from "@/lib/platform/client";
import { ROLE_LABEL } from "@/lib/platform/roles";
import { MODE, PRIORITY } from "@/lib/popups/content";
import { POPUP_TEMPLATES } from "@/lib/popups/templates";
import type { PopupConfig, PopupTemplateRecord, TestAccount } from "@/lib/popups/types";
import { NewCampaignDialog, SaveTemplateDialog } from "./dialogs";
import { NumberField } from "./fields";

const LIMIT_FIELDS = [
  { key: "dailyCapNormal", label: "Normal and low a day", min: 1, max: 3, hint: "Per student, in their own day." },
  { key: "dailyCapHigh", label: "High a day", min: 0, max: 3, hint: "On top of the normal allowance." },
  { key: "dailyCapCritical", label: "Critical a day", min: 1, max: 4, hint: "On top of the others." },
  { key: "minGapMinutes", label: "Minutes between two popups", min: 5, max: 240, hint: "Critical ones wait 5 minutes at most." },
] as const;

type Limits = Pick<PopupConfig, (typeof LIMIT_FIELDS)[number]["key"]>;

/** The global pause and the delivery limits. Super Admins change them; everyone else sees them. */
export function EmergencyCard({ config, canManage, onChanged }: { config: PopupConfig; canManage: boolean; onChanged: (c: PopupConfig) => void }) {
  const toast = useToast();
  const confirm = useConfirm();
  const [pausing, setPausing] = useState(false);
  const [limits, setLimits] = useState<Limits>(config);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const changed = LIMIT_FIELDS.some((f) => limits[f.key] !== config[f.key]);

  useEffect(() => {
    if (!changed) setLimits(config);
    // Only the server's values are news here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [config]);

  async function patch(values: Record<string, unknown>, reason: string | null) {
    const out = await adminApi.patch<PopupConfig>("popups/config", { values, reason });
    onChanged(out);
    return out;
  }

  async function resume() {
    const ok = await confirm({
      title: "Resume popups?",
      description: "Campaigns that are live start appearing again at each student's next opening of the app.",
      confirmLabel: "Resume popups",
      tone: "default",
    });
    if (!ok) return;
    try {
      await patch({ paused: false }, null);
      toast({ title: "Popups resumed" });
    } catch (e) {
      toast({ title: "Not resumed", description: e instanceof Error ? e.message : undefined, tone: "error" });
    }
  }

  async function saveLimits() {
    setBusy(true);
    setError(null);
    try {
      await patch(Object.fromEntries(LIMIT_FIELDS.map((f) => [f.key, limits[f.key]])), null);
      toast({ title: "Limits saved" });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Not saved.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className={config.paused ? "border-danger/40 p-5" : "p-5"}>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-3">
          <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${config.paused ? "bg-danger/15 text-danger" : "bg-paper/[0.05] text-paper/70"}`}>
            <ShieldAlert className="h-5 w-5" aria-hidden />
          </span>
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-paper">Emergency controls</h2>
            {config.paused ? (
              <p className="mt-0.5 text-sm text-danger" role="status">
                Every popup is paused, since <When at={config.pausedAt} />
                {config.pausedByEmail ? ` (${config.pausedByEmail})` : ""}. {config.pauseReason ? `“${config.pauseReason}”` : ""}
              </p>
            ) : (
              <p className="mt-0.5 text-sm text-paper/65">Popups are running. Pausing stops every campaign at once, tests included, without changing any of them.</p>
            )}
          </div>
        </div>
        {canManage &&
          (config.paused ? (
            <Button onClick={() => void resume()}>
              <Play className="h-4 w-4" aria-hidden /> Resume popups
            </Button>
          ) : (
            <Button variant="danger" onClick={() => setPausing(true)}>
              <OctagonPause className="h-4 w-4" aria-hidden /> Pause every popup
            </Button>
          ))}
      </div>
      <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {LIMIT_FIELDS.map((f) =>
          canManage ? (
            <NumberField
              key={f.key}
              label={f.label}
              value={limits[f.key]}
              min={f.min}
              max={f.max}
              hint={`${f.hint} ${f.min} to ${f.max}.`}
              onChange={(v) => setLimits((l) => ({ ...l, [f.key]: v }))}
            />
          ) : (
            <div key={f.key}>
              <p className="text-[0.78rem] font-semibold text-paper/60">{f.label}</p>
              <p className="tabular mt-1 text-lg font-semibold text-paper">{config[f.key]}</p>
              <p className="text-[0.72rem] text-paper/55">{f.hint}</p>
            </div>
          ),
        )}
      </div>
      {canManage ? (
        changed && (
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <Button size="sm" onClick={() => void saveLimits()} disabled={busy}>
              {busy ? "Saving…" : "Save limits"}
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setLimits(config)} disabled={busy}>
              Undo
            </Button>
            {error && (
              <p role="alert" className="text-xs text-danger">
                {error}
              </p>
            )}
          </div>
        )
      ) : (
        <p className="mt-3 text-xs text-paper/55">Only a Super Admin can pause popups or change the limits.</p>
      )}
      <ReasonDialog
        open={pausing}
        onClose={() => setPausing(false)}
        title="Pause every popup?"
        description="No campaign or test appears anywhere until popups are resumed. One already on a student's screen closes when their app next hears from the server, unless it's critical: that stays until they close it."
        label="Why"
        confirmLabel="Pause every popup"
        onConfirm={async (reason) => {
          await patch({ paused: true }, reason);
          toast({ title: "Every popup is paused" });
        }}
      />
    </Card>
  );
}

/** The team's saved templates, and the built-in ones to start from. */
export function TemplatesPanel() {
  const list = useAdmin<PopupTemplateRecord[]>("popups/templates");
  const toast = useToast();
  const confirm = useConfirm();
  const [editing, setEditing] = useState<PopupTemplateRecord | null>(null);
  const [using, setUsing] = useState<string | null>(null);

  async function remove(t: PopupTemplateRecord) {
    const ok = await confirm({ title: "Remove this template?", description: `“${t.name}” stops being offered. Campaigns made from it don't change.`, confirmLabel: "Remove template" });
    if (!ok) return;
    try {
      await adminApi.del(`popups/templates/${t.id}`);
      toast({ title: "Template removed" });
      list.reload();
    } catch (e) {
      toast({ title: "Not removed", description: e instanceof Error ? e.message : undefined, tone: "error" });
    }
  }

  return (
    <div className="space-y-6">
      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-paper">Saved by your team</h2>
        <ErrorPanel error={list.error} onRetry={list.reload} />
        {list.loading && !list.data ? (
          <LoadingRows rows={2} />
        ) : list.data && !list.data.length ? (
          <EmptyState
            icon={<LayoutTemplate className="h-5 w-5" aria-hidden />}
            title="No saved templates yet"
            description="Open a campaign and choose Save as a template to keep its words and design for the team."
          />
        ) : (
          <ul className="grid gap-3 md:grid-cols-2">
            {list.data?.map((t) => (
              <li key={t.id}>
                <Card className="flex h-full flex-col p-4">
                  <p className="text-sm font-semibold text-paper">{t.name}</p>
                  <p className="mt-0.5 text-xs text-paper/60">{t.description ?? "No description."}</p>
                  <p className="mt-2 text-xs text-paper/50">
                    {MODE[t.mode].label} · {PRIORITY[t.priority].label} priority · edited <When at={t.updatedAt} />
                    {t.updatedByEmail ? ` by ${t.updatedByEmail}` : ""}
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2 border-t border-line pt-3">
                    <Button size="sm" onClick={() => setUsing(`saved:${t.id}`)}>
                      <Plus className="h-3.5 w-3.5" aria-hidden /> Use
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => setEditing(t)}>
                      <Pencil className="h-3.5 w-3.5" aria-hidden /> Rename
                    </Button>
                    <Button size="sm" variant="subtle" onClick={() => void remove(t)}>
                      <Trash2 className="h-3.5 w-3.5" aria-hidden /> Remove
                    </Button>
                  </div>
                </Card>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-paper">Built in</h2>
        <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {POPUP_TEMPLATES.map((t) => (
            <li key={t.key}>
              <Card className="flex h-full flex-col p-4">
                <p className="text-sm font-semibold text-paper">{t.name}</p>
                <p className="mt-0.5 flex-1 text-xs leading-relaxed text-paper/60">{t.description}</p>
                <p className="mt-2 text-xs text-paper/50">
                  {MODE[t.mode].label} · {PRIORITY[t.priority].label} priority
                </p>
                <div className="mt-3 border-t border-line pt-3">
                  <Button size="sm" variant="ghost" onClick={() => setUsing(t.key)}>
                    <Plus className="h-3.5 w-3.5" aria-hidden /> Use
                  </Button>
                </div>
              </Card>
            </li>
          ))}
        </ul>
      </section>
      <SaveTemplateDialog
        open={Boolean(editing)}
        existing={editing}
        draft={null}
        onClose={() => {
          setEditing(null);
          list.reload();
        }}
      />
      <NewCampaignDialog open={Boolean(using)} initial={using ?? undefined} templates={list.data} onClose={() => setUsing(null)} />
    </div>
  );
}

/** Accounts that get test campaigns and test sends. */
export function TestAccountsPanel() {
  const list = useAdmin<TestAccount[]>("popups/test-accounts");
  const toast = useToast();
  const [email, setEmail] = useState("");
  const [label, setLabel] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function add() {
    setBusy(true);
    setError(null);
    try {
      list.set(await adminApi.post<TestAccount[]>("popups/test-accounts", { email, label }));
      toast({ title: "Added to the test list", description: email });
      setEmail("");
      setLabel("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Not added.");
    } finally {
      setBusy(false);
    }
  }

  async function remove(t: TestAccount) {
    try {
      list.set(await adminApi.del<TestAccount[]>(`popups/test-accounts/${t.userId}`));
      toast({ title: "Removed from the test list", description: t.email });
    } catch (e) {
      toast({ title: "Not removed", description: e instanceof Error ? e.message : undefined, tone: "error" });
    }
  }

  return (
    <div className="space-y-4">
      <Card className="space-y-3 p-5">
        <div>
          <h2 className="text-sm font-semibold text-paper">Add a test account</h2>
          <p className="mt-0.5 text-xs leading-relaxed text-paper/60">
            Accounts on this list get test campaigns, and tests sent from the editor. Use accounts made for testing, or your own. Nothing shown to them is
            counted.
          </p>
        </div>
        <div className="grid gap-3 sm:grid-cols-[1fr_14rem_auto] sm:items-end">
          <Field label="Email" error={error}>
            <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="tester@example.com" />
          </Field>
          <Field label="Label" optional>
            <Input value={label} maxLength={60} onChange={(e) => setLabel(e.target.value)} placeholder="Android test phone" />
          </Field>
          <Button onClick={() => void add()} disabled={busy || !email.includes("@")}>
            <Plus className="h-4 w-4" aria-hidden /> {busy ? "Adding…" : "Add"}
          </Button>
        </div>
      </Card>
      <ErrorPanel error={list.error} onRetry={list.reload} />
      {list.loading && !list.data ? (
        <LoadingRows rows={2} />
      ) : list.data && !list.data.length ? (
        <EmptyState icon={<FlaskConical className="h-5 w-5" aria-hidden />} title="No test accounts yet" description="Tests can still go to you, from any campaign's editor." />
      ) : (
        <ul className="space-y-2">
          {list.data?.map((t) => (
            <li key={t.userId}>
              <Card className="flex flex-wrap items-center justify-between gap-3 p-4">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-paper">{t.email}</p>
                  <p className="text-xs text-paper/55">
                    {[t.label, t.addedAt ? `added ${new Date(t.addedAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}` : null, t.addedByEmail ? `by ${t.addedByEmail}` : null]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {t.role === "super_admin" && <span className="text-xs text-warning">Never sees popups: opening the app goes to the Admin Center</span>}
                  {t.role && <Badge tone="outline">{ROLE_LABEL[t.role]}</Badge>}
                  <Button size="sm" variant="subtle" onClick={() => void remove(t)}>
                    <Trash2 className="h-3.5 w-3.5" aria-hidden /> Remove
                  </Button>
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
