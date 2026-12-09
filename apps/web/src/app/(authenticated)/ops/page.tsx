import { redirect } from "next/navigation";
import {
  CHECKER_ROLES,
  ESCALATED_CHECKER_ROLES,
  FIELD_SETUP_ROLES,
  formatDate,
  hasRole,
  homePathFor,
  isStaffRole,
  type CheckQueueItem,
  type OpsOverview,
} from "@nirman/shared";
import { OpsWorkspace } from "@/components/ops/ops-workspace";
import { PageHeader } from "@/components/ui/page-header";
import { apiGet } from "@/lib/api-server";
import { requireServerSession } from "@/lib/session";

export default async function OpsPage() {
  const { user } = await requireServerSession();
  if (!isStaffRole(user.role)) redirect(homePathFor(user.role));
  if (!hasRole(user, FIELD_SETUP_ROLES)) redirect("/forbidden");

  const canCheck = hasRole(user, [...CHECKER_ROLES, ...ESCALATED_CHECKER_ROLES]);
  const [overview, checks] = await Promise.all([
    apiGet<OpsOverview>("/api/ops/overview"),
    canCheck
      ? apiGet<{ queue: CheckQueueItem[] }>("/api/checks/queue?limit=50").then((r) => r.queue).catch(() => [])
      : Promise.resolve([]),
  ]);

  return (
    <>
      <PageHeader
        title="Operations workspace"
        crumbs={[{ label: "Dashboard", href: "/dashboard" }, { label: "Operations" }]}
        description={`Latest reporting month: ${formatDate(overview.month.start)} to ${formatDate(overview.month.end)}. Triage missing site updates, open blockers, and field checks.`}
      />
      <OpsWorkspace
        overview={overview}
        checks={checks}
        userId={user.id}
        isEscalatedChecker={user.role === "partnership"}
      />
    </>
  );
}
