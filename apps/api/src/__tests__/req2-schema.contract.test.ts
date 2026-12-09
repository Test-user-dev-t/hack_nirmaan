import { afterAll, beforeEach, describe, expect, it } from "vitest";
import {
  CHANGE_REQUEST_STATUSES,
  OPPORTUNITY_STATUSES,
  createChangeRequestSchema,
  createInteractionSchema,
  createOpportunitySchema,
  lineItemExpenseSchema,
  proposalVersionSchema,
  recordDonorDecisionSchema,
  respondToFeasibilitySchema,
  type AuthenticatedUser,
} from "@nirman/shared";
import { seedReq2Workflow } from "../../prisma/seed-req2-workflow";
import { prisma } from "@/lib/db";
import { assertProjectAccess } from "@/lib/permissions";

const projectId = "seed-project-nir-2026-01";
const partnerId = "seed-partner-sahyog";
const activityId = "seed-activity-training";
const actor = (id: string, role: AuthenticatedUser["role"]): AuthenticatedUser => ({
  id, role, name: id, email: `${id}@example.test`,
});
const admin = actor("r0-admin", "admin");
const partnership = actor("r0-partnership", "partnership");
const ops = actor("r0-ops", "ops");
const outsider = actor("r0-outsider", "ops");
const startDate = new Date("2027-01-01");
const endDate = new Date("2027-12-31");

async function reset() {
  await prisma.$executeRaw`TRUNCATE TABLE "partner", "user", "team" RESTART IDENTITY CASCADE`;
}

async function createOpportunity() {
  return prisma.opportunity.create({
    data: {
      ...createOpportunitySchema.parse({
        partnerId, title: "Teacher training", region: "Pune", targetSummary: "Train teachers", periodMonths: 12,
      }),
      ownerId: partnership.id,
    },
  });
}

const decision = recordDonorDecisionSchema.parse({
  outcome: "APPROVED", decidedOn: "2027-02-12", donorApproverName: "Donor contact", note: "Confirmed by email",
});

describe("req2 Prisma and shared contracts against PostgreSQL", () => {
  beforeEach(async () => {
    await reset();
    await prisma.user.createMany({ data: [admin, partnership, ops, outsider] });
    await prisma.partner.create({ data: { id: partnerId, name: "Funder" } });
    await prisma.project.create({
      data: {
        id: projectId, code: "R0", name: "Demo project", startDate, endDate, createdById: admin.id,
        members: { create: [{ userId: ops.id, role: "OPS_MANAGER" }, { userId: partnership.id, role: "PARTNERSHIP_MANAGER" }] },
      },
    });
    await prisma.milestone.create({
      data: {
        id: "r0-milestone", projectId, targetDate: endDate, title: "Workshops",
        activities: { create: { id: activityId, title: "Teacher training", ownerId: ops.id } },
      },
    });
  });

  afterAll(async () => {
    await reset();
    await prisma.$disconnect();
  });

  it("records an assigned feasibility answer once and keeps the original ask", async () => {
    const opportunity = await createOpportunity();
    expect(opportunity.status).toBe("REQUIREMENT");
    const ask = {
      opportunityId: opportunity.id, round: 1, askedById: partnership.id, assignedToId: ops.id,
      askNote: "Can we deliver this programme?",
    };
    const round = await prisma.feasibilityRound.create({ data: ask });
    await expect(prisma.feasibilityRound.create({ data: ask })).rejects.toMatchObject({ code: "P2002" });
    const response = respondToFeasibilitySchema.parse({ response: "Confirmed", budgetEstimate: "120000.09" });
    await expect(prisma.feasibilityRound.update({
      where: { id: round.id }, data: { ...response, respondedById: outsider.id, respondedAt: startDate },
    })).rejects.toThrow("feasibility_round_response_valid");
    const saved = await prisma.feasibilityRound.update({
      where: { id: round.id }, data: { ...response, respondedById: ops.id, respondedAt: startDate },
    });
    expect(saved.askNote).toBe(ask.askNote);
    expect(saved.budgetEstimate?.toFixed(2)).toBe("120000.09");
    await expect(prisma.feasibilityRound.update({
      where: { id: round.id }, data: { response: "Rewrite history" },
    })).rejects.toThrow("allows completion metadata once");
  });

  it("dispatches an immutable proposal version and links exactly one immutable decision to it", async () => {
    const opportunity = await createOpportunity();
    const proposal = await prisma.proposal.create({ data: { opportunityId: opportunity.id, createdById: partnership.id } });
    const version = await prisma.proposalVersion.create({
      data: {
        ...proposalVersionSchema.parse({
          needAssessment: "Classrooms need equipment.", objectives: [{ description: "Equip ten classrooms" }],
          milestones: [], lineItems: [], budget: "120000.09", cashflow: [],
          timeline: { startDate: "2027-01-01", endDate: "2027-12-31" },
          cadence: { frequency: "YEARLY", dayOfPeriod: 366 },
        }),
        proposalId: proposal.id, versionNo: 1, createdById: partnership.id,
      },
    });
    const input = { ...decision, subjectType: "PROPOSAL" as const, subjectId: version.id, recordedById: partnership.id };
    await expect(prisma.donorDecision.create({ data: input })).rejects.toThrow("requires a sent proposal version");
    await prisma.proposalVersion.update({
      where: { id: version.id }, data: { sentToDonorAt: startDate, sentById: partnership.id },
    });
    const recorded = await prisma.donorDecision.create({ data: input });
    expect(recorded.subjectId).toBe(version.id);
    await expect(prisma.donorDecision.create({ data: input })).rejects.toMatchObject({ code: "P2002" });
    await expect(prisma.proposalVersion.update({
      where: { id: version.id }, data: { needAssessment: "Changed" },
    })).rejects.toThrow("allows completion metadata once");
    await expect(prisma.donorDecision.delete({ where: { id: recorded.id } })).rejects.toThrow("append-only");
  });

  it("allows a project member to create and forward a request while rejecting a same-role outsider", async () => {
    await expect(assertProjectAccess(outsider, projectId, ["ops"])).rejects.toMatchObject({ statusCode: 403 });
    const member = await assertProjectAccess(ops, projectId, ["ops"]);
    const request = await prisma.changeRequest.create({
      data: {
        ...createChangeRequestSchema.parse({ type: "BUDGET_OVERRUN", reason: "Additional trainers", amount: "1750.15", activityId }),
        projectId, raisedById: member.id,
      },
    });
    expect(request.amount?.toFixed(2)).toBe("1750.15");
    await expect(prisma.changeRequest.update({
      where: { id: request.id }, data: { reason: "Edited reason", status: "WITHDRAWN" },
    })).rejects.toThrow("content is immutable");

    await assertProjectAccess(partnership, projectId, ["partnership"]);
    await prisma.changeRequest.update({
      where: { id: request.id },
      data: { status: "FORWARDED_TO_DONOR", forwardedById: partnership.id, forwardedAt: startDate },
    });
    await expect(prisma.changeRequest.update({
      where: { id: request.id }, data: { status: "APPROVED" },
    })).rejects.toThrow("requires a matching donor decision");

    const approved = await prisma.$transaction(async (tx) => {
      await tx.donorDecision.create({
        data: { ...decision, subjectType: "CHANGE_REQUEST", subjectId: request.id, recordedById: partnership.id },
      });
      const row = await tx.changeRequest.update({ where: { id: request.id }, data: { status: "APPROVED" } });
      await tx.auditLog.create({
        data: {
          entityType: "change_request", entityId: request.id, actorId: partnership.id, action: "record_donor_decision",
          beforeJson: { status: "FORWARDED_TO_DONOR" }, afterJson: { status: "APPROVED" },
        },
      });
      return row;
    });
    expect(approved).toMatchObject({ status: "APPROVED", reason: "Additional trainers", forwardedById: partnership.id });
    await expect(prisma.changeRequest.delete({ where: { id: request.id } })).rejects.toThrow("preserve workflow history");
  });

  it("enforces interaction scope and unique acknowledgements, and keeps escalation history", async () => {
    const input = createInteractionSchema.parse({
      projectId, activityId, type: "CALL", occurredAt: "2027-01-01T08:00:00Z",
      participants: ["School coordinator"], summary: "Discussed the delivery date.",
    });
    const { acknowledgeUserIds, ...details } = input;
    expect(acknowledgeUserIds).toEqual([]);
    await expect(prisma.interaction.create({
      data: { ...details, projectId: null, authorId: ops.id },
    })).rejects.toThrow("interaction_context_valid");
    const interaction = await prisma.interaction.create({ data: { ...details, authorId: ops.id } });
    const acknowledgement = { interactionId: interaction.id, userId: partnership.id, requiredAt: startDate };
    const ack = await prisma.interactionAck.create({ data: acknowledgement });
    await expect(prisma.interactionAck.create({ data: acknowledgement })).rejects.toMatchObject({ code: "P2002" });
    await prisma.interactionAck.update({ where: { id: ack.id }, data: { acknowledgedAt: startDate } });
    await expect(prisma.interactionAck.delete({ where: { id: ack.id } })).rejects.toThrow("preserves workflow history");
    await expect(prisma.interaction.update({
      where: { id: interaction.id }, data: { summary: "Rewrite" },
    })).rejects.toThrow("append-only");

    const escalation = await prisma.escalation.create({
      data: {
        projectId, raisedById: ops.id, againstRole: "partnership", reason: "Confirm new dates",
        linkedType: "INTERACTION", linkedId: interaction.id,
      },
    });
    const resolved = await prisma.escalation.update({
      where: { id: escalation.id },
      data: { status: "RESOLVED", resolvedById: admin.id, resolvedAt: startDate, resolution: "Dates agreed" },
    });
    expect(resolved).toMatchObject({ status: "RESOLVED", reason: "Confirm new dates" });
    await expect(prisma.escalation.update({
      where: { id: escalation.id }, data: { resolution: "New resolution" },
    })).rejects.toThrow("allows completion metadata once");
  });

  it("persists expense links, optional cadence and immutable report versions", async () => {
    await prisma.project.update({ where: { id: projectId }, data: { frequency: "YEARLY", dayOfPeriod: 366 } });
    await expect(prisma.project.update({ where: { id: projectId }, data: { dayOfPeriod: null } }))
      .rejects.toThrow("project_cadence_valid");
    await prisma.activity.update({ where: { id: activityId }, data: { startDate, dueDate: endDate, budgetAmount: "3400.25" } });
    const { category, ...expense } = lineItemExpenseSchema.parse({
      category: "Staff", amount: "1200.05", description: "Training", spentOn: "2027-01-03", activityId,
    });
    const spending = await prisma.expenseEntry.create({
      data: { ...expense, description: `[${category}] ${expense.description}`, projectId, recordedById: ops.id },
      include: { activity: true },
    });
    expect(spending.activity?.budgetAmount?.toFixed(2)).toBe("3400.25");
    expect(spending.amount.toFixed(2)).toBe("1200.05");

    const data = {
      projectId, periodStart: startDate, periodEnd: endDate, dataJson: { approvedSubmissions: 0 },
      templateVersion: "2", pdfBlobKey: "reports/example.pdf",
    };
    const oldStyleReport = await prisma.reportSnapshot.create({ data: { ...data, versionNo: 1, generatedById: partnership.id } });
    expect(oldStyleReport).toMatchObject({ status: "FINALISED", draftedById: null, sentToDonorAt: null });
    const draft = await prisma.reportSnapshot.create({
      data: { ...data, versionNo: 2, status: "DRAFT", draftedById: ops.id, generatedById: ops.id },
    });
    await expect(prisma.reportSnapshot.update({ where: { id: draft.id }, data: { status: "SUBMITTED" } }))
      .rejects.toThrow("append-only");
    const sent = await prisma.reportSnapshot.create({
      data: { ...data, versionNo: 3, status: "SENT", draftedById: ops.id, generatedById: partnership.id, sentToDonorAt: endDate },
    });
    expect(sent.sentToDonorAt).toEqual(endDate);
  });

  it("seeds every stage, acknowledgement state and team exactly once across reruns", async () => {
    const actors = { adminId: admin.id, partnershipId: partnership.id, opsId: ops.id };
    await seedReq2Workflow(prisma, actors);
    const auditCount = await prisma.auditLog.count();
    await seedReq2Workflow(prisma, actors);
    expect((await prisma.opportunity.findMany({ orderBy: { status: "asc" } })).map(({ status }) => status))
      .toEqual(OPPORTUNITY_STATUSES);
    expect((await prisma.changeRequest.findMany({ orderBy: { status: "asc" } })).map(({ status }) => status))
      .toEqual(CHANGE_REQUEST_STATUSES);
    expect(await prisma.interaction.count()).toBe(3);
    expect(await prisma.interactionAck.count({ where: { acknowledgedAt: null } })).toBe(2);
    expect(await prisma.interactionAck.count({ where: { acknowledgedAt: { not: null } } })).toBe(1);
    expect(await prisma.escalation.count({ where: { status: "OPEN" } })).toBe(1);
    expect(await prisma.team.count()).toBe(2);
    expect(await prisma.auditLog.count()).toBe(auditCount);
    expect(auditCount).toBeGreaterThan(0);
  });
});
