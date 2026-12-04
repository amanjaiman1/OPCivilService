"use client";

/* ════════════════════════════════════════════════════════════════
   ADMIN → USERS: THE LIST (Project PULSE)
   One row per account, most recently active first unless another order
   was chosen: the presence light and the email, when the account was
   last active (with the latest visit's times), when it joined, its
   status and role, and Manage. One table at every width: columns fold
   into the account's cell on smaller screens, so nothing is drawn
   twice. Online is the green light and "Online now"; an enabled
   account is a status, and says "Enabled".
   ════════════════════════════════════════════════════════════════ */

import { ChevronRight, ShieldCheck, UserSearch } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/misc";
import { When } from "@/components/admin/ui";
import { ROLE_LABEL } from "@/lib/platform/roles";
import type { AccountBrief } from "@/lib/platform/types";
import { AccountAvatar, LastActive, presenceState } from "./activity";
import { cn } from "@/lib/utils";

/** Account status and role. Presence is never one of these: it has its own column and light. */
export function StatusBadges({ user, className }: { user: AccountBrief; className?: string }) {
  return (
    <span className={cn("flex flex-wrap gap-1.5", className)}>
      {user.suspended ? <Badge tone="danger">Suspended</Badge> : <Badge tone="outline">Enabled</Badge>}
      {!user.emailConfirmedAt && <Badge tone="warning">Email unconfirmed</Badge>}
      {user.role && (
        <Badge tone="accent">
          <ShieldCheck className="h-3 w-3" aria-hidden />
          {ROLE_LABEL[user.role]}
        </Badge>
      )}
    </span>
  );
}

export function UserTable({
  users,
  now,
  visitsUnavailable = false,
  onOpen,
  busy,
  filtered,
  onReset,
}: {
  users: AccountBrief[];
  /** The database's time as this device reckons it. */
  now: number;
  /** Visit times couldn't be looked up for this page. */
  visitsUnavailable?: boolean;
  onOpen: (id: string) => void;
  /** Another page or filter is on its way: what's shown dims, and stays until it comes. */
  busy: boolean;
  filtered: boolean;
  onReset: () => void;
}) {
  if (!users.length) {
    return (
      <EmptyState
        icon={<UserSearch className="h-5 w-5" aria-hidden />}
        title="No accounts match."
        description={filtered ? "Nobody fits all of these at once. Remove a filter, or reset them." : "Try part of the email, or paste a whole account id."}
        action={
          filtered ? (
            <Button variant="ghost" size="sm" onClick={onReset}>
              Reset filters
            </Button>
          ) : undefined
        }
      />
    );
  }
  return (
    <Card className={cn("overflow-hidden transition-opacity duration-200", busy && "opacity-60")} aria-busy={busy || undefined}>
      <table className="w-full text-left text-sm">
        <caption className="sr-only">Accounts</caption>
        <thead className="border-b border-line bg-paper/[0.02] text-xs text-paper/55">
          <tr>
            <th scope="col" className="py-3 pl-3.5 pr-2 font-medium sm:px-5">
              Account
            </th>
            <th scope="col" className="hidden px-3 py-3 font-medium md:table-cell">
              Last active
            </th>
            <th scope="col" className="hidden px-3 py-3 font-medium xl:table-cell">
              Joined
            </th>
            <th scope="col" className="hidden px-3 py-3 font-medium xl:table-cell">
              Status
            </th>
            <th scope="col" className="py-3 pl-1 pr-3 text-right font-medium sm:px-5">
              <span className="sr-only">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {users.map((u) => {
            const state = presenceState(u.presence, now);
            return (
              <tr key={u.id} data-user={u.id} data-presence={state} className="transition-colors duration-200 hover:bg-paper/[0.025]">
                {/* w-full with max-w-0: the column takes the room left, and long emails truncate instead of widening the table. */}
                <td className="w-full max-w-0 py-3 pl-3.5 pr-2 sm:px-5">
                  <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
                    <AccountAvatar email={u.email} state={state} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium text-paper">{u.email}</p>
                      <p className="hidden truncate font-mono text-[0.68rem] text-paper/45 sm:block">{u.id}</p>
                      <div className="mt-1 text-xs md:hidden">
                        <LastActive presence={u.presence} now={now} compact unavailable={visitsUnavailable} />
                      </div>
                      <StatusBadges user={u} className="mt-1.5 xl:hidden" />
                    </div>
                  </div>
                </td>
                <td className="hidden whitespace-nowrap px-3 py-3 align-middle md:table-cell">
                  <LastActive presence={u.presence} now={now} unavailable={visitsUnavailable} />
                </td>
                <td className="hidden whitespace-nowrap px-3 py-3 text-paper/70 xl:table-cell">
                  <When at={u.createdAt} date />
                </td>
                <td className="hidden whitespace-nowrap px-3 py-3 xl:table-cell">
                  <StatusBadges user={u} className="flex-nowrap" />
                </td>
                <td className="py-3 pl-1 pr-3 text-right sm:px-5">
                  {/* On a phone a round button, so the email keeps the room; the name says what it does. */}
                  <Button size="sm" variant="ghost" onClick={() => onOpen(u.id)} aria-label={`Manage ${u.email}`} className="max-sm:w-9 max-sm:px-0">
                    <span className="max-sm:hidden">Manage</span>
                    <ChevronRight className="h-4 w-4 sm:hidden" aria-hidden />
                  </Button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </Card>
  );
}
