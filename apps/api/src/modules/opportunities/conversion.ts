import { Prisma, type Opportunity } from "@prisma/client";
import { convertOpportunitySchema, parseDateOnly, toDateOnly, type ProposalVersionDto } from "@nirman/shared";
import { ApiError } from "@/http/errors";
import type { AuditRequestMeta } from "@/lib/audit";
import { prisma } from "@/lib/db";
import type { AuthenticatedUser } from "@/lib/permissions";
import { assertGrantCovers } from "@/modules/partners/allocation";
import { ProjectInputError } from "@/modules/projects/errors";
import { decisionForVersion, latestSentVersion, proposalOpsOwners, toProposalVersion } from "@/modules/proposals/service";
import { assertOwner, lockOpportunity } from "./access";
import { auditPipeline } from "./audit";
import { requireStage } from "./service";

async function conversionGrant(
  tx: Prisma.TransactionClient, opportunity: Opportunity, plan: ProposalVersionDto, existingGrantId?: string
) {
  if (existingGrantId) {
    // Use the same lock as the instalment routes before checking or extending the schedule.
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`grant-schedule:${existingGrantId}`}))`;
    await tx.$queryRaw`
      SELECT "id" FROM "donor_grant"
      WHERE "id" = ${existingGrantId} AND "partnerId" = ${opportunity.partnerId} AND "currency" = 'INR'
      FOR UPDATE
    `;
    const grant = await tx.donorGrant.findFirst({
      where: { id: existingGrantId, partnerId: opportunity.partnerId, currency: "INR" },
    });
    if (!grant) throw new ProjectInputError("Choose an INR grant belonging to this donor.", "grantId");
    await assertGrantCovers(tx, grant.id, null, plan.budget, "grantId");
    const scheduled = await tx.grantInstalment.aggregate({
      where: { grantId: grant.id, cancelledAt: null }, _sum: { amount: true },
    });
    const total = plan.cashflow.reduce((sum, item) => sum.plus(item.amount), scheduled._sum.amount ?? new Prisma.Decimal(0));
    if (total.gt(grant.totalAmount)) throw new ProjectInputError("The instalment schedule exceeds this grant's total.", "grantId");
    return grant;
  }

  return tx.donorGrant.create({
    data: {
      partnerId: opportunity.partnerId,
      title: opportunity.title,
      totalAmount: plan.budget,
      currency: "INR",
      startDate: parseDateOnly(plan.timeline.startDate),
      endDate: parseDateOnly(plan.timeline.endDate),
    },
  });
}

async function buildProject(
  tx: Prisma.TransactionClient, user: AuthenticatedUser, opportunity: Opportunity,
  plan: ProposalVersionDto, code: string, grantId: string, opsIds: string[]
) {
  const template = await tx.programTemplate.findUniqueOrThrow({
    where: { id: opportunity.programTemplateId }, select: { siteLabel: true },
  });
  const itemsByMilestone = new Map<string, ProposalVersionDto["lineItems"]>();
  for (const item of plan.lineItems) {
    const items = itemsByMilestone.get(item.milestoneKey) ?? [];
    items.push(item);
    itemsByMilestone.set(item.milestoneKey, items);
  }

  return tx.project.create({
    data: {
      code,
      name: opportunity.title,
      description: plan.needAssessment,
      status: "ACTIVE",
      programTemplateId: opportunity.programTemplateId,
      siteLabel: template.siteLabel,
      startDate: parseDateOnly(plan.timeline.startDate),
      endDate: parseDateOnly(plan.timeline.endDate),
      createdById: user.id,
      funding: { create: { grantId, amount: plan.budget } },
      members: { create: [
        { userId: user.id, role: "PARTNERSHIP_MANAGER" },
        ...opsIds.map((userId) => ({ userId, role: "OPS_MANAGER" as const })),
      ] },
      milestones: { create: plan.milestones.map((milestone, sortOrder) => ({
        title: milestone.title,
        targetDate: parseDateOnly(milestone.targetDate),
        sortOrder,
        activities: { create: (itemsByMilestone.get(milestone.key) ?? []).map((item, itemOrder) => ({
          title: item.title,
          ownerId: item.ownerId,
          startDate: parseDateOnly(item.startDate),
          dueDate: parseDateOnly(item.dueDate),
          budgetAmount: item.budgetAmount,
          sortOrder: itemOrder,
        })) },
      })) },
      reportCadence: { create: plan.cadence },
    },
    include: { milestones: { include: { activities: true } }, members: true, reportCadence: true },
  });
}

export async function convertOpportunity(user: AuthenticatedUser, id: string, body: unknown, meta: AuditRequestMeta) {
  try {
    return await prisma.$transaction(async (tx) => {
      const opportunity = await lockOpportunity(tx, id);
      assertOwner(user, opportunity);
      requireStage(opportunity, ["APPROVED"], "Only a donor-approved opportunity can be converted.");
      const data = convertOpportunitySchema.parse(body);
      const version = await latestSentVersion(tx, id);
      const decision = version && await decisionForVersion(tx, version.id);
      if (!version || decision?.decision !== "APPROVED") {
        throw new ApiError(409, "conflict", "No donor-approved proposal version is available.");
      }

      const plan = toProposalVersion(version);
      const opsOwners = await proposalOpsOwners(tx, plan.lineItems);
      const latestRound = await tx.feasibilityRound.findFirst({
        where: { opportunityId: id },
        orderBy: { round: "desc" },
        select: { respondedBy: { select: { id: true, role: true, disabledAt: true } } },
      });
      const respondent = latestRound?.respondedBy;
      const opsIds = new Set(opsOwners);
      if (respondent?.role === "ops" && !respondent.disabledAt) opsIds.add(respondent.id);
      const grant = await conversionGrant(tx, opportunity, plan, data.grantId);
      const project = await buildProject(tx, user, opportunity, plan, data.code, grant.id, [...opsIds]);
      const instalments = await tx.grantInstalment.createManyAndReturn({
        data: plan.cashflow.map((item) => ({
          ...item, dueOn: parseDateOnly(item.dueOn), grantId: grant.id, createdById: user.id,
        })),
      });
      await tx.opportunity.update({ where: { id }, data: { status: "CONVERTED", convertedProjectId: project.id } });

      await auditPipeline(tx, user, meta,
        ...(!data.grantId ? [{
          entityType: "donor_grant" as const, entityId: grant.id, action: "create" as const,
          after: { partnerId: grant.partnerId, title: grant.title, totalAmount: grant.totalAmount.toFixed(2), currency: grant.currency },
        }] : []),
        {
          entityType: "project", entityId: project.id, action: "create",
          after: {
            opportunityId: id, versionId: version.id, donorDecisionId: decision.id, code: project.code, name: project.name,
            status: project.status, startDate: plan.timeline.startDate, endDate: plan.timeline.endDate,
          },
        },
        {
          entityType: "project_funding", entityId: `${project.id}:${grant.id}`, action: "create",
          after: { projectId: project.id, grantId: grant.id, amount: plan.budget },
        },
        ...project.members.map((member) => ({
          entityType: "project_member" as const, entityId: member.id, action: "create" as const,
          after: { projectId: project.id, userId: member.userId, role: member.role },
        })),
        ...project.milestones.flatMap((milestone) => [
          {
            entityType: "milestone" as const, entityId: milestone.id, action: "create" as const,
            after: { projectId: project.id, title: milestone.title, targetDate: toDateOnly(milestone.targetDate) },
          },
          ...milestone.activities.map((activity) => ({
            entityType: "activity" as const, entityId: activity.id, action: "create" as const,
            after: {
              milestoneId: milestone.id, title: activity.title, ownerId: activity.ownerId,
              startDate: activity.startDate && toDateOnly(activity.startDate), dueDate: activity.dueDate && toDateOnly(activity.dueDate),
              budgetAmount: activity.budgetAmount?.toFixed(2) ?? null,
            },
          })),
        ]),
        ...instalments.map((instalment) => ({
          entityType: "grant_instalment" as const, entityId: instalment.id, action: "create" as const,
          after: { grantId: grant.id, label: instalment.label, dueOn: toDateOnly(instalment.dueOn), amount: instalment.amount.toFixed(2) },
        })),
        {
          entityType: "report_cadence", entityId: project.reportCadence!.id, action: "create",
          after: { projectId: project.id, ...plan.cadence },
        },
        {
          entityType: "opportunity", entityId: id, action: "change",
          before: { status: "APPROVED", convertedProjectId: null },
          after: { status: "CONVERTED", convertedProjectId: project.id },
        },
      );
      return { id: project.id };
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002" &&
      Array.isArray(error.meta?.target) && error.meta.target.includes("code")) {
      throw new ApiError(409, "conflict", "A project with this code already exists.", { code: "Choose a unique project code." });
    }
    throw error;
  }
}
