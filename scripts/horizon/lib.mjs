/* ════════════════════════════════════════════════════════════════
   PROJECT HORIZON — shared helpers for the Roadmap evidence scripts
   The app and the mock Supabase are started by scripts/flow/lib.mjs,
   the same way the e2e suites start them. Here: a throwaway synthetic
   account (signed up against the mock, onboarded through the real
   screens) and the Roadmap's own steps. Nothing here touches a real
   account or the internet.
   ════════════════════════════════════════════════════════════════ */

import { APP, MOCK, mockEnv, newContext as flowContext, sleep } from "../flow/lib.mjs";

export const PASSWORD = `Horizon-${Date.now()}!`;
const ANON = mockEnv.NEXT_PUBLIC_SUPABASE_ANON_KEY;

export async function signUpApi(name, email) {
  const res = await fetch(`${MOCK}/auth/v1/signup`, {
    method: "POST",
    headers: { "content-type": "application/json", apikey: ANON },
    body: JSON.stringify({ email, password: PASSWORD, data: { name } }),
  });
  const j = await res.json();
  if (!res.ok || !j.access_token) throw new Error(`couldn't sign up ${email}: ${JSON.stringify(j)}`);
  return { name, email, id: j.user.id, token: j.access_token };
}

/** Signs in through the real screens, passing onboarding and the sleep prompt when they appear. */
export async function signInUi(page, who, next = "/roadmap") {
  await page.goto(`${APP}/login?next=${encodeURIComponent(next)}`);
  await page.getByLabel("Email").fill(who.email);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  const field = page.getByLabel("What should we call you?");
  if (await field.waitFor({ timeout: 10_000 }).then(() => true, () => false)) {
    if (!(await field.inputValue())) await field.fill(who.name);
    await page.getByRole("button", { name: "Continue" }).click();
    await page.getByText("Which attempt are you preparing for?").waitFor();
    await page.getByRole("button", { name: "Continue" }).click();
    await page.getByRole("button", { name: "Start my chronicle" }).click();
  }
  const prompt = page.getByTestId("sleep-prompt");
  if (await prompt.waitFor({ timeout: 4000 }).then(() => true, () => false)) {
    await prompt.getByRole("button", { name: "Skip for today" }).click();
    await prompt.waitFor({ state: "detached" });
  }
  await page.getByRole("button", { name: /^Account:/ }).waitFor({ timeout: 30_000 });
}

/** The demo's guided tour card stands over the page's corner: hidden, for clean evidence. */
export async function hideDemoGuide(page) {
  const hide = page.getByRole("button", { name: "Hide the guide" });
  if (await hide.isVisible().catch(() => false)) {
    await hide.click();
    await sleep(300);
  }
}

/**
 * The flow helpers' context (network kept to localhost, walkthroughs off, a
 * movable clock), plus a switch to make this browser refuse to store the
 * account's data (window.__failStore), for the save-failure evidence.
 */
export async function newContext(browser, opts) {
  const ctx = await flowContext(browser, opts);
  await ctx.addInitScript(() => {
    const real = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) {
      if (window.__failStore && String(k).startsWith("upsc-chronicle-store:")) throw new DOMException("The quota has been exceeded.", "QuotaExceededError");
      return real.call(this, k, v);
    };
  });
  return ctx;
}

/** Today in the browser's calendar, as the app reads it. */
export const todayIn = (page) =>
  page.evaluate(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  });

/** The account's plans as this browser stores them (the app's own key), or null. */
export const storedPlans = (page) =>
  page.evaluate(() => {
    const key = Object.keys(localStorage).find((k) => k.startsWith("upsc-chronicle-store:"));
    if (!key) return null;
    return JSON.parse(localStorage.getItem(key)).state.plans;
  });

export const DESKTOP = { viewport: { width: 1440, height: 900 } };
export const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 };

export { APP, sleep };
