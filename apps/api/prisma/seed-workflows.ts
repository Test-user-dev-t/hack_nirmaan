import type { PrismaClient } from "@prisma/client";
import { writeAudit } from "../src/lib/audit";
import { today } from "../src/modules/projects/today";

const PROJECT_ID = "seed-project-nir-2026-01";
const SITE_ID = "seed-site-hadapsar";
const DAY_MS = 86_400_000;

export async function seedDemoWorkflows(
  prisma: PrismaClient,
  ids: { adminId: string; partnershipId: string; opsId: string; fieldId: string }
): Promise<void> {
  const now = today();
  const day = (offset: number) => new Date(now.getTime() + offset * DAY_MS);

  await prisma.$transaction(async (tx) => {
    await tx.projectMember.upsert({
      where: { projectId_userId: { projectId: PROJECT_ID, userId: ids.fieldId } },
      create: { projectId: PROJECT_ID, userId: ids.fieldId, role: "FIELD", siteId: SITE_ID },
      update: {},
    });

    const milestone = await tx.milestone.upsert({
      where: { id: "seed-workflow-milestone" },
      create: { id: "seed-workflow-milestone", projectId: PROJECT_ID, title: "Complete classroom readiness checks", targetDate: day(12) },
      update: {},
    });
    const activity = await tx.activity.upsert({
      where: { id: "seed-workflow-activity" },
      create: {
        id: "seed-workflow-activity",
        milestoneId: milestone.id,
        siteId: SITE_ID,
        ownerId: ids.fieldId,
        title: "Check tablets and the classroom projector",
        dueDate: day(4),
      },
      update: {},
    });

    const tasks = [
      {
        id: "seed-task-classroom-readiness",
        title: "Submit classroom readiness update",
        description: "Collect the two school checklists before the next funder update.",
        assigneeId: ids.opsId,
        createdById: ids.partnershipId,
        dueDate: day(8),
        priority: "HIGH",
      },
      {
        id: "seed-task-hadapsar-devices",
        title: "Check the Hadapsar classroom devices",
        description: "Record the number of working tablets and confirm the projector turns on.",
        assigneeId: ids.fieldId,
        createdById: ids.opsId,
        dueDate: day(4),
        priority: "NORMAL",
        activityId: activity.id,
      },
    ] as const;
    for (const task of tasks) {
      if (await tx.task.findUnique({ where: { id: task.id } })) continue;
      await tx.task.create({
        data: { ...task, projectId: PROJECT_ID, milestoneId: milestone.id, events: { create: { actorId: task.createdById, status: "TODO" } } },
      });
      await writeAudit(tx, {
        actorId: task.createdById,
        entityType: "task",
        entityId: task.id,
        action: "assign",
        after: { projectId: PROJECT_ID, assigneeId: task.assigneeId, title: task.title, status: "TODO" },
      });
    }

    const changeRequestId = "seed-request-replacement-projectors";
    if (!(await tx.changeRequest.findUnique({ where: { id: changeRequestId } }))) {
      await tx.changeRequest.create({
        data: {
          id: changeRequestId,
          projectId: PROJECT_ID,
          kind: "EXTRA_FUNDS",
          amount: "18500.00",
          neededBy: day(10),
          reason: "Replace two aging projectors before the next set of teacher workshops.",
          raisedById: ids.partnershipId,
        },
      });
      await writeAudit(tx, {
        actorId: ids.partnershipId, entityType: "change_request", entityId: changeRequestId, action: "create",
        after: { projectId: PROJECT_ID, kind: "EXTRA_FUNDS", amount: "18500.00", status: "PENDING" },
      });
    }

    const accountRequestId = "seed-account-request-wagholi";
    if (!(await tx.accountRequest.findUnique({ where: { id: accountRequestId } }))) {
      const request = await tx.accountRequest.create({
        data: {
          id: accountRequestId,
          projectId: PROJECT_ID,
          siteId: "seed-site-wagholi",
          fullName: "Asha Shinde",
          email: "asha.shinde@example.org",
          reason: "Help run the weekend digital classroom sessions at Wagholi school.",
          requestedById: ids.opsId,
        },
      });
      await writeAudit(tx, {
        actorId: ids.opsId, entityType: "account_request", entityId: request.id, action: "create",
        after: { projectId: PROJECT_ID, siteId: request.siteId, email: request.email, status: "PENDING" },
      });
    }

    const grantId = "seed-grant-digital-fy26";
    await tx.grantInstalment.upsert({
      where: { id: "seed-workflow-instalment" },
      create: {
        id: "seed-workflow-instalment", grantId, label: "Digital classrooms follow-up instalment",
        dueOn: day(15), amount: "250000.00", createdById: ids.partnershipId,
      },
      update: {},
    });
    const kind = await tx.reportKind.findUniqueOrThrow({ where: { key: "PROGRESS" }, select: { id: true } });
    await tx.reportDue.upsert({
      where: { id: "seed-workflow-report-due" },
      create: {
        id: "seed-workflow-report-due", projectId: PROJECT_ID, grantId, kindId: kind.id,
        periodStart: day(-30), periodEnd: day(-1), dueOn: day(9), createdById: ids.partnershipId,
      },
      update: {},
    });
  });
}
