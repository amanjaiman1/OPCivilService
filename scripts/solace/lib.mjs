/* ════════════════════════════════════════════════════════════════
   PROJECT SOLACE — shared helpers for the diary evidence scripts
   The app and the mock Supabase are started by scripts/flow/lib.mjs.
   Here: a throwaway synthetic account (signed up against the mock,
   onboarded through the real screens), and the diary's own steps.
   Nothing here touches a real account or the internet.
   ════════════════════════════════════════════════════════════════ */

import { APP, MOCK, mockEnv, sleep } from "../flow/lib.mjs";

export const PASSWORD = `Solace-${Date.now()}!`;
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
export async function signInUi(page, who, next = "/diary") {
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

export async function openDiary(page) {
  if (!new URL(page.url()).pathname.startsWith("/diary")) await page.goto(`${APP}/diary`);
  await page.getByRole("heading", { name: "Personal Diary", exact: true }).waitFor({ timeout: 20_000 });
  await sleep(500);
}

/** A small text file to attach. */
export const textFile = (name, text) => ({ name, mimeType: "text/plain", buffer: Buffer.from(text) });

export { APP, sleep };
