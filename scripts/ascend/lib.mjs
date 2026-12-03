/* ════════════════════════════════════════════════════════════════
   PROJECT ASCEND — shared helpers for the Short Term Goals evidence
   scripts. The app and the mock Supabase are started by
   scripts/flow/lib.mjs (the same way the e2e suites do); here are a
   throwaway synthetic account, signed up against the mock and
   onboarded through the real screens, and a measurement of what a
   screen asks of the student: the fields, choices and buttons in
   view, how tall it is, and how many percentages it shows. Nothing
   here touches a real account or the internet.
   ════════════════════════════════════════════════════════════════ */

import { APP, MOCK, mockEnv, sleep } from "../flow/lib.mjs";

export const PASSWORD = `Ascend-${Date.now()}!`;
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
export async function signInUi(page, who, next = "/goals") {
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

export async function openGoals(page, path = "/goals") {
  if (`${new URL(page.url()).pathname}${new URL(page.url()).search}` !== path) await page.goto(`${APP}${path}`);
  await page.getByRole("heading", { level: 1, name: "Short Term Goals", exact: true }).waitFor({ timeout: 30_000 });
  await sleep(500);
}

/**
 * What a screen (or one dialog on it) asks of the student, counted from what is
 * actually on screen and visible: text, number, date and select fields; choices
 * (radios, checkboxes, toggle buttons); other buttons and links; the scroll
 * height of the content; and how many percentages and summary tiles it shows.
 */
export async function measure(page, scopeSelector = "main") {
  return page.evaluate((sel) => {
    const scopes = [...document.querySelectorAll(sel)];
    const scope = scopes[scopes.length - 1];
    if (!scope) return null;
    const visible = (el) => {
      const r = el.getBoundingClientRect();
      if (!(r.width > 0 && r.height > 0)) return false;
      const s = getComputedStyle(el);
      return s.visibility !== "hidden" && s.display !== "none" && Number(s.opacity) > 0.05 && !el.closest("[aria-hidden='true'],.sr-only,[inert]");
    };
    const all = (q) => [...scope.querySelectorAll(q)].filter(visible);
    const fields = all("input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([type=file]), textarea, select");
    const choices = all("input[type=radio], input[type=checkbox], [role=checkbox], [role=radio], button[aria-pressed]");
    const buttons = all("button:not([aria-pressed]):not([role=checkbox]):not([role=radio]), a[href]");
    const text = scope.innerText ?? "";
    const percents = (text.match(/\b\d{1,3}(\.\d)?\s?%/g) ?? []).length;
    const scroller = sel === "main" ? scope : scope.querySelector("[data-modal-scroll]") ?? scope;
    return {
      fields: fields.length,
      fieldLabels: fields.map((f) => f.getAttribute("aria-label") || f.labels?.[0]?.innerText || f.getAttribute("placeholder") || f.name || f.tagName.toLowerCase()).slice(0, 30),
      choices: choices.length,
      buttons: buttons.length,
      height: Math.round(scroller.scrollHeight),
      viewport: { width: window.innerWidth, height: window.innerHeight },
      percents,
      words: text.split(/\s+/).filter(Boolean).length,
    };
  }, scopeSelector);
}

/** Nothing on the page scrolls sideways (the page, `main`, or any clipped box in it). */
export async function fits(page) {
  return page.evaluate(() => {
    const main = document.querySelector("main");
    const sideways = [...(main?.querySelectorAll("*") ?? [])]
      .filter((el) => {
        const s = getComputedStyle(el);
        // A progress bar clips its own light on purpose; a scrolling segmented track is meant to scroll.
        return el.clientWidth > 1 && el.scrollWidth > el.clientWidth + 1 && s.overflowX !== "visible" && s.textOverflow !== "ellipsis" && !el.matches("textarea, input, select") && !el.closest(".sr-only, .progress-track") && s.webkitLineClamp === "none" && !el.classList.contains("no-scrollbar");
      })
      .map((el) => `${el.tagName.toLowerCase()}.${String(el.className).split(" ")[0]}`);
    return { ok: document.documentElement.scrollWidth <= window.innerWidth + 1 && (main ? main.scrollWidth - main.clientWidth <= 1 : true) && !sideways.length, doc: document.documentElement.scrollWidth, vw: window.innerWidth, sideways: sideways.slice(0, 5) };
  });
}

export { APP, sleep };
