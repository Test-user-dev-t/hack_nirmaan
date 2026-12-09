import { z } from "zod";
import { dateField, idSchema, optionalText, requiredText } from "./projects";
import type { Role } from "./roles";

export const taskPrioritySchema = z.enum(["LOW", "NORMAL", "HIGH"]);
export const taskStatusSchema = z.enum(["TODO", "IN_PROGRESS", "BLOCKED", "DONE"]);

export const taskQuerySchema = z.object({
  scope: z.enum(["assigned", "created"]),
  projectId: idSchema.or(z.literal("")).optional(),
  status: taskStatusSchema.or(z.literal("")).optional(),
});

export const createTaskSchema = z.object({
  projectId: idSchema,
  title: requiredText("Title", 200),
  description: optionalText(2000),
  assigneeId: idSchema,
  dueDate: dateField("Due date"),
  milestoneId: idSchema.optional(),
  activityId: idSchema.optional(),
  priority: taskPrioritySchema,
});

export const taskStatusUpdateSchema = z.object({
  status: taskStatusSchema,
  note: optionalText(2000),
});

export type TaskPriority = z.infer<typeof taskPrioritySchema>;
export type TaskStatus = z.infer<typeof taskStatusSchema>;
export type CreateTaskInput = z.input<typeof createTaskSchema>;
export type TaskStatusUpdateInput = z.input<typeof taskStatusUpdateSchema>;

export interface TaskDto {
  id: string;
  projectId: string;
  projectName: string;
  title: string;
  description: string | null;
  assignee: { id: string; name: string; role: Role };
  createdBy: { id: string; name: string; role: Role };
  dueDate: string;
  priority: TaskPriority;
  status: TaskStatus;
  milestoneId: string | null;
  activityId: string | null;
  createdAt: string;
  updatedAt: string;
}
