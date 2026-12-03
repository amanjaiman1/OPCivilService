/* ════════════════════════════════════════════════════════════════
   PROJECT RHYTHM — shared helpers for the My Habits evidence scripts
   The app and the mock Supabase are started by scripts/flow/lib.mjs,
   as the e2e suites start them. Here: a throwaway synthetic account,
   signed up against the mock and onboarded through the real screens
   (with the onboarding's starting habits kept, or all turned off for
   an empty account), and the measurements ASCEND's evidence uses
   (scripts/ascend/lib.mjs): what a screen asks of the student, and
   whether anything runs off the side. Nothing here touches a real
   account or the internet.
   ════════════════════════════════════════════════════════════════ */

import { APP, MOCK, mockEnv, sleep } from "../flow/lib.mjs";
import { fits, hideDemoGuide, measure } from "../ascend/lib.mjs";

export const PASSWORD = `Rhythm-${Date.now()}!`;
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

/**
 * Signs in through the real screens. Onboarding offers starting habits
 * (Daily study, Read the newspaper, Revise every day are chosen for you);
 * `{ habits: "none" }` turns them all off, for an empty My Habits.
 */
export async function signInUi(page, who, { next = "/habits", habits = "default" } = {}) {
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
    // The last step lists the starting habits, three of them already chosen.
    const chosen = page.locator("fieldset").filter({ hasText: "Habits to track" }).locator('button[aria-pressed="true"]');
    await page.getByText("Habits to track").waitFor();
    if (habits === "none") while (await chosen.count()) await chosen.first().click();
    await page.getByRole("button", { name: "Start my chronicle" }).click();
  }
  const prompt = page.getByTestId("sleep-prompt");
  if (await prompt.waitFor({ timeout: 4000 }).then(() => true, () => false)) {
    await prompt.getByRole("button", { name: "Skip for today" }).click();
    await prompt.waitFor({ state: "detached" });
  }
  await page.getByRole("button", { name: /^Account:/ }).waitFor({ timeout: 30_000 });
}

export async function openHabits(page, path = "/habits") {
  if (`${new URL(page.url()).pathname}${new URL(page.url()).search}` !== path) await page.goto(`${APP}${path}`);
  await page.getByRole("heading", { level: 1, name: "My Habits", exact: true }).waitFor({ timeout: 30_000 });
  await sleep(500);
}

export { APP, fits, hideDemoGuide, measure, sleep };
