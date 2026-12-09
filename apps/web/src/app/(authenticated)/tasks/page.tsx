import { redirect } from "next/navigation";
import type { ProjectListItem } from "@nirman/shared";
import { TasksView } from "@/components/tasks/tasks-view";
import { Alert } from "@/components/ui/alert";
import { PageHeader } from "@/components/ui/page-header";
import { ApiRequestError } from "@/lib/api-error";
import { apiGet } from "@/lib/api-server";
import type { TaskDto } from "@/lib/api-types/tasks";
import { requireServerSession } from "@/lib/session";

async function TaskResults({ role }: { role: "partnership" | "ops" }) {
  try {
    const [created, assigned, { projects }] = await Promise.all([
      apiGet<{ items: TaskDto[] }>("/api/tasks?scope=created"),
      role === "ops" ? apiGet<{ items: TaskDto[] }>("/api/tasks?scope=assigned") : { items: [] },
      apiGet<{ projects: ProjectListItem[] }>("/api/projects"),
    ]);
    return <TasksView role={role} assigned={assigned.items} created={created.items} projects={projects} />;
  } catch (error) {
    if (error instanceof ApiRequestError && error.status === 403) redirect("/forbidden");
    if (error instanceof ApiRequestError && error.status === 401) redirect("/login");
    return (
      <Alert variant="error" role="alert" title="Could not load tasks">
        Refresh the page to try again.
      </Alert>
    );
  }
}

export default async function TasksPage() {
  const { user } = await requireServerSession();
  if (user.role !== "partnership" && user.role !== "ops") redirect("/forbidden");

  return (
    <>
      <PageHeader title="Tasks" />
      <TaskResults role={user.role} />
    </>
  );
}
