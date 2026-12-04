import { notFound } from "next/navigation";
import { PrepareWithAI } from "@/components/admin/releases/prepare-ai";
import { discoverEnabled } from "@/lib/discover/mode";

/** Prepare with AI (Discover ONE): instructions and the package kit for an outside assistant. A 404 wherever Discover is off. */
export default function PrepareRoute() {
  if (!discoverEnabled()) notFound();
  return <PrepareWithAI />;
}
