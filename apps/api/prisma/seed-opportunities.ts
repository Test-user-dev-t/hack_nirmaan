import type { OpportunityStatus, Prisma, PrismaClient } from "@prisma/client";
import { parseDateOnly, type CreateProposalVersionInput } from "@nirman/shared";

const PIPELINE_EXAMPLES = [
  { status: "REQUIREMENT", title: "Digital learning in Satara" },
  { status: "FEASIBILITY", title: "Digital learning in Nashik", ask: true },
  { status: "NEGOTIATION", title: "Digital learning in Sangli", ask: true, response: true },
  { status: "PROPOSAL_SENT", title: "Digital learning in Solapur", ask: true, response: true, sent: true },
  { status: "APPROVED", title: "Digital learning in Kolhapur", ask: true, response: true, sent: true, decision: "APPROVED" },
  { status: "DECLINED", title: "Digital learning in Akola", ask: true, response: true, sent: true, decision: "REJECTED" },
  { status: "CONVERTED", title: "Digital Learning Centres - Pune", ask: true, response: true, sent: true, decision: "APPROVED" },
] satisfies {
  status: OpportunityStatus;
  title: string;
  ask?: boolean;
  response?: boolean;
  sent?: boolean;
  decision?: "APPROVED" | "REJECTED";
}[];

const TEMPLATE_NAME = "Demo school digital learning";
const PARTNER_ID = "seed-partner-sahyog";
const PROJECT_ID = "seed-project-nir-2026-01";

type SeedActors = { partnershipId: string; opsId: string };
type PipelineExample = (typeof PIPELINE_EXAMPLES)[number];

function auditCreate(
  tx: Prisma.TransactionClient,
  actorId: string,
  entityType: string,
  entityId: string,
  afterJson: Prisma.InputJsonObject
) {
  return tx.auditLog.create({ data: { actorId, entityType, entityId, action: "create", afterJson } });
}

async function seedExample(
  tx: Prisma.TransactionClient,
  ids: SeedActors,
  programTemplateId: string,
  example: PipelineExample
): Promise<void> {
  const id = `seed-opportunity-${example.status.toLowerCase()}`;
  const converted = example.status === "CONVERTED";
  const opportunity = {
    id,
    title: example.title,
    partnerId: PARTNER_ID,
    programTemplateId,
    region: "Maharashtra",
    targetSummary: "Provide digital learning and teacher training in ten government schools.",
    targetValue: "500",
    unit: "students",
    periodMonths: 12,
    status: example.status,
    ownerId: ids.partnershipId,
    convertedProjectId: converted ? PROJECT_ID : null,
  };

  const { count } = await tx.opportunity.createMany({
    data: { ...opportunity, createdAt: parseDateOnly("2026-01-05") },
    skipDuplicates: true,
  });
  if (!count) return;
  await auditCreate(tx, ids.partnershipId, "opportunity", id, opportunity);

  const budget = converted ? "2500000.00" : "1200000.00";
  const askedAt = parseDateOnly("2026-01-12");
  const respondedAt = parseDateOnly("2026-01-19");
  const sentAt = parseDateOnly("2026-01-26");
  const decidedOn = "2026-02-09";

  if (example.ask) {
    const ask = {
      opportunityId: id,
      round: 1,
      askedById: ids.partnershipId,
      requestedFromId: ids.opsId,
      askNote: "Confirm school capacity, equipment and the proposed start date.",
    };
    const response = example.response ? {
      respondedById: ids.opsId,
      feasibleTarget: opportunity.targetValue,
      resourcesNeeded: "Ten classroom kits and two trainers.",
      budgetEstimate: budget,
      timelineMonths: 12,
      response: "Delivery is feasible in two waves, subject to school readiness.",
      respondedAt: respondedAt.toISOString(),
    } : {};
    const round = await tx.feasibilityRound.create({
      data: { ...ask, ...response, createdAt: askedAt },
    });
    await auditCreate(tx, ids.partnershipId, "feasibility_round", round.id, ask);
    if (example.response) {
      await tx.auditLog.create({
        data: { actorId: ids.opsId, entityType: "feasibility_round", entityId: round.id, action: "submit", afterJson: response },
      });
    }
  }

  if (!example.response) return;
  const proposal = await tx.proposal.create({ data: { opportunityId: id, createdAt: respondedAt } });
  await auditCreate(tx, ids.partnershipId, "proposal", proposal.id, { opportunityId: id });

  const content = {
    needAssessment: "Schools have limited access to digital lessons and teacher training.",
    objectives: "Equip ten classrooms and reach 500 students.",
    targetValue: "500",
    unit: "students",
    milestones: [{ key: "classrooms", title: "Classrooms ready", targetDate: "2026-06-30" }],
    lineItems: [{
      milestoneKey: "classrooms", title: "Install classroom kits", ownerId: ids.opsId,
      startDate: "2026-04-01", dueDate: "2026-06-30", budgetAmount: budget,
    }],
    budget,
    cashflow: [{ label: "First instalment", dueOn: "2026-04-01", amount: budget }],
    timeline: { startDate: "2026-04-01", endDate: "2027-03-31" },
    cadence: { frequency: "QUARTERLY", dayOfPeriod: 15 },
  } satisfies CreateProposalVersionInput;

  const version = await tx.proposalVersion.create({
    data: {
      ...content,
      proposalId: proposal.id,
      versionNo: 1,
      createdById: ids.partnershipId,
      createdAt: respondedAt,
      ...(example.sent ? { sentToDonorAt: sentAt, sentById: ids.partnershipId } : {}),
    },
  });
  await auditCreate(tx, ids.partnershipId, "proposal_version", version.id, {
    proposalId: proposal.id,
    versionNo: version.versionNo,
    ...content,
    sentToDonorAt: version.sentToDonorAt?.toISOString() ?? null,
    sentById: version.sentById,
  });

  if (example.decision) {
    const decision = {
      subjectType: "PROPOSAL",
      subjectId: version.id,
      decision: example.decision,
      decidedOn,
      decidedByName: "Meera Kulkarni",
      recordedById: ids.partnershipId,
      evidenceBlobKey: `demo/opportunities/${id}/decision.pdf`,
      note: "Illustrative donor decision for demo data.",
    } as const;
    const saved = await tx.donorDecision.create({ data: { ...decision, decidedOn: parseDateOnly(decidedOn) } });
    await auditCreate(tx, ids.partnershipId, "donor_decision", saved.id, decision);
  }
}

export async function seedDemoOpportunities(prisma: PrismaClient, ids: SeedActors): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const { count } = await tx.programTemplate.createMany({
      data: { name: TEMPLATE_NAME, description: "Digital classrooms and teacher training.", siteLabel: "School" },
      skipDuplicates: true,
    });
    const template = await tx.programTemplate.findUniqueOrThrow({ where: { name: TEMPLATE_NAME } });
    if (count) {
      await auditCreate(tx, ids.partnershipId, "program_template", template.id, { name: template.name });
    }

    for (const example of PIPELINE_EXAMPLES) {
      await seedExample(tx, ids, template.id, example);
    }
  });
}
