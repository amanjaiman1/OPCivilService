/*
 * The shell's overlays with the demo's sample account on 1 December 2026:
 * Appearance, search and the notification centre, opened as a phone opens
 * them, and each change checked in the shared store the web reads.
 */
import type { ReactNode } from "react";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react-native";
import { DeviceEventEmitter, Pressable, View } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { setActiveAccount } from "@/lib/account/scope";
import { buildSampleChronicle } from "@/lib/demo/sample-chronicle";
import { resolveFeatureAccess } from "@/lib/features";
import { PRIORITY_LABEL, buildInbox, evaluate, rulesData, withDefaults, type Inbox } from "@/lib/notifications";
import { paletteResults } from "@/lib/palette";
import { blankChronicleState, useChronicle } from "@/lib/store";
import { PREVIEW_NOW } from "~/dev/preview-data";
import { FixedClock } from "~/lib/clock";
import type { InboxValue } from "@/lib/platform/inbox-controller";
import { requestGate } from "~/dev/gate";
import { TeamInboxContext } from "~/notifications/TeamInbox";
import { AppShell, Page } from "~/shell/AppShell";
import { useShell } from "~/shell/ShellContext";
import { AppearanceProvider } from "~/theme/AppearanceProvider";

// Skia has no JavaScript renderer under Jest; these are drawn on devices.
jest.mock("~/components/BootRing", () => ({ Loading: () => null, BootRing: () => null }));
jest.mock("~/shell/DockOutline", () => ({ DockOutline: () => null }));
jest.mock("~/components/EditOutline", () => ({ EditOutline: () => null }));

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } };

async function renderShell(page: ReactNode = <View />) {
  const navigate = jest.fn();
  const onTour = jest.fn();
  await render(
    <SafeAreaProvider initialMetrics={metrics}>
      <AppearanceProvider>
        <FixedClock at={PREVIEW_NOW}>
          <AppShell pathname="/dashboard" onNavigate={navigate} account={{ signedIn: false, status: "Sample account, nothing is saved", tone: "muted" }} actions={{ onTour }}>
            {page}
          </AppShell>
        </FixedClock>
      </AppearanceProvider>
    </SafeAreaProvider>,
  );
  // The inbox is worked out after the first paint, as on the web.
  await waitFor(() => expect(screen.getByRole("button", { name: /^Notifications, \d+ unread$/, includeHiddenElements: true })).toBeTruthy());
  return { navigate, onTour };
}

/** The inbox as the shared rules work it out for the store's records now. */
function expectedInbox(): Inbox {
  const s = useChronicle.getState();
  const notices = evaluate(rulesData(s), { now: PREVIEW_NOW, settings: withDefaults(s.notify) });
  return buildInbox(notices, s.notifyState, "2026-12-01");
}

const press = (name: string | RegExp, role: "button" | "link" | "radio" | "switch" | "togglebutton" = "button") => fireEvent.press(screen.getByRole(role, { name }));

beforeEach(async () => {
  await act(async () => {
    setActiveAccount(null);
    useChronicle.setState(blankChronicleState());
    useChronicle.getState().applyCloudSnapshot(buildSampleChronicle(PREVIEW_NOW));
    useChronicle.setState({ _hasHydrated: true });
  });
});

describe("Appearance", () => {
  async function openAppearance() {
    const shell = await renderShell();
    await press("Open menu");
    await press("Appearance");
    expect(screen.getByText("Personalise how your chronicle looks. Saved with your account.")).toBeTruthy();
    return shell;
  }

  it("opens from the drawer, which closes, with the account's theme chosen", async () => {
    await openAppearance();
    // The drawer has gone, its Appearance button with it (the app behind the sheet is hidden, so look there too).
    await waitFor(() => expect(screen.queryByRole("button", { name: "Appearance", includeHiddenElements: true })).toBeNull());
    expect(screen.getAllByRole("radio").map((r) => r.props.accessibilityLabel)).toEqual(["Light", "Dark", "Lavender", "Device · 11:30 PM", "12-hour · 11:30 PM", "24-hour · 23:30"]);
    expect(screen.getByRole("radio", { name: useChronicle.getState().themeMode === "lavender" ? "Lavender" : "Light" }).props.accessibilityState).toEqual({ checked: true });
  });

  it("changes the theme, Reduce transparency and the clock in the shared store", async () => {
    await openAppearance();
    await press("Dark", "radio");
    expect(useChronicle.getState().themeMode).toBe("dark");
    expect(screen.getByRole("radio", { name: "Dark" }).props.accessibilityState).toEqual({ checked: true });
    expect(screen.getByRole("radio", { name: "Lavender" }).props.accessibilityState).toEqual({ checked: false });

    const reduce = screen.getByRole("switch", { name: "Reduce transparency" });
    expect(reduce.props.accessibilityState).toMatchObject({ checked: false });
    await fireEvent.press(reduce);
    expect(useChronicle.getState().reduceTransparency).toBe(true);
    expect(screen.getByRole("switch", { name: "Reduce transparency" }).props.accessibilityState).toMatchObject({ checked: true });

    await press("24-hour · 23:30", "radio");
    expect(useChronicle.getState().profile.timeFormat).toBe("24h");
    await press(/^Device · /, "radio");
    expect(useChronicle.getState().profile.timeFormat).toBeUndefined();
  });

  it("says the app is installed, and goes to Settings", async () => {
    const { navigate } = await openAppearance();
    expect(screen.getByText("You're using DoOrDie as an installed app.")).toBeTruthy();
    await press("Profile, notifications, backups and your account", "link");
    expect(navigate).toHaveBeenCalledWith("/settings");
    await waitFor(() => expect(screen.queryByText("Reduce transparency")).toBeNull());
  });
});

describe("Search", () => {
  const access = resolveFeatureAccess({ accountId: "demo" });

  it("lists every page and the tour, the first highlighted, and opens what's chosen", async () => {
    const { navigate } = await renderShell();
    await press("Search");
    const all = paletteResults("", access);
    for (const entry of all) expect(screen.getByLabelText(entry.label)).toBeTruthy();
    expect(screen.getByRole("link", { name: "Roadmap" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Feature tour" })).toBeTruthy();

    await press("Daily Journal", "link");
    expect(navigate).toHaveBeenCalledWith("/journal");
    await waitFor(() => expect(screen.queryByLabelText("Search pages")).toBeNull());
  });

  it("matches as the web does, opens the first match from the keyboard, and says when nothing matches", async () => {
    const { navigate } = await renderShell();
    await press("Search");
    const box = screen.getByLabelText("Search pages");
    await fireEvent.changeText(box, "sleep");
    const matches = paletteResults("sleep", access);
    expect(matches.length).toBeGreaterThan(0);
    for (const entry of matches) expect(screen.getByLabelText(entry.label)).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Roadmap" })).toBeNull();
    await fireEvent(box, "submitEditing");
    expect(navigate).toHaveBeenCalledWith(matches[0].href);

    await press("Search");
    await fireEvent.changeText(screen.getByLabelText("Search pages"), "zzz");
    expect(screen.getByText("No modules match “zzz”.")).toBeTruthy();
  });

  it("opens the tour from its entry", async () => {
    const { onTour } = await renderShell();
    await press("Search");
    await fireEvent.changeText(screen.getByLabelText("Search pages"), "tutorial");
    await press("Feature tour");
    expect(onTour).toHaveBeenCalled();
  });
});

describe("The notification centre", () => {
  async function openCentre() {
    const shell = await renderShell();
    await fireEvent.press(screen.getByRole("button", { name: /^Notifications, \d+ unread$/ }));
    expect(screen.getByRole("header", { name: "Notifications" })).toBeTruthy();
    return shell;
  }

  it("shows the shared rules' inbox, grouped as the web groups it", async () => {
    await openCentre();
    const inbox = expectedInbox();
    expect(inbox.items.length).toBeGreaterThan(3);
    // The bell behind the panel counts what's unread.
    expect(screen.getByRole("button", { name: `Notifications, ${inbox.unread} unread`, includeHiddenElements: true })).toBeTruthy();
    for (const group of inbox.groups) {
      const section = screen.getByLabelText(PRIORITY_LABEL[group.priority]);
      for (const n of group.items) expect(within(section).getAllByText(n.title).length).toBeGreaterThan(0);
    }
    // The references' first notices.
    expect(screen.getByText("173 days to UPSC CSE 2027")).toBeTruthy();
    expect(screen.getByText("3 revisions overdue")).toBeTruthy();
  });

  it("marks one read, snoozes and dismisses others, and marks the rest read, in the store", async () => {
    await openCentre();
    const first = expectedInbox().items[0];
    await press(`Mark "${first.title}" as read`);
    expect(useChronicle.getState().notifyState.readIds).toContain(first.id);
    expect(screen.queryByRole("button", { name: `Mark "${first.title}" as read` })).toBeNull();

    const second = expectedInbox().items.find((n) => !n.read)!;
    await press(`Snooze "${second.title}"`);
    expect(useChronicle.getState().notifyState.snoozedUntil[second.id]).toBeTruthy();
    await waitFor(() => expect(screen.queryByText(second.title)).toBeNull());

    const third = expectedInbox().items.find((n) => n.id !== first.id)!;
    await press(`Dismiss "${third.title}"`);
    expect(useChronicle.getState().notifyState.dismissedIds).toContain(third.id);
    await waitFor(() => expect(screen.queryByText(third.title)).toBeNull());

    await press("Mark all as read");
    await waitFor(() => expect(screen.getByRole("button", { name: "Notifications", includeHiddenElements: true })).toBeTruthy());
    expect(screen.queryByRole("button", { name: "Mark all as read" })).toBeNull();
    expect(screen.queryByRole("button", { name: /^Mark ".*" as read$/ })).toBeNull();
  });

  it("opens a notice's page, reading it, and closes", async () => {
    const { navigate } = await openCentre();
    const first = expectedInbox().items[0];
    await press(first.cta, "link");
    expect(navigate).toHaveBeenCalledWith(first.href);
    expect(useChronicle.getState().notifyState.readIds).toContain(first.id);
    await waitFor(() => expect(screen.queryByRole("header", { name: "Notifications" })).toBeNull());
  });

  it("changes the settings the web reads: a rule, a category, the digest", async () => {
    await openCentre();
    await press("Notification settings");
    expect(screen.getByRole("header", { name: "Notification settings" })).toBeTruthy();

    const rule = screen.getByRole("switch", { name: "Overdue revisions" });
    expect(rule.props.accessibilityState).toMatchObject({ checked: true });
    await fireEvent.press(rule);
    expect(useChronicle.getState().notify?.mutedRules).toContain("revision-overdue");

    await press("Revision", "togglebutton");
    expect(useChronicle.getState().notify?.mutedCategories).toContain("revision");
    // A muted category's rules can't be switched one by one.
    expect(screen.getByRole("switch", { name: "Overdue revisions" }).props.accessibilityState).toMatchObject({ checked: false, disabled: true });

    const digest = screen.getByRole("switch", { name: "Daily digest" });
    const wasOn = digest.props.accessibilityState.checked;
    await fireEvent.press(digest);
    expect(useChronicle.getState().notify?.digest).toBe(!wasOn);
    expect(screen.queryByText(wasOn ? "Digest time" : "Quiet hours")).toBeNull();
    expect(screen.getByText(wasOn ? "Quiet hours" : "Digest time")).toBeTruthy();

    await press("Back to notifications");
    expect(screen.getByRole("header", { name: "Notifications" })).toBeTruthy();
  });
});

describe("Links that open Daily Capture on the web", () => {
  /** A page's link, through the shell, as Home's and the notification centre's links go. */
  function Link({ href }: { href: string }) {
    const { navigate } = useShell();
    return <Pressable accessibilityRole="link" accessibilityLabel={href} onPress={() => navigate(href)} />;
  }

  it("open it at the section and date they name, over the page, without leaving it", async () => {
    const { navigate } = await renderShell(
      <>
        <Link href="/journal?new=1&section=life" />
        <Link href="/journal?section=goals&date=2026-11-30" />
        <Link href="/journal" />
      </>,
    );
    await press("/journal?new=1&section=life", "link");
    expect(screen.getByText("Daily Capture")).toBeTruthy();
    expect(screen.getByRole("tab", { name: /^Life,/ }).props.accessibilityState).toEqual({ selected: true });
    expect(screen.getByText("Tuesday, 1 December 2026 · Today")).toBeTruthy();
    expect(navigate).not.toHaveBeenCalled();
  });

  it("open another day when they name one, and leave a plain link to the journal alone", async () => {
    const { navigate } = await renderShell(
      <>
        <Link href="/journal?section=goals&date=2026-11-30" />
        <Link href="/journal" />
      </>,
    );
    await press("/journal", "link");
    expect(navigate).toHaveBeenCalledWith("/journal");
    expect(screen.queryByText("Daily Capture")).toBeNull();
    await press("/journal?section=goals&date=2026-11-30", "link");
    expect(screen.getByRole("tab", { name: /^Goals,/ }).props.accessibilityState).toEqual({ selected: true });
    expect(screen.getByText(/^Monday, 30 November 2026/)).toBeTruthy();
  });
});

describe("The dock", () => {
  it("hides while the keyboard is up, and comes back when it goes", async () => {
    await renderShell();
    expect(screen.getByRole("button", { name: "Log entry" })).toBeTruthy();
    await act(async () => {
      DeviceEventEmitter.emit("keyboardWillShow", { endCoordinates: { height: 336, screenY: 508 } });
    });
    expect(screen.queryByRole("button", { name: "Log entry" })).toBeNull();
    await act(async () => {
      DeviceEventEmitter.emit("keyboardWillHide", { endCoordinates: { height: 0, screenY: 844 } });
    });
    expect(screen.getByRole("button", { name: "Log entry" })).toBeTruthy();
  });
});

describe("From the team", () => {
  const announcement = {
    id: "a1",
    title: "Mock series opens on Monday",
    body: "**Twelve** full-length tests, one a week.",
    category: "new_feature" as const,
    startsAt: "2026-11-30T00:00:00.000Z",
    endsAt: null,
    active: true,
    readAt: null,
    dismissedAt: null,
  };
  function teamInbox(): InboxValue {
    return {
      notice: { message: "Planned maintenance on Sunday, 9–10 pm IST.", tone: "warning" },
      items: [announcement],
      unread: [announcement],
      banner: announcement,
      unseenResponses: 0,
      reviewInvite: false,
      markRead: jest.fn(),
      dismiss: jest.fn(),
      markAllRead: jest.fn(),
      responsesSeen: jest.fn(),
      answerInvite: jest.fn(),
    };
  }
  async function renderWithTeam(team: InboxValue) {
    const navigate = jest.fn();
    await render(
      <SafeAreaProvider initialMetrics={metrics}>
        <AppearanceProvider>
          <FixedClock at={PREVIEW_NOW}>
            <TeamInboxContext.Provider value={team}>
              <AppShell pathname="/dashboard" onNavigate={navigate} account={{ signedIn: true, status: "Synced", tone: "ok" }}>
                <Page>
                  <View />
                </Page>
              </AppShell>
            </TeamInboxContext.Provider>
          </FixedClock>
        </AppearanceProvider>
      </SafeAreaProvider>,
    );
    return navigate;
  }

  it("counts the team's unread announcements in the bell, lists them first, and opens one", async () => {
    const team = teamInbox();
    const navigate = await renderWithTeam(team);
    const own = expectedInbox().unread;
    await fireEvent.press(await screen.findByRole("button", { name: `Notifications, ${own + 1} unread` }));
    const section = screen.getByLabelText("From the team");
    expect(within(section).getByText("Mock series opens on Monday")).toBeTruthy();
    // The web's plain-text line drops markdown, and hyphens with it.
    expect(within(section).getByText("New feature · Twelve full length tests, one a week.")).toBeTruthy();
    await press("Mock series opens on Monday, unread", "link");
    expect(team.markRead).toHaveBeenCalledWith("a1");
    expect(navigate).toHaveBeenCalledWith("/announcements#a1");
  });

  it("marks the team's announcements read with everything else", async () => {
    const team = teamInbox();
    await renderWithTeam(team);
    await fireEvent.press(await screen.findByRole("button", { name: /^Notifications, \d+ unread$/ }));
    await press("Mark all as read");
    expect(team.markAllRead).toHaveBeenCalled();
  });

  it("puts the app-wide notice and the newest announcement at the top of the page, and dismisses it", async () => {
    const team = teamInbox();
    await renderWithTeam(team);
    expect(screen.getByText("Planned maintenance on Sunday, 9–10 pm IST.")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Mock series opens on Monday" })).toBeTruthy();
    await press('Dismiss "Mock series opens on Monday"');
    expect(team.dismiss).toHaveBeenCalledWith("a1");
  });
});

describe("Design-gate links (development and preview builds)", () => {
  afterEach(() => requestGate(null));

  it("open Daily Capture at the section asked, on a fresh Home", async () => {
    requestGate({ open: "capture", section: "life" });
    await renderShell();
    expect(await screen.findByText("Daily Capture")).toBeTruthy();
    expect(screen.getByRole("tab", { name: /^Life,/ }).props.accessibilityState).toEqual({ selected: true });
  });

  it("open the drawer, or an overlay, as asked", async () => {
    requestGate({ open: "drawer" });
    await renderShell();
    expect(await screen.findByRole("link", { name: "Roadmap" })).toBeTruthy();
    await act(async () => requestGate({ open: "search" }));
    expect(await screen.findByLabelText("Search pages")).toBeTruthy();
    // Opening search closed the drawer, as the shell always does.
    await waitFor(() => expect(screen.queryByRole("button", { name: "Appearance", includeHiddenElements: true })).toBeNull());
  });
});
