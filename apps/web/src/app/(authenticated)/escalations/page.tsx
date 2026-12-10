import { redirect } from "next/navigation";
import type { CheckQueueItem, DashboardSummary, OpsOverview } from "@nirman/shared";
import { EscalationsWorkspace } from "@/components/ops/escalations-workspace";
import { handleAccessError } from "@/lib/access";
import { apiGet } from "@/lib/api-server";
import { requireServerSession } from "@/lib/session";
import { isOversightAdmin } from "@/lib/ui-permissions";

export const metadata = { title: "Escalations" };

async function loadEscalationData() {
  try {
    return await Promise.all([
      apiGet<DashboardSummary>("/api/dashboard/summary"),
      apiGet<OpsOverview>("/api/ops/overview"),
      apiGet<{ queue: CheckQueueItem[] }>("/api/checks/queue?limit=50").then((r) => r.queue),
    ]);
  } catch (error) {
    handleAccessError(error);
  }
}

export default async function EscalationsPage() {
  const { user } = await requireServerSession();
  if (!isOversightAdmin(user)) redirect("/forbidden");
  const [summary, overview, checks] = await loadEscalationData();
  return <EscalationsWorkspace initialSummary={summary} initialOverview={overview} initialChecks={checks} />;
}
