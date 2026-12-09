import { idSchema, toDateOnly } from "@nirman/shared";
import { ApiError } from "@/http/errors";
import { prisma } from "@/lib/db";
import type { AuthenticatedUser } from "@/lib/permissions";
import { listActivities } from "@/modules/delivery/service";
import { countableSubmissions, summarizeApproved } from "@/modules/progress/approved-data";
import { today } from "@/modules/projects/today";

/** A line item is overdue after its due date until its latest accepted state is complete. */
export async function getProjectTimeline(user: AuthenticatedUser, projectId: string) {
  const id = idSchema.parse(projectId);
  if (!(await prisma.project.findUnique({ where: { id }, select: { id: true } }))) {
    throw new ApiError(404, "not_found", "Project not found.");
  }
  const [{ activities }, submissions] = await Promise.all([listActivities(user, id), countableSubmissions(id)]);
  const { activityStates } = summarizeApproved(submissions, []);
  const asOf = toDateOnly(today());
  return {
    today: asOf,
    lineItems: activities.map((activity) => {
      const state = activityStates.get(activity.id) ?? "NOT_STARTED";
      return {
        ...activity,
        state,
        overdue: !activity.archivedAt && activity.dueDate !== null && activity.dueDate < asOf && state !== "COMPLETED",
      };
    }),
  };
}
