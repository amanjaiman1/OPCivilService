"use client";

/* Who may see the campaign. Worked out when each student's app asks,
   never stored per student, so an audience counts whoever matches at the
   time: a new account joins "New students" the moment it's created. */

import { useEffect, useState } from "react";
import { Plus, Users, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/form";
import { Chip } from "@/components/ui/misc";
import { adminApi } from "@/lib/platform/client";
import { AUDIENCE, PLATFORM_LABEL } from "@/lib/popups/content";
import { LIMITS } from "@/lib/popups/schema";
import { AUDIENCE_TYPES, PLATFORMS, type AudienceEstimate, type AudienceType, type PopupAudience, type PopupPlatform } from "@/lib/popups/types";
import type { UserPage } from "@/lib/platform/types";
import { cn } from "@/lib/utils";
import { EditorSection, NumberField } from "./fields";
import { n } from "./common";
import { ThreeBody } from "@/components/ui/loaders";

const thisYear = new Date().getFullYear();
const EXAM_YEARS = Array.from({ length: 5 }, (_, i) => String(thisYear + i));

export function AudienceSection({
  audience,
  onAudience,
  testMode,
  welcomeMode,
  estimate,
  estimateCurrent,
  knownEmails,
  disabled,
}: {
  audience: PopupAudience;
  onAudience: (a: PopupAudience) => void;
  testMode: boolean;
  welcomeMode: boolean;
  estimate: AudienceEstimate | null;
  /** The estimate is for this audience, not one saved earlier. */
  estimateCurrent: boolean;
  knownEmails: Record<string, string>;
  disabled: boolean;
}) {
  const set = (patch: Partial<PopupAudience>) => onAudience({ ...audience, ...patch });
  const choose = (type: AudienceType) => {
    const next: PopupAudience = { type, platforms: audience.platforms, examYears: audience.examYears };
    if (type === "new") next.withinDays = 14;
    if (type === "active") next.days = 7;
    if (type === "inactive") next.days = 14;
    if (type === "accounts") next.accounts = audience.accounts ?? [];
    onAudience(next);
  };
  const types = AUDIENCE_TYPES.filter((t) => (testMode ? t === "test_accounts" : t !== "test_accounts" || audience.type === "test_accounts"));

  return (
    <div className="space-y-4">
      <EditorSection title="Who sees it" description="Suspended accounts never do. Each student's app asks when it opens, so someone who matches later is included then.">
        {testMode ? (
          <p className="text-sm text-paper/75">A test campaign goes only to accounts on the test list, and is never counted in the figures.</p>
        ) : (
          <div role="radiogroup" aria-label="Audience" className="grid gap-2 sm:grid-cols-2">
            {types.map((t) => {
              const on = audience.type === t;
              return (
                <button
                  key={t}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  disabled={disabled}
                  onClick={() => choose(t)}
                  className={cn("rounded-xl border p-3 text-left transition-colors", on ? "border-accent/50 bg-accent/10" : "border-line hover:border-paper/25", disabled && "opacity-60")}
                >
                  <span className={cn("block text-sm font-semibold", on ? "text-accent" : "text-paper")}>{AUDIENCE[t].label}</span>
                  <span className="mt-0.5 block text-xs leading-relaxed text-paper/60">{AUDIENCE[t].description}</span>
                </button>
              );
            })}
          </div>
        )}
        {welcomeMode && audience.type !== "test_accounts" && (
          <p className="text-xs text-paper/60">Its delivery mode is Welcome, so only accounts within the welcome age see it, whoever else the audience includes.</p>
        )}
        {audience.type === "new" && (
          <NumberField label="Created within" value={audience.withinDays ?? 14} min={1} max={90} suffix="days" disabled={disabled} onChange={(withinDays) => set({ withinDays })} />
        )}
        {(audience.type === "active" || audience.type === "inactive") && (
          <NumberField
            label={audience.type === "active" ? "Seen within" : "Away for at least"}
            value={audience.days ?? (audience.type === "active" ? 7 : 14)}
            min={1}
            max={365}
            suffix="days"
            hint={
              audience.type === "active"
                ? "Days between this visit and the one before it. Accounts with only one visit on record aren't included."
                : "Days since the visit before this one. Accounts with only one visit on record aren't included."
            }
            disabled={disabled}
            onChange={(days) => set({ days })}
          />
        )}
        {audience.type === "accounts" && (
          <AccountPicker ids={audience.accounts ?? []} onChange={(accounts) => set({ accounts })} knownEmails={knownEmails} disabled={disabled} />
        )}
      </EditorSection>

      {!testMode && (
        <EditorSection title="Narrow it" description="Optional. Nothing chosen here means everyone in the audience.">
          <fieldset disabled={disabled}>
            <legend className="mb-2 text-[0.78rem] font-semibold text-paper/60">Only on</legend>
            <div className="flex flex-wrap gap-2">
              {PLATFORMS.map((p: PopupPlatform) => {
                const on = (audience.platforms ?? []).includes(p);
                return (
                  <Chip
                    key={p}
                    type="button"
                    active={on}
                    aria-pressed={on}
                    onClick={() => {
                      const list = on ? (audience.platforms ?? []).filter((x) => x !== p) : [...(audience.platforms ?? []), p];
                      set({ platforms: list.length ? list : undefined });
                    }}
                  >
                    {PLATFORM_LABEL[p]}
                  </Chip>
                );
              })}
            </div>
            <p className="mt-1.5 text-[0.72rem] text-paper/55">What each app says it is when it opens. The Android and iPhone apps aren&apos;t out yet.</p>
          </fieldset>
          <fieldset disabled={disabled}>
            <legend className="mb-2 text-[0.78rem] font-semibold text-paper/60">Only students preparing for</legend>
            <div className="flex flex-wrap gap-2">
              {EXAM_YEARS.map((y) => {
                const on = (audience.examYears ?? []).includes(y);
                return (
                  <Chip
                    key={y}
                    type="button"
                    active={on}
                    aria-pressed={on}
                    onClick={() => {
                      const list = on ? (audience.examYears ?? []).filter((x) => x !== y) : [...(audience.examYears ?? []), y];
                      set({ examYears: list.length ? list.sort() : undefined });
                    }}
                  >
                    {y}
                  </Chip>
                );
              })}
            </div>
            <p className="mt-1.5 text-[0.72rem] text-paper/55">Read from the target exam in each student&apos;s profile. Students who haven&apos;t set one are left out.</p>
          </fieldset>
        </EditorSection>
      )}

      <EditorSection title="How many">
        {estimate ? (
          <div className="space-y-1">
            <p className="flex items-center gap-2 text-sm text-paper">
              <Users className="h-4 w-4 text-paper/55" aria-hidden />
              <span className="tabular text-lg font-semibold">{estimate.estimate === null ? "Unknown" : n(estimate.estimate)}</span>
              <span className="text-paper/60">accounts, estimated</span>
            </p>
            <p className="text-xs text-paper/60">{estimate.basis}.</p>
            {estimate.notes.map((x) => (
              <p key={x} className="text-xs text-paper/55">
                {x}
              </p>
            ))}
            {!estimateCurrent && <p className="text-xs text-warning">This is for the audience as last saved. Save to count the one above.</p>}
            <p className="pt-1 text-xs text-paper/50">Not everyone opens the app while a campaign runs, so fewer will see it.</p>
          </div>
        ) : (
          <p className="text-xs text-paper/55">Saved campaigns show an estimate here.</p>
        )}
      </EditorSection>
    </div>
  );
}

/** Accounts by email: found through Users, kept as account ids. */
function AccountPicker({
  ids,
  onChange,
  knownEmails,
  disabled,
}: {
  ids: string[];
  onChange: (ids: string[]) => void;
  knownEmails: Record<string, string>;
  disabled: boolean;
}) {
  const [q, setQ] = useState("");
  const [found, setFound] = useState<{ id: string; email: string; suspended: boolean }[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [emails, setEmails] = useState<Record<string, string>>({});
  const names = { ...knownEmails, ...emails };

  useEffect(() => {
    const term = q.trim();
    if (term.length < 3) {
      setFound([]);
      setError(null);
      return;
    }
    let live = true;
    const t = window.setTimeout(() => {
      setBusy(true);
      adminApi
        .get<UserPage>(`users?q=${encodeURIComponent(term)}&limit=8`)
        .then((p) => {
          if (!live) return;
          setFound(p.items.map((u) => ({ id: u.id, email: u.email, suspended: u.suspended })));
          setError(null);
        })
        .catch((e: unknown) => live && setError(e instanceof Error ? e.message : "Couldn't search."))
        .finally(() => live && setBusy(false));
    }, 350);
    return () => {
      live = false;
      window.clearTimeout(t);
    };
  }, [q]);

  const add = (u: { id: string; email: string }) => {
    if (ids.includes(u.id) || ids.length >= LIMITS.accounts) return;
    setEmails((m) => ({ ...m, [u.id]: u.email }));
    onChange([...ids, u.id]);
  };

  return (
    <div className="space-y-3">
      <Field label="Find an account" hint={`By email, at least 3 characters. Up to ${LIMITS.accounts} accounts.`} error={error}>
        <Input value={q} disabled={disabled} type="search" onChange={(e) => setQ(e.target.value)} placeholder="name@example.com" />
      </Field>
      {busy && (
        <p className="inline-flex items-center gap-1.5 text-xs text-paper/55" role="status">
          <ThreeBody size="inline" /> Searching…
        </p>
      )}
      {found.length > 0 && (
        <ul className="space-y-1.5" aria-label="Matching accounts">
          {found.map((u) => (
            <li key={u.id} className="flex items-center justify-between gap-2 rounded-xl border border-line px-3 py-2 text-sm">
              <span className="min-w-0 truncate text-paper/80">
                {u.email}
                {u.suspended && <span className="ml-2 text-xs text-danger">suspended</span>}
              </span>
              <Button size="sm" variant="ghost" disabled={disabled || ids.includes(u.id)} onClick={() => add(u)}>
                <Plus className="h-3.5 w-3.5" aria-hidden /> {ids.includes(u.id) ? "Added" : "Add"}
              </Button>
            </li>
          ))}
        </ul>
      )}
      <div>
        <p className="mb-1.5 text-[0.78rem] font-semibold text-paper/60">
          Chosen: {ids.length.toLocaleString("en-IN")} {ids.length === 1 ? "account" : "accounts"}
        </p>
        {ids.length ? (
          <ul className="flex flex-wrap gap-1.5">
            {ids.map((id) => (
              <li key={id} className="inline-flex items-center gap-1 rounded-full border border-line bg-paper/[0.04] py-1 pl-3 pr-1 text-xs text-paper/75">
                {names[id] ?? `Account ${id.slice(0, 8)}`}
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => onChange(ids.filter((x) => x !== id))}
                  aria-label={`Remove ${names[id] ?? "this account"}`}
                  className="grid h-6 w-6 place-items-center rounded-full text-paper/45 hover:bg-paper/10 hover:text-paper"
                >
                  <X className="h-3 w-3" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-xs text-paper/50">None yet.</p>
        )}
      </div>
    </div>
  );
}
