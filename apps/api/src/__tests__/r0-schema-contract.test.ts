import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";

const date = new Date("2027-04-01T00:00:00Z");
const later = new Date("2027-05-01T00:00:00Z");

beforeEach(async () => {
  await prisma.$executeRaw`TRUNCATE TABLE "user", "partner", "program_template" RESTART IDENTITY CASCADE`;
  await prisma.user.createMany({
    data: [
      { id: "partnership", email: "p@example.org", name: "Partnership", role: "partnership" },
      { id: "ops", email: "o@example.org", name: "Operations", role: "ops" },
      { id: "admin", email: "a@example.org", name: "Admin", role: "admin" },
    ],
  });
  await prisma.project.create({
    data: { id: "project", code: "R0", name: "Project", createdById: "partnership", startDate: date, endDate: later },
  });
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe("R0 PostgreSQL contracts", () => {
  it("versions the proposal, records sending once and preserves donor decisions", async () => {
    const partner = await prisma.partner.create({ data: { name: "Donor" } });
    const template = await prisma.programTemplate.create({ data: { name: "Demo programme" } });
    const opportunity = await prisma.opportunity.create({
      data: {
        partnerId: partner.id, programTemplateId: template.id, ownerId: "partnership", title: "Digital classrooms",
        region: "Pune", targetSummary: "Reach 500 students", targetValue: "500", periodMonths: 12, unit: "students",
      },
    });
    expect(opportunity.status).toBe("REQUIREMENT");

    const ask = {
      opportunityId: opportunity.id, round: 1, askedById: "partnership", requestedFromId: "ops", askNote: "Check capacity",
      createdAt: date,
    };
    const round = await prisma.feasibilityRound.create({ data: ask });
    await expect(prisma.feasibilityRound.create({ data: ask })).rejects.toThrow();
    const response = {
      respondedById: "ops", respondedAt: later, feasibleTarget: "450", resourcesNeeded: "Trainer",
      budgetEstimate: "10000.25", timelineMonths: 12, response: "Feasible with one trainer",
    };
    await expect(prisma.feasibilityRound.update({ where: { id: round.id }, data: { ...response, askNote: "Changed" } })).rejects.toThrow();
    const completed = await prisma.feasibilityRound.update({ where: { id: round.id }, data: response });
    expect(completed.budgetEstimate?.toFixed(2)).toBe("10000.25");
    await expect(prisma.feasibilityRound.update({ where: { id: round.id }, data: { response: "Rewritten" } })).rejects.toThrow();

    const proposal = await prisma.proposal.create({ data: { opportunityId: opportunity.id } });
    const version = await prisma.proposalVersion.create({
      data: {
        proposalId: proposal.id, versionNo: 1, createdById: "partnership", needAssessment: "Computer labs",
        objectives: "Train students", targetValue: "450", unit: "students", budget: "10000.25", milestones: [],
        lineItems: [], cashflow: [], timeline: {}, cadence: {},
      },
    });
    await prisma.proposalVersion.update({
      where: { id: version.id }, data: { sentToDonorAt: later, sentById: "partnership" },
    });
    await expect(prisma.proposalVersion.update({ where: { id: version.id }, data: { budget: "1.00" } })).rejects.toThrow();
    const decision = {
      subjectType: "PROPOSAL", subjectId: version.id, decision: "APPROVED", decidedOn: later,
      decidedByName: "Donor contact", evidenceBlobKey: "uploads/staff/decision.pdf", recordedById: "partnership",
    } as const;
    await expect(prisma.donorDecision.create({ data: { ...decision, subjectId: "missing" } })).rejects.toThrow();
    const saved = await prisma.donorDecision.create({ data: decision });
    await expect(prisma.donorDecision.delete({ where: { id: saved.id } })).rejects.toThrow();
  });

  it("retains workflow history while allowing a request to be forwarded, acknowledged and escalated", async () => {
    const request = await prisma.changeRequest.create({
      data: { projectId: "project", kind: "EXTRA_FUNDS", amount: "1250.00", raisedById: "ops", reason: "Materials" },
    });
    expect(request.status).toBe("PENDING");
    await prisma.changeRequest.update({
      where: { id: request.id },
      data: { status: "FORWARDED_TO_DONOR", forwardedAt: later, forwardedById: "partnership" },
    });
    await expect(prisma.changeRequest.update({
      where: { id: request.id }, data: { status: "APPROVED", reason: "Rewritten" },
    })).rejects.toThrow();

    const interaction = await prisma.interaction.create({
      data: {
        projectId: "project", changeRequestId: request.id, authorId: "partnership",
        occurredAt: date, type: "NOTE", summary: "Forwarded to donor",
      },
    });
    await expect(prisma.interaction.delete({ where: { id: interaction.id } })).rejects.toThrow();
    const ack = { interactionId: interaction.id, userId: "ops" };
    await prisma.interactionAck.create({ data: { ...ack, requiredAt: date } });
    const acknowledged = await prisma.interactionAck.update({
      where: { interactionId_userId: ack }, data: { acknowledgedAt: later },
    });
    expect(acknowledged.acknowledgedAt).toEqual(later);
    await expect(prisma.interactionAck.update({
      where: { interactionId_userId: ack }, data: { acknowledgedAt: date },
    })).rejects.toThrow();

    const escalation = await prisma.escalation.create({
      data: { projectId: "project", raisedById: "ops", againstRole: "partnership", reason: "Review requested" },
    });
    const resolved = await prisma.escalation.update({
      where: { id: escalation.id },
      data: { status: "RESOLVED", resolvedById: "admin", resolvedAt: later, resolution: "Budget checked" },
    });
    expect(resolved.status).toBe("RESOLVED");
    await expect(prisma.escalation.update({
      where: { id: escalation.id }, data: { resolution: "Rewritten" },
    })).rejects.toThrow();
  });

  it("keeps the legacy decision projection and report snapshot behavior compatible", async () => {
    const request = await prisma.changeRequest.create({
      data: { projectId: "project", kind: "OTHER", raisedById: "ops", reason: "Old route" },
    });
    await prisma.changeRequestDecision.create({
      data: { requestId: request.id, byId: "admin", decision: "REJECTED", note: "Legacy decision" },
    });
    expect(await prisma.changeRequest.findUnique({ where: { id: request.id } })).toMatchObject({
      status: "REJECTED", forwardedAt: null,
    });

    const cadence = await prisma.reportCadence.create({
      data: { projectId: "project", frequency: "YEARLY", dayOfPeriod: 31 },
    });
    expect(cadence.frequency).toBe("YEARLY");
    await expect(prisma.reportCadence.create({ data: { frequency: "MONTHLY", dayOfPeriod: 1 } })).rejects.toThrow();

    const report = await prisma.reportSnapshot.create({
      data: {
        projectId: "project", periodStart: date, periodEnd: later, versionNo: 1,
        dataJson: {}, templateVersion: "1", pdfBlobKey: "reports/project/1.pdf", generatedById: "partnership",
      },
    });
    expect(report.status).toBe("FINALISED");
    await prisma.reportIssue.create({ data: { snapshotId: report.id, issuedById: "partnership" } });
    await expect(prisma.reportSnapshot.update({ where: { id: report.id }, data: { status: "SENT" } })).rejects.toThrow();
  });
});
