import { Prisma, type Opportunity } from "@prisma/client";
import { convertOpportunitySchema, parseDateOnly, toDateOnly, type ProposalVersionDto } from "@nirman/shared";
import { ApiError } from "@/http/errors";
import { writeAudit, type AuditEntityType } from "@/lib/audit";
import { prisma } from "@/lib/db";
import { assertGrantCovers } from "@/modules/partners/allocation";
import { ProjectInputError } from "@/modules/projects/errors";
import { toVersion } from "@/modules/proposals/service";
import { lockOpportunity } from "./access";
import { requireTransition, setOpportunityStatus, type WorkflowActor } from "./workflow";

type Tx = Prisma.TransactionClient;

async function approvedVersion(tx: Tx, opportunityId: string): Promise<ProposalVersionDto> {
  const sent = await tx.proposalVersion.findMany({
    where: { proposal: { opportunityId }, sentToDonorAt: { not: null } },
  });
  const approval = await tx.donorDecision.findFirst({
    where: { subjectType: "PROPOSAL", subjectId: { in: sent.map(({ id }) => id) }, outcome: "APPROVED" },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
  });
  const version = sent.find(({ id }) => id === approval?.subjectId);
  if (!version) throw new ApiError(409, "conflict", "This opportunity has no approved sent proposal.");
  return toVersion(version);
}

async function conversionMembers(
  tx: Tx, actor: WorkflowActor, opportunityId: string, selected: string[], version: ProposalVersionDto
) {
  const lineOwners = version.lineItems.flatMap(({ ownerId }) => ownerId ? [ownerId] : []);
  const round = await tx.feasibilityRound.findFirst({
    where: { opportunityId, respondedAt: { not: null } }, orderBy: { round: "desc" }, select: { assignedToId: true },
  });
  const ids = new Set([actor.user.id, ...selected, ...lineOwners]);
  if (round) ids.add(round.assignedToId);
  const staff = await tx.user.findMany({
    where: { id: { in: [...ids] }, role: { in: ["partnership", "ops"] }, disabledAt: null },
    select: { id: true, role: true },
  });
  const available = new Set(staff.map(({ id }) => id));
  if (selected.some((id) => !available.has(id))) {
    throw new ProjectInputError("Choose active Partnerships or Operations users.", "memberIds");
  }
  const managers = staff.filter(({ id, role }) => id === actor.user.id || selected.includes(id) || role === "ops");
  return {
    members: managers.map(({ id, role }) => ({
      userId: id, role: role === "ops" ? "OPS_MANAGER" as const : "PARTNERSHIP_MANAGER" as const,
    })),
    opsIds: new Set(managers.filter(({ role }) => role === "ops").map(({ id }) => id)),
  };
}

async function conversionGrant(
  tx: Tx, actor: WorkflowActor, opportunity: Opportunity, version: ProposalVersionDto, grantId?: string
): Promise<string> {
  if (!grantId) {
    const data = {
      partnerId: opportunity.partnerId, title: opportunity.title, totalAmount: version.budget,
      currency: "INR", startDate: parseDateOnly(version.timeline.startDate),
      endDate: parseDateOnly(version.timeline.endDate), ...version.cadence,
    };
    const grant = await tx.donorGrant.create({ data });
    await writeAudit(tx, {
      actorId: actor.user.id, ...actor.meta, entityType: "donor_grant", entityId: grant.id, action: "create",
      after: { ...data, startDate: toDateOnly(data.startDate), endDate: toDateOnly(data.endDate) },
    });
    return grant.id;
  }

  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`grant-schedule:${grantId}`}))`;
  const eligible = await tx.donorGrant.findFirst({
    where: { id: grantId, partnerId: opportunity.partnerId, currency: "INR" },
    select: { id: true },
  });
  if (!eligible) throw new ProjectInputError("Choose an INR grant for this donor.", "grantId");
  await assertGrantCovers(tx, grantId, null, version.budget, "grantId");
  const grant = await tx.donorGrant.findUniqueOrThrow({ where: { id: grantId } });
  const { _sum } = await tx.grantInstalment.aggregate({
    where: { grantId, cancelledAt: null }, _sum: { amount: true },
  });
  const scheduled = version.cashflow.reduce((sum, row) => sum.add(row.amount), _sum.amount ?? new Prisma.Decimal(0));
  if (scheduled.gt(grant.totalAmount)) {
    throw new ProjectInputError("The proposed instalments exceed the remaining grant schedule.", "grantId");
  }
  return grant.id;
}

interface AuditRecord {
  id: string;
  after: Prisma.InputJsonObject;
}

async function auditCreated(tx: Tx, actor: WorkflowActor, entityType: AuditEntityType, records: AuditRecord[]) {
  if (records.length === 0) return;
  await tx.auditLog.createMany({
    data: records.map(({ id, after }) => ({
      entityType, entityId: id, action: "create", actorId: actor.user.id, ...actor.meta, afterJson: after,
    })),
  });
}

async function copyProjectPlan(
  tx: Tx, actor: WorkflowActor, projectId: string, grantId: string, version: ProposalVersionDto, opsIds: Set<string>
): Promise<void> {
  const milestones = await tx.milestone.createManyAndReturn({
    data: version.milestones.map(({ title, targetDate }, sortOrder) => ({
      projectId, title, targetDate: parseDateOnly(targetDate), sortOrder,
    })),
  });
  const milestoneIds = new Map(milestones.map(({ id, sortOrder }) => [version.milestones[sortOrder]!.key, id]));
  const activities = await tx.activity.createManyAndReturn({
    data: version.lineItems.map((item, sortOrder) => ({
      milestoneId: milestoneIds.get(item.milestoneKey)!, title: item.title, sortOrder,
      ownerId: item.ownerId && opsIds.has(item.ownerId) ? item.ownerId : null,
      startDate: parseDateOnly(item.startDate), dueDate: parseDateOnly(item.dueDate), budgetAmount: item.budgetAmount,
    })),
  });
  const instalments = await tx.grantInstalment.createManyAndReturn({
    data: version.cashflow.map(({ label, dueOn, amount }) => ({
      grantId, label, dueOn: parseDateOnly(dueOn), amount, createdById: actor.user.id,
    })),
  });

  await auditCreated(tx, actor, "milestone", milestones.map(({ id, title, targetDate, sortOrder }) => ({
    id, after: { projectId, title, targetDate: toDateOnly(targetDate), sortOrder, proposalVersionId: version.id },
  })));
  await auditCreated(tx, actor, "activity", activities.map(({ id, milestoneId, ownerId, sortOrder }) => ({
    id, after: { ...version.lineItems[sortOrder], projectId, milestoneId, sortOrder, ownerId, proposalVersionId: version.id },
  })));
  await auditCreated(tx, actor, "grant_instalment", instalments.map(({ id, label, dueOn, amount }) => ({
    id, after: { grantId, label, dueOn: toDateOnly(dueOn), amount: amount.toFixed(2), proposalVersionId: version.id },
  })));
}

export async function convertOpportunity(actor: WorkflowActor, opportunityId: string, input: unknown) {
  const data = convertOpportunitySchema.parse(input);
  try {
    return await prisma.$transaction(async (tx) => {
      const opportunity = await lockOpportunity(tx, opportunityId, actor.user);
      if (opportunity.convertedProjectId) return { projectId: opportunity.convertedProjectId, created: false };
      requireTransition(opportunity, "CONVERTED");

      const version = await approvedVersion(tx, opportunityId);
      const { members, opsIds } = await conversionMembers(tx, actor, opportunityId, data.memberIds, version);
      const siteLabel = opportunity.programTemplateId
        ? (await tx.programTemplate.findUnique({ where: { id: opportunity.programTemplateId }, select: { siteLabel: true } }))?.siteLabel
        : undefined;
      const grantId = await conversionGrant(tx, actor, opportunity, version, data.grantId);
      const project = await tx.project.create({
        data: {
          code: data.code, name: opportunity.title, description: opportunity.targetSummary,
          programTemplateId: opportunity.programTemplateId, siteLabel, createdById: actor.user.id,
          startDate: parseDateOnly(version.timeline.startDate), endDate: parseDateOnly(version.timeline.endDate),
          ...version.cadence,
          funding: { create: { grantId, amount: version.budget } },
          members: { create: members },
        },
        include: { members: true },
      });

      await copyProjectPlan(tx, actor, project.id, grantId, version, opsIds);
      await writeAudit(tx, {
        actorId: actor.user.id, ...actor.meta, entityType: "project", entityId: project.id, action: "create",
        after: {
          code: project.code, name: project.name, description: project.description, status: project.status,
          programTemplateId: project.programTemplateId, opportunityId, proposalVersionId: version.id,
          ...version.timeline, ...version.cadence,
        },
      });
      await writeAudit(tx, {
        actorId: actor.user.id, ...actor.meta, entityType: "project_funding", entityId: `${project.id}:${grantId}`,
        action: "create", after: { projectId: project.id, grantId, amount: version.budget },
      });
      await auditCreated(tx, actor, "project_member", project.members.map(({ id, userId, role }) => ({
        id, after: { projectId: project.id, userId, role },
      })));
      await setOpportunityStatus(tx, actor, opportunity, "CONVERTED", project.id);
      return { projectId: project.id, created: true };
    }, { timeout: 15000 });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002" &&
        Array.isArray(error.meta?.target) && error.meta.target.includes("code")) {
      throw new ApiError(409, "conflict", "A project with this code already exists.", { code: "Choose another project code." });
    }
    throw error;
  }
}
