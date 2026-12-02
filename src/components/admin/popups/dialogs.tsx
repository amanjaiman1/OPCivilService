"use client";

/* Popup Studio's dialogs: publishing (or showing again as a new version),
   saving a campaign that's live, sending a test, starting a campaign and
   keeping one as a template. Each says what will happen before it does. */

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { CalendarClock, CircleAlert, FlaskConical, LayoutTemplate, Plus, RefreshCw, Send, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/form";
import { Segmented } from "@/components/ui/misc";
import { Modal } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { When, fromLocalInput, toLocalInput } from "@/components/admin/ui";
import { adminApi } from "@/lib/platform/client";
import { ROLE_LABEL, opensAdminCenter, type PlatformRole } from "@/lib/platform/roles";
import { AUDIENCE, MODE, PRIORITY } from "@/lib/popups/content";
import { POPUP_TEMPLATES, blankDefinition } from "@/lib/popups/templates";
import { parseDefinition } from "@/lib/popups/schema";
import type { AdminCampaign, AdminCampaignDetail, PopupTemplateRecord, TestAccount } from "@/lib/popups/types";
import { cn } from "@/lib/utils";
import type { Draft } from "./editor-state";
import { checklist } from "./review-section";
import { Check } from "./fields";
import { PriorityBadge, StateBadge, n } from "./common";

/** A key that makes a retried request harmless. */
export function requestKey(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") return crypto.randomUUID();
  const b = new Uint8Array(16);
  crypto.getRandomValues(b);
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

const message = (e: unknown, fallback: string) => (e instanceof Error ? e.message : fallback);

function Problems({ errors, warnings }: { errors: string[]; warnings: string[] }) {
  if (!errors.length && !warnings.length) return null;
  return (
    <div className="space-y-1.5">
      {errors.map((e) => (
        <p key={e} className="flex items-start gap-2 text-sm text-danger">
          <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden /> {e}
        </p>
      ))}
      {warnings.map((w) => (
        <p key={w} className="flex items-start gap-2 text-xs leading-relaxed text-warning">
          <TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden /> {w}
        </p>
      ))}
    </div>
  );
}

/**
 * Publish a draft (now or at a time), or show a campaign that has run again
 * as a new version. Saves what's unsaved first, and publishes exactly the
 * revision it then holds.
 */
export function PublishDialog({
  open,
  onClose,
  action,
  campaign,
  draft,
  prepare,
  canCritical,
  onDone,
}: {
  open: boolean;
  onClose: () => void;
  action: "publish" | "redistribute";
  campaign: AdminCampaignDetail;
  draft: Draft;
  prepare: () => Promise<number | null>;
  canCritical: boolean;
  onDone: (c: AdminCampaign) => void;
}) {
  const toast = useToast();
  const [when, setWhen] = useState<"now" | "later">("now");
  const [startsAt, setStartsAt] = useState("");
  const [endsAt, setEndsAt] = useState("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const key = useRef(requestKey());
  const draftRef = useRef(draft);
  draftRef.current = draft;

  useEffect(() => {
    if (!open) return;
    key.current = requestKey();
    const d = draftRef.current;
    const future = d.startsAt && Date.parse(d.startsAt) > Date.now() + 60_000;
    setWhen(future ? "later" : "now");
    const start = new Date(Date.now() + 60 * 60_000);
    start.setMinutes(0, 0, 0);
    setStartsAt(future ? toLocalInput(d.startsAt) : toLocalInput(start.toISOString()));
    setEndsAt(toLocalInput(d.endsAt && Date.parse(d.endsAt) > Date.now() ? d.endsAt : null));
    setReason("");
    setError(null);
  }, [open]);

  const { errors, warnings } = checklist(draft);
  const blockedCritical = draft.priority === "critical" && !canCritical;
  const estimate = campaign.estimate;

  async function go() {
    setBusy(true);
    setError(null);
    try {
      const revision = await prepare();
      if (revision === null) throw new Error("The latest changes aren't saved, so nothing was published. Fix what the editor says, then try again.");
      const out = await adminApi.post<AdminCampaign>(`popups/${campaign.id}/action`, {
        action,
        startsAt: when === "later" ? fromLocalInput(startsAt) : null,
        endsAt: fromLocalInput(endsAt),
        expectedRevision: revision,
        key: key.current,
        reason: reason.trim() || null,
      });
      toast({
        title: action === "redistribute" ? `Shown again as version ${out.deliveryVersion}` : out.state === "scheduled" ? "Scheduled" : "Published",
        description: out.name,
      });
      onDone(out);
      onClose();
    } catch (e) {
      setError(message(e, "Not published."));
    } finally {
      setBusy(false);
    }
  }

  const title = action === "redistribute" ? "Show it again as a new version" : "Publish campaign";
  return (
    <Modal
      open={open}
      onClose={() => !busy && onClose()}
      title={title}
      description={campaign.name}
      className="sm:max-w-lg"
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button onClick={() => void go()} disabled={busy || errors.length > 0 || blockedCritical}>
            {action === "redistribute" ? <RefreshCw className="h-4 w-4" aria-hidden /> : when === "later" ? <CalendarClock className="h-4 w-4" aria-hidden /> : <Send className="h-4 w-4" aria-hidden />}
            {busy ? "Working…" : action === "redistribute" ? "Show it again" : when === "later" ? "Schedule" : "Publish now"}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {action === "redistribute" && (
          <p className="text-sm leading-relaxed text-paper/75">
            Everyone in the audience can see it again, including students who closed it, as version {campaign.deliveryVersion + 1}. Students who chose
            Don&apos;t show again still won&apos;t. The figures for earlier versions are kept.
          </p>
        )}
        <dl className="grid grid-cols-[7.5rem_1fr] gap-x-3 gap-y-1.5 text-sm">
          <dt className="text-paper/55">Headline</dt>
          <dd className="text-paper">{draft.definition.content.headline || "No headline yet"}</dd>
          <dt className="text-paper/55">Priority</dt>
          <dd className="text-paper">{PRIORITY[draft.priority].label}</dd>
          <dt className="text-paper/55">Delivery</dt>
          <dd className="text-paper">{MODE[draft.mode].label}</dd>
          <dt className="text-paper/55">Audience</dt>
          <dd className="text-paper">
            {AUDIENCE[draft.audience.type].label}
            {estimate?.estimate !== null && estimate?.estimate !== undefined && <span className="text-paper/65"> · about {n(estimate.estimate)} accounts</span>}
          </dd>
        </dl>
        {estimate?.notes.map((x) => (
          <p key={x} className="text-xs text-paper/55">
            {x}
          </p>
        ))}
        <Segmented
          label="When"
          options={[
            { value: "now", label: "Now" },
            { value: "later", label: "At a set time" },
          ]}
          value={when}
          onChange={setWhen}
        />
        {when === "later" && (
          <Field label="Starts" hint="In your time zone.">
            <Input type="datetime-local" value={startsAt} onChange={(e) => setStartsAt(e.target.value)} />
          </Field>
        )}
        <Field label="Ends" optional hint="Leave it empty to run until you end it.">
          <Input type="datetime-local" value={endsAt} onChange={(e) => setEndsAt(e.target.value)} />
        </Field>
        {action === "redistribute" && (
          <Field label="Why" optional hint="Kept in the audit log.">
            <Input value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} placeholder="The date in it changed" />
          </Field>
        )}
        {campaign.overlaps.length > 0 && (
          <div className="space-y-1.5 rounded-xl border border-line p-3">
            <p className="text-xs font-semibold text-paper/70">Also running then: a student sees one popup per opening, so these take turns.</p>
            <ul className="space-y-1">
              {campaign.overlaps.slice(0, 5).map((o) => (
                <li key={o.id} className="flex flex-wrap items-center gap-1.5 text-xs text-paper/70">
                  <span className="font-medium text-paper">{o.name}</span>
                  <StateBadge state={o.state} />
                  <PriorityBadge priority={o.priority} />
                </li>
              ))}
            </ul>
          </div>
        )}
        {blockedCritical && <p className="text-sm font-medium text-warning">Only a Super Admin can publish a critical campaign.</p>}
        <Problems errors={errors} warnings={warnings} />
        {error && (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        )}
      </div>
    </Modal>
  );
}

/**
 * Saving changes to a campaign students may be seeing: in place, or as a
 * new version everyone sees again.
 */
export function LiveSaveDialog({
  open,
  onClose,
  campaign,
  run,
}: {
  open: boolean;
  onClose: () => void;
  campaign: AdminCampaignDetail;
  run: (again: boolean, reason: string) => Promise<string | null>;
}) {
  const [again, setAgain] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!open) return;
    setAgain(false);
    setReason("");
    setError(null);
  }, [open]);
  const ended = campaign.state === "ended" || campaign.state === "expired";

  async function go() {
    setBusy(true);
    setError(null);
    const problem = await run(again, reason.trim());
    setBusy(false);
    if (problem) setError(problem);
    else onClose();
  }

  return (
    <Modal
      open={open}
      onClose={() => !busy && onClose()}
      title="Save changes"
      description={campaign.name}
      className="sm:max-w-md"
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button onClick={() => void go()} busy={busy}>
            {busy ? "Saving…" : again ? "Save and show again" : "Save"}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <p className="text-sm leading-relaxed text-paper/75">
          {ended
            ? "It has ended, so saving changes nothing students see unless you show it again."
            : "It's published. Students who haven't seen it yet get this version; anyone who has already seen it won't see it again, unless you show it again."}
        </p>
        <div role="radiogroup" aria-label="How to save" className="space-y-2">
          {[
            { v: false, title: ended ? "Save only" : "Update in place", text: ended ? "Keep the changes for later." : "Same version: nobody sees it twice because of this change." },
            {
              v: true,
              title: "Save and show it again",
              text: `A new version (${campaign.deliveryVersion + 1}): everyone in the audience can see it once more, except students who chose Don't show again.`,
            },
          ].map((o) => (
            <button
              key={String(o.v)}
              type="button"
              role="radio"
              aria-checked={again === o.v}
              onClick={() => setAgain(o.v)}
              className={cn("w-full rounded-xl border p-3 text-left", again === o.v ? "border-accent/50 bg-accent/10" : "border-line hover:border-paper/25")}
            >
              <span className={cn("block text-sm font-semibold", again === o.v ? "text-accent" : "text-paper")}>{o.title}</span>
              <span className="mt-0.5 block text-xs text-paper/60">{o.text}</span>
            </button>
          ))}
        </div>
        {again && (
          <Field label="Why" optional hint="Kept in the audit log.">
            <Input value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} />
          </Field>
        )}
        {error && (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        )}
      </div>
    </Modal>
  );
}

/** A test: the campaign as saved, to you or to accounts on the test list. Never counted. */
export function TestSendDialog({
  open,
  onClose,
  campaign,
  me,
  prepare,
  onSent,
  note,
  check,
}: {
  open: boolean;
  onClose: () => void;
  campaign: AdminCampaignDetail;
  me: { userId: string; email: string | null; role: PlatformRole };
  prepare: () => Promise<number | null>;
  onSent: () => void;
  /** Anything about what the test will contain, like changes that aren't saved. */
  note?: string | null;
  /** What the test will contain, for the checks: by default the saved campaign. */
  check?: Pick<Draft, "definition">;
}) {
  const toast = useToast();
  const [chosen, setChosen] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // A Super Admin account is sent to the Admin Center whenever it opens the app, so a test never reaches one.
  const reachable = (role: PlatformRole | null) => !opensAdminCenter(role);
  useEffect(() => {
    if (!open) return;
    setChosen(reachable(me.role) ? [me.userId] : []);
    setError(null);
  }, [open, me.userId, me.role]);

  const people: (TestAccount & { me?: boolean })[] = useMemo(() => {
    const list: (TestAccount & { me?: boolean })[] = [{ userId: me.userId, email: me.email ?? "You", label: "You", role: me.role, me: true }];
    for (const t of campaign.testAccounts) if (t.userId !== me.userId) list.push(t);
    return list;
  }, [campaign.testAccounts, me.userId, me.email, me.role]);

  // A test needs the content complete, as the server checks it; audience and dates don't matter to a test.
  const complete = parseDefinition((check ?? campaign).definition, { draft: false });
  const errors = complete.ok ? [] : [complete.error];

  async function send() {
    setBusy(true);
    setError(null);
    try {
      const revision = await prepare();
      if (revision === null) throw new Error("The latest changes aren't saved, so no test was sent.");
      const out = await adminApi.post<{ sent: number }>(`popups/${campaign.id}/test`, { recipients: chosen });
      toast({ title: `Test sent to ${out.sent} ${out.sent === 1 ? "account" : "accounts"}`, description: "It appears the next time each one has the app open." });
      onSent();
      onClose();
    } catch (e) {
      setError(message(e, "Not sent."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={() => !busy && onClose()}
      title="Send a test"
      description="The campaign as saved, shown in the app at the next safe moment."
      className="sm:max-w-md"
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button onClick={() => void send()} disabled={!chosen.length} busy={busy}>
            <FlaskConical className="h-4 w-4" aria-hidden /> {busy ? "Sending…" : "Send test"}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <p className="text-xs leading-relaxed text-paper/65">
          A test waits up to 24 hours for each account to open the app (signed in as that account, in a browser or the installed app). It
          isn&apos;t counted in the figures, answers to it aren&apos;t kept, and it doesn&apos;t need the campaign to be published. Super Admin
          accounts can&apos;t receive one: opening the app takes them to the Admin Center.
        </p>
        {note && <p className="text-xs font-medium text-warning">{note}</p>}
        <fieldset className="space-y-2.5">
          <legend className="mb-1 text-[0.78rem] font-semibold text-paper/60">Send to (up to 10)</legend>
          {people.map((p) => (
            <Check
              key={p.userId}
              checked={chosen.includes(p.userId)}
              disabled={!reachable(p.role) || (!chosen.includes(p.userId) && chosen.length >= 10)}
              onChange={(on) => setChosen((c) => (on ? [...c, p.userId] : c.filter((x) => x !== p.userId)))}
              label={p.me ? `You (${p.email})` : p.email}
              description={
                reachable(p.role)
                  ? [p.me ? null : p.label, p.role ? ROLE_LABEL[p.role] : null].filter(Boolean).join(" · ") || undefined
                  : "Super Admin: opening the app goes to the Admin Center, so a test can't appear."
              }
            />
          ))}
          {!campaign.testAccounts.length && <p className="text-xs text-paper/55">No accounts on the test list yet. Add them on Popup Studio&apos;s Test accounts tab.</p>}
        </fieldset>
        {campaign.tests.length > 0 && (
          <div>
            <p className="mb-1 text-[0.78rem] font-semibold text-paper/60">Tests sent</p>
            <ul className="space-y-1 text-xs text-paper/65">
              {campaign.tests.slice(0, 6).map((t) => (
                <li key={`${t.userId}-${t.sentAt}`}>
                  {t.email}: revision {t.revision}, sent <When at={t.sentAt} />, {t.shownAt ? <>shown <When at={t.shownAt} /></> : Date.parse(t.expiresAt) < Date.now() ? "expired unseen" : "not shown yet"}
                </li>
              ))}
            </ul>
          </div>
        )}
        <Problems errors={errors} warnings={[]} />
        {error && (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        )}
      </div>
    </Modal>
  );
}

/** Start a campaign: from a built-in template, a saved one, or nothing. */
export function NewCampaignDialog({
  open,
  onClose,
  templates,
  initial = "feature_reveal",
}: {
  open: boolean;
  onClose: () => void;
  templates: PopupTemplateRecord[] | null;
  /** A built-in template's key, `saved:<id>` for a saved one, or "blank". */
  initial?: string;
}) {
  const router = useRouter();
  const [choice, setChoice] = useState<string>(initial);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const touched = useRef(false);
  const templatesRef = useRef(templates);
  templatesRef.current = templates;

  useEffect(() => {
    if (!open) return;
    setChoice(initial);
    const t = POPUP_TEMPLATES.find((x) => x.key === initial) ?? templatesRef.current?.find((x) => `saved:${x.id}` === initial);
    setName(t?.name ?? "");
    touched.current = false;
    setError(null);
  }, [open, initial]);

  const pick = (key: string, label: string) => {
    setChoice(key);
    if (!touched.current) setName(label);
  };

  async function create() {
    setBusy(true);
    setError(null);
    try {
      const builtIn = POPUP_TEMPLATES.find((t) => t.key === choice);
      const saved = templates?.find((t) => `saved:${t.id}` === choice);
      const fields = builtIn
        ? {
            name,
            priority: builtIn.priority,
            mode: builtIn.mode,
            definition: builtIn.build(new Date()),
            audience: builtIn.audience,
            delivery: builtIn.delivery,
            templateKey: builtIn.key,
          }
        : saved
          ? { name, priority: saved.priority, mode: saved.mode, definition: saved.definition, audience: { type: "all" }, delivery: saved.delivery, templateKey: saved.base }
          : { name, priority: "normal", mode: "once", definition: blankDefinition(), audience: { type: "all" }, delivery: {}, templateKey: null };
      const out = await adminApi.post<AdminCampaign>("popups", fields);
      onClose();
      router.push(`/admin/popups/${out.id}`);
    } catch (e) {
      setError(message(e, "Not created."));
    } finally {
      setBusy(false);
    }
  }

  // A function, not a component: a component made here would be new on every render and lose focus.
  const option = (value: string, title: string, text: string) => (
    <button
      key={value}
      type="button"
      role="radio"
      aria-checked={choice === value}
      onClick={() => pick(value, value === "blank" ? "" : title)}
      className={cn("rounded-xl border p-3 text-left transition-colors", choice === value ? "border-accent/50 bg-accent/10" : "border-line hover:border-paper/25")}
    >
      <span className={cn("block text-sm font-semibold", choice === value ? "text-accent" : "text-paper")}>{title}</span>
      <span className="mt-0.5 block text-xs leading-relaxed text-paper/60">{text}</span>
    </button>
  );

  return (
    <Modal
      open={open}
      onClose={() => !busy && onClose()}
      title="New campaign"
      description="Start from a template and change anything, or from a blank popup. It's a draft until you publish it."
      className="sm:max-w-3xl"
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button onClick={() => void create()} disabled={name.trim().length < 3} busy={busy}>
            <Plus className="h-4 w-4" aria-hidden /> {busy ? "Creating…" : "Create draft"}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label="Campaign name" hint="For the Admin Center only. 3 to 120 characters.">
          <Input
            value={name}
            maxLength={120}
            data-autofocus
            onChange={(e) => {
              touched.current = true;
              setName(e.target.value);
            }}
          />
        </Field>
        <div role="radiogroup" aria-label="Start from" className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {POPUP_TEMPLATES.map((t) => option(t.key, t.name, t.description))}
          {option("blank", "Blank", "A headline, a paragraph and a Got it button, to fill in.")}
        </div>
        {templates && templates.length > 0 && (
          <div>
            <p className="mb-2 flex items-center gap-1.5 text-[0.78rem] font-semibold text-paper/60">
              <LayoutTemplate className="h-3.5 w-3.5" aria-hidden /> Saved by your team
            </p>
            <div role="radiogroup" aria-label="Saved templates" className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {templates.map((t) => option(`saved:${t.id}`, t.name, t.description ?? "No description."))}
            </div>
          </div>
        )}
        {error && (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        )}
      </div>
    </Modal>
  );
}

/** Keep a campaign's design and words as a template for the team. */
export function SaveTemplateDialog({ open, onClose, draft, existing }: { open: boolean; onClose: () => void; draft: Draft | null; existing?: PopupTemplateRecord | null }) {
  const toast = useToast();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!open) return;
    setName(existing?.name ?? (draft ? draft.name.slice(0, 80) : ""));
    setDescription(existing?.description ?? "");
    setError(null);
  }, [open, existing, draft]);

  async function save() {
    const src = existing ?? (draft ? { priority: draft.priority, mode: draft.mode, definition: draft.definition, delivery: draft.delivery, base: draft.templateKey } : null);
    if (!src) return;
    setBusy(true);
    setError(null);
    try {
      const fields = { name, description: description || null, base: src.base, priority: src.priority, mode: src.mode, definition: src.definition, delivery: src.delivery };
      if (existing) await adminApi.patch(`popups/templates/${existing.id}`, fields);
      else await adminApi.post("popups/templates", fields);
      toast({ title: existing ? "Template saved" : "Saved as a template", description: name });
      onClose();
    } catch (e) {
      setError(message(e, "Not saved."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={() => !busy && onClose()}
      title={existing ? "Edit template" : "Save as a template"}
      description={existing ? undefined : "The words, design, buttons and delivery mode, for anyone in the team to start from. The audience and dates aren't kept."}
      className="sm:max-w-md"
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button onClick={() => void save()} disabled={name.trim().length < 3} busy={busy}>
            {busy ? "Saving…" : "Save template"}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label="Name" hint="3 to 80 characters.">
          <Input value={name} maxLength={80} onChange={(e) => setName(e.target.value)} data-autofocus />
        </Field>
        <Field label="What it's for" optional hint="Up to 200 characters.">
          <Textarea value={description} maxLength={200} onChange={(e) => setDescription(e.target.value)} className="min-h-[64px]" />
        </Field>
        {error && (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        )}
      </div>
    </Modal>
  );
}
