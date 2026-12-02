/* ════════════════════════════════════════════════════════════════
   THE STUDENT FUNCTIONS, FROM ANY APP
   Thin wrappers over the seven student database functions. They take
   the Supabase client as an argument, so the web app passes its own and
   the native app passes its own. The account is always the signed-in
   one (auth.uid() in the database); nothing here can name another.

   A missing function (the migration hasn't run) or no connection is an
   answer too: `unavailable`, which the app treats as "nothing to show".
   ════════════════════════════════════════════════════════════════ */

import type { ClaimResult, MyPopups, PollResults, PopupAnswer, PopupPlatform, StudentAct } from "./types";

export interface RpcClient {
  rpc: (fn: string, args?: Record<string, unknown>) => PromiseLike<{ data: unknown; error: { message?: string; code?: string } | null }>;
}

export interface PopupContext {
  platform: PopupPlatform;
  /** From the profile ("2027"), to narrow the list; the database checks the profile itself on claiming. */
  examYear: string | null;
}

export type Answer<T> = { ok: true; data: T } | { ok: false; unavailable: boolean; message: string };

async function call<T>(client: RpcClient, fn: string, args: Record<string, unknown>): Promise<Answer<T>> {
  try {
    const { data, error } = await client.rpc(fn, args);
    if (error) {
      const missing = error.code === "PGRST202" || error.code === "42883" || /could not find the function/i.test(error.message ?? "");
      return { ok: false, unavailable: missing, message: error.message ?? "error" };
    }
    return { ok: true, data: data as T };
  } catch (e) {
    return { ok: false, unavailable: false, message: e instanceof Error ? e.message : "offline" };
  }
}

const ctxArgs = (ctx: PopupContext) => ({ platform: ctx.platform, ...(ctx.examYear ? { examYear: ctx.examYear } : {}) });

export function popupApi(client: RpcClient) {
  return {
    list: (zone: string, ctx: PopupContext) => call<MyPopups>(client, "platform_my_popups", { p_zone: zone, p_context: ctxArgs(ctx) }),
    claim: (campaign: string, claim: string, zone: string, ctx: PopupContext) =>
      call<ClaimResult>(client, "platform_popup_claim", { p_campaign: campaign, p_claim: claim, p_zone: zone, p_context: ctxArgs(ctx) }),
    present: (campaign: string, claim: string, zone: string, ctx: PopupContext) =>
      call<{ ok: boolean; reason?: string; repeat?: boolean }>(client, "platform_popup_present", {
        p_campaign: campaign,
        p_claim: claim,
        p_zone: zone,
        p_context: ctxArgs(ctx),
      }),
    release: (campaign: string, claim: string) => call<{ ok: boolean }>(client, "platform_popup_release", { p_campaign: campaign, p_claim: claim }),
    act: (campaign: string, action: StudentAct, event: string, zone: string, detail: { deliveryVersion: number; slot?: string; code?: number }) =>
      call<{ ok: boolean; reason?: string; snoozed?: boolean; snoozedUntil?: string | null }>(client, "platform_popup_act", {
        p_campaign: campaign,
        p_action: action,
        p_event: event,
        p_zone: zone,
        p_detail: detail,
      }),
    respond: (campaign: string, block: string, answer: PopupAnswer) =>
      call<{ ok: boolean; reason?: string; answer?: PopupAnswer; results?: PollResults | null }>(client, "platform_popup_respond", {
        p_campaign: campaign,
        p_block: block,
        p_answer: answer,
      }),
    testSeen: (test: string, action: "shown" | "closed") => call<{ ok: boolean }>(client, "platform_popup_test_seen", { p_test: test, p_action: action }),
  };
}

export type PopupApi = ReturnType<typeof popupApi>;
