"use client";

import { useChronicle, useHasHydrated } from "@/lib/store";
import { Plus } from "lucide-react";
import { CaptureSectionButton } from "@/components/capture/capture-trigger";
import { useNotifications } from "@/components/notifications/use-notifications";
import { useAccount } from "@/components/account/account-session";
import { Card } from "@/components/ui/card";
import { activePlans } from "@/lib/roadmap";
import { Loading } from "@/components/ui/loading";
import { cn } from "@/lib/utils";
import {
  ActivityPanel,
  CoachNudge,
  FocusPanel,
  GoalsPanel,
  MetricGrid,
  MockPanel,
  RevisionPanel,
  TodayPanel,
  TrendPanel,
  WelcomePanel,
} from "@/components/dashboard/widgets";
import { RoadmapWeekCard } from "@/components/roadmap/dashboard-card";
import { HabitsPanel } from "@/components/habits/habits-panel";
import { HomeCard } from "@/components/discover/entry/gate";
import { useDiscoverSummary } from "@/components/discover/entry/summary-context";

/**
 * What's new (Project DISCOVER): the latest release this account may open, drawn with the
 * page from the layout's list. Nothing where Discover is off, and no code of it in that
 * build (components/discover/entry/gate.ts).
 */
function WhatsNewCard() {
  const summary = useDiscoverSummary();
  if (!summary) return null;
  return <HomeCard summary={summary} className="md:order-2 md:col-span-12" quietClassName="md:order-[13] md:col-span-12" />;
}

function FirstStudyEntry() {
  const { mode } = useAccount();
  const { inbox, ready, evaluated } = useNotifications();
  const note = inbox.items.find((item) => item.ruleId === "first-study-entry");
  if (mode !== "cloud" || !ready || !evaluated || !note) return null;

  return (
    <Card className="flex flex-wrap items-center justify-between gap-3 border-accent/25 bg-accent/[0.06] p-4 md:order-2 md:col-span-12">
      <div>
        <h2 className="text-sm font-semibold text-paper">{note.title}</h2>
        <p className="mt-1 text-xs text-paper/70">{note.body}</p>
      </div>
      <CaptureSectionButton target={{}} className="bg-accent px-4 text-sm font-semibold text-accent-fg">
        <Plus className="h-4 w-4" aria-hidden /> {note.cta}
      </CaptureSectionButton>
    </Card>
  );
}

/**
 * Home. One twelve-column grid whose proportions follow what
 * matters: the greeting and the headline numbers, then the year of activity
 * beside today, then study performance, then revision, mocks and goals, then
 * the plan and the milestones.
 *
 * The source order is the phone's reading order (today and revision come
 * early); from `md` the `order-*` classes arrange the same panels for wider
 * screens, so nothing is rendered twice. Two columns until `wide` (1440px):
 * between 1280 and 1440 the docked sidebar leaves too little room for three
 * cards side by side.
 */
export default function HomePage() {
  const hydrated = useHasHydrated();
  const hasPlans = useChronicle((s) => activePlans(s.plans).length > 0);
  if (!hydrated) return <Loading />;

  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-12 wide:gap-5">
      <WelcomePanel className="h-full md:order-1 md:col-span-12 wide:col-span-5" />
      <MetricGrid className="md:order-2 md:col-span-12 wide:col-span-7" />
      <FirstStudyEntry />
      <WhatsNewCard />
      <TodayPanel className="h-full md:order-4 md:col-span-6 wide:col-span-4" />
      <RevisionPanel className="h-full md:order-5 md:col-span-6 wide:order-7 wide:col-span-4" />
      <ActivityPanel className="h-full md:order-3 md:col-span-12 wide:col-span-8" />
      <TrendPanel className="h-full md:order-6 md:col-span-6 wide:order-5 wide:col-span-7" />
      <FocusPanel className="h-full md:order-7 md:col-span-6 wide:order-6 wide:col-span-5" />
      <MockPanel className="h-full md:order-8 md:col-span-6 wide:col-span-4" />
      <GoalsPanel className="h-full md:order-9 md:col-span-6 wide:col-span-4" />
      {hasPlans && (
        <div className="md:order-10 md:col-span-6 wide:col-span-4 [&>*]:h-full">
          <RoadmapWeekCard />
        </div>
      )}
      <HabitsPanel className={cn("h-full md:order-11 md:col-span-6", hasPlans ? "wide:col-span-4" : "wide:col-span-6")} />
      <CoachNudge className={cn("h-full md:order-12", hasPlans ? "md:col-span-12 wide:col-span-4" : "md:col-span-6 wide:col-span-6")} />
    </div>
  );
}
