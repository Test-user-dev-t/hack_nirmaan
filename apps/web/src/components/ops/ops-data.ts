import type { ProjectListItem, Role, SubmissionListItem } from "@nirman/shared";

// Temporary contract copy until the shared Tasks API type lands.
export interface TaskDto {
  id: string;
  projectId: string;
  projectName: string;
  title: string;
  description: string | null;
  assignee: { id: string; name: string; role: Role };
  createdBy: { id: string; name: string; role: Role };
  dueDate: string;
  priority: "LOW" | "NORMAL" | "HIGH";
  status: "TODO" | "IN_PROGRESS" | "BLOCKED" | "DONE";
  milestoneId: string | null;
  activityId: string | null;
  createdAt: string;
  updatedAt: string;
}

const priorityOrder: Record<TaskDto["priority"], number> = { HIGH: 0, NORMAL: 1, LOW: 2 };

export function summarizeAssignedTasks(tasks: TaskDto[], today: string) {
  const open = tasks.filter((task) => task.status !== "DONE");
  return {
    open: open.sort((a, b) => a.dueDate.localeCompare(b.dueDate) || priorityOrder[a.priority] - priorityOrder[b.priority]),
    dueToday: open.filter((task) => task.dueDate === today).length,
    overdue: open.filter((task) => task.dueDate < today).length,
  };
}

export function returnedUpdates(project: ProjectListItem, submissions: SubmissionListItem[]) {
  return submissions
    .filter((submission) => submission.state === "changes_requested" && submission.supersededById === null)
    .map((submission) => ({ project, submission }));
}

export function progressHref(params: Record<string, string>) {
  return `/progress?${new URLSearchParams(params)}`;
}
