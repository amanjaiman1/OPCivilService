"use client";

import { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { Cookie, X } from "lucide-react";
import { cn } from "@/lib/utils";

/* ════════════════════════════════════════════════════════════════
   COOKIE CONSENT
   What the visitor sees before any Google tag loads (analytics.tsx owns
   the choice and the tags; these are its controls).

   - The banner: what is asked and why, with Reject all and Accept all
     given the same size and weight, and links to the settings and the
     privacy policy. It sits over the page (no layout shift), never takes
     focus, and is first in the page's order, so the first Tab and a
     screen reader reach it before anything else.
   - Cookie settings: a dialog with what is always on and a switch for
     analytics. "Cookie settings" at the foot of every page opens it, so
     a choice can be changed or withdrawn as easily as it was given.
   ════════════════════════════════════════════════════════════════ */

export const CONSENT_KEY = "doordie-analytics-consent";

/** Asks the consent manager on this page to open Cookie settings; cancelled when one is listening. */
export const OPEN_COOKIE_SETTINGS = "doordie:cookie-settings";

/** Where the choice is explained, and where "Cookie settings" leads on a page without the settings. */
export const COOKIE_POLICY_HREF = "/privacy-policy#analytics";

/** Opens Cookie settings if this page has them. Returns whether it did. */
export function openCookieSettings(): boolean {
  return !window.dispatchEvent(new Event(OPEN_COOKIE_SETTINGS, { cancelable: true }));
}

/** The cookies Google's tags set (Analytics, and Tag Manager's conversion linker), from a `document.cookie` string. */
export function analyticsCookieNames(cookies: string): string[] {
  return cookies
    .split(";")
    .map((c) => c.split("=")[0].trim())
    .filter((name) => /^(_ga(_.+)?|_gid|_gat(_.+)?|_gcl_.+)$/.test(name));
}

/**
 * The domains a cookie for this host can have been set on: the host
 * itself (no domain attribute) and each parent domain down to the
 * registrable one. Google Analytics sets its cookies on the latter.
 */
export function cookieDomains(hostname: string): string[] {
  const out = [""];
  if (!hostname.includes(".") || /^[\d.]+$/.test(hostname) || hostname.includes(":")) return out;
  const parts = hostname.split(".");
  for (let i = 0; i < parts.length - 1; i++) out.push(`.${parts.slice(i).join(".")}`);
  return out;
}

/** Removes the Google cookies this page can reach, when consent is withdrawn. */
export function clearAnalyticsCookies(): void {
  for (const name of analyticsCookieNames(document.cookie)) {
    for (const domain of cookieDomains(window.location.hostname)) {
      document.cookie = `${name}=; Max-Age=0; path=/${domain ? `; domain=${domain}` : ""}; SameSite=Lax`;
    }
  }
}

/** Accept all, Reject all and Save choices: one look for every choice, so none is favoured. */
const choiceButton =
  "inline-flex h-10 items-center justify-center whitespace-nowrap rounded-full bg-paper px-5 text-sm font-semibold tracking-snugg text-card transition-[background-color,transform] duration-150 ease-out hover:bg-paper/85 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/45 focus-visible:ring-offset-2 focus-visible:ring-offset-card";

/** Underlined: in some themes the accent alone is too close to the text around it to mark a link. */
const inlineLink =
  "whitespace-nowrap rounded font-semibold text-accent underline decoration-accent/40 underline-offset-4 transition-colors hover:decoration-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/45";

export function CookieBanner({ onAccept, onReject, onManage }: { onAccept: () => void; onReject: () => void; onManage: () => void }) {
  const titleId = useId();
  return (
    <section
      aria-labelledby={titleId}
      data-cookie-banner=""
      className="fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-50 mx-auto max-w-[68rem] rounded-2xl border border-line bg-card p-4 text-paper shadow-lift motion-safe:animate-fade-in sm:inset-x-5 sm:bottom-5 sm:p-5 print:hidden"
    >
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:gap-8">
        <div className="flex min-w-0 flex-1 gap-4">
          <span aria-hidden className="hidden h-10 w-10 flex-none items-center justify-center rounded-xl bg-accent/10 text-accent sm:flex">
            <Cookie className="h-5 w-5" strokeWidth={1.75} />
          </span>
          <div className="min-w-0">
            <p id={titleId} className="text-[0.95rem] font-semibold tracking-snugg text-paper">
              Cookies on DoOrDie
            </p>
            <p className="mt-1 text-[0.8125rem] leading-relaxed text-paper/70 sm:text-sm">
              We&apos;d like to use Google Analytics cookies to see which public pages are useful. They&apos;re only set if you
              accept, and no account or preparation data is ever sent.{" "}
              <button type="button" onClick={onManage} aria-haspopup="dialog" className={inlineLink}>
                Manage preferences
              </button>
              <span aria-hidden className="mx-1.5 text-paper/40">
                ·
              </span>
              <Link href={COOKIE_POLICY_HREF} className={inlineLink}>
                Privacy policy
              </Link>
            </p>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:flex sm:justify-end lg:flex-none">
          <button type="button" onClick={onReject} className={choiceButton}>
            Reject all
          </button>
          <button type="button" onClick={onAccept} className={choiceButton}>
            Accept all
          </button>
        </div>
      </div>
    </section>
  );
}

function Switch({ checked, onChange, labelledBy, describedBy }: { checked: boolean; onChange: (on: boolean) => void; labelledBy: string; describedBy: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-labelledby={labelledBy}
      aria-describedby={describedBy}
      onClick={() => onChange(!checked)}
      className={cn(
        "relative inline-flex h-7 w-12 flex-none items-center rounded-full p-0.5 transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/45 focus-visible:ring-offset-2 focus-visible:ring-offset-card",
        checked ? "bg-accent" : "bg-paper/50",
      )}
    >
      <span
        aria-hidden
        className={cn(
          "h-6 w-6 rounded-full shadow-soft transition-transform duration-200 ease-out",
          checked ? "translate-x-5 bg-accent-fg" : "translate-x-0 bg-card",
        )}
      />
    </button>
  );
}

/**
 * Cookie settings, in a modal dialog (the browser's own: it keeps focus
 * inside, closes on Escape and returns focus to what opened it). The
 * switch starts at the current choice; nothing changes until Save.
 */
export function CookieSettingsDialog({ open, analytics, onSave, onClose }: { open: boolean; analytics: boolean; onSave: (analytics: boolean) => void; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [on, setOn] = useState(analytics);
  const id = useId();

  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    if (open && !d.open) {
      setOn(analytics);
      d.showModal();
    } else if (!open && d.open) {
      d.close();
    }
  }, [open, analytics]);

  return (
    <dialog
      ref={dialog}
      aria-labelledby={`${id}-title`}
      aria-describedby={`${id}-intro`}
      onClose={onClose}
      // A press on the backdrop (outside the panel) closes it, like Escape.
      onClick={(e) => e.target === e.currentTarget && e.currentTarget.close()}
      className="m-auto max-h-[calc(100dvh-1.5rem)] w-[min(36rem,calc(100vw-1.5rem))] max-w-[calc(100vw-1.5rem)] overflow-y-auto overscroll-contain rounded-3xl border border-line bg-card p-0 text-paper shadow-lift backdrop:bg-scrim/50 open:motion-safe:animate-scale-in print:hidden"
    >
      <div className="relative p-6 sm:p-7">
        <h2 id={`${id}-title`} className="pr-10 font-display text-xl font-bold tracking-tightest text-paper">
          Cookie settings
        </h2>
        <p id={`${id}-intro`} className="mt-2 text-sm leading-relaxed text-paper/70">
          Choose what DoOrDie may use on this device. You can change this at any time from Cookie settings at the foot of every
          page.
        </p>

        {/* Each kind: its name and control on one line, what it does across the full width below. */}
        <ul className="mt-5 divide-y divide-line overflow-hidden rounded-2xl border border-line">
          <li className="p-4">
            <div className="flex min-h-7 items-center justify-between gap-4">
              <p className="text-sm font-semibold text-paper">Essential</p>
              <span className="rounded-full bg-paper/5 px-2.5 py-1 text-xs font-semibold text-paper/70">Always on</span>
            </div>
            <p className="mt-1.5 text-[0.8125rem] leading-relaxed text-paper/65">
              Keeps you signed in, remembers this choice and your settings, and keeps pages you have visited available offline.
              Stored in your browser on this device.
            </p>
          </li>
          <li className="p-4">
            <div className="flex min-h-7 items-center justify-between gap-4">
              <p id={`${id}-analytics`} className="text-sm font-semibold text-paper">
                Analytics
              </p>
              <Switch checked={on} onChange={setOn} labelledBy={`${id}-analytics`} describedBy={`${id}-analytics-about`} />
            </div>
            <p id={`${id}-analytics-about`} className="mt-1.5 text-[0.8125rem] leading-relaxed text-paper/65">
              Google Tag Manager and Google Analytics count visits to the public pages, button clicks and completed sign-ups, so
              we can see which pages are useful. Google receives these visits and may set cookies. Never used inside your account.
            </p>
          </li>
        </ul>

        <div className="mt-6 flex flex-col-reverse gap-4 sm:flex-row sm:items-center sm:justify-between">
          <Link href={COOKIE_POLICY_HREF} onClick={() => dialog.current?.close()} className={cn(inlineLink, "self-center text-sm sm:self-auto")}>
            How DoOrDie handles your data
          </Link>
          <button type="button" onClick={() => onSave(on)} className={choiceButton}>
            Save choices
          </button>
        </div>

        {/* Last in the order, so opening the dialog focuses the switch. */}
        <button
          type="button"
          onClick={() => dialog.current?.close()}
          aria-label="Close cookie settings"
          className="absolute right-4 top-4 inline-flex h-9 w-9 items-center justify-center rounded-full text-paper/60 transition-colors hover:bg-paper/5 hover:text-paper focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/45"
        >
          <X className="h-[1.1rem] w-[1.1rem]" aria-hidden />
        </button>
      </div>
    </dialog>
  );
}

/** "Cookie settings" at the foot of the page: opens the settings, or leads to where the choice is explained. */
export function CookieSettingsLink({ className }: { className?: string }) {
  return (
    <Link
      href={COOKIE_POLICY_HREF}
      aria-haspopup="dialog"
      onClick={(e) => {
        if (openCookieSettings()) e.preventDefault();
      }}
      className={className}
    >
      Cookie settings
    </Link>
  );
}

/** On the privacy policy: change or withdraw the choice. */
export function CookieSettingsButton() {
  return (
    <button
      type="button"
      aria-haspopup="dialog"
      onClick={() => {
        if (openCookieSettings()) return;
        // No settings on this page: forget the choice, so the banner asks again.
        try {
          localStorage.removeItem(CONSENT_KEY);
        } catch {
          /* nothing stored */
        }
        window.location.reload();
      }}
      className="inline-flex h-10 items-center gap-2 rounded-full border border-line bg-card px-4 text-sm font-semibold text-paper transition-colors hover:border-paper/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/45"
    >
      <Cookie className="h-4 w-4 text-accent" strokeWidth={1.75} aria-hidden />
      Change cookie settings
    </button>
  );
}
