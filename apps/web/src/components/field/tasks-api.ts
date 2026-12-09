import type { Role } from "@nirman/shared";
import { apiGet, apiPost } from "@/lib/api-client";

export const TASK_STATUSES = ["TODO", "IN_PROGRESS", "BLOCKED", "DONE"] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];

interface TaskPerson {
  id: string;
  name: string;
  role: Role;
}

// Lane L0 contract. Keep this within the field lane until the shared contract lands.
export interface TaskDto {
  id: string;
  projectId: string;
  projectName: string;
  title: string;
  description: string | null;
  assignee: TaskPerson;
  createdBy: TaskPerson;
  dueDate: string;
  priority: "LOW" | "NORMAL" | "HIGH";
  status: TaskStatus;
  milestoneId: string | null;
  activityId: string | null;
  createdAt: string;
  updatedAt: string;
}

export function getAssignedTasks() {
  return apiGet<{ items: TaskDto[] }>("/api/tasks?scope=assigned");
}

export function updateTaskStatus(id: string, body: { status: TaskStatus; note?: string }) {
  return apiPost<TaskDto>(`/api/tasks/${encodeURIComponent(id)}/status`, body);
}
