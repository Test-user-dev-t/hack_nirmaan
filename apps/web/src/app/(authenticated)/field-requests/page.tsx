import type { ProjectListItem } from "@nirman/shared";
import { FieldAccountRequests } from "@/components/ops/field-account-requests";
import { loadOperationsData, requireOperations } from "@/components/ops/server-data";
import { PageHeader } from "@/components/ui/page-header";
import { apiGet } from "@/lib/api-server";
import type { AccountRequestDto } from "@/lib/api-types/account-requests";

export default async function FieldRequestsPage() {
  await requireOperations();
  const [projects, history] = await Promise.all([
    loadOperationsData(apiGet<{ projects: ProjectListItem[] }>("/api/projects"), "Could not load your projects. Reload the page to try again."),
    loadOperationsData(apiGet<{ items: AccountRequestDto[] }>("/api/account-requests"), "Could not load request history. Reload the page to try again."),
  ]);
  return (
    <>
      <PageHeader
        crumbs={[{ label: "Progress", href: "/progress" }, { label: "Field account requests" }]}
        title="Field staff account requests"
        description="Requesting an account is optional. Ask Admin for a login when someone at a project site needs to submit their own field updates."
      />
      <FieldAccountRequests
        projects={projects.data?.projects ?? []}
        initial={history.data?.items ?? []}
        projectsProblem={projects.problem}
        historyProblem={history.problem}
      />
    </>
  );
}
