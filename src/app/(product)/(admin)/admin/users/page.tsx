"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Ban, RotateCcw, Users, Wrench } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { Field, Select } from "@/components/ui/form";
import { useToast } from "@/components/ui/toast";
import { AdminHeader, ErrorPanel, HistoryList, LoadingRows, Pager, ReasonDialog, SearchBox, When } from "@/components/admin/ui";
import { useAdminActor } from "@/components/admin/admin-context";
import { Ago, OnlineNow, PresenceDot, exactTime, isOnline, lasted, soFar, useDbNow, useRefreshWhenVisitsMayEnd } from "@/components/admin/users/activity";
import { ActivityOverview } from "@/components/admin/users/overview";
import { ActiveFilters, FilterButton, FilterPanel } from "@/components/admin/users/filters";
import { SortMenu } from "@/components/admin/users/sort-menu";
import { StatusBadges, UserTable } from "@/components/admin/users/user-table";
import { adminApi, useAdmin } from "@/lib/platform/client";
import type { ViewReport } from "@/lib/platform/admin-refresh";
import type { LiveArea } from "@/lib/platform/live";
import { ROLE_LABEL } from "@/lib/platform/roles";
import { REVIEW_STATUS } from "@/lib/platform/content";
import { SUSPENSION_LENGTHS } from "@/lib/platform/validate";
import {
  DEFAULT_VIEW,
  activeFilters,
  isDefaultView,
  usersApiPath,
  viewFromParams,
  viewToParams,
  withoutFilter,
  type UserActivity,
  type UserView,
} from "@/lib/platform/user-directory";
import type { UserDetail, UserPage, VisitsStatus } from "@/lib/platform/types";
import { cn } from "@/lib/utils";

/* ════════════════════════════════════════════════════════════════
   ADMIN → USERS (Project PULSE)
   Every account, the most recently active first: those on the site now,
   then everyone else from the latest to the earliest, then those with no
   recorded activity. The overview counts every account; the filters,
   the search and the order are applied by the database to all of them
   before a page is cut (supabase/migrations/20261229120000_admin_users_activity.sql).

   Live: an account arriving, leaving or coming back reloads the list
   (live area "activity", at most every few seconds), and a visit that
   ends without a word is caught when its time is up, by the database's
   clock. While the pointer, the keyboard or the account dialog is on the
   list, rows don't move under it: a new order waits, says so, and goes
   on screen as soon as they leave (or on Show).
   ════════════════════════════════════════════════════════════════ */

/** Visit times come with every answer here: how they fared, for Refresh Data's status panel. */
function visitsReport(answer: { visits?: VisitsStatus } | null): ViewReport {
  switch (answer?.visits) {
    case "not_set_up":
      return { also: { visits: { state: "unavailable", problem: "Run supabase/migrations/20261215120000_presence.sql to record visits." } } };
    case "failed":
      return { also: { visits: { state: "failed", problem: "Visit times couldn't be loaded. Account details are up to date." } } };
    default:
      return { also: { visits: { state: "updated" } } };
  }
}

const LIMIT = 25;
/** What the list shows: accounts, roles and visits. Reviews and feedback move nothing here (the account dialog follows those). */
const LIST_LIVE: readonly LiveArea[] = ["users", "access", "activity"];
/** After the pointer or a tap leaves the list, how long before a waiting update goes on screen. */
const SETTLE_MS = 700;
const TOUCH_HOLD_MS = 2_500;

const n = (v: number) => v.toLocaleString("en-IN");

function fromAddress(): { view: UserView; id: string | null } {
  if (typeof window === "undefined") return { view: DEFAULT_VIEW, id: null };
  const params = new URLSearchParams(window.location.search);
  // "?id=…" opens one account, for links from Reviews and Feedback.
  const id = params.get("id");
  return { view: viewFromParams(params), id: id && /^[0-9a-f-]{36}$/i.test(id) ? id.toLowerCase() : null };
}

/** The same accounts in the same order: an update that only changes what rows say can go straight on screen. */
const sameRows = (a: UserPage, b: UserPage) => a.items.length === b.items.length && a.items.every((u, i) => u.id === b.items[i]?.id);

/**
 * What the list draws. A new answer for the same address that would move
 * rows waits while `holding()` says the admin is on the list; anything
 * else (another filter, page or order, a change made here) goes on screen
 * at once.
 */
function useSteadyPage(data: UserPage | null, path: string, holding: () => boolean, force: React.MutableRefObject<boolean>) {
  const [state, setState] = useState<{ shown: UserPage | null; path: string | null; pending: UserPage | null }>({ shown: null, path: null, pending: null });
  const current = useRef(state);
  current.current = state;
  useEffect(() => {
    const s = current.current;
    // Nothing new (the address changed and its answer isn't here yet, or this one is already placed).
    if (!data || s.shown === data || s.pending === data) return;
    const wait = !force.current && s.shown !== null && s.path === path && !sameRows(s.shown, data) && holding();
    force.current = false;
    setState(wait ? { ...s, pending: data } : { shown: data, path, pending: null });
  }, [data, path, holding, force]);
  const release = useCallback(() => setState((s) => (s.pending ? { shown: s.pending, path: s.path, pending: null } : s)), []);
  return { page: state.shown, shownFor: state.path, pending: state.pending !== null, release };
}

export default function AdminUsersPage() {
  const [start] = useState(fromAddress);
  const [view, setView] = useState<UserView>(start.view);
  const [offset, setOffset] = useState(0);
  const [open, setOpen] = useState<string | null>(start.id);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const filterButton = useRef<HTMLButtonElement>(null);

  // The address says what's on screen, so a reload or a shared link opens the same view.
  useEffect(() => {
    const p = viewToParams(view);
    if (open) p.set("id", open);
    const next = `${window.location.pathname}${p.toString() ? `?${p}` : ""}`;
    if (next !== `${window.location.pathname}${window.location.search}`) window.history.replaceState(null, "", next);
  }, [view, open]);

  const change = useCallback((next: UserView) => {
    setView(next);
    setOffset(0);
  }, []);
  const reset = useCallback(() => change(DEFAULT_VIEW), [change]);

  const path = useMemo(() => usersApiPath(view, offset, LIMIT), [view, offset]);
  const list = useAdmin<UserPage>(path, { report: visitsReport, live: LIST_LIVE });
  const directory = list.data?.directory;
  const fallback = Boolean(directory && directory.state !== "ok");

  // Is the admin on the list? The pointer over it, the keyboard in it, a tap just now, or an account open.
  const pointerIn = useRef(false);
  const focusIn = useRef(false);
  const touchedAt = useRef(0);
  const dialogOpen = useRef(false);
  dialogOpen.current = open !== null;
  const holding = useCallback(
    () => pointerIn.current || focusIn.current || dialogOpen.current || Date.now() - touchedAt.current < TOUCH_HOLD_MS,
    [],
  );
  const force = useRef(false);
  const steady = useSteadyPage(list.data, path, holding, force);
  const { release, pending } = steady;
  // A waiting update goes on screen once they've left the list.
  useEffect(() => {
    if (!pending) return;
    const timer = window.setInterval(() => {
      if (!holding()) release();
    }, SETTLE_MS);
    return () => window.clearInterval(timer);
  }, [pending, holding, release]);

  // The soonest "online now" anywhere running out, by the database's clock; in the fallback, this page's.
  const latest = list.data;
  useRefreshWhenVisitsMayEnd(
    directory?.state === "ok"
      ? [{ online: Boolean(directory.nextExpiryAt), onlineUntil: directory.nextExpiryAt, checkedAt: directory.checkedAt ?? "" }]
      : (latest?.items.map((u) => u.presence) ?? []),
    list.refresh,
  );
  const now = useDbNow(directory?.checkedAt ?? latest?.items.find((u) => u.presence)?.presence?.checkedAt);

  // Rows of an earlier filter never stand in for one that failed to load.
  const page = list.error && steady.shownFor !== path ? null : steady.page;
  const filters = activeFilters(view);
  const filtered = filters.length > 0 || Boolean(view.q);
  const changingView = list.loading && Boolean(page);
  // The card whose accounts are exactly what the list shows, whatever the order.
  const selectedCard: UserActivity | null = useMemo(() => {
    const keys = [...viewToParams(view).keys()].filter((k) => k !== "sort");
    if (!keys.length) return "all";
    return keys.length === 1 && keys[0] === "activity" ? view.activity : null;
  }, [view]);

  return (
    <div className="space-y-5">
      <AdminHeader
        icon={Users}
        title="Users"
        description="Every account, most recently active first: who is on the site now, when each was last active, status and role. What anyone writes in DoOrDie is never shown here."
      />

      <ActivityOverview
        directory={directory}
        loading={list.loading}
        selected={selectedCard}
        onPick={(target) => change({ ...DEFAULT_VIEW, activity: target })}
      />

      {directory && directory.state !== "ok" && (
        <Card role="status" className="flex items-start gap-3 border-warning/30 p-4" data-testid="users-fallback">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-warning/10 text-warning">
            <Wrench className="h-4 w-4" aria-hidden />
          </span>
          <div className="min-w-0 text-sm">
            <p className="font-semibold text-paper">
              {directory.state === "not_set_up" ? "Activity-first order isn't switched on yet" : "Activity couldn't be read just now"}
            </p>
            <p className="mt-0.5 text-xs leading-relaxed text-paper/65">
              {directory.state === "not_set_up" ? (
                <>
                  Run <code className="break-all">supabase/migrations/20261229120000_admin_users_activity.sql</code> in the Supabase SQL Editor. Until then
                  this list is in its fallback order, newest accounts first, with one filter at a time.
                </>
              ) : (
                "This list is in its fallback order, newest accounts first, with one filter at a time, until activity can be read again. Refresh Data tries again."
              )}
            </p>
          </div>
        </Card>
      )}

      <div className="space-y-3">
        <div className="flex flex-col gap-2.5 md:flex-row md:items-center">
          <SearchBox value={view.q} onChange={(q) => change({ ...view, q })} placeholder="Search by email or account id" label="Search accounts" />
          <div className="flex gap-2.5">
            <FilterButton count={filters.length} open={filtersOpen} onClick={() => setFiltersOpen((o) => !o)} buttonRef={filterButton} className="shrink-0" />
            <SortMenu
              value={fallback ? "newest" : view.sort}
              only={fallback ? "newest" : null}
              onChange={(sort) => change({ ...view, sort })}
              className="min-w-0 flex-1 md:w-[16.5rem] md:flex-none"
            />
          </div>
        </div>

        <div className="flex min-h-8 flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2">
            <p className="tabular text-xs font-medium text-paper/60">
              <span aria-live="polite" data-testid="users-result-count">
                {page ? `${n(page.total)} ${page.total === 1 ? "account" : "accounts"}${filtered ? " match" : ""}` : list.loading ? "Loading accounts…" : ""}
              </span>
              {changingView && <span className="text-paper/45"> · Updating…</span>}
            </p>
            <ActiveFilters view={view} onRemove={(group) => change(withoutFilter(view, group))} />
            {!isDefaultView(view) && (
              <button
                type="button"
                onClick={reset}
                className="rounded-full px-1 text-xs font-semibold text-accent underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/45"
              >
                Reset filters
              </button>
            )}
          </div>
          {pending && (
            <button
              type="button"
              onClick={release}
              className="inline-flex animate-fade-in-fast items-center gap-2 rounded-full border border-positive/30 bg-positive/10 px-3 py-1.5 text-xs font-semibold text-positive transition-colors hover:bg-positive/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-positive/45 motion-reduce:animate-none"
              data-testid="users-pending"
            >
              <PresenceDot state="online" />
              New activity · Show
            </button>
          )}
          <span role="status" className="sr-only">
            {pending ? "There's new activity. The list updates when you leave it, or press Show." : ""}
          </span>
        </div>
      </div>

      <ErrorPanel error={list.error} onRetry={list.reload} />
      <div
        onPointerEnter={(e) => {
          if (e.pointerType === "mouse") pointerIn.current = true;
        }}
        onPointerLeave={() => {
          pointerIn.current = false;
        }}
        onPointerDown={(e) => {
          if (e.pointerType !== "mouse") touchedAt.current = Date.now();
        }}
        onFocus={() => {
          focusIn.current = true;
        }}
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) focusIn.current = false;
        }}
      >
        {!page && list.loading ? (
          <LoadingRows />
        ) : (
          page && (
            <UserTable
              users={page.items}
              now={now}
              visitsUnavailable={page.visits === "not_set_up" || page.visits === "failed"}
              onOpen={setOpen}
              busy={changingView}
              filtered={filtered}
              onReset={reset}
            />
          )
        )}
      </div>
      {page && <Pager total={page.total} limit={page.limit} offset={page.offset} onChange={setOffset} />}

      <FilterPanel
        open={filtersOpen}
        anchor={filterButton}
        view={view}
        onChange={change}
        onReset={reset}
        onClose={() => {
          setFiltersOpen(false);
          filterButton.current?.focus();
        }}
        fallback={fallback}
        total={list.data && !list.loading ? list.data.total : null}
        loading={list.loading}
      />
      <UserDialog
        id={open}
        onClose={() => setOpen(null)}
        onChanged={() => {
          force.current = true;
          list.reload();
        }}
      />
    </div>
  );
}

function Detail({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-4 py-2 text-sm">
      <dt className="text-paper/55">{label}</dt>
      <dd className="min-w-0 text-right text-paper">{children}</dd>
    </div>
  );
}

/** One account: its metadata, its latest activity, suspension, and what administrators have done to it. */
function UserDialog({ id, onClose, onChanged }: { id: string | null; onClose: () => void; onChanged: () => void }) {
  const { actor, can } = useAdminActor();
  const toast = useToast();
  const user = useAdmin<UserDetail>(id ? `users/${id}` : null, { report: visitsReport });
  const [ask, setAsk] = useState<"suspend" | "restore" | null>(null);
  const [length, setLength] = useState<string>("indefinite");
  const u = id && user.data?.id === id ? user.data : null;
  const visit = u?.presence ?? null;
  useRefreshWhenVisitsMayEnd([visit], user.refresh);
  const now = useDbNow(visit?.checkedAt, 15_000);
  const online = isOnline(visit, now);
  const self = u?.id === actor.userId;
  const mayChange = can("users.suspend") && u && !self && !u.role;
  const visitsUnavailable = u?.visits === "not_set_up" || u?.visits === "failed";

  async function act(kind: "suspend" | "restore", reason: string) {
    if (!u) return;
    await adminApi.post(`users/${u.id}/${kind}`, kind === "suspend" ? { reason, length } : { reason: reason || null });
    toast({ title: kind === "suspend" ? "Account suspended" : "Account restored", description: u.email });
    user.reload();
    onChanged();
  }

  return (
    <Modal open={Boolean(id)} onClose={onClose} title={u?.email ?? "Account"} description="Account details only. Nothing the person wrote in DoOrDie." className="sm:max-w-lg">
      {user.error && <ErrorPanel error={user.error} onRetry={user.reload} />}
      {!u && !user.error && <LoadingRows rows={2} />}
      {u && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <span className={cn("inline-flex items-center gap-1.5 text-sm", online ? "" : "text-paper/65")} data-testid="user-presence">
              {online ? (
                <OnlineNow />
              ) : visit ? (
                <>
                  <PresenceDot state="offline" /> Offline
                </>
              ) : (
                <span className="text-paper/55">{visitsUnavailable ? "Activity unavailable" : "No recorded activity"}</span>
              )}
            </span>
            <StatusBadges user={u} />
          </div>
          <dl className="divide-y divide-line rounded-2xl border border-line px-4">
            <Detail label="Account id">
              <span className="break-all font-mono text-xs">{u.id}</span>
            </Detail>
            <Detail label="Joined">
              <When at={u.createdAt} />
            </Detail>
            <Detail label="Email confirmed">
              <When at={u.emailConfirmedAt} fallback="Not yet" />
            </Detail>
            <Detail label="Last active">
              {online ? (
                <OnlineNow />
              ) : visit ? (
                <span className="block">
                  <Ago at={visit.seenAt} now={now} />
                  <span className="block text-xs text-paper/55">{exactTime(visit.seenAt)}</span>
                </span>
              ) : (
                <span className="text-paper/45">{visitsUnavailable ? "Unavailable" : "No recorded activity"}</span>
              )}
            </Detail>
            <Detail label="Opened the site">
              <When at={visit?.openedAt} seconds fallback="Not recorded" />
            </Detail>
            <Detail label="Left the site">
              {online ? <OnlineNow /> : <When at={visit ? (visit.leftAt ?? visit.seenAt) : null} seconds fallback="Not recorded" />}
            </Detail>
            {visit?.openedAt && (
              <Detail label="Time on the site">
                {online ? soFar(visit.openedAt, now) : lasted(visit.openedAt, visit.leftAt ?? visit.seenAt)}
              </Detail>
            )}
            <Detail label="Last sign-in">
              <When at={u.lastSignInAt} fallback="Not recorded" />
            </Detail>
            {u.suspended && (
              <Detail label="Suspended until">
                <When at={u.bannedUntil} />
              </Detail>
            )}
            <Detail label="Review">{u.reviewStatus ? REVIEW_STATUS.label[u.reviewStatus] : "None"}</Detail>
            <Detail label="Feedback sent">{u.feedbackCount}</Detail>
          </dl>
          <p className="-mt-2 px-1 text-[0.72rem] leading-relaxed text-paper/50">
            Last active is the last moment the app was on this account&apos;s screen, by the database&apos;s clock. Last sign-in changes only when someone
            signs in afresh.
          </p>

          {can("users.suspend") && (
            <div className="rounded-2xl border border-line bg-paper/[0.02] p-4">
              {self ? (
                <p className="text-xs text-paper/60">This is your account. Nobody can suspend their own.</p>
              ) : u.role ? (
                <p className="text-xs text-paper/60">
                  This account has the {ROLE_LABEL[u.role]} role. A Super Admin has to remove it before the account can be suspended.
                </p>
              ) : u.suspended ? (
                <Button variant="ghost" onClick={() => setAsk("restore")}>
                  <RotateCcw className="h-4 w-4" aria-hidden /> Restore account
                </Button>
              ) : (
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <p className="text-xs leading-relaxed text-paper/60">
                    Suspending stops new sign-ins at once. A session already open lasts until its token expires, within the hour. Nothing is deleted.
                  </p>
                  <Button variant="danger" onClick={() => setAsk("suspend")} disabled={!mayChange} className="shrink-0">
                    <Ban className="h-4 w-4" aria-hidden /> Suspend
                  </Button>
                </div>
              )}
            </div>
          )}

          <section aria-label="History">
            <p className="eyebrow mb-2">History</p>
            <HistoryList entries={u.history} empty="No administrator has changed this account." />
          </section>
        </div>
      )}

      <ReasonDialog
        open={ask === "suspend"}
        onClose={() => setAsk(null)}
        title="Suspend this account?"
        description={u ? `${u.email} won't be able to sign in. Their data stays as it is.` : undefined}
        label="Why"
        confirmLabel="Suspend account"
        placeholder="Repeated spam in feedback."
        onConfirm={(reason) => act("suspend", reason)}
      >
        <Field label="For">
          <Select value={length} onChange={(e) => setLength(e.target.value)}>
            {SUSPENSION_LENGTHS.map((l) => (
              <option key={l.id} value={l.id}>
                {l.label}
              </option>
            ))}
          </Select>
        </Field>
      </ReasonDialog>
      <ReasonDialog
        open={ask === "restore"}
        onClose={() => setAsk(null)}
        title="Restore this account?"
        description="They can sign in again straight away."
        label="Note"
        required={false}
        tone="default"
        confirmLabel="Restore account"
        onConfirm={(reason) => act("restore", reason)}
      />
    </Modal>
  );
}
