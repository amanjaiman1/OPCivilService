import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Concepts } from "./concepts";

/**
 * PROJECT NEXUS: the three Echo design concepts compared before one was
 * built (docs/nexus/07-UX-DESIGN.md). Static pictures on made-up sample
 * records: nothing here reads an account, saves anything or loads Echo's
 * engine. Shown only in development, or in a build made with
 * NEXT_PUBLIC_NEXUS_CONCEPTS=1 for review; never indexed.
 */
export const metadata: Metadata = {
  title: { absolute: "Design concepts · DoOrDie" },
  robots: { index: false, follow: false, nocache: true, googleBot: { index: false, follow: false } },
};

export default function NexusConceptsPage() {
  if (process.env.NODE_ENV === "production" && process.env.NEXT_PUBLIC_NEXUS_CONCEPTS !== "1") notFound();
  return <Concepts />;
}
