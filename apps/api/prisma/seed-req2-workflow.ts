import {
  CHANGE_REQUEST_STATUSES,
  OPPORTUNITY_STATUSES,
  type ChangeRequestStatus,
  type OpportunityStatus,
  type ProposalVersionInput,
} from "@nirman/shared";
import type { Prisma, PrismaClient } from "@prisma/client";

interface DemoActors {
  adminId: string;
  partnershipId: string;
  opsId: string;
}

const partnerId = "seed-partner-sahyog";
const projectId = "seed-project-nir-2026-01";
const activityId = "seed-activity-training";
const date = (day: number) => new Date(Date.UTC(2026, 2, day));

function audit(
  tx: Prisma.TransactionClient,
  actorId: string,
  entityType: string,
  entityId: string,
  action = "create",
  afterJson?: Prisma.InputJsonObject,
) {
  return tx.auditLog.create({ data: { actorId, entityType, entityId, action, afterJson } });
}

const opportunityTitles: Record<OpportunityStatus, string> = {
  REQUIREMENT: "Digital learning needs in Nashik",
  FEASIBILITY: "Teacher training in Solapur",
  NEGOTIATION: "Digital labs in Nagpur",
  PROPOSAL_SENT: "Classroom equipment in Sangli",
  APPROVED: "Digital literacy workshops in Satara",
  DECLINED: "Mobile learning labs in Kolhapur",
  CONVERTED: "Digital Learning Centres - Pune",
};

const proposalContent = {
  needAssessment: "Government schools need working digital classrooms and trained teachers.",
  objectives: [{ description: "Equip schools with digital classrooms.", targetValue: "10", unit: "schools" }],
  milestones: [{ key: "training", title: "Teacher training", targetDate: "2026-09-30" }],
  lineItems: [{
    milestoneKey: "training",
    title: "Run teacher training sessions",
    startDate: "2026-04-01",
    dueDate: "2026-09-30",
    budgetAmount: "300000.00",
  }],
  budget: "2500000.00",
  cashflow: [{ label: "First instalment", dueOn: "2026-04-01", amount: "1250000.00" }],
  timeline: { startDate: "2026-04-01", endDate: "2027-03-31" },
  cadence: { frequency: "QUARTERLY", dayOfPeriod: 92 },
} satisfies ProposalVersionInput;

async function seedProposal(
  tx: Prisma.TransactionClient, opportunityId: string, status: OpportunityStatus, partnershipId: string,
): Promise<void> {
  const proposal = await tx.proposal.create({
    data: { opportunityId, createdById: partnershipId, createdAt: date(5) },
  });
  const sent = status !== "NEGOTIATION";
  const version = await tx.proposalVersion.create({
    data: {
      ...proposalContent, proposalId: proposal.id, versionNo: 1, createdById: partnershipId,
      createdAt: date(5),
      ...(sent ? { sentById: partnershipId, sentToDonorAt: date(7) } : {}),
    },
  });
  await audit(tx, partnershipId, "proposal", proposal.id);
  await audit(tx, partnershipId, "proposal_version", version.id);
  if (sent) await audit(tx, partnershipId, "proposal_version", version.id, "send", { sentToDonorAt: date(7).toISOString() });
  if (status === "APPROVED" || status === "DECLINED" || status === "CONVERTED") {
    await seedDecision(tx, "PROPOSAL", version.id, status === "DECLINED" ? "REJECTED" : "APPROVED", partnershipId);
  }
}

async function seedDecision(
  tx: Prisma.TransactionClient,
  subjectType: "PROPOSAL" | "CHANGE_REQUEST",
  subjectId: string,
  outcome: "APPROVED" | "REJECTED",
  partnershipId: string,
): Promise<void> {
  const decision = await tx.donorDecision.create({
    data: {
      subjectType, subjectId, outcome, decidedOn: date(9), createdAt: date(9),
      donorApproverName: "Meera Kulkarni", recordedById: partnershipId,
      note: "Demo decision recorded from the donor meeting.",
    },
  });
  await audit(tx, partnershipId, "donor_decision", decision.id, "record", { subjectType, subjectId, outcome });
}

async function seedOpportunity(
  tx: Prisma.TransactionClient, status: OpportunityStatus, { partnershipId, opsId }: DemoActors,
): Promise<void> {
  const id = `seed-req2-opp-${status.toLowerCase()}`;
  if (await tx.opportunity.findUnique({ where: { id }, select: { id: true } })) return;

  const title = opportunityTitles[status];
  await tx.opportunity.create({
    data: {
      id, partnerId, status, title, region: "Maharashtra", targetSummary: "Equip 10 schools and train teachers.",
      targetValue: "10", unit: "schools", periodMonths: 12, ownerId: partnershipId,
      createdAt: date(1), ...(status === "CONVERTED" ? { convertedProjectId: projectId } : {}),
    },
  });
  await audit(tx, partnershipId, "opportunity", id, "create", { status });
  if (status === "REQUIREMENT") return;

  const answered = status !== "FEASIBILITY";
  const round = await tx.feasibilityRound.create({
    data: {
      opportunityId: id, round: 1, askedById: partnershipId, assignedToId: opsId, createdAt: date(2),
      askNote: "Confirm the equipment and trainers needed for 10 schools.",
      ...(answered ? {
        respondedById: opsId, respondedAt: date(4), feasibleTarget: "10",
        resourcesNeeded: "Two trainers and ten classroom equipment kits.",
        budgetEstimate: "2500000.00", timelineMonths: 12, response: "The delivery team can support this plan.",
      } : {}),
    },
  });
  await audit(tx, partnershipId, "feasibility_round", round.id, "ask", { opportunityId: id });
  if (!answered) return;
  await audit(tx, opsId, "feasibility_round", round.id, "respond", { respondedAt: date(4).toISOString() });
  await seedProposal(tx, id, status, partnershipId);
}

const changeReasons: Record<ChangeRequestStatus, string> = {
  PENDING: "Additional equipment is needed for the teacher training sessions.",
  FORWARDED_TO_DONOR: "The training calendar moved due to a school closure.",
  APPROVED: "The donor accepted the revised trainer travel budget.",
  REJECTED: "The donor declined to cover a second set of training materials.",
  WITHDRAWN: "The school confirmed that existing equipment can be used.",
};

async function seedChangeRequest(
  tx: Prisma.TransactionClient, status: ChangeRequestStatus, { opsId, partnershipId }: DemoActors,
): Promise<void> {
  const id = `seed-req2-change-${status.toLowerCase()}`;
  if (await tx.changeRequest.findUnique({ where: { id }, select: { id: true } })) return;

  const delay = status === "FORWARDED_TO_DONOR";
  await tx.changeRequest.create({
    data: {
      id, projectId, activityId, type: delay ? "TIMELINE_DELAY" : "BUDGET_OVERRUN",
      ...(delay ? { newDate: new Date("2026-10-10") } : { amount: "12500.00" }),
      reason: changeReasons[status], raisedById: opsId, createdAt: date(2),
    },
  });
  await audit(tx, opsId, "change_request", id, "create", { status: "PENDING" });

  if (status === "PENDING") return;
  if (status === "WITHDRAWN") {
    await tx.changeRequest.update({ where: { id }, data: { status } });
    await audit(tx, opsId, "change_request", id, "withdraw", { status });
    return;
  }
  await tx.changeRequest.update({
    where: { id },
    data: { status: "FORWARDED_TO_DONOR", forwardedAt: date(6), forwardedById: partnershipId },
  });
  await audit(tx, partnershipId, "change_request", id, "forward", { status: "FORWARDED_TO_DONOR" });
  if (status === "FORWARDED_TO_DONOR") return;

  await seedDecision(tx, "CHANGE_REQUEST", id, status, partnershipId);
  await tx.changeRequest.update({ where: { id }, data: { status } });
  await audit(tx, partnershipId, "change_request", id, "record_donor_decision", { status });
}

async function seedTeams(tx: Prisma.TransactionClient, actors: DemoActors): Promise<void> {
  const teams = [
    { id: "seed-req2-team-partnership", name: "Donor Partnerships", role: "partnership", userId: actors.partnershipId },
    { id: "seed-req2-team-ops", name: "Programme Delivery", role: "ops", userId: actors.opsId },
  ];
  for (const { userId, ...team } of teams) {
    if (await tx.team.findUnique({ where: { id: team.id }, select: { id: true } })) continue;
    await tx.team.create({ data: team });
    await audit(tx, actors.adminId, "team", team.id);
    await tx.user.update({ where: { id: userId }, data: { teamId: team.id } });
    await audit(tx, actors.adminId, "user", userId, "assign_team", { teamId: team.id });
  }
}

async function seedCommunication(
  tx: Prisma.TransactionClient, { opsId, partnershipId }: DemoActors,
): Promise<void> {
  const interactions = [
    {
      id: "seed-req2-interaction-schedule", projectId, activityId, type: "WHATSAPP",
      participants: ["School coordinator", "Programme Delivery"], authorId: opsId, ackUserId: partnershipId,
      summary: "The school confirmed the training room and requested a revised start time.",
    },
    {
      id: "seed-req2-interaction-donor", opportunityId: "seed-req2-opp-negotiation", type: "CALL",
      participants: ["Sahyog Foundation", "Donor Partnerships"], authorId: partnershipId, ackUserId: opsId,
      summary: "The donor asked for a phased rollout and an updated equipment budget.",
    },
    {
      id: "seed-req2-interaction-delay", projectId, changeRequestId: "seed-req2-change-forwarded_to_donor", type: "EMAIL",
      participants: ["Donor Partnerships", "Programme Delivery"], authorId: partnershipId, ackUserId: opsId,
      summary: "The revised training calendar was forwarded to the donor.", acknowledgedAt: date(8),
    },
  ] satisfies (Omit<Prisma.InteractionUncheckedCreateInput, "occurredAt"> & { ackUserId: string; acknowledgedAt?: Date })[];

  for (const { ackUserId, acknowledgedAt, ...interaction } of interactions) {
    if (await tx.interaction.findUnique({ where: { id: interaction.id }, select: { id: true } })) continue;
    const row = await tx.interaction.create({ data: { ...interaction, occurredAt: date(7) } });
    const ack = await tx.interactionAck.create({
      data: { interactionId: row.id, userId: ackUserId, requiredAt: date(7), acknowledgedAt },
    });
    await audit(tx, row.authorId, "interaction", row.id);
    await audit(tx, row.authorId, "interaction_ack", ack.id, "require", { userId: ackUserId });
    if (acknowledgedAt) {
      await audit(tx, ackUserId, "interaction_ack", ack.id, "acknowledge", { acknowledgedAt: acknowledgedAt.toISOString() });
    }
  }

  const id = "seed-req2-escalation";
  if (await tx.escalation.findUnique({ where: { id }, select: { id: true } })) return;
  await tx.escalation.create({
    data: {
      id, projectId, raisedById: opsId, againstRole: "partnership", linkedType: "INTERACTION",
      linkedId: "seed-req2-interaction-schedule", reason: "Confirm who can agree to the revised training schedule.",
    },
  });
  await audit(tx, opsId, "escalation", id);
}

/** Run after the core demo project, users and activities exist. */
export async function seedReq2Workflow(prisma: PrismaClient, actors: DemoActors): Promise<void> {
  await prisma.$transaction(async (tx) => {
    // Serialize overlapping demo runs so the existence checks remain idempotent.
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('seed_req2_workflow'))`;
    await seedTeams(tx, actors);
    for (const status of OPPORTUNITY_STATUSES) await seedOpportunity(tx, status, actors);
    for (const status of CHANGE_REQUEST_STATUSES) await seedChangeRequest(tx, status, actors);
    await seedCommunication(tx, actors);
  });
}
