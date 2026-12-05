"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeft, LogOut, Menu, ShieldCheck, ShieldOff, X } from "lucide-react";
import { BrandMark } from "@/components/brand/brand-mark";
import { RoutePending, RouteTransition } from "@/components/layout/route-transition";
import { Avatar } from "@/components/ui/avatar";
import { Card } from "@/components/ui/card";
import { Tooltip } from "@/components/ui/tooltip";
import { ADMIN_NAV, activeAdminItem } from "@/lib/platform/nav";
import { ROLE_LABEL, opensAdminCenter } from "@/lib/platform/roles";
import { cn } from "@/lib/utils";
import { useAdminRefreshState } from "@/lib/platform/client";
import { AdminLoader } from "./admin-loader";
import { AttentionProvider, useAttention, type Section } from "./attention";
import { useAdminActor } from "./admin-context";
import { RefreshDataControl } from "./refresh-data";

function AdminNav({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname() ?? "/admin";
  const { can } = useAdminActor();
  const active = activeAdminItem(pathname);
  const attention = useAttention();
  return (
    <nav aria-label="Admin Center" className="flex-1 space-y-5 overflow-y-auto px-3 pb-4 no-scrollbar">
      {ADMIN_NAV.map((group) => {
        const items = group.items.filter((i) => can(i.permission));
        if (!items.length) return null;
        return (
          <div key={group.label}>
            <p className="px-3 pb-1.5 text-[0.72rem] font-medium text-paper/55">{group.label}</p>
            <ul className="space-y-0.5">
              {items.map((item) => {
                const on = active?.href === item.href;
                const Icon = item.icon;
                const summary = attention[item.href.split("/").at(-1) as Section];
                const total = summary ? summary.pending + (summary.crashes ?? 0) : 0;
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      onClick={onNavigate}
                      aria-current={on ? "page" : undefined}
                      aria-label={item.label}
                      aria-description={[summary?.unseen ? "Unseen updates" : "", total ? `${total} need action` : ""].filter(Boolean).join(". ") || undefined}
                      className={cn(
                        "group relative flex items-center gap-3 rounded-xl px-3 py-[0.55rem] text-[0.84rem] transition-all duration-200",
                        on
                          ? "bg-[var(--nav-active)] font-semibold text-[color:var(--nav-active-fg)] shadow-[inset_0_0_0_1px_var(--nav-active-ring),0_8px_18px_-14px_rgb(var(--shadow)/0.55)]"
                          : "font-medium text-paper/70 hover:bg-[var(--nav-hover)] hover:text-paper",
                      )}
                    >
                      <Icon className={cn("h-4 w-4 shrink-0", on ? "text-accent" : "text-paper/55")} strokeWidth={on ? 2.1 : 1.85} />
                      {item.label}
                      {summary?.unseen && <span className="h-2 w-2 shrink-0 rounded-full bg-accent" title="Unseen updates"><span className="sr-only">Unseen updates</span></span>}
                      {total > 0 && <span className="ml-auto rounded-full bg-warning/15 px-2 py-0.5 text-xs text-warning" title={`${total} need action`}><span aria-hidden>{total}</span><span className="sr-only">{total} need action</span></span>}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
    </nav>
  );
}

function Brand() {
  return (
    <div className="flex items-center gap-3 px-5 pb-4 pt-5">
      <span className="grid h-10 w-10 place-items-center rounded-2xl border border-line bg-card shadow-soft">
        <BrandMark className="h-6 w-6" size={24} />
      </span>
      <div className="min-w-0">
        <p className="font-brand text-[1.05rem] font-semibold leading-tight text-paper">DoOrDie</p>
        <p className="flex items-center gap-1 text-[0.7rem] font-semibold text-accent">
          <ShieldCheck className="h-3 w-3" aria-hidden /> Admin Center
        </p>
      </div>
    </div>
  );
}

const identityAction =
  "flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-[0.8rem] font-medium text-paper/65 transition-colors hover:bg-[var(--nav-hover)] hover:text-paper focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/45";

/**
 * Who is signed in, and the ways out. "Back to the app" only for Admins and
 * Moderators, whose accounts are student accounts too; a Super Admin's
 * account has no student app (see `opensAdminCenter`).
 */
function Identity() {
  const { actor, signOut } = useAdminActor();
  return (
    <div className="border-t border-line p-3">
      <div className="flex items-center gap-3 rounded-2xl bg-paper/[0.03] px-3 py-2.5">
        <Avatar name={actor.email ?? "Admin"} size="sm" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[0.8rem] font-medium text-paper">{actor.email}</p>
          <p className="text-[0.7rem] text-paper/55">{ROLE_LABEL[actor.role]}</p>
        </div>
      </div>
      {!opensAdminCenter(actor.role) && (
        <Link href="/dashboard" className={cn(identityAction, "mt-2")}>
          <ArrowLeft className="h-4 w-4" aria-hidden /> Back to the app
        </Link>
      )}
      <Tooltip content="Ends the session on this device. Sign in again at any time.">
        <button type="button" onClick={signOut} className={cn(identityAction, opensAdminCenter(actor.role) ? "mt-2" : "mt-0.5")}>
          <LogOut className="h-4 w-4" aria-hidden /> Sign out
        </button>
      </Tooltip>
    </div>
  );
}

/**
 * The Admin Center's own frame: its navigation, filtered to the role, a
 * header bar, and a stage like the app's. The header carries Refresh Data
 * on every page, the one place it lives. On a phone the navigation is a
 * drawer and the header also holds the menu.
 */
export function AdminShell({ children }: { children: React.ReactNode }) {
  const [drawer, setDrawer] = useState(false);
  const pathname = usePathname() ?? "/admin";
  const current = activeAdminItem(pathname);
  const refresh = useAdminRefreshState();
  const loading = refresh.running || refresh.resources.some((resource) =>
    resource.state === "loading" && resource.id !== "role" && resource.id !== "attention",
  );
  const { actor, can } = useAdminActor();
  // A page outside the role isn't mounted, so it doesn't ask for data the API would refuse.
  const outside = current && !can(current.permission);

  useEffect(() => setDrawer(false), [pathname]);
  useEffect(() => {
    if (!drawer) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setDrawer(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [drawer]);

  return (
    <AttentionProvider key={`${actor.userId}:${actor.permissions.join(",")}`}>
    <div className="app-root relative flex h-[100dvh] overflow-hidden" data-admin-center>
      {/* Page to page, as in the app: Three-Body in the header when a change
          takes longer than a glance (route-transition.tsx). */}
      <Suspense fallback={null}>
        <RouteTransition />
      </Suspense>
      <div aria-hidden className="app-backdrop pointer-events-none fixed inset-0 -z-10" />

      <div className="hidden shrink-0 py-3 pl-3 lg:flex">
        <aside className="chrome-glass flex h-full w-64 flex-col rounded-[1.75rem]">
          <Brand />
          <AdminNav />
          <Identity />
        </aside>
      </div>

      <AnimatePresence>
        {drawer && (
          <>
            <motion.div
              className="fixed inset-0 z-40 bg-scrim/50 backdrop-blur-[2px] lg:hidden"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setDrawer(false)}
            />
            <motion.aside
              role="dialog"
              aria-label="Admin Center menu"
              className="drawer-surface fixed inset-y-0 left-0 z-50 flex w-[17.5rem] flex-col lg:hidden"
              initial={{ x: "-100%" }}
              animate={{ x: 0 }}
              exit={{ x: "-100%" }}
              transition={{ type: "spring", damping: 32, stiffness: 320 }}
            >
              <div className="flex items-center justify-between pr-3">
                <Brand />
                <button
                  type="button"
                  onClick={() => setDrawer(false)}
                  aria-label="Close menu"
                  className="lg-clear grid h-9 w-9 place-items-center rounded-full text-paper/60 hover:text-paper"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <AdminNav onNavigate={() => setDrawer(false)} />
              <Identity />
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      <div className="flex min-w-0 flex-1 flex-col gap-3 lg:py-3 lg:pl-3 lg:pr-3">
        <header className="z-30 shrink-0 px-3 pt-3 lg:px-0 lg:pt-0">
          <div className="chrome-glass flex h-14 items-center gap-2 rounded-[1.25rem] px-2 lg:h-[3.75rem] lg:gap-3 lg:rounded-[1.4rem] lg:px-3">
            <button
              type="button"
              onClick={() => setDrawer(true)}
              aria-label="Open the Admin Center menu"
              className="lg-clear grid h-10 w-10 shrink-0 place-items-center rounded-full text-paper/70 hover:text-paper lg:hidden"
            >
              <Menu className="h-[1.15rem] w-[1.15rem]" />
            </button>
            <BrandMark className="h-6 w-6 shrink-0 lg:hidden" size={24} />
            <span className="min-w-0 truncate text-sm font-semibold text-paper lg:hidden">{current?.label ?? "Admin Center"}</span>
            {/* A desktop's sidebar names the page too; the header says what it covers. */}
            <div className="hidden min-w-0 items-center gap-3 lg:flex">
              {current && (
                <span aria-hidden className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-line bg-card text-accent shadow-soft">
                  <current.icon className="h-4 w-4" strokeWidth={1.9} />
                </span>
              )}
              <p className="min-w-0 truncate text-sm">
                <span className="font-semibold text-paper">{current?.label ?? "Admin Center"}</span>
                {current && <span className="text-paper/55"> · {current.description}</span>}
              </p>
            </div>
            <div className="ml-auto flex shrink-0 items-center gap-1.5">
              {/* A fixed slot, so the loader coming and going moves nothing. */}
              <span className="grid h-6 w-6 shrink-0 place-items-center">
                <RoutePending />
              </span>
              <RefreshDataControl />
              <span className="mr-1 hidden rounded-full bg-accent/[0.12] px-2.5 py-1 text-[0.68rem] font-semibold text-accent min-[400px]:inline lg:hidden">Admin</span>
            </div>
          </div>
        </header>
        <main className="app-stage fluid-admin-stage no-scrollbar relative min-h-0 flex-1 overflow-y-auto">
          {/* A refresh shows its loader on the Refresh button, where it was
              asked for; this chip is for data still on its way, and gives way
              to a section that shows its own. */}
          {loading && !refresh.running && !outside && (
            <div className="pointer-events-none sticky top-0 z-20 flex h-0 justify-center px-4">
              <AdminLoader compact label="Loading admin data…" />
            </div>
          )}
          {/* Still said, for a screen reader, while the button shows it. */}
          {refresh.running && !outside && (
            <p role="status" className="sr-only">
              Refreshing admin data…
            </p>
          )}
          <div className="mx-auto w-full max-w-[1400px] px-4 pb-12 pt-4 sm:px-6 lg:px-8 lg:pt-8 2xl:px-10" aria-busy={loading && !outside ? true : undefined}>
            {outside ? (
              <Card className="mx-auto mt-6 max-w-lg p-6 text-center sm:p-8">
                <span className="mx-auto grid h-11 w-11 place-items-center rounded-2xl bg-paper/[0.05] text-paper/60">
                  <ShieldOff className="h-5 w-5" aria-hidden />
                </span>
                <h1 className="mt-4 text-lg font-semibold tracking-snugg text-paper">{current.label} isn&apos;t part of your role</h1>
                <p className="mt-1.5 text-sm leading-relaxed text-paper/65">
                  The {ROLE_LABEL[actor.role]} role doesn&apos;t include this page. A Super Admin can change roles in Admin access.
                </p>
                <Link href="/admin" className="mt-5 inline-flex text-sm font-semibold text-accent hover:underline">
                  Back to the overview
                </Link>
              </Card>
            ) : (
              children
            )}
          </div>
        </main>
      </div>
    </div>
    </AttentionProvider>
  );
}
