import { randomUUID } from "node:crypto";
import { hashPassword } from "better-auth/crypto";
import type { CreateProposalVersionInput, OpportunityDto, ProposalVersionDto, Role } from "@nirman/shared";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "@/app";
import { prisma } from "@/lib/db";

const origin = process.env.BETTER_AUTH_URL || "http://localhost:3000";
const password = "PipelineTest123!";
const app = createApp({ ...process.env, AUTH_RATE_LIMIT_MAX: "100" });
const requirement = {
  partnerId: "r1-donor",
  programTemplateId: "r1-template",
  title: "Digital classrooms",
  region: "Pune",
  targetSummary: "Equip classrooms and train teachers",
  targetValue: "600.125",
  unit: "students",
  periodMonths: 12,
};
const ask = { requestedFromId: "r1-ops", askNote: "Confirm capacity and rollout costs." };
const response = {
  feasibleTarget: "450.125",
  resourcesNeeded: "One trainer",
  budgetEstimate: "1000.12",
  timelineMonths: 9,
  response: "Reduce the first phase to three schools.",
};
const plan = {
  needAssessment: "Schools lack reliable & accessible learning materials.",
  objectives: "Train teachers <and> equip classrooms.",
  targetValue: response.feasibleTarget,
  unit: "students",
  milestones: [{ key: "launch", title: "Launch", targetDate: "2027-03-20" }],
  lineItems: [{
    milestoneKey: "launch", title: "Install equipment", ownerId: "r1-other-ops",
    startDate: "2027-02-01", dueDate: "2027-03-19", budgetAmount: "900.11",
  }],
  budget: response.budgetEstimate,
  cashflow: [{ label: "First instalment", amount: "1000.12", dueOn: "2027-02-01" }],
  timeline: { startDate: "2027-02-01", endDate: "2027-12-01" },
  cadence: { frequency: "YEARLY", dayOfPeriod: 31 },
} satisfies CreateProposalVersionInput;
const evidenceBlobKey = "uploads/r1-owner/approval.png";
const sentAt = "2026-10-01T12:00:00.000Z";

async function truncateAll() {
  await prisma.$executeRaw`TRUNCATE TABLE "partner", "program_template", "uploaded_photo", "user" RESTART IDENTITY CASCADE`;
}

describe("Opportunity and proposal pipeline (Postgres and real sign-in)", () => {
  const owner = request.agent(app);
  const partnership = request.agent(app);
  const ops = request.agent(app);
  const otherOps = request.agent(app);
  const admin = request.agent(app);
  const field = request.agent(app);

  beforeAll(async () => {
    await truncateAll();
    const hash = await hashPassword(password);
    const staff: [string, Role, typeof owner][] = [
      ["r1-owner", "partnership", owner], ["r1-other-partnership", "partnership", partnership],
      ["r1-ops", "ops", ops], ["r1-other-ops", "ops", otherOps], ["r1-admin", "admin", admin], ["r1-field", "field", field],
    ];
    for (const [id, role, agent] of staff) {
      const email = `${id}@example.org`;
      await prisma.user.create({
        data: {
          id, role, name: id, email, emailVerified: true,
          accounts: { create: { id: randomUUID(), providerId: "credential", accountId: id, password: hash } },
        },
      });
      await agent.post("/api/auth/sign-in/email").set("Origin", origin).send({ email, password }).expect(200);
    }
    await prisma.partner.create({
      data: {
        id: requirement.partnerId,
        name: "Education & Skills Foundation",
        grants: {
          create: [
            { id: "r1-funded-grant", title: "Existing grant", totalAmount: "3000.12", startDate: new Date(plan.timeline.startDate) },
            { id: "r1-small-grant", title: "Small grant", totalAmount: "1000.11", startDate: new Date(plan.timeline.startDate) },
          ],
        },
      },
    });
    await prisma.partner.create({
      data: {
        name: "Another donor",
        grants: {
          create: { id: "r1-foreign-grant", title: "Unrelated grant", totalAmount: "3000.12", startDate: new Date(plan.timeline.startDate) },
        },
      },
    });
    await prisma.programTemplate.create({ data: { id: requirement.programTemplateId, name: "R1 learning", siteLabel: "School" } });
    await prisma.uploadedPhoto.createMany({
      data: [
        { blobName: evidenceBlobKey, fileName: "approval.png", contentType: "image/png", sizeBytes: 100, uploadedById: "r1-owner" },
        { blobName: "uploads/r1-other-partnership/approval.png", fileName: "approval.png", contentType: "image/png", sizeBytes: 100, uploadedById: "r1-other-partnership" },
      ],
    });
  }, 15_000);

  afterAll(async () => {
    await truncateAll();
    await prisma.$disconnect();
  });

  async function create(title: string): Promise<OpportunityDto> {
    const { body } = await owner.post("/api/opportunities").send({ ...requirement, title }).expect(201);
    return body;
  }

  async function negotiate(title: string) {
    const opportunity = await create(title);
    const { body: round } = await owner.post(`/api/opportunities/${opportunity.id}/feasibility`).send(ask).expect(201);
    await ops.post(`/api/feasibility/${round.id}/respond`).send(response).expect(200);
    return opportunity;
  }

  async function propose(opportunity: OpportunityDto): Promise<ProposalVersionDto> {
    const { body } = await owner.post(`/api/opportunities/${opportunity.id}/proposal`).send(plan).expect(201);
    return body;
  }

  async function decision(version: ProposalVersionDto, result: "APPROVED" | "REJECTED" = "APPROVED") {
    const path = `/api/proposals/${version.proposalId}`;
    await owner.post(`${path}/sent`).send({ versionId: version.id, sentToDonorAt: sentAt }).expect(200);
    await owner.post(`${path}/donor-decision`).send({
      versionId: version.id, decision: result, decidedOn: "2026-10-03", decidedByName: "Donor representative", evidenceBlobKey,
    }).expect(201);
  }

  it("creates, lists, reads, updates and deletes opportunities with owner and admin scoping", async () => {
    await admin.post("/api/opportunities").send(requirement).expect(403);
    await ops.post("/api/opportunities").send(requirement).expect(403);
    await field.get("/api/opportunities").expect(403);
    await request(app).get("/api/opportunities").expect(401);
    await owner.post("/api/opportunities").send({ ...requirement, ownerId: "r1-admin" }).expect(400);
    await owner.post("/api/opportunities?extra=1").send(requirement).expect(400);
    await owner.post("/api/opportunities").send({ ...requirement, partnerId: "missing" }).expect(400);
    const opportunity = await create(requirement.title);
    expect(opportunity).toMatchObject({ ...requirement, ownerId: "r1-owner", status: "REQUIREMENT" });
    const path = `/api/opportunities/${opportunity.id}`;
    expect((await owner.get(path).expect(200)).body.opportunity).toEqual(opportunity);
    const list = await owner.get("/api/opportunities?status=REQUIREMENT&partnerId=r1-donor&q=digital&limit=1").expect(200);
    expect(list.body).toMatchObject({ opportunities: [opportunity], page: { total: 1, limit: 1, nextCursor: null } });
    expect((await partnership.get("/api/opportunities").expect(200)).body.page.total).toBe(0);
    expect((await admin.get("/api/opportunities").expect(200)).body.page.total).toBe(1);
    expect((await ops.get("/api/opportunities").expect(200)).body.page.total).toBe(0);
    await owner.get("/api/opportunities?status=ACTIVE").expect(400);
    await owner.get("/api/opportunities?cursor=bad").expect(400);
    await owner.get(`${path}?unused=yes`).expect(400);
    await owner.get("/api/opportunities/%20").expect(400);
    await partnership.get(path).expect(403);
    await ops.get(path).expect(403);
    expect((await admin.get(path).expect(200)).body).toEqual({ opportunity, feasibilityRounds: [], proposalId: null });
    await partnership.patch(path).set("Content-Type", "application/json").send("{").expect(403);
    await ops.patch(path).send({ title: "Blocked" }).expect(403);
    await admin.patch(path).send({ title: "Blocked" }).expect(403);
    await owner.patch(path).send({}).expect(400);
    const update = await owner.patch(path).send({ title: "Updated classrooms", targetValue: "602" }).expect(200);
    expect(update.body).toMatchObject({ title: "Updated classrooms", targetValue: "602" });
    await admin.delete(path).send({}).expect(403);
    await ops.delete(path).send({}).expect(403);
    await partnership.delete(path).send({}).expect(403);
    await owner.delete(path).send({ force: true }).expect(400);
    await owner.delete(path).send({}).expect(204);
    await owner.get(path).expect(404);
    const audit = await prisma.auditLog.findMany({ where: { entityType: "opportunity", entityId: opportunity.id } });
    expect(audit.map((entry) => entry.action)).toEqual(expect.arrayContaining(["create", "change", "remove"]));
    expect(audit.every((entry) => entry.actorId === "r1-owner" && entry.ipAddress)).toBe(true);
  });

  it("opens and answers sequential feasibility rounds and keeps other assignees' responses scoped", async () => {
    const opportunity = await create("Feasibility workflow");
    const path = `/api/opportunities/${opportunity.id}`;
    await partnership.post(`${path}/feasibility`).send(ask).expect(403);
    await ops.post(`${path}/feasibility`).send(ask).expect(403);
    await admin.post(`${path}/feasibility`).send(ask).expect(403);
    await owner.post(`${path}/feasibility`).send({ ...ask, requestedFromId: "r1-field" }).expect(400);
    const asks = await Promise.all([1, 2].map(() => owner.post(`${path}/feasibility`).send(ask)));
    expect(asks.map((result) => result.status).sort()).toEqual([201, 409]);
    const first = asks.find((result) => result.status === 201)?.body;
    expect(first).toMatchObject({ requestedFromId: "r1-ops", askedById: "r1-owner", round: 1, respondedAt: null });
    expect((await ops.get(path).expect(200)).body.opportunity.status).toBe("FEASIBILITY");
    expect((await ops.get("/api/opportunities?q=Feasibility").expect(200)).body.page.total).toBe(1);
    await otherOps.get(path).expect(403);
    await owner.delete(path).send({}).expect(409);
    await owner.patch(path).send({ targetValue: "710" }).expect(409);

    const respondPath = `/api/feasibility/${first.id}/respond`;
    await otherOps.post(respondPath).send(response).expect(403);
    await owner.post(respondPath).send(response).expect(403);
    await admin.post(respondPath).send(response).expect(403);
    await ops.post(respondPath).send({ ...response, budgetEstimate: "1.001" }).expect(400);
    const responses = await Promise.all([1, 2].map(() => ops.post(respondPath).send(response)));
    expect(responses.map((result) => result.status).sort()).toEqual([200, 409]);
    expect(responses.find((result) => result.status === 200)?.body).toMatchObject({ ...response, respondedById: "r1-ops" });
    expect((await owner.get(path).expect(200)).body.opportunity.status).toBe("NEGOTIATION");

    const second = await owner.post(`${path}/feasibility`).send({ ...ask, requestedFromId: "r1-other-ops" }).expect(201);
    expect(second.body.round).toBe(2);
    await otherOps.post(`/api/feasibility/${second.body.id}/respond`).send({ ...response, feasibleTarget: "475" }).expect(200);
    expect((await ops.get(path).expect(200)).body.feasibilityRounds.map((round: { round: number }) => round.round)).toEqual([1]);
    expect((await admin.get(path).expect(200)).body.feasibilityRounds).toHaveLength(2);
  });

  it("creates immutable proposal versions and downloads the selected version in PDF and DOCX", async () => {
    const opportunity = await negotiate("Proposal exports");
    const start = `/api/opportunities/${opportunity.id}/proposal`;
    await partnership.post(start).send(plan).expect(403);
    await ops.post(start).send(plan).expect(403);
    await admin.post(start).send(plan).expect(403);
    await owner.post(start).send({ ...plan, budget: "1000.11" }).expect(400);
    await owner.post(start).send({ ...plan, lineItems: [{ ...plan.lineItems[0], milestoneKey: "missing" }] }).expect(400);
    const first = await propose(opportunity);
    const path = `/api/proposals/${first.proposalId}`;
    await partnership.post(`${path}/versions`).send(plan).expect(403);
    await ops.post(`${path}/versions`).send(plan).expect(403);
    await admin.post(`${path}/versions`).send(plan).expect(403);
    await owner.post(start).send(plan).expect(409);
    const revision = { ...plan, objectives: "Offer extra training", targetValue: "500" };
    const second = await owner.post(`${path}/versions`).send(revision).expect(201);
    expect(second.body).toMatchObject({ ...revision, versionNo: 2, sentToDonorAt: null });
    await otherOps.get(path).expect(403);
    await field.get(path).expect(403);
    expect((await admin.get(path).expect(200)).body.proposal.versions).toEqual([second.body, first]);
    expect((await ops.get(path).expect(200)).body.proposal.versions).toHaveLength(2);
    expect((await owner.get(`/api/opportunities/${opportunity.id}`).expect(200)).body.proposalId).toBe(first.proposalId);

    await partnership.get(`${path}/export?format=pdf`).expect(403);
    await field.get(`${path}/export?format=pdf`).expect(403);
    await owner.get(`${path}/export?format=xlsx`).expect(400);
    await owner.get(`${path}/export?format=docx&versionId=unknown`).expect(404);
    const pdf = await admin.get(`${path}/export?format=pdf`).expect(200).expect("Content-Type", "application/pdf");
    expect(pdf.headers["content-disposition"]).toContain("proposal-v2.pdf");
    expect(pdf.body.subarray(0, 5).toString()).toBe("%PDF-");
    const docx = await owner.get(`${path}/export?format=docx&versionId=${first.id}`)
      .buffer(true).parse((stream, callback) => {
        const chunks: Buffer[] = [];
        stream.on("data", (chunk: Buffer) => chunks.push(chunk));
        stream.on("end", () => callback(null, Buffer.concat(chunks)));
        stream.on("error", callback);
      })
      .expect(200).expect("Content-Type", "application/vnd.openxmlformats-officedocument.wordprocessingml.document");
    expect(docx.headers["content-disposition"]).toContain("proposal-v1.docx");
    expect(docx.body.subarray(0, 4).toString("hex")).toBe("504b0304");
    expect(docx.body.subarray(-22, -18).toString("hex")).toBe("504b0506");
    expect(docx.body.toString()).toContain("Schools lack reliable &amp; accessible learning materials.");
    expect(docx.body.toString()).toContain("Train teachers &lt;and&gt; equip classrooms.");
    expect(docx.body.toString()).not.toContain(revision.objectives);
  });

  it("requires a fresh proposal version after a new feasibility round", async () => {
    const opportunity = await negotiate("Renegotiation");
    const first = await propose(opportunity);
    const proposalPath = `/api/proposals/${first.proposalId}`;
    const next = await owner.post(`/api/opportunities/${opportunity.id}/feasibility`).send(ask).expect(201);
    await ops.post(`/api/feasibility/${next.body.id}/respond`).send(response).expect(200);
    await owner.post(`${proposalPath}/sent`).send({ versionId: first.id, sentToDonorAt: sentAt }).expect(409);
    const second = await owner.post(`${proposalPath}/versions`).send(plan).expect(201);
    await owner.post(`${proposalPath}/sent`).send({ versionId: second.body.id, sentToDonorAt: sentAt }).expect(200);
  });

  it("records evidence for the current sent version, retains a rejection, and converts the later approved plan only once", async () => {
    const opportunity = await negotiate("Convert approved proposal");
    const first = await propose(opportunity);
    const path = `/api/proposals/${first.proposalId}`;
    const convert = `/api/opportunities/${opportunity.id}/convert`;
    const sent = { versionId: first.id, sentToDonorAt: sentAt };
    const approved = {
      versionId: first.id, decision: "APPROVED", decidedOn: "2026-10-03", decidedByName: "Donor representative", evidenceBlobKey,
    };
    await admin.post(`${path}/sent`).send(sent).expect(403);
    await ops.post(`${path}/sent`).send(sent).expect(403);
    await partnership.post(`${path}/sent`).send(sent).expect(403);
    await admin.post(`${path}/donor-decision`).send(approved).expect(403);
    await ops.post(`${path}/donor-decision`).send(approved).expect(403);
    await partnership.post(`${path}/donor-decision`).send(approved).expect(403);
    await partnership.post(convert).send({ code: "r1-live" }).expect(403);
    await ops.post(convert).send({ code: "r1-live" }).expect(403);
    await admin.post(convert).send({ code: "r1-live" }).expect(403);
    await owner.post(convert).send({ code: "r1-live" }).expect(409);
    await owner.post(`${path}/donor-decision`).send(approved).expect(409);

    const marked = await owner.post(`${path}/sent`).send(sent).expect(200);
    expect(marked.body).toMatchObject({ sentToDonorAt: sentAt, sentById: "r1-owner" });
    await owner.post(`${path}/sent`).send(sent).expect(409);
    await owner.post(`${path}/donor-decision`).send({ ...approved, evidenceBlobKey: "" }).expect(400);
    await owner.post(`${path}/donor-decision`).send({ ...approved, evidenceBlobKey: "uploads/r1-other-partnership/approval.png" }).expect(400);
    await owner.post(`${path}/donor-decision`).send({ ...approved, decidedOn: "2026-09-30" }).expect(400);
    await owner.post(`${path}/donor-decision`).send({ ...approved, decision: "REJECTED" }).expect(201);
    expect((await owner.get(`/api/opportunities/${opportunity.id}`).expect(200)).body.opportunity.status).toBe("DECLINED");
    await owner.post(convert).send({ code: "r1-live" }).expect(409);

    const second = await owner.post(`${path}/versions`).send(plan).expect(201);
    await owner.post(`${path}/sent`).send({ versionId: second.body.id, sentToDonorAt: "2026-10-04T12:00:00Z" }).expect(200);
    const draft = await owner.post(`${path}/versions`).send({ ...plan, lineItems: [], milestones: [], cashflow: [], budget: "999.99" }).expect(201);
    await owner.post(`${path}/donor-decision`).send(approved).expect(409);
    await owner.post(`${path}/donor-decision`).send({ ...approved, versionId: draft.body.id, decidedOn: "2026-10-05" }).expect(409);
    const approvals = await Promise.all([1, 2].map(() => owner.post(`${path}/donor-decision`)
      .send({ ...approved, versionId: second.body.id, decidedOn: "2026-10-05" })));
    expect(approvals.map((result) => result.status).sort()).toEqual([201, 409]);
    expect(approvals.find((result) => result.status === 201)?.body).toMatchObject({
      subjectId: second.body.id, subjectType: "PROPOSAL", decision: "APPROVED", recordedById: "r1-owner", evidenceBlobKey,
    });
    expect((await admin.get(path).expect(200)).body.donorDecisions.map((entry: { subjectId: string }) => entry.subjectId))
      .toEqual([second.body.id, first.id]);

    await owner.post(convert).send({ code: "r1-live", grantId: "r1-foreign-grant" }).expect(400);
    await owner.post(convert).send({ code: "r1-live", grantId: "r1-small-grant" }).expect(400);
    const conversions = await Promise.all([1, 2].map(() => owner.post(convert).send({ code: "r1-live" })));
    expect(conversions.map((result) => result.status).sort()).toEqual([201, 409]);
    const projectId = conversions.find((result) => result.status === 201)?.body.id;
    const project = await prisma.project.findUniqueOrThrow({
      where: { id: projectId },
      include: {
        funding: { include: { grant: { include: { instalments: true } } } },
        milestones: { include: { activities: true } },
        members: true,
        reportCadence: true,
      },
    });
    expect(project).toMatchObject({
      status: "ACTIVE", code: "R1-LIVE", name: opportunity.title, siteLabel: "School",
      programTemplateId: requirement.programTemplateId, startDate: new Date(plan.timeline.startDate), endDate: new Date(plan.timeline.endDate),
      reportCadence: plan.cadence,
    });
    expect(project.members.map(({ userId }) => userId).sort()).toEqual(["r1-ops", "r1-other-ops", "r1-owner"]);
    expect(project.funding.map(({ amount }) => amount.toFixed(2))).toEqual(["1000.12"]);
    expect(project.funding[0].grant).toMatchObject({ partnerId: requirement.partnerId, currency: "INR" });
    expect(project.funding[0].grant.instalments.map(({ amount }) => amount.toFixed(2))).toEqual(["1000.12"]);
    expect(project.milestones[0].targetDate).toEqual(new Date(plan.milestones[0].targetDate));
    expect(project.milestones[0].activities[0]).toMatchObject({
      title: "Install equipment", ownerId: "r1-other-ops", startDate: new Date("2027-02-01"), dueDate: new Date("2027-03-19"),
    });
    expect(project.milestones[0].activities[0].budgetAmount?.toFixed(2)).toBe("900.11");
    expect((await owner.get(`/api/opportunities/${opportunity.id}`).expect(200)).body.opportunity).toMatchObject({
      status: "CONVERTED", convertedProjectId: project.id,
    });
    for (const [entityType, entityId] of [
      ["project", project.id],
      ["project_funding", `${project.id}:${project.funding[0].grantId}`],
      ["donor_grant", project.funding[0].grantId],
      ["grant_instalment", project.funding[0].grant.instalments[0].id],
      ["milestone", project.milestones[0].id],
      ["activity", project.milestones[0].activities[0].id],
      ["report_cadence", project.reportCadence?.id],
      ...project.members.map(({ id }) => ["project_member", id]),
    ]) {
      expect(await prisma.auditLog.count({ where: { actorId: "r1-owner", entityType, entityId, action: "create" } })).toBe(1);
    }
  });

  it("rolls back a duplicate project code and can retry with an existing grant", async () => {
    const opportunity = await negotiate("Existing grant conversion");
    const version = await propose(opportunity);
    await decision(version);
    await prisma.project.create({
      data: {
        code: "R1-TAKEN", name: "Existing project", createdById: "r1-owner",
        startDate: new Date(plan.timeline.startDate), endDate: new Date(plan.timeline.endDate),
      },
    });
    const convert = `/api/opportunities/${opportunity.id}/convert`;
    await owner.post(convert).send({ code: "r1-taken" }).expect(409);
    expect(await prisma.donorGrant.count({ where: { title: opportunity.title } })).toBe(0);
    expect((await prisma.opportunity.findUniqueOrThrow({ where: { id: opportunity.id } })).status).toBe("APPROVED");

    const { body } = await owner.post(convert).send({ code: "r1-existing-grant", grantId: "r1-funded-grant" }).expect(201);
    expect(await prisma.projectFunding.count({ where: { projectId: body.id, grantId: "r1-funded-grant" } })).toBe(1);
    expect(await prisma.grantInstalment.count({ where: { grantId: "r1-funded-grant" } })).toBe(1);
    expect(await prisma.donorGrant.count({ where: { title: opportunity.title } })).toBe(0);
  });
});
