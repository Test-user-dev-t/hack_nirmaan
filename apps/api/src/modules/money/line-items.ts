import { lineItemParamsSchema, saveLineItemSchema, toDateOnly } from "@nirman/shared";
import { z } from "zod";
import { ApiError } from "@/http/errors";
import { writeAudit, type AuditRequestMeta } from "@/lib/audit";
import { prisma } from "@/lib/db";
import { assertProjectAccess, type AuthenticatedUser } from "@/lib/permissions";
import { ProjectInputError } from "@/modules/projects/errors";

export const LINE_ITEM_PLANNING_ROLES = ["ops", "partnership"] as const;

const editLineItemBudget = z.strictObject({
  startDate: saveLineItemSchema.shape.startDate,
  budgetAmount: saveLineItemSchema.shape.budgetAmount,
}).refine(({ startDate, budgetAmount }) => startDate !== undefined || budgetAmount !== undefined, {
  message: "Supply a start date or budget amount to change.",
});

export async function updateLineItemBudget(
  user: AuthenticatedUser,
  params: { projectId: string; activityId: unknown },
  input: unknown,
  meta: AuditRequestMeta,
) {
  await assertProjectAccess(user, params.projectId, LINE_ITEM_PLANNING_ROLES);
  const { projectId, activityId } = lineItemParamsSchema.parse(params);
  const data = editLineItemBudget.parse(input);
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`
      SELECT a.id FROM "activity" a
      JOIN "milestone" m ON m.id = a."milestoneId"
      WHERE a.id = ${activityId} AND m."projectId" = ${projectId}
      FOR NO KEY UPDATE OF a
    `;
    const activity = await tx.activity.findFirst({
      where: { id: activityId, milestone: { projectId } },
      select: { startDate: true, dueDate: true, budgetAmount: true, archivedAt: true },
    });
    if (!activity) throw new ApiError(404, "not_found", "Line item not found.");
    if (activity.archivedAt) throw new ApiError(409, "conflict", "Restore this line item before editing its plan.");
    if (data.startDate && activity.dueDate && data.startDate > activity.dueDate) {
      throw new ProjectInputError("Start date cannot be after the due date.", "startDate");
    }
    const updated = await tx.activity.update({ where: { id: activityId }, data });
    const before = {
      startDate: activity.startDate ? toDateOnly(activity.startDate) : null,
      budgetAmount: activity.budgetAmount?.toFixed(2) ?? null,
    };
    const after = {
      startDate: updated.startDate ? toDateOnly(updated.startDate) : null,
      budgetAmount: updated.budgetAmount?.toFixed(2) ?? null,
    };
    await writeAudit(tx, {
      actorId: user.id, entityType: "activity", entityId: activityId, action: "update_plan",
      before, after: { projectId, ...after }, ...meta,
    });
    return { activityId, ...after };
  });
}
