import { idSchema } from "@nirman/shared";
import { z } from "zod";
import { TASK_PRIORITIES, TASK_STATUSES, type TaskPriority, type TaskStatus } from "@/lib/api-types/tasks";

export const PRIORITY_LABELS: Record<TaskPriority, string> = { LOW: "Low", NORMAL: "Normal", HIGH: "High" };
export const STATUS_LABELS: Record<TaskStatus, string> = {
  TODO: "To do",
  IN_PROGRESS: "In progress",
  BLOCKED: "Blocked",
  DONE: "Done",
};

const optionalText = z.string().trim().optional().transform((value) => value || undefined);

const taskSchema = z.object({
  projectId: idSchema,
  title: z.string().trim().min(1, "Enter a task title."),
  description: optionalText,
  assigneeId: idSchema,
  dueDate: z.iso.date("Enter a valid due date."),
  milestoneId: idSchema.optional(),
  activityId: idSchema.optional(),
  priority: z.enum(TASK_PRIORITIES),
});

const statusSchema = z.object({ status: z.enum(TASK_STATUSES), note: optionalText });

export function readTaskForm(form: FormData) {
  return taskSchema.safeParse({
    ...Object.fromEntries(form),
    milestoneId: form.get("milestoneId") || undefined,
    activityId: form.get("activityId") || undefined,
  });
}

export function readTaskStatusForm(form: FormData) {
  return statusSchema.safeParse(Object.fromEntries(form));
}
