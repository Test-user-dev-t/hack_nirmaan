import { redirect } from "next/navigation";
import { idSchema, type ProjectListItem } from "@nirman/shared";
import { TasksView } from "@/components/tasks/tasks-view";
import { Alert } from "@/components/ui/alert";
import { PageHeader } from "@/components/ui/page-header";
import { ApiRequestError } from "@/lib/api-error";
import { apiGet } from "@/lib/api-server";
import type { TaskDto } from "@/lib/api-types/tasks";
import { requireServerSession } from "@/lib/session";

async function TaskResults({ role, projectId }: { role: "partnership" | "ops"; projectId: string | undefined }) {
  const query = new URLSearchParams();
  if (projectId) query.set("projectId", projectId);
  function taskList(scope: "created" | "assigned") {
    const filters = new URLSearchParams(query);
    filters.set("scope", scope);
    return apiGet<{ items: TaskDto[] }>(`/api/tasks?${filters}`);
  }
  const results = await Promise.all([
    taskList("created"),
    role === "ops" ? taskList("assigned") : { items: [] },
    apiGet<{ projects: ProjectListItem[] }>("/api/projects"),
  ]).catch((error: unknown) => {
    if (error instanceof ApiRequestError && error.status === 403) redirect("/forbidden");
    if (error instanceof ApiRequestError && error.status === 401) redirect("/login");
    return null;
  });
  if (!results) {
    return (
      <Alert variant="error" role="alert" title="Could not load tasks">
        Refresh the page to try again.
      </Alert>
    );
  }
  const [created, assigned, { projects }] = results;
  return <TasksView role={role} assigned={assigned.items} created={created.items} projects={projects} />;
}

export default async function TasksPage({ searchParams }: { searchParams: Promise<{ projectId?: string | string[] }> }) {
  const { user } = await requireServerSession();
  if (user.role !== "partnership" && user.role !== "ops") redirect("/forbidden");

  const projectId = idSchema.safeParse((await searchParams).projectId).data;
  return (
    <>
      <PageHeader title="Tasks" />
      <TaskResults role={user.role} projectId={projectId} />
    </>
  );
}
