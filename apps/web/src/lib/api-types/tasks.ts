import type { Role } from "@nirman/shared";

export const TASK_PRIORITIES = ["LOW", "NORMAL", "HIGH"] as const;
export const TASK_STATUSES = ["TODO", "IN_PROGRESS", "BLOCKED", "DONE"] as const;

export type TaskPriority = (typeof TASK_PRIORITIES)[number];
export type TaskStatus = (typeof TASK_STATUSES)[number];

interface TaskPerson {
  id: string;
  name: string;
  role: Role;
}

export interface TaskDto {
  id: string;
  projectId: string;
  projectName: string;
  title: string;
  description: string | null;
  assignee: TaskPerson;
  createdBy: TaskPerson;
  dueDate: string;
  priority: TaskPriority;
  status: TaskStatus;
  milestoneId: string | null;
  activityId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateTaskInput {
  projectId: string;
  title: string;
  description?: string;
  assigneeId: string;
  dueDate: string;
  milestoneId?: string;
  activityId?: string;
  priority: TaskPriority;
}

export interface TaskStatusInput {
  status: TaskStatus;
  note?: string;
}
