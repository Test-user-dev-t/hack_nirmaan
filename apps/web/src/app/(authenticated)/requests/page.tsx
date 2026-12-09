import { redirect } from "next/navigation";
import type { ProjectListItem } from "@nirman/shared";
import { RequestsView } from "@/components/requests/requests-view";
import { Alert } from "@/components/ui/alert";
import { PageHeader } from "@/components/ui/page-header";
import { ApiRequestError } from "@/lib/api-error";
import { apiGet } from "@/lib/api-server";
import type { ChangeRequestDto } from "@/lib/api-types/requests";
import { requireServerSession } from "@/lib/session";

async function RequestResults() {
  try {
    const [{ items }, { projects }] = await Promise.all([
      apiGet<{ items: ChangeRequestDto[] }>("/api/requests"),
      apiGet<{ projects: ProjectListItem[] }>("/api/projects"),
    ]);
    return <RequestsView initialRequests={items} projects={projects} />;
  } catch (error) {
    if (error instanceof ApiRequestError && error.status === 403) redirect("/forbidden");
    if (error instanceof ApiRequestError && error.status === 401) redirect("/login");
    return (
      <Alert variant="error" role="alert" title="Could not load requests">
        Refresh the page to try again.
      </Alert>
    );
  }
}

export default async function RequestsPage() {
  const { user } = await requireServerSession();
  if (user.role !== "partnership" && user.role !== "ops") redirect("/forbidden");

  return (
    <>
      <PageHeader title="Requests" description="Request extra funds, more time, or resources for a project." />
      <RequestResults />
    </>
  );
}
